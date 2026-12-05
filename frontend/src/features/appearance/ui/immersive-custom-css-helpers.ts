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
  formatBlock,
  normalizeCssValueForCompare,
  normalizeSelectorForCompare,
  parseCssDeclarations,
  splitTopLevelCommas,
  splitTopLevelCssBlocks
} from './immersive-custom-css-scanner';

export type ParsedImmersiveCustomCss = Readonly<{
  hasVariableSystem: boolean;
  variables: ThemeVariables;
  articleCustomCss: string;
  codeCustomCss: string;
  preservedOrder?: PreservedCustomCssOrder;
}>;

function appendCustomCss(generatedCss: string, customCss: string): string {
  return customCss.trim()
    ? `${generatedCss}\n\n${customCss.trim()}`
    : generatedCss;
}

function buildCanonicalSections(variables: ThemeVariables): Readonly<{
  articleCss: string;
  codeCss: string;
}> {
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

  return { articleCss, codeCss };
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

  const { articleCss, codeCss } = buildCanonicalSections(variables);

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
  const varVariables = CUSTOM_CSS_VARIABLE_IDS.reduce<ThemeVariables>((acc, key) => {
    acc[key] = `var(${toCssVariableName(key)})`;
    return acc;
  }, {} as ThemeVariables);
  const varSections = buildCanonicalSections(varVariables);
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

function matchesRulePairSequence(
  blocks: ReadonlyArray<CssTopLevelBlock>,
  startIndex: number,
  pairs: ReadonlyArray<RulePair>
): boolean {
  if (startIndex + pairs.length > blocks.length) return false;
  for (let i = 0; i < pairs.length; i += 1) {
    const block = blocks[startIndex + i];
    const pair = pairs[i];
    if (!block || !pair || 'rule' !== block.kind) return false;
    const sig = canonicalRuleSignature(
      block.selector,
      parseCssDeclarations(block.body)
    );
    if (sig !== pair[0] && sig !== pair[1]) return false;
  }
  return true;
}

function matchCanonicalSequences(
  blocks: ReadonlyArray<CssTopLevelBlock>,
  articlePairs: ReadonlyArray<RulePair>,
  codePairs: ReadonlyArray<RulePair>
): MatchedCanonicalSequences | null {
  const articleStart = 1;
  const articleEnd = articleStart + articlePairs.length;
  if (blocks.length < articleEnd + codePairs.length) return null;
  if (!matchesRulePairSequence(blocks, articleStart, articlePairs)) {
    return null;
  }
  let matchedCodeStart: number | null = null;
  const maxCodeStart = blocks.length - codePairs.length;
  for (let codeStart = articleEnd; codeStart <= maxCodeStart; codeStart += 1) {
    if (!matchesRulePairSequence(blocks, codeStart, codePairs)) continue;
    if (null !== matchedCodeStart) {
      return null;
    }
    matchedCodeStart = codeStart;
  }
  if (null === matchedCodeStart) return null;
  return {
    articleEnd,
    codeStart: matchedCodeStart,
    codeEnd: matchedCodeStart + codePairs.length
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
          continue;
        }
        if ('background' === matchedBase && !rootHasBaseBackground) {
          if (seenCustomRootDecl) {
            hasCustomBeforeCanonical = true;
            break;
          }
          rootHasBaseBackground = true;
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

  return {
    hasVariableSystem,
    variables,
    articleCustomCss,
    codeCustomCss,
    ...(preservedOrder ? { preservedOrder } : {})
  };
}
