import { describe, expect, it } from "vitest";
import { declaration, mockStyleRuntime } from "./wechat-clipboard-test-fixtures";
import {
	applyNativeListMarkerPaint,
	captureNativeListMarkerPaint,
	nativeListMarkerPaintSignature,
	transferNativeListMarkerPaint,
} from "./wechat-native-list-marker-paint";

function createListFixture(
	overrides?: Readonly<{
		liStyle?: Record<string, string>;
		listStyle?: Record<string, string>;
		markerStyle?: Record<string, string>;
		tag?: "ol" | "ul";
	}>,
) {
	const root = document.createElement("section");
	const list = document.createElement(overrides?.tag ?? "ul");
	const li = document.createElement("li");
	const leaf = document.createElement("span");
	leaf.textContent = "Item text";
	li.appendChild(leaf);
	list.appendChild(li);
	root.appendChild(list);

	const liComputed = declaration({
		display: "list-item",
		"list-style-type": "disc",
		"list-style-image": "none",
		"counter-reset": "none",
		"counter-increment": "none",
		"counter-set": "",
		color: "rgb(34, 34, 34)",
		"font-weight": "400",
		"font-size": "16px",
		...overrides?.liStyle,
	});
	const listComputed = declaration({
		display: "block",
		"counter-reset": "none",
		"counter-increment": "none",
		"counter-set": "",
		...overrides?.listStyle,
	});
	const markerComputed = declaration({
		content: "normal",
		color: "rgb(200, 30, 40)",
		"font-weight": "700",
		"font-size": "16px",
		...overrides?.markerStyle,
	});
	const runtime = mockStyleRuntime((element, pseudo) => {
		if (element === li && "::marker" === pseudo) return markerComputed;
		if (pseudo) return declaration({ content: "none" });
		if (element === list) return listComputed;
		if (element === li) return liComputed;
		return declaration({ display: "inline" });
	});

	return { leaf, li, liComputed, list, root, runtime };
}

describe("wechat-native-list-marker-paint", () => {
	it("treats empty and case/whitespace-padded none counter properties as absent while rejecting custom counters", () => {
		const emptyCounterSet = createListFixture({
			liStyle: {
				"counter-reset": " NONE ",
				"counter-increment": "",
				"counter-set": "   ",
			},
			listStyle: {
				"counter-reset": "",
				"counter-increment": "None",
				"counter-set": "",
			},
		});
		expect(
			nativeListMarkerPaintSignature(
				emptyCounterSet.li,
				emptyCounterSet.liComputed,
				emptyCounterSet.runtime,
			),
		).toBe("color=rgb(200, 30, 40)/rgb(34, 34, 34);font-weight=700/400");

		const customLiCounter = createListFixture({
			liStyle: { "counter-set": "item 2" },
		});
		expect(
			nativeListMarkerPaintSignature(
				customLiCounter.li,
				customLiCounter.liComputed,
				customLiCounter.runtime,
			),
		).toBe("");

		const customListCounter = createListFixture({
			listStyle: { "counter-reset": "section" },
		});
		expect(
			nativeListMarkerPaintSignature(
				customListCounter.li,
				customListCounter.liComputed,
				customListCounter.runtime,
			),
		).toBe("");
	});

	it("applies marker paint to list items and preserves text inheritance across cross-realm XHTML and SVG children", () => {
		const { li, liComputed, runtime } = createListFixture();
		const cloneRoot = document.createElement("section");
		const cloneList = document.createElement("ul");
		const cloneItem = document.createElement("li");
		cloneItem.setAttribute("style", "color:rgb(34, 34, 34);font-weight:400");

		const explicitChild = document.createElement("span");
		explicitChild.setAttribute("style", "color:rgb(10, 20, 30)");
		explicitChild.textContent = "Styled";

		// Simulate a cross-realm XHTML element (namespaceURI === XHTML, not `instanceof HTMLElement`).
		const foreignDoc = document.implementation.createHTMLDocument("foreign");
		const crossRealmSpan = foreignDoc.createElement("span");
		crossRealmSpan.textContent = "Foreign";
		// Force a different prototype chain to verify namespaceURI check does not rely on `instanceof HTMLElement`.
		Object.setPrototypeOf(
			crossRealmSpan,
			Object.create(Object.getPrototypeOf(crossRealmSpan)),
		);
		const svgChild = document.createElementNS(
			"http://www.w3.org/2000/svg",
			"svg",
		);
		cloneItem.append(explicitChild, crossRealmSpan, svgChild);
		cloneList.appendChild(cloneItem);
		cloneRoot.appendChild(cloneList);

		captureNativeListMarkerPaint(li, cloneItem, liComputed, runtime);
		applyNativeListMarkerPaint(cloneRoot);

		expect(cloneItem.getAttribute("style")).toContain("color:rgb(200, 30, 40)");
		expect(cloneItem.getAttribute("style")).toContain("font-weight:700");
		// Existing explicit color is preserved; missing font-weight is inherited.
		expect(explicitChild.getAttribute("style")).toContain(
			"color:rgb(10, 20, 30)",
		);
		expect(explicitChild.getAttribute("style")).toContain("font-weight:400");
		// Cross-realm XHTML and SVG children both receive preserved text inheritance.
		expect(crossRealmSpan.getAttribute("style")).toContain(
			"color:rgb(34, 34, 34)",
		);
		expect(crossRealmSpan.getAttribute("style")).toContain("font-weight:400");
		expect(svgChild.getAttribute("style")).toContain("color:rgb(34, 34, 34)");
		expect(svgChild.getAttribute("style")).toContain("font-weight:400");
	});

	it("transfers captured paint onto projected section[role=listitem] replacements", () => {
		const { li, liComputed, runtime } = createListFixture();
		const originalClone = document.createElement("li");
		const projectedRoot = document.createElement("section");
		const projectedItem = document.createElement("section");
		projectedItem.setAttribute("role", "listitem");
		const child = document.createElement("span");
		child.textContent = "Projected";
		projectedItem.appendChild(child);
		projectedRoot.appendChild(projectedItem);

		captureNativeListMarkerPaint(li, originalClone, liComputed, runtime);
		transferNativeListMarkerPaint(originalClone, projectedItem);
		applyNativeListMarkerPaint(projectedRoot);

		expect(projectedItem.getAttribute("style")).toContain(
			"color:rgb(200, 30, 40)",
		);
		expect(child.getAttribute("style")).toContain("color:rgb(34, 34, 34)");
	});
});
