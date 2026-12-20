import assert from 'node:assert/strict';
import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import test from 'node:test';

import {
  ALLOWED_RUNTIME_SPDX_LICENSES,
  assertAllowedRuntimeLicense,
  assertProductionDependenciesCovered,
  bundledFrontendRows,
  bundledFrontendPackages,
  checkNotice,
  composerRows,
  frontendRows,
  isAllowedRuntimeLicense,
  renderNotices
} from '../../scripts/third-party-notices.mjs';

const repoRoot = new URL('../..', import.meta.url).pathname;

function makeTempRoot() {
  return mkdtempSync(join(tmpdir(), 'easymde-notices-'));
}

function writeJson(root, path, value) {
  const target = join(root, path);
  mkdirSync(dirname(target), { recursive: true });
  writeFileSync(target, JSON.stringify(value));
}

test('Composer runtime notices use explicit package purposes', () => {
  const rows = composerRows(repoRoot);

  assert.notEqual(rows.length, 0);
  rows.forEach((row) => {
    assert.notEqual(row.purpose, 'Runtime Composer dependency.');
    assert.match(row.notice, /^vendor\//);
  });
});

test('Composer runtime notices fail when a package lacks a purpose mapping', () => {
  const root = makeTempRoot();

  try {
    writeJson(root, 'composer.lock', {
      packages: [
        {
          name: 'example/runtime-package',
          version: '1.0.0',
          license: ['MIT']
        }
      ]
    });

    assert.throws(
      () => composerRows(root),
      /Missing purpose entry for Composer package example\/runtime-package/
    );
  } finally {
    rmSync(root, { recursive: true, force: true });
  }
});

test('compiled Markdown parser packages have explicit notice ownership', () => {
  assert.ok(Object.hasOwn(bundledFrontendPackages, '@codemirror/lang-markdown'));
  assert.ok(Object.hasOwn(bundledFrontendPackages, '@lezer/markdown'));
  assert.ok(Object.hasOwn(bundledFrontendPackages, 'mermaid'));
});

test('project license agrees across WordPress, Composer and npm', () => {
  const read = (path) => readFileSync(join(repoRoot, path), 'utf8');
  const name = 'EasyMDE-MITNC-1.0';
  const id = `LicenseRef-${name}`;
  assert.ok(read('LICENSE').includes(`SPDX-License-Identifier: ${id}\n`));
  assert.equal(JSON.parse(read('composer.json')).license, id);
  for (const file of ['easymde.php', 'readme.txt']) {
    assert.ok(read(file).includes(`License: ${name}\n`), file);
    assert.ok(read(file).includes('License URI: https://github.com/tao-xiaoxin/EasyMDE/blob/main/LICENSE\n'), file);
  }
  assert.equal(JSON.parse(read('package.json')).license, 'SEE LICENSE IN LICENSE');
  assert.equal(JSON.parse(read('package-lock.json')).packages[''].license, 'SEE LICENSE IN LICENSE');
});

test('notices preserve the Mdmdt and upstream MITNC licenses separately from the project grant', () => {
  const notices = renderNotices(repoRoot);
  for (const name of ['mdmdt', 'mitnc']) {
    const text = readFileSync(join(repoRoot, `scripts/vendor-licenses/${name}-LICENSE`), 'utf8');
    assert.ok(notices.includes(text.trim()), name);
  }
});

test('generated Unicode case-fold data retains its license in compiled runtime notices', () => {
  const notices = renderNotices(repoRoot);
  const license = readFileSync(join(repoRoot, 'scripts/vendor-licenses/unicode-LICENSE'), 'utf8').trim();
  assert.match(notices, /## Unicode Character Database/);
  assert.ok(notices.includes(license));
});

test('compiled code-indentation parsers keep their own upstream notices', () => {
  // The engine behind detached code formatting imports these language packages,
  // which compile their parsers into the release bundle. Derive the required
  // parsers from those real imports and the locked dependency edges, then read
  // the committed notice artifact and each installed upstream LICENSE, so a
  // parser added without a notice fails here instead of silently shipping.
  const indentationSource = readFileSync(
    join(repoRoot, 'frontend/src/features/editor-context-menu/editor-code-indentation.ts'),
    'utf8'
  );
  const languagePackages = [...new Set(
    [...indentationSource.matchAll(/['"](@codemirror\/lang-[a-z]+)['"]/g)].map((match) => match[1])
  )];
  const lock = JSON.parse(readFileSync(join(repoRoot, 'package-lock.json'), 'utf8'));
  const requiredPackages = new Set(languagePackages);

  for (const languagePackage of languagePackages) {
    const metadata = lock.packages[`node_modules/${languagePackage}`];
    assert.ok(metadata, `missing ${languagePackage} in package-lock.json`);
    for (const dependency of Object.keys(metadata.dependencies || {})) {
      if (dependency.startsWith('@lezer/') || '@codemirror/autocomplete' === dependency) {
        requiredPackages.add(dependency);
      }
    }
  }

  assert.ok(requiredPackages.size > languagePackages.length);
  const notices = readFileSync(join(repoRoot, 'THIRD-PARTY-NOTICES.md'), 'utf8');

  for (const name of requiredPackages) {
    assert.ok(
      Object.hasOwn(bundledFrontendPackages, name),
      `missing bundled notice ownership for ${name}`
    );
    const license = readFileSync(join(repoRoot, 'node_modules', name, 'LICENSE'), 'utf8');
    assert.match(license, /Permission is hereby granted, free of charge/);
    assert.ok(notices.includes(`### ${name}\n`), `missing notice section for ${name}`);
    assert.ok(notices.includes(license.trim()), `missing upstream license text for ${name}`);
  }
});

test('compiled frontend notices describe all production browser bundles', () => {
  const notices = renderNotices(repoRoot);

  assert.match(
    notices,
    /These packages are compiled into production browser bundles\. Their required license notices follow\./
  );
  for (const { name } of bundledFrontendRows(repoRoot)) {
    assert.ok(notices.includes(name), `missing notice row for ${name}`);
  }
  assert.doesNotMatch(
    notices,
    /These packages are compiled into the production WordPress Editor entry\./
  );
});

test('every production package.json dependency is mapped to frontendRuntimeAssets or bundledFrontendPackages', () => {
  assert.doesNotThrow(() => assertProductionDependenciesCovered(repoRoot));
  assert.doesNotThrow(() => checkNotice(repoRoot));

  const root = makeTempRoot();
  try {
    writeJson(root, 'package.json', {
      dependencies: {
        mermaid: '10.9.6',
        'untracked-runtime-pkg': '1.0.0'
      }
    });

    assert.throws(
      () => assertProductionDependenciesCovered(root),
      /Production package\.json dependencies must be accounted for[\s\S]*untracked-runtime-pkg/
    );
  } finally {
    rmSync(root, { recursive: true, force: true });
  }
});

test('Composer and npm runtime licenses enforce the explicit SPDX allowlist', () => {
  assert.deepEqual(
    [...ALLOWED_RUNTIME_SPDX_LICENSES],
    ['MIT', 'ISC', 'BSD-2-Clause', 'BSD-3-Clause', 'Apache-2.0', 'OFL-1.1']
  );

  assert.equal(isAllowedRuntimeLicense('MIT'), true);
  assert.equal(isAllowedRuntimeLicense('ISC'), true);
  assert.equal(isAllowedRuntimeLicense('BSD-2-Clause'), true);
  assert.equal(isAllowedRuntimeLicense('BSD-3-Clause'), true);
  assert.equal(isAllowedRuntimeLicense('Apache-2.0'), true);
  assert.equal(isAllowedRuntimeLicense('OFL-1.1'), true);
  assert.equal(isAllowedRuntimeLicense(['BSD-3-Clause', 'GPL-2.0-only', 'GPL-3.0-only']), true);
  assert.equal(isAllowedRuntimeLicense('(MIT OR Apache-2.0)'), true);
  assert.equal(isAllowedRuntimeLicense('Font data: SIL OFL-1.1; generator: MIT'), true);

  assert.equal(isAllowedRuntimeLicense('GPL-3.0-only'), false);
  assert.equal(isAllowedRuntimeLicense('AGPL-3.0-only'), false);
  assert.equal(isAllowedRuntimeLicense('UNLICENSED'), false);
  assert.equal(isAllowedRuntimeLicense(['GPL-3.0-only']), false);
  assert.equal(isAllowedRuntimeLicense('MIT AND GPL-3.0-only'), false);
  assert.equal(isAllowedRuntimeLicense('Font data: SIL OFL-1.1; generator: GPL-3.0-only'), false);
  assert.equal(isAllowedRuntimeLicense(''), false);
  assert.equal(isAllowedRuntimeLicense(undefined), false);

  assert.throws(
    () => assertAllowedRuntimeLicense('example/gpl-pkg', 'GPL-3.0-only'),
    /Disallowed runtime license for example\/gpl-pkg/
  );

  // Composer lock entry with disallowed license fails.
  const composerRoot = makeTempRoot();
  try {
    writeJson(composerRoot, 'composer.lock', {
      packages: [
        {
          name: 'league/commonmark',
          version: '2.8.2',
          license: ['GPL-3.0-only']
        }
      ]
    });

    assert.throws(
      () => composerRows(composerRoot),
      /Disallowed runtime license for league\/commonmark/
    );
  } finally {
    rmSync(composerRoot, { recursive: true, force: true });
  }

  // Bundled npm lock entry with disallowed license fails.
  const npmRoot = makeTempRoot();
  try {
    const lock = JSON.parse(readFileSync(join(repoRoot, 'package-lock.json'), 'utf8'));
    lock.packages['node_modules/mermaid'] = {
      ...lock.packages['node_modules/mermaid'],
      license: 'GPL-3.0-only'
    };
    writeJson(npmRoot, 'package-lock.json', lock);

    assert.throws(
      () => bundledFrontendRows(npmRoot),
      /Disallowed runtime license for mermaid/
    );
  } finally {
    rmSync(npmRoot, { recursive: true, force: true });
  }
});
