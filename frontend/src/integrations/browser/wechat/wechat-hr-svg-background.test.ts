import { afterEach, describe, expect, it, vi } from "vitest";
import { createBrowserWechatClipboard } from "./create-browser-wechat-clipboard";
import {
	blobText,
	computedStyle,
	declaration,
	installClipboardTestEnvironment,
	mockStyleRuntime,
	prepareClipboard,
} from "./wechat-clipboard-test-fixtures";
import { createDimensionSemanticsContext } from "./wechat-dimension-semantics";
import { collectPreparedSignatures } from "./wechat-fidelity-signature";
import {
	extractSingleSvgDataUrlMarkup,
	isSafeStaticSvgColor,
	MAX_HR_SVG_DATA_URL_LENGTH,
	MAX_HR_SVG_ELEMENTS,
	parseSafeStaticHrSvg,
} from "./wechat-hr-svg-background";
import {
	serializeClipboardPayload,
	serializeClipboardPayloadSynchronously,
} from "./wechat-portable-serialization";

const ANIMAL_ISLAND_PAW_BG = `url("data:image/svg+xml;utf8,<svg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 32 18'><ellipse cx='16' cy='13' rx='5' ry='3.8' fill='%2319c8b9'/><circle cx='9' cy='6' r='2.3' fill='%2319c8b9'/><circle cx='14' cy='3' r='2.3' fill='%2319c8b9'/><circle cx='19' cy='3' r='2.3' fill='%2319c8b9'/><circle cx='24' cy='6' r='2.3' fill='%2319c8b9'/></svg>")`;

const THIN_STROKE_SVG =
	'<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 .04 .04"><line x1="0" y1=".02" x2=".04" y2=".02" fill="none" stroke="#19c8b9" stroke-width=".004" stroke-dasharray=".004 .003" stroke-dashoffset="-.001"/></svg>';

function svgBgUrl(svg: string): string {
	return `url("data:image/svg+xml;utf8,${encodeURIComponent(svg)}")`;
}

const connectedPreviews: HTMLElement[] = [];

function mountPreviewFixture(preview: HTMLElement): void {
	document.body.append(preview);
	connectedPreviews.push(preview);
}

function buildPreviewWithHr(
	hrStyles: Record<string, string>,
	options?: Readonly<{
		hrRectWidth?: number;
		hrRectHeight?: number;
		previewRectWidth?: number;
		html?: string;
		plainText?: string;
	}>,
) {
	const preview = document.createElement("article");
	preview.setAttribute("data-easymde-preview-html-sink", "1");
	preview.innerHTML = options?.html ?? "<p>Before</p><hr><p>After</p>";
	Object.defineProperty(preview, "innerText", {
		configurable: true,
		value: options?.plainText ?? "Before\n\nAfter",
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
	mountPreviewFixture(preview);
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

describe("wechat-hr-svg-background", () => {
	installClipboardTestEnvironment();
	afterEach(() => {
		while (connectedPreviews.length > 0) {
			connectedPreviews.pop()?.remove();
		}
	});

	describe("SVG sanitizer & validator", () => {
		it("parses safe static geometric SVG primitives across UTF-8, escaped quotes, and base64", () => {
			const parsed = parseSafeStaticHrSvg(ANIMAL_ISLAND_PAW_BG, document);
			expect(parsed).not.toBeNull();
			expect(parsed?.viewBox).toEqual([0, 0, 32, 18]);
			expect(parsed?.children.map((c) => c.tag)).toEqual([
				"ellipse",
				"circle",
				"circle",
				"circle",
				"circle",
			]);

			const doubleQuotedEscaped =
				'url("data:image/svg+xml;utf8,<svg xmlns=\\"http://www.w3.org/2000/svg\\" viewBox=\\"0 0 40 16\\"><g fill=\\"teal\\"><path d=\\"M2 8 L20 2 L38 8 L20 14 Z\\"/><rect x=\\"1\\" y=\\"1\\" width=\\"4\\" height=\\"4\\" rx=\\"1\\"/><line x1=\\"0\\" y1=\\"8\\" x2=\\"40\\" y2=\\"8\\" stroke=\\"rgb(25, 200, 185)\\" stroke-width=\\"1.5\\"/><polygon points=\\"2,2 8,2 5,7\\"/><polyline points=\\"0,10 10,12 20,10\\" fill=\\"none\\" stroke=\\"#19c8b9\\" stroke-width=\\"1\\"/></g></svg>")';
			const escapedParsed = parseSafeStaticHrSvg(doubleQuotedEscaped, document);
			expect(escapedParsed).not.toBeNull();
			expect(escapedParsed?.viewBox).toEqual([0, 0, 40, 16]);
			expect(escapedParsed?.children[0]?.tag).toBe("g");
			expect(escapedParsed?.children[0]?.children.map((c) => c.tag)).toEqual([
				"path",
				"rect",
				"line",
				"polygon",
				"polyline",
			]);

			const rawSvg =
				'<svg xmlns="http://www.w3.org/2000/svg" width="24" height="12"><circle cx="12" cy="6" r="4" fill="#19c8b9"/></svg>';
			const base64Bg = `url("data:image/svg+xml;base64,${btoa(rawSvg)}")`;
			const base64Parsed = parseSafeStaticHrSvg(base64Bg, document);
			expect(base64Parsed).not.toBeNull();
			expect(base64Parsed?.viewBox).toEqual([0, 0, 24, 12]);
			expect(base64Parsed?.intrinsicWidth).toBe(24);
			expect(base64Parsed?.intrinsicHeight).toBe(12);
		});

		it("validates safe solid colors strictly", () => {
			expect(isSafeStaticSvgColor("#19c8b9")).toBe(true);
			expect(isSafeStaticSvgColor("#fff")).toBe(true);
			expect(isSafeStaticSvgColor("rgb(25, 200, 185)")).toBe(true);
			expect(isSafeStaticSvgColor("rgba(25, 200, 185, 0.5)")).toBe(true);
			expect(isSafeStaticSvgColor("rgb(25 200 185 / 50%)")).toBe(true);
			expect(isSafeStaticSvgColor("teal")).toBe(true);
			expect(isSafeStaticSvgColor("currentColor")).toBe(true);
			expect(isSafeStaticSvgColor("none")).toBe(true);

			expect(isSafeStaticSvgColor("url(#grad)")).toBe(false);
			expect(isSafeStaticSvgColor("var(--ai-primary)")).toBe(false);
			expect(isSafeStaticSvgColor("expression(alert(1))")).toBe(false);
			expect(isSafeStaticSvgColor("rgba(25, 200, 185, alert(1))")).toBe(false);
			expect(isSafeStaticSvgColor("notacolor")).toBe(false);
		});

		it("rejects all unsafe, forbidden, malformed, and oversized SVG data URLs", () => {
			const unsafeCases: Array<[string, string]> = [
				[
					"script tag",
					svgBgUrl(
						'<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 32 18"><script>alert(1)</script><circle cx="16" cy="9" r="5" fill="#19c8b9"/></svg>',
					),
				],
				[
					"onload handler",
					svgBgUrl(
						'<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 32 18" onload="alert(1)"><circle cx="16" cy="9" r="5" fill="#19c8b9"/></svg>',
					),
				],
				[
					"onclick handler on primitive",
					svgBgUrl(
						'<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 32 18"><circle cx="16" cy="9" r="5" fill="#19c8b9" onclick="alert(1)"/></svg>',
					),
				],
				[
					"foreignObject",
					svgBgUrl(
						'<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 32 18"><foreignObject width="32" height="18"><div xmlns="http://www.w3.org/1999/xhtml">x</div></foreignObject></svg>',
					),
				],
				[
					"use with external href",
					svgBgUrl(
						'<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 32 18"><use href="https://evil.example/a.svg#x"/></svg>',
					),
				],
				[
					"image with external href",
					svgBgUrl(
						'<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 32 18"><image href="https://evil.example/a.png" width="32" height="18"/></svg>',
					),
				],
				[
					"style element",
					svgBgUrl(
						'<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 32 18"><style>circle{fill:red}</style><circle cx="16" cy="9" r="5"/></svg>',
					),
				],
				[
					"style attribute",
					svgBgUrl(
						'<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 32 18"><circle cx="16" cy="9" r="5" style="fill:red"/></svg>',
					),
				],
				[
					"text element",
					svgBgUrl(
						'<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 32 18"><text x="0" y="10">hi</text></svg>',
					),
				],
				[
					"animate element",
					svgBgUrl(
						'<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 32 18"><circle cx="16" cy="9" r="5" fill="#19c8b9"><animate attributeName="r" from="1" to="5" dur="1s"/></circle></svg>',
					),
				],
				[
					"url() fill paint server",
					svgBgUrl(
						'<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 32 18"><circle cx="16" cy="9" r="5" fill="url(#g)"/></svg>',
					),
				],
				[
					"javascript: attribute",
					svgBgUrl(
						'<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 32 18"><a href="javascript:alert(1)"><circle cx="16" cy="9" r="5" fill="#19c8b9"/></a></svg>',
					),
				],
				[
					"malformed XML",
					svgBgUrl(
						'<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 32 18"><circle cx="16"',
					),
				],
				[
					"DOCTYPE entity",
					svgBgUrl(
						'<!DOCTYPE svg [<!ENTITY x "a">]><svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 32 18"><circle cx="16" cy="9" r="5" fill="#19c8b9"/></svg>',
					),
				],
				[
					"oversized payload",
					svgBgUrl(
						`<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 32 18"><path d="M0 0 ${"L1 1 ".repeat(MAX_HR_SVG_DATA_URL_LENGTH)}" fill="#19c8b9"/></svg>`,
					),
				],
				[
					"element count bomb",
					svgBgUrl(
						`<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 32 18">${'<circle cx="16" cy="9" r="1" fill="#19c8b9"/>'.repeat(MAX_HR_SVG_ELEMENTS + 1)}</svg>`,
					),
				],
				[
					"multi-layer background",
					`${ANIMAL_ISLAND_PAW_BG}, linear-gradient(red, blue)`,
				],
				[
					"invisible paint",
					svgBgUrl(
						'<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 32 18"><circle cx="16" cy="9" r="5" fill="none"/></svg>',
					),
				],
				[
					"out of range coordinate",
					svgBgUrl(
						'<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 32 18"><circle cx="99999" cy="9" r="5" fill="#19c8b9"/></svg>',
					),
				],
				[
					"nested svg",
					svgBgUrl(
						'<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 32 18"><svg viewBox="0 0 10 10"><circle cx="5" cy="5" r="3" fill="#19c8b9"/></svg></svg>',
					),
				],
			];

			for (const [label, bg] of unsafeCases) {
				expect(parseSafeStaticHrSvg(bg, document), label).toBeNull();
			}
			expect(
				extractSingleSvgDataUrlMarkup('url("https://evil.example/x.svg")'),
			).toBeNull();
		});

		it("emits canonical SVGPathData encoding, maps currentColor to #000000, and rejects zero stroke-width", () => {
			const canonicalParsed = parseSafeStaticHrSvg(
				svgBgUrl(
					'<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 20 10"><path d="M 0 , 5   L 20 , 5" fill="none" stroke="currentColor" stroke-width="2"/></svg>',
				),
				document,
			);
			expect(canonicalParsed).not.toBeNull();
			const pathAttrs = Object.fromEntries(
				canonicalParsed?.children[0]?.attributes ?? [],
			);
			expect(pathAttrs.d).toBe("M0 5L20 5");
			expect(pathAttrs.stroke).toBe("#000000");

			const invisibleStroke = parseSafeStaticHrSvg(
				svgBgUrl(
					'<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 20 10"><path d="M0 5L20 5" fill="none" stroke="#19c8b9" stroke-width="0"/></svg>',
				),
				document,
			);
			expect(invisibleStroke).toBeNull();
		});

		it("preserves full SVG user-unit precision for stroke-only artwork", () => {
			const parsed = parseSafeStaticHrSvg(svgBgUrl(THIN_STROKE_SVG), document);
			expect(parsed).not.toBeNull();
			expect(Object.fromEntries(parsed?.children[0]?.attributes ?? [])).toMatchObject({
				fill: "none",
				"stroke-width": "0.004",
				"stroke-dasharray": "0.004 0.003",
				"stroke-dashoffset": "-0.001",
			});
		});
	});

	describe("portable projection, responsiveness, and layout modes", () => {
		it("copies a thin-stroke divider as an 18px SVG tile", async () => {
			const { preview, resolver } = buildPreviewWithHr({
				width: "100px",
				height: "18px",
				"background-image": svgBgUrl(THIN_STROKE_SVG),
				"background-size": "18px 18px",
				"background-repeat": "no-repeat",
			});
			class ClipboardItemStub {
				constructor(public payload: Record<string, Blob | PromiseLike<Blob>>) {}
			}
			const write = vi.fn(async (items: ClipboardItemStub[]) => {
				const html = items[0]?.payload["text/html"];
				if (html) holder.innerHTML = await blobText(html);
			});
			const holder = document.createElement("div");
			const clipboard = createBrowserWechatClipboard({
				...mockStyleRuntime(resolver),
				blob: window.Blob,
				clipboardItem: ClipboardItemStub,
				write: (items) => write(items as ClipboardItemStub[]),
			});
			await expect(clipboard.copy(preview)).resolves.toEqual({
				method: "clipboard",
				status: "copied",
			});
			expect(write).toHaveBeenCalledTimes(1);
			expect(holder.querySelector("hr")).toBeNull();
			const svg = holder.querySelector("svg");
			expect(svg?.getAttribute("viewBox")).toBe("0 0 0.04 0.04");
			expect(svg?.getAttribute("width")).toBe("18");
			expect(svg?.querySelector("line")?.getAttribute("stroke-width")).toBe("0.004");
		});

		it("projects a full-height contain tile with a fractional viewBox and vertical repeat", async () => {
			const { preview, resolver } = buildPreviewWithHr({
				width: "100px",
				height: "18px",
				"background-image": svgBgUrl(
					'<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 1.01 1.01"><rect x="0" y="0" width="1" height="1"/></svg>',
				),
				"background-size": "contain",
				"background-repeat": "repeat",
			});
			const runtime = mockStyleRuntime(resolver);
			const payload = await serializeClipboardPayload(preview, runtime, new Map());
			expect(serializeClipboardPayloadSynchronously(preview, runtime)).toEqual(payload);
			const holder = document.createElement("div");
			holder.innerHTML = payload.html;
			expect(holder.querySelector("hr")).toBeNull();
			const tile = holder.querySelector("svg");
			expect(tile?.getAttribute("viewBox")).toBe("0 0 1.01 1.01");
			expect(tile?.getAttribute("height")).toBe("18");
		});

		it.each([[35.99, 1], [36, 2], [180, 10]])(
			"projects a fractional contain tile at %dpx with %d spaced columns",
			async (width, columns) => {
				const { preview, resolver } = buildPreviewWithHr({
					width: "100%",
					height: "18px",
					"background-image": svgBgUrl(
						'<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 1.01 1.01"><rect width="1" height="1"/></svg>',
					),
					"background-size": "contain",
					"background-repeat": "space no-repeat",
				}, { hrRectWidth: width, hrRectHeight: 18 });
				const payload = await serializeClipboardPayload(preview, mockStyleRuntime(resolver), new Map());
				const holder = document.createElement("div");
				holder.innerHTML = payload.html;
				expect(holder.querySelectorAll("svg")).toHaveLength(columns);
			},
		);

		it("projects spaced repeat-x <hr> SVG background to responsive <section> with 5 inline <svg> tiles and zero plain-text artifacts", async () => {
			const { preview, resolver } = buildPreviewWithHr(
				{
					height: "18px",
					width: "70%",
					"margin-top": "38.4px",
					"margin-right": "auto",
					"margin-bottom": "38.4px",
					"margin-left": "auto",
					opacity: "0.9",
					"background-image": ANIMAL_ISLAND_PAW_BG,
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
			expect(asyncPayload.html).not.toContain("data:image/svg+xml");

			const holder = document.createElement("div");
			holder.innerHTML = asyncPayload.html;
			expect(holder.querySelector("hr")).toBeNull();

			const divider = holder.querySelector("section > section");
			expect(divider).not.toBeNull();
			const style = divider?.getAttribute("style") ?? "";
			expect(style).toContain("display:flex");
			expect(style).toContain("justify-content:space-around");
			expect(style).toContain("align-items:center");
			expect(style).toContain("width:70%");
			expect(style).toContain("max-width:100%");
			expect(style).toContain("height:18px");
			expect(style).toContain("margin-left:auto");
			expect(style).toContain("margin-right:auto");
			expect(style).toContain("opacity:0.9");
			expect(style).not.toContain("458.5px");
			expect(style).not.toContain("background-image");
			expect(style).not.toContain("background-repeat");
			expect(style).not.toContain("background-size");
			expect(style).not.toContain("line-height:0");

			const svgs = divider?.querySelectorAll("svg") ?? [];
			expect(svgs.length).toBe(5);
			for (const svg of Array.from(svgs)) {
				expect(svg.getAttribute("viewBox")).toBe("0 0 32 18");
				expect(svg.getAttribute("width")).toBe("32");
				expect(svg.getAttribute("height")).toBe("18");
				expect(svg.getAttribute("aria-hidden")).toBe("true");
				expect(svg.querySelectorAll("ellipse").length).toBe(1);
				expect(svg.querySelectorAll("circle").length).toBe(4);
				expect(svg.getAttribute("style")).toContain("width:32px");
				expect(svg.getAttribute("style")).toContain("height:18px");
			}
		});

		it("projects background-repeat: space with space-between and mobile-safe tile cap", async () => {
			const { preview, resolver } = buildPreviewWithHr(
				{
					height: "18px",
					width: "70%",
					"margin-left": "auto",
					"margin-right": "auto",
					"background-image": ANIMAL_ISLAND_PAW_BG,
					"background-size": "32px 18px",
					"background-repeat": "space",
					"background-position": "center",
				},
				{ hrRectWidth: 458.5, hrRectHeight: 18, previewRectWidth: 655 },
			);
			const runtime = mockStyleRuntime(resolver);
			const payload = await serializeClipboardPayload(
				preview,
				runtime,
				new Map(),
			);
			const holder = document.createElement("div");
			holder.innerHTML = payload.html;
			const divider = holder.querySelector("section > section");
			expect(divider?.getAttribute("style")).toContain(
				"justify-content:space-between",
			);
			const svgs = divider?.querySelectorAll("svg") ?? [];
			// 5 * 32px = 160px fits cleanly inside 70% of 288px mobile width (~201.6px)
			expect(svgs.length).toBe(5);
			expect(svgs.length * 32).toBeLessThanOrEqual(201.6);
		});

		it("projects background-repeat: no-repeat to a single positioned inline <svg>", async () => {
			for (const [bgPosition, expectedJustify] of [
				["center", "center"],
				["left center", "flex-start"],
				["right center", "flex-end"],
			] as const) {
				const { preview, resolver } = buildPreviewWithHr(
					{
						height: "18px",
						width: "70%",
						"background-image": ANIMAL_ISLAND_PAW_BG,
						"background-size": "32px 18px",
						"background-repeat": "no-repeat",
						"background-position": bgPosition,
						direction: "rtl",
					},
					{ hrRectWidth: 458.5, hrRectHeight: 18, previewRectWidth: 655 },
				);
				const payload = await serializeClipboardPayload(
					preview,
					mockStyleRuntime(resolver),
					new Map(),
				);
				const holder = document.createElement("div");
				holder.innerHTML = payload.html;
				const divider = holder.querySelector("section > section");
				expect(divider?.getAttribute("style")).toContain("direction:ltr");
				expect(divider?.getAttribute("style")).toContain(
					`justify-content:${expectedJustify}`,
				);
				expect(divider?.querySelectorAll("svg").length).toBe(1);
				preview.remove();
			}
		});

		it.each([
			["no-repeat repeat", "6px 6px", 100, false, "center"],
			["repeat-y", "6px 6px", 100, false, "center"],
			["no-repeat space", "12px 12px", 100, true, "center"],
			["no-repeat space", "12px 12px", 100, false, "center 5px"],
			["no-repeat space", "12px 12px", 100, false, "center 35%"],
			["no-repeat space", "12px 12px", 100, false, "5px center"],
			["no-repeat space", "6px 12px", 100, false, "center"],
			["space space", "12px 12px", 20, true, "left center"],
			["space space", "12px 12px", 20, true, "right center"],
			["space space", "12px 12px", 20, false, "5px center"],
			["space space", "12px 18px", 20, false, "5px center", "0 0 12 18"],
			["space space", "12px 12px", 100, false, "center"],
			["no-repeat space", "9px 9px", 100, false, "center"],
			["repeat no-repeat", "6px 6px", 100, true, "center"],
			["repeat", "18px 18px", 100, true, "center"],
			["no-repeat", "cover", 100, false, "center"],
			["no-repeat", "cover", 18, true, "center"],
			["no-repeat", "cover", 90, true, "center", "0 0 0.09 0.018"],
			["no-repeat", "cover", 10, true, "center", "0 0 .07 .21", 30],
		] as const)("handles repeat=%s and size=%s at width=%d (project=%s, position=%s)", async (repeat, size, width, projected, position, viewBox?: string, height: number = 18) => {
			const { preview, resolver } = buildPreviewWithHr({
				height: `${height}px`,
				width: `${width}px`,
				"background-image": svgBgUrl(`<svg xmlns="http://www.w3.org/2000/svg" viewBox="${viewBox ?? "0 0 1 1"}" preserveAspectRatio="xMidYMin meet"><rect width="1" height="1" fill="red"/></svg>`),
				"background-repeat": repeat,
				"background-size": size,
				"background-position": position,
			}, { hrRectWidth: width, hrRectHeight: height });
			const runtime = mockStyleRuntime(resolver);
			const payload = await serializeClipboardPayload(preview, runtime, new Map());
			expect(serializeClipboardPayloadSynchronously(preview, runtime)?.html).toBe(payload.html);
			const holder = document.createElement("div");
			holder.innerHTML = payload.html;
			expect(Boolean(holder.querySelector("svg"))).toBe(projected);
			expect(Boolean(holder.querySelector("hr"))).toBe(!projected);
			if (projected && repeat === "no-repeat space") {
				expect(holder.querySelectorAll("svg")).toHaveLength(1);
				expect(holder.querySelector("svg")?.parentElement?.style.alignItems).toBe("center");
			}
			if (projected && repeat === "space space") {
				expect(holder.querySelectorAll("svg")).toHaveLength(1);
				expect(holder.querySelector("svg")?.parentElement?.style.justifyContent).toBe(
					position === "left center" ? "flex-start" : "flex-end",
				);
			}
			expect(payload.html).not.toContain("data:image/svg+xml");
		});

		it.each([
			["cover", 200, "center", 200, 20, "center"],
			["contain", 200, "center", 200, 20, "center"],
			["contain", 100, "center", 100, 10, "center"],
			["cover", 200, "left center", 200, 20, "flex-start"],
			["contain", 100, "left center", 100, 10, "flex-start"],
			["cover", 200, "left center", 200, 20, "flex-start", "repeat-x", "xMinYMid meet"],
			["contain", 200, "center", 200, 20, "center", "space no-repeat"],
			["contain", 150, "center", 150, 15, "center", "no-repeat space"],
			["contain", 400, "left center", 0, 0, "", "repeat-x", "xMinYMid meet"],
		] as const)("sizes a %s tile for a %dpx divider at %s by intrinsic aspect ratio", async (size, width, position, svgWidth, svgHeight, justify, repeat: string = "no-repeat", alignment: string = "xMidYMid meet") => {
			const { preview, resolver } = buildPreviewWithHr({
				width: `${width}px`,
				height: "20px",
				"background-image": svgBgUrl(`<svg xmlns="http://www.w3.org/2000/svg" width="200" height="20" viewBox="0 0 20 20" preserveAspectRatio="${alignment}"><rect width="20" height="20"/></svg>`),
				"background-position": position,
				"background-repeat": repeat,
				"background-size": size,
			}, { hrRectWidth: width, hrRectHeight: 20 });
			const runtime = mockStyleRuntime(resolver);
			const payload = await serializeClipboardPayload(preview, runtime, new Map());
			expect(serializeClipboardPayloadSynchronously(preview, runtime)?.html).toBe(payload.html);
			const holder = document.createElement("div");
			holder.innerHTML = payload.html;
			if (0 === svgWidth) {
				expect(holder.querySelector("hr")).not.toBeNull();
				expect(holder.querySelector("svg")).toBeNull();
				return;
			}
			expect(holder.querySelector("hr")).toBeNull();
			expect(holder.querySelectorAll("svg")).toHaveLength(1);
			const svg = holder.querySelector("svg");
			expect(svg?.getAttribute("viewBox")).toBe("0 0 20 20");
			expect(svg?.getAttribute("preserveAspectRatio")).toBe(alignment);
			expect(svg?.getAttribute("width")).toBe(String(svgWidth));
			expect(svg?.getAttribute("height")).toBe(String(svgHeight));
			expect(svg?.querySelector("rect")?.getAttribute("width")).toBe("20");
			expect(svg?.querySelector("rect")?.getAttribute("height")).toBe("20");
			expect(svg?.parentElement?.style.justifyContent).toBe(justify);
			expect(svg?.parentElement?.style.alignItems).toBe("center");
		});

		it("keeps the viewport around an intrinsic cover tile with a viewBox-edge stroke", async () => {
			const { preview, resolver } = buildPreviewWithHr({
				width: "200px",
				height: "20px",
				"background-image": svgBgUrl('<svg xmlns="http://www.w3.org/2000/svg" width="200" height="20" viewBox="0 0 20 20"><line x1="0" x2="0" y1="2" y2="18" stroke="red" stroke-width="4"/></svg>'),
				"background-position": "center",
				"background-repeat": "no-repeat",
				"background-size": "cover",
			}, { hrRectWidth: 200, hrRectHeight: 20 });
			const runtime = mockStyleRuntime(resolver);
			const payload = await serializeClipboardPayload(preview, runtime, new Map());
			expect(serializeClipboardPayloadSynchronously(preview, runtime)?.html).toBe(payload.html);
			const holder = document.createElement("div");
			holder.innerHTML = payload.html;
			const svg = holder.querySelector("svg");
			expect(svg?.getAttribute("width")).toBe("200");
			expect(svg?.getAttribute("height")).toBe("20");
			expect(svg?.getAttribute("viewBox")).toBe("0 0 20 20");
			expect(svg?.querySelector("line")?.getAttribute("stroke-width")).toBe("4");
		});

		it("emits sub-centesimal SVG viewBox and primitive geometry at full precision", async () => {
			const { preview, resolver } = buildPreviewWithHr({
				height: "18px",
				"background-image": svgBgUrl('<svg xmlns="http://www.w3.org/2000/svg" viewBox=".0001 -.0001 .004 .004"><circle cx=".002" r=".001"/><ellipse rx=".002" ry=".003"/><rect width=".004" height=".001"/></svg>'),
				"background-repeat": "no-repeat",
				"background-size": "18px 18px",
			}, { hrRectWidth: 100, hrRectHeight: 18 });
			const payload = await serializeClipboardPayload(preview, mockStyleRuntime(resolver), new Map());
			const holder = document.createElement("div");
			holder.innerHTML = payload.html;
			const svg = holder.querySelector("svg");
			expect(svg?.getAttribute("viewBox")).toBe("0.0001 -0.0001 0.004 0.004");
			expect(svg?.querySelector("circle")?.getAttribute("r")).toBe("0.001");
			expect(svg?.querySelector("ellipse")?.getAttribute("rx")).toBe("0.002");
			expect(svg?.querySelector("ellipse")?.getAttribute("ry")).toBe("0.003");
			expect(svg?.querySelector("rect")?.getAttribute("width")).toBe("0.004");
			expect(svg?.querySelector("rect")?.getAttribute("height")).toBe("0.001");
		});

		it("projects continuous edge-to-edge repeat-x pattern with overflow:hidden and flex:0 0 auto", async () => {
			const waveSvg =
				'<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 12"><path d="M0 6 Q6 0 12 6 T24 6" fill="none" stroke="#19c8b9" stroke-width="2"/></svg>';
			const { preview, resolver } = buildPreviewWithHr(
				{
					height: "12px",
					width: "100%",
					"background-image": svgBgUrl(waveSvg),
					"background-size": "24px 12px",
					"background-repeat": "repeat-x",
					"background-position": "center",
				},
				{ hrRectWidth: 240, hrRectHeight: 12, previewRectWidth: 240 },
			);
			const payload = await serializeClipboardPayload(
				preview,
				mockStyleRuntime(resolver),
				new Map(),
			);
			const holder = document.createElement("div");
			holder.innerHTML = payload.html;
			const divider = holder.querySelector("section > section");
			expect(divider?.getAttribute("style")).toContain("overflow:hidden");
			expect(divider?.getAttribute("style")).toContain("justify-content:center");
			const svgs = divider?.querySelectorAll("svg") ?? [];
			expect(svgs.length).toBe(10);
			expect(svgs[0]?.getAttribute("style")).toContain("flex:0 0 auto");
		});
	});

	describe("clipboard integration, modern/legacy parity, freshness, and fail-closed security", () => {
		it("produces identical HTML and text across modern and legacy clipboard paths and invalidates freshness on SVG/background change", async () => {
			let activeFill = "%2319c8b9";
			let activeRepeat = "repeat-x";
			let activeSize = "80px 18px";
			const currentBg = () =>
				`url("data:image/svg+xml;utf8,<svg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 32 18'><circle cx='16' cy='9' r='6' fill='${activeFill}'/></svg>")`;

			const preview = document.createElement("article");
			preview.setAttribute("data-easymde-preview-html-sink", "1");
			preview.innerHTML = "<p>Alpha</p><hr><p>Beta</p>";
			Object.defineProperty(preview, "innerText", {
				configurable: true,
				value: "Alpha\n\nBeta",
			});
			preview.getBoundingClientRect = () =>
				({
					width: 655,
					height: 400,
					top: 0,
					left: 0,
					right: 655,
					bottom: 400,
					x: 0,
					y: 0,
					toJSON: () => ({}),
				}) as DOMRect;
			const hr = preview.querySelector("hr");
			if (hr) {
				hr.getBoundingClientRect = () =>
					({
						width: 458.5,
						height: 18,
						top: 0,
						left: 0,
						right: 458.5,
						bottom: 18,
						x: 0,
						y: 0,
						toJSON: () => ({}),
					}) as DOMRect;
			}
			mountPreviewFixture(preview);

			const resolver = (element: Element, pseudoElement?: string) => {
				if (!pseudoElement && "HR" === element.tagName) {
					return declaration({
						display: "block",
						visibility: "visible",
						opacity: "1",
						width: "70%",
						height: "18px",
						"margin-left": "auto",
						"margin-right": "auto",
						"background-image": currentBg(),
						"background-size": activeSize,
						"background-repeat": activeRepeat,
						"background-position": "center",
					});
				}
				return computedStyle(element, pseudoElement);
			};

			// Freshness signature checks
			const runtime = mockStyleRuntime(resolver);
			const semantics = createDimensionSemanticsContext(
				preview,
				preview,
				runtime,
			);
			try {
				const sigInitial = collectPreparedSignatures({
					preview,
					runtime,
					dimensionSemantics: semantics,
				});

				activeFill = "%23ff6600";
				const sigColorChanged = collectPreparedSignatures({
					preview,
					runtime,
					dimensionSemantics: semantics,
				});
				expect(sigColorChanged.layout).not.toBe(sigInitial.layout);
				expect(sigColorChanged.dimension).not.toBe(sigInitial.dimension);

				activeRepeat = "no-repeat";
				const sigRepeatChanged = collectPreparedSignatures({
					preview,
					runtime,
					dimensionSemantics: semantics,
				});
				expect(sigRepeatChanged.layout).not.toBe(sigColorChanged.layout);
				expect(sigRepeatChanged.dimension).not.toBe(sigColorChanged.dimension);

				activeSize = "40px 18px";
				const sigSizeChanged = collectPreparedSignatures({
					preview,
					runtime,
					dimensionSemantics: semantics,
				});
				expect(sigSizeChanged.layout).not.toBe(sigRepeatChanged.layout);
				expect(sigSizeChanged.dimension).not.toBe(sigRepeatChanged.dimension);
			} finally {
				semantics.cleanup();
			}

			// Reset to initial style and verify modern vs legacy parity
			activeFill = "%2319c8b9";
			activeRepeat = "repeat-x";
			activeSize = "80px 18px";

			const modernWrites: Array<{ html: string; text: string }> = [];
			class ClipboardItemStub {
				constructor(
					public payload: Record<string, Blob | PromiseLike<Blob>>,
				) {}
			}
			const modernClipboard = createBrowserWechatClipboard({
				blob: window.Blob,
				clipboardItem: ClipboardItemStub,
				document,
				getComputedStyle: resolver,
				getSelection: window.getSelection.bind(window),
				pageOffset: () => ({ x: 0, y: 0 }),
				scrollTo: vi.fn(),
				write: async (items) => {
					const first = (items as ClipboardItemStub[])[0];
					const html = first?.payload["text/html"]
						? await blobText(first.payload["text/html"])
						: "";
					const text = first?.payload["text/plain"]
						? await blobText(first.payload["text/plain"])
						: "";
					modernWrites.push({ html, text });
				},
			});

			await expect(modernClipboard.copy(preview)).resolves.toEqual({
				method: "clipboard",
				status: "copied",
			});
			expect(modernWrites).toHaveLength(1);
			expect(modernWrites[0]?.text).toBe("Alpha\n\nBeta");
			expect(modernWrites[0]?.html).toContain('fill="#19c8b9"');
			expect(modernWrites[0]?.html).not.toContain("<hr");

			// Mutate SVG fill and copy again: must invalidate cache and emit new color
			activeFill = "%23ff6600";
			await expect(modernClipboard.copy(preview)).resolves.toEqual({
				method: "clipboard",
				status: "copied",
			});
			expect(modernWrites).toHaveLength(2);
			expect(modernWrites[1]?.html).toContain('fill="#ff6600"');
			expect(modernWrites[1]?.html).not.toContain('fill="#19c8b9"');

			// Legacy copy path parity
			const legacyData: Record<string, string> = {};
			const originalExecCommand = document.execCommand;
			const execCommand = vi.fn(() => {
				const event = new Event("copy", { bubbles: true, cancelable: true });
				Object.defineProperty(event, "clipboardData", {
					configurable: true,
					value: {
						setData: (type: string, value: string) => {
							legacyData[type] = value;
						},
					},
				});
				document.dispatchEvent(event);
				return true;
			});
			Object.defineProperty(document, "execCommand", {
				configurable: true,
				value: execCommand,
			});
			try {
				const legacyClipboard = createBrowserWechatClipboard({
					blob: window.Blob,
					clipboardItem: null,
					document,
					getComputedStyle: resolver,
					getSelection: window.getSelection.bind(window),
					pageOffset: () => ({ x: 0, y: 0 }),
					scrollTo: vi.fn(),
					write: null,
				});

				await prepareClipboard(legacyClipboard, preview);
				await expect(legacyClipboard.copy(preview)).resolves.toEqual({
					method: "legacy",
					status: "copied",
				});
				expect(execCommand).toHaveBeenCalledWith("copy");
				expect(legacyData["text/html"]).toBe(modernWrites[1]?.html);
				expect(legacyData["text/plain"]).toBe(modernWrites[1]?.text);

				// Synchronous fallback when modern write throws synchronously without prior prepare
				const fallbackData: Record<string, string> = {};
				Object.defineProperty(document, "execCommand", {
					configurable: true,
					value: vi.fn(() => {
						const event = new Event("copy", { bubbles: true, cancelable: true });
						Object.defineProperty(event, "clipboardData", {
							configurable: true,
							value: {
								setData: (type: string, value: string) => {
									fallbackData[type] = value;
								},
							},
						});
						document.dispatchEvent(event);
						return true;
					}),
				});
				const syncFallbackClipboard = createBrowserWechatClipboard({
					blob: window.Blob,
					clipboardItem: ClipboardItemStub,
					document,
					getComputedStyle: resolver,
					getSelection: window.getSelection.bind(window),
					pageOffset: () => ({ x: 0, y: 0 }),
					scrollTo: vi.fn(),
					write: () => {
						throw new Error("sync-modern-unavailable");
					},
				});
				await expect(syncFallbackClipboard.copy(preview)).resolves.toEqual({
					method: "legacy",
					status: "copied",
				});
				expect(fallbackData["text/html"]).toBe(modernWrites[1]?.html);
				expect(fallbackData["text/plain"]).toBe(modernWrites[1]?.text);
			} finally {
				Object.defineProperty(document, "execCommand", {
					configurable: true,
					value: originalExecCommand,
				});
			}
		});

		it("fails closed by stripping unsafe <hr> SVG background to none without leaking SVG", async () => {
			const maliciousBg = svgBgUrl(
				'<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 32 18" onload="alert(1)"><script>alert(1)</script><circle cx="16" cy="9" r="6" fill="#19c8b9"/></svg>',
			);
			const { preview, resolver } = buildPreviewWithHr(
				{
					height: "18px",
					width: "70%",
					"background-image": maliciousBg,
					"background-size": "80px 18px",
					"background-repeat": "repeat-x",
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
			expect(asyncPayload.html).not.toContain("<svg");
			expect(asyncPayload.html).not.toContain("data:image/svg+xml");
			expect(asyncPayload.html).not.toContain("script");
			expect(asyncPayload.html).not.toContain("onload");

			const holder = document.createElement("div");
			holder.innerHTML = asyncPayload.html;
			const hr = holder.querySelector("hr");
			expect(hr).not.toBeNull();
			expect(hr?.getAttribute("style")).toContain("background-image:none");
		});

		it("does not project non-<hr> elements with data:image/svg+xml backgrounds", async () => {
			const preview = document.createElement("article");
			preview.setAttribute("data-easymde-preview-html-sink", "1");
			preview.innerHTML = '<div class="banner">Hello</div>';
			Object.defineProperty(preview, "innerText", {
				configurable: true,
				value: "Hello",
			});
			mountPreviewFixture(preview);
			const resolver = (element: Element, pseudoElement?: string) => {
				if (!pseudoElement && "DIV" === element.tagName) {
					return declaration({
						display: "block",
						height: "18px",
						"background-image": ANIMAL_ISLAND_PAW_BG,
						"background-repeat": "repeat-x",
					});
				}
				return computedStyle(element, pseudoElement);
			};

			const payload = await serializeClipboardPayload(
				preview,
				mockStyleRuntime(resolver),
				new Map(),
			);
			expect(payload.html).not.toContain("<svg");
			expect(payload.html).not.toContain("data:image/svg+xml");
		});
	});
});
