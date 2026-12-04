import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { readFileSync } from 'node:fs';
import { dirname, join, relative, resolve } from 'node:path';
import test from 'node:test';
import { fileURLToPath } from 'node:url';

const repoRoot = dirname(dirname(dirname(fileURLToPath(import.meta.url))));
const OWNED_ASSET_DIRECTORIES = [
  'assets/images/',
  'assets/css/',
  'assets/themes/code/',
  'templates/admin/'
];

function listTrackedFiles() {
  return execFileSync('git', ['ls-files', '-z'], {
    cwd: repoRoot,
    encoding: 'utf8'
  })
    .split('\0')
    .filter(Boolean);
}

function isProductionConsumerFile(repoPath) {
  const normalized = repoPath.replaceAll('\\', '/');
  if ('scripts/build-release.mjs' === normalized || 'easymde.php' === normalized) {
    return true;
  }
  if (
    ['src/', 'includes/', 'templates/'].some((prefix) =>
      normalized.startsWith(prefix)
    )
  ) {
    return true;
  }
  if (normalized.startsWith('frontend/src/')) {
    if (normalized.startsWith('frontend/src/test/')) {
      return false;
    }
    if (
      /(?:\.(?:test|spec)|-test-harness|\.test-harness)\.[jt]sx?$/.test(
        normalized
      )
    ) {
      return false;
    }
    return /\.[jt]sx?$/.test(normalized);
  }
  return false;
}

function extractLocalCssUrls(cssFile, content) {
  const targets = [];
  for (const match of content.matchAll(
    /url\(\s*['"]?([^)'"\s]+)['"]?\s*\)/gi
  )) {
    const raw = match[1].split('#')[0].split('?')[0].trim();
    if (!raw || /^(?:data:|https?:|#)/i.test(raw)) {
      continue;
    }
    const resolved = relative(
      repoRoot,
      resolve(repoRoot, dirname(cssFile), raw)
    ).replaceAll('\\', '/');
    targets.push({ raw, resolved });
  }
  return targets;
}

test('every tracked file under assets/images/, assets/css/, assets/themes/code/, and templates/admin/ has an active consumer', () => {
  const tracked = listTrackedFiles();

  for (const directory of OWNED_ASSET_DIRECTORIES) {
    const inDir = tracked.filter((file) => file.startsWith(directory));
    assert.ok(
      inDir.length > 0,
      `expected tracked files under ${directory}`
    );
  }

  const targets = tracked.filter((file) =>
    OWNED_ASSET_DIRECTORIES.some((directory) => file.startsWith(directory))
  );
  const consumerFiles = tracked.filter(isProductionConsumerFile);
  const consumerCorpus = consumerFiles.map((file) => ({
    file,
    content: readFileSync(join(repoRoot, file), 'utf8')
  }));

  const cssFiles = tracked.filter(
    (file) =>
      (file.startsWith('assets/css/') || file.startsWith('assets/themes/')) &&
      file.endsWith('.css')
  );
  const cssConsumersByTarget = new Map();
  for (const cssFile of cssFiles) {
    const content = readFileSync(join(repoRoot, cssFile), 'utf8');
    for (const { resolved } of extractLocalCssUrls(cssFile, content)) {
      if (!cssConsumersByTarget.has(resolved)) {
        cssConsumersByTarget.set(resolved, []);
      }
      cssConsumersByTarget.get(resolved).push(cssFile);
    }
  }

  const unowned = [];
  for (const target of targets) {
    const directConsumer = consumerCorpus.some(
      ({ file, content }) => file !== target && content.includes(target)
    );
    const cssConsumer = (cssConsumersByTarget.get(target) || []).some(
      (cssFile) => cssFile !== target
    );

    if (!directConsumer && !cssConsumer) {
      unowned.push(target);
    }
  }

  assert.deepEqual(
    unowned,
    [],
    'Every tracked asset or admin template must have an active consumer in src/, assets/, frontend/src/, or scripts/build-release.mjs.'
  );
});

test('every local CSS url(...) in assets/css/ and assets/themes/ resolves to an existing tracked file', () => {
  const tracked = listTrackedFiles();
  const trackedSet = new Set(tracked);
  const cssFiles = tracked.filter(
    (file) =>
      (file.startsWith('assets/css/') || file.startsWith('assets/themes/')) &&
      file.endsWith('.css')
  );

  assert.ok(cssFiles.length > 0, 'expected tracked CSS files to verify');

  const unresolved = [];
  for (const cssFile of cssFiles) {
    const content = readFileSync(join(repoRoot, cssFile), 'utf8');
    for (const { raw, resolved } of extractLocalCssUrls(cssFile, content)) {
      if (!trackedSet.has(resolved)) {
        unresolved.push(`${cssFile}: url(${raw}) -> ${resolved}`);
      }
    }
  }

  assert.deepEqual(unresolved, []);
});
