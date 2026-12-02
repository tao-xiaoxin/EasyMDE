import {
	canonicalDimensionSemanticsContext,
	type WechatDimensionSemanticsContext,
} from "./wechat-dimension-semantics";
import type {
	PaddingCascadeIndex,
	SemanticPaddingProperty,
} from "./wechat-padding-cascade";

type MediaDependency = Readonly<{ query: MediaQueryList; matches: boolean }>;
type CachedPaddingCascade = Readonly<{
	index: PaddingCascadeIndex;
	media: ReadonlyMap<string, MediaDependency>;
}>;

type PaddingCascadeContextCache = {
	byProperty: Map<SemanticPaddingProperty, CachedPaddingCascade>;
	document: Document;
	generation: number;
	sheets: readonly Readonly<{
		sheet: CSSStyleSheet;
		disabled: boolean;
		media: string | undefined;
	}>[];
	viewportHeight: number;
	viewportWidth: number;
};

const PADDING_CASCADE_CACHE = new WeakMap<
	WechatDimensionSemanticsContext,
	PaddingCascadeContextCache
>();

export function readMediaQuery(
	view: Window | null,
	text: string | undefined,
): MediaQueryList | undefined {
	const normalized = text?.trim();
	if (!normalized || /^all$/iu.test(normalized)) return undefined;
	return view?.matchMedia?.(normalized);
}

function styleSheetListMatches(
	cachedSheets: PaddingCascadeContextCache["sheets"],
	currentSheets: StyleSheetList,
): boolean {
	if (cachedSheets.length !== currentSheets.length) return false;
	for (let index = 0; index < cachedSheets.length; index += 1) {
		const cached = cachedSheets[index];
		const sheet = currentSheets[index];
		if (
			!cached ||
			cached.sheet !== sheet ||
			cached.disabled !== sheet.disabled ||
			cached.media !== sheet.media?.mediaText
		) {
			return false;
		}
	}
	return true;
}

function mediaDependenciesMatch(
	dependencies: ReadonlyMap<string, MediaDependency>,
): boolean {
	for (const { query, matches } of dependencies.values()) {
		if (query.matches !== matches) return false;
	}
	return true;
}

export function getPaddingCascadeIndex(
	document: Document,
	property: SemanticPaddingProperty,
	dimensionSemantics: WechatDimensionSemanticsContext,
	compile: (
		document: Document,
		property: SemanticPaddingProperty,
		matchesMedia: (text: string | undefined) => boolean,
	) => PaddingCascadeIndex,
): PaddingCascadeIndex {
	const cacheKey = canonicalDimensionSemanticsContext(dimensionSemantics);
	const generation = dimensionSemantics.getRefreshGeneration();
	const currentSheets = document.styleSheets;
	const defaultView = document.defaultView;
	const viewportWidth = defaultView?.innerWidth ?? 0;
	const viewportHeight = defaultView?.innerHeight ?? 0;
	let cache = PADDING_CASCADE_CACHE.get(cacheKey);
	if (
		!cache ||
		cache.generation !== generation ||
		cache.document !== document ||
		cache.viewportWidth !== viewportWidth ||
		cache.viewportHeight !== viewportHeight ||
		!styleSheetListMatches(cache.sheets, currentSheets)
	) {
		cache = {
			byProperty: new Map(),
			document,
			generation,
			sheets: Array.from(currentSheets, (sheet) => ({
				sheet,
				disabled: sheet.disabled,
				media: sheet.media?.mediaText,
			})),
			viewportHeight,
			viewportWidth,
		};
		PADDING_CASCADE_CACHE.set(cacheKey, cache);
	}
	const cached = cache.byProperty.get(property);
	if (cached && mediaDependenciesMatch(cached.media)) return cached.index;

	// Reuse live queries while replacing the dependency set, so branches that
	// stopped participating release their queries after a rebuild.
	const media = new Map<string, MediaDependency>();
	const index = compile(document, property, (text) => {
		const normalized = text?.trim();
		if (!normalized) return true;
		const recorded = media.get(normalized);
		if (recorded) return recorded.matches;
		const query =
			cached?.media.get(normalized)?.query ??
			readMediaQuery(defaultView, normalized);
		if (!query) return true;
		const matches = query.matches;
		media.set(normalized, { query, matches });
		return matches;
	});
	cache.byProperty.set(property, { index, media });
	return index;
}
