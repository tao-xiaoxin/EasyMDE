import { afterEach, describe, expect, it } from "vitest";
import { declaration, mockStyleRuntime } from "./wechat-clipboard-test-fixtures";
import type { WechatDimensionSemanticsContext } from "./wechat-dimension-semantics";
import { collectPreparedSignatures } from "./wechat-fidelity-signature";
import {
	captureWechatHrSvgBackground,
	hrSvgBackgroundFreshnessSignature,
} from "./wechat-hr-svg-background";
import {
	hasGuaranteedFixedBox,
	resolveHrBoxGeometry,
	resolveHrMobileContainingBlockWidth,
} from "./wechat-hr-svg-box-model";
import { mobileTileCap, planWechatHrSvgLayout } from "./wechat-hr-svg-layout";
import {
	serializeClipboardPayload,
	serializeClipboardPayloadSynchronously,
} from "./wechat-portable-serialization";
import { MAX_PORTABLE_ROOT_HORIZONTAL_PADDING_PX as FINALIZE_MAX_ROOT_PADDING } from "./wechat-portable-serialization-finalize";
import {
	MAX_PORTABLE_ROOT_HORIZONTAL_PADDING_PX as CATALOG_MAX_ROOT_PADDING,
	WECHAT_EXPORT_STYLE_CONTEXT_ATTRIBUTE,
} from "./wechat-style-policy-catalog";

function svgBgUrl(svgMarkup: string): string {
	return `url("data:image/svg+xml,${encodeURIComponent(svgMarkup)}")`;
}

const SOLID_RED_SVG_NONE = svgBgUrl(
	'<svg xmlns="http://www.w3.org/2000/svg" width="18" height="18" viewBox="0 0 18 18" preserveAspectRatio="none"><rect width="18" height="18" fill="#ff0000"/></svg>',
);

const SOLID_RED_SVG = svgBgUrl(
	'<svg xmlns="http://www.w3.org/2000/svg" width="18" height="18" viewBox="0 0 18 18"><rect width="18" height="18" fill="#ff0000"/></svg>',
);

const mountedPreviews: HTMLElement[] = [];

afterEach(() => {
	while (mountedPreviews.length > 0) {
		mountedPreviews.pop()?.remove();
	}
});

function buildPreviewWithHr(
	hrStyles: Record<string, string>,
	dimensions: {
		hrRectWidth?: number;
		hrRectHeight?: number;
		previewRectWidth?: number;
	} = {},
) {
	const preview = document.createElement("article");
	preview.className = "easymde-rendered-content";
	preview.innerHTML = "<p>Before</p><hr /><p>After</p>";
	document.body.appendChild(preview);
	mountedPreviews.push(preview);

	const hr = preview.querySelector("hr") as HTMLHRElement;
	if (
		undefined !== dimensions.hrRectWidth ||
		undefined !== dimensions.hrRectHeight
	) {
		const width = dimensions.hrRectWidth ?? 440;
		const height = dimensions.hrRectHeight ?? 36;
		hr.getBoundingClientRect = () =>
			({
				x: 0,
				y: 0,
				top: 0,
				left: 0,
				right: width,
				bottom: height,
				width,
				height,
				toJSON: () => ({}),
			}) as DOMRect;
	}
	if (undefined !== dimensions.previewRectWidth) {
		const width = dimensions.previewRectWidth;
		preview.getBoundingClientRect = () =>
			({
				x: 0,
				y: 0,
				top: 0,
				left: 0,
				right: width,
				bottom: 400,
				width,
				height: 400,
				toJSON: () => ({}),
			}) as DOMRect;
	}

	const resolver = (element: Element, pseudoElement?: string) => {
		if (pseudoElement) return declaration({ content: "none" });
		if (element === preview) {
			return declaration({
				display: "block",
				"background-color": "rgb(255, 255, 255)",
				color: "rgb(31, 35, 40)",
				"font-size": "16px",
				"line-height": "28px",
			});
		}
		if ("HR" === element.tagName) {
			return declaration({
				display: "block",
				position: "static",
				float: "none",
				visibility: "visible",
				opacity: "1",
				"min-width": "auto",
				"max-width": "none",
				"min-height": "auto",
				"max-height": "none",
				...hrStyles,
			});
		}
		return declaration({
			display: "block",
			color: "rgb(31, 35, 40)",
			"font-size": "16px",
			"line-height": "28px",
		});
	};

	return { preview, resolver };
}

describe("wechat HR SVG box model, clipping, and replay invariants", () => {
	it("rejects width-dependent percentage background-size on responsive padded <hr> so wide-to-narrow replay cannot bake desktop pixels", async () => {
		const { preview, resolver } = buildPreviewWithHr(
			{
				width: "70%",
				height: "18px",
				"padding-top": "9px",
				"padding-right": "10px",
				"padding-bottom": "9px",
				"padding-left": "10px",
				"box-sizing": "content-box",
				"background-origin": "padding-box",
				"background-clip": "border-box",
				"background-image": SOLID_RED_SVG_NONE,
				"background-size": "25% 18px",
				"background-repeat": "no-repeat",
				"background-position": "50% 50%",
			},
			{ hrRectWidth: 440, hrRectHeight: 36, previewRectWidth: 600 },
		);
		const runtime = mockStyleRuntime(resolver);
		const asyncPayload = await serializeClipboardPayload(
			preview,
			runtime,
			new Map(),
		);
		const syncPayload = serializeClipboardPayloadSynchronously(preview, runtime);
		expect(syncPayload).toEqual(asyncPayload);

		const holder = document.createElement("div");
		holder.innerHTML = asyncPayload.html;
		expect(holder.querySelector("svg")).toBeNull();
		expect(holder.querySelector("hr")).not.toBeNull();
	});

	it("rejects calc() shifted background-position when background-origin is content-box and background-clip is border-box", async () => {
		const { preview, resolver } = buildPreviewWithHr(
			{
				width: "70%",
				height: "18px",
				"padding-top": "9px",
				"padding-right": "10px",
				"padding-bottom": "9px",
				"padding-left": "10px",
				"box-sizing": "content-box",
				"background-origin": "content-box",
				"background-clip": "border-box",
				"background-image": SOLID_RED_SVG,
				"background-size": "18px 18px",
				"background-repeat": "no-repeat",
				"background-position": "center calc(100% + 5px)",
			},
			{ hrRectWidth: 440, hrRectHeight: 36, previewRectWidth: 600 },
		);
		const runtime = mockStyleRuntime(resolver);
		const asyncPayload = await serializeClipboardPayload(
			preview,
			runtime,
			new Map(),
		);
		const syncPayload = serializeClipboardPayloadSynchronously(preview, runtime);
		expect(syncPayload).toEqual(asyncPayload);

		const holder = document.createElement("div");
		holder.innerHTML = asyncPayload.html;
		expect(holder.querySelector("svg")).toBeNull();
		expect(holder.querySelector("hr")).not.toBeNull();
	});

	it("rejects background-origin:padding-box + background-clip:content-box + no-repeat space when two rows fit the positioning box", async () => {
		const { preview, resolver } = buildPreviewWithHr(
			{
				width: "200px",
				height: "20px",
				"padding-top": "10px",
				"padding-right": "0px",
				"padding-bottom": "10px",
				"padding-left": "0px",
				"box-sizing": "content-box",
				"background-origin": "padding-box",
				"background-clip": "content-box",
				"background-image": SOLID_RED_SVG,
				"background-size": "20px 20px",
				"background-repeat": "no-repeat space",
				"background-position": "50% 50%",
			},
			{ hrRectWidth: 200, hrRectHeight: 40, previewRectWidth: 600 },
		);
		const runtime = mockStyleRuntime(resolver);
		const asyncPayload = await serializeClipboardPayload(
			preview,
			runtime,
			new Map(),
		);
		const syncPayload = serializeClipboardPayloadSynchronously(preview, runtime);
		expect(syncPayload).toEqual(asyncPayload);

		const holder = document.createElement("div");
		holder.innerHTML = asyncPayload.html;
		expect(holder.querySelector("svg")).toBeNull();
		expect(holder.querySelector("hr")).not.toBeNull();
	});

	it("rejects vertical and horizontal overflow under background-clip:content-box with positive padding so overflow:hidden cannot leak into padding", async () => {
		const cases: ReadonlyArray<readonly [string, Record<string, string>, number, number]> = [
			[
				"vertical 30px tile exceeding 18px content-box with 12px vertical padding",
				{
					width: "200px",
					height: "18px",
					"padding-top": "12px",
					"padding-right": "0px",
					"padding-bottom": "12px",
					"padding-left": "0px",
					"box-sizing": "content-box",
					"background-origin": "content-box",
					"background-clip": "content-box",
					"background-image": SOLID_RED_SVG,
					"background-size": "30px 30px",
					"background-repeat": "no-repeat",
					"background-position": "50% 50%",
				},
				200,
				42,
			],
			[
				"horizontal continuous repeat-x leaking past 100px content-box into 20px horizontal padding",
				{
					width: "100px",
					height: "18px",
					"padding-top": "0px",
					"padding-right": "20px",
					"padding-bottom": "0px",
					"padding-left": "20px",
					"box-sizing": "content-box",
					"background-origin": "content-box",
					"background-clip": "content-box",
					"background-image": SOLID_RED_SVG,
					"background-size": "40px 18px",
					"background-repeat": "repeat-x",
					"background-position": "0% 50%",
				},
				140,
				18,
			],
		];

		for (const [_label, styles, rectW, rectH] of cases) {
			const { preview, resolver } = buildPreviewWithHr(styles, {
				hrRectWidth: rectW,
				hrRectHeight: rectH,
				previewRectWidth: 600,
			});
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
			expect(holder.querySelector("svg")).toBeNull();
			expect(holder.querySelector("hr")).not.toBeNull();
		}
	});

	it("preserves explicit 0px content-box width instead of falling back to desktop preview width", () => {
		const computed = declaration({
			"box-sizing": "content-box",
			width: "0px",
			height: "18px",
			"padding-left": "20px",
			"padding-right": "20px",
			"padding-top": "0px",
			"padding-bottom": "0px",
			"background-origin": "padding-box",
			"background-clip": "border-box",
		});
		const boxes = resolveHrBoxGeometry(computed, null, null, null, 655);
		expect(boxes).not.toBeNull();
		expect(boxes?.horizontal.contentSize).toBe(0);
		expect(boxes?.horizontal.positioningSize).toBe(40);
	});

	it("subtracts horizontal edges when estimating mobile content width for fixed-pixel content-box dividers", async () => {
		const rejectedCases: ReadonlyArray<
			readonly [string, Record<string, string>, number]
		> = [
			[
				"260px content + 160px horizontal padding clamps to 128px content at 288px mobile",
				{
					"box-sizing": "content-box",
					width: "260px",
					height: "18px",
					"padding-top": "0px",
					"padding-right": "80px",
					"padding-bottom": "0px",
					"padding-left": "80px",
					"background-origin": "padding-box",
					"background-clip": "border-box",
					"background-image": SOLID_RED_SVG_NONE,
					"background-size": "200px 18px",
					"background-repeat": "no-repeat",
					"background-position": "50% 50%",
				},
				420,
			],
			[
				"400px content + 100px horizontal padding clamps to 188px content at 288px mobile",
				{
					"box-sizing": "content-box",
					width: "400px",
					height: "18px",
					"padding-top": "0px",
					"padding-right": "50px",
					"padding-bottom": "0px",
					"padding-left": "50px",
					"background-origin": "padding-box",
					"background-clip": "border-box",
					"background-image": SOLID_RED_SVG_NONE,
					"background-size": "250px 18px",
					"background-repeat": "no-repeat",
					"background-position": "50% 50%",
				},
				500,
			],
			[
				"280px content + 300px horizontal padding collapses to 0px content at 288px mobile",
				{
					"box-sizing": "content-box",
					width: "280px",
					height: "18px",
					"padding-top": "0px",
					"padding-right": "150px",
					"padding-bottom": "0px",
					"padding-left": "150px",
					"background-origin": "padding-box",
					"background-clip": "border-box",
					"background-image": SOLID_RED_SVG_NONE,
					"background-size": "200px 18px",
					"background-repeat": "no-repeat",
					"background-position": "50% 50%",
				},
				580,
			],
		];

		for (const [_label, styles, rectWidth] of rejectedCases) {
			const { preview, resolver } = buildPreviewWithHr(styles, {
				hrRectWidth: rectWidth,
				hrRectHeight: 18,
				previewRectWidth: 600,
			});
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
			expect(holder.querySelector("svg")).toBeNull();
			expect(holder.querySelector("hr")).not.toBeNull();
		}

		// Positive control: 150px content + 40px horizontal padding = 190px <= 288px,
		// so a 120px tile fits inside the mobile content width (150px).
		const { preview, resolver } = buildPreviewWithHr(
			{
				"box-sizing": "content-box",
				width: "150px",
				height: "18px",
				"padding-top": "0px",
				"padding-right": "20px",
				"padding-bottom": "0px",
				"padding-left": "20px",
				"background-origin": "padding-box",
				"background-clip": "border-box",
				"background-image": SOLID_RED_SVG_NONE,
				"background-size": "120px 18px",
				"background-repeat": "no-repeat",
				"background-position": "50% 50%",
			},
			{ hrRectWidth: 190, hrRectHeight: 18, previewRectWidth: 600 },
		);
		const runtime = mockStyleRuntime(resolver);
		const positivePayload = await serializeClipboardPayload(
			preview,
			runtime,
			new Map(),
		);
		const positiveSync = serializeClipboardPayloadSynchronously(
			preview,
			runtime,
		);
		expect(positiveSync).toEqual(positivePayload);
		const holder = document.createElement("div");
		holder.innerHTML = positivePayload.html;
		expect(holder.querySelectorAll("svg")).toHaveLength(1);
		expect(holder.querySelector("hr")).toBeNull();
	});

	it("enforces exact boxSizing width and vertical height matching in hasGuaranteedFixedBox", () => {
		// 1. Clamped content-box: width:240px + padding:0 20px rendered at 200px
		// content width (hrRectWidth = 240 === fixedWidth) must NOT pass as fixed.
		const clampedComputed = declaration({
			"box-sizing": "content-box",
			width: "200px",
			height: "18px",
			"padding-left": "20px",
			"padding-right": "20px",
			"padding-top": "0px",
			"padding-bottom": "0px",
			"background-origin": "padding-box",
			"background-clip": "border-box",
		});
		const clampedSemantic = declaration({
			"box-sizing": "content-box",
			width: "240px",
			height: "18px",
			"max-width": "100%",
			"min-width": "auto",
			"max-height": "none",
			"min-height": "auto",
		});
		const clampedBoxes = resolveHrBoxGeometry(
			clampedComputed,
			240,
			18,
			null,
			200,
		);
		expect(clampedBoxes).not.toBeNull();
		if (!clampedBoxes) throw new Error("expected clamped boxes");
		expect(hasGuaranteedFixedBox(clampedSemantic, clampedBoxes, false)).toBe(
			false,
		);

		// 2. Stretched border-box: width:200px + padding:0 20px stretched to
		// hrRectWidth = 240 (contentSize = 200 === fixedWidth) must NOT pass.
		const stretchedComputed = declaration({
			"box-sizing": "border-box",
			width: "240px",
			height: "18px",
			"padding-left": "20px",
			"padding-right": "20px",
			"padding-top": "0px",
			"padding-bottom": "0px",
			"background-origin": "padding-box",
			"background-clip": "border-box",
		});
		const stretchedSemantic = declaration({
			"box-sizing": "border-box",
			width: "200px",
			height: "18px",
			"max-width": "none",
			"min-width": "auto",
			"max-height": "none",
			"min-height": "auto",
		});
		const stretchedBoxes = resolveHrBoxGeometry(
			stretchedComputed,
			240,
			18,
			null,
			600,
		);
		expect(stretchedBoxes).not.toBeNull();
		if (!stretchedBoxes) throw new Error("expected stretched boxes");
		expect(
			hasGuaranteedFixedBox(stretchedSemantic, stretchedBoxes, false),
		).toBe(false);

		// 3. Mismatched vertical height in non-cover branch must NOT pass.
		const mismatchedHeightComputed = declaration({
			"box-sizing": "border-box",
			width: "200px",
			height: "36px",
			"padding-left": "20px",
			"padding-right": "20px",
			"padding-top": "0px",
			"padding-bottom": "0px",
			"background-origin": "padding-box",
			"background-clip": "border-box",
		});
		const mismatchedHeightSemantic = declaration({
			"box-sizing": "border-box",
			width: "200px",
			height: "18px",
			"max-width": "none",
			"min-width": "auto",
			"max-height": "none",
			"min-height": "auto",
		});
		const mismatchedHeightBoxes = resolveHrBoxGeometry(
			mismatchedHeightComputed,
			200,
			36,
			null,
			600,
		);
		expect(mismatchedHeightBoxes).not.toBeNull();
		if (!mismatchedHeightBoxes) {
			throw new Error("expected mismatched height boxes");
		}
		expect(
			hasGuaranteedFixedBox(
				mismatchedHeightSemantic,
				mismatchedHeightBoxes,
				false,
			),
		).toBe(false);

		// 4. Exact matching fixed border-box <= 288px passes non-cover check.
		const matchingComputed = declaration({
			"box-sizing": "border-box",
			width: "200px",
			height: "36px",
			"padding-left": "10px",
			"padding-right": "10px",
			"padding-top": "9px",
			"padding-bottom": "9px",
			"background-origin": "padding-box",
			"background-clip": "border-box",
		});
		const matchingSemantic = declaration({
			"box-sizing": "border-box",
			width: "200px",
			height: "36px",
			"max-width": "100%",
			"min-width": "auto",
			"max-height": "none",
			"min-height": "auto",
		});
		const matchingBoxes = resolveHrBoxGeometry(
			matchingComputed,
			200,
			36,
			null,
			600,
		);
		expect(matchingBoxes).not.toBeNull();
		if (!matchingBoxes) throw new Error("expected matching boxes");
		expect(hasGuaranteedFixedBox(matchingSemantic, matchingBoxes, false)).toBe(
			true,
		);
	});

	it("preserves pixel background-position equivalent to flex alignment (center 9px) while rejecting drifted or leaking pixel positions", async () => {
		// 1. Exact reproduction of border-box height:36px, padding:9px 10px,
		// 18x18 SVG at `background-position: center 9px` (CSSOM: `50% 9px`).
		const { preview, resolver } = buildPreviewWithHr(
			{
				width: "70%",
				"box-sizing": "border-box",
				height: "36px",
				"padding-top": "9px",
				"padding-right": "10px",
				"padding-bottom": "9px",
				"padding-left": "10px",
				"border-top-width": "0px",
				"border-right-width": "0px",
				"border-bottom-width": "0px",
				"border-left-width": "0px",
				"background-origin": "padding-box",
				"background-clip": "border-box",
				"background-image": SOLID_RED_SVG,
				"background-size": "18px 18px",
				"background-repeat": "no-repeat",
				"background-position": "50% 9px",
			},
			{ hrRectWidth: 420, hrRectHeight: 36, previewRectWidth: 600 },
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
		const svg = holder.querySelector("svg");
		expect(svg).not.toBeNull();
		expect(holder.querySelector("hr")).toBeNull();
		const sectionStyle = svg?.parentElement?.getAttribute("style") ?? "";
		expect(sectionStyle).toContain("align-items:center");
		expect(sectionStyle).toContain("justify-content:center");

		// 2. Taller content box (height:44px, padding:9px 10px -> contentHeight:26px,
		// 18px tile): 9px->flex-start, 13px->center, 17px->flex-end; 5px & 11px rejected.
		const svgFixture = {
			viewBox: [0, 0, 18, 18] as const,
			intrinsicWidth: 18,
			intrinsicHeight: 18,
			preserveAspectRatio: null,
			rootAttributes: [] as const,
			children: [] as const,
		};
		const makeTallDecl = (bgPos: string) =>
			declaration({
				width: "70%",
				"box-sizing": "border-box",
				height: "44px",
				"padding-top": "9px",
				"padding-right": "10px",
				"padding-bottom": "9px",
				"padding-left": "10px",
				"background-origin": "padding-box",
				"background-clip": "border-box",
				"background-size": "18px 18px",
				"background-repeat": "no-repeat",
				"background-position": bgPos,
			});

		expect(
			planWechatHrSvgLayout({
				computed: makeTallDecl("50% 9px"),
				semanticComputed: makeTallDecl("50% 9px"),
				svg: svgFixture,
				hrRectWidth: 420,
				hrRectHeight: 44,
				previewRectWidth: 600,
			})?.alignItems,
		).toBe("flex-start");
		expect(
			planWechatHrSvgLayout({
				computed: makeTallDecl("50% 13px"),
				semanticComputed: makeTallDecl("50% 13px"),
				svg: svgFixture,
				hrRectWidth: 420,
				hrRectHeight: 44,
				previewRectWidth: 600,
			})?.alignItems,
		).toBe("center");
		expect(
			planWechatHrSvgLayout({
				computed: makeTallDecl("50% 17px"),
				semanticComputed: makeTallDecl("50% 17px"),
				svg: svgFixture,
				hrRectWidth: 420,
				hrRectHeight: 44,
				previewRectWidth: 600,
			})?.alignItems,
		).toBe("flex-end");
		expect(
			planWechatHrSvgLayout({
				computed: makeTallDecl("50% 5px"),
				semanticComputed: makeTallDecl("50% 5px"),
				svg: svgFixture,
				hrRectWidth: 420,
				hrRectHeight: 44,
				previewRectWidth: 600,
			}),
		).toBeNull();
		expect(
			planWechatHrSvgLayout({
				computed: makeTallDecl("50% 11px"),
				semanticComputed: makeTallDecl("50% 11px"),
				svg: svgFixture,
				hrRectWidth: 420,
				hrRectHeight: 44,
				previewRectWidth: 600,
			}),
		).toBeNull();

		// 3. Responsive horizontal pixel position: 10px === paddingLeft stays
		// flex-start across widths; 201px (center only at 600px) is rejected.
		expect(
			planWechatHrSvgLayout({
				computed: makeTallDecl("10px 9px"),
				semanticComputed: makeTallDecl("10px 9px"),
				svg: svgFixture,
				hrRectWidth: 420,
				hrRectHeight: 44,
				previewRectWidth: 600,
			}),
		).toMatchObject({
			alignItems: "flex-start",
			justifyContent: "flex-start",
		});
		expect(
			planWechatHrSvgLayout({
				computed: makeTallDecl("201px 9px"),
				semanticComputed: makeTallDecl("201px 9px"),
				svg: svgFixture,
				hrRectWidth: 420,
				hrRectHeight: 44,
				previewRectWidth: 600,
			}),
		).toBeNull();

		// 4. Explicit 0% width does not clamp up to 1%.
		const zeroPercentDecl = declaration({
			width: "0%",
			"box-sizing": "content-box",
			height: "18px",
			"background-size": "18px 18px",
			"background-repeat": "no-repeat",
			"background-position": "50% 50%",
		});
		expect(
			planWechatHrSvgLayout({
				computed: zeroPercentDecl,
				semanticComputed: zeroPercentDecl,
				svg: svgFixture,
				hrRectWidth: null,
				hrRectHeight: 18,
				previewRectWidth: 600,
			}),
		).toBeNull();
	});

	it("incorporates max-width into mobile content width estimation and skips fixed-box semantic reads for rejected repeat-x and keyword-aligned dividers", async () => {
		const wideRedSvg = svgBgUrl(
			'<svg xmlns="http://www.w3.org/2000/svg" width="150" height="18" viewBox="0 0 150 18"><rect width="150" height="18" fill="#ff0000"/></svg>',
		);
		const rejectedMaxWidthCases: ReadonlyArray<
			readonly [string, Record<string, string>, number]
		> = [
			[
				"border-box width:70% + max-width:30% + repeat-y + clip:content-box shrinks below 150px at 360px/288px",
				{
					width: "70%",
					"max-width": "30%",
					"box-sizing": "border-box",
					height: "36px",
					"padding-top": "9px",
					"padding-right": "10px",
					"padding-bottom": "9px",
					"padding-left": "10px",
					"border-top-width": "0px",
					"border-right-width": "0px",
					"border-bottom-width": "0px",
					"border-left-width": "0px",
					"background-origin": "padding-box",
					"background-clip": "content-box",
					"background-image": wideRedSvg,
					"background-size": "150px 18px",
					"background-repeat": "repeat-y",
					"background-position": "50% 9px",
				},
				180,
			],
			[
				"vertical-only padding with max-width:30% still enforces mobile content width for single tile",
				{
					width: "70%",
					"max-width": "30%",
					"box-sizing": "border-box",
					height: "36px",
					"padding-top": "9px",
					"padding-right": "0px",
					"padding-bottom": "9px",
					"padding-left": "0px",
					"background-origin": "padding-box",
					"background-clip": "content-box",
					"background-image": wideRedSvg,
					"background-size": "150px 18px",
					"background-repeat": "repeat-y",
					"background-position": "50% 9px",
				},
				180,
			],
			[
				"content-box width:200px + max-width:30% shrinks below 150px at 288px",
				{
					width: "200px",
					"max-width": "30%",
					"box-sizing": "content-box",
					height: "18px",
					"padding-top": "9px",
					"padding-right": "10px",
					"padding-bottom": "9px",
					"padding-left": "10px",
					"background-origin": "padding-box",
					"background-clip": "content-box",
					"background-image": wideRedSvg,
					"background-size": "150px 18px",
					"background-repeat": "no-repeat",
					"background-position": "50% 9px",
				},
				200,
			],
			[
				"unprovable calc() max-width falls back to ordinary <hr>",
				{
					width: "70%",
					"max-width": "calc(50% - 10px)",
					"box-sizing": "border-box",
					height: "36px",
					"padding-top": "9px",
					"padding-right": "10px",
					"padding-bottom": "9px",
					"padding-left": "10px",
					"background-origin": "padding-box",
					"background-clip": "content-box",
					"background-image": wideRedSvg,
					"background-size": "150px 18px",
					"background-repeat": "no-repeat",
					"background-position": "50% 9px",
				},
				290,
			],
		];

		for (const [_label, styles, rectWidth] of rejectedMaxWidthCases) {
			const { preview, resolver } = buildPreviewWithHr(styles, {
				hrRectWidth: rectWidth,
				hrRectHeight: 36,
				previewRectWidth: 600,
			});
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
			expect(holder.querySelector("svg")).toBeNull();
			expect(holder.querySelector("hr")).not.toBeNull();
		}

		// Positive control: border-box width:70% + max-width:170px + padding:9px 10px
		// guarantees 170 - 20 = 150px content width at 288px, fitting a 150px tile.
		const { preview, resolver } = buildPreviewWithHr(
			{
				width: "70%",
				"max-width": "170px",
				"box-sizing": "border-box",
				height: "36px",
				"padding-top": "9px",
				"padding-right": "10px",
				"padding-bottom": "9px",
				"padding-left": "10px",
				"border-top-width": "0px",
				"border-right-width": "0px",
				"border-bottom-width": "0px",
				"border-left-width": "0px",
				"background-origin": "padding-box",
				"background-clip": "content-box",
				"background-image": wideRedSvg,
				"background-size": "150px 18px",
				"background-repeat": "repeat-y",
				"background-position": "50% 9px",
			},
			{ hrRectWidth: 170, hrRectHeight: 36, previewRectWidth: 600 },
		);
		const runtime = mockStyleRuntime(resolver);
		const positivePayload = await serializeClipboardPayload(
			preview,
			runtime,
			new Map(),
		);
		expect(serializeClipboardPayloadSynchronously(preview, runtime)).toEqual(
			positivePayload,
		);
		const positiveHolder = document.createElement("div");
		positiveHolder.innerHTML = positivePayload.html;
		expect(positiveHolder.querySelectorAll("svg")).toHaveLength(1);
		expect(positiveHolder.querySelector("hr")).toBeNull();

		// Read-budget verification: padded repeat-x rejects before reading height or
		// min/max bounds, and fixed-width keyword-aligned dividers skip height/min.
		const svgFixture = {
			viewBox: [0, 0, 18, 18] as const,
			intrinsicWidth: 18,
			intrinsicHeight: 18,
			preserveAspectRatio: null,
			rootAttributes: [] as const,
			children: [] as const,
		};
		const trackReads = (props: Record<string, string>) => {
			const reads: string[] = [];
			const raw = declaration(props);
			const tracked = {
				getPropertyValue(name: string) {
					reads.push(name);
					return raw.getPropertyValue(name);
				},
			} as CSSStyleDeclaration;
			return { raw, tracked, reads };
		};

		const repeatX = trackReads({
			width: "200px",
			"box-sizing": "border-box",
			height: "36px",
			"padding-top": "9px",
			"padding-right": "10px",
			"padding-bottom": "9px",
			"padding-left": "10px",
			"max-width": "none",
			"min-width": "auto",
			"max-height": "none",
			"min-height": "auto",
			"background-origin": "padding-box",
			"background-clip": "border-box",
			"background-size": "18px 18px",
			"background-repeat": "repeat-x",
			"background-position": "50% 9px",
		});
		expect(
			planWechatHrSvgLayout({
				computed: repeatX.raw,
				semanticComputed: repeatX.tracked,
				svg: svgFixture,
				hrRectWidth: 200,
				hrRectHeight: 36,
				previewRectWidth: 600,
			}),
		).toBeNull();
		expect(repeatX.reads).not.toContain("height");
		expect(repeatX.reads).not.toContain("min-width");
		expect(repeatX.reads).not.toContain("max-width");
		expect(repeatX.reads).not.toContain("min-height");
		expect(repeatX.reads).not.toContain("max-height");

		const fixedCentered = trackReads({
			width: "200px",
			"box-sizing": "border-box",
			height: "36px",
			"padding-top": "9px",
			"padding-right": "10px",
			"padding-bottom": "9px",
			"padding-left": "10px",
			"max-width": "none",
			"min-width": "auto",
			"max-height": "none",
			"min-height": "auto",
			"background-origin": "padding-box",
			"background-clip": "border-box",
			"background-size": "18px 18px",
			"background-repeat": "no-repeat",
			"background-position": "50% 9px",
		});
		expect(
			planWechatHrSvgLayout({
				computed: fixedCentered.raw,
				semanticComputed: fixedCentered.tracked,
				svg: svgFixture,
				hrRectWidth: 200,
				hrRectHeight: 36,
				previewRectWidth: 600,
			}),
		).not.toBeNull();
		expect(fixedCentered.reads).not.toContain("height");
		expect(fixedCentered.reads).not.toContain("min-width");
		expect(fixedCentered.reads).not.toContain("min-height");
		expect(fixedCentered.reads).not.toContain("max-height");
		expect(fixedCentered.reads).not.toContain("margin-left");
		expect(fixedCentered.reads).not.toContain("margin-right");
		expect(fixedCentered.reads.filter((r) => "width" === r)).toHaveLength(1);

		// Percentage-sized padded repeat-x must also reject before reading
		// fixed-box height or min/max bounds (R10-R1-P2).
		const pctRepeatX = trackReads({
			width: "200px",
			"box-sizing": "border-box",
			height: "36px",
			"padding-top": "9px",
			"padding-right": "10px",
			"padding-bottom": "9px",
			"padding-left": "10px",
			"max-width": "none",
			"min-width": "auto",
			"max-height": "none",
			"min-height": "auto",
			"background-origin": "padding-box",
			"background-clip": "content-box",
			"background-size": "25% 18px",
			"background-repeat": "repeat-x",
			"background-position": "50% 9px",
		});
		expect(
			planWechatHrSvgLayout({
				computed: pctRepeatX.raw,
				semanticComputed: pctRepeatX.tracked,
				svg: svgFixture,
				hrRectWidth: 200,
				hrRectHeight: 36,
				previewRectWidth: 600,
			}),
		).toBeNull();
		expect(pctRepeatX.reads).toEqual(["width"]);
	});

	it("accounts for nested containing blocks, width:auto horizontal margins, unified intrinsicRepeatOnX, mobileTileCap max-width, and missing semantic styles", async () => {
		const wideRedSvg = svgBgUrl(
			'<svg xmlns="http://www.w3.org/2000/svg" width="150" height="18" viewBox="0 0 150 18"><rect width="150" height="18" fill="#ff0000"/></svg>',
		);
		const letterboxed180Svg = svgBgUrl(
			'<svg xmlns="http://www.w3.org/2000/svg" width="180" height="18" viewBox="0 0 150 18"><rect width="150" height="18" fill="#ff0000"/></svg>',
		);

		// 1. Nested <div style="padding:0 40px"> narrows 288px mobile containing
		// block to 208px (70% border-box = 145.6px, content = 125.6px): 150px SVG
		// is rejected while 18px SVG is preserved.
		const runNestedCase = async (
			wrapperStyles: Record<string, string>,
			hrStyles: Record<string, string>,
			hrRectWidth: number,
		) => {
			const preview = document.createElement("article");
			preview.className = "easymde-rendered-content";
			const wrapper = document.createElement("div");
			const hr = document.createElement("hr");
			wrapper.appendChild(hr);
			preview.appendChild(wrapper);
			document.body.appendChild(preview);
			mountedPreviews.push(preview);

			hr.getBoundingClientRect = () =>
				({
					x: 0,
					y: 0,
					top: 0,
					left: 0,
					right: hrRectWidth,
					bottom: 36,
					width: hrRectWidth,
					height: 36,
					toJSON: () => ({}),
				}) as DOMRect;
			preview.getBoundingClientRect = () =>
				({
					x: 0,
					y: 0,
					top: 0,
					left: 0,
					right: 600,
					bottom: 400,
					width: 600,
					height: 400,
					toJSON: () => ({}),
				}) as DOMRect;

			const runtime = mockStyleRuntime((element, pseudoElement) => {
				if (pseudoElement) return declaration({ content: "none" });
				if (element === preview) {
					return declaration({
						display: "block",
						"background-color": "rgb(255, 255, 255)",
						color: "rgb(31, 35, 40)",
						"font-size": "16px",
						"line-height": "28px",
					});
				}
				if (element === wrapper) {
					return declaration({
						display: "block",
						position: "static",
						float: "none",
						"box-sizing": "content-box",
						width: "auto",
						"max-width": "none",
						"margin-left": "0px",
						"margin-right": "0px",
						...wrapperStyles,
					});
				}
				if ("HR" === element.tagName) {
					return declaration({
						display: "block",
						position: "static",
						float: "none",
						visibility: "visible",
						opacity: "1",
						"min-width": "auto",
						"max-width": "none",
						"min-height": "auto",
						"max-height": "none",
						...hrStyles,
					});
				}
				return declaration({ display: "block" });
			});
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
			return holder;
		};

		const baseNestedHr = {
			width: "70%",
			"box-sizing": "border-box",
			height: "36px",
			"padding-top": "9px",
			"padding-right": "10px",
			"padding-bottom": "9px",
			"padding-left": "10px",
			"background-origin": "padding-box",
			"background-clip": "content-box",
			"background-repeat": "repeat-y",
			"background-position": "50% 9px",
		};
		const nestedWide = await runNestedCase(
			{ "padding-left": "40px", "padding-right": "40px" },
			{
				...baseNestedHr,
				"background-image": wideRedSvg,
				"background-size": "150px 18px",
			},
			364,
		);
		expect(nestedWide.querySelector("svg")).toBeNull();
		expect(nestedWide.querySelector("hr")).not.toBeNull();

		const nestedSmall = await runNestedCase(
			{ "padding-left": "40px", "padding-right": "40px" },
			{
				...baseNestedHr,
				"background-image": SOLID_RED_SVG,
				"background-size": "18px 18px",
			},
			364,
		);
		expect(nestedSmall.querySelectorAll("svg")).toHaveLength(1);
		expect(nestedSmall.querySelector("hr")).toBeNull();

		// Unprovable flex ancestor fails closed even for 18px tile.
		const nestedFlex = await runNestedCase(
			{ display: "flex" },
			{
				...baseNestedHr,
				"background-image": SOLID_RED_SVG,
				"background-size": "18px 18px",
			},
			364,
		);
		expect(nestedFlex.querySelector("svg")).toBeNull();
		expect(nestedFlex.querySelector("hr")).not.toBeNull();

		// 2. Vertical-only padding + intrinsicRepeatOnX + max-width:30% must run
		// estimateMobileContentWidth and fall back to <hr> (R10-R2-B1).
		const { preview: vertPreview, resolver: vertResolver } = buildPreviewWithHr(
			{
				width: "70%",
				"max-width": "30%",
				"box-sizing": "border-box",
				height: "36px",
				"padding-top": "9px",
				"padding-right": "0px",
				"padding-bottom": "9px",
				"padding-left": "0px",
				"background-origin": "padding-box",
				"background-clip": "content-box",
				"background-image": letterboxed180Svg,
				"background-size": "auto",
				"background-repeat": "repeat-x",
				"background-position": "50% 9px",
			},
			{ hrRectWidth: 180, hrRectHeight: 36, previewRectWidth: 600 },
		);
		const vertRuntime = mockStyleRuntime(vertResolver);
		const vertPayload = await serializeClipboardPayload(
			vertPreview,
			vertRuntime,
			new Map(),
		);
		expect(serializeClipboardPayloadSynchronously(vertPreview, vertRuntime)).toEqual(
			vertPayload,
		);
		const vertHolder = document.createElement("div");
		vertHolder.innerHTML = vertPayload.html;
		expect(vertHolder.querySelector("svg")).toBeNull();
		expect(vertHolder.querySelector("hr")).not.toBeNull();

		// 3. width:auto with positive px, %, or calc() horizontal margins fails
		// closed when 150px exceeds the mobile content width (R10-R2-B2).
		for (const [marginLeft, marginRight] of [
			["80px", "80px"],
			["30%", "30%"],
			["calc(10% + 20px)", "calc(10% + 20px)"],
		] as const) {
			const { preview, resolver } = buildPreviewWithHr(
				{
					width: "auto",
					"margin-left": marginLeft,
					"margin-right": marginRight,
					"box-sizing": "border-box",
					height: "36px",
					"padding-top": "9px",
					"padding-right": "10px",
					"padding-bottom": "9px",
					"padding-left": "10px",
					"background-origin": "padding-box",
					"background-clip": "content-box",
					"background-image": wideRedSvg,
					"background-size": "150px 18px",
					"background-repeat": "no-repeat",
					"background-position": "50% 9px",
				},
				{ hrRectWidth: 420, hrRectHeight: 36, previewRectWidth: 600 },
			);
			const runtime = mockStyleRuntime(resolver);
			const payload = await serializeClipboardPayload(
				preview,
				runtime,
				new Map(),
			);
			expect(serializeClipboardPayloadSynchronously(preview, runtime)).toEqual(
				payload,
			);
			const holder = document.createElement("div");
			holder.innerHTML = payload.html;
			expect(holder.querySelector("svg")).toBeNull();
			expect(holder.querySelector("hr")).not.toBeNull();
		}

		// 4. Unified mobile width feeds mobileTileCap so max-width:30% caps spaced
		// tiles to 4 (86.4px) rather than 9 (201.6px), and missing semanticComputed
		// fails closed on guarded padded dividers.
		const svg18 = {
			viewBox: [0, 0, 18, 18] as const,
			intrinsicWidth: 18,
			intrinsicHeight: 18,
			preserveAspectRatio: null,
			rootAttributes: [] as const,
			children: [] as const,
		};
		const spacedMaxWidthDecl = declaration({
			width: "70%",
			"max-width": "30%",
			"box-sizing": "border-box",
			height: "18px",
			"background-size": "18px 18px",
			"background-repeat": "space no-repeat",
			"background-position": "50% 50%",
		});
		const spacedPlan = planWechatHrSvgLayout({
			computed: spacedMaxWidthDecl,
			semanticComputed: spacedMaxWidthDecl,
			svg: svg18,
			hrRectWidth: 180,
			hrRectHeight: 18,
			previewRectWidth: 600,
		});
		expect(spacedPlan?.tileCount).toBe(4);

		const paddedWithoutSemantic = declaration({
			width: "200px",
			"box-sizing": "border-box",
			height: "36px",
			"padding-top": "9px",
			"padding-right": "10px",
			"padding-bottom": "9px",
			"padding-left": "10px",
			"background-origin": "padding-box",
			"background-clip": "border-box",
			"background-size": "18px 18px",
			"background-repeat": "no-repeat",
			"background-position": "50% 9px",
		});
		expect(
			planWechatHrSvgLayout({
				computed: paddedWithoutSemantic,
				semanticComputed: null,
				svg: svg18,
				hrRectWidth: 200,
				hrRectHeight: 36,
				previewRectWidth: 600,
			}),
		).toBeNull();

		// 5. content-box percentage symmetry: width:200px + max-width:30% (86.4px)
		// admits 80px tile and rejects 90px tile symmetrically with width:30%.
		const makeSymContentBox = (size: string) =>
			declaration({
				width: "200px",
				"max-width": "30%",
				"box-sizing": "content-box",
				height: "18px",
				"padding-top": "9px",
				"padding-right": "10px",
				"padding-bottom": "9px",
				"padding-left": "10px",
				"background-origin": "padding-box",
				"background-clip": "border-box",
				"background-size": size,
				"background-repeat": "no-repeat",
				"background-position": "50% 9px",
			});
		expect(
			planWechatHrSvgLayout({
				computed: makeSymContentBox("80px 18px"),
				semanticComputed: makeSymContentBox("80px 18px"),
				svg: svg18,
				hrRectWidth: 200,
				hrRectHeight: 36,
				previewRectWidth: 600,
			}),
		).not.toBeNull();
		expect(
			planWechatHrSvgLayout({
				computed: makeSymContentBox("90px 18px"),
				semanticComputed: makeSymContentBox("90px 18px"),
				svg: svg18,
				hrRectWidth: 200,
				hrRectHeight: 36,
				previewRectWidth: 600,
			}),
		).toBeNull();
	});

	it("fails closed on unprovable mobileTileCap, missing defaultView styles, root export context, non-flow <hr>/root/multi-column, and invalidates freshness on ancestor semantic/writing-mode changes (R11)", () => {
		// 1. Canonical root horizontal padding constant is shared from catalog.
		expect(CATALOG_MAX_ROOT_PADDING).toBe(16);
		expect(FINALIZE_MAX_ROOT_PADDING).toBe(CATALOG_MAX_ROOT_PADDING);

		// 2. R11-R2-B1: space / round / spaced repeat fail closed when canonical
		// mobile width is unprovable (null semanticComputed, calc() max-width, or
		// unprovable flex containing block).
		const svg18 = {
			viewBox: [0, 0, 18, 18] as const,
			intrinsicWidth: 18,
			intrinsicHeight: 18,
			preserveAspectRatio: null,
			rootAttributes: [] as const,
			children: [] as const,
		};
		for (const [repeat, bgSize] of [
			["space no-repeat", "18px 18px"],
			["round no-repeat", "18px 18px"],
			["repeat no-repeat", "40px 18px"],
		] as const) {
			const baseDecl = declaration({
				display: "block",
				width: "70%",
				"max-width": "none",
				"box-sizing": "border-box",
				height: "18px",
				"background-size": bgSize,
				"background-repeat": repeat,
				"background-position": "center",
			});
			expect(
				planWechatHrSvgLayout({
					computed: baseDecl,
					semanticComputed: null,
					svg: svg18,
					hrRectWidth: 420,
					hrRectHeight: 18,
					previewRectWidth: 600,
				}),
			).toBeNull();

			const calcMaxDecl = declaration({
				display: "block",
				width: "70%",
				"max-width": "calc(50% + 10px)",
				"box-sizing": "border-box",
				height: "18px",
				"background-size": bgSize,
				"background-repeat": repeat,
				"background-position": "center",
			});
			expect(
				planWechatHrSvgLayout({
					computed: baseDecl,
					semanticComputed: calcMaxDecl,
					svg: svg18,
					hrRectWidth: 420,
					hrRectHeight: 18,
					previewRectWidth: 600,
				}),
			).toBeNull();

			expect(
				planWechatHrSvgLayout({
					computed: baseDecl,
					semanticComputed: baseDecl,
					svg: svg18,
					hrRectWidth: 420,
					hrRectHeight: 18,
					previewRectWidth: 600,
					resolveMobileContainingBlockWidth: () => null,
				}),
			).toBeNull();
		}

		// Missing getComputedStyle result fails closed instead of substituting
		// <hr>'s computed style for previewRoot or ancestors.
		const detachedDoc = document.implementation.createHTMLDocument("detached");
		const detachedRoot = detachedDoc.createElement("article");
		const detachedHr = detachedDoc.createElement("hr");
		detachedRoot.appendChild(detachedHr);
		expect(
			resolveHrMobileContainingBlockWidth(
				detachedHr,
				detachedRoot,
				() => null,
				null,
			),
		).toBeNull();
		const detachedHrStyle = declaration({
			display: "block",
			visibility: "visible",
			opacity: "1",
			width: "70%",
			height: "18px",
			"box-sizing": "border-box",
			"background-image": SOLID_RED_SVG,
			"background-size": "18px 18px",
			"background-repeat": "space no-repeat",
			"background-position": "center",
		});
		expect(
			captureWechatHrSvgBackground(
				detachedHr,
				detachedHrStyle,
				null,
				detachedRoot,
			),
		).toBeNull();

		// 3. R11-R2-B2: previewRoot reads export-context styles (ignoring editor
		// live padding, honoring export border), and symmetric normal-flow checks
		// reject non-block/multi-column/vertical-writing-mode on root, ancestors,
		// and <hr> itself.
		const preview = document.createElement("article");
		const wrapper = document.createElement("div");
		const hr = document.createElement("hr");
		wrapper.appendChild(hr);
		preview.appendChild(wrapper);
		document.body.appendChild(preview);
		mountedPreviews.push(preview);

		const makeSemantics = (
			rootExportStyle: CSSStyleDeclaration,
			rootSemStyle: CSSStyleDeclaration | null,
			ancSemStyle: CSSStyleDeclaration | null,
		) =>
			({
				cleanup: () => undefined,
				getComputedStyle: (el: Element) => {
					if (el === preview) return rootSemStyle;
					if (el === wrapper) return ancSemStyle;
					return null;
				},
				getFormattingOwnerDisplay: () => "block",
				getRefreshGeneration: () => 1,
				getRootComputedStyle: (el: Element) =>
					el === preview ? rootExportStyle : null,
				getSourceComputedStyle: () => declaration({ display: "block" }),
				rasterizesVisualRoots: false,
				refresh: () => undefined,
			}) as unknown as WechatDimensionSemanticsContext;

		const normalHr = declaration({
			display: "block",
			position: "static",
			float: "none",
			"writing-mode": "horizontal-tb",
		});
		const normalAnc = declaration({
			display: "block",
			position: "static",
			float: "none",
			"writing-mode": "horizontal-tb",
			"column-count": "auto",
			"column-width": "auto",
			"box-sizing": "border-box",
			width: "auto",
			"max-width": "none",
			"margin-left": "0px",
			"margin-right": "0px",
			"padding-left": "0px",
			"padding-right": "0px",
			"border-left-style": "none",
			"border-right-style": "none",
		});
		// Live previewRoot carries editor.css 28px padding and border:0, while
		// export context has padding:0 and 4px left/right border -> 288 - 8 = 280.
		const liveEditorRoot = declaration({
			display: "block",
			"writing-mode": "horizontal-tb",
			"padding-left": "28px",
			"padding-right": "28px",
			"border-left-style": "none",
			"border-right-style": "none",
		});
		const exportBorderedRoot = declaration({
			display: "block",
			"writing-mode": "horizontal-tb",
			"padding-left": "0px",
			"padding-right": "0px",
			"border-left-style": "solid",
			"border-left-width": "4px",
			"border-right-style": "solid",
			"border-right-width": "4px",
		});
		expect(
			resolveHrMobileContainingBlockWidth(
				hr,
				preview,
				(el) =>
					el === preview ? liveEditorRoot : el === wrapper ? normalAnc : normalHr,
				makeSemantics(exportBorderedRoot, liveEditorRoot, normalAnc),
			),
		).toBe(280);

		// Reject root display:flex / inline / writing-mode:vertical-rl / column-count:2.
		for (const badRootOverrides of [
			{ display: "flex" },
			{ display: "inline" },
			{ display: "table" },
			{ "writing-mode": "vertical-rl" },
			{ "column-count": "2" },
			{ "column-width": "120px" },
		]) {
			const badRoot = declaration({
				display: "block",
				"writing-mode": "horizontal-tb",
				"padding-left": "0px",
				"padding-right": "0px",
				"border-left-style": "none",
				"border-right-style": "none",
				...badRootOverrides,
			});
			expect(
				resolveHrMobileContainingBlockWidth(
					hr,
					preview,
					(el) =>
						el === preview ? badRoot : el === wrapper ? normalAnc : normalHr,
					makeSemantics(badRoot, badRoot, normalAnc),
				),
			).toBeNull();
		}

		// Reject multi-column ancestor.
		for (const colOverrides of [
			{ "column-count": "2" },
			{ "column-width": "120px" },
		]) {
			const colAnc = declaration({
				display: "block",
				position: "static",
				float: "none",
				"writing-mode": "horizontal-tb",
				"box-sizing": "border-box",
				width: "auto",
				"max-width": "none",
				"padding-left": "0px",
				"padding-right": "0px",
				"border-left-style": "none",
				"border-right-style": "none",
				...colOverrides,
			});
			expect(
				resolveHrMobileContainingBlockWidth(
					hr,
					preview,
					(el) =>
						el === preview
							? exportBorderedRoot
							: el === wrapper
								? colAnc
								: normalHr,
					makeSemantics(exportBorderedRoot, exportBorderedRoot, colAnc),
				),
			).toBeNull();
		}

		// Reject non-normal-flow or vertical-writing-mode <hr> itself.
		for (const badHrOverrides of [
			{ display: "inline-block" },
			{ position: "absolute" },
			{ position: "fixed" },
			{ float: "left" },
			{ "writing-mode": "vertical-rl" },
		]) {
			const badHr = declaration({
				display: "block",
				position: "static",
				float: "none",
				"writing-mode": "horizontal-tb",
				...badHrOverrides,
			});
			expect(
				resolveHrMobileContainingBlockWidth(
					hr,
					preview,
					(el) =>
						el === preview
							? exportBorderedRoot
							: el === wrapper
								? normalAnc
								: badHr,
					makeSemantics(exportBorderedRoot, exportBorderedRoot, normalAnc),
				),
			).toBeNull();
		}

		// 4. R11-R2-B3: Freshness signature & collectPreparedSignatures invalidate
		// when desktop pixels stay 60px but ancestor semantic padding changes from
		// 60px to calc(5% + 30px), or ancestor writing-mode flips to vertical-rl,
		// or root export border / portable padding token changes.
		const hrSvgStyle = declaration({
			display: "block",
			position: "static",
			float: "none",
			"writing-mode": "horizontal-tb",
			visibility: "visible",
			opacity: "1",
			width: "70%",
			height: "36px",
			"padding-top": "9px",
			"padding-bottom": "9px",
			"box-sizing": "border-box",
			"background-image": SOLID_RED_SVG,
			"background-size": "18px 18px",
			"background-repeat": "no-repeat",
			"background-position": "center",
		});
		const makeFreshnessCase = (overrides: {
			ancSemPaddingLeft?: string;
			ancWritingMode?: string;
			rootExportBorderLeft?: string;
			rootPortablePaddingToken?: string;
		}) => {
			const ancComp = declaration({
				display: "block",
				position: "static",
				float: "none",
				"writing-mode": overrides.ancWritingMode ?? "horizontal-tb",
				"column-count": "auto",
				"column-width": "auto",
				"box-sizing": "border-box",
				"padding-left": "60px",
				"padding-right": "0px",
				"border-left-style": "none",
				"border-right-style": "none",
			});
			const ancSem = declaration({
				width: "auto",
				"max-width": "none",
				"margin-left": "0px",
				"margin-right": "0px",
				"padding-left": overrides.ancSemPaddingLeft ?? "60px",
				"padding-right": "0px",
			});
			const rootExp = declaration({
				display: "block",
				"writing-mode": "horizontal-tb",
				"column-count": "auto",
				"column-width": "auto",
				"padding-left": "16px",
				"padding-right": "0px",
				"--easymde-portable-padding-left":
					overrides.rootPortablePaddingToken ?? "",
				"--easymde-portable-padding-right": "",
				"border-left-style": overrides.rootExportBorderLeft ? "solid" : "none",
				"border-left-width": overrides.rootExportBorderLeft ?? "0px",
				"border-right-style": "none",
				"border-right-width": "0px",
			});
			const resolver = (el: Element, pseudoElement?: string) => {
				if (pseudoElement) return declaration({ content: "none" });
				if (el === hr) return hrSvgStyle;
				if (el === wrapper) return ancComp;
				if (el === preview) {
					return el.hasAttribute(WECHAT_EXPORT_STYLE_CONTEXT_ATTRIBUTE)
						? rootExp
						: liveEditorRoot;
				}
				return declaration({ display: "block" });
			};
			const semantics = makeSemantics(rootExp, rootExp, ancSem);
			const hrSig = hrSvgBackgroundFreshnessSignature(
				hr,
				hrSvgStyle,
				semantics,
				preview,
				resolver,
			);
			const bundle = collectPreparedSignatures({
				preview,
				runtime: mockStyleRuntime(resolver),
				dimensionSemantics: semantics,
			});
			return { hrSig, bundle };
		};

		const baseFresh = makeFreshnessCase({});
		const calcPadFresh = makeFreshnessCase({
			ancSemPaddingLeft: "calc(5% + 30px)",
		});
		const verticalModeFresh = makeFreshnessCase({
			ancWritingMode: "vertical-rl",
		});
		const rootBorderFresh = makeFreshnessCase({
			rootExportBorderLeft: "4px",
		});
		const rootTokenFresh = makeFreshnessCase({
			rootPortablePaddingToken: "10%",
		});

		expect(calcPadFresh.hrSig).not.toBe(baseFresh.hrSig);
		expect(calcPadFresh.bundle.layout).not.toBe(baseFresh.bundle.layout);
		expect(calcPadFresh.bundle.dimension).not.toBe(baseFresh.bundle.dimension);

		expect(verticalModeFresh.hrSig).not.toBe(baseFresh.hrSig);
		expect(verticalModeFresh.bundle.layout).not.toBe(baseFresh.bundle.layout);
		expect(verticalModeFresh.bundle.dimension).not.toBe(
			baseFresh.bundle.dimension,
		);

		expect(rootBorderFresh.hrSig).not.toBe(baseFresh.hrSig);
		expect(rootBorderFresh.bundle.layout).not.toBe(baseFresh.bundle.layout);

		expect(rootTokenFresh.hrSig).not.toBe(baseFresh.hrSig);
		expect(rootTokenFresh.bundle.layout).not.toBe(baseFresh.bundle.layout);

		// 5. R12-R1-P1 #1: Hidden preview where rootExport has 0px padding while
		// un-contextualized rootSemantic still carries editor.css calc(...) paper
		// padding must preserve the 288px containing block (not fail closed).
		const editorCalcRoot = declaration({
			display: "block",
			position: "static",
			float: "none",
			"writing-mode": "horizontal-tb",
			"padding-left": "calc(max(clamp(14px, 4.5%, 22px), calc((100% - 680px) / 4)) - 5px)",
			"padding-right": "calc(max(clamp(14px, 4.5%, 22px), calc((100% - 680px) / 4)) - 5px)",
			"border-left-style": "none",
			"border-right-style": "none",
		});
		const exportPlainRoot = declaration({
			display: "block",
			position: "static",
			float: "none",
			"writing-mode": "horizontal-tb",
			"padding-left": "0px",
			"padding-right": "0px",
			"border-left-style": "none",
			"border-right-style": "none",
		});
		expect(
			resolveHrMobileContainingBlockWidth(
				hr,
				preview,
				(el) =>
					el === preview ? editorCalcRoot : el === wrapper ? normalAnc : normalHr,
				makeSemantics(exportPlainRoot, editorCalcRoot, normalAnc),
			),
		).toBe(288);

		// 6. R12-R1-P1 #2: Unpadded single-tile `space` inside a narrow `width:20%`
		// container (288 * 0.2 = 57.6px < 110px tile) and `position:absolute` <hr>
		// must fail closed rather than shrinking or bypassing containing-block checks.
		const wide110Decl = declaration({
			display: "block",
			position: "static",
			float: "none",
			"writing-mode": "horizontal-tb",
			"column-count": "auto",
			"column-width": "auto",
			width: "100%",
			"max-width": "none",
			height: "18px",
			"box-sizing": "border-box",
			"background-size": "110px 18px",
			"background-repeat": "space no-repeat",
			"background-position": "center",
		});
		expect(
			planWechatHrSvgLayout({
				computed: wide110Decl,
				semanticComputed: wide110Decl,
				svg: {
					viewBox: [0, 0, 110, 18],
					intrinsicWidth: 110,
					intrinsicHeight: 18,
					preserveAspectRatio: "none",
					rootAttributes: [],
					children: [],
				},
				hrRectWidth: 120,
				hrRectHeight: 18,
				previewRectWidth: 600,
				resolveMobileContainingBlockWidth: () => 57.6,
			}),
		).toBeNull();
		expect(
			planWechatHrSvgLayout({
				computed: wide110Decl,
				semanticComputed: wide110Decl,
				svg: {
					viewBox: [0, 0, 110, 18],
					intrinsicWidth: 110,
					intrinsicHeight: 18,
					preserveAspectRatio: "none",
					rootAttributes: [],
					children: [],
				},
				hrRectWidth: 120,
				hrRectHeight: 18,
				previewRectWidth: 600,
				resolveMobileContainingBlockWidth: () => null,
			}),
		).toBeNull();

		// 7. R12-R1-P2 #3: Symmetric checks reject root position:absolute/float:left
		// and <hr> multi-column (column-count:2 / column-width:120px), and changes
		// to those properties invalidate freshness signatures.
		for (const badRootPos of [{ position: "absolute" }, { float: "left" }]) {
			const badRoot = declaration({
				display: "block",
				position: "static",
				float: "none",
				"writing-mode": "horizontal-tb",
				"padding-left": "0px",
				"padding-right": "0px",
				"border-left-style": "none",
				"border-right-style": "none",
				...badRootPos,
			});
			expect(
				resolveHrMobileContainingBlockWidth(
					hr,
					preview,
					(el) =>
						el === preview ? badRoot : el === wrapper ? normalAnc : normalHr,
					makeSemantics(badRoot, badRoot, normalAnc),
				),
			).toBeNull();
		}

		for (const hrColOverrides of [
			{ "column-count": "2" },
			{ "column-width": "120px" },
		]) {
			const multiColHr = declaration({
				display: "block",
				position: "static",
				float: "none",
				"writing-mode": "horizontal-tb",
				"column-count": "auto",
				"column-width": "auto",
				visibility: "visible",
				opacity: "1",
				width: "70%",
				height: "18px",
				"box-sizing": "border-box",
				"background-image": SOLID_RED_SVG,
				"background-size": "18px 18px",
				"background-repeat": "space no-repeat",
				"background-position": "center",
				...hrColOverrides,
			});
			expect(
				resolveHrMobileContainingBlockWidth(
					hr,
					preview,
					(el) =>
						el === preview
							? exportPlainRoot
							: el === wrapper
								? normalAnc
								: multiColHr,
					makeSemantics(exportPlainRoot, exportPlainRoot, normalAnc),
				),
			).toBeNull();
			expect(
				captureWechatHrSvgBackground(
					hr,
					multiColHr,
					makeSemantics(exportPlainRoot, exportPlainRoot, normalAnc),
					preview,
					(el) =>
						el === preview
							? exportPlainRoot
							: el === wrapper
								? normalAnc
								: multiColHr,
				),
			).toBeNull();
		}

		const hrMultiColSig = hrSvgBackgroundFreshnessSignature(
			hr,
			declaration({
				display: "block",
				position: "static",
				float: "none",
				"writing-mode": "horizontal-tb",
				"column-count": "2",
				"column-width": "auto",
				visibility: "visible",
				opacity: "1",
				width: "70%",
				height: "36px",
				"padding-top": "9px",
				"padding-bottom": "9px",
				"box-sizing": "border-box",
				"background-image": SOLID_RED_SVG,
				"background-size": "18px 18px",
				"background-repeat": "no-repeat",
				"background-position": "center",
			}),
			makeSemantics(exportPlainRoot, exportPlainRoot, normalAnc),
			preview,
			(el) =>
				el === preview ? exportPlainRoot : el === wrapper ? normalAnc : hrSvgStyle,
		);
		const hrSingleColSig = hrSvgBackgroundFreshnessSignature(
			hr,
			hrSvgStyle,
			makeSemantics(exportPlainRoot, exportPlainRoot, normalAnc),
			preview,
			(el) =>
				el === preview ? exportPlainRoot : el === wrapper ? normalAnc : hrSvgStyle,
		);
		expect(hrMultiColSig).not.toBe(hrSingleColSig);

		const absRootExp = declaration({
			display: "block",
			position: "absolute",
			float: "none",
			"writing-mode": "horizontal-tb",
			"column-count": "auto",
			"column-width": "auto",
			"padding-left": "0px",
			"padding-right": "0px",
			"border-left-style": "none",
			"border-right-style": "none",
		});
		const absRootSig = hrSvgBackgroundFreshnessSignature(
			hr,
			hrSvgStyle,
			makeSemantics(absRootExp, absRootExp, normalAnc),
			preview,
			(el) =>
				el === preview ? absRootExp : el === wrapper ? normalAnc : hrSvgStyle,
		);
		expect(absRootSig).not.toBe(hrSingleColSig);
	});

	it("guards continuous repeat-x against non-flow root/ancestors and rejects multi-tile space/round/repeat whose tile exceeds mobile width (R13)", async () => {
		// 1. mobileTileCap returns 0 when even a single tile exceeds mobile width.
		expect(mobileTileCap(110, 106.56)).toBe(0);
		expect(mobileTileCap(110, 112)).toBe(1);
		expect(mobileTileCap(18, 86.4)).toBe(4);
		expect(mobileTileCap(18, 0)).toBe(0);

		const svg110 = {
			viewBox: [0, 0, 110, 18] as const,
			intrinsicWidth: 110,
			intrinsicHeight: 18,
			preserveAspectRatio: null,
			rootAttributes: [] as const,
			children: [] as const,
		};
		const wideRedSvg = svgBgUrl(
			'<svg xmlns="http://www.w3.org/2000/svg" width="110" height="18" viewBox="0 0 110 18"><rect x="100" width="10" height="18" fill="#ff0000"/></svg>',
		);

		// 2. R13-R1-P1 #1: continuous repeat-x must reject out-of-flow previewRoot
		// (`position:absolute`) and out-of-flow ancestors (`float:left`, etc.)
		// across both sync and async serialization, while preserving normal flow.
		const runContinuousRepeatScenario = async (
			rootOverrides: Record<string, string>,
			wrapperOverrides: Record<string, string>,
		) => {
			const preview = document.createElement("article");
			const wrapper = document.createElement("div");
			const hr = document.createElement("hr");
			wrapper.appendChild(hr);
			preview.appendChild(wrapper);
			document.body.appendChild(preview);
			mountedPreviews.push(preview);
			Object.defineProperty(preview, "getBoundingClientRect", {
				value: () => ({ width: 240, height: 100 }),
			});
			Object.defineProperty(hr, "getBoundingClientRect", {
				value: () => ({ width: 240, height: 18 }),
			});

			const rootDecl = declaration({
				display: "block",
				position: "static",
				float: "none",
				"writing-mode": "horizontal-tb",
				"column-count": "auto",
				"column-width": "auto",
				"padding-left": "0px",
				"padding-right": "0px",
				"border-left-style": "none",
				"border-right-style": "none",
				width: "240px",
				...rootOverrides,
			});
			const wrapperDecl = declaration({
				display: "block",
				position: "static",
				float: "none",
				"writing-mode": "horizontal-tb",
				"column-count": "auto",
				"column-width": "auto",
				"box-sizing": "border-box",
				width: "100%",
				"max-width": "none",
				"padding-left": "0px",
				"padding-right": "0px",
				"margin-left": "0px",
				"margin-right": "0px",
				"border-left-style": "none",
				"border-right-style": "none",
				...wrapperOverrides,
			});
			const hrDecl = declaration({
				display: "block",
				position: "static",
				float: "none",
				"writing-mode": "horizontal-tb",
				"column-count": "auto",
				"column-width": "auto",
				visibility: "visible",
				opacity: "1",
				"box-sizing": "border-box",
				width: "100%",
				"max-width": "none",
				height: "18px",
				"margin-left": "0px",
				"margin-right": "0px",
				"background-image": SOLID_RED_SVG,
				"background-size": "18px 18px",
				"background-repeat": "repeat-x",
				"background-position": "center",
			});

			const resolver = (el: Element, pseudo?: string | null) => {
				if (pseudo) return declaration({ content: "none" });
				if ("ARTICLE" === el.tagName) return rootDecl;
				if ("DIV" === el.tagName) return wrapperDecl;
				return hrDecl;
			};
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
			expect(syncPayload).not.toBeNull();
			const asyncHolder = document.createElement("div");
			asyncHolder.innerHTML = asyncPayload.html;
			const syncHolder = document.createElement("div");
			syncHolder.innerHTML = syncPayload?.html ?? "";
			return {
				asyncSvgs: asyncHolder.querySelectorAll("svg").length,
				syncSvgs: syncHolder.querySelectorAll("svg").length,
				asyncHrs: asyncHolder.querySelectorAll("hr").length,
				syncHrs: syncHolder.querySelectorAll("hr").length,
				htmlEqual: asyncPayload.html === syncPayload?.html,
			};
		};

		const absRootResult = await runContinuousRepeatScenario(
			{ position: "absolute" },
			{},
		);
		expect(absRootResult).toEqual({
			asyncSvgs: 0,
			syncSvgs: 0,
			asyncHrs: 1,
			syncHrs: 1,
			htmlEqual: true,
		});

		const floatAncestorResult = await runContinuousRepeatScenario(
			{},
			{ float: "left" },
		);
		expect(floatAncestorResult).toEqual({
			asyncSvgs: 0,
			syncSvgs: 0,
			asyncHrs: 1,
			syncHrs: 1,
			htmlEqual: true,
		});

		const normalFlowResult = await runContinuousRepeatScenario({}, {});
		expect(normalFlowResult.asyncSvgs).toBe(14);
		expect(normalFlowResult.syncSvgs).toBe(14);
		expect(normalFlowResult.asyncHrs).toBe(0);
		expect(normalFlowResult.htmlEqual).toBe(true);

		// 3. R13-R1-P1 #2: desktop multi-tile space/round/repeat whose single tile
		// (110px) exceeds mobile width (width:37% -> 106.56px at 288px) must fail
		// closed instead of clamping mobileTileCap to 1.
		for (const repeat of [
			"space no-repeat",
			"round no-repeat",
			"repeat no-repeat",
		] as const) {
			const narrowMultiTileDecl = declaration({
				display: "block",
				position: "static",
				float: "none",
				"writing-mode": "horizontal-tb",
				"column-count": "auto",
				"column-width": "auto",
				"box-sizing": "border-box",
				width: "100%",
				"max-width": "none",
				height: "18px",
				"background-size": "110px 18px",
				"background-repeat": repeat,
				"background-position": "center",
			});
			expect(
				planWechatHrSvgLayout({
					computed: narrowMultiTileDecl,
					semanticComputed: narrowMultiTileDecl,
					svg: svg110,
					hrRectWidth: 222,
					hrRectHeight: 18,
					previewRectWidth: 600,
					resolveMobileContainingBlockWidth: () => 288 * 0.37,
				}),
			).toBeNull();
		}

		// End-to-end sync/async serialization with 37% wrapper + 110px space tile.
		{
			const preview = document.createElement("article");
			const wrapper = document.createElement("div");
			const hr = document.createElement("hr");
			wrapper.appendChild(hr);
			preview.appendChild(wrapper);
			document.body.appendChild(preview);
			mountedPreviews.push(preview);
			Object.defineProperty(preview, "getBoundingClientRect", {
				value: () => ({ width: 600, height: 100 }),
			});
			Object.defineProperty(hr, "getBoundingClientRect", {
				value: () => ({ width: 222, height: 18 }),
			});
			const rootDecl = declaration({
				display: "block",
				position: "static",
				float: "none",
				"writing-mode": "horizontal-tb",
				"column-count": "auto",
				"column-width": "auto",
				"padding-left": "0px",
				"padding-right": "0px",
				"border-left-style": "none",
				"border-right-style": "none",
			});
			const wrapperDecl = declaration({
				display: "block",
				position: "static",
				float: "none",
				"writing-mode": "horizontal-tb",
				"column-count": "auto",
				"column-width": "auto",
				"box-sizing": "border-box",
				width: "37%",
				"max-width": "none",
				"padding-left": "0px",
				"padding-right": "0px",
				"margin-left": "0px",
				"margin-right": "0px",
				"border-left-style": "none",
				"border-right-style": "none",
			});
			const hrDecl = declaration({
				display: "block",
				position: "static",
				float: "none",
				"writing-mode": "horizontal-tb",
				"column-count": "auto",
				"column-width": "auto",
				visibility: "visible",
				opacity: "1",
				"box-sizing": "border-box",
				width: "100%",
				"max-width": "none",
				height: "18px",
				"margin-left": "0px",
				"margin-right": "0px",
				"background-image": wideRedSvg,
				"background-size": "110px 18px",
				"background-repeat": "space no-repeat",
				"background-position": "center",
			});
			const runtime = mockStyleRuntime((el, pseudo) => {
				if (pseudo) return declaration({ content: "none" });
				if ("ARTICLE" === el.tagName) return rootDecl;
				if ("DIV" === el.tagName) return wrapperDecl;
				return hrDecl;
			});
			const asyncPayload = await serializeClipboardPayload(
				preview,
				runtime,
				new Map(),
			);
			const syncPayload = serializeClipboardPayloadSynchronously(
				preview,
				runtime,
			);
			expect(syncPayload).not.toBeNull();
			expect(asyncPayload.html).toBe(syncPayload?.html);
			const holder = document.createElement("div");
			holder.innerHTML = asyncPayload.html;
			expect(holder.querySelectorAll("svg")).toHaveLength(0);
			expect(holder.querySelectorAll("hr")).toHaveLength(1);
		}

		// 4. When desktop fits 2 space tiles and mobile width (144px) fits 1 full
		// 110px tile, tileCount caps to 1 and respects positionalJustify.
		for (const [bgPos, expectedJustify] of [
			["left center", "flex-start"],
			["center", "center"],
			["right center", "flex-end"],
		] as const) {
			const singleCapDecl = declaration({
				display: "block",
				"box-sizing": "border-box",
				width: "50%",
				"max-width": "none",
				height: "18px",
				"background-size": "110px 18px",
				"background-repeat": "space no-repeat",
				"background-position": bgPos,
			});
			expect(
				planWechatHrSvgLayout({
					computed: singleCapDecl,
					semanticComputed: singleCapDecl,
					svg: svg110,
					hrRectWidth: 300,
					hrRectHeight: 18,
					previewRectWidth: 600,
				}),
			).toMatchObject({
				tileCount: 1,
				justifyContent: expectedJustify,
				continuousTile: false,
			});
		}

		// 5. R14-R1-P1: When desktop multi-tile `space` collapses to 1 tile on
		// mobile (width:50% -> 144px, 110px tile), non-exact positions (e.g.
		// `right 17px center`, `left 10px center`, `35% center`) must fail closed
		// instead of defaulting `positionalJustify` to `flex-start`.
		for (const unmappedPos of [
			"right 17px center",
			"left 10px center",
			"35% center",
		] as const) {
			const offsetSpaceDecl = declaration({
				display: "block",
				"box-sizing": "border-box",
				width: "50%",
				"max-width": "none",
				height: "18px",
				"background-size": "110px 18px",
				"background-repeat": "space no-repeat",
				"background-position": unmappedPos,
			});
			expect(
				planWechatHrSvgLayout({
					computed: offsetSpaceDecl,
					semanticComputed: offsetSpaceDecl,
					svg: svg110,
					hrRectWidth: 300,
					hrRectHeight: 18,
					previewRectWidth: 600,
				}),
			).toBeNull();
		}

		// 6. R14-R1-P2: Mobile multi-tile count respects `tile.slotWidth` (not only
		// `tile.graphicWidth`). When a padded 110x18 slot containing an 18x18 SVG
		// fits 2 slots on desktop (300px) but only 1 full slot on mobile (144px),
		// `space`, `repeat-x`, and `round` must fail closed instead of emitting 2
		// SVGs or losing intra-slot positioning.
		const svg18 = {
			viewBox: [0, 0, 18, 18] as const,
			intrinsicWidth: 18,
			intrinsicHeight: 18,
			preserveAspectRatio: null,
			rootAttributes: [] as const,
			children: [] as const,
		};
		for (const repeat of [
			"space no-repeat",
			"repeat-x",
			"round no-repeat",
		] as const) {
			for (const bgPos of ["right center", "center"] as const) {
				const paddedSlotDecl = declaration({
					display: "block",
					"box-sizing": "border-box",
					width: "50%",
					"max-width": "none",
					height: "18px",
					"background-size": "110px 18px",
					"background-repeat": repeat,
					"background-position": bgPos,
				});
				expect(
					planWechatHrSvgLayout({
						computed: paddedSlotDecl,
						semanticComputed: paddedSlotDecl,
						svg: svg18,
						hrRectWidth: 300,
						hrRectHeight: 18,
						previewRectWidth: 600,
					}),
				).toBeNull();
			}
		}

		// 7. R15-R1-P2 & R16-R1-P2: CSS `round` scales slots to fit an integer
		// count (`Math.max(1, Math.round(mobileWidth / slotWidth))`), and multi-tile
		// `space-around` only preserves native `round` when the repeat origin has
		// zero phase shift (`left` / `right` / `0px`, no offset), intra-slot SVG
		// alignment is centered (`xMid`/`YMid` or default), and the scaled slot
		// does not compress the graphic itself.
		for (const bgPos of ["left center", "right center"] as const) {
			for (const preserveAspectRatio of [null, "xMidYMid meet"] as const) {
				const roundTwoSlotDecl = declaration({
					display: "block",
					"box-sizing": "border-box",
					width: "50%",
					"max-width": "none",
					height: "18px",
					"background-size": "80px 18px",
					"background-repeat": "round no-repeat",
					"background-position": bgPos,
				});
				expect(
					planWechatHrSvgLayout({
						computed: roundTwoSlotDecl,
						semanticComputed: roundTwoSlotDecl,
						svg: { ...svg18, preserveAspectRatio },
						hrRectWidth: 160,
						hrRectHeight: 18,
						previewRectWidth: 320,
					}),
				).toMatchObject({
					tileCount: 2,
					justifyContent: "space-around",
					continuousTile: false,
				});
			}
		}

		for (const shiftedPos of [
			"right 17px center",
			"center center",
			"25% center",
		] as const) {
			const shiftedRoundDecl = declaration({
				display: "block",
				"box-sizing": "border-box",
				width: "50%",
				"max-width": "none",
				height: "18px",
				"background-size": "80px 18px",
				"background-repeat": "round no-repeat",
				"background-position": shiftedPos,
			});
			expect(
				planWechatHrSvgLayout({
					computed: shiftedRoundDecl,
					semanticComputed: shiftedRoundDecl,
					svg: svg18,
					hrRectWidth: 160,
					hrRectHeight: 18,
					previewRectWidth: 320,
				}),
			).toBeNull();
		}

		for (const nonCenteredPar of ["xMinYMid meet", "xMaxYMid meet"] as const) {
			const roundLeftDecl = declaration({
				display: "block",
				"box-sizing": "border-box",
				width: "50%",
				"max-width": "none",
				height: "18px",
				"background-size": "80px 18px",
				"background-repeat": "round no-repeat",
				"background-position": "left center",
			});
			expect(
				planWechatHrSvgLayout({
					computed: roundLeftDecl,
					semanticComputed: roundLeftDecl,
					svg: { ...svg18, preserveAspectRatio: nonCenteredPar },
					hrRectWidth: 160,
					hrRectHeight: 18,
					previewRectWidth: 320,
				}),
			).toBeNull();
		}
	});
});
