import {
  cpSync,
  existsSync,
  mkdirSync,
  readFileSync,
  realpathSync,
  readdirSync,
  rmSync,
  statSync,
  writeFileSync
} from 'node:fs';
import { spawnSync } from 'node:child_process';
import { dirname, isAbsolute, join, relative } from 'node:path';
import { fileURLToPath } from 'node:url';

import {
  findWechatMathOutlineAtlasMismatch,
  writeWechatMathOutlineAtlas
} from './wechat-math-outline-atlas.mjs';
import { scopeHighlightThemeCss } from './highlight-theme-scope.mjs';

const defaultRoot = dirname(dirname(fileURLToPath(import.meta.url)));

const HIGHLIGHT_THEME_SCOPE_TRANSFORM = 'highlight-theme-scope';

// Vendored Highlight.js themes are emitted scoped to their EasyMDE code-theme
// root so host theme `.hljs` rules cannot override them.
export const highlightVendorThemeIds = Object.freeze([
  'github',
  'github-dark',
  'atom-one-dark',
  'atom-one-light',
  'monokai',
  'vs2015',
  'xcode'
]);

export const frontendRuntimeAssets = [
  {
    id: 'inter-font',
    displayName: 'Inter font',
    packageName: '@fontsource/inter',
    bundledPaths: 'assets/vendor/fonts/inter/',
    purpose: 'Local immersive-editor interface font.',
    noticeLocation: 'assets/vendor/fonts/inter/LICENSE',
    managedRoot: 'assets/vendor/fonts/inter',
    copies: [
      ['node_modules/@fontsource/inter/files/inter-latin-400-normal.woff2', 'assets/vendor/fonts/inter/inter-latin-400-normal.woff2', 'file'],
      ['node_modules/@fontsource/inter/files/inter-latin-500-normal.woff2', 'assets/vendor/fonts/inter/inter-latin-500-normal.woff2', 'file'],
      ['node_modules/@fontsource/inter/files/inter-latin-600-normal.woff2', 'assets/vendor/fonts/inter/inter-latin-600-normal.woff2', 'file'],
      ['node_modules/@fontsource/inter/LICENSE', 'assets/vendor/fonts/inter/LICENSE', 'file']
    ].map(([source, destination, type]) => ({ source, destination, type }))
  },
  {
    id: 'inter-variable-font',
    displayName: 'Inter variable font',
    packageName: '@fontsource-variable/inter',
    bundledPaths: 'assets/vendor/fonts/inter-variable/',
    purpose: 'Local reference-matched font for immersive Custom CSS tabs.',
    noticeLocation: 'assets/vendor/fonts/inter-variable/LICENSE',
    managedRoot: 'assets/vendor/fonts/inter-variable',
    copies: [
      ['node_modules/@fontsource-variable/inter/files/inter-latin-wght-normal.woff2', 'assets/vendor/fonts/inter-variable/inter-latin-wght-normal.woff2', 'file'],
      ['node_modules/@fontsource-variable/inter/LICENSE', 'assets/vendor/fonts/inter-variable/LICENSE', 'file']
    ].map(([source, destination, type]) => ({ source, destination, type }))
  },
  {
    id: 'jetbrains-mono-font',
    displayName: 'JetBrains Mono font',
    packageName: '@fontsource/jetbrains-mono',
    bundledPaths: 'assets/vendor/fonts/jetbrains-mono/',
    purpose: 'Local immersive-editor source and statistics font.',
    noticeLocation: 'assets/vendor/fonts/jetbrains-mono/LICENSE',
    managedRoot: 'assets/vendor/fonts/jetbrains-mono',
    copies: [
      ['node_modules/@fontsource/jetbrains-mono/files/jetbrains-mono-latin-400-normal.woff2', 'assets/vendor/fonts/jetbrains-mono/jetbrains-mono-latin-400-normal.woff2', 'file'],
      ['node_modules/@fontsource/jetbrains-mono/files/jetbrains-mono-latin-500-normal.woff2', 'assets/vendor/fonts/jetbrains-mono/jetbrains-mono-latin-500-normal.woff2', 'file'],
      ['node_modules/@fontsource/jetbrains-mono/LICENSE', 'assets/vendor/fonts/jetbrains-mono/LICENSE', 'file']
    ].map(([source, destination, type]) => ({ source, destination, type }))
  },
  {
    id: 'lora-font',
    displayName: 'Lora font',
    packageName: '@fontsource/lora',
    bundledPaths: 'assets/vendor/fonts/lora/',
    purpose: 'Local immersive Preview heading font.',
    noticeLocation: 'assets/vendor/fonts/lora/LICENSE',
    managedRoot: 'assets/vendor/fonts/lora',
    copies: [
      ['node_modules/@fontsource/lora/files/lora-latin-400-normal.woff2', 'assets/vendor/fonts/lora/lora-latin-400-normal.woff2', 'file'],
      ['node_modules/@fontsource/lora/files/lora-latin-600-normal.woff2', 'assets/vendor/fonts/lora/lora-latin-600-normal.woff2', 'file'],
      ['node_modules/@fontsource/lora/LICENSE', 'assets/vendor/fonts/lora/LICENSE', 'file']
    ].map(([source, destination, type]) => ({ source, destination, type }))
  },
  {
    id: 'highlight',
    displayName: 'Highlight.js CDN assets',
    packageName: '@highlightjs/cdn-assets',
    bundledPaths: 'assets/vendor/highlight/highlight.min.js, assets/vendor/highlight/styles/*.css',
    purpose: 'Local syntax highlighting script and bundled Highlight.js code themes.',
    noticeLocation: 'assets/vendor/highlight/LICENSE',
    managedRoot: 'assets/vendor/highlight',
    copies: [
      ...[
        ['node_modules/@highlightjs/cdn-assets/highlight.min.js', 'assets/vendor/highlight/highlight.min.js', 'file'],
        ['node_modules/@highlightjs/cdn-assets/LICENSE', 'assets/vendor/highlight/LICENSE', 'file']
      ].map(([source, destination, type]) => ({ source, destination, type })),
      ...highlightVendorThemeIds.map((themeId) => ({
        source: `node_modules/@highlightjs/cdn-assets/styles/${themeId}.min.css`,
        destination: `assets/vendor/highlight/styles/${themeId}.min.css`,
        type: 'file',
        transform: { id: HIGHLIGHT_THEME_SCOPE_TRANSFORM, themeId }
      }))
    ]
  },
  {
    id: 'wechat-math-atlas',
    displayName: 'EasyMDE KaTeX glyph atlas',
    bundledPaths: 'assets/math/easymde-katex-glyph-atlas.json, assets/math/KaTeX_FONT_LICENSE.txt',
    purpose: 'Deterministic local glyph outlines for WeChat math vector projection.',
    version: 'generated from locked katex package',
    source: 'scripts/wechat-math-outline-atlas.mjs from node_modules/katex/dist/fonts',
    license: 'Font data: SIL OFL-1.1; generator: MIT',
    noticeLocation: 'assets/math/KaTeX_FONT_LICENSE.txt',
    managedRoot: 'assets/math',
    generated: 'wechat-math-outline-atlas',
    generatedInputs: {
      fontDirectory: 'node_modules/katex/dist/fonts',
      runtimeFontDirectory: 'assets/vendor/katex/fonts'
    },
    requiredPaths: [
      { path: 'assets/math/easymde-katex-glyph-atlas.json', type: 'file' },
      { path: 'assets/math/KaTeX_FONT_LICENSE.txt', type: 'file' }
    ]
  },
  {
    id: 'katex',
    displayName: 'KaTeX',
    packageName: 'katex',
    bundledPaths: 'assets/vendor/katex/katex.min.js, assets/vendor/katex/katex.min.css, assets/vendor/katex/fonts/',
    purpose: 'Local math rendering script, stylesheet, and fonts.',
    noticeLocation: 'assets/vendor/katex/LICENSE',
    managedRoot: 'assets/vendor/katex',
    copies: [
      {
        source: 'node_modules/katex/dist/katex.min.js',
        destination: 'assets/vendor/katex/katex.min.js',
        type: 'file'
      },
      {
        source: 'node_modules/katex/dist/katex.min.css',
        destination: 'assets/vendor/katex/katex.min.css',
        type: 'file'
      },
      {
        source: 'node_modules/katex/LICENSE',
        destination: 'assets/vendor/katex/LICENSE',
        type: 'file'
      },
      {
        source: 'node_modules/katex/dist/fonts',
        destination: 'assets/vendor/katex/fonts',
        type: 'directory'
      }
    ]
  },
];

function isRepositoryRelativePath(path) {
  return typeof path === 'string'
    && path.length > 0
    && !isAbsolute(path)
    && !/^[a-z][a-z\d+.-]*:/i.test(path)
    && !path.includes('\\')
    && path.split('/').every((segment) => segment && !['.', '..'].includes(segment));
}

function isLocalVendorPath(path) {
  return isRepositoryRelativePath(path) && path.startsWith('assets/vendor/');
}

function isManagedRuntimePath(component, path) {
  return isLocalVendorPath(path)
    || (component.generated === 'wechat-math-outline-atlas' && isRepositoryRelativePath(path) && (path === 'assets/math' || path.startsWith('assets/math/')));
}

function normalizedCopies(component) {
  return Array.isArray(component.copies) ? component.copies : [];
}

function isValidCopyTransform(copy) {
  if (!Object.hasOwn(copy, 'transform')) return true;
  const transform = copy.transform;
  return 'file' === copy.type
    && !!transform
    && HIGHLIGHT_THEME_SCOPE_TRANSFORM === transform.id
    && typeof transform.themeId === 'string'
    && /^[a-z0-9-]+$/.test(transform.themeId);
}

// Returns the exact bytes a file copy must produce at its destination.
function expectedCopyContent(copy, sourceBytes) {
  if (!copy.transform) return sourceBytes;
  if (HIGHLIGHT_THEME_SCOPE_TRANSFORM === copy.transform.id) {
    return Buffer.from(
      scopeHighlightThemeCss(sourceBytes.toString('utf8'), copy.transform.themeId),
      'utf8'
    );
  }
  throw new Error(`Unknown frontend runtime copy transform: ${copy.transform.id}.`);
}

function hasNonEmptyString(value) {
  return typeof value === 'string' && value.trim().length > 0;
}

function hasLicenseMetadata(value) {
  return hasNonEmptyString(value)
    || (Array.isArray(value) && value.length > 0 && value.every(hasNonEmptyString));
}

export function validateFrontendAssetManifest(manifest = frontendRuntimeAssets) {
  if (!Array.isArray(manifest) || !manifest.length) {
    throw new Error('The frontend runtime asset manifest must contain at least one component.');
  }

  const componentIds = new Set();
  const destinations = new Set();
  const managedRoots = new Set();

  for (const component of manifest) {
    if (!component || !hasNonEmptyString(component.id)) {
      throw new Error('Every frontend runtime asset component requires a stable id.');
    }
    if (componentIds.has(component.id)) {
      throw new Error(`Duplicate frontend runtime asset component id: ${component.id}.`);
    }
    componentIds.add(component.id);

    for (const field of ['displayName', 'bundledPaths', 'purpose']) {
      if (!hasNonEmptyString(component[field])) {
        throw new Error(`${component.id} requires non-empty ${field} metadata.`);
      }
    }

    if (Object.hasOwn(component, 'packageName') && !hasNonEmptyString(component.packageName)) {
      throw new Error(`${component.id} packageName must be a non-empty package identifier.`);
    }
    if (!component.packageName) {
      for (const field of ['version', 'source']) {
        if (!hasNonEmptyString(component[field])) {
          throw new Error(`${component.id} requires non-empty ${field} provenance metadata.`);
        }
      }
      if (!hasLicenseMetadata(component.license)) {
        throw new Error(`${component.id} requires explicit license metadata.`);
      }
    }

    if (!isManagedRuntimePath(component, component.noticeLocation)) {
      throw new Error(`${component.id} noticeLocation must stay under an approved local runtime root.`);
    }

    if (Object.hasOwn(component, 'copies') && !Array.isArray(component.copies)) {
      throw new Error(`${component.id} copies must be an array.`);
    }
    if (component.managedRoot) {
      if (!isManagedRuntimePath(component, component.managedRoot)) {
        throw new Error(`${component.id} managedRoot must stay under an approved local runtime root.`);
      }
      for (const managedRoot of managedRoots) {
        if (
          component.managedRoot === managedRoot
          || component.managedRoot.startsWith(`${managedRoot}/`)
          || managedRoot.startsWith(`${component.managedRoot}/`)
        ) {
          throw new Error(
            `${component.id} and another component's managed roots overlap: ${component.managedRoot}.`
          );
        }
      }
      managedRoots.add(component.managedRoot);
    }

    if (component.requiredPaths && !Array.isArray(component.requiredPaths)) {
      throw new Error(`${component.id} requiredPaths must be an array.`);
    }
    if (
      !normalizedCopies(component).length
      && !(component.requiredPaths || []).length
    ) {
      throw new Error(`${component.id} requires at least one copied or required runtime path.`);
    }
    for (const requirement of component.requiredPaths || []) {
      if (
        !requirement
        || !['file', 'dir', 'non-empty-dir'].includes(requirement.type)
        || !isRepositoryRelativePath(requirement.path)
      ) {
        throw new Error(`${component.id} required paths must stay inside the repository and use a supported type.`);
      }
    }

    for (const copy of normalizedCopies(component)) {
      if (!copy || !['file', 'directory'].includes(copy.type)) {
        throw new Error(`${component.id} copy entries require a file or directory type.`);
      }
      if (!isValidCopyTransform(copy)) {
        throw new Error(`${component.id} copy transforms must be a supported file transform.`);
      }
      if (!isRepositoryRelativePath(copy.source)) {
        throw new Error(`${component.id} copy sources must be repository-relative paths.`);
      }
      if (!isManagedRuntimePath(component, copy.destination)) {
        throw new Error(`${component.id} copy destinations must stay under an approved local runtime root.`);
      }
      if (!component.managedRoot || (copy.destination !== component.managedRoot && !copy.destination.startsWith(`${component.managedRoot}/`))) {
        throw new Error(`${component.id} copy destination must stay inside its managedRoot.`);
      }
      if (destinations.has(copy.destination)) {
        throw new Error(`Duplicate frontend runtime destination: ${copy.destination}.`);
      }
      destinations.add(copy.destination);
    }

  }

  return manifest;
}

function readJson(root, path) {
  const absolute = join(root, path);

  if (!existsSync(absolute)) {
    return null;
  }

  return JSON.parse(readFileSync(absolute, 'utf8'));
}

function mismatch(code, path, message) {
  return { code, path, message };
}

export function findFrontendAssetPackageMismatches(root = defaultRoot, manifest = frontendRuntimeAssets) {
  validateFrontendAssetManifest(manifest);

  const mismatches = [];
  const packageJson = readJson(root, 'package.json');
  const packageLock = readJson(root, 'package-lock.json');

  for (const component of manifest) {
    if (!component.packageName) {
      continue;
    }

    if (!packageJson?.dependencies || !Object.hasOwn(packageJson.dependencies, component.packageName)) {
      mismatches.push(mismatch(
        'missing-package-dependency',
        component.packageName,
        `${component.id} requires ${component.packageName} in package.json dependencies.`
      ));
    }

    if (!packageLock?.packages?.['']?.dependencies || !Object.hasOwn(packageLock.packages[''].dependencies, component.packageName)) {
      mismatches.push(mismatch(
        'missing-lock-dependency',
        component.packageName,
        `${component.id} requires ${component.packageName} in the package-lock root dependencies.`
      ));
    }

    const packageMetadata = packageLock?.packages?.[`node_modules/${component.packageName}`];
    if (!packageMetadata) {
      mismatches.push(mismatch(
        'missing-lock-package',
        component.packageName,
        `${component.id} requires locked metadata for ${component.packageName}.`
      ));
      continue;
    }

    if (!hasNonEmptyString(packageMetadata.version)) {
      mismatches.push(mismatch(
        'missing-lock-version',
        component.packageName,
        `${component.id} requires a locked version for ${component.packageName}.`
      ));
    }
    if (!hasNonEmptyString(packageMetadata.resolved) && !hasNonEmptyString(packageMetadata.source)) {
      mismatches.push(mismatch(
        'missing-lock-source',
        component.packageName,
        `${component.id} requires locked source provenance for ${component.packageName}.`
      ));
    }
    if (!hasLicenseMetadata(packageMetadata.license)) {
      mismatches.push(mismatch(
        'missing-lock-license',
        component.packageName,
        `${component.id} requires explicit locked license metadata for ${component.packageName}.`
      ));
    }
  }

  return mismatches;
}

function walkRelativeFiles(root, path) {
  const absolute = join(root, path);

  if (!existsSync(absolute) || !statSync(absolute).isDirectory()) {
    return [];
  }

  const files = [];
  const visit = (directory) => {
    for (const entry of readdirSync(directory)) {
      const child = join(directory, entry);
      const stat = statSync(child);

      if (stat.isDirectory()) {
        visit(child);
      } else if (stat.isFile()) {
        files.push(relative(root, child).split(/[\\/]+/).join('/'));
      }
    }
  };

  visit(absolute);
  return files.sort();
}

function expectedDestinationFiles(root, component, mismatches) {
  const expected = new Map();
  const transforms = new Map();
  let canCheckUnexpectedFiles = true;

  if (component.generated === 'wechat-math-outline-atlas') {
    for (const requirement of component.requiredPaths || []) {
      if ('file' === requirement.type) {
        expected.set(requirement.path, requirement.path);
      }
    }
  }

  for (const copy of normalizedCopies(component)) {
    const source = join(root, copy.source);

    if (!existsSync(source)) {
      mismatches.push(mismatch('missing-source', copy.source, `Missing frontend runtime source: ${copy.source}.`));
      if ('file' === copy.type) {
        expected.set(copy.destination, copy.source);
      } else {
        canCheckUnexpectedFiles = false;
      }
      continue;
    }

    const sourceStat = statSync(source);
    if (('file' === copy.type && !sourceStat.isFile()) || ('directory' === copy.type && !sourceStat.isDirectory())) {
      mismatches.push(mismatch('invalid-source-type', copy.source, `Frontend runtime source has the wrong type: ${copy.source}.`));
      canCheckUnexpectedFiles = false;
      continue;
    }

    if ('file' === copy.type) {
      expected.set(copy.destination, copy.source);
      if (copy.transform) transforms.set(copy.destination, copy);
      continue;
    }

    const sourceFiles = walkRelativeFiles(root, copy.source);
    if (!sourceFiles.length) {
      mismatches.push(mismatch('empty-source', copy.source, `Frontend runtime source directory is empty: ${copy.source}.`));
      canCheckUnexpectedFiles = false;
      continue;
    }

    for (const sourceFile of sourceFiles) {
      const suffix = relative(copy.source, sourceFile).split(/[\\/]+/).join('/');
      expected.set(`${copy.destination}/${suffix}`, sourceFile);
    }
  }

  return { expected, transforms, canCheckUnexpectedFiles };
}

function findRequiredPathMismatches(root, component) {
  const mismatches = [];

  for (const requirement of component.requiredPaths || []) {
    const absolute = join(root, requirement.path);

    if (!existsSync(absolute)) {
      mismatches.push(mismatch(
        'missing-required-path',
        requirement.path,
        `Missing required frontend runtime path: ${requirement.path}.`
      ));
      continue;
    }

    const stat = statSync(absolute);
    const expectsDirectory = ['dir', 'non-empty-dir'].includes(requirement.type);
    if (
      ('file' === requirement.type && !stat.isFile())
      || (expectsDirectory && !stat.isDirectory())
    ) {
      mismatches.push(mismatch(
        'invalid-required-path-type',
        requirement.path,
        `Required frontend runtime path has the wrong type: ${requirement.path}.`
      ));
      continue;
    }

    if ('non-empty-dir' === requirement.type && 0 === readdirSync(absolute).length) {
      mismatches.push(mismatch(
        'empty-required-path',
        requirement.path,
        `Required frontend runtime directory is empty: ${requirement.path}.`
      ));
    }
  }

  return mismatches;
}

function findGitTrackingMismatches(root, expectedPaths) {
  if (!expectedPaths.size) {
    return [];
  }

  const trackingCheckFailed = () => [
    mismatch(
      'tracking-check-failed',
      '.',
      'Unable to verify that prepared frontend runtime assets are tracked by Git.'
    )
  ];
  const repository = spawnSync(
    'git',
    ['-C', root, 'rev-parse', '--show-toplevel'],
    { encoding: 'utf8' }
  );

  if (repository.error || 0 !== repository.status || !repository.stdout.trim()) {
    return trackingCheckFailed();
  }

  try {
    if (realpathSync(repository.stdout.trim()) !== realpathSync(root)) {
      return trackingCheckFailed();
    }
  } catch {
    return trackingCheckFailed();
  }

  const tracked = spawnSync(
    'git',
    ['-C', root, 'ls-files', '-z', '--', ...expectedPaths],
    { encoding: 'utf8' }
  );

  if (tracked.error || 0 !== tracked.status) {
    return trackingCheckFailed();
  }

  const trackedPaths = new Set(tracked.stdout.split('\0').filter(Boolean));

  return [...expectedPaths]
    .filter((path) => !trackedPaths.has(path))
    .map((path) => mismatch(
      'untracked-destination',
      path,
      `Prepared frontend runtime asset is not tracked by Git: ${path}.`
    ));
}

export function findFrontendAssetMismatches(
  root = defaultRoot,
  manifest = frontendRuntimeAssets,
  { checkGitTracking = true } = {}
) {
  validateFrontendAssetManifest(manifest);

  const mismatches = findFrontendAssetPackageMismatches(root, manifest);
  for (const component of manifest) {
    if (component.generated !== 'wechat-math-outline-atlas') {
      continue;
    }
    try {
      findWechatMathOutlineAtlasMismatch({
        fontDirectory: join(root, component.generatedInputs.fontDirectory),
        runtimeFontDirectory: join(root, component.generatedInputs.runtimeFontDirectory),
        outputPath: join(root, component.requiredPaths[0].path)
      });
    } catch (error) {
      mismatches.push(mismatch(
        'generated-content-mismatch',
        component.requiredPaths?.[0]?.path || component.managedRoot,
        error instanceof Error ? error.message : 'Generated math atlas validation failed.'
      ));
    }
  }
  const expectedTrackedPaths = new Set();

  for (const component of manifest) {
    const { expected, transforms, canCheckUnexpectedFiles } = expectedDestinationFiles(root, component, mismatches);

    for (const [destinationPath, sourcePath] of expected) {
      expectedTrackedPaths.add(destinationPath);
      const destination = join(root, destinationPath);
      const source = join(root, sourcePath);

      if (!existsSync(destination) || !statSync(destination).isFile()) {
        mismatches.push(mismatch(
          'missing-destination',
          destinationPath,
          `Missing prepared frontend runtime asset: ${destinationPath}.`
        ));
        continue;
      }

      if (existsSync(source)) {
        const transformedCopy = transforms.get(destinationPath);
        let expectedContent;
        try {
          expectedContent = transformedCopy
            ? expectedCopyContent(transformedCopy, readFileSync(source))
            : readFileSync(source);
        } catch (error) {
          mismatches.push(mismatch(
            'transform-failed',
            destinationPath,
            error instanceof Error ? error.message : `Unable to transform ${sourcePath}.`
          ));
          continue;
        }
        if (!expectedContent.equals(readFileSync(destination))) {
          mismatches.push(mismatch(
            'content-mismatch',
            destinationPath,
            `Prepared frontend runtime asset differs from ${sourcePath}: ${destinationPath}.`
          ));
        }
      }
    }

    if (component.managedRoot && canCheckUnexpectedFiles) {
      const expectedPaths = new Set(expected.keys());
      for (const destinationPath of walkRelativeFiles(root, component.managedRoot)) {
        if (!expectedPaths.has(destinationPath)) {
          mismatches.push(mismatch(
            'unexpected-destination',
            destinationPath,
            `Unexpected file in managed frontend runtime directory: ${destinationPath}.`
          ));
        }
      }
    }

    mismatches.push(...findRequiredPathMismatches(root, component));
    for (const requirement of component.requiredPaths || []) {
      if ('file' === requirement.type) {
        expectedTrackedPaths.add(requirement.path);
      } else {
        for (const path of walkRelativeFiles(root, requirement.path)) {
          expectedTrackedPaths.add(path);
        }
      }
    }

    const notice = join(root, component.noticeLocation);
    if (!existsSync(notice) || !statSync(notice).isFile()) {
      mismatches.push(mismatch(
        'missing-notice',
        component.noticeLocation,
        `Missing frontend runtime license or notice: ${component.noticeLocation}.`
      ));
    }
  }

  if (checkGitTracking) {
    mismatches.push(...findGitTrackingMismatches(root, expectedTrackedPaths));
  }

  return mismatches;
}

function assertSourcesAvailable(root, manifest) {
  const failures = [];

  failures.push(...findFrontendAssetPackageMismatches(root, manifest));
  for (const component of manifest) {
    for (const copy of normalizedCopies(component)) {
      const source = join(root, copy.source);
      if (!existsSync(source)) {
        failures.push(mismatch('missing-source', copy.source, `Missing frontend runtime source: ${copy.source}.`));
        continue;
      }

      const sourceStat = statSync(source);
      if (('file' === copy.type && !sourceStat.isFile()) || ('directory' === copy.type && !sourceStat.isDirectory())) {
        failures.push(mismatch('invalid-source-type', copy.source, `Frontend runtime source has the wrong type: ${copy.source}.`));
      }
    }

  }

  if (failures.length) {
    throw new Error([
      'Frontend runtime assets cannot be prepared:',
      ...failures.map((failure) => `- ${failure.message}`)
    ].join('\n'));
  }
}

export function prepareFrontendAssets(root = defaultRoot, manifest = frontendRuntimeAssets) {
  validateFrontendAssetManifest(manifest);
  assertSourcesAvailable(root, manifest);

  for (const component of manifest) {
    if (component.managedRoot && normalizedCopies(component).length) {
      rmSync(join(root, component.managedRoot), { recursive: true, force: true });
    }
  }

  for (const component of manifest) {
    for (const copy of normalizedCopies(component)) {
      const source = join(root, copy.source);
      const destination = join(root, copy.destination);

      mkdirSync(dirname(destination), { recursive: true });
      if (copy.transform) {
        writeFileSync(destination, expectedCopyContent(copy, readFileSync(source)));
        continue;
      }
      cpSync(source, destination, {
        recursive: 'directory' === copy.type,
        dereference: true
      });
    }

  }

  for (const component of manifest) {
    if (component.generated === 'wechat-math-outline-atlas') {
      writeWechatMathOutlineAtlas({
        fontDirectory: join(root, component.generatedInputs.fontDirectory),
        runtimeFontDirectory: join(root, component.generatedInputs.runtimeFontDirectory),
        outputPath: join(root, component.requiredPaths[0].path)
      });
    }
  }

  const mismatches = findFrontendAssetMismatches(
    root,
    manifest,
    { checkGitTracking: false }
  );
  if (mismatches.length) {
    throw new Error([
      'Prepared frontend runtime assets did not pass validation:',
      ...mismatches.map((item) => `- ${item.message}`)
    ].join('\n'));
  }
}

function uniqueRequirements(requirements) {
  const seen = new Set();

  return requirements.filter((requirement) => {
    const key = `${requirement.type}:${requirement.path}`;
    if (seen.has(key)) {
      return false;
    }
    seen.add(key);
    return true;
  });
}

export function frontendRuntimeReleaseRequirements(manifest = frontendRuntimeAssets) {
  validateFrontendAssetManifest(manifest);

  return uniqueRequirements(manifest.flatMap((component) => [
    ...normalizedCopies(component).map((copy) => ({
      path: copy.destination,
      type: 'directory' === copy.type ? 'non-empty-dir' : 'file'
    })),
    ...(component.requiredPaths || []),
    {
      path: component.noticeLocation,
      type: 'file'
    }
  ]));
}
