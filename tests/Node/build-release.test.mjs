import assert from 'node:assert/strict';
import {
  cpSync,
  existsSync,
  mkdirSync,
  mkdtempSync,
  readFileSync,
  readdirSync,
  rmSync,
  writeFileSync
} from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import test from 'node:test';

import {
  frontendRuntimeAssets,
  frontendRuntimeReleaseRequirements,
  prepareFrontendAssets
} from '../../scripts/frontend-runtime-assets.mjs';
import {
  buildRelease,
  collectReleaseRequirements,
  findMissingReleaseRequirements,
  findVersionMismatches,
  readReleaseVersions,
  readReleaseVersionsFromSources,
  releaseZipPath,
  shouldCopyReleaseFile
} from '../../scripts/build-release.mjs';
import {
  bundledFrontendLicensePaths,
  bundledFrontendPackages,
  renderNotices
} from '../../scripts/third-party-notices.mjs';

const repoRoot = dirname(dirname(dirname(fileURLToPath(import.meta.url))));
const scriptPath = join(repoRoot, 'scripts/build-release.mjs');

function makeTempRoot() {
  return mkdtempSync(join(tmpdir(), 'easymde-release-'));
}

function writeText(root, path, content = 'fixture') {
  const target = join(root, path);
  mkdirSync(dirname(target), { recursive: true });
  writeFileSync(target, content);
}

function isCaseSensitiveFilesystem(root) {
  const probePath = join(root, 'case-sensitivity-probe');

  writeFileSync(probePath, 'probe');

  try {
    return !existsSync(join(root, 'CASE-SENSITIVITY-PROBE'));
  } finally {
    rmSync(probePath, { force: true });
  }
}

function createRegistryFiles(root) {
  writeText(
    root,
    'src/Theme/ArticleThemeRegistry.php',
    "<?php\nreturn 'assets/themes/article/default.css';\n"
  );
  writeText(
    root,
    'src/Theme/CodeThemeRegistry.php',
    [
      '<?php',
      'return array(',
      "'assets/themes/code/wechat-inspired.css',",
      "'assets/vendor/highlight/styles/github.min.css',",
      "'assets/vendor/highlight/styles/github-dark.min.css',",
      "'assets/vendor/highlight/styles/atom-one-dark.min.css',",
      "'assets/vendor/highlight/styles/monokai.min.css',",
      "'assets/vendor/highlight/styles/vs2015.min.css'",
      ');'
    ].join('\n')
  );
}

function createAssetSourceFiles(root) {
  writeText(
    root,
    'src/Admin/AdminAssets.php',
    [
      '<?php',
      "Asset::url( 'assets/css/admin/toolbar.css' );",
      "Asset::url( 'assets/css/admin/popover.css' );",
      "Asset::url( 'assets/css/admin/editor.css' );"
    ].join('\n')
  );
  writeText(
    root,
    'src/Frontend/FrontendAssets.php',
    [
    '<?php',
      "Asset::url( 'assets/css/frontend/base.css' );",
      "Asset::url( 'assets/css/frontend/code-frame.css' );",
      "Asset::url( 'assets/css/frontend/code-copy.css' );",
      "Asset::url( 'assets/vendor/highlight/highlight.min.js' );",
      "Asset::url( 'assets/css/frontend/math.css' );",
      "Asset::url( 'assets/vendor/katex/katex.min.css' );",
      "Asset::url( 'assets/vendor/katex/katex.min.js' );",
      "Asset::url( 'assets/css/frontend/toc.css' );",
    ].join('\n')
  );
}

function createComposerLock(root) {
  writeText(
    root,
    'composer.lock',
    JSON.stringify({
      packages: [
        { name: 'league/commonmark', license: ['BSD-3-Clause'] },
        { name: 'sabberworm/php-css-parser', license: ['MIT'] }
      ]
    })
  );
}

function createVersionFiles(root, version = '0.1.7') {
  writeText(
    root,
    'easymde.php',
    `<?php\n/**\n * Plugin Name: EasyMDE\n * Version: ${version}\n */\ndefine('EASYMDE_VERSION', '${version}');\n`
  );
  writeText(root, 'readme.txt', `=== EasyMDE ===\nStable tag: ${version}\n`);
  writeText(root, 'package.json', JSON.stringify({ version }));
  writeText(
    root,
    'package-lock.json',
    JSON.stringify({
      name: 'easymde',
      version,
      packages: {
        '': {
          version
        }
      }
    })
  );
}

function createFrontendAssetSources(root) {
  const packageJsonPath = join(root, 'package.json');
  const packageJson = JSON.parse(readFileSync(packageJsonPath, 'utf8'));
  const dependencies = {};
  const packages = {
    '': {
      version: packageJson.version,
      dependencies
    }
  };

  for (const component of frontendRuntimeAssets) {
    if (component.packageName) {
      dependencies[component.packageName] = '^1.0.0';
      packages[`node_modules/${component.packageName}`] = {
        version: '1.0.0',
        resolved: `https://registry.npmjs.org/${component.packageName}/fixture.tgz`,
        license: 'MIT'
      };
    }

    for (const copy of component.copies || []) {
      if ('directory' === copy.type) {
        if (component.id === 'katex') {
          mkdirSync(join(root, copy.source), { recursive: true });
          cpSync(
            join(repoRoot, 'node_modules/katex/dist/fonts/KaTeX_Main-Regular.ttf'),
            join(root, `${copy.source}/KaTeX_Main-Regular.ttf`)
          );
        } else {
          writeText(root, `${copy.source}/fixture.woff2`, `source:${copy.source}/fixture.woff2`);
        }
      } else if (copy.transform) {
        // Transformed copies (scoped Highlight.js themes) must be valid CSS.
        writeText(root, copy.source, `/* source:${copy.source} */.hljs{color:#000}`);
      } else {
        writeText(root, copy.source, `source:${copy.source}`);
      }
    }

    for (const requirement of component.requiredPaths || []) {
      if ('file' === requirement.type) {
        writeText(root, requirement.path);
        continue;
      }

      mkdirSync(join(root, requirement.path), { recursive: true });
      if ('non-empty-dir' === requirement.type) {
        writeText(root, `${requirement.path}/fixture`);
      }
    }

    if (component.embeddedIconMap) {
      for (const icon of component.embeddedIconMap.icons) {
        writeText(
          root,
          `${component.embeddedIconMap.sourceDirectory}/${icon.source}.svg`,
          [
            '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24">',
            `  <path d="${icon.source}" />`,
            '</svg>',
            ''
          ].join('\n')
        );
      }
      writeText(
        root,
        component.embeddedIconMap.destination,
        [
          component.embeddedIconMap.startMarker,
          '    var ICON_NODES = {};',
          component.embeddedIconMap.endMarker,
          ''
        ].join('\n')
      );
    }

    if (!(component.copies || []).length) {
      writeText(root, component.noticeLocation, `notice:${component.id}`);
    }
  }

  packageJson.dependencies = dependencies;
  for (const packageName of Object.keys(bundledFrontendPackages)) {
    packages[`node_modules/${packageName}`] = {
      version: '1.0.0',
      resolved: `https://registry.npmjs.org/${packageName}/fixture.tgz`,
      license: 'MIT'
    };
    const licensePath =
      bundledFrontendLicensePaths[packageName] || `node_modules/${packageName}/LICENSE`;
    writeText(
      root,
      licensePath,
      `MIT License\n\nCopyright fixture for ${packageName}\n\nPermission is hereby granted, free of charge, to any person obtaining a copy\nof this software and associated documentation files (the "Software"), to deal\nin the Software without restriction.\n`
    );
  }
  writeText(
    root,
    'scripts/vendor-licenses/mermaid-LICENSE',
    'MIT License\n\nCopyright fixture for mermaid\n'
  );
  writeText(
    root,
    'scripts/vendor-licenses/unicode-LICENSE',
    'Unicode License\n\nCopyright fixture for unicode data files\n'
  );
  for (const name of ['mdmdt', 'mitnc']) {
    const path = `scripts/vendor-licenses/${name}-LICENSE`;
    cpSync(join(repoRoot, path), join(root, path));
  }
  writeFileSync(packageJsonPath, JSON.stringify(packageJson));
  writeText(
    root,
    'package-lock.json',
    JSON.stringify({
      name: packageJson.name || 'easymde',
      version: packageJson.version,
      packages
    })
  );
  prepareFrontendAssets(root);
}

function initializeFixtureRepository(root) {
  const init = spawnSync('git', ['init'], { cwd: root, encoding: 'utf8' });
  assert.equal(init.status, 0, init.stderr);

  const assetPaths = [
    ...new Set(
      frontendRuntimeReleaseRequirements().map((requirement) => requirement.path)
    )
  ];
  const add = spawnSync(
    'git',
    ['add', '--', ...assetPaths],
    { cwd: root, encoding: 'utf8' }
  );
  assert.equal(add.status, 0, add.stderr);
}

function createCompleteFixture(root) {
  createVersionFiles(root);
  createRegistryFiles(root);
  createAssetSourceFiles(root);
  createComposerLock(root);
  createFrontendAssetSources(root);
  const frontendEntry = 'frontend/src/entrypoints/admin-editor.tsx';
  const frontendScript = 'assets/admin-editor-fixture.js';
  const frontendMetadata = 'assets/admin-editor-fixture.asset.php';
  const wechatPngEncoderWorkerSource = 'frontend/src/integrations/browser/wechat/wechat-png-encoder.worker.ts';
  const wechatPngEncoderWorkerScript = 'assets/wechat-png-encoder-fixture.js';
  const frontendDynamicSource = 'frontend/src/integrations/browser/wechat/create-browser-wechat-clipboard.ts';
  const frontendChunk = 'assets/admin-editor-chunk-fixture.js';
  const adminEditorLoaderEntry = 'frontend/src/entrypoints/admin-editor-loader.ts';
  const adminEditorLoaderScript = 'assets/admin-editor-loader-fixture.js';
  const adminEditorLoaderMetadata = 'assets/admin-editor-loader-fixture.asset.php';
  const codeCopyEntry = 'frontend/src/entrypoints/frontend-code-copy.ts';
  const codeCopyScript = 'assets/frontend-code-copy-fixture.js';
  const codeCopyMetadata = 'assets/frontend-code-copy-fixture.asset.php';
  const settingsEntry = 'frontend/src/entrypoints/settings-center.tsx';
  const settingsScript = 'assets/settings-center-fixture.js';
  const settingsMetadata = 'assets/settings-center-fixture.asset.php';
  const enhancementsEntry = 'frontend/src/entrypoints/frontend-enhancements.ts';
  const enhancementsScript = 'assets/frontend-enhancements-fixture.js';
  const enhancementsMetadata = 'assets/frontend-enhancements-fixture.asset.php';
  const bootstrapEntry = 'frontend/src/entrypoints/frontend-bootstrap.ts';
  const bootstrapScript = 'assets/frontend-bootstrap-fixture.js';
  const bootstrapMetadata = 'assets/frontend-bootstrap-fixture.asset.php';
  const mermaidEntry = 'frontend/src/entrypoints/frontend-mermaid-runtime.ts';
  const mermaidScript = 'assets/frontend-mermaid-fixture.js';
  const mermaidMetadata = 'assets/frontend-mermaid-fixture.asset.php';
  const mediaPickerEntry = 'frontend/src/entrypoints/media-picker-bridge.ts';
  const mediaPickerScript = 'assets/media-picker-bridge-fixture.js';
  const mediaPickerMetadata = 'assets/media-picker-bridge-fixture.asset.php';
  const editorBlockIndexWorkerEntry = 'frontend/src/entrypoints/editor-block-index-worker.ts';
  const editorBlockIndexWorkerScript = 'assets/editor-block-index-worker-fixture.js';
  const editorBlockIndexWorkerMetadata = 'assets/editor-block-index-worker-fixture.asset.php';

  writeText(
    root,
    'assets/build/manifest.json',
    JSON.stringify({
      [frontendEntry]: {
        dynamicImports: [frontendDynamicSource],
        file: frontendScript,
        isEntry: true,
        src: frontendEntry
      },
      [wechatPngEncoderWorkerSource]: {
        file: wechatPngEncoderWorkerScript,
        isEntry: false,
        src: wechatPngEncoderWorkerSource
      },
      [frontendDynamicSource]: {
        file: frontendChunk,
        isDynamicEntry: true,
        src: frontendDynamicSource
      }
    })
  );
  writeText(
    root,
    'assets/build/wordpress-manifest.json',
    JSON.stringify({
      schemaVersion: 1,
      entries: {
        [frontendEntry]: {
          handle: 'easymde-admin-editor-toolbar',
          file: frontendScript,
          asset: frontendMetadata,
          moduleFormat: 'esm',
          dependencies: ['wp-api-fetch', 'wp-element', 'wp-hooks', 'wp-i18n'],
          resources: [wechatPngEncoderWorkerScript],
          chunks: [frontendChunk]
        }
      }
    })
  );
  writeText(root, `assets/build/${frontendScript}`, 'window.EasyMDEEditorRootBootstrap = {};\n');
  writeText(root, `assets/build/${wechatPngEncoderWorkerScript}`, 'self.onmessage = () => {};\n');
  writeText(root, `assets/build/${frontendChunk}`, 'export const chunkFixture = true;\n');
  writeText(
    root,
    `assets/build/${frontendMetadata}`,
    "<?php return array( 'dependencies' => array( 'wp-api-fetch', 'wp-element', 'wp-hooks', 'wp-i18n' ), 'version' => '0123456789abcdef' );\n"
  );
  writeText(
    root,
    'assets/build/admin-editor-loader/manifest.json',
    JSON.stringify({
      [adminEditorLoaderEntry]: {
        file: adminEditorLoaderScript,
        isEntry: true,
        src: adminEditorLoaderEntry
      }
    })
  );
  writeText(
    root,
    'assets/build/admin-editor-loader/wordpress-manifest.json',
    JSON.stringify({
      schemaVersion: 1,
      entries: {
        [adminEditorLoaderEntry]: {
          handle: 'easymde-admin-editor-toolbar',
          file: adminEditorLoaderScript,
          asset: adminEditorLoaderMetadata,
          dependencies: ['wp-api-fetch', 'wp-element', 'wp-hooks', 'wp-i18n'],
          resources: []
        }
      }
    })
  );
  writeText(
    root,
    `assets/build/admin-editor-loader/${adminEditorLoaderScript}`,
    'fetchPriority; MutationObserver; pagehide; EasyMDEAdminEditorLoaderBootstrap;\n'
  );
  writeText(
    root,
    `assets/build/admin-editor-loader/${adminEditorLoaderMetadata}`,
    "<?php return array( 'dependencies' => array( 'wp-api-fetch', 'wp-element', 'wp-hooks', 'wp-i18n' ), 'version' => 'fedcba9876543210' );\n"
  );
  writeText(
    root,
    'assets/build/code-copy/manifest.json',
    JSON.stringify({
      [codeCopyEntry]: {
        file: codeCopyScript,
        isEntry: true,
        src: codeCopyEntry
      }
    })
  );
  writeText(
    root,
    'assets/build/code-copy/wordpress-manifest.json',
    JSON.stringify({
      schemaVersion: 1,
      entries: {
        [codeCopyEntry]: {
          handle: 'easymde-code-copy',
          file: codeCopyScript,
          asset: codeCopyMetadata,
          dependencies: [],
          resources: []
        }
      }
    })
  );
  writeText(root, `assets/build/code-copy/${codeCopyScript}`, 'window.addEventListener("pagehide", function () {});\n');
  writeText(
    root,
    `assets/build/code-copy/${codeCopyMetadata}`,
    "<?php return array( 'dependencies' => array(), 'version' => 'fedcba9876543210' );\n"
  );

  for (const build of [
    {
      root: 'assets/build/frontend-enhancements',
      entry: enhancementsEntry,
      script: enhancementsScript,
      metadata: enhancementsMetadata,
      handle: 'easymde-enhancements',
      source: 'window.EasyMDEEnhancements = { enhance: function () {} }; window.EasyMDEMathRenderer = {}; window.EasyMDEMermaidRenderer = {};\n'
    },
    {
      root: 'assets/build/frontend-bootstrap',
      entry: bootstrapEntry,
      script: bootstrapScript,
      metadata: bootstrapMetadata,
      handle: 'easymde-frontend',
      source: 'document.addEventListener("DOMContentLoaded", function () {});\n'
    },
    {
      root: 'assets/build/frontend-mermaid',
      entry: mermaidEntry,
      script: mermaidScript,
      metadata: mermaidMetadata,
      handle: 'easymde-mermaid',
      source: 'window.mermaid = { initialize: function () {}, render: async function () { return { svg: "" }; } };\n'
    },
    {
      root: 'assets/build/settings-center',
      entry: settingsEntry,
      script: settingsScript,
      metadata: settingsMetadata,
      handle: 'easymde-admin-settings-center',
      dependencies: ['wp-element'],
      source: 'window.EasyMDESettingsCenterBootstrap = {};\n'
    },
    {
      root: 'assets/build/media-picker',
      entry: mediaPickerEntry,
      script: mediaPickerScript,
      metadata: mediaPickerMetadata,
      handle: 'easymde-media-picker-bridge',
      dependencies: ['media-editor'],
      source: 'window.EasyMDEMediaPickerBridge = {}; easymde-media-picker-connect;\n'
    },
    {
      root: 'assets/build/editor-block-index-worker',
      entry: editorBlockIndexWorkerEntry,
      script: editorBlockIndexWorkerScript,
      metadata: editorBlockIndexWorkerMetadata,
      handle: 'easymde-editor-block-index-worker',
      source: 'editor-block-index; createEditorMarkdownBlockIndex;\n'
    }
  ]) {
    writeText(
      root,
      `${build.root}/manifest.json`,
      JSON.stringify({
        [build.entry]: {
          file: build.script,
          isEntry: true,
          src: build.entry
        }
      })
    );
    writeText(
      root,
      `${build.root}/wordpress-manifest.json`,
      JSON.stringify({
        schemaVersion: 1,
        entries: {
          [build.entry]: {
            handle: build.handle,
            file: build.script,
            asset: build.metadata,
            dependencies: build.dependencies || [],
            resources: []
          }
        }
      })
    );
    writeText(root, `${build.root}/${build.script}`, build.source);
    writeText(
      root,
      `${build.root}/${build.metadata}`,
      `<?php return array( 'dependencies' => array( ${(build.dependencies || []).map((dependency) => `'${dependency}'`).join(', ')} ), 'version' => 'abcdef0123456789' );\n`
    );
  }

  for (const requirement of collectReleaseRequirements(root)) {
    if ('file' === requirement.type) {
      if (!existsSync(join(root, requirement.path))) {
        writeText(root, requirement.path);
      }
      continue;
    }

    mkdirSync(join(root, requirement.path), { recursive: true });
    if (
      'non-empty-dir' === requirement.type
      && 0 === readdirSync(join(root, requirement.path)).length
    ) {
      writeText(root, `${requirement.path}/.keep`);
    }
  }

  writeText(root, 'THIRD-PARTY-NOTICES.md', renderNotices(root));
  writeText(root, 'vendor/league/commonmark/tests/bootstrap.php');
  writeText(root, 'vendor/league/commonmark/.github/workflows/ci.yml');
  writeText(root, 'vendor/league/commonmark/.phpunit.result.cache');
  writeText(root, 'vendor/league/commonmark/.editorconfig');
  writeText(root, 'vendor/league/commonmark/.gitattributes');
  writeText(root, 'vendor/league/commonmark/phpcs.xml.dist');
  writeText(root, 'vendor/league/commonmark/runtime/Parser.php');
  writeText(root, 'node_modules/example/index.js');
  writeText(root, '.github/workflows/ci.yml');
  writeText(root, 'tests/release-fixture.test.js');
  initializeFixtureRepository(root);
}

function zipEntries(root) {
  const result = spawnSync('unzip', ['-Z1', releaseZipPath(root)], {
    encoding: 'utf8'
  });

  assert.equal(result.status, 0, result.stderr);

  return result.stdout.trim().split(/\r?\n/).filter(Boolean);
}

function zipFileContent(root, entry) {
  const result = spawnSync('unzip', ['-p', releaseZipPath(root), entry], {
    encoding: 'utf8'
  });

  assert.equal(result.status, 0, result.stderr);

  return result.stdout;
}

function updatePackageLock(root, update) {
  const packageLockPath = join(root, 'package-lock.json');
  const packageLock = JSON.parse(readFileSync(packageLockPath, 'utf8'));

  update(packageLock);
  writeFileSync(packageLockPath, JSON.stringify(packageLock));
}

test('release version parser returns all six canonical release identity fields', () => {
  const root = makeTempRoot();

  try {
    createVersionFiles(root);

    const versions = readReleaseVersionsFromSources({
      mainFile: readFileSync(join(root, 'easymde.php'), 'utf8'),
      readme: readFileSync(join(root, 'readme.txt'), 'utf8'),
      packageJson: readFileSync(join(root, 'package.json'), 'utf8'),
      packageLock: readFileSync(join(root, 'package-lock.json'), 'utf8')
    });

    assert.deepEqual(versions, {
      pluginHeader: '0.1.7',
      constant: '0.1.7',
      stableTag: '0.1.7',
      packageJson: '0.1.7',
      packageLock: '0.1.7',
      packageLockRoot: '0.1.7'
    });
  } finally {
    rmSync(root, { recursive: true, force: true });
  }
});

test('release build reports both package-lock version fields when they drift', () => {
  const root = makeTempRoot();

  try {
    createCompleteFixture(root);
    updatePackageLock(root, (packageLock) => {
      packageLock.version = '9.9.9';
      packageLock.packages[''].version = '8.8.8';
    });

    assert.deepEqual(findVersionMismatches(root), [
      {
        field: 'packageLock',
        file: 'package-lock.json',
        label: 'version',
        value: '9.9.9',
        expected: '0.1.7'
      },
      {
        field: 'packageLockRoot',
        file: 'package-lock.json',
        label: 'packages[""].version',
        value: '8.8.8',
        expected: '0.1.7'
      }
    ]);

    const result = spawnSync(process.execPath, [scriptPath, '--root', root], {
      encoding: 'utf8'
    });

    assert.equal(result.status, 1);
    assert.match(result.stderr, /package-lock\.json version: 9\.9\.9; expected 0\.1\.7/);
    assert.match(result.stderr, /package-lock\.json packages\[""\]\.version: 8\.8\.8; expected 0\.1\.7/);
  } finally {
    rmSync(root, { recursive: true, force: true });
  }
});

for (const [label, update, expectedError] of [
  [
    'missing top-level version',
    (packageLock) => delete packageLock.version,
    /package-lock\.json version is required/
  ],
  [
    'missing packages root version',
    (packageLock) => delete packageLock.packages[''].version,
    /package-lock\.json packages\[""\]\.version is required/
  ],
  [
    'empty top-level version',
    (packageLock) => { packageLock.version = ''; },
    /package-lock\.json version must be a non-empty string/
  ],
  [
    'empty packages root version',
    (packageLock) => { packageLock.packages[''].version = ''; },
    /package-lock\.json packages\[""\]\.version must be a non-empty string/
  ],
  [
    'non-string top-level version',
    (packageLock) => { packageLock.version = 1; },
    /package-lock\.json version must be a non-empty string/
  ],
  [
    'non-string packages root version',
    (packageLock) => { packageLock.packages[''].version = false; },
    /package-lock\.json packages\[""\]\.version must be a non-empty string/
  ]
]) {
  test(`release version parser rejects ${label}`, () => {
    const root = makeTempRoot();

    try {
      createVersionFiles(root);
      updatePackageLock(root, update);

      assert.throws(() => readReleaseVersions(root), expectedError);
    } finally {
      rmSync(root, { recursive: true, force: true });
    }
  });
}

test('release version parser names invalid package-lock JSON', () => {
  const root = makeTempRoot();

  try {
    createVersionFiles(root);
    writeFileSync(join(root, 'package-lock.json'), '{"version":');

    assert.throws(
      () => readReleaseVersions(root),
      /package-lock\.json.*valid JSON/i
    );
  } finally {
    rmSync(root, { recursive: true, force: true });
  }
});

test('release build succeeds for a complete runtime fixture', () => {
  const root = makeTempRoot();

  try {
    createCompleteFixture(root);
    writeText(root, 'frontend/tsconfig.json', '{"compilerOptions":{"strict":true}}\n');
    writeText(root, 'frontend/vite.config.ts', 'export default {};\n');
    writeText(root, 'frontend/test/build-contract/entry.tsx', 'export const fixture = true;\n');
    writeText(root, 'frontend/test/build-contract/fixture.svg', '<svg xmlns="http://www.w3.org/2000/svg"/>\n');
    writeText(root, '.cache/easymde-frontend-contract/manifest.json', '{}\n');
    mkdirSync(join(root, 'assets/vendor/inter'), { recursive: true });
    mkdirSync(join(root, 'assets/vendor/lora'), { recursive: true });
    mkdirSync(join(root, 'assets/vendor/lucide'), { recursive: true });
    const legacyZipPath = join(root, 'dist/easymde.zip');
    const canDistinguishLegacyZip = isCaseSensitiveFilesystem(root);

    writeText(root, 'dist/easymde.zip', 'legacy release zip');

    const packageRoot = buildRelease({ root });
    const entries = zipEntries(root);

    assert.ok(existsSync(join(packageRoot, 'easymde.php')));
    assert.ok(existsSync(join(packageRoot, 'vendor/autoload.php')));
    assert.ok(existsSync(join(packageRoot, 'vendor/league/commonmark/runtime/Parser.php')));
    assert.ok(existsSync(releaseZipPath(root)));
    {
      const releaseZip = readFileSync(releaseZipPath(root));
      assert.notEqual(releaseZip.subarray(0, 'legacy release zip'.length).toString('utf8'), 'legacy release zip');
      assert.equal(releaseZip[0], 0x50);
      assert.equal(releaseZip[1], 0x4b);
      if (canDistinguishLegacyZip) {
        assert.equal(existsSync(legacyZipPath), false, 'legacy easymde.zip should be removed');
      }
    }
    assert.ok(entries.includes('easymde/languages/easymde.pot'));
    assert.ok(entries.includes('easymde/languages/easymde-zh_CN.po'));
    assert.ok(entries.includes('easymde/languages/easymde-zh_CN.mo'));
    assert.ok(entries.includes('easymde/languages/easymde-zh_CN-easymde-admin-editor-toolbar.json'));
    assert.ok(entries.includes('easymde/assets/build/wordpress-manifest.json'));
    assert.ok(entries.some((entry) => /easymde\/assets\/build\/assets\/admin-editor-[A-Za-z0-9_-]+\.js$/.test(entry)));
    assert.ok(entries.some((entry) => /easymde\/assets\/build\/assets\/admin-editor-chunk-[A-Za-z0-9_-]+\.js$/.test(entry)));
    assert.ok(entries.some((entry) => /easymde\/assets\/build\/assets\/admin-editor-[A-Za-z0-9_-]+\.asset\.php$/.test(entry)));
    assert.ok(entries.some((entry) => /easymde\/assets\/build\/assets\/wechat-png-encoder-[A-Za-z0-9_-]+\.js$/.test(entry)));
    assert.ok(entries.includes('easymde/assets/build/admin-editor-loader/manifest.json'));
    assert.ok(entries.includes('easymde/assets/build/admin-editor-loader/wordpress-manifest.json'));
    assert.ok(entries.some((entry) => /easymde\/assets\/build\/admin-editor-loader\/assets\/admin-editor-loader-[A-Za-z0-9_-]+\.js$/.test(entry)));
    assert.ok(entries.some((entry) => /easymde\/assets\/build\/admin-editor-loader\/assets\/admin-editor-loader-[A-Za-z0-9_-]+\.asset\.php$/.test(entry)));
    assert.ok(entries.includes('easymde/assets/build/code-copy/wordpress-manifest.json'));
    assert.ok(entries.some((entry) => /easymde\/assets\/build\/code-copy\/assets\/frontend-code-copy-[A-Za-z0-9_-]+\.js$/.test(entry)));
    assert.ok(entries.some((entry) => /easymde\/assets\/build\/code-copy\/assets\/frontend-code-copy-[A-Za-z0-9_-]+\.asset\.php$/.test(entry)));
    assert.ok(entries.includes('easymde/assets/build/settings-center/wordpress-manifest.json'));
    assert.ok(entries.some((entry) => /easymde\/assets\/build\/settings-center\/assets\/settings-center-[A-Za-z0-9_-]+\.js$/.test(entry)));
    assert.ok(entries.some((entry) => /easymde\/assets\/build\/settings-center\/assets\/settings-center-[A-Za-z0-9_-]+\.asset\.php$/.test(entry)));
    assert.ok(entries.includes('easymde/assets/css/admin/settings-center.css'));
    assert.ok(entries.includes('easymde/assets/css/admin/message-alert.css'));
    assert.ok(entries.includes('easymde/assets/images/settings-center/brand-icon-clean.png'));
    assert.ok(entries.includes('easymde/assets/images/settings-center/header-illustration.png'));
    assert.ok(entries.includes('easymde/assets/images/settings-center/search-empty-illustration.png'));
    assert.ok(entries.includes('easymde/assets/build/frontend-enhancements/wordpress-manifest.json'));
    assert.ok(entries.some((entry) => /easymde\/assets\/build\/frontend-enhancements\/assets\/frontend-enhancements-[A-Za-z0-9_-]+\.js$/.test(entry)));
    assert.ok(entries.some((entry) => /easymde\/assets\/build\/frontend-enhancements\/assets\/frontend-enhancements-[A-Za-z0-9_-]+\.asset\.php$/.test(entry)));
    assert.ok(entries.includes('easymde/assets/build/frontend-bootstrap/wordpress-manifest.json'));
    assert.ok(entries.some((entry) => /easymde\/assets\/build\/frontend-bootstrap\/assets\/frontend-bootstrap-[A-Za-z0-9_-]+\.js$/.test(entry)));
    assert.ok(entries.some((entry) => /easymde\/assets\/build\/frontend-bootstrap\/assets\/frontend-bootstrap-[A-Za-z0-9_-]+\.asset\.php$/.test(entry)));
    assert.ok(entries.includes('easymde/assets/build/frontend-mermaid/wordpress-manifest.json'));
    assert.ok(entries.some((entry) => /easymde\/assets\/build\/frontend-mermaid\/assets\/frontend-mermaid-[A-Za-z0-9_-]+\.js$/.test(entry)));
    assert.ok(entries.some((entry) => /easymde\/assets\/build\/frontend-mermaid\/assets\/frontend-mermaid-[A-Za-z0-9_-]+\.asset\.php$/.test(entry)));
    assert.ok(entries.includes('easymde/assets/build/media-picker/wordpress-manifest.json'));
    assert.ok(entries.some((entry) => /easymde\/assets\/build\/media-picker\/assets\/media-picker-bridge-[A-Za-z0-9_-]+\.js$/.test(entry)));
    assert.ok(entries.some((entry) => /easymde\/assets\/build\/media-picker\/assets\/media-picker-bridge-[A-Za-z0-9_-]+\.asset\.php$/.test(entry)));
    assert.ok(entries.includes('easymde/assets/build/editor-block-index-worker/wordpress-manifest.json'));
    assert.ok(entries.some((entry) => /easymde\/assets\/build\/editor-block-index-worker\/assets\/editor-block-index-worker-[A-Za-z0-9_-]+\.js$/.test(entry)));
    assert.ok(entries.some((entry) => /easymde\/assets\/build\/editor-block-index-worker\/assets\/editor-block-index-worker-[A-Za-z0-9_-]+\.asset\.php$/.test(entry)));
    assert.ok(entries.includes('easymde/assets/build/settings-center/wordpress-manifest.json'));
    assert.ok(entries.some((entry) => /easymde\/assets\/build\/settings-center\/assets\/settings-center-[A-Za-z0-9_-]+\.js$/.test(entry)));
    assert.ok(entries.some((entry) => /easymde\/assets\/build\/settings-center\/assets\/settings-center-[A-Za-z0-9_-]+\.asset\.php$/.test(entry)));
    assert.ok(entries.includes('easymde/assets/css/frontend/code-copy.css'));
    assert.ok(entries.includes('easymde/vendor/league/commonmark/runtime/Parser.php'));
    assert.equal(existsSync(join(packageRoot, 'vendor/league/commonmark/tests/bootstrap.php')), false);
    assert.equal(existsSync(join(packageRoot, 'vendor/league/commonmark/.github/workflows/ci.yml')), false);
    assert.equal(existsSync(join(packageRoot, 'vendor/league/commonmark/.phpunit.result.cache')), false);
    assert.equal(existsSync(join(packageRoot, 'vendor/league/commonmark/.editorconfig')), false);
    assert.equal(existsSync(join(packageRoot, 'vendor/league/commonmark/.gitattributes')), false);
    assert.equal(existsSync(join(packageRoot, 'vendor/league/commonmark/phpcs.xml.dist')), false);
    assert.equal(entries.some((entry) => entry.includes('/node_modules/')), false);
    assert.equal(entries.some((entry) => entry.includes('/.git/')), false);
    assert.equal(entries.some((entry) => entry.includes('/.github/')), false);
    assert.equal(entries.some((entry) => entry.includes('/tests/')), false);
    assert.equal(entries.some((entry) => entry.startsWith('easymde/frontend/')), false);
    assert.equal(entries.some((entry) => entry.includes('/.cache/')), false);
    assert.equal(entries.some((entry) => /\/assets\/vendor\/(?:inter|lora|lucide)\/?$/.test(entry)), false);
    assert.equal(existsSync(join(packageRoot, 'assets/vendor/inter')), false);
    assert.equal(existsSync(join(packageRoot, 'assets/vendor/lora')), false);
    assert.equal(existsSync(join(packageRoot, 'assets/vendor/lucide')), false);
    assert.deepEqual(findMissingReleaseRequirements(root), []);
  } finally {
    rmSync(root, { recursive: true, force: true });
  }
});

test('release ZIP ships third-party notices with every compiled parser license', () => {
  const root = makeTempRoot();

  try {
    createCompleteFixture(root);

    buildRelease({ root });

    const entries = zipEntries(root);
    assert.ok(entries.includes('easymde/THIRD-PARTY-NOTICES.md'));

    // Read the notice artifact out of the actual release archive and compare it
    // with the generator so the packaged file cannot drift from its source data.
    const packaged = zipFileContent(root, 'easymde/THIRD-PARTY-NOTICES.md');
    assert.equal(packaged, renderNotices(root));
    assert.equal(packaged, readFileSync(join(root, 'THIRD-PARTY-NOTICES.md'), 'utf8'));

    // The compiled Unicode case-fold data ships its own required notice section.
    assert.match(packaged, /## Unicode Character Database/);
    assert.ok(
      packaged.includes(
        readFileSync(join(root, 'scripts/vendor-licenses/unicode-LICENSE'), 'utf8').trim()
      ),
      'ZIP notices miss the compiled Unicode data license'
    );

    const lock = JSON.parse(readFileSync(join(root, 'package-lock.json'), 'utf8'));
    // Derive the required parser set from the real entrypoint imports and their
    // locked dependency edges rather than trusting the registry itself.
    const indentationSource = readFileSync(
      join(repoRoot, 'frontend/src/features/editor-context-menu/editor-code-indentation.ts'),
      'utf8'
    );
    const repoLock = JSON.parse(readFileSync(join(repoRoot, 'package-lock.json'), 'utf8'));
    const parsers = new Set();

    for (const [, languagePackage] of indentationSource.matchAll(
      /['"](@codemirror\/lang-[a-z]+)['"]/g
    )) {
      const metadata = repoLock.packages[`node_modules/${languagePackage}`];
      assert.ok(metadata, `missing ${languagePackage} in package-lock.json`);
      for (const dependency of Object.keys(metadata.dependencies || {})) {
        if (dependency.startsWith('@lezer/') || '@codemirror/autocomplete' === dependency) {
          parsers.add(dependency);
        }
      }
    }

    assert.ok(parsers.size >= 8, 'expected the compiled parser set to be registered');
    for (const name of parsers) {
      assert.ok(
        Object.hasOwn(bundledFrontendPackages, name),
        `${name} is compiled but has no notice ownership`
      );
      assert.ok(lock.packages[`node_modules/${name}`], `${name} should stay a locked dependency`);
      const license = readFileSync(join(root, 'node_modules', name, 'LICENSE'), 'utf8');
      assert.ok(packaged.includes(`### ${name}\n`), `ZIP notices miss section for ${name}`);
      assert.ok(
        packaged.includes(license.trim()),
        `ZIP notices miss upstream permission text for ${name}`
      );
      assert.match(
        license,
        /Permission is hereby granted, free of charge/,
        `${name} should ship the upstream permission grant`
      );
      // The real shipped artifact must carry the real installed upstream text.
      const installedLicense = readFileSync(
        join(repoRoot, 'node_modules', name, 'LICENSE'),
        'utf8'
      );
      assert.ok(
        renderNotices(repoRoot).includes(installedLicense.trim()),
        `repository notices miss the installed upstream license for ${name}`
      );
    }
  } finally {
    rmSync(root, { recursive: true, force: true });
  }
});

test('release package excludes obsolete editor dark-mode CSS and keeps dark code themes', () => {
  const root = makeTempRoot();

  try {
    createCompleteFixture(root);
    writeText(
      root,
      'assets/css/admin/editor.css',
      readFileSync(join(repoRoot, 'assets/css/admin/editor.css'), 'utf8')
    );

    const packageRoot = buildRelease({ root });
    const entries = zipEntries(root);
    const editorCss = readFileSync(join(packageRoot, 'assets/css/admin/editor.css'), 'utf8');
    const darkCodeThemePaths = [
      'github-dark.min.css',
      'atom-one-dark.min.css',
      'monokai.min.css',
      'vs2015.min.css'
    ];

    assert.doesNotMatch(editorCss, /\.easymde-theme-(?:dark|light)\b/);
    for (const asset of darkCodeThemePaths) {
      assert.ok(entries.includes(`easymde/assets/vendor/highlight/styles/${asset}`));
    }
    assert.equal(entries.some((entry) => /\/(?:tests?|\.cache|coverage)\//.test(entry)), false);
    assert.equal(entries.some((entry) => /(?:\.log|\.codex-)/.test(entry)), false);
  } finally {
    rmSync(root, { recursive: true, force: true });
  }
});

test('release build rejects frontend artifacts outside the production manifests', () => {
  const root = makeTempRoot();

  try {
    createCompleteFixture(root);
    writeText(root, 'assets/build/assets/admin-editor-stale.js', 'stale build output\n');

    assert.throws(
      () => buildRelease({ root }),
      /unexpected production frontend artifacts:[\s\S]*admin-editor-stale\.js/
    );

    rmSync(join(root, 'assets/build/assets/admin-editor-stale.js'), { force: true });
    writeText(root, 'assets/build/assets/admin-editor-chunk-orphan.js', 'export {};\n');

    assert.throws(
      () => buildRelease({ root }),
      /unexpected production frontend artifacts:[\s\S]*admin-editor-chunk-orphan\.js/
    );
  } finally {
    rmSync(root, { recursive: true, force: true });
  }
});

test('release build requires the declared PNG worker runtime file', () => {
  const root = makeTempRoot();

  try {
    createCompleteFixture(root);
    rmSync(join(root, 'assets/build/assets/wechat-png-encoder-fixture.js'), { force: true });

    const missing = findMissingReleaseRequirements(root).map((requirement) => requirement.path);
    assert.ok(missing.includes('assets/build/assets/wechat-png-encoder-fixture.js'));
    assert.throws(
      () => buildRelease({ root }),
      /assets\/build\/assets\/wechat-png-encoder-fixture\.js/
    );
  } finally {
    rmSync(root, { recursive: true, force: true });
  }
});

test('release build rejects altered or unowned PNG worker manifest artifacts', () => {
  const root = makeTempRoot();

  try {
    createCompleteFixture(root);
    const manifestPath = join(root, 'assets/build/manifest.json');
    const manifest = JSON.parse(readFileSync(manifestPath, 'utf8'));
    manifest['frontend/src/integrations/browser/wechat/wechat-png-encoder.worker.ts'].isEntry = true;
    writeFileSync(manifestPath, JSON.stringify(manifest));

    assert.throws(
      () => buildRelease({ root }),
      /matching production frontend manifest contracts/
    );

    rmSync(root, { recursive: true, force: true });
    createCompleteFixture(root);
    writeText(root, 'assets/build/assets/wechat-png-encoder-unowned.js', 'self.onmessage = () => {};\n');
    assert.throws(
      () => buildRelease({ root }),
      /unexpected production frontend artifacts:[\s\S]*wechat-png-encoder-unowned\.js/
    );
  } finally {
    rmSync(root, { recursive: true, force: true });
  }
});

test('release build fails when translation files are missing', () => {
  const root = makeTempRoot();

  try {
    createCompleteFixture(root);
    rmSync(join(root, 'languages/easymde-zh_CN.mo'), { force: true });

    const result = spawnSync(process.execPath, [scriptPath, '--root', root], {
      encoding: 'utf8'
    });

    assert.equal(result.status, 1);
    assert.match(result.stderr, /languages\/easymde-zh_CN\.mo/);
  } finally {
    rmSync(root, { recursive: true, force: true });
  }
});

test('release build rejects unmanaged JavaScript translation catalogs', () => {
  const root = makeTempRoot();

  try {
    createCompleteFixture(root);
    writeText(
      root,
      'languages/easymde-zh_CN-0123456789abcdef0123456789abcdef.json',
      '{}\n'
    );

    assert.throws(
      () => buildRelease({ root }),
      /unexpected JavaScript translation catalogs:[\s\S]*0123456789abcdef/
    );
  } finally {
    rmSync(root, { recursive: true, force: true });
  }
});

test('release build fails when version fields do not match the plugin header', () => {
  const root = makeTempRoot();

  try {
    createCompleteFixture(root);
    writeText(root, 'package.json', JSON.stringify({ version: '9.9.9' }));

    const mismatches = findVersionMismatches(root);
    assert.deepEqual(mismatches, [
      {
        field: 'packageJson',
        file: 'package.json',
        label: 'version',
        value: '9.9.9',
        expected: '0.1.7'
      }
    ]);

    const result = spawnSync(process.execPath, [scriptPath, '--root', root], {
      encoding: 'utf8'
    });

    assert.equal(result.status, 1);
    assert.match(result.stderr, /package\.json version: 9\.9\.9; expected 0\.1\.7/);
  } finally {
    rmSync(root, { recursive: true, force: true });
  }
});

test('release version parser ignores unrelated Version comments before the plugin header', () => {
  const root = makeTempRoot();

  try {
    createCompleteFixture(root);
    writeText(
      root,
      'easymde.php',
      `<?php
/**
 * Example package metadata.
 * Version: 9.9.9
 */
/**
 * Plugin Name: EasyMDE
 * Version: 0.1.7
 */
define('EASYMDE_VERSION', '0.1.7');
`
    );

    assert.equal(readReleaseVersions(root).pluginHeader, '0.1.7');
    assert.deepEqual(findVersionMismatches(root), []);
  } finally {
    rmSync(root, { recursive: true, force: true });
  }
});

test('release build fails when Composer runtime package or registered theme asset is missing', () => {
  const root = makeTempRoot();

  try {
    createCompleteFixture(root);
    rmSync(join(root, 'vendor/sabberworm/php-css-parser'), { recursive: true, force: true });
    rmSync(join(root, 'assets/themes/article/default.css'), { force: true });

    const missing = findMissingReleaseRequirements(root).map((requirement) => requirement.path);
    assert.ok(missing.includes('vendor/sabberworm/php-css-parser'));
    assert.ok(missing.includes('assets/themes/article/default.css'));

    const result = spawnSync(process.execPath, [scriptPath, '--root', root], {
      encoding: 'utf8'
    });

    assert.equal(result.status, 1);
    assert.match(result.stderr, /vendor\/sabberworm\/php-css-parser/);
    assert.match(result.stderr, /assets\/themes\/article\/default\.css/);
  } finally {
    rmSync(root, { recursive: true, force: true });
  }
});

test('release build fails when required runtime assets or templates are missing', () => {
  const root = makeTempRoot();

  try {
    createCompleteFixture(root);
    rmSync(join(root, 'templates'), { recursive: true, force: true });
    rmSync(join(root, 'assets/vendor/katex/katex.min.css'), { force: true });
    rmSync(join(root, 'assets/vendor/katex/fonts'), { recursive: true, force: true });
    rmSync(join(root, 'assets/vendor/highlight/styles/github.min.css'), { force: true });
    rmSync(join(root, 'assets/build/frontend-mermaid/assets/frontend-mermaid-fixture.js'), { force: true });
    rmSync(join(root, 'assets/build/frontend-enhancements/assets/frontend-enhancements-fixture.js'), { force: true });
    rmSync(join(root, 'assets/build/media-picker/assets/media-picker-bridge-fixture.js'), { force: true });
    rmSync(join(root, 'assets/css/frontend/code-copy.css'), { force: true });
    rmSync(join(root, 'assets/build/assets/admin-editor-fixture.js'), { force: true });
    rmSync(join(root, 'assets/build/assets/admin-editor-chunk-fixture.js'), { force: true });
    rmSync(join(root, 'assets/build/code-copy/assets/frontend-code-copy-fixture.js'), { force: true });
    rmSync(join(root, 'assets/images/easymde-editor-icon.png'), { force: true });
    rmSync(join(root, 'THIRD-PARTY-NOTICES.md'), { force: true });

    const missing = findMissingReleaseRequirements(root).map((requirement) => requirement.path);
    assert.ok(missing.includes('templates'));
    assert.ok(missing.includes('assets/vendor/katex/katex.min.css'));
    assert.ok(missing.includes('assets/vendor/katex/fonts'));
    assert.ok(missing.includes('assets/vendor/highlight/styles/github.min.css'));
    assert.ok(missing.includes('assets/build/frontend-mermaid/assets/frontend-mermaid-fixture.js'));
    assert.ok(missing.includes('assets/build/frontend-enhancements/assets/frontend-enhancements-fixture.js'));
    assert.ok(missing.includes('assets/build/media-picker/assets/media-picker-bridge-fixture.js'));
    assert.ok(missing.includes('assets/css/frontend/code-copy.css'));
    assert.ok(missing.includes('assets/build/assets/admin-editor-fixture.js'));
    assert.ok(missing.includes('assets/build/assets/admin-editor-chunk-fixture.js'));
    assert.ok(missing.includes('assets/build/code-copy/assets/frontend-code-copy-fixture.js'));
    assert.ok(missing.includes('assets/images/easymde-editor-icon.png'));
    assert.ok(missing.includes('THIRD-PARTY-NOTICES.md'));

    const result = spawnSync(process.execPath, [scriptPath, '--root', root], {
      encoding: 'utf8'
    });

    assert.equal(result.status, 1);
    assert.match(result.stderr, /assets\/vendor\/highlight\/styles\/github\.min\.css/);
    assert.match(result.stderr, /npm run prepare:assets/);
  } finally {
    rmSync(root, { recursive: true, force: true });
  }
});

test('release build fails when a prepared frontend runtime asset differs from its locked source', () => {
  const root = makeTempRoot();

  try {
    createCompleteFixture(root);
    writeText(root, 'assets/vendor/highlight/highlight.min.js', 'changed after preparation');

    assert.throws(
      () => buildRelease({ root }),
      /assets\/vendor\/highlight\/highlight\.min\.js/
    );
  } finally {
    rmSync(root, { recursive: true, force: true });
  }
});

test('release build fails when third-party notices exist but are stale', () => {
  const root = makeTempRoot();

  try {
    createCompleteFixture(root);
    writeText(root, 'THIRD-PARTY-NOTICES.md', 'stale third-party notice');

    assert.throws(
      () => buildRelease({ root }),
      /THIRD-PARTY-NOTICES\.md is out of date/
    );
  } finally {
    rmSync(root, { recursive: true, force: true });
  }
});

test('release build gives notice regeneration guidance when third-party notices are missing', () => {
  const root = makeTempRoot();

  try {
    createCompleteFixture(root);
    rmSync(join(root, 'THIRD-PARTY-NOTICES.md'), { force: true });

    assert.throws(
      () => buildRelease({ root }),
      /npm run notices:write/
    );
  } finally {
    rmSync(root, { recursive: true, force: true });
  }
});

test('release requirements include assets referenced by enqueue source files', () => {
  const root = makeTempRoot();

  try {
    createCompleteFixture(root);
    writeText(
      root,
      'src/Admin/AdminAssets.php',
      "<?php\nAsset::url( 'assets/js/admin/generated-runtime.js' );\n"
    );

    const missing = findMissingReleaseRequirements(root).map((requirement) => requirement.path);

    assert.ok(missing.includes('assets/js/admin/generated-runtime.js'));
  } finally {
    rmSync(root, { recursive: true, force: true });
  }
});

test('release requirements include the generated math atlas and its font notice', () => {
  const requirements = collectReleaseRequirements(repoRoot).map((requirement) => requirement.path);

  assert.ok(requirements.includes('assets/math/easymde-katex-glyph-atlas.json'));
  assert.ok(requirements.includes('assets/math/KaTeX_FONT_LICENSE.txt'));
  assert.ok(requirements.includes('assets/vendor/katex/LICENSE'));
});

test('release requirements include the Qinghe Zhusha article theme stylesheet', () => {
  const requirements = collectReleaseRequirements(repoRoot).map((requirement) => requirement.path);

  assert.ok(requirements.includes('assets/themes/article/qinghe-zhusha.css'));
});

test('release requirements include the Terminal Noir code theme stylesheet', () => {
  const requirements = collectReleaseRequirements(repoRoot).map((requirement) => requirement.path);

  assert.ok(requirements.includes('assets/themes/code/terminal-noir.css'));
});

test('release requirements include the distinct associated Fullstack Blue code theme', () => {
  const requirements = collectReleaseRequirements(repoRoot).map((requirement) => requirement.path);

  assert.ok(requirements.includes('assets/themes/code/fullstack-blue.css'));
});

test('release requirements include the shared Typora-derived code palette asset', () => {
  const requirements = collectReleaseRequirements(repoRoot).map((requirement) => requirement.path);

  assert.ok(requirements.includes('assets/themes/code/typora-derived.css'));
});

test('release requirements do not include the removed md2html-normal article theme stylesheet', () => {
  const requirements = collectReleaseRequirements(repoRoot).map((requirement) => requirement.path);

  assert.equal(requirements.includes('assets/themes/article/md2html-normal.css'), false);
});

test('release requirements include assets referenced by newly added PHP files', () => {
  const root = makeTempRoot();

  try {
    createCompleteFixture(root);
    writeText(
      root,
      'src/Admin/GeneratedAssets.php',
      "<?php\nAsset::url( 'assets/js/admin/generated-runtime.js' );\n"
    );

    const missing = findMissingReleaseRequirements(root).map((requirement) => requirement.path);

    assert.ok(missing.includes('assets/js/admin/generated-runtime.js'));
  } finally {
    rmSync(root, { recursive: true, force: true });
  }
});

test('release build fails when a KaTeX font referenced by the stylesheet is missing', () => {
  const root = makeTempRoot();

  try {
    createCompleteFixture(root);
    writeText(
      root,
      'assets/vendor/katex/katex.min.css',
      '@font-face{font-family:KaTeX_Main;src:url(fonts/KaTeX_Main-Regular.woff2) format("woff2")}'
    );

    const missing = findMissingReleaseRequirements(root).map((requirement) => requirement.path);

    assert.ok(missing.includes('assets/vendor/katex/fonts/KaTeX_Main-Regular.woff2'));
  } finally {
    rmSync(root, { recursive: true, force: true });
  }
});

test('release build fails when Composer development packages are installed', () => {
  const root = makeTempRoot();

  try {
    createCompleteFixture(root);
    createComposerLock(root);
    const lockPath = join(root, 'composer.lock');
    const lock = JSON.parse(readFileSync(lockPath, 'utf8'));
    lock['packages-dev'] = [
      { name: 'phpunit/phpunit' },
      { name: 'squizlabs/php_codesniffer' }
    ];
    writeFileSync(lockPath, JSON.stringify(lock));
    writeText(root, 'vendor/phpunit/phpunit/src/Framework/TestCase.php');
    writeText(root, 'vendor/squizlabs/php_codesniffer/src/Runner.php');

    assert.throws(
      () => buildRelease({ root }),
      /composer install --no-dev/
    );
  } finally {
    rmSync(root, { recursive: true, force: true });
  }
});

test('release build fails fast when composer.lock is missing', () => {
  const root = makeTempRoot();

  try {
    createVersionFiles(root);
    createRegistryFiles(root);

    const result = spawnSync(process.execPath, [scriptPath, '--root', root], {
      encoding: 'utf8'
    });

    assert.equal(result.status, 1);
    assert.match(result.stderr, /composer\.lock not found/);
  } finally {
    rmSync(root, { recursive: true, force: true });
  }
});

test('release copy filter excludes development directories by path segment', () => {
  const root = makeTempRoot();

  try {
    assert.equal(shouldCopyReleaseFile(root, join(root, 'assets/vendor/highlight/highlight.min.js')), true);
    assert.equal(shouldCopyReleaseFile(root, join(root, 'node_modules/highlight.js/lib/index.js')), false);
    assert.equal(shouldCopyReleaseFile(root, join(root, '.git/config')), false);
    assert.equal(shouldCopyReleaseFile(root, join(root, 'vendor/league/commonmark/tests/bootstrap.php')), false);
    assert.equal(shouldCopyReleaseFile(root, join(root, 'vendor/league/commonmark/.github/workflows/ci.yml')), false);
    assert.equal(shouldCopyReleaseFile(root, join(root, 'vendor/league/commonmark/coverage/clover.xml')), false);
    assert.equal(shouldCopyReleaseFile(root, join(root, 'vendor/league/commonmark/.editorconfig')), false);
    assert.equal(shouldCopyReleaseFile(root, join(root, 'vendor/league/commonmark/.gitattributes')), false);
    assert.equal(shouldCopyReleaseFile(root, join(root, 'vendor/league/commonmark/phpcs.xml.dist')), false);
    assert.equal(shouldCopyReleaseFile(root, join(root, 'vendor/league/commonmark/runtime/debug.log')), false);
    assert.equal(shouldCopyReleaseFile(root, join(root, 'vendor/league/commonmark/runtime/Parser.php')), true);
  } finally {
    rmSync(root, { recursive: true, force: true });
  }
});
