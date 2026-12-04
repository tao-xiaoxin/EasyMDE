import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import test from 'node:test';

const repoRoot = dirname(dirname(dirname(fileURLToPath(import.meta.url))));
const fixture = readFileSync(
  join(repoRoot, 'docs/examples/markdown-full-capability-test.md'),
  'utf8'
);

const PINNED_FIXTURE_LOGO_URL =
  'https://raw.githubusercontent.com/tao-xiaoxin/EasyMDE/main/docs/assets/easymde-logo-rounded.png';

function displayMathBlocks(markdown) {
  return [...markdown.matchAll(/\$\$\n([\s\S]*?)\n\$\$/g)].map((match) => match[1]);
}

function stripFencedAndInlineCode(markdown) {
  const lines = markdown.split(/\r?\n/);
  const kept = [];
  let inFence = false;
  let fenceChar = '';
  let fenceLength = 0;

  for (const line of lines) {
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
      if (ch === fenceChar && len >= fenceLength && /^\s{0,3}(?:`{3,}|~{3,})\s*$/.test(line)) {
        inFence = false;
        continue;
      }
    }
    if (!inFence) {
      kept.push(line.replace(/(`+)([\s\S]*?)\1/g, ''));
    }
  }

  return kept.join('\n');
}

function isLocalOrPrivateUrl(rawUrl) {
  const trimmed = rawUrl.trim();
  if (!trimmed) {
    return false;
  }
  if (/^(?:data:|file:|javascript:)/i.test(trimmed)) {
    return true;
  }
  if (/^(?:\/Users\/|\/home\/|[A-Za-z]:\\Users\\|\.{1,2}\/)/i.test(trimmed)) {
    return true;
  }
  if (/^mailto:/i.test(trimmed)) {
    return false;
  }

  let parsed;
  try {
    parsed = new URL(trimmed);
  } catch {
    return true;
  }

  const host = parsed.hostname.toLowerCase();
  if (
    'localhost' === host ||
    '127.0.0.1' === host ||
    '0.0.0.0' === host ||
    '::1' === host ||
    '[::1]' === host ||
    host.endsWith('.local') ||
    host.endsWith('.internal') ||
    /^10\./.test(host) ||
    /^192\.168\./.test(host) ||
    /^172\.(?:1[6-9]|2\d|3[01])\./.test(host) ||
    /^169\.254\./.test(host)
  ) {
    return true;
  }

  return false;
}

test('full-capability formula fixture keeps single equality relations', () => {
  const blocks = displayMathBlocks(fixture);
  const partialDerivative = blocks.find((block) => block.includes('\\frac{\\partial}'));
  const errorRate = blocks.find((block) => block.includes('\\text{Error Rate}'));

  assert.equal(
    partialDerivative,
    [
      '\\frac{\\partial}{\\partial x} f(x, y)',
      '=',
      '\\lim_{\\Delta x \\to 0}',
      '\\frac{f(x+\\Delta x, y)-f(x, y)}{\\Delta x}'
    ].join('\n')
  );
  assert.equal(
    errorRate,
    [
      '\\text{Error Rate}',
      '=',
      '\\frac{\\text{Failed Requests}}{\\text{Total Requests}}',
      '\\times 100\\%'
    ].join('\n')
  );
});

test('full-capability fixture contains no data URIs, local paths, or private URLs', () => {
  // No data: URIs or personal local filesystem paths anywhere in the fixture.
  assert.doesNotMatch(fixture, /\bdata:[a-z0-9.+-]+\/[a-z0-9.+-]+/i);
  assert.doesNotMatch(fixture, /\]\(\s*data:/i);
  assert.doesNotMatch(fixture, /\bsrc\s*=\s*["']\s*data:/i);
  assert.doesNotMatch(fixture, /(?:\/Users\/|\/home\/|[A-Za-z]:\\Users\\)/);

  const prose = stripFencedAndInlineCode(fixture);
  const imageUrls = [
    ...[...prose.matchAll(/!\[[^\]]*\]\(([^)]+)\)/g)].map((match) =>
      match[1].trim().replace(/^<|>$/g, '').split(/\s+/)[0]
    ),
    ...[...prose.matchAll(/<img\b[^>]*\bsrc=["']([^"']+)["']/gi)].map((match) =>
      match[1].trim()
    )
  ];

  assert.ok(imageUrls.length > 0, 'expected synthetic logo image references in fixture');
  for (const imageUrl of imageUrls) {
    assert.equal(
      imageUrl,
      PINNED_FIXTURE_LOGO_URL,
      `fixture image must use the pinned synthetic logo URL: ${imageUrl}`
    );
  }

  const linkUrls = [
    ...[...prose.matchAll(/(?<!!)\[[^\]]*\]\(([^)]+)\)/g)].map((match) =>
      match[1].trim().replace(/^<|>$/g, '').split(/\s+/)[0]
    ),
    ...[...prose.matchAll(/^\s{0,3}\[(?!\^)[^\]]+\]:\s*<?([^\s>]+)>?/gm)].map(
      (match) => match[1].trim()
    ),
    ...[...prose.matchAll(/<a\b[^>]*\bhref=["']([^"']+)["']/gi)].map((match) =>
      match[1].trim()
    ),
    ...[...prose.matchAll(/\b(?:https?|file):\/\/[^\s<>()]+/gi)].map((match) =>
      match[0].replace(/[.,;:!?]+$/, '')
    )
  ];

  assert.ok(linkUrls.length > 0, 'expected link URLs to inspect in fixture');
  const disallowedUrls = linkUrls.filter(isLocalOrPrivateUrl);
  assert.deepEqual(disallowedUrls, []);
});
