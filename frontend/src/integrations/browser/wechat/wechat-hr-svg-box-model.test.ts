import { afterEach, describe, expect, it } from "vitest";
import { declaration, mockStyleRuntime } from "./wechat-clipboard-test-fixtures";
import { resolveHrBoxGeometry } from "./wechat-hr-svg-box-model";
import {
	serializeClipboardPayload,
	serializeClipboardPayloadSynchronously,
} from "./wechat-portable-serialization";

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
});
