import assert from 'node:assert/strict';
import test from 'node:test';

import {
  assertPayloadMatchesProjection,
  expectedPortablePayloadPadding,
  readProjectedPreviewBoundary
} from '../e2e/wechat-copy/payload-projection.mjs';

function makeBoundary({ padding, paddingUnits }) {
  return {
    backgroundColor: 'rgb(255, 255, 255)',
    backgroundImage: 'none',
    backgroundPosition: '0% 0%',
    backgroundRepeat: 'repeat',
    backgroundSize: 'auto',
    borderRadius: '0px',
    boxShadow: 'none',
    connected: true,
    margin: ['0px', '0px', '0px', '0px'],
    materializedImageCount: 0,
    padding,
    paddingUnits
  };
}

test('expectedPortablePayloadPadding distinguishes authored 5% from fixed 30px at a 600px projection width', () => {
  // At 600px projection width, both `5%` and `30px` resolve to `30px` in getComputedStyle.
  const measuredAt600px = ['0px', '30px', '0px', '30px'];

  assert.deepEqual(
    expectedPortablePayloadPadding(measuredAt600px, ['px', '%', 'px', '%']),
    ['0px', '30px', '0px', '30px']
  );
  assert.deepEqual(
    expectedPortablePayloadPadding(measuredAt600px, ['px', 'px', 'px', 'px']),
    ['0px', '16px', '0px', '16px']
  );
  assert.deepEqual(
    expectedPortablePayloadPadding(measuredAt600px, ['px', '30px', 'px', '5%']),
    ['0px', '16px', '0px', '30px']
  );
  // Default omission preserves fixed-pixel clamping for callers without unit metadata.
  assert.deepEqual(
    expectedPortablePayloadPadding(measuredAt600px),
    ['0px', '16px', '0px', '16px']
  );
});

test('assertPayloadMatchesProjection accepts preserved 5% and clamped 30px while rejecting unit/value mismatches', () => {
  const percentProjection = makeBoundary({
    padding: ['0px', '30px', '0px', '30px'],
    paddingUnits: ['px', '%', 'px', '%']
  });
  const fixedProjection = makeBoundary({
    padding: ['0px', '30px', '0px', '30px'],
    paddingUnits: ['px', 'px', 'px', 'px']
  });

  // Preserved 5% at 600px passes.
  assertPayloadMatchesProjection(
    makeBoundary({ padding: ['0px', '30px', '0px', '30px'], paddingUnits: ['px', '%', 'px', '%'] }),
    percentProjection,
    'percent preserved'
  );
  // Clamped 30px -> 16px at 600px passes.
  assertPayloadMatchesProjection(
    makeBoundary({ padding: ['0px', '16px', '0px', '16px'], paddingUnits: ['px', 'px', 'px', 'px'] }),
    fixedProjection,
    'fixed clamped'
  );

  // Incorrectly clamping authored 5% to 16px fails.
  assert.throws(() => {
    assertPayloadMatchesProjection(
      makeBoundary({ padding: ['0px', '16px', '0px', '16px'], paddingUnits: ['px', 'px', 'px', 'px'] }),
      percentProjection,
      'percent wrongly clamped'
    );
  });
  // Replacing authored 5% with fixed 30px (identical computed pixels at 600px, wrong unit) fails.
  assert.throws(() => {
    assertPayloadMatchesProjection(
      makeBoundary({ padding: ['0px', '30px', '0px', '30px'], paddingUnits: ['px', 'px', 'px', 'px'] }),
      percentProjection,
      'percent baked to px'
    );
  });
  // Failing to clamp fixed 30px fails.
  assert.throws(() => {
    assertPayloadMatchesProjection(
      makeBoundary({ padding: ['0px', '30px', '0px', '30px'], paddingUnits: ['px', 'px', 'px', 'px'] }),
      fixedProjection,
      'fixed unclamped'
    );
  });
});

test('readProjectedPreviewBoundary treats 0% portable padding tokens as px instead of misclassifying constant 0px probes as %', async () => {
  const originalHTMLElement = globalThis.HTMLElement;
  const originalGetComputedStyle = globalThis.getComputedStyle;
  let hostWidthProbeWrites = 0;

  class MockElement {
    constructor(tagName = 'div') {
      this.tagName = tagName;
      this.id = '';
      this.parentElement = null;
      this.children = [];
      this.attributes = new Map();
      this.ownerDocument = null;
      this.isConnected = false;
      const inlineStyles = new Map();
      let widthValue = '';
      this.style = {
        get cssText() {
          return '';
        },
        set cssText(_) {},
        get width() {
          return widthValue;
        },
        set width(value) {
          if (widthValue && value !== widthValue) hostWidthProbeWrites += 1;
          widthValue = value;
          inlineStyles.set('width', value);
        },
        getPropertyValue: (property) => inlineStyles.get(property) ?? '',
        setProperty: (property, value) => {
          inlineStyles.set(property, value);
        }
      };
    }

    append(child) {
      child.parentElement = this;
      child.isConnected = this.isConnected;
      this.children.push(child);
    }

    remove() {
      this.isConnected = false;
    }

    cloneNode() {
      const clone = new MockElement(this.tagName);
      clone.id = this.id;
      clone.ownerDocument = this.ownerDocument;
      return clone;
    }

    getAttribute(name) {
      return this.attributes.get(name) ?? null;
    }

    setAttribute(name, value) {
      this.attributes.set(name, String(value));
    }

    removeAttribute(name) {
      this.attributes.delete(name);
    }

    getBoundingClientRect() {
      const hostWidth = Number.parseFloat(this.parentElement?.style.width ?? '600');
      return { height: 120, width: Number.isFinite(hostWidth) ? hostWidth : 600 };
    }
  }

  const body = new MockElement('body');
  body.isConnected = true;
  const documentElement = new MockElement('html');
  const mockDocument = {
    body,
    documentElement,
    createElement: (tag) => {
      const el = new MockElement(tag);
      el.ownerDocument = mockDocument;
      return el;
    }
  };
  const sourceRoot = mockDocument.createElement('article');
  sourceRoot.parentElement = body;

  globalThis.HTMLElement = MockElement;
  globalThis.getComputedStyle = (element) => {
    const currentWidth = Number.parseFloat(element.parentElement?.style.width ?? '600');
    const rightPx = `${(currentWidth * 5) / 100}px`;
    const props = {
      '--easymde-portable-padding-left': '0%',
      '--easymde-portable-padding-right': '5%',
      'padding-top': '0px',
      'padding-right': rightPx,
      'padding-bottom': '0px',
      'padding-left': '0px'
    };
    return {
      backgroundColor: 'rgb(255, 255, 255)',
      backgroundImage: 'none',
      backgroundPosition: '0% 0%',
      backgroundRepeat: 'repeat',
      backgroundSize: 'auto',
      borderRadius: '0px',
      boxShadow: 'none',
      display: 'block',
      marginTop: '0px',
      marginRight: '0px',
      marginBottom: '0px',
      marginLeft: '0px',
      paddingTop: props['padding-top'],
      paddingRight: props['padding-right'],
      paddingBottom: props['padding-bottom'],
      paddingLeft: props['padding-left'],
      getPropertyValue: (property) => props[property] ?? ''
    };
  };

  try {
    const mockPage = {
      locator: () => ({
        evaluate: async (fn, arg) => fn(sourceRoot, arg)
      })
    };
    const projection = await readProjectedPreviewBoundary(mockPage, 600);
    assert.deepEqual(projection.padding, ['0px', '30px', '0px', '0px']);
    assert.deepEqual(projection.paddingUnits, ['px', '%', 'px', 'px']);
    // Only the positive 5% side should resize the probe host (1 probe + 1 restore = 2 writes).
    assert.equal(hostWidthProbeWrites, 2);
  } finally {
    globalThis.HTMLElement = originalHTMLElement;
    globalThis.getComputedStyle = originalGetComputedStyle;
  }
});
