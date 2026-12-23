// Scopes vendored Highlight.js theme stylesheets to the EasyMDE rendered-content
// root so host theme rules such as `.entry-content .hljs` cannot override them.
// The root is `.easymde-rendered-content.easymde-code-mac`, present on every
// surface that loads a code theme, rather than the code theme id class, so
// `easymde_code_themes` aliases that reuse a vendored stylesheet still match.
//
// Palette rules (color/background) get a raised selector that excludes Custom
// CSS mode, plus a zero-specificity-root fallback that only applies in Custom
// CSS mode so user Custom CSS keeps overriding the code theme as before.
// Geometry-only rules keep their original specificity under a `:where()` root
// so the shared code-frame layout keeps winning.

export const RENDERED_CONTENT_ROOT = '.easymde-rendered-content';
export const CODE_FRAME_CLASS = 'easymde-code-mac';
export const CUSTOM_CSS_ACTIVE_CLASS = 'easymde-custom-css-active';

const PALETTE_PROPERTY = /(?:^|;)\s*(?:color|background(?:-color)?)\s*:/i;

function fail(message) {
  throw new Error(`Highlight.js theme scoping failed: ${message}`);
}

function skipString(css, index) {
  const quote = css[index];
  let cursor = index + 1;
  while (cursor < css.length && css[cursor] !== quote) {
    cursor += css[cursor] === '\\' ? 2 : 1;
  }
  if (cursor >= css.length) fail('unterminated string');
  return cursor + 1;
}

function splitSelectorList(selectorText) {
  const selectors = [];
  let depth = 0;
  let start = 0;
  for (let index = 0; index < selectorText.length; index += 1) {
    const character = selectorText[index];
    if (character === '"' || character === "'") {
      index = skipString(selectorText, index) - 1;
    } else if (character === '\\') {
      index += 1;
    } else if (character === '(' || character === '[') {
      depth += 1;
    } else if (character === ')' || character === ']') {
      depth -= 1;
    } else if (character === ',' && depth === 0) {
      selectors.push(selectorText.slice(start, index).trim());
      start = index + 1;
    }
  }
  selectors.push(selectorText.slice(start).trim());
  if (depth !== 0 || selectors.some((selector) => !selector)) {
    fail(`invalid selector list "${selectorText}"`);
  }
  return selectors;
}

export function scopeHighlightThemeCss(css, themeId) {
  if (typeof css !== 'string' || !/^[a-z0-9-]+$/.test(themeId ?? '')) {
    fail('a CSS string and a lowercase theme id are required');
  }

  const themeRoot = `${RENDERED_CONTENT_ROOT}.${CODE_FRAME_CLASS}`;
  const raisedRoot = `${themeRoot}:not(.${CUSTOM_CSS_ACTIVE_CLASS})`;
  const customFallbackRoot = `:where(${themeRoot}.${CUSTOM_CSS_ACTIVE_CLASS})`;
  const geometryRoot = `:where(${themeRoot})`;

  let output = '';
  let cursor = 0;
  let rules = 0;

  while (cursor < css.length) {
    if (css.startsWith('/*', cursor)) {
      const end = css.indexOf('*/', cursor + 2);
      if (end < 0) fail('unterminated comment');
      output += css.slice(cursor, end + 2);
      cursor = end + 2;
      continue;
    }
    if (/\s/.test(css[cursor])) {
      output += css[cursor];
      cursor += 1;
      continue;
    }
    if (css[cursor] === '@') fail('at-rules are not supported');

    const open = css.indexOf('{', cursor);
    if (open < 0) fail('trailing content outside a rule');
    let close = open + 1;
    while (close < css.length && css[close] !== '}') {
      if (css[close] === '{') fail('nested rules are not supported');
      if (css[close] === '"' || css[close] === "'") close = skipString(css, close);
      else if (css.startsWith('/*', close)) {
        const commentEnd = css.indexOf('*/', close + 2);
        if (commentEnd < 0) fail('unterminated comment');
        close = commentEnd + 2;
      }
      else close += 1;
    }
    if (close >= css.length) fail('unterminated rule');

    const selectors = splitSelectorList(css.slice(cursor, open));
    const body = css.slice(open + 1, close);
    // Raised and Custom CSS fallback selectors live in separate rules so each
    // keeps its own specificity in every selector-matching engine.
    output += PALETTE_PROPERTY.test(body.replace(/\/\*[\s\S]*?\*\//g, ''))
      ? `${selectors.map((selector) => `${raisedRoot} ${selector}`).join(',')}{${body}}`
        + `${selectors.map((selector) => `${customFallbackRoot} ${selector}`).join(',')}{${body}}`
      : `${selectors.map((selector) => `${geometryRoot} ${selector}`).join(',')}{${body}}`;
    cursor = close + 1;
    rules += 1;
  }

  if (!rules) fail('no CSS rules found');
  return output;
}
