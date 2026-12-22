import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';

const read = (name) => readFileSync(new URL(`../../assets/css/admin/${name}`, import.meta.url), 'utf8');
const toolbarCss = read('toolbar.css');
const popoverCss = read('popover.css');
const editorCss = read('editor.css');
const messageAlertCss = read('message-alert.css');

function ruleBody(source, selector) {
  const escaped = selector.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  const match = source.match(new RegExp(`(?:^|\\n)${escaped}\\s*\\{([^}]*)\\}`, 's'));
  assert.ok(match, `Missing CSS rule for ${selector}`);
  return match[1];
}

function withoutColorTokenFallbacks(source) {
  return source.replace(
    /var\(\s*--[a-z0-9-]+\s*,\s*(?:#[0-9a-f]{3,8}|rgba?\([^)]*\)|\d+\s*,\s*\d+\s*,\s*\d+)\s*\)/gi,
    'var(--token)'
  );
}

test('chrome accent tokens resolve from the admin color scheme with fresh fallbacks', () => {
  const editor = ruleBody(toolbarCss, '.easymde-editor');
  for (const [token, fallback] of [
    ['accent', '#2271b1'],
    ['accent-rgb', '34, 113, 177'],
    ['accent-hover', '#135e96'],
    ['accent-active', '#0e4a76'],
    ['accent-soft', '#eef5fb'],
    ['accent-border', '#b8d4ea']
  ]) {
    assert.ok(
      editor.includes(`--easymde-chrome-${token}: var(--easymde-admin-${token}, ${fallback});`),
      `--easymde-chrome-${token} must follow --easymde-admin-${token}`
    );
  }
  assert.match(editor, /--easymde-chrome-wechat:\s*#077a3d;/, 'WeChat green stays semantic');
});

test('publish dialog accent surfaces follow the admin color scheme', () => {
  const selectors = [
    '.easymde-publish-heading-icon',
    '.easymde-publish-title-row > span',
    '.easymde-publish-dialog-close:focus-visible',
    '.easymde-publish-field.is-tags h3 svg',
    '.easymde-publish-field-heading > span.is-count',
    '.easymde-publish-tags-input:focus-within',
    '.easymde-publish-field > textarea:focus',
    '.easymde-publish-featured-empty',
    '.easymde-publish-featured-empty:hover',
    '.easymde-publish-featured-empty:focus-visible',
    '.easymde-publish-visibility > div[role="radiogroup"] label.is-active',
    '.easymde-publish-visibility > div[role="radiogroup"] label.is-active > span',
    '.easymde-publish-visibility > div[role="radiogroup"] label.is-active i',
    '.easymde-publish-options > h3 svg',
    '.easymde-publish-options input:checked + .easymde-publish-switch',
    '.easymde-publish-options input:focus-visible + .easymde-publish-switch',
    '.easymde-publish-switch i',
    '.easymde-publish-dialog-footer > p > span',
    '.easymde-publish-progress-spinner',
    '.easymde-publish-dialog-footer button:focus-visible',
    '.easymde-publish-dialog-footer button.is-primary',
    '.easymde-publish-dialog-footer button.is-primary:hover:not(:disabled)',
    '.easymde-publish-header-sparkle',
    '.easymde-publish-header-sparkle.is-large',
    '#easymde-header-hill-back stop',
    '#easymde-header-hill-mid stop',
    '#easymde-header-hill-front stop',
    '.easymde-publish-options',
    '.easymde-publish-progress > span'
  ];
  for (const selector of selectors) {
    const body = ruleBody(editorCss, selector);
    assert.match(body, /var\(--easymde-(?:chrome|admin)-accent/, `${selector} uses an accent token`);
    assert.doesNotMatch(body, /(?<!, )#(?:2271b1|135e96|f0f6fc|c5d9ed|b9cde2)\b/, `${selector} has no bare WP blue`);
  }
  assert.match(ruleBody(editorCss, '.easymde-publish-visibility > h3 svg'), /color:\s*#0f9f6e;/, 'semantic green stays');
  assert.match(ruleBody(editorCss, '.easymde-publish-field.is-categories h3 svg'), /color:\s*#0f9f6e;/, 'semantic green stays');
  assert.match(ruleBody(editorCss, '.easymde-publish-field.is-excerpt h3 svg'), /color:\s*#7c3aed;/, 'semantic purple stays');
  const publishBlock = editorCss.slice(
    editorCss.indexOf('.easymde-publish-dialog {'),
    editorCss.indexOf('.easymde-publish-dialog button:disabled')
  );
  assert.doesNotMatch(
    withoutColorTokenFallbacks(publishBlock),
    /#(?:2563eb|2f6bef|2258e0|3b82f6|dbeafe|eff6ff|bfdbfe|d0ddf8|d6e4f8|c9d7f6|7fa8f0|8fb4f2|a9c2ff|2271b1|135e96|0e4a76|eef5fb|b8d4ea|c5d9ed|f0f6fc)\b|rgba\(37,\s*99,\s*235/i,
    'restored publish dialog has no hard-coded blue outside token fallbacks'
  );
});

test('restored publish dialog keeps decoration, wrapping, resizing, and reduced-motion guards', () => {
  const decoration = ruleBody(editorCss, '.easymde-publish-header-decoration');
  assert.match(decoration, /position:\s*absolute;/);
  assert.match(decoration, /inset:\s*0;/);
  assert.match(decoration, /pointer-events:\s*none;/);

  const hills = ruleBody(editorCss, '.easymde-publish-header-hills');
  assert.match(hills, /bottom:\s*0;/);
  assert.match(hills, /width:\s*100%;/);
  assert.match(hills, /height:\s*82px;/);
  assert.match(
    ruleBody(editorCss, '.easymde-publish-header-sparkle.is-large'),
    /width:\s*18px;[\s\S]*animation:\s*easymde-publish-sparkle-large/
  );
  assert.match(
    ruleBody(editorCss, '.easymde-publish-header-sparkle.is-small'),
    /width:\s*13px;[\s\S]*animation:\s*easymde-publish-sparkle-small/
  );
  assert.match(editorCss, /@keyframes easymde-publish-sparkle-large\s*\{/);
  assert.match(editorCss, /@keyframes easymde-publish-sparkle-small\s*\{/);

  assert.match(ruleBody(editorCss, '.easymde-publish-title-row'), /flex-wrap:\s*wrap;/);
  assert.match(
    ruleBody(editorCss, '.easymde-publish-field.is-excerpt .easymde-publish-field-heading'),
    /flex-wrap:\s*wrap;[\s\S]*overflow-wrap:\s*anywhere;/
  );
  assert.match(
    ruleBody(editorCss, '.easymde-publish-excerpt-count'),
    /margin-inline-start:\s*auto;[\s\S]*white-space:\s*nowrap;/
  );
  assert.match(ruleBody(editorCss, '.easymde-publish-field > textarea'), /resize:\s*vertical;/);

  const publishSource = editorCss.slice(editorCss.indexOf('.easymde-publish-backdrop'));
  const reduced = publishSource.match(/@media \(prefers-reduced-motion: reduce\)\s*\{([\s\S]*?)\n\}/);
  assert.ok(reduced, 'missing publish reduced-motion block');
  assert.match(
    reduced[1],
    /\.easymde-publish-header-sparkle\.is-large,\s*\.easymde-publish-header-sparkle\.is-small\s*\{\s*animation:\s*none;/
  );
  assert.match(reduced[1], /\.easymde-publish-dialog-footer button\s*\{\s*transition:\s*none;/);
  assert.match(
    reduced[1],
    /\.easymde-publish-dialog-footer button\.is-primary:hover:not\(:disabled\)\s*\{\s*transform:\s*none;/
  );
});

test('chrome stylesheets keep no bare WP default blue outside token fallbacks', () => {
  const chrome = [
    ['toolbar.css', toolbarCss],
    ['popover.css', popoverCss],
    ['message-alert.css', messageAlertCss],
    ['editor.css (chrome sections)', editorCss.slice(0, editorCss.indexOf('.easymde-publish-dialog button:disabled'))]
  ];
  for (const [name, source] of chrome) {
    assert.doesNotMatch(source, /(?<![(,] ?)#(?:2271b1|135e96|eef5fb|b8d4ea|f0f6fc|c5d9ed|0e4a76)\b/i, name);
  }
  assert.match(
    ruleBody(editorCss, '.easymde-editor-context-menu__viewport'),
    /--easymde-context-menu-focus:\s*var\(--easymde-admin-accent, #2271b1\);/
  );
});
