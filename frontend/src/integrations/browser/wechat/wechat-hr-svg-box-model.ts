import { splitCssList } from "./wechat-css-list";
import type { WechatDimensionSemanticsContext } from "./wechat-dimension-semantics";
import { MAX_PORTABLE_ROOT_HORIZONTAL_PADDING_PX } from "./wechat-style-policy-catalog";
import { finitePixelValue } from "./wechat-style-policy-content-box";
import { rootExportComputedStyle } from "./wechat-style-policy-semantics";

export const TILE_DIMENSION_EPSILON_PX = 1e-9;
export const MOBILE_ARTICLE_WIDTH_PX = 288;

const PROVABLE_CONTAINING_BLOCK_DISPLAYS: ReadonlySet<string> = new Set([
	"block",
	"flow-root",
	"list-item",
]);

export const FLEX_ALIGNMENTS: ReadonlySet<string> = new Set([
	"start",
	"center",
	"end",
]);

export type BackgroundBox = "border-box" | "padding-box" | "content-box";
export type HrAxisFlexAlign = "flex-start" | "center" | "flex-end";

export type HrAxisBoxes = Readonly<{
	contentSize: number;
	positioningSize: number;
	paintingSize: number;
	paddingStart: number;
	paddingEnd: number;
	borderStart: number;
	borderEnd: number;
	originStartInset: number;
	originEndInset: number;
	clipStartInset: number;
	clipEndInset: number;
}>;

export type HrBoxGeometry = Readonly<{
	boxSizing: "content-box" | "border-box";
	horizontal: HrAxisBoxes;
	vertical: HrAxisBoxes;
}>;

function parseBackgroundBox(
	computed: CSSStyleDeclaration,
	property: "background-origin" | "background-clip",
	fallback: BackgroundBox,
): BackgroundBox | null {
	const raw = splitCssList(computed.getPropertyValue(property))[0]
		?.trim()
		.toLowerCase();
	if (!raw) return fallback;
	if ("border-box" === raw || "padding-box" === raw || "content-box" === raw) {
		return raw;
	}
	return null;
}

function parseHrBoxSizing(
	computed: CSSStyleDeclaration,
): "content-box" | "border-box" | null {
	const raw = computed.getPropertyValue("box-sizing").trim().toLowerCase();
	if (raw && "content-box" !== raw && "border-box" !== raw) return null;
	return "border-box" === raw ? "border-box" : "content-box";
}

function parseOptionalNonNegativePx(rawValue: string): number | null {
	const trimmed = rawValue.trim();
	if (!trimmed || "0" === trimmed) return 0;
	const px = finitePixelValue(trimmed);
	return null !== px && px >= 0 ? px : null;
}

function parseOptionalBorderWidthPx(
	computed: CSSStyleDeclaration,
	side: "top" | "right" | "bottom" | "left",
): number | null {
	const style = computed
		.getPropertyValue(`border-${side}-style`)
		.trim()
		.toLowerCase();
	if ("none" === style || "hidden" === style) return 0;
	return parseOptionalNonNegativePx(
		computed.getPropertyValue(`border-${side}-width`),
	);
}

function boxAxisInset(
	box: BackgroundBox,
	padding: number,
	border: number,
): number {
	if ("content-box" === box) return 0;
	if ("padding-box" === box) return padding;
	return padding + border;
}

function buildHrAxisBoxes(
	origin: BackgroundBox,
	clip: BackgroundBox,
	contentSize: number,
	paddingStart: number,
	paddingEnd: number,
	borderStart: number,
	borderEnd: number,
): HrAxisBoxes | null {
	const originStartInset = boxAxisInset(origin, paddingStart, borderStart);
	const originEndInset = boxAxisInset(origin, paddingEnd, borderEnd);
	const clipStartInset = boxAxisInset(clip, paddingStart, borderStart);
	const clipEndInset = boxAxisInset(clip, paddingEnd, borderEnd);
	const positioningSize = contentSize + originStartInset + originEndInset;
	const paintingSize = contentSize + clipStartInset + clipEndInset;
	if (
		!Number.isFinite(positioningSize) ||
		!Number.isFinite(paintingSize) ||
		positioningSize <= 0 ||
		paintingSize <= 0
	) {
		return null;
	}
	return {
		contentSize,
		positioningSize,
		paintingSize,
		paddingStart,
		paddingEnd,
		borderStart,
		borderEnd,
		originStartInset,
		originEndInset,
		clipStartInset,
		clipEndInset,
	};
}

export function resolveHrBoxGeometry(
	computed: CSSStyleDeclaration,
	hrRectWidth: number | null,
	hrRectHeight: number | null,
	widthPercent: number | null,
	previewBaseWidth: number,
): HrBoxGeometry | null {
	const boxSizing = parseHrBoxSizing(computed);
	if (!boxSizing) return null;
	const origin = parseBackgroundBox(computed, "background-origin", "padding-box");
	const clip = parseBackgroundBox(computed, "background-clip", "border-box");
	if (!origin || !clip) return null;

	const paddingLeft = parseOptionalNonNegativePx(
		computed.getPropertyValue("padding-left"),
	);
	const paddingRight = parseOptionalNonNegativePx(
		computed.getPropertyValue("padding-right"),
	);
	const borderLeft = parseOptionalBorderWidthPx(computed, "left");
	const borderRight = parseOptionalBorderWidthPx(computed, "right");
	const paddingTop = parseOptionalNonNegativePx(
		computed.getPropertyValue("padding-top"),
	);
	const paddingBottom = parseOptionalNonNegativePx(
		computed.getPropertyValue("padding-bottom"),
	);
	const borderTop = parseOptionalBorderWidthPx(computed, "top");
	const borderBottom = parseOptionalBorderWidthPx(computed, "bottom");
	if (
		null === paddingLeft ||
		null === paddingRight ||
		null === borderLeft ||
		null === borderRight ||
		null === paddingTop ||
		null === paddingBottom ||
		null === borderTop ||
		null === borderBottom
	) {
		return null;
	}

	const horizontalEdges = paddingLeft + paddingRight + borderLeft + borderRight;
	const rawWidth = computed.getPropertyValue("width").trim();
	const computedWidthPx = finitePixelValue(rawWidth);
	if (
		rawWidth &&
		"auto" !== rawWidth.toLowerCase() &&
		null === computedWidthPx &&
		null === widthPercent
	) {
		return null;
	}
	let contentWidth: number;
	if (null !== hrRectWidth && Number.isFinite(hrRectWidth) && hrRectWidth > 0) {
		contentWidth = Math.max(0, hrRectWidth - horizontalEdges);
	} else if (null !== computedWidthPx && computedWidthPx >= 0) {
		contentWidth =
			"border-box" === boxSizing
				? Math.max(0, computedWidthPx - horizontalEdges)
				: computedWidthPx;
	} else {
		const fallbackWidth =
			null !== widthPercent
				? (previewBaseWidth * widthPercent) / 100
				: previewBaseWidth;
		contentWidth =
			"content-box" === boxSizing && null !== widthPercent
				? fallbackWidth
				: Math.max(0, fallbackWidth - horizontalEdges);
	}

	const verticalEdges = paddingTop + paddingBottom + borderTop + borderBottom;
	const rawHeight = computed.getPropertyValue("height").trim();
	const computedHeightPx = finitePixelValue(rawHeight);
	if (
		rawHeight &&
		"auto" !== rawHeight.toLowerCase() &&
		null === computedHeightPx
	) {
		return null;
	}
	let contentHeight: number;
	if (null !== computedHeightPx && computedHeightPx >= 0) {
		contentHeight =
			"border-box" === boxSizing
				? Math.max(0, computedHeightPx - verticalEdges)
				: computedHeightPx;
	} else if (null !== hrRectHeight && hrRectHeight > 0) {
		contentHeight = Math.max(0, hrRectHeight - verticalEdges);
	} else {
		return null;
	}

	const horizontal = buildHrAxisBoxes(
		origin,
		clip,
		contentWidth,
		paddingLeft,
		paddingRight,
		borderLeft,
		borderRight,
	);
	const vertical = buildHrAxisBoxes(
		origin,
		clip,
		contentHeight,
		paddingTop,
		paddingBottom,
		borderTop,
		borderBottom,
	);
	if (!horizontal || !vertical) return null;
	return { boxSizing, horizontal, vertical };
}

export function axisPositioningExceedsContent(axis: HrAxisBoxes): boolean {
	return (
		axis.originStartInset > TILE_DIMENSION_EPSILON_PX ||
		axis.originEndInset > TILE_DIMENSION_EPSILON_PX
	);
}

export function axisPaintingExceedsContent(axis: HrAxisBoxes): boolean {
	return (
		axis.clipStartInset > TILE_DIMENSION_EPSILON_PX ||
		axis.clipEndInset > TILE_DIMENSION_EPSILON_PX
	);
}

/**
 * True when CSS `background-clip` stops inside the padding edge (specifically
 * `background-clip: content-box` with positive padding). Projected `<section>`
 * containers clip via `overflow: hidden` at the padding edge, never the content
 * edge, so tiles cannot rely on `overflow: hidden` to clip overflow here.
 */
export function axisClipsInsidePaddingEdge(axis: HrAxisBoxes): boolean {
	return (
		axis.paddingStart > axis.clipStartInset + TILE_DIMENSION_EPSILON_PX ||
		axis.paddingEnd > axis.clipEndInset + TILE_DIMENSION_EPSILON_PX
	);
}

export function axisHasExtendedOrClippedBox(axis: HrAxisBoxes): boolean {
	return (
		axisPositioningExceedsContent(axis) ||
		axisPaintingExceedsContent(axis) ||
		axisClipsInsidePaddingEdge(axis)
	);
}

function matchPixelStartToFlexAlign(
	tileStart: number,
	startPos: number,
	centerPos: number,
	endPos: number,
	allowStart: boolean,
	allowCenter: boolean,
	allowEnd: boolean,
): HrAxisFlexAlign | null {
	if (
		allowCenter &&
		Math.abs(tileStart - centerPos) <= TILE_DIMENSION_EPSILON_PX
	) {
		return "center";
	}
	if (
		allowStart &&
		Math.abs(tileStart - startPos) <= TILE_DIMENSION_EPSILON_PX
	) {
		return "flex-start";
	}
	if (allowEnd && Math.abs(tileStart - endPos) <= TILE_DIMENSION_EPSILON_PX) {
		return "flex-end";
	}
	return null;
}

/**
 * Resolves the exact flex alignment that reproduces a single tile's CSS
 * `background-position` along `axis` inside the projected content box without
 * clipping, leaking into padding/border, or drifting across narrower replay
 * columns. Returns `null` when no flex alignment is replay-equivalent.
 */
export function resolveAxisSingleTileFlexAlign(
	axis: HrAxisBoxes,
	tileSlotSize: number,
	positionAxis: string,
	positionOffset: string | null,
	isResponsiveAxis: () => boolean,
): HrAxisFlexAlign | null {
	if (
		axis.contentSize <= 0 ||
		tileSlotSize > axis.contentSize + TILE_DIMENSION_EPSILON_PX
	) {
		return null;
	}

	const startPos = axis.originStartInset;
	const endPos = axis.originStartInset + (axis.contentSize - tileSlotSize);
	const centerPos =
		axis.originStartInset + (axis.contentSize - tileSlotSize) / 2;

	if (!positionOffset) {
		if ("start" === positionAxis) {
			return axis.originStartInset <= TILE_DIMENSION_EPSILON_PX
				? "flex-start"
				: null;
		}
		if ("end" === positionAxis) {
			return axis.originEndInset <= TILE_DIMENSION_EPSILON_PX
				? "flex-end"
				: null;
		}
		if ("center" === positionAxis) {
			return Math.abs(axis.originStartInset - axis.originEndInset) <=
				TILE_DIMENSION_EPSILON_PX
				? "center"
				: null;
		}
		const pxFromStart = finitePixelValue(positionAxis);
		if (null === pxFromStart) return null;
		const responsive = isResponsiveAxis();
		return matchPixelStartToFlexAlign(
			pxFromStart,
			startPos,
			centerPos,
			endPos,
			true,
			!responsive,
			!responsive,
		);
	}

	const offsetPx = finitePixelValue(positionOffset);
	if (null === offsetPx) return null;
	if ("start" === positionAxis) {
		const responsive = isResponsiveAxis();
		return matchPixelStartToFlexAlign(
			offsetPx,
			startPos,
			centerPos,
			endPos,
			true,
			!responsive,
			!responsive,
		);
	}
	if ("end" === positionAxis) {
		const responsive = isResponsiveAxis();
		const tileStart = axis.positioningSize - offsetPx - tileSlotSize;
		return matchPixelStartToFlexAlign(
			tileStart,
			startPos,
			centerPos,
			endPos,
			!responsive,
			!responsive,
			true,
		);
	}
	return null;
}

function parseNonNegativePercent(normalized: string): number | null {
	const match = /^(\d+(?:\.\d+)?|\.\d+)%$/u.exec(normalized);
	if (!match?.[1]) return null;
	const pct = Number(match[1]);
	return Number.isFinite(pct) && pct >= 0 ? pct : null;
}

function parseMobileLengthPx(rawValue: string, basisPx: number): number | null {
	const normalized = rawValue.trim().toLowerCase();
	if ("0" === normalized) return 0;
	const pct = parseNonNegativePercent(normalized);
	if (null !== pct) return (basisPx * pct) / 100;
	const px = finitePixelValue(normalized);
	return null !== px && px >= 0 ? px : null;
}

function parseAutoHorizontalMarginPx(
	rawValue: string,
	containingBlockWidth: number,
): number | null {
	const normalized = rawValue.trim().toLowerCase();
	if (!normalized || "auto" === normalized) {
		return 0;
	}
	return parseMobileLengthPx(normalized, containingBlockWidth);
}

function estimateMobileBoxContentWidth(
	params: Readonly<{
		containingBlockWidth: number;
		boxSizing: "content-box" | "border-box";
		rawWidth: string;
		rawMaxWidth: string;
		readMargins: () => readonly [string, string];
		horizontalEdges: number;
	}>,
): number | null {
	const {
		containingBlockWidth,
		boxSizing,
		rawWidth,
		rawMaxWidth,
		readMargins,
		horizontalEdges,
	} = params;
	if (!Number.isFinite(containingBlockWidth) || containingBlockWidth <= 0) {
		return null;
	}
	const normalizedWidth = rawWidth.trim().toLowerCase();
	const widthAuto = !normalizedWidth || "auto" === normalizedWidth;
	const widthPx = widthAuto
		? null
		: parseMobileLengthPx(normalizedWidth, containingBlockWidth);
	if (!widthAuto && null === widthPx) return null;

	const normalizedMaxWidth = rawMaxWidth.trim().toLowerCase();
	const maxWidthNone = !normalizedMaxWidth || "none" === normalizedMaxWidth;
	const maxWidthPx = maxWidthNone
		? Number.POSITIVE_INFINITY
		: parseMobileLengthPx(normalizedMaxWidth, containingBlockWidth);
	if (null === maxWidthPx) return null;

	if (widthAuto) {
		const [rawMarginLeft, rawMarginRight] = readMargins();
		const marginLeft = parseAutoHorizontalMarginPx(
			rawMarginLeft,
			containingBlockWidth,
		);
		const marginRight = parseAutoHorizontalMarginPx(
			rawMarginRight,
			containingBlockWidth,
		);
		if (null === marginLeft || null === marginRight) return null;
		const autoBorderBox = Math.max(
			0,
			containingBlockWidth - marginLeft - marginRight,
		);
		if ("border-box" === boxSizing) {
			const borderBox = Math.min(autoBorderBox, maxWidthPx);
			return Math.max(0, borderBox - horizontalEdges);
		}
		const autoContent = Math.max(0, autoBorderBox - horizontalEdges);
		return Math.max(
			0,
			Math.min(
				autoContent,
				maxWidthPx,
				containingBlockWidth - horizontalEdges,
			),
		);
	}

	if ("border-box" === boxSizing) {
		const borderBox = Math.min(
			containingBlockWidth,
			widthPx as number,
			maxWidthPx,
		);
		return Math.max(0, borderBox - horizontalEdges);
	}

	// Under `content-box`, both `width` and `max-width` apply to the content box
	// symmetrically (whether serialized as `content-box!important` for `%` or
	// converted to `border-box` with `max-width: 100%` for fixed px).
	return Math.max(
		0,
		Math.min(
			widthPx as number,
			maxWidthPx,
			containingBlockWidth - horizontalEdges,
		),
	);
}

/**
 * Computes a conservative lower bound on the projected `<section>`'s horizontal
 * content-box width inside `containingBlockWidth` (default 288px), accounting
 * for `width`, `max-width`, `box-sizing`, horizontal padding/border, and
 * horizontal margins when `width: auto`. Fails closed (`null`) if
 * `semanticComputed` is absent or any width/margin constraint is unprovable.
 */
export function estimateMobileContentWidth(
	params: Readonly<{
		semanticComputed: CSSStyleDeclaration | null;
		rawSemanticWidth: string;
		boxes: HrBoxGeometry;
		containingBlockWidth: number;
	}>,
): number | null {
	const { semanticComputed, rawSemanticWidth, boxes, containingBlockWidth } =
		params;
	if (!semanticComputed) return null;
	const { boxSizing, horizontal } = boxes;
	const horizontalEdges =
		horizontal.paddingStart +
		horizontal.paddingEnd +
		horizontal.borderStart +
		horizontal.borderEnd;
	return estimateMobileBoxContentWidth({
		containingBlockWidth,
		boxSizing,
		rawWidth: rawSemanticWidth,
		rawMaxWidth: semanticComputed.getPropertyValue("max-width"),
		readMargins: () => [
			semanticComputed.getPropertyValue("margin-left"),
			semanticComputed.getPropertyValue("margin-right"),
		],
		horizontalEdges,
	});
}

function isNormalFlowHorizontalBlock(computed: CSSStyleDeclaration): boolean {
	const display = computed.getPropertyValue("display").trim().toLowerCase();
	const position = computed.getPropertyValue("position").trim().toLowerCase();
	const floatValue = computed.getPropertyValue("float").trim().toLowerCase();
	const writingMode = computed
		.getPropertyValue("writing-mode")
		.trim()
		.toLowerCase();
	return (
		PROVABLE_CONTAINING_BLOCK_DISPLAYS.has(display) &&
		(!position || "static" === position || "relative" === position) &&
		(!floatValue || "none" === floatValue) &&
		(!writingMode || "horizontal-tb" === writingMode)
	);
}

function hasMultiColumnLayout(computed: CSSStyleDeclaration): boolean {
	const columnCount = computed
		.getPropertyValue("column-count")
		.trim()
		.toLowerCase();
	const columnWidth = computed
		.getPropertyValue("column-width")
		.trim()
		.toLowerCase();
	return (
		(Boolean(columnCount) && "auto" !== columnCount) ||
		(Boolean(columnWidth) && "auto" !== columnWidth)
	);
}

function parseRootPortableHorizontalPaddingPx(
	rootExport: CSSStyleDeclaration,
	rootSemantic: CSSStyleDeclaration | null,
	property: "padding-left" | "padding-right",
	tokenProperty:
		| "--easymde-portable-padding-left"
		| "--easymde-portable-padding-right",
): number | null {
	const rawExport = rootExport.getPropertyValue(property).trim().toLowerCase();
	let exportPx: number;
	if (!rawExport || "0" === rawExport) {
		exportPx = 0;
	} else {
		const pct = parseNonNegativePercent(rawExport);
		if (null !== pct) {
			exportPx = (MOBILE_ARTICLE_WIDTH_PX * pct) / 100;
		} else {
			const px = finitePixelValue(rawExport);
			if (null === px || px < 0) return null;
			exportPx = Math.min(MAX_PORTABLE_ROOT_HORIZONTAL_PADDING_PX, px);
		}
	}

	let resolved = exportPx;
	if (rootSemantic && rootSemantic !== rootExport) {
		const rawSemantic = rootSemantic
			.getPropertyValue(property)
			.trim()
			.toLowerCase();
		if (rawSemantic && "0" !== rawSemantic) {
			const pct = parseNonNegativePercent(rawSemantic);
			if (null !== pct) {
				if (exportPx > 0) {
					resolved = Math.max(resolved, (MOBILE_ARTICLE_WIDTH_PX * pct) / 100);
				}
			} else {
				const semanticPx = finitePixelValue(rawSemantic);
				if (null === semanticPx || semanticPx < 0) return null;
			}
		}
	}

	if (resolved > 0) {
		const tokenPct = parseNonNegativePercent(
			rootExport.getPropertyValue(tokenProperty).trim().toLowerCase(),
		);
		if (null !== tokenPct) {
			resolved = Math.max(resolved, (MOBILE_ARTICLE_WIDTH_PX * tokenPct) / 100);
		}
	}
	return resolved;
}

function parseAncestorHorizontalPaddingPx(
	computed: CSSStyleDeclaration,
	semanticComputed: CSSStyleDeclaration,
	property: "padding-left" | "padding-right",
	containingBlockWidth: number,
): number | null {
	const computedPx = parseOptionalNonNegativePx(
		computed.getPropertyValue(property),
	);
	if (null === computedPx) return null;
	const rawSemantic = semanticComputed
		.getPropertyValue(property)
		.trim()
		.toLowerCase();
	if (!rawSemantic) return computedPx;
	const semanticPx = parseMobileLengthPx(rawSemantic, containingBlockWidth);
	if (null === semanticPx) return null;
	return Math.max(computedPx, semanticPx);
}

/**
 * Resolves a provable lower bound on `<hr>`'s horizontal containing-block width
 * at a `MOBILE_ARTICLE_WIDTH_PX` (288px) destination viewport by checking `<hr>`
 * itself, `previewRoot` in its export style context, and every intermediate
 * ancestor. Returns `null` when any node uses unprovable layout (e.g. `flex`,
 * `grid`, `table-cell`, `inline-block`, `float`, `absolute`/`fixed`,
 * multi-column, non-horizontal `writing-mode`, `calc()`, or missing styles).
 */
export function resolveHrMobileContainingBlockWidth(
	source: Element,
	previewRoot: HTMLElement,
	getComputedStyle: (element: Element) => CSSStyleDeclaration | null,
	dimensionSemantics: WechatDimensionSemanticsContext | null,
): number | null {
	const sourceComputed = getComputedStyle(source);
	if (!sourceComputed || !isNormalFlowHorizontalBlock(sourceComputed)) {
		return null;
	}

	const ancestors: Element[] = [];
	let cursor: Element | null = source.parentElement;
	while (cursor && cursor !== previewRoot) {
		ancestors.push(cursor);
		cursor = cursor.parentElement;
	}
	if (cursor !== previewRoot) return null;
	ancestors.reverse();

	const liveRootComputed = getComputedStyle(previewRoot);
	if (!liveRootComputed) return null;
	const rootExport = rootExportComputedStyle(
		previewRoot,
		liveRootComputed,
		dimensionSemantics,
	);
	const rootDisplay = rootExport.getPropertyValue("display").trim().toLowerCase();
	const rootWritingMode = rootExport
		.getPropertyValue("writing-mode")
		.trim()
		.toLowerCase();
	if (
		!PROVABLE_CONTAINING_BLOCK_DISPLAYS.has(rootDisplay) ||
		(rootWritingMode && "horizontal-tb" !== rootWritingMode) ||
		hasMultiColumnLayout(rootExport)
	) {
		return null;
	}
	const rootSemantic = dimensionSemantics?.getComputedStyle(previewRoot) ?? null;
	const rootPadLeft = parseRootPortableHorizontalPaddingPx(
		rootExport,
		rootSemantic,
		"padding-left",
		"--easymde-portable-padding-left",
	);
	const rootPadRight = parseRootPortableHorizontalPaddingPx(
		rootExport,
		rootSemantic,
		"padding-right",
		"--easymde-portable-padding-right",
	);
	const rootBorderLeft = parseOptionalBorderWidthPx(rootExport, "left");
	const rootBorderRight = parseOptionalBorderWidthPx(rootExport, "right");
	if (
		null === rootPadLeft ||
		null === rootPadRight ||
		null === rootBorderLeft ||
		null === rootBorderRight
	) {
		return null;
	}
	let currentWidth = Math.max(
		0,
		MOBILE_ARTICLE_WIDTH_PX -
			rootPadLeft -
			rootPadRight -
			rootBorderLeft -
			rootBorderRight,
	);
	if (currentWidth <= 0) return null;

	for (const ancestor of ancestors) {
		const elComputed = getComputedStyle(ancestor);
		const elSemantic = dimensionSemantics?.getComputedStyle(ancestor) ?? null;
		if (!elComputed || !elSemantic) return null;
		if (
			!isNormalFlowHorizontalBlock(elComputed) ||
			hasMultiColumnLayout(elComputed)
		) {
			return null;
		}
		const boxSizing = parseHrBoxSizing(elComputed);
		if (!boxSizing) return null;
		const padLeft = parseAncestorHorizontalPaddingPx(
			elComputed,
			elSemantic,
			"padding-left",
			currentWidth,
		);
		const padRight = parseAncestorHorizontalPaddingPx(
			elComputed,
			elSemantic,
			"padding-right",
			currentWidth,
		);
		const borderLeft = parseOptionalBorderWidthPx(elComputed, "left");
		const borderRight = parseOptionalBorderWidthPx(elComputed, "right");
		if (
			null === padLeft ||
			null === padRight ||
			null === borderLeft ||
			null === borderRight
		) {
			return null;
		}
		const nextWidth = estimateMobileBoxContentWidth({
			containingBlockWidth: currentWidth,
			boxSizing,
			rawWidth: elSemantic.getPropertyValue("width"),
			rawMaxWidth: elSemantic.getPropertyValue("max-width"),
			readMargins: () => [
				elSemantic.getPropertyValue("margin-left"),
				elSemantic.getPropertyValue("margin-right"),
			],
			horizontalEdges: padLeft + padRight + borderLeft + borderRight,
		});
		if (null === nextWidth || nextWidth <= 0) return null;
		currentWidth = nextWidth;
	}
	return currentWidth;
}

const HR_ROOT_FRESHNESS_PROPERTIES = [
	"display",
	"writing-mode",
	"column-count",
	"column-width",
	"padding-left",
	"padding-right",
	"--easymde-portable-padding-left",
	"--easymde-portable-padding-right",
	"border-left-style",
	"border-left-width",
	"border-right-style",
	"border-right-width",
] as const;

const HR_ANCESTOR_COMPUTED_FRESHNESS_PROPERTIES = [
	"display",
	"position",
	"float",
	"writing-mode",
	"column-count",
	"column-width",
	"box-sizing",
	"padding-left",
	"padding-right",
	"border-left-style",
	"border-left-width",
	"border-right-style",
	"border-right-width",
] as const;

const HR_ANCESTOR_SEMANTIC_FRESHNESS_PROPERTIES = [
	"width",
	"max-width",
	"margin-left",
	"margin-right",
	"padding-left",
	"padding-right",
] as const;

/**
 * Captures the `previewRoot` export-context and intermediate-ancestor inputs
 * consumed by `resolveHrMobileContainingBlockWidth` so prepared payload caches
 * invalidate when semantic padding, `writing-mode`, multi-column rules, or
 * root portable padding/border change even if desktop pixels stay identical.
 */
export function hrContainingBlockFreshnessSignature(
	source: Element,
	previewRoot: HTMLElement | null,
	getComputedStyle: (element: Element) => CSSStyleDeclaration | null,
	dimensionSemantics: WechatDimensionSemanticsContext | null,
): string {
	if (!previewRoot) return "";
	const ancestors: Element[] = [];
	let cursor: Element | null = source.parentElement;
	while (cursor && cursor !== previewRoot) {
		ancestors.push(cursor);
		cursor = cursor.parentElement;
	}
	if (cursor !== previewRoot) return "cb=detached";

	const liveRootComputed = getComputedStyle(previewRoot);
	if (!liveRootComputed) return "cb=root-unavailable";
	const rootExport = rootExportComputedStyle(
		previewRoot,
		liveRootComputed,
		dimensionSemantics,
	);
	const rootSemantic = dimensionSemantics?.getComputedStyle(previewRoot) ?? null;
	const rootPart = [
		...HR_ROOT_FRESHNESS_PROPERTIES.map(
			(property) => `${property}=${rootExport.getPropertyValue(property)}`,
		),
		`raw-pl=${rootSemantic?.getPropertyValue("padding-left") ?? ""}`,
		`raw-pr=${rootSemantic?.getPropertyValue("padding-right") ?? ""}`,
	].join(";");

	ancestors.reverse();
	const ancestorParts = ancestors.map((ancestor) => {
		const elComputed = getComputedStyle(ancestor);
		const elSemantic = dimensionSemantics?.getComputedStyle(ancestor) ?? null;
		const comp = elComputed
			? HR_ANCESTOR_COMPUTED_FRESHNESS_PROPERTIES.map(
					(property) => `${property}=${elComputed.getPropertyValue(property)}`,
				).join(";")
			: "missing";
		const sem = elSemantic
			? HR_ANCESTOR_SEMANTIC_FRESHNESS_PROPERTIES.map(
					(property) => `${property}=${elSemantic.getPropertyValue(property)}`,
				).join(";")
			: "missing";
		return `[${comp}|${sem}]`;
	});
	return `cb-root={${rootPart}}|cb-anc={${ancestorParts.join(",")}}`;
}

function isSafeBound(
	rawValue: string,
	target: number,
	kind: "min" | "max",
	allowFullPercent = false,
): boolean {
	const normalized = rawValue.trim().toLowerCase();
	if (!normalized) return true;
	if ("max" === kind) {
		if ("none" === normalized || (allowFullPercent && "100%" === normalized)) {
			return true;
		}
		const px = finitePixelValue(normalized);
		return null !== px && px + TILE_DIMENSION_EPSILON_PX >= target;
	}
	if ("auto" === normalized || "0" === normalized || "0px" === normalized) {
		return true;
	}
	const px = finitePixelValue(normalized);
	return null !== px && px - TILE_DIMENSION_EPSILON_PX <= target;
}

export function hasGuaranteedFixedBox(
	semanticComputed: CSSStyleDeclaration | null,
	boxes: HrBoxGeometry,
	requireZeroHorizontalEdges: boolean,
	mobileContainingBlockWidth: number = MOBILE_ARTICLE_WIDTH_PX,
	rawSemanticWidth?: string,
): boolean {
	const { boxSizing, horizontal, vertical } = boxes;
	const borderBoxWidth =
		horizontal.contentSize +
		horizontal.paddingStart +
		horizontal.paddingEnd +
		horizontal.borderStart +
		horizontal.borderEnd;
	const borderBoxHeight =
		vertical.contentSize +
		vertical.paddingStart +
		vertical.paddingEnd +
		vertical.borderStart +
		vertical.borderEnd;
	if (
		!semanticComputed ||
		!Number.isFinite(mobileContainingBlockWidth) ||
		mobileContainingBlockWidth <= 0 ||
		horizontal.positioningSize > mobileContainingBlockWidth ||
		borderBoxWidth > mobileContainingBlockWidth
	) {
		return false;
	}
	if (
		requireZeroHorizontalEdges &&
		(horizontal.paddingStart > 0 ||
			horizontal.paddingEnd > 0 ||
			horizontal.borderStart > 0 ||
			horizontal.borderEnd > 0)
	) {
		return false;
	}
	const fixedWidth = finitePixelValue(
		rawSemanticWidth ?? semanticComputed.getPropertyValue("width"),
	);
	const fixedHeight = finitePixelValue(
		semanticComputed.getPropertyValue("height"),
	);
	if (
		null === fixedWidth ||
		null === fixedHeight ||
		fixedWidth <= 0 ||
		fixedHeight <= 0
	) {
		return false;
	}
	const expectedWidth =
		"border-box" === boxSizing ? borderBoxWidth : horizontal.contentSize;
	const expectedHeight =
		"border-box" === boxSizing ? borderBoxHeight : vertical.contentSize;
	if (
		Math.abs(fixedWidth - expectedWidth) > TILE_DIMENSION_EPSILON_PX ||
		Math.abs(fixedHeight - expectedHeight) > TILE_DIMENSION_EPSILON_PX
	) {
		return false;
	}
	if (
		requireZeroHorizontalEdges &&
		(Math.abs(fixedWidth - horizontal.positioningSize) >
			TILE_DIMENSION_EPSILON_PX ||
			Math.abs(fixedHeight - vertical.positioningSize) >
				TILE_DIMENSION_EPSILON_PX)
	) {
		return false;
	}
	return (
		isSafeBound(
			semanticComputed.getPropertyValue("max-width"),
			borderBoxWidth,
			"max",
			true,
		) &&
		isSafeBound(
			semanticComputed.getPropertyValue("min-width"),
			fixedWidth,
			"min",
		) &&
		isSafeBound(
			semanticComputed.getPropertyValue("max-height"),
			fixedHeight,
			"max",
		) &&
		isSafeBound(
			semanticComputed.getPropertyValue("min-height"),
			fixedHeight,
			"min",
		)
	);
}
