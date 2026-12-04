import { describe, expect, it, vi } from 'vitest';

import { createBrowserWechatClipboard } from './create-browser-wechat-clipboard';
import {
  blobText,
  declaration,
  declaredStylePixels,
  declaredStyleValue,
  dispatchSuccessfulLegacyCopy,
  installClipboardTestEnvironment
} from './wechat-clipboard-test-fixtures';
import { keepStyle, portableStyleValue } from './wechat-style-policy';
import { TASK_CHECKBOX_PORTABLE_CHECKMARK_FONT_FAMILY } from './wechat-task-checkbox-style';
import { expectTaskStaticAllocation } from './wechat-task-static-flow-test-fixtures';

describe('task checkbox style policy', () => {
  it('leaves an ordinary zero line-height font shorthand unchanged', () => {
    const ordinary = document.createElement('span');
    const font = '16px / 0px Arial';
    expect(portableStyleValue('font', font, ordinary, declaration({}))).toBe(font);
    expect(keepStyle('font', font, ordinary)).toBe(true);
  });
});

describe('createBrowserWechatClipboard', () => {
  installClipboardTestEnvironment();

  it.each([335, 677] as const)(
    'derives the static task allocation from the measured formatting context at %ipx',
    async (width) => {
      await expectTaskStaticAllocation({ width });
    }
  );

  it('keeps the untransformed static allocation while the owner paints through a transform', async () => {
    await expectTaskStaticAllocation({
      assertSourceUnaffected: true,
      ownerTransform: 'matrix(1.05, 0, 0, 1.05, 0, 0)',
      width: 335
    });
  });

  it('derives an absolute pseudo allocation from the origin at its sibling slot', async () => {
    await expectTaskStaticAllocation({ beforePosition: 'static', width: 335 });
  });

  it.each([false, true] as const)('omits task zero line-height from static paint and keeps direct caption text in flow (%s path)', async (synchronousCopy) => {
    await expectTaskStaticAllocation({
      assertInlineCaption: true,
      assertSourceUnaffected: true,
      beforeContent: '"✓"',
      expectedBeforeText: '✓',
      synchronousCopy,
      taskFont: '16px / 0px Arial',
      taskLineHeight: '0px',
      width: 335
    });
  });

  it('keeps the 335px task paint allocation independent from its in-span U+2060 transport', async () => {
    await expectTaskStaticAllocation({
      assertPaintOnlyTransport: true,
      width: 335
    });
  });

  it.each([false, true] as const)('preserves non-zero task line-height for text pseudo paint (%s path)', async (synchronousCopy) => {
    await expectTaskStaticAllocation({
      beforeContent: '"✓"',
      expectedBeforeText: '✓',
      synchronousCopy,
      taskFont: '16px / 18px Arial',
      taskLineHeight: '18px',
      width: 335
    });
  });

  it('derives the task owner allocation from its containing block padding box', async () => {
    await expectTaskStaticAllocation({ sectionPaddingTop: '4px', width: 335 });
  });

  it('copies a mixed task list with one geometry owner and one ordinary static owner', async () => {
    await expectTaskStaticAllocation({
      assertSourceUnaffected: true,
      ownerTransform: 'matrix(1.05, 0, 0, 1.05, 0, 0)',
      secondOwnerStatic: true,
      width: 335
    });
  });


  it('fails explicitly when a painted task pseudo has no measurable allocation', async () => {
    await expectTaskStaticAllocation({
      expectedError: 'wechat-task-checkbox-static-flow-dimensions-unavailable',
      pseudoWidth: 'auto',
      width: 335
    });
  });

  it('fails explicitly when a flex owner cannot host the static task allocation', async () => {
    await expectTaskStaticAllocation({
      expectedError: 'wechat-task-checkbox-static-flow-container-unavailable',
      ownerDisplay: 'flex',
      width: 335
    });
  });

  it('fails explicitly when the normalized allocation is corrupted before the final assertion', async () => {
    await expectTaskStaticAllocation({
      corruptAllocation: true,
      expectedError: 'wechat-task-checkbox-static-flow-allocation-mismatch',
      width: 335
    });
  });

  it('ignores a CSS hidden source sibling before the owner', async () => {
    // The computed layout style decides flow participation, not the projected
    // attribute of a source sibling.
    await expectTaskStaticAllocation({ precedingSibling: 'hidden', width: 335 });
  });

  it('ignores an out of flow source sibling before the owner', async () => {
    await expectTaskStaticAllocation({ precedingSibling: 'absolute', width: 335 });
  });

  it('fails explicitly when a floated source sibling constrains the static task allocation', async () => {
    // A prior float in the same formatting context can displace the normalized
    // float, and the captured projection does not prove that offset.
    await expectTaskStaticAllocation({
      expectedError: 'wechat-task-checkbox-static-flow-origin-unavailable',
      precedingSibling: 'float',
      width: 335
    });
  });

  it('fails explicitly when a logical floated source sibling constrains the static task allocation', async () => {
    await expectTaskStaticAllocation({
      expectedError: 'wechat-task-checkbox-static-flow-origin-unavailable',
      precedingSibling: 'logical-float',
      width: 335
    });
  });

  it('ignores an absolutely positioned floated source sibling before the owner', async () => {
    // Float is inert on an absolutely positioned box, so the prior sibling stays
    // out of flow and the prospective origin remains provable.
    await expectTaskStaticAllocation({ precedingSibling: 'absolute-float', width: 335 });
  });

  it('fails explicitly when a floated sibling of a consumed chain box constrains the static task allocation', async () => {
    // The float can displace the chain box that owns the layout slot, so the
    // consumed containing block offset is no longer provable.
    await expectTaskStaticAllocation({
      chainSibling: 'float',
      expectedError: 'wechat-task-checkbox-static-flow-origin-unavailable',
      width: 335
    });
  });

  it('ignores an absolutely positioned sibling of a consumed chain box', async () => {
    // Float is inert on an absolutely positioned box, so the chain offset stays
    // provable and the sibling stays out of flow.
    await expectTaskStaticAllocation({ chainSibling: 'absolute', width: 335 });
  });

  it('keeps the physical task allocation across source widths', async () => {
    // The captured source width must not leak into the emitted allocation.
    await expectTaskStaticAllocation({ secondWidth: 677, width: 335 });
  });

  it('fails explicitly when an emitted in flow pseudo keeps active offsets', async () => {
    await expectTaskStaticAllocation({
      beforePosition: 'relative',
      expectedError: 'wechat-task-checkbox-static-flow-position-unavailable',
      width: 335
    });
  });

  it('keeps inert source clear on the converted static task layers', async () => {
    await expectTaskStaticAllocation({ sourceClear: 'both', width: 335 });
  });

  it('fails explicitly when the projected clear value is tampered with', async () => {
    await expectTaskStaticAllocation({
      corruptClear: true,
      expectedError: 'wechat-task-checkbox-static-flow-allocation-mismatch',
      width: 335
    });
  });

  it('fails explicitly when a normal flow pseudo produces line boxes', async () => {
    await expectTaskStaticAllocation({
      beforeContent: '"★"',
      beforePosition: 'static',
      expectedError: 'wechat-task-checkbox-static-flow-origin-unavailable',
      width: 335
    });
  });

  it('keeps the containing block plane when an intermediate box only contains size', async () => {
    await expectTaskStaticAllocation({
      liPaddingTop: '4px',
      sectionMarginTop: '8px',
      sectionNonContainingBlock: 'contain-size',
      width: 335
    });
  });

  it('keeps the containing block plane when an intermediate box only will changes opacity', async () => {
    await expectTaskStaticAllocation({
      liPaddingTop: '4px',
      sectionMarginTop: '8px',
      sectionNonContainingBlock: 'will-change-opacity',
      width: 335
    });
  });

  it('keeps the margin collapse context when an intermediate box clips overflow', async () => {
    // Clipping overflow is not a block formatting context, so the section's
    // first-child margin collapses through the list item and still moves the
    // layout-parent content plane by the collapsed margin.
    await expectTaskStaticAllocation({ liOverflow: 'clip', sectionMarginTop: '8px', width: 335 });
  });

  it('preserves a 20px first-child margin collapse in the static allocation', async () => {
    await expectTaskStaticAllocation({ liOverflow: 'clip', sectionMarginTop: '20px', width: 335 });
  });

  it('uses the settled layout position when outer margin collapse differs from the owner slot', async () => {
    await expectTaskStaticAllocation({
      expectedOwnerOriginTop: 0,
      liOverflow: 'clip',
      sectionMarginTop: '20px',
      width: 335
    });
  });

  it('ignores an absent pseudo that authors a non portable effect', async () => {
    // The tick is not emitted, so its authored rotate must not fail the copy.
    await expectTaskStaticAllocation({ afterContent: 'none', afterRotate: '90deg', width: 335 });
  });

  it('fails explicitly when a consumed ancestor paints through a non portable rotate', async () => {
    await expectTaskStaticAllocation({
      expectedError: 'wechat-task-checkbox-static-flow-transform-unavailable',
      liRotate: '90deg',
      width: 335
    });
  });

  it('fails explicitly when the owner paints through a non portable rotate', async () => {
    await expectTaskStaticAllocation({
      expectedError: 'wechat-task-checkbox-static-flow-transform-unavailable',
      ownerRotate: '90deg',
      width: 335
    });
  });

  it('keeps the physical task allocation for a right to left owner', async () => {
    // The physical anchor keeps the allocation direction independent, so an
    // RTL owner inside an LTR section keeps the same left anchored margins.
    await expectTaskStaticAllocation({ ownerDirection: 'rtl', width: 335 });
  });

  it('keeps the physical task allocation for a right to left formatting context', async () => {
    await expectTaskStaticAllocation({ direction: 'rtl', width: 335 });
  });

  it.each([false, true] as const)(
    'normalizes webfont/serif checkmark pseudo font while preserving inset checkbox static-flow geometry (%s path)',
    async (synchronousCopy) => {
      const writes: unknown[] = [];
      let legacyHtml = '';
      const originalExecCommand = Object.getOwnPropertyDescriptor(document, 'execCommand');
      class ClipboardItemStub {
        constructor(public payload: Record<string, Blob | PromiseLike<Blob>>) {
          if (synchronousCopy) throw new Error('synchronous-clipboard-item-failure');
        }
      }
      if (synchronousCopy) {
        Object.defineProperty(document, 'execCommand', {
          configurable: true,
          value: vi.fn(() => {
            legacyHtml = document.querySelector('.easymde-copy-sandbox')?.innerHTML ?? '';
            dispatchSuccessfulLegacyCopy();
            return true;
          })
        });
      }
      const preview = document.createElement('article');
      preview.setAttribute('data-easymde-preview-html-sink', '1');
      preview.innerHTML =
        '<ul class="task-list"><li class="task-list-item"><input class="easymde-task-checkbox" type="checkbox" checked>Done task</li></ul>';
      document.body.appendChild(preview);
      const sourceHtml = preview.innerHTML;
      const rect = (left: number, top: number, boxWidth: number, boxHeight: number): DOMRect =>
        ({
          bottom: top + boxHeight,
          height: boxHeight,
          left,
          right: left + boxWidth,
          top,
          width: boxWidth,
          x: left,
          y: top
        }) as DOMRect;
      const originalRect = Object.getOwnPropertyDescriptor(HTMLElement.prototype, 'getBoundingClientRect');
      const originalRangeClientRects = Object.getOwnPropertyDescriptor(Range.prototype, 'getClientRects');
      Object.defineProperty(HTMLElement.prototype, 'getBoundingClientRect', {
        configurable: true,
        value: function (this: HTMLElement): DOMRect {
          if (this.matches('article, ul.task-list')) return rect(0, 0, 655, 40);
          if (this.matches('li.task-list-item')) return rect(3.75, 4, 651.25, 27.75);
          if (this.matches('input.easymde-task-checkbox')) return rect(3.75, 10, 13, 13);
          return originalRect?.value?.call(this) ?? rect(0, 0, 0, 0);
        }
      });
      Object.defineProperty(Range.prototype, 'getClientRects', {
        configurable: true,
        value: (): DOMRect[] => [rect(24.25, 8, 60, 17.5)]
      });
      const webfontSerifStack = '"Local Web Serif", Lora, Georgia, "Times New Roman", serif';
      const baseStyle = {
        background: 'none',
        'background-color': 'rgba(0, 0, 0, 0)',
        'background-image': 'none',
        'border-bottom-style': 'none',
        'border-bottom-width': '0px',
        'border-left-style': 'none',
        'border-left-width': '0px',
        'border-right-style': 'none',
        'border-right-width': '0px',
        'border-top-style': 'none',
        'border-top-width': '0px',
        'box-shadow': 'none',
        'box-sizing': 'border-box',
        clear: 'none',
        color: 'rgb(15, 23, 42)',
        display: 'block',
        filter: 'none',
        float: 'none',
        font: `15px / 27.75px ${webfontSerifStack}`,
        'font-family': webfontSerifStack,
        'font-size': '15px',
        'font-weight': '400',
        height: 'auto',
        'line-height': '27.75px',
        'list-style-image': 'none',
        'list-style-position': 'outside',
        'list-style-type': 'none',
        'margin-bottom': '0px',
        'margin-left': '0px',
        'margin-right': '0px',
        'margin-top': '0px',
        'max-height': 'none',
        'max-width': 'none',
        'min-height': '0px',
        'min-width': '0px',
        opacity: '1',
        overflow: 'visible',
        'overflow-x': 'visible',
        'overflow-y': 'visible',
        'padding-bottom': '0px',
        'padding-left': '0px',
        'padding-right': '0px',
        'padding-top': '0px',
        position: 'static',
        transform: 'none',
        'transform-origin': '50% 50%',
        visibility: 'visible',
        width: 'auto',
        'z-index': 'auto'
      };
      try {
        const clipboard = createBrowserWechatClipboard({
          blob: Blob,
          clipboardItem: ClipboardItemStub as unknown as typeof ClipboardItem,
          document,
          getComputedStyle: (element, pseudo) => {
            if (pseudo) {
              if (element.matches('input.easymde-task-checkbox') && '::after' === pseudo) {
                return declaration({
                  ...baseStyle,
                  bottom: '0px',
                  color: 'rgb(255, 255, 255)',
                  content: '"✓"',
                  display: 'block',
                  font: `600 11px / 11px ${webfontSerifStack}`,
                  'font-family': webfontSerifStack,
                  'font-size': '11px',
                  'font-weight': '600',
                  height: '11px',
                  left: '0px',
                  'line-height': '11px',
                  position: 'absolute',
                  right: '0px',
                  'text-align': 'center',
                  top: '0px',
                  width: '11px'
                });
              }
              return declaration({ content: 'none', display: 'none' });
            }
            if (element.matches('input.easymde-task-checkbox')) {
              return declaration({
                ...baseStyle,
                '-webkit-appearance': 'none',
                appearance: 'none',
                background: 'rgb(231, 76, 60)',
                'background-color': 'rgb(231, 76, 60)',
                'border-bottom-color': 'rgb(231, 76, 60)',
                'border-bottom-style': 'solid',
                'border-bottom-width': '1px',
                'border-left-color': 'rgb(231, 76, 60)',
                'border-left-style': 'solid',
                'border-left-width': '1px',
                'border-radius': '2px',
                'border-right-color': 'rgb(231, 76, 60)',
                'border-right-style': 'solid',
                'border-right-width': '1px',
                'border-top-color': 'rgb(231, 76, 60)',
                'border-top-style': 'solid',
                'border-top-width': '1px',
                'box-shadow': 'rgb(255, 255, 255) 0px 0px 0px 2px inset',
                color: 'rgb(231, 76, 60)',
                display: 'inline-block',
                font: `600 11px / 11px ${webfontSerifStack}`,
                'font-family': webfontSerifStack,
                'font-size': '11px',
                'font-weight': '600',
                height: '13px',
                'line-height': '11px',
                'margin-right': '7.5px',
                'margin-top': '3px',
                'max-width': '13px',
                'min-width': '13px',
                position: 'relative',
                'text-align': 'center',
                width: '13px'
              });
            }
            if (element.matches('li.task-list-item')) {
              return declaration({ ...baseStyle, display: 'list-item' });
            }
            return declaration(baseStyle);
          },
          getSelection: () => window.getSelection(),
          pageOffset: () => ({ x: 0, y: 0 }),
          scrollTo: vi.fn(),
          write: vi.fn(async (items: unknown[]) => {
            writes.push(...items);
          })
        });
        await clipboard.copy(preview);
        const modernHtmlBlob = (writes[0] as ClipboardItemStub | undefined)?.payload['text/html'];
        if (!synchronousCopy && !modernHtmlBlob) throw new Error('missing-html-blob');
        const html = synchronousCopy ? legacyHtml : await blobText(modernHtmlBlob as Blob | PromiseLike<Blob>);
        const parsed = new DOMParser().parseFromString(html, 'text/html');
        const checkbox = parsed.querySelector('[role="checkbox"][aria-checked="true"]');
        expect(checkbox).toBeTruthy();
        const marker = checkbox?.querySelector('span[aria-hidden="true"]');
        if (!marker) throw new Error('missing-checkmark-marker');
        expect(marker.textContent).toBe('✓');
        expect(declaredStyleValue(marker, 'font-family')).toBe(
          TASK_CHECKBOX_PORTABLE_CHECKMARK_FONT_FAMILY
        );
        expect(declaredStyleValue(marker, 'font')).toBe(
          `600 11px / 11px ${TASK_CHECKBOX_PORTABLE_CHECKMARK_FONT_FAMILY}`
        );
        expect(declaredStylePixels(marker, 'width')).toBe(11);
        expect(declaredStylePixels(marker, 'height')).toBe(11);
        expect(declaredStyleValue(marker, 'float')).toBe('left');
        expect(declaredStyleValue(marker, 'position')).toBe('static');
        expect(declaredStylePixels(marker, 'margin-left')).toBe(0);
        expect(declaredStylePixels(marker, 'margin-right')).toBe(-11);
        expect(declaredStylePixels(marker, 'margin-top')).toBe(0);
        expect(declaredStylePixels(marker, 'margin-bottom')).toBe(-11);
        expect(preview.innerHTML).toBe(sourceHtml);
      } finally {
        preview.remove();
        if (originalRect) Object.defineProperty(HTMLElement.prototype, 'getBoundingClientRect', originalRect);
        if (originalRangeClientRects) {
          Object.defineProperty(Range.prototype, 'getClientRects', originalRangeClientRects);
        } else {
          delete (Range.prototype as Partial<Range>).getClientRects;
        }
        if (originalExecCommand) Object.defineProperty(document, 'execCommand', originalExecCommand);
        else delete (document as Partial<Document>).execCommand;
      }
    }
  );
});
