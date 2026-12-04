import assert from 'node:assert/strict';
import { readdirSync, readFileSync } from 'node:fs';
import path from 'node:path';
import test from 'node:test';
import { fileURLToPath } from 'node:url';

import {
  desktop,
  editorWritingViewports,
  miniLandscape,
  miniPortrait
} from '../e2e/helpers/editor-viewports.mjs';
import {
  createWpFixtureUser,
  runWpCommand
} from '../e2e/helpers/wp-cli-runner.mjs';

const repoRoot = path.dirname(path.dirname(path.dirname(fileURLToPath(import.meta.url))));
const e2eRoot = path.join(repoRoot, 'tests', 'e2e');

function toPosixRepoPath(absolutePath) {
  return path.relative(repoRoot, absolutePath).split(path.sep).join('/');
}

function walkE2eMjsFiles(dir) {
  const results = [];
  for (const entry of readdirSync(dir, { withFileTypes: true })) {
    const fullPath = path.join(dir, entry.name);
    if (entry.isDirectory()) {
      results.push(...walkE2eMjsFiles(fullPath));
    } else if (entry.isFile() && entry.name.endsWith('.mjs')) {
      results.push(fullPath);
    }
  }
  return results.sort();
}

function stripJsComments(code) {
  let output = '';
  let index = 0;
  const length = code.length;
  while (index < length) {
    const ch = code[index];
    const next = code[index + 1];
    if (ch === '/' && next === '/') {
      index += 2;
      while (index < length && code[index] !== '\n') index += 1;
      continue;
    }
    if (ch === '/' && next === '*') {
      index += 2;
      while (index < length && !(code[index] === '*' && code[index + 1] === '/')) {
        if (code[index] === '\n') output += '\n';
        index += 1;
      }
      index += 2;
      continue;
    }
    if (ch === '"' || ch === "'" || ch === '`') {
      const quote = ch;
      output += ch;
      index += 1;
      while (index < length && code[index] !== quote) {
        if (code[index] === '\\') {
          output += code.slice(index, index + 2);
          index += 2;
        } else {
          output += code[index];
          index += 1;
        }
      }
      if (index < length) {
        output += code[index];
        index += 1;
      }
      continue;
    }
    output += ch;
    index += 1;
  }
  return output;
}

test('createWpFixtureUser delivers password via stdin and never leaks secrets on WP-CLI failure', () => {
  const syntheticSecret = 'synthetic-secret-marker-9f8e7d6c-Aa1!';
  let capturedArgs = null;
  let capturedInput = null;

  const failingSpawn = (_command, args, options) => {
    capturedArgs = args;
    capturedInput = options.input;
    return {
      status: 1,
      stderr: `simulated stderr leaking ${syntheticSecret}`,
      stdout: `simulated stdout leaking ${syntheticSecret}`
    };
  };

  assert.throws(
    () => createWpFixtureUser({
      password: syntheticSecret,
      runWpRef: (args, options) => runWpCommand(args, {
        ...options,
        spawnSyncRef: failingSpawn,
        wpCli: 'wp-stand-in',
        wpPath: '/tmp/synthetic-wp-path'
      }),
      slug: 'privacy-case',
      usernamePrefix: 'fixture-admin'
    }),
    (error) => {
      assert.ok(error instanceof Error);
      assert.equal(error.message, 'wp-cli-failed:user-create:exit-1');
      assert.doesNotMatch(error.message, new RegExp(syntheticSecret));
      assert.doesNotMatch(error.message, /simulated std/i);
      assert.doesNotMatch(error.message, /synthetic-wp-path/);
      assert.doesNotMatch(error.message, /fixture-admin/);
      return true;
    }
  );

  assert.ok(Array.isArray(capturedArgs));
  assert.doesNotMatch(capturedArgs.join(' '), new RegExp(syntheticSecret));
  assert.equal(typeof capturedInput, 'string');
  const parsedInput = JSON.parse(capturedInput);
  assert.equal(parsedInput.password, syntheticSecret);
  assert.equal(parsedInput.username, 'fixture-admin-privacy-case-user');
  assert.equal(parsedInput.email, 'privacy-case@example.test');
  assert.equal(parsedInput.role, 'administrator');
});

test('runWpCommand reports only allowlisted operation labels and exit status on failure', () => {
  const syntheticSecret = 'synthetic-arg-secret-7a6b5c4d';
  const syntheticWordOperand = 'SecretWordOperand99';

  assert.throws(
    () => runWpCommand(['post', 'meta', 'update', '12', '_secret', syntheticSecret], {
      spawnSyncRef: () => ({
        status: 2,
        stderr: `boom ${syntheticSecret}`,
        stdout: syntheticSecret
      }),
      wpCli: 'wp-stand-in',
      wpPath: '/tmp/synthetic-wp-path'
    }),
    (error) => {
      assert.ok(error instanceof Error);
      assert.equal(error.message, 'wp-cli-failed:post-meta:exit-2');
      assert.doesNotMatch(error.message, new RegExp(syntheticSecret));
      return true;
    }
  );

  // Word-shaped operands to `eval` or unknown commands must never appear in error labels.
  assert.throws(
    () => runWpCommand(['eval', syntheticWordOperand], {
      spawnSyncRef: () => ({ status: 1, stderr: '', stdout: '' }),
      wpCli: 'wp-stand-in',
      wpPath: '/tmp/synthetic-wp-path'
    }),
    (error) => {
      assert.ok(error instanceof Error);
      assert.equal(error.message, 'wp-cli-failed:eval:exit-1');
      assert.doesNotMatch(error.message, new RegExp(syntheticWordOperand, 'i'));
      return true;
    }
  );

  assert.throws(
    () => runWpCommand([syntheticWordOperand, 'other'], {
      spawnSyncRef: () => ({ status: 1, stderr: '', stdout: '' }),
      wpCli: 'wp-stand-in',
      wpPath: '/tmp/synthetic-wp-path'
    }),
    (error) => {
      assert.ok(error instanceof Error);
      assert.equal(error.message, 'wp-cli-failed:command:exit-1');
      assert.doesNotMatch(error.message, new RegExp(syntheticWordOperand, 'i'));
      return true;
    }
  );

  assert.throws(
    () => runWpCommand(['post', 'list'], {
      spawnSyncRef: () => ({
        error: new Error(`spawn failed ${syntheticSecret}`),
        status: null,
        stderr: '',
        stdout: ''
      }),
      wpCli: 'wp-stand-in',
      wpPath: '/tmp/synthetic-wp-path'
    }),
    (error) => {
      assert.ok(error instanceof Error);
      assert.equal(error.message, 'wp-cli-failed:post-list:exit-error');
      assert.doesNotMatch(error.message, new RegExp(syntheticSecret));
      return true;
    }
  );
});

test('runWpCommand catches synchronous spawnSync throws such as NUL-byte arguments without leaking operands', () => {
  const syntheticNulSecret = 'synthetic-nul-secret-marker\0tail';

  // Exercise Node's real spawnSync synchronous TypeError on NUL-byte argv values.
  assert.throws(
    () => runWpCommand(['eval', syntheticNulSecret], {
      wpCli: 'wp-stand-in',
      wpPath: '/tmp/synthetic-wp-path'
    }),
    (error) => {
      assert.ok(error instanceof Error);
      assert.equal(error.message, 'wp-cli-failed:eval:exit-error');
      assert.equal(error.cause, undefined);
      assert.doesNotMatch(error.message, /synthetic-nul-secret-marker/i);
      assert.doesNotMatch(error.message, /synthetic-wp-path/);
      return true;
    }
  );
});

test('createWpFixtureUser generates a fresh per-test password via stdin when none is supplied', () => {
  let capturedArgs = null;
  let capturedInput = null;

  const user = createWpFixtureUser({
    runWpRef: (args, options) => runWpCommand(args, {
      ...options,
      spawnSyncRef: (_command, argv, spawnOptions) => {
        capturedArgs = argv;
        capturedInput = spawnOptions.input;
        return { status: 0, stderr: '', stdout: '42\n' };
      },
      wpCli: 'wp-stand-in',
      wpPath: '/tmp/synthetic-wp-path'
    }),
    slug: 'fresh-case',
    usernamePrefix: 'admin'
  });

  assert.equal(user.id, '42');
  assert.equal(user.username, 'admin-fresh-case-user');
  assert.match(user.password, /^E2e-[0-9a-f-]+-Aa9!$/u);
  assert.doesNotMatch(capturedArgs.join(' '), new RegExp(user.password));
  assert.equal(JSON.parse(capturedInput).password, user.password);
});

/**
 * Monotonic ratchet of pre-existing `.waitForTimeout(` calls in `tests/e2e/`.
 * Most entries are bounded negative quiet-window assertions (proving no extra
 * network/status event fires); zero new `.waitForTimeout(` calls may be added
 * anywhere under `tests/e2e/`, and existing counts may only shrink.
 */
const LEGACY_WAIT_FOR_TIMEOUT_COUNTS = new Map([
  ['tests/e2e/context-menu/visual-menu-and-thematic-breaks.spec.mjs', 1],
  ['tests/e2e/helpers/context-menu-visual-helpers.mjs', 1],
  ['tests/e2e/helpers/preview-request-evidence.mjs', 2],
  ['tests/e2e/ordinary/editor-core-and-bridge.spec.mjs', 1],
  ['tests/e2e/ordinary/performance-budgets.spec.mjs', 1],
  ['tests/e2e/ordinary/publishing-revisions-and-export.spec.mjs', 1],
  ['tests/e2e/settings-center/shortcuts-and-remote-import.spec.mjs', 2],
  ['tests/e2e/visual/monitor-contracts.spec.mjs', 1],
  ['tests/e2e/wechat-copy/copy-feedback-scenarios.mjs', 1]
]);

/**
 * Documented allowlist for narrow mobile (< 744px) viewport literals inside
 * `tests/e2e/ordinary/` and `tests/e2e/visual/`. Only public published-post
 * reader mobile checks are permitted; routine editor writing tests must stay
 * at >= 744px.
 */
const ALLOWED_NARROW_PUBLIC_READER_VIEWPORTS = new Set([
  'tests/e2e/ordinary/publishing-revisions-and-export.spec.mjs :: 390x844',
  'tests/e2e/ordinary/publishing-revisions-and-export.spec.mjs :: 375x812',
  'tests/e2e/ordinary/publishing-revisions-and-export.spec.mjs :: 320x720'
]);

test('E2E specs do not introduce new page.waitForTimeout() fixed sleeps', () => {
  const e2eFiles = walkE2eMjsFiles(e2eRoot);
  assert.ok(e2eFiles.length > 0, 'expected E2E .mjs files under tests/e2e/');

  const violations = [];
  const observedCounts = new Map();

  for (const filePath of e2eFiles) {
    const relPath = toPosixRepoPath(filePath);
    const code = stripJsComments(readFileSync(filePath, 'utf8'));
    const matches = [...code.matchAll(/\.waitForTimeout\s*\(/gu)];
    if (matches.length === 0) continue;

    observedCounts.set(relPath, matches.length);
    const allowedCount = LEGACY_WAIT_FOR_TIMEOUT_COUNTS.get(relPath) ?? 0;
    if (matches.length > allowedCount) {
      violations.push(
        `${relPath}: found ${matches.length} .waitForTimeout() call(s), exceeding ratchet limit of ${allowedCount}`
      );
    }
  }

  assert.deepEqual(
    violations,
    [],
    `Prohibited fixed-sleep .waitForTimeout() calls in tests/e2e/:\n${violations.join('\n')}`
  );

  const staleAllowlist = [];
  for (const [relPath, allowedCount] of LEGACY_WAIT_FOR_TIMEOUT_COUNTS.entries()) {
    const actualCount = observedCounts.get(relPath) ?? 0;
    if (actualCount < allowedCount) {
      staleAllowlist.push(`${relPath}: actual ${actualCount} < allowlisted ${allowedCount}`);
    }
  }
  assert.deepEqual(
    staleAllowlist,
    [],
    `Shrink or remove cleared entries in LEGACY_WAIT_FOR_TIMEOUT_COUNTS:\n${staleAllowlist.join('\n')}`
  );
});

test('E2E specs never reference live image-hosting provider endpoints', () => {
  const e2eFiles = walkE2eMjsFiles(e2eRoot);
  const liveProviderPattern = /\b(?:r2\.cloudflarestorage\.com|upload\.qiniup\.com|aliyuncs\.com|myqcloud\.com)\b/giu;
  const violations = [];

  for (const filePath of e2eFiles) {
    const relPath = toPosixRepoPath(filePath);
    const source = readFileSync(filePath, 'utf8');
    const matches = [...new Set(source.match(liveProviderPattern) ?? [])];
    if (matches.length > 0) {
      violations.push(`${relPath}: ${matches.join(', ')}`);
    }
  }

  assert.deepEqual(
    violations,
    [],
    `Live image-hosting provider domains are prohibited in tests/e2e/:\n${violations.join('\n')}`
  );
});

test('ordinary and visual E2E suites enforce the >= 744px routine writing viewport policy', () => {
  assert.ok(desktop.width >= 744, 'desktop writing viewport must be >= 744px');
  assert.ok(miniLandscape.width >= 744, 'miniLandscape writing viewport must be >= 744px');
  assert.ok(miniPortrait.width >= 744, 'miniPortrait writing viewport must be >= 744px');
  assert.ok(
    editorWritingViewports.every((viewport) => viewport.width >= 744),
    'every canonical editor writing viewport must be >= 744px'
  );

  const writingDirs = [
    path.join(e2eRoot, 'ordinary'),
    path.join(e2eRoot, 'visual')
  ];
  const writingFiles = writingDirs.flatMap((dir) => walkE2eMjsFiles(dir));
  assert.ok(writingFiles.length > 0, 'expected E2E specs under tests/e2e/ordinary/ and tests/e2e/visual/');

  const directSetViewportPattern =
    /\.setViewportSize\s*\(\s*\{\s*(?:width\s*:\s*(\d+)\s*,\s*height\s*:\s*(\d+)|height\s*:\s*(\d+)\s*,\s*width\s*:\s*(\d+))(?:\s*,)?\s*\}\s*\)/gu;
  const viewportObjectPattern =
    /(?:^|[\s(,\[=])\{\s*(?:width\s*:\s*(\d+)\s*,\s*height\s*:\s*(\d+)|height\s*:\s*(\d+)\s*,\s*width\s*:\s*(\d+))(?:\s*,)?\s*\}/gu;

  const violations = [];
  const observedAllowed = new Set();

  for (const filePath of writingFiles) {
    const relPath = toPosixRepoPath(filePath);
    const code = stripJsComments(readFileSync(filePath, 'utf8'));

    const recordCandidate = (width, height, sourceLabel) => {
      if (width >= 744) return;
      const key = `${relPath} :: ${width}x${height}`;
      if (ALLOWED_NARROW_PUBLIC_READER_VIEWPORTS.has(key)) {
        observedAllowed.add(key);
        return;
      }
      violations.push(`${key} (${sourceLabel})`);
    };

    for (const match of code.matchAll(directSetViewportPattern)) {
      const width = Number(match[1] ?? match[4]);
      const height = Number(match[2] ?? match[3]);
      recordCandidate(width, height, 'direct setViewportSize');
    }

    for (const match of code.matchAll(viewportObjectPattern)) {
      const width = Number(match[1] ?? match[4]);
      const height = Number(match[2] ?? match[3]);
      // Ignore small UI bounding-box measurements (e.g. button/icon fixtures < 200px).
      if (width < 200 || height < 200) continue;
      recordCandidate(width, height, 'viewport literal');
    }
  }

  assert.deepEqual(
    violations,
    [],
    `Narrow (< 744px) writing viewports are prohibited in tests/e2e/ordinary/ and tests/e2e/visual/:\n${violations.join('\n')}`
  );
  assert.deepEqual(
    [...ALLOWED_NARROW_PUBLIC_READER_VIEWPORTS].filter((key) => !observedAllowed.has(key)),
    [],
    'Stale entries remain in ALLOWED_NARROW_PUBLIC_READER_VIEWPORTS'
  );
});
