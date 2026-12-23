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
    '.easymde-publish-sticky input:checked + span',
    '.easymde-publish-password input:focus',
    '.easymde-publish-progress > span'
  ];
  for (const selector of selectors) {
    const body = ruleBody(editorCss, selector);
    assert.match(body, /var\(--easymde-(?:chrome|admin)-accent/, `${selector} uses an accent token`);
    assert.doesNotMatch(body, /(?<!, )#(?:2271b1|135e96|f0f6fc|c5d9ed|b9cde2)\b/, `${selector} has no bare WP blue`);
  }
  assert.match(ruleBody(editorCss, '.easymde-publish-visibility > h3 svg'), /color:\s*#108648;/, 'semantic green stays');
  assert.match(ruleBody(editorCss, '.easymde-publish-field.is-categories h3 svg'), /color:\s*#108648;/, 'semantic green stays');
  assert.match(ruleBody(editorCss, '.easymde-publish-field.is-excerpt h3 svg'), /color:\s*#50575e;/, 'neutral excerpt icon stays');
  assert.match(ruleBody(editorCss, '.easymde-publish-options'), /border:\s*1px solid #d5dae0;[\s\S]*background:\s*#f6f7f8;/, 'options card stays neutral');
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

test('publish dialog keeps the restrained de-AI shell, wrapping, resizing, and reduced-motion guards', () => {
  assert.match(
    ruleBody(editorCss, '.easymde-publish-dialog'),
    /border:\s*1px solid #d5dae0;[\s\S]*border-radius:\s*12px;/
  );
  assert.match(ruleBody(editorCss, '.easymde-publish-dialog-header'), /background:\s*#f6f7f8;/);
  assert.match(
    ruleBody(editorCss, '.easymde-publish-heading-icon'),
    /width:\s*40px;[\s\S]*height:\s*40px;[\s\S]*border-radius:\s*10px;/
  );
  assert.match(
    ruleBody(editorCss, '.easymde-publish-dialog-footer button.is-primary'),
    /box-shadow:\s*none;/
  );
  assert.doesNotMatch(editorCss, /easymde-publish-(?:header-decoration|header-hills|header-sparkle|heading-sparkle|button-sparkles)|easymde-header-hill-|@keyframes easymde-publish-sparkle/);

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
  assert.match(reduced[1], /\.easymde-publish-progress-spinner\s*\{\s*animation:\s*none;/);
  assert.match(reduced[1], /\.easymde-publish-dialog-footer button\s*\{\s*transition:\s*none;/);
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
