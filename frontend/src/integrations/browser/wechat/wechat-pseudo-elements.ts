import {
  CODE_FRAME_PSEUDO_CLONES,
  GENERATED_EMPTY_HEADING_SUFFIX_CLONES,
  GENERATED_PSEUDO_CLONE_OWNERS,
  HEADING_EMPTY_PSEUDO_FLOW_CLONES,
  INLINE_TEXT_MARKER_CLONES,
  TASK_LIST_CHECKBOX_PSEUDO_CLONES,
  TASK_LIST_CHECKBOX_SVG_PAINT,
  type WechatTreePredicateCache,
  isTaskListCheckbox
} from './wechat-clone-metadata';
import {
  type BackgroundAssetCache,
  appendThemeImages,
  dataImageLayersFromDeclarations,
  hasRepeatingBackground,
  materializeBackgroundValue,
  materializeBackgroundValueSynchronously,
  removeDataImageBackgroundDeclarations,
  type ThemeImageLayer
} from './wechat-background-images';
import {
  type BrowserWechatClipboardRuntime,
  type SerializationYield,
  throwIfBackgroundPreparationAborted
} from './wechat-clipboard-runtime';
import type { WechatDimensionSemanticsContext } from './wechat-dimension-semantics';
import {
  HEADING_EMPTY_PSEUDO_FLOW_EXPECTATIONS,
  type HeadingEmptyPseudoFlowCollector,
  type HeadingEmptyPseudoFlowExpectation,
  applyHeadingAfterEmptyPseudoFlow,
  applyHeadingEmptyPseudoFlow,
  cssBoxShadowPaintIsVisible,
  generatedHeadingAfterBorderPaintIsVisible,
  generatedHeadingAfterContentIsEmpty,
  generatedHeadingBoxShadowPaintIsVisible,
  headingAfterEmptyPseudoFlowFor,
  headingEmptyPseudoFlowFor,
  headingEmptyPseudoPaintColorIsVisible
} from './wechat-heading-pseudo-flow';
import { finiteCssPixelValue } from './wechat-preview-measurement';
import {
  WECHAT_GRADIENT_FUNCTION,
  appendDeclarations,
  appendPortableStyleDeclaration,
  createStyleDeclarationContext,
  isHiddenPseudoPaint,
  portableStyleProperties,
  rootExportComputedStyle,
  supportsSpecialLayout
} from './wechat-style-policy';
import { pseudoContent } from './wechat-pseudo-content';
import {
  applyQuotePseudoFlow,
  captureQuotePseudoFlowSnapshot,
  type QuotePseudoFlowCollector,
  type QuotePseudoFlowPlanningSnapshot
} from './wechat-quote-pseudo-flow';
import {
  isTaskSvgPseudoContent,
  pseudoSvgContent,
  taskCheckboxStaticPaintExpectationFor,
  taskCheckboxStaticPaintProperties,
  taskCheckboxSvgPaintSignature,
  validateTaskCheckboxSvgPaint
} from './wechat-task-paint';
import { SVG_NAMESPACE } from './wechat-tree-predicates';

export {
  GENERATED_HEADING_AFTER_TRANSPORT_WHITESPACE,
  HEADING_EMPTY_PSEUDO_FLOW_EPSILON,
  HEADING_EMPTY_PSEUDO_FLOW_EXPECTATIONS,
  type HeadingEmptyPseudoFlow,
  type HeadingEmptyPseudoFlowCollector,
  type HeadingEmptyPseudoFlowExpectation,
  applyHeadingEmptyPseudoFlow,
  assertHeadingEmptyPseudoFlows,
  cssBoxShadowPaintIsVisible,
  generatedHeadingAfterBorderPaintIsVisible,
  generatedHeadingAfterContentIsEmpty,
  generatedHeadingBoxShadowPaintIsVisible,
  headingEmptyPseudoFinitePixel,
  headingEmptyPseudoFlowFor,
  headingEmptyPseudoFlowNumberMatches,
  headingEmptyPseudoPaintColorIsVisible,
  headingEmptyPseudoTransformOrNull,
  headingEmptyPseudoUsedTop,
  materializeHeadingAfterEmptyPseudoFlows
} from './wechat-heading-pseudo-flow';

export function inlineTextMarkerEligibility(
  source: Element,
  sourceComputed: CSSStyleDeclaration,
  pseudoComputed: CSSStyleDeclaration,
  predicates?: WechatTreePredicateCache
): boolean {
  if ('LI' !== source.tagName || source.closest('.task-list, .task-list-item')) return false;
  const content = pseudoContent(pseudoComputed.getPropertyValue('content'));
  const sourceDisplay = sourceComputed.getPropertyValue('display').trim().toLowerCase();
  const pseudoDisplay = pseudoComputed.getPropertyValue('display').trim().toLowerCase();
  const pseudoPosition = pseudoComputed.getPropertyValue('position').trim().toLowerCase();
  const pseudoFloat = pseudoComputed.getPropertyValue('float').trim().toLowerCase();
  const sourcePosition = sourceComputed.getPropertyValue('position').trim().toLowerCase();
  const sourceFloat = sourceComputed.getPropertyValue('float').trim().toLowerCase();
  const sourceTransform = sourceComputed.getPropertyValue('transform').trim().toLowerCase();
  const pseudoTransform = pseudoComputed.getPropertyValue('transform').trim().toLowerCase();
  const hasCounter = ['counter-reset', 'counter-increment', 'counter-set'].some((property) => {
    const value = pseudoComputed.getPropertyValue(property).trim().toLowerCase();
    return Boolean(value && 'none' !== value);
  });
  const hasImageOrMask = (computed: CSSStyleDeclaration): boolean => {
    const background = computed.getPropertyValue('background').trim().toLowerCase();
    return Boolean(
      computed.getPropertyValue('background-image').trim().toLowerCase().replace('none', '') ||
        computed.getPropertyValue('mask').trim().toLowerCase().replace('none', '') ||
        computed.getPropertyValue('mask-image').trim().toLowerCase().replace('none', '') ||
        /(?:url\(|gradient\()/u.test(background)
    );
  };
  return Boolean(
    null !== content &&
      '' !== content &&
      !isHiddenPseudoPaint(pseudoComputed) &&
      'inline' === pseudoDisplay &&
      'static' === pseudoPosition &&
      'none' === pseudoFloat &&
      'list-item' === sourceDisplay &&
      'static' === sourcePosition &&
      'none' === sourceFloat &&
      'none' === sourceTransform &&
      'none' === pseudoTransform &&
      !(predicates ? predicates.supportsSpecialLayout(source) : supportsSpecialLayout(source)) &&
      !hasImageOrMask(pseudoComputed) &&
      !hasImageOrMask(sourceComputed) &&
      !hasCounter
  );
}

export function inlineTextMarkerFreshnessSignature(source: Element, runtime: BrowserWechatClipboardRuntime): string {
  if ('LI' !== source.tagName) return '';
  const pseudo = runtime.getComputedStyle(source, '::before');
  const sourceStyle = runtime.getComputedStyle(source);
  const properties = [
    'content',
    'display',
    'position',
    'float',
    'opacity',
    'visibility',
    'content-visibility',
    'transform',
    'background',
    'background-image',
    'mask',
    'mask-image',
    'counter-reset',
    'counter-increment',
    'counter-set'
  ];
  const signature = (computed: CSSStyleDeclaration): string =>
    properties.map((property) => `${property}=${computed.getPropertyValue(property)}`).join(';');
  return `marker=${signature(pseudo)}:source=${signature(sourceStyle)}`;
}

export function isHiddenCodeFramePseudo(
  source: Element,
  pseudo: '::before' | '::after',
  computed: CSSStyleDeclaration,
  content: string
): boolean {
  return 'PRE' === source.tagName && '::before' === pseudo && '' === content && isHiddenPseudoPaint(computed);
}

export function isCodeFramePseudo(
  source: Element,
  pseudo: '::before' | '::after',
  computed: CSSStyleDeclaration,
  content: string
): boolean {
  if (isHiddenCodeFramePseudo(source, pseudo, computed, content)) return false;
  return (
    'PRE' === source.tagName &&
    '::before' === pseudo &&
    '' === content &&
    'absolute' === computed.getPropertyValue('position').trim().toLowerCase()
  );
}

function hasVisiblePortableBackgroundPaint(
  source: Element,
  portableDeclarations: readonly string[],
  imageLayers: readonly ThemeImageLayer[]
): boolean {
  if (imageLayers.length > 0) return true;
  const paint = source.ownerDocument.createElement('span').style;
  let sawBackgroundImage = false;
  let declaredBackgroundImage = '';
  let sawBackgroundColor = false;
  let declaredBackgroundColor = '';
  let declaredBackground = '';
  portableDeclarations.forEach((declaration) => {
    const separator = declaration.indexOf(':');
    if (separator < 0) return;
    const property = declaration.slice(0, separator).trim().toLowerCase();
    if (!['background', 'background-image', 'background-color'].includes(property)) return;
    const value = declaration
      .slice(separator + 1)
      .replace(/\s*!important$/iu, '')
      .trim();
    if ('background' === property) {
      declaredBackground = value;
      sawBackgroundImage = false;
      declaredBackgroundImage = '';
      sawBackgroundColor = false;
      declaredBackgroundColor = '';
    } else if ('background-image' === property) {
      sawBackgroundImage = true;
      declaredBackgroundImage = value;
    } else if ('background-color' === property) {
      sawBackgroundColor = true;
      declaredBackgroundColor = value;
    }
    paint.setProperty(property, value);
  });
  const backgroundImage = (
    paint.getPropertyValue('background-image') || (sawBackgroundImage ? declaredBackgroundImage : declaredBackground)
  )
    .trim()
    .toLowerCase();
  const backgroundColor = (paint.getPropertyValue('background-color') || (sawBackgroundColor ? declaredBackgroundColor : ''))
    .trim()
    .toLowerCase();
  return (
    /(?:url\(|gradient\()/u.test(backgroundImage) ||
    WECHAT_GRADIENT_FUNCTION.test(backgroundImage) ||
    headingEmptyPseudoPaintColorIsVisible(backgroundColor)
  );
}

export function isVisiblePaintedThemeHeadingSuffix(
  source: Element,
  computed: CSSStyleDeclaration,
  portableDeclarations?: readonly string[],
  imageLayers?: readonly ThemeImageLayer[],
  predicates?: WechatTreePredicateCache
): boolean {
  const isPrefix = source.classList.contains('prefix');
  const isSuffix = source.classList.contains('suffix');
  if (
    'SPAN' !== source.tagName ||
    (!isPrefix && !isSuffix) ||
    source.classList.length !== 1 ||
    source.childNodes.length !== 0
  )
    return false;
  const heading = source.parentElement;
  if (
    !heading ||
    !['H1', 'H2', 'H3', 'H4'].includes(heading.tagName) ||
    (predicates ? predicates.supportsSpecialLayout(heading) : supportsSpecialLayout(heading))
  )
    return false;
  const directElements = Array.from(heading.children);
  if (
    directElements.length !== 3 ||
    directElements[isPrefix ? 0 : 2] !== source ||
    directElements.some(
      (element, index) =>
        'SPAN' !== element.tagName ||
        element.classList.length !== 1 ||
        element.classList.contains(0 === index ? 'prefix' : 1 === index ? 'content' : 'suffix') === false
    )
  )
    return false;
  if (Array.from(heading.childNodes).some((node) => node.nodeType === 3 && node.nodeValue?.trim())) {
    return false;
  }
  const display = computed.getPropertyValue('display').trim().toLowerCase();
  const visibility = computed.getPropertyValue('visibility').trim().toLowerCase();
  if ('none' === display || ['hidden', 'collapse'].includes(visibility)) return false;
  const opacity = Number.parseFloat(computed.getPropertyValue('opacity'));
  if (Number.isFinite(opacity) && opacity <= 0) return false;
  const rect = source.getBoundingClientRect();
  if (!Number.isFinite(rect.width) || !Number.isFinite(rect.height) || rect.width <= 0 || rect.height <= 0)
    return false;
  if (portableDeclarations) {
    return (
      hasVisiblePortableBackgroundPaint(source, portableDeclarations, imageLayers ?? []) ||
      generatedHeadingAfterBorderPaintIsVisible(computed, portableDeclarations) ||
      generatedHeadingBoxShadowPaintIsVisible(computed, portableDeclarations)
    );
  }
  const backgroundImage = computed.getPropertyValue('background-image').trim().toLowerCase();
  const backgroundColor = computed.getPropertyValue('background-color').trim().toLowerCase();
  const background = computed.getPropertyValue('background').trim().toLowerCase();
  return (
    (Boolean(backgroundImage) && 'none' !== backgroundImage) ||
    headingEmptyPseudoPaintColorIsVisible(backgroundColor) ||
    /(?:url\(|gradient\()/u.test(background) ||
    WECHAT_GRADIENT_FUNCTION.test(background) ||
    generatedHeadingAfterBorderPaintIsVisible(computed, []) ||
    cssBoxShadowPaintIsVisible(computed.getPropertyValue('box-shadow'), computed.getPropertyValue('color'))
  );
}

export function isGeneratedEmptyHeadingAfter(
  source: Element,
  pseudo: '::before' | '::after',
  computed: CSSStyleDeclaration,
  content: string,
  portableDeclarations: readonly string[],
  imageLayers: readonly ThemeImageLayer[],
  root: boolean,
  predicates?: WechatTreePredicateCache
): boolean {
  if (
    root ||
    ('::before' !== pseudo && '::after' !== pseudo) ||
    !['H1', 'H2', 'H3', 'H4'].includes(source.tagName) ||
    (predicates ? predicates.supportsSpecialLayout(source) : supportsSpecialLayout(source)) ||
    !generatedHeadingAfterContentIsEmpty(content)
  )
    return false;
  const display = computed.getPropertyValue('display').trim().toLowerCase();
  const position = computed.getPropertyValue('position').trim().toLowerCase();
  const visibility = computed.getPropertyValue('visibility').trim().toLowerCase();
  const opacity = Number.parseFloat(computed.getPropertyValue('opacity'));
  const width = finiteCssPixelValue(computed.getPropertyValue('width'));
  const height = finiteCssPixelValue(computed.getPropertyValue('height'));
  if (
    !['block', 'inline-block'].includes(display) ||
    !['static', 'relative'].includes(position) ||
    'visible' !== visibility ||
    (Number.isFinite(opacity) && opacity <= 0) ||
    null === width ||
    null === height ||
    width <= 0 ||
    height <= 0
  )
    return false;
  const hasPortableDeclaration = (property: string): boolean =>
    portableDeclarations.some((declaration) => declaration.startsWith(`${property}:`));
  if (!hasPortableDeclaration('width') || !hasPortableDeclaration('height')) return false;
  return (
    hasVisiblePortableBackgroundPaint(source, portableDeclarations, imageLayers) ||
    generatedHeadingAfterBorderPaintIsVisible(computed, portableDeclarations) ||
    generatedHeadingBoxShadowPaintIsVisible(computed, portableDeclarations)
  );
}

export async function styleDeclarations(
  source: Element,
  computed: CSSStyleDeclaration,
  pseudoElement = false,
  root = false,
  runtime: BrowserWechatClipboardRuntime,
  cache: BackgroundAssetCache,
  yieldToBrowser: SerializationYield | null = null,
  signal?: AbortSignal,
  dimensionSemantics?: WechatDimensionSemanticsContext | null,
  pseudoElementName?: '::before' | '::after',
  predicates?: WechatTreePredicateCache
): Promise<string[]> {
  const context = createStyleDeclarationContext(
    source,
    computed,
    pseudoElement,
    root,
    dimensionSemantics,
    pseudoElementName,
    predicates
  );
  const properties = portableStyleProperties(source, pseudoElement, root, {
    specialLayout: context.specialLayout,
    svg: context.svg,
    taskCheckbox: context.taskCheckbox
  });
  const declarations: string[] = [];
  throwIfBackgroundPreparationAborted(signal);
  for (const property of properties) {
    const value = context.style.getPropertyValue(property);
    const hasBackgroundUrl = ('background' === property || 'background-image' === property) && value.includes('url(');
    const materializedValue = hasBackgroundUrl
      ? await materializeBackgroundValue(property, value, runtime, cache, signal)
      : value;
    if (hasBackgroundUrl) {
      throwIfBackgroundPreparationAborted(signal);
    }
    appendPortableStyleDeclaration(context, property, value, materializedValue, declarations);
    if (hasBackgroundUrl && yieldToBrowser?.shouldYield()) {
      await yieldToBrowser();
      throwIfBackgroundPreparationAborted(signal);
    }
  }
  throwIfBackgroundPreparationAborted(signal);
  if (yieldToBrowser?.shouldYield()) {
    await yieldToBrowser();
    throwIfBackgroundPreparationAborted(signal);
  }
  return declarations;
}

export function styleDeclarationsSynchronously(
  source: Element,
  computed: CSSStyleDeclaration,
  pseudoElement: boolean,
  root: boolean,
  runtime: BrowserWechatClipboardRuntime,
  dimensionSemantics?: WechatDimensionSemanticsContext | null,
  pseudoElementName?: '::before' | '::after',
  predicates?: WechatTreePredicateCache
): string[] | null {
  const context = createStyleDeclarationContext(
    source,
    computed,
    pseudoElement,
    root,
    dimensionSemantics,
    pseudoElementName,
    predicates
  );
  const properties = portableStyleProperties(source, pseudoElement, root, {
    specialLayout: context.specialLayout,
    svg: context.svg,
    taskCheckbox: context.taskCheckbox
  });
  const declarations: string[] = [];
  for (const property of properties) {
    const value = context.style.getPropertyValue(property);
    const materializedValue = materializeBackgroundValueSynchronously(property, value, runtime);
    if (null === materializedValue) return null;
    appendPortableStyleDeclaration(context, property, value, materializedValue, declarations);
  }
  return declarations;
}

type PseudoCandidate = Readonly<{
  computed: CSSStyleDeclaration;
  hiddenSvgPaint: boolean;
  rawContent: string;
  skip: boolean;
  svgContent: SVGSVGElement | null;
  textContent: string;
}>;

export function readPseudoCandidate(
  source: Element,
  clone: Element,
  pseudo: '::before' | '::after',
  getComputedStyle: BrowserWechatClipboardRuntime['getComputedStyle'],
  root: boolean,
  dimensionSemantics?: WechatDimensionSemanticsContext | null
): PseudoCandidate {
  const computed = root
    ? rootExportComputedStyle(source, getComputedStyle(source, pseudo), dimensionSemantics, pseudo)
    : getComputedStyle(source, pseudo);
  const rawContent = computed.getPropertyValue('content');
  const content = pseudoContent(rawContent);
  const taskSvgPseudo = isTaskSvgPseudoContent(source, rawContent);
  const svgContent = null === content && taskSvgPseudo ? pseudoSvgContent(rawContent, clone.ownerDocument) : null;
  if (taskSvgPseudo && !svgContent && !isHiddenPseudoPaint(computed)) {
    throw new Error('wechat-task-checkbox-svg-pseudo-invalid');
  }
  if (null === content && !svgContent) {
    return { computed, hiddenSvgPaint: false, rawContent, skip: true, svgContent: null, textContent: '' };
  }
  return {
    computed,
    hiddenSvgPaint: Boolean(svgContent && isHiddenPseudoPaint(computed)),
    rawContent,
    skip: false,
    svgContent,
    textContent: content ?? ''
  };
}

const ZERO_AREA_TRANSFORM_EPSILON = 1e-9;

const STRICT_CSS_NUMBER_TOKEN = /^[+-]?(?:\d+(?:\.\d+)?|\.\d+)(?:[eE][+-]?\d+)?$/u;

const PLANAR_TRANSFORM_FUNCTIONS = new Set([
  'matrix',
  'translate',
  'translatex',
  'translatey',
  'translatez',
  'translate3d',
  'scale',
  'scalex',
  'scaley',
  'scalez',
  'scale3d',
  'rotate',
  'rotatez',
  'skew',
  'skewx',
  'skewy'
]);

function strictTransformNumber(token: string): number | null {
  const trimmed = token.trim();
  if (!STRICT_CSS_NUMBER_TOKEN.test(trimmed)) return null;
  const parsed = Number(trimmed);
  return Number.isFinite(parsed) ? parsed : null;
}

function strictScaleFactor(token: string): number | null {
  const trimmed = token.trim();
  if (!trimmed) return null;
  if (trimmed.endsWith('%')) {
    const numeric = strictTransformNumber(trimmed.slice(0, -1));
    return null === numeric ? null : numeric / 100;
  }
  return strictTransformNumber(trimmed);
}

function parseTransformFunctionList(value: string): Array<Readonly<{ args: string; name: string }>> | null {
  const functions: Array<Readonly<{ args: string; name: string }>> = [];
  let index = 0;
  const length = value.length;
  while (index < length) {
    while (index < length && /\s/u.test(value[index] ?? '')) index += 1;
    if (index >= length) break;
    const nameStart = index;
    while (index < length && /[a-z0-9-]/u.test(value[index] ?? '')) index += 1;
    const name = value.slice(nameStart, index);
    if (!name || '(' !== value[index]) return null;
    index += 1;
    const argsStart = index;
    let depth = 1;
    while (index < length && depth > 0) {
      const ch = value[index];
      if ('(' === ch) depth += 1;
      else if (')' === ch) depth -= 1;
      index += 1;
    }
    if (0 !== depth) return null;
    const args = value.slice(argsStart, index - 1).trim();
    if (!args) return null;
    functions.push({ args, name });
  }
  return functions.length > 0 ? functions : null;
}

function matrix3dCollapsesPlanarArea(args: string): boolean {
  const parsed = args.split(',').map(strictTransformNumber);
  if (16 !== parsed.length) return false;
  const matrix: number[] = [];
  for (const entry of parsed) {
    if (null === entry) return false;
    matrix.push(entry);
  }
  const [m11, m12, m13, m14, m21, m22, m23, m24, , , , , , , , m44] = matrix;
  if (
    undefined === m11 ||
    undefined === m12 ||
    undefined === m13 ||
    undefined === m14 ||
    undefined === m21 ||
    undefined === m22 ||
    undefined === m23 ||
    undefined === m24 ||
    undefined === m44
  ) {
    return false;
  }
  if (
    Math.hypot(m11, m12, m13, m14) <= ZERO_AREA_TRANSFORM_EPSILON ||
    Math.hypot(m21, m22, m23, m24) <= ZERO_AREA_TRANSFORM_EPSILON
  ) {
    return true;
  }
  if (
    Math.abs(m14) <= ZERO_AREA_TRANSFORM_EPSILON &&
    Math.abs(m24) <= ZERO_AREA_TRANSFORM_EPSILON &&
    Math.abs(m44) > ZERO_AREA_TRANSFORM_EPSILON
  ) {
    return Math.abs(m11 * m22 - m12 * m21) / (m44 * m44) <= ZERO_AREA_TRANSFORM_EPSILON;
  }
  return false;
}

/**
 * Reports whether a computed CSS `transform` collapses a 2D box's painted area
 * to zero (singular 2D matrix, zero-X/Y `matrix3d` projection, or an explicit
 * zero-scale function in a planar CSSOM/JSDOM transform list).
 */
export function pseudoTransformCollapsesArea(transformValue: string): boolean {
  const normalized = transformValue.trim().toLowerCase();
  if (!normalized || 'none' === normalized) return false;
  const functions = parseTransformFunctionList(normalized);
  if (!functions) return false;
  const soleFunction = 1 === functions.length ? functions[0] : undefined;
  if (soleFunction && 'matrix3d' === soleFunction.name) {
    return matrix3dCollapsesPlanarArea(soleFunction.args);
  }
  let collapsesArea = false;
  for (const fn of functions) {
    if (!PLANAR_TRANSFORM_FUNCTIONS.has(fn.name)) return false;
    if ('matrix' === fn.name) {
      const parsed = fn.args.split(',').map(strictTransformNumber);
      if (6 !== parsed.length || parsed.some((entry) => null === entry)) return false;
      const [a, b, c, d] = parsed;
      if (null === a || null === b || null === c || null === d || undefined === a || undefined === b || undefined === c || undefined === d) {
        return false;
      }
      if (Math.abs(a * d - b * c) <= ZERO_AREA_TRANSFORM_EPSILON) {
        collapsesArea = true;
      }
    } else if ('scale' === fn.name) {
      const parsed = fn.args.split(',').map(strictScaleFactor);
      if ((1 !== parsed.length && 2 !== parsed.length) || parsed.some((entry) => null === entry)) {
        return false;
      }
      const sx = parsed[0];
      const sy = 2 === parsed.length ? parsed[1] : sx;
      if (null === sx || undefined === sx || null === sy || undefined === sy) return false;
      if (Math.abs(sx) <= ZERO_AREA_TRANSFORM_EPSILON || Math.abs(sy) <= ZERO_AREA_TRANSFORM_EPSILON) {
        collapsesArea = true;
      }
    } else if ('scalex' === fn.name || 'scaley' === fn.name) {
      if (fn.args.includes(',')) return false;
      const factor = strictScaleFactor(fn.args);
      if (null === factor) return false;
      if (Math.abs(factor) <= ZERO_AREA_TRANSFORM_EPSILON) {
        collapsesArea = true;
      }
    } else if ('scale3d' === fn.name) {
      const parsed = fn.args.split(',').map(strictScaleFactor);
      if (3 !== parsed.length || parsed.some((entry) => null === entry)) return false;
      const sx = parsed[0];
      const sy = parsed[1];
      if (null === sx || undefined === sx || null === sy || undefined === sy) return false;
      if (Math.abs(sx) <= ZERO_AREA_TRANSFORM_EPSILON || Math.abs(sy) <= ZERO_AREA_TRANSFORM_EPSILON) {
        collapsesArea = true;
      }
    } else if ('scalez' === fn.name) {
      if (fn.args.includes(',')) return false;
      if (null === strictScaleFactor(fn.args)) return false;
    }
  }
  return collapsesArea;
}

/**
 * Out-of-flow (`position: absolute` or `fixed`) empty/whitespace-only pseudos
 * whose transform collapses their painted area to zero occupy zero layout
 * space and paint zero visible pixels in Preview, but become phantom
 * normal-flow blocks when WeChat strips positioning at Save+Refresh.
 */
export function isZeroAreaOutOfFlowEmptyPseudo(
  computed: CSSStyleDeclaration,
  textContent: string,
  hasSvgContent = false
): boolean {
  if (hasSvgContent || '' !== textContent.trim()) return false;
  const position = computed.getPropertyValue('position').trim().toLowerCase();
  if ('absolute' !== position && 'fixed' !== position) return false;
  return pseudoTransformCollapsesArea(computed.getPropertyValue('transform'));
}

export function pseudoCandidateIsPaintable(
  source: Element,
  pseudo: '::before' | '::after',
  computed: CSSStyleDeclaration,
  textContent: string,
  hasSvgContent = false
): boolean {
  if ('' !== textContent && isHiddenPseudoPaint(computed)) return false;
  if (isZeroAreaOutOfFlowEmptyPseudo(computed, textContent, hasSvgContent)) return false;
  return !isHiddenCodeFramePseudo(source, pseudo, computed, textContent);
}

export function registerPseudoPaintExpectation(
  source: Element,
  clone: Element,
  pseudo: '::before' | '::after',
  computed: CSSStyleDeclaration,
  svgContent: SVGSVGElement | null,
  textContent: string
): void {
  if (!isTaskListCheckbox(source)) return;
  const svgPaintSignature = svgContent ? taskCheckboxSvgPaintSignature(svgContent) : null;
  if (svgContent && !svgPaintSignature) {
    throw new Error('wechat-task-checkbox-svg-paint-unavailable');
  }
  taskCheckboxStaticPaintExpectationFor(clone).pseudos.set(pseudo, {
    kind: svgContent ? 'svg' : 'text',
    properties: taskCheckboxStaticPaintProperties(computed),
    requiresText: !svgContent && '' !== textContent,
    svgPaintSignature
  });
}

export function createPseudoMarker(
  source: Element,
  clone: Element,
  pseudo: '::before' | '::after',
  computed: CSSStyleDeclaration,
  getComputedStyle: BrowserWechatClipboardRuntime['getComputedStyle'],
  root: boolean,
  textContent: string,
  svgContent: SVGSVGElement | null,
  declarations: string[],
  headingFlowCollector?: HeadingEmptyPseudoFlowCollector,
  predicates?: WechatTreePredicateCache
): Element | null {
  if (!textContent && !declarations.length && !svgContent) return null;
  const imageLayers = dataImageLayersFromDeclarations(declarations);
  const preserveRepeatingBackground = hasRepeatingBackground(computed);
  const appendedImageLayers = preserveRepeatingBackground ? [] : imageLayers;
  const portableDeclarations = removeDataImageBackgroundDeclarations(declarations, preserveRepeatingBackground);
  const taskPaintOnlyPseudo = isTaskListCheckbox(source) && !textContent && !appendedImageLayers.length && !svgContent;
  const headingEmptyPseudoFlow =
    headingEmptyPseudoFlowFor(source, pseudo, computed, textContent, getComputedStyle, root) ??
    headingAfterEmptyPseudoFlowFor(source, pseudo, computed, textContent, getComputedStyle, portableDeclarations, root);
  if (!textContent && !taskPaintOnlyPseudo && 'after' !== headingEmptyPseudoFlow?.kind) {
    portableDeclarations.push('font-size:0');
  }
  const generatedEmptyHeadingSuffix = isGeneratedEmptyHeadingAfter(
    source,
    pseudo,
    computed,
    textContent,
    portableDeclarations,
    imageLayers,
    root,
    predicates
  );
  const marker = clone.ownerDocument.createElement('span');
  marker.setAttribute('aria-hidden', 'true');
  GENERATED_PSEUDO_CLONE_OWNERS.set(marker, { owner: clone, pseudo });
  if (isTaskListCheckbox(source)) {
    TASK_LIST_CHECKBOX_PSEUDO_CLONES.set(marker, pseudo);
  }
  // WeChat drops completely empty decoration spans during paste. A layout-time
  // whitespace marker keeps CSS-only decorations measurable and present.
  // finalizeMarkup replaces that text inside task paint-only markers with an
  // in-span U+2060 after static-flow geometry is captured; other empty
  // decorations keep their own transport policy without changing that allocation.
  marker.textContent = textContent || (appendedImageLayers.length || svgContent ? '' : ' ');
  if (portableDeclarations.length) marker.setAttribute('style', portableDeclarations.join(';'));
  let outputMarker: Element = marker;
  if (headingEmptyPseudoFlow) {
    if ('before' === headingEmptyPseudoFlow.kind) applyHeadingEmptyPseudoFlow(clone, marker, headingEmptyPseudoFlow);
    else outputMarker = applyHeadingAfterEmptyPseudoFlow(clone, marker, headingEmptyPseudoFlow);
    HEADING_EMPTY_PSEUDO_FLOW_CLONES.add(marker);
    const expectation: HeadingEmptyPseudoFlowExpectation = {
      cloneHeading: clone,
      flow: headingEmptyPseudoFlow,
      marker: outputMarker,
      paint: marker,
      source
    };
    HEADING_EMPTY_PSEUDO_FLOW_EXPECTATIONS.set(outputMarker, expectation);
    headingFlowCollector?.expectations.push(expectation);
  }
  if (svgContent) {
    // CSS `content:url(...)` paints at the top of the source pseudo box. The
    // portable SVG is nested inside an inline marker span; pin that span to
    // the same line-box edge so the check mark does not drift onto the
    // baseline when WeChat lays out the copied tree.
    if (isTaskListCheckbox(source)) appendDeclarations(marker, ['vertical-align:top'], true);
    appendDeclarations(svgContent, ['display:block', 'width:100%', 'height:100%'], true);
    marker.appendChild(svgContent);
  }
  if ('::before' === pseudo && inlineTextMarkerEligibility(source, getComputedStyle(source), computed, predicates)) {
    INLINE_TEXT_MARKER_CLONES.add(marker);
  }
  if (isCodeFramePseudo(source, pseudo, computed, textContent)) {
    CODE_FRAME_PSEUDO_CLONES.add(marker);
  }
  if (generatedEmptyHeadingSuffix || headingEmptyPseudoFlow) {
    GENERATED_EMPTY_HEADING_SUFFIX_CLONES.add(marker);
  }
  appendThemeImages(marker, appendedImageLayers, computed, !textContent);
  return outputMarker;
}

export function insertPseudoMarker(clone: Element, marker: Element, pseudo: '::before' | '::after'): void {
  if ('::before' === pseudo) clone.insertBefore(marker, clone.firstChild);
  else clone.appendChild(marker);
}

function quoteFlowSnapshotIfEligible(
  source: Element,
  clone: Element,
  pseudo: '::before' | '::after',
  computed: CSSStyleDeclaration,
  getComputedStyle: BrowserWechatClipboardRuntime['getComputedStyle'],
  dimensionSemantics: WechatDimensionSemanticsContext | null | undefined,
  textContent: string
): QuotePseudoFlowPlanningSnapshot | null {
  if (
    '::before' !== pseudo ||
    !['BLOCKQUOTE', 'SECTION'].includes(source.tagName) ||
    !textContent ||
    'block' !== computed.getPropertyValue('display').trim().toLowerCase() ||
    'absolute' !== computed.getPropertyValue('position').trim().toLowerCase()
  ) {
    return null;
  }
  return captureQuotePseudoFlowSnapshot({
    clone,
    dimensionSemantics: dimensionSemantics ?? null,
    getComputedStyle,
    pseudo,
    pseudoComputed: computed,
    source
  });
}

function applyQuoteFlowIfEligible(
  clone: Element,
  marker: Element,
  snapshot: QuotePseudoFlowPlanningSnapshot | null,
  collector: QuotePseudoFlowCollector | undefined
): void {
  if (!snapshot || !(marker instanceof HTMLElement)) return;
  applyQuotePseudoFlow(clone, marker, snapshot.plan(marker), collector);
}

export async function addPseudoElement(
  source: Element,
  clone: Element,
  pseudo: '::before' | '::after',
  getComputedStyle: BrowserWechatClipboardRuntime['getComputedStyle'],
  root = false,
  runtime: BrowserWechatClipboardRuntime,
  cache: BackgroundAssetCache,
  yieldToBrowser: SerializationYield | null = null,
  signal?: AbortSignal,
  dimensionSemantics?: WechatDimensionSemanticsContext | null,
  headingFlowCollector?: HeadingEmptyPseudoFlowCollector,
  quoteFlowCollector?: QuotePseudoFlowCollector,
  predicates?: WechatTreePredicateCache
): Promise<void> {
  throwIfBackgroundPreparationAborted(signal);
  // SVG-namespace elements cannot generate CSS ::before / ::after boxes.
  if (SVG_NAMESPACE === source.namespaceURI) return;
  const candidate = readPseudoCandidate(source, clone, pseudo, getComputedStyle, root, dimensionSemantics);
  if (candidate.skip || candidate.hiddenSvgPaint) return;
  const { computed, rawContent, svgContent, textContent } = candidate;
  if (!pseudoCandidateIsPaintable(source, pseudo, computed, textContent, Boolean(svgContent))) return;
  const quoteSnapshot = quoteFlowSnapshotIfEligible(
    source,
    clone,
    pseudo,
    computed,
    getComputedStyle,
    dimensionSemantics,
    textContent
  );
  if (svgContent) await validateTaskCheckboxSvgPaint(source, rawContent, svgContent, signal);
  registerPseudoPaintExpectation(source, clone, pseudo, computed, svgContent, textContent);
  const declarations = await styleDeclarations(
    source,
    computed,
    true,
    root,
    runtime,
    cache,
    yieldToBrowser,
    signal,
    dimensionSemantics,
    pseudo,
    predicates
  );
  throwIfBackgroundPreparationAborted(signal);
  const marker = createPseudoMarker(
    source,
    clone,
    pseudo,
    computed,
    getComputedStyle,
    root,
    textContent,
    svgContent,
    declarations,
    headingFlowCollector,
    predicates
  );
  if (!marker) return;
  throwIfBackgroundPreparationAborted(signal);
  insertPseudoMarker(clone, marker, pseudo);
  applyQuoteFlowIfEligible(clone, marker, quoteSnapshot, quoteFlowCollector);
}

export function addPseudoElementSynchronously(
  source: Element,
  clone: Element,
  pseudo: '::before' | '::after',
  getComputedStyle: BrowserWechatClipboardRuntime['getComputedStyle'],
  root: boolean,
  runtime: BrowserWechatClipboardRuntime,
  dimensionSemantics?: WechatDimensionSemanticsContext | null,
  headingFlowCollector?: HeadingEmptyPseudoFlowCollector,
  quoteFlowCollector?: QuotePseudoFlowCollector,
  predicates?: WechatTreePredicateCache
): boolean {
  if (SVG_NAMESPACE === source.namespaceURI) return true;
  const candidate = readPseudoCandidate(source, clone, pseudo, getComputedStyle, root, dimensionSemantics);
  if (candidate.skip || candidate.hiddenSvgPaint) return true;
  const { computed, rawContent, svgContent, textContent } = candidate;
  if (!pseudoCandidateIsPaintable(source, pseudo, computed, textContent, Boolean(svgContent))) return true;
  const quoteSnapshot = quoteFlowSnapshotIfEligible(
    source,
    clone,
    pseudo,
    computed,
    getComputedStyle,
    dimensionSemantics,
    textContent
  );
  if (svgContent && TASK_LIST_CHECKBOX_SVG_PAINT.get(source) !== rawContent) {
    throw new Error('wechat-task-checkbox-svg-paint-unavailable');
  }
  registerPseudoPaintExpectation(source, clone, pseudo, computed, svgContent, textContent);
  const declarations = styleDeclarationsSynchronously(
    source,
    computed,
    true,
    root,
    runtime,
    dimensionSemantics,
    pseudo,
    predicates
  );
  if (null === declarations) return false;
  const marker = createPseudoMarker(
    source,
    clone,
    pseudo,
    computed,
    getComputedStyle,
    root,
    textContent,
    svgContent,
    declarations,
    headingFlowCollector,
    predicates
  );
  if (!marker) return true;
  insertPseudoMarker(clone, marker, pseudo);
  applyQuoteFlowIfEligible(clone, marker, quoteSnapshot, quoteFlowCollector);
  return true;
}
