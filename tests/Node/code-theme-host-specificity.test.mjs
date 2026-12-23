import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import test from 'node:test';
import { JSDOM } from 'jsdom';

const repoRoot = dirname(dirname(dirname(fileURLToPath(import.meta.url))));
const source = (path) => readFileSync(join(repoRoot, path), 'utf8');

// Host WordPress theme rules observed overriding EasyMDE code themes. The host
// stylesheet loads after EasyMDE assets, which is the worst case for ties.
const HOST_COLOR = 'rgb(1, 2, 3)';
const HOST_BACKGROUND = 'rgb(4, 5, 6)';
const HOST_DARK_COLOR = 'rgb(7, 8, 9)';
const HOST_DARK_BACKGROUND = 'rgb(10, 11, 12)';
const HOST_CSS = `
.single-article__content .hljs { color: ${HOST_COLOR}; background: ${HOST_BACKGROUND}; }
.single-article__content .hljs-string,
.single-article__content .hljs-built_in,
.single-article__content .hljs-comment { color: ${HOST_COLOR}; }
html[data-theme="dark"] .single-article__content .hljs { color: ${HOST_DARK_COLOR}; background: ${HOST_DARK_BACKGROUND}; }
`;

const TOKEN_CLASSES = ['hljs-string', 'hljs-built_in', 'hljs-comment', 'hljs-keyword'];
const CUSTOM_CODE_COLOR = 'rgb(201, 202, 203)';
const CUSTOM_CODE_BACKGROUND = 'rgb(204, 205, 206)';
const CUSTOM_TOKEN_COLOR = 'rgb(207, 208, 209)';
// Shape produced by CustomCssPolicy::scope() for a user Custom CSS item.
const CUSTOM_SCOPE = '.easymde-rendered-content.easymde-custom-css-active';
const CUSTOM_CSS = `
${CUSTOM_SCOPE} pre > code.hljs { color: ${CUSTOM_CODE_COLOR}; background: ${CUSTOM_CODE_BACKGROUND}; }
${TOKEN_CLASSES.map((className) => `${CUSTOM_SCOPE} .${className}`).join(', ')} { color: ${CUSTOM_TOKEN_COLOR}; }
`;

function registeredCodeThemes() {
  return Array.from(
    source('src/Theme/CodeThemeRegistry.php').matchAll(
      /=>\s*\$this->theme\(\s*'([^']+)'[\s\S]*?'([^']+\.css)'/g
    ),
    ([, id, assetPath]) => ({ id, assetPath })
  );
}

function resolveVar(computed, value) {
  const seen = new Set();
  let resolved = value.trim();
  while (/^var\(\s*(--[\w-]+)\s*\)$/.test(resolved)) {
    const name = resolved.match(/^var\(\s*(--[\w-]+)\s*\)$/)[1];
    assert.ok(!seen.has(name), `cyclic custom property ${name}`);
    seen.add(name);
    resolved = computed.getPropertyValue(name).trim();
  }
  return resolved;
}

function normalizeColor(window, value) {
  if (!value) return value;
  const probe = window.document.createElement('span');
  probe.style.color = value;
  return probe.style.color || value;
}

function splitTopLevel(text) {
  const parts = [];
  let depth = 0;
  let start = 0;
  for (let index = 0; index < text.length; index += 1) {
    const character = text[index];
    if (character === '(' || character === '[') depth += 1;
    else if (character === ')' || character === ']') depth -= 1;
    else if (character === ',' && depth === 0) {
      parts.push(text.slice(start, index).trim());
      start = index + 1;
    }
  }
  parts.push(text.slice(start).trim());
  return parts.filter(Boolean);
}

// jsdom ranks a rule by the most specific selector in its list even when that
// selector does not match. Browsers rank each matching selector separately, so
// expand lists into one rule per selector (cascade-equivalent for flat CSS).
function expandSelectorLists(css) {
  const flat = css.replace(/\/\*[\s\S]*?\*\//g, '');
  assert.doesNotMatch(flat, /@/, 'theme CSS must stay flat for this check');
  return flat.replace(/([^{}]+)\{([^{}]*)\}/g, (_, selectors, body) =>
    splitTopLevel(selectors).map((selector) => `${selector}{${body}}`).join('\n'));
}

function renderColors({ themeCss, themeId, hostCss = '', customCss = '', dark = false, customActive = false }) {
  const rootClasses = [
    'easymde-rendered-content',
    'easymde-code-mac',
    customActive ? 'easymde-markdown-theme-custom' : 'easymde-markdown-theme-default',
    customActive ? 'easymde-custom-css-active' : '',
    `easymde-code-theme-${themeId}`
  ].filter(Boolean).join(' ');
  const tokens = TOKEN_CLASSES.map((className) => `<span class="${className}">t</span>`).join('');
  const dom = new JSDOM(`<!doctype html>
<html${dark ? ' data-theme="dark"' : ''}><head>
<style id="theme">${expandSelectorLists(themeCss)}</style>
<style id="custom">${expandSelectorLists(customCss)}</style>
<style id="host">${expandSelectorLists(hostCss)}</style>
</head><body>
<div class="single-article__content">
  <article class="${rootClasses}"><pre><code class="hljs language-js">plain${tokens}</code></pre></article>
</div>
</body></html>`);
  const { window } = dom;
  const read = (element, property) => {
    const computed = window.getComputedStyle(element);
    if (property === 'background-color') {
      // jsdom does not expand a winning `background: var(...)` shorthand into
      // background-color, so read the winning shorthand first.
      const shorthand = resolveVar(computed, computed.getPropertyValue('background'));
      if (shorthand) return normalizeColor(window, shorthand);
    }
    return normalizeColor(window, resolveVar(computed, computed.getPropertyValue(property)));
  };
  const code = window.document.querySelector('code.hljs');
  const result = {
    'code color': read(code, 'color'),
    'code background': read(code, 'background-color'),
    'code padding': ['top', 'right', 'bottom', 'left']
      .map((side) => window.getComputedStyle(code).getPropertyValue(`padding-${side}`))
      .join(' ')
  };
  for (const className of TOKEN_CLASSES) {
    result[`.${className} color`] = read(window.document.querySelector(`.${className}`), 'color');
  }
  window.close();
  return result;
}

const RAISED_ROOT_MARKER = ':not(.easymde-custom-css-active)';

// Drops every rule whose selectors all carry the host-proof raised root, which
// yields the stylesheet as Custom CSS mode sees it.
function withoutRaisedRules(css) {
  return css.replace(/\/\*[\s\S]*?\*\//g, '').replace(/[^{}]+\{[^{}]*\}/g, (rule) => {
    const selectors = rule.slice(0, rule.indexOf('{'));
    const parts = selectors.split(/,(?![^(]*\))/);
    return parts.every((part) => part.includes(RAISED_ROOT_MARKER)) ? '' : rule;
  });
}

const themes = registeredCodeThemes();
// terminal-noir already outranks plain Custom CSS through its
// `.easymde-code-mac pre code.hljs` frame selectors on main; it is unchanged
// here and only covered by the "raised rules do not leak" assertion below.
const OUTRANKS_PLAIN_CUSTOM_CSS = new Set(['terminal-noir']);
const vendorThemeIds = new Set(['atom-one-dark', 'atom-one-light', 'github', 'github-dark', 'monokai', 'vs2015', 'xcode']);

test('the registry exposes every built-in code theme to the host specificity check', () => {
  const ids = themes.map(({ id }) => id);
  for (const id of ['atom-one-dark', 'atom-one-light', 'github', 'github-dark', 'monokai', 'vs2015', 'xcode', 'fullstack-blue', 'wechat-inspired', 'terminal-noir', 'inkwell-code']) {
    assert.ok(ids.includes(id), `missing registered code theme ${id}`);
  }
  assert.equal(new Set(ids).size, ids.length);
});

for (const { id, assetPath } of themes) {
  const themeCss = source(assetPath);

  test(`${id} keeps its code and token colors under host theme rules`, () => {
    const baseline = renderColors({ themeCss, themeId: id });

    assert.notEqual(baseline['code color'], '', `${id} must set a code color`);
    assert.notEqual(baseline['code background'], '', `${id} must set a code background`);
    for (const value of Object.values(baseline)) {
      assert.ok(
        ![HOST_COLOR, HOST_BACKGROUND, HOST_DARK_COLOR, HOST_DARK_BACKGROUND].includes(value),
        `${id} baseline unexpectedly equals a host probe color`
      );
    }

    for (const dark of [false, true]) {
      assert.deepEqual(
        renderColors({ themeCss, themeId: id, hostCss: HOST_CSS, dark }),
        baseline,
        `${id} colors changed under ${dark ? 'dark' : 'light'} host rules`
      );
    }
  });

  test(`${id} still yields to scoped user Custom CSS`, () => {
    // Production order: Custom CSS is inlined after the article theme and
    // before the code-theme stylesheet; also check the reverse order.
    const customFirst = renderColors({
      themeCss: `${CUSTOM_CSS}\n${themeCss}`,
      themeId: id,
      customActive: true
    });
    const customLast = renderColors({
      themeCss,
      themeId: id,
      customCss: CUSTOM_CSS,
      customActive: true
    });

    if (!OUTRANKS_PLAIN_CUSTOM_CSS.has(id)) {
      assert.equal(customLast['code color'], CUSTOM_CODE_COLOR, `${id} code color`);
      assert.equal(customLast['code background'], CUSTOM_CODE_BACKGROUND, `${id} code background`);
      for (const className of TOKEN_CLASSES) {
        assert.equal(customLast[`.${className} color`], CUSTOM_TOKEN_COLOR, `${id} .${className}`);
      }
    }
    if (vendorThemeIds.has(id)) {
      assert.deepEqual(customFirst, customLast, `${id} Custom CSS must win regardless of stylesheet order`);
    }

    // The raised host-proof rules must not change anything in Custom CSS mode.
    for (const [label, customCss, prefix] of [['after', CUSTOM_CSS, ''], ['before', '', `${CUSTOM_CSS}\n`]]) {
      const options = { themeId: id, customCss, customActive: true };
      assert.deepEqual(
        renderColors({ ...options, themeCss: `${prefix}${themeCss}` }),
        renderColors({ ...options, themeCss: `${prefix}${withoutRaisedRules(themeCss)}` }),
        `${id} raised rules leaked into Custom CSS mode (Custom CSS ${label} theme)`
      );
    }
  });

  test(`${id} raised rules exclude Custom CSS mode and use no !important`, () => {
    assert.doesNotMatch(themeCss, /!important/);
    assert.ok(themeCss.includes(RAISED_ROOT_MARKER) || id === 'terminal-noir', `${id} must ship raised selectors`);
  });
}

// A site can register another code theme id through `easymde_code_themes`
// whose asset_path reuses a vendored stylesheet; the root then carries only
// the alias id class, so vendored rules must not depend on the canonical id.
for (const { id, assetPath } of themes.filter(({ id }) => vendorThemeIds.has(id))) {
  const themeCss = source(assetPath);
  const aliasId = `my-${id}`;

  test(`${aliasId} alias reusing the ${id} stylesheet matches the canonical theme`, () => {
    const canonical = renderColors({ themeCss, themeId: id });
    assert.notEqual(canonical['code padding'], '0px 0px 0px 0px', `${id} must set code padding`);

    for (const hostCss of ['', HOST_CSS]) {
      for (const dark of [false, true]) {
        assert.deepEqual(
          renderColors({ themeCss, themeId: aliasId, hostCss, dark }),
          canonical,
          `${aliasId} differs from ${id} (${hostCss ? 'with' : 'without'} ${dark ? 'dark' : 'light'} host rules)`
        );
      }
    }

    const custom = renderColors({ themeCss, themeId: aliasId, customCss: CUSTOM_CSS, customActive: true });
    assert.equal(custom['code color'], CUSTOM_CODE_COLOR, `${aliasId} code color`);
    assert.equal(custom['code background'], CUSTOM_CODE_BACKGROUND, `${aliasId} code background`);
    for (const className of TOKEN_CLASSES) {
      assert.equal(custom[`.${className} color`], CUSTOM_TOKEN_COLOR, `${aliasId} .${className}`);
    }
    assert.deepEqual(
      renderColors({ themeCss: `${CUSTOM_CSS}\n${themeCss}`, themeId: aliasId, customActive: true }),
      custom,
      `${aliasId} Custom CSS must win regardless of stylesheet order`
    );
  });
}
