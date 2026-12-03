import { describe, expect, it, vi } from 'vitest';

import { createBrowserWechatClipboard } from './create-browser-wechat-clipboard';
import { serializeClipboardPayloadSynchronously } from './wechat-portable-serialization';

import {
  blobText,
  computedStyle,
  declaration,
  installClipboardTestEnvironment,
  mockStyleRuntime,
  prepareClipboard
} from './wechat-clipboard-test-fixtures';

describe('createBrowserWechatClipboard', () => {
  installClipboardTestEnvironment();

  it('centers theme overlays when computed background positions are percentages', async () => {
    const writes: unknown[] = [];
    class ClipboardItemStub { constructor(public payload: Record<string, Blob | PromiseLike<Blob>>) {  }  }
    const preview = document.createElement('article');
    preview.setAttribute('data-easymde-preview-html-sink', '1');
    preview.innerHTML = '<h1 dir="rtl">Theme heading</h1>';
    Object.defineProperty(preview, 'innerText', { configurable: true, value: 'Theme heading' });
    const imageUrl = new URL('/assets/images/fullstack-blue-h2.png', document.baseURI).href;
    const fetch = vi.fn(
      async () =>
        ({ ok: true, blob: async () => new window.Blob(['theme image'], { type: 'image/png' }) }) as unknown as Response
    );
    const clipboard = createBrowserWechatClipboard({
      blob: window.Blob,
      clipboardItem: ClipboardItemStub,
      document,
      fetch,
      getComputedStyle: (element, pseudoElement) => {
        if ('H1' === element.tagName && !pseudoElement) {
          return declaration({
            display: 'block',
            direction: 'rtl',
            position: 'relative',
            width: '100px',
            height: '40px',
            background: `url("${imageUrl}") 50% 50% / 20px 20px no-repeat`,
            'background-image': `url("${imageUrl}")`,
            'background-position': '50% 50%',
            'background-size': '20px 20px'
          });
        }
        return computedStyle(element, pseudoElement);
      },
      getSelection: window.getSelection.bind(window),
      scrollTo: vi.fn(),
      write: async (items) => {
        writes.push(items);
      },
      pageOffset: () => ({ x: 0, y: 0 })
    });

    await expect(clipboard.copy(preview)).resolves.toEqual({ method: 'clipboard', status: 'copied' });
    const item = (writes[0] as ClipboardItemStub[])[0];
    const htmlBlob = item?.payload['text/html'];
    if (!htmlBlob) throw new Error('clipboard html missing');
    const holder = document.createElement('div');
    holder.innerHTML = await blobText(htmlBlob);
    const carrier = holder.querySelector('h1 > span[aria-hidden="true"]');
    const carrierStyle = carrier?.firstElementChild?.getAttribute('style') ?? '';
    const imageStyle = carrier?.querySelector('img')?.getAttribute('style') ?? '';
    expect(carrierStyle).toContain('display:flex');
    expect(carrierStyle).toContain('direction:ltr');
    expect(carrierStyle).toContain('justify-content:center');
    expect(carrierStyle).toContain('align-items:center');
    expect(carrierStyle).toContain('height:40px');
    expect(carrier?.getAttribute('style')).toContain('margin-bottom:0px');
    expect(carrierStyle).toContain('overflow:visible');
    expect(carrierStyle).not.toContain('line-height:0');
    expect(imageStyle).toContain('width:20px');
    expect(imageStyle).toContain('height:20px');
    expect(imageStyle).not.toContain('position:absolute');
    expect(imageStyle).not.toContain('z-index:');
    expect(imageStyle).not.toContain('transform:');
    expect(holder.querySelector('h1')?.getAttribute('dir')).toBe('rtl');
    expect(fetch).toHaveBeenCalledOnce();
  });

  it('applies CSS single-value background-position defaults to both axes', async () => {
    const writes: unknown[] = [];
    class ClipboardItemStub { constructor(public payload: Record<string, Blob | PromiseLike<Blob>>) {  }  }
    const preview = document.createElement('article');
    preview.setAttribute('data-easymde-preview-html-sink', '1');
    preview.innerHTML = '<h3>Theme heading</h3>';
    Object.defineProperty(preview, 'innerText', { configurable: true, value: 'Theme heading' });
    const imageUrl = new URL('/assets/images/fullstack-blue-h3.png', document.baseURI).href;
    const fetch = vi.fn(
      async () =>
        ({ ok: true, blob: async () => new window.Blob(['theme image'], { type: 'image/png' }) }) as unknown as Response
    );
    const clipboard = createBrowserWechatClipboard({
      blob: window.Blob,
      clipboardItem: ClipboardItemStub,
      document,
      fetch,
      getComputedStyle: (element, pseudoElement) => {
        if ('H3' === element.tagName && !pseudoElement) {
          return declaration({
            display: 'block',
            position: 'relative',
            width: '100px',
            height: '40px',
            background: `url("${imageUrl}") center / 30px 30px no-repeat`,
            'background-image': `url("${imageUrl}")`,
            'background-position': 'center',
            'background-size': '30px 30px'
          });
        }
        return computedStyle(element, pseudoElement);
      },
      getSelection: window.getSelection.bind(window),
      scrollTo: vi.fn(),
      write: async (items) => {
        writes.push(items);
      },
      pageOffset: () => ({ x: 0, y: 0 })
    });

    await expect(clipboard.copy(preview)).resolves.toEqual({ method: 'clipboard', status: 'copied' });
    const item = (writes[0] as ClipboardItemStub[])[0];
    const htmlBlob = item?.payload['text/html'];
    if (!htmlBlob) throw new Error('clipboard html missing');
    const holder = document.createElement('div');
    holder.innerHTML = await blobText(htmlBlob);
    const carrier = holder.querySelector('h3 > span[aria-hidden="true"]');
    const carrierStyle = carrier?.firstElementChild?.getAttribute('style') ?? '';
    const imageStyle = carrier?.querySelector('img')?.getAttribute('style') ?? '';
    expect(carrierStyle).toContain('display:flex');
    expect(carrierStyle).toContain('justify-content:center');
    expect(carrierStyle).toContain('align-items:center');
    expect(carrierStyle).toContain('height:40px');
    expect(carrier?.getAttribute('style')).toContain('margin-bottom:0px');
    expect(imageStyle).toContain('width:30px');
    expect(imageStyle).toContain('height:30px');
    expect(imageStyle).not.toContain('position:absolute');
    expect(imageStyle).not.toContain('transform:');
    expect(fetch).toHaveBeenCalledOnce();
  });

  it('preserves a two-value background-position with only horizontal centering', async () => {
    const writes: unknown[] = [];
    class ClipboardItemStub { constructor(public payload: Record<string, Blob | PromiseLike<Blob>>) {  }  }
    const preview = document.createElement('article');
    preview.setAttribute('data-easymde-preview-html-sink', '1');
    preview.innerHTML = '<h4>Theme heading</h4>';
    Object.defineProperty(preview, 'innerText', { configurable: true, value: 'Theme heading' });
    const imageUrl = new URL('/assets/images/fullstack-blue-h4.png', document.baseURI).href;
    const fetch = vi.fn(
      async () =>
        ({ ok: true, blob: async () => new window.Blob(['theme image'], { type: 'image/png' }) }) as unknown as Response
    );
    const clipboard = createBrowserWechatClipboard({
      blob: window.Blob,
      clipboardItem: ClipboardItemStub,
      document,
      fetch,
      getComputedStyle: (element, pseudoElement) => {
        if ('H4' === element.tagName && !pseudoElement) {
          return declaration({
            display: 'block',
            position: 'relative',
            width: '100px',
            height: '40px',
            background: `url("${imageUrl}") 50% 0% / 30px 30px no-repeat`,
            'background-image': `url("${imageUrl}")`,
            'background-position': '50% 0%',
            'background-size': '30px 30px'
          });
        }
        return computedStyle(element, pseudoElement);
      },
      getSelection: window.getSelection.bind(window),
      scrollTo: vi.fn(),
      write: async (items) => {
        writes.push(items);
      },
      pageOffset: () => ({ x: 0, y: 0 })
    });

    await expect(clipboard.copy(preview)).resolves.toEqual({ method: 'clipboard', status: 'copied' });
    const item = (writes[0] as ClipboardItemStub[])[0];
    const htmlBlob = item?.payload['text/html'];
    if (!htmlBlob) throw new Error('clipboard html missing');
    const holder = document.createElement('div');
    holder.innerHTML = await blobText(htmlBlob);
    const carrier = holder.querySelector('h4 > span[aria-hidden="true"]');
    const carrierStyle = carrier?.firstElementChild?.getAttribute('style') ?? '';
    const slotStyle = carrier?.firstElementChild?.firstElementChild?.getAttribute('style') ?? '';
    const image = carrier?.querySelector('img');
    expect(image).not.toBeNull();
    expect(image?.getAttribute('src')).toMatch(/^data:image\/png;base64,/);
    const imageStyle = image?.getAttribute('style') ?? '';
    expect(carrierStyle).toContain('justify-content:center');
    expect(carrierStyle).toContain('align-items:flex-start');
    expect(carrierStyle).toContain('height:40px');
    expect(carrier?.getAttribute('style')).toContain('margin-bottom:0px');
    expect(slotStyle).not.toContain('transform:');
    expect(imageStyle).toContain('width:30px');
    expect(imageStyle).toContain('height:30px');
    expect(imageStyle).not.toContain('position:absolute');
    expect(fetch).toHaveBeenCalledOnce();
  });

  it('keeps two-value keyword and offset positions on their CSS axes', async () => {
    const writes: unknown[] = [];
    class ClipboardItemStub { constructor(public payload: Record<string, Blob | PromiseLike<Blob>>) {  }  }
    const preview = document.createElement('article');
    preview.setAttribute('data-easymde-preview-html-sink', '1');
    preview.innerHTML = '<h4>Left offset</h4><h5>Top offset</h5>';
    Object.defineProperty(preview, 'innerText', { configurable: true, value: 'Left offset Top offset' });
    const imageUrl = new URL('/assets/images/theme.png', document.baseURI).href;
    const fetch = vi.fn(
      async () =>
        ({ ok: true, blob: async () => new window.Blob(['theme image'], { type: 'image/png' }) }) as unknown as Response
    );
    const clipboard = createBrowserWechatClipboard({
      blob: window.Blob,
      clipboardItem: ClipboardItemStub,
      document,
      fetch,
      getComputedStyle: (element, pseudoElement) => {
        if ('H4' === element.tagName && !pseudoElement) {
          return declaration({
            display: 'block',
            position: 'relative',
            width: '100px',
            height: '40px',
            background: `url("${imageUrl}") left 10px no-repeat`,
            'background-image': `url("${imageUrl}")`,
            'background-position': 'left 10px',
            'background-size': '30px 30px'
          });
        }
        if ('H5' === element.tagName && !pseudoElement) {
          return declaration({
            display: 'block',
            position: 'relative',
            width: '100px',
            height: '40px',
            background: `url("${imageUrl}") top 10px no-repeat`,
            'background-image': `url("${imageUrl}")`,
            'background-position': 'top 10px',
            'background-size': '30px 30px'
          });
        }
        return computedStyle(element, pseudoElement);
      },
      getSelection: window.getSelection.bind(window),
      scrollTo: vi.fn(),
      write: async (items) => {
        writes.push(items);
      },
      pageOffset: () => ({ x: 0, y: 0 })
    });

    await expect(clipboard.copy(preview)).resolves.toEqual({ method: 'clipboard', status: 'copied' });
    const item = (writes[0] as ClipboardItemStub[])[0];
    const htmlBlob = item?.payload['text/html'];
    if (!htmlBlob) throw new Error('clipboard html missing');
    const holder = document.createElement('div');
    holder.innerHTML = await blobText(htmlBlob);
    const leftCarrier = holder.querySelector('h4 > span[aria-hidden="true"]');
    const topCarrier = holder.querySelector('h5 > span[aria-hidden="true"]');
    const leftCarrierStyle = leftCarrier?.firstElementChild?.getAttribute('style') ?? '';
    const leftSlotStyle = leftCarrier?.firstElementChild?.firstElementChild?.getAttribute('style') ?? '';
    const topCarrierStyle = topCarrier?.firstElementChild?.getAttribute('style') ?? '';
    const topSlotStyle = topCarrier?.firstElementChild?.firstElementChild?.getAttribute('style') ?? '';
    expect(leftCarrierStyle).toContain('justify-content:flex-start');
    expect(leftCarrierStyle).toContain('align-items:flex-start');
    expect(leftSlotStyle).toContain('margin-top:10px');
    expect(leftSlotStyle).not.toContain('margin-left:10px');
    expect(topCarrierStyle).toContain('justify-content:flex-start');
    expect(topCarrierStyle).toContain('align-items:flex-start');
    expect(topSlotStyle).toContain('margin-left:10px');
    expect(topSlotStyle).not.toContain('margin-top:10px');
    expect(fetch).toHaveBeenCalledOnce();
  });

  it('preserves non-edge percentage background positions with inverse image transforms', async () => {
    const writes: unknown[] = [];
    class ClipboardItemStub { constructor(public payload: Record<string, Blob | PromiseLike<Blob>>) {  }  }
    const preview = document.createElement('article');
    preview.setAttribute('data-easymde-preview-html-sink', '1');
    preview.innerHTML = '<h5>Theme heading</h5>';
    Object.defineProperty(preview, 'innerText', { configurable: true, value: 'Theme heading' });
    const imageUrl = new URL('/assets/images/fullstack-blue-h5.png', document.baseURI).href;
    const fetch = vi.fn(
      async () =>
        ({ ok: true, blob: async () => new window.Blob(['theme image'], { type: 'image/png' }) }) as unknown as Response
    );
    const clipboard = createBrowserWechatClipboard({
      blob: window.Blob,
      clipboardItem: ClipboardItemStub,
      document,
      fetch,
      getComputedStyle: (element, pseudoElement) => {
        if ('H5' === element.tagName && !pseudoElement) {
          return declaration({
            display: 'block',
            position: 'relative',
            width: '100px',
            height: '40px',
            background: `url("${imageUrl}") 25% 75% / 30px 30px no-repeat`,
            'background-image': `url("${imageUrl}")`,
            'background-position': '25% 75%',
            'background-size': '30px 30px'
          });
        }
        return computedStyle(element, pseudoElement);
      },
      getSelection: window.getSelection.bind(window),
      scrollTo: vi.fn(),
      write: async (items) => {
        writes.push(items);
      },
      pageOffset: () => ({ x: 0, y: 0 })
    });

    await expect(clipboard.copy(preview)).resolves.toEqual({ method: 'clipboard', status: 'copied' });
    const item = (writes[0] as ClipboardItemStub[])[0];
    const htmlBlob = item?.payload['text/html'];
    if (!htmlBlob) throw new Error('clipboard html missing');
    const holder = document.createElement('div');
    holder.innerHTML = await blobText(htmlBlob);
    const carrier = holder.querySelector('h5 > span[aria-hidden="true"]');
    const carrierStyle = carrier?.firstElementChild?.getAttribute('style') ?? '';
    const slotStyle = carrier?.firstElementChild?.firstElementChild?.getAttribute('style') ?? '';
    const image = carrier?.querySelector('img');
    expect(image).not.toBeNull();
    expect(image?.getAttribute('src')).toMatch(/^data:image\/png;base64,/);
    const imageStyle = image?.getAttribute('style') ?? '';
    expect(carrierStyle).toContain('justify-content:flex-start');
    expect(carrierStyle).toContain('align-items:flex-start');
    expect(carrierStyle).toContain('height:40px');
    expect(carrier?.getAttribute('style')).toContain('margin-bottom:0px');
    expect(slotStyle).toContain('margin-left:25%');
    expect(slotStyle).toContain('transform:translateX(-25%)');
    expect(slotStyle).toContain('margin-top:7.5px');
    expect(imageStyle).toContain('width:30px');
    expect(imageStyle).toContain('height:30px');
    expect(imageStyle).not.toContain('position:absolute');
    expect(imageStyle).not.toContain('transform:');
    expect(fetch).toHaveBeenCalledOnce();
  });

  it('preserves intrinsic height and removes width clamps for single-value theme sizes', async () => {
    const writes: unknown[] = [];
    class ClipboardItemStub { constructor(public payload: Record<string, Blob | PromiseLike<Blob>>) {  }  }
    const preview = document.createElement('article');
    preview.setAttribute('data-easymde-preview-html-sink', '1');
    preview.innerHTML = '<h2>Wide heading</h2>';
    Object.defineProperty(preview, 'innerText', { configurable: true, value: 'Wide heading' });
    const imageUrl = new URL('/assets/images/cupid-busy-heart.png', document.baseURI).href;
    const fetch = vi.fn(
      async () =>
        ({ ok: true, blob: async () => new window.Blob(['theme image'], { type: 'image/png' }) }) as unknown as Response
    );
    const clipboard = createBrowserWechatClipboard({
      blob: window.Blob,
      clipboardItem: ClipboardItemStub,
      document,
      fetch,
      getComputedStyle: (element, pseudoElement) => {
        if ('H2' === element.tagName && !pseudoElement) {
          return declaration({
            display: 'block',
            position: 'relative',
            width: '32px',
            height: '38px',
            background: `url("${imageUrl}") center / 63px no-repeat`,
            'background-image': `url("${imageUrl}")`,
            'background-position': '50% 50%',
            'background-repeat': 'no-repeat',
            'background-size': '63px'
          });
        }
        return computedStyle(element, pseudoElement);
      },
      getSelection: window.getSelection.bind(window),
      scrollTo: vi.fn(),
      write: async (items) => {
        writes.push(items);
      },
      pageOffset: () => ({ x: 0, y: 0 })
    });

    await expect(clipboard.copy(preview)).resolves.toEqual({ method: 'clipboard', status: 'copied' });
    const item = (writes[0] as ClipboardItemStub[])[0];
    const htmlBlob = item?.payload['text/html'];
    if (!htmlBlob) throw new Error('clipboard html missing');
    const holder = document.createElement('div');
    holder.innerHTML = await blobText(htmlBlob);
    const style = holder.querySelector('h2 > span[aria-hidden="true"] img')?.getAttribute('style') ?? '';
    expect(fetch).toHaveBeenCalledOnce();
    expect(style).toContain('width:63px');
    expect(style).toContain('height:auto');
    expect(style).toContain('max-width:none!important');
    expect(style).not.toContain('position:absolute');
    expect(style).not.toContain('height:63px');
    expect(style).not.toContain('max-width:100%');
  });

  it('keeps intrinsic theme-image sizing when background-size is omitted', async () => {
    const writes: unknown[] = [];
    class ClipboardItemStub { constructor(public payload: Record<string, Blob | PromiseLike<Blob>>) {  }  }
    const preview = document.createElement('article');
    preview.setAttribute('data-easymde-preview-html-sink', '1');
    preview.innerHTML = '<h2>Intrinsic heading</h2>';
    Object.defineProperty(preview, 'innerText', { configurable: true, value: 'Intrinsic heading' });
    const imageUrl = new URL('/assets/images/cupid-busy-heart.png', document.baseURI).href;
    const fetch = vi.fn(
      async () =>
        ({ ok: true, blob: async () => new window.Blob(['theme image'], { type: 'image/png' }) }) as unknown as Response
    );
    const clipboard = createBrowserWechatClipboard({
      blob: window.Blob,
      clipboardItem: ClipboardItemStub,
      document,
      fetch,
      getComputedStyle: (element, pseudoElement) => {
        if ('H2' === element.tagName && !pseudoElement) {
          return declaration({
            display: 'block',
            position: 'relative',
            width: '100px',
            height: '40px',
            'background-image': `url("${imageUrl}")`,
            'background-position': 'center center',
            'background-repeat': 'no-repeat'
          });
        }
        return computedStyle(element, pseudoElement);
      },
      getSelection: window.getSelection.bind(window),
      scrollTo: vi.fn(),
      write: async (items) => {
        writes.push(items);
      },
      pageOffset: () => ({ x: 0, y: 0 })
    });

    await expect(clipboard.copy(preview)).resolves.toEqual({ method: 'clipboard', status: 'copied' });
    const item = (writes[0] as ClipboardItemStub[])[0];
    const htmlBlob = item?.payload['text/html'];
    if (!htmlBlob) throw new Error('clipboard html missing');
    const holder = document.createElement('div');
    holder.innerHTML = await blobText(htmlBlob);
    const imageStyle = holder.querySelector('h2 > span[aria-hidden="true"] img')?.getAttribute('style') ?? '';
    expect(fetch).toHaveBeenCalledOnce();
    expect(imageStyle).toContain('max-width:none!important');
    expect(imageStyle).not.toContain('position:absolute');
    expect(imageStyle).not.toMatch(/(?:^|;)width:/);
    expect(imageStyle).not.toMatch(/(?:^|;)height:/);
  });

  it('preserves cover and contain theme-image sizing as object-fit overlays', async () => {
    const writes: unknown[] = [];
    class ClipboardItemStub { constructor(public payload: Record<string, Blob | PromiseLike<Blob>>) {  }  }
    const preview = document.createElement('article');
    preview.setAttribute('data-easymde-preview-html-sink', '1');
    preview.innerHTML = '<h2 data-fit="cover">Cover heading</h2><h2 data-fit="contain">Contain heading</h2>';
    Object.defineProperty(preview, 'innerText', { configurable: true, value: 'Cover heading\nContain heading' });
    const imageUrl = new URL('/assets/images/cupid-busy-heart.png', document.baseURI).href;
    const fetch = vi.fn(
      async () =>
        ({ ok: true, blob: async () => new window.Blob(['theme image'], { type: 'image/png' }) }) as unknown as Response
    );
    const clipboard = createBrowserWechatClipboard({
      blob: window.Blob,
      clipboardItem: ClipboardItemStub,
      document,
      fetch,
      getComputedStyle: (element, pseudoElement) => {
        if ('H2' === element.tagName && !pseudoElement) {
          const fit = element.getAttribute('data-fit') ?? 'cover';
          return declaration({
            display: 'block',
            position: 'relative',
            width: '100px',
            height: '40px',
            'background-image': `url("${imageUrl}")`,
            'background-position': 'center center',
            'background-repeat': 'no-repeat',
            'background-size': fit
          });
        }
        return computedStyle(element, pseudoElement);
      },
      getSelection: window.getSelection.bind(window),
      scrollTo: vi.fn(),
      write: async (items) => {
        writes.push(items);
      },
      pageOffset: () => ({ x: 0, y: 0 })
    });

    await expect(clipboard.copy(preview)).resolves.toEqual({ method: 'clipboard', status: 'copied' });
    const item = (writes[0] as ClipboardItemStub[])[0];
    const htmlBlob = item?.payload['text/html'];
    if (!htmlBlob) throw new Error('clipboard html missing');
    const holder = document.createElement('div');
    holder.innerHTML = await blobText(htmlBlob);
    const images = [...holder.querySelectorAll('h2 > span[aria-hidden="true"] img')];
    expect(fetch).toHaveBeenCalledOnce();
    expect(images).toHaveLength(2);
    expect(images[0]?.getAttribute('style')).toContain('width:100%');
    expect(images[0]?.getAttribute('style')).toContain('height:100%');
    expect(images[0]?.getAttribute('style')).toContain('object-fit:cover');
    expect(images[0]?.getAttribute('style')).not.toContain('position:absolute');
    expect(images[1]?.getAttribute('style')).toContain('width:100%');
    expect(images[1]?.getAttribute('style')).toContain('height:100%');
    expect(images[1]?.getAttribute('style')).toContain('object-fit:contain');
    expect(images[1]?.getAttribute('style')).not.toContain('position:absolute');
  });

  it('preserves edge offsets in four-token theme-image positions', async () => {
    const writes: unknown[] = [];
    class ClipboardItemStub { constructor(public payload: Record<string, Blob | PromiseLike<Blob>>) {  }  }
    const preview = document.createElement('article');
    preview.setAttribute('data-easymde-preview-html-sink', '1');
    preview.innerHTML = '<h3>Offset heading</h3>';
    Object.defineProperty(preview, 'innerText', { configurable: true, value: 'Offset heading' });
    const imageUrl = new URL('/assets/images/fullstack-blue-h3.png', document.baseURI).href;
    const fetch = vi.fn(
      async () =>
        ({ ok: true, blob: async () => new window.Blob(['theme image'], { type: 'image/png' }) }) as unknown as Response
    );
    const clipboard = createBrowserWechatClipboard({
      blob: window.Blob,
      clipboardItem: ClipboardItemStub,
      document,
      fetch,
      getComputedStyle: (element, pseudoElement) => {
        if ('H3' === element.tagName && !pseudoElement) {
          return declaration({
            display: 'block',
            position: 'relative',
            width: '100px',
            height: '40px',
            'background-image': `url("${imageUrl}")`,
            'background-position': 'right 12px bottom 6px',
            'background-repeat': 'no-repeat',
            'background-size': '20px 20px'
          });
        }
        return computedStyle(element, pseudoElement);
      },
      getSelection: window.getSelection.bind(window),
      scrollTo: vi.fn(),
      write: async (items) => {
        writes.push(items);
      },
      pageOffset: () => ({ x: 0, y: 0 })
    });

    await expect(clipboard.copy(preview)).resolves.toEqual({ method: 'clipboard', status: 'copied' });
    const item = (writes[0] as ClipboardItemStub[])[0];
    const htmlBlob = item?.payload['text/html'];
    if (!htmlBlob) throw new Error('clipboard html missing');
    const holder = document.createElement('div');
    holder.innerHTML = await blobText(htmlBlob);
    const carrier = holder.querySelector('h3 > span[aria-hidden="true"]');
    const carrierStyle = carrier?.firstElementChild?.getAttribute('style') ?? '';
    const slotStyle = carrier?.firstElementChild?.firstElementChild?.getAttribute('style') ?? '';
    const image = carrier?.querySelector('img');
    expect(image).not.toBeNull();
    expect(image?.getAttribute('src')).toMatch(/^data:image\/png;base64,/);
    const imageStyle = image?.getAttribute('style') ?? '';
    expect(carrierStyle).toContain('justify-content:flex-end');
    expect(carrierStyle).toContain('align-items:flex-end');
    expect(carrierStyle).toContain('height:40px');
    expect(carrier?.getAttribute('style')).toContain('margin-bottom:0px');
    expect(slotStyle).toContain('margin-right:12px');
    expect(slotStyle).toContain('margin-bottom:6px');
    expect(slotStyle).not.toContain('margin-top:12px');
    expect(slotStyle).not.toContain('margin-left:12px');
    expect(imageStyle).toContain('width:20px');
    expect(imageStyle).toContain('height:20px');
    expect(imageStyle).not.toContain('position:absolute');
  });

  it('projects centered flex-host background overlays into WeChat-safe normal flow with modern and legacy parity', async () => {
    const writes: unknown[] = [];
    class ClipboardItemStub {
      constructor(public payload: Record<string, Blob | PromiseLike<Blob>>) {}
    }
    const preview = document.createElement('article');
    preview.setAttribute('data-easymde-preview-html-sink', '1');
    preview.innerHTML =
      '<h3><span class="prefix"></span><span class="content">三级标题 Heading 3</span><span class="suffix"></span></h3>';
    Object.defineProperty(preview, 'innerText', { configurable: true, value: '三级标题 Heading 3' });
    const imageUrl = new URL('/assets/images/fullstack-blue-h3.png', document.baseURI).href;
    const fetch = vi.fn(
      async () =>
        ({ ok: true, blob: async () => new window.Blob(['theme image'], { type: 'image/png' }) }) as unknown as Response
    );
    const getComputedStyle = (element: Element, pseudoElement?: string): CSSStyleDeclaration => {
      if ('H3' === element.tagName && !pseudoElement) {
        return declaration({
          display: 'flex',
          'justify-content': 'center',
          position: 'relative',
          height: '91.2px',
          'margin-top': '30px',
          'margin-bottom': '15px',
          'padding-top': '0px',
          'padding-right': '0px',
          'padding-bottom': '0px',
          'padding-left': '0px',
          'box-sizing': 'border-box',
          background: `url("${imageUrl}") center / 30px 30px no-repeat`,
          'background-image': `url("${imageUrl}")`,
          'background-position': 'center',
          'background-repeat': 'no-repeat',
          'background-size': '30px 30px'
        });
      }
      if (!pseudoElement && (element.classList.contains('prefix') || element.classList.contains('suffix'))) {
        return declaration({ display: 'none' });
      }
      if (!pseudoElement && element.classList.contains('content')) {
        return declaration({
          display: 'block',
          'margin-top': '38px',
          'margin-bottom': '10px',
          'min-height': '38px',
          'line-height': '43.2px',
          'text-align': 'center'
        });
      }
      return computedStyle(element, pseudoElement);
    };

    const modern = createBrowserWechatClipboard({
      blob: window.Blob,
      clipboardItem: ClipboardItemStub,
      document,
      fetch,
      getComputedStyle,
      getSelection: window.getSelection.bind(window),
      scrollTo: vi.fn(),
      write: async (items) => {
        writes.push(items);
      },
      pageOffset: () => ({ x: 0, y: 0 })
    });
    await expect(modern.copy(preview)).resolves.toEqual({ method: 'clipboard', status: 'copied' });
    const item = (writes[0] as ClipboardItemStub[])[0];
    if (!item?.payload['text/html'] || !item?.payload['text/plain']) {
      throw new Error('clipboard payloads missing');
    }
    const modernHtml = await blobText(item.payload['text/html']);
    const modernPlain = await blobText(item.payload['text/plain']);

    const holder = document.createElement('div');
    holder.innerHTML = modernHtml;
    const heading = holder.querySelector('h3');
    const headingStyle = heading?.getAttribute('style') ?? '';
    expect(headingStyle).toContain('display:block');
    expect(headingStyle).not.toContain('display:flex');
    expect(headingStyle).not.toContain('justify-content:center');
    expect(headingStyle).toContain('margin-top:30px');
    expect(headingStyle).toContain('margin-bottom:15px');

    const directChildren = Array.from(heading?.children ?? []);
    expect(directChildren).toHaveLength(2);
    const carrier = directChildren[0];
    const contentWrapper = directChildren[1];
    expect(carrier?.getAttribute('aria-hidden')).toBe('true');
    const carrierStyle = carrier?.firstElementChild?.getAttribute('style') ?? '';
    expect(carrierStyle).toContain('display:flex');
    expect(carrierStyle).toContain('justify-content:center');
    expect(carrierStyle).toContain('align-items:center');
    expect(carrierStyle).toContain('height:91.2px');
    expect(carrier?.getAttribute('style')).toContain('margin-bottom:0px');
    expect(carrierStyle).toContain('overflow:visible');
    expect(carrierStyle).not.toContain('line-height:0');

    const image = carrier?.querySelector('img');
    const imageStyle = image?.getAttribute('style') ?? '';
    expect(image?.getAttribute('src')).toMatch(/^data:image\/png;base64,/);
    expect(imageStyle).toContain('display:block');
    expect(imageStyle).toContain('max-width:none!important');
    expect(imageStyle).toContain('width:30px');
    expect(imageStyle).toContain('height:30px');
    expect(imageStyle).not.toContain('position:absolute');
    expect(imageStyle).not.toContain('position:fixed');
    expect(imageStyle).not.toContain('z-index:');
    expect(imageStyle).not.toContain('transform:');

    const wrapperStyle = contentWrapper?.getAttribute('style') ?? '';
    expect(wrapperStyle).toContain('display:flex');
    expect(wrapperStyle).toContain('justify-content:center');
    expect(wrapperStyle).toContain('isolation:isolate');
    expect(contentWrapper?.textContent).toBe('三级标题 Heading 3');
    expect(modernHtml).not.toContain('line-height:0');
    expect(modernPlain).toBe('三级标题 Heading 3');

    const originalExecCommand = Object.getOwnPropertyDescriptor(document, 'execCommand');
    const legacyPayloads: Record<string, string> = {};
    const execCommand = vi.fn(() => {
      const event = new Event('copy', { bubbles: true, cancelable: true }) as ClipboardEvent;
      Object.defineProperty(event, 'clipboardData', {
        value: {
          setData: (type: string, value: string) => {
            legacyPayloads[type] = value;
            return true;
          }
        }
      });
      document.dispatchEvent(event);
      return true;
    });
    Object.defineProperty(document, 'execCommand', { configurable: true, value: execCommand });
    try {
      const legacy = createBrowserWechatClipboard({
        blob: window.Blob,
        clipboardItem: null,
        document,
        fetch,
        getComputedStyle,
        getSelection: window.getSelection.bind(window),
        scrollTo: vi.fn(),
        write: null,
        pageOffset: () => ({ x: 0, y: 0 })
      });
      await prepareClipboard(legacy, preview);
      await expect(legacy.copy(preview)).resolves.toEqual({ method: 'legacy', status: 'copied' });
      expect(legacyPayloads['text/html']).toBe(modernHtml);
      expect(legacyPayloads['text/plain']).toBe(modernPlain);

      const dataImage = 'data:image/png;base64,iVBORw0KGgo=';
      const syncStyle = (element: Element, pseudoElement?: string): CSSStyleDeclaration => {
        if ('H3' === element.tagName && !pseudoElement) {
          return declaration({
            display: 'flex',
            'justify-content': 'center',
            position: 'relative',
            height: '91.2px',
            'margin-top': '30px',
            'margin-bottom': '15px',
            'padding-top': '0px',
            'padding-right': '0px',
            'padding-bottom': '0px',
            'padding-left': '0px',
            'box-sizing': 'border-box',
            background: `url("${dataImage}") center / 30px 30px no-repeat`,
            'background-image': `url("${dataImage}")`,
            'background-position': 'center',
            'background-repeat': 'no-repeat',
            'background-size': '30px 30px'
          });
        }
        return getComputedStyle(element, pseudoElement);
      };
      const syncWrites: unknown[] = [];
      const syncModern = createBrowserWechatClipboard({
        blob: window.Blob,
        clipboardItem: ClipboardItemStub,
        document,
        getComputedStyle: syncStyle,
        getSelection: window.getSelection.bind(window),
        scrollTo: vi.fn(),
        write: async (items) => {
          syncWrites.push(items);
        },
        pageOffset: () => ({ x: 0, y: 0 })
      });
      await expect(syncModern.copy(preview)).resolves.toEqual({ method: 'clipboard', status: 'copied' });
      const syncItem = (syncWrites[0] as ClipboardItemStub[])[0];
      if (!syncItem?.payload['text/html'] || !syncItem?.payload['text/plain']) {
        throw new Error('sync clipboard payloads missing');
      }
      const syncModernHtml = await blobText(syncItem.payload['text/html']);
      const syncModernPlain = await blobText(syncItem.payload['text/plain']);

      const syncPayload = serializeClipboardPayloadSynchronously(preview, mockStyleRuntime(syncStyle));
      expect(syncPayload?.html).toBe(syncModernHtml);
      expect(syncPayload?.text).toBe(syncModernPlain);
    } finally {
      if (originalExecCommand) Object.defineProperty(document, 'execCommand', originalExecCommand);
      else delete (document as unknown as { execCommand?: unknown }).execCommand;
    }
  });

  it('aligns normal-flow backdrop carriers to padded host padding-boxes and preserves empty-host icons', async () => {
    const writes: unknown[] = [];
    class ClipboardItemStub {
      constructor(public payload: Record<string, Blob | PromiseLike<Blob>>) {}
    }
    const preview = document.createElement('article');
    preview.setAttribute('data-easymde-preview-html-sink', '1');
    preview.innerHTML =
      '<h2><span class="prefix"></span><span class="content">Padded heading</span></h2><h4 class="icon-host"><span class="content">Subheading</span></h4>';
    Object.defineProperty(preview, 'innerText', { configurable: true, value: 'Padded heading\nSubheading' });
    const h2Url = new URL('/assets/images/fullstack-blue-h2.png', document.baseURI).href;
    const h3Url = new URL('/assets/images/fullstack-blue-h3.png', document.baseURI).href;
    const h4Url = new URL('/assets/images/fullstack-blue-h4.png', document.baseURI).href;
    const fetch = vi.fn(
      async (value: RequestInfo | URL) =>
        ({ ok: true, blob: async () => new window.Blob([String(value)], { type: 'image/png' }) }) as unknown as Response
    );
    const clipboard = createBrowserWechatClipboard({
      blob: window.Blob,
      clipboardItem: ClipboardItemStub,
      document,
      fetch,
      getComputedStyle: (element, pseudoElement) => {
        if ('H2' === element.tagName && !pseudoElement) {
          return declaration({
            display: 'block',
            'box-sizing': 'border-box',
            height: '100px',
            'padding-top': '12px',
            'padding-right': '20px',
            'padding-bottom': '8px',
            'padding-left': '16px',
            'border-top-width': '2px',
            'border-bottom-width': '2px',
            'background-image': `url("${h3Url}")`,
            'background-position': 'center',
            'background-repeat': 'no-repeat',
            'background-size': '30px 30px'
          });
        }
        if (element.classList.contains('prefix') && !pseudoElement) {
          return declaration({
            display: 'flex',
            width: '20px',
            height: '25px',
            'margin-bottom': '-25px',
            'background-image': `url("${h2Url}")`,
            'background-position': '0px 5px',
            'background-repeat': 'no-repeat',
            'background-size': '20px 20px'
          });
        }
        if (element.parentElement?.classList.contains('icon-host') && '::before' === pseudoElement) {
          return declaration({
            content: '""',
            display: 'inline-block',
            width: '15px',
            height: '15px',
            'background-image': `url("${h4Url}")`,
            'background-position': 'left bottom',
            'background-repeat': 'no-repeat',
            'background-size': '15px 15px'
          });
        }
        return computedStyle(element, pseudoElement);
      },
      getSelection: window.getSelection.bind(window),
      scrollTo: vi.fn(),
      write: async (items) => {
        writes.push(items);
      },
      pageOffset: () => ({ x: 0, y: 0 })
    });

    await expect(clipboard.copy(preview)).resolves.toEqual({ method: 'clipboard', status: 'copied' });
    const item = (writes[0] as ClipboardItemStub[])[0];
    if (!item?.payload['text/html']) throw new Error('clipboard html missing');
    const holder = document.createElement('div');
    holder.innerHTML = await blobText(item.payload['text/html']);

    const paddedCarrier = holder.querySelector('h2 > span[aria-hidden="true"]');
    const paddedCarrierStyle = paddedCarrier?.getAttribute('style') ?? '';
    const paddedImage = paddedCarrier?.querySelector('img');
    expect(paddedImage).not.toBeNull();
    expect(paddedImage?.getAttribute('src')).toMatch(/^data:image\/png;base64,/);
    const paddedImageStyle = paddedImage?.getAttribute('style') ?? '';
    expect(paddedCarrier?.firstElementChild?.getAttribute('style')).toContain('height:96px');
    expect(paddedCarrierStyle).toContain('height:12px');
    expect(paddedCarrierStyle).toContain('margin-top:-12px');
    expect(paddedCarrierStyle).toContain('margin-right:-20px');
    expect(paddedCarrierStyle).toContain('margin-bottom:0px');
    expect(paddedCarrierStyle).toContain('margin-left:-16px');
    expect(paddedImageStyle).toContain('width:30px');
    expect(paddedImageStyle).toContain('height:30px');
    expect(paddedImageStyle).not.toContain('position:absolute');

    // Empty-host materialized images (`h2 .prefix` and `h4 .content::before`)
    // stay direct normal-flow `<img>` children without backdrop carriers.
    const prefix = holder.querySelectorAll('h2 > span')[1];
    expect(prefix?.querySelector(':scope > img')?.getAttribute('style')).toContain('width:20px');
    expect(prefix?.querySelector(':scope > img')?.getAttribute('style')).toContain('height:20px');
    expect(prefix?.querySelector('span[aria-hidden="true"]')).toBeNull();

    const h4Pseudo = holder.querySelector('h4 span[aria-hidden="true"]');
    expect(h4Pseudo?.querySelector(':scope > img')?.getAttribute('style')).toContain('width:15px');
    expect(h4Pseudo?.querySelector(':scope > img')?.getAttribute('style')).toContain('height:15px');
    expect(h4Pseudo?.querySelector('span[aria-hidden="true"]')).toBeNull();
  });

  it('preserves ordinary theme decoration layout styles', async () => {
    const writes: unknown[] = [];
    class ClipboardItemStub { constructor(public payload: Record<string, Blob | PromiseLike<Blob>>) {  }  }
    const preview = document.createElement('article');
    preview.setAttribute('data-easymde-preview-html-sink', '1');
    preview.innerHTML = '<h2><span class="suffix">Decoration</span>Heading</h2>';
    Object.defineProperty(preview, 'innerText', { configurable: true, value: 'DecorationHeading' });
    const clipboard = createBrowserWechatClipboard({
      blob: Blob,
      clipboardItem: ClipboardItemStub,
      document,
      getComputedStyle: (element, pseudoElement) => {
        if (!pseudoElement && 'SPAN' === element.tagName && element.classList.contains('suffix')) {
          return declaration({
            display: 'flex',
            flex: '0 0 15px',
            'flex-grow': '0',
            'flex-shrink': '0',
            'flex-basis': '15px',
            width: '200px',
            height: '10px',
            float: 'right',
            'box-sizing': 'border-box'
          });
        }
        return computedStyle(element, pseudoElement);
      },
      getSelection: window.getSelection.bind(window),
      scrollTo: vi.fn(),
      write: async (items) => {
        writes.push(items);
      },
      pageOffset: () => ({ x: 0, y: 0 })
    });

    await expect(clipboard.copy(preview)).resolves.toEqual({ method: 'clipboard', status: 'copied' });
    const item = (writes[0] as ClipboardItemStub[])[0];
    const htmlBlob = item?.payload['text/html'];
    if (!htmlBlob) throw new Error('clipboard html missing');
    const holder = document.createElement('div');
    holder.innerHTML = await blobText(htmlBlob);
    const suffixStyle = holder.querySelector('h2 > span')?.getAttribute('style') ?? '';
    expect(suffixStyle).toContain('width:200px');
    expect(suffixStyle).toContain('height:10px');
    expect(suffixStyle).toContain('flex:0 0 15px');
    expect(suffixStyle).toContain('flex-shrink:0');
    expect(suffixStyle).toContain('flex-basis:15px');
    expect(suffixStyle).toContain('float:right');
    expect(suffixStyle).toContain('box-sizing:border-box');
  });

  it('yields before background math geometry scans and stops reads after cancellation', async () => {
    const preview = document.createElement('article');
    preview.setAttribute('data-easymde-preview-html-sink', '1');
    preview.innerHTML =
      '<div class="easymde-math-block"><span class="katex"><span class="katex-html"><span class="base">Math</span></span></span></div>';
    Object.defineProperty(preview, 'innerText', { configurable: true, value: 'Math' });
    const math = preview.querySelector('.easymde-math-block');
    if (!math) throw new Error('background math fixture missing');
    const controller = new AbortController();
    const originalRect = Object.getOwnPropertyDescriptor(HTMLElement.prototype, 'getBoundingClientRect');
    let yields = 0;
    let readsBeforeYield = 0;
    let readsAfterYield = 0;
    const originalSetTimeout = window.setTimeout.bind(window);
    const setTimeout = vi.spyOn(window, 'setTimeout').mockImplementation(((handler: TimerHandler) => {
      return originalSetTimeout(() => {
        yields += 1;
        if (2 === yields) controller.abort();
        if ('function' === typeof handler) handler();
      }, 0);
    }) as typeof window.setTimeout);
    Object.defineProperty(HTMLElement.prototype, 'getBoundingClientRect', {
      configurable: true,
      value: function (this: HTMLElement) {
        if (math.contains(this)) {
          if (yields > 0) readsAfterYield += 1;
          else readsBeforeYield += 1;
        }
        return originalRect?.value?.call(this) ?? {
          bottom: 0,
          height: 0,
          left: 0,
          right: 0,
          top: 0,
          width: 0,
          x: 0,
          y: 0
        };
      }
    });
    const clipboard = createBrowserWechatClipboard({
      blob: Blob,
      clipboardItem: null,
      document,
      getComputedStyle: computedStyle,
      getSelection: window.getSelection.bind(window),
      pageOffset: () => ({ x: 0, y: 0 }),
      scrollTo: vi.fn(),
      write: null
    });
    try {
      const preparation = prepareClipboard(clipboard, preview, {
        background: true,
        signal: controller.signal
      });
      const outcome = preparation.then(
        () => 'resolved',
        (error: unknown) => error
      );
      await vi.waitFor(() => expect(yields).toBeGreaterThanOrEqual(2));
      const error = await outcome;
      expect(error).toMatchObject({
        message: 'wechat-background-preparation-cancelled',
        name: 'AbortError'
      });
      expect(readsBeforeYield).toBe(0);
      expect(readsAfterYield).toBe(0);
    } finally {
      setTimeout.mockRestore();
      if (originalRect) Object.defineProperty(HTMLElement.prototype, 'getBoundingClientRect', originalRect);
      else delete (HTMLElement.prototype as unknown as { getBoundingClientRect?: unknown }).getBoundingClientRect;
    }
  });

  it('yields and respects cancellation during modern copy math geometry preparation', async () => {
    const preview = document.createElement('article');
    preview.setAttribute('data-easymde-preview-html-sink', '1');
    preview.innerHTML =
      '<div class="easymde-math-block"><span class="katex"><span class="katex-html"><span class="base">Math</span></span></span></div>';
    Object.defineProperty(preview, 'innerText', { configurable: true, value: 'Math' });
    const math = preview.querySelector('.easymde-math-block');
    if (!math) throw new Error('copy math fixture missing');
    const controller = new AbortController();
    const originalRect = Object.getOwnPropertyDescriptor(HTMLElement.prototype, 'getBoundingClientRect');
    let taskCount = 0;
    let readsBeforeSecondTask = 0;
    let readsAfterSecondTask = 0;
    const originalSetTimeout = window.setTimeout.bind(window);
    const setTimeout = vi.spyOn(window, 'setTimeout').mockImplementation(((
      handler: TimerHandler,
      timeout?: number,
      ...args: unknown[]
    ) => {
      const delay = Number(timeout ?? 0);
      if (0 === delay) {
        return originalSetTimeout(() => {
          taskCount += 1;
          if (taskCount >= 2) controller.abort();
          if ('function' === typeof handler) handler(...args);
        }, 0);
      }
      return originalSetTimeout(handler, timeout, ...args);
    }) as typeof window.setTimeout);
    Object.defineProperty(HTMLElement.prototype, 'getBoundingClientRect', {
      configurable: true,
      value: function (this: HTMLElement) {
        if (math.contains(this)) {
          if (taskCount < 2) {
            readsBeforeSecondTask += 1;
          } else {
            readsAfterSecondTask += 1;
          }
        }
        return originalRect?.value?.call(this) ?? {
          bottom: 0,
          height: 0,
          left: 0,
          right: 0,
          top: 0,
          width: 0,
          x: 0,
          y: 0
        };
      }
    });
    class ClipboardItemStub {
      constructor(public payload: Record<string, Blob | PromiseLike<Blob>>) {}
    }
    const clipboard = createBrowserWechatClipboard({
      blob: Blob,
      clipboardItem: ClipboardItemStub,
      document,
      getComputedStyle: computedStyle,
      getSelection: window.getSelection.bind(window),
      pageOffset: () => ({ x: 0, y: 0 }),
      scrollTo: vi.fn(),
      write: vi.fn(async () => undefined)
    });
    try {
      const copyPromise = clipboard.copy(preview, {
        signal: controller.signal
      });
      await expect(copyPromise).resolves.toEqual({
        code: 'wechat-copy-failed',
        status: 'failed'
      });
      expect(readsBeforeSecondTask).toBe(0);
      expect(readsAfterSecondTask).toBe(0);
    } finally {
      setTimeout.mockRestore();
      if (originalRect) Object.defineProperty(HTMLElement.prototype, 'getBoundingClientRect', originalRect);
      else delete (HTMLElement.prototype as unknown as { getBoundingClientRect?: unknown }).getBoundingClientRect;
    }
  });

});
