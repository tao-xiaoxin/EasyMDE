import type { WechatVisualRasterizationYield } from '../../../contracts/ports/wechat-visual-rasterization-port';
import type { MermaidContentBox, MermaidContentBoxLease } from './wechat-mermaid-content-box';
import { assertPngConversionCurrent, type WechatPngConversionContext } from './wechat-png-conversion-policy';

export const BACKGROUND_SERIALIZATION_YIELD_BUDGET_MS = 8;
export const THEME_IMAGE_FETCH_TIMEOUT_MS = 10_000;

export type ClipboardItemConstructor = new (payload: Record<string, Blob | PromiseLike<Blob>>) => unknown;

export type BrowserWechatClipboardRuntime = Readonly<{
  blob: typeof Blob;
  clipboardItem: ClipboardItemConstructor | null;
  document: Document;
  fetch?: (input: RequestInfo | URL, init?: RequestInit) => Promise<Response>;
  /** Bootstrap-approved local KaTeX atlas URL; supplied by the asset owner. */
  wechatMathAtlasUrl?: string;
  wechatMathAtlasContentVersion?: string;
  /** Existing approved font-scope inputs reused by math vector capture. */
  approvedAssetBaseUrl?: string;
  approvedKaTeXCssUrl?: string;
  getComputedStyle: (element: Element, pseudoElement?: string) => CSSStyleDeclaration;
  mermaidContentBoxes?: MermaidContentBoxLease | Readonly<{ get: (source: Element) => MermaidContentBox | null }>;
  getSelection: () => Selection | null;
  pageOffset: () => Readonly<{ x: number; y: number }>;
  scrollTo: (x: number, y: number) => void;
  write: ((items: unknown[]) => Promise<void>) | null;
}>;

export type SerializationYield = (() => Promise<void>) & { shouldYield: () => boolean };

export type SlicePseudoStyleMemo<T> = Readonly<{
  clear: () => void;
  read: (element: Element, pseudoElement?: string) => T;
}>;

export type SliceGetComputedStyleCache = Readonly<{
  clear: () => void;
  getComputedStyle: BrowserWechatClipboardRuntime['getComputedStyle'];
}>;

export type SliceComputedStyleCache = Readonly<{
  clear: () => void;
  getComputedStyle: BrowserWechatClipboardRuntime['getComputedStyle'];
  runtime: BrowserWechatClipboardRuntime;
}>;

/**
 * Memoizes `(element, pseudoElement)` lookups within a single synchronous work
 * slice. Callers MUST invoke `clear()` across every browser yield or async
 * suspension so mid-walk style mutations are never missed.
 */
export function createSlicePseudoStyleMemo<T>(
  read: (element: Element, pseudoElement?: string) => T
): SlicePseudoStyleMemo<T> {
  let elementValues = new WeakMap<Element, T>();
  let beforeValues = new WeakMap<Element, T>();
  let afterValues = new WeakMap<Element, T>();
  let otherPseudoValues = new WeakMap<Element, Map<string, T>>();

  const cachedRead = (element: Element, pseudoElement?: string): T => {
    if (!pseudoElement) {
      if (elementValues.has(element)) return elementValues.get(element) as T;
      const value = read(element);
      elementValues.set(element, value);
      return value;
    }
    if ('::before' === pseudoElement) {
      if (beforeValues.has(element)) return beforeValues.get(element) as T;
      const value = read(element, pseudoElement);
      beforeValues.set(element, value);
      return value;
    }
    if ('::after' === pseudoElement) {
      if (afterValues.has(element)) return afterValues.get(element) as T;
      const value = read(element, pseudoElement);
      afterValues.set(element, value);
      return value;
    }
    let map = otherPseudoValues.get(element);
    if (map) {
      if (map.has(pseudoElement)) return map.get(pseudoElement) as T;
    } else {
      map = new Map<string, T>();
      otherPseudoValues.set(element, map);
    }
    const value = read(element, pseudoElement);
    map.set(pseudoElement, value);
    return value;
  };

  return {
    clear: () => {
      elementValues = new WeakMap<Element, T>();
      beforeValues = new WeakMap<Element, T>();
      afterValues = new WeakMap<Element, T>();
      otherPseudoValues = new WeakMap<Element, Map<string, T>>();
    },
    read: cachedRead
  };
}

/**
 * Memoizes `getComputedStyle(element, pseudoElement)` within a single
 * synchronous work slice. Callers MUST invoke `clear()` across every browser
 * yield or async suspension so mid-walk style mutations are never missed.
 */
export function createSliceGetComputedStyleCache(
  getComputedStyle: BrowserWechatClipboardRuntime['getComputedStyle']
): SliceGetComputedStyleCache {
  const memo = createSlicePseudoStyleMemo(getComputedStyle);
  return {
    clear: memo.clear,
    getComputedStyle: memo.read
  };
}

export function createSliceComputedStyleCache(
  runtime: BrowserWechatClipboardRuntime
): SliceComputedStyleCache {
  const baseCache = createSliceGetComputedStyleCache(runtime.getComputedStyle);
  return {
    clear: baseCache.clear,
    getComputedStyle: baseCache.getComputedStyle,
    runtime: {
      ...runtime,
      getComputedStyle: baseCache.getComputedStyle
    }
  };
}

export const WECHAT_COPY_TIMING_NAMES = {
  candidateCapture: 'easymde.wechat.copy.candidate.capture',
  candidateGeometry: 'easymde.wechat.copy.candidate.geometry',
  candidateRasterization: 'easymde.wechat.copy.candidate.rasterization',
  connectedPlainText: 'easymde.wechat.copy.connected-plain-text',
  copyTotal: 'easymde.wechat.copy.total',
  finalGeometry: 'easymde.wechat.copy.final-geometry',
  finalRawContextRefresh: 'easymde.wechat.copy.final-raw-context-refresh',
  finalSourceFreshness: 'easymde.wechat.copy.final-source-freshness',
  finalizeMarkup: 'easymde.wechat.copy.finalize-markup',
  geometryReadiness: 'easymde.wechat.copy.geometry-readiness',
  inlineStyles: 'easymde.wechat.copy.inline-styles',
  markupPreparation: 'easymde.wechat.copy.markup-preparation',
  outerHtml: 'easymde.wechat.copy.outer-html',
  replacement: 'easymde.wechat.copy.replacement',
  taskGeometryReadiness: 'easymde.wechat.copy.task-geometry-readiness',
  transitionReadiness: 'easymde.wechat.copy.transition-readiness'
} as const;

export function backgroundPreparationAbortError(): Error {
  const error = new Error('wechat-background-preparation-cancelled');
  error.name = 'AbortError';
  return error;
}

export function throwIfBackgroundPreparationAborted(signal?: AbortSignal): void {
  if (signal?.aborted) throw backgroundPreparationAbortError();
}

export function withTimeout<T>(
  promise: Promise<T>,
  timeoutMs: number,
  timeoutCode = 'wechat-clipboard-commit-timeout'
): Promise<T> {
  let timer: ReturnType<typeof setTimeout> | null = null;
  const timeout = new Promise<never>((_, reject) => {
    timer = setTimeout(() => {
      reject(new Error(timeoutCode));
    }, timeoutMs);
  });
  return Promise.race([promise, timeout]).finally(() => {
    if (null !== timer) {
      clearTimeout(timer);
      timer = null;
    }
  });
}

export function createSerializationYield(
  runtime: BrowserWechatClipboardRuntime,
  enabled: boolean,
  signal?: AbortSignal
): SerializationYield | null {
  if (!enabled) return null;

  let lastYieldAt = Date.now();
  let firstYield = true;
  const yieldToBrowser = (async () => {
    throwIfBackgroundPreparationAborted(signal);
    if (firstYield) {
      firstYield = false;
      await waitForBrowserTask(runtime);
      lastYieldAt = Date.now();
      throwIfBackgroundPreparationAborted(signal);
      return;
    }
    if (Date.now() - lastYieldAt < BACKGROUND_SERIALIZATION_YIELD_BUDGET_MS) {
      return;
    }
    await yieldMacrotask(runtime);
    lastYieldAt = Date.now();
    throwIfBackgroundPreparationAborted(signal);
  }) as SerializationYield;
  yieldToBrowser.shouldYield = () => firstYield || Date.now() - lastYieldAt >= BACKGROUND_SERIALIZATION_YIELD_BUDGET_MS;
  return yieldToBrowser;
}

export async function yieldSerializationBoundary(
  yieldToBrowser: SerializationYield | null,
  conversion: WechatPngConversionContext | undefined,
  signal?: AbortSignal
): Promise<void> {
  if (!yieldToBrowser?.shouldYield()) return;
  throwIfBackgroundPreparationAborted(signal);
  if (conversion) assertPngConversionCurrent(conversion);
  await yieldToBrowser();
  throwIfBackgroundPreparationAborted(signal);
  if (conversion) assertPngConversionCurrent(conversion);
}

export function createRasterizationYield(
  yieldToBrowser: SerializationYield | null,
  conversion: WechatPngConversionContext
): WechatVisualRasterizationYield | undefined {
  if (!yieldToBrowser) return undefined;
  return Object.assign(
    async (): Promise<void> => {
      await yieldSerializationBoundary(yieldToBrowser, conversion, conversion.signal);
    },
    { shouldYield: () => yieldToBrowser.shouldYield() }
  );
}

const macrotaskChannels = new WeakMap<
  Window,
  Readonly<{ port: MessagePort; queue: Array<() => void> }>
>();

function yieldMacrotask(runtime: BrowserWechatClipboardRuntime): Promise<void> {
  const browserWindow = runtime.document.defaultView;
  if (
    browserWindow &&
    'function' === typeof browserWindow.MessageChannel &&
    'function' === typeof browserWindow.setTimeout &&
    Function.prototype.toString.call(browserWindow.setTimeout).includes('[native code]')
  ) {
    let entry = macrotaskChannels.get(browserWindow);
    if (!entry) {
      const channel = new browserWindow.MessageChannel();
      const queue: Array<() => void> = [];
      channel.port1.onmessage = () => {
        const next = queue.shift();
        next?.();
      };
      entry = { port: channel.port2, queue };
      macrotaskChannels.set(browserWindow, entry);
    }
    return new Promise<void>((resolve) => {
      entry.queue.push(resolve);
      entry.port.postMessage(undefined);
    });
  }
  return waitForBrowserTask(runtime);
}

export function waitForBrowserTask(runtime: BrowserWechatClipboardRuntime): Promise<void> {
  const browserWindow = runtime.document.defaultView;
  return new Promise<void>((resolve) => {
    if (browserWindow) {
      browserWindow.setTimeout(resolve, 0);
    } else {
      setTimeout(resolve, 0);
    }
  });
}
