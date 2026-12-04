import {
	backgroundImagePosition,
	backgroundPositionAxis,
} from "./wechat-background-images";
import { splitCssList } from "./wechat-css-list";
import {
	axisHasExtendedOrClippedBox,
	axisPaintingExceedsContent,
	estimateMobileContentWidth,
	FLEX_ALIGNMENTS,
	type HrAxisBoxes,
	type HrAxisFlexAlign,
	hasGuaranteedFixedBox,
	MOBILE_ARTICLE_WIDTH_PX,
	parseNonNegativePercent,
	resolveAxisSingleTileFlexAlign,
	resolveHrBoxGeometry,
	TILE_DIMENSION_EPSILON_PX,
} from "./wechat-hr-svg-box-model";
import type { SafeStaticHrSvg } from "./wechat-hr-svg-sanitize";
import { finitePixelValue } from "./wechat-style-policy-content-box";

export { type HrAxisBoxes, resolveHrBoxGeometry } from "./wechat-hr-svg-box-model";

export const MAX_HR_SVG_TILES = 32;

const DESKTOP_FALLBACK_WIDTH_PX = 655;

export type BackgroundRepeatAxis = "repeat" | "no-repeat" | "space" | "round";
export type HrFlexAlign = "flex-start" | "center" | "flex-end";
export type HrFlexJustify =
	| "flex-start"
	| "center"
	| "flex-end"
	| "space-between"
	| "space-around";

export type HrTileGeometry = Readonly<{
	slotWidth: number;
	slotHeight: number;
	graphicWidth: number;
	graphicHeight: number;
	usesIntrinsicFit: boolean;
	widthDependent: boolean;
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
	const pct = parseNonNegativePercent(trimmed);
	if (null !== pct && pct > 0 && basis > 0) {
		return (basis * pct) / 100;
	}
	return null;
}

export function resolveTileGeometry(
	computed: CSSStyleDeclaration,
	svg: SafeStaticHrSvg,
	containerWidth: number,
	containerHeight: number,
	repeatX: BackgroundRepeatAxis,
	checkGuaranteedCoverBox: () => boolean,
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
	let widthDependent = false;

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
			widthDependent = true;
		} else {
			slotHeight = containerHeight;
			slotWidth = containerHeight * aspect;
		}
	} else if (
		1 === tokens.length &&
		("contain" === tokens[0] || "cover" === tokens[0])
	) {
		usesIntrinsicFit = hasIntrinsicSize;
		widthDependent = true;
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
				!checkGuaranteedCoverBox() ||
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
		widthDependent = rawW.endsWith("%");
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
			return null;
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
		widthDependent,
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
	if (
		!Number.isFinite(graphicWidth) ||
		!Number.isFinite(estimatedMobileWidth) ||
		graphicWidth <= 0 ||
		estimatedMobileWidth <= 0 ||
		graphicWidth > estimatedMobileWidth + TILE_DIMENSION_EPSILON_PX
	) {
		return 0;
	}
	const minTileStep = graphicWidth + Math.min(4, graphicWidth * 0.125);
	return Math.max(
		1,
		Math.floor(estimatedMobileWidth / Math.max(1, minTileStep)),
	);
}

function isFullRowZeroShiftPosition(
	positionY: string,
	hasYOffset: boolean,
): boolean {
	return (
		!hasYOffset &&
		(FLEX_ALIGNMENTS.has(positionY) ||
			/^[-+]?(?:\d+(?:\.\d+)?|\.\d+)%$/u.test(positionY) ||
			0 === finitePixelValue(positionY))
	);
}

export function admitsSingleRowVerticalRepeat(
	params: Readonly<{
		repeatX: BackgroundRepeatAxis;
		repeatY: BackgroundRepeatAxis;
		verticalBoxes: HrAxisBoxes;
		tile: HrTileGeometry;
		positionY: string;
		hasYOffset: boolean;
		positionYOffset?: string | null;
		verticalSingleTileAlign?: HrAxisFlexAlign | null;
		singleSpacedColumn: boolean;
		exactSingleColumn: boolean;
		verticalPadding: boolean;
		intrinsicLetterbox: boolean;
	}>,
): boolean {
	const {
		repeatX,
		repeatY,
		verticalBoxes,
		tile,
		positionY,
		hasYOffset,
		positionYOffset,
		verticalSingleTileAlign,
		singleSpacedColumn,
		exactSingleColumn,
		verticalPadding,
		intrinsicLetterbox,
	} = params;

	const verticalExtended = axisHasExtendedOrClippedBox(verticalBoxes);
	const resolvedVerticalAlign = verticalExtended
		? undefined !== verticalSingleTileAlign
			? verticalSingleTileAlign
			: resolveAxisSingleTileFlexAlign(
					verticalBoxes,
					tile.slotHeight,
					positionY,
					positionYOffset ?? (hasYOffset ? "" : null),
					() => false,
				)
		: null;
	if (verticalExtended && null === resolvedVerticalAlign) {
		return false;
	}

	if ("no-repeat" === repeatY) return true;
	if ("round" === repeatY) return false;

	const containerHeight = verticalBoxes.positioningSize;
	const verticalRepeatHeight = Math.max(
		containerHeight,
		verticalBoxes.paintingSize,
	);

	// CSS Backgrounds §3.4: `space` counts tiles against the positioning box and
	// ignores `background-position` whenever two or more tiles fit, so content-box
	// clipping must never bypass the multi-row guard.
	if ("space" === repeatY) {
		const fullExactSingleRow =
			Math.abs(tile.slotHeight - containerHeight) <=
				TILE_DIMENSION_EPSILON_PX &&
			verticalRepeatHeight - tile.slotHeight <= TILE_DIMENSION_EPSILON_PX;
		if (fullExactSingleRow) {
			return (
				null !== resolvedVerticalAlign ||
				isFullRowZeroShiftPosition(positionY, hasYOffset)
			);
		}
		return !(
			verticalRepeatHeight + TILE_DIMENSION_EPSILON_PX >= 2 * tile.slotHeight ||
			("no-repeat" !== repeatX && !singleSpacedColumn) ||
			tile.slotHeight > containerHeight + TILE_DIMENSION_EPSILON_PX ||
			!exactSingleColumn ||
			(verticalPadding && !intrinsicLetterbox) ||
			(null === resolvedVerticalAlign &&
				(hasYOffset || !FLEX_ALIGNMENTS.has(positionY)))
		);
	}

	// `repeat`: admit a single row only when adjacent ±slotHeight copies fall
	// completely outside the painted clip box.
	const paintingExceedsContent = axisPaintingExceedsContent(verticalBoxes);
	const fullHeightTile = paintingExceedsContent
		? Math.abs(tile.slotHeight - containerHeight) <=
				TILE_DIMENSION_EPSILON_PX &&
			verticalRepeatHeight - tile.slotHeight <= TILE_DIMENSION_EPSILON_PX
		: Math.abs(tile.slotHeight - verticalBoxes.contentSize) <=
				TILE_DIMENSION_EPSILON_PX &&
			verticalBoxes.paintingSize - tile.slotHeight <= TILE_DIMENSION_EPSILON_PX;

	return (
		fullHeightTile &&
		(null !== resolvedVerticalAlign ||
			isFullRowZeroShiftPosition(positionY, hasYOffset))
	);
}

export function resolveHorizontalTilePlan(
	params: Readonly<{
		repeatX: BackgroundRepeatAxis;
		containerWidth: number;
		getMobileContentWidth: () => number | null;
		tile: HrTileGeometry;
		spacedColumnCount: number;
		singleTileOnX: boolean;
		exactSingleColumn: boolean;
		canProjectRoundMultiTile: boolean;
		positionalJustify: HrFlexJustify;
	}>,
): HrHorizontalTilePlan | null {
	const {
		repeatX,
		containerWidth,
		getMobileContentWidth,
		tile,
		spacedColumnCount,
		singleTileOnX,
		exactSingleColumn,
		canProjectRoundMultiTile,
		positionalJustify,
	} = params;

	const mobileWidth = getMobileContentWidth();
	if (
		null === mobileWidth ||
		!Number.isFinite(mobileWidth) ||
		mobileWidth <= 0 ||
		tile.slotWidth > mobileWidth + TILE_DIMENSION_EPSILON_PX
	) {
		return null;
	}

	if (singleTileOnX) {
		return {
			tileCount: 1,
			justifyContent: positionalJustify,
			continuousTile: false,
		};
	}

	const mobileSlotCount = Math.floor(
		(mobileWidth + TILE_DIMENSION_EPSILON_PX) / tile.slotWidth,
	);

	if ("space" === repeatX) {
		const tileCount = Math.min(
			MAX_HR_SVG_TILES,
			spacedColumnCount,
			mobileSlotCount,
			mobileTileCap(tile.graphicWidth, mobileWidth),
		);
		if (tileCount <= 0) return null;
		if (1 === tileCount && !exactSingleColumn) return null;
		return {
			tileCount,
			justifyContent: tileCount > 1 ? "space-between" : positionalJustify,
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
		const mobileSlotCap =
			"round" === repeatX
				? Math.max(1, Math.round(mobileWidth / tile.slotWidth))
				: mobileSlotCount <= 1
					? 1
					: MAX_HR_SVG_TILES;
		const tileCount = Math.min(
			MAX_HR_SVG_TILES,
			desired,
			mobileSlotCap,
			mobileTileCap(tile.graphicWidth, mobileWidth),
		);
		if (tileCount <= 0) return null;
		if (1 === tileCount && !exactSingleColumn) return null;
		if (
			"round" === repeatX &&
			tileCount > 1 &&
			(!canProjectRoundMultiTile ||
				tile.graphicWidth >
					mobileWidth / mobileSlotCap + TILE_DIMENSION_EPSILON_PX ||
				tile.graphicWidth > containerWidth / desired + TILE_DIMENSION_EPSILON_PX)
		) {
			return null;
		}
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
		resolveMobileContainingBlockWidth?: () => number | null;
	}>,
): HrSvgLayoutPlan | null {
	const {
		computed,
		semanticComputed,
		svg,
		hrRectWidth,
		hrRectHeight,
		previewRectWidth,
		resolveMobileContainingBlockWidth,
	} = params;

	const rawSemanticWidth = semanticComputed?.getPropertyValue("width").trim() ?? "";
	const rawWidthToken =
		rawSemanticWidth || computed.getPropertyValue("width").trim();
	const parsedWidthPercent = parseNonNegativePercent(rawWidthToken);
	if (0 === parsedWidthPercent) return null;
	const widthPercent =
		null !== parsedWidthPercent ? Math.min(100, parsedWidthPercent) : null;
	const previewBaseWidth =
		null !== previewRectWidth &&
		Number.isFinite(previewRectWidth) &&
		previewRectWidth > 0
			? previewRectWidth
			: DESKTOP_FALLBACK_WIDTH_PX;

	const boxes = resolveHrBoxGeometry(
		computed,
		hrRectWidth,
		hrRectHeight,
		widthPercent,
		previewBaseWidth,
	);
	if (!boxes) return null;
	const { horizontal, vertical } = boxes;
	const containerWidth = horizontal.positioningSize;
	const containerHeight = vertical.positioningSize;

	const repeat = parseBackgroundRepeat(computed);
	if (!repeat) return null;
	const [repeatX, repeatY] = repeat;

	let mobileContainingBlockCache: number | null | undefined;
	const getMobileContainingBlockWidth = (): number | null => {
		if (undefined === mobileContainingBlockCache) {
			mobileContainingBlockCache = resolveMobileContainingBlockWidth
				? resolveMobileContainingBlockWidth()
				: MOBILE_ARTICLE_WIDTH_PX;
		}
		return mobileContainingBlockCache;
	};

	const tile = resolveTileGeometry(
		computed,
		svg,
		containerWidth,
		containerHeight,
		repeatX,
		() => {
			const containingBlockWidth = getMobileContainingBlockWidth();
			return (
				null !== containingBlockWidth &&
				hasGuaranteedFixedBox(
					semanticComputed,
					boxes,
					true,
					containingBlockWidth,
					rawSemanticWidth,
				)
			);
		},
	);
	if (!tile) return null;

	const horizontalExtendedOrClipped = axisHasExtendedOrClippedBox(horizontal);
	const verticalExtendedOrClipped = axisHasExtendedOrClippedBox(vertical);
	const position = backgroundImagePosition(computed, 0);
	const positionX = backgroundPositionAxis(position.x, "x");
	const positionY = backgroundPositionAxis(position.y, "y");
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
	const intrinsicRepeatOnX =
		intrinsicLetterbox && "no-repeat" !== repeatX && !singleSpacedColumn;
	if (
		intrinsicRepeatOnX &&
		(Math.abs(tile.slotWidth - containerWidth) > TILE_DIMENSION_EPSILON_PX ||
			Boolean(position.xOffset) ||
			!FLEX_ALIGNMENTS.has(positionX))
	) {
		return null;
	}
	const singleTileOnX =
		"no-repeat" === repeatX || singleSpacedColumn || intrinsicRepeatOnX;

	// Reject multi-tile horizontal repeats over padded/bordered dividers before
	// reading fixed-box height/min/max bounds or walking ancestor containers.
	if (horizontalExtendedOrClipped && !singleTileOnX) {
		return null;
	}

	let fixedBoxCache: boolean | null = null;
	const isGuaranteedFixedBox = (): boolean => {
		if (null === fixedBoxCache) {
			const containingBlockWidth = getMobileContainingBlockWidth();
			fixedBoxCache =
				null !== containingBlockWidth &&
				hasGuaranteedFixedBox(
					semanticComputed,
					boxes,
					false,
					containingBlockWidth,
					rawSemanticWidth,
				);
		}
		return fixedBoxCache;
	};

	// A padded/bordered divider whose tile width depends on the host width (e.g.
	// `background-size: 25% 18px` or `contain`) would bake a desktop pixel width
	// that draws wrong at narrower destination columns unless host width is fixed.
	if (
		(horizontalExtendedOrClipped || verticalExtendedOrClipped) &&
		tile.widthDependent &&
		!isGuaranteedFixedBox()
	) {
		return null;
	}

	let mobileContentWidthCache: number | null | undefined;
	const getMobileContentWidth = (): number | null => {
		if (undefined === mobileContentWidthCache) {
			const containingBlockWidth = getMobileContainingBlockWidth();
			mobileContentWidthCache =
				null === containingBlockWidth
					? null
					: estimateMobileContentWidth({
							semanticComputed,
							rawSemanticWidth,
							boxes,
							containingBlockWidth,
						});
		}
		return mobileContentWidthCache;
	};

	const horizontalSingleTileAlign = horizontalExtendedOrClipped
		? resolveAxisSingleTileFlexAlign(
				horizontal,
				tile.slotWidth,
				positionX,
				position.xOffset,
				() => !isGuaranteedFixedBox(),
			)
		: null;
	if (horizontalExtendedOrClipped && null === horizontalSingleTileAlign) {
		return null;
	}

	const verticalSingleTileAlign = verticalExtendedOrClipped
		? resolveAxisSingleTileFlexAlign(
				vertical,
				tile.slotHeight,
				positionY,
				position.yOffset,
				() => false,
			)
		: null;
	if (verticalExtendedOrClipped && null === verticalSingleTileAlign) {
		return null;
	}

	const exactSingleColumn =
		tile.slotWidth - containerWidth <= TILE_DIMENSION_EPSILON_PX &&
		(!horizontalPadding || intrinsicLetterbox) &&
		(null !== horizontalSingleTileAlign ||
			(!position.xOffset && FLEX_ALIGNMENTS.has(positionX)));
	if (singleSpacedColumn && !exactSingleColumn) return null;

	if (
		!admitsSingleRowVerticalRepeat({
			repeatX,
			repeatY,
			verticalBoxes: vertical,
			tile,
			positionY,
			hasYOffset: Boolean(position.yOffset),
			positionYOffset: position.yOffset,
			verticalSingleTileAlign,
			singleSpacedColumn,
			exactSingleColumn,
			verticalPadding,
			intrinsicLetterbox,
		})
	) {
		return null;
	}

	const canProjectRoundMultiTile =
		!position.xOffset &&
		("start" === positionX ||
			"end" === positionX ||
			0 === finitePixelValue(positionX)) &&
		(!horizontalPadding ||
			null === svg.preserveAspectRatio ||
			svg.preserveAspectRatio.startsWith("xMid")) &&
		(!verticalPadding ||
			null === svg.preserveAspectRatio ||
			svg.preserveAspectRatio.includes("YMid"));
	const alignItems =
		verticalSingleTileAlign ?? mapPositionAxisToFlex(position.y, "y", "center");
	const positionalJustify =
		horizontalSingleTileAlign ??
		mapPositionAxisToFlex(position.x, "x", "flex-start");
	const horizontalPlan = resolveHorizontalTilePlan({
		repeatX,
		containerWidth,
		getMobileContentWidth,
		tile,
		spacedColumnCount,
		singleTileOnX,
		exactSingleColumn,
		canProjectRoundMultiTile,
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
