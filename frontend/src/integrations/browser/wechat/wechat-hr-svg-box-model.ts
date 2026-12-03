import { splitCssList } from "./wechat-css-list";
import { finitePixelValue } from "./wechat-style-policy-content-box";

export const TILE_DIMENSION_EPSILON_PX = 1e-9;
export const MOBILE_ARTICLE_WIDTH_PX = 288;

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
	if (!trimmed) return 0;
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

function parseMobileWidthBound(
	rawValue: string,
	allowKeyword: "auto" | "none",
): Readonly<{ px: number; isPercent: boolean; isKeyword: boolean }> | null {
	const normalized = rawValue.trim().toLowerCase();
	if (!normalized || allowKeyword === normalized) {
		return {
			px:
				"auto" === allowKeyword
					? MOBILE_ARTICLE_WIDTH_PX
					: Number.POSITIVE_INFINITY,
			isPercent: false,
			isKeyword: true,
		};
	}
	const pctMatch = /^(\d+(?:\.\d+)?|\.\d+)%$/u.exec(normalized);
	if (pctMatch?.[1]) {
		const pct = Number(pctMatch[1]);
		if (Number.isFinite(pct) && pct >= 0) {
			return {
				px: (MOBILE_ARTICLE_WIDTH_PX * pct) / 100,
				isPercent: true,
				isKeyword: false,
			};
		}
		return null;
	}
	const px = finitePixelValue(normalized);
	return null !== px && px >= 0
		? { px, isPercent: false, isKeyword: false }
		: null;
}

/**
 * Computes a conservative lower bound on the projected `<section>`'s horizontal
 * content-box width inside a `MOBILE_ARTICLE_WIDTH_PX` (288px) destination
 * column, accounting for `width`, `max-width`, `box-sizing`, and horizontal
 * padding/border. Returns `null` if either width constraint cannot be proven
 * (e.g. `calc()`, `vw`, or intrinsic sizing keywords).
 */
export function estimateMobileContentWidth(
	computed: CSSStyleDeclaration,
	semanticComputed: CSSStyleDeclaration | null,
	boxes: HrBoxGeometry,
): number | null {
	const { boxSizing, horizontal } = boxes;
	const horizontalEdges =
		horizontal.paddingStart +
		horizontal.paddingEnd +
		horizontal.borderStart +
		horizontal.borderEnd;
	const rawWidth =
		semanticComputed?.getPropertyValue("width").trim() ||
		computed.getPropertyValue("width").trim();
	const rawMaxWidth =
		semanticComputed?.getPropertyValue("max-width").trim() ||
		computed.getPropertyValue("max-width").trim();
	const widthBound = parseMobileWidthBound(rawWidth, "auto");
	const maxWidthBound = parseMobileWidthBound(rawMaxWidth, "none");
	if (!widthBound || !maxWidthBound) return null;

	if ("border-box" === boxSizing) {
		const borderBox = Math.min(
			MOBILE_ARTICLE_WIDTH_PX,
			widthBound.px,
			maxWidthBound.px,
		);
		return Math.max(0, borderBox - horizontalEdges);
	}

	const maxContentFromWidth = widthBound.isKeyword
		? MOBILE_ARTICLE_WIDTH_PX - horizontalEdges
		: widthBound.px;
	const maxContentFromMaxWidth = maxWidthBound.isKeyword
		? MOBILE_ARTICLE_WIDTH_PX - horizontalEdges
		: maxWidthBound.isPercent
			? maxWidthBound.px - horizontalEdges
			: maxWidthBound.px;
	return Math.max(
		0,
		Math.min(
			maxContentFromWidth,
			maxContentFromMaxWidth,
			MOBILE_ARTICLE_WIDTH_PX - horizontalEdges,
		),
	);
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
		horizontal.positioningSize > MOBILE_ARTICLE_WIDTH_PX ||
		borderBoxWidth > MOBILE_ARTICLE_WIDTH_PX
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
		semanticComputed.getPropertyValue("width"),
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
