import {
  THEME_IMAGE_BACKDROP_CARRIERS,
  THEME_IMAGE_CLONE_OWNERS,
  THEME_IMAGE_CLONES
} from './wechat-clone-metadata';
import {
  type CssDeclaration,
  formatCssDeclaration,
  splitCssDeclarations,
  splitCssWhitespace
} from './wechat-css-list';
import { finiteCssPixelValue } from './wechat-preview-measurement';
import { replaceDeclarations } from './wechat-style-declarations';

export type BackgroundImageSize = Readonly<{ fit: 'contain' | 'cover' | null; height: string | null; width: string | null }>;
export type BackgroundImagePosition = Readonly<{ x: string; xOffset: string | null; y: string; yOffset: string | null }>;
export type PositionedBackdropLayer = Readonly<{
  backgroundSize: BackgroundImageSize;
  image: HTMLImageElement;
  layerIndex: number;
  position: BackgroundImagePosition;
}>;

const NORMAL_FLOW_THEME_IMAGE_HOST_DISPLAYS = new Set([
  'block', 'flow-root', 'list-item', 'inline-block', 'flex', 'inline-flex', 'grid', 'inline-grid', 'table-cell', 'table-caption'
]);
const BLOCK_FILL_BACKDROP_HOST_DISPLAYS = new Set(['block', 'flow-root', 'list-item', 'flex', 'grid']);
const ZERO_CSS_LENGTH = /^-?0(?:\.0+)?(?:px|em|rem|%|vw|vh)?$/i;
export const BACKGROUND_POSITION_PERCENTAGE = /^-?(?:0|(?:\d+(?:\.\d*)?|\.\d+))%$/;

const FLEX_CONTAINER_STYLE_PROPERTIES = new Set([
  'flex-direction', 'flex-wrap', 'flex-flow', 'justify-content', 'align-items', 'align-content', 'gap', 'column-gap', 'row-gap'
]);
const FLOW_OVERLAY_WRAPPER_HOSTS = new Set([
  'DIV', 'SECTION', 'ARTICLE', 'ASIDE', 'MAIN', 'HEADER', 'FOOTER', 'NAV', 'BLOCKQUOTE', 'LI', 'TD', 'TH', 'DD', 'FIGURE', 'FIGCAPTION'
]);

/**
 * Only block-level and atomic inline-level containers can host a normal-flow
 * `display:flow-root` backdrop carrier or `display:block` materialized image
 * without splitting a surrounding inline line box.
 */
export function supportsNormalFlowThemeBackgroundHost(computed: CSSStyleDeclaration): boolean {
  return NORMAL_FLOW_THEME_IMAGE_HOST_DISPLAYS.has(computed.getPropertyValue('display').trim().toLowerCase());
}

export function backgroundPositionAxis(value: string, axis: 'x' | 'y'): 'center' | 'start' | 'end' | string {
  const normalized = value.trim().toLowerCase();
  if ('center' === normalized || /^50(?:\.0+)?%$/.test(normalized)) return 'center';
  if (('x' === axis && 'left' === normalized) || ('y' === axis && 'top' === normalized) || /^0(?:\.0+)?%$/.test(normalized)) {
    return 'start';
  }
  if (('x' === axis && 'right' === normalized) || ('y' === axis && 'bottom' === normalized) || /^100(?:\.0+)?%$/.test(normalized)) {
    return 'end';
  }
  return value;
}

export function isBackgroundPositionPercentage(value: string): boolean {
  return BACKGROUND_POSITION_PERCENTAGE.test(value.trim());
}

export function negateBackgroundPositionPercentage(value: string): string {
  const normalized = value.trim();
  return normalized.startsWith('-') ? normalized.slice(1) : `-${normalized}`;
}

function nonNegativeCssPercentageValue(value: string): number | null {
  const trimmed = value.trim();
  if (trimmed.startsWith('-') || !BACKGROUND_POSITION_PERCENTAGE.test(trimmed)) return null;
  const parsed = Number.parseFloat(trimmed.slice(0, -1));
  return Number.isFinite(parsed) && parsed >= 0 ? parsed : null;
}

function formatOverlayLength(value: number, unit: 'px' | '%'): string {
  const rounded = Math.round(value * 10_000) / 10_000;
  return `${Object.is(rounded, -0) ? 0 : rounded}${unit}`;
}

function negateCssLength(value: string): string {
  const trimmed = value.trim();
  if (!trimmed || ZERO_CSS_LENGTH.test(trimmed)) return '0px';
  return trimmed.startsWith('-') ? trimmed.slice(1) : `-${trimmed}`;
}

function cascadeOrderedDeclarations(clone: Element): CssDeclaration[] {
  const declarations = splitCssDeclarations(clone.getAttribute('style') ?? '');
  return [...declarations.filter((d) => !d.important), ...declarations.filter((d) => d.important)];
}

function effectiveInlineDeclarationValue(clone: Element, property: string): string | null {
  let effective: string | null = null;
  for (const declaration of cascadeOrderedDeclarations(clone)) {
    if (declaration.property === property) effective = declaration.value.trim();
  }
  return effective;
}

type HostPaddingSpec = Readonly<{ kind: 'px' | 'percent'; value: number }>;

function resolveHostPaddingSpec(
  clone: Element,
  computed: CSSStyleDeclaration,
  property: 'padding-top' | 'padding-right' | 'padding-left',
  allowPercent = true
): HostPaddingSpec {
  const inlineValue = effectiveInlineDeclarationValue(clone, property);
  if (null !== inlineValue) {
    if (ZERO_CSS_LENGTH.test(inlineValue)) return { kind: 'px', value: 0 };
    if (allowPercent) {
      const inlinePercent = nonNegativeCssPercentageValue(inlineValue);
      if (null !== inlinePercent) return { kind: 'percent', value: inlinePercent };
    }
    const inlinePx = finiteCssPixelValue(inlineValue);
    if (null !== inlinePx) return { kind: 'px', value: Math.max(0, inlinePx) };
  }
  return { kind: 'px', value: Math.max(0, finiteCssPixelValue(computed.getPropertyValue(property)) ?? 0) };
}

function horizontalShorthandSides(value: string): Readonly<{ left: string; right: string }> | null {
  const tokens = splitCssWhitespace(value.trim());
  if (1 === tokens.length) return { left: tokens[0] as string, right: tokens[0] as string };
  if (2 === tokens.length || 3 === tokens.length) return { left: tokens[1] as string, right: tokens[1] as string };
  if (4 === tokens.length) return { left: tokens[3] as string, right: tokens[1] as string };
  return null;
}

function isZeroOrEmptyCssLength(value: string): boolean {
  const trimmed = value.trim();
  return !trimmed || ZERO_CSS_LENGTH.test(trimmed);
}

function hasZeroHorizontalMargin(clone: Element, computed: CSSStyleDeclaration): boolean {
  let inlineLeft: string | null = null;
  let inlineRight: string | null = null;
  for (const { property, value } of cascadeOrderedDeclarations(clone)) {
    if ('margin' === property) {
      const sides = horizontalShorthandSides(value);
      if (!sides) return false;
      inlineLeft = sides.left;
      inlineRight = sides.right;
    } else if ('margin-left' === property) {
      inlineLeft = value.trim();
    } else if ('margin-right' === property) {
      inlineRight = value.trim();
    } else if ('margin-inline' === property || 'margin-inline-start' === property || 'margin-inline-end' === property) {
      const tokens = splitCssWhitespace(value.trim());
      if (!tokens.length || tokens.length > 2 || tokens.some((token) => !ZERO_CSS_LENGTH.test(token))) return false;
    }
  }
  if (null !== inlineLeft && !ZERO_CSS_LENGTH.test(inlineLeft)) return false;
  if (null !== inlineRight && !ZERO_CSS_LENGTH.test(inlineRight)) return false;
  const computedLeft = computed.getPropertyValue('margin-left').trim();
  const computedRight = computed.getPropertyValue('margin-right').trim();
  if (!isZeroOrEmptyCssLength(computedLeft) || !isZeroOrEmptyCssLength(computedRight)) return false;
  if (!computedLeft && !computedRight) {
    const computedMargin = computed.getPropertyValue('margin').trim();
    const sides = computedMargin ? horizontalShorthandSides(computedMargin) : null;
    if (computedMargin && (!sides || !ZERO_CSS_LENGTH.test(sides.left) || !ZERO_CSS_LENGTH.test(sides.right))) return false;
  }
  return true;
}

function isBorderSideShorthandZero(value: string): boolean {
  const tokens = splitCssWhitespace(value.trim().toLowerCase());
  return !tokens.length || tokens.includes('none') || tokens.includes('hidden') || tokens.some((t) => ZERO_CSS_LENGTH.test(t));
}

function hasZeroHorizontalBorder(clone: Element, computed: CSSStyleDeclaration): boolean {
  type SideState = { style: string | null; widthZero: boolean };
  const sides: Record<'left' | 'right', SideState> = {
    left: { style: null, widthZero: true },
    right: { style: null, widthZero: true }
  };
  const applyShorthand = (side: SideState, lower: string): void => {
    const tokens = splitCssWhitespace(lower);
    const hidden = tokens.includes('none') || tokens.includes('hidden');
    side.style = hidden ? 'none' : tokens.length ? 'active' : null;
    side.widthZero = hidden || tokens.some((token) => ZERO_CSS_LENGTH.test(token));
  };
  for (const { property, value } of cascadeOrderedDeclarations(clone)) {
    const lower = value.trim().toLowerCase();
    if ('border' === property) {
      applyShorthand(sides.left, lower);
      applyShorthand(sides.right, lower);
    } else if ('border-left' === property || 'border-right' === property) {
      applyShorthand('border-left' === property ? sides.left : sides.right, lower);
    } else if ('border-width' === property || 'border-style' === property) {
      const parsed = horizontalShorthandSides(lower);
      if (!parsed) return false;
      if ('border-width' === property) {
        sides.left.widthZero = ZERO_CSS_LENGTH.test(parsed.left);
        sides.right.widthZero = ZERO_CSS_LENGTH.test(parsed.right);
      } else {
        sides.left.style = parsed.left;
        sides.right.style = parsed.right;
      }
    } else if ('border-left-width' === property || 'border-right-width' === property) {
      sides['border-left-width' === property ? 'left' : 'right'].widthZero = ZERO_CSS_LENGTH.test(lower);
    } else if ('border-left-style' === property || 'border-right-style' === property) {
      sides['border-left-style' === property ? 'left' : 'right'].style = lower;
    } else if ('border-inline' === property || 'border-inline-start' === property || 'border-inline-end' === property) {
      if (!isBorderSideShorthandZero(lower)) return false;
    } else if (
      'border-inline-width' === property ||
      'border-inline-start-width' === property ||
      'border-inline-end-width' === property
    ) {
      const tokens = splitCssWhitespace(lower);
      if (!tokens.length || tokens.some((token) => !ZERO_CSS_LENGTH.test(token))) return false;
    }
  }
  const sideZero = (side: SideState): boolean => side.widthZero || 'none' === side.style || 'hidden' === side.style;
  if (!sideZero(sides.left) || !sideZero(sides.right)) return false;

  for (const side of ['left', 'right'] as const) {
    const computedStyle = computed.getPropertyValue(`border-${side}-style`).trim().toLowerCase();
    if ('none' === computedStyle || 'hidden' === computedStyle) continue;
    const computedWidth = computed.getPropertyValue(`border-${side}-width`).trim();
    if (computedWidth) {
      if (!ZERO_CSS_LENGTH.test(computedWidth)) return false;
      continue;
    }
    const shorthand = computed.getPropertyValue(`border-${side}`).trim() || computed.getPropertyValue('border').trim();
    if (shorthand && !isBorderSideShorthandZero(shorthand)) return false;
  }
  return true;
}

const FULL_PERCENTAGE_LENGTH = /^100(?:\.0+)?%$/;

function hasUnclampedHorizontalWidth(
  clone: Element,
  computed: CSSStyleDeclaration,
  targetWidthPct: number
): boolean {
  const minWidth = (effectiveInlineDeclarationValue(clone, 'min-width') ?? computed.getPropertyValue('min-width'))
    .trim()
    .toLowerCase();
  if (minWidth && 'auto' !== minWidth && !ZERO_CSS_LENGTH.test(minWidth)) return false;

  const maxWidth = (effectiveInlineDeclarationValue(clone, 'max-width') ?? computed.getPropertyValue('max-width'))
    .trim()
    .toLowerCase();
  if (!maxWidth || 'none' === maxWidth) return true;
  if (FULL_PERCENTAGE_LENGTH.test(maxWidth)) return targetWidthPct <= 100;
  return false;
}

function resolveExactPercentageContentFraction(
  clone: Element,
  computed: CSSStyleDeclaration,
  left: HostPaddingSpec,
  right: HostPaddingSpec
): number | null {
  // Reject mixed non-zero fixed px + percentage padding so content-box scaling
  // never introduces a fixed-width alignment drift at the original column width.
  if (('px' === left.kind && left.value > 0) || ('px' === right.kind && right.value > 0)) return null;
  const leftPct = 'percent' === left.kind ? left.value : 0;
  const rightPct = 'percent' === right.kind ? right.value : 0;
  if (leftPct <= 0 && rightPct <= 0) return null;

  if (!BLOCK_FILL_BACKDROP_HOST_DISPLAYS.has(computed.getPropertyValue('display').trim().toLowerCase())) return null;

  const inlineWidth = effectiveInlineDeclarationValue(clone, 'width');
  const widthLower = inlineWidth?.toLowerCase() ?? '';
  const isAutoWidth = !widthLower || 'auto' === widthLower;
  const explicitWidthPct = !isAutoWidth && inlineWidth ? nonNegativeCssPercentageValue(inlineWidth) : null;
  if (!isAutoWidth && (null === explicitWidthPct || explicitWidthPct <= 0)) return null;

  if (isAutoWidth) {
    const floatValue = computed.getPropertyValue('float').trim().toLowerCase();
    const positionValue = computed.getPropertyValue('position').trim().toLowerCase();
    if ((floatValue && 'none' !== floatValue) || 'absolute' === positionValue) return null;
    if (!hasZeroHorizontalMargin(clone, computed)) return null;
  }
  if (!hasUnclampedHorizontalWidth(clone, computed, explicitWidthPct ?? 100)) return null;
  if (!hasZeroHorizontalBorder(clone, computed)) return null;

  const boxSizing = (effectiveInlineDeclarationValue(clone, 'box-sizing') ?? computed.getPropertyValue('box-sizing'))
    .trim()
    .toLowerCase();
  const baseFraction = (explicitWidthPct ?? 100) / 100;
  const fraction =
    'content-box' === boxSizing && null !== explicitWidthPct ? baseFraction : baseFraction - (leftPct + rightPct) / 100;
  return fraction > 0 ? fraction : null;
}

function resolveHorizontalBackdropBleed(
  clone: Element,
  computed: CSSStyleDeclaration
): Readonly<{ marginLeft: string; marginRight: string }> {
  const left = resolveHostPaddingSpec(clone, computed, 'padding-left');
  const right = resolveHostPaddingSpec(clone, computed, 'padding-right');
  // Emit negative percentage horizontal bleed only when the host's content-box
  // width is an exact fraction of its containing block width. Otherwise fall
  // back to resolved pixel bleed so original-column alignment stays exact.
  const percentageContentFraction = resolveExactPercentageContentFraction(clone, computed, left, right);

  const formatSide = (spec: HostPaddingSpec, property: 'padding-left' | 'padding-right'): string => {
    if ('percent' === spec.kind) {
      if (null !== percentageContentFraction) {
        return formatOverlayLength(-(spec.value / percentageContentFraction), '%');
      }
      return formatOverlayLength(-Math.max(0, finiteCssPixelValue(computed.getPropertyValue(property)) ?? 0), 'px');
    }
    return formatOverlayLength(-spec.value, 'px');
  };

  return { marginLeft: formatSide(left, 'padding-left'), marginRight: formatSide(right, 'padding-right') };
}

function resolvePaddingBoxHeight(computed: CSSStyleDeclaration, source?: Element): number | null {
  const borderTop = Math.max(0, finiteCssPixelValue(computed.getPropertyValue('border-top-width')) ?? 0);
  const borderBottom = Math.max(0, finiteCssPixelValue(computed.getPropertyValue('border-bottom-width')) ?? 0);
  const paddingTop = Math.max(0, finiteCssPixelValue(computed.getPropertyValue('padding-top')) ?? 0);
  const paddingBottom = Math.max(0, finiteCssPixelValue(computed.getPropertyValue('padding-bottom')) ?? 0);
  const computedHeight = finiteCssPixelValue(computed.getPropertyValue('height'));
  if (null !== computedHeight && computedHeight > 0) {
    const boxSizing = computed.getPropertyValue('box-sizing').trim().toLowerCase();
    const paddingBox =
      'border-box' === boxSizing ? computedHeight - borderTop - borderBottom : computedHeight + paddingTop + paddingBottom;
    return paddingBox > 0 ? paddingBox : null;
  }
  if (source) {
    const rectHeight = source.getBoundingClientRect().height;
    if (Number.isFinite(rectHeight) && rectHeight > 0) {
      const paddingBox = rectHeight - borderTop - borderBottom;
      return paddingBox > 0 ? paddingBox : null;
    }
  }
  return null;
}

export function prepareNormalFlowOverlayHost(clone: Element, computed: CSSStyleDeclaration, hasContent: boolean): void {
  const sourcePosition = computed.getPropertyValue('position').trim().toLowerCase();
  if ('fixed' === sourcePosition || 'sticky' === sourcePosition) {
    // Fixed/sticky positioning is never portable into a pasted article. Keep
    // the host in normal flow and clear stale offset declarations.
    replaceDeclarations(clone, ['top:auto', 'right:auto', 'bottom:auto', 'left:auto']);
  }

  const display = computed.getPropertyValue('display').trim().toLowerCase();
  if ('flex' !== display && 'inline-flex' !== display) return;

  const retainedDeclarations: string[] = [];
  const flexContainerDeclarations: string[] = [];
  let hasExplicitHeight = false;

  for (const declaration of splitCssDeclarations(clone.getAttribute('style') ?? '')) {
    const { property } = declaration;
    const value = declaration.value.trim().toLowerCase();
    if ('height' === property && value && 'auto' !== value) hasExplicitHeight = true;
    const formatted = formatCssDeclaration(declaration);
    if (FLEX_CONTAINER_STYLE_PROPERTIES.has(property)) flexContainerDeclarations.push(formatted);
    else retainedDeclarations.push(formatted);
  }

  if (retainedDeclarations.length) clone.setAttribute('style', retainedDeclarations.join(';'));
  else clone.removeAttribute('style');
  replaceDeclarations(clone, ['inline-flex' === display ? 'display:inline-block' : 'display:block']);

  if (!hasContent || !clone.childNodes.length) return;

  // Move original flex children into an inner flex wrapper so zero-height
  // normal-flow backdrop carriers stack behind the content row without
  // collapsing flex-item margins or placing `<section>` inside phrasing hosts.
  const canWrapInSection =
    'flex' === display &&
    FLOW_OVERLAY_WRAPPER_HOSTS.has(clone.tagName.toUpperCase()) &&
    !clone.closest('p, h1, h2, h3, h4, h5, h6');
  const contentWrapper = clone.ownerDocument.createElement(canWrapInSection ? 'section' : 'span');
  contentWrapper.setAttribute(
    'style',
    [
      'display:flex',
      ...flexContainerDeclarations,
      'width:100%',
      ...(hasExplicitHeight ? ['height:100%'] : []),
      'margin-top:0px',
      'margin-right:0px',
      'margin-bottom:0px',
      'margin-left:0px',
      'padding-top:0px',
      'padding-right:0px',
      'padding-bottom:0px',
      'padding-left:0px',
      'border:0px',
      'background:transparent',
      'isolation:isolate'
    ].join(';')
  );
  while (clone.firstChild) contentWrapper.appendChild(clone.firstChild);
  clone.appendChild(contentWrapper);
}

function createNormalFlowBackdropSlot(
  document: Document,
  image: HTMLImageElement,
  backgroundSize: BackgroundImageSize,
  position: BackgroundImagePosition,
  paddingBoxHeight: number | null
): Readonly<{ alignItems: string; justifyContent: string; slot: HTMLSpanElement }> {
  const positionX = backgroundPositionAxis(position.x, 'x');
  const positionY = backgroundPositionAxis(position.y, 'y');
  const justifyContent = 'center' === positionX ? 'center' : 'end' === positionX ? 'flex-end' : 'flex-start';
  const alignItems = 'center' === positionY ? 'center' : 'end' === positionY ? 'flex-end' : 'flex-start';

  const slot = document.createElement('span');
  const slotDeclarations = ['display:block', 'flex:0 0 auto', 'padding:0px', 'border:0px', 'pointer-events:none'];
  const slotTransforms: string[] = [];

  if (backgroundSize.width && isBackgroundPositionPercentage(backgroundSize.width)) {
    slotDeclarations.push(`width:${backgroundSize.width}`);
  }
  if (backgroundSize.height && isBackgroundPositionPercentage(backgroundSize.height)) {
    slotDeclarations.push(`height:${backgroundSize.height}`);
  }

  if ('center' === positionX) {
    if (position.xOffset) {
      slotDeclarations.push(`margin-left:${position.xOffset}`, `margin-right:${negateCssLength(position.xOffset)}`);
    }
  } else if ('end' === positionX) {
    if (position.xOffset) slotDeclarations.push(`margin-right:${position.xOffset}`);
  } else if ('start' === positionX) {
    if (position.xOffset) slotDeclarations.push(`margin-left:${position.xOffset}`);
  } else {
    slotDeclarations.push(`margin-left:${positionX}`);
    if (isBackgroundPositionPercentage(positionX)) {
      slotTransforms.push(`translateX(${negateBackgroundPositionPercentage(positionX)})`);
    }
  }

  if ('center' === positionY) {
    if (position.yOffset) {
      slotDeclarations.push(`margin-top:${position.yOffset}`, `margin-bottom:${negateCssLength(position.yOffset)}`);
    }
  } else if ('end' === positionY) {
    if (position.yOffset) slotDeclarations.push(`margin-bottom:${position.yOffset}`);
  } else if ('start' === positionY) {
    if (position.yOffset) slotDeclarations.push(`margin-top:${position.yOffset}`);
  } else if (isBackgroundPositionPercentage(positionY)) {
    const percentageY = Number.parseFloat(positionY);
    const imageHeightPx = backgroundSize.height ? finiteCssPixelValue(backgroundSize.height) : null;
    if (null !== paddingBoxHeight && Number.isFinite(percentageY)) {
      if (null !== imageHeightPx) {
        slotDeclarations.push(
          `margin-top:${formatOverlayLength(((paddingBoxHeight - imageHeightPx) * percentageY) / 100, 'px')}`
        );
      } else {
        slotDeclarations.push(`margin-top:${formatOverlayLength((paddingBoxHeight * percentageY) / 100, 'px')}`);
        slotTransforms.push(`translateY(${negateBackgroundPositionPercentage(positionY)})`);
      }
    } else {
      slotTransforms.push(`translateY(${negateBackgroundPositionPercentage(positionY)})`);
    }
  } else {
    slotDeclarations.push(`margin-top:${positionY}`);
  }

  if (slotTransforms.length) slotDeclarations.push(`transform:${slotTransforms.join(' ')}`);
  slot.setAttribute('style', slotDeclarations.join(';'));

  const imageDeclarations = ['display:block', 'max-width:none!important', 'pointer-events:none'];
  if (backgroundSize.width) {
    imageDeclarations.push(`width:${isBackgroundPositionPercentage(backgroundSize.width) ? '100%' : backgroundSize.width}`);
  }
  if (backgroundSize.height) {
    imageDeclarations.push(`height:${isBackgroundPositionPercentage(backgroundSize.height) ? '100%' : backgroundSize.height}`);
  } else if (backgroundSize.width) {
    imageDeclarations.push('height:auto');
  }
  if (!backgroundSize.width && backgroundSize.height) imageDeclarations.push('width:auto');
  if (backgroundSize.fit) imageDeclarations.push(`object-fit:${backgroundSize.fit}`);
  image.setAttribute('style', imageDeclarations.join(';'));

  slot.appendChild(image);
  return { alignItems, justifyContent, slot };
}

export function createNormalFlowBackdropCarrier(
  document: Document,
  clone: Element,
  layers: readonly PositionedBackdropLayer[],
  computed: CSSStyleDeclaration,
  source?: Element
): HTMLSpanElement {
  const paddingTop = resolveHostPaddingSpec(clone, computed, 'padding-top', false).value;
  const { marginLeft, marginRight } = resolveHorizontalBackdropBleed(clone, computed);
  const paddingBoxHeight = resolvePaddingBoxHeight(computed, source);
  const carrierHeight = Math.max(paddingBoxHeight ?? 0, paddingTop);

  const carrier = document.createElement('span');
  carrier.setAttribute('aria-hidden', 'true');
  // Allocate only the top bleed in flow so the full-height paint box overflows
  // without a negative bottom margin adjoining the next block's margin.
  carrier.setAttribute(
    'style',
    [
      'display:flow-root',
      `height:${formatOverlayLength(paddingTop, 'px')}`,
      `margin-top:${formatOverlayLength(-paddingTop, 'px')}`,
      `margin-right:${marginRight}`,
      `margin-left:${marginLeft}`,
      'margin-bottom:0px', 'min-height:0px', 'padding:0px', 'border:0px', 'overflow:visible', 'pointer-events:none'
    ].join(';')
  );
  const paintBox = document.createElement('span');
  carrier.appendChild(paintBox);
  const paintBoxDeclarations = [
    'direction:ltr', 'width:auto', `height:${formatOverlayLength(carrierHeight, 'px')}`,
    'min-height:0px', 'margin:0px', 'padding:0px', 'border:0px', 'overflow:visible', 'pointer-events:none'
  ];

  if (1 === layers.length) {
    const sole = layers[0] as PositionedBackdropLayer;
    const { alignItems, justifyContent, slot } = createNormalFlowBackdropSlot(
      document, sole.image, sole.backgroundSize, sole.position, paddingBoxHeight
    );
    paintBox.setAttribute(
      'style',
      ['display:flex', `justify-content:${justifyContent}`, `align-items:${alignItems}`, ...paintBoxDeclarations].join(';')
    );
    paintBox.appendChild(slot);
    return carrier;
  }

  // Wrap multi-layer backdrops in one flex-column container so adjacent items
  // never collapse negative vertical margins (CSS Flexbox §4.2).
  paintBox.setAttribute('style', ['display:flex', 'flex-direction:column', ...paintBoxDeclarations].join(';'));
  [...layers].reverse().forEach((layer, stackIndex) => {
    const { alignItems, justifyContent, slot } = createNormalFlowBackdropSlot(
      document, layer.image, layer.backgroundSize, layer.position, paddingBoxHeight
    );
    const layerBox = document.createElement('span');
    layerBox.setAttribute(
      'style',
      [
        'display:flex', 'flex:0 0 100%', `justify-content:${justifyContent}`, `align-items:${alignItems}`,
        'width:100%', 'height:100%', 'min-height:0px',
        `margin-top:${0 === stackIndex || 0 === carrierHeight ? '0px' : `-${formatOverlayLength(carrierHeight, 'px')}`}`,
        'margin-right:0px', 'margin-bottom:0px', 'margin-left:0px',
        'padding:0px', 'border:0px', 'overflow:visible', 'pointer-events:none'
      ].join(';')
    );
    layerBox.appendChild(slot);
    paintBox.appendChild(layerBox);
  });
  return carrier;
}

export function attachNormalFlowBackdropCarrier(
  clone: Element,
  layers: readonly PositionedBackdropLayer[],
  computed: CSSStyleDeclaration,
  source?: Element
): void {
  const carrier = createNormalFlowBackdropCarrier(clone.ownerDocument, clone, layers, computed, source);
  THEME_IMAGE_CLONES.add(carrier);
  THEME_IMAGE_BACKDROP_CARRIERS.add(carrier);
  const firstLayer = layers[0] as PositionedBackdropLayer;
  THEME_IMAGE_CLONE_OWNERS.set(carrier, { layerIndex: firstLayer.layerIndex, owner: clone, slot: 'leading' });
  for (const { image, layerIndex } of layers) {
    THEME_IMAGE_CLONE_OWNERS.set(image, { carrier, layerIndex, owner: clone, slot: 'leading' });
  }
  clone.insertBefore(carrier, clone.firstChild);
}
