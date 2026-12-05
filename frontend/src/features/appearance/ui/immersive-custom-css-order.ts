import { splitTopLevelCssSegments } from './immersive-custom-css-scanner';

export const CUSTOM_CSS_MAX_BYTES = 30_000;
const CUSTOM_CSS_LCS_CELL_LIMIT = 4_000_000;
const utf8Encoder = new TextEncoder();

function utf8ByteLength(value: string): number {
  if (!value) return 0;
  return utf8Encoder.encode(value).byteLength;
}

export function exceedsCustomCssByteLimit(value: string): boolean {
  if (value.length > CUSTOM_CSS_MAX_BYTES) return true;
  if (value.length * 3 <= CUSTOM_CSS_MAX_BYTES) return false;
  return utf8ByteLength(value) > CUSTOM_CSS_MAX_BYTES;
}

export function exceedsCombinedCustomCssByteLimit(
  articleCss: string,
  codeCss: string
): boolean {
  const trimmedArticle = articleCss.trim();
  const trimmedCode = codeCss.trim();
  if (
    exceedsCustomCssByteLimit(trimmedArticle)
    || exceedsCustomCssByteLimit(trimmedCode)
  ) {
    return true;
  }
  const separatorBytes = trimmedArticle && trimmedCode ? 2 : 0;
  if (
    (trimmedArticle.length + trimmedCode.length) * 3 + separatorBytes
    <= CUSTOM_CSS_MAX_BYTES
  ) {
    return false;
  }
  return (
    utf8ByteLength(trimmedArticle)
    + utf8ByteLength(trimmedCode)
    + separatorBytes
    > CUSTOM_CSS_MAX_BYTES
  );
}

export type PreservedCustomCssBlock = Readonly<{
  section: 'before-code' | 'after-code';
  target: 'article' | 'code';
  raw: string;
}>;

export type PreservedCustomCssOrder = Readonly<{
  articleCustomCss: string;
  codeCustomCss: string;
  combinedCustomCss: string;
  blocks: ReadonlyArray<PreservedCustomCssBlock>;
  slots: ReadonlyArray<'article' | 'code'>;
}>;

function hasCrossTargetCustomOrder(
  slots: ReadonlyArray<'article' | 'code'>
): boolean {
  return slots.some(
    (target, index) => index > 0 && 'article' === target && 'code' === slots[index - 1]
  );
}

function lcsMatchPairs(
  origList: ReadonlyArray<string>,
  nextList: ReadonlyArray<string>
): ReadonlyArray<readonly [number, number]> {
  const m = origList.length;
  const n = nextList.length;
  let prefix = 0;
  while (prefix < m && prefix < n && origList[prefix] === nextList[prefix]) {
    prefix += 1;
  }
  let suffix = 0;
  while (
    suffix < m - prefix
    && suffix < n - prefix
    && origList[m - 1 - suffix] === nextList[n - 1 - suffix]
  ) {
    suffix += 1;
  }

  const pairs: Array<readonly [number, number]> = [];
  for (let k = 0; k < prefix; k += 1) {
    pairs.push([k, k]);
  }

  const midM = m - prefix - suffix;
  const midN = n - prefix - suffix;
  if (midM > 0 && midN > 0 && midM * midN <= CUSTOM_CSS_LCS_CELL_LIMIT) {
    const cols = midN + 1;
    const dp = new Int32Array((midM + 1) * cols);
    for (let i = midM - 1; i >= 0; i -= 1) {
      const rowOffset = i * cols;
      const nextRowOffset = (i + 1) * cols;
      for (let j = midN - 1; j >= 0; j -= 1) {
        if (origList[prefix + i] === nextList[prefix + j]) {
          dp[rowOffset + j] = 1 + (dp[nextRowOffset + j + 1] ?? 0);
        } else {
          dp[rowOffset + j] = Math.max(
            dp[nextRowOffset + j] ?? 0,
            dp[rowOffset + j + 1] ?? 0
          );
        }
      }
    }
    let i = 0;
    let j = 0;
    while (i < midM && j < midN) {
      if (origList[prefix + i] === nextList[prefix + j]) {
        pairs.push([prefix + i, prefix + j]);
        i += 1;
        j += 1;
      } else if ((dp[(i + 1) * cols + j] ?? 0) >= (dp[i * cols + j + 1] ?? 0)) {
        i += 1;
      } else {
        j += 1;
      }
    }
  }

  for (let k = 0; k < suffix; k += 1) {
    pairs.push([m - suffix + k, n - suffix + k]);
  }
  return pairs;
}

function placeTargetSegments(
  targetEntries: ReadonlyArray<Readonly<{ origIndex: number; raw: string }>>,
  nextSegments: ReadonlyArray<string>,
  slotOutputs: string[][],
  trailingSlotIndex: number
): void {
  const anchors = lcsMatchPairs(
    targetEntries.map((entry) => entry.raw),
    nextSegments
  );
  const steps: Array<readonly [number, number, boolean]> = [
    ...anchors.map(([origPos, nextPos]) => [origPos, nextPos, false] as const),
    [targetEntries.length, nextSegments.length, true] as const
  ];
  let prevOrig = -1;
  let prevNext = -1;
  for (const [anchorOrig, anchorNext, isSentinel] of steps) {
    const uOrig = anchorOrig - prevOrig - 1;
    const unmatchedNext = nextSegments.slice(prevNext + 1, anchorNext);
    const paired = Math.min(uOrig, unmatchedNext.length);
    for (let k = 0; k < paired; k += 1) {
      const origSlot = targetEntries[prevOrig + 1 + k]?.origIndex;
      const seg = unmatchedNext[k];
      if (undefined !== origSlot && seg) {
        slotOutputs[origSlot]?.push(seg);
      }
    }
    const extraSegments = unmatchedNext.slice(paired);
    if (extraSegments.length > 0) {
      const targetSlot = isSentinel
        ? targetEntries[targetEntries.length - 1]?.origIndex ?? trailingSlotIndex
        : targetEntries[anchorOrig]?.origIndex ?? trailingSlotIndex;
      slotOutputs[targetSlot]?.push(...extraSegments);
    }
    if (!isSentinel) {
      const anchorSlot = targetEntries[anchorOrig]?.origIndex;
      const anchorSeg = nextSegments[anchorNext];
      if (undefined !== anchorSlot && anchorSeg) {
        slotOutputs[anchorSlot]?.push(anchorSeg);
      }
    }
    prevOrig = anchorOrig;
    prevNext = anchorNext;
  }
}

export function hasCustomPlacementOrder(
  preservedOrder?: PreservedCustomCssOrder
): preservedOrder is PreservedCustomCssOrder {
  if (!preservedOrder) return false;
  return (
    hasCrossTargetCustomOrder(preservedOrder.slots)
    || preservedOrder.blocks.some(
      (block) =>
        ('before-code' === block.section && 'code' === block.target)
        || ('after-code' === block.section && 'article' === block.target)
    )
  );
}

export function alignCustomSegments(
  articleCustomCss: string,
  codeCustomCss: string,
  preservedOrder: PreservedCustomCssOrder
): { beforeCode: string; afterCode: string; combined: string } {
  const trimmedArticle = articleCustomCss.trim();
  const trimmedCode = codeCustomCss.trim();
  if (
    exceedsCombinedCustomCssByteLimit(trimmedArticle, trimmedCode)
    || exceedsCustomCssByteLimit(preservedOrder.combinedCustomCss)
  ) {
    return {
      beforeCode: trimmedArticle,
      afterCode: trimmedCode,
      combined: [trimmedArticle, trimmedCode].filter(Boolean).join('\n\n')
    };
  }
  const articleSegments = trimmedArticle
    ? splitTopLevelCssSegments(trimmedArticle)
    : [];
  const codeSegments = trimmedCode
    ? splitTopLevelCssSegments(trimmedCode)
    : [];

  const totalBlocks = preservedOrder.blocks.length;
  const trailingBeforeCodeSlot = totalBlocks;
  const trailingAfterCodeSlot = totalBlocks + 1;
  const slotOutputs: string[][] = Array.from(
    { length: totalBlocks + 2 },
    () => []
  );
  const articleOrig: Array<Readonly<{ origIndex: number; raw: string }>> = [];
  const codeOrig: Array<Readonly<{ origIndex: number; raw: string }>> = [];
  preservedOrder.blocks.forEach((block, origIndex) => {
    if ('article' === block.target) {
      articleOrig.push({ origIndex, raw: block.raw });
    } else {
      codeOrig.push({ origIndex, raw: block.raw });
    }
  });
  placeTargetSegments(
    articleOrig,
    articleSegments,
    slotOutputs,
    trailingBeforeCodeSlot
  );
  placeTargetSegments(
    codeOrig,
    codeSegments,
    slotOutputs,
    trailingAfterCodeSlot
  );

  const beforeParts: string[] = [];
  const afterParts: string[] = [];
  preservedOrder.blocks.forEach((block, origIndex) => {
    const items = slotOutputs[origIndex] ?? [];
    if ('before-code' === block.section) {
      beforeParts.push(...items);
    } else {
      afterParts.push(...items);
    }
  });
  beforeParts.push(...(slotOutputs[trailingBeforeCodeSlot] ?? []));
  afterParts.push(...(slotOutputs[trailingAfterCodeSlot] ?? []));

  return {
    beforeCode: beforeParts.join('\n\n'),
    afterCode: afterParts.join('\n\n'),
    combined: [...beforeParts, ...afterParts].filter(Boolean).join('\n\n')
  };
}

export function resolveOrderedCustomCss(
  articleCustomCss: string,
  codeCustomCss: string,
  preservedOrder?: PreservedCustomCssOrder
): string {
  const trimmedArticle = articleCustomCss.trim();
  const trimmedCode = codeCustomCss.trim();
  if (!preservedOrder || !hasCrossTargetCustomOrder(preservedOrder.slots)) {
    return [trimmedArticle, trimmedCode].filter(Boolean).join('\n\n');
  }
  if (
    trimmedArticle === preservedOrder.articleCustomCss
    && trimmedCode === preservedOrder.codeCustomCss
  ) {
    return preservedOrder.combinedCustomCss;
  }
  if (
    exceedsCombinedCustomCssByteLimit(trimmedArticle, trimmedCode)
    || exceedsCustomCssByteLimit(preservedOrder.combinedCustomCss)
  ) {
    return [trimmedArticle, trimmedCode].filter(Boolean).join('\n\n');
  }
  const articleSegments = trimmedArticle
    ? splitTopLevelCssSegments(trimmedArticle)
    : [];
  const codeSegments = trimmedCode
    ? splitTopLevelCssSegments(trimmedCode)
    : [];
  if (0 === articleSegments.length || 0 === codeSegments.length) {
    return [trimmedArticle, trimmedCode].filter(Boolean).join('\n\n');
  }
  return alignCustomSegments(trimmedArticle, trimmedCode, preservedOrder).combined;
}
