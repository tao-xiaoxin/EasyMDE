import {
  type CssDeclaration,
  formatCssDeclaration,
  splitCssDeclarations,
  splitCssList
} from './wechat-css-list';
import {
  THEME_IMAGE_BACKDROP_CARRIERS,
  THEME_IMAGE_CLONE_OWNERS,
  THEME_IMAGE_CLONES,
} from './wechat-clone-metadata';
import {
  type BrowserWechatClipboardRuntime,
  THEME_IMAGE_FETCH_TIMEOUT_MS,
  throwIfBackgroundPreparationAborted
} from './wechat-clipboard-runtime';
import { finiteCssPixelValue } from './wechat-preview-measurement';
import { replaceDeclarations } from './wechat-style-declarations';
import { CSS_URL, MAX_DATA_IMAGE_LENGTH, SAFE_DATA_IMAGE } from './wechat-style-policy';

export { THEME_IMAGE_FETCH_TIMEOUT_MS };

export const THEME_IMAGE_PATH = /\/assets\/images\/[a-z\d._/-]+\.(?:gif|jpe?g|png|webp)$/i;
export const HAS_CSS_URL = /url\s*\(/i;

export type BackgroundAssetCache = Map<string, Promise<string>>;
export const MAX_BACKGROUND_ASSET_CACHE_ENTRIES = 32;

export type ThemeImageLayer = Readonly<{ src: string; layerIndex: number }>;

export function cacheBackgroundAsset(cache: BackgroundAssetCache, value: string, request: Promise<string>): void {
  while (cache.size >= MAX_BACKGROUND_ASSET_CACHE_ENTRIES) {
    const oldest = cache.keys().next().value;
    if ('string' !== typeof oldest) break;
    cache.delete(oldest);
  }
  cache.set(value, request);
}

export function isThemeImageUrl(value: string, document: Document): boolean {
  try {
    const url = new URL(value, document.baseURI);
    return url.origin === document.location.origin && THEME_IMAGE_PATH.test(url.pathname);
  } catch {
    return false;
  }
}

export function dataUrlFromBlob(blob: Blob): Promise<string> {
  if (blob.size > MAX_DATA_IMAGE_LENGTH || !/^image\/(?:gif|jpe?g|png|webp)$/i.test(blob.type)) {
    return Promise.reject(new Error('wechat-theme-image-response-invalid'));
  }

  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.addEventListener('load', () => {
      const result = reader.result;
      if ('string' !== typeof result || !SAFE_DATA_IMAGE.test(result)) {
        reject(new Error('wechat-theme-image-data-invalid'));
        return;
      }
      resolve(result);
    });
    reader.addEventListener('error', () => reject(new Error('wechat-theme-image-read-failed')));
    reader.readAsDataURL(blob);
  });
}

export function fetchThemeImage(
  value: string,
  runtime: BrowserWechatClipboardRuntime,
  processResponse: (response: Response) => Promise<string>
): Promise<string> {
  if (!runtime.fetch) return Promise.reject(new Error('wechat-theme-image-fetch-unavailable'));

  const controller = 'function' === typeof AbortController ? new AbortController() : null;
  let timer: ReturnType<typeof setTimeout> | null = null;
  let request: Promise<string>;
  try {
    request = Promise.resolve(runtime.fetch(value, controller ? { signal: controller.signal } : undefined)).then(
      processResponse
    );
  } catch (error: unknown) {
    return Promise.reject(error);
  }

  const timeout = new Promise<string>((_, reject) => {
    timer = setTimeout(() => {
      controller?.abort();
      reject(new Error('wechat-theme-image-fetch-timeout'));
    }, THEME_IMAGE_FETCH_TIMEOUT_MS);
  });

  return Promise.race([request, timeout]).finally(() => {
    if (null !== timer) clearTimeout(timer);
  });
}

export function materializeThemeImage(
  value: string,
  runtime: BrowserWechatClipboardRuntime,
  cache: BackgroundAssetCache
): Promise<string> {
  const existing = cache.get(value);
  if (existing) return existing;

  let request: Promise<string>;
  request = fetchThemeImage(value, runtime, (response) => {
    if (!response.ok) throw new Error('wechat-theme-image-fetch-failed');
    const resolvedUrl = response.url || value;
    if (!isThemeImageUrl(resolvedUrl, runtime.document)) {
      throw new Error('wechat-theme-image-redirected');
    }
    return response.blob().then(dataUrlFromBlob);
  }).catch((error: unknown) => {
    if (cache.get(value) === request) cache.delete(value);
    throw error;
  });
  cacheBackgroundAsset(cache, value, request);
  return request;
}

export async function materializeBackgroundValue(
  property: string,
  value: string,
  runtime: BrowserWechatClipboardRuntime,
  cache: BackgroundAssetCache,
  signal?: AbortSignal,
  onAsyncBoundary?: () => void
): Promise<string> {
  throwIfBackgroundPreparationAborted(signal);
  if (!['background', 'background-image'].includes(property) || !value.includes('url(')) {
    return value;
  }

  const layers = splitCssList(value);
  const materializedLayers: string[] = [];
  for (const layer of layers) {
    const matches = [...layer.matchAll(CSS_URL)];
    if (!matches.length) {
      materializedLayers.push(layer);
      continue;
    }
    let materialized = layer;
    for (const match of matches) {
      throwIfBackgroundPreparationAborted(signal);
      const source = (match[1] ?? match[2] ?? match[3] ?? '').trim();
      if (!source || SAFE_DATA_IMAGE.test(source)) continue;
      if (!isThemeImageUrl(source, runtime.document)) {
        // Keep the layer slot so retained gradients and longhand lists remain
        // aligned, while ensuring an unsupported URL cannot cross the paste
        // boundary.
        materialized = materialized.replace(match[0], 'none');
        continue;
      }
      const resolved = new URL(source, runtime.document.baseURI).href;
      onAsyncBoundary?.();
      let dataUrl: string;
      try {
        dataUrl = await materializeThemeImage(resolved, runtime, cache);
      } finally {
        onAsyncBoundary?.();
      }
      throwIfBackgroundPreparationAborted(signal);
      materialized = materialized.replace(match[0], `url("${dataUrl}")`);
    }
    materializedLayers.push(materialized);
  }
  return materializedLayers.join(', ');
}

export function materializeBackgroundValueSynchronously(
  property: string,
  value: string,
  runtime: BrowserWechatClipboardRuntime
): string | null {
  if (!['background', 'background-image'].includes(property) || !value.includes('url(')) {
    return value;
  }

  const layers = splitCssList(value);
  const materializedLayers: string[] = [];
  for (const layer of layers) {
    const matches = [...layer.matchAll(CSS_URL)];
    if (!matches.length) {
      materializedLayers.push(layer);
      continue;
    }
    let materialized = layer;
    for (const match of matches) {
      const source = (match[1] ?? match[2] ?? match[3] ?? '').trim();
      if (!source || SAFE_DATA_IMAGE.test(source)) continue;
      // An approved same-origin theme image needs fetch/FileReader work. A
      // synchronous compatibility copy must not emit it as a remote URL or
      // claim that the decoration survived before preparation completes.
      if (isThemeImageUrl(source, runtime.document)) return null;
      materialized = materialized.replace(match[0], 'none');
    }
    materializedLayers.push(materialized);
  }
  return materializedLayers.join(', ');
}

export function dataImageUrls(value: string): string[] {
  return [...value.matchAll(CSS_URL)]
    .map((match) => (match[1] ?? match[2] ?? match[3] ?? '').trim())
    .filter((url) => SAFE_DATA_IMAGE.test(url));
}

export function dataImageLayers(value: string): ThemeImageLayer[] {
  return splitCssList(value).flatMap((layer, layerIndex) =>
    dataImageUrls(layer).map((src) => ({ src, layerIndex }))
  );
}

export function dataImageLayersFromDeclarations(declarations: string[]): ThemeImageLayer[] {
  // Computed `background-image` is the canonical layer list. The shorthand
  // is a fallback for test/runtime implementations that expose only it.
  let backgroundImageLayers: ThemeImageLayer[] | null = null;
  let backgroundLayers: ThemeImageLayer[] = [];
  for (const declaration of declarations) {
    const separator = declaration.indexOf(':');
    if (separator < 0) continue;
    const property = declaration.slice(0, separator);
    if (!['background', 'background-image'].includes(property)) continue;
    const layers = dataImageLayers(declaration.slice(separator + 1));
    if ('background-image' === property) {
      backgroundImageLayers = layers;
    } else {
      backgroundLayers = layers;
    }
  }
  if (null !== backgroundImageLayers && backgroundImageLayers.length > 0) {
    return backgroundImageLayers;
  }
  return backgroundLayers;
}

export function nonImageBackgroundLayers(value: string): string[] {
  return splitCssList(value).filter((layer) => !HAS_CSS_URL.test(layer));
}

export function dataImageLayerIndexes(value: string): ReadonlySet<number> {
  return new Set(
    splitCssList(value).flatMap((layer, layerIndex) => (dataImageUrls(layer).length > 0 ? [layerIndex] : []))
  );
}

export function backgroundImageLayerInfo(
  declarations: string[]
): Readonly<{ layerCount: number; removedLayerIndexes: ReadonlySet<number> }> {
  let backgroundImageValue: string | null = null;
  let backgroundValue: string | null = null;
  for (const declaration of declarations) {
    const separator = declaration.indexOf(':');
    if (separator < 0) continue;
    const property = declaration.slice(0, separator);
    const value = declaration.slice(separator + 1);
    if ('background-image' === property) backgroundImageValue = value;
    if ('background' === property) backgroundValue = value;
  }
  const source =
    backgroundImageValue && dataImageUrls(backgroundImageValue).length > 0 ? backgroundImageValue : backgroundValue;
  const layers = source ? splitCssList(source) : [];
  return { layerCount: layers.length, removedLayerIndexes: source ? dataImageLayerIndexes(source) : new Set<number>() };
}

export function compactBackgroundLonghandDeclarations(
  declarations: string[],
  layerCount: number,
  removedLayerIndexes: ReadonlySet<number>
): string[] {
  if (!removedLayerIndexes.size || !layerCount) return declarations;
  const longhands = new Set(['background-position', 'background-repeat', 'background-size']);
  return declarations.flatMap((declaration) => {
    const separator = declaration.indexOf(':');
    if (separator < 0 || !longhands.has(declaration.slice(0, separator))) return [declaration];
    const property = declaration.slice(0, separator);
    const layers = splitCssList(declaration.slice(separator + 1));
    if (!layers.length) return [declaration];
    // CSS repeats the last longhand layer when fewer values are supplied than
    // background-image layers. Expand before removing materialized layers so
    // the retained gradient/color layer keeps its original alignment.
    const expanded = Array.from({ length: layerCount }, (_, index) => layers[Math.min(index, layers.length - 1)]);
    const compacted = expanded.filter((_, index) => !removedLayerIndexes.has(index));
    return compacted.length ? [`${property}:${compacted.join(', ')}`] : [];
  });
}

export function removeDataImageBackgroundDeclarations(declarations: string[], preserveRepeatingBackground: boolean): string[] {
  const hasBackgroundImageLayers = declarations.some((declaration) => {
    const separator = declaration.indexOf(':');
    return (
      separator >= 0 &&
      'background-image' === declaration.slice(0, separator) &&
      dataImageUrls(declaration.slice(separator + 1)).length > 0
    );
  });
  const layerInfo = preserveRepeatingBackground ? null : backgroundImageLayerInfo(declarations);
  let emittedBackgroundImageLayers = false;
  const normalized = declarations.flatMap((declaration) => {
    const separator = declaration.indexOf(':');
    if (separator < 0 || !['background', 'background-image'].includes(declaration.slice(0, separator))) {
      return [declaration];
    }
    const property = declaration.slice(0, separator);
    const value = declaration.slice(separator + 1);
    if (preserveRepeatingBackground || !dataImageUrls(value).length) return [declaration];
    const layers = nonImageBackgroundLayers(value);
    if (!layers.length) return [];
    if ('background-image' === property) {
      emittedBackgroundImageLayers = true;
      return [`background-image:${layers.join(',')}`];
    }
    if (hasBackgroundImageLayers || emittedBackgroundImageLayers) return [];
    emittedBackgroundImageLayers = true;
    return [`background-image:${layers.join(',')}`];
  });
  return layerInfo
    ? compactBackgroundLonghandDeclarations(normalized, layerInfo.layerCount, layerInfo.removedLayerIndexes)
    : normalized;
}

export function hasRepeatingBackground(computed: CSSStyleDeclaration): boolean {
  return /(?:^|\s)(?:repeat|repeat-x|repeat-y|space|round)(?:\s|$)/i.test(
    computed.getPropertyValue('background-repeat').trim()
  );
}

const NORMAL_FLOW_THEME_IMAGE_HOST_DISPLAYS = new Set([
  'block',
  'flow-root',
  'list-item',
  'inline-block',
  'flex',
  'inline-flex',
  'grid',
  'inline-grid',
  'table-cell',
  'table-caption'
]);

/**
 * Only block-level and atomic inline-level containers can host a normal-flow
 * `display:flow-root` backdrop carrier or `display:block` materialized image
 * without splitting a surrounding inline line box.
 */
export function supportsNormalFlowThemeBackgroundHost(computed: CSSStyleDeclaration): boolean {
  const display = computed.getPropertyValue('display').trim().toLowerCase();
  return NORMAL_FLOW_THEME_IMAGE_HOST_DISPLAYS.has(display);
}

export function shouldPreserveThemeBackgroundAsCss(computed: CSSStyleDeclaration): boolean {
  return hasRepeatingBackground(computed) || !supportsNormalFlowThemeBackgroundHost(computed);
}

export function backgroundLength(value: string): string | null {
  return /^(?:0|(?:\d+(?:\.\d+)?)(?:px|em|rem|%|vw|vh))$/.test(value) ? value : null;
}

export type BackgroundImageSize = Readonly<{ fit: 'contain' | 'cover' | null; height: string | null; width: string | null }>;

export function backgroundImageSize(computed: CSSStyleDeclaration, index: number): BackgroundImageSize {
  const layers = splitCssList(computed.getPropertyValue('background-size'));
  const values = (layers[Math.min(index, Math.max(0, layers.length - 1))] ?? '').split(/\s+/).filter(Boolean);
  const mode = values[0]?.toLowerCase();
  if ('cover' === mode || 'contain' === mode) {
    return { fit: mode, height: '100%', width: '100%' };
  }
  const width = backgroundLength(values[0] ?? '');
  // CSS treats a single background-size token as an explicit width with an
  // automatic height. Do not duplicate it onto the second axis: the
  // materialized image must keep its intrinsic aspect ratio.
  const height = backgroundLength(values[1] ?? '');
  return { fit: null, width, height };
}

export type BackgroundImagePosition = Readonly<{ x: string; xOffset: string | null; y: string; yOffset: string | null }>;

export const HORIZONTAL_POSITION_KEYWORDS = new Set(['left', 'center', 'right']);
export const VERTICAL_POSITION_KEYWORDS = new Set(['top', 'center', 'bottom']);
export const BACKGROUND_POSITION_OFFSET = /^-?(?:0|\d+(?:\.\d+)?)(?:px|em|rem|%|vw|vh)$/;

export function isBackgroundPositionOffset(value: string): boolean {
  return BACKGROUND_POSITION_OFFSET.test(value.trim().toLowerCase());
}

export function backgroundImagePosition(computed: CSSStyleDeclaration, index: number): BackgroundImagePosition {
  const layers = splitCssList(computed.getPropertyValue('background-position'));
  const values = (layers[Math.min(index, Math.max(0, layers.length - 1))] ?? '').split(/\s+/).filter(Boolean);
  const fallback: BackgroundImagePosition = {
    x: values[0] ?? '0%',
    xOffset: null,
    y: values[1] ?? '0%',
    yOffset: null
  };
  if (0 === values.length) return fallback;
  // CSS treats a single position token as an X position with a centered Y
  // axis, except for top/bottom which are Y positions with centered X.
  const normalized = values[0]?.toLowerCase();
  if (1 === values.length) {
    if ('top' === normalized || 'bottom' === normalized) {
      return { x: 'center', xOffset: null, y: values[0] ?? 'center', yOffset: null };
    }
    return { x: values[0] ?? 'center', xOffset: null, y: 'center', yOffset: null };
  }

  const first = values[0]?.toLowerCase() ?? '';
  const second = values[1] ?? '';
  const third = values[2]?.toLowerCase() ?? '';
  const fourth = values[3] ?? '';
  if (
    HORIZONTAL_POSITION_KEYWORDS.has(first) &&
    isBackgroundPositionOffset(second) &&
    VERTICAL_POSITION_KEYWORDS.has(third)
  ) {
    return { x: first, xOffset: second, y: third, yOffset: isBackgroundPositionOffset(fourth) ? fourth : null };
  }
  if (
    VERTICAL_POSITION_KEYWORDS.has(first) &&
    isBackgroundPositionOffset(second) &&
    HORIZONTAL_POSITION_KEYWORDS.has(third)
  ) {
    return { x: third, xOffset: isBackgroundPositionOffset(fourth) ? fourth : null, y: first, yOffset: second };
  }
  // In the two-value form, a keyword followed by a length is a horizontal
  // or vertical position followed by the other axis's length. Offset pairs
  // use the explicit four-value `left 10px top 20px` form below.
  if (HORIZONTAL_POSITION_KEYWORDS.has(first) && isBackgroundPositionOffset(second)) {
    return { x: first, xOffset: null, y: second, yOffset: null };
  }
  if (VERTICAL_POSITION_KEYWORDS.has(first) && isBackgroundPositionOffset(second)) {
    return { x: second, xOffset: null, y: first, yOffset: null };
  }
  if (isBackgroundPositionOffset(first) && VERTICAL_POSITION_KEYWORDS.has(second.toLowerCase())) {
    return { x: first, xOffset: null, y: second, yOffset: null };
  }
  if (isBackgroundPositionOffset(first) && HORIZONTAL_POSITION_KEYWORDS.has(second.toLowerCase())) {
    return { x: second, xOffset: null, y: first, yOffset: null };
  }
  if (HORIZONTAL_POSITION_KEYWORDS.has(first) && VERTICAL_POSITION_KEYWORDS.has(second.toLowerCase())) {
    return { x: first, xOffset: null, y: second, yOffset: null };
  }
  if (VERTICAL_POSITION_KEYWORDS.has(first) && HORIZONTAL_POSITION_KEYWORDS.has(second.toLowerCase())) {
    return { x: second, xOffset: null, y: first, yOffset: null };
  }
  return fallback;
}

const ZERO_CSS_LENGTH = /^-?0(?:\.0+)?(?:px|em|rem|%|vw|vh)?$/i;
const FINITE_CSS_PERCENTAGE = /^(?:0|(?:\d+(?:\.\d*)?|\.\d+))%$/;
const FLEX_CONTAINER_STYLE_PROPERTIES = new Set([
  'flex-direction',
  'flex-wrap',
  'flex-flow',
  'justify-content',
  'align-items',
  'align-content',
  'gap',
  'column-gap',
  'row-gap'
]);
const FLOW_OVERLAY_WRAPPER_HOSTS = new Set([
  'DIV',
  'SECTION',
  'ARTICLE',
  'ASIDE',
  'MAIN',
  'HEADER',
  'FOOTER',
  'NAV',
  'BLOCKQUOTE',
  'LI',
  'TD',
  'TH',
  'DD',
  'FIGURE',
  'FIGCAPTION'
]);

function formatOverlayPx(value: number): string {
  const rounded = Math.round(value * 10_000) / 10_000;
  return `${Object.is(rounded, -0) ? 0 : rounded}px`;
}

function formatOverlayPercent(value: number): string {
  const rounded = Math.round(value * 10_000) / 10_000;
  return `${Object.is(rounded, -0) ? 0 : rounded}%`;
}

function negateCssLength(value: string): string {
  const trimmed = value.trim();
  if (!trimmed || ZERO_CSS_LENGTH.test(trimmed)) return '0px';
  return trimmed.startsWith('-') ? trimmed.slice(1) : `-${trimmed}`;
}

function effectiveInlineDeclarationValue(clone: Element, property: string): string | null {
  let effectiveInline: CssDeclaration | null = null;
  for (const declaration of splitCssDeclarations(clone.getAttribute('style') ?? '')) {
    if (declaration.property !== property) continue;
    if (effectiveInline?.important && !declaration.important) continue;
    effectiveInline = declaration;
  }
  return effectiveInline ? effectiveInline.value.trim() : null;
}

function finiteCssPercentageValue(value: string): number | null {
  const trimmed = value.trim();
  if (!FINITE_CSS_PERCENTAGE.test(trimmed)) return null;
  const parsed = Number.parseFloat(trimmed.slice(0, -1));
  return Number.isFinite(parsed) && parsed >= 0 ? parsed : null;
}

function resolveEffectiveHostPadding(
  clone: Element,
  computed: CSSStyleDeclaration,
  property: 'padding-top' | 'padding-right' | 'padding-left'
): number {
  const inlineValue = effectiveInlineDeclarationValue(clone, property);
  if (null !== inlineValue) {
    if (ZERO_CSS_LENGTH.test(inlineValue)) return 0;
    const inlinePx = finiteCssPixelValue(inlineValue);
    if (null !== inlinePx) return Math.max(0, inlinePx);
  }
  return Math.max(0, finiteCssPixelValue(computed.getPropertyValue(property)) ?? 0);
}

type HorizontalPaddingSpec =
  | Readonly<{ kind: 'px'; value: number }>
  | Readonly<{ kind: 'percent'; value: number }>;

function resolveHorizontalHostPaddingSpec(
  clone: Element,
  computed: CSSStyleDeclaration,
  property: 'padding-left' | 'padding-right'
): HorizontalPaddingSpec {
  const inlineValue = effectiveInlineDeclarationValue(clone, property);
  if (null !== inlineValue) {
    if (ZERO_CSS_LENGTH.test(inlineValue)) return { kind: 'px', value: 0 };
    const inlinePercent = finiteCssPercentageValue(inlineValue);
    if (null !== inlinePercent) return { kind: 'percent', value: inlinePercent };
    const inlinePx = finiteCssPixelValue(inlineValue);
    if (null !== inlinePx) return { kind: 'px', value: Math.max(0, inlinePx) };
  }
  return { kind: 'px', value: Math.max(0, finiteCssPixelValue(computed.getPropertyValue(property)) ?? 0) };
}

function resolveHorizontalBackdropBleed(
  clone: Element,
  computed: CSSStyleDeclaration
): Readonly<{ marginLeft: string; marginRight: string }> {
  const left = resolveHorizontalHostPaddingSpec(clone, computed, 'padding-left');
  const right = resolveHorizontalHostPaddingSpec(clone, computed, 'padding-right');
  const leftPct = 'percent' === left.kind ? left.value : 0;
  const rightPct = 'percent' === right.kind ? right.value : 0;

  // Host percentage horizontal padding resolves against the host's containing
  // block width W, while a child carrier's percentage margin resolves against
  // the host's content-box width. Scaling by 1 / contentFraction keeps the
  // carrier aligned to the host's padding edges across destination column
  // widths without emitting calc().
  let percentageContentFraction: number | null = null;
  if (leftPct > 0 || rightPct > 0) {
    const inlineWidth = effectiveInlineDeclarationValue(clone, 'width');
    const widthLower = inlineWidth?.toLowerCase() ?? '';
    const isAutoWidth = !widthLower || 'auto' === widthLower;
    const explicitWidthPct = !isAutoWidth && inlineWidth ? finiteCssPercentageValue(inlineWidth) : null;
    if (isAutoWidth || (null !== explicitWidthPct && explicitWidthPct > 0)) {
      const boxSizing = (
        effectiveInlineDeclarationValue(clone, 'box-sizing') ??
        computed.getPropertyValue('box-sizing')
      )
        .trim()
        .toLowerCase();
      const baseFraction = (explicitWidthPct ?? 100) / 100;
      const fraction =
        'content-box' === boxSizing && null !== explicitWidthPct
          ? baseFraction
          : baseFraction - (leftPct + rightPct) / 100;
      if (fraction > 0) percentageContentFraction = fraction;
    }
  }

  const formatSide = (spec: HorizontalPaddingSpec, property: 'padding-left' | 'padding-right'): string => {
    if ('percent' === spec.kind) {
      if (null !== percentageContentFraction) {
        return formatOverlayPercent(-(spec.value / percentageContentFraction));
      }
      return formatOverlayPx(-Math.max(0, finiteCssPixelValue(computed.getPropertyValue(property)) ?? 0));
    }
    return formatOverlayPx(-spec.value);
  };

  return {
    marginLeft: formatSide(left, 'padding-left'),
    marginRight: formatSide(right, 'padding-right')
  };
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
      'border-box' === boxSizing
        ? computedHeight - borderTop - borderBottom
        : computedHeight + paddingTop + paddingBottom;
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

function prepareNormalFlowOverlayHost(clone: Element, computed: CSSStyleDeclaration, hasContent: boolean): void {
  const sourcePosition = computed.getPropertyValue('position').trim().toLowerCase();
  if ('fixed' === sourcePosition || 'sticky' === sourcePosition) {
    // Fixed/sticky positioning is never portable into a pasted article. Keep
    // the host in normal flow and clear stale offset declarations.
    replaceDeclarations(clone, ['top:auto', 'right:auto', 'bottom:auto', 'left:auto']);
  }

  const display = computed.getPropertyValue('display').trim().toLowerCase();
  if ('flex' !== display && 'inline-flex' !== display) return;

  const existingDeclarations = splitCssDeclarations(clone.getAttribute('style') ?? '');
  const retainedDeclarations: string[] = [];
  const flexContainerDeclarations: string[] = [];
  let hasExplicitHeight = false;

  for (const declaration of existingDeclarations) {
    const property = declaration.property;
    const value = declaration.value.trim().toLowerCase();
    if ('height' === property && value && 'auto' !== value) {
      hasExplicitHeight = true;
    }
    const formatted = formatCssDeclaration(declaration);
    if (FLEX_CONTAINER_STYLE_PROPERTIES.has(property)) {
      flexContainerDeclarations.push(formatted);
    } else {
      retainedDeclarations.push(formatted);
    }
  }

  if (retainedDeclarations.length) clone.setAttribute('style', retainedDeclarations.join(';'));
  else clone.removeAttribute('style');
  replaceDeclarations(clone, ['inline-flex' === display ? 'display:inline-block' : 'display:block']);

  if (!hasContent || !clone.childNodes.length) return;

  // A flex-row host lays out prepended siblings horizontally beside content.
  // Moving the original flex children into a dedicated inner flex wrapper
  // preserves row alignment and non-collapsing margins while letting zero-height
  // normal-flow backdrop carriers stack behind the content row. Use `<section>`
  // only for flow-container `display:flex` hosts outside `<p>` and heading
  // (`h1`–`h6`) phrasing scopes so block children are not nested inside `<span>`
  // and phrasing hosts (such as `<h3>` or `<p><span>`) never emit `<section>`.
  const canWrapInSection =
    'flex' === display &&
    FLOW_OVERLAY_WRAPPER_HOSTS.has(clone.tagName.toUpperCase()) &&
    !clone.closest('p, h1, h2, h3, h4, h5, h6');
  const wrapperTag = canWrapInSection ? 'section' : 'span';
  const contentWrapper = clone.ownerDocument.createElement(wrapperTag);
  const wrapperDeclarations = [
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
  ];
  contentWrapper.setAttribute('style', wrapperDeclarations.join(';'));
  while (clone.firstChild) contentWrapper.appendChild(clone.firstChild);
  clone.appendChild(contentWrapper);
}

type PositionedBackdropLayer = Readonly<{
  backgroundSize: BackgroundImageSize;
  image: HTMLImageElement;
  layerIndex: number;
  position: BackgroundImagePosition;
}>;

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
        slotDeclarations.push(`margin-top:${formatOverlayPx(((paddingBoxHeight - imageHeightPx) * percentageY) / 100)}`);
      } else {
        slotDeclarations.push(`margin-top:${formatOverlayPx((paddingBoxHeight * percentageY) / 100)}`);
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
    imageDeclarations.push(
      `width:${isBackgroundPositionPercentage(backgroundSize.width) ? '100%' : backgroundSize.width}`
    );
  }
  if (backgroundSize.height) {
    imageDeclarations.push(
      `height:${isBackgroundPositionPercentage(backgroundSize.height) ? '100%' : backgroundSize.height}`
    );
  } else if (backgroundSize.width) {
    imageDeclarations.push('height:auto');
  }
  if (!backgroundSize.width && backgroundSize.height) imageDeclarations.push('width:auto');
  if (backgroundSize.fit) imageDeclarations.push(`object-fit:${backgroundSize.fit}`);
  image.setAttribute('style', imageDeclarations.join(';'));

  slot.appendChild(image);
  return { alignItems, justifyContent, slot };
}

function createNormalFlowBackdropCarrier(
  document: Document,
  clone: Element,
  layers: readonly PositionedBackdropLayer[],
  computed: CSSStyleDeclaration,
  source?: Element
): HTMLSpanElement {
  const paddingTop = resolveEffectiveHostPadding(clone, computed, 'padding-top');
  const { marginLeft, marginRight } = resolveHorizontalBackdropBleed(clone, computed);
  const paddingBoxHeight = resolvePaddingBoxHeight(computed, source);
  const carrierHeight = Math.max(paddingBoxHeight ?? 0, paddingTop);

  const carrier = document.createElement('span');
  carrier.setAttribute('aria-hidden', 'true');
  // Allocate only the top bleed in flow. The full-height paint box can overflow
  // without a negative bottom margin adjoining the next block's margin.
  carrier.setAttribute('style', [
    'display:flow-root',
    `height:${formatOverlayPx(paddingTop)}`,
    `margin-top:${formatOverlayPx(-paddingTop)}`,
    `margin-right:${marginRight}`,
    `margin-left:${marginLeft}`,
    'margin-bottom:0px',
    'min-height:0px',
    'padding:0px',
    'border:0px',
    'overflow:visible',
    'pointer-events:none'
  ].join(';'));
  const paintBox = document.createElement('span');
  carrier.appendChild(paintBox);
  const paintBoxDeclarations = [
    'direction:ltr',
    'width:auto',
    `height:${formatOverlayPx(carrierHeight)}`,
    'min-height:0px',
    'margin:0px',
    'padding:0px',
    'border:0px',
    'overflow:visible',
    'pointer-events:none'
  ];

  if (1 === layers.length) {
    const sole = layers[0] as PositionedBackdropLayer;
    const { alignItems, justifyContent, slot } = createNormalFlowBackdropSlot(
      document,
      sole.image,
      sole.backgroundSize,
      sole.position,
      paddingBoxHeight
    );
    paintBox.setAttribute(
      'style',
      ['display:flex', `justify-content:${justifyContent}`, `align-items:${alignItems}`, ...paintBoxDeclarations].join(
        ';'
      )
    );
    paintBox.appendChild(slot);
    return carrier;
  }

  // Wrap multi-layer backdrops in ONE outer flex-column container so adjacent
  // layer items never collapse negative vertical margins (CSS Flexbox §4.2),
  // preserving exact zero net flow height on padded hosts for any layer count.
  paintBox.setAttribute('style', ['display:flex', 'flex-direction:column', ...paintBoxDeclarations].join(';'));
  // In normal-flow DOM paint order, the lower CSS background layer paints first
  // (earlier flex item) and the top background layer paints above it (later item).
  [...layers].reverse().forEach((layer, stackIndex) => {
    const { alignItems, justifyContent, slot } = createNormalFlowBackdropSlot(
      document,
      layer.image,
      layer.backgroundSize,
      layer.position,
      paddingBoxHeight
    );
    const layerBox = document.createElement('span');
    layerBox.setAttribute(
      'style',
      [
        'display:flex',
        'flex:0 0 100%',
        `justify-content:${justifyContent}`,
        `align-items:${alignItems}`,
        'width:100%',
        'height:100%',
        'min-height:0px',
        `margin-top:${0 === stackIndex || 0 === carrierHeight ? '0px' : `-${formatOverlayPx(carrierHeight)}`}`,
        'margin-right:0px',
        'margin-bottom:0px',
        'margin-left:0px',
        'padding:0px',
        'border:0px',
        'overflow:visible',
        'pointer-events:none'
      ].join(';')
    );
    layerBox.appendChild(slot);
    paintBox.appendChild(layerBox);
  });
  return carrier;
}

export function appendThemeImages(
  clone: Element,
  imageLayers: ThemeImageLayer[],
  computed: CSSStyleDeclaration,
  emptyDecoration: boolean,
  source?: Element
): void {
  if (!imageLayers.length || !supportsNormalFlowThemeBackgroundHost(computed)) return;
  const document = clone.ownerDocument;
  const overlay = !emptyDecoration && Boolean(clone.textContent?.trim() || clone.children.length);
  const hasPositionedLayer =
    overlay ||
    imageLayers.length > 1 ||
    imageLayers.some(({ layerIndex }) => Boolean(backgroundImageSize(computed, layerIndex).fit));

  if (hasPositionedLayer) {
    prepareNormalFlowOverlayHost(clone, computed, overlay);
  }

  const positionedLayers: PositionedBackdropLayer[] = [];
  imageLayers.forEach(({ src, layerIndex }, index) => {
    const image = document.createElement('img');
    image.setAttribute('src', src);
    THEME_IMAGE_CLONES.add(image);
    const backgroundSize = backgroundImageSize(computed, layerIndex);
    const position = backgroundImagePosition(computed, layerIndex);
    // A single empty-decoration image can remain directly in normal flow so it
    // keeps the source decoration's intrinsic footprint. Overlays behind
    // content, multi-layer stacks, and cover/contain layers use zero-height
    // normal-flow backdrop carriers so WeChat's stripping of `position:absolute`
    // and `<img>` static-wrapping cannot displace the backdrop or inflate height.
    const positioned = overlay || imageLayers.length > 1 || index > 0 || Boolean(backgroundSize.fit);
    if (positioned) {
      positionedLayers.push({ backgroundSize, image, layerIndex, position });
    } else {
      const declarations = ['display:block', 'max-width:none!important'];
      if (backgroundSize.width) declarations.push(`width:${backgroundSize.width}`);
      if (backgroundSize.height) declarations.push(`height:${backgroundSize.height}`);
      else if (backgroundSize.width) declarations.push('height:auto');
      if (!backgroundSize.width && backgroundSize.height) declarations.push('width:auto');
      image.setAttribute('style', declarations.join(';'));
      THEME_IMAGE_CLONE_OWNERS.set(image, {
        layerIndex,
        owner: clone,
        slot: 'trailing'
      });
      clone.appendChild(image);
    }
  });

  if (positionedLayers.length) {
    const carrier = createNormalFlowBackdropCarrier(document, clone, positionedLayers, computed, source);
    THEME_IMAGE_CLONES.add(carrier);
    THEME_IMAGE_BACKDROP_CARRIERS.add(carrier);
    const firstLayer = positionedLayers[0] as PositionedBackdropLayer;
    THEME_IMAGE_CLONE_OWNERS.set(carrier, {
      layerIndex: firstLayer.layerIndex,
      owner: clone,
      slot: 'leading'
    });
    for (const { image, layerIndex } of positionedLayers) {
      THEME_IMAGE_CLONE_OWNERS.set(image, {
        carrier,
        layerIndex,
        owner: clone,
        slot: 'leading'
      });
    }
    clone.insertBefore(carrier, clone.firstChild);
  }
}

export function backgroundPositionAxis(value: string, axis: 'x' | 'y'): 'center' | 'start' | 'end' | string {
  const normalized = value.trim().toLowerCase();
  if ('center' === normalized || /^50(?:\.0+)?%$/.test(normalized)) return 'center';
  if (
    ('x' === axis && 'left' === normalized) ||
    ('y' === axis && 'top' === normalized) ||
    /^0(?:\.0+)?%$/.test(normalized)
  )
    return 'start';
  if (
    ('x' === axis && 'right' === normalized) ||
    ('y' === axis && 'bottom' === normalized) ||
    /^100(?:\.0+)?%$/.test(normalized)
  )
    return 'end';
  return value;
}

export const BACKGROUND_POSITION_PERCENTAGE = /^-?(?:0|\d+(?:\.\d+)?)%$/;

export function isBackgroundPositionPercentage(value: string): boolean {
  return BACKGROUND_POSITION_PERCENTAGE.test(value.trim());
}

export function negateBackgroundPositionPercentage(value: string): string {
  const normalized = value.trim();
  return normalized.startsWith('-') ? normalized.slice(1) : `-${normalized}`;
}
