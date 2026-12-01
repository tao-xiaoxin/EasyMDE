import { isSvgElement, isTaskListCheckbox } from './wechat-clone-metadata';

const ZERO_LINE_HEIGHT_TOKEN =
  '(?:0+(?:\\.0+)?|\\.0+)(?:px|em|rem|ex|ch|cap|ic|lh|rlh|vw|vh|vi|vb|vmin|vmax|svw|svh|lvw|lvh|dvw|dvh|cqw|cqh|cqi|cqb|cqmin|cqmax|cm|mm|q|in|pt|pc|%)?';
const FONT_SHORTHAND_ZERO_LINE_HEIGHT = new RegExp(`^\\s*${ZERO_LINE_HEIGHT_TOKEN}(?=\\s|$)`, 'iu');
const ZERO_LINE_HEIGHT_VALUE = new RegExp(`^${ZERO_LINE_HEIGHT_TOKEN}$`, 'iu');
const TASK_CHECKBOX_PORTABLE_CHECKMARK_GLYPH = /^[✓✔✕✖✗✘]$/u;
export const TASK_CHECKBOX_PORTABLE_CHECKMARK_FONT_FAMILY =
  'Arial, "Helvetica Neue", Helvetica, sans-serif';
const PORTABLE_SYSTEM_SANS_FONT_FAMILIES = new Set([
  '-apple-system',
  'arial',
  'blinkmacsystemfont',
  'helvetica',
  'helvetica neue',
  'hiragino sans gb',
  'microsoft yahei',
  'noto sans',
  'noto sans cjk sc',
  'pingfang sc',
  'roboto',
  'sans-serif',
  'segoe ui',
  'sf pro',
  'sf pro text',
  'system-ui',
  'ui-sans-serif'
]);
const FONT_SIZE_TOKEN =
  /^(?:(?:\d+(?:\.\d+)?|\.\d+)(?:px|em|rem|ex|ch|cap|ic|lh|rlh|vw|vh|vi|vb|vmin|vmax|svw|svh|lvw|lvh|dvw|dvh|cqw|cqh|cqi|cqb|cqmin|cqmax|cm|mm|q|in|pt|pc|%)|(?:calc|min|max|clamp)\(|xx-small|x-small|small|medium|large|x-large|xx-large|xxx-large|smaller|larger)$/iu;

export type ZeroLineHeightPrecomputed = Readonly<{
  computed?: CSSStyleDeclaration | undefined;
  isSvg?: boolean | undefined;
  isTaskListCheckbox?: boolean | undefined;
}>;

function isInlineScriptElement(
  source: Element,
  pseudoElement: boolean,
  precomputed?: ZeroLineHeightPrecomputed
): boolean {
  if (pseudoElement || ('SUB' !== source.tagName && 'SUP' !== source.tagName)) return false;
  return precomputed?.computed?.getPropertyValue('display') === 'inline'
    && !(precomputed?.isSvg ?? isSvgElement(source));
}

/**
 * Determine whether zero line-height declarations should be stripped from an
 * element's portable WeChat styles:
 * - Task checkbox owners and empty decoration pseudos (text pseudos keep their
 *   zero line-height paint box because Chromium uses it for glyph alignment).
 * - Non-SVG, non-pseudo inline `<sub>` and `<sup>` elements, whose Normalize-style
 *   `line-height: 0` otherwise triggers WeChat's `#1.3 line-height` check.
 */
function shouldStripZeroLineHeight(
  source: Element,
  pseudoElement = false,
  pseudoHasTextContent = false,
  precomputed?: ZeroLineHeightPrecomputed
): boolean {
  if (precomputed?.isTaskListCheckbox ?? isTaskListCheckbox(source)) return !pseudoHasTextContent;
  return isInlineScriptElement(source, pseudoElement, precomputed);
}

/**
 * Strip a zero line-height segment (e.g. `/ 0px`, `/ 0`, `/ 0em`, `/ 0%`) from a
 * CSS `font` shorthand value while respecting quoted font names and parentheses.
 */
export function stripZeroLineHeightFromFontShorthand(value: string): string {
  let quote: '"' | "'" | null = null;
  let parentheses = 0;
  let escaped = false;
  let slashIndex = -1;
  for (let index = 0; index < value.length; index += 1) {
    const character = value[index];
    if (escaped) {
      escaped = false;
      continue;
    }
    if ('\\' === character) {
      escaped = true;
      continue;
    }
    if (quote) {
      if (character === quote) quote = null;
      continue;
    }
    if ('"' === character || "'" === character) {
      quote = character;
      continue;
    }
    if ('(' === character) {
      parentheses += 1;
      continue;
    }
    if (')' === character) {
      parentheses = Math.max(0, parentheses - 1);
      continue;
    }
    if ('/' === character && 0 === parentheses) {
      slashIndex = index;
      break;
    }
  }
  if (slashIndex < 0) return value;
  const afterSlash = value.slice(slashIndex + 1);
  const zeroLineHeight = FONT_SHORTHAND_ZERO_LINE_HEIGHT.exec(afterSlash);
  if (!zeroLineHeight) return value;
  const fontFamily = afterSlash.slice(zeroLineHeight[0].length).trimStart();
  if (!fontFamily) return value;
  return `${value.slice(0, slashIndex).trimEnd()} ${fontFamily}`.trim();
}

export function isZeroLineHeightValue(value: string): boolean {
  return ZERO_LINE_HEIGHT_VALUE.test(value.trim());
}

/**
 * Remove a zero line-height component from a `font` shorthand when the
 * declaration belongs to a task checkbox owner/empty decoration pseudo or a
 * non-SVG, non-pseudo inline `<sub>`/`<sup>` element.
 */
export function fontWithoutZeroLineHeight(
  source: Element,
  value: string,
  pseudoElement = false,
  pseudoHasTextContent = false,
  precomputed?: ZeroLineHeightPrecomputed
): string {
  if (!shouldStripZeroLineHeight(source, pseudoElement, pseudoHasTextContent, precomputed)) return value;
  return stripZeroLineHeightFromFontShorthand(value);
}

/**
 * Return true when a `line-height` declaration has a zero value on an element
 * whose zero line-height must be omitted for WeChat compatibility.
 */
export function shouldOmitZeroLineHeight(
  source: Element,
  property: string,
  value: string,
  pseudoElement = false,
  pseudoHasTextContent = false,
  precomputed?: ZeroLineHeightPrecomputed
): boolean {
  if ('line-height' !== property) return false;
  if (!shouldStripZeroLineHeight(source, pseudoElement, pseudoHasTextContent, precomputed)) return false;
  return isZeroLineHeightValue(value);
}

function parseFontFamilyList(value: string): string[] | null {
  const families: string[] = [];
  let current = '';
  let quote: '"' | "'" | null = null;
  let escaped = false;
  for (let index = 0; index < value.length; index += 1) {
    const character = value[index];
    if (escaped) {
      current += character;
      escaped = false;
      continue;
    }
    if ('\\' === character) {
      escaped = true;
      continue;
    }
    if (quote) {
      if (character === quote) {
        quote = null;
      } else {
        current += character;
      }
      continue;
    }
    if ('"' === character || "'" === character) {
      quote = character;
      continue;
    }
    if (',' === character) {
      const normalized = current.trim().replace(/\s+/gu, ' ').toLowerCase();
      if (!normalized) return null;
      families.push(normalized);
      current = '';
      continue;
    }
    current += character;
  }
  if (quote || escaped) return null;
  const trailing = current.trim().replace(/\s+/gu, ' ').toLowerCase();
  if (!trailing) return families.length ? null : [];
  families.push(trailing);
  return families;
}

function isPortableSystemSansFontFamilyList(value: string): boolean {
  const families = parseFontFamilyList(value);
  if (!families?.length) return true;
  return families.every((family) => PORTABLE_SYSTEM_SANS_FONT_FAMILIES.has(family));
}

function fontShorthandFamilyStart(value: string): number {
  let quote: '"' | "'" | null = null;
  let parentheses = 0;
  let escaped = false;
  let slashIndex = -1;
  for (let index = 0; index < value.length; index += 1) {
    const character = value[index];
    if (escaped) {
      escaped = false;
      continue;
    }
    if ('\\' === character) {
      escaped = true;
      continue;
    }
    if (quote) {
      if (character === quote) quote = null;
      continue;
    }
    if ('"' === character || "'" === character) {
      quote = character;
      continue;
    }
    if ('(' === character) {
      parentheses += 1;
      continue;
    }
    if (')' === character) {
      parentheses = Math.max(0, parentheses - 1);
      continue;
    }
    if ('/' === character && 0 === parentheses) {
      slashIndex = index;
      break;
    }
  }
  if (slashIndex >= 0) {
    let cursor = slashIndex + 1;
    while (cursor < value.length && /\s/u.test(value[cursor] ?? '')) cursor += 1;
    let depth = 0;
    while (cursor < value.length) {
      const character = value[cursor];
      if ('(' === character) depth += 1;
      else if (')' === character) depth = Math.max(0, depth - 1);
      else if (0 === depth && /\s/u.test(character ?? '')) break;
      cursor += 1;
    }
    while (cursor < value.length && /\s/u.test(value[cursor] ?? '')) cursor += 1;
    return cursor < value.length ? cursor : -1;
  }

  let cursor = 0;
  while (cursor < value.length) {
    while (cursor < value.length && /\s/u.test(value[cursor] ?? '')) cursor += 1;
    if (cursor >= value.length) break;
    const tokenStart = cursor;
    let tokenQuote: '"' | "'" | null = null;
    let depth = 0;
    let tokenEscaped = false;
    while (cursor < value.length) {
      const character = value[cursor];
      if (tokenEscaped) {
        tokenEscaped = false;
      } else if ('\\' === character) {
        tokenEscaped = true;
      } else if (tokenQuote) {
        if (character === tokenQuote) tokenQuote = null;
      } else if ('"' === character || "'" === character) {
        tokenQuote = character;
      } else if ('(' === character) {
        depth += 1;
      } else if (')' === character) {
        depth = Math.max(0, depth - 1);
      } else if (0 === depth && /\s/u.test(character ?? '')) {
        break;
      }
      cursor += 1;
    }
    const token = value.slice(tokenStart, cursor);
    if (FONT_SIZE_TOKEN.test(token)) {
      let next = cursor;
      while (next < value.length && /\s/u.test(value[next] ?? '')) next += 1;
      return next < value.length ? next : -1;
    }
  }
  return -1;
}

/**
 * Normalize the font family of a task-list checkbox textual checkmark pseudo
 * (`✓`, `✔`, etc.) when its computed stack relies on a serif or non-system
 * `@font-face` font that WeChat cannot load, preventing serif fallback metrics
 * from shifting and clipping the glyph inside tight checkbox paint boxes.
 */
export function taskCheckboxPortableGlyphFont(
  source: Element,
  property: 'font' | 'font-family',
  value: string,
  pseudoElement: boolean,
  decodedPseudoContent: string,
  precomputed?: ZeroLineHeightPrecomputed
): string {
  if (!pseudoElement) return value;
  if (!(precomputed?.isTaskListCheckbox ?? isTaskListCheckbox(source))) return value;
  if (!TASK_CHECKBOX_PORTABLE_CHECKMARK_GLYPH.test(decodedPseudoContent.trim())) return value;
  if ('font-family' === property) {
    const trimmed = value.trim();
    if (!trimmed || isPortableSystemSansFontFamilyList(trimmed)) return value;
    return TASK_CHECKBOX_PORTABLE_CHECKMARK_FONT_FAMILY;
  }
  const familyStart = fontShorthandFamilyStart(value);
  if (familyStart < 0) return value;
  const prefix = value.slice(0, familyStart).trimEnd();
  const family = value.slice(familyStart).trim();
  if (!prefix || !family || isPortableSystemSansFontFamilyList(family)) return value;
  return `${prefix} ${TASK_CHECKBOX_PORTABLE_CHECKMARK_FONT_FAMILY}`;
}
