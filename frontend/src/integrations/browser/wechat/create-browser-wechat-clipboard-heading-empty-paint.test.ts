import { describe, expect, it, vi } from 'vitest';

import { createBrowserWechatClipboard } from './create-browser-wechat-clipboard';
import { EXPORT_TEXT_NORMALIZATIONS } from './wechat-clone-metadata';
import {
  connectedPlainText,
  serializeClipboardPayload,
  serializeClipboardPayloadSynchronously
} from './wechat-portable-serialization';
import { cssBoxShadowPaintIsVisible } from './wechat-pseudo-elements';

import {
  blobText,
  declaration,
  dispatchSuccessfulLegacyCopy,
  installClipboardTestEnvironment,
  prepareClipboard
} from './wechat-clipboard-test-fixtures';

class ClipboardItemStub {
  constructor(public payload: Record<string, Blob | PromiseLike<Blob>>) {}
}

function runtimeFor(
  styleFor: (element: Element, pseudoElement?: string) => CSSStyleDeclaration
) {
  return {
    blob: Blob,
    clipboardItem: ClipboardItemStub,
    document,
    getComputedStyle: styleFor,
    getSelection: window.getSelection.bind(window),
    pageOffset: () => ({ x: 0, y: 0 }),
    scrollTo: vi.fn(),
    write: async () => {}
  };
}

function mockPositiveRect(element: Element, width = 10, height = 10): void {
  Object.defineProperty(element, 'getBoundingClientRect', {
    configurable: true,
    value: () => ({ bottom: height, height, left: 0, right: width, top: 0, width, x: 0, y: 0 })
  });
}

describe('createBrowserWechatClipboard heading empty-paint transport', () => {
  installClipboardTestEnvironment();

  it('protects painted empty PHP heading .prefix and .suffix spans across sync/async and modern/legacy paths', async () => {
    const preview = document.createElement('article');
    preview.setAttribute('data-easymde-preview-html-sink', '1');
    preview.innerHTML = [
      '<h1 class="crosshair"><span class="prefix"></span><span class="content">Crosshair</span><span class="suffix"></span></h1>',
      '<h2 class="shadow-only"><span class="prefix"></span><span class="content">Shadow</span><span class="suffix"></span></h2>',
      '<h3 class="border-only"><span class="prefix"></span><span class="content">Border</span><span class="suffix"></span></h3>',
      '<h4 class="gradient"><span class="prefix"></span><span class="content">Gradient</span><span class="suffix"></span></h4>'
    ].join('');
    const sourceMarkup = preview.innerHTML;
    const sourceText = 'Crosshair\nShadow\nBorder\nGradient';
    Object.defineProperty(preview, 'innerText', { configurable: true, value: sourceText });
    preview.querySelectorAll('span.prefix, span.suffix').forEach((span) => {
      mockPositiveRect(span, 3, 3);
    });

    const styleFor = (element: Element, pseudoElement?: string): CSSStyleDeclaration => {
      if (pseudoElement) return declaration({ content: 'none' });
      if ('SPAN' === element.tagName && (element.classList.contains('prefix') || element.classList.contains('suffix'))) {
        const headingClass = element.parentElement?.className ?? '';
        if ('crosshair' === headingClass) {
          return declaration({
            'background-color': 'rgb(0, 0, 0)',
            'box-shadow': '3px 0 rgb(0, 0, 0), 0 3px rgb(0, 0, 0), -3px 0 rgb(0, 0, 0), 0 -3px rgb(0, 0, 0)',
            display: 'inline-block',
            height: '3px',
            opacity: '1',
            visibility: 'visible',
            width: '3px'
          });
        }
        if ('shadow-only' === headingClass) {
          return declaration({
            'background-color': 'rgba(0, 0, 0, 0)',
            'box-shadow': '0 2px 0 currentColor',
            color: 'rgb(17, 24, 39)',
            display: 'inline-block',
            height: '4px',
            opacity: '1',
            visibility: 'visible',
            width: '8px'
          });
        }
        if ('border-only' === headingClass) {
          return declaration({
            'background-color': 'rgba(0, 0, 0, 0)',
            'border-bottom-color': 'rgb(0, 0, 0)',
            'border-bottom-style': 'solid',
            'border-bottom-width': '1px',
            display: 'inline-block',
            height: '4px',
            opacity: '1',
            visibility: 'visible',
            width: '12px'
          });
        }
        return declaration({
          'background-color': 'rgba(0, 0, 0, 0)',
          'background-image': 'linear-gradient(90deg, rgb(1, 2, 3), rgb(4, 5, 6))',
          display: 'inline-block',
          height: '6px',
          opacity: '1',
          visibility: 'visible',
          width: '24px'
        });
      }
      if ('SPAN' === element.tagName) return declaration({ display: 'inline', visibility: 'visible' });
      return declaration({ display: 'block', visibility: 'visible' });
    };

    const runtime = runtimeFor(styleFor);
    const asyncPayload = await serializeClipboardPayload(preview, runtime, new Map());
    const syncPayload = serializeClipboardPayloadSynchronously(preview, runtime);
    expect(syncPayload).toEqual(asyncPayload);
    expect(asyncPayload.text).toBe(sourceText);

    const modernWrites: unknown[] = [];
    const modern = createBrowserWechatClipboard({
      ...runtime,
      write: async (items) => {
        modernWrites.push(items);
      }
    });
    await expect(modern.copy(preview)).resolves.toEqual({ method: 'clipboard', status: 'copied' });
    const modernItem = (modernWrites[0] as ClipboardItemStub[])[0];
    const modernHtmlBlob = modernItem?.payload['text/html'];
    const modernTextBlob = modernItem?.payload['text/plain'];
    if (!modernHtmlBlob || !modernTextBlob) throw new Error('missing modern clipboard payload');
    const modernHtml = await blobText(modernHtmlBlob);
    const modernText = await blobText(modernTextBlob);
    expect(modernHtml).toBe(asyncPayload.html);
    expect(modernText).toBe(sourceText);

    const holder = document.createElement('div');
    holder.innerHTML = modernHtml;
    ['h1', 'h2', 'h3', 'h4'].forEach((tag) => {
      const heading = holder.querySelector(tag);
      expect(heading?.querySelector(':scope > span:nth-child(1)')?.textContent, `${tag} prefix`).toBe('\u2060');
      expect(heading?.querySelector(':scope > span:nth-child(3)')?.textContent, `${tag} suffix`).toBe('\u2060');
    });

    let legacyHtml = '';
    const originalExecCommand = Object.getOwnPropertyDescriptor(document, 'execCommand');
    Object.defineProperty(document, 'execCommand', {
      configurable: true,
      value: vi.fn(() => {
        legacyHtml = document.querySelector('.easymde-copy-sandbox')?.innerHTML ?? '';
        dispatchSuccessfulLegacyCopy();
        return true;
      })
    });
    try {
      const legacy = createBrowserWechatClipboard({
        ...runtime,
        clipboardItem: null,
        write: null
      });
      await prepareClipboard(legacy, preview);
      await expect(legacy.copy(preview)).resolves.toEqual({ method: 'legacy', status: 'copied' });
      expect(legacyHtml).toBe(modernHtml);
      expect(preview.innerHTML).toBe(sourceMarkup);
    } finally {
      if (originalExecCommand) Object.defineProperty(document, 'execCommand', originalExecCommand);
      else delete (document as unknown as { execCommand?: unknown }).execCommand;
    }
  });

  it('excludes transparent, hidden, zero-size, malformed, non-H1-H4, and special-layout .prefix/.suffix spans', async () => {
    const preview = document.createElement('article');
    preview.setAttribute('data-easymde-preview-html-sink', '1');
    preview.innerHTML = [
      '<h2 class="transparent-shadow"><span class="prefix"></span><span class="content">Transparent shadow</span><span class="suffix"></span></h2>',
      '<h2 class="zero-shadow"><span class="prefix"></span><span class="content">Zero shadow</span><span class="suffix"></span></h2>',
      '<h2 class="border-none"><span class="prefix"></span><span class="content">Border none</span><span class="suffix"></span></h2>',
      '<h2 class="opacity-zero"><span class="prefix"></span><span class="content">Opacity zero</span><span class="suffix"></span></h2>',
      '<h2 class="zero-rect"><span class="prefix"></span><span class="content">Zero rect</span><span class="suffix"></span></h2>',
      '<h2 class="nonempty-prefix"><span class="prefix">P</span><span class="content">Nonempty</span><span class="suffix"></span></h2>',
      '<h2 class="extra-class"><span class="prefix extra"></span><span class="content">Extra</span><span class="suffix"></span></h2>',
      '<h5 class="h5-heading"><span class="prefix"></span><span class="content">H5</span><span class="suffix"></span></h5>',
      '<div class="katex"><h2 class="special-layout"><span class="prefix"></span><span class="content">Math</span><span class="suffix"></span></h2></div>'
    ].join('');
    const sourceText =
      'Transparent shadow\nZero shadow\nBorder none\nOpacity zero\nZero rect\nPNonempty\nExtra\nH5\nMath';
    Object.defineProperty(preview, 'innerText', { configurable: true, value: sourceText });
    preview.querySelectorAll('span.prefix, span.suffix').forEach((span) => {
      if ('zero-rect' === span.parentElement?.className) mockPositiveRect(span, 0, 4);
      else mockPositiveRect(span, 4, 4);
    });

    const styleFor = (element: Element, pseudoElement?: string): CSSStyleDeclaration => {
      if (pseudoElement) return declaration({ content: 'none' });
      if ('SPAN' === element.tagName && (element.classList.contains('prefix') || element.classList.contains('suffix'))) {
        const cls = element.parentElement?.className ?? '';
        if ('transparent-shadow' === cls) {
          return declaration({
            'background-color': 'rgba(0, 0, 0, 0)',
            'box-shadow': '3px 0 rgba(0, 0, 0, 0)',
            display: 'inline-block',
            height: '4px',
            opacity: '1',
            visibility: 'visible',
            width: '4px'
          });
        }
        if ('zero-shadow' === cls) {
          return declaration({
            'background-color': 'rgba(0, 0, 0, 0)',
            'box-shadow': '0 0 0 0 rgb(0, 0, 0)',
            display: 'inline-block',
            height: '4px',
            opacity: '1',
            visibility: 'visible',
            width: '4px'
          });
        }
        if ('border-none' === cls) {
          return declaration({
            'background-color': 'rgba(0, 0, 0, 0)',
            'border-top-color': 'rgb(0, 0, 0)',
            'border-top-style': 'none',
            'border-top-width': '2px',
            display: 'inline-block',
            height: '4px',
            opacity: '1',
            visibility: 'visible',
            width: '4px'
          });
        }
        if ('opacity-zero' === cls) {
          return declaration({
            'background-color': 'rgb(0, 0, 0)',
            display: 'inline-block',
            height: '4px',
            opacity: '0',
            visibility: 'visible',
            width: '4px'
          });
        }
        if ('nonempty-prefix' === cls && element.classList.contains('suffix')) {
          return declaration({
            'background-color': 'rgba(0, 0, 0, 0)',
            display: 'inline-block',
            height: '4px',
            opacity: '1',
            visibility: 'visible',
            width: '4px'
          });
        }
        return declaration({
          'background-color': 'rgb(0, 0, 0)',
          display: 'inline-block',
          height: '4px',
          opacity: '1',
          visibility: 'visible',
          width: '4px'
        });
      }
      return declaration({ display: 'block', visibility: 'visible' });
    };

    const payload = await serializeClipboardPayload(preview, runtimeFor(styleFor), new Map());
    const holder = document.createElement('div');
    holder.innerHTML = payload.html;
    // Only the empty .suffix inside extra-class fails template check; none should get U+2060
    expect(holder.textContent).not.toContain('\u2060');
    expect(payload.text).toBe(sourceText);
  });

  it('protects normal-flow block and inline-block H1-H4 ::before and ::after including percentage bars with sync/async and modern/legacy parity', async () => {
    const preview = document.createElement('article');
    preview.setAttribute('data-easymde-preview-html-sink', '1');
    preview.innerHTML = [
      '<h2 class="bars">Bars</h2>',
      '<h3 class="leaf">Leaf</h3>',
      '<h3 class="badge">Badge</h3>',
      '<h4 class="pink-bar">Pink bar</h4>',
      '<h1 class="shadow-before">Shadow before</h1>'
    ].join('');
    const sourceMarkup = preview.innerHTML;
    const sourceText = 'Bars\nLeaf\nBadge\nPink bar\nShadow before';
    Object.defineProperty(preview, 'innerText', { configurable: true, value: sourceText });

    const isMirrorElement = (element: Element): boolean => !preview.contains(element);
    const styleFor = (element: Element, pseudoElement?: string): CSSStyleDeclaration => {
      const cls = element.className;
      if (!pseudoElement) return declaration({ display: 'block', visibility: 'visible' });
      if ('bars' === cls && ('::before' === pseudoElement || '::after' === pseudoElement)) {
        const edge = '::before' === pseudoElement ? 'top' : 'bottom';
        return declaration({
          [`border-${edge}-color`]: 'rgb(0, 0, 0)',
          [`border-${edge}-style`]: 'solid',
          [`border-${edge}-width`]: '1px',
          content: '" "',
          display: 'block',
          float: '::before' === pseudoElement ? 'left' : 'right',
          height: '1px',
          opacity: '1',
          position: 'static',
          visibility: 'visible',
          // Live layout computes 90% of a wide desktop heading as 480px (>320px),
          // while the raw display:none semantic mirror preserves `90%`.
          width: isMirrorElement(element) ? '90%' : '480px'
        });
      }
      if ('leaf' === cls && '::before' === pseudoElement) {
        return declaration({
          'background-color': 'rgb(43, 174, 133)',
          'border-radius': '0px 10px',
          content: '""',
          display: 'inline-block',
          height: '12px',
          opacity: '1',
          position: 'static',
          visibility: 'visible',
          width: '12px'
        });
      }
      if ('badge' === cls && '::before' === pseudoElement) {
        return declaration({
          'background-image': 'linear-gradient(135deg, rgb(30, 128, 255), rgb(0, 194, 255))',
          content: '""',
          display: 'inline-block',
          height: '14px',
          opacity: '1',
          position: 'relative',
          visibility: 'visible',
          width: '14px'
        });
      }
      if ('pink-bar' === cls && '::before' === pseudoElement) {
        return declaration({
          'background-color': 'rgb(255, 105, 180)',
          content: '""',
          display: 'inline-block',
          height: '14px',
          opacity: '1',
          position: 'static',
          visibility: 'visible',
          width: '4px'
        });
      }
      if ('shadow-before' === cls && '::before' === pseudoElement) {
        return declaration({
          'background-color': 'rgba(0, 0, 0, 0)',
          'box-shadow': '2px 2px 0 rgb(10, 20, 30)',
          content: '""',
          display: 'inline-block',
          height: '6px',
          opacity: '1',
          position: 'static',
          visibility: 'visible',
          width: '6px'
        });
      }
      return declaration({ content: 'none' });
    };

    const runtime = runtimeFor(styleFor);
    const asyncPayload = await serializeClipboardPayload(preview, runtime, new Map());
    const syncPayload = serializeClipboardPayloadSynchronously(preview, runtime);
    expect(syncPayload).toEqual(asyncPayload);
    expect(asyncPayload.text).toBe(sourceText);

    const holder = document.createElement('div');
    holder.innerHTML = asyncPayload.html;

    const barsHeading = holder.querySelector('h2');
    const barMarkers = [...(barsHeading?.querySelectorAll(':scope > span[aria-hidden="true"]') ?? [])];
    expect(barMarkers).toHaveLength(2);
    barMarkers.forEach((marker) => {
      expect(marker.textContent).toBe('\u2060');
      expect(marker.getAttribute('style')).toContain('width:90%');
      expect(marker.getAttribute('style')).toContain('height:1px');
    });

    const leafMarker = holder.querySelectorAll('h3')[0]?.querySelector(':scope > span[aria-hidden="true"]');
    expect(leafMarker?.textContent).toBe('\u2060');
    expect(leafMarker?.getAttribute('style')).toContain('display:inline-block');

    const badgeMarker = holder.querySelectorAll('h3')[1]?.querySelector(':scope > span[aria-hidden="true"]');
    expect(badgeMarker?.textContent).toBe('\u2060');
    expect(badgeMarker?.getAttribute('style')).toContain('linear-gradient');

    const pinkBarMarker = holder.querySelector('h4')?.querySelector(':scope > span[aria-hidden="true"]');
    expect(pinkBarMarker?.textContent).toBe('\u2060');
    expect(pinkBarMarker?.getAttribute('style')).toContain('background-color:rgb(255, 105, 180)');

    const shadowBeforeMarker = holder.querySelector('h1')?.querySelector(':scope > span[aria-hidden="true"]');
    expect(shadowBeforeMarker?.textContent).toBe('\u2060');
    expect(shadowBeforeMarker?.getAttribute('style')).toContain('box-shadow:2px 2px 0 rgb(10, 20, 30)');

    const modernWrites: unknown[] = [];
    const modern = createBrowserWechatClipboard({
      ...runtime,
      write: async (items) => {
        modernWrites.push(items);
      }
    });
    await expect(modern.copy(preview)).resolves.toEqual({ method: 'clipboard', status: 'copied' });
    const modernItem = (modernWrites[0] as ClipboardItemStub[])[0];
    const modernHtmlBlob = modernItem?.payload['text/html'];
    const modernTextBlob = modernItem?.payload['text/plain'];
    if (!modernHtmlBlob || !modernTextBlob) throw new Error('missing modern pseudo payload');
    const modernHtml = await blobText(modernHtmlBlob);
    expect(modernHtml).toBe(asyncPayload.html);
    expect(await blobText(modernTextBlob)).toBe(sourceText);

    let legacyHtml = '';
    const originalExecCommand = Object.getOwnPropertyDescriptor(document, 'execCommand');
    Object.defineProperty(document, 'execCommand', {
      configurable: true,
      value: vi.fn(() => {
        legacyHtml = document.querySelector('.easymde-copy-sandbox')?.innerHTML ?? '';
        dispatchSuccessfulLegacyCopy();
        return true;
      })
    });
    try {
      const legacy = createBrowserWechatClipboard({
        ...runtime,
        clipboardItem: null,
        write: null
      });
      await prepareClipboard(legacy, preview);
      await expect(legacy.copy(preview)).resolves.toEqual({ method: 'legacy', status: 'copied' });
      expect(legacyHtml).toBe(modernHtml);
      expect(preview.innerHTML).toBe(sourceMarkup);
    } finally {
      if (originalExecCommand) Object.defineProperty(document, 'execCommand', originalExecCommand);
      else delete (document as unknown as { execCommand?: unknown }).execCommand;
    }
  });

  it('rejects negative H1-H4 ::before/::after cases including transparent, hidden, zero-size, inline, absolute, textual, non-heading, root, and special layout', async () => {
    const preview = document.createElement('article');
    preview.setAttribute('data-easymde-preview-html-sink', '1');
    preview.innerHTML = [
      '<h3 class="inline-display">Inline</h3>',
      '<h3 class="transparent-shadow">Transparent shadow</h3>',
      '<h3 class="zero-shadow">Zero shadow</h3>',
      '<h3 class="border-hidden">Border hidden</h3>',
      '<h3 class="absolute-before">Absolute</h3>',
      '<h3 class="fixed-before">Fixed</h3>',
      '<h3 class="sticky-before">Sticky</h3>',
      '<h3 class="opacity-zero">Opacity</h3>',
      '<h3 class="hidden-before">Hidden</h3>',
      '<h3 class="zero-size">Zero</h3>',
      '<h3 class="oversized-px">Oversized</h3>',
      '<h3 class="textual-before">Textual</h3>',
      '<h5 class="h5-before">H5</h5>',
      '<p class="p-before">Paragraph</p>',
      '<div class="katex"><h3 class="katex-before">Math</h3></div>'
    ].join('');
    const sourceText =
      'Inline\nTransparent shadow\nZero shadow\nBorder hidden\nAbsolute\nFixed\nSticky\nOpacity\nHidden\nZero\nOversized\nTextual\nH5\nParagraph\nMath';
    Object.defineProperty(preview, 'innerText', { configurable: true, value: sourceText });

    const styleFor = (element: Element, pseudoElement?: string): CSSStyleDeclaration => {
      if (!pseudoElement) return declaration({ display: 'block', visibility: 'visible' });
      if ('::before' !== pseudoElement) return declaration({ content: 'none' });
      const cls = element.className;
      if (element === preview) {
        return declaration({
          'background-color': 'rgb(1, 2, 3)',
          content: '""',
          display: 'inline-block',
          height: '10px',
          opacity: '1',
          position: 'static',
          visibility: 'visible',
          width: '10px'
        });
      }
      if ('inline-display' === cls) {
        return declaration({
          'background-color': 'rgb(1, 2, 3)',
          content: '""',
          display: 'inline',
          height: '10px',
          opacity: '1',
          position: 'static',
          visibility: 'visible',
          width: '10px'
        });
      }
      if ('transparent-shadow' === cls) {
        return declaration({
          'background-color': 'rgba(0, 0, 0, 0)',
          'box-shadow': '2px 2px rgba(0, 0, 0, 0)',
          content: '""',
          display: 'inline-block',
          height: '10px',
          opacity: '1',
          position: 'static',
          visibility: 'visible',
          width: '10px'
        });
      }
      if ('zero-shadow' === cls) {
        return declaration({
          'background-color': 'rgba(0, 0, 0, 0)',
          'box-shadow': '0 0 0 0 rgb(1, 2, 3)',
          content: '""',
          display: 'inline-block',
          height: '10px',
          opacity: '1',
          position: 'static',
          visibility: 'visible',
          width: '10px'
        });
      }
      if ('border-hidden' === cls) {
        return declaration({
          'background-color': 'rgba(0, 0, 0, 0)',
          'border-top-color': 'rgb(1, 2, 3)',
          'border-top-style': 'hidden',
          'border-top-width': '2px',
          content: '""',
          display: 'inline-block',
          height: '10px',
          opacity: '1',
          position: 'static',
          visibility: 'visible',
          width: '10px'
        });
      }
      if ('absolute-before' === cls || 'fixed-before' === cls || 'sticky-before' === cls) {
        return declaration({
          'background-color': 'rgb(1, 2, 3)',
          content: '""',
          display: 'inline-block',
          height: '10px',
          opacity: '1',
          position: cls.replace('-before', ''),
          visibility: 'visible',
          width: '10px'
        });
      }
      if ('opacity-zero' === cls || 'hidden-before' === cls || 'zero-size' === cls || 'oversized-px' === cls) {
        return declaration({
          'background-color': 'rgb(1, 2, 3)',
          content: '""',
          display: 'inline-block',
          height: 'zero-size' === cls ? '0px' : '10px',
          opacity: 'opacity-zero' === cls ? '0' : '1',
          position: 'static',
          visibility: 'hidden-before' === cls ? 'hidden' : 'visible',
          width: 'oversized-px' === cls ? '400px' : '10px'
        });
      }
      if ('textual-before' === cls) {
        return declaration({
          'background-color': 'rgb(1, 2, 3)',
          content: '"#"',
          display: 'inline-block',
          height: '10px',
          opacity: '1',
          position: 'static',
          visibility: 'visible',
          width: '10px'
        });
      }
      if ('h5-before' === cls || 'p-before' === cls || 'katex-before' === cls) {
        return declaration({
          'background-color': 'rgb(1, 2, 3)',
          content: '""',
          display: 'inline-block',
          height: '10px',
          opacity: '1',
          position: 'static',
          visibility: 'visible',
          width: '10px'
        });
      }
      return declaration({ content: 'none' });
    };

    const payload = await serializeClipboardPayload(preview, runtimeFor(styleFor), new Map());
    const holder = document.createElement('div');
    holder.innerHTML = payload.html;
    expect(holder.textContent).not.toContain('\u2060');
    expect(payload.text).toBe(sourceText);

    // Also verify a root heading itself is excluded from pseudo U+2060 transport.
    const rootHeading = document.createElement('h2');
    rootHeading.setAttribute('data-easymde-preview-html-sink', '1');
    rootHeading.textContent = 'Root heading';
    Object.defineProperty(rootHeading, 'innerText', { configurable: true, value: 'Root heading' });
    const rootPayload = await serializeClipboardPayload(
      rootHeading,
      runtimeFor((element, pseudoElement) => {
        if (!pseudoElement) return declaration({ display: 'block', visibility: 'visible' });
        if (element === rootHeading && '::before' === pseudoElement) {
          return declaration({
            'background-color': 'rgb(1, 2, 3)',
            content: '""',
            display: 'inline-block',
            height: '10px',
            opacity: '1',
            position: 'static',
            visibility: 'visible',
            width: '10px'
          });
        }
        return declaration({ content: 'none' });
      }),
      new Map()
    );
    expect(rootPayload.html).not.toContain('\u2060');
  });

  it('invalidates warm preparation when H1-H4 ::before visibility, .prefix visibility, or raw pseudo percentage width changes', async () => {
    const preview = document.createElement('article');
    preview.setAttribute('data-easymde-preview-html-sink', '1');
    preview.innerHTML =
      '<h2 class="target"><span class="prefix"></span><span class="content">Heading</span><span class="suffix"></span></h2>';
    Object.defineProperty(preview, 'innerText', { configurable: true, value: 'Heading' });
    const prefix = preview.querySelector('span.prefix');
    if (!prefix) throw new Error('missing prefix fixture');
    mockPositiveRect(prefix, 3, 3);

    let beforeVisibility: 'hidden' | 'visible' = 'hidden';
    let prefixVisibility: 'hidden' | 'visible' = 'hidden';
    let mirrorWidth = '90%';

    const isMirrorElement = (element: Element): boolean => !preview.contains(element);
    const writes: unknown[] = [];
    const clipboard = createBrowserWechatClipboard({
      blob: Blob,
      clipboardItem: ClipboardItemStub,
      document,
      getComputedStyle: (element, pseudoElement) => {
        if (pseudoElement) {
          if ('::before' === pseudoElement && 'H2' === element.tagName) {
            return declaration({
              'border-top-color': 'rgb(0, 0, 0)',
              'border-top-style': 'solid',
              'border-top-width': '1px',
              content: '" "',
              display: 'block',
              height: '1px',
              opacity: '1',
              position: 'static',
              visibility: beforeVisibility,
              width: isMirrorElement(element) ? mirrorWidth : '480px'
            });
          }
          return declaration({ content: 'none' });
        }
        if ('SPAN' === element.tagName && element.classList.contains('prefix')) {
          return declaration({
            'background-color': 'rgb(0, 0, 0)',
            display: 'inline-block',
            height: '3px',
            opacity: '1',
            visibility: prefixVisibility,
            width: '3px'
          });
        }
        return declaration({ display: 'block', visibility: 'visible' });
      },
      getSelection: window.getSelection.bind(window),
      pageOffset: () => ({ x: 0, y: 0 }),
      scrollTo: vi.fn(),
      write: async (items) => {
        writes.push(items);
      }
    });

    const copyHtml = async (): Promise<string> => {
      await expect(clipboard.copy(preview)).resolves.toEqual({ method: 'clipboard', status: 'copied' });
      const item = (writes.at(-1) as ClipboardItemStub[])[0];
      const htmlBlob = item?.payload['text/html'];
      if (!htmlBlob) throw new Error('missing prepared html payload');
      return blobText(htmlBlob);
    };

    // 1. Warm with both hidden -> neither protected.
    await prepareClipboard(clipboard, preview);
    const initialHtml = await copyHtml();
    expect(initialHtml).not.toContain('\u2060');

    // 2. Flip H2 ::before visibility -> cache invalidated, ::before protected with width:90%.
    beforeVisibility = 'visible';
    const withBeforeHtml = await copyHtml();
    expect(withBeforeHtml).toContain('width:90%');
    expect(withBeforeHtml).toContain('\u2060');

    // 3. Re-warm, then change raw pseudo percentage width from 90% to 60% -> cache invalidated.
    await prepareClipboard(clipboard, preview);
    mirrorWidth = '60%';
    const resizedBeforeHtml = await copyHtml();
    expect(resizedBeforeHtml).toContain('width:60%');

    // 4. Re-warm, then flip .prefix visibility -> cache invalidated and .prefix also receives U+2060.
    await prepareClipboard(clipboard, preview);
    prefixVisibility = 'visible';
    const withPrefixHtml = await copyHtml();
    const holder = document.createElement('div');
    holder.innerHTML = withPrefixHtml;
    const h2 = holder.querySelector('h2');
    expect(h2?.querySelector(':scope > span[aria-hidden="true"]')?.textContent).toBe('\u2060');
    expect(h2?.querySelectorAll(':scope > span')[1]?.textContent).toBe('\u2060');
  });

  it('restores registered U+2060 transport nodes on both plain-text success and thrown error', () => {
    const source = document.createElement('article');
    source.innerHTML = '<h2>Title</h2>';
    Object.defineProperty(source, 'innerText', { configurable: true, value: 'Title' });

    const root = document.createElement('article');
    const heading = document.createElement('h2');
    const marker = document.createElement('span');
    marker.setAttribute('aria-hidden', 'true');
    const markerText = document.createTextNode('\u2060');
    marker.appendChild(markerText);
    const prefix = document.createElement('span');
    const prefixText = document.createTextNode('\u2060');
    prefix.appendChild(prefixText);
    heading.append(marker, prefix, document.createTextNode('Title'));
    root.appendChild(heading);

    EXPORT_TEXT_NORMALIZATIONS.set(
      root,
      new Map([
        [markerText, { original: '', encoded: '\u2060' }],
        [prefixText, { original: '', encoded: '\u2060' }]
      ])
    );

    const observedDuringRead: string[] = [];
    Object.defineProperty(root, 'innerText', {
      configurable: true,
      get: () => {
        observedDuringRead.push(markerText.nodeValue ?? '', prefixText.nodeValue ?? '');
        return 'Title';
      }
    });

    expect(connectedPlainText(root, source)).toBe('Title');
    expect(observedDuringRead).toEqual(['', '']);
    expect(markerText.nodeValue).toBe('\u2060');
    expect(prefixText.nodeValue).toBe('\u2060');

    Object.defineProperty(root, 'innerText', {
      configurable: true,
      get: () => {
        throw new Error('forced-inner-text-failure');
      }
    });
    expect(() => connectedPlainText(root, source)).toThrow('forced-inner-text-failure');
    expect(markerText.nodeValue).toBe('\u2060');
    expect(prefixText.nodeValue).toBe('\u2060');
  });

  it('evaluates CSS box-shadow paint visibility strictly', () => {
    expect(cssBoxShadowPaintIsVisible('3px 0 #000, 0 3px #000, -3px 0 #000, 0 -3px #000')).toBe(true);
    expect(cssBoxShadowPaintIsVisible('inset 0 1px 0 rgb(1, 2, 3)')).toBe(true);
    expect(cssBoxShadowPaintIsVisible('0 2px currentColor', 'rgb(10, 20, 30)')).toBe(true);
    expect(cssBoxShadowPaintIsVisible('0 2px', 'rgb(10, 20, 30)')).toBe(true);
    expect(cssBoxShadowPaintIsVisible('0 0 0 0 #000, 1px 0 rgb(1, 2, 3)')).toBe(true);

    expect(cssBoxShadowPaintIsVisible('none')).toBe(false);
    expect(cssBoxShadowPaintIsVisible('')).toBe(false);
    expect(cssBoxShadowPaintIsVisible('0 0 0 0 #000')).toBe(false);
    expect(cssBoxShadowPaintIsVisible('0 0 0 -2px #000')).toBe(false);
    expect(cssBoxShadowPaintIsVisible('0 0 0 2px #000')).toBe(true);
    expect(cssBoxShadowPaintIsVisible('inset 0 0 0 -2px #000')).toBe(false);
    expect(cssBoxShadowPaintIsVisible('inset 0 0 0 2px #000')).toBe(true);
    expect(cssBoxShadowPaintIsVisible('3px 0 transparent')).toBe(false);
    expect(cssBoxShadowPaintIsVisible('3px 0 rgba(0, 0, 0, 0)')).toBe(false);
    expect(cssBoxShadowPaintIsVisible('3px 0 rgb(0 0 0 / 0)')).toBe(false);
    expect(cssBoxShadowPaintIsVisible('0 2px currentColor', 'rgba(0, 0, 0, 0)')).toBe(false);
    expect(cssBoxShadowPaintIsVisible('0 2px -1px #000')).toBe(false);
    expect(cssBoxShadowPaintIsVisible('3 0 #000')).toBe(false);
    expect(cssBoxShadowPaintIsVisible('3px 0 rgb(0, 0, 0')).toBe(false);
  });
});
