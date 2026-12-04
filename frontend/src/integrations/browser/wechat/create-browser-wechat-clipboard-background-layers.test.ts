import { describe, expect, it, vi } from 'vitest';

import { createBrowserWechatClipboard } from './create-browser-wechat-clipboard';
import { appendThemeImages } from './wechat-background-images';
import { THEME_IMAGE_BACKDROP_CARRIERS } from './wechat-clone-metadata';
import { serializeClipboardPayloadSynchronously } from './wechat-portable-serialization';
import { clampPortableRootHorizontalPadding } from './wechat-portable-serialization-finalize';

import {
  blobText,
  computedStyle,
  declaration,
  declaredStyleValue,
  installClipboardTestEnvironment,
  mockStyleRuntime
} from './wechat-clipboard-test-fixtures';

describe('createBrowserWechatClipboard', () => {
  installClipboardTestEnvironment();

  it('preserves repeating theme backgrounds instead of flattening them to one image', async () => {
    const writes: unknown[] = [];
    class ClipboardItemStub { constructor(public payload: Record<string, Blob | PromiseLike<Blob>>) {  }  }
    const preview = document.createElement('article');
    preview.setAttribute('data-easymde-preview-html-sink', '1');
    preview.innerHTML = '<hr>';
    Object.defineProperty(preview, 'innerText', { configurable: true, value: '' });
    const imageUrl = new URL('/assets/images/qingbi-rule-texture.png', document.baseURI).href;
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
        if ('HR' === element.tagName && !pseudoElement) {
          return declaration({
            display: 'block',
            height: '4px',
            background: `transparent url("${imageUrl}") repeat-x 0 0`,
            'background-image': `url("${imageUrl}")`,
            'background-repeat': 'repeat-x'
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
    const rule = holder.querySelector('hr');
    expect(fetch).toHaveBeenCalledTimes(1);
    expect(rule?.getAttribute('style')).toContain('background:transparent url("data:image/png;base64,');
    expect(rule?.getAttribute('style')).toContain('repeat-x');
    expect(rule?.querySelector('img')).toBeNull();
  });

  it('preserves non-image layers in a mixed theme background', async () => {
    const writes: unknown[] = [];
    class ClipboardItemStub { constructor(public payload: Record<string, Blob | PromiseLike<Blob>>) {  }  }
    const preview = document.createElement('article');
    preview.setAttribute('data-easymde-preview-html-sink', '1');
    preview.innerHTML = '<h1>Theme heading</h1>';
    Object.defineProperty(preview, 'innerText', { configurable: true, value: 'Theme heading' });
    const imageUrl = new URL('/assets/images/cupid-busy-heart.png', document.baseURI).href;
    const gradient = 'linear-gradient(rgb(255, 0, 0), rgb(0, 0, 255))';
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
            position: 'relative',
            width: '100px',
            height: '40px',
            background: `${gradient} 0 0 / 100% 100% no-repeat, url("${imageUrl}") left center / 20px 20px no-repeat`,
            'background-image': `${gradient}, url("${imageUrl}")`,
            'background-position': '0% 0%, 0% 50%',
            'background-repeat': 'no-repeat, no-repeat',
            'background-size': '100% 100%, 20px 20px',
            'background-color': 'rgb(255, 255, 255)'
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
    const heading = holder.querySelector('h1');
    const style = heading?.getAttribute('style') ?? '';
    expect(fetch).toHaveBeenCalledOnce();
    expect(style).toContain(`background-image:${gradient}`);
    expect(style).toContain('background-position:0% 0%');
    expect(style).toContain('background-repeat:no-repeat');
    expect(style).toContain('background-size:100% 100%');
    expect(style).not.toContain('background-position:0% 0%, 0% 50%');
    expect(style).not.toContain('background-size:100% 100%, 20px 20px');
    expect(style).toContain('background-color:rgb(255, 255, 255)');
    const overlayImage = heading?.querySelector(':scope > span[aria-hidden="true"] img');
    expect(overlayImage?.getAttribute('src')).toMatch(/^data:image\/png;base64,/);
    expect(overlayImage?.getAttribute('style')).toContain('width:20px');
    expect(overlayImage?.getAttribute('style')).not.toContain('position:absolute');
    expect(style).not.toContain(`background:${gradient}`);
    expect(style).not.toContain('url("data:image');
  });

  it('keeps longhand layers aligned when an image precedes a gradient', async () => {
    const writes: unknown[] = [];
    class ClipboardItemStub { constructor(public payload: Record<string, Blob | PromiseLike<Blob>>) {  }  }
    const preview = document.createElement('article');
    preview.setAttribute('data-easymde-preview-html-sink', '1');
    preview.innerHTML = '<h1>Theme heading</h1>';
    Object.defineProperty(preview, 'innerText', { configurable: true, value: 'Theme heading' });
    const imageUrl = new URL('/assets/images/cupid-busy-heart.png', document.baseURI).href;
    const gradient = 'linear-gradient(rgb(255, 0, 0), rgb(0, 0, 255))';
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
            position: 'relative',
            width: '100px',
            height: '40px',
            background: `url("${imageUrl}") left top / 20px 20px no-repeat, ${gradient} 0 0 / 100% 100% no-repeat`,
            'background-image': `url("${imageUrl}"), ${gradient}`,
            'background-position': '0% 0%, 50% 50%',
            'background-repeat': 'no-repeat, no-repeat',
            'background-size': '20px 20px, 100% 100%'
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
    const heading = holder.querySelector('h1');
    const style = heading?.getAttribute('style') ?? '';
    expect(fetch).toHaveBeenCalledOnce();
    expect(style).toContain(`background-image:${gradient}`);
    expect(style).toContain('background-position:50% 50%');
    expect(style).toContain('background-repeat:no-repeat');
    expect(style).toContain('background-size:100% 100%');
    expect(style).not.toContain('background-position:0% 0%, 50% 50%');
    expect(style).not.toContain('background-size:20px 20px, 100% 100%');
    expect(heading?.querySelector(':scope > span[aria-hidden="true"] img')?.getAttribute('src')).toMatch(
      /^data:image\/png;base64,/
    );
  });

  it('overlays pseudo-element images behind visible generated text', async () => {
    const writes: unknown[] = [];
    class ClipboardItemStub { constructor(public payload: Record<string, Blob | PromiseLike<Blob>>) {  }  }
    const preview = document.createElement('article');
    preview.setAttribute('data-easymde-preview-html-sink', '1');
    preview.innerHTML = '<h1>Badge heading</h1>';
    Object.defineProperty(preview, 'innerText', { configurable: true, value: 'Badge heading' });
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
        if ('H1' === element.tagName && '::before' === pseudoElement) {
          return declaration({
            content: '"NEW"',
            display: 'inline-block',
            position: 'relative',
            width: '48px',
            height: '20px',
            background: `url("${imageUrl}") center / 48px 20px no-repeat`,
            'background-image': `url("${imageUrl}")`,
            'background-position': '50% 50%',
            'background-repeat': 'no-repeat',
            'background-size': '48px 20px'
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
    const marker = holder.querySelector('h1 > span[aria-hidden="true"]');
    const carrier = marker?.querySelector(':scope > span[aria-hidden="true"]');
    const image = carrier?.querySelector('img');
    expect(fetch).toHaveBeenCalledOnce();
    expect(marker?.textContent).toContain('NEW');
    expect(carrier?.firstElementChild?.getAttribute('style')).toContain('display:flex');
    expect(carrier?.firstElementChild?.getAttribute('style')).toContain('justify-content:center');
    expect(carrier?.firstElementChild?.getAttribute('style')).toContain('align-items:center');
    expect(carrier?.firstElementChild?.getAttribute('style')).toContain('height:20px');
    expect(carrier?.getAttribute('style')).toContain('margin-bottom:0px');
    expect(carrier?.getAttribute('style')).not.toContain('line-height:0');
    expect(image?.getAttribute('src')).toMatch(/^data:image\/png;base64,/);
    expect(image?.getAttribute('style')).toContain('width:48px');
    expect(image?.getAttribute('style')).toContain('height:20px');
    expect(image?.getAttribute('style')).not.toContain('position:absolute');
    expect(image?.getAttribute('style')).not.toContain('z-index:');
  });

  it('does not reactivate fixed or sticky positioning for materialized backgrounds', async () => {
    const writes: unknown[] = [];
    class ClipboardItemStub { constructor(public payload: Record<string, Blob | PromiseLike<Blob>>) {  }  }
    const preview = document.createElement('article');
    preview.setAttribute('data-easymde-preview-html-sink', '1');
    preview.innerHTML = '<h1>Portable heading</h1>';
    Object.defineProperty(preview, 'innerText', { configurable: true, value: 'Portable heading' });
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
        if ('H1' === element.tagName && !pseudoElement) {
          return declaration({
            display: 'block',
            position: 'fixed',
            top: '24px',
            left: '32px',
            background: `url("${imageUrl}") left top / 20px 20px no-repeat`,
            'background-image': `url("${imageUrl}")`,
            'background-position': '0% 0%',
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
    const heading = holder.querySelector('h1');
    const style = heading?.getAttribute('style') ?? '';
    expect(fetch).toHaveBeenCalledOnce();
    expect(style).not.toContain('position:fixed');
    expect(style).not.toContain('position:sticky');
    expect(style).not.toContain('position:absolute');
    expect(style).toContain('top:auto');
    expect(style).toContain('right:auto');
    expect(style).toContain('bottom:auto');
    expect(style).toContain('left:auto');
    const overlayImage = heading?.querySelector(':scope > span[aria-hidden="true"] img');
    expect(overlayImage?.getAttribute('src')).toMatch(/^data:image\/png;base64,/);
    expect(overlayImage?.getAttribute('style')).not.toContain('position:absolute');
  });

  it('retains safe background layers when an unsafe URL shares the stack', async () => {
    const writes: unknown[] = [];
    class ClipboardItemStub { constructor(public payload: Record<string, Blob | PromiseLike<Blob>>) {  }  }
    const preview = document.createElement('article');
    preview.setAttribute('data-easymde-preview-html-sink', '1');
    preview.innerHTML = '<h2>Theme heading</h2>';
    Object.defineProperty(preview, 'innerText', { configurable: true, value: 'Theme heading' });
    const externalImageUrl = 'https://cdn.example.test/theme-decoration.png';
    const gradient = 'linear-gradient(rgb(255, 0, 0), rgb(0, 0, 255))';
    const clipboard = createBrowserWechatClipboard({
      blob: window.Blob,
      clipboardItem: ClipboardItemStub,
      document,
      fetch: vi.fn(),
      getComputedStyle: (element, pseudoElement) => {
        if ('H2' === element.tagName && !pseudoElement) {
          return declaration({
            display: 'block',
            background: `${gradient} 0 0 / 100% 100% no-repeat, url("${externalImageUrl}") center / 20px 20px no-repeat`,
            'background-image': `${gradient}, url("${externalImageUrl}")`,
            'background-position': '0% 0%, 50% 50%',
            'background-repeat': 'no-repeat, no-repeat',
            'background-size': '100% 100%, 20px 20px'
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
    const style = holder.querySelector('h2')?.getAttribute('style') ?? '';
    expect(style).toContain(`background-image:${gradient}, none`);
    expect(style).toContain('background-position:0% 0%, 50% 50%');
    expect(style).toContain('background-repeat:no-repeat, no-repeat');
    expect(style).toContain('background-size:100% 100%, 20px 20px');
    expect(style).not.toContain(externalImageUrl);
    expect(style).not.toContain('url(');
  });

  it('preserves multiple materialized background layers and their stacking', async () => {
    const writes: unknown[] = [];
    class ClipboardItemStub { constructor(public payload: Record<string, Blob | PromiseLike<Blob>>) {  }  }
    const preview = document.createElement('article');
    preview.setAttribute('data-easymde-preview-html-sink', '1');
    preview.innerHTML = '<span data-decoration="1"></span>';
    Object.defineProperty(preview, 'innerText', { configurable: true, value: '' });
    const firstImageUrl = new URL('/assets/images/cupid-busy-heart.png', document.baseURI).href;
    const secondImageUrl = new URL('/assets/images/fullstack-blue-h2.png', document.baseURI).href;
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
        if ('SPAN' === element.tagName && !pseudoElement) {
          return declaration({
            display: 'block',
            height: '20px',
            'background-image': `url("${firstImageUrl}"), url("${secondImageUrl}")`,
            background: `url("${firstImageUrl}"), url("${secondImageUrl}")`,
            'background-position': 'left top, right bottom',
            'background-repeat': 'no-repeat, no-repeat',
            'background-size': '10px 10px, 12px 12px'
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
    const outerCarriers = [...holder.querySelectorAll('span > span[aria-hidden="true"]')];
    expect(fetch).toHaveBeenCalledTimes(2);
    expect(outerCarriers).toHaveLength(1);
    const outerStyle = outerCarriers[0]?.getAttribute('style') ?? '';
    const paintStyle = outerCarriers[0]?.firstElementChild?.getAttribute('style') ?? '';
    expect(paintStyle).toContain('display:flex');
    expect(paintStyle).toContain('flex-direction:column');
    expect(paintStyle).toContain('height:20px');
    expect(outerStyle).toContain('margin-bottom:0px');
    const layerBoxes = Array.from(outerCarriers[0]?.firstElementChild?.children ?? []);
    const images = layerBoxes
      .map((layerBox) => layerBox.querySelector('img'))
      .filter((image): image is HTMLImageElement => Boolean(image));
    expect(layerBoxes).toHaveLength(2);
    expect(images).toHaveLength(2);
    // In normal-flow DOM paint order, the lower CSS background layer paints
    // first (earlier flex item) and the top background layer paints above it.
    expect(images[0]?.getAttribute('style')).toContain('width:12px');
    expect(images[1]?.getAttribute('style')).toContain('width:10px');
    expect(layerBoxes[0]?.getAttribute('style')).toContain('flex:0 0 100%');
    expect(layerBoxes[0]?.getAttribute('style')).toContain('height:100%');
    expect(layerBoxes[0]?.getAttribute('style')).toContain('margin-top:0px');
    expect(layerBoxes[0]?.getAttribute('style')).toContain('justify-content:flex-end');
    expect(layerBoxes[0]?.getAttribute('style')).toContain('align-items:flex-end');
    expect(layerBoxes[1]?.getAttribute('style')).toContain('flex:0 0 100%');
    expect(layerBoxes[1]?.getAttribute('style')).toContain('height:100%');
    expect(layerBoxes[1]?.getAttribute('style')).toContain('margin-top:-20px');
    expect(layerBoxes[1]?.getAttribute('style')).toContain('justify-content:flex-start');
    expect(layerBoxes[1]?.getAttribute('style')).toContain('align-items:flex-start');
    expect(images[0]?.getAttribute('style')).not.toContain('position:absolute');
    expect(images[0]?.getAttribute('style')).not.toContain('z-index:');
    expect(images[0]?.getAttribute('style')).not.toContain('display:none');
    expect(images[1]?.getAttribute('style')).not.toContain('position:absolute');
    expect(images[1]?.getAttribute('style')).not.toContain('z-index:');
    expect(images[1]?.getAttribute('style')).not.toContain('display:none');
  });

  it('stacks 2+ backdrop layers on a padded host inside one non-collapsing flex-column container', async () => {
    const writes: unknown[] = [];
    class ClipboardItemStub {
      constructor(public payload: Record<string, Blob | PromiseLike<Blob>>) {}
    }
    const preview = document.createElement('article');
    preview.setAttribute('data-easymde-preview-html-sink', '1');
    preview.innerHTML = '<h2>Padded multi-layer heading</h2>';
    Object.defineProperty(preview, 'innerText', { configurable: true, value: 'Padded multi-layer heading' });
    const topUrl = new URL('/assets/images/cupid-busy-heart.png', document.baseURI).href;
    const bottomUrl = new URL('/assets/images/fullstack-blue-h2.png', document.baseURI).href;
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
            height: '80px',
            'padding-top': '20px',
            'padding-right': '16px',
            'padding-bottom': '20px',
            'padding-left': '16px',
            'background-image': `url("${topUrl}"), url("${bottomUrl}")`,
            'background-position': 'left top, right bottom',
            'background-repeat': 'no-repeat, no-repeat',
            'background-size': '14px 14px, 18px 18px'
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
    const outerCarriers = [...holder.querySelectorAll('h2 > span[aria-hidden="true"]')];
    expect(outerCarriers).toHaveLength(1);
    const outerStyle = outerCarriers[0]?.getAttribute('style') ?? '';
    const paintStyle = outerCarriers[0]?.firstElementChild?.getAttribute('style') ?? '';
    expect(paintStyle).toContain('display:flex');
    expect(paintStyle).toContain('flex-direction:column');
    expect(paintStyle).toContain('height:80px');
    expect(outerStyle).toContain('margin-top:-20px');
    expect(outerStyle).toContain('margin-right:-16px');
    expect(outerStyle).toContain('margin-bottom:0px');
    expect(outerStyle).toContain('margin-left:-16px');
    expect(outerStyle).toContain('overflow:visible');
    const layers = Array.from(outerCarriers[0]?.firstElementChild?.children ?? []);
    expect(layers).toHaveLength(2);
    expect(layers[0]?.getAttribute('style')).toContain('flex:0 0 100%');
    expect(layers[0]?.getAttribute('style')).toContain('margin-top:0px');
    expect(layers[1]?.getAttribute('style')).toContain('flex:0 0 100%');
    expect(layers[1]?.getAttribute('style')).toContain('margin-top:-80px');
  });

  it('never emits a positive margin-bottom when paddingBoxHeight is null so following child margin-top is preserved', async () => {
    const writes: unknown[] = [];
    class ClipboardItemStub {
      constructor(public payload: Record<string, Blob | PromiseLike<Blob>>) {}
    }
    const preview = document.createElement('article');
    preview.setAttribute('data-easymde-preview-html-sink', '1');
    preview.innerHTML = '<div class="card"><p>Child with margin</p></div>';
    Object.defineProperty(preview, 'innerText', { configurable: true, value: 'Child with margin' });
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
        if (element.classList.contains('card') && !pseudoElement) {
          return declaration({
            display: 'block',
            height: 'auto',
            'padding-top': '20px',
            'padding-right': '16px',
            'padding-bottom': '20px',
            'padding-left': '16px',
            'background-image': `url("${imageUrl}")`,
            'background-position': 'left top',
            'background-repeat': 'no-repeat',
            'background-size': '16px 16px'
          });
        }
        if ('P' === element.tagName && !pseudoElement) {
          return declaration({ display: 'block', 'margin-top': '18px' });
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
    const carrier = holder.querySelector('section > section > span[aria-hidden="true"]');
    const carrierStyle = carrier?.getAttribute('style') ?? '';
    expect(carrierStyle).toContain('height:20px');
    expect(carrierStyle).toContain('margin-top:-20px');
    expect(carrierStyle).toContain('margin-bottom:0px');
    expect(carrierStyle).not.toContain('margin-bottom:20px');
  });

  it('wraps display:flex host block children in <section> and display:inline-flex host children in <span>', async () => {
    const writes: unknown[] = [];
    class ClipboardItemStub {
      constructor(public payload: Record<string, Blob | PromiseLike<Blob>>) {}
    }
    const preview = document.createElement('article');
    preview.setAttribute('data-easymde-preview-html-sink', '1');
    preview.innerHTML =
      '<div class="flex-card"><p>Block child</p></div><span class="inline-flex-badge"><span>Inline child</span></span>';
    Object.defineProperty(preview, 'innerText', { configurable: true, value: 'Block child\nInline child' });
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
        if (element.classList.contains('flex-card') && !pseudoElement) {
          return declaration({
            display: 'flex',
            'justify-content': 'center',
            height: '40px',
            'background-image': `url("${imageUrl}")`,
            'background-position': 'center',
            'background-repeat': 'no-repeat',
            'background-size': '20px 20px'
          });
        }
        if (element.classList.contains('inline-flex-badge') && !pseudoElement) {
          return declaration({
            display: 'inline-flex',
            'align-items': 'center',
            height: '24px',
            'background-image': `url("${imageUrl}")`,
            'background-position': 'center',
            'background-repeat': 'no-repeat',
            'background-size': '16px 16px'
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
    const rootSection = holder.firstElementChild;
    const flexCard = rootSection?.children[0];
    const inlineBadge = rootSection?.children[1];
    expect(flexCard?.children[1]?.tagName).toBe('SECTION');
    expect(flexCard?.children[1]?.querySelector('p')?.textContent).toBe('Block child');
    expect(inlineBadge?.children[1]?.tagName).toBe('SPAN');
    expect(inlineBadge?.children[1]?.textContent).toBe('Inline child');
  });

  it('synchronizes root backdrop carrier horizontal margins when clampPortableRootHorizontalPadding clamps root padding', () => {
    const root = document.createElement('section');
    root.setAttribute('style', 'padding-top:24px;padding-right:48px;padding-bottom:24px;padding-left:50px');
    const carrier = document.createElement('span');
    carrier.setAttribute('aria-hidden', 'true');
    carrier.setAttribute(
      'style',
      'display:flex;height:200px;margin-top:-24px;margin-right:-48px;margin-bottom:-176px;margin-left:-50px'
    );
    THEME_IMAGE_BACKDROP_CARRIERS.add(carrier);
    const ordinaryChild = document.createElement('p');
    ordinaryChild.setAttribute('style', 'margin-left:-10px;margin-right:-10px');
    root.append(carrier, ordinaryChild);

    clampPortableRootHorizontalPadding(root);

    const rootStyle = root.getAttribute('style') ?? '';
    const carrierStyle = carrier.getAttribute('style') ?? '';
    const ordinaryStyle = ordinaryChild.getAttribute('style') ?? '';
    expect(rootStyle).toContain('padding-left:16px');
    expect(rootStyle).toContain('padding-right:16px');
    expect(carrierStyle).toContain('margin-left:-16px');
    expect(carrierStyle).toContain('margin-right:-16px');
    expect(carrierStyle).toContain('margin-top:-24px');
    expect(carrierStyle).toContain('margin-bottom:-176px');
    expect(ordinaryStyle).toContain('margin-left:-10px');
    expect(ordinaryStyle).toContain('margin-right:-10px');
  });

  it('reads effective zeroed inline padding after quote pseudo-flow transfer when positioning blockquote backdrop carriers', async () => {
    const writes: unknown[] = [];
    class ClipboardItemStub {
      constructor(public payload: Record<string, Blob | PromiseLike<Blob>>) {}
    }
    const preview = document.createElement('article');
    preview.setAttribute('data-easymde-preview-html-sink', '1');
    preview.innerHTML = '<blockquote><p>Quoted text</p></blockquote>';
    Object.defineProperty(preview, 'innerText', { configurable: true, value: 'Quoted text' });
    const quote = preview.querySelector('blockquote');
    const paragraph = preview.querySelector('p');
    if (!quote || !paragraph) throw new Error('quote fixture missing');
    quote.getBoundingClientRect = () =>
      ({ top: 0, left: 0, right: 400, bottom: 80, width: 400, height: 80, x: 0, y: 0, toJSON: () => ({}) }) as DOMRect;
    paragraph.getBoundingClientRect = () =>
      ({ top: 20, left: 40, right: 384, bottom: 60, width: 344, height: 40, x: 40, y: 20, toJSON: () => ({}) }) as DOMRect;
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
        if ('BLOCKQUOTE' === element.tagName && '::before' === pseudoElement) {
          return declaration({
            bottom: 'auto',
            'border-bottom-style': 'none',
            'border-bottom-width': '0px',
            'border-left-style': 'none',
            'border-left-width': '0px',
            'border-right-style': 'none',
            'border-right-width': '0px',
            'border-top-style': 'none',
            'border-top-width': '0px',
            'box-sizing': 'content-box',
            content: '"“"',
            'counter-increment': 'none',
            'counter-reset': 'none',
            'counter-set': 'none',
            display: 'block',
            filter: 'none',
            float: 'none',
            height: '20px',
            left: '10px',
            'margin-bottom': '0px',
            'margin-left': '0px',
            'margin-right': '0px',
            'margin-top': '0px',
            mask: 'none',
            'mask-image': 'none',
            'max-block-size': 'none',
            'max-height': 'none',
            'max-inline-size': 'none',
            'max-width': 'none',
            'min-block-size': 'auto',
            'min-height': '0px',
            'min-inline-size': 'auto',
            'min-width': '0px',
            opacity: '1',
            'padding-bottom': '0px',
            'padding-left': '0px',
            'padding-right': '0px',
            'padding-top': '0px',
            position: 'absolute',
            right: 'auto',
            top: '8px',
            transform: 'none',
            visibility: 'visible',
            width: '20px',
            'font-size': '20px',
            'line-height': '20px',
            color: 'rgb(120, 120, 120)',
            'writing-mode': 'horizontal-tb',
            direction: 'ltr'
          });
        }
        if ('BLOCKQUOTE' === element.tagName && !pseudoElement) {
          return declaration({
            'block-size': 'auto',
            'border-bottom-style': 'none',
            'border-bottom-width': '0px',
            'border-left-style': 'none',
            'border-left-width': '0px',
            'border-right-style': 'none',
            'border-right-width': '0px',
            'border-top-style': 'none',
            'border-top-width': '0px',
            direction: 'ltr',
            display: 'block',
            float: 'none',
            height: 'auto',
            'inline-size': 'auto',
            'margin-bottom': '0px',
            'margin-left': '0px',
            'margin-right': '0px',
            'margin-top': '0px',
            'max-block-size': 'none',
            'max-height': 'none',
            'max-inline-size': 'none',
            'max-width': 'none',
            'min-block-size': 'auto',
            'min-height': '0px',
            'min-inline-size': 'auto',
            'min-width': 'auto',
            overflow: 'visible',
            width: 'auto',
            'box-sizing': 'border-box',
            'padding-top': '20px',
            'padding-right': '16px',
            'padding-bottom': '20px',
            'padding-left': '40px',
            position: 'relative',
            transform: 'none',
            visibility: 'visible',
            'writing-mode': 'horizontal-tb',
            'background-image': `url("${imageUrl}")`,
            'background-position': 'right bottom',
            'background-repeat': 'no-repeat',
            'background-size': '24px 24px'
          });
        }
        if ('P' === element.tagName && !pseudoElement) {
          return declaration({
            display: 'block',
            'margin-top': '0px',
            'margin-bottom': '0px'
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
    const quoteSection = holder.querySelector('section > section');
    const quoteStyle = quoteSection?.getAttribute('style') ?? '';
    expect(quoteStyle).toContain('padding-top:0px!important');
    expect(quoteStyle).toContain('padding-left:0px!important');
    const backdropCarrier = quoteSection?.querySelector(':scope > span[aria-hidden="true"]');
    const carrierStyle = backdropCarrier?.getAttribute('style') ?? '';
    expect(carrierStyle).toContain('margin-top:0px');
    expect(carrierStyle).toContain('margin-right:0px');
    expect(carrierStyle).toContain('margin-left:0px');
    expect(backdropCarrier?.firstElementChild?.getAttribute('style')).toContain('height:80px');
    expect(carrierStyle).toContain('margin-bottom:0px');
  });

  it('uses <span> for display:flex phrasing hosts (fullstack-blue h3 and p > span) while keeping <section> for flow hosts', async () => {
    const writes: unknown[] = [];
    class ClipboardItemStub {
      constructor(public payload: Record<string, Blob | PromiseLike<Blob>>) {}
    }
    const preview = document.createElement('article');
    preview.setAttribute('data-easymde-preview-html-sink', '1');
    preview.innerHTML =
      '<h3 class="fullstack-h3"><span class="content">Fullstack Blue H3</span></h3>' +
      '<p class="para-host"><span class="flex-in-p">Flex inside paragraph</span></p>' +
      '<div class="flow-flex-host"><p>Block child</p></div>';
    Object.defineProperty(preview, 'innerText', {
      configurable: true,
      value: 'Fullstack Blue H3\nFlex inside paragraph\nBlock child'
    });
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
        if (
          !pseudoElement &&
          (element.classList.contains('fullstack-h3') ||
            element.classList.contains('flex-in-p') ||
            element.classList.contains('flow-flex-host'))
        ) {
          return declaration({
            display: 'flex',
            'justify-content': 'center',
            height: '38px',
            'background-image': `url("${imageUrl}")`,
            'background-position': 'center',
            'background-repeat': 'no-repeat',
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
    const serializedHtml = await blobText(htmlBlob);
    const holder = document.createElement('div');
    holder.innerHTML = serializedHtml;

    const rootSection = holder.firstElementChild;
    const heading = rootSection?.children[0];
    const paragraph = rootSection?.children[1];
    const flowHost = rootSection?.children[2];

    expect(heading?.tagName).toBe('H3');
    expect(heading?.querySelector('section')).toBeNull();
    expect(heading?.children[0]?.getAttribute('aria-hidden')).toBe('true');
    expect(heading?.children[1]?.tagName).toBe('SPAN');
    expect(heading?.children[1]?.textContent).toBe('Fullstack Blue H3');

    expect(paragraph?.tagName).toBe('P');
    expect(paragraph?.querySelector('section')).toBeNull();
    const flexSpanInP = paragraph?.firstElementChild;
    expect(flexSpanInP?.tagName).toBe('SPAN');
    expect(flexSpanInP?.children[0]?.getAttribute('aria-hidden')).toBe('true');
    expect(flexSpanInP?.children[1]?.tagName).toBe('SPAN');
    expect(flexSpanInP?.children[1]?.textContent).toBe('Flex inside paragraph');
    // Confirm HTML5 innerHTML reparse did not split or implicitly close <p>.
    expect(rootSection?.querySelectorAll(':scope > p')).toHaveLength(1);
    expect(paragraph?.textContent).toBe('Flex inside paragraph');

    expect(flowHost?.tagName).toBe('SECTION');
    expect(flowHost?.children[0]?.getAttribute('aria-hidden')).toBe('true');
    expect(flowHost?.children[1]?.tagName).toBe('SECTION');
    expect(flowHost?.children[1]?.querySelector('p')?.textContent).toBe('Block child');
  });

  it('serializes a task checkbox caption with a multi-layer backdrop pseudo-element without missing-record errors', async () => {
    const writes: unknown[] = [];
    class ClipboardItemStub {
      constructor(public payload: Record<string, Blob | PromiseLike<Blob>>) {}
    }
    const preview = document.createElement('article');
    preview.setAttribute('data-easymde-preview-html-sink', '1');
    preview.innerHTML =
      '<ul class="task-list"><li class="task-list-item"><p><input class="easymde-task-checkbox" type="checkbox"> <strong class="layered-badge">Task caption</strong></p></li></ul>';
    Object.defineProperty(preview, 'innerText', { configurable: true, value: 'Task caption' });
    const layerA = new URL('/assets/images/cupid-busy-heart.png', document.baseURI).href;
    const layerB = new URL('/assets/images/fullstack-blue-h3.png', document.baseURI).href;
    const fetch = vi.fn(
      async (input: RequestInfo | URL) =>
        ({
          ok: true,
          blob: async () => new window.Blob([String(input)], { type: 'image/png' })
        }) as unknown as Response
    );
    const originalRect = Object.getOwnPropertyDescriptor(HTMLElement.prototype, 'getBoundingClientRect');
    const originalRangeClientRects = Object.getOwnPropertyDescriptor(Range.prototype, 'getClientRects');
    Object.defineProperty(HTMLElement.prototype, 'getBoundingClientRect', {
      configurable: true,
      value: function (this: HTMLElement): DOMRect {
        if (this.matches('input.easymde-task-checkbox')) {
          return { bottom: 112, height: 12, left: 100, right: 112, top: 100, width: 12, x: 100, y: 100 } as DOMRect;
        }
        if (this.matches('article, ul.task-list')) {
          return { bottom: 140, height: 40, left: 0, right: 400, top: 0, width: 400, x: 0, y: 0 } as DOMRect;
        }
        if (this.matches('li.task-list-item, p')) {
          return { bottom: 130, height: 30, left: 100, right: 400, top: 100, width: 300, x: 100, y: 100 } as DOMRect;
        }
        return (
          originalRect?.value?.call(this) ??
          ({ bottom: 0, height: 0, left: 0, right: 0, top: 0, width: 0, x: 0, y: 0 } as DOMRect)
        );
      }
    });
    Object.defineProperty(Range.prototype, 'getClientRects', {
      configurable: true,
      value: function (this: Range): DOMRect[] {
        const value = this.startContainer.nodeValue?.slice(this.startOffset, this.endOffset) ?? '';
        const width = value.trim() ? 64 : 0;
        return [{ bottom: 122, height: 16, left: 112, right: 112 + width, top: 102, width, x: 112, y: 102 } as DOMRect];
      }
    });
    try {
      const clipboard = createBrowserWechatClipboard({
        blob: window.Blob,
        clipboardItem: ClipboardItemStub,
        document,
        fetch,
        getComputedStyle: (element, pseudoElement) => {
          if ('INPUT' === element.tagName && pseudoElement) return declaration({ content: 'none' });
          if ('INPUT' === element.tagName) {
            return declaration({
              appearance: 'none',
              display: 'block',
              height: '12px',
              position: 'absolute',
              width: '12px'
            });
          }
          if (element.classList.contains('layered-badge') && '::before' === pseudoElement) {
            return declaration({
              content: '""',
              display: 'inline-block',
              position: 'static',
              'white-space': 'normal',
              width: '20px',
              height: '20px',
              'background-image': `url("${layerA}"), url("${layerB}")`,
              'background-position': 'left top, right bottom',
              'background-repeat': 'no-repeat, no-repeat',
              'background-size': '10px 10px, 12px 12px'
            });
          }
          if (pseudoElement) return computedStyle(element, pseudoElement);
          if ('ARTICLE' === element.tagName) {
            return declaration({
              'border-bottom-width': '0px',
              'border-left-width': '0px',
              'border-right-width': '0px',
              'border-top-width': '0px',
              'box-sizing': 'content-box',
              display: 'block',
              'padding-bottom': '0px',
              'padding-left': '0px',
              'padding-right': '0px',
              'padding-top': '0px',
              'white-space': 'normal'
            });
          }
          if (['SPAN', 'STRONG'].includes(element.tagName)) {
            return declaration({ display: 'inline', 'white-space': 'normal' });
          }
          return declaration({ display: 'block', 'white-space': 'normal' });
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
      const strong = holder.querySelector('strong');
      const images = Array.from(strong?.querySelectorAll('span[aria-hidden="true"] span[aria-hidden="true"] img') ?? []);
      expect(strong?.textContent).toContain('Task caption');
      expect(images).toHaveLength(2);
      expect(images.every((img) => (img.getAttribute('src') ?? '').startsWith('data:image/png;base64,'))).toBe(true);
    } finally {
      if (originalRect) Object.defineProperty(HTMLElement.prototype, 'getBoundingClientRect', originalRect);
      else delete (HTMLElement.prototype as unknown as { getBoundingClientRect?: unknown }).getBoundingClientRect;
      if (originalRangeClientRects) Object.defineProperty(Range.prototype, 'getClientRects', originalRangeClientRects);
      else delete (Range.prototype as unknown as { getClientRects?: unknown }).getClientRects;
    }
  });

  it('keeps inline phrasing hosts in inline flow without inserting block-level backdrop carriers', async () => {
    const writes: unknown[] = [];
    class ClipboardItemStub {
      constructor(public payload: Record<string, Blob | PromiseLike<Blob>>) {}
    }
    const preview = document.createElement('article');
    preview.setAttribute('data-easymde-preview-html-sink', '1');
    preview.innerHTML = '<p>Before <strong>word</strong> after</p>';
    Object.defineProperty(preview, 'innerText', { configurable: true, value: 'Before word after' });
    const imageUrl = new URL('/assets/images/cupid-busy-heart.png', document.baseURI).href;
    const fetch = vi.fn(
      async () =>
        ({ ok: true, blob: async () => new window.Blob(['theme image'], { type: 'image/png' }) }) as unknown as Response
    );
    const getComputedStyle = (element: Element, pseudoElement?: string): CSSStyleDeclaration => {
      if ('STRONG' === element.tagName && !pseudoElement) {
        return declaration({
          display: 'inline',
          background: `url("${imageUrl}") center / 16px 16px no-repeat`,
          'background-image': `url("${imageUrl}")`,
          'background-position': 'center',
          'background-repeat': 'no-repeat',
          'background-size': '16px 16px'
        });
      }
      if ('P' === element.tagName && '::before' === pseudoElement) {
        return declaration({
          content: '"Lead "',
          display: 'inline',
          background: `url("${imageUrl}") left center / 12px 12px no-repeat`,
          'background-image': `url("${imageUrl}")`,
          'background-position': 'left center',
          'background-repeat': 'no-repeat',
          'background-size': '12px 12px'
        });
      }
      return computedStyle(element, pseudoElement);
    };
    const clipboard = createBrowserWechatClipboard({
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

    await expect(clipboard.copy(preview)).resolves.toEqual({ method: 'clipboard', status: 'copied' });
    const item = (writes[0] as ClipboardItemStub[])[0];
    if (!item?.payload['text/html'] || !item?.payload['text/plain']) {
      throw new Error('clipboard payloads missing');
    }
    const html = await blobText(item.payload['text/html']);
    const plain = await blobText(item.payload['text/plain']);
    const holder = document.createElement('div');
    holder.innerHTML = html;

    const strong = holder.querySelector('strong');
    expect(strong).not.toBeNull();
    expect(strong?.querySelector('span[aria-hidden="true"]')).toBeNull();
    expect(strong?.querySelector('img')).toBeNull();
    expect(strong?.textContent).toBe('word');
    const strongStyle = strong?.getAttribute('style') ?? '';
    expect(strongStyle).toContain('display:inline');
    expect(strongStyle).toContain('background-image:url("data:image/png;base64,');
    expect(strongStyle).not.toContain('display:flow-root');

    const inlinePseudo = holder.querySelector('p > span[aria-hidden="true"]');
    expect(inlinePseudo).not.toBeNull();
    expect(inlinePseudo?.querySelector('span[aria-hidden="true"]')).toBeNull();
    expect(inlinePseudo?.querySelector('img')).toBeNull();
    expect(inlinePseudo?.getAttribute('style') ?? '').toContain('background-image:url("data:image/png;base64,');

    expect(plain).toBe('Lead Before word after');

    const dataImage = 'data:image/png;base64,iVBORw0KGgo=';
    const syncStyle = (element: Element, pseudoElement?: string): CSSStyleDeclaration => {
      if ('STRONG' === element.tagName && !pseudoElement) {
        return declaration({
          display: 'inline',
          background: `url("${dataImage}") center / 16px 16px no-repeat`,
          'background-image': `url("${dataImage}")`,
          'background-position': 'center',
          'background-repeat': 'no-repeat',
          'background-size': '16px 16px'
        });
      }
      return computedStyle(element, pseudoElement);
    };
    const syncPayload = serializeClipboardPayloadSynchronously(preview, mockStyleRuntime(syncStyle));
    expect(syncPayload).not.toBeNull();
    expect(syncPayload?.text).toBe('Before word after');
    const syncHolder = document.createElement('div');
    syncHolder.innerHTML = syncPayload?.html ?? '';
    const syncStrong = syncHolder.querySelector('strong');
    expect(syncStrong?.querySelector('span[aria-hidden="true"]')).toBeNull();
    expect(syncStrong?.querySelector('img')).toBeNull();
    expect(syncStrong?.getAttribute('style') ?? '').toContain(`background-image:url("${dataImage}")`);

    // Direct defensive guard: appendThemeImages must never inject a block-level
    // carrier or block image into an inline host.
    const directInline = document.createElement('strong');
    directInline.textContent = 'word';
    appendThemeImages(
      directInline,
      [{ layerIndex: 0, src: dataImage }],
      declaration({ display: 'inline', 'background-size': '16px 16px' }),
      false
    );
    expect(directInline.querySelector('span[aria-hidden="true"]')).toBeNull();
    expect(directInline.querySelector('img')).toBeNull();
    expect(directInline.textContent).toBe('word');
  });

  it('keeps horizontal backdrop bleed responsive only when content-box percentage math is exact and falls back to resolved pixels otherwise', async () => {
    const styleSheet = document.createElement('style');
    styleSheet.textContent = `
      .easymde-rendered-content.easymde-markdown-theme-phycat-sky blockquote blockquote.both-percent {
        --easymde-portable-padding-left: 5%;
        --easymde-portable-padding-right: 5%;
        padding-left: var(--easymde-portable-padding-left);
        padding-right: var(--easymde-portable-padding-right);
      }
      .easymde-rendered-content.easymde-markdown-theme-phycat-sky blockquote blockquote.one-side-percent-zero {
        --easymde-portable-padding-left: 10%;
        padding-left: var(--easymde-portable-padding-left);
        padding-right: 0px;
      }
      .easymde-rendered-content.easymde-markdown-theme-phycat-sky blockquote blockquote.mixed-padding {
        --easymde-portable-padding-left: 10%;
        padding-left: var(--easymde-portable-padding-left);
        padding-right: 20px;
      }
      .easymde-rendered-content.easymde-markdown-theme-phycat-sky blockquote blockquote.review-regression {
        --easymde-portable-padding-left: 10%;
        padding-left: var(--easymde-portable-padding-left);
        padding-right: 20px;
        margin: 0 40px;
        border: 2px solid black;
      }
      .easymde-rendered-content.easymde-markdown-theme-phycat-sky blockquote blockquote.margin-host {
        --easymde-portable-padding-left: 10%;
        --easymde-portable-padding-right: 10%;
        padding-left: var(--easymde-portable-padding-left);
        padding-right: var(--easymde-portable-padding-right);
        margin: 0 40px;
      }
      .easymde-rendered-content.easymde-markdown-theme-phycat-sky blockquote blockquote.border-host {
        --easymde-portable-padding-left: 10%;
        --easymde-portable-padding-right: 10%;
        padding-left: var(--easymde-portable-padding-left);
        padding-right: var(--easymde-portable-padding-right);
        border: 2px solid black;
      }
      .easymde-rendered-content.easymde-markdown-theme-phycat-sky blockquote blockquote.inline-block-host {
        --easymde-portable-padding-left: 10%;
        --easymde-portable-padding-right: 10%;
        padding-left: var(--easymde-portable-padding-left);
        padding-right: var(--easymde-portable-padding-right);
        display: inline-block;
      }
    `;
    document.head.appendChild(styleSheet);
    const writes: unknown[] = [];
    class ClipboardItemStub {
      constructor(public payload: Record<string, Blob | PromiseLike<Blob>>) {}
    }
    const preview = document.createElement('article');
    preview.className = 'easymde-rendered-content easymde-markdown-theme-phycat-sky';
    preview.setAttribute('data-easymde-preview-html-sink', '1');
    preview.innerHTML = [
      '<blockquote><blockquote class="both-percent"><p>Both percent</p></blockquote></blockquote>',
      '<blockquote><blockquote class="one-side-percent-zero"><p>One side percent</p></blockquote></blockquote>',
      '<blockquote><blockquote class="mixed-padding"><p>Mixed padding</p></blockquote></blockquote>',
      '<blockquote><blockquote class="review-regression"><p>Review regression</p></blockquote></blockquote>',
      '<blockquote><blockquote class="margin-host"><p>Margin host</p></blockquote></blockquote>',
      '<blockquote><blockquote class="border-host"><p>Border host</p></blockquote></blockquote>',
      '<blockquote><blockquote class="inline-block-host"><p>Inline-block host</p></blockquote></blockquote>'
    ].join('');
    Object.defineProperty(preview, 'innerText', {
      configurable: true,
      value: 'Both percent\nOne side percent\nMixed padding\nReview regression\nMargin host\nBorder host\nInline-block host'
    });
    document.body.appendChild(preview);
    const imageUrl = new URL('/assets/images/cupid-busy-heart.png', document.baseURI).href;
    const fetch = vi.fn(
      async () =>
        ({ ok: true, blob: async () => new window.Blob(['theme image'], { type: 'image/png' }) }) as unknown as Response
    );
    const baseBackdropStyle = {
      display: 'block',
      'box-sizing': 'border-box',
      height: '80px',
      'padding-top': '12px',
      'padding-bottom': '12px',
      'margin-left': '0px',
      'margin-right': '0px',
      'border-left-width': '0px',
      'border-right-width': '0px',
      'background-image': `url("${imageUrl}")`,
      'background-position': 'left top',
      'background-repeat': 'no-repeat',
      'background-size': '16px 16px'
    };
    try {
      const clipboard = createBrowserWechatClipboard({
        blob: window.Blob,
        clipboardItem: ClipboardItemStub,
        document,
        fetch,
        getComputedStyle: (element, pseudoElement) => {
          if (!pseudoElement && element.classList.contains('both-percent')) {
            return declaration({
              ...baseBackdropStyle,
              'padding-right': '30px',
              'padding-left': '30px',
              '--easymde-portable-padding-left': '5%',
              '--easymde-portable-padding-right': '5%'
            });
          }
          if (!pseudoElement && element.classList.contains('one-side-percent-zero')) {
            return declaration({
              ...baseBackdropStyle,
              'padding-right': '0px',
              'padding-left': '60px',
              '--easymde-portable-padding-left': '10%'
            });
          }
          if (!pseudoElement && element.classList.contains('mixed-padding')) {
            return declaration({
              ...baseBackdropStyle,
              'padding-right': '20px',
              'padding-left': '60px',
              '--easymde-portable-padding-left': '10%'
            });
          }
          if (!pseudoElement && element.classList.contains('review-regression')) {
            return declaration({
              ...baseBackdropStyle,
              'margin-left': '40px',
              'margin-right': '40px',
              'border-left-width': '2px',
              'border-left-style': 'solid',
              'border-right-width': '2px',
              'border-right-style': 'solid',
              'padding-right': '20px',
              'padding-left': '60px',
              '--easymde-portable-padding-left': '10%'
            });
          }
          if (!pseudoElement && element.classList.contains('margin-host')) {
            return declaration({
              ...baseBackdropStyle,
              'margin-left': '40px',
              'margin-right': '40px',
              'padding-right': '60px',
              'padding-left': '60px',
              '--easymde-portable-padding-left': '10%',
              '--easymde-portable-padding-right': '10%'
            });
          }
          if (!pseudoElement && element.classList.contains('border-host')) {
            return declaration({
              ...baseBackdropStyle,
              'border-left-width': '2px',
              'border-left-style': 'solid',
              'border-right-width': '2px',
              'border-right-style': 'solid',
              'padding-right': '60px',
              'padding-left': '60px',
              '--easymde-portable-padding-left': '10%',
              '--easymde-portable-padding-right': '10%'
            });
          }
          if (!pseudoElement && element.classList.contains('inline-block-host')) {
            return declaration({
              ...baseBackdropStyle,
              display: 'inline-block',
              'padding-right': '60px',
              'padding-left': '60px',
              '--easymde-portable-padding-left': '10%',
              '--easymde-portable-padding-right': '10%'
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
      const rootSection = holder.firstElementChild;
      const outerQuotes = Array.from(rootSection?.children ?? []);
      const innerQuote = (index: number): Element => {
        const quote = outerQuotes[index]?.querySelector(':scope > section');
        if (!quote) throw new Error(`projected nested blockquote #${index} missing`);
        return quote;
      };
      const quoteCarrier = (quote: Element): Element => {
        const carrier = quote.querySelector(':scope > span[aria-hidden="true"]');
        if (!carrier) throw new Error('backdrop carrier missing');
        return carrier;
      };

      // 1. Pure both-side percentage (zero border/margin, block host): exact negative percentage bleed.
      const bothPercentQuote = innerQuote(0);
      expect(declaredStyleValue(bothPercentQuote, 'padding-left')).toBe('5%');
      expect(declaredStyleValue(bothPercentQuote, 'padding-right')).toBe('5%');
      const bothCarrier = quoteCarrier(bothPercentQuote);
      const bothMarginLeft = declaredStyleValue(bothCarrier, 'margin-left');
      const bothMarginRight = declaredStyleValue(bothCarrier, 'margin-right');
      expect(bothMarginLeft).toBe('-5.5556%');
      expect(bothMarginRight).toBe('-5.5556%');
      for (const columnWidth of [600, 320]) {
        const hostPadding = columnWidth * 0.05;
        const contentWidth = columnWidth - hostPadding * 2;
        const leftBleed = contentWidth * (Number.parseFloat(bothMarginLeft) / 100);
        const rightBleed = contentWidth * (Number.parseFloat(bothMarginRight) / 100);
        expect(Math.abs(hostPadding + leftBleed)).toBeLessThan(0.01);
        expect(Math.abs(hostPadding + rightBleed)).toBeLessThan(0.01);
      }

      // 2. Single-side percentage + 0px opposite side (zero border/margin, block host): exact negative percentage bleed.
      const oneSideQuote = innerQuote(1);
      expect(declaredStyleValue(oneSideQuote, 'padding-left')).toBe('10%');
      const oneSideCarrier = quoteCarrier(oneSideQuote);
      const oneSideMarginLeft = declaredStyleValue(oneSideCarrier, 'margin-left');
      expect(oneSideMarginLeft).toBe('-11.1111%');
      expect(declaredStyleValue(oneSideCarrier, 'margin-right')).toBe('0px');
      for (const columnWidth of [600, 360]) {
        const hostLeftPadding = columnWidth * 0.1;
        const contentWidth = columnWidth - hostLeftPadding;
        const leftBleed = contentWidth * (Number.parseFloat(oneSideMarginLeft) / 100);
        expect(Math.abs(hostLeftPadding + leftBleed)).toBeLessThan(0.01);
      }

      // 3. Mixed `padding-left:10%; padding-right:20px` falls back to exact resolved `-px` bleed (0px drift at 600px).
      const mixedQuote = innerQuote(2);
      expect(declaredStyleValue(mixedQuote, 'padding-left')).toBe('10%');
      expect(declaredStyleValue(mixedQuote, 'padding-right')).toBe('20px');
      const mixedCarrier = quoteCarrier(mixedQuote);
      expect(declaredStyleValue(mixedCarrier, 'margin-left')).toBe('-60px');
      expect(declaredStyleValue(mixedCarrier, 'margin-right')).toBe('-20px');

      // 4. Combined Review #1 regression (`margin:0 40px; border:2px solid; padding-left:10%; padding-right:20px`):
      // falls back to resolved `-60px`/`-20px` instead of drifting inward by 11.56px at 600px.
      const reviewRegressionQuote = innerQuote(3);
      const reviewRegressionCarrier = quoteCarrier(reviewRegressionQuote);
      expect(declaredStyleValue(reviewRegressionCarrier, 'margin-left')).toBe('-60px');
      expect(declaredStyleValue(reviewRegressionCarrier, 'margin-right')).toBe('-20px');
      const reviewLeftBleedAt600 = Number.parseFloat(declaredStyleValue(reviewRegressionCarrier, 'margin-left'));
      const reviewRightBleedAt600 = Number.parseFloat(declaredStyleValue(reviewRegressionCarrier, 'margin-right'));
      expect(60 + reviewLeftBleedAt600).toBe(0);
      expect(20 + reviewRightBleedAt600).toBe(0);

      // 5. Non-zero horizontal margin (`margin:0 40px`) with auto width falls back to resolved `-px`.
      const marginCarrier = quoteCarrier(innerQuote(4));
      expect(declaredStyleValue(marginCarrier, 'margin-left')).toBe('-60px');
      expect(declaredStyleValue(marginCarrier, 'margin-right')).toBe('-60px');

      // 6. Non-zero horizontal border (`border:2px solid`) falls back to resolved `-px`.
      const borderCarrier = quoteCarrier(innerQuote(5));
      expect(declaredStyleValue(borderCarrier, 'margin-left')).toBe('-60px');
      expect(declaredStyleValue(borderCarrier, 'margin-right')).toBe('-60px');

      // 7. Shrink-to-fit `display:inline-block; width:auto` falls back to resolved `-px`.
      const inlineBlockCarrier = quoteCarrier(innerQuote(6));
      expect(declaredStyleValue(inlineBlockCarrier, 'margin-left')).toBe('-60px');
      expect(declaredStyleValue(inlineBlockCarrier, 'margin-right')).toBe('-60px');

      // 8. Explicit positive percentage width (`width:80%`) scales accurately for both content-box and border-box.
      const dataImage = 'data:image/png;base64,iVBORw0KGgo=';
      for (const [boxSizing, expectedMargin] of [
        ['content-box', '-6.25%'],
        ['border-box', '-7.1429%']
      ] as const) {
        const host = document.createElement('section');
        host.setAttribute(
          'style',
          `width:80%;box-sizing:${boxSizing};margin:0 auto;padding-top:12px;padding-left:5%;padding-right:5%`
        );
        host.textContent = 'Explicit percentage width';
        appendThemeImages(
          host,
          [{ layerIndex: 0, src: dataImage }],
          declaration({
            display: 'block',
            'box-sizing': boxSizing,
            height: '80px',
            'padding-top': '12px',
            'padding-left': '30px',
            'padding-right': '30px',
            'background-size': '16px 16px'
          }),
          false
        );
        const carrier = quoteCarrier(host);
        expect(declaredStyleValue(carrier, 'margin-left')).toBe(expectedMargin);
        expect(declaredStyleValue(carrier, 'margin-right')).toBe(expectedMargin);
      }

      // 8b. Width-clamped hosts (`max-width:400px` or `min-width:500px`) fall back to resolved `-px`.
      for (const clampDecl of ['max-width:400px', 'min-width:500px'] as const) {
        const clampedHost = document.createElement('section');
        clampedHost.setAttribute(
          'style',
          `${clampDecl};padding-top:12px;padding-left:10%;padding-right:10%`
        );
        clampedHost.textContent = 'Clamped width host';
        appendThemeImages(
          clampedHost,
          [{ layerIndex: 0, src: dataImage }],
          declaration({
            display: 'block',
            'box-sizing': 'border-box',
            height: '80px',
            'padding-top': '12px',
            'padding-left': '60px',
            'padding-right': '60px',
            'background-size': '16px 16px'
          }),
          false
        );
        const clampedCarrier = quoteCarrier(clampedHost);
        expect(declaredStyleValue(clampedCarrier, 'margin-left')).toBe('-60px');
        expect(declaredStyleValue(clampedCarrier, 'margin-right')).toBe('-60px');
      }

      // 9. Clamping a root with one percentage side and one oversized pixel side
      // updates only the clamped pixel side and leaves the responsive side intact.
      const mixedRoot = document.createElement('section');
      mixedRoot.setAttribute('style', 'padding-top:12px;padding-right:30px;padding-bottom:12px;padding-left:5%');
      const mixedRootCarrier = document.createElement('span');
      mixedRootCarrier.setAttribute('aria-hidden', 'true');
      mixedRootCarrier.setAttribute(
        'style',
        'display:flow-root;height:12px;margin-top:-12px;margin-right:-30px;margin-left:-5.2632%;margin-bottom:0px'
      );
      THEME_IMAGE_BACKDROP_CARRIERS.add(mixedRootCarrier);
      mixedRoot.appendChild(mixedRootCarrier);
      clampPortableRootHorizontalPadding(mixedRoot);
      expect(declaredStyleValue(mixedRoot, 'padding-left')).toBe('5%');
      expect(declaredStyleValue(mixedRoot, 'padding-right')).toBe('16px');
      expect(declaredStyleValue(mixedRootCarrier, 'margin-left')).toBe('-5.2632%');
      expect(declaredStyleValue(mixedRootCarrier, 'margin-right')).toBe('-16px');
    } finally {
      preview.remove();
      styleSheet.remove();
    }
  });

});
