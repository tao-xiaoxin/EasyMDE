import {
	backgroundImagePosition,
	backgroundPositionAxis,
} from "./wechat-background-images";
import { splitCssList } from "./wechat-css-list";
import type { SafeStaticHrSvg } from "./wechat-hr-svg-sanitize";
import { finitePixelValue } from "./wechat-style-policy-content-box";

export const MAX_HR_SVG_TILES = 32;

const MOBILE_ARTICLE_WIDTH_PX = 288;
const DESKTOP_FALLBACK_WIDTH_PX = 655;
const TILE_DIMENSION_EPSILON_PX = 1e-9;

const FLEX_ALIGNMENTS: ReadonlySet<string> = new Set([
	"start",
	"center",
	"end",
]);

export type BackgroundRepeatAxis = "repeat" | "no-repeat" | "space" | "round";
export type BackgroundBox = "border-box" | "padding-box" | "content-box";
export type HrFlexAlign = "flex-start" | "center" | "flex-end";
export type HrFlexJustify =
	| "flex-start"
	| "center"
	| "flex-end"
	| "space-between"
	| "space-around";

export type HrVerticalBoxes = Readonly<{
	contentHeight: number;
	positioningHeight: number;
	paintingHeight: number;
	originTopInset: number;
	originBottomInset: number;
	clipTopInset: number;
	clipBottomInset: number;
}>;

export type HrHorizontalBoxes = Readonly<{
	contentWidth: number;
	positioningWidth: number;
	paintingWidth: number;
	originLeftInset: number;
	originRightInset: number;
	clipLeftInset: number;
	clipRightInset: number;
}>;

export type HrTileGeometry = Readonly<{
	slotWidth: number;
	slotHeight: number;
	graphicWidth: number;
	graphicHeight: number;
	usesIntrinsicFit: boolean;
}>;

export type HrHorizontalTilePlan = Readonly<{
	tileCount: number;
	justifyContent: HrFlexJustify;
	continuousTile: boolean;
}>;

export type HrSvgLayoutPlan = Readonly<{
	tileCount: number;
	graphicWidth: number;
	graphicHeight: number;
	alignItems: HrFlexAlign;
	justifyContent: HrFlexJustify;
	continuousTile: boolean;
}>;

function parseBackgroundRepeatAxis(token: string): BackgroundRepeatAxis | null {
	const normalized = token.trim().toLowerCase();
	if (
		"repeat" === normalized ||
		"no-repeat" === normalized ||
		"space" === normalized ||
		"round" === normalized
	) {
		return normalized;
	}
	return null;
}

export function parseBackgroundRepeat(
	computed: CSSStyleDeclaration,
): readonly [BackgroundRepeatAxis, BackgroundRepeatAxis] | null {
	const raw = splitCssList(computed.getPropertyValue("background-repeat"))[0]
		?.trim()
		.toLowerCase();
	if (!raw) return ["repeat", "repeat"];
	const tokens = raw.split(/\s+/u).filter(Boolean);
	if ("repeat-x" === raw) return ["repeat", "no-repeat"];
	if ("repeat-y" === raw) return ["no-repeat", "repeat"];
	if (tokens.length > 2) return null;
	const x = parseBackgroundRepeatAxis(tokens[0] ?? "");
	const y = tokens[1] ? parseBackgroundRepeatAxis(tokens[1]) : x;
	return x && y ? [x, y] : null;
}

function parseSizeLength(token: string, basis: number): number | null {
	const trimmed = token.trim().toLowerCase();
	if (!trimmed || "auto" === trimmed) return null;
	const px = finitePixelValue(trimmed);
	if (null !== px) return px > 0 ? px : null;
	const pctMatch = /^(\d+(?:\.\d+)?|\.\d+)%$/u.exec(trimmed);
	if (pctMatch?.[1]) {
		const pct = Number(pctMatch[1]);
		if (Number.isFinite(pct) && pct > 0 && basis > 0) {
			return (basis * pct) / 100;
		}
	}
	return null;
}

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

function parseHrBoxSizing(
	computed: CSSStyleDeclaration,
): "content-box" | "border-box" | null {
	const rawBoxSizing = computed
		.getPropertyValue("box-sizing")
		.trim()
		.toLowerCase();
	if (
		rawBoxSizing &&
		"content-box" !== rawBoxSizing &&
		"border-box" !== rawBoxSizing
	) {
		return null;
	}
	return rawBoxSizing === "border-box" ? "border-box" : "content-box";
}

type HrAxisBoxContext = Readonly<{
	boxSizing: "content-box" | "border-box";
	originStartInset: number;
	originEndInset: number;
	clipStartInset: number;
	clipEndInset: number;
	totalEdges: number;
}>;

function resolveHrAxisBoxContext(
	computed: CSSStyleDeclaration,
	startSide: "top" | "left",
	endSide: "bottom" | "right",
): HrAxisBoxContext | null {
	const boxSizing = parseHrBoxSizing(computed);
	if (!boxSizing) return null;
	const origin = parseBackgroundBox(computed, "background-origin", "padding-box");
	const clip = parseBackgroundBox(computed, "background-clip", "border-box");
	if (!origin || !clip) return null;
	const paddingStart = parseOptionalNonNegativePx(
		computed.getPropertyValue(`padding-${startSide}`),
	);
	const paddingEnd = parseOptionalNonNegativePx(
		computed.getPropertyValue(`padding-${endSide}`),
	);
	const borderStart = parseOptionalBorderWidthPx(computed, startSide);
	const borderEnd = parseOptionalBorderWidthPx(computed, endSide);
	if (
		null === paddingStart ||
		null === paddingEnd ||
		null === borderStart ||
		null === borderEnd
	) {
		return null;
	}
	return {
		boxSizing,
		originStartInset: boxAxisInset(origin, paddingStart, borderStart),
		originEndInset: boxAxisInset(origin, paddingEnd, borderEnd),
		clipStartInset: boxAxisInset(clip, paddingStart, borderStart),
		clipEndInset: boxAxisInset(clip, paddingEnd, borderEnd),
		totalEdges: paddingStart + paddingEnd + borderStart + borderEnd,
	};
}

function resolveAxisBoxMetrics(context: HrAxisBoxContext, contentSize: number) {
	const positioningSize =
		contentSize + context.originStartInset + context.originEndInset;
	const paintingSize =
		contentSize + context.clipStartInset + context.clipEndInset;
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
		originStartInset: context.originStartInset,
		originEndInset: context.originEndInset,
		clipStartInset: context.clipStartInset,
		clipEndInset: context.clipEndInset,
	};
}

export function resolveHrHorizontalBoxes(
	computed: CSSStyleDeclaration,
	hrRectWidth: number | null,
	widthPercent: number | null,
	previewBaseWidth: number,
): HrHorizontalBoxes | null {
	const context = resolveHrAxisBoxContext(computed, "left", "right");
	if (!context) return null;

	const computedWidthPx = finitePixelValue(computed.getPropertyValue("width"));
	let contentWidth: number;
	if (null !== hrRectWidth && Number.isFinite(hrRectWidth) && hrRectWidth > 0) {
		contentWidth = Math.max(0, hrRectWidth - context.totalEdges);
	} else if (null !== computedWidthPx && computedWidthPx > 0) {
		contentWidth =
			"border-box" === context.boxSizing
				? Math.max(0, computedWidthPx - context.totalEdges)
				: computedWidthPx;
	} else {
		const fallbackWidth =
			null !== widthPercent
				? (previewBaseWidth * widthPercent) / 100
				: previewBaseWidth;
		contentWidth =
			"content-box" === context.boxSizing && null !== widthPercent
				? fallbackWidth
				: Math.max(0, fallbackWidth - context.totalEdges);
	}

	const axis = resolveAxisBoxMetrics(context, contentWidth);
	if (!axis) return null;
	return {
		contentWidth: axis.contentSize,
		positioningWidth: axis.positioningSize,
		paintingWidth: axis.paintingSize,
		originLeftInset: axis.originStartInset,
		originRightInset: axis.originEndInset,
		clipLeftInset: axis.clipStartInset,
		clipRightInset: axis.clipEndInset,
	};
}

export function resolveHrVerticalBoxes(
	computed: CSSStyleDeclaration,
	rectHeight: number | null,
): HrVerticalBoxes | null {
	const context = resolveHrAxisBoxContext(computed, "top", "bottom");
	if (!context) return null;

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
			"border-box" === context.boxSizing
				? Math.max(0, computedHeightPx - context.totalEdges)
				: computedHeightPx;
	} else if (null !== rectHeight && rectHeight > 0) {
		contentHeight = Math.max(0, rectHeight - context.totalEdges);
	} else {
		return null;
	}

	const axis = resolveAxisBoxMetrics(context, contentHeight);
	if (!axis) return null;
	return {
		contentHeight: axis.contentSize,
		positioningHeight: axis.positioningSize,
		paintingHeight: axis.paintingSize,
		originTopInset: axis.originStartInset,
		originBottomInset: axis.originEndInset,
		clipTopInset: axis.clipStartInset,
		clipBottomInset: axis.clipEndInset,
	};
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

export function hasGuaranteedCoverBox(
	computed: CSSStyleDeclaration,
	semanticComputed: CSSStyleDeclaration | null,
	containerWidth: number,
	containerHeight: number,
): boolean {
	if (!semanticComputed || containerWidth > MOBILE_ARTICLE_WIDTH_PX) {
		return false;
	}
	const horizontalEdges = [
		parseOptionalNonNegativePx(computed.getPropertyValue("padding-left")),
		parseOptionalNonNegativePx(computed.getPropertyValue("padding-right")),
		parseOptionalBorderWidthPx(computed, "left"),
		parseOptionalBorderWidthPx(computed, "right"),
	];
	if (horizontalEdges.some((edge) => null === edge || edge > 0)) {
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
		Math.abs(fixedWidth - containerWidth) > TILE_DIMENSION_EPSILON_PX ||
		Math.abs(fixedHeight - containerHeight) > TILE_DIMENSION_EPSILON_PX
	) {
		return false;
	}

	return (
		isSafeBound(
			semanticComputed.getPropertyValue("max-width"),
			containerWidth,
			"max",
			true,
		) &&
		isSafeBound(
			semanticComputed.getPropertyValue("min-width"),
			containerWidth,
			"min",
		) &&
		isSafeBound(
			semanticComputed.getPropertyValue("max-height"),
			containerHeight,
			"max",
		) &&
		isSafeBound(
			semanticComputed.getPropertyValue("min-height"),
			containerHeight,
			"min",
		)
	);
}

export function resolveTileGeometry(
	computed: CSSStyleDeclaration,
	svg: SafeStaticHrSvg,
	containerWidth: number,
	containerHeight: number,
	repeatX: BackgroundRepeatAxis,
	guaranteedCoverBox: boolean,
): HrTileGeometry | null {
	const vbW = svg.viewBox[2];
	const vbH = svg.viewBox[3];
	const aspect = vbW / vbH;
	if (!Number.isFinite(aspect) || aspect <= 0) return null;

	const hasIntrinsicSize =
		null !== svg.intrinsicWidth && null !== svg.intrinsicHeight;
	const tileAspect = hasIntrinsicSize
		? svg.intrinsicWidth / svg.intrinsicHeight
		: aspect;
	if (!Number.isFinite(tileAspect) || tileAspect <= 0) return null;

	const rawSize =
		splitCssList(computed.getPropertyValue("background-size"))[0]
			?.trim()
			.toLowerCase() ?? "";
	const tokens = rawSize.split(/\s+/u).filter(Boolean);

	let slotWidth: number;
	let slotHeight: number;
	let usesIntrinsicFit = false;

	if (
		0 === tokens.length ||
		("auto" === tokens[0] && (!tokens[1] || "auto" === tokens[1]))
	) {
		if (hasIntrinsicSize) {
			slotWidth = svg.intrinsicWidth;
			slotHeight = svg.intrinsicHeight;
			usesIntrinsicFit = true;
		} else if ("no-repeat" === repeatX) {
			const scale = Math.min(containerWidth / vbW, containerHeight / vbH);
			slotWidth = vbW * scale;
			slotHeight = vbH * scale;
		} else {
			slotHeight = containerHeight;
			slotWidth = containerHeight * aspect;
		}
	} else if (
		1 === tokens.length &&
		("contain" === tokens[0] || "cover" === tokens[0])
	) {
		usesIntrinsicFit = hasIntrinsicSize;
		const imageWidth = hasIntrinsicSize ? svg.intrinsicWidth : vbW;
		const imageHeight = hasIntrinsicSize ? svg.intrinsicHeight : vbH;
		const widthScale = containerWidth / imageWidth;
		const heightScale = containerHeight / imageHeight;
		const cover = "cover" === tokens[0];
		const scale = cover
			? Math.max(widthScale, heightScale)
			: Math.min(widthScale, heightScale);
		slotWidth = imageWidth * scale;
		slotHeight = imageHeight * scale;
		if (cover) {
			// The row cannot reproduce a cropped cover viewport, its positioning,
			// or a responsive divider that narrows below the copied aspect ratio.
			if (
				!guaranteedCoverBox ||
				!Number.isFinite(scale) ||
				Math.abs(slotWidth - containerWidth) > TILE_DIMENSION_EPSILON_PX ||
				Math.abs(slotHeight - containerHeight) > TILE_DIMENSION_EPSILON_PX
			) {
				return null;
			}
			slotWidth = containerWidth;
			slotHeight = containerHeight;
		}
	} else {
		if (tokens.length > 2) return null;
		const rawW = tokens[0] ?? "auto";
		const rawH = tokens[1] ?? "auto";
		const parsedW =
			"auto" === rawW ? null : parseSizeLength(rawW, containerWidth);
		const parsedH =
			"auto" === rawH ? null : parseSizeLength(rawH, containerHeight);
		if ("auto" !== rawW && null === parsedW) return null;
		if ("auto" !== rawH && null === parsedH) return null;
		if (null !== parsedW && null !== parsedH) {
			slotWidth = parsedW;
			slotHeight = parsedH;
		} else if (null !== parsedW) {
			slotWidth = parsedW;
			slotHeight = parsedW / tileAspect;
			usesIntrinsicFit = hasIntrinsicSize;
		} else if (null !== parsedH) {
			slotHeight = parsedH;
			slotWidth = parsedH * tileAspect;
			usesIntrinsicFit = hasIntrinsicSize;
		} else {
			slotHeight = containerHeight;
			slotWidth = containerHeight * tileAspect;
			usesIntrinsicFit = hasIntrinsicSize;
		}
	}

	if (
		!Number.isFinite(slotWidth) ||
		!Number.isFinite(slotHeight) ||
		slotWidth <= 0 ||
		slotHeight <= 0
	) {
		return null;
	}

	const preservesFullSlotViewport =
		"none" === svg.preserveAspectRatio ||
		Boolean(svg.preserveAspectRatio?.endsWith(" slice"));
	let graphicWidth: number;
	let graphicHeight: number;
	if (preservesFullSlotViewport) {
		graphicWidth = slotWidth;
		graphicHeight = slotHeight;
	} else {
		const fitScale = Math.min(slotWidth / vbW, slotHeight / vbH);
		graphicWidth = vbW * fitScale;
		graphicHeight = vbH * fitScale;
	}

	if (
		!Number.isFinite(graphicWidth) ||
		!Number.isFinite(graphicHeight) ||
		graphicWidth <= 0 ||
		graphicHeight <= 0
	) {
		return null;
	}

	return {
		slotWidth,
		slotHeight,
		graphicWidth,
		graphicHeight,
		usesIntrinsicFit,
	};
}

function mapPositionAxisToFlex(
	axisValue: string,
	axis: "x" | "y",
	fallback: HrFlexAlign,
): HrFlexAlign {
	const mapped = backgroundPositionAxis(axisValue, axis);
	if ("start" === mapped) return "flex-start";
	if ("center" === mapped) return "center";
	if ("end" === mapped) return "flex-end";
	const pctMatch = /^(-?\d+(?:\.\d+)?)%$/u.exec(mapped.trim());
	if (pctMatch?.[1]) {
		const pct = Number(pctMatch[1]);
		if (Number.isFinite(pct)) {
			if (pct <= 33) return "flex-start";
			if (pct >= 67) return "flex-end";
			return "center";
		}
	}
	return fallback;
}

export function mobileTileCap(
	graphicWidth: number,
	estimatedMobileWidth: number,
): number {
	const minTileStep = graphicWidth + Math.min(4, graphicWidth * 0.125);
	return Math.max(
		1,
		Math.floor(estimatedMobileWidth / Math.max(1, minTileStep)),
	);
}

function singleTileOriginAlignsWithContentBox(
	originStartInset: number,
	originEndInset: number,
	positionAxis: string,
	hasOffset: boolean,
): boolean {
	if (
		originStartInset <= TILE_DIMENSION_EPSILON_PX &&
		originEndInset <= TILE_DIMENSION_EPSILON_PX
	) {
		return true;
	}
	if (hasOffset || !FLEX_ALIGNMENTS.has(positionAxis)) return false;
	if ("start" === positionAxis) {
		return originStartInset <= TILE_DIMENSION_EPSILON_PX;
	}
	if ("end" === positionAxis) {
		return originEndInset <= TILE_DIMENSION_EPSILON_PX;
	}
	return Math.abs(originStartInset - originEndInset) <= TILE_DIMENSION_EPSILON_PX;
}

export function admitsSingleRowVerticalRepeat(
	params: Readonly<{
		repeatX: BackgroundRepeatAxis;
		repeatY: BackgroundRepeatAxis;
		containerHeight: number;
		verticalBoxes: HrVerticalBoxes;
		tile: HrTileGeometry;
		positionY: string;
		hasYOffset: boolean;
		singleSpacedColumn: boolean;
		exactSingleColumn: boolean;
		verticalPadding: boolean;
		intrinsicLetterbox: boolean;
	}>,
): boolean {
	const {
		repeatX,
		repeatY,
		containerHeight,
		verticalBoxes,
		tile,
		positionY,
		hasYOffset,
		singleSpacedColumn,
		exactSingleColumn,
		verticalPadding,
		intrinsicLetterbox,
	} = params;

	const positioningExceedsContent =
		verticalBoxes.originTopInset > TILE_DIMENSION_EPSILON_PX ||
		verticalBoxes.originBottomInset > TILE_DIMENSION_EPSILON_PX;
	const paintingExceedsContent =
		verticalBoxes.clipTopInset > TILE_DIMENSION_EPSILON_PX ||
		verticalBoxes.clipBottomInset > TILE_DIMENSION_EPSILON_PX;
	const fitsInContentHeight =
		verticalBoxes.contentHeight > 0 &&
		tile.slotHeight <= verticalBoxes.contentHeight + TILE_DIMENSION_EPSILON_PX;
	const verticalOriginAligned = singleTileOriginAlignsWithContentBox(
		verticalBoxes.originTopInset,
		verticalBoxes.originBottomInset,
		positionY,
		hasYOffset,
	);

	if (positioningExceedsContent && (!fitsInContentHeight || !verticalOriginAligned)) {
		return false;
	}

	if ("no-repeat" === repeatY) return true;
	if ("round" === repeatY) return false;

	const verticalRepeatHeight = Math.max(
		containerHeight,
		verticalBoxes.paintingHeight,
	);
	const fullHeightTile = paintingExceedsContent
		? Math.abs(tile.slotHeight - containerHeight) <= TILE_DIMENSION_EPSILON_PX &&
			verticalRepeatHeight - tile.slotHeight <= TILE_DIMENSION_EPSILON_PX
		: Math.abs(tile.slotHeight - verticalBoxes.contentHeight) <=
				TILE_DIMENSION_EPSILON_PX &&
			verticalBoxes.paintingHeight - tile.slotHeight <=
				TILE_DIMENSION_EPSILON_PX;

	if ("space" === repeatY && !fullHeightTile) {
		// With space, fewer than two fitting tiles use a single positioned image.
		// Only admit it if there is no viewport padding or the projection preserves it.
		return !(
			verticalRepeatHeight + TILE_DIMENSION_EPSILON_PX >= 2 * tile.slotHeight ||
			("no-repeat" !== repeatX && !singleSpacedColumn) ||
			tile.slotHeight > containerHeight + TILE_DIMENSION_EPSILON_PX ||
			!exactSingleColumn ||
			(verticalPadding && !intrinsicLetterbox) ||
			hasYOffset ||
			!FLEX_ALIGNMENTS.has(positionY)
		);
	}

	// Repeating a full-height tile at a percentage or zero-px position adds no other rows.
	// Offset or shorter tiles need a different projection.
	return (
		fullHeightTile &&
		!hasYOffset &&
		(FLEX_ALIGNMENTS.has(positionY) ||
			/^[-+]?(?:\d+(?:\.\d+)?|\.\d+)%$/u.test(positionY) ||
			0 === finitePixelValue(positionY))
	);
}

export function resolveHorizontalTilePlan(
	params: Readonly<{
		repeatX: BackgroundRepeatAxis;
		containerWidth: number;
		estimatedMobileWidth: number;
		tile: HrTileGeometry;
		spacedColumnCount: number;
		singleSpacedColumn: boolean;
		intrinsicLetterbox: boolean;
		positionX: string;
		hasXOffset: boolean;
		positionalJustify: HrFlexJustify;
	}>,
): HrHorizontalTilePlan | null {
	const {
		repeatX,
		containerWidth,
		estimatedMobileWidth,
		tile,
		spacedColumnCount,
		singleSpacedColumn,
		intrinsicLetterbox,
		positionX,
		hasXOffset,
		positionalJustify,
	} = params;

	const intrinsicRepeatOnX =
		intrinsicLetterbox && "no-repeat" !== repeatX && !singleSpacedColumn;
	if (
		intrinsicRepeatOnX &&
		(Math.abs(tile.slotWidth - containerWidth) > TILE_DIMENSION_EPSILON_PX ||
			hasXOffset ||
			!FLEX_ALIGNMENTS.has(positionX))
	) {
		return null;
	}

	const singleTileOnX =
		"no-repeat" === repeatX || singleSpacedColumn || intrinsicRepeatOnX;
	if (singleTileOnX) {
		return {
			tileCount: 1,
			justifyContent: positionalJustify,
			continuousTile: false,
		};
	}

	if ("space" === repeatX) {
		const tileCount = Math.min(
			MAX_HR_SVG_TILES,
			spacedColumnCount,
			mobileTileCap(tile.graphicWidth, estimatedMobileWidth),
		);
		return {
			tileCount,
			justifyContent: tileCount > 1 ? "space-between" : "center",
			continuousTile: false,
		};
	}

	const slotGap = Math.max(0, tile.slotWidth - tile.graphicWidth);
	const isSpacedTile = slotGap > tile.graphicWidth * 0.05;
	if (isSpacedTile || "round" === repeatX) {
		const rawCount =
			"round" === repeatX
				? Math.round(containerWidth / tile.slotWidth)
				: Math.floor(containerWidth / tile.slotWidth);
		const desired = Math.max(1, rawCount);
		const tileCount = Math.min(
			MAX_HR_SVG_TILES,
			desired,
			mobileTileCap(tile.graphicWidth, estimatedMobileWidth),
		);
		return {
			tileCount,
			justifyContent: "space-around",
			continuousTile: false,
		};
	}

	return {
		tileCount: Math.min(
			MAX_HR_SVG_TILES,
			Math.max(1, Math.ceil(containerWidth / tile.slotWidth)),
		),
		justifyContent: positionalJustify,
		continuousTile: true,
	};
}

export function planWechatHrSvgLayout(
	params: Readonly<{
		computed: CSSStyleDeclaration;
		semanticComputed: CSSStyleDeclaration | null;
		svg: SafeStaticHrSvg;
		hrRectWidth: number | null;
		hrRectHeight: number | null;
		previewRectWidth: number | null;
	}>,
): HrSvgLayoutPlan | null {
	const {
		computed,
		semanticComputed,
		svg,
		hrRectWidth,
		hrRectHeight,
		previewRectWidth,
	} = params;

	const rawWidthToken =
		semanticComputed?.getPropertyValue("width").trim() ||
		computed.getPropertyValue("width").trim();
	const pctMatch = /^(\d+(?:\.\d+)?|\.\d+)%$/u.exec(rawWidthToken);
	const widthPercent =
		pctMatch?.[1] && Number.isFinite(Number(pctMatch[1]))
			? Math.min(100, Math.max(1, Number(pctMatch[1])))
			: null;
	const semanticWidthPx = semanticComputed
		? finitePixelValue(semanticComputed.getPropertyValue("width"))
		: null;
	const previewBaseWidth =
		null !== previewRectWidth &&
		Number.isFinite(previewRectWidth) &&
		previewRectWidth > 0
			? previewRectWidth
			: DESKTOP_FALLBACK_WIDTH_PX;

	const horizontalBoxes = resolveHrHorizontalBoxes(
		computed,
		hrRectWidth,
		widthPercent,
		previewBaseWidth,
	);
	if (!horizontalBoxes) return null;
	const containerWidth = horizontalBoxes.positioningWidth;

	const verticalBoxes = resolveHrVerticalBoxes(computed, hrRectHeight);
	if (!verticalBoxes) return null;
	const containerHeight = verticalBoxes.positioningHeight;

	const repeat = parseBackgroundRepeat(computed);
	if (!repeat) return null;
	const [repeatX, repeatY] = repeat;

	const guaranteedCoverBox = hasGuaranteedCoverBox(
		computed,
		semanticComputed,
		containerWidth,
		containerHeight,
	);
	const tile = resolveTileGeometry(
		computed,
		svg,
		containerWidth,
		containerHeight,
		repeatX,
		guaranteedCoverBox,
	);
	if (!tile) return null;
	if (
		tile.slotHeight > verticalBoxes.contentHeight + TILE_DIMENSION_EPSILON_PX &&
		verticalBoxes.paintingHeight >
			verticalBoxes.contentHeight + TILE_DIMENSION_EPSILON_PX
	) {
		return null;
	}

	const position = backgroundImagePosition(computed, 0);
	const positionX = backgroundPositionAxis(position.x, "x");
	const positionY = backgroundPositionAxis(position.y, "y");
	const horizontalPositioningExceedsContent =
		horizontalBoxes.originLeftInset > TILE_DIMENSION_EPSILON_PX ||
		horizontalBoxes.originRightInset > TILE_DIMENSION_EPSILON_PX;
	const horizontalPaintingExceedsContent =
		horizontalBoxes.clipLeftInset > TILE_DIMENSION_EPSILON_PX ||
		horizontalBoxes.clipRightInset > TILE_DIMENSION_EPSILON_PX;
	const horizontalPadding =
		Math.abs(tile.slotWidth - tile.graphicWidth) > TILE_DIMENSION_EPSILON_PX;
	const verticalPadding =
		Math.abs(tile.slotHeight - tile.graphicHeight) > TILE_DIMENSION_EPSILON_PX;
	const intrinsicLetterbox =
		tile.usesIntrinsicFit && (horizontalPadding || verticalPadding);
	const spacedColumnCount =
		"space" === repeatX
			? Math.max(
					1,
					Math.floor(
						(containerWidth + TILE_DIMENSION_EPSILON_PX) / tile.slotWidth,
					),
				)
			: 0;
	const singleSpacedColumn = 1 === spacedColumnCount;
	const singleTileOnX = "no-repeat" === repeatX || singleSpacedColumn;
	if (horizontalPositioningExceedsContent || horizontalPaintingExceedsContent) {
		if (
			!singleTileOnX ||
			horizontalBoxes.contentWidth <= 0 ||
			tile.slotWidth > horizontalBoxes.contentWidth + TILE_DIMENSION_EPSILON_PX ||
			!singleTileOriginAlignsWithContentBox(
				horizontalBoxes.originLeftInset,
				horizontalBoxes.originRightInset,
				positionX,
				Boolean(position.xOffset),
			)
		) {
			return null;
		}
	}
	const exactSingleColumn =
		tile.slotWidth - containerWidth <= TILE_DIMENSION_EPSILON_PX &&
		(!horizontalPadding || intrinsicLetterbox) &&
		!position.xOffset &&
		FLEX_ALIGNMENTS.has(positionX);
	if (singleSpacedColumn && !exactSingleColumn) return null;

	if (
		!admitsSingleRowVerticalRepeat({
			repeatX,
			repeatY,
			containerHeight,
			verticalBoxes,
			tile,
			positionY,
			hasYOffset: Boolean(position.yOffset),
			singleSpacedColumn,
			exactSingleColumn,
			verticalPadding,
			intrinsicLetterbox,
		})
	) {
		return null;
	}

	const estimatedMobileWidth =
		null !== widthPercent
			? (MOBILE_ARTICLE_WIDTH_PX * widthPercent) / 100
			: null !== semanticWidthPx && semanticWidthPx > 0
				? Math.min(MOBILE_ARTICLE_WIDTH_PX, semanticWidthPx)
				: MOBILE_ARTICLE_WIDTH_PX;
	const alignItems = mapPositionAxisToFlex(position.y, "y", "center");
	const positionalJustify = mapPositionAxisToFlex(
		position.x,
		"x",
		"flex-start",
	);
	const horizontalPlan = resolveHorizontalTilePlan({
		repeatX,
		containerWidth,
		estimatedMobileWidth,
		tile,
		spacedColumnCount,
		singleSpacedColumn,
		intrinsicLetterbox,
		positionX,
		hasXOffset: Boolean(position.xOffset),
		positionalJustify,
	});
	if (!horizontalPlan) return null;

	// Keep the letterbox so the SVG owns alignment and clips at the original
	// viewport edge, not at the viewBox edge (which can cut off strokes).
	return {
		tileCount: horizontalPlan.tileCount,
		graphicWidth: intrinsicLetterbox ? tile.slotWidth : tile.graphicWidth,
		graphicHeight: intrinsicLetterbox ? tile.slotHeight : tile.graphicHeight,
		alignItems,
		justifyContent: horizontalPlan.justifyContent,
		continuousTile: horizontalPlan.continuousTile,
	};
}
