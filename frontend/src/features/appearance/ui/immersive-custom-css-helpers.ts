import type {
  CSSProperties,
  KeyboardEvent as ReactKeyboardEvent
} from 'react';

import type {
  CustomCssDialogStrings,
  CustomCssVariable,
  CustomCssVariableId
} from '../../../contracts/bootstrap/appearance-bootstrap';
import { CUSTOM_CSS_VARIABLE_IDS } from '../../../contracts/bootstrap/appearance-bootstrap';

export type ThemeVariableCategory = CustomCssVariable['category'];
export type ThemeVariables = Record<CustomCssVariableId, string>;
export type CustomCssSaveError = Readonly<{
  code: 'duplicate-name' | 'not-found' | 'save-failed';
  message: string;
}>;

export type CustomCssPresetId =
  | 'blue'
  | 'warm-paper'
  | 'emerald-ink'
  | 'dark-slate';

export type CustomCssPreset = Readonly<{
  id: CustomCssPresetId;
  labelKey: 'presetBlue' | 'presetWarmPaper' | 'presetEmeraldInk' | 'presetDarkSlate';
  defaultArticleName: string;
  defaultCodeName: string;
  variables: ThemeVariables;
}>;

export type PreservedCustomCssBlock = Readonly<{
  section: 'before-code' | 'after-code';
  target: 'article' | 'code';
  raw: string;
}>;

export type PreservedCustomCssOrder = Readonly<{
  articleCustomCss: string;
  codeCustomCss: string;
  combinedCustomCss: string;
  blocks: ReadonlyArray<PreservedCustomCssBlock>;
  slots: ReadonlyArray<'article' | 'code'>;
}>;

export type ParsedImmersiveCustomCss = Readonly<{
  hasVariableSystem: boolean;
  variables: ThemeVariables;
  articleCustomCss: string;
  codeCustomCss: string;
  preservedOrder?: PreservedCustomCssOrder;
}>;

export const CUSTOM_THEME_NAME_MAX_LENGTH = 30;
export const DEFAULT_CUSTOM_ARTICLE_SWATCH = '#4F6380';
export const DEFAULT_CUSTOM_CODE_SWATCH: readonly [string, string] = [
  '#F4F4F4',
  '#333333'
];

export function limitCustomThemeName(value: string): string {
  return Array.from(value).slice(0, CUSTOM_THEME_NAME_MAX_LENGTH).join('');
}

export function customThemeNameLength(value: string): number {
  return Array.from(value).length;
}

export function appendDuplicateSuffix(name: string, suffix: string): string {
  const trimmed = name.trim();
  const cleanSuffix = suffix.trim();
  if (!cleanSuffix) {
    return limitCustomThemeName(trimmed);
  }
  const tag = ` (${cleanSuffix})`;
  const tagChars = Array.from(tag);
  if (tagChars.length >= CUSTOM_THEME_NAME_MAX_LENGTH) {
    return limitCustomThemeName(trimmed || cleanSuffix);
  }
  const baseLimit = CUSTOM_THEME_NAME_MAX_LENGTH - tagChars.length;
  const base = Array.from(trimmed).slice(0, baseLimit).join('').trimEnd();
  return base ? `${base}${tag}` : limitCustomThemeName(cleanSuffix);
}

export const DEFAULT_THEME_VARIABLES: ThemeVariables = {
  primaryColor: '#3B82F6',
  headingColor: '#6366F1',
  textColor: '#1F2937',
  mutedColor: '#6B7280',
  linkColor: '#2563EB',
  backgroundColor: '#FFFFFF',
  borderColor: '#E5E7EB',
  emphasisBackground: '#FEF3C7',
  selectionBackground: '#DBEAFE',
  quoteColor: '#8B5CF6',
  quoteBackground: '#F5F3FF',
  tableHeaderBackground: '#EEF2FF',
  tableStripeBackground: '#F8FAFC',
  inlineCodeColor: '#10B981',
  inlineCodeBackground: '#F5F3FF',
  codeBlockTextColor: '#1F2937',
  codeBlockBackground: '#F8FAFC',
  codeKeywordColor: '#10B981',
  codeStringColor: '#F97316',
  codeCommentColor: '#6B7280',
  infoColor: '#2563EB',
  infoBackground: '#EFF6FF',
  successColor: '#059669',
  successBackground: '#ECFDF5',
  warningColor: '#D97706',
  warningBackground: '#FFFBEB',
  dangerColor: '#DC2626',
  dangerBackground: '#FEF2F2'
};

export const CUSTOM_CSS_PRESETS: ReadonlyArray<CustomCssPreset> = [
  {
    id: 'blue',
    labelKey: 'presetBlue',
    defaultArticleName: 'EasyMDE Blue',
    defaultCodeName: 'EasyMDE Blue Code',
    variables: DEFAULT_THEME_VARIABLES
  },
  {
    id: 'warm-paper',
    labelKey: 'presetWarmPaper',
    defaultArticleName: 'Warm Paper',
    defaultCodeName: 'Warm Paper Code',
    variables: {
      primaryColor: '#B45309',
      headingColor: '#7C2D12',
      textColor: '#292524',
      mutedColor: '#78716C',
      linkColor: '#C2410C',
      backgroundColor: '#FCF9F2',
      borderColor: '#E7DFD1',
      emphasisBackground: '#FEF08A',
      selectionBackground: '#FDE68A',
      quoteColor: '#D97706',
      quoteBackground: '#F7F1E3',
      tableHeaderBackground: '#F3EAD8',
      tableStripeBackground: '#F9F5EC',
      inlineCodeColor: '#9A3412',
      inlineCodeBackground: '#F3ECE0',
      codeBlockTextColor: '#292524',
      codeBlockBackground: '#F5EFE4',
      codeKeywordColor: '#B45309',
      codeStringColor: '#15803D',
      codeCommentColor: '#78716C',
      infoColor: '#0369A1',
      infoBackground: '#F0F9FF',
      successColor: '#15803D',
      successBackground: '#F0FDF4',
      warningColor: '#B45309',
      warningBackground: '#FFFBEB',
      dangerColor: '#B91C1C',
      dangerBackground: '#FEF2F2'
    }
  },
  {
    id: 'emerald-ink',
    labelKey: 'presetEmeraldInk',
    defaultArticleName: 'Emerald Ink',
    defaultCodeName: 'Emerald Ink Code',
    variables: {
      primaryColor: '#059669',
      headingColor: '#065F46',
      textColor: '#1F2937',
      mutedColor: '#6B7280',
      linkColor: '#0D9488',
      backgroundColor: '#FFFFFF',
      borderColor: '#D1FAE5',
      emphasisBackground: '#CCFBF1',
      selectionBackground: '#D1FAE5',
      quoteColor: '#10B981',
      quoteBackground: '#ECFDF5',
      tableHeaderBackground: '#ECFDF5',
      tableStripeBackground: '#F7FEFB',
      inlineCodeColor: '#047857',
      inlineCodeBackground: '#ECFDF5',
      codeBlockTextColor: '#1F2937',
      codeBlockBackground: '#F3FAF7',
      codeKeywordColor: '#059669',
      codeStringColor: '#0284C7',
      codeCommentColor: '#64748B',
      infoColor: '#0284C7',
      infoBackground: '#F0F9FF',
      successColor: '#059669',
      successBackground: '#ECFDF5',
      warningColor: '#D97706',
      warningBackground: '#FFFBEB',
      dangerColor: '#DC2626',
      dangerBackground: '#FEF2F2'
    }
  },
  {
    id: 'dark-slate',
    labelKey: 'presetDarkSlate',
    defaultArticleName: 'Dark Slate',
    defaultCodeName: 'Dark Slate Code',
    variables: {
      primaryColor: '#60A5FA',
      headingColor: '#93C5FD',
      textColor: '#E2E8F0',
      mutedColor: '#94A3B8',
      linkColor: '#38BDF8',
      backgroundColor: '#0F172A',
      borderColor: '#334155',
      emphasisBackground: '#1E3A5F',
      selectionBackground: '#1D4ED8',
      quoteColor: '#818CF8',
      quoteBackground: '#1E293B',
      tableHeaderBackground: '#1E293B',
      tableStripeBackground: '#162032',
      inlineCodeColor: '#34D399',
      inlineCodeBackground: '#1E293B',
      codeBlockTextColor: '#E2E8F0',
      codeBlockBackground: '#1E293B',
      codeKeywordColor: '#C084FC',
      codeStringColor: '#34D399',
      codeCommentColor: '#94A3B8',
      infoColor: '#38BDF8',
      infoBackground: '#0C2D48',
      successColor: '#34D399',
      successBackground: '#064E3B',
      warningColor: '#FBBF24',
      warningBackground: '#451A03',
      dangerColor: '#F87171',
      dangerBackground: '#450A0A'
    }
  }
];

export const CATEGORY_ORDER: ReadonlyArray<ThemeVariableCategory> = [
  'foundation',
  'blocks',
  'code',
  'alerts'
];

export const CSS_TARGETS = ['article', 'code'] as const;

export function handleTabKeyDown<T extends string>(
  event: ReactKeyboardEvent<HTMLButtonElement>,
  options: ReadonlyArray<T>,
  current: T,
  onSelect: (value: T) => void
) {
  const currentIndex = options.indexOf(current);
  let nextIndex: number;

  switch (event.key) {
    case 'ArrowLeft':
    case 'ArrowUp':
      nextIndex = (currentIndex - 1 + options.length) % options.length;
      break;
    case 'ArrowRight':
    case 'ArrowDown':
      nextIndex = (currentIndex + 1) % options.length;
      break;
    case 'Home':
      nextIndex = 0;
      break;
    case 'End':
      nextIndex = options.length - 1;
      break;
    default:
      return;
  }

  event.preventDefault();
  const next = options[nextIndex];
  if (undefined === next) {
    throw new Error('Tab keyboard navigation resolved an invalid index.');
  }
  onSelect(next);
  const tabs = event.currentTarget.parentElement?.querySelectorAll<HTMLElement>(
    '[role="tab"]'
  );
  tabs?.[nextIndex]?.focus();
}

export function isThemeVariableKey(value: string): value is CustomCssVariableId {
  return CUSTOM_CSS_VARIABLE_IDS.includes(value as CustomCssVariableId);
}

export function isHexColor(value: string): boolean {
  return /^#[0-9A-F]{6}$/i.test(value);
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

export function toCssVariableName(key: CustomCssVariableId): string {
  return `--easymde-${key.replace(
    /[A-Z]/g,
    (letter) => `-${letter.toLowerCase()}`
  )}`;
}

const VARIABLE_NAME_TO_KEY: Readonly<Record<string, CustomCssVariableId>> =
  CUSTOM_CSS_VARIABLE_IDS.reduce<Record<string, CustomCssVariableId>>(
    (map, key) => {
      map[toCssVariableName(key)] = key;
      return map;
    },
    {}
  );

export function buildPreviewStyle(themeVariables: ThemeVariables): CSSProperties {
  const cssProperties: Record<string, string> = {};
  for (const key of CUSTOM_CSS_VARIABLE_IDS) {
    cssProperties[toCssVariableName(key)] = themeVariables[key];
  }
  return cssProperties as CSSProperties;
}

function themeVariableDeclarations(variables: ThemeVariables): string {
  return CUSTOM_CSS_VARIABLE_IDS.map(
    (key) => `  ${toCssVariableName(key)}: ${variables[key]};`
  ).join('\n');
}

function appendCustomCss(generatedCss: string, customCss: string): string {
  return customCss.trim()
    ? `${generatedCss}\n\n${customCss.trim()}`
    : generatedCss;
}

function hasCrossTargetCustomOrder(
  slots: ReadonlyArray<'article' | 'code'>
): boolean {
  return slots.some(
    (target, index) => index > 0 && 'article' === target && 'code' === slots[index - 1]
  );
}

function splitTopLevelCssSegments(css: string): ReadonlyArray<string> {
  const segments: string[] = [];
  let index = 0;
  let statementStart = 0;
  let depth = 0;
  let parenDepth = 0;
  let quote: '"' | "'" | null = null;
  let inComment = false;

  while (index < css.length) {
    const ch = css[index];
    const next = css[index + 1];
    if (inComment) {
      if ('*' === ch && '/' === next) {
        inComment = false;
        index += 2;
        continue;
      }
      index += 1;
      continue;
    }
    if (quote) {
      if ('\\' === ch) {
        index += 2;
        continue;
      }
      if (quote === ch) quote = null;
      index += 1;
      continue;
    }
    if ('"' === ch || "'" === ch) {
      quote = ch;
      index += 1;
      continue;
    }
    if ('/' === ch && '*' === next) {
      inComment = true;
      index += 2;
      continue;
    }
    if ('(' === ch) {
      parenDepth += 1;
    } else if (')' === ch) {
      parenDepth = Math.max(0, parenDepth - 1);
    } else if (0 === parenDepth && '{' === ch) {
      depth += 1;
    } else if (0 === parenDepth && '}' === ch) {
      if (depth > 0) {
        depth -= 1;
        if (0 === depth) {
          const segment = css.slice(statementStart, index + 1).trim();
          if (segment) segments.push(segment);
          statementStart = index + 1;
        }
      }
    } else if (0 === depth && 0 === parenDepth && ';' === ch) {
      const segment = css.slice(statementStart, index + 1).trim();
      if (segment) segments.push(segment);
      statementStart = index + 1;
    }
    index += 1;
  }

  const trailing = css.slice(statementStart).trim();
  if (trailing) {
    segments.push(trailing);
  }
  return segments;
}

function lcsMatchPairs(
  origList: ReadonlyArray<string>,
  nextList: ReadonlyArray<string>
): ReadonlyArray<readonly [number, number]> {
  const m = origList.length;
  const n = nextList.length;
  let prefix = 0;
  while (prefix < m && prefix < n && origList[prefix] === nextList[prefix]) {
    prefix += 1;
  }
  let suffix = 0;
  while (
    suffix < m - prefix
    && suffix < n - prefix
    && origList[m - 1 - suffix] === nextList[n - 1 - suffix]
  ) {
    suffix += 1;
  }

  const pairs: Array<readonly [number, number]> = [];
  for (let k = 0; k < prefix; k += 1) {
    pairs.push([k, k]);
  }

  const midM = m - prefix - suffix;
  const midN = n - prefix - suffix;
  if (midM > 0 && midN > 0) {
    const dp: number[][] = Array.from({ length: midM + 1 }, () =>
      Array.from({ length: midN + 1 }, () => 0)
    );
    for (let i = midM - 1; i >= 0; i -= 1) {
      const row = dp[i];
      const nextRow = dp[i + 1];
      if (!row || !nextRow) continue;
      for (let j = midN - 1; j >= 0; j -= 1) {
        if (origList[prefix + i] === nextList[prefix + j]) {
          row[j] = 1 + (nextRow[j + 1] ?? 0);
        } else {
          row[j] = Math.max(nextRow[j] ?? 0, row[j + 1] ?? 0);
        }
      }
    }
    let i = 0;
    let j = 0;
    while (i < midM && j < midN) {
      if (origList[prefix + i] === nextList[prefix + j]) {
        pairs.push([prefix + i, prefix + j]);
        i += 1;
        j += 1;
      } else if ((dp[i + 1]?.[j] ?? 0) >= (dp[i]?.[j + 1] ?? 0)) {
        i += 1;
      } else {
        j += 1;
      }
    }
  }

  for (let k = 0; k < suffix; k += 1) {
    pairs.push([m - suffix + k, n - suffix + k]);
  }
  return pairs;
}

function placeTargetSegments(
  targetEntries: ReadonlyArray<Readonly<{ origIndex: number; raw: string }>>,
  nextSegments: ReadonlyArray<string>,
  slotOutputs: string[][],
  trailingSlotIndex: number
): void {
  const anchors = lcsMatchPairs(
    targetEntries.map((entry) => entry.raw),
    nextSegments
  );
  const steps: Array<readonly [number, number, boolean]> = [
    ...anchors.map(([origPos, nextPos]) => [origPos, nextPos, false] as const),
    [targetEntries.length, nextSegments.length, true] as const
  ];
  let prevOrig = -1;
  let prevNext = -1;
  for (const [anchorOrig, anchorNext, isSentinel] of steps) {
    const uOrig = anchorOrig - prevOrig - 1;
    const unmatchedNext = nextSegments.slice(prevNext + 1, anchorNext);
    const paired = Math.min(uOrig, unmatchedNext.length);
    for (let k = 0; k < paired; k += 1) {
      const origSlot = targetEntries[prevOrig + 1 + k]?.origIndex;
      const seg = unmatchedNext[k];
      if (undefined !== origSlot && seg) {
        slotOutputs[origSlot]?.push(seg);
      }
    }
    const extraSegments = unmatchedNext.slice(paired);
    if (extraSegments.length > 0) {
      const targetSlot = isSentinel
        ? trailingSlotIndex
        : targetEntries[anchorOrig]?.origIndex ?? trailingSlotIndex;
      slotOutputs[targetSlot]?.push(...extraSegments);
    }
    if (!isSentinel) {
      const anchorSlot = targetEntries[anchorOrig]?.origIndex;
      const anchorSeg = nextSegments[anchorNext];
      if (undefined !== anchorSlot && anchorSeg) {
        slotOutputs[anchorSlot]?.push(anchorSeg);
      }
    }
    prevOrig = anchorOrig;
    prevNext = anchorNext;
  }
}

function hasCustomPlacementOrder(
  preservedOrder?: PreservedCustomCssOrder
): preservedOrder is PreservedCustomCssOrder {
  if (!preservedOrder) return false;
  return (
    hasCrossTargetCustomOrder(preservedOrder.slots)
    || preservedOrder.blocks.some(
      (block) =>
        ('before-code' === block.section && 'code' === block.target)
        || ('after-code' === block.section && 'article' === block.target)
    )
  );
}

function alignCustomSegments(
  articleCustomCss: string,
  codeCustomCss: string,
  preservedOrder: PreservedCustomCssOrder
): { beforeCode: string; afterCode: string; combined: string } {
  const trimmedArticle = articleCustomCss.trim();
  const trimmedCode = codeCustomCss.trim();
  const articleSegments = trimmedArticle
    ? splitTopLevelCssSegments(trimmedArticle)
    : [];
  const codeSegments = trimmedCode
    ? splitTopLevelCssSegments(trimmedCode)
    : [];

  const totalBlocks = preservedOrder.blocks.length;
  const trailingBeforeCodeSlot = totalBlocks;
  const trailingAfterCodeSlot = totalBlocks + 1;
  const slotOutputs: string[][] = Array.from(
    { length: totalBlocks + 2 },
    () => []
  );
  const articleOrig: Array<Readonly<{ origIndex: number; raw: string }>> = [];
  const codeOrig: Array<Readonly<{ origIndex: number; raw: string }>> = [];
  preservedOrder.blocks.forEach((block, origIndex) => {
    if ('article' === block.target) {
      articleOrig.push({ origIndex, raw: block.raw });
    } else {
      codeOrig.push({ origIndex, raw: block.raw });
    }
  });
  placeTargetSegments(
    articleOrig,
    articleSegments,
    slotOutputs,
    trailingBeforeCodeSlot
  );
  placeTargetSegments(
    codeOrig,
    codeSegments,
    slotOutputs,
    trailingAfterCodeSlot
  );

  const beforeParts: string[] = [];
  const afterParts: string[] = [];
  preservedOrder.blocks.forEach((block, origIndex) => {
    const items = slotOutputs[origIndex] ?? [];
    if ('before-code' === block.section) {
      beforeParts.push(...items);
    } else {
      afterParts.push(...items);
    }
  });
  beforeParts.push(...(slotOutputs[trailingBeforeCodeSlot] ?? []));
  afterParts.push(...(slotOutputs[trailingAfterCodeSlot] ?? []));

  return {
    beforeCode: beforeParts.join('\n\n'),
    afterCode: afterParts.join('\n\n'),
    combined: [...beforeParts, ...afterParts].filter(Boolean).join('\n\n')
  };
}

function resolveOrderedCustomCss(
  articleCustomCss: string,
  codeCustomCss: string,
  preservedOrder?: PreservedCustomCssOrder
): string {
  const trimmedArticle = articleCustomCss.trim();
  const trimmedCode = codeCustomCss.trim();
  if (!preservedOrder || !hasCrossTargetCustomOrder(preservedOrder.slots)) {
    return [trimmedArticle, trimmedCode].filter(Boolean).join('\n\n');
  }
  if (
    trimmedArticle === preservedOrder.articleCustomCss
    && trimmedCode === preservedOrder.codeCustomCss
  ) {
    return preservedOrder.combinedCustomCss;
  }
  const articleSegments = trimmedArticle
    ? splitTopLevelCssSegments(trimmedArticle)
    : [];
  const codeSegments = trimmedCode
    ? splitTopLevelCssSegments(trimmedCode)
    : [];
  if (0 === articleSegments.length || 0 === codeSegments.length) {
    return [trimmedArticle, trimmedCode].filter(Boolean).join('\n\n');
  }
  return alignCustomSegments(trimmedArticle, trimmedCode, preservedOrder).combined;
}

export function buildImmersiveCustomCss(
  variables: ThemeVariables,
  articleCustomCss: string,
  codeCustomCss: string,
  useVariableLayer = true,
  preservedOrder?: PreservedCustomCssOrder
): string {
  if (!useVariableLayer) {
    return resolveOrderedCustomCss(
      articleCustomCss,
      codeCustomCss,
      preservedOrder
    );
  }

  const articleCss = `:root {
${themeVariableDeclarations(variables)}
  color: ${variables.textColor};
  background: ${variables.backgroundColor};
}

h1 { color: ${variables.primaryColor}; }
h2, h3, h4, h5, h6, strong, dt, summary { color: ${variables.headingColor}; }
p, li, td, details { color: ${variables.textColor}; }
a { color: ${variables.linkColor}; }
del, figcaption, .footnotes, .footnote-backref { color: ${variables.mutedColor}; }
mark { color: ${variables.textColor}; background: ${variables.emphasisBackground}; }
::selection { color: ${variables.textColor}; background: ${variables.selectionBackground}; }
blockquote {
  color: ${variables.textColor};
  border-left-color: ${variables.quoteColor};
  background: ${variables.quoteBackground};
}
li::marker { color: ${variables.primaryColor}; }
.task-item input[type="checkbox"] { accent-color: ${variables.successColor}; }
table, th, td, hr, details, .footnotes { border-color: ${variables.borderColor}; }
th { color: ${variables.headingColor}; background: ${variables.tableHeaderBackground}; }
td { background: ${variables.backgroundColor}; }
tr:nth-child(even) td { background: ${variables.tableStripeBackground}; }
.markdown-alert-note { border-left-color: ${variables.infoColor}; background: ${variables.infoBackground}; }
.markdown-alert-tip { border-left-color: ${variables.successColor}; background: ${variables.successBackground}; }
.markdown-alert-warning { border-left-color: ${variables.warningColor}; background: ${variables.warningBackground}; }
.markdown-alert-caution { border-left-color: ${variables.dangerColor}; background: ${variables.dangerBackground}; }`;

  const codeCss = `code:not(.hljs):not([class*="language-"]) {
  color: ${variables.inlineCodeColor};
  background: ${variables.inlineCodeBackground};
}
kbd {
  color: ${variables.inlineCodeColor};
  background: ${variables.inlineCodeBackground};
  border-color: ${variables.borderColor};
}
pre, pre > code.hljs {
  color: ${variables.codeBlockTextColor};
  background: ${variables.codeBlockBackground};
  border-color: ${variables.borderColor};
}
.hljs-keyword, .hljs-title, .hljs-built_in, .hljs-type, .hljs-selector-tag {
  color: ${variables.codeKeywordColor};
}
.hljs-string, .hljs-number, .hljs-attr, .hljs-attribute, .hljs-literal, .hljs-regexp {
  color: ${variables.codeStringColor};
}
.hljs-comment, .hljs-quote { color: ${variables.codeCommentColor}; }`;

  if (hasCustomPlacementOrder(preservedOrder)) {
    const aligned = alignCustomSegments(
      articleCustomCss,
      codeCustomCss,
      preservedOrder
    );
    return [articleCss, aligned.beforeCode, codeCss, aligned.afterCode]
      .filter(Boolean)
      .join('\n\n');
  }

  return [
    appendCustomCss(articleCss, articleCustomCss),
    appendCustomCss(codeCss, codeCustomCss)
  ].join('\n\n');
}

function stripCssComments(css: string): string {
  let output = '';
  let index = 0;
  let quote: '"' | "'" | null = null;
  while (index < css.length) {
    const ch = css[index];
    const next = css[index + 1];
    if (quote) {
      output += ch;
      if ('\\' === ch && index + 1 < css.length) {
        output += next;
        index += 2;
        continue;
      }
      if (quote === ch) {
        quote = null;
      }
      index += 1;
      continue;
    }
    if ('"' === ch || "'" === ch) {
      quote = ch;
      output += ch;
      index += 1;
      continue;
    }
    if ('/' === ch && '*' === next) {
      index += 2;
      while (index < css.length && !('*' === css[index] && '/' === css[index + 1])) {
        index += 1;
      }
      index += 2;
      continue;
    }
    output += ch;
    index += 1;
  }
  return output;
}

type CssTopLevelBlock =
  | Readonly<{ kind: 'at-rule'; header: string; body: string; raw: string }>
  | Readonly<{ kind: 'rule'; selector: string; body: string; raw: string }>;

function splitTopLevelCssBlocks(css: string): ReadonlyArray<CssTopLevelBlock> {
  const clean = stripCssComments(css);
  const blocks: CssTopLevelBlock[] = [];
  let index = 0;
  let statementStart = 0;
  let depth = 0;
  let openBraceIndex = -1;
  let quote: '"' | "'" | null = null;
  let parenDepth = 0;

  while (index < clean.length) {
    const ch = clean[index];
    if (quote) {
      if ('\\' === ch) {
        index += 2;
        continue;
      }
      if (quote === ch) {
        quote = null;
      }
      index += 1;
      continue;
    }
    if ('"' === ch || "'" === ch) {
      quote = ch;
      index += 1;
      continue;
    }
    if ('(' === ch) {
      parenDepth += 1;
      index += 1;
      continue;
    }
    if (')' === ch) {
      parenDepth = Math.max(0, parenDepth - 1);
      index += 1;
      continue;
    }
    if (0 === parenDepth && '{' === ch) {
      if (0 === depth) {
        openBraceIndex = index;
      }
      depth += 1;
      index += 1;
      continue;
    }
    if (0 === parenDepth && '}' === ch) {
      if (depth > 0) {
        depth -= 1;
        if (0 === depth && -1 !== openBraceIndex) {
          const header = clean.slice(statementStart, openBraceIndex).trim();
          const body = clean.slice(openBraceIndex + 1, index).trim();
          const raw = clean.slice(statementStart, index + 1).trim();
          if (header) {
            if (header.startsWith('@')) {
              blocks.push({ kind: 'at-rule', header, body, raw });
            } else {
              blocks.push({ kind: 'rule', selector: header, body, raw });
            }
          }
          statementStart = index + 1;
          openBraceIndex = -1;
        }
      }
      index += 1;
      continue;
    }
    if (0 === depth && 0 === parenDepth && ';' === ch) {
      statementStart = index + 1;
    }
    index += 1;
  }

  return blocks;
}

type CssDeclaration = Readonly<{ property: string; value: string }>;

function parseCssDeclarations(body: string): ReadonlyArray<CssDeclaration> {
  const declarations: CssDeclaration[] = [];
  let start = 0;
  let index = 0;
  let quote: '"' | "'" | null = null;
  let parenDepth = 0;

  const pushSlice = (end: number) => {
    const chunk = body.slice(start, end).trim();
    if (!chunk) return;
    const colon = chunk.indexOf(':');
    if (-1 === colon) return;
    const rawProperty = chunk.slice(0, colon).trim();
    const property = rawProperty.startsWith('--')
      ? rawProperty
      : rawProperty.toLowerCase();
    const value = chunk.slice(colon + 1).trim();
    if (property && value) {
      declarations.push({ property, value });
    }
  };

  while (index < body.length) {
    const ch = body[index];
    if (quote) {
      if ('\\' === ch) {
        index += 2;
        continue;
      }
      if (quote === ch) quote = null;
      index += 1;
      continue;
    }
    if ('"' === ch || "'" === ch) {
      quote = ch;
      index += 1;
      continue;
    }
    if ('(' === ch) {
      parenDepth += 1;
      index += 1;
      continue;
    }
    if (')' === ch) {
      parenDepth = Math.max(0, parenDepth - 1);
      index += 1;
      continue;
    }
    if (0 === parenDepth && ';' === ch) {
      pushSlice(index);
      start = index + 1;
    }
    index += 1;
  }
  pushSlice(body.length);
  return declarations;
}

function normalizeCssValueForCompare(value: string): string {
  return value
    .replace(/\s+/g, ' ')
    .trim()
    .replace(/#([0-9a-f]{3}|[0-9a-f]{6})\b/gi, (match) => {
      const normalized = normalizeHexColor(match);
      return normalized ? normalized.toLowerCase() : match.toLowerCase();
    });
}

function normalizeSelectorForCompare(selector: string): string {
  return selector
    .replace(/\s*,\s*/g, ', ')
    .replace(/\s+/g, ' ')
    .trim();
}

function canonicalRuleSignature(
  selector: string,
  declarations: ReadonlyArray<CssDeclaration>
): string {
  const normalizedSelector = normalizeSelectorForCompare(selector);
  const normalizedDecls = declarations
    .map(({ property, value }) => `${property}:${normalizeCssValueForCompare(value)}`)
    .join(';');
  return `${normalizedSelector}|${normalizedDecls}`;
}

function splitTopLevelCommas(selectorList: string): ReadonlyArray<string> {
  const parts: string[] = [];
  let start = 0;
  let index = 0;
  let quote: '"' | "'" | null = null;
  let parenDepth = 0;
  let bracketDepth = 0;

  while (index < selectorList.length) {
    const ch = selectorList[index];
    if (quote) {
      if ('\\' === ch) {
        index += 2;
        continue;
      }
      if (quote === ch) quote = null;
      index += 1;
      continue;
    }
    if ('"' === ch || "'" === ch) {
      quote = ch;
      index += 1;
      continue;
    }
    if ('(' === ch) parenDepth += 1;
    else if (')' === ch) parenDepth = Math.max(0, parenDepth - 1);
    else if ('[' === ch) bracketDepth += 1;
    else if (']' === ch) bracketDepth = Math.max(0, bracketDepth - 1);
    else if (0 === parenDepth && 0 === bracketDepth && ',' === ch) {
      const part = selectorList.slice(start, index).trim();
      if (part) parts.push(part);
      start = index + 1;
    }
    index += 1;
  }
  const tail = selectorList.slice(start).trim();
  if (tail) parts.push(tail);
  return parts;
}

function isCodeSelector(selector: string): boolean {
  return /(?:^|[\s>+~:(])(?:pre|code|kbd)(?:$|[\s>+~:.[#])|\.hljs(?:-[\w-]+)?\b|\.code-block\b|\.code-preview[\w-]*\b|\.code-line-number\b|\.easymde-code-[\w-]+\b/i.test(
    selector
  );
}

function isCodeCssBlock(block: CssTopLevelBlock): boolean {
  if ('rule' === block.kind) {
    const selectors = splitTopLevelCommas(block.selector);
    return selectors.length > 0 && selectors.every((selector) => isCodeSelector(selector));
  }
  if (/^@(?:-webkit-)?keyframes\b/i.test(block.header)) {
    return false;
  }
  const inner = splitTopLevelCssBlocks(block.body);
  return inner.length > 0 && inner.every((child) => isCodeCssBlock(child));
}

function formatBlock(selector: string, declarations: ReadonlyArray<CssDeclaration>): string {
  const lines = declarations.map(({ property, value }) => `  ${property}: ${value};`);
  return `${selector} {\n${lines.join('\n')}\n}`;
}

type CanonicalRuleSignatures = Readonly<{
  allSignatures: Set<string>;
  rulePairs: ReadonlyArray<readonly [string, string]>;
}>;

function buildCanonicalRuleSignatures(
  variables: ThemeVariables
): CanonicalRuleSignatures {
  const allSignatures = new Set<string>();
  const hexSignatures: string[] = [];
  const varSignatures: string[] = [];
  const hexCss = buildImmersiveCustomCss(variables, '', '', true);
  for (const block of splitTopLevelCssBlocks(hexCss)) {
    if ('rule' === block.kind && ':root' !== normalizeSelectorForCompare(block.selector)) {
      const sig = canonicalRuleSignature(
        block.selector,
        parseCssDeclarations(block.body)
      );
      allSignatures.add(sig);
      hexSignatures.push(sig);
    }
  }
  const varCss = buildImmersiveCustomCss(
    CUSTOM_CSS_VARIABLE_IDS.reduce<ThemeVariables>((acc, key) => {
      acc[key] = `var(${toCssVariableName(key)})`;
      return acc;
    }, {} as ThemeVariables),
    '',
    '',
    true
  );
  for (const block of splitTopLevelCssBlocks(varCss)) {
    if ('rule' === block.kind && ':root' !== normalizeSelectorForCompare(block.selector)) {
      const sig = canonicalRuleSignature(
        block.selector,
        parseCssDeclarations(block.body)
      );
      allSignatures.add(sig);
      varSignatures.push(sig);
    }
  }
  const rulePairs = hexSignatures.map(
    (hexSig, index) => [hexSig, varSignatures[index] ?? hexSig] as const
  );
  return { allSignatures, rulePairs };
}

function hasCompleteCanonicalRuleset(
  blocks: ReadonlyArray<CssTopLevelBlock>,
  variables: ThemeVariables,
  rulePairs: ReadonlyArray<readonly [string, string]>
): boolean {
  let rootHasBaseColor = false;
  let rootHasBaseBackground = false;
  const blockSignatures = new Set<string>();

  for (const block of blocks) {
    if ('rule' !== block.kind) continue;
    const decls = parseCssDeclarations(block.body);
    if (':root' === normalizeSelectorForCompare(block.selector)) {
      for (const decl of decls) {
        const normalizedVal = normalizeCssValueForCompare(decl.value);
        if (
          'color' === decl.property
          && (normalizedVal === variables.textColor.toLowerCase()
            || 'var(--easymde-text-color)' === normalizedVal)
        ) {
          rootHasBaseColor = true;
        }
        if (
          'background' === decl.property
          && (normalizedVal === variables.backgroundColor.toLowerCase()
            || 'var(--easymde-background-color)' === normalizedVal)
        ) {
          rootHasBaseBackground = true;
        }
      }
      continue;
    }
    blockSignatures.add(canonicalRuleSignature(block.selector, decls));
  }

  return (
    rootHasBaseColor
    && rootHasBaseBackground
    && rulePairs.every(
      ([hexSig, varSig]) =>
        blockSignatures.has(hexSig) || blockSignatures.has(varSig)
    )
  );
}

export function parseImmersiveCustomCss(css: string): ParsedImmersiveCustomCss {
  const trimmed = css.trim();
  if (!trimmed) {
    return {
      hasVariableSystem: true,
      variables: { ...DEFAULT_THEME_VARIABLES },
      articleCustomCss: '',
      codeCustomCss: ''
    };
  }

  const blocks = splitTopLevelCssBlocks(trimmed);
  const variables: ThemeVariables = { ...DEFAULT_THEME_VARIABLES };
  const seenHexVariables = new Set<CustomCssVariableId>();
  let hasUnmappedEasyMdeVar = false;

  for (const block of blocks) {
    if ('rule' !== block.kind || ':root' !== normalizeSelectorForCompare(block.selector)) {
      continue;
    }
    for (const decl of parseCssDeclarations(block.body)) {
      const variableKey = VARIABLE_NAME_TO_KEY[decl.property];
      if (!variableKey) continue;
      const normalizedColor = normalizeHexColor(decl.value);
      if (normalizedColor) {
        variables[variableKey] = normalizedColor;
        seenHexVariables.add(variableKey);
      } else {
        hasUnmappedEasyMdeVar = true;
      }
    }
  }

  const hasAllHexVariables =
    !hasUnmappedEasyMdeVar &&
    seenHexVariables.size === CUSTOM_CSS_VARIABLE_IDS.length;
  const canonical = hasAllHexVariables
    ? buildCanonicalRuleSignatures(variables)
    : null;
  const hasVariableSystem =
    hasAllHexVariables
    && null !== canonical
    && hasCompleteCanonicalRuleset(blocks, variables, canonical.rulePairs);
  const canonicalSignatures = hasVariableSystem && canonical
    ? canonical.allSignatures
    : new Set<string>();
  const consumedCanonical = new Set<string>();
  const articleBlocks: string[] = [];
  const codeBlocks: string[] = [];
  const orderedCustomBlocks: Array<PreservedCustomCssBlock> = [];
  let seenCanonicalCodeRule = false;

  for (const block of blocks) {
    if (
      hasVariableSystem
      && 'rule' === block.kind
      && ':root' === normalizeSelectorForCompare(block.selector)
    ) {
      const remainingDecls = parseCssDeclarations(block.body).filter((decl) => {
        if (decl.property in VARIABLE_NAME_TO_KEY) {
          return false;
        }
        const normalizedVal = normalizeCssValueForCompare(decl.value);
        if (
          'color' === decl.property
          && (normalizedVal === variables.textColor.toLowerCase()
            || 'var(--easymde-text-color)' === normalizedVal)
        ) {
          return false;
        }
        if (
          'background' === decl.property
          && (normalizedVal === variables.backgroundColor.toLowerCase()
            || 'var(--easymde-background-color)' === normalizedVal)
        ) {
          return false;
        }
        return true;
      });
      if (remainingDecls.length > 0) {
        const formatted = formatBlock(':root', remainingDecls);
        articleBlocks.push(formatted);
        orderedCustomBlocks.push({
          section: seenCanonicalCodeRule ? 'after-code' : 'before-code',
          target: 'article',
          raw: formatted
        });
      }
      continue;
    }

    if (hasVariableSystem && 'rule' === block.kind) {
      const sig = canonicalRuleSignature(
        block.selector,
        parseCssDeclarations(block.body)
      );
      if (canonicalSignatures.has(sig) && !consumedCanonical.has(sig)) {
        consumedCanonical.add(sig);
        if (isCodeCssBlock(block)) {
          seenCanonicalCodeRule = true;
        }
        continue;
      }
    }

    const section: 'before-code' | 'after-code' =
      hasVariableSystem && !seenCanonicalCodeRule
        ? 'before-code'
        : 'after-code';
    if (isCodeCssBlock(block)) {
      codeBlocks.push(block.raw);
      orderedCustomBlocks.push({ section, target: 'code', raw: block.raw });
    } else {
      articleBlocks.push(block.raw);
      orderedCustomBlocks.push({ section, target: 'article', raw: block.raw });
    }
  }

  const articleCustomCss = articleBlocks.join('\n\n');
  const codeCustomCss = codeBlocks.join('\n\n');
  const preservedOrder: PreservedCustomCssOrder | undefined =
    orderedCustomBlocks.length > 0
      ? {
          articleCustomCss,
          codeCustomCss,
          blocks: orderedCustomBlocks,
          combinedCustomCss: orderedCustomBlocks
            .map(({ raw }) => raw)
            .join('\n\n'),
          slots: orderedCustomBlocks.map(({ target }) => target)
        }
      : undefined;

  return {
    hasVariableSystem,
    variables,
    articleCustomCss,
    codeCustomCss,
    ...(preservedOrder ? { preservedOrder } : {})
  };
}

function extractVariableColor(css: string, variableName: string): string | null {
  const escaped = variableName.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  const match = css.match(
    new RegExp(`${escaped}\\s*:\\s*(#[0-9a-f]{3}(?:[0-9a-f]{3})?)\\b`, 'i')
  );
  return match?.[1] ? normalizeHexColor(match[1]) : null;
}

export function deriveCustomCssSwatch(css: string): string {
  if (!css.trim()) return DEFAULT_CUSTOM_ARTICLE_SWATCH;
  return (
    extractVariableColor(css, '--easymde-primary-color')
    ?? extractVariableColor(css, '--easymde-link-color')
    ?? extractVariableColor(css, '--easymde-heading-color')
    ?? DEFAULT_CUSTOM_ARTICLE_SWATCH
  );
}

export function deriveCustomCssCodeSwatch(css: string): readonly [string, string] {
  if (!css.trim()) return DEFAULT_CUSTOM_CODE_SWATCH;
  const bg =
    extractVariableColor(css, '--easymde-code-block-background')
    ?? DEFAULT_CUSTOM_CODE_SWATCH[0];
  const fg =
    extractVariableColor(css, '--easymde-code-keyword-color')
    ?? extractVariableColor(css, '--easymde-code-block-text-color')
    ?? DEFAULT_CUSTOM_CODE_SWATCH[1];
  return [bg, fg];
}

export function customCssPlaceholder(
  variables: ThemeVariables,
  strings: CustomCssDialogStrings
): string {
  return `/* ${strings.currentThemeVariablesComment} */
:root {
${themeVariableDeclarations(variables)}
}

/* ${strings.addCustomRulesComment} */
h2 {
  border-bottom-color: var(--easymde-primary-color);
}

a:hover {
  color: var(--easymde-heading-color);
}`;
}
