import assert from 'node:assert/strict';
import test from 'node:test';

import {
  assertPayloadMatchesProjection,
  expectedPortablePayloadPadding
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
