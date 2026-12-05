import type { CustomCssVariableId } from '../../../contracts/bootstrap/appearance-bootstrap';
import { CUSTOM_CSS_VARIABLE_IDS } from '../../../contracts/bootstrap/appearance-bootstrap';
import {
  alignCustomSegments,
  hasCustomPlacementOrder,
  type PreservedCustomCssBlock,
  type PreservedCustomCssOrder,
  resolveOrderedCustomCss
} from './immersive-custom-css-order';
import {
  DEFAULT_THEME_VARIABLES,
  normalizeHexColor,
  type ThemeVariables,
  themeVariableDeclarations,
  toCssVariableName,
  VARIABLE_NAME_TO_KEY
} from './immersive-custom-css-presets';
import {
  type CssDeclaration,
  type CssTopLevelBlock,
  extractLeadingCssComments,
  formatBlock,
  normalizeCssValueForCompare,
  normalizeSelectorForCompare,
  parseCssDeclarations,
  splitTopLevelCommas,
  splitTopLevelCssBlocks,
  splitTopLevelCssSegments
} from './immersive-custom-css-scanner';

export type CanonicalRuleFormat = Readonly<{
  rootColorUseVar: boolean;
  rootBackgroundUseVar: boolean;
  articleRuleUseVar: ReadonlyArray<boolean>;
  codeRuleUseVar: ReadonlyArray<boolean>;
}>;

export type ParsedImmersiveCustomCss = Readonly<{
  hasVariableSystem: boolean;
  variables: ThemeVariables;
  articleCustomCss: string;
  codeCustomCss: string;
  preservedOrder?: PreservedCustomCssOrder;
  canonicalFormat?: CanonicalRuleFormat;
}>;

const VAR_THEME_VARIABLES: ThemeVariables = CUSTOM_CSS_VARIABLE_IDS.reduce<ThemeVariables>(
  (acc, key) => {
    acc[key] = `var(${toCssVariableName(key)})`;
    return acc;
  },
  {} as ThemeVariables
);

function appendCustomCss(generatedCss: string, customCss: string): string {
  return customCss.trim()
    ? `${generatedCss}\n\n${customCss.trim()}`
    : generatedCss;
}

function buildArticleRuleStrings(variables: ThemeVariables): string[] {
  return [
    `h1 { color: ${variables.primaryColor}; }`,
    `h2, h3, h4, h5, h6, strong, dt, summary { color: ${variables.headingColor}; }`,
    `p, li, td, details { color: ${variables.textColor}; }`,
    `a { color: ${variables.linkColor}; }`,
    `del, figcaption, .footnotes, .footnote-backref { color: ${variables.mutedColor}; }`,
    `mark { color: ${variables.textColor}; background: ${variables.emphasisBackground}; }`,
    `::selection { color: ${variables.textColor}; background: ${variables.selectionBackground}; }`,
    `blockquote {\n  color: ${variables.textColor};\n  border-left-color: ${variables.quoteColor};\n  background: ${variables.quoteBackground};\n}`,
    `li::marker { color: ${variables.primaryColor}; }`,
    `.task-item input[type="checkbox"] { accent-color: ${variables.successColor}; }`,
    `table, th, td, hr, details, .footnotes { border-color: ${variables.borderColor}; }`,
    `th { color: ${variables.headingColor}; background: ${variables.tableHeaderBackground}; }`,
    `td { background: ${variables.backgroundColor}; }`,
    `tr:nth-child(even) td { background: ${variables.tableStripeBackground}; }`,
    `.markdown-alert-note { border-left-color: ${variables.infoColor}; background: ${variables.infoBackground}; }`,
    `.markdown-alert-tip { border-left-color: ${variables.successColor}; background: ${variables.successBackground}; }`,
    `.markdown-alert-warning { border-left-color: ${variables.warningColor}; background: ${variables.warningBackground}; }`,
    `.markdown-alert-caution { border-left-color: ${variables.dangerColor}; background: ${variables.dangerBackground}; }`
  ];
}

function buildCodeRuleStrings(variables: ThemeVariables): string[] {
  return [
    `code:not(.hljs):not([class*="language-"]) {\n  color: ${variables.inlineCodeColor};\n  background: ${variables.inlineCodeBackground};\n}`,
    `kbd {\n  color: ${variables.inlineCodeColor};\n  background: ${variables.inlineCodeBackground};\n  border-color: ${variables.borderColor};\n}`,
    `pre, pre > code.hljs {\n  color: ${variables.codeBlockTextColor};\n  background: ${variables.codeBlockBackground};\n  border-color: ${variables.borderColor};\n}`,
    `.hljs-keyword, .hljs-title, .hljs-built_in, .hljs-type, .hljs-selector-tag {\n  color: ${variables.codeKeywordColor};\n}`,
    `.hljs-string, .hljs-number, .hljs-attr, .hljs-attribute, .hljs-literal, .hljs-regexp {\n  color: ${variables.codeStringColor};\n}`,
    `.hljs-comment, .hljs-quote { color: ${variables.codeCommentColor}; }`
  ];
}

function buildCanonicalSections(
  variables: ThemeVariables,
  canonicalFormat?: CanonicalRuleFormat
): Readonly<{
  articleCss: string;
  codeCss: string;
}> {
  const rootColor = canonicalFormat?.rootColorUseVar
    ? VAR_THEME_VARIABLES.textColor
    : variables.textColor;
  const rootBackground = canonicalFormat?.rootBackgroundUseVar
    ? VAR_THEME_VARIABLES.backgroundColor
    : variables.backgroundColor;
  const rootBlock = `:root {\n${themeVariableDeclarations(variables)}\n  color: ${rootColor};\n  background: ${rootBackground};\n}`;

  const hexArticleRules = buildArticleRuleStrings(variables);
  const varArticleRules = canonicalFormat
    ? buildArticleRuleStrings(VAR_THEME_VARIABLES)
    : null;
  const articleRules = hexArticleRules.map((rule, index) =>
    canonicalFormat?.articleRuleUseVar[index] && varArticleRules
      ? (varArticleRules[index] ?? rule)
      : rule
  );

  const hexCodeRules = buildCodeRuleStrings(variables);
  const varCodeRules = canonicalFormat
    ? buildCodeRuleStrings(VAR_THEME_VARIABLES)
    : null;
  const codeRules = hexCodeRules.map((rule, index) =>
    canonicalFormat?.codeRuleUseVar[index] && varCodeRules
      ? (varCodeRules[index] ?? rule)
      : rule
  );

  return {
    articleCss: `${rootBlock}\n\n${articleRules.join('\n')}`,
    codeCss: codeRules.join('\n')
  };
}

export function reconcileLegacyRootVariables(
  articleCustomCss: string,
  editedVariableIds: ReadonlySet<CustomCssVariableId>
): string {
  if (0 === editedVariableIds.size || !articleCustomCss.trim()) {
    return articleCustomCss;
  }
  const segments = splitTopLevelCssSegments(articleCustomCss);
  const reconciled: string[] = [];
  let changed = false;

  for (const segment of segments) {
    const blocks = splitTopLevelCssBlocks(segment);
    const block = 1 === blocks.length ? blocks[0] : undefined;
    if (
      'rule' !== block?.kind
      || ':root' !== normalizeSelectorForCompare(block.selector)
    ) {
      reconciled.push(segment);
      continue;
    }
    const declarations = parseCssDeclarations(block.body);
    const hasEditedVariable = declarations.some((decl) => {
      const variableKey = VARIABLE_NAME_TO_KEY[decl.property];
      return Boolean(variableKey && editedVariableIds.has(variableKey));
    });
    if (!hasEditedVariable) {
      reconciled.push(segment);
      continue;
    }
    changed = true;
    const leadingComments = extractLeadingCssComments(segment);
    const remaining = declarations.filter((decl) => {
      const variableKey = VARIABLE_NAME_TO_KEY[decl.property];
      return !variableKey || !editedVariableIds.has(variableKey);
    });
    if (remaining.length > 0) {
      const formatted = formatBlock(':root', remaining);
      reconciled.push(
        leadingComments ? `${leadingComments}\n${formatted}` : formatted
      );
    } else if (leadingComments) {
      reconciled.push(leadingComments);
    }
  }

  return changed ? reconciled.join('\n\n') : articleCustomCss;
}

function collectRootVariableValues(
  css: string
): ReadonlyMap<CustomCssVariableId, string> {
  const map = new Map<CustomCssVariableId, string>();
  for (const block of splitTopLevelCssBlocks(css)) {
    if (
      'rule' !== block.kind
      || ':root' !== normalizeSelectorForCompare(block.selector)
    ) {
      continue;
    }
    for (const decl of parseCssDeclarations(block.body)) {
      const key = VARIABLE_NAME_TO_KEY[decl.property];
      if (key) {
        map.set(key, decl.value);
      }
    }
  }
  return map;
}

export function findChangedRootVariableIds(
  previousCss: string,
  nextCss: string
): ReadonlySet<CustomCssVariableId> {
  const prevValues = collectRootVariableValues(previousCss);
  const nextValues = collectRootVariableValues(nextCss);
  const changed = new Set<CustomCssVariableId>();
  for (const [key, value] of nextValues) {
    if (prevValues.get(key) !== value) {
      changed.add(key);
    }
  }
  return changed;
}

export function buildImmersiveCustomCss(
  variables: ThemeVariables,
  articleCustomCss: string,
  codeCustomCss: string,
  useVariableLayer = true,
  preservedOrder?: PreservedCustomCssOrder,
  canonicalFormat?: CanonicalRuleFormat
): string {
  if (!useVariableLayer) {
    return resolveOrderedCustomCss(
      articleCustomCss,
      codeCustomCss,
      preservedOrder
    );
  }

  const { articleCss, codeCss } = buildCanonicalSections(
    variables,
    canonicalFormat
  );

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

type RulePair = readonly [string, string];

type CanonicalRuleSignatures = Readonly<{
  articlePairs: ReadonlyArray<RulePair>;
  codePairs: ReadonlyArray<RulePair>;
}>;

type MatchedCanonicalSequences = Readonly<{
  articleEnd: number;
  codeStart: number;
  codeEnd: number;
  articleRuleUseVar: ReadonlyArray<boolean>;
  codeRuleUseVar: ReadonlyArray<boolean>;
}>;

function collectRuleSignatures(css: string): string[] {
  const signatures: string[] = [];
  for (const block of splitTopLevelCssBlocks(css)) {
    if ('rule' === block.kind && ':root' !== normalizeSelectorForCompare(block.selector)) {
      signatures.push(
        canonicalRuleSignature(block.selector, parseCssDeclarations(block.body))
      );
    }
  }
  return signatures;
}

function zipRulePairs(
  hexSignatures: ReadonlyArray<string>,
  varSignatures: ReadonlyArray<string>
): ReadonlyArray<RulePair> {
  return hexSignatures.map(
    (hexSig, index) => [hexSig, varSignatures[index] ?? hexSig] as const
  );
}

function buildCanonicalRuleSignatures(
  variables: ThemeVariables
): CanonicalRuleSignatures {
  const hexSections = buildCanonicalSections(variables);
  const varSections = buildCanonicalSections(VAR_THEME_VARIABLES);
  return {
    articlePairs: zipRulePairs(
      collectRuleSignatures(hexSections.articleCss),
      collectRuleSignatures(varSections.articleCss)
    ),
    codePairs: zipRulePairs(
      collectRuleSignatures(hexSections.codeCss),
      collectRuleSignatures(varSections.codeCss)
    )
  };
}

function matchCanonicalRootBaseProperty(
  decl: CssDeclaration,
  variables: ThemeVariables
): 'color' | 'background' | null {
  if ('color' !== decl.property && 'background' !== decl.property) {
    return null;
  }
  const normalizedVal = normalizeCssValueForCompare(decl.value);
  if ('color' === decl.property) {
    return normalizedVal === variables.textColor.toLowerCase()
      || 'var(--easymde-text-color)' === normalizedVal
      ? 'color'
      : null;
  }
  return normalizedVal === variables.backgroundColor.toLowerCase()
    || 'var(--easymde-background-color)' === normalizedVal
    ? 'background'
    : null;
}

function matchRulePairSequence(
  blocks: ReadonlyArray<CssTopLevelBlock>,
  startIndex: number,
  pairs: ReadonlyArray<RulePair>
): ReadonlyArray<boolean> | null {
  if (startIndex + pairs.length > blocks.length) return null;
  const useVarFlags: boolean[] = [];
  for (let i = 0; i < pairs.length; i += 1) {
    const block = blocks[startIndex + i];
    const pair = pairs[i];
    if (!block || !pair || 'rule' !== block.kind) return null;
    const sig = canonicalRuleSignature(
      block.selector,
      parseCssDeclarations(block.body)
    );
    if (sig === pair[0]) {
      useVarFlags.push(false);
    } else if (sig === pair[1]) {
      useVarFlags.push(true);
    } else {
      return null;
    }
  }
  return useVarFlags;
}

function matchCanonicalSequences(
  blocks: ReadonlyArray<CssTopLevelBlock>,
  articlePairs: ReadonlyArray<RulePair>,
  codePairs: ReadonlyArray<RulePair>
): MatchedCanonicalSequences | null {
  const articleStart = 1;
  const articleEnd = articleStart + articlePairs.length;
  if (blocks.length < articleEnd + codePairs.length) return null;
  const articleRuleUseVar = matchRulePairSequence(blocks, articleStart, articlePairs);
  if (!articleRuleUseVar) {
    return null;
  }
  let matchedCodeStart: number | null = null;
  let matchedCodeUseVar: ReadonlyArray<boolean> | null = null;
  const maxCodeStart = blocks.length - codePairs.length;
  for (let codeStart = articleEnd; codeStart <= maxCodeStart; codeStart += 1) {
    const codeRuleUseVar = matchRulePairSequence(blocks, codeStart, codePairs);
    if (!codeRuleUseVar) continue;
    if (null !== matchedCodeStart) {
      return null;
    }
    matchedCodeStart = codeStart;
    matchedCodeUseVar = codeRuleUseVar;
  }
  if (null === matchedCodeStart || !matchedCodeUseVar) return null;
  return {
    articleEnd,
    codeStart: matchedCodeStart,
    codeEnd: matchedCodeStart + codePairs.length,
    articleRuleUseVar,
    codeRuleUseVar: matchedCodeUseVar
  };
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
  const canonicalVariables: ThemeVariables = { ...DEFAULT_THEME_VARIABLES };
  const firstBlock = blocks[0];
  let matched: MatchedCanonicalSequences | null = null;
  let rootDecls: ReadonlyArray<CssDeclaration> = [];
  let rootColorUseVar = false;
  let rootBackgroundUseVar = false;

  if (
    firstBlock
    && 'rule' === firstBlock.kind
    && ':root' === normalizeSelectorForCompare(firstBlock.selector)
  ) {
    const seenHexVariables = new Set<CustomCssVariableId>();
    let hasUnmappedEasyMdeVar = false;
    rootDecls = parseCssDeclarations(firstBlock.body);

    for (const decl of rootDecls) {
      const variableKey = VARIABLE_NAME_TO_KEY[decl.property];
      if (!variableKey) continue;
      const normalizedColor = normalizeHexColor(decl.value);
      if (normalizedColor) {
        canonicalVariables[variableKey] = normalizedColor;
        seenHexVariables.add(variableKey);
      } else {
        hasUnmappedEasyMdeVar = true;
      }
    }

    if (
      !hasUnmappedEasyMdeVar
      && seenHexVariables.size === CUSTOM_CSS_VARIABLE_IDS.length
    ) {
      let rootHasBaseColor = false;
      let rootHasBaseBackground = false;
      let seenCustomRootDecl = false;
      let hasCustomBeforeCanonical = false;
      for (const decl of rootDecls) {
        if (decl.property in VARIABLE_NAME_TO_KEY) {
          if (seenCustomRootDecl) {
            hasCustomBeforeCanonical = true;
            break;
          }
          continue;
        }
        const matchedBase = matchCanonicalRootBaseProperty(decl, canonicalVariables);
        if ('color' === matchedBase && !rootHasBaseColor) {
          if (seenCustomRootDecl) {
            hasCustomBeforeCanonical = true;
            break;
          }
          rootHasBaseColor = true;
          rootColorUseVar =
            'var(--easymde-text-color)' === normalizeCssValueForCompare(decl.value);
          continue;
        }
        if ('background' === matchedBase && !rootHasBaseBackground) {
          if (seenCustomRootDecl) {
            hasCustomBeforeCanonical = true;
            break;
          }
          rootHasBaseBackground = true;
          rootBackgroundUseVar =
            'var(--easymde-background-color)' === normalizeCssValueForCompare(decl.value);
          continue;
        }
        seenCustomRootDecl = true;
      }
      if (rootHasBaseColor && rootHasBaseBackground && !hasCustomBeforeCanonical) {
        const canonical = buildCanonicalRuleSignatures(canonicalVariables);
        matched = matchCanonicalSequences(
          blocks,
          canonical.articlePairs,
          canonical.codePairs
        );
      }
    }
  }

  const variables: ThemeVariables = matched
    ? canonicalVariables
    : { ...DEFAULT_THEME_VARIABLES };
  if (!matched) {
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
        }
      }
    }
  }

  const hasVariableSystem = null !== matched;
  const articleBlocks: string[] = [];
  const codeBlocks: string[] = [];
  const orderedCustomBlocks: Array<PreservedCustomCssBlock> = [];
  let consumedRootColor = false;
  let consumedRootBackground = false;

  blocks.forEach((block, index) => {
    if (matched) {
      if (0 === index) {
        const remainingDecls = rootDecls.filter((decl) => {
          if (decl.property in VARIABLE_NAME_TO_KEY) {
            return false;
          }
          const matchedBase = matchCanonicalRootBaseProperty(decl, variables);
          if ('color' === matchedBase && !consumedRootColor) {
            consumedRootColor = true;
            return false;
          }
          if ('background' === matchedBase && !consumedRootBackground) {
            consumedRootBackground = true;
            return false;
          }
          return true;
        });
        if (remainingDecls.length > 0) {
          const formatted = formatBlock(':root', remainingDecls);
          articleBlocks.push(formatted);
          orderedCustomBlocks.push({
            section: 'before-code',
            target: 'article',
            raw: formatted
          });
        }
        return;
      }
      if (
        (index >= 1 && index < matched.articleEnd)
        || (index >= matched.codeStart && index < matched.codeEnd)
      ) {
        return;
      }
    }

    const section: 'before-code' | 'after-code' =
      matched && index < matched.codeStart
        ? 'before-code'
        : 'after-code';
    if (isCodeCssBlock(block)) {
      codeBlocks.push(block.raw);
      orderedCustomBlocks.push({ section, target: 'code', raw: block.raw });
    } else {
      articleBlocks.push(block.raw);
      orderedCustomBlocks.push({ section, target: 'article', raw: block.raw });
    }
  });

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

  const hasAnyVarFormat =
    null !== matched
    && (rootColorUseVar
      || rootBackgroundUseVar
      || matched.articleRuleUseVar.some(Boolean)
      || matched.codeRuleUseVar.some(Boolean));
  const canonicalFormat: CanonicalRuleFormat | undefined =
    hasAnyVarFormat && matched
      ? {
          rootColorUseVar,
          rootBackgroundUseVar,
          articleRuleUseVar: matched.articleRuleUseVar,
          codeRuleUseVar: matched.codeRuleUseVar
        }
      : undefined;

  return {
    hasVariableSystem,
    variables,
    articleCustomCss,
    codeCustomCss,
    ...(preservedOrder ? { preservedOrder } : {}),
    ...(canonicalFormat ? { canonicalFormat } : {})
  };
}
