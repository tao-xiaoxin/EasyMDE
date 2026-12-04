import {
	appendThemeImages,
	type BackgroundAssetCache,
	dataImageLayersFromDeclarations,
	removeDataImageBackgroundDeclarations,
	shouldPreserveThemeBackgroundAsCss,
	type ThemeImageLayer,
} from "./wechat-background-images";
import {
	type BrowserWechatClipboardRuntime,
	createSliceComputedStyleCache,
	type SerializationYield,
	throwIfBackgroundPreparationAborted,
} from "./wechat-clipboard-runtime";
import {
	createWechatTreePredicateCache,
	FULL_WIDTH_TABLE_CLONES,
	HIDDEN_NODES,
	isTaskListCheckbox,
	KATEX_VISUAL_NODES,
	KATEX_VISUAL_ROOTS,
	MATH_BLOCK_ROOTS,
	MERMAID_FOREIGN_OBJECTS,
	MERMAID_SVG_ROOTS,
	markVisualRasterizationClone,
	registerMathCloneRole,
	registerMathEmptyTransportCarrier,
	TABLE_HEADER_BACKGROUND_METADATA,
	TABLE_SCROLL_OWNER_METADATA,
	TASK_LIST_CHECKBOX_CLONES,
	THEME_HEADING_SUFFIX_CLONES,
	type WechatTreePredicateCache,
} from "./wechat-clone-metadata";
import type { WechatDimensionSemanticsContext } from "./wechat-dimension-semantics";
import {
	captureWechatHrSvgBackground,
	type WechatHrSvgBackgroundCapture,
} from "./wechat-hr-svg-background";
import {
	captureWechatInlinePseudoPaintInput,
	type WechatInlinePseudoPaintRawCapture,
} from "./wechat-inline-pseudo-paint";
import {
	applyListMarkerGutter,
	fullWidthTableLayout,
	listMarkerDirection,
	listMarkerGutterMetadata,
	tableHeaderBackgroundMetadata,
	tableHeaderBackgroundProjection,
	tableScrollOwnerMetadata,
} from "./wechat-list-table-layout";
import { captureNativeListMarkerPaint } from "./wechat-native-list-marker-paint";
import {
	collectNestedOrdinaryListProjection,
	type WechatNestedListProjectionCapture,
} from "./wechat-nested-list-projection";
import {
	assertPngConversionCurrent,
	type WechatPngConversionContext,
} from "./wechat-png-conversion-policy";
import { KATEX_VISUAL_LAYOUT_DECLARATIONS } from "./wechat-portable-content";
import { inlinePseudoPaintCapabilities } from "./wechat-portable-serialization-pseudo-paint";
import {
	addPseudoElement,
	addPseudoElementSynchronously,
	type HeadingEmptyPseudoFlowCollector,
	isVisiblePaintedThemeHeadingSuffix,
	styleDeclarations,
	styleDeclarationsSynchronously,
} from "./wechat-pseudo-elements";
import type { QuotePseudoFlowCollector } from "./wechat-quote-pseudo-flow";
import {
	appendDeclarations,
	removeTransientAttributes,
	rootExportComputedStyle,
} from "./wechat-style-policy";
import type { TaskCheckboxGeometryContext } from "./wechat-task-geometry";
import {
	assertTaskCheckboxAppearancePortable,
	assertTaskCheckboxStaticOwnerBase,
	taskCheckboxStaticPaintExpectationFor,
	taskCheckboxStaticPaintProperties,
} from "./wechat-task-paint";

type NodeFidelityResult = Readonly<{
	exportComputed: CSSStyleDeclaration;
	imageLayers: ThemeImageLayer[];
	preserveCssBackground: boolean;
	registeredVisualRoot: boolean;
}>;

const SVG_NAMESPACE = "http://www.w3.org/2000/svg";
const XHTML_NAMESPACE = "http://www.w3.org/1999/xhtml";

export type InlineStylesCommonOptions = Readonly<{
	source: Node;
	clone: Node;
	root?: boolean | undefined;
	runtime: BrowserWechatClipboardRuntime;
	previewRoot: HTMLElement;
	sourceRoot?: HTMLElement | undefined;
	dimensionSemantics?: WechatDimensionSemanticsContext | null | undefined;
	taskGeometry?: TaskCheckboxGeometryContext | null | undefined;
	headingFlowCollector?: HeadingEmptyPseudoFlowCollector | undefined;
	cloneIdentity?: Map<Element, Element> | undefined;
	quoteFlowCollector?: QuotePseudoFlowCollector | undefined;
	inlinePseudoPaintCaptures?: WechatInlinePseudoPaintRawCapture[] | undefined;
	nestedListProjectionCaptures?: WechatNestedListProjectionCapture[] | undefined;
	predicates?: WechatTreePredicateCache | undefined;
	hrSvgBackgroundCaptures?: WechatHrSvgBackgroundCapture[] | undefined;
}>;

export type InlineStylesOptions = InlineStylesCommonOptions &
	Readonly<{
		cache: BackgroundAssetCache;
		yieldToBrowser?: SerializationYield | null | undefined;
		conversion?: WechatPngConversionContext | undefined;
		signal?: AbortSignal | undefined;
	}>;

export type InlineStylesSynchronouslyOptions = InlineStylesCommonOptions;

type InlineStylesSyncWalkContext = Readonly<{
	runtime: BrowserWechatClipboardRuntime;
	previewRoot: HTMLElement;
	sourceRoot: HTMLElement;
	dimensionSemantics: WechatDimensionSemanticsContext | null;
	taskGeometry: TaskCheckboxGeometryContext | null;
	headingFlowCollector: HeadingEmptyPseudoFlowCollector | undefined;
	cloneIdentity: Map<Element, Element> | undefined;
	quoteFlowCollector: QuotePseudoFlowCollector | undefined;
	inlinePseudoPaintCaptures: WechatInlinePseudoPaintRawCapture[] | undefined;
	nestedListProjectionCaptures: WechatNestedListProjectionCapture[] | undefined;
	predicates: WechatTreePredicateCache;
	hrSvgBackgroundCaptures: WechatHrSvgBackgroundCapture[] | undefined;
}>;

type InlineStylesAsyncWalkContext = InlineStylesSyncWalkContext &
	Readonly<{
		cache: BackgroundAssetCache;
		yieldToBrowser: SerializationYield | null;
		conversion: WechatPngConversionContext | undefined;
		signal: AbortSignal | undefined;
		onAsyncBoundary: () => void;
		sourceByClone: WeakMap<Element, Element>;
	}>;

function snapshotSourceByClone(source: Element, clone: Element): WeakMap<Element, Element> {
	const sourceByClone = new WeakMap<Element, Element>();
	const pending: Array<readonly [Element, Element]> = [[source, clone]];
	while (pending.length) {
		const pair = pending.pop();
		if (!pair) break;
		const [sourceParent, cloneParent] = pair;
		let sourceChild = sourceParent.firstChild;
		let cloneChild = cloneParent.firstChild;
		while (sourceChild && cloneChild) {
			if (sourceChild instanceof Element && cloneChild instanceof Element) {
				sourceByClone.set(cloneChild, sourceChild);
				pending.push([sourceChild, cloneChild]);
			}
			sourceChild = sourceChild.nextSibling;
			cloneChild = cloneChild.nextSibling;
		}
	}
	return sourceByClone;
}

function promotePortableSvgFilter(
	source: Element,
	clone: Element,
	portableDeclarations: readonly string[],
): void {
	if (
		source.namespaceURI !== SVG_NAMESPACE ||
		clone.namespaceURI !== SVG_NAMESPACE
	)
		return;
	const declaration = portableDeclarations.find((candidate) =>
		/^filter\s*:/iu.test(candidate.trim()),
	);
	if (!declaration) return;
	const value = declaration.trim().replace(/^filter\s*:/iu, "").trim();
	if (!value) throw new Error("wechat-svg-filter-declaration-empty");
	clone.setAttribute("filter", value);
	(clone as SVGElement).style.removeProperty("filter");
}

function applyNodeFidelity(
	source: Element,
	clone: Element,
	computed: CSSStyleDeclaration,
	declarations: string[],
	root: boolean,
	ctx: InlineStylesSyncWalkContext,
	conversionActive = false,
): NodeFidelityResult {
	const {
		runtime,
		previewRoot,
		sourceRoot,
		dimensionSemantics,
		taskGeometry,
		predicates,
	} = ctx;
	const imageLayers = dataImageLayersFromDeclarations(declarations);
	const exportComputed = root
		? rootExportComputedStyle(source, computed, dimensionSemantics)
		: computed;
	const preserveCssBackground =
		imageLayers.length > 0 && shouldPreserveThemeBackgroundAsCss(exportComputed);
	const portableDeclarations =
		imageLayers.length > 0
			? removeDataImageBackgroundDeclarations(
					declarations,
					preserveCssBackground,
				)
			: declarations;
	if (portableDeclarations.length)
		clone.setAttribute("style", portableDeclarations.join(";"));
	else clone.removeAttribute("style");
	promotePortableSvgFilter(source, clone, portableDeclarations);
	if (isTaskListCheckbox(source)) {
		TASK_LIST_CHECKBOX_CLONES.add(clone);
		taskCheckboxStaticPaintExpectationFor(clone).baseProperties =
			taskCheckboxStaticPaintProperties(computed);
	}
	assertTaskCheckboxStaticOwnerBase(source, clone);
	taskGeometry?.validate(source, clone, computed);
	if ("THEAD" === source.tagName) {
		TABLE_HEADER_BACKGROUND_METADATA.set(
			clone,
			tableHeaderBackgroundMetadata(source, runtime),
		);
	}
	const projectedTableHeaderBackground =
		"TH" === source.tagName ? tableHeaderBackgroundProjection(clone) : null;
	if (projectedTableHeaderBackground) {
		appendDeclarations(clone, [
			`background-color:${projectedTableHeaderBackground}`,
		]);
	}
	if (["OL", "UL"].includes(source.tagName)) {
		const markerGutter = listMarkerGutterMetadata(source, computed, runtime);
		const direction = listMarkerDirection(source, computed);
		if (markerGutter && direction)
			applyListMarkerGutter(clone, markerGutter, direction);
	} else if ("LI" === source.tagName) {
		captureNativeListMarkerPaint(source, clone, computed, runtime);
	}
	if (source.hasAttribute("class")) {
		if (source.classList.contains("katex")) KATEX_VISUAL_ROOTS.add(clone);
		if (source.classList.contains("easymde-math-block"))
			MATH_BLOCK_ROOTS.add(clone);
	}
	if (predicates.isMermaidSvgRoot(source)) MERMAID_SVG_ROOTS.add(clone);
	if (predicates.isMermaidForeignObject(source))
		MERMAID_FOREIGN_OBJECTS.add(clone);
	if (
		"TABLE" === source.tagName &&
		fullWidthTableLayout(
			source,
			computed,
			runtime.getComputedStyle,
			previewRoot,
			sourceRoot,
		)
	) {
		FULL_WIDTH_TABLE_CLONES.add(clone);
	}
	if ("TABLE" === source.tagName) {
		const metadata = tableScrollOwnerMetadata(source, computed);
		if (metadata) TABLE_SCROLL_OWNER_METADATA.set(clone, metadata);
	}
	const registeredVisualRoot = markVisualRasterizationClone(
		source,
		clone,
		predicates,
	);
	// Register math source/clone roles while source classes still identify their
	// semantic owners. The final payload removes classes, so normalization must
	// consume this frozen record rather than re-querying a classless clone.
	if (!conversionActive) {
		registerMathCloneRole(
			source,
			clone,
			computed,
			runtime.getComputedStyle,
			dimensionSemantics?.getFormattingOwnerDisplay(source) ?? null,
			predicates,
		);
	}
	if (
		isVisiblePaintedThemeHeadingSuffix(
			source,
			computed,
			portableDeclarations,
			imageLayers,
			predicates,
		)
	) {
		THEME_HEADING_SUFFIX_CLONES.add(clone);
	}
	if (predicates.isKaTeXVisualNode(source)) {
		KATEX_VISUAL_NODES.add(clone);
		// WeChat applies `white-space:pre-wrap` and `overflow-wrap:break-word`
		// to pasted spans. KaTeX's vlist/table geometry relies on these values
		// remaining non-wrapping across every visual descendant.
		appendDeclarations(clone, [...KATEX_VISUAL_LAYOUT_DECLARATIONS], true);
		if (!source.childNodes.length && !source.textContent) {
			// WeChat drops empty KaTeX structure spans such as `.pstrut`. Keep a
			// zero-width word joiner so their copied dimensions remain in the
			// visual tree; the plain-text path strips this marker before writing.
			registerMathEmptyTransportCarrier(source, clone);
			clone.textContent = "\u2060";
		}
	}
	clone.removeAttribute("class");
	removeTransientAttributes(clone);
	return {
		exportComputed,
		imageLayers,
		preserveCssBackground,
		registeredVisualRoot,
	};
}

function capturePostPseudoNodeMetadata(
	source: Element,
	computed: CSSStyleDeclaration,
	ctx: InlineStylesSyncWalkContext,
): void {
	if (
		ctx.nestedListProjectionCaptures &&
		XHTML_NAMESPACE === source.namespaceURI
	) {
		collectNestedOrdinaryListProjection(
			source as HTMLElement,
			ctx.runtime,
			ctx.dimensionSemantics,
			{ captures: ctx.nestedListProjectionCaptures },
		);
	}
	if (ctx.hrSvgBackgroundCaptures && "HR" === source.tagName) {
		const hrSvgCapture = captureWechatHrSvgBackground(
			source,
			computed,
			ctx.dimensionSemantics,
			ctx.previewRoot,
			(element) => ctx.runtime.getComputedStyle(element),
		);
		if (hrSvgCapture) ctx.hrSvgBackgroundCaptures.push(hrSvgCapture);
	}
}

async function inlineStylesNode(
	source: Node,
	clone: Node,
	root: boolean,
	ctx: InlineStylesAsyncWalkContext,
): Promise<void> {
	throwIfBackgroundPreparationAborted(ctx.signal);
	if (!(source instanceof Element) || !(clone instanceof Element)) return;
	ctx.cloneIdentity?.set(source, clone);
	const computed = ctx.runtime.getComputedStyle(source);
	// SVG definition trees are commonly hidden by design, but visible shapes
	// still reference them through clip-path, mask, gradient, and filter URLs.
	// Preserve those reusable resources while removing unrelated hidden nodes.
	if (
		!root &&
		"none" === computed.getPropertyValue("display") &&
		!ctx.predicates.isSvgDefinition(source)
	) {
		HIDDEN_NODES.add(clone);
		return;
	}
	assertTaskCheckboxAppearancePortable(source, computed);
	const declarations = await styleDeclarations(
		source,
		computed,
		false,
		root,
		ctx.runtime,
		ctx.cache,
		ctx.yieldToBrowser,
		ctx.signal,
		ctx.dimensionSemantics,
		undefined,
		ctx.predicates,
		ctx.onAsyncBoundary,
	);
	throwIfBackgroundPreparationAborted(ctx.signal);
	const fidelity = applyNodeFidelity(
		source,
		clone,
		computed,
		declarations,
		root,
		ctx,
		Boolean(ctx.conversion),
	);
	if (ctx.conversion && fidelity.registeredVisualRoot) {
		if (ctx.yieldToBrowser) {
			await ctx.yieldToBrowser();
		}
		assertPngConversionCurrent(ctx.conversion);
		return;
	}
	if (
		ctx.inlinePseudoPaintCaptures &&
		XHTML_NAMESPACE === source.namespaceURI
	) {
		const raw = captureWechatInlinePseudoPaintInput(
			source as HTMLElement,
			inlinePseudoPaintCapabilities(
				ctx.runtime,
				source,
				computed,
				ctx.runtime.getComputedStyle,
			).css,
		);
		if (raw) ctx.inlinePseudoPaintCaptures.push(raw);
	}
	for (const cloneChild of Array.from(clone.children)) {
		const child = ctx.sourceByClone.get(cloneChild);
		if (child) await inlineStylesNode(child, cloneChild, false, ctx);
	}
	if (SVG_NAMESPACE !== source.namespaceURI) {
		await addPseudoElement(
			source,
			clone,
			"::before",
			root,
			ctx.runtime,
			ctx.cache,
			ctx.yieldToBrowser,
			ctx.signal,
			ctx.dimensionSemantics,
			ctx.headingFlowCollector,
			ctx.quoteFlowCollector,
			ctx.predicates,
			ctx.onAsyncBoundary,
		);
		await addPseudoElement(
			source,
			clone,
			"::after",
			root,
			ctx.runtime,
			ctx.cache,
			ctx.yieldToBrowser,
			ctx.signal,
			ctx.dimensionSemantics,
			ctx.headingFlowCollector,
			ctx.quoteFlowCollector,
			ctx.predicates,
			ctx.onAsyncBoundary,
		);
	}
	capturePostPseudoNodeMetadata(source, computed, ctx);
	throwIfBackgroundPreparationAborted(ctx.signal);
	if (ctx.yieldToBrowser?.shouldYield()) await ctx.yieldToBrowser();
	throwIfBackgroundPreparationAborted(ctx.signal);
	if (fidelity.imageLayers.length && !fidelity.preserveCssBackground) {
		appendThemeImages(
			clone,
			fidelity.imageLayers,
			fidelity.exportComputed,
			!source.textContent?.trim() && !source.children.length,
			source,
		);
	}
}

export async function inlineStyles(
	options: InlineStylesOptions,
): Promise<void> {
	throwIfBackgroundPreparationAborted(options.signal);
	if (
		!(options.source instanceof Element) ||
		!(options.clone instanceof Element)
	)
		return;
	const runtimeStyleCache = createSliceComputedStyleCache(options.runtime);
	const clearStyleCache = runtimeStyleCache.clear;
	const yieldToBrowser = options.yieldToBrowser ?? null;
	const sliceYield: SerializationYield | null = yieldToBrowser
		? Object.assign(
				async (): Promise<void> => {
					clearStyleCache();
					try {
						await yieldToBrowser();
					} finally {
						clearStyleCache();
					}
				},
				{ shouldYield: () => yieldToBrowser.shouldYield() },
			)
		: null;
	const ctx: InlineStylesAsyncWalkContext = {
		cache: options.cache,
		cloneIdentity: options.cloneIdentity,
		conversion: options.conversion,
		dimensionSemantics: options.dimensionSemantics ?? null,
		headingFlowCollector: options.headingFlowCollector,
		hrSvgBackgroundCaptures: options.hrSvgBackgroundCaptures,
		inlinePseudoPaintCaptures: options.inlinePseudoPaintCaptures,
		nestedListProjectionCaptures: options.nestedListProjectionCaptures,
		onAsyncBoundary: clearStyleCache,
		predicates: options.predicates ?? createWechatTreePredicateCache(),
		previewRoot: options.previewRoot,
		quoteFlowCollector: options.quoteFlowCollector,
		runtime: runtimeStyleCache.runtime,
		signal: options.signal,
		// Freeze every pair before the first yield, including unvisited subtrees.
		sourceByClone: snapshotSourceByClone(options.source, options.clone),
		sourceRoot: options.sourceRoot ?? options.previewRoot,
		taskGeometry: options.taskGeometry ?? null,
		yieldToBrowser: sliceYield,
	};
	await inlineStylesNode(
		options.source,
		options.clone,
		options.root ?? false,
		ctx,
	);
}

function inlineStylesNodeSynchronously(
	source: Node,
	clone: Node,
	root: boolean,
	ctx: InlineStylesSyncWalkContext,
): boolean {
	if (!(source instanceof Element) || !(clone instanceof Element)) return true;
	ctx.cloneIdentity?.set(source, clone);
	const computed = ctx.runtime.getComputedStyle(source);
	if (
		!root &&
		"none" === computed.getPropertyValue("display") &&
		!ctx.predicates.isSvgDefinition(source)
	) {
		HIDDEN_NODES.add(clone);
		return true;
	}
	assertTaskCheckboxAppearancePortable(source, computed);
	const declarations = styleDeclarationsSynchronously(
		source,
		computed,
		false,
		root,
		ctx.runtime,
		ctx.dimensionSemantics,
		undefined,
		ctx.predicates,
	);
	if (null === declarations) return false;
	const fidelity = applyNodeFidelity(
		source,
		clone,
		computed,
		declarations,
		root,
		ctx,
	);
	if (
		ctx.inlinePseudoPaintCaptures &&
		XHTML_NAMESPACE === source.namespaceURI
	) {
		const raw = captureWechatInlinePseudoPaintInput(
			source as HTMLElement,
			inlinePseudoPaintCapabilities(
				ctx.runtime,
				source,
				computed,
				ctx.runtime.getComputedStyle,
			).css,
		);
		if (raw) ctx.inlinePseudoPaintCaptures.push(raw);
	}
	const sourceChildren = source.childNodes;
	const cloneChildren = clone.childNodes;
	for (let index = 0; index < sourceChildren.length; index += 1) {
		const child = sourceChildren.item(index);
		const cloneChild = cloneChildren.item(index);
		if (
			child &&
			cloneChild &&
			!inlineStylesNodeSynchronously(child, cloneChild, false, ctx)
		)
			return false;
	}
	if (SVG_NAMESPACE !== source.namespaceURI) {
		if (
			!addPseudoElementSynchronously(
				source,
				clone,
				"::before",
				root,
				ctx.runtime,
				ctx.dimensionSemantics,
				ctx.headingFlowCollector,
				ctx.quoteFlowCollector,
				ctx.predicates,
			)
		)
			return false;
		if (
			!addPseudoElementSynchronously(
				source,
				clone,
				"::after",
				root,
				ctx.runtime,
				ctx.dimensionSemantics,
				ctx.headingFlowCollector,
				ctx.quoteFlowCollector,
				ctx.predicates,
			)
		)
			return false;
	}
	capturePostPseudoNodeMetadata(source, computed, ctx);
	if (fidelity.imageLayers.length && !fidelity.preserveCssBackground) {
		appendThemeImages(
			clone,
			fidelity.imageLayers,
			fidelity.exportComputed,
			!source.textContent?.trim() && !source.children.length,
			source,
		);
	}
	return true;
}

export function inlineStylesSynchronously(
	options: InlineStylesSynchronouslyOptions,
): boolean {
	if (
		!(options.source instanceof Element) ||
		!(options.clone instanceof Element)
	)
		return true;
	const runtimeStyleCache = createSliceComputedStyleCache(options.runtime);
	const ctx: InlineStylesSyncWalkContext = {
		cloneIdentity: options.cloneIdentity,
		dimensionSemantics: options.dimensionSemantics ?? null,
		headingFlowCollector: options.headingFlowCollector,
		hrSvgBackgroundCaptures: options.hrSvgBackgroundCaptures,
		inlinePseudoPaintCaptures: options.inlinePseudoPaintCaptures,
		nestedListProjectionCaptures: options.nestedListProjectionCaptures,
		predicates: options.predicates ?? createWechatTreePredicateCache(),
		previewRoot: options.previewRoot,
		quoteFlowCollector: options.quoteFlowCollector,
		runtime: runtimeStyleCache.runtime,
		sourceRoot: options.sourceRoot ?? options.previewRoot,
		taskGeometry: options.taskGeometry ?? null,
	};
	return inlineStylesNodeSynchronously(
		options.source,
		options.clone,
		options.root ?? false,
		ctx,
	);
}
