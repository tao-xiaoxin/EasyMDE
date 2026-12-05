export type CssTopLevelBlock =
  | Readonly<{ kind: 'at-rule'; header: string; body: string; raw: string }>
  | Readonly<{ kind: 'rule'; selector: string; body: string; raw: string }>;

export type CssDeclaration = Readonly<{ property: string; value: string }>;

type CssScanState = Readonly<{
  braceDepthBefore: number;
  braceDepthAfter: number;
  parenDepth: number;
  bracketDepth: number;
}>;

type CssScannerVisitor = Readonly<{
  onComment?: (start: number, end: number) => void;
  onChar?: (ch: string, index: number, state: CssScanState) => void;
}>;

function isCssWhitespace(ch: string): boolean {
  return (
    ' ' === ch
    || '\t' === ch
    || '\r' === ch
    || '\n' === ch
    || '\f' === ch
  );
}

function trimCssWhitespace(value: string): string {
  let start = 0;
  let end = value.length;
  while (start < end && isCssWhitespace(value[start] ?? '')) {
    start += 1;
  }
  while (end > start && isCssWhitespace(value[end - 1] ?? '')) {
    end -= 1;
  }
  return 0 === start && value.length === end ? value : value.slice(start, end);
}

function collapseCssWhitespace(value: string): string {
  return trimCssWhitespace(value.replace(/[ \t\r\n\f]+/g, ' '));
}

/** Walk unquoted, uncommented CSS characters while tracking brace, paren, and bracket depth. */
function scanCss(css: string, visitor: CssScannerVisitor): void {
  let index = 0;
  let quote: '"' | "'" | null = null;
  let braceDepth = 0;
  let parenDepth = 0;
  let bracketDepth = 0;

  while (index < css.length) {
    const ch = css[index] ?? '';
    if (quote) {
      if ('\\' === ch) {
        index += index + 1 < css.length ? 2 : 1;
        continue;
      }
      if (quote === ch) {
        quote = null;
      }
      index += 1;
      continue;
    }

    if ('\\' === ch) {
      index += index + 1 < css.length ? 2 : 1;
      continue;
    }

    if ('"' === ch || "'" === ch) {
      quote = ch;
      index += 1;
      continue;
    }

    if ('/' === ch && '*' === css[index + 1]) {
      const commentStart = index;
      index += 2;
      while (index < css.length && !('*' === css[index] && '/' === css[index + 1])) {
        index += 1;
      }
      const commentEnd = index < css.length ? index + 2 : css.length;
      index = commentEnd;
      visitor.onComment?.(commentStart, commentEnd);
      continue;
    }

    if ('(' === ch) {
      parenDepth += 1;
    } else if (')' === ch) {
      parenDepth = Math.max(0, parenDepth - 1);
    } else if ('[' === ch) {
      bracketDepth += 1;
    } else if (']' === ch) {
      bracketDepth = Math.max(0, bracketDepth - 1);
    } else {
      const braceDepthBefore = braceDepth;
      if (0 === parenDepth && '{' === ch) {
        braceDepth += 1;
      } else if (0 === parenDepth && '}' === ch && braceDepth > 0) {
        braceDepth -= 1;
      }
      visitor.onChar?.(ch, index, {
        braceDepthBefore,
        braceDepthAfter: braceDepth,
        parenDepth,
        bracketDepth
      });
    }
    index += 1;
  }
}

export function extractLeadingCssComments(segment: string): string {
  let firstTokenIndex = -1;
  scanCss(segment, {
    onChar: (ch, index) => {
      if (-1 === firstTokenIndex && !/[ \t\r\n\f]/.test(ch)) {
        firstTokenIndex = index;
      }
    }
  });
  if (firstTokenIndex <= 0) return '';
  return trimCssWhitespace(segment.slice(0, firstTokenIndex));
}

export function stripCssComments(css: string): string {
  let output = '';
  let keepFrom = 0;
  scanCss(css, {
    onComment: (start, end) => {
      output += css.slice(keepFrom, start);
      keepFrom = end;
    }
  });
  output += css.slice(keepFrom);
  return output;
}

export function splitTopLevelCssSegments(css: string): ReadonlyArray<string> {
  const segments: string[] = [];
  let statementStart = 0;

  const pushSegment = (end: number) => {
    const segment = trimCssWhitespace(css.slice(statementStart, end));
    if (segment) segments.push(segment);
    statementStart = end;
  };

  scanCss(css, {
    onChar: (ch, index, state) => {
      if (0 !== state.parenDepth) return;
      if (
        ('}' === ch && state.braceDepthBefore > 0 && 0 === state.braceDepthAfter)
        || (';' === ch && 0 === state.braceDepthAfter)
      ) {
        pushSegment(index + 1);
      }
    }
  });

  const trailing = trimCssWhitespace(css.slice(statementStart));
  if (trailing) {
    segments.push(trailing);
  }
  return segments;
}

export function splitTopLevelCssBlocks(css: string): ReadonlyArray<CssTopLevelBlock> {
  const clean = stripCssComments(css);
  const blocks: CssTopLevelBlock[] = [];
  let statementStart = 0;
  let openBraceIndex = -1;

  scanCss(clean, {
    onChar: (ch, index, state) => {
      if (0 !== state.parenDepth) return;
      if ('{' === ch && 0 === state.braceDepthBefore) {
        openBraceIndex = index;
        return;
      }
      if (
        '}' === ch
        && state.braceDepthBefore > 0
        && 0 === state.braceDepthAfter
        && -1 !== openBraceIndex
      ) {
        const header = trimCssWhitespace(clean.slice(statementStart, openBraceIndex));
        const body = trimCssWhitespace(clean.slice(openBraceIndex + 1, index));
        const raw = trimCssWhitespace(clean.slice(statementStart, index + 1));
        if (header) {
          blocks.push(
            header.startsWith('@')
              ? { kind: 'at-rule', header, body, raw }
              : { kind: 'rule', selector: header, body, raw }
          );
        }
        statementStart = index + 1;
        openBraceIndex = -1;
        return;
      }
      if (';' === ch && 0 === state.braceDepthAfter) {
        statementStart = index + 1;
      }
    }
  });

  return blocks;
}

export function normalizeHexColor(value: string): string | null {
  const trimmed = value.trim();
  if (/^#[0-9A-F]{6}$/i.test(trimmed)) {
    return trimmed.toUpperCase();
  }
  const shortMatch = trimmed.match(/^#([0-9A-F])([0-9A-F])([0-9A-F])$/i);
  if (shortMatch) {
    const [, r, g, b] = shortMatch;
    if (r && g && b) {
      return `#${r}${r}${g}${g}${b}${b}`.toUpperCase();
    }
  }
  return null;
}

export function parseCssDeclarations(body: string): ReadonlyArray<CssDeclaration> {
  const declarations: CssDeclaration[] = [];
  let start = 0;
  let firstColon = -1;

  const pushSlice = (end: number, colonIndex: number) => {
    if (-1 === colonIndex) return;
    const rawProperty = trimCssWhitespace(body.slice(start, colonIndex));
    const property = rawProperty.startsWith('--')
      ? rawProperty
      : rawProperty.toLowerCase();
    const value = trimCssWhitespace(body.slice(colonIndex + 1, end));
    if (property && value) {
      declarations.push({ property, value });
    }
  };

  scanCss(body, {
    onChar: (ch, index, state) => {
      if (
        0 !== state.parenDepth
        || 0 !== state.braceDepthAfter
        || 0 !== state.bracketDepth
      ) {
        return;
      }
      if (';' === ch) {
        pushSlice(index, firstColon);
        start = index + 1;
        firstColon = -1;
      } else if (':' === ch && -1 === firstColon) {
        firstColon = index;
      }
    }
  });
  pushSlice(body.length, firstColon);
  return declarations;
}

export function splitTopLevelCommas(selectorList: string): ReadonlyArray<string> {
  const parts: string[] = [];
  let start = 0;

  scanCss(selectorList, {
    onChar: (ch, index, state) => {
      if (0 === state.parenDepth && 0 === state.bracketDepth && ',' === ch) {
        const part = trimCssWhitespace(selectorList.slice(start, index));
        if (part) parts.push(part);
        start = index + 1;
      }
    }
  });
  const tail = trimCssWhitespace(selectorList.slice(start));
  if (tail) parts.push(tail);
  return parts;
}

export function normalizeCssValueForCompare(value: string): string {
  return collapseCssWhitespace(value).replace(
    /#([0-9a-f]{3}|[0-9a-f]{6})\b/gi,
    (match) => {
      const normalized = normalizeHexColor(match);
      return normalized ? normalized.toLowerCase() : match.toLowerCase();
    }
  );
}

export function normalizeSelectorForCompare(selector: string): string {
  return trimCssWhitespace(
    selector
      .replace(/[ \t\r\n\f]*,[ \t\r\n\f]*/g, ', ')
      .replace(/[ \t\r\n\f]+/g, ' ')
  );
}

export function formatBlock(
  selector: string,
  declarations: ReadonlyArray<CssDeclaration>
): string {
  const lines = declarations.map(({ property, value }) => `  ${property}: ${value};`);
  return `${selector} {\n${lines.join('\n')}\n}`;
}
