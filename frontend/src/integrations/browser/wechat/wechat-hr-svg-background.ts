import {
	backgroundImagePosition,
	backgroundPositionAxis,
} from "./wechat-background-images";
import { WECHAT_STRUCTURE_REPLACEMENTS } from "./wechat-clone-metadata";
import {
	formatCssDeclaration,
	splitCssDeclarations,
	splitCssList,
} from "./wechat-css-list";
import type { WechatDimensionSemanticsContext } from "./wechat-dimension-semantics";
import {
	formatSvgCoordinate,
	formatSvgNumber,
	parseSafeStaticHrSvg,
	SVG_NAMESPACE,
	type SafeStaticHrSvg,
	type SafeStaticHrSvgNode,
} from "./wechat-hr-svg-sanitize";
import { finitePixelValue } from "./wechat-style-policy-content-box";

export {
	extractSingleSvgDataUrlMarkup,
	isSafeStaticSvgColor,
	MAX_HR_SVG_COORDINATE,
	MAX_HR_SVG_DATA_URL_LENGTH,
	MAX_HR_SVG_DEPTH,
	MAX_HR_SVG_ELEMENTS,
	MAX_HR_SVG_MARKUP_LENGTH,
	MAX_HR_SVG_POINTS,
	parseSafeStaticHrSvg,
	type SafeStaticHrSvg,
	type SafeStaticHrSvgNode,
} from "./wechat-hr-svg-sanitize";

const XHTML_NAMESPACE = "http://www.w3.org/1999/xhtml";

export const MAX_HR_SVG_TILES = 32;

const MOBILE_ARTICLE_WIDTH_PX = 288;
const DESKTOP_FALLBACK_WIDTH_PX = 655;
const TILE_DIMENSION_EPSILON_PX = 1e-9;

const STRIPPED_HR_DECLARATION_PROPERTIES: ReadonlySet<string> = new Set([
	"background",
	"background-image",
	"background-position",
	"background-repeat",
	"background-size",
	"display",
	"flex-direction",
	"direction",
	"flex-wrap",
	"flex-flow",
	"justify-content",
	"align-items",
	"overflow",
	"overflow-x",
	"overflow-y",
	"box-sizing",
]);

const HR_FRESHNESS_STYLE_PROPERTIES = [
	"background",
	"background-image",
	"background-origin",
	"background-clip",
	"background-repeat",
	"background-size",
	"background-position",
	"box-sizing",
	"padding-top",
	"padding-right",
	"padding-bottom",
	"padding-left",
	"border-top-width",
	"border-top-style",
	"border-right-width",
	"border-right-style",
	"border-bottom-width",
	"border-bottom-style",
	"border-left-width",
	"border-left-style",
	"display",
	"visibility",
	"content-visibility",
	"opacity",
	"width",
	"min-width",
	"max-width",
	"height",
	"min-height",
	"max-height",
] as const;

export type WechatHrSvgBackgroundCapture = Readonly<{
	source: Element;
	svg: SafeStaticHrSvg;
	tileCount: number;
	graphicWidth: number;
	graphicHeight: number;
	alignItems: "flex-start" | "center" | "flex-end";
	justifyContent:
		| "flex-start"
		| "center"
		| "flex-end"
		| "space-between"
		| "space-around";
	continuousTile: boolean;
}>;

type BackgroundRepeatAxis = "repeat" | "no-repeat" | "space" | "round";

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

function parseBackgroundRepeat(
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

type BackgroundBox = "border-box" | "padding-box" | "content-box";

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

function resolveHrVerticalBoxes(
	computed: CSSStyleDeclaration,
	rectHeight: number | null,
): Readonly<{
	contentHeight: number;
	positioningHeight: number;
	paintingHeight: number;
}> | null {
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
	const boxSizing = rawBoxSizing || "content-box";

	const origin = parseBackgroundBox(
		computed,
		"background-origin",
		"padding-box",
	);
	const clip = parseBackgroundBox(computed, "background-clip", "border-box");
	if (!origin || !clip) return null;

	const paddingTop = parseOptionalNonNegativePx(
		computed.getPropertyValue("padding-top"),
	);
	const paddingBottom = parseOptionalNonNegativePx(
		computed.getPropertyValue("padding-bottom"),
	);
	const borderTop = parseOptionalBorderWidthPx(computed, "top");
	const borderBottom = parseOptionalBorderWidthPx(computed, "bottom");
	if (
		null === paddingTop ||
		null === paddingBottom ||
		null === borderTop ||
		null === borderBottom
	) {
		return null;
	}

	const verticalPadding = paddingTop + paddingBottom;
	const verticalBorder = borderTop + borderBottom;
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
	let paddingBoxHeight: number;
	let borderBoxHeight: number;

	if (null !== computedHeightPx && computedHeightPx >= 0) {
		if ("border-box" === boxSizing) {
			borderBoxHeight = computedHeightPx;
			paddingBoxHeight = Math.max(0, borderBoxHeight - verticalBorder);
			contentHeight = Math.max(0, paddingBoxHeight - verticalPadding);
		} else {
			contentHeight = computedHeightPx;
			paddingBoxHeight = contentHeight + verticalPadding;
			borderBoxHeight = paddingBoxHeight + verticalBorder;
		}
	} else if (null !== rectHeight && rectHeight > 0) {
		borderBoxHeight = rectHeight;
		paddingBoxHeight = Math.max(0, borderBoxHeight - verticalBorder);
		contentHeight = Math.max(0, paddingBoxHeight - verticalPadding);
	} else {
		return null;
	}

	const selectBoxHeight = (box: BackgroundBox): number => {
		if ("content-box" === box) return contentHeight;
		if ("padding-box" === box) return paddingBoxHeight;
		return borderBoxHeight;
	};

	const positioningHeight = selectBoxHeight(origin);
	const paintingHeight = selectBoxHeight(clip);
	if (
		!Number.isFinite(positioningHeight) ||
		!Number.isFinite(paintingHeight) ||
		positioningHeight <= 0 ||
		paintingHeight <= 0
	) {
		return null;
	}

	return { contentHeight, positioningHeight, paintingHeight };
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

function hasGuaranteedCoverBox(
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

function resolveTileGeometry(
	computed: CSSStyleDeclaration,
	svg: SafeStaticHrSvg,
	containerWidth: number,
	containerHeight: number,
	repeatX: BackgroundRepeatAxis,
	guaranteedCoverBox: boolean,
): Readonly<{
	slotWidth: number;
	slotHeight: number;
	graphicWidth: number;
	graphicHeight: number;
	usesIntrinsicFit: boolean;
}> | null {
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
	fallback: "flex-start" | "center" | "flex-end",
): "flex-start" | "center" | "flex-end" {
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

function findMatchingUrlEnd(value: string): number {
	let quote = "";
	for (let index = 4; index < value.length; index += 1) {
		const ch = value[index];
		if ("\\" === ch && quote) {
			index += 1;
			continue;
		}
		if (quote) {
			if (ch === quote) quote = "";
			continue;
		}
		if ('"' === ch || "'" === ch) {
			quote = ch;
			continue;
		}
		if (")" === ch) return index;
	}
	return -1;
}

function readHrBackgroundImageValue(computed: CSSStyleDeclaration): string {
	const backgroundImage = computed.getPropertyValue("background-image").trim();
	if (backgroundImage && "none" !== backgroundImage.toLowerCase()) {
		return backgroundImage;
	}
	const background = computed.getPropertyValue("background").trim();
	if (
		background &&
		/data:image\/svg\+xml/iu.test(background) &&
		1 === splitCssList(background).length &&
		!/gradient\s*\(/iu.test(background)
	) {
		const urlStart = background.toLowerCase().indexOf("url(");
		if (urlStart >= 0) {
			const tail = background.slice(urlStart);
			const endParen = findMatchingUrlEnd(tail);
			if (endParen > 0) return tail.slice(0, endParen + 1);
		}
	}
	return "";
}

export function captureWechatHrSvgBackground(
	source: Element,
	computed: CSSStyleDeclaration,
	dimensionSemantics: WechatDimensionSemanticsContext | null,
	previewRoot: HTMLElement,
): WechatHrSvgBackgroundCapture | null {
	if ("HR" !== source.tagName || XHTML_NAMESPACE !== source.namespaceURI) {
		return null;
	}
	const display = computed.getPropertyValue("display").trim().toLowerCase();
	const visibility = computed
		.getPropertyValue("visibility")
		.trim()
		.toLowerCase();
	const contentVisibility = computed
		.getPropertyValue("content-visibility")
		.trim()
		.toLowerCase();
	const opacity = Number.parseFloat(computed.getPropertyValue("opacity"));
	if (
		"none" === display ||
		"hidden" === visibility ||
		"collapse" === visibility ||
		"hidden" === contentVisibility ||
		(Number.isFinite(opacity) && opacity <= 0)
	) {
		return null;
	}

	const rawBgImage = readHrBackgroundImageValue(computed);
	if (!rawBgImage || !/data:image\/svg\+xml/iu.test(rawBgImage)) {
		return null;
	}

	const svg = parseSafeStaticHrSvg(rawBgImage, source.ownerDocument);
	if (!svg) return null;

	const rect = source.getBoundingClientRect?.();
	const semanticComputed = dimensionSemantics?.getComputedStyle(source) ?? null;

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
	const computedWidthPx = finitePixelValue(computed.getPropertyValue("width"));
	const previewRectWidth = previewRoot.getBoundingClientRect?.().width;
	const previewBaseWidth =
		Number.isFinite(previewRectWidth) && previewRectWidth > 0
			? previewRectWidth
			: DESKTOP_FALLBACK_WIDTH_PX;

	const containerWidth =
		rect && Number.isFinite(rect.width) && rect.width > 0
			? rect.width
			: null !== computedWidthPx && computedWidthPx > 0
				? computedWidthPx
				: null !== widthPercent
					? (previewBaseWidth * widthPercent) / 100
					: previewBaseWidth;

	const rectHeight =
		rect && Number.isFinite(rect.height) && rect.height > 0
			? rect.height
			: null;
	const verticalBoxes = resolveHrVerticalBoxes(computed, rectHeight);
	if (!verticalBoxes) return null;
	const containerHeight = verticalBoxes.positioningHeight;
	if (
		verticalBoxes.positioningHeight >
		verticalBoxes.contentHeight + TILE_DIMENSION_EPSILON_PX
	) {
		return null;
	}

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
	const x = backgroundPositionAxis(position.x, "x");
	const y = backgroundPositionAxis(position.y, "y");
	const flexAlignments = ["start", "center", "end"];
	const slotGap = Math.max(0, tile.slotWidth - tile.graphicWidth);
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
	const exactSingleColumn =
		tile.slotWidth - containerWidth <= TILE_DIMENSION_EPSILON_PX &&
		(!horizontalPadding || intrinsicLetterbox) &&
		!position.xOffset &&
		flexAlignments.includes(x);
	if (singleSpacedColumn && !exactSingleColumn) return null;
	// With space, fewer than two fitting tiles use a single positioned image.
	// Only admit it if there is no viewport padding or the projection preserves it.
	const verticalRepeatHeight = Math.max(
		containerHeight,
		verticalBoxes.paintingHeight,
	);
	const fullHeightTile =
		Math.abs(tile.slotHeight - containerHeight) <= TILE_DIMENSION_EPSILON_PX &&
		verticalRepeatHeight - tile.slotHeight <= TILE_DIMENSION_EPSILON_PX;
	if ("space" === repeatY && !fullHeightTile) {
		if (
			verticalRepeatHeight + TILE_DIMENSION_EPSILON_PX >= 2 * tile.slotHeight ||
			("no-repeat" !== repeatX && !singleSpacedColumn) ||
			tile.slotHeight > containerHeight ||
			!exactSingleColumn ||
			(verticalPadding && !intrinsicLetterbox) ||
			position.yOffset ||
			!flexAlignments.includes(y)
		) {
			return null;
		}
	}
	// Repeating a full-height tile at a percentage position adds no other rows.
	// Offset or shorter tiles, and vertical round sizing, need a different projection.
	if (
		"repeat" === repeatY ||
		"round" === repeatY ||
		("space" === repeatY && fullHeightTile)
	) {
		if (
			"round" === repeatY ||
			!fullHeightTile ||
			position.yOffset ||
			(!["start", "center", "end"].includes(y) &&
				!/^[-+]?(?:\d+(?:\.\d+)?|\.\d+)%$/u.test(y) &&
				0 !== finitePixelValue(y))
		) {
			return null;
		}
	}

	const estimatedMobileWidth =
		null !== widthPercent
			? (MOBILE_ARTICLE_WIDTH_PX * widthPercent) / 100
			: null !== semanticWidthPx && semanticWidthPx > 0
				? Math.min(MOBILE_ARTICLE_WIDTH_PX, semanticWidthPx)
				: MOBILE_ARTICLE_WIDTH_PX;

	const isSpacedTile = slotGap > tile.graphicWidth * 0.05;

	const alignItems = mapPositionAxisToFlex(position.y, "y", "center");
	const positionalJustify = mapPositionAxisToFlex(
		position.x,
		"x",
		"flex-start",
	);
	const intrinsicRepeatOnX =
		intrinsicLetterbox && "no-repeat" !== repeatX && !singleSpacedColumn;
	if (
		intrinsicRepeatOnX &&
		(Math.abs(tile.slotWidth - containerWidth) > TILE_DIMENSION_EPSILON_PX ||
			position.xOffset ||
			!flexAlignments.includes(x))
	) {
		return null;
	}
	const singleTileOnX =
		"no-repeat" === repeatX || singleSpacedColumn || intrinsicRepeatOnX;

	let tileCount: number;
	let justifyContent: WechatHrSvgBackgroundCapture["justifyContent"];
	let continuousTile = false;

	if (singleTileOnX) {
		tileCount = 1;
		justifyContent = positionalJustify;
	} else if ("space" === repeatX) {
		const minTileStep =
			tile.graphicWidth + Math.min(4, tile.graphicWidth * 0.125);
		const mobileMax = Math.max(
			1,
			Math.floor(estimatedMobileWidth / Math.max(1, minTileStep)),
		);
		tileCount = Math.min(MAX_HR_SVG_TILES, spacedColumnCount, mobileMax);
		justifyContent = tileCount > 1 ? "space-between" : "center";
	} else if (isSpacedTile || "round" === repeatX) {
		const rawCount =
			"round" === repeatX
				? Math.round(containerWidth / tile.slotWidth)
				: Math.floor(containerWidth / tile.slotWidth);
		const desired = Math.max(1, rawCount);
		const minTileStep =
			tile.graphicWidth + Math.min(4, tile.graphicWidth * 0.125);
		const mobileMax = Math.max(
			1,
			Math.floor(estimatedMobileWidth / Math.max(1, minTileStep)),
		);
		tileCount = Math.min(MAX_HR_SVG_TILES, desired, mobileMax);
		justifyContent = "space-around";
	} else {
		tileCount = Math.min(
			MAX_HR_SVG_TILES,
			Math.max(1, Math.ceil(containerWidth / tile.slotWidth)),
		);
		justifyContent = positionalJustify;
		continuousTile = true;
	}

	// Keep the letterbox so the SVG owns alignment and clips at the original
	// viewport edge, not at the viewBox edge (which can cut off strokes).
	return Object.freeze({
		source,
		svg,
		tileCount,
		graphicWidth: intrinsicLetterbox ? tile.slotWidth : tile.graphicWidth,
		graphicHeight: intrinsicLetterbox ? tile.slotHeight : tile.graphicHeight,
		alignItems,
		justifyContent,
		continuousTile,
	});
}

function buildSafeSvgTileElement(
	document: Document,
	capture: WechatHrSvgBackgroundCapture,
): SVGSVGElement {
	const svgEl = document.createElementNS(SVG_NAMESPACE, "svg");
	svgEl.setAttribute("xmlns", SVG_NAMESPACE);
	svgEl.setAttribute(
		"viewBox",
		capture.svg.viewBox.map(formatSvgCoordinate).join(" "),
	);
	if (capture.svg.preserveAspectRatio) {
		svgEl.setAttribute("preserveAspectRatio", capture.svg.preserveAspectRatio);
	}
	const widthStr = formatSvgNumber(capture.graphicWidth);
	const heightStr = formatSvgNumber(capture.graphicHeight);
	svgEl.setAttribute("width", widthStr);
	svgEl.setAttribute("height", heightStr);
	svgEl.setAttribute("aria-hidden", "true");
	for (const [name, value] of capture.svg.rootAttributes) {
		svgEl.setAttribute(name, value);
	}
	svgEl.setAttribute(
		"style",
		[
			"display:block",
			`width:${widthStr}px`,
			`height:${heightStr}px`,
			"max-width:100%",
			capture.continuousTile ? "flex:0 0 auto" : "flex:0 1 auto",
		].join(";"),
	);

	const appendNode = (parent: Element, node: SafeStaticHrSvgNode): void => {
		const el = document.createElementNS(SVG_NAMESPACE, node.tag);
		for (const [name, value] of node.attributes) {
			el.setAttribute(name, value);
		}
		for (const child of node.children) {
			appendNode(el, child);
		}
		parent.appendChild(el);
	};

	for (const child of capture.svg.children) {
		appendNode(svgEl, child);
	}
	return svgEl;
}

function buildProjectedSectionStyle(
	hrClone: Element,
	capture: WechatHrSvgBackgroundCapture,
): string {
	const existingStyle = hrClone.getAttribute("style") ?? "";
	const retained: string[] = [];
	let hasExplicitMaxWidth = false;

	for (const declaration of splitCssDeclarations(existingStyle)) {
		if (STRIPPED_HR_DECLARATION_PROPERTIES.has(declaration.property)) {
			continue;
		}
		if ("max-width" === declaration.property) {
			if ("none" === declaration.value.trim().toLowerCase()) {
				continue;
			}
			hasExplicitMaxWidth = true;
		}
		retained.push(formatCssDeclaration(declaration));
	}

	if (!hasExplicitMaxWidth) {
		retained.push("max-width:100%");
	}
	retained.push(
		"display:flex",
		"flex-direction:row",
		"direction:ltr",
		"flex-wrap:nowrap",
		`align-items:${capture.alignItems}`,
		`justify-content:${capture.justifyContent}`,
		"overflow:hidden",
		"box-sizing:border-box",
	);
	return retained.join(";");
}

export function applyWechatHrSvgBackgroundProjections(
	finalizedRoot: HTMLElement,
	captures: readonly WechatHrSvgBackgroundCapture[],
	cloneIdentity: ReadonlyMap<Element, Element>,
): void {
	if (!captures.length) return;
	const document = finalizedRoot.ownerDocument;
	for (const capture of captures) {
		const hrClone = cloneIdentity.get(capture.source);
		if (
			!hrClone ||
			!finalizedRoot.contains(hrClone) ||
			"HR" !== hrClone.tagName ||
			hrClone.childNodes.length > 0
		) {
			continue;
		}
		const section = document.createElement("section");
		for (const attribute of Array.from(hrClone.attributes)) {
			if ("style" === attribute.name.toLowerCase()) continue;
			section.setAttribute(attribute.name, attribute.value);
		}
		section.setAttribute(
			"style",
			buildProjectedSectionStyle(hrClone, capture),
		);
		for (let index = 0; index < capture.tileCount; index += 1) {
			section.appendChild(buildSafeSvgTileElement(document, capture));
		}
		WECHAT_STRUCTURE_REPLACEMENTS.set(hrClone, section);
		hrClone.replaceWith(section);
	}
}

export function hrSvgBackgroundFreshnessSignature(
	element: Element,
	computed: CSSStyleDeclaration,
	dimensionSemantics: WechatDimensionSemanticsContext | null,
): string {
	if ("HR" !== element.tagName || XHTML_NAMESPACE !== element.namespaceURI) {
		return "";
	}
	const rawBgImage = readHrBackgroundImageValue(computed);
	if (!rawBgImage || !/data:image\/svg\+xml/iu.test(rawBgImage)) {
		return "";
	}
	const semantic = dimensionSemantics?.getComputedStyle(element) ?? null;
	const computedSignature = HR_FRESHNESS_STYLE_PROPERTIES.map(
		(property) => `${property}=${computed.getPropertyValue(property)}`,
	).join(";");
	const semanticWidth = semantic?.getPropertyValue("width") ?? "";
	const semanticMinWidth = semantic?.getPropertyValue("min-width") ?? "";
	const semanticMaxWidth = semantic?.getPropertyValue("max-width") ?? "";
	const semanticHeight = semantic?.getPropertyValue("height") ?? "";
	const semanticMinHeight = semantic?.getPropertyValue("min-height") ?? "";
	const semanticMaxHeight = semantic?.getPropertyValue("max-height") ?? "";
	return `hr-svg-bg:${computedSignature}|raw-w=${semanticWidth}|raw-minw=${semanticMinWidth}|raw-mw=${semanticMaxWidth}|raw-h=${semanticHeight}|raw-minh=${semanticMinHeight}|raw-mh=${semanticMaxHeight}`;
}
