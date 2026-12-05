import { describe, expect, it } from 'vitest';

import {
  buildImmersiveCustomCss,
  findChangedRootVariableIds,
  parseImmersiveCustomCss,
  reconcileLegacyRootVariables
} from './immersive-custom-css-helpers';
import {
  alignCustomSegments,
  CUSTOM_CSS_MAX_BYTES,
  exceedsCombinedCustomCssByteLimit,
  exceedsCustomCssByteLimit,
  resolveOrderedCustomCss
} from './immersive-custom-css-order';
import {
  appendDuplicateSuffix,
  CUSTOM_CSS_PRESETS,
  DEFAULT_CUSTOM_ARTICLE_SWATCH,
  DEFAULT_CUSTOM_CODE_SWATCH,
  DEFAULT_THEME_VARIABLES,
  deriveCustomCssCodeSwatch,
  deriveCustomCssSwatch
} from './immersive-custom-css-presets';
import {
  formatBlock,
  parseCssDeclarations,
  splitTopLevelCssBlocks
} from './immersive-custom-css-scanner';

describe('immersive-custom-css-helpers', () => {
  it('round-trips generated theme variables and non-canonical overrides without comment markers', () => {
    const emerald = CUSTOM_CSS_PRESETS.find((preset) => 'emerald-ink' === preset.id);
    if (!emerald) throw new Error('emerald-preset-missing');

    const articleOverride = 'h2 {\n  border-bottom: 2px solid #059669;\n}';
    const codeOverride = 'pre > code.hljs {\n  font-size: 13px;\n}';
    const built = buildImmersiveCustomCss(
      emerald.variables,
      articleOverride,
      codeOverride
    );

    // Simulate Sabberworm normalization (strips comments, lowercases & shortens hex).
    const sabberwormNormalized = built
      .replace(/#FFFFFF/gi, '#fff')
      .replace(/#([0-9A-F]{6})/gi, (m) => m.toLowerCase());

    const parsed = parseImmersiveCustomCss(sabberwormNormalized);
    expect(parsed.hasVariableSystem).toBe(true);
    expect(parsed.variables).toEqual(emerald.variables);
    expect(parsed.articleCustomCss).toContain('border-bottom: 2px solid #059669');
    expect(parsed.codeCustomCss).toContain('font-size: 13px');
    expect(parsed.articleCustomCss).not.toContain('h1 {');
    expect(parsed.codeCustomCss).not.toContain('.hljs-keyword');
  });

  it('preserves extra :root declarations while stripping canonical variable declarations', () => {
    const built = buildImmersiveCustomCss(
      DEFAULT_THEME_VARIABLES,
      ':root {\n  padding: 24px;\n  border-radius: 16px;\n}',
      ''
    );

    const parsed = parseImmersiveCustomCss(built);
    expect(parsed.hasVariableSystem).toBe(true);
    expect(parsed.articleCustomCss).toContain('padding: 24px;');
    expect(parsed.articleCustomCss).toContain('border-radius: 16px;');
    expect(parsed.articleCustomCss).not.toContain('--easymde-primary-color');
  });

  it('preserves legacy handwritten CSS without inventing a variable layer', () => {
    const legacyCss = '.note { color: navy; }\n\npre { border-radius: 12px; }';
    const parsed = parseImmersiveCustomCss(legacyCss);

    expect(parsed.hasVariableSystem).toBe(false);
    expect(parsed.variables).toEqual(DEFAULT_THEME_VARIABLES);
    expect(parsed.articleCustomCss).toBe('.note { color: navy; }');
    expect(parsed.codeCustomCss).toBe('pre { border-radius: 12px; }');

    expect(
      buildImmersiveCustomCss(
        parsed.variables,
        parsed.articleCustomCss,
        parsed.codeCustomCss,
        false
      )
    ).toBe('.note { color: navy; }\n\npre { border-radius: 12px; }');
  });

  it('derives article and code swatches dynamically from CSS variables with neutral fallbacks', () => {
    const warm = CUSTOM_CSS_PRESETS.find((preset) => 'warm-paper' === preset.id);
    if (!warm) throw new Error('warm-preset-missing');
    const warmCss = buildImmersiveCustomCss(warm.variables, '', '')
      .replace(/#B45309/g, '#b45309');

    expect(deriveCustomCssSwatch(warmCss)).toBe('#B45309');
    expect(deriveCustomCssCodeSwatch(warmCss)).toEqual(['#F5EFE4', '#B45309']);

    expect(deriveCustomCssSwatch(':root { --easymde-primary-color: #abc; }')).toBe(
      '#AABBCC'
    );
    expect(deriveCustomCssSwatch('.note { color: navy; }')).toBe(
      DEFAULT_CUSTOM_ARTICLE_SWATCH
    );
    expect(deriveCustomCssCodeSwatch('.note { color: navy; }')).toEqual(
      DEFAULT_CUSTOM_CODE_SWATCH
    );
  });

  it('appends duplicate suffixes safely within the 30 code-point limit', () => {
    expect(appendDuplicateSuffix('Ocean Theme', 'Copy')).toBe('Ocean Theme (Copy)');
    const thirtyEmoji = '🎨'.repeat(30);
    const duplicated = appendDuplicateSuffix(thirtyEmoji, '副本');
    expect(Array.from(duplicated).length).toBeLessThanOrEqual(30);
    expect(duplicated.endsWith(' (副本)')).toBe(true);
  });

  it('preserves original cascade order across code and article rules', () => {
    const interleaved = 'pre span { color: red; }\n\ndiv span { color: blue; }';
    const parsed = parseImmersiveCustomCss(interleaved);

    expect(parsed.hasVariableSystem).toBe(false);
    expect(parsed.codeCustomCss).toBe('pre span { color: red; }');
    expect(parsed.articleCustomCss).toBe('div span { color: blue; }');
    expect(
      buildImmersiveCustomCss(
        parsed.variables,
        parsed.articleCustomCss,
        parsed.codeCustomCss,
        false,
        parsed.preservedOrder
      )
    ).toBe('pre span { color: red; }\n\ndiv span { color: blue; }');
    expect(
      buildImmersiveCustomCss(
        parsed.variables,
        parsed.articleCustomCss,
        'pre span { color: green; }',
        false,
        parsed.preservedOrder
      )
    ).toBe('pre span { color: green; }\n\ndiv span { color: blue; }');
  });

  it('treats partial or non-hex --easymde-* custom properties in :root as handwritten legacy CSS', () => {
    const partialCss =
      ':root {\n  --easymde-primary-color: #123456;\n  --easymde-background-color: var(--paper, ivory);\n}\n\np { color: navy; }';
    const parsed = parseImmersiveCustomCss(partialCss);

    expect(parsed.hasVariableSystem).toBe(false);
    expect(parsed.articleCustomCss).toContain('--easymde-primary-color: #123456;');
    expect(parsed.articleCustomCss).toContain(
      '--easymde-background-color: var(--paper, ivory);'
    );
    expect(
      buildImmersiveCustomCss(
        parsed.variables,
        parsed.articleCustomCss,
        parsed.codeCustomCss,
        false,
        parsed.preservedOrder
      )
    ).toBe(partialCss);
  });

  it('preserves relative order of remaining interleaved rules after deleting an earlier rule and keeps unclosed/statement CSS', () => {
    const interleaved =
      'pre { color: red; }\n\npre, .note { color: blue; }\n\npre { color: green; }';
    const parsed = parseImmersiveCustomCss(interleaved);

    expect(parsed.codeCustomCss).toBe(
      'pre { color: red; }\n\npre { color: green; }'
    );
    expect(parsed.articleCustomCss).toBe('pre, .note { color: blue; }');

    // Deleting the first code rule keeps `pre, .note` BEFORE `pre { color: green; }`.
    expect(
      buildImmersiveCustomCss(
        parsed.variables,
        parsed.articleCustomCss,
        'pre { color: green; }',
        false,
        parsed.preservedOrder
      )
    ).toBe('pre, .note { color: blue; }\n\npre { color: green; }');

    // Appending unclosed CSS or top-level statement without {} never drops invalid draft syntax.
    const withUnclosedAndStatement =
      buildImmersiveCustomCss(
        parsed.variables,
        `${parsed.articleCustomCss}\n\n@import url("bad.css");\n\n.foo { color: red`,
        parsed.codeCustomCss,
        false,
        parsed.preservedOrder
      );
    expect(withUnclosedAndStatement).toContain('@import url("bad.css");');
    expect(withUnclosedAndStatement).toContain('.foo { color: red');
  });

  it('preserves mixed-case --* custom property names and pre-codeCss placement of code-targeting article overrides', () => {
    const customVarCss = buildImmersiveCustomCss(
      DEFAULT_THEME_VARIABLES,
      ':root {\n  --BrandColor: #123456;\n}\n\nh2 { color: var(--BrandColor); }\n\npre, pre > code.hljs { border-radius: 12px; }',
      ''
    );
    const parsed = parseImmersiveCustomCss(customVarCss);

    expect(parsed.hasVariableSystem).toBe(true);
    expect(parsed.articleCustomCss).toContain('--BrandColor: #123456;');
    expect(parsed.articleCustomCss).not.toContain('--brandcolor');

    const rebuilt = buildImmersiveCustomCss(
      parsed.variables,
      parsed.articleCustomCss,
      parsed.codeCustomCss,
      true,
      parsed.preservedOrder
    );
    expect(rebuilt).toContain('--BrandColor: #123456;');
    const overrideIndex = rebuilt.indexOf('pre, pre > code.hljs { border-radius: 12px; }');
    const codeCssIndex = rebuilt.indexOf('code:not(.hljs):not([class*="language-"])');
    expect(overrideIndex).toBeGreaterThanOrEqual(0);
    expect(codeCssIndex).toBeGreaterThanOrEqual(0);
    expect(overrideIndex).toBeLessThan(codeCssIndex);
  });

  it('preserves case-sensitive --EasyMDE-* names and treats 28-var handwritten CSS without canonical rules as legacy raw CSS', () => {
    const varOnlyDeclarations = Object.entries(DEFAULT_THEME_VARIABLES)
      .map(([key, value]) => {
        const kebab = key.replace(/[A-Z]/g, (ch) => `-${ch.toLowerCase()}`);
        return `  --easymde-${kebab}: ${value};`;
      })
      .join('\n');
    const handwrittenAllVars =
      `:root {\n${varOnlyDeclarations}\n  --EasyMDE-text-color: #112233;\n}\n\np { color: var(--EasyMDE-text-color); }`;

    const parsed = parseImmersiveCustomCss(handwrittenAllVars);
    expect(parsed.hasVariableSystem).toBe(false);
    expect(parsed.articleCustomCss).toContain('--EasyMDE-text-color: #112233;');

    const rebuilt = buildImmersiveCustomCss(
      parsed.variables,
      parsed.articleCustomCss,
      parsed.codeCustomCss,
      false,
      parsed.preservedOrder
    );
    expect(rebuilt).toBe(handwrittenAllVars);
    expect(rebuilt).not.toContain('h2, h3, h4, h5, h6');
  });

  it('handles CSS comments, escaped quotes, and attribute commas inside unified scanner', () => {
    const complexCss = [
      '/* leading comment */',
      'a[title="a,b\\"c;d"] { content: "x/*not-comment*/y"; color: teal; }',
      'code[data-x="1,2"], pre > code { color: coral; }'
    ].join('\n\n');

    const parsed = parseImmersiveCustomCss(complexCss);
    expect(parsed.hasVariableSystem).toBe(false);
    expect(parsed.articleCustomCss).toContain('a[title="a,b\\"c;d"]');
    expect(parsed.articleCustomCss).toContain('content: "x/*not-comment*/y"');
    expect(parsed.codeCustomCss).toContain('code[data-x="1,2"], pre > code');
  });

  it('handles unquoted backslash escapes, NBSP selectors, nested braces in declarations, custom :root overrides, trailing after-code appends, and exact swatch var matching', () => {
    // Unquoted backslash escape does not trap brace depth.
    const escapedParsed = parseImmersiveCustomCss(
      '.tag\\{ { color: red; }\n\np { color: blue; }'
    );
    expect(escapedParsed.articleCustomCss).toContain('.tag\\{ { color: red; }');
    expect(escapedParsed.articleCustomCss).toContain('p { color: blue; }');

    // U+00A0 NBSP is preserved in selectors instead of being stripped/collapsed.
    const nbspParsed = parseImmersiveCustomCss(
      'h1\u00A0 { color: red; }\n\n.a\u00A0b { color: blue; }'
    );
    expect(nbspParsed.articleCustomCss).toContain('h1\u00A0');
    expect(nbspParsed.articleCustomCss).toContain('.a\u00A0b');

    // Nested braces/semicolons in custom property values do not split declarations.
    const customRootOverrides = buildImmersiveCustomCss(
      DEFAULT_THEME_VARIABLES,
      ':root { --extra: {a;b}; }\n\n:root { color: red; }\n\n:root { color: #1F2937; }',
      ''
    );
    const parsedOverrides = parseImmersiveCustomCss(customRootOverrides);
    expect(parsedOverrides.hasVariableSystem).toBe(true);
    expect(parsedOverrides.articleCustomCss).toContain('--extra: {a;b};');
    expect(parsedOverrides.articleCustomCss).toContain('color: red;');
    expect(parsedOverrides.articleCustomCss).toContain('color: #1F2937;');

    // Appending a new Article rule after an after-code Article rule stays after-code.
    const interleaved = 'pre span { color: red; }\n\ndiv span { color: blue; }';
    const parsedOrder = parseImmersiveCustomCss(interleaved);
    const rebuiltAfterAppend = buildImmersiveCustomCss(
      parsedOrder.variables,
      `${parsedOrder.articleCustomCss}\n\np { color: green; }`,
      parsedOrder.codeCustomCss,
      false,
      parsedOrder.preservedOrder
    );
    expect(rebuiltAfterAppend).toBe(
      'pre span { color: red; }\n\ndiv span { color: blue; }\n\np { color: green; }'
    );

    // Swatch extraction ignores suffix matches and wrong-case custom properties.
    expect(
      deriveCustomCssSwatch(':root { --my--easymde-primary-color: #abc; --EasyMDE-primary-color: #123; }')
    ).toBe(DEFAULT_CUSTOM_ARTICLE_SWATCH);
    expect(
      deriveCustomCssCodeSwatch(':root { --my--easymde-code-block-background: #111; --EasyMDE-code-keyword-color: #222; }')
    ).toEqual(DEFAULT_CUSTOM_CODE_SWATCH);
  });

  it('preserves a before-code override matching default code colors without consuming it as canonical codeCss', () => {
    const defaultCodeBlockRule =
      'pre, pre > code.hljs { color: #1F2937; background: #F8FAFC; border-color: #E5E7EB; }';
    const built = buildImmersiveCustomCss(
      DEFAULT_THEME_VARIABLES,
      defaultCodeBlockRule,
      ''
    );

    const parsed = parseImmersiveCustomCss(built);
    expect(parsed.hasVariableSystem).toBe(true);
    expect(parsed.codeCustomCss).toBe(defaultCodeBlockRule);

    const rebuilt = buildImmersiveCustomCss(
      { ...DEFAULT_THEME_VARIABLES, codeBlockBackground: '#101827' },
      parsed.articleCustomCss,
      parsed.codeCustomCss,
      true,
      parsed.preservedOrder
    );
    const customOverrideIndex = rebuilt.indexOf(defaultCodeBlockRule);
    const generatedNewIndex = rebuilt.indexOf(
      'pre, pre > code.hljs {\n  color: #1F2937;\n  background: #101827;'
    );
    expect(customOverrideIndex).toBeGreaterThanOrEqual(0);
    expect(generatedNewIndex).toBeGreaterThan(customOverrideIndex);
  });

  it('consumes canonical rulePairs once and preserves duplicate custom var(--easymde-*) rules', () => {
    const customOverride =
      'h1 { color: red; }\n\nh1 { color: var(--easymde-primary-color); }';
    const built = buildImmersiveCustomCss(
      DEFAULT_THEME_VARIABLES,
      customOverride,
      ''
    );

    const parsed = parseImmersiveCustomCss(built);
    expect(parsed.hasVariableSystem).toBe(true);
    expect(parsed.articleCustomCss).toBe(customOverride);

    const rebuilt = buildImmersiveCustomCss(
      { ...DEFAULT_THEME_VARIABLES, linkColor: '#0EA5E9' },
      parsed.articleCustomCss,
      parsed.codeCustomCss,
      true,
      parsed.preservedOrder
    );
    const customIndex = rebuilt.indexOf('h1 { color: red; }');
    const customVarIndex = rebuilt.indexOf('h1 { color: var(--easymde-primary-color); }');
    expect(customIndex).toBeGreaterThanOrEqual(0);
    expect(customVarIndex).toBeGreaterThanOrEqual(0);
    expect(customIndex).toBeLessThan(customVarIndex);
  });

  it('treats stylesheets with custom rules preceding canonical rules as legacy CSS to preserve cascade order', () => {
    const built = buildImmersiveCustomCss(DEFAULT_THEME_VARIABLES, '', '');
    const canonicalH1 = `h1 { color: ${DEFAULT_THEME_VARIABLES.primaryColor}; }`;
    const withPrecedingRule = built.replace(
      canonicalH1,
      `h1 { color: #FF0000; }\n\n${canonicalH1}`
    );
    expect(withPrecedingRule).toContain('h1 { color: #FF0000; }');

    const parsed = parseImmersiveCustomCss(withPrecedingRule);
    expect(parsed.hasVariableSystem).toBe(false);

    const rebuilt = buildImmersiveCustomCss(
      parsed.variables,
      parsed.articleCustomCss,
      parsed.codeCustomCss,
      false,
      parsed.preservedOrder
    );
    const customIndex = rebuilt.indexOf('h1 { color: #FF0000; }');
    const canonicalIndex = rebuilt.indexOf(canonicalH1);
    expect(customIndex).toBeGreaterThanOrEqual(0);
    expect(canonicalIndex).toBeGreaterThanOrEqual(0);
    expect(customIndex).toBeLessThan(canonicalIndex);
  });

  it('treats duplicate canonical code sections as legacy CSS so custom duplicates are not consumed as generated code', () => {
    const defaultBuilt = buildImmersiveCustomCss(DEFAULT_THEME_VARIABLES, '', '');
    const codeSection = defaultBuilt.slice(
      defaultBuilt.indexOf('code:not(.hljs):not([class*="language-"])')
    );
    const withDuplicateCode = buildImmersiveCustomCss(
      DEFAULT_THEME_VARIABLES,
      codeSection,
      ''
    );

    const parsed = parseImmersiveCustomCss(withDuplicateCode);
    expect(parsed.hasVariableSystem).toBe(false);
    expect(parsed.codeCustomCss.match(/pre, pre > code\.hljs/g)?.length).toBe(2);

    const rebuilt = buildImmersiveCustomCss(
      parsed.variables,
      parsed.articleCustomCss,
      parsed.codeCustomCss,
      false,
      parsed.preservedOrder
    );
    expect(rebuilt.match(/pre, pre > code\.hljs/g)?.length).toBe(2);
  });

  it('seeds legacy variables from later top-level :root blocks without enabling variable mode', () => {
    const legacyCss = '.note { color: navy; }\n\n:root { --easymde-primary-color: #008000; }';
    const parsed = parseImmersiveCustomCss(legacyCss);

    expect(parsed.hasVariableSystem).toBe(false);
    expect(parsed.variables.primaryColor).toBe('#008000');
    expect(parsed.articleCustomCss).toBe(legacyCss);

    const rebuilt = buildImmersiveCustomCss(
      parsed.variables,
      parsed.articleCustomCss,
      parsed.codeCustomCss,
      true,
      parsed.preservedOrder
    );
    expect(rebuilt).toContain('--easymde-primary-color: #008000;');
    expect(rebuilt).toContain('h1 { color: #008000; }');
  });

  it('keeps stylesheets in legacy mode when root longhands precede the canonical background shorthand', () => {
    const built = buildImmersiveCustomCss(DEFAULT_THEME_VARIABLES, '', '');
    const canonicalBackground = `  background: ${DEFAULT_THEME_VARIABLES.backgroundColor};`;
    const withPrecedingLonghand = built.replace(
      canonicalBackground,
      `  background-color: #FF0000;\n${canonicalBackground}`
    );

    const parsed = parseImmersiveCustomCss(withPrecedingLonghand);
    expect(parsed.hasVariableSystem).toBe(false);

    const rebuilt = buildImmersiveCustomCss(
      parsed.variables,
      parsed.articleCustomCss,
      parsed.codeCustomCss,
      false,
      parsed.preservedOrder
    );
    const longhandIndex = rebuilt.indexOf('background-color: #FF0000;');
    const shorthandIndex = rebuilt.indexOf(canonicalBackground);
    expect(longhandIndex).toBeGreaterThanOrEqual(0);
    expect(shorthandIndex).toBeGreaterThanOrEqual(0);
    expect(longhandIndex).toBeLessThan(shorthandIndex);
  });

  it('preserves matched var(--easymde-*) canonical rules when rebuilding recognized themes', () => {
    const baseBuilt = buildImmersiveCustomCss(DEFAULT_THEME_VARIABLES, '', '');
    const withVarRule = baseBuilt
      .replace(
        `  color: ${DEFAULT_THEME_VARIABLES.textColor};`,
        '  color: var(--easymde-text-color);'
      )
      .replace(
        `h1 { color: ${DEFAULT_THEME_VARIABLES.primaryColor}; }`,
        'h1 { color: var(--easymde-primary-color); }'
      );
    const scopedOverride = '.note { --easymde-primary-color: #15803D; }';
    const fullCss = `${withVarRule}\n\n${scopedOverride}`;

    const parsed = parseImmersiveCustomCss(fullCss);
    expect(parsed.hasVariableSystem).toBe(true);
    expect(parsed.articleCustomCss).toBe(scopedOverride);
    expect(parsed.canonicalFormat).toBeDefined();

    const rebuilt = buildImmersiveCustomCss(
      { ...parsed.variables, linkColor: '#0EA5E9' },
      parsed.articleCustomCss,
      parsed.codeCustomCss,
      true,
      parsed.preservedOrder,
      parsed.canonicalFormat
    );
    expect(rebuilt).toContain('  color: var(--easymde-text-color);');
    expect(rebuilt).toContain('h1 { color: var(--easymde-primary-color); }');
    expect(rebuilt).toContain('a { color: #0EA5E9; }');
    expect(rebuilt).toContain(scopedOverride);
  });

  it('reconciles edited legacy :root variables while preserving unrelated declarations and comments', () => {
    const legacy = [
      '/* Keep comment */\n.note { color: var(--easymde-primary-color); }',
      ':root {\n  --easymde-primary-color: #123456;\n  --brand: 4px;\n}',
      ':root {\n  --easymde-link-color: #654321;\n}'
    ].join('\n\n');

    const reconciled = reconcileLegacyRootVariables(
      legacy,
      new Set(['primaryColor', 'linkColor'])
    );
    expect(reconciled).toBe(
      '/* Keep comment */\n.note { color: var(--easymde-primary-color); }\n\n:root {\n  --brand: 4px;\n}'
    );

    const withLeadingRootComment =
      '/* Palette */\n:root {\n  --easymde-primary-color: #123456;\n  --brand: 4px;\n}';
    expect(
      reconcileLegacyRootVariables(
        withLeadingRootComment,
        new Set(['primaryColor'])
      )
    ).toBe('/* Palette */\n:root {\n  --brand: 4px;\n}');

    const emptiedWithLeadingComment =
      '/* Palette */\n:root {\n  --easymde-primary-color: #123456;\n}';
    expect(
      reconcileLegacyRootVariables(
        emptiedWithLeadingComment,
        new Set(['primaryColor'])
      )
    ).toBe('/* Palette */');

    expect(
      Array.from(
        findChangedRootVariableIds(
          ':root { --easymde-primary-color: #123456; }',
          ':root { --easymde-primary-color: #ABCDEF; }'
        )
      )
    ).toEqual(['primaryColor']);
  });

  it('resolves CSS declaration precedence and comments when deriving swatches', () => {
    expect(
      deriveCustomCssSwatch(
        '/* --easymde-primary-color: #111; */\n:root { --easymde-primary-color: #f00; --easymde-primary-color: #00f; }'
      )
    ).toBe('#0000FF');
    expect(
      deriveCustomCssSwatch(
        ':root { --easymde-primary-color: #f00 !important; --easymde-primary-color: #00f; }'
      )
    ).toBe('#FF0000');
    expect(
      deriveCustomCssSwatch(
        '.note { --easymde-primary-color: #123; }\n:root { --easymde-primary-color: #456; }'
      )
    ).toBe('#445566');
    expect(
      deriveCustomCssCodeSwatch(
        ':root { --easymde-code-block-background: #111; --easymde-code-block-background: #222; --easymde-code-keyword-color: #abc; }'
      )
    ).toEqual(['#222222', '#AABBCC']);
  });

  it('does not split custom property names at escaped colons', () => {
    const declarations = parseCssDeclarations('--extra\\:tone: red; --easymde-primary-color: #123456;');
    expect(declarations).toEqual([
      { property: '--extra\\:tone', value: 'red' },
      { property: '--easymde-primary-color', value: '#123456' }
    ]);
    expect(formatBlock(':root', declarations.slice(0, 1))).toBe(
      ':root {\n  --extra\\:tone: red;\n}'
    );
  });

  it('guards oversized drafts while preserving rule order for 400-rule <=30KB cross-target themes', () => {
    expect(exceedsCustomCssByteLimit('a'.repeat(CUSTOM_CSS_MAX_BYTES))).toBe(false);
    expect(exceedsCustomCssByteLimit('a'.repeat(CUSTOM_CSS_MAX_BYTES + 1))).toBe(true);
    expect(exceedsCustomCssByteLimit('中'.repeat(10_001))).toBe(true);
    expect(
      exceedsCombinedCustomCssByteLimit('a'.repeat(20_000), 'b'.repeat(20_000))
    ).toBe(true);
    expect(
      exceedsCombinedCustomCssByteLimit('a'.repeat(15_000), 'b'.repeat(14_998))
    ).toBe(false);

    const rules = Array.from({ length: 400 }, (_, i) => `.r${i}{color:red}`).join('\n');
    const crossTarget400 = `pre { color: blue; }\n\n${rules}`;
    const parsed400 = parseImmersiveCustomCss(crossTarget400);
    if (!parsed400.preservedOrder) throw new Error('preserved-order-400-missing');
    const editedRules = rules.replace('.r0{color:red}', '.r0{color:green}');
    const reordered400 = resolveOrderedCustomCss(
      editedRules,
      parsed400.codeCustomCss,
      parsed400.preservedOrder
    );
    expect(reordered400).toBe(
      `pre { color: blue; }\n\n${editedRules.replace(/\n/g, '\n\n')}`
    );

    const parsed = parseImmersiveCustomCss('pre { color: red; }\n\np { color: blue; }');
    if (!parsed.preservedOrder) throw new Error('preserved-order-missing');
    const oversizedArticle = `.a{color:red}`.repeat(3000);
    const ordered = resolveOrderedCustomCss(
      oversizedArticle,
      parsed.codeCustomCss,
      parsed.preservedOrder
    );
    expect(ordered).toContain(oversizedArticle);
    const aligned = alignCustomSegments(
      oversizedArticle,
      parsed.codeCustomCss,
      parsed.preservedOrder
    );
    expect(aligned.beforeCode).toBe(oversizedArticle);
  });

  it('trims long internal CSS whitespace runs in linear time without regex backtracking', () => {
    const paddedRule = `  p { color:${' '.repeat(28_000)}red; }  `;
    const start = performance.now();
    const blocks = splitTopLevelCssBlocks(paddedRule);
    const elapsedMs = performance.now() - start;

    expect(blocks).toEqual([
      {
        kind: 'rule',
        selector: 'p',
        body: `color:${' '.repeat(28_000)}red;`,
        raw: `p { color:${' '.repeat(28_000)}red; }`
      }
    ]);
    expect(elapsedMs).toBeLessThan(100);
  });
});
