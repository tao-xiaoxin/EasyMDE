import { readFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import { expect, test } from '@playwright/test';
import { build } from 'vite';

const repo = new URL('../../../', import.meta.url);
const serializer = fileURLToPath(new URL(
  'frontend/src/integrations/browser/wechat/create-browser-wechat-clipboard.ts', repo
));

async function sampleOuterBorder(page) {
  const box = await page.locator('table').first().boundingBox();
  const png = await page.screenshot({ scale: 'css' });
  return page.evaluate(async ({ png, x, y }) => {
    const image = new Image();
    image.src = `data:image/png;base64,${png}`;
    await image.decode();
    const canvas = document.createElement('canvas');
    canvas.width = image.width;
    canvas.height = image.height;
    const ctx = canvas.getContext('2d');
    ctx.drawImage(image, 0, 0);
    const pixel = (offset) => [...ctx.getImageData(x + offset, y, 1, 1).data];
    return { corner: pixel(1), straightEdge: pixel(20) };
  }, { png: png.toString('base64'), x: Math.ceil(box.x), y: Math.ceil(box.y) });
}

test('portable native rounded table keeps its outer paint and a single reachable scroll owner', async ({ page, context }) => {
  const [{ output }] = await build({
    configFile: false,
    logLevel: 'silent',
    build: { write: false, lib: { entry: serializer, name: 'WechatClipboard', formats: ['iife'] } }
  });
  const css = await Promise.all(['assets/css/frontend/base.css', 'assets/themes/article/bloom-verdant.css']
    .map((path) => readFile(new URL(path, repo), 'utf8')));
  const negatives = [
    ['square', 'border-radius:0'],
    ['flat ellipse', 'border-radius:14px / 0px'],
    ['transparent border', 'border-color:transparent'],
    ['no outer border', 'border:none'],
    ['one-axis clip', 'overflow-x:clip'],
    ['spaced', 'border-spacing:2px 0'],
    ['collapsed', 'border-collapse:collapse'],
    ['fixed layout', 'table-layout:fixed']
  ];
  const table = (name, style) => `<table style="${style}"><thead><tr><th>${name}</th><th>Last</th></tr></thead>
    <tbody><tr><td>First cell</td><td>Last cell</td></tr></tbody></table>`;
  await context.route('**/*', (route) => route.abort());
  await page.setViewportSize({ width: 760, height: 400 });
  await page.setContent(`<button>Copy</button>
    <article data-easymde-preview-html-sink="1" class="easymde-rendered-content easymde-markdown-theme-bloom-verdant">
      ${table('Rounded', 'min-width:520px')}
      ${table('Clipped', 'overflow:hidden')}
      ${negatives.map(([name, style]) => table(name, style)).join('')}
      ${table('Block scroller', 'display:block;overflow:auto')}
    </article>`);
  await page.addStyleTag({ content: css.join('\n') });
  await page.addScriptTag({ content: output[0].code });
  await page.evaluate(() => {
    const preview = document.querySelector('article');
    const runtime = {
      blob: Blob,
      clipboardItem: class { constructor(data) { this.data = data; } },
      document,
      getComputedStyle: window.getComputedStyle.bind(window),
      getSelection: () => window.getSelection(),
      pageOffset: () => ({ x: window.scrollX, y: window.scrollY }),
      scrollTo: (x, y) => window.scrollTo(x, y),
      write: async ([item]) => { window.html = await (await item.data['text/html']).text(); }
    };
    const modern = WechatClipboard.createBrowserWechatClipboard(runtime);
    const legacy = WechatClipboard.createBrowserWechatClipboard({ ...runtime, clipboardItem: null, write: null });
    // Intercept only the final transports. Use a real click and serialize the
    // live CSSOM, without calling the system Clipboard on either path.
    document.execCommand = (command) => {
      if (command !== 'copy') return false;
      const clipboardData = new DataTransfer();
      const handled = !document.dispatchEvent(new ClipboardEvent('copy', { clipboardData, cancelable: true }));
      window.html = clipboardData.getData('text/html');
      return handled;
    };
    window.prepareLegacy = () => legacy.prepare(preview);
    document.querySelector('button').onclick = () => {
      window.html = '';
      window.result = (window.useLegacy ? legacy : modern).copy(preview, { pngConversionEnabled: false });
    };
  });

  const originalSource = await page.locator('article').innerHTML();
  const sourceBorder = await sampleOuterBorder(page);
  expect(sourceBorder.corner).not.toEqual(sourceBorder.straightEdge);
  const destination = await context.newPage();
  await destination.setViewportSize({ width: 760, height: 400 });

  let modernHtml;
  for (const useLegacy of [false, true]) {
    await page.evaluate(async (useLegacy) => {
      window.useLegacy = useLegacy;
      if (useLegacy) await window.prepareLegacy();
    }, useLegacy);
    await page.getByRole('button', { name: 'Copy' }).click();
    expect(await page.evaluate(() => window.result)).toEqual({
      status: 'copied', method: useLegacy ? 'legacy' : 'clipboard'
    });
    const html = await page.evaluate(() => window.html);
    if (useLegacy) expect(html).toBe(modernHtml);
    else modernHtml = html;
    await destination.setContent(html);

    const tables = destination.locator('table');
    const rounded = tables.first();
    await expect(rounded).toHaveCSS('border-radius', '14px');
    await expect(rounded.locator('th').first()).toHaveCSS('border-top-left-radius', '13px');
    const portableBorder = await sampleOuterBorder(destination);
    expect(portableBorder.straightEdge).toEqual(sourceBorder.straightEdge);
    expect(portableBorder.corner).not.toEqual(portableBorder.straightEdge);
    await expect(rounded).toHaveCSS('border-collapse', 'separate');
    await expect(rounded).toHaveCSS('overflow', 'visible');
    await expect(rounded).toHaveAttribute('data-ignore-width', '');
    await expect(rounded.locator('..')).toHaveAttribute('data-ignore-width', '');
    await expect(tables.nth(1)).toHaveCSS('border-collapse', 'separate');
    await expect(tables.nth(1)).toHaveCSS('overflow', 'hidden');
    for (const [name] of negatives) {
      const unchanged = tables.filter({ has: destination.getByRole('columnheader', { name, exact: true }) });
      await expect(unchanged).toHaveCSS('border-collapse', 'collapse');
      await expect(unchanged).toHaveCSS('overflow', 'visible');
    }
    const blockTable = tables.last();
    await expect(blockTable).toHaveCSS('display', 'block');
    await expect(blockTable).toHaveCSS('border-collapse', 'separate');
    await expect(blockTable).toHaveCSS('overflow', 'visible');
    await expect(blockTable.locator('..')).toHaveCSS('overflow-x', 'auto');

    // Isolate the causal property. The existing radius declarations and cell
    // paint stay intact when the collapsed model squares off the outer line.
    await rounded.evaluate((table) => table.style.setProperty('border-collapse', 'collapse', 'important'));
    const collapsed = await sampleOuterBorder(destination);
    expect(collapsed.corner).toEqual(collapsed.straightEdge);
    await rounded.evaluate((table) => table.style.setProperty('border-collapse', 'separate', 'important'));

    await destination.setViewportSize({ width: 320, height: 400 });
    const reach = await rounded.evaluate((table) => {
      const owner = table.parentElement;
      const viewport = owner.getBoundingClientRect();
      const first = table.rows[0].cells[0];
      const last = table.rows[0].cells[1];
      owner.scrollLeft = 0;
      const startGap = first.getBoundingClientRect().left - viewport.left;
      owner.scrollLeft = owner.scrollWidth;
      const endGap = viewport.right - last.getBoundingClientRect().right;
      return {
        axis: getComputedStyle(owner).overflowX,
        owner: owner.tagName,
        startGap,
        endGap,
        scroll: owner.scrollLeft,
        tableWidth: table.getBoundingClientRect().width,
        documentWidth: document.documentElement.scrollWidth
      };
    });
    expect(reach).toMatchObject({ axis: 'auto', owner: 'SECTION', documentWidth: 320 });
    expect(reach.scroll).toBeGreaterThan(0);
    expect(reach.tableWidth).toBeGreaterThanOrEqual(520);
    expect(reach.startGap).toBeGreaterThanOrEqual(0);
    expect(reach.startGap).toBeLessThanOrEqual(2);
    expect(reach.endGap).toBeGreaterThanOrEqual(0);
    expect(reach.endGap).toBeLessThanOrEqual(2);
    await destination.setViewportSize({ width: 760, height: 400 });
  }
  // A stylesheet-only change at the same geometry must expire the prepared
  // model without relying on a change to the source node's markup.
  await page.addStyleTag({ content: 'article > table:first-child { border-color: transparent !important; }' });
  await page.evaluate(() => { window.useLegacy = false; });
  await page.getByRole('button', { name: 'Copy' }).click();
  expect(await page.evaluate(() => window.result)).toEqual({ status: 'copied', method: 'clipboard' });
  await destination.setContent(await page.evaluate(() => window.html));
  await expect(destination.locator('table').first()).toHaveCSS('border-collapse', 'collapse');
  expect(await page.locator('article').innerHTML()).toBe(originalSource);
  await expect(page.locator('.easymde-copy-sandbox')).toHaveCount(0);
});
