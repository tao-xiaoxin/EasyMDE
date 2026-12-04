import { readFileSync } from 'node:fs';
import { pathToFileURL } from 'node:url';

const successPattern = /^Success:\s+Checks complete\. No errors found\./m;

export const ACCEPTED_PLUGIN_CHECK_WARNINGS = Object.freeze([
  Object.freeze({
    // The installable ZIP intentionally ships THIRD-PARTY-NOTICES.md (auditable
    // license/source metadata for bundled Composer packages and runtime assets)
    // and UPGRADING.md (backup, lazy-migration, revision, and rollback guidance).
    code: 'unexpected_markdown_file',
    files: Object.freeze(['THIRD-PARTY-NOTICES.md', 'UPGRADING.md']),
    rationale: 'Intentional bundled runtime notice and upgrade documentation shipped in the GitHub release ZIP.'
  }),
  Object.freeze({
    // EasyMDE ships self-contained GitHub release ZIPs with bundled language files
    // rather than relying only on WordPress.org language packs.
    code: 'load_plugin_textdomainFound',
    files: Object.freeze(['src/Plugin.php']),
    rationale: 'Explicit load_plugin_textdomain() call in src/Plugin.php required for bundled GitHub release translations.'
  })
]);

function normalizePluginFilePath(file) {
  if ('string' !== typeof file) {
    return '';
  }

  let normalized = file.trim().replaceAll('\\', '/').replace(/^\.\//, '');
  const marker = '/wp-content/plugins/easymde/';
  const markerIndex = normalized.lastIndexOf(marker);
  if (-1 !== markerIndex) {
    normalized = normalized.slice(markerIndex + marker.length);
  } else if (normalized.startsWith('easymde/')) {
    normalized = normalized.slice('easymde/'.length);
  }

  return normalized;
}

function matchesAcceptedWarningCode(code, expectedCode) {
  if ('string' !== typeof code) {
    return false;
  }

  const trimmed = code.trim();
  return trimmed === expectedCode || trimmed.endsWith(`.${expectedCode}`);
}

export function isAcceptedPluginCheckWarning(warning) {
  if (!warning || 'object' !== typeof warning) {
    return false;
  }

  const normalizedFile = normalizePluginFilePath(warning.file);
  if (!normalizedFile) {
    return false;
  }

  return ACCEPTED_PLUGIN_CHECK_WARNINGS.some(
    (entry) => matchesAcceptedWarningCode(warning.code, entry.code)
      && entry.files.includes(normalizedFile)
  );
}

export function getUnexpectedPluginCheckWarnings(results) {
  if (!results || !Array.isArray(results.warnings)) {
    return [];
  }

  return results.warnings.filter((warning) => !isAcceptedPluginCheckWarning(warning));
}

export function parsePluginCheckOutput(output) {
  const trimmed = output.trim();

  if (successPattern.test(trimmed)) {
    return {
      pass: true,
      errors: [],
      warnings: []
    };
  }

  let results;
  try {
    results = JSON.parse(trimmed);
  } catch (error) {
    throw new Error(`Plugin Check output was not machine-readable JSON: ${error.message}`);
  }

  if (Array.isArray(results)) {
    const errors = results.filter((result) => 'ERROR' === result?.type);
    const warnings = results.filter((result) => 'WARNING' === result?.type);

    return {
      pass: 0 === errors.length && 0 === getUnexpectedPluginCheckWarnings({ warnings }).length,
      errors,
      warnings,
      rows: results
    };
  }

  if (
    results
    && 'object' === typeof results
    && Array.isArray(results.errors)
    && Array.isArray(results.warnings)
  ) {
    return results;
  }

  throw new Error('Plugin Check strict-json output must include errors and warnings arrays.');
}

export function hasPluginCheckErrors(results) {
  return Array.isArray(results.errors) && results.errors.length > 0;
}

export function hasPluginCheckFailures(results) {
  return hasPluginCheckErrors(results) || getUnexpectedPluginCheckWarnings(results).length > 0;
}

function formatRowSummary(row) {
  const type = row?.type || 'ISSUE';
  const code = row?.code || 'unknown_code';
  const file = normalizePluginFilePath(row?.file) || '(no file)';
  const line = Number.isInteger(row?.line) ? `:${row.line}` : '';

  return `- [${type}] ${code} at ${file}${line}`;
}

function runCli(argv) {
  const outputPath = argv[2];

  if (!outputPath) {
    throw new Error('Usage: node scripts/plugin-check-results.mjs <plugin-check-output-file> [plugin-check-exit-status]');
  }

  const results = parsePluginCheckOutput(readFileSync(outputPath, 'utf8'));
  const unexpectedWarnings = getUnexpectedPluginCheckWarnings(results);

  if (hasPluginCheckErrors(results) || unexpectedWarnings.length > 0) {
    const lines = [];
    if (hasPluginCheckErrors(results)) {
      lines.push('Plugin Check reported ERROR rows:');
      lines.push(...results.errors.map(formatRowSummary));
    }
    if (unexpectedWarnings.length > 0) {
      lines.push('Plugin Check reported unallowlisted WARNING rows:');
      lines.push(...unexpectedWarnings.map(formatRowSummary));
    }
    console.error(lines.join('\n'));
    process.exit(1);
  }

  process.exit(0);
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  try {
    runCli(process.argv);
  } catch (error) {
    console.error(error.message);
    process.exit(2);
  }
}
