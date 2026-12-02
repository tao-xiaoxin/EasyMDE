import {
	describe,
	expect,
	it,
	vi,
} from "vitest";

import type { SerializationYield } from "./wechat-clipboard-runtime";
import {
	declaration,
	mockStyleRuntime as mockRuntime,
} from "./wechat-clipboard-test-fixtures";
import { createDimensionSemanticsContext } from "./wechat-dimension-semantics";
import {
	collectPreparedSignatures,
	collectPreparedSignaturesWithYield,
} from "./wechat-fidelity-signature";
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
			'<g id="group"><rect id="box" width="20" height="10"></rect><path id="edge" d="M0 0H10"></path></g>',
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
		const runtime = mockRuntime((element, pseudoElement) => {
			if (pseudoElement) {
				const list = pseudoCalls.get(element) ?? [];
				list.push(pseudoElement);
				pseudoCalls.set(element, list);
				return declaration({ content: "none" });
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
					stroke: "none",
					opacity: "1",
					visibility: "visible",
				});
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

		// inlineStyles & inlineStylesSynchronously also skip SVG pseudo queries and keep <foreignObject> HTML pseudos.
		pseudoCalls.clear();
		const asyncClone = preview.cloneNode(true) as HTMLElement;
		await inlineStyles(
			preview,
			asyncClone,
			runtime.getComputedStyle,
			true,
			runtime,
			new Map(),
			preview,
			preview,
			null,
		);
		for (const svgEl of [svg, defs, group, rect, path, text, tspan, foreignObject]) {
			expect(pseudoCalls.get(svgEl), `async inlineStyles ${svgEl.localName}`).toBeUndefined();
		}
		expect(pseudoCalls.get(foHtml)).toEqual(["::before", "::after"]);
		expect(asyncClone.querySelector("#box")?.getAttribute("style")).toContain("fill:rgb(90, 80, 70)");

		pseudoCalls.clear();
		const syncClone = preview.cloneNode(true) as HTMLElement;
		expect(
			inlineStylesSynchronously(
				preview,
				syncClone,
				runtime.getComputedStyle,
				true,
				runtime,
				preview,
				preview,
				null,
			),
		).toBe(true);
		for (const svgEl of [svg, defs, group, rect, path, text, tspan, foreignObject]) {
			expect(pseudoCalls.get(svgEl), `sync inlineStyles ${svgEl.localName}`).toBeUndefined();
		}
		expect(pseudoCalls.get(foHtml)).toEqual(["::before", "::after"]);
		expect(syncClone.querySelector("#box")?.getAttribute("style")).toContain("fill:rgb(90, 80, 70)");
	});

	it("memoizes getComputedStyle within one synchronous slice and clears across async yields so mid-yield mutations are detected", async () => {
		const preview = document.createElement("article");
		preview.setAttribute("data-easymde-preview-html-sink", "1");
		preview.innerHTML = [
			"<ul><li id=\"item-1\">One</li></ul>",
			"<table><thead><tr><th>Head</th></tr></thead></table>",
			'<div class="easymde-math-inline"><span class="katex"><span class="katex-html"><span class="mord" id="math-leaf">x</span></span></span></div>',
		].join("");
		document.body.append(preview);
		const list = preview.querySelector("ul") as HTMLElement;
		const item = preview.querySelector("#item-1") as HTMLElement;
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
			await inlineStyles(
				preview,
				cloneNoYield,
				runtime.getComputedStyle,
				true,
				runtime,
				new Map(),
				preview,
				preview,
				null,
				null,
				undefined,
				undefined,
				null,
				undefined,
				undefined,
				undefined,
				[],
			);
			expect(countFor(item)).toBe(1);
			expect(countFor(item, "::before")).toBe(1);

			// Mid-yield mutation during inlineStyles clears cache so #item-1 picks up updated color.
			itemColor = "rgb(10, 10, 10)";
			callCounts.clear();
			let inlineYieldChecks = 0;
			const inlineMutatingYield = Object.assign(
				vi.fn(async () => {
					itemColor = "rgb(55, 66, 77)";
				}),
				{
					shouldYield: () => {
						inlineYieldChecks += 1;
						// Yield after <ul>'s styleDeclarations/applyNodeFidelity (which pre-read #item-1)
						// and before visiting #item-1.
						return 2 === inlineYieldChecks;
					},
				},
			) as SerializationYield;
			const cloneWithYield = preview.cloneNode(true) as HTMLElement;
			await inlineStyles(
				preview,
				cloneWithYield,
				runtime.getComputedStyle,
				true,
				runtime,
				new Map(),
				preview,
				preview,
				null,
				inlineMutatingYield,
				undefined,
				undefined,
				null,
				undefined,
				undefined,
				undefined,
				[],
			);
			expect(inlineMutatingYield).toHaveBeenCalledTimes(1);
			expect(
				cloneWithYield.querySelector("#item-1")?.getAttribute("style"),
			).toContain("color:rgb(55, 66, 77)");
		} finally {
			dimensionSemantics.cleanup();
			preview.remove();
		}
	});
});
