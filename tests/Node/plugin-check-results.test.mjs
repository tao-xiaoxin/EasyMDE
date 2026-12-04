import assert from 'node:assert/strict';
import { mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { spawnSync } from 'node:child_process';
import test from 'node:test';

import {
  ACCEPTED_PLUGIN_CHECK_WARNINGS,
  getUnexpectedPluginCheckWarnings,
  hasPluginCheckErrors,
  hasPluginCheckFailures,
  isAcceptedPluginCheckWarning,
  parsePluginCheckOutput
} from '../../scripts/plugin-check-results.mjs';

const repoRoot = new URL('../..', import.meta.url).pathname;
const scriptPath = join(repoRoot, 'scripts/plugin-check-results.mjs');

const allowlistedWarnings = [
  {
    file: 'THIRD-PARTY-NOTICES.md',
    line: 0,
    code: 'unexpected_markdown_file',
    type: 'WARNING',
    message: 'Unexpected markdown file THIRD-PARTY-NOTICES.md.'
  },
  {
    file: 'UPGRADING.md',
    line: 0,
    code: 'unexpected_markdown_file',
    type: 'WARNING',
    message: 'Unexpected markdown file UPGRADING.md.'
  },
  {
    file: 'src/Plugin.php',
    line: 71,
    code: 'PluginCheck.CodeAnalysis.DiscouragedFunctions.load_plugin_textdomainFound',
    type: 'WARNING',
    message: 'load_plugin_textdomain() has been discouraged since WordPress version 4.6.'
  }
];

test('Plugin Check parser accepts the success output used for clean runs', () => {
  const results = parsePluginCheckOutput('Success: Checks complete. No errors found.\n');

  assert.deepEqual(results, {
    pass: true,
    errors: [],
    warnings: []
  });
  assert.equal(hasPluginCheckErrors(results), false);
  assert.equal(hasPluginCheckFailures(results), false);
});

test('Plugin Check parser detects legacy machine-readable error rows', () => {
  const results = parsePluginCheckOutput(JSON.stringify([
    {
      file: 'easymde.php',
      line: 12,
      code: 'Example.Error',
      type: 'ERROR',
      message: 'Example failure.'
    }
  ]));

  assert.equal(hasPluginCheckErrors(results), true);
  assert.equal(hasPluginCheckFailures(results), true);
});

test('Plugin Check parser accepts strict-json error and warning arrays', () => {
  const results = parsePluginCheckOutput(JSON.stringify({
    pass: false,
    errors: [
      {
        file: 'easymde.php',
        line: 12,
        code: 'Example.Error',
        type: 'ERROR',
        message: 'Example failure.'
      }
    ],
    warnings: [
      {
        file: 'readme.txt',
        line: 1,
        code: 'Example.Warning',
        type: 'WARNING',
        message: 'Example warning.'
      }
    ]
  }));

  assert.equal(hasPluginCheckErrors(results), true);
  assert.equal(hasPluginCheckFailures(results), true);
  assert.equal(getUnexpectedPluginCheckWarnings(results).length, 1);
});

test('Plugin Check parser allows only documented accepted warnings in strict-json output', () => {
  assert.ok(ACCEPTED_PLUGIN_CHECK_WARNINGS.length >= 2);

  const acceptedResults = parsePluginCheckOutput(JSON.stringify({
    pass: true,
    errors: [],
    warnings: allowlistedWarnings
  }));

  assert.equal(hasPluginCheckErrors(acceptedResults), false);
  assert.deepEqual(getUnexpectedPluginCheckWarnings(acceptedResults), []);
  assert.equal(hasPluginCheckFailures(acceptedResults), false);

  // Also accepts bare code name and plugin-prefixed path normalization.
  assert.equal(
    isAcceptedPluginCheckWarning({
      file: '/tmp/wp/wp-content/plugins/easymde/src/Plugin.php',
      code: 'load_plugin_textdomainFound',
      type: 'WARNING'
    }),
    true
  );
  assert.equal(
    isAcceptedPluginCheckWarning({
      file: 'easymde/THIRD-PARTY-NOTICES.md',
      code: 'unexpected_markdown_file',
      type: 'WARNING'
    }),
    true
  );
});

test('Plugin Check parser flags unallowlisted warnings in strict-json and legacy rows', () => {
  const strictResults = parsePluginCheckOutput(JSON.stringify({
    pass: true,
    errors: [],
    warnings: [
      ...allowlistedWarnings,
      {
        file: 'readme.txt',
        line: 1,
        code: 'Example.Warning',
        type: 'WARNING',
        message: 'Example warning.'
      },
      {
        file: 'EXTRA.md',
        line: 0,
        code: 'unexpected_markdown_file',
        type: 'WARNING',
        message: 'Unexpected extra markdown file.'
      },
      {
        file: 'src/Admin/Other.php',
        line: 42,
        code: 'PluginCheck.CodeAnalysis.DiscouragedFunctions.load_plugin_textdomainFound',
        type: 'WARNING',
        message: 'Unexpected second load_plugin_textdomain() call.'
      }
    ]
  }));

  assert.equal(hasPluginCheckErrors(strictResults), false);
  assert.equal(getUnexpectedPluginCheckWarnings(strictResults).length, 3);
  assert.equal(hasPluginCheckFailures(strictResults), true);

  const legacyAccepted = parsePluginCheckOutput(JSON.stringify(allowlistedWarnings));
  assert.equal(legacyAccepted.pass, true);
  assert.equal(hasPluginCheckFailures(legacyAccepted), false);

  const legacyUnexpected = parsePluginCheckOutput(JSON.stringify([
    {
      file: 'readme.txt',
      line: 1,
      code: 'Example.Warning',
      type: 'WARNING',
      message: 'Example warning.'
    }
  ]));
  assert.equal(legacyUnexpected.pass, true);
  assert.equal(hasPluginCheckErrors(legacyUnexpected), false);
  assert.equal(hasPluginCheckFailures(legacyUnexpected), true);
});

test('Plugin Check parser rejects table output so errors cannot pass silently', () => {
  assert.throws(
    () => parsePluginCheckOutput('| file | line | type |\n| easymde.php | 1 | ERROR |'),
    /machine-readable JSON/
  );
});

test('Plugin Check CLI exits cleanly when only allowlisted warnings exist even if wp exits non-zero', () => {
  const root = mkdtempSync(join(tmpdir(), 'easymde-plugin-check-'));

  try {
    const outputPath = join(root, 'plugin-check.json');
    writeFileSync(outputPath, JSON.stringify({
      pass: true,
      errors: [],
      warnings: allowlistedWarnings
    }));

    const result = spawnSync(process.execPath, [scriptPath, outputPath, '1'], {
      encoding: 'utf8'
    });

    assert.equal(result.status, 0, result.stderr);
  } finally {
    rmSync(root, { recursive: true, force: true });
  }
});

test('Plugin Check CLI exits cleanly when Plugin Check 2.x strict-json contains only warnings without file fields', () => {
  const root = mkdtempSync(join(tmpdir(), 'easymde-plugin-check-'));

  try {
    const outputPath = join(root, 'plugin-check.json');
    writeFileSync(outputPath, JSON.stringify([
      {
        line: 0,
        column: 0,
        type: 'WARNING',
        code: 'unexpected_markdown_file',
        message: 'Unexpected markdown file "UPGRADING.md" detected in plugin root.',
        docs: ''
      },
      {
        line: 116,
        column: 50,
        type: 'WARNING',
        code: 'WordPress.Security.ValidatedSanitizedInput.InputNotSanitized',
        message: 'Detected usage of a non-sanitized input variable.',
        docs: ''
      }
    ]));

    const result = spawnSync(process.execPath, [scriptPath, outputPath, '1'], {
      encoding: 'utf8'
    });

    assert.equal(result.status, 0, result.stderr);
  } finally {
    rmSync(root, { recursive: true, force: true });
  }
});

test('Plugin Check CLI fails when strict-json contains errors', () => {
  const root = mkdtempSync(join(tmpdir(), 'easymde-plugin-check-'));

  try {
    const outputPath = join(root, 'plugin-check.json');
    writeFileSync(outputPath, JSON.stringify({
      pass: false,
      errors: [
        {
          file: 'easymde.php',
          line: 12,
          code: 'Example.Error',
          type: 'ERROR',
          message: 'Error fixture.'
        }
      ],
      warnings: []
    }));

    const result = spawnSync(process.execPath, [scriptPath, outputPath, '1'], {
      encoding: 'utf8'
    });

    assert.equal(result.status, 1);
    assert.match(result.stderr, /ERROR rows/);
    assert.match(result.stderr, /Example\.Error/);
  } finally {
    rmSync(root, { recursive: true, force: true });
  }
});
