import {
	type BrowserWechatClipboardRuntime,
	createSliceComputedStyleCache,
	type SerializationYield,
	throwIfBackgroundPreparationAborted,
} from "./wechat-clipboard-runtime";
import {
	createWechatTreePredicateCache,
	hasVisualRasterizationAncestor,
	isSvgElement,
	mathCloneRole,
	mathOuterAllocationDecision,
	visualRasterizationKind,
	type WechatTreePredicateCache,
} from "./wechat-clone-metadata";
import {
	createSliceDimensionSemanticsCache,
	type WechatDimensionSemanticsContext,
} from "./wechat-dimension-semantics";
import { headingAfterPseudoFlowFreshnessSignature } from "./wechat-heading-pseudo-flow";
import { hrSvgBackgroundFreshnessSignature } from "./wechat-hr-svg-background";
import {
	listMarkerSignature,
	tableHeaderPaintFreshnessSignature,
	tableScrollOwnerFreshnessSignature,
} from "./wechat-list-table-layout";
import {
	captureWechatInlinePseudoPaintInput,
	type WechatInlinePseudoPaintCssCapabilities,
} from "./wechat-inline-pseudo-paint";
import { mermaidAdmissionSignature } from "./wechat-mermaid-geometry";
import { nativeListMarkerPaintSignature } from "./wechat-native-list-marker-paint";
import { WechatPngConversionError } from "./wechat-png-conversion-policy";
import { pseudoContent } from "./wechat-pseudo-content";
import { inlineTextMarkerFreshnessSignature } from "./wechat-pseudo-elements";
import { quotePseudoFlowFreshnessSignature } from "./wechat-quote-pseudo-flow";
import { nestedOrdinaryListProjectionSignature } from "./wechat-nested-list-projection";
import {
	COPY_STYLE_PROPERTIES,
	ORDINARY_DIMENSION_PROPERTIES,
	PREPARED_PSEUDO_ELEMENTS,
	rootExportComputedStyle,
	SEMANTIC_MARGIN_PROPERTY_SET,
	semanticMarginSignature,
	semanticMarginSource,
	semanticMarginValueForEligibleStyle,
	semanticPaddingSignature,
	semanticPseudoPercentageDimension,
	semanticTransformOriginSignature,
	signatureStyleProperties,
	supportsSpecialLayout,
} from "./wechat-style-policy";
import {
	type AuthorPseudoWidthRulesScan,
	scanAuthorPseudoWidthRules,
} from "./wechat-table-native-grid";
import { wechatTableNativeGridAuxiliarySignature } from "./wechat-table-native-grid-integration";
import { taskListCheckboxFreshnessSignature } from "./wechat-task-geometry";
import { isTaskSvgPseudoContent } from "./wechat-task-paint";
import {
	hasSpecialLayoutAncestor,
	isNonRenderedSvgRectElement,
	SVG_NAMESPACE,
} from "./wechat-tree-predicates";

const XHTML_NAMESPACE = "http://www.w3.org/1999/xhtml" as const;
const SVG_EMPTY_PSEUDO_SIGNATURE =
	"::before:content=none|::after:content=none" as const;
const HEADING_TAGS = new Set(["H1", "H2", "H3", "H4"]);
const TABLE_HEADER_PAINT_TAGS = new Set(["TABLE", "THEAD", "TR", "TH"]);
const ORDINARY_BOX_DIMENSION_PROPERTIES: readonly string[] = [
	"box-sizing",
	...ORDINARY_DIMENSION_PROPERTIES,
];

const SVG_MARKER_DECISION_PROPERTIES = [
	"display",
	"visibility",
	"overflow",
	"color",
	"fill",
	"fill-opacity",
	"fill-rule",
	"opacity",
	"stroke",
	"stroke-dasharray",
	"stroke-dashoffset",
	"stroke-linecap",
	"stroke-linejoin",
	"stroke-miterlimit",
	"stroke-opacity",
	"stroke-width",
	"shape-rendering",
	"paint-order",
	"marker-start",
	"marker-mid",
	"marker-end",
	"transform",
	"transform-origin",
	"transform-box",
	"clip-path",
	"mask",
	"filter",
	"mix-blend-mode",
	"vector-effect",
] as const;

const SVG_MARKER_DECISION_INDEX_BY_PROPERTY: ReadonlyMap<string, number> =
	new Map(
		SVG_MARKER_DECISION_PROPERTIES.map((property, index) => [property, index]),
	);

export function normalizeSignatureStyleValue(
	property: string,
	raw: string,
): string {
	if ("text-indent" === property) {
		const trimmed = raw.trim().toLowerCase();
		if (/^-?0(?:\.0+)?(?:px)?$/u.test(trimmed)) {
			return "0px";
		}
	}
	return raw;
}

function preparedPseudoStyleAndMarginSignature(
	element: Element,
	pseudoElement: (typeof PREPARED_PSEUDO_ELEMENTS)[number],
	runtime: BrowserWechatClipboardRuntime,
	root: boolean,
	dimensionSemantics: WechatDimensionSemanticsContext | null,
	projectRoot: boolean,
	predicates?: WechatTreePredicateCache,
): Readonly<{ childMargin: string; rawContent: string; style: string }> {
	// SVG-namespace elements cannot generate CSS ::before / ::after boxes.
	// HTML elements inside <foreignObject> have the XHTML namespace and keep
	// full pseudo-element inspection.
	if (SVG_NAMESPACE === element.namespaceURI) {
		return {
			childMargin: "",
			rawContent: "none",
			style: `${pseudoElement}:content=none`,
		};
	}
	const computed = runtime.getComputedStyle(element, pseudoElement);
	const exported = projectRoot
		? rootExportComputedStyle(
				element,
				computed,
				dimensionSemantics,
				pseudoElement,
			)
		: computed;
	const rawContent = exported.getPropertyValue("content");
	const emittedContent = pseudoContent(rawContent);
	const isTaskSvg =
		null === emittedContent && isTaskSvgPseudoContent(element, rawContent);
	if (null === emittedContent && !isTaskSvg) {
		return {
			childMargin: "",
			rawContent,
			style: `${pseudoElement}:content=${rawContent}`,
		};
	}
	const marginEligible =
		null !== dimensionSemantics &&
		semanticMarginSource(element, computed, pseudoElement, predicates);
	const semanticComputed =
		marginEligible && dimensionSemantics
			? projectRoot
				? exported
				: dimensionSemantics.getComputedStyle(element, pseudoElement)
			: null;
	const pseudoProps = signatureStyleProperties(element, root, true, predicates);
	let pseudoBody = "";
	for (const property of pseudoProps) {
		const rawValue =
			(marginEligible && SEMANTIC_MARGIN_PROPERTY_SET.has(property)
				? semanticMarginValueForEligibleStyle(property, semanticComputed)
				: null) ?? exported.getPropertyValue(property);
		const value =
			"text-indent" === property
				? normalizeSignatureStyleValue(property, rawValue)
				: rawValue;
		pseudoBody += pseudoBody ? `;${property}=${value}` : `${property}=${value}`;
	}
	const signature = `${pseudoElement}:${pseudoBody}`;
	const semanticPseudoWidth =
		!root && marginEligible
			? semanticPseudoPercentageDimension("width", semanticComputed)
			: null;
	const semanticPseudoHeight =
		!root && marginEligible
			? semanticPseudoPercentageDimension("height", semanticComputed)
			: null;
	const semanticPseudoDimensions = `${semanticPseudoWidth ? `;semantic-width=${semanticPseudoWidth}` : ""}${semanticPseudoHeight ? `;semantic-height=${semanticPseudoHeight}` : ""}`;
	const generatedHeadingVisibility =
		!root && HEADING_TAGS.has(element.tagName)
			? `;visibility=${exported.getPropertyValue("visibility")}`
			: "";
	let childMargin = "";
	if (!root && dimensionSemantics && null !== emittedContent && marginEligible) {
		const marginSignature = semanticMarginSignature(
			element,
			computed,
			dimensionSemantics,
			pseudoElement,
			semanticComputed,
			predicates,
		);
		childMargin = marginSignature ? `${pseudoElement}:${marginSignature}` : "";
	}
	return {
		childMargin,
		rawContent,
		style: `${signature}${semanticPseudoDimensions}${generatedHeadingVisibility}`,
	};
}

export function preparedPseudoStyleSignature(
	element: Element,
	pseudoElement: (typeof PREPARED_PSEUDO_ELEMENTS)[number],
	runtime: BrowserWechatClipboardRuntime,
	root = false,
	dimensionSemantics: WechatDimensionSemanticsContext | null = null,
	projectRoot = false,
	predicates?: WechatTreePredicateCache,
): string {
	return preparedPseudoStyleAndMarginSignature(
		element,
		pseudoElement,
		runtime,
		root,
		dimensionSemantics,
		projectRoot,
		predicates,
	).style;
}

export function preparedChildPseudoMarginSignature(
	element: Element,
	runtime: BrowserWechatClipboardRuntime,
	dimensionSemantics: WechatDimensionSemanticsContext | null,
	predicates?: WechatTreePredicateCache,
): string {
	if (!dimensionSemantics || SVG_NAMESPACE === element.namespaceURI) return "";
	return PREPARED_PSEUDO_ELEMENTS.map((pseudoElement) => {
		const computed = runtime.getComputedStyle(element, pseudoElement);
		const content = computed.getPropertyValue("content");
		if (null === pseudoContent(content)) return "";
		const semantic = dimensionSemantics.getComputedStyle(
			element,
			pseudoElement,
		);
		const signature = semanticMarginSignature(
			element,
			computed,
			dimensionSemantics,
			pseudoElement,
			semantic,
			predicates,
		);
		return signature ? `${pseudoElement}:${signature}` : "";
	}).join("|");
}

export function preparedRootExportStyleSignature(
	element: Element,
	runtime: BrowserWechatClipboardRuntime,
	dimensionSemantics: WechatDimensionSemanticsContext | null,
	predicates?: WechatTreePredicateCache,
): string {
	const computed = rootExportComputedStyle(
		element,
		runtime.getComputedStyle(element),
		dimensionSemantics,
	);
	const marginEligible =
		null !== dimensionSemantics &&
		semanticMarginSource(element, computed, undefined, predicates);
	const semanticComputed = marginEligible ? computed : null;
	const styles = COPY_STYLE_PROPERTIES.map((property) => {
		const rawValue =
			(marginEligible && SEMANTIC_MARGIN_PROPERTY_SET.has(property)
				? semanticMarginValueForEligibleStyle(property, semanticComputed)
				: null) ?? computed.getPropertyValue(property);
		return `${property}=${normalizeSignatureStyleValue(property, rawValue)}`;
	}).join(";");
	const pseudoStyles = PREPARED_PSEUDO_ELEMENTS.map((pseudoElement) =>
		preparedPseudoStyleSignature(
			element,
			pseudoElement,
			runtime,
			true,
			dimensionSemantics,
			true,
			predicates,
		),
	).join("|");
	return `${styles}|${pseudoStyles}`;
}

type MathTypedStyleMap = Readonly<{
	get: (property: string) => unknown;
}>;

const MATH_TYPED_DIMENSION_PROPERTIES = [
	"inline-size",
	"min-inline-size",
	"max-inline-size",
	"width",
	"min-width",
	"max-width",
] as const;

function mathTypedDimensionValue(
	styleMap: MathTypedStyleMap,
	property: string,
): string {
	const candidate = styleMap.get(property);
	if (!candidate || "object" !== typeof candidate || !("value" in candidate))
		return "unknown";
	const value = (candidate as { value?: unknown }).value;
	if ("string" === typeof value) return value.trim().toLowerCase() || "unknown";
	const unit = (candidate as { unit?: unknown }).unit;
	if (
		"number" !== typeof value ||
		!Number.isFinite(value) ||
		"string" !== typeof unit
	)
		return "unknown";
	if ("number" === unit) return String(value);
	if ("percent" === unit) return `${value}%`;
	return `${value}${unit}`.toLowerCase();
}

function mathShellDimensionSignature(
	element: Element,
	computed: CSSStyleDeclaration,
): string {
	if (
		!element.matches(
			".katex, .katex-html, .katex-display, .easymde-math-block, .easymde-math-inline",
		)
	)
		return "";
	const factory = (
		element as Element & { computedStyleMap?: () => MathTypedStyleMap }
	).computedStyleMap;
	const typed =
		"function" === typeof factory
			? (() => {
					const styleMap = factory.call(element);
					return MATH_TYPED_DIMENSION_PROPERTIES.map(
						(property) =>
							`${property}=${mathTypedDimensionValue(styleMap, property)}`,
					).join(";");
				})()
			: "typed-om=unavailable";
	const used = [
		"box-sizing",
		...ORDINARY_DIMENSION_PROPERTIES,
		...MATH_TYPED_DIMENSION_PROPERTIES,
	]
		.map((property) => `${property}=${computed.getPropertyValue(property)}`)
		.join(";");
	return `math-used=${used};math-typed=${typed}`;
}

export function ordinaryDimensionSemanticsSignature(
	element: Element,
	dimensionSemantics: WechatDimensionSemanticsContext | null,
	predicates?: WechatTreePredicateCache,
): string {
	if (!dimensionSemantics) return "";
	const role = mathCloneRole(element);
	const svg = predicates
		? predicates.isSvgElement(element)
		: isSvgElement(element);
	const special = predicates
		? predicates.supportsSpecialLayout(element)
		: supportsSpecialLayout(element);
	const needsDimensions = !svg && ("katex" === role || (!role && !special));
	const needsOuterAllocation = "html" === role;
	const needsTransformOrigin = !svg && !special;
	const needsMarginOrPadding =
		("svg" === element.localName.toLowerCase() || (!svg && !special)) &&
		!(predicates
			? predicates.hasSpecialLayoutAncestor(element)
			: hasSpecialLayoutAncestor(element));
	if (
		!needsDimensions &&
		!needsOuterAllocation &&
		!needsTransformOrigin &&
		!needsMarginOrPadding
	) {
		return "";
	}
	const computed = dimensionSemantics.getComputedStyle(element);
	if (!computed) return "";
	let dimensions = "";
	if (!svg) {
		if ("katex" === role) {
			dimensions = mathShellDimensionSignature(element, computed);
		} else if (!role && !special) {
			for (const property of ORDINARY_BOX_DIMENSION_PROPERTIES) {
				dimensions += dimensions
					? `;${property}=${computed.getPropertyValue(property)}`
					: `${property}=${computed.getPropertyValue(property)}`;
			}
		}
	}
	const outerAllocation =
		"html" === role
			? `math-outer-allocation=${
					mathOuterAllocationDecision(
						element,
						dimensionSemantics.getSourceComputedStyle(element),
						dimensionSemantics.getSourceComputedStyle,
						dimensionSemantics.getFormattingOwnerDisplay(element),
						dimensionSemantics.rasterizesVisualRoots,
						predicates,
					).signature
				}`
			: "";
	const margins = semanticMarginSignature(
		element,
		computed,
		dimensionSemantics,
		undefined,
		computed,
		predicates,
	);
	const padding = semanticPaddingSignature(
		element,
		computed,
		dimensionSemantics,
		computed,
		predicates,
	);
	// The portable payload transports the raw `transform-origin` semantics, so a
	// source semantic change with identical resolved pixels must still invalidate
	// a prepared payload instead of reusing the previous declaration.
	const transformOrigin = semanticTransformOriginSignature(
		element,
		computed,
		predicates,
	);
	return [dimensions, outerAllocation, margins, padding, transformOrigin]
		.filter(Boolean)
		.join(";");
}
function layoutViewportSignature(layoutPreview: HTMLElement): string {
	const viewport = layoutPreview.ownerDocument.defaultView;
	return viewport
		? `${viewport.innerWidth}x${viewport.innerHeight}@${viewport.devicePixelRatio}`
		: "";
}

function mermaidAdmissionFreshnessSignature(
	element: Element,
	runtime: BrowserWechatClipboardRuntime,
	contentBoxInputsOnly = false,
): string {
	try {
		return mermaidAdmissionSignature(element, runtime, contentBoxInputsOnly);
	} catch (error: unknown) {
		if (error instanceof WechatPngConversionError) throw error;
		throw new WechatPngConversionError("wechat-png-rasterization-failed");
	}
}

function svgMarkerDecisionSignature(
	element: Element,
	computed: CSSStyleDeclaration,
	predicates?: WechatTreePredicateCache,
): string {
	if (!(predicates ? predicates.isSvgElement(element) : isSvgElement(element)))
		return "";
	let signature = "";
	for (const property of SVG_MARKER_DECISION_PROPERTIES) {
		signature += signature
			? `;${property}=${computed.getPropertyValue(property)}`
			: `${property}=${computed.getPropertyValue(property)}`;
	}
	return signature;
}

function inlinePseudoPaintSignature(
	element: Element,
	runtime: BrowserWechatClipboardRuntime,
	computed?: CSSStyleDeclaration,
): string {
	if (XHTML_NAMESPACE !== element.namespaceURI) return "";
	const css: WechatInlinePseudoPaintCssCapabilities = {
		getComputedStyle: (source, pseudoElement) =>
			pseudoElement
				? runtime.getComputedStyle(source, pseudoElement)
				: (computed ?? runtime.getComputedStyle(source)),
		supports: (property, value) => CSS.supports(property, value),
	};
	const raw = captureWechatInlinePseudoPaintInput(element as HTMLElement, css);
	return null === raw ? "" : `${raw.family}:${raw.rawKey}`;
}

function themeHeadingTemplateEdgeVisibilitySignature(
	element: Element,
	runtime: BrowserWechatClipboardRuntime,
	computed?: CSSStyleDeclaration,
): string {
	if (
		"SPAN" !== element.tagName ||
		1 !== element.classList.length ||
		(!element.classList.contains("prefix") &&
			!element.classList.contains("suffix"))
	) {
		return "";
	}
	const parent = element.parentElement;
	if (!parent || !["H1", "H2", "H3", "H4"].includes(parent.tagName)) {
		return "";
	}
	const style = computed ?? runtime.getComputedStyle(element);
	return `heading-edge-visibility=${style.getPropertyValue("visibility")}`;
}

function auxiliaryFidelitySignature(
	element: Element,
	runtime: BrowserWechatClipboardRuntime,
	dimensionSemantics: WechatDimensionSemanticsContext | null,
	conversionActive = false,
	computed?: CSSStyleDeclaration,
	contentBoxInputsOnly = false,
	predicates?: WechatTreePredicateCache,
	beforeRawContent?: string,
	getTableNativeGridRulesScan?: () => AuthorPseudoWidthRulesScan,
	includeContentBoxInput = false,
	precomputedMarkerDecisionEntries?: readonly string[] | null,
): string | { layout: string; contentBoxInput: string } {
	const activeConversion =
		conversionActive || Boolean(dimensionSemantics?.rasterizesVisualRoots);
	if (
		activeConversion &&
		((predicates
			? predicates.visualRasterizationKind(element)
			: visualRasterizationKind(element)) ||
			(predicates
				? predicates.hasVisualRasterizationAncestor(element)
				: hasVisualRasterizationAncestor(element)))
	) {
		return "";
	}
	const tagName = element.tagName;
	const normalizedBeforeContent = beforeRawContent?.trim().toLowerCase();
	const inlinePseudoPaint =
		"none" === normalizedBeforeContent || "normal" === normalizedBeforeContent
			? ""
			: inlinePseudoPaintSignature(element, runtime, computed);
	const markerSignature =
		"OL" === tagName || "UL" === tagName
			? listMarkerSignature(
					element,
					computed ?? runtime.getComputedStyle(element),
					runtime,
				)
			: "LI" === tagName
				? nativeListMarkerPaintSignature(
						element,
						computed ?? runtime.getComputedStyle(element),
						runtime,
					)
				: "";
	const inlineMarkerSignature =
		"LI" === tagName ? inlineTextMarkerFreshnessSignature(element, runtime) : "";
	const quotePseudoSignature =
		"BLOCKQUOTE" === tagName
			? quotePseudoFlowFreshnessSignature(element, runtime, dimensionSemantics)
			: "";
	const headingAfterPseudoSignature = HEADING_TAGS.has(tagName)
		? headingAfterPseudoFlowFreshnessSignature(element, runtime, computed)
		: "";
	const taskCheckboxSignature =
		"INPUT" === tagName
			? taskListCheckboxFreshnessSignature(element, runtime, dimensionSemantics)
			: "";
	const tableHeaderSignature = TABLE_HEADER_PAINT_TAGS.has(tagName)
		? tableHeaderPaintFreshnessSignature(element, runtime)
		: "";
	const tableScrollSignature =
		"TABLE" === tagName
			? tableScrollOwnerFreshnessSignature(element, runtime)
			: "";
	const tableNativeGridSignature =
		"TABLE" === tagName
			? wechatTableNativeGridAuxiliarySignature(
					element,
					runtime,
					computed,
					getTableNativeGridRulesScan,
				)
			: "";
	const hasMermaidClass =
		element.hasAttribute("class") &&
		element.classList.contains("easymde-mermaid");
	const mermaidAdmission =
		!hasMermaidClass || dimensionSemantics?.rasterizesVisualRoots
			? ""
			: mermaidAdmissionFreshnessSignature(
					element,
					runtime,
					contentBoxInputsOnly,
				);
	const svg = predicates
		? predicates.isSvgElement(element)
		: isSvgElement(element);
	const markerDecisions = svg
		? precomputedMarkerDecisionEntries
			? precomputedMarkerDecisionEntries.join(";")
			: svgMarkerDecisionSignature(
					element,
					computed ?? runtime.getComputedStyle(element),
					predicates,
				)
		: "";
	const nestedListProjectionSignature =
		"LI" === tagName && element instanceof HTMLElement
			? nestedOrdinaryListProjectionSignature(
					element,
					runtime,
					dimensionSemantics,
				)
			: "";
	const headingTemplateEdgeVisibility =
		"SPAN" === tagName
			? themeHeadingTemplateEdgeVisibilitySignature(element, runtime, computed)
			: "";
	const hrSvgBackgroundSignature =
		"HR" === tagName
			? hrSvgBackgroundFreshnessSignature(
					element,
					computed ?? runtime.getComputedStyle(element),
					dimensionSemantics,
				)
			: "";
	const result = `${markerSignature}:${inlineMarkerSignature}:${quotePseudoSignature}:${headingAfterPseudoSignature}:${taskCheckboxSignature}:${tableHeaderSignature}:${tableScrollSignature}:${tableNativeGridSignature}:${mermaidAdmission}:${markerDecisions}:${inlinePseudoPaint}:${nestedListProjectionSignature}:${headingTemplateEdgeVisibility}:${hrSvgBackgroundSignature}`;
	if (includeContentBoxInput) {
		const mermaidInputsOnly =
			hasMermaidClass &&
			!contentBoxInputsOnly &&
			!dimensionSemantics?.rasterizesVisualRoots &&
			(mermaidAdmission ||
				element.hasAttribute("data-easymde-mermaid-layout"))
				? mermaidAdmissionFreshnessSignature(element, runtime, true)
				: mermaidAdmission;
		if (mermaidInputsOnly !== mermaidAdmission) {
			return {
				layout: result,
				contentBoxInput: `${markerSignature}:${inlineMarkerSignature}:${quotePseudoSignature}:${headingAfterPseudoSignature}:${taskCheckboxSignature}:${tableHeaderSignature}:${tableScrollSignature}:${tableNativeGridSignature}:${mermaidInputsOnly}:${markerDecisions}:${inlinePseudoPaint}:${nestedListProjectionSignature}:${headingTemplateEdgeVisibility}:${hrSvgBackgroundSignature}`,
			};
		}
	}
	return result;
}

function previewElements(root: HTMLElement): Element[] {
	return [root, ...Array.from(root.querySelectorAll("*"))];
}

function dimensionEntrySignature(
	index: number,
	dimensions: string,
	childPseudoMargin: string,
	rootExportStyle: string,
	auxiliary: string,
): string {
	return `${index}:${dimensions}:${childPseudoMargin}:${rootExportStyle}:${auxiliary}`;
}

export type PreparedSignatureBundle = Readonly<{
	contentBoxInputLayout: string;
	dimension: string;
	dimensionGeometry: string;
	layout: string;
}>;

export type CollectPreparedSignaturesOptions = Readonly<{
	preview: HTMLElement;
	runtime: BrowserWechatClipboardRuntime;
	dimensionSemantics?: WechatDimensionSemanticsContext | null | undefined;
	conversionActive?: boolean | undefined;
	contentBoxInputsOnly?: boolean | undefined;
	includeContentBoxInputLayout?: boolean | undefined;
	includeDimension?: boolean | undefined;
	includeDimensionGeometry?: boolean | undefined;
}>;

export type CollectPreparedSignaturesWithYieldOptions =
	CollectPreparedSignaturesOptions &
		Readonly<{
			yieldToBrowser: SerializationYield;
			signal?: AbortSignal | undefined;
		}>;

type LayoutSignatureContext = Readonly<{
	runtime: BrowserWechatClipboardRuntime;
	dimensionSemantics: WechatDimensionSemanticsContext | null;
	conversionActive: boolean;
	contentBoxInputsOnly: boolean;
	includeContentBoxInputLayout: boolean;
	includeDimension: boolean;
	includeDimensionGeometry: boolean;
	predicates: WechatTreePredicateCache;
	getTableNativeGridRulesScan: () => AuthorPseudoWidthRulesScan;
}>;

type LayoutElementSignatureResult = Readonly<{
	contentBoxInputEntry: string | null;
	dimensionEntry: string | null;
	dimensionGeometryEntry: string | null;
	layoutEntry: string;
}>;

function collectLayoutElementSignatures(
	element: Element,
	domIndex: number,
	index: number,
	ctx: LayoutSignatureContext,
): LayoutElementSignatureResult {
	const { runtime, dimensionSemantics, conversionActive, predicates } = ctx;
	const rect = isNonRenderedSvgRectElement(element, predicates)
		? undefined
		: element.getBoundingClientRect?.();
	const computed = runtime.getComputedStyle(element);
	const root = 0 === index;
	const svg = predicates.isSvgElement(element);
	const styleProps = signatureStyleProperties(element, root, false, predicates);
	const markerDecisionEntries = svg
		? new Array<string>(SVG_MARKER_DECISION_PROPERTIES.length)
		: null;
	let markerDecisionCount = 0;
	let styles = "";
	for (const property of styleProps) {
		const raw = computed.getPropertyValue(property);
		if (markerDecisionEntries) {
			const decisionIndex = SVG_MARKER_DECISION_INDEX_BY_PROPERTY.get(property);
			if (undefined !== decisionIndex) {
				markerDecisionEntries[decisionIndex] = `${property}=${raw}`;
				markerDecisionCount += 1;
			}
		}
		const value =
			"text-indent" === property
				? normalizeSignatureStyleValue(property, raw)
				: raw;
		styles += styles ? `;${property}=${value}` : `${property}=${value}`;
	}
	const precomputedMarkerDecisions =
		markerDecisionEntries &&
		markerDecisionCount === SVG_MARKER_DECISION_PROPERTIES.length
			? markerDecisionEntries
			: null;
	let pseudoStyles: string;
	let beforeRawContent: string | undefined;
	let childPseudoMargin: string;
	if (!root && SVG_NAMESPACE === element.namespaceURI) {
		pseudoStyles = SVG_EMPTY_PSEUDO_SIGNATURE;
		beforeRawContent = "none";
		childPseudoMargin = "";
	} else {
		const beforeEntry = preparedPseudoStyleAndMarginSignature(
			element,
			"::before",
			runtime,
			root,
			dimensionSemantics,
			root,
			predicates,
		);
		const afterEntry = preparedPseudoStyleAndMarginSignature(
			element,
			"::after",
			runtime,
			root,
			dimensionSemantics,
			root,
			predicates,
		);
		pseudoStyles = `${beforeEntry.style}|${afterEntry.style}`;
		beforeRawContent = root ? undefined : beforeEntry.rawContent;
		childPseudoMargin =
			root || !dimensionSemantics
				? ""
				: `${beforeEntry.childMargin}|${afterEntry.childMargin}`;
	}
	const dimensions = ordinaryDimensionSemanticsSignature(
		element,
		dimensionSemantics,
		predicates,
	);
	const auxiliaryResult = auxiliaryFidelitySignature(
		element,
		runtime,
		dimensionSemantics,
		conversionActive,
		computed,
		ctx.contentBoxInputsOnly,
		predicates,
		beforeRawContent,
		ctx.getTableNativeGridRulesScan,
		ctx.includeContentBoxInputLayout,
		precomputedMarkerDecisions,
	);
	const auxiliary =
		typeof auxiliaryResult === "string"
			? auxiliaryResult
			: auxiliaryResult.layout;
	const rootExportStyle = root
		? preparedRootExportStyleSignature(
				element,
				runtime,
				dimensionSemantics,
				predicates,
			)
		: "";
	const width = rect?.width ?? 0;
	const height = rect?.height ?? 0;
	const dimensionEntry = ctx.includeDimension
		? dimensionEntrySignature(
				index,
				dimensions,
				childPseudoMargin,
				rootExportStyle,
				auxiliary,
			)
		: null;
	let dimensionGeometryEntry: string | null = null;
	if (
		ctx.includeDimensionGeometry &&
		(0 < domIndex ||
			!conversionActive ||
			!predicates.hasVisualRasterizationAncestor(element))
	) {
		const geometryAuxiliary = ctx.contentBoxInputsOnly
			? auxiliaryFidelitySignature(
					element,
					runtime,
					dimensionSemantics,
					conversionActive,
					computed,
					false,
					predicates,
					beforeRawContent,
					ctx.getTableNativeGridRulesScan,
					false,
					precomputedMarkerDecisions,
				)
			: auxiliary;
		dimensionGeometryEntry = `${domIndex}:${width},${height}:${dimensions}:${childPseudoMargin}:${rootExportStyle}:${typeof geometryAuxiliary === "string" ? geometryAuxiliary : geometryAuxiliary.layout}`;
	}
	// `left`/`top`/`right`/`bottom` are viewport-relative and change when
	// the user scrolls, even though the exported markup and layout did not.
	// Only retain dimensions here; they can affect wrapping and image/text
	// geometry without invalidating a prepared payload on ordinary scroll.
	const layoutEntry = `${index}:${width},${height}:${styles}:${pseudoStyles}:${dimensions}:${rootExportStyle}:${auxiliary}`;
	const contentBoxInputEntry = ctx.includeContentBoxInputLayout
		? typeof auxiliaryResult === "string"
			? layoutEntry
			: `${index}:${width},${height}:${styles}:${pseudoStyles}:${dimensions}:${rootExportStyle}:${auxiliaryResult.contentBoxInput}`
		: null;
	return {
		contentBoxInputEntry,
		dimensionEntry,
		dimensionGeometryEntry,
		layoutEntry,
	};
}

function collectDimensionGeometryElementSignature(
	element: Element,
	index: number,
	runtime: BrowserWechatClipboardRuntime,
	dimensionSemantics: WechatDimensionSemanticsContext | null,
	conversionActive: boolean,
	predicates: WechatTreePredicateCache,
): string | null {
	if (conversionActive && predicates.hasVisualRasterizationAncestor(element)) {
		return null;
	}
	const rect = isNonRenderedSvgRectElement(element, predicates)
		? undefined
		: element.getBoundingClientRect?.();
	const dimensions = ordinaryDimensionSemanticsSignature(
		element,
		dimensionSemantics,
		predicates,
	);
	const auxiliary = auxiliaryFidelitySignature(
		element,
		runtime,
		dimensionSemantics,
		conversionActive,
		undefined,
		false,
		predicates,
	);
	const childPseudoMargin =
		0 === index
			? ""
			: preparedChildPseudoMarginSignature(
					element,
					runtime,
					dimensionSemantics,
					predicates,
				);
	const rootExportStyle =
		0 === index
			? preparedRootExportStyleSignature(
					element,
					runtime,
					dimensionSemantics,
					predicates,
				)
			: "";
	return `${index}:${rect?.width ?? 0},${rect?.height ?? 0}:${dimensions}:${childPseudoMargin}:${rootExportStyle}:${auxiliary}`;
}

function createPreparedSignatureCollector(
	options: CollectPreparedSignaturesOptions,
) {
	const styleCache = createSliceComputedStyleCache(options.runtime);
	const dimensionSemanticsCache = createSliceDimensionSemanticsCache(
		options.dimensionSemantics ?? null,
		options.runtime,
		styleCache,
	);
	let tableNativeGridRulesScan: AuthorPseudoWidthRulesScan | null = null;
	const ctx: LayoutSignatureContext = {
		runtime: styleCache.runtime,
		dimensionSemantics: dimensionSemanticsCache.dimensionSemantics,
		conversionActive: options.conversionActive ?? false,
		contentBoxInputsOnly: options.contentBoxInputsOnly ?? false,
		includeContentBoxInputLayout: options.includeContentBoxInputLayout ?? false,
		includeDimension: options.includeDimension ?? true,
		includeDimensionGeometry: options.includeDimensionGeometry ?? false,
		predicates: createWechatTreePredicateCache(),
		getTableNativeGridRulesScan: () => {
			tableNativeGridRulesScan ??= scanAuthorPseudoWidthRules(
				styleCache.runtime,
			);
			return tableNativeGridRulesScan;
		},
	};
	const viewportSignature = layoutViewportSignature(options.preview);
	const elements = previewElements(options.preview);
	const entries: string[] = [];
	const contentBoxInputEntries: string[] = [];
	const dimensionEntries: string[] = [];
	const dimensionGeometryEntries: string[] = [];
	let layoutIndex = 0;

	return {
		clearStyleCache(): void {
			styleCache.clear();
			dimensionSemanticsCache.clear();
		},
		elements,
		shouldSkip: (domIndex: number, element: Element): boolean =>
			0 < domIndex &&
			ctx.conversionActive &&
			ctx.predicates.hasVisualRasterizationAncestor(element),
		visit(domIndex: number, element: Element): void {
			const result = collectLayoutElementSignatures(
				element,
				domIndex,
				layoutIndex,
				ctx,
			);
			layoutIndex += 1;
			if (null !== result.dimensionEntry)
				dimensionEntries.push(result.dimensionEntry);
			if (null !== result.dimensionGeometryEntry) {
				dimensionGeometryEntries.push(result.dimensionGeometryEntry);
			}
			if (null !== result.contentBoxInputEntry) {
				contentBoxInputEntries.push(result.contentBoxInputEntry);
			}
			entries.push(result.layoutEntry);
		},
		finish: (): PreparedSignatureBundle => ({
			contentBoxInputLayout: ctx.includeContentBoxInputLayout
				? [viewportSignature, ...contentBoxInputEntries].join("\u0001")
				: "",
			dimension: ctx.includeDimension ? dimensionEntries.join("\u0001") : "",
			dimensionGeometry: ctx.includeDimensionGeometry
				? [viewportSignature, ...dimensionGeometryEntries].join("\u0001")
				: "",
			layout: [viewportSignature, ...entries].join("\u0001"),
		}),
	};
}

export function collectPreparedSignatures(
	options: CollectPreparedSignaturesOptions,
): PreparedSignatureBundle {
	const collector = createPreparedSignatureCollector(options);
	for (const [domIndex, element] of collector.elements.entries()) {
		if (collector.shouldSkip(domIndex, element)) continue;
		collector.visit(domIndex, element);
	}
	return collector.finish();
}

export async function collectPreparedSignaturesWithYield(
	options: CollectPreparedSignaturesWithYieldOptions,
): Promise<PreparedSignatureBundle> {
	const { yieldToBrowser, signal } = options;
	throwIfBackgroundPreparationAborted(signal);
	const collector = createPreparedSignatureCollector(options);
	for (const [domIndex, element] of collector.elements.entries()) {
		if (collector.shouldSkip(domIndex, element)) continue;
		throwIfBackgroundPreparationAborted(signal);
		collector.visit(domIndex, element);
		if (yieldToBrowser.shouldYield()) {
			collector.clearStyleCache();
			await yieldToBrowser();
			collector.clearStyleCache();
		}
		throwIfBackgroundPreparationAborted(signal);
	}
	return collector.finish();
}

export async function preparedDimensionGeometrySignatureWithYield(
	layoutPreview: HTMLElement,
	runtime: BrowserWechatClipboardRuntime,
	yieldToBrowser: SerializationYield,
	signal: AbortSignal | undefined,
	dimensionSemantics: WechatDimensionSemanticsContext | null,
	conversionActive = false,
): Promise<string> {
	throwIfBackgroundPreparationAborted(signal);
	const predicates = createWechatTreePredicateCache();
	const styleCache = createSliceComputedStyleCache(runtime);
	const dimensionSemanticsCache = createSliceDimensionSemanticsCache(
		dimensionSemantics,
		runtime,
		styleCache,
	);
	const viewportSignature = layoutViewportSignature(layoutPreview);
	const entries: string[] = [];
	for (const [index, element] of previewElements(layoutPreview).entries()) {
		throwIfBackgroundPreparationAborted(signal);
		const entry = collectDimensionGeometryElementSignature(
			element,
			index,
			styleCache.runtime,
			dimensionSemanticsCache.dimensionSemantics,
			conversionActive,
			predicates,
		);
		if (null === entry) continue;
		entries.push(entry);
		if (yieldToBrowser.shouldYield()) {
			styleCache.clear();
			dimensionSemanticsCache.clear();
			await yieldToBrowser();
			styleCache.clear();
			dimensionSemanticsCache.clear();
		}
		throwIfBackgroundPreparationAborted(signal);
	}
	return [viewportSignature, ...entries].join("\u0001");
}

export function preparedDimensionGeometrySignature(
	layoutPreview: HTMLElement,
	runtime: BrowserWechatClipboardRuntime,
	dimensionSemantics: WechatDimensionSemanticsContext | null,
	conversionActive = false,
): string {
	const predicates = createWechatTreePredicateCache();
	const styleCache = createSliceComputedStyleCache(runtime);
	const dimensionSemanticsCache = createSliceDimensionSemanticsCache(
		dimensionSemantics,
		runtime,
		styleCache,
	);
	const viewportSignature = layoutViewportSignature(layoutPreview);
	const entries: string[] = [];
	for (const [index, element] of previewElements(layoutPreview).entries()) {
		const entry = collectDimensionGeometryElementSignature(
			element,
			index,
			styleCache.runtime,
			dimensionSemanticsCache.dimensionSemantics,
			conversionActive,
			predicates,
		);
		if (null !== entry) entries.push(entry);
	}
	return [viewportSignature, ...entries].join("\u0001");
}
