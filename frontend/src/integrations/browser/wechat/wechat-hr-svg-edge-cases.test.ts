import { readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { afterEach, describe, expect, it } from "vitest";
import {
	computedStyle,
	declaration,
	declaredStyleDeclarations,
	declaredStyleValue,
	installClipboardTestEnvironment,
	mockStyleRuntime,
} from "./wechat-clipboard-test-fixtures";
import { createDimensionSemanticsContext } from "./wechat-dimension-semantics";
import { collectPreparedSignatures } from "./wechat-fidelity-signature";
import { parseSafeStaticHrSvg } from "./wechat-hr-svg-background";
import { admitsSingleRowVerticalRepeat } from "./wechat-hr-svg-layout";
import {
	serializeClipboardPayload,
	serializeClipboardPayloadSynchronously,
} from "./wechat-portable-serialization";

const connectedPreviews: HTMLElement[] = [];

function svgBgUrl(svg: string): string {
	return `url("data:image/svg+xml;utf8,${encodeURIComponent(svg)}")`;
}

function buildPreviewWithHr(
	hrStyles: Record<string, string>,
	options?: Readonly<{
		hrRectWidth?: number;
		hrRectHeight?: number;
		previewRectWidth?: number;
	}>,
) {
	const preview = document.createElement("article");
	preview.setAttribute("data-easymde-preview-html-sink", "1");
	preview.innerHTML = "<p>Before</p><hr><p>After</p>";
	Object.defineProperty(preview, "innerText", {
		configurable: true,
		value: "Before\n\nAfter",
	});
	if (options?.previewRectWidth) {
		preview.getBoundingClientRect = () =>
			({
				width: options.previewRectWidth,
				height: 400,
				top: 0,
				left: 0,
				right: options.previewRectWidth,
				bottom: 400,
				x: 0,
				y: 0,
				toJSON: () => ({}),
			}) as DOMRect;
	}
	const hr = preview.querySelector("hr");
	if (hr && (options?.hrRectWidth || options?.hrRectHeight)) {
		const w = options.hrRectWidth ?? 0;
		const h = options.hrRectHeight ?? 0;
		hr.getBoundingClientRect = () =>
			({
				width: w,
				height: h,
				top: 0,
				left: 0,
				right: w,
				bottom: h,
				x: 0,
				y: 0,
				toJSON: () => ({}),
			}) as DOMRect;
	}
	document.body.append(preview);
	connectedPreviews.push(preview);
	const resolver = (element: Element, pseudoElement?: string) => {
		if (!pseudoElement && "HR" === element.tagName) {
			return declaration({
				display: "block",
				visibility: "visible",
				opacity: "1",
				"box-sizing": "content-box",
				"border-top-width": "0px",
				"border-top-style": "none",
				"border-right-width": "0px",
				"border-right-style": "none",
				"border-bottom-width": "0px",
				"border-bottom-style": "none",
				"border-left-width": "0px",
				"border-left-style": "none",
				...hrStyles,
			});
		}
		return computedStyle(element, pseudoElement);
	};
	return { preview, resolver };
}

describe("wechat-hr-svg edge cases and regressions", () => {
	installClipboardTestEnvironment();
	afterEach(() => {
		while (connectedPreviews.length > 0) {
			connectedPreviews.pop()?.remove();
		}
	});

	describe("sanitizer opacity precision and polyline/polygon paint area", () => {
		it.each([
			[
				"stroke-opacity",
				'<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 20 10"><line x1="0" y1="5" x2="20" y2="5" fill="none" stroke="#19c8b9" stroke-width="2" stroke-opacity=".004"/></svg>',
				"stroke-opacity",
				"0.004",
			],
			[
				"fill-opacity",
				'<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 20 10"><rect x="0" y="0" width="20" height="10" fill="#19c8b9" fill-opacity=".004"/></svg>',
				"fill-opacity",
				"0.004",
			],
			[
				"opacity",
				'<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 20 10"><rect x="0" y="0" width="20" height="10" fill="#19c8b9" opacity=".004"/></svg>',
				"opacity",
				"0.004",
			],
		] as const)(
			"preserves small positive %s at round-trip precision without rounding to zero",
			(_label, svg, attr, expected) => {
				const parsed = parseSafeStaticHrSvg(svgBgUrl(svg), document);
				expect(parsed).not.toBeNull();
				const attrs = Object.fromEntries(parsed?.children[0]?.attributes ?? []);
				expect(attrs[attr]).toBe(expected);
			},
		);

		it("still rejects exact zero opacity when no other visible paint exists", () => {
			for (const svg of [
				'<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 20 10"><line x1="0" y1="5" x2="20" y2="5" fill="none" stroke="#19c8b9" stroke-width="2" stroke-opacity="0"/></svg>',
				'<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 20 10"><rect x="0" y="0" width="20" height="10" fill="#19c8b9" fill-opacity="0"/></svg>',
				'<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 20 10"><rect x="0" y="0" width="20" height="10" fill="#19c8b9" opacity="0"/></svg>',
			]) {
				expect(parseSafeStaticHrSvg(svgBgUrl(svg), document)).toBeNull();
			}
		});

		it("rejects fill-only two-point or collinear polylines/polygons while accepting stroked distinct segments and non-collinear fills", () => {
			// Fill-only two-point polyline (default black fill, no stroke) encloses no area
			expect(
				parseSafeStaticHrSvg(
					svgBgUrl(
						'<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 20 10"><polyline points="0,5 20,5"/></svg>',
					),
					document,
				),
			).toBeNull();
			// Fill-only explicit fill two-point polyline
			expect(
				parseSafeStaticHrSvg(
					svgBgUrl(
						'<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 20 10"><polyline points="0,5 20,5" fill="#19c8b9"/></svg>',
					),
					document,
				),
			).toBeNull();
			// Fill-only three collinear points
			expect(
				parseSafeStaticHrSvg(
					svgBgUrl(
						'<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 20 10"><polyline points="0,5 10,5 20,5" fill="#19c8b9"/></svg>',
					),
					document,
				),
			).toBeNull();
			// Degenerate zero-length two-point stroked polyline
			expect(
				parseSafeStaticHrSvg(
					svgBgUrl(
						'<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 20 10"><polyline points="5,5 5,5" fill="none" stroke="#19c8b9" stroke-width="2"/></svg>',
					),
					document,
				),
			).toBeNull();
			// Fill-only collinear polygon
			expect(
				parseSafeStaticHrSvg(
					svgBgUrl(
						'<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 20 10"><polygon points="0,5 10,5 20,5" fill="#19c8b9"/></svg>',
					),
					document,
				),
			).toBeNull();

			// Two distinct points with visible stroke: accepted
			expect(
				parseSafeStaticHrSvg(
					svgBgUrl(
						'<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 20 10"><polyline points="0,5 20,5" fill="none" stroke="#19c8b9" stroke-width="2"/></svg>',
					),
					document,
				),
			).not.toBeNull();
			// Three non-collinear points with fill only: accepted
			expect(
				parseSafeStaticHrSvg(
					svgBgUrl(
						'<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 20 10"><polyline points="0,10 10,2 20,10" fill="#19c8b9"/></svg>',
					),
					document,
				),
			).not.toBeNull();
			// Three collinear points with visible stroke on polygon: accepted
			expect(
				parseSafeStaticHrSvg(
					svgBgUrl(
						'<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 20 10"><polygon points="0,5 10,5 20,5" fill="none" stroke="#19c8b9" stroke-width="2"/></svg>',
					),
					document,
				),
			).not.toBeNull();
		});

		it("admits zero-length coincident polylines/polygons with round or square stroke-linecap (own or inherited) and rejects butt or fill-only", async () => {
			// ① Coincident two-point polyline with own stroke-linecap="round"
			const ownRoundSvg =
				'<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 16 16"><polyline points="8,8 8,8" fill="none" stroke="#900" stroke-width="6" stroke-linecap="round"/></svg>';
			expect(parseSafeStaticHrSvg(svgBgUrl(ownRoundSvg), document)).not.toBeNull();

			// ① Coincident two-point polyline inheriting stroke-linecap="round" from <g> and <svg>
			const inheritedGroupRoundSvg =
				'<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 16 16"><g stroke-linecap="round"><polyline points="8,8 8,8" fill="none" stroke="#900" stroke-width="6"/></g></svg>';
			expect(
				parseSafeStaticHrSvg(svgBgUrl(inheritedGroupRoundSvg), document),
			).not.toBeNull();
			const inheritedRootRoundSvg =
				'<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 16 16" stroke-linecap="round"><polyline points="8,8 8,8" fill="none" stroke="#900" stroke-width="6"/></svg>';
			expect(
				parseSafeStaticHrSvg(svgBgUrl(inheritedRootRoundSvg), document),
			).not.toBeNull();

			// Verify full serialization exports SVG for both own and <g>-inherited round linecap
			for (const markup of [ownRoundSvg, inheritedGroupRoundSvg]) {
				const { preview, resolver } = buildPreviewWithHr(
					{
						width: "120px",
						height: "16px",
						"background-image": svgBgUrl(markup),
						"background-size": "16px 16px",
						"background-repeat": "no-repeat",
						"background-position": "center",
					},
					{ hrRectWidth: 120, hrRectHeight: 16 },
				);
				const runtime = mockStyleRuntime(resolver);
				const payload = await serializeClipboardPayload(
					preview,
					runtime,
					new Map(),
				);
				expect(
					serializeClipboardPayloadSynchronously(preview, runtime)?.html,
				).toBe(payload.html);
				const holder = document.createElement("div");
				holder.innerHTML = payload.html;
				expect(holder.querySelector("hr")).toBeNull();
				expect(holder.querySelectorAll("svg")).toHaveLength(1);
				expect(holder.querySelector("polyline")?.getAttribute("points")).toBe(
					"8 8 8 8",
				);
			}

			// ② Coincident two-point polyline and three-point polygon with stroke-linecap="square" / "round"
			expect(
				parseSafeStaticHrSvg(
					svgBgUrl(
						'<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 16 16"><polyline points="8,8 8,8" fill="none" stroke="#900" stroke-width="6" stroke-linecap="square"/></svg>',
					),
					document,
				),
			).not.toBeNull();
			expect(
				parseSafeStaticHrSvg(
					svgBgUrl(
						'<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 16 16"><g stroke-linecap="square"><polygon points="8,8 8,8 8,8" fill="none" stroke="#900" stroke-width="6"/></g></svg>',
					),
					document,
				),
			).not.toBeNull();

			// ③ Coincident two-point polyline with default butt (no stroke-linecap) or explicit butt override -> rejected
			expect(
				parseSafeStaticHrSvg(
					svgBgUrl(
						'<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 16 16"><polyline points="8,8 8,8" fill="none" stroke="#900" stroke-width="6"/></svg>',
					),
					document,
				),
			).toBeNull();
			expect(
				parseSafeStaticHrSvg(
					svgBgUrl(
						'<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 16 16"><g stroke-linecap="round"><polyline points="8,8 8,8" fill="none" stroke="#900" stroke-width="6" stroke-linecap="butt"/></g></svg>',
					),
					document,
				),
			).toBeNull();

			// ④ Fill-only two-point polyline (even with stroke-linecap="round") -> remains rejected
			expect(
				parseSafeStaticHrSvg(
					svgBgUrl(
						'<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 16 16"><polyline points="0,8 16,8" fill="#900" stroke-linecap="round"/></svg>',
					),
					document,
				),
			).toBeNull();
		});
	});

	describe("single-auto intrinsic ratio and explicit slice viewports", () => {
		it.each([
			["100px auto", "100", "10"],
			["100px", "100", "10"],
			["auto 10px", "100", "10"],
		] as const)(
			"uses the SVG intrinsic aspect ratio for background-size: %s",
			async (bgSize, expectedW, expectedH) => {
				const svgMarkup =
					'<svg xmlns="http://www.w3.org/2000/svg" width="200" height="20" viewBox="0 0 20 20" preserveAspectRatio="none"><rect width="20" height="20" fill="#19c8b9"/></svg>';
				const { preview, resolver } = buildPreviewWithHr(
					{
						width: "200px",
						height: "20px",
						"background-image": svgBgUrl(svgMarkup),
						"background-size": bgSize,
						"background-repeat": "no-repeat",
						"background-position": "center",
					},
					{ hrRectWidth: 200, hrRectHeight: 20 },
				);
				const runtime = mockStyleRuntime(resolver);
				const payload = await serializeClipboardPayload(
					preview,
					runtime,
					new Map(),
				);
				expect(
					serializeClipboardPayloadSynchronously(preview, runtime)?.html,
				).toBe(payload.html);
				const holder = document.createElement("div");
				holder.innerHTML = payload.html;
				expect(holder.querySelector("hr")).toBeNull();
				const svg = holder.querySelector("svg");
				expect(svg?.getAttribute("width")).toBe(expectedW);
				expect(svg?.getAttribute("height")).toBe(expectedH);
				expect(svg?.getAttribute("preserveAspectRatio")).toBe("none");
			},
		);

		it("preserves the letterboxed intrinsic viewport for single-auto sizing with meet alignment", async () => {
			const svgMarkup =
				'<svg xmlns="http://www.w3.org/2000/svg" width="200" height="20" viewBox="0 0 20 20" preserveAspectRatio="xMinYMid meet"><rect width="20" height="20" fill="#19c8b9"/></svg>';
			const { preview, resolver } = buildPreviewWithHr(
				{
					width: "200px",
					height: "20px",
					"background-image": svgBgUrl(svgMarkup),
					"background-size": "100px auto",
					"background-repeat": "no-repeat",
					"background-position": "center",
				},
				{ hrRectWidth: 200, hrRectHeight: 20 },
			);
			const runtime = mockStyleRuntime(resolver);
			const payload = await serializeClipboardPayload(
				preview,
				runtime,
				new Map(),
			);
			const holder = document.createElement("div");
			holder.innerHTML = payload.html;
			const svg = holder.querySelector("svg");
			expect(svg?.getAttribute("width")).toBe("100");
			expect(svg?.getAttribute("height")).toBe("10");
			expect(svg?.getAttribute("preserveAspectRatio")).toBe("xMinYMid meet");
		});

		it("falls back to viewBox aspect ratio for single-auto sizing when intrinsic dimensions are absent", async () => {
			const svgMarkup =
				'<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 20 20" preserveAspectRatio="none"><rect width="20" height="20" fill="#19c8b9"/></svg>';
			const { preview, resolver } = buildPreviewWithHr(
				{
					width: "200px",
					height: "100px",
					"background-image": svgBgUrl(svgMarkup),
					"background-size": "100px auto",
					"background-repeat": "no-repeat",
					"background-position": "center",
				},
				{ hrRectWidth: 200, hrRectHeight: 100 },
			);
			const payload = await serializeClipboardPayload(
				preview,
				mockStyleRuntime(resolver),
				new Map(),
			);
			const holder = document.createElement("div");
			holder.innerHTML = payload.html;
			const svg = holder.querySelector("svg");
			expect(svg?.getAttribute("width")).toBe("100");
			expect(svg?.getAttribute("height")).toBe("100");
		});

		it("preserves the full explicit slot viewport for preserveAspectRatio slice dividers", async () => {
			const sliceSvg =
				'<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 20 20" preserveAspectRatio="xMidYMid slice"><rect width="20" height="20" fill="#19c8b9"/></svg>';
			const { preview, resolver } = buildPreviewWithHr(
				{
					width: "240px",
					height: "18px",
					"background-image": svgBgUrl(sliceSvg),
					"background-size": "80px 18px",
					"background-repeat": "no-repeat",
					"background-position": "center",
				},
				{ hrRectWidth: 240, hrRectHeight: 18 },
			);
			const runtime = mockStyleRuntime(resolver);
			const payload = await serializeClipboardPayload(
				preview,
				runtime,
				new Map(),
			);
			expect(
				serializeClipboardPayloadSynchronously(preview, runtime)?.html,
			).toBe(payload.html);
			const holder = document.createElement("div");
			holder.innerHTML = payload.html;
			const svg = holder.querySelector("svg");
			expect(svg?.getAttribute("width")).toBe("80");
			expect(svg?.getAttribute("height")).toBe("18");
			expect(svg?.getAttribute("preserveAspectRatio")).toBe("xMidYMid slice");

			const { preview: repeatPreview, resolver: repeatResolver } =
				buildPreviewWithHr(
					{
						width: "240px",
						height: "18px",
						"background-image": svgBgUrl(sliceSvg),
						"background-size": "80px 18px",
						"background-repeat": "repeat-x",
						"background-position": "left center",
					},
					{ hrRectWidth: 240, hrRectHeight: 18 },
				);
			const repeatPayload = await serializeClipboardPayload(
				repeatPreview,
				mockStyleRuntime(repeatResolver),
				new Map(),
			);
			const repeatHolder = document.createElement("div");
			repeatHolder.innerHTML = repeatPayload.html;
			const tiles = repeatHolder.querySelectorAll("svg");
			expect(tiles).toHaveLength(3);
			for (const tile of Array.from(tiles)) {
				expect(tile.getAttribute("width")).toBe("80");
				expect(tile.getAttribute("height")).toBe("18");
				expect(tile.getAttribute("style")).toContain("flex:0 0 auto");
			}
		});
	});

	describe("vertical background positioning area and repeat admission", () => {
		const squareSvg = svgBgUrl(
			'<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 18 18"><rect width="18" height="18" fill="#19c8b9"/></svg>',
		);

		it("rejects vertical repeat when content-box vertical padding makes the background positioning area taller than one tile", async () => {
			const { preview, resolver } = buildPreviewWithHr(
				{
					width: "100px",
					height: "18px",
					"box-sizing": "content-box",
					"padding-top": "9px",
					"padding-bottom": "9px",
					"background-image": squareSvg,
					"background-size": "18px 18px",
					"background-repeat": "no-repeat repeat",
					"background-position": "center",
				},
				{ hrRectWidth: 100, hrRectHeight: 36 },
			);
			const runtime = mockStyleRuntime(resolver);
			const payload = await serializeClipboardPayload(
				preview,
				runtime,
				new Map(),
			);
			expect(
				serializeClipboardPayloadSynchronously(preview, runtime)?.html,
			).toBe(payload.html);
			const holder = document.createElement("div");
			holder.innerHTML = payload.html;
			expect(holder.querySelector("svg")).toBeNull();
			expect(holder.querySelector("hr")).not.toBeNull();
		});

		it("rejects vertical repeat when background-origin is content-box but default border-box clip paints repeated rows into padding", async () => {
			const { preview, resolver } = buildPreviewWithHr(
				{
					width: "100px",
					height: "18px",
					"box-sizing": "content-box",
					"padding-top": "9px",
					"padding-bottom": "9px",
					"background-origin": "content-box",
					"background-image": squareSvg,
					"background-size": "18px 18px",
					"background-repeat": "no-repeat repeat",
					"background-position": "center",
				},
				{ hrRectWidth: 100, hrRectHeight: 36 },
			);
			const payload = await serializeClipboardPayload(
				preview,
				mockStyleRuntime(resolver),
				new Map(),
			);
			const holder = document.createElement("div");
			holder.innerHTML = payload.html;
			expect(holder.querySelector("svg")).toBeNull();
			expect(holder.querySelector("hr")).not.toBeNull();
		});

		it("admits vertical repeat when both background-origin and background-clip restrict painting to the 18px content box, and when unpadded", async () => {
			const { preview: clippedPreview, resolver: clippedResolver } =
				buildPreviewWithHr(
					{
						width: "100px",
						height: "18px",
						"box-sizing": "content-box",
						"padding-top": "9px",
						"padding-bottom": "9px",
						"background-origin": "content-box",
						"background-clip": "content-box",
						"background-image": squareSvg,
						"background-size": "18px 18px",
						"background-repeat": "no-repeat repeat",
						"background-position": "center",
					},
					{ hrRectWidth: 100, hrRectHeight: 36 },
				);
			const clippedPayload = await serializeClipboardPayload(
				clippedPreview,
				mockStyleRuntime(clippedResolver),
				new Map(),
			);
			const clippedHolder = document.createElement("div");
			clippedHolder.innerHTML = clippedPayload.html;
			expect(clippedHolder.querySelector("hr")).toBeNull();
			expect(clippedHolder.querySelectorAll("svg")).toHaveLength(1);

			const { preview: unpaddedPreview, resolver: unpaddedResolver } =
				buildPreviewWithHr(
					{
						width: "100px",
						height: "18px",
						"box-sizing": "content-box",
						"padding-top": "0px",
						"padding-bottom": "0px",
						"background-image": squareSvg,
						"background-size": "18px 18px",
						"background-repeat": "no-repeat repeat",
						"background-position": "center",
					},
					{ hrRectWidth: 100, hrRectHeight: 18 },
				);
			const unpaddedPayload = await serializeClipboardPayload(
				unpaddedPreview,
				mockStyleRuntime(unpaddedResolver),
				new Map(),
			);
			const unpaddedHolder = document.createElement("div");
			unpaddedHolder.innerHTML = unpaddedPayload.html;
			expect(unpaddedHolder.querySelector("hr")).toBeNull();
			expect(unpaddedHolder.querySelectorAll("svg")).toHaveLength(1);
		});

		it("preserves content-box on padded percentage-width <hr> so height:18px does not collapse to 0px under border-box", async () => {
			const { preview, resolver } = buildPreviewWithHr(
				{
					display: "block",
					position: "static",
					float: "none",
					width: "70%",
					"min-width": "auto",
					"max-width": "none",
					height: "18px",
					"min-height": "auto",
					"max-height": "none",
					"padding-top": "9px",
					"padding-right": "10px",
					"padding-bottom": "9px",
					"padding-left": "10px",
					"box-sizing": "content-box",
					"background-origin": "content-box",
					"background-clip": "content-box",
					"background-image": squareSvg,
					"background-size": "18px 18px",
					"background-repeat": "no-repeat repeat",
					"background-position": "center",
				},
				{ hrRectWidth: 478.5, hrRectHeight: 36, previewRectWidth: 655 },
			);
			const runtime = mockStyleRuntime(resolver);
			const asyncPayload = await serializeClipboardPayload(
				preview,
				runtime,
				new Map(),
			);
			const syncPayload = serializeClipboardPayloadSynchronously(
				preview,
				runtime,
			);
			expect(syncPayload).toEqual(asyncPayload);

			const holder = document.createElement("div");
			holder.innerHTML = asyncPayload.html;
			expect(holder.querySelector("hr")).toBeNull();
			const divider = holder.querySelector("section > section");
			expect(divider).not.toBeNull();
			expect(divider?.querySelectorAll("svg")).toHaveLength(1);

			const dividerEl = divider as Element;
			const boxSizingDecls = declaredStyleDeclarations(dividerEl, "box-sizing");
			expect(boxSizingDecls).toHaveLength(1);
			expect(boxSizingDecls[0]?.value).toBe("content-box");
			expect(boxSizingDecls[0]?.important).toBe(true);
			expect(dividerEl.getAttribute("style")).not.toContain(
				"box-sizing:border-box",
			);
			expect(declaredStyleValue(dividerEl, "height")).toBe("18px");
			expect(declaredStyleValue(dividerEl, "padding-top")).toBe("9px");
			expect(declaredStyleValue(dividerEl, "padding-bottom")).toBe("9px");
			expect(declaredStyleValue(dividerEl, "padding-left")).toBe("10px");
			expect(declaredStyleValue(dividerEl, "padding-right")).toBe("10px");
			expect(declaredStyleValue(dividerEl, "width")).toBe("70%");
			expect(declaredStyleValue(dividerEl, "max-width")).toBe("100%");
			expect(declaredStyleValue(dividerEl, "overflow")).toBe("hidden");
		});

		it("preserves a centered no-repeat SVG on a symmetrically padded content-box <hr> under default padding-box origin, while rejecting asymmetric, clipped, or multi-row padded cases", async () => {
			// Exact Review #1 regression: width:70%; height:18px; padding:9px 10px;
			// box-sizing:content-box; background-size:18px 18px; center no-repeat;
			// default background-origin:padding-box / background-clip:border-box.
			for (const [previewWidth, hrRectWidth] of [
				[600, 440],
				[360, 272],
			] as const) {
				const { preview, resolver } = buildPreviewWithHr(
					{
						display: "block",
						position: "static",
						float: "none",
						width: "70%",
						"min-width": "auto",
						"max-width": "none",
						height: "18px",
						"min-height": "auto",
						"max-height": "none",
						"padding-top": "9px",
						"padding-right": "10px",
						"padding-bottom": "9px",
						"padding-left": "10px",
						"box-sizing": "content-box",
						"background-origin": "padding-box",
						"background-clip": "border-box",
						"background-image": squareSvg,
						"background-size": "18px 18px",
						"background-repeat": "no-repeat",
						"background-position": "50% 50%",
					},
					{ hrRectWidth, hrRectHeight: 36, previewRectWidth: previewWidth },
				);
				const runtime = mockStyleRuntime(resolver);
				const asyncPayload = await serializeClipboardPayload(
					preview,
					runtime,
					new Map(),
				);
				const syncPayload = serializeClipboardPayloadSynchronously(
					preview,
					runtime,
				);
				expect(syncPayload).toEqual(asyncPayload);

				const holder = document.createElement("div");
				holder.innerHTML = asyncPayload.html;
				expect(holder.querySelector("hr")).toBeNull();
				const divider = holder.querySelector("section > section");
				expect(divider).not.toBeNull();
				expect(divider?.querySelectorAll("svg")).toHaveLength(1);
				expect(divider?.querySelector("svg")?.getAttribute("width")).toBe("18");
				expect(divider?.querySelector("svg")?.getAttribute("height")).toBe(
					"18",
				);
				expect(declaredStyleValue(divider as Element, "box-sizing")).toBe(
					"content-box",
				);
				expect(declaredStyleValue(divider as Element, "height")).toBe("18px");
				expect(declaredStyleValue(divider as Element, "align-items")).toBe(
					"center",
				);
				expect(declaredStyleValue(divider as Element, "justify-content")).toBe(
					"center",
				);
			}

			// Reject padded cases whose background cannot be faithfully projected
			// into the flex content box: asymmetric vertical padding, oversized tile,
			// top-aligned into top padding, vertical repeat into padding, or
			// horizontal repeat into horizontal padding.
			const rejectedOverrides: ReadonlyArray<
				readonly [string, Record<string, string>]
			> = [
				[
					"asymmetric vertical padding",
					{ "padding-top": "4px", "padding-bottom": "14px" },
				],
				[
					"asymmetric horizontal padding",
					{ "padding-left": "4px", "padding-right": "16px" },
				],
				["tile taller than content height", { "background-size": "24px 24px" }],
				["top-aligned into top padding", { "background-position": "50% 0%" }],
				[
					"left-aligned into left padding",
					{ "background-position": "0% 50%" },
				],
				[
					"vertical repeat into padding",
					{ "background-repeat": "no-repeat repeat" },
				],
				[
					"horizontal repeat into padding",
					{ "background-repeat": "repeat-x" },
				],
			];
			for (const [_label, override] of rejectedOverrides) {
				const { preview, resolver } = buildPreviewWithHr(
					{
						display: "block",
						position: "static",
						float: "none",
						width: "70%",
						"min-width": "auto",
						"max-width": "none",
						height: "18px",
						"min-height": "auto",
						"max-height": "none",
						"padding-top": "9px",
						"padding-right": "10px",
						"padding-bottom": "9px",
						"padding-left": "10px",
						"box-sizing": "content-box",
						"background-origin": "padding-box",
						"background-clip": "border-box",
						"background-image": squareSvg,
						"background-size": "18px 18px",
						"background-repeat": "no-repeat",
						"background-position": "50% 50%",
						...override,
					},
					{ hrRectWidth: 440, hrRectHeight: 36, previewRectWidth: 600 },
				);
				const payload = await serializeClipboardPayload(
					preview,
					mockStyleRuntime(resolver),
					new Map(),
				);
				const holder = document.createElement("div");
				holder.innerHTML = payload.html;
				expect(holder.querySelector("svg")).toBeNull();
				expect(holder.querySelector("hr")).not.toBeNull();
			}
		});

		it("applies symmetric epsilon tolerance for vertical space height checks and rejects vertical round repeat", () => {
			const baseParams = {
				repeatX: "no-repeat" as const,
				repeatY: "space" as const,
				verticalBoxes: {
					contentSize: 18,
					positioningSize: 18,
					paintingSize: 19,
					paddingStart: 0,
					paddingEnd: 0,
					borderStart: 0.5,
					borderEnd: 0.5,
					originStartInset: 0,
					originEndInset: 0,
					clipStartInset: 0.5,
					clipEndInset: 0.5,
				},
				tile: {
					slotWidth: 18,
					slotHeight: 18 + 1e-12,
					graphicWidth: 18,
					graphicHeight: 18 + 1e-12,
					usesIntrinsicFit: false,
					widthDependent: false,
				},
				positionY: "center",
				hasYOffset: false,
				singleSpacedColumn: false,
				exactSingleColumn: true,
				verticalPadding: false,
				intrinsicLetterbox: false,
			};
			expect(admitsSingleRowVerticalRepeat(baseParams)).toBe(true);
			expect(
				admitsSingleRowVerticalRepeat({
					...baseParams,
					tile: {
						...baseParams.tile,
						slotHeight: 18 + 1e-6,
						graphicHeight: 18 + 1e-6,
					},
				}),
			).toBe(false);
			expect(
				admitsSingleRowVerticalRepeat({
					...baseParams,
					repeatY: "round",
					verticalBoxes: {
						contentSize: 18,
						positioningSize: 18,
						paintingSize: 18,
						paddingStart: 0,
						paddingEnd: 0,
						borderStart: 0,
						borderEnd: 0,
						originStartInset: 0,
						originEndInset: 0,
						clipStartInset: 0,
						clipEndInset: 0,
					},
					tile: {
						...baseParams.tile,
						slotHeight: 18,
						graphicHeight: 18,
					},
				}),
			).toBe(false);
		});

		it("skips projection when vertical padding cannot be resolved to pixels and invalidates freshness on padding change", async () => {
			let paddingTop = "10%";
			const { preview, resolver } = buildPreviewWithHr(
				{
					width: "100px",
					height: "18px",
					"background-image": squareSvg,
					"background-size": "18px 18px",
					"background-repeat": "no-repeat repeat",
				},
				{ hrRectWidth: 100, hrRectHeight: 18 },
			);
			const dynamicResolver = (element: Element, pseudoElement?: string) => {
				if (!pseudoElement && "HR" === element.tagName) {
					return declaration({
						display: "block",
						visibility: "visible",
						opacity: "1",
						"box-sizing": "content-box",
						"padding-top": paddingTop,
						"padding-bottom": "0px",
						width: "100px",
						height: "18px",
						"background-image": squareSvg,
						"background-size": "18px 18px",
						"background-repeat": "no-repeat repeat",
					});
				}
				return resolver(element, pseudoElement);
			};
			const runtime = mockStyleRuntime(dynamicResolver);
			const payload = await serializeClipboardPayload(
				preview,
				runtime,
				new Map(),
			);
			const holder = document.createElement("div");
			holder.innerHTML = payload.html;
			expect(holder.querySelector("svg")).toBeNull();
			expect(holder.querySelector("hr")).not.toBeNull();

			const semantics = createDimensionSemanticsContext(
				preview,
				preview,
				runtime,
			);
			try {
				const sigBefore = collectPreparedSignatures({
					preview,
					runtime,
					dimensionSemantics: semantics,
				});
				paddingTop = "0px";
				const sigAfter = collectPreparedSignatures({
					preview,
					runtime,
					dimensionSemantics: semantics,
				});
				expect(sigAfter.layout).not.toBe(sigBefore.layout);
			} finally {
				semantics.cleanup();
			}
		});
	});

	describe("cover conservative fallback when post-paste width is not guaranteed", () => {
		const ratioTenSvg = svgBgUrl(
			'<svg xmlns="http://www.w3.org/2000/svg" width="200" height="20" viewBox="0 0 20 20"><rect width="20" height="20" fill="#19c8b9"/></svg>',
		);

		it.each([
			["percentage width 100%", { width: "100%", height: "20px" }, 200, 20],
			["percentage width 70%", { width: "70%", height: "20px" }, 200, 20],
			["auto width", { width: "auto", height: "20px" }, 200, 20],
			[
				"fixed width wider than mobile column (400px)",
				{ width: "400px", height: "40px" },
				400,
				40,
			],
			[
				"responsive max-width cap 50%",
				{ width: "200px", height: "20px", "max-width": "50%" },
				200,
				20,
			],
			[
				"responsive min-width 50%",
				{ width: "200px", height: "20px", "min-width": "50%" },
				200,
				20,
			],
		] as const)(
			"falls back to ordinary <hr> for cover when %s",
			async (_label, styles, rectW, rectH) => {
				const { preview, resolver } = buildPreviewWithHr(
					{
						...styles,
						"background-image": ratioTenSvg,
						"background-size": "cover",
						"background-repeat": "no-repeat",
						"background-position": "center",
					},
					{ hrRectWidth: rectW, hrRectHeight: rectH },
				);
				const runtime = mockStyleRuntime(resolver);
				const payload = await serializeClipboardPayload(
					preview,
					runtime,
					new Map(),
				);
				expect(
					serializeClipboardPayloadSynchronously(preview, runtime)?.html,
				).toBe(payload.html);
				const holder = document.createElement("div");
				holder.innerHTML = payload.html;
				expect(holder.querySelector("svg")).toBeNull();
				expect(holder.querySelector("hr")).not.toBeNull();
			},
		);

		it("retains cover projection for fixed mobile-safe pixel dimensions", async () => {
			const { preview, resolver } = buildPreviewWithHr(
				{
					width: "200px",
					height: "20px",
					"max-width": "100%",
					"background-image": ratioTenSvg,
					"background-size": "cover",
					"background-repeat": "no-repeat",
					"background-position": "center",
				},
				{ hrRectWidth: 200, hrRectHeight: 20 },
			);
			const runtime = mockStyleRuntime(resolver);
			const payload = await serializeClipboardPayload(
				preview,
				runtime,
				new Map(),
			);
			const holder = document.createElement("div");
			holder.innerHTML = payload.html;
			expect(holder.querySelector("hr")).toBeNull();
			const svg = holder.querySelector("svg");
			expect(svg?.getAttribute("width")).toBe("200");
			expect(svg?.getAttribute("height")).toBe("20");
		});
	});

	describe("registered article themes HR SVG parity", () => {
		it("preserves byte-exact animal-island HR SVG projection and confirms no other article theme uses an HR SVG data URL", async () => {
			const registrySource = readFileSync(
				join(process.cwd(), "src/Theme/ArticleThemeRegistry.php"),
				"utf8",
			);
			const registeredThemeFiles = Array.from(
				registrySource.matchAll(
					/=>\s*\$this->theme\(\s*'[^']+'[\s\S]*?'assets\/themes\/article\/([^']+\.css)'/g,
				),
				([, file]) => file,
			).sort();
			expect(registeredThemeFiles.length).toBeGreaterThan(0);

			const themeDir = join(process.cwd(), "assets/themes/article");
			const themeFiles = readdirSync(themeDir)
				.filter((file) => file.endsWith(".css"))
				.sort();
			expect(themeFiles).toEqual(registeredThemeFiles);

			const hrSvgThemes: string[] = [];
			let animalIslandHrBlock = "";
			for (const file of themeFiles) {
				const css = readFileSync(join(themeDir, file), "utf8");
				const matches =
					css.match(/[^}]*\bhr\b[^{]*\{[^}]*data:image\/svg\+xml[^}]*\}/gi) ??
					[];
				if (matches.length > 0) {
					hrSvgThemes.push(file);
					if ("animal-island.css" === file) {
						animalIslandHrBlock = matches[0] ?? "";
					}
				}
			}
			expect(hrSvgThemes).toEqual(["animal-island.css"]);
			const bgMatch = /background-image:\s*(url\("[^"]+"\))\s*;/i.exec(
				animalIslandHrBlock,
			);
			expect(bgMatch?.[1]).toBeTruthy();

			const { preview, resolver } = buildPreviewWithHr(
				{
					height: "18px",
					width: "70%",
					"margin-top": "38.4px",
					"margin-right": "auto",
					"margin-bottom": "38.4px",
					"margin-left": "auto",
					"background-image": bgMatch?.[1]?.trim() ?? "",
					"background-size": "80px 18px",
					"background-repeat": "repeat-x",
					"background-position": "50% 50%",
				},
				{ hrRectWidth: 458.5, hrRectHeight: 18, previewRectWidth: 655 },
			);
			const runtime = mockStyleRuntime(resolver);
			const asyncPayload = await serializeClipboardPayload(
				preview,
				runtime,
				new Map(),
			);
			const syncPayload = serializeClipboardPayloadSynchronously(
				preview,
				runtime,
			);
			expect(syncPayload).toEqual(asyncPayload);
			expect(asyncPayload.text).toBe("Before\n\nAfter");

			const holder = document.createElement("div");
			holder.innerHTML = asyncPayload.html;
			const divider = holder.querySelector("section > section");
			expect(divider).not.toBeNull();
			expect(divider?.querySelectorAll("svg")).toHaveLength(5);
			expect(divider?.getAttribute("style")).toContain(
				"justify-content:space-around",
			);
			expect(divider?.getAttribute("style")).toContain("align-items:center");
			expect(divider?.querySelector("svg")?.getAttribute("viewBox")).toBe(
				"0 0 32 18",
			);
			expect(divider?.querySelector("svg")?.getAttribute("width")).toBe("32");
			expect(divider?.querySelector("svg")?.getAttribute("height")).toBe("18");
		});
	});
});
