import {
	describe,
	expect,
	it,
	vi,
} from "vitest";

import {
	createSliceComputedStyleCache,
	type SerializationYield,
} from "./wechat-clipboard-runtime";
import {
	declaration,
	deferred,
	mockStyleRuntime as mockRuntime,
} from "./wechat-clipboard-test-fixtures";
import {
	createDimensionSemanticsContext,
	createSliceDimensionSemanticsCache,
} from "./wechat-dimension-semantics";
import {
	collectPreparedSignatures,
	collectPreparedSignaturesWithYield,
	preparedDimensionGeometrySignatureWithYield,
} from "./wechat-fidelity-signature";
import { getPaddingCascadeIndex } from "./wechat-padding-cascade-cache";
import {
	createNativeVisualCaptureClone,
	nativeVisualStyleDeclarations,
} from "./wechat-png-conversion";
import type { WechatPngConversionContext } from "./wechat-png-conversion-policy";
import {
	inlineStyles,
	inlineStylesSynchronously,
} from "./wechat-portable-serialization-inline-styles";
import { styleDeclarations } from "./wechat-pseudo-elements";
import {
	portableStyleProperties,
	signatureStyleProperties,
} from "./wechat-style-policy";
import { replaceTaskListCheckboxClones } from "./wechat-task-paint";
import { createWechatTreePredicateCache } from "./wechat-tree-predicates";

describe("WeChat serialization yield and read budgets", () => {
	it("checks shouldYield once per element in styleDeclarations, nativeVisualStyleDeclarations, and preparedLayoutSignatureWithYield", async () => {
		const preview = document.createElement("article");
		preview.innerHTML = "<p>One</p><p>Two</p>";
		const p = preview.querySelector("p") as HTMLElement;
		const measured = declaration({
			display: "block",
			color: "rgb(10, 20, 30)",
			position: "static",
			"max-height": "none",
		});
		const runtime = mockRuntime((_el, pseudo) =>
			pseudo ? declaration({ content: "none" }) : measured,
		);

		const styleShouldYield = vi.fn(() => false);
		const styleYield = Object.assign(
			vi.fn(async () => undefined),
			{ shouldYield: styleShouldYield },
		) as SerializationYield;
		await styleDeclarations(p, measured, false, false, runtime, new Map(), styleYield);
		expect(styleShouldYield).toHaveBeenCalledTimes(1);

		const nativeShouldYield = vi.fn(() => false);
		const nativeYield = Object.assign(
			vi.fn(async () => undefined),
			{ shouldYield: nativeShouldYield },
		) as SerializationYield;
		const nativeDecls = await nativeVisualStyleDeclarations(
			p,
			measured,
			runtime,
			new Map(),
			nativeYield,
		);
		expect(nativeShouldYield).toHaveBeenCalledTimes(1);
		// Native PNG capture keeps default values (`omitDefaultValues = false`).
		expect(nativeDecls).toContain("position:static");
		expect(nativeDecls).toContain("max-height:none");

		// createNativeVisualCaptureClone still strips transient attributes from every descendant.
		const captureSource = document.createElement("div");
		captureSource.setAttribute("data-temp", "1");
		captureSource.innerHTML = '<span data-child="2" aria-label="x">Text</span>';
		const pngContext: WechatPngConversionContext = {
			captureBoundary: captureSource,
			imageUploadPort: { upload: vi.fn() },
			maxBytes: 1024,
			mermaidSnapshots: new Map(),
			postId: 1,
			rasterizationPort: { rasterize: vi.fn() },
			scale: 1,
			signal: new AbortController().signal,
			state: { uploadsMayRemain: false },
		};
		const captured = await createNativeVisualCaptureClone(
			captureSource,
			runtime,
			new Map(),
			null,
			pngContext,
		);
		expect(captured.element.hasAttribute("data-temp")).toBe(false);
		expect(
			captured.element.querySelector("span")?.hasAttribute("data-child"),
		).toBe(false);
		expect(
			captured.element.querySelector("span")?.hasAttribute("aria-label"),
		).toBe(false);

		const sigShouldYield = vi.fn(() => false);
		const sigYield = Object.assign(
			vi.fn(async () => undefined),
			{ shouldYield: sigShouldYield },
		) as SerializationYield;
		const syncSignature = collectPreparedSignatures({ preview, runtime, includeDimension: false }).layout;
		const asyncSignature = (await collectPreparedSignaturesWithYield({
			preview,
			runtime,
			yieldToBrowser: sigYield,
			includeDimension: false,
		})).layout;
		expect(asyncSignature).toBe(syncSignature);
		// 3 elements in `preview` (`article`, `p`, `p`) -> 1 shouldYield check per element.
		expect(sigShouldYield).toHaveBeenCalledTimes(3);
	});

	it("caches per-element pruning computed-style queries across styleDeclarations and passes svg predicates through native visual capture", async () => {
		const paragraph = document.createElement("p");
		const rawComputed = declaration({
			background:
				"rgba(0, 0, 0, 0) none repeat scroll 0% 0% / auto padding-box border-box",
			"background-image": "none",
			"background-position": "0% 0%",
			"background-repeat": "repeat",
			"background-size": "auto",
			"border-top-width": "0px",
			"border-top-style": "none",
			"border-top-color": "rgb(34, 34, 34)",
			"border-right-width": "0px",
			"border-right-style": "none",
			"border-right-color": "rgb(34, 34, 34)",
			"border-bottom-width": "2px",
			"border-bottom-style": "solid",
			"border-bottom-color": "rgb(200, 10, 20)",
			"border-left-width": "0px",
			"border-left-style": "none",
			"border-left-color": "rgb(34, 34, 34)",
			"border-collapse": "separate",
			"border-spacing": "0px",
			display: "block",
			color: "rgb(34, 34, 34)",
		});
		const readCounts = new Map<string, number>();
		const trackedComputed = {
			getPropertyValue: (property: string): string => {
				readCounts.set(property, (readCounts.get(property) ?? 0) + 1);
				return rawComputed.getPropertyValue(property);
			},
		} as unknown as CSSStyleDeclaration;

		const declarations = await styleDeclarations(
			paragraph,
			trackedComputed,
			false,
			false,
			mockRuntime(() => trackedComputed),
			new Map(),
		);
		expect(declarations).toContain("border-bottom-width:2px");
		expect(declarations).toContain("border-bottom-style:solid");
		expect(declarations).toContain("border-bottom-color:rgb(200, 10, 20)");
		expect(
			declarations.some((entry) => entry.startsWith("border-top-")),
		).toBe(false);
		expect(
			declarations.some((entry) => entry.startsWith("background")),
		).toBe(false);
		expect(
			declarations.some((entry) => entry.startsWith("border-collapse:")),
		).toBe(false);
		expect(
			declarations.some((entry) => entry.startsWith("border-spacing:")),
		).toBe(false);
		// Each side style/width is read at most once by pruning (+1 for the main property loop).
		expect(readCounts.get("border-top-style")).toBe(2);
		expect(readCounts.get("border-top-width")).toBe(2);
		// Bordered bottom edge short-circuits before reading border-bottom-width in pruning.
		expect(readCounts.get("border-bottom-style")).toBe(2);
		expect(readCounts.get("border-bottom-width")).toBe(1);
		// Background image/shorthand pruning reads once across all 4 background sub-properties (+1 main loop).
		expect(readCounts.get("background-image")).toBe(2);
		expect(readCounts.get("background")).toBe(2);
		// Table display check runs at most once across border-collapse and border-spacing (+1 main loop).
		expect(readCounts.get("display")).toBe(2);

		// nativeVisualStyleDeclarations reuses the pass-local tree predicate cache once per element
		// rather than walking ancestors on every CSS property inside keepStyle.
		const container = document.createElement("div");
		container.className = "easymde-math-inline";
		const katex = document.createElement("span");
		katex.className = "katex";
		const leaf = document.createElement("span");
		katex.append(leaf);
		container.append(katex);
		const predicates = createWechatTreePredicateCache();
		const isSvgSpy = vi.spyOn(predicates, "isSvgElement");
		const specialSpy = vi.spyOn(predicates, "supportsSpecialLayout");
		const nativeMeasured = declaration({
			display: "inline-block",
			color: "rgb(10, 20, 30)",
			position: "relative",
			"vertical-align": "baseline",
		});
		const nativeDecls = await nativeVisualStyleDeclarations(
			leaf,
			nativeMeasured,
			mockRuntime(() => nativeMeasured),
			new Map(),
			null,
			predicates,
		);
		expect(nativeDecls).toContain("display:inline-block");
		expect(nativeDecls).toContain("position:relative");
		expect(isSvgSpy).toHaveBeenCalledTimes(1);
		expect(specialSpy).toHaveBeenCalledTimes(1);
	});

	it("synchronizes interior SVG geometry property pruning across signatureStyleProperties and inlineStyles while skipping impossible SVG pseudo and defs rect queries", async () => {
		const preview = document.createElement("article");
		preview.setAttribute("data-easymde-preview-html-sink", "1");
		preview.innerHTML = [
			'<svg viewBox="0 0 100 50">',
			'<defs><linearGradient id="g"><stop offset="0%"></stop></linearGradient>',
			'<filter id="f"><feGaussianBlur stdDeviation="1"></feGaussianBlur></filter>',
			'<marker id="m"><path id="marker-path" d="M0 0L4 2"></path></marker>',
			"</defs>",
			"<title>Diagram</title>",
			'<g id="group"><rect id="box" width="20" height="10"></rect><circle r="1ch"/><path id="edge" d="M0 0H10"></path></g>',
			'<text id="label"><tspan id="span">Hi</tspan></text>',
			'<foreignObject width="40" height="20"><div id="fo-html">Label</div></foreignObject>',
			"</svg>",
		].join("");
		const svg = preview.querySelector("svg") as SVGSVGElement;
		const defs = preview.querySelector("defs") as Element;
		const stop = preview.querySelector("stop") as Element;
		const filter = preview.querySelector("filter") as Element;
		const feBlur = preview.querySelector("feGaussianBlur") as Element;
		const marker = preview.querySelector("marker") as Element;
		const markerPath = preview.querySelector("#marker-path") as Element;
		const title = preview.querySelector("title") as Element;
		const group = preview.querySelector("#group") as Element;
		const rect = preview.querySelector("#box") as Element;
		const path = preview.querySelector("#edge") as Element;
		const text = preview.querySelector("#label") as Element;
		const tspan = preview.querySelector("#span") as Element;
		const foreignObject = preview.querySelector("foreignObject") as Element;
		const foHtml = preview.querySelector("#fo-html") as HTMLElement;

		// Full SVG elements + HTML inside <foreignObject> retain HTML/text properties.
		for (const fullEl of [svg, text, tspan, foreignObject, foHtml]) {
			const sigProps = signatureStyleProperties(fullEl, false, false);
			const inlineProps = portableStyleProperties(fullEl, false, false);
			for (const prop of inlineProps) {
				expect(sigProps, `${fullEl.localName} signature covers ${prop}`).toContain(prop);
			}
			expect(sigProps).toContain("direction");
			expect(inlineProps).toContain("font-family");
			expect(inlineProps).toContain("padding-left");
			expect(inlineProps).toContain("flex-direction");
		}

		// Interior SVG geometry/defs elements prune HTML-only properties and stay synchronized.
		for (const geomEl of [defs, group, rect, path, marker, filter, stop]) {
			const sigProps = signatureStyleProperties(geomEl, false, false);
			const inlineProps = portableStyleProperties(geomEl, false, false);
			expect(new Set(sigProps).size).toBe(sigProps.length);
			expect(new Set(inlineProps).size).toBe(inlineProps.length);
			for (const prop of inlineProps) {
				expect(sigProps, `${geomEl.localName} signature covers ${prop}`).toContain(prop);
			}
			expect(sigProps).toContain("direction");
			for (const retained of [
				"display",
				"font-family",
				"font-size",
				"opacity",
				"color",
				"fill",
				"stroke",
				"stroke-width",
				"transform",
				"transform-origin",
				"visibility",
				"overflow",
				"margin-left",
				"filter",
				"clip-path",
			]) {
				expect(inlineProps, `${geomEl.localName} retains ${retained}`).toContain(retained);
				expect(sigProps, `${geomEl.localName} sig retains ${retained}`).toContain(retained);
			}
			for (const pruned of [
				"flex-direction",
				"justify-content",
				"padding-left",
				"border-top-width",
				"border-collapse",
				"list-style-type",
				"text-indent",
				"word-break",
				"overflow-wrap",
				"tab-size",
				"box-shadow",
				"background-color",
			]) {
				expect(inlineProps, `${geomEl.localName} prunes ${pruned}`).not.toContain(pruned);
				expect(sigProps, `${geomEl.localName} sig prunes ${pruned}`).not.toContain(pruned);
			}
			if ("stop" === geomEl.localName.toLowerCase()) {
				expect(inlineProps).toContain("stop-color");
				expect(sigProps).toContain("stop-color");
			} else {
				expect(inlineProps).not.toContain("stop-color");
				expect(sigProps).not.toContain("stop-color");
			}
		}

		// Track getComputedStyle pseudo calls, property read counts, and getBoundingClientRect calls.
		const pseudoCalls = new Map<Element, string[]>();
		const pathPropReads = new Map<string, number>();
		const rectSpies = new Map<Element, ReturnType<typeof vi.fn>>();
		for (const el of [svg, defs, stop, filter, feBlur, marker, markerPath, title, rect, path, foHtml]) {
			const spy = vi.fn(() => ({ width: 10, height: 10, top: 0, left: 0, right: 10, bottom: 10, x: 0, y: 0, toJSON: () => ({}) } as DOMRect));
			el.getBoundingClientRect = spy;
			rectSpies.set(el, spy);
		}
		let pathStroke = "rgb(10, 20, 30)";
		let rectFill = "rgb(40, 50, 60)";
		let rectWidth = "32px";
		let fontSize = "24px";
		let circleFontFamily = "monospace";
		const runtime = mockRuntime((element, pseudoElement) => {
			if (pseudoElement) {
				const list = pseudoCalls.get(element) ?? [];
				list.push(pseudoElement);
				pseudoCalls.set(element, list);
				return declaration({ content: "none" });
			}
			if (element === svg) {
				return declaration({ display: "inline", "font-family": "serif" });
			}
			if (element === path) {
				const base = declaration({
					display: "inline",
					fill: "none",
					stroke: pathStroke,
					opacity: "1",
					visibility: "visible",
					color: "rgb(0, 0, 0)",
					transform: "none",
				});
				return {
					getPropertyValue: (property: string): string => {
						pathPropReads.set(property, (pathPropReads.get(property) ?? 0) + 1);
						return base.getPropertyValue(property);
					},
				} as unknown as CSSStyleDeclaration;
			}
			if (element === rect) {
				return declaration({
					display: "inline",
					fill: rectFill,
					width: rectWidth,
					height: "12px",
					stroke: "none",
					opacity: "1",
					visibility: "visible",
				});
			}
			if (element === group) {
				return declaration({ display: "inline", "font-family": "serif", "font-size": fontSize });
			}
			if ("circle" === element.localName) {
				return declaration({ display: "inline", "font-family": circleFontFamily, "font-size": fontSize });
			}
			return declaration({ display: "block" });
		});

		const baselineSig = collectPreparedSignatures({ preview, runtime }).layout;
		// True SVG elements skip ::before/::after queries; HTML inside <foreignObject> keeps them.
		for (const svgEl of [svg, defs, group, rect, path, text, tspan, foreignObject]) {
			expect(pseudoCalls.get(svgEl), `${svgEl.localName} skips pseudo`).toBeUndefined();
		}
		expect(pseudoCalls.get(foHtml)).toEqual(["::before", "::after"]);

		// Each SVG marker property on <path> is read exactly once (no redundant svgMarkerDecisionSignature reads).
		expect(pathPropReads.get("stroke")).toBe(1);
		expect(pathPropReads.get("fill")).toBe(1);
		expect(pathPropReads.get("visibility")).toBe(1);
		expect(pathPropReads.get("transform")).toBe(1);

		// Non-rendered SVG defs/metadata elements skip getBoundingClientRect; rendered shapes keep it.
		for (const nonRendered of [defs, stop, filter, feBlur, marker, markerPath, title]) {
			expect(rectSpies.get(nonRendered), `${nonRendered.localName} skips rect`).not.toHaveBeenCalled();
		}
		expect(rectSpies.get(svg)).toHaveBeenCalledTimes(1);
		expect(rectSpies.get(path)).toHaveBeenCalledTimes(1);
		expect(rectSpies.get(rect)).toHaveBeenCalledTimes(1);

		// Mutating any retained SVG geometry property still invalidates signatures and changes inlineStyles.
		pathStroke = "rgb(200, 10, 20)";
		expect(collectPreparedSignatures({ preview, runtime }).layout).not.toBe(baselineSig);
		pathStroke = "rgb(10, 20, 30)";
		rectFill = "rgb(90, 80, 70)";
		expect(collectPreparedSignatures({ preview, runtime }).layout).not.toBe(baselineSig);
		const afterPaint = collectPreparedSignatures({ preview, runtime }).layout;
		rectWidth = "36px";
		const afterWidth = collectPreparedSignatures({ preview, runtime }).layout;
		expect(afterWidth).not.toBe(afterPaint);
		fontSize = "28px";
		const afterFontSize = collectPreparedSignatures({ preview, runtime }).layout;
		expect(afterFontSize).not.toBe(afterWidth);
		circleFontFamily = "sans-serif";
		expect(collectPreparedSignatures({ preview, runtime }).layout).not.toBe(afterFontSize);
		circleFontFamily = "monospace";

		// inlineStyles & inlineStylesSynchronously also skip SVG pseudo queries and keep <foreignObject> HTML pseudos.
		pseudoCalls.clear();
		const asyncClone = preview.cloneNode(true) as HTMLElement;
		await inlineStyles({
			cache: new Map(),
			clone: asyncClone,
			previewRoot: preview,
			root: true,
			runtime,
			source: preview,
			sourceRoot: preview,
		});
		for (const svgEl of [svg, defs, group, rect, path, text, tspan, foreignObject]) {
			expect(pseudoCalls.get(svgEl), `async inlineStyles ${svgEl.localName}`).toBeUndefined();
		}
		expect(pseudoCalls.get(foHtml)).toEqual(["::before", "::after"]);
		expect(asyncClone.querySelector("#box")?.getAttribute("style")).toContain("fill:rgb(90, 80, 70)");

		pseudoCalls.clear();
		const syncClone = preview.cloneNode(true) as HTMLElement;
		expect(
			inlineStylesSynchronously({
				clone: syncClone,
				previewRoot: preview,
				root: true,
				runtime,
				source: preview,
				sourceRoot: preview,
			}),
		).toBe(true);
		for (const svgEl of [svg, defs, group, rect, path, text, tspan, foreignObject]) {
			expect(pseudoCalls.get(svgEl), `sync inlineStyles ${svgEl.localName}`).toBeUndefined();
		}
		expect(pseudoCalls.get(foHtml)).toEqual(["::before", "::after"]);
		expect(syncClone.querySelector("#box")?.getAttribute("style")).toContain("fill:rgb(90, 80, 70)");
		for (const clone of [asyncClone, syncClone]) {
			const box = clone.querySelector("#box");
			expect(box?.getAttribute("width")).toBe("20");
			expect(box?.getAttribute("style")).toContain("width:36px");
			expect(box?.getAttribute("style")).toContain("height:12px");
			expect(clone.querySelector("svg")?.getAttribute("style")).toContain("font-family:serif");
			expect(clone.querySelector("#group")?.getAttribute("style")).toContain("font-size:28px");
			expect(clone.querySelector("#group")?.getAttribute("style")).toContain("font-family:serif");
			const circle = clone.querySelector("circle");
			expect(circle?.getAttribute("r")).toBe("1ch");
			expect(circle?.getAttribute("style")).toContain("font-size:28px");
			expect(circle?.getAttribute("style")).toContain("font-family:monospace");
		}
	});

	it.each([[1, false], [2, false], [1, true]])("keeps paired siblings when the source changes at yield %d (nested=%s)", async (insertAt, nested) => {
		const preview = document.createElement("article");
		const children = '<p id="first">First</p><p id="second">Second</p>';
		preview.innerHTML = nested ? `<section>${children}</section>` : children;
		const clone = preview.cloneNode(true) as HTMLElement;
		const parent = preview.querySelector("section") ?? preview;
		const first = parent.firstElementChild;
		const second = parent.lastElementChild;
		const inserted = document.createElement("p");
		let yields = 0;
		const yieldToBrowser: SerializationYield = Object.assign(async () => {
			if (++yields === insertAt) parent.insertBefore(inserted, second);
			if (yields === insertAt + 4) inserted.remove();
		}, { shouldYield: () => true });
		await inlineStyles({
			cache: new Map(), clone, previewRoot: preview, root: true, source: preview, yieldToBrowser,
			runtime: mockRuntime((element, pseudo) => declaration(pseudo ? { content: "none" } : {
				display: "block", color: element === first ? "red" : element === second ? "blue" : "green",
			})),
		});
		expect(parent.children).toHaveLength(2);
		expect(clone.querySelector("#first")?.getAttribute("style")).toContain("color:red");
		expect(clone.querySelector("#second")?.getAttribute("style")).toContain("color:blue");
	});

	it("memoizes getComputedStyle within one synchronous slice and clears across async yields so mid-yield mutations are detected", async () => {
		const preview = document.createElement("article");
		preview.setAttribute("data-easymde-preview-html-sink", "1");
		preview.innerHTML = [
			'<ul><li id="item-1">One</li><li id="item-2">Two</li></ul>',
			"<table><thead><tr><th>Head</th></tr></thead></table>",
			'<div class="easymde-math-inline"><span class="katex"><span class="katex-html"><span class="mord" id="math-leaf">x</span></span></span></div>',
		].join("");
		document.body.append(preview);
		const list = preview.querySelector("ul") as HTMLElement;
		const item = preview.querySelector("#item-1") as HTMLElement;
		const item2 = preview.querySelector("#item-2") as HTMLElement;
		const mathLeaf = preview.querySelector("#math-leaf") as HTMLElement;
		list.getBoundingClientRect = () =>
			({ width: 300, height: 24, top: 0, left: 0, right: 300, bottom: 24, x: 0, y: 0, toJSON: () => ({}) }) as DOMRect;

		let itemColor = "rgb(10, 10, 10)";
		const callCounts = new Map<Element, Map<string, number>>();
		const recordCall = (element: Element, pseudo?: string) => {
			let byPseudo = callCounts.get(element);
			if (!byPseudo) {
				byPseudo = new Map<string, number>();
				callCounts.set(element, byPseudo);
			}
			const key = pseudo ?? "";
			byPseudo.set(key, (byPseudo.get(key) ?? 0) + 1);
		};
		const countFor = (element: Element, pseudo = ""): number =>
			callCounts.get(element)?.get(pseudo) ?? 0;
		const runtime = mockRuntime((element, pseudoElement) => {
			recordCall(element, pseudoElement);
			if ("::marker" === pseudoElement) {
				return declaration({ content: "normal", "writing-mode": "horizontal-tb" });
			}
			if (pseudoElement) return declaration({ content: "none" });
			if (element === list) {
				return declaration({
					display: "block",
					direction: "ltr",
					"list-style-position": "outside",
					"list-style-type": "disc",
					"list-style-image": "none",
					"counter-reset": "none",
					"counter-increment": "none",
					"counter-set": "none",
					"padding-left": "0px",
					"padding-right": "0px",
					"writing-mode": "horizontal-tb",
				});
			}
			if (element === item) {
				return declaration({
					display: "list-item",
					direction: "ltr",
					"list-style-position": "outside",
					"list-style-type": "disc",
					"list-style-image": "none",
					"counter-reset": "none",
					"counter-increment": "none",
					"counter-set": "none",
					"writing-mode": "horizontal-tb",
					color: itemColor,
				});
			}
			if (element === item2) {
				return declaration({
					display: "list-item",
					direction: "ltr",
					"list-style-position": "outside",
					"list-style-type": "circle",
					"list-style-image": "none",
					"counter-reset": "none",
					"counter-increment": "none",
					"counter-set": "none",
					"writing-mode": "horizontal-tb",
					color: itemColor,
				});
			}
			return declaration({ display: "block", position: "static", transform: "none" });
		});

		const dimensionSemantics = createDimensionSemanticsContext(preview, preview, runtime);
		const table = preview.querySelector("table") as HTMLElement;
		try {
			// Within one synchronous collectPreparedSignatures pass, each element/pseudo is queried at most once
			// even though UL listMarkerSignature, LI inlineTextMarkerFreshnessSignature, nestedOrdinaryListProjection,
			// TABLE header/scroll/native-grid, and .katex-html mathOuterAllocationDecision all inspect overlapping nodes.
			callCounts.clear();
			const baseline = collectPreparedSignatures({
				preview,
				runtime,
				dimensionSemantics,
			});
			expect(countFor(item)).toBe(1);
			expect(countFor(item, "::before")).toBe(1);
			expect(countFor(item, "::after")).toBe(1);
			expect(countFor(list)).toBe(1);
			expect(countFor(table)).toBe(1);
			expect(countFor(mathLeaf)).toBe(1);

			// Across an async yield in collectPreparedSignaturesWithYield, the style cache MUST clear:
			// UL's listMarkerSignature pre-reads #item-1 during slice 1, then a yield occurs before visiting #item-1,
			// and #item-1's color mutates during that yield. Slice 2 must re-read #item-1 and detect the change.
			callCounts.clear();
			let visits = 0;
			const mutatingYield = Object.assign(
				vi.fn(async () => {
					itemColor = "rgb(200, 30, 40)";
				}),
				{
					shouldYield: () => {
						visits += 1;
						// Yield right after visiting <ul> (index 1, so visit #2) and before visiting <li id="item-1">.
						return 2 === visits;
					},
				},
			) as SerializationYield;
			const afterMidYieldMutation = await collectPreparedSignaturesWithYield({
				preview,
				runtime,
				dimensionSemantics,
				yieldToBrowser: mutatingYield,
			});
			expect(mutatingYield).toHaveBeenCalledTimes(1);
			expect(countFor(item)).toBe(2);
			expect(afterMidYieldMutation.layout).not.toBe(baseline.layout);

			// Verify inlineStyles also memoizes ::before across inlinePseudoPaintCapture + addPseudoElement
			// within one synchronous slice, and clears across yields so mid-yield mutations are reflected.
			itemColor = "rgb(10, 10, 10)";
			callCounts.clear();
			const cloneNoYield = preview.cloneNode(true) as HTMLElement;
			await inlineStyles({
				cache: new Map(),
				clone: cloneNoYield,
				inlinePseudoPaintCaptures: [],
				previewRoot: preview,
				root: true,
				runtime,
				source: preview,
				sourceRoot: preview,
			});
			expect(countFor(item)).toBe(1);
			expect(countFor(item, "::before")).toBe(1);

			// Mid-yield mutation during inlineStyles clears cache so #item-2 (pre-read during <ul>'s
			// applyNodeFidelity gutter scan) is re-read after yielding and picks up the updated color.
			itemColor = "rgb(10, 10, 10)";
			callCounts.clear();
			let yieldedAfterListCache = false;
			const inlineMutatingYield = Object.assign(
				vi.fn(async () => {
					expect(countFor(item2)).toBe(1);
					itemColor = "rgb(55, 66, 77)";
				}),
				{
					shouldYield: () => {
						if (!yieldedAfterListCache && countFor(item2) >= 1) {
							yieldedAfterListCache = true;
							return true;
						}
						return false;
					},
				},
			) as SerializationYield;
			const cloneWithYield = preview.cloneNode(true) as HTMLElement;
			await inlineStyles({
				cache: new Map(),
				clone: cloneWithYield,
				inlinePseudoPaintCaptures: [],
				previewRoot: preview,
				root: true,
				runtime,
				source: preview,
				sourceRoot: preview,
				yieldToBrowser: inlineMutatingYield,
			});
			expect(inlineMutatingYield).toHaveBeenCalledTimes(1);
			expect(countFor(item2)).toBe(2);
			expect(
				cloneWithYield.querySelector("#item-2")?.getAttribute("style"),
			).toContain("color:rgb(55, 66, 77)");
		} finally {
			dimensionSemantics.cleanup();
			preview.remove();
		}
	});

	it("invalidates slice style cache across cached BackgroundAssetCache awaits and validateTaskCheckboxSvgPaint async decodes", async () => {
		// 1. Cached BackgroundAssetCache await (no runtime.fetch call):
		const imageUrl = new URL("/assets/images/cached-bg.png", document.baseURI).href;
		const pendingAsset = deferred<string>();
		const assetLookupReached = deferred<void>();
		const bgCache = new Map<string, Promise<string>>([[imageUrl, pendingAsset.promise]]);
		const originalBgCacheGet = bgCache.get.bind(bgCache);
		bgCache.get = (key: string) => {
			if (key === imageUrl) assetLookupReached.resolve();
			return originalBgCacheGet(key);
		};
		const preview = document.createElement("article");
		preview.setAttribute("data-easymde-preview-html-sink", "1");
		preview.innerHTML = '<ul><li id="first">One</li><li id="second">Two</li></ul>';
		document.body.append(preview);
		const ul = preview.querySelector("ul") as HTMLElement;
		const first = preview.querySelector("#first") as HTMLElement;
		const second = preview.querySelector("#second") as HTMLElement;
		ul.getBoundingClientRect = () =>
			({ width: 300, height: 48, top: 0, left: 0, right: 300, bottom: 48, x: 0, y: 0, toJSON: () => ({}) }) as DOMRect;
		let secondColor = "rgb(10, 20, 30)";
		let secondStyleReads = 0;
		const fetchSpy = vi.fn();
		const bgRuntime = {
			...mockRuntime((element, pseudo) => {
				if ("::marker" === pseudo) return declaration({ content: "normal", "writing-mode": "horizontal-tb" });
				if (pseudo) return declaration({ content: "none" });
				if (element === ul) {
					return declaration({
						display: "block",
						direction: "ltr",
						"list-style-position": "outside",
						"list-style-type": "disc",
						"list-style-image": "none",
						"counter-reset": "none",
						"counter-increment": "none",
						"counter-set": "none",
						"padding-left": "0px",
						"padding-right": "0px",
						"writing-mode": "horizontal-tb",
					});
				}
				if (element === first) {
					return declaration({
						display: "list-item",
						direction: "ltr",
						"list-style-position": "outside",
						"list-style-type": "disc",
						"list-style-image": "none",
						"counter-reset": "none",
						"counter-increment": "none",
						"counter-set": "none",
						"writing-mode": "horizontal-tb",
						"background-image": `url("${imageUrl}")`,
						"background-repeat": "no-repeat",
						color: "rgb(1, 2, 3)",
					});
				}
				if (element === second) {
					secondStyleReads += 1;
					return declaration({
						display: "list-item",
						direction: "ltr",
						"list-style-position": "outside",
						"list-style-type": "circle",
						"list-style-image": "none",
						"counter-reset": "none",
						"counter-increment": "none",
						"counter-set": "none",
						"writing-mode": "horizontal-tb",
						color: secondColor,
					});
				}
				return declaration({ display: "block" });
			}),
			fetch: fetchSpy,
		};
		try {
			const clone = preview.cloneNode(true) as HTMLElement;
			const run = inlineStyles({
				cache: bgCache,
				clone,
				previewRoot: preview,
				root: true,
				runtime: bgRuntime,
				source: preview,
				sourceRoot: preview,
			});
			// UL's gutter scan pre-reads both #first (disc) and #second (circle, terminating the scan
			// without probing) before #first suspends on the cached asset lookup.
			await assetLookupReached.promise;
			expect(secondStyleReads).toBe(1);
			secondColor = "rgb(220, 40, 50)";
			pendingAsset.resolve("data:image/png;base64,iVBORw0KGgo=");
			await run;
			expect(fetchSpy).not.toHaveBeenCalled();
			expect(secondStyleReads).toBe(2);
			expect(clone.querySelector("#second")?.getAttribute("style")).toContain("color:rgb(220, 40, 50)");
		} finally {
			preview.remove();
		}

		// 2. validateTaskCheckboxSvgPaint async decode in addPseudoElement(::before):
		const taskPreview = document.createElement("article");
		taskPreview.setAttribute("data-easymde-preview-html-sink", "1");
		taskPreview.innerHTML =
			'<ul class="task-list"><li class="task-list-item"><input type="checkbox" class="easymde-task-checkbox" checked> Done</li></ul>';
		document.body.append(taskPreview);
		const checkbox = taskPreview.querySelector("input") as HTMLInputElement;
		const svgData = `url("data:image/svg+xml;utf8,${encodeURIComponent(
			'<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 12 12"><path d="M2 6L5 9L10 3" stroke="#fff" fill="none"/></svg>',
		)}")`;
		let checkboxStyleReads = 0;
		let afterColor = "rgb(11, 22, 33)";
		let imageDecodeStarted = false;
		const decodeDeferred = deferred<void>();
		const OriginalImage = globalThis.Image;
		const getContextSpy = vi
			.spyOn(HTMLCanvasElement.prototype, "getContext")
			.mockReturnValue({
				clearRect: vi.fn(),
				drawImage: vi.fn(),
				getImageData: () => ({
					data: new Uint8ClampedArray([255, 255, 255, 255]),
				}),
			} as unknown as CanvasRenderingContext2D);
		class StubDecodeImage {
			onload: (() => void) | null = null;
			onerror: (() => void) | null = null;
			naturalWidth = 12;
			naturalHeight = 12;
			set src(_value: string) {
				imageDecodeStarted = true;
				void decodeDeferred.promise.then(() => {
					this.onload?.();
				});
			}
			decode() {
				return Promise.resolve();
			}
		}
		Object.defineProperty(globalThis, "Image", {
			configurable: true,
			value: StubDecodeImage,
		});
		const taskRuntime = mockRuntime((element, pseudo) => {
			if (element === checkbox && "::before" === pseudo) {
				return declaration({
					content: svgData,
					display: "inline-block",
					width: "12px",
					height: "12px",
					visibility: "visible",
					opacity: "1",
				});
			}
			if (element === checkbox && "::after" === pseudo) {
				return declaration({
					content: '"✓"',
					display: "inline-block",
					color: afterColor,
					visibility: "visible",
					opacity: "1",
				});
			}
			if (pseudo) return declaration({ content: "none" });
			if (element === checkbox) {
				checkboxStyleReads += 1;
				return declaration({
					display: "inline-block",
					appearance: "none",
					"-webkit-appearance": "none",
					width: "14px",
					height: "14px",
				});
			}
			return declaration({ display: "block" });
		});
		try {
			const taskClone = taskPreview.cloneNode(true) as HTMLElement;
			replaceTaskListCheckboxClones(taskPreview, taskPreview, taskClone, taskRuntime);
			checkboxStyleReads = 0;
			const run = inlineStyles({
				cache: new Map(),
				clone: taskClone,
				inlinePseudoPaintCaptures: [],
				previewRoot: taskPreview,
				root: true,
				runtime: taskRuntime,
				source: taskPreview,
				sourceRoot: taskPreview,
			});
			await vi.waitFor(() => expect(imageDecodeStarted).toBe(true));
			// Before SVG decode completes, checkbox was read once into the slice cache.
			expect(checkboxStyleReads).toBe(1);
			afterColor = "rgb(99, 10, 200)";
			decodeDeferred.resolve();
			await run;
			// Clearing the slice cache immediately around validateTaskCheckboxSvgPaint forces
			// createPseudoMarker's subsequent runtime.getComputedStyle(checkbox) call to re-read.
			expect(checkboxStyleReads).toBeGreaterThanOrEqual(2);
			const markers = taskClone.querySelectorAll('span[aria-hidden="true"]');
			const afterMarker = Array.from(markers).find((el) => el.textContent === "✓");
			expect(afterMarker?.getAttribute("style")).toContain("color:rgb(99, 10, 200)");
		} finally {
			getContextSpy.mockRestore();
			Object.defineProperty(globalThis, "Image", {
				configurable: true,
				value: OriginalImage,
			});
			taskPreview.remove();
		}
	});

	it("resets tableNativeGridRulesScan across yields in both collectPreparedSignaturesWithYield and preparedDimensionGeometrySignatureWithYield", async () => {
		const preview = document.createElement("article");
		preview.setAttribute("data-easymde-preview-html-sink", "1");
		preview.innerHTML = [
			'<table id="t1"><thead><tr><th>H1</th></tr></thead><tbody><tr><td>A</td></tr></tbody></table>',
			'<table id="t2"><thead><tr><th>H2</th></tr></thead><tbody><tr><td>B</td></tr></tbody></table>',
		].join("");
		document.body.append(preview);
		const tableRect = { width: 335, height: 66, top: 0, left: 0, right: 335, bottom: 66, x: 0, y: 0, toJSON: () => ({}) } as DOMRect;
		preview.getBoundingClientRect = () => tableRect;
		for (const table of Array.from(preview.querySelectorAll("table"))) {
			table.getBoundingClientRect = () => tableRect;
		}
		for (const cell of Array.from(preview.querySelectorAll("th, td"))) {
			cell.getBoundingClientRect = () =>
				({ width: 335, height: 33, top: 0, left: 0, right: 335, bottom: 33, x: 0, y: 0, toJSON: () => ({}) }) as DOMRect;
		}
		const transparentPaint = {
			"background-color": "rgba(0, 0, 0, 0)",
			"background-image": "none",
			"border-top-style": "none",
			"border-right-style": "none",
			"border-bottom-style": "none",
			"border-left-style": "none",
			"border-top-width": "0px",
			"border-right-width": "0px",
			"border-bottom-width": "0px",
			"border-left-width": "0px",
			"border-radius": "0px",
			"border-top-left-radius": "0px",
			"border-top-right-radius": "0px",
			"border-bottom-right-radius": "0px",
			"border-bottom-left-radius": "0px",
			"box-shadow": "none",
			"padding-top": "0px",
			"padding-right": "0px",
			"padding-bottom": "0px",
			"padding-left": "0px",
		};
		const runtime = mockRuntime((element, pseudo) => {
			if (pseudo) {
				if ("TABLE" === element.tagName && "::before" === pseudo) {
					return declaration({
						...transparentPaint,
						"animation-name": "none",
						content: '""',
						display: "table-caption",
						"writing-mode": "horizontal-tb",
						height: "0px",
						"margin-top": "0px",
						"margin-right": "0px",
						"margin-bottom": "0px",
						"margin-left": "0px",
						width: "335px",
					});
				}
				return declaration({ content: "none" });
			}
			if ("TABLE" === element.tagName) {
				return declaration({
					...transparentPaint,
					"animation-name": "none",
					"border-collapse": "collapse",
					"border-spacing": "2px",
					display: "block",
					width: "100%",
					"max-width": "100%",
					"overflow-x": "auto",
					"overflow-y": "hidden",
					"table-layout": "auto",
					"container-type": "inline-size",
				});
			}
			if ("THEAD" === element.tagName || "TBODY" === element.tagName) {
				return declaration({ ...transparentPaint, display: "contents" });
			}
			if ("TR" === element.tagName) return declaration({ display: "table-row" });
			if ("TH" === element.tagName || "TD" === element.tagName) {
				return declaration({ display: "table-cell" });
			}
			return declaration({ display: "block" });
		});

		const dynamicStyle = document.createElement("style");
		try {
			// Baseline without the author cqi rule on table::before
			const baseline = collectPreparedSignatures({ preview, runtime, includeDimensionGeometry: true });

			// Yield right after visiting #t1 and insert the author stylesheet rule before visiting #t2.
			let checkCount = 0;
			const layoutYield = Object.assign(
				vi.fn(async () => {
					dynamicStyle.textContent = "table::before{width:100cqi}";
					document.head.append(dynamicStyle);
				}),
				{
					shouldYield: () => {
						checkCount += 1;
						return 2 === checkCount;
					},
				},
			) as SerializationYield;
			const afterLayoutYield = await collectPreparedSignaturesWithYield({
				preview,
				runtime,
				includeDimensionGeometry: true,
				yieldToBrowser: layoutYield,
			});
			expect(layoutYield).toHaveBeenCalledTimes(1);
			expect(afterLayoutYield.layout).not.toBe(baseline.layout);
			expect(afterLayoutYield.dimensionGeometry).not.toBe(baseline.dimensionGeometry);

			// Same invalidation for preparedDimensionGeometrySignatureWithYield
			dynamicStyle.remove();
			dynamicStyle.textContent = "";
			let geomChecks = 0;
			const geomYield = Object.assign(
				vi.fn(async () => {
					dynamicStyle.textContent = "table::before{width:100cqi}";
					document.head.append(dynamicStyle);
				}),
				{
					shouldYield: () => {
						geomChecks += 1;
						return 2 === geomChecks;
					},
				},
			) as SerializationYield;
			const afterGeomYield = await preparedDimensionGeometrySignatureWithYield(
				preview,
				runtime,
				geomYield,
				undefined,
				null,
			);
			expect(geomYield).toHaveBeenCalledTimes(1);
			expect(afterGeomYield).not.toBe(baseline.dimensionGeometry);
		} finally {
			dynamicStyle.remove();
			preview.remove();
		}
	});

	it("clears slice caches on wrapped.refresh() and shares PADDING_CASCADE_CACHE across wrapped passes via the canonical context", () => {
		const preview = document.createElement("article");
		preview.setAttribute("data-easymde-preview-html-sink", "1");
		preview.innerHTML = "<p id='target'>Text</p>";
		document.body.append(preview);
		const target = preview.querySelector("#target") as HTMLElement;
		let currentPadding = "12px";
		const runtime = mockRuntime((element, pseudo) => {
			if (pseudo) return declaration({ content: "none" });
			if (element === target || element.id === "target") {
				return declaration({ display: "block", "padding-left": currentPadding });
			}
			return declaration({ display: "block" });
		});
		const canonical = createDimensionSemanticsContext(preview, preview, runtime);
		try {
			const styleCache1 = createSliceComputedStyleCache(runtime);
			const slice1 = createSliceDimensionSemanticsCache(canonical, runtime, styleCache1);
			const styleCache2 = createSliceComputedStyleCache(runtime);
			const slice2 = createSliceDimensionSemanticsCache(canonical, runtime, styleCache2);
			if (!slice1.dimensionSemantics || !slice2.dimensionSemantics) {
				throw new Error("slice dimension semantics missing");
			}

			// Wrapped refresh() clears both slice WeakMaps and the backing styleCache.
			expect(
				slice1.dimensionSemantics.getComputedStyle(target)?.getPropertyValue("padding-left"),
			).toBe("12px");
			expect(
				styleCache1.getComputedStyle(target).getPropertyValue("padding-left"),
			).toBe("12px");
			currentPadding = "24px";
			// Cached within slice before refresh()
			expect(
				slice1.dimensionSemantics.getComputedStyle(target)?.getPropertyValue("padding-left"),
			).toBe("12px");
			// After refresh(), both slice1 and styleCache1 observe updated styles.
			slice1.dimensionSemantics.refresh();
			expect(
				slice1.dimensionSemantics.getComputedStyle(target)?.getPropertyValue("padding-left"),
			).toBe("24px");
			expect(
				styleCache1.getComputedStyle(target).getPropertyValue("padding-left"),
			).toBe("24px");

			// PADDING_CASCADE_CACHE is keyed by the canonical unwrapped context so separate
			// wrapped passes share one compiled index until refresh() bumps generation.
			const compile = vi.fn(() => ({ rules: [] }) as never);
			const firstIndex = getPaddingCascadeIndex(document, "padding-left", slice1.dimensionSemantics, compile);
			const secondIndex = getPaddingCascadeIndex(document, "padding-left", slice2.dimensionSemantics, compile);
			const thirdIndex = getPaddingCascadeIndex(document, "padding-left", canonical, compile);
			expect(compile).toHaveBeenCalledTimes(1);
			expect(secondIndex).toBe(firstIndex);
			expect(thirdIndex).toBe(firstIndex);

			// Refresh invalidates the shared cache entry cleanly.
			slice2.dimensionSemantics.refresh();
			getPaddingCascadeIndex(document, "padding-left", slice1.dimensionSemantics, compile);
			expect(compile).toHaveBeenCalledTimes(2);
		} finally {
			canonical.cleanup();
			preview.remove();
		}
	});
});
