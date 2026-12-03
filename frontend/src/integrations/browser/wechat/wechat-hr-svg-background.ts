import { WECHAT_STRUCTURE_REPLACEMENTS } from "./wechat-clone-metadata";
import {
	formatCssDeclaration,
	splitCssDeclarations,
	splitCssList,
} from "./wechat-css-list";
import type { WechatDimensionSemanticsContext } from "./wechat-dimension-semantics";
import {
	hrContainingBlockFreshnessSignature,
	resolveHrMobileContainingBlockWidth,
} from "./wechat-hr-svg-box-model";
import {
	type HrFlexAlign,
	type HrFlexJustify,
	planWechatHrSvgLayout,
} from "./wechat-hr-svg-layout";
import {
	formatSvgCoordinate,
	formatSvgNumber,
	parseSafeStaticHrSvg,
	SVG_NAMESPACE,
	type SafeStaticHrSvg,
	type SafeStaticHrSvgNode,
} from "./wechat-hr-svg-sanitize";

export { MAX_HR_SVG_TILES } from "./wechat-hr-svg-layout";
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
	"position",
	"float",
	"writing-mode",
	"visibility",
	"content-visibility",
	"opacity",
	"width",
	"min-width",
	"max-width",
	"margin-left",
	"margin-right",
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
	alignItems: HrFlexAlign;
	justifyContent: HrFlexJustify;
	continuousTile: boolean;
}>;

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
	getComputedStyle?: (element: Element) => CSSStyleDeclaration | null,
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
	const writingMode = computed
		.getPropertyValue("writing-mode")
		.trim()
		.toLowerCase();
	const opacity = Number.parseFloat(computed.getPropertyValue("opacity"));
	if (
		"none" === display ||
		"hidden" === visibility ||
		"collapse" === visibility ||
		"hidden" === contentVisibility ||
		(writingMode && "horizontal-tb" !== writingMode) ||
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
	const previewRect = previewRoot.getBoundingClientRect?.();
	const semanticComputed = dimensionSemantics?.getComputedStyle(source) ?? null;

	const resolveElementStyle: (element: Element) => CSSStyleDeclaration | null =
		getComputedStyle ??
		((element: Element) =>
			element.ownerDocument.defaultView?.getComputedStyle(element) ?? null);
	const layout = planWechatHrSvgLayout({
		computed,
		semanticComputed,
		svg,
		hrRectWidth:
			rect && Number.isFinite(rect.width) && rect.width > 0 ? rect.width : null,
		hrRectHeight:
			rect && Number.isFinite(rect.height) && rect.height > 0
				? rect.height
				: null,
		previewRectWidth:
			previewRect && Number.isFinite(previewRect.width) && previewRect.width > 0
				? previewRect.width
				: null,
		resolveMobileContainingBlockWidth: () =>
			resolveHrMobileContainingBlockWidth(
				source,
				previewRoot,
				resolveElementStyle,
				dimensionSemantics,
			),
	});
	if (!layout) return null;

	return Object.freeze({
		source,
		svg,
		tileCount: layout.tileCount,
		graphicWidth: layout.graphicWidth,
		graphicHeight: layout.graphicHeight,
		alignItems: layout.alignItems,
		justifyContent: layout.justifyContent,
		continuousTile: layout.continuousTile,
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
	let effectiveBoxSizingValue = "";
	let effectiveBoxSizingImportant = false;
	let effectiveBoxSizingDeclaration = "";

	for (const declaration of splitCssDeclarations(existingStyle)) {
		if ("box-sizing" === declaration.property) {
			if (effectiveBoxSizingImportant && !declaration.important) {
				continue;
			}
			effectiveBoxSizingValue = declaration.value.trim().toLowerCase();
			effectiveBoxSizingImportant = declaration.important;
			effectiveBoxSizingDeclaration = formatCssDeclaration(declaration);
			continue;
		}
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
	// Preserve an explicitly retained `content-box` declaration (e.g. from the
	// percentage-width + padding content-box tuple) so `height` is not reinterpreted
	// as a `border-box` total height and collapsed by vertical padding.
	const boxSizingDeclaration =
		"content-box" === effectiveBoxSizingValue
			? effectiveBoxSizingDeclaration
			: "box-sizing:border-box";
	retained.push(
		"display:flex",
		"flex-direction:row",
		"direction:ltr",
		"flex-wrap:nowrap",
		`align-items:${capture.alignItems}`,
		`justify-content:${capture.justifyContent}`,
		"overflow:hidden",
		boxSizingDeclaration,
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
	previewRoot?: HTMLElement | null,
	getComputedStyle?: (element: Element) => CSSStyleDeclaration | null,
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
	const semanticMarginLeft = semantic?.getPropertyValue("margin-left") ?? "";
	const semanticMarginRight = semantic?.getPropertyValue("margin-right") ?? "";
	const semanticHeight = semantic?.getPropertyValue("height") ?? "";
	const semanticMinHeight = semantic?.getPropertyValue("min-height") ?? "";
	const semanticMaxHeight = semantic?.getPropertyValue("max-height") ?? "";
	const resolveElementStyle: (element: Element) => CSSStyleDeclaration | null =
		getComputedStyle ??
		((node: Element) =>
			node.ownerDocument.defaultView?.getComputedStyle(node) ?? null);
	const containingBlockSignature = hrContainingBlockFreshnessSignature(
		element,
		previewRoot ?? null,
		resolveElementStyle,
		dimensionSemantics,
	);
	return `hr-svg-bg:${computedSignature}|raw-w=${semanticWidth}|raw-minw=${semanticMinWidth}|raw-mw=${semanticMaxWidth}|raw-ml=${semanticMarginLeft}|raw-mr=${semanticMarginRight}|raw-h=${semanticHeight}|raw-minh=${semanticMinHeight}|raw-mh=${semanticMaxHeight}|${containingBlockSignature}`;
}
