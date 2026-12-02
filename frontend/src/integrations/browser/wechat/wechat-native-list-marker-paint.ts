import type { BrowserWechatClipboardRuntime } from "./wechat-clipboard-runtime";
import {
	hasListMarkerCustomPseudo,
	LIST_MARKER_NATIVE_TYPES,
} from "./wechat-list-table-layout";
import { replaceDeclarations } from "./wechat-style-declarations";

const XHTML_NAMESPACE = "http://www.w3.org/1999/xhtml";
const SVG_NAMESPACE = "http://www.w3.org/2000/svg";
const PAINT_PROPERTIES = ["color", "font-weight", "font-size"] as const;
const COUNTER_PROPERTIES = [
	"counter-reset",
	"counter-increment",
	"counter-set",
] as const;
type PaintDelta = Readonly<{
	property: (typeof PAINT_PROPERTIES)[number];
	marker: string;
	text: string;
}>;

// Keep the sampled values on their detached clone, not the live Preview.
const nativeMarkerPaint = new WeakMap<Element, readonly PaintDelta[]>();

function hasCustomCounter(style: CSSStyleDeclaration): boolean {
	return COUNTER_PROPERTIES.some((property) => {
		const value = style.getPropertyValue(property).trim().toLowerCase();
		return Boolean(value && "none" !== value);
	});
}

function readNativeMarkerPaint(
	source: Element,
	computed: CSSStyleDeclaration,
	runtime: BrowserWechatClipboardRuntime,
): readonly PaintDelta[] {
	const list = source.parentElement;
	if (
		"LI" !== source.tagName ||
		!list ||
		("OL" !== list.tagName && "UL" !== list.tagName) ||
		"list-item" !== computed.getPropertyValue("display") ||
		!LIST_MARKER_NATIVE_TYPES.has(computed.getPropertyValue("list-style-type")) ||
		"none" !== computed.getPropertyValue("list-style-image") ||
		hasCustomCounter(computed)
	)
		return [];
	const marker = runtime.getComputedStyle(source, "::marker");
	if ("normal" !== marker.getPropertyValue("content")) return [];
	const deltas: PaintDelta[] = [];
	for (const property of PAINT_PROPERTIES) {
		const text = computed.getPropertyValue(property);
		const value = marker.getPropertyValue(property);
		if (text && value && value !== text)
			deltas.push({ property, marker: value, text });
	}
	if (
		!deltas.length ||
		source.closest(".task-list, .task-list-item") ||
		source.querySelector(
			":scope > :is(.easymde-task-checkbox, input[type=checkbox]), :scope > p > :is(.easymde-task-checkbox, input[type=checkbox])",
		) ||
		hasCustomCounter(runtime.getComputedStyle(list)) ||
		hasListMarkerCustomPseudo(list, runtime) ||
		hasListMarkerCustomPseudo(source, runtime)
	)
		return [];
	return deltas;
}

export function captureNativeListMarkerPaint(
	source: Element,
	clone: Element,
	computed: CSSStyleDeclaration,
	runtime: BrowserWechatClipboardRuntime,
): void {
	const deltas = readNativeMarkerPaint(source, computed, runtime);
	if (deltas.length) nativeMarkerPaint.set(clone, deltas);
}

export function nativeListMarkerPaintSignature(
	source: Element,
	computed: CSSStyleDeclaration,
	runtime: BrowserWechatClipboardRuntime,
): string {
	return readNativeMarkerPaint(source, computed, runtime)
		.map(({ property, marker, text }) => `${property}=${marker}/${text}`)
		.join(";");
}

export function transferNativeListMarkerPaint(
	clone: Element,
	replacement: Element,
): void {
	const deltas = nativeMarkerPaint.get(clone);
	if (deltas) nativeMarkerPaint.set(replacement, deltas);
}

export function applyNativeListMarkerPaint(root: HTMLElement): void {
	for (const item of root.querySelectorAll(
		"ol > li, ul > li, section[role=listitem]",
	)) {
		const deltas = nativeMarkerPaint.get(item);
		if (!deltas) continue;
		// A native marker inherits from its list-item box without theme CSS.
		// Preserve original text inheritance on direct children, including the
		// serializer's already wrapped bare text, while keeping explicit paint.
		for (const child of item.children) {
			if (
				XHTML_NAMESPACE !== child.namespaceURI &&
				SVG_NAMESPACE !== child.namespaceURI
			)
				continue;
			const childStyle = (child as HTMLElement | SVGElement).style;
			replaceDeclarations(
				child,
				deltas
					.filter(({ property }) => !childStyle.getPropertyValue(property))
					.map(({ property, text }) => `${property}:${text}`),
			);
		}
		replaceDeclarations(
			item,
			deltas.map(({ property, marker }) => `${property}:${marker}`),
		);
	}
}
