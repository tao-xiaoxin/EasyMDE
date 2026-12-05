import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';

const css = readFileSync(
  new URL('../../assets/css/admin/toolbar.css', import.meta.url),
  'utf8'
);

function ruleBody(selector) {
  const escaped = selector.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  const match = css.match(new RegExp(`${escaped}\\s*\\{([^}]*)\\}`, 's'));
  assert.ok(match, `Missing CSS rule for ${selector}`);
  return match[1];
}

test('toolbar icons use one stable local SVG box and compact ghost-button contract', () => {
  const toolbar = ruleBody('.easymde-toolbar');
  assert.doesNotMatch(toolbar, /radial-gradient|linear-gradient/);

  const menuButton = ruleBody(
    '.easymde-editor:not(.is-immersive) .easymde-toolbar-button-menu.easymde-toolbar-button-compact'
  );
  assert.match(menuButton, /width:\s*44px;/);
  assert.match(menuButton, /min-width:\s*44px;/);

  const icon = ruleBody(
    '.easymde-editor:not(.is-immersive) .easymde-toolbar-icon'
  );
  assert.match(icon, /display:\s*block;/);
  assert.match(icon, /width:\s*16px;/);
  assert.match(icon, /height:\s*16px;/);

  const chevron = ruleBody(
    '.easymde-editor:not(.is-immersive) .easymde-toolbar-chevron'
  );
  assert.match(chevron, /width:\s*12px;/);
  assert.match(chevron, /height:\s*12px;/);

  const compact = ruleBody(
    '.easymde-editor:not(.is-immersive) .easymde-toolbar-button-compact'
  );
  assert.match(compact, /width:\s*32px;/);
  assert.match(compact, /min-width:\s*32px;/);
});

test('ordinary heading glyph stays borderless and free of nested boxes', () => {
  const glyph = ruleBody(
    '.easymde-editor:not(.is-immersive) .easymde-toolbar-text-icon'
  );
  assert.match(glyph, /background:\s*transparent;/);
  assert.match(glyph, /border-radius:\s*0;/);

  const headingGlyph = ruleBody(
    '.easymde-editor:not(.is-immersive) .easymde-toolbar-glyph-heading'
  );
  assert.match(headingGlyph, /width:\s*16px;/);
  assert.match(headingGlyph, /height:\s*16px;/);
  assert.match(headingGlyph, /background:\s*transparent;/);
  assert.match(headingGlyph, /font-size:\s*14px;/);
  assert.match(headingGlyph, /font-weight:\s*600;/);

  const interactive = ruleBody(
    '.easymde-editor:not(.is-immersive) .easymde-toolbar-button:hover,\n.easymde-editor:not(.is-immersive) .easymde-toolbar-button:focus'
  );
  assert.match(interactive, /transform:\s*none;/);
});

test('ordinary heading dropdown leaves no segmented heading-button CSS owner', () => {
  assert.doesNotMatch(
    css,
    /\.easymde-toolbar-heading-(?:group|button)\b/
  );
});

test('shared toolbar buttons use calm ghost transitions, focus-visible rings, and reduced-motion guard', () => {
  const button = ruleBody('.easymde-toolbar-button');
  assert.match(button, /border:\s*1px solid transparent;/);
  assert.match(button, /background:\s*transparent;/);
  assert.doesNotMatch(button, /transform/);

  const focusVisible = ruleBody('.easymde-toolbar-button:focus-visible');
  assert.match(focusVisible, /outline:\s*2px solid var\(--easymde-chrome-accent, #2271b1\);/);

  const menuButton = ruleBody('.easymde-toolbar-button-menu');
  assert.match(menuButton, /width:\s*auto;/);
  assert.match(menuButton, /min-width:\s*44px;/);

  // Keep base hover/active at (0, 2, 0) specificity so semantic .is-active and WeChat copy hover rules win.
  assert.match(
    css,
    /\.easymde-toolbar-button:hover:where\(:not\(:disabled\):not\(\[aria-disabled="true"\]\)\)/
  );
  assert.match(
    css,
    /\.easymde-toolbar-button:active:where\(:not\(:disabled\):not\(\[aria-disabled="true"\]\)\)/
  );

  assert.match(css, /@media \(prefers-reduced-motion:\s*reduce\)/);
});
