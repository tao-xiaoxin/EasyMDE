import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { readFileSync } from 'node:fs';
import { dirname, join, relative, resolve } from 'node:path';
import test from 'node:test';
import { fileURLToPath } from 'node:url';

const repoRoot = dirname(dirname(dirname(fileURLToPath(import.meta.url))));
const SKILL_FILE_PATTERN = /^\.agents\/skills\/.+\/SKILL\.md$/;

function listTrackedFiles() {
  return execFileSync('git', ['ls-files', '-z'], {
    cwd: repoRoot,
    encoding: 'utf8'
  })
    .split('\0')
    .filter(Boolean);
}

function buildTrackedDirectories(trackedFiles) {
  const directories = new Set();
  for (const file of trackedFiles) {
    let dir = dirname(file);
    while (dir && '.' !== dir) {
      directories.add(dir.replaceAll('\\', '/'));
      dir = dirname(dir);
    }
  }
  return directories;
}

function extractRelativeMarkdownReferences(markdown) {
  const lines = markdown.split(/\r?\n/);
  const references = [];
  let inFence = false;
  let fenceChar = '';
  let fenceLength = 0;

  for (let index = 0; index < lines.length; index += 1) {
    const line = lines[index];
    const fenceMatch = line.match(/^\s{0,3}(`{3,}|~{3,})/);
    if (fenceMatch) {
      const ch = fenceMatch[1][0];
      const len = fenceMatch[1].length;
      if (!inFence) {
        inFence = true;
        fenceChar = ch;
        fenceLength = len;
        continue;
      }
      if (
        ch === fenceChar &&
        len >= fenceLength &&
        /^\s{0,3}(?:`{3,}|~{3,})\s*$/.test(line)
      ) {
        inFence = false;
        continue;
      }
    }

    if (inFence) {
      continue;
    }

    const stripped = line.replace(/(`+)([\s\S]*?)\1/g, '');
    const candidates = [];

    for (const match of stripped.matchAll(/!?\[[^\]]*\]\(([^)]+)\)/g)) {
      let raw = match[1].trim();
      if (raw.startsWith('<') && raw.includes('>')) {
        raw = raw.slice(1, raw.indexOf('>')).trim();
      } else {
        raw = raw.split(/\s+/)[0];
      }
      candidates.push({ kind: 'link', href: raw });
    }

    const refMatch = stripped.match(/^\s{0,3}\[(?!\^)[^\]]+\]:\s*<?([^\s>]+)>?/);
    if (refMatch) {
      candidates.push({ kind: 'ref', href: refMatch[1].trim() });
    }

    for (const match of stripped.matchAll(/<img\b[^>]*\bsrc=["']([^"']+)["']/gi)) {
      candidates.push({ kind: 'img', href: match[1].trim() });
    }

    for (const { kind, href } of candidates) {
      if (
        !href ||
        /^(?:https?:|mailto:|tel:|data:|javascript:|#)/i.test(href)
      ) {
        continue;
      }
      references.push({ line: index + 1, kind, href });
    }
  }

  return references;
}

function validateSkillFrontmatter(content, filePath) {
  const match = content.match(/^---\r?\n([\s\S]*?)\r?\n---(?:\r?\n|$)/);
  if (!match) {
    return [`${filePath}: missing YAML frontmatter block`];
  }

  const lines = match[1].split(/\r?\n/);
  const fields = new Map();

  for (let index = 0; index < lines.length; index += 1) {
    const line = lines[index];
    if (!line.trim() || /^\s*#/.test(line)) {
      continue;
    }

    const keyMatch = line.match(/^([A-Za-z0-9_-]+):(.*)$/);
    if (!keyMatch) {
      continue;
    }

    const key = keyMatch[1];
    let rawValue = keyMatch[2].trim();

    if (/^[|>][+-]?$/.test(rawValue)) {
      const blockLines = [];
      while (index + 1 < lines.length && (/^\s+/.test(lines[index + 1]) || '' === lines[index + 1].trim())) {
        index += 1;
        blockLines.push(lines[index].trim());
      }
      rawValue = blockLines.filter(Boolean).join(' ').trim();
    } else if (
      (rawValue.startsWith('"') && rawValue.endsWith('"')) ||
      (rawValue.startsWith("'") && rawValue.endsWith("'"))
    ) {
      rawValue = rawValue.slice(1, -1).trim();
    }

    fields.set(key, rawValue);
  }

  const errors = [];
  const name = fields.get('name') || '';
  const description = fields.get('description') || '';

  if (!name) {
    errors.push(`${filePath}: frontmatter is missing non-empty "name"`);
  } else if (!/^[a-z0-9][a-z0-9-]*$/.test(name)) {
    errors.push(`${filePath}: frontmatter "name" must be lowercase kebab-case (got "${name}")`);
  }

  if (!description) {
    errors.push(`${filePath}: frontmatter is missing non-empty "description"`);
  }

  return errors;
}

test('all relative Markdown links and image paths in tracked Markdown files resolve to tracked files', () => {
  const tracked = listTrackedFiles();
  const trackedSet = new Set(tracked);
  const trackedDirs = buildTrackedDirectories(tracked);
  const mdFiles = tracked.filter((file) => file.endsWith('.md'));

  assert.ok(mdFiles.length > 0, 'expected tracked Markdown files');

  const broken = [];
  let checkedCount = 0;

  for (const file of mdFiles) {
    const content = readFileSync(join(repoRoot, file), 'utf8');
    const references = extractRelativeMarkdownReferences(content);

    for (const { line, kind, href } of references) {
      const withoutHashOrQuery = href.split('#')[0].split('?')[0];
      if (!withoutHashOrQuery) {
        continue;
      }

      let decodedPath;
      try {
        decodedPath = decodeURIComponent(withoutHashOrQuery);
      } catch {
        decodedPath = withoutHashOrQuery;
      }

      const cleaned = decodedPath.replace(/\/+$/, '');
      if (!cleaned) {
        continue;
      }

      checkedCount += 1;
      const targetAbsolute = cleaned.startsWith('/')
        ? resolve(repoRoot, cleaned.slice(1))
        : resolve(repoRoot, dirname(file), cleaned);
      const resolved = relative(repoRoot, targetAbsolute).replaceAll('\\', '/');

      if (!trackedSet.has(resolved) && !trackedDirs.has(resolved)) {
        broken.push(`${file}:${line} (${kind}) -> ${href} (resolved: ${resolved})`);
      }
    }
  }

  assert.ok(checkedCount > 0, 'expected relative links or images to validate');
  assert.deepEqual(broken, []);

  // Verify extractor ignores code fences/external links and captures broken relative links/images.
  const syntheticRefs = extractRelativeMarkdownReferences(
    [
      '```md',
      '[Ignored in fence](does-not-exist.md)',
      '<img src="ignored.png">',
      '```',
      '[External](https://example.com)',
      '[Anchor](#section)',
      '[Mail](mailto:test@example.com)',
      '[Relative](docs/missing.md#top)',
      '<img src="assets/missing.png" alt="missing">'
    ].join('\n')
  );
  assert.deepEqual(
    syntheticRefs.map(({ kind, href }) => ({ kind, href })),
    [
      { kind: 'link', href: 'docs/missing.md#top' },
      { kind: 'img', href: 'assets/missing.png' }
    ]
  );
});

test('tracked .agents/skills/**/SKILL.md files have valid YAML frontmatter with name and description', () => {
  const skillFiles = listTrackedFiles().filter((file) =>
    SKILL_FILE_PATTERN.test(file)
  );

  const errors = [];
  for (const file of skillFiles) {
    const content = readFileSync(join(repoRoot, file), 'utf8');
    errors.push(...validateSkillFrontmatter(content, file));
  }

  assert.deepEqual(errors, []);

  // Verify frontmatter validator catches missing/invalid fields even if skills are pruned.
  assert.deepEqual(
    validateSkillFrontmatter(
      '---\nname: valid-skill\ndescription: Concise summary.\n---\n# Body\n',
      'valid/SKILL.md'
    ),
    []
  );
  assert.deepEqual(
    validateSkillFrontmatter(
      '---\nname: multiline-skill\ndescription: >\n  Line one.\n  Line two.\n---\n',
      'multi/SKILL.md'
    ),
    []
  );
  assert.equal(
    validateSkillFrontmatter('# No frontmatter\n', 'missing/SKILL.md').length,
    1
  );
  assert.equal(
    validateSkillFrontmatter('---\nname: Bad Name\n---\n', 'invalid/SKILL.md').length,
    2
  );
});
