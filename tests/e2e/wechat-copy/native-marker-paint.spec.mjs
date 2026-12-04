import { readFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import { expect, test } from '@playwright/test';
import { build } from 'vite';

const repo = new URL('../../../', import.meta.url);
const serializer = fileURLToPath(new URL(
  'frontend/src/integrations/browser/wechat/create-browser-wechat-clipboard.ts',
  repo
));

function inspectListPaint(selector) {
  const properties = ['color', 'font-weight', 'font-size', 'font-variant-numeric'];
  const paint = (element, pseudo) => {
    const style = getComputedStyle(element, pseudo);
    return properties.map((property) => style.getPropertyValue(property));
  };
  return [...document.querySelector(selector).querySelectorAll('li, section[role=listitem]')].map((li) => {
    const first = li.firstChild;
    const textOwner = first.nodeType === Node.TEXT_NODE ? li : first;
    const style = getComputedStyle(li);
    return {
      marker: paint(li, '::marker'),
      text: paint(textOwner),
      listStyleType: style.listStyleType
    };
  });
}

function inspectItemGeometry(selector) {
  const item = document.querySelector(selector);
  const box = item.getBoundingClientRect();
  const style = getComputedStyle(item);
  const walker = document.createTreeWalker(item, NodeFilter.SHOW_TEXT);
  const textBoxes = [];
  for (let text = walker.nextNode(); text; text = walker.nextNode()) {
    const range = document.createRange();
    range.selectNodeContents(text);
    for (const rect of range.getClientRects()) {
      textBoxes.push([rect.left - box.left, rect.top - box.top, rect.width, rect.height]);
    }
  }
  return {
    boxHeight: box.height,
    spacing: ['margin-top', 'padding-left', 'padding-top', 'line-height'].map((property) => style.getPropertyValue(property)),
    textBoxes
  };
}

test('native list marker paint survives portable copy without a destination theme', async ({ page, context }) => {
  const [{ output }] = await build({
    configFile: false,
    logLevel: 'silent',
    build: { write: false, lib: { entry: serializer, name: 'WechatClipboard', formats: ['iife'] } }
  });
  const [articleCss, codeCss, baseCss] = await Promise.all([
    readFile(new URL('assets/themes/article/bloom-verdant.css', repo), 'utf8'),
    readFile(new URL('assets/themes/code/typora-derived.css', repo), 'utf8'),
    readFile(new URL('assets/css/frontend/base.css', repo), 'utf8')
  ]);
  await context.route('**/*', (route) => route.abort());
  await page.setContent(`
    <button>Copy</button>
    <article class="easymde-rendered-content easymde-markdown-theme-bloom-verdant easymde-code-theme-bloom-verdant-code">
      <ol start="5" reversed type="A"><li>Order <a href="#sample">Link</a> tail<ul><li>Nested</li></ul></li><li>Next</li><li value="2"><p>Override</p></li></ol>
      <ol><li>Decimal</li></ol>
      <ul class="geometry"><li>Bullet<br>Next line</li></ul>
      <ul><li><p>Outer</p></li><li><p>Parent</p>
      <ul><li>Inner one</li><li>Inner two</li></ul>
      </li><li><p>Sibling</p>
      <ul><li>Inner three</li></ul></li></ul>
      <ul class="custom"><li>Custom marker</li></ul>
    </article>`);
  await page.addStyleTag({ content: `${baseCss}\n${articleCss}\n${codeCss}
    .custom > li::marker { content: "* "; color: purple; }
    article .geometry > li { margin: 0.5em 0; padding: 0.5em 1em; line-height: 1.5; }
  ` });
  await page.addScriptTag({ content: output[0].code });
  const destination = await context.newPage();
  const originalSourceMarkup = await page.locator('article').innerHTML();
  await page.evaluate(() => {
    const preview = document.querySelector('article');
    // Intercept only the final write transport. The click and serializer are
    // real browser work; no native Clipboard permission or write is used.
    const runtime = {
      blob: Blob,
      clipboardItem: class { constructor(data) { this.data = data; } },
      document,
      getComputedStyle: window.getComputedStyle.bind(window),
      getSelection: () => window.getSelection(),
      pageOffset: () => ({ x: 0, y: 0 }),
      scrollTo: () => {},
      write: async ([item]) => {
        window.copiedPayload = {
          html: await (await item.data['text/html']).text(),
          text: await (await item.data['text/plain']).text()
        };
      }
    };
    const clipboard = WechatClipboard.createBrowserWechatClipboard(runtime);
    const compatibility = WechatClipboard.createBrowserWechatClipboard({
      ...runtime,
      clipboardItem: null,
      write: null
    });
    window.prepareCopy = () => clipboard.prepare(preview);
    // Simulate the synchronous write denial, then capture the legacy MIME pair
    // on an in-memory event, not via the system's execCommand implementation.
    const denied = WechatClipboard.createBrowserWechatClipboard({
      ...runtime,
      write: () => { throw new Error('synthetic Clipboard API denial'); }
    });
    document.execCommand = (command) => {
      if (command !== 'copy') return false;
      const clipboardData = new DataTransfer();
      const handled = !document.dispatchEvent(new ClipboardEvent('copy', { clipboardData, cancelable: true }));
      window.copiedPayload = {
        html: clipboardData.getData('text/html'),
        text: clipboardData.getData('text/plain')
      };
      return handled;
    };
    window.prepareCompatibilityCopy = () => compatibility.prepare(preview);
    document.querySelector('button').onclick = () => {
      window.copiedPayload = null;
      const port = window.copyMode === 'legacy' ? compatibility : window.copyMode === 'fallback' ? denied : clipboard;
      window.copyResult = port.copy(preview, { pngConversionEnabled: false });
    };
  });
  const copy = async (mode = 'modern') => {
    await page.evaluate((mode) => { window.copyMode = mode; }, mode);
    const source = await page.evaluate(inspectListPaint, 'article');
    await page.getByRole('button', { name: 'Copy' }).click();
    expect(await page.evaluate(() => window.copyResult)).toMatchObject({
      status: 'copied', method: mode === 'modern' ? 'clipboard' : 'legacy'
    });
    const payload = await page.evaluate(() => window.copiedPayload);
    expect(payload.text).toContain('Order Link tail');
    await destination.setContent(payload.html);
    const pasted = await destination.evaluate(inspectListPaint, 'body');
    expect(await page.locator('article').innerHTML()).toBe(originalSourceMarkup);
    return { source, pasted, payload };
  };

  const { source, pasted, payload } = await copy();
  expect((await copy('fallback')).payload).toEqual(payload);
  await page.evaluate(() => window.prepareCompatibilityCopy());
  expect((await copy('legacy')).payload).toEqual(payload);

  expect(source[0].marker[0]).not.toBe(source[0].text[0]);
  const projectedItems = destination.locator('ul > li > section[role=list] > section[role=listitem]');
  await expect(projectedItems).toHaveCount(3);
  const expectedRing = { color: 'rgba(160, 176, 167, 0.72)', display: 'list-item', type: 'circle' };
  const inspectProjectedOwners = () => projectedItems.evaluateAll((items) => items.map((item) => {
    const style = getComputedStyle(item);
    return { color: item.style.color, display: style.display, type: style.listStyleType };
  }));
  expect(await inspectProjectedOwners()).toEqual(Array(3).fill(expectedRing));
  expect(pasted.slice(0, -1)).toEqual(source.slice(0, -1));
  const customMarker = pasted.at(-1);
  expect(customMarker.marker.slice(0, 3)).toEqual(customMarker.text.slice(0, 3));
  expect(customMarker.text).toEqual(source.at(-1).text);
  const reversedList = destination.locator('ol').first();
  await expect(reversedList.locator('li').first()).toHaveCSS('color', source[0].marker[0]);
  await expect(reversedList).toHaveAttribute('start', '5');
  await expect(reversedList).toHaveAttribute('reversed', '');
  await expect(reversedList).toHaveAttribute('type', 'A');
  await expect(reversedList.locator(':scope > li').last()).toHaveAttribute('value', '2');
  await expect(destination.locator('ol > li > ul > li')).toHaveText('Nested');
  await expect(destination.getByRole('link', { name: 'Link' })).toHaveCSS('color',
    await page.getByRole('link', { name: 'Link' }).evaluate((link) => getComputedStyle(link).color));
  await expect(destination.locator('ol > li').first()).toHaveCSS('list-style-type', 'upper-alpha');
  await expect(destination.getByRole('listitem')).toHaveCount(13);
  await expect(destination.locator('ol > li:first-child > span').filter({ hasText: 'tail' })).toHaveCSS('color', source[0].text[0]);
  // Verdant's bullet is 0.98em; moving that size to LI must not shrink its
  // em-based spacing, line boxes, or the two lines of actual content.
  const previewGeometry = await page.evaluate(inspectItemGeometry, '.geometry > li');
  expect(previewGeometry.spacing).toEqual(['8px', '16px', '8px', '24px']);
  expect(previewGeometry.boxHeight).toBe(64);
  expect(previewGeometry.textBoxes).toHaveLength(2);
  expect(await destination.evaluate(inspectItemGeometry, 'section > ul:first-of-type > li')).toEqual(previewGeometry);
  const cdp = await context.newCDPSession(destination);
  try {
    const { nodes } = await cdp.send('Accessibility.getFullAXTree');
    const markers = nodes.filter((node) => node.role?.value === 'ListMarker');
    expect(markers.map((node) => node.name.value.trim()).sort()).toEqual([
      '1.', 'B.', 'D.', 'E.', '•', '•', '•', '•', '•', '◦', '◦', '◦', '◦'
    ]);
  } finally {
    await cdp.detach();
  }

  await destination.setViewportSize({ width: 320, height: 720 });
  expect(await inspectProjectedOwners()).toEqual(Array(3).fill(expectedRing));
  expect(await destination.evaluate(inspectListPaint, 'body')).toEqual(pasted);

  // Alter only pseudo paint. The source HTML and element geometry are identical.
  await page.evaluate(() => window.prepareCopy());
  const itemGeometry = await page.locator('article > ol > li').first().boundingBox();
  await page.addStyleTag({ content: `
    article > ol > li::marker { color: rgb(116, 50, 132) !important; }
    article > ul > li > ul > li::marker { color: rgb(55, 91, 130) !important; }
  ` });
  expect(await page.locator('article > ol > li').first().boundingBox()).toEqual(itemGeometry);
  const recolored = await copy();
  expect(recolored.source[0].marker[0]).not.toBe(source[0].marker[0]);
  expect(recolored.pasted[0]).toEqual(recolored.source[0]);
  expect(await inspectProjectedOwners()).toEqual(Array(3).fill({ ...expectedRing, color: 'rgb(55, 91, 130)' }));
  expect(recolored.pasted.slice(0, -1)).toEqual(recolored.source.slice(0, -1));
});
