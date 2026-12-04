import {
	type BrowserWechatClipboardRuntime,
	createSliceComputedStyleCache,
	type SerializationYield,
	throwIfBackgroundPreparationAborted,
} from "./wechat-clipboard-runtime";
import {
	createWechatTreePredicateCache,
	type WechatTreePredicateCache,
} from "./wechat-clone-metadata";
import {
	createSliceDimensionSemanticsCache,
	type WechatDimensionSemanticsContext,
} from "./wechat-dimension-semantics";
import {
	auxiliaryFidelitySignature,
	normalizeSignatureStyleValue,
	ordinaryDimensionSemanticsSignature,
	preparedChildPseudoMarginSignature,
	preparedPseudoStyleAndMarginSignature,
	preparedPseudoStyleSignature,
	preparedRootExportStyleSignature,
	SVG_EMPTY_PSEUDO_SIGNATURE,
	SVG_MARKER_DECISION_INDEX_BY_PROPERTY,
	SVG_MARKER_DECISION_PROPERTIES,
} from "./wechat-fidelity-element-signature";
import { signatureStyleProperties } from "./wechat-style-policy";
import {
	type AuthorPseudoWidthRulesScan,
	scanAuthorPseudoWidthRules,
} from "./wechat-table-native-grid";
import {
	isNonRenderedSvgRectElement,
	SVG_NAMESPACE,
} from "./wechat-tree-predicates";

export {
	normalizeSignatureStyleValue,
	ordinaryDimensionSemanticsSignature,
	preparedChildPseudoMarginSignature,
	preparedPseudoStyleSignature,
	preparedRootExportStyleSignature,
};

function layoutViewportSignature(layoutPreview: HTMLElement): string {
	const viewport = layoutPreview.ownerDocument.defaultView;
	return viewport
		? `${viewport.innerWidth}x${viewport.innerHeight}@${viewport.devicePixelRatio}`
		: "";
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
	includeLayout?: boolean | undefined;
}>;

export type CollectPreparedSignaturesWithYieldOptions =
	CollectPreparedSignaturesOptions &
		Readonly<{
			yieldToBrowser: SerializationYield;
			signal?: AbortSignal | undefined;
		}>;

type LayoutSignatureContext = Readonly<{
	preview: HTMLElement;
	runtime: BrowserWechatClipboardRuntime;
	dimensionSemantics: WechatDimensionSemanticsContext | null;
	conversionActive: boolean;
	contentBoxInputsOnly: boolean;
	includeContentBoxInputLayout: boolean;
	includeDimension: boolean;
	includeDimensionGeometry: boolean;
	includeLayout: boolean;
	predicates: WechatTreePredicateCache;
	getTableNativeGridRulesScan: () => AuthorPseudoWidthRulesScan;
}>;

type ElementSignatureResult = Readonly<{
	contentBoxInputEntry: string | null;
	dimensionEntry: string | null;
	dimensionGeometryEntry: string | null;
	layoutEntry: string | null;
}>;

function collectElementSignatures(
	element: Element,
	domIndex: number,
	index: number,
	ctx: LayoutSignatureContext,
): ElementSignatureResult {
	const { runtime, dimensionSemantics, conversionActive, predicates } = ctx;
	const rect = isNonRenderedSvgRectElement(element, predicates)
		? undefined
		: element.getBoundingClientRect?.();
	const width = rect?.width ?? 0;
	const height = rect?.height ?? 0;

	if (!ctx.includeLayout) {
		const root = 0 === domIndex;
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
			undefined,
			ctx.getTableNativeGridRulesScan,
			false,
			undefined,
			ctx.preview,
		);
		const childPseudoMargin = root
			? ""
			: preparedChildPseudoMarginSignature(
					element,
					runtime,
					dimensionSemantics,
					predicates,
				);
		const rootExportStyle = root
			? preparedRootExportStyleSignature(
					element,
					runtime,
					dimensionSemantics,
					predicates,
				)
			: "";
		const auxiliaryString =
			typeof auxiliary === "string" ? auxiliary : auxiliary.layout;
		return {
			contentBoxInputEntry: null,
			dimensionEntry: null,
			dimensionGeometryEntry: `${domIndex}:${width},${height}:${dimensions}:${childPseudoMargin}:${rootExportStyle}:${auxiliaryString}`,
			layoutEntry: null,
		};
	}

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
		ctx.preview,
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
					ctx.preview,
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

function createPreparedSignatureCollector(
	options: CollectPreparedSignaturesOptions,
) {
	const styleCache = createSliceComputedStyleCache(options.runtime);
	const dimensionSemanticsCache = createSliceDimensionSemanticsCache(
		options.dimensionSemantics ?? null,
		options.runtime,
		styleCache,
	);
	const includeLayout = options.includeLayout ?? true;
	let tableNativeGridRulesScan: AuthorPseudoWidthRulesScan | null = null;
	const ctx: LayoutSignatureContext = {
		preview: options.preview,
		runtime: styleCache.runtime,
		dimensionSemantics: dimensionSemanticsCache.dimensionSemantics,
		conversionActive: options.conversionActive ?? false,
		contentBoxInputsOnly: options.contentBoxInputsOnly ?? false,
		includeContentBoxInputLayout:
			includeLayout && (options.includeContentBoxInputLayout ?? false),
		includeDimension: includeLayout && (options.includeDimension ?? true),
		includeDimensionGeometry: options.includeDimensionGeometry ?? false,
		includeLayout,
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
			tableNativeGridRulesScan = null;
		},
		elements,
		shouldSkip: (domIndex: number, element: Element): boolean =>
			(includeLayout ? 0 < domIndex : true) &&
			ctx.conversionActive &&
			ctx.predicates.hasVisualRasterizationAncestor(element),
		visit(domIndex: number, element: Element): void {
			const result = collectElementSignatures(
				element,
				domIndex,
				layoutIndex,
				ctx,
			);
			if (null !== result.layoutEntry) {
				layoutIndex += 1;
				entries.push(result.layoutEntry);
			}
			if (null !== result.dimensionEntry)
				dimensionEntries.push(result.dimensionEntry);
			if (null !== result.dimensionGeometryEntry) {
				dimensionGeometryEntries.push(result.dimensionGeometryEntry);
			}
			if (null !== result.contentBoxInputEntry) {
				contentBoxInputEntries.push(result.contentBoxInputEntry);
			}
		},
		finish: (): PreparedSignatureBundle => ({
			contentBoxInputLayout: ctx.includeContentBoxInputLayout
				? [viewportSignature, ...contentBoxInputEntries].join("\u0001")
				: "",
			dimension: ctx.includeDimension ? dimensionEntries.join("\u0001") : "",
			dimensionGeometry: ctx.includeDimensionGeometry
				? [viewportSignature, ...dimensionGeometryEntries].join("\u0001")
				: "",
			layout: ctx.includeLayout
				? [viewportSignature, ...entries].join("\u0001")
				: "",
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
	return (
		await collectPreparedSignaturesWithYield({
			conversionActive,
			dimensionSemantics,
			includeDimension: false,
			includeDimensionGeometry: true,
			includeLayout: false,
			preview: layoutPreview,
			runtime,
			signal,
			yieldToBrowser,
		})
	).dimensionGeometry;
}

export function preparedDimensionGeometrySignature(
	layoutPreview: HTMLElement,
	runtime: BrowserWechatClipboardRuntime,
	dimensionSemantics: WechatDimensionSemanticsContext | null,
	conversionActive = false,
): string {
	return collectPreparedSignatures({
		conversionActive,
		dimensionSemantics,
		includeDimension: false,
		includeDimensionGeometry: true,
		includeLayout: false,
		preview: layoutPreview,
		runtime,
	}).dimensionGeometry;
}
