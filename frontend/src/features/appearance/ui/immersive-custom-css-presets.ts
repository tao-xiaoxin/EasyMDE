import type { CSSProperties } from 'react';

import type {
  CustomCssDialogStrings,
  CustomCssVariable,
  CustomCssVariableId
} from '../../../contracts/bootstrap/appearance-bootstrap';
import { CUSTOM_CSS_VARIABLE_IDS } from '../../../contracts/bootstrap/appearance-bootstrap';
import {
  type CssDeclaration,
  normalizeHexColor,
  normalizeSelectorForCompare,
  parseCssDeclarations,
  splitTopLevelCssBlocks
} from './immersive-custom-css-scanner';

export { normalizeHexColor };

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

export function isThemeVariableKey(value: string): value is CustomCssVariableId {
  return CUSTOM_CSS_VARIABLE_IDS.includes(value as CustomCssVariableId);
}

export function isHexColor(value: string): boolean {
  return /^#[0-9A-F]{6}$/i.test(value);
}

export function toCssVariableName(key: CustomCssVariableId): string {
  return `--easymde-${key.replace(
    /[A-Z]/g,
    (letter) => `-${letter.toLowerCase()}`
  )}`;
}

export const VARIABLE_NAME_TO_KEY: Readonly<Record<string, CustomCssVariableId>> =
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

export function themeVariableDeclarations(variables: ThemeVariables): string {
  return CUSTOM_CSS_VARIABLE_IDS.map(
    (key) => `  ${toCssVariableName(key)}: ${variables[key]};`
  ).join('\n');
}

type ParsedHexDeclaration = Readonly<{ hex: string; important: boolean }>;

function parseHexColorDeclarationValue(rawValue: string): ParsedHexDeclaration | null {
  const importantMatch = rawValue.match(/^(.*?)\s*!\s*important\s*$/i);
  const important = Boolean(importantMatch);
  const candidate = importantMatch ? (importantMatch[1] ?? '') : rawValue;
  const hex = normalizeHexColor(candidate);
  return hex ? { hex, important } : null;
}

function pickWinningHex(
  declarations: ReadonlyArray<CssDeclaration>,
  variableName: string,
  current: ParsedHexDeclaration | null
): ParsedHexDeclaration | null {
  let winner = current;
  for (const decl of declarations) {
    if (decl.property !== variableName) continue;
    const parsed = parseHexColorDeclarationValue(decl.value);
    if (!parsed) continue;
    if (!winner || parsed.important || !winner.important) {
      winner = parsed;
    }
  }
  return winner;
}

function extractVariableColor(css: string, variableName: string): string | null {
  let rootWinner: ParsedHexDeclaration | null = null;
  let fallbackWinner: ParsedHexDeclaration | null = null;

  for (const block of splitTopLevelCssBlocks(css)) {
    if ('rule' !== block.kind) continue;
    const declarations = parseCssDeclarations(block.body);
    if (':root' === normalizeSelectorForCompare(block.selector)) {
      rootWinner = pickWinningHex(declarations, variableName, rootWinner);
    } else {
      fallbackWinner = pickWinningHex(declarations, variableName, fallbackWinner);
    }
  }

  return (rootWinner ?? fallbackWinner)?.hex ?? null;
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
