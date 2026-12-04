import { afterEach, describe, expect, it, vi } from "vitest";
import { createBrowserWechatClipboard } from "./create-browser-wechat-clipboard";
import type { BrowserWechatClipboardRuntime } from "./wechat-clipboard-runtime";
import {
	blobText,
	computedStyle,
	declaration,
	dispatchSuccessfulLegacyCopy,
	installClipboardTestEnvironment,
	prepareClipboard,
} from "./wechat-clipboard-test-fixtures";
import type { WechatInlinePseudoPaintReadiness } from "./wechat-inline-pseudo-paint";
import {
	finalizeMarkup,
	serializeClipboardPayload,
	serializeClipboardPayloadSynchronously,
} from "./wechat-portable-serialization";

function mdmdtPngDataUrl(): string {
	return "data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8/5+hHgAHggJ/PchI7wAAAABJRU5ErkJggg==";
}

function unwrapAnchorsLikeWechatPaste(container: HTMLElement): void {
	for (const anchor of Array.from(container.querySelectorAll("a"))) {
		anchor.replaceWith(...Array.from(anchor.childNodes));
	}
}

function rect(width: number, height: number): DOMRect {
	return {
		bottom: height,
		height,
		left: 0,
		right: width,
		top: 0,
		width,
		x: 0,
		y: 0,
		toJSON: () => ({}),
	} as DOMRect;
}

function proxyStyle(values: Record<string, string>): CSSStyleDeclaration {
	return declaration(
		new Proxy(values, {
			get: (target, property: string) => target[property] ?? "",
		}),
	);
}

function phycatLinkOwnerStyle(): CSSStyleDeclaration {
	return proxyStyle({
		display: "inline",
		position: "static",
		float: "none",
		transform: "none",
		"writing-mode": "horizontal-tb",
		direction: "ltr",
		overflow: "visible",
		"overflow-x": "visible",
		"overflow-y": "visible",
		contain: "none",
		"content-visibility": "visible",
		"box-sizing": "border-box",
		width: "84px",
		height: "24px",
		"min-width": "0px",
		"max-width": "none",
		"min-height": "0px",
		"max-height": "none",
		"inline-size": "84px",
		"block-size": "24px",
		"min-inline-size": "0px",
		"max-inline-size": "none",
		"min-block-size": "0px",
		"max-block-size": "none",
		padding: "2px 4px",
		"padding-top": "2px",
		"padding-right": "4px",
		"padding-bottom": "2px",
		"padding-left": "4px",
		margin: "0px",
		"margin-top": "0px",
		"margin-right": "0px",
		"margin-bottom": "0px",
		"margin-left": "0px",
		"border-bottom-width": "1px",
		"border-bottom-style": "solid",
		"border-bottom-color": "rgb(236, 72, 153)",
		"border-radius": "4px",
		"background-image": "none",
		background: "rgb(253, 242, 248)",
		"background-color": "rgb(253, 242, 248)",
		color: "rgb(190, 24, 93)",
		"font-family": "Private Font",
		"font-size": "16px",
		"font-style": "normal",
		"font-weight": "500",
		"font-stretch": "100%",
		"font-variant": "normal",
		"line-height": "24px",
		"letter-spacing": "normal",
		"word-spacing": "0px",
		"text-align": "start",
		"text-decoration": "none",
		"text-decoration-line": "none",
		"text-transform": "none",
		"text-indent": "0px",
		"text-shadow": "none",
		"box-shadow": "none",
		filter: "none",
		clip: "auto",
		"clip-path": "none",
		mask: "none",
		"mask-image": "none",
		"mask-mode": "match-source",
		"mask-size": "auto",
		"mask-repeat": "repeat",
		"mask-position": "0% 0%",
		"mask-composite": "add",
		"mask-origin": "border-box",
		"mask-clip": "border-box",
		"-webkit-mask": "none",
		"-webkit-mask-image": "none",
		"-webkit-mask-mode": "match-source",
		"-webkit-mask-size": "auto",
		"-webkit-mask-repeat": "repeat",
		"-webkit-mask-position": "0% 0%",
		"-webkit-mask-composite": "add",
		"-webkit-mask-origin": "border-box",
		"-webkit-mask-clip": "border-box",
	});
}

function phycatMaskPseudoStyle(): CSSStyleDeclaration {
	const svg =
		'<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 16 16"><path d="M1 1H15V15H1Z" fill="#000000"/></svg>';
	const url = `url("data:image/svg+xml;utf8,${encodeURIComponent(svg)}")`;
	return proxyStyle({
		content: '""',
		display: "inline-block",
		position: "static",
		float: "none",
		transform: "none",
		"transform-origin": "50% 50%",
		"writing-mode": "horizontal-tb",
		direction: "ltr",
		"box-sizing": "content-box",
		width: "16px",
		height: "16px",
		"min-width": "16px",
		"max-width": "16px",
		"min-height": "16px",
		"max-height": "16px",
		"inline-size": "16px",
		"block-size": "16px",
		"min-inline-size": "16px",
		"max-inline-size": "16px",
		"min-block-size": "16px",
		"max-block-size": "16px",
		padding: "0px",
		"padding-top": "0px",
		"padding-right": "0px",
		"padding-bottom": "0px",
		"padding-left": "0px",
		margin: "0px",
		"margin-top": "0px",
		"margin-right": "0px",
		"margin-bottom": "0px",
		"margin-left": "0px",
		border: "0px none rgb(0, 0, 0)",
		"border-width": "0px",
		"border-style": "none",
		"border-color": "rgb(0, 0, 0)",
		"border-top-width": "0px",
		"border-right-width": "0px",
		"border-bottom-width": "0px",
		"border-left-width": "0px",
		"border-top-style": "none",
		"border-right-style": "none",
		"border-bottom-style": "none",
		"border-left-style": "none",
		"border-top-color": "rgb(0, 0, 0)",
		"border-right-color": "rgb(0, 0, 0)",
		"border-bottom-color": "rgb(0, 0, 0)",
		"border-left-color": "rgb(0, 0, 0)",
		"border-radius": "0px",
		"border-top-left-radius": "0px",
		"border-top-right-radius": "0px",
		"border-bottom-right-radius": "0px",
		"border-bottom-left-radius": "0px",
		"vertical-align": "baseline",
		"font-family": "Private Font",
		"font-size": "16px",
		"font-style": "normal",
		"font-weight": "400",
		"font-stretch": "100%",
		"font-variant": "normal",
		"line-height": "24px",
		"letter-spacing": "normal",
		"word-spacing": "0px",
		"text-decoration": "none",
		"text-decoration-line": "none",
		background: "rgb(236, 72, 153)",
		"background-color": "rgb(236, 72, 153)",
		"background-image": "none",
		outline: "none",
		"outline-width": "0px",
		"outline-style": "none",
		"outline-color": "invert",
		"box-shadow": "none",
		filter: "none",
		opacity: "1",
		visibility: "visible",
		"content-visibility": "visible",
		clip: "auto",
		"clip-path": "none",
		"animation-name": "none",
		"animation-duration": "0s",
		"animation-delay": "0s",
		"animation-iteration-count": "1",
		"transition-property": "none",
		"transition-duration": "0s",
		"transition-delay": "0s",
		"transition-behavior": "normal",
		mask: url,
		"mask-image": url,
		"mask-mode": "match-source",
		"mask-size": "contain",
		"mask-repeat": "no-repeat",
		"mask-position": "50% 50%",
		"mask-composite": "add",
		"mask-origin": "border-box",
		"mask-clip": "border-box",
		"-webkit-mask": url,
		"-webkit-mask-image": url,
		"-webkit-mask-mode": "",
		"-webkit-mask-size": "contain",
		"-webkit-mask-repeat": "no-repeat",
		"-webkit-mask-position": "50% 50%",
		"-webkit-mask-composite": "add",
		"-webkit-mask-origin": "border-box",
		"-webkit-mask-clip": "border-box",
	});
}

describe("WeChat portable anchor text-leaf style preservation", () => {
	installClipboardTestEnvironment();

	afterEach(() => {
		vi.unstubAllGlobals();
	});

	it("carries safe text styles and moves bottom-border/box declarations onto bare-text anchor leaves without double borders, surviving simulated WeChat unwrapping across modern/legacy and sync/async paths", async () => {
		const preview = document.createElement("article");
		preview.setAttribute("data-easymde-preview-html-sink", "1");
		preview.innerHTML =
			'<p>Read <a href="https://example.test/guide">Guide Link</a> now.</p>';
		const sourceText = "Read Guide Link now.";
		Object.defineProperty(preview, "innerText", {
			configurable: true,
			value: sourceText,
		});
		const sourceMarkup = preview.innerHTML;

		const getComputedStyle = (
			element: Element,
			pseudoElement?: string,
		): CSSStyleDeclaration => {
			if ("::before" === pseudoElement || "::after" === pseudoElement) {
				return computedStyle(element, pseudoElement);
			}
			if (pseudoElement) return declaration({});
			if ("A" === element.tagName) {
				return declaration({
					background: "rgba(59, 130, 196, 0.08)",
					"background-color": "rgba(59, 130, 196, 0.08)",
					"border-bottom-color": "rgb(245, 168, 158)",
					"border-bottom-style": "solid",
					"border-bottom-width": "1px",
					"border-radius": "4px",
					color: "rgb(59, 130, 196)",
					display: "inline",
					"font-style": "italic",
					"font-weight": "500",
					"padding-bottom": "2px",
					"text-decoration": "underline",
				});
			}
			return declaration({ color: "rgb(34, 34, 34)", display: "block" });
		};

		const modernWrites: unknown[] = [];
		class ClipboardItemStub {
			constructor(public payload: Record<string, Blob | PromiseLike<Blob>>) {}
		}
		const createClipboard = (
			clipboardItem: typeof ClipboardItemStub | null,
			write: ((items: unknown[]) => Promise<void>) | null,
		) =>
			createBrowserWechatClipboard({
				blob: Blob,
				clipboardItem,
				document,
				getComputedStyle,
				getSelection: window.getSelection.bind(window),
				pageOffset: () => ({ x: 0, y: 0 }),
				scrollTo: vi.fn(),
				write,
			});

		const modern = createClipboard(ClipboardItemStub, async (items) => {
			modernWrites.push(items);
		});
		await expect(modern.copy(preview)).resolves.toEqual({
			method: "clipboard",
			status: "copied",
		});
		const modernItem = (modernWrites[0] as ClipboardItemStub[])[0];
		const modernHtml = await blobText(modernItem?.payload["text/html"] as Blob);
		const modernText = await blobText(
			modernItem?.payload["text/plain"] as Blob,
		);

		const legacyWrites = new Map<string, string>();
		Object.defineProperty(document, "execCommand", {
			configurable: true,
			value: vi.fn(() => {
				dispatchSuccessfulLegacyCopy((type, value) => {
					legacyWrites.set(type, value);
				});
				return true;
			}),
		});
		const legacy = createClipboard(null, null);
		await prepareClipboard(legacy, preview);
		await expect(legacy.copy(preview)).resolves.toEqual({
			method: "legacy",
			status: "copied",
		});

		const runtime: BrowserWechatClipboardRuntime = {
			blob: Blob,
			clipboardItem: null,
			document,
			getComputedStyle,
			getSelection: () => null,
			pageOffset: () => ({ x: 0, y: 0 }),
			scrollTo: () => undefined,
			write: null,
		};
		const asyncPayload = await serializeClipboardPayload(
			preview,
			runtime,
			new Map(),
		);
		const syncPayload = serializeClipboardPayloadSynchronously(
			preview,
			runtime,
		);

		expect(legacyWrites.get("text/html")).toBe(modernHtml);
		expect(legacyWrites.get("text/plain")).toBe(modernText);
		expect(asyncPayload.html).toBe(modernHtml);
		expect(syncPayload?.html).toBe(modernHtml);
		expect(modernText).toBe(sourceText);
		expect(asyncPayload.text).toBe(sourceText);
		expect(syncPayload?.text).toBe(sourceText);

		const holder = document.createElement("div");
		holder.innerHTML = modernHtml;
		const anchor = holder.querySelector("a");
		expect(anchor).not.toBeNull();
		expect(anchor?.getAttribute("href")).toBe("https://example.test/guide");

		// Intact `<a>` retains text-presentation properties without double border/padding/background.
		const anchorStyle = anchor?.getAttribute("style") ?? "";
		expect(anchorStyle).toContain("color:rgb(59, 130, 196)");
		expect(anchorStyle).toContain("text-decoration:underline");
		expect(anchorStyle).toContain("font-weight:500");
		expect(anchorStyle).toContain("font-style:italic");
		expect(anchorStyle).not.toContain("border-bottom");
		expect(anchorStyle).not.toContain("padding-bottom");
		expect(anchorStyle).not.toContain("background-color");
		expect(anchorStyle).not.toContain("background:");
		expect(anchorStyle).not.toContain("border-radius");

		const leaf = anchor?.querySelector("span[leaf]") as HTMLSpanElement | null;
		expect(leaf).not.toBeNull();
		expect(leaf?.textContent).toBe("Guide Link");
		const leafStyle = leaf?.getAttribute("style") ?? "";
		expect(leafStyle).toContain("color:rgb(59, 130, 196)");
		expect(leafStyle).toContain("text-decoration:underline");
		expect(leafStyle).toContain("font-weight:500");
		expect(leafStyle).toContain("font-style:italic");
		expect(leafStyle).toContain("border-bottom-width:1px");
		expect(leafStyle).toContain("border-bottom-style:solid");
		expect(leafStyle).toContain("border-bottom-color:rgb(245, 168, 158)");
		expect(leafStyle).toContain("padding-bottom:2px");
		expect(leafStyle).toContain("background-color:rgba(59, 130, 196, 0.08)");
		expect(leafStyle).toContain("border-radius:4px");

		// Simulate WeChat ProseMirror unwrapping external `<a>`.
		unwrapAnchorsLikeWechatPaste(holder);
		expect(holder.querySelector("a")).toBeNull();
		const survivingLeaf = Array.from(holder.querySelectorAll("span[leaf]")).find(
			(node) => "Guide Link" === node.textContent,
		) as HTMLSpanElement | undefined;
		expect(survivingLeaf).toBeDefined();
		expect(survivingLeaf?.getAttribute("style")).toBe(leafStyle);
		expect(preview.innerHTML).toBe(sourceMarkup);
	});

	it("preserves explicit child styles on inner span, code, and strong elements without clobbering", async () => {
		const preview = document.createElement("article");
		preview.setAttribute("data-easymde-preview-html-sink", "1");
		preview.innerHTML = [
			'<p><a class="wrapped" href="https://example.test/wrapped"><span class="inner">Orange Link</span></a></p>',
			'<p><a class="mixed" href="https://example.test/mixed">See <code class="inline-code">api()</code> and <strong class="emph">docs</strong> now</a></p>',
		].join("");
		Object.defineProperty(preview, "innerText", {
			configurable: true,
			value: "Orange Link\nSee api() and docs now",
		});

		const getComputedStyle = (
			element: Element,
			pseudoElement?: string,
		): CSSStyleDeclaration => {
			if ("::before" === pseudoElement || "::after" === pseudoElement) {
				return computedStyle(element, pseudoElement);
			}
			if (pseudoElement) return declaration({});
			if ("A" === element.tagName) {
				return declaration({
					"border-bottom-color": "rgb(30, 107, 184)",
					"border-bottom-style": "solid",
					"border-bottom-width": "1px",
					color: "rgb(30, 107, 184)",
					display: "inline",
					"font-weight": "700",
					"text-decoration": "none",
				});
			}
			if (element.classList.contains("inner")) {
				return declaration({
					"border-bottom-color": "rgb(235, 97, 97)",
					"border-bottom-style": "solid",
					"border-bottom-width": "1px",
					color: "rgb(235, 97, 97)",
					display: "inline",
				});
			}
			if ("CODE" === element.tagName) {
				return declaration({
					"background-color": "rgb(248, 249, 250)",
					color: "rgb(214, 51, 132)",
					display: "inline",
					"font-weight": "400",
					"text-decoration": "none",
				});
			}
			if ("STRONG" === element.tagName) {
				return declaration({
					color: "rgb(17, 24, 39)",
					display: "inline",
					"font-weight": "800",
				});
			}
			return declaration({ display: "block" });
		};

		const runtime: BrowserWechatClipboardRuntime = {
			blob: Blob,
			clipboardItem: null,
			document,
			getComputedStyle,
			getSelection: () => null,
			pageOffset: () => ({ x: 0, y: 0 }),
			scrollTo: () => undefined,
			write: null,
		};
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

		// Theme-wrapped `<a><span>...</span></a>` keeps inner span's explicit overrides untouched.
		const wrappedAnchor = holder.querySelector(
			'a[href="https://example.test/wrapped"]',
		);
		const innerSpan = wrappedAnchor?.firstElementChild as HTMLElement | null;
		expect(innerSpan?.tagName).toBe("SPAN");
		expect(innerSpan?.hasAttribute("leaf")).toBe(false);
		expect(innerSpan?.getAttribute("style")).toContain("color:rgb(235, 97, 97)");
		expect(innerSpan?.getAttribute("style")).toContain(
			"border-bottom-color:rgb(235, 97, 97)",
		);
		expect(innerSpan?.getAttribute("style")).not.toContain("rgb(30, 107, 184)");

		// Mixed `<a>See <code>...</code> and <strong>...</strong> now</a>` styles direct leaves without clobbering `code`/`strong` or doubling borders.
		const mixedAnchor = holder.querySelector(
			'a[href="https://example.test/mixed"]',
		);
		expect(mixedAnchor?.getAttribute("style")).toContain(
			"border-bottom-color:rgb(30, 107, 184)",
		);
		const directLeaves = Array.from(mixedAnchor?.children ?? []).filter(
			(child) => "SPAN" === child.tagName && child.hasAttribute("leaf"),
		);
		expect(directLeaves.map((leaf) => leaf.textContent)).toEqual([
			"See ",
			" and ",
			" now",
		]);
		for (const leaf of directLeaves) {
			const leafStyle = leaf.getAttribute("style") ?? "";
			expect(leafStyle).toContain("color:rgb(30, 107, 184)");
			expect(leafStyle).toContain("font-weight:700");
			expect(leafStyle).toContain("text-decoration:none");
			expect(leafStyle).not.toContain("border-bottom");
		}
		const code = mixedAnchor?.querySelector("code");
		expect(code?.getAttribute("style")).toContain("color:rgb(214, 51, 132)");
		expect(code?.getAttribute("style")).toContain(
			"background-color:rgb(248, 249, 250)",
		);
		expect(code?.getAttribute("style")).not.toContain("rgb(30, 107, 184)");
		const strong = mixedAnchor?.querySelector("strong");
		expect(strong?.getAttribute("style")).toContain("color:rgb(17, 24, 39)");
		expect(strong?.getAttribute("style")).toContain("font-weight:800");
		expect(strong?.getAttribute("style")).not.toContain("rgb(30, 107, 184)");
	});

	it("preserves ::before PNG icon alongside styled text leaf (mdmdt pattern) and exact text/plain across modern/legacy and sync/async", async () => {
		const pngDataUrl = mdmdtPngDataUrl();
		const preview = document.createElement("article");
		preview.setAttribute("data-easymde-preview-html-sink", "1");
		preview.innerHTML =
			'<p><a href="https://example.test/mdmdt">Mdmdt Link</a></p>';
		const sourceText = "Mdmdt Link";
		Object.defineProperty(preview, "innerText", {
			configurable: true,
			value: sourceText,
		});

		const getComputedStyle = (
			element: Element,
			pseudoElement?: string,
		): CSSStyleDeclaration => {
			if ("::before" === pseudoElement && "A" === element.tagName) {
				return declaration({
					background: `url("${pngDataUrl}")`,
					"background-image": `url("${pngDataUrl}")`,
					"background-position": "center",
					"background-repeat": "no-repeat",
					"background-size": "100%",
					content: '""',
					display: "inline-block",
					height: "14px",
					position: "relative",
					width: "14px",
				});
			}
			if (pseudoElement) return declaration({ content: "none" });
			if ("A" === element.tagName) {
				return declaration({
					"border-bottom-color": "rgb(62, 105, 215)",
					"border-bottom-style": "solid",
					"border-bottom-width": "1px",
					color: "rgb(62, 105, 215)",
					display: "inline",
					"font-weight": "500",
					"padding-left": "2px",
					"text-decoration": "none",
				});
			}
			return declaration({ display: "block" });
		};

		const runtime: BrowserWechatClipboardRuntime = {
			blob: Blob,
			clipboardItem: null,
			document,
			getComputedStyle,
			getSelection: () => null,
			pageOffset: () => ({ x: 0, y: 0 }),
			scrollTo: () => undefined,
			write: null,
		};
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
		expect(asyncPayload.text).toBe(sourceText);

		const holder = document.createElement("div");
		holder.innerHTML = asyncPayload.html;
		const anchor = holder.querySelector("a");
		expect(anchor?.getAttribute("style")).not.toContain("border-bottom");
		expect(anchor?.getAttribute("style")).toContain("padding-left:2px");

		const marker = anchor?.querySelector('span[aria-hidden="true"]');
		expect(
			marker?.querySelector('img[src^="data:image/png;base64,"]'),
		).not.toBeNull();
		expect(marker?.textContent).toBe("");

		const leaf = anchor?.querySelector("span[leaf]");
		expect(leaf?.textContent).toBe("Mdmdt Link");
		expect(leaf?.getAttribute("style")).toContain("color:rgb(62, 105, 215)");
		expect(leaf?.getAttribute("style")).toContain("font-weight:500");
		expect(leaf?.getAttribute("style")).toContain("text-decoration:none");
		expect(leaf?.getAttribute("style")).toContain(
			"border-bottom-color:rgb(62, 105, 215)",
		);

		unwrapAnchorsLikeWechatPaste(holder);
		expect(holder.querySelector("a")).toBeNull();
		expect(
			holder.querySelector(
				'span[aria-hidden="true"] img[src^="data:image/png;base64,"]',
			),
		).not.toBeNull();
		const survivingLeaf = holder.querySelector("span[leaf]");
		expect(survivingLeaf?.textContent).toBe("Mdmdt Link");
		expect(survivingLeaf?.getAttribute("style")).toContain(
			"color:rgb(62, 105, 215)",
		);
		expect(survivingLeaf?.getAttribute("style")).toContain(
			"border-bottom-color:rgb(62, 105, 215)",
		);
	});

	it("preserves inline SVG pseudo-paint link bridge (phycat pattern) without splitting box styles or duplicating borders across sync and async", async () => {
		vi.stubGlobal("CSS", {
			supports: (property: string) => "-webkit-mask-mode" !== property,
		});
		const preview = document.createElement("article");
		preview.setAttribute("data-easymde-preview-html-sink", "1");
		const link = document.createElement("a");
		link.href = "https://example.test/phycat";
		link.setAttribute("title", "Phycat Link");
		link.textContent = "Phycat Link";
		preview.append(link);
		document.body.append(preview);
		try {
			preview.getBoundingClientRect = () => rect(320, 24);
			link.getBoundingClientRect = () => rect(84, 24);
			const owner = phycatLinkOwnerStyle();
			const pseudo = phycatMaskPseudoStyle();
			const block = proxyStyle({ display: "block" });
			const getComputedStyle = (
				element: Element,
				pseudoElement?: string,
			): CSSStyleDeclaration => {
				if (element === link) {
					if ("::before" === pseudoElement) return pseudo;
					if (pseudoElement) return proxyStyle({ content: "none" });
					return owner;
				}
				if (pseudoElement) return proxyStyle({ content: "none" });
				return block;
			};
			const runtime: BrowserWechatClipboardRuntime = {
				blob: Blob,
				clipboardItem: null,
				document,
				getComputedStyle,
				getSelection: () => null,
				pageOffset: () => ({ x: 0, y: 0 }),
				scrollTo: () => undefined,
				write: null,
			};
			const readiness: WechatInlinePseudoPaintReadiness = {
				existing: { kind: "transition", lease: { isReady: () => true } },
				sourceFreshness: { isCurrent: () => true },
			};

			const asyncPayload = await serializeClipboardPayload(
				preview,
				runtime,
				new Map(),
				null,
				undefined,
				undefined,
				preview,
				null,
				null,
				null,
				"",
				"",
				null,
				undefined,
				null,
				readiness,
			);
			const syncPayload = serializeClipboardPayloadSynchronously(
				preview,
				runtime,
				preview,
				null,
				null,
				null,
				"",
				"",
				null,
				undefined,
				null,
				readiness,
			);
			expect(syncPayload).toEqual(asyncPayload);
			expect(asyncPayload.text).toBe("Phycat Link");

			const holder = document.createElement("div");
			holder.innerHTML = asyncPayload.html;
			const anchor = holder.querySelector("a");
			expect(anchor?.getAttribute("href")).toBe("https://example.test/phycat");
			expect(anchor?.getAttribute("title")).toBe("Phycat Link");
			expect(anchor?.getAttribute("style")).toContain("text-decoration:none");

			const bridgeSpan = anchor?.firstElementChild as HTMLSpanElement | null;
			expect(bridgeSpan?.tagName).toBe("SPAN");
			expect(bridgeSpan?.hasAttribute("leaf")).toBe(false);
			const bridgeStyle = bridgeSpan?.getAttribute("style") ?? "";
			expect(bridgeStyle).toContain("color:rgb(190, 24, 93)");
			expect(bridgeStyle).toContain("border-bottom-color:rgb(236, 72, 153)");
			expect(bridgeStyle).toContain("padding-bottom:2px");
			expect(bridgeStyle).toContain("background-color:rgb(253, 242, 248)");
			expect(bridgeStyle).toContain("border-radius:4px");

			expect(bridgeSpan?.querySelector('svg[aria-hidden="true"]')).not.toBeNull();
			const leaf = bridgeSpan?.querySelector("span[leaf]");
			expect(leaf?.textContent).toBe("Phycat Link");
			const leafStyle = leaf?.getAttribute("style") ?? "";
			expect(leafStyle).toContain("color:rgb(190, 24, 93)");
			expect(leafStyle).toContain("font-weight:500");
			expect(leafStyle).toContain("text-decoration:none");
			// Box decorations stay once on the unified inline-pseudo-paint bridge span.
			expect(leafStyle).not.toContain("border-bottom");
			expect(leafStyle).not.toContain("padding-bottom");
			expect(leafStyle).not.toContain("background-color");
			expect(leafStyle).not.toContain("border-radius");

			unwrapAnchorsLikeWechatPaste(holder);
			expect(holder.querySelector("a")).toBeNull();
			expect(holder.querySelector('svg[aria-hidden="true"]')).not.toBeNull();
			expect(holder.querySelector("span[leaf]")?.textContent).toBe(
				"Phycat Link",
			);
			expect(holder.querySelector("span")?.getAttribute("style")).toContain(
				"color:rgb(190, 24, 93)",
			);
		} finally {
			preview.remove();
		}
	});

	it("keeps 4-sided borders, gradient backgrounds, SVG anchors, and pre-existing leaf overrides intact during direct finalization", () => {
		const root = document.createElement("section");
		root.innerHTML = [
			'<p><a id="boxed" href="https://example.test/box" style="color:rgb(10, 20, 30);border-top-width:1px;border-top-style:solid;border-top-color:rgb(10, 20, 30);border-bottom-width:1px;border-bottom-style:solid;border-bottom-color:rgb(10, 20, 30);border-radius:6px">Boxed</a></p>',
			'<p><a id="grad" href="https://example.test/grad" style="color:rgb(255, 255, 255);background:linear-gradient(90deg, rgb(1, 2, 3), rgb(4, 5, 6));background-color:rgb(1, 2, 3)">Gradient</a></p>',
			'<p><a id="pre" href="https://example.test/pre" style="color:rgb(10, 20, 30);font-weight:600"><span leaf="" style="color:rgb(200, 0, 0)">Override</span></a></p>',
			'<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 10 10"><a href="https://example.test/svg" style="color:rgb(1, 2, 3)"><text>SVG</text></a></svg>',
		].join("");

		const finalized = finalizeMarkup(root, new Set());
		const anchors = finalized.querySelectorAll("p a");

		// 4-sided border stays on `<a>` so the box is not split.
		const boxed = anchors[0];
		expect(boxed?.getAttribute("style")).toContain("border-bottom-width:1px");
		expect(boxed?.getAttribute("style")).toContain("border-radius:6px");
		expect(boxed?.querySelector("span[leaf]")?.getAttribute("style")).toContain(
			"color:rgb(10, 20, 30)",
		);
		expect(
			boxed?.querySelector("span[leaf]")?.getAttribute("style"),
		).not.toContain("border-bottom");

		// Gradient stays on `<a>` and retains darkmode exemption.
		const grad = anchors[1];
		expect(grad?.getAttribute("data-ignore-dm")).toBe("text-bg-gradient");
		expect(grad?.getAttribute("style")).toContain("linear-gradient");
		expect(
			grad?.querySelector("span[leaf]")?.getAttribute("style"),
		).not.toContain("background-color");

		// Pre-existing explicit `color` on `<span leaf="">` is never clobbered.
		const preLeaf = anchors[2]?.querySelector("span[leaf]");
		expect(preLeaf?.getAttribute("style")).toContain("color:rgb(200, 0, 0)");
		expect(preLeaf?.getAttribute("style")).not.toContain("rgb(10, 20, 30)");
		expect(preLeaf?.getAttribute("style")).toContain("font-weight:600");

		// SVG anchor stays untouched.
		const svgAnchor = finalized.querySelector("svg a");
		expect(svgAnchor?.querySelector("span[leaf]")).toBeNull();
	});

	it("does not move CSS Color 4 transparent backgrounds onto anchor text leaves", () => {
		const root = document.createElement("section");
		root.innerHTML = [
			'<p><a href="https://example.com" style="color:rgb(10, 20, 30);background-color:rgb(0, 0, 0, 0)">Zero 4-arg</a></p>',
			'<p><a href="https://example.com" style="color:rgb(10, 20, 30);background-color:#0000">Zero hex</a></p>',
			'<p><a href="https://example.com" style="color:rgb(10, 20, 30);background-color:oklch(0.5 0 0 / 0)">Zero oklch</a></p>',
		].join("");
		const finalized = finalizeMarkup(root, new Set());
		const leaves = Array.from(finalized.querySelectorAll("a > span[leaf]"));
		expect(leaves.map((leaf) => leaf.textContent)).toEqual([
			"Zero 4-arg", "Zero hex", "Zero oklch",
		]);
		for (const leaf of leaves) {
			expect(leaf.getAttribute("style") ?? "").not.toContain("background-color");
		}
	});

	it.each(["border:2px solid red", "border-width:2px", "border-bottom-color:red"])(
		"keeps the anchor border together when a leaf overrides it with %s",
		(override) => {
			const root = document.createElement("section");
			root.innerHTML = `<a style="border-bottom:1px solid blue;border-bottom-color:blue"><span leaf="" style="${override}">Link</span></a>`;
			const result = finalizeMarkup(root, new Set());
			expect(result.querySelector("a")?.getAttribute("style")).toContain("border-bottom:1px solid blue");
			expect(result.querySelector("a > span[leaf]")?.getAttribute("style")).toBe(override);
		},
	);

	it.each([
		"border-bottom-width:1px;border-bottom:3px solid rgb(0 0 50)",
		"border-bottom:3px solid blue;border-bottom-width:1px",
		"border-bottom-width:2px!important;border-bottom:3px solid blue",
		"border-bottom:0 solid blue!important;border-bottom-width:3px!important",
	])("transfers the bottom border in cascade order with priorities for %s", (style) => {
		const root = document.createElement("section");
		root.innerHTML = `<a style="${style}">Link</a>`;
		const result = finalizeMarkup(root, new Set());
		expect(result.querySelector("a")?.hasAttribute("style")).toBe(false);
		expect(result.querySelector("a > span[leaf]")?.getAttribute("style")).toBe(style);
	});

	it("treats font shorthand on a leaf as an explicit override for font-weight and font-style while copying them to non-overriding leaves", () => {
		const root = document.createElement("section");
		root.innerHTML =
			'<p><a href="https://example.test/font" style="color:rgb(10, 20, 30);font-weight:700;font-style:italic;text-decoration:underline"><span leaf="" style="font:400 16px serif">Custom</span><span leaf="">Plain</span></a></p>';
		const finalized = finalizeMarkup(root, new Set());
		const leaves = Array.from(finalized.querySelectorAll("a > span[leaf]"));
		expect(leaves).toHaveLength(2);

		const customStyle = leaves[0]?.getAttribute("style") ?? "";
		expect(customStyle).toContain("font:400 16px serif");
		expect(customStyle).toContain("color:rgb(10, 20, 30)");
		expect(customStyle).toContain("text-decoration:underline");
		expect(customStyle).not.toContain("font-weight:");
		expect(customStyle).not.toContain("font-style:");

		const plainStyle = leaves[1]?.getAttribute("style") ?? "";
		expect(plainStyle).toContain("color:rgb(10, 20, 30)");
		expect(plainStyle).toContain("font-weight:700");
		expect(plainStyle).toContain("font-style:italic");
		expect(plainStyle).toContain("text-decoration:underline");
	});

	it("does not partially copy box declarations onto earlier leaves when any later leaf overrides a box property, and still transfers cleanly when no leaf conflicts", () => {
		const root = document.createElement("section");
		root.innerHTML = [
			'<p><a id="conflict" href="https://example.test/conflict" style="color:rgb(10, 20, 30);border-bottom:1px solid blue;padding-bottom:2px;background-color:rgb(240, 248, 255);border-radius:4px"><span leaf="">First</span><span leaf="" style="border-bottom-color:red">Second</span></a></p>',
			'<p><a id="clean" href="https://example.test/clean" style="color:rgb(10, 20, 30);border-bottom:1px solid blue;padding-bottom:2px;background-color:rgb(240, 248, 255);border-radius:4px"><span leaf="">First</span><span leaf="">Second</span></a></p>',
		].join("");
		const finalized = finalizeMarkup(root, new Set());
		const anchors = Array.from(finalized.querySelectorAll("p a"));
		expect(anchors).toHaveLength(2);

		// Conflict on the second leaf keeps the entire box-decoration group on `<a>`
		// without copying any box decoration onto the first leaf.
		const conflictAnchorStyle = anchors[0]?.getAttribute("style") ?? "";
		expect(conflictAnchorStyle).toContain("border-bottom:1px solid blue");
		expect(conflictAnchorStyle).toContain("padding-bottom:2px");
		expect(conflictAnchorStyle).toContain("background-color:rgb(240, 248, 255)");
		expect(conflictAnchorStyle).toContain("border-radius:4px");
		const conflictLeaves = Array.from(anchors[0]?.querySelectorAll("span[leaf]") ?? []);
		expect(conflictLeaves).toHaveLength(2);
		const firstConflictStyle = conflictLeaves[0]?.getAttribute("style") ?? "";
		expect(firstConflictStyle).toBe("color:rgb(10, 20, 30)");
		const secondConflictStyle = conflictLeaves[1]?.getAttribute("style") ?? "";
		expect(secondConflictStyle).toBe("border-bottom-color:red;color:rgb(10, 20, 30)");

		// Without any leaf conflict, the box-decoration group still moves onto every leaf.
		const cleanAnchorStyle = anchors[1]?.getAttribute("style") ?? "";
		expect(cleanAnchorStyle).toBe("color:rgb(10, 20, 30)");
		const cleanLeaves = Array.from(anchors[1]?.querySelectorAll("span[leaf]") ?? []);
		expect(cleanLeaves).toHaveLength(2);
		for (const leaf of cleanLeaves) {
			const leafStyle = leaf.getAttribute("style") ?? "";
			expect(leafStyle).toContain("color:rgb(10, 20, 30)");
			expect(leafStyle).toContain("border-bottom:1px solid blue");
			expect(leafStyle).toContain("padding-bottom:2px");
			expect(leafStyle).toContain("background-color:rgb(240, 248, 255)");
			expect(leafStyle).toContain("border-radius:4px");
		}
	});

	it("keeps anchor padding-bottom on the anchor when a leaf declares the padding shorthand", () => {
		const root = document.createElement("section");
		root.innerHTML =
			'<p><a href="https://example.test/padding" style="color:rgb(10, 20, 30);padding-bottom:2px"><span leaf="" style="padding:0 4px">Padded</span></a></p>';
		const finalized = finalizeMarkup(root, new Set());
		const anchor = finalized.querySelector("a");
		const leaf = anchor?.querySelector("span[leaf]");
		expect(anchor?.getAttribute("style")).toContain("padding-bottom:2px");
		expect(leaf?.getAttribute("style")).toBe("padding:0 4px;color:rgb(10, 20, 30)");
	});

	it.each([
		"border-top-left-radius:2px",
		"border-top-right-radius:2px",
		"border-bottom-right-radius:2px",
		"border-bottom-left-radius:2px",
	])(
		"keeps anchor border-radius on the anchor when a leaf declares corner longhand %s",
		(cornerOverride) => {
			const root = document.createElement("section");
			root.innerHTML = `<p><a href="https://example.test/radius" style="color:rgb(10, 20, 30);border-radius:6px"><span leaf="" style="${cornerOverride}">Rounded</span></a></p>`;
			const finalized = finalizeMarkup(root, new Set());
			const anchor = finalized.querySelector("a");
			const leaf = anchor?.querySelector("span[leaf]");
			expect(anchor?.getAttribute("style")).toContain("border-radius:6px");
			expect(leaf?.getAttribute("style")).toBe(`${cornerOverride};color:rgb(10, 20, 30)`);
		},
	);
});
