import {
	GENERATED_PSEUDO_CLONE_OWNERS,
	GENERATED_TEXT_LEAF_WRAPPERS,
} from "./wechat-clone-metadata";
import { parseCssColorAlpha } from "./wechat-css-color";
import {
	type CssDeclaration,
	formatCssDeclaration,
	splitCssDeclarations,
	splitCssWhitespace,
} from "./wechat-css-list";
import { WECHAT_GRADIENT_FUNCTION } from "./wechat-style-policy-catalog";

const XHTML_NAMESPACE = "http://www.w3.org/1999/xhtml";

/**
 * Text-presentation properties that render identically when present on both
 * `<a>` and its direct generated text-leaf `<span>` children. Keeping them on
 * `<a>` preserves intact-link rendering (e.g. `text-decoration:none` suppresses
 * UA underlines) while copying them onto direct text-leaf wrappers preserves
 * link text appearance when WeChat unwraps external `<a>` elements at paste.
 */
const COPIED_ANCHOR_TEXT_PROPERTIES: ReadonlySet<string> = new Set([
	"color",
	"text-decoration",
	"font-weight",
	"font-style",
]);

const RELATIVE_FONT_WEIGHT_KEYWORDS: ReadonlySet<string> = new Set([
	"bolder",
	"lighter",
]);

const FONT_SHORTHAND_PROPERTIES: ReadonlySet<string> = new Set([
	"font-weight",
	"font-style",
]);

const BORDER_BOTTOM_PROPERTIES: ReadonlySet<string> = new Set([
	"border-bottom",
	"border-bottom-width",
	"border-bottom-style",
	"border-bottom-color",
]);

const BORDER_BOTTOM_OVERRIDES = [
	...BORDER_BOTTOM_PROPERTIES,
	"border",
	"border-width",
	"border-style",
	"border-color",
] as const;

const BORDER_RADIUS_LONGHANDS = [
	"border-top-left-radius",
	"border-top-right-radius",
	"border-bottom-right-radius",
	"border-bottom-left-radius",
] as const;

const BORDER_STYLES: ReadonlySet<string> = new Set([
	"none", "hidden", "dotted", "dashed", "solid", "double",
	"groove", "ridge", "inset", "outset",
]);

const OTHER_BORDER_SIDES = ["top", "right", "left"] as const;

const ZERO_CSS_LENGTH = /^[+-]?(?:0(?:\.0+)?|\.0+)(?:[a-z%]+)?$/iu;

function effectiveDeclarations(
	declarations: readonly CssDeclaration[],
): Map<string, CssDeclaration> {
	const effective = new Map<string, CssDeclaration>();
	for (const declaration of declarations) {
		const current = effective.get(declaration.property);
		if (current?.important && !declaration.important) continue;
		effective.set(declaration.property, declaration);
	}
	return effective;
}

function isZeroCssLength(value: string): boolean {
	return ZERO_CSS_LENGTH.test(value.trim());
}

function isZeroCssLengthList(value: string): boolean {
	const tokens = value
		.trim()
		.split(/[\s/]+/u)
		.filter(Boolean);
	return tokens.length > 0 && tokens.every(isZeroCssLength);
}

function isBorderShorthandActive(value: string): boolean {
	const tokens = value
		.trim()
		.toLowerCase()
		.split(/\s+/u)
		.filter(Boolean);
	if (!tokens.length) return false;
	if (tokens.includes("none") || tokens.includes("hidden")) return false;
	return !tokens.every(isZeroCssLength);
}

function hasOtherVisibleBorderSide(
	effective: ReadonlyMap<string, CssDeclaration>,
): boolean {
	const borderShorthand = effective.get("border");
	if (borderShorthand && isBorderShorthandActive(borderShorthand.value)) {
		return true;
	}
	for (const side of OTHER_BORDER_SIDES) {
		const sideShorthand = effective.get(`border-${side}`);
		if (sideShorthand && isBorderShorthandActive(sideShorthand.value)) {
			return true;
		}
		const sideStyle = effective
			.get(`border-${side}-style`)
			?.value.trim()
			.toLowerCase();
		const sideWidth = effective.get(`border-${side}-width`)?.value.trim();
		if (sideStyle) {
			if (
				"none" !== sideStyle &&
				"hidden" !== sideStyle &&
				(!sideWidth || !isZeroCssLength(sideWidth))
			) {
				return true;
			}
			continue;
		}
		if (sideWidth && !isZeroCssLength(sideWidth)) return true;
	}
	return false;
}

function hasActiveBorderBottom(
	orderedBorderBottom: readonly CssDeclaration[],
): boolean {
	if (!orderedBorderBottom.length) return false;
	// Replay the shorthand resets and longhand overrides in cascade order.
	const cascadeOrdered = [
		...orderedBorderBottom.filter((declaration) => !declaration.important),
		...orderedBorderBottom.filter((declaration) => declaration.important),
	];
	let style: string | null = null;
	let widthZero = false;
	for (const declaration of cascadeOrdered) {
		if ("border-bottom" === declaration.property) {
			const tokens = splitCssWhitespace(declaration.value.toLowerCase());
			style = tokens.find((token) => BORDER_STYLES.has(token)) ?? "none";
			widthZero = tokens.some(isZeroCssLength);
		} else if ("border-bottom-style" === declaration.property) {
			style = declaration.value.trim().toLowerCase();
		} else if ("border-bottom-width" === declaration.property) {
			widthZero = isZeroCssLength(declaration.value);
		}
	}
	if ("none" === style || "hidden" === style) return false;
	if (widthZero) return false;
	return true;
}

function hasPaintedBackgroundImageOrGradient(
	effective: ReadonlyMap<string, CssDeclaration>,
): boolean {
	const backgroundImage = effective
		.get("background-image")
		?.value.trim()
		.toLowerCase();
	if (backgroundImage && "none" !== backgroundImage) return true;
	const background = effective.get("background")?.value.trim();
	if (!background) return false;
	return (
		/\burl\s*\(/iu.test(background) || WECHAT_GRADIENT_FUNCTION.test(background)
	);
}

function isAnchorTextLeafWrapper(child: Element): boolean {
	if (GENERATED_TEXT_LEAF_WRAPPERS.has(child)) return true;
	return (
		child.namespaceURI === XHTML_NAMESPACE &&
		"SPAN" === child.tagName &&
		child.hasAttribute("leaf") &&
		!child.hasAttribute("aria-hidden") &&
		!GENERATED_PSEUDO_CLONE_OWNERS.has(child)
	);
}

function isGeneratedPseudoMarker(child: Element): boolean {
	return (
		GENERATED_PSEUDO_CLONE_OWNERS.has(child) ||
		(child.namespaceURI === XHTML_NAMESPACE &&
			"SPAN" === child.tagName &&
			"true" === child.getAttribute("aria-hidden"))
	);
}

function childDeclaresConflictingProperty(
	existingProperties: ReadonlySet<string>,
	property: string,
): boolean {
	if (existingProperties.has(property)) return true;
	if (FONT_SHORTHAND_PROPERTIES.has(property)) {
		return existingProperties.has("font");
	}
	if (BORDER_BOTTOM_PROPERTIES.has(property)) {
		return BORDER_BOTTOM_OVERRIDES.some((override) =>
			existingProperties.has(override),
		);
	}
	if ("padding-bottom" === property) {
		return existingProperties.has("padding");
	}
	if ("background-color" === property) {
		return existingProperties.has("background");
	}
	if ("border-radius" === property) {
		return BORDER_RADIUS_LONGHANDS.some((longhand) =>
			existingProperties.has(longhand),
		);
	}
	return false;
}

function applyDeclarationsToTextLeaf(
	wrapper: Element,
	existing: readonly CssDeclaration[],
	existingProperties: ReadonlySet<string>,
	declarations: readonly CssDeclaration[],
): void {
	const added: CssDeclaration[] = [];
	for (const declaration of declarations) {
		if (
			childDeclaresConflictingProperty(existingProperties, declaration.property)
		) {
			continue;
		}
		added.push(declaration);
	}
	if (!added.length) return;
	const serialized = [...existing, ...added]
		.map(formatCssDeclaration)
		.join(";");
	wrapper.setAttribute("style", serialized);
}

function removePropertiesFromElement(
	element: Element,
	propertiesToRemove: ReadonlySet<string>,
): void {
	if (!propertiesToRemove.size) return;
	const existing = splitCssDeclarations(element.getAttribute("style") ?? "");
	const retained = existing.filter(
		({ property }) => !propertiesToRemove.has(property),
	);
	if (retained.length) {
		element.setAttribute("style", retained.map(formatCssDeclaration).join(";"));
	} else {
		element.removeAttribute("style");
	}
}

/**
 * Protects generated direct text-leaf `<span>` children of HTML `<a>` elements
 * so link text retains its computed appearance when WeChat ProseMirror unwraps
 * external `<a>` tags on paste.
 *
 * - Inherited/idempotent text-presentation declarations (`color`,
 *   `text-decoration`, `font-weight`, `font-style`) are copied onto generated
 *   direct text-leaf wrappers and retained on `<a>`.
 * - Non-inherited box-decoration declarations (`border-bottom*`,
 *   `padding-bottom`, solid `background-color`, `border-radius`) are moved from
 *   `<a>` onto direct text-leaf wrappers only when `<a>` wraps text cleanly
 *   (aside from generated `aria-hidden` pseudo markers) and is not owned by the
 *   inline-pseudo-paint link bridge, preventing double borders/padding/paint
 *   when `<a>` stays intact.
 * - Explicit child elements (`<span>`, `<code>`, `<strong>`, `<em>`, etc.) and
 *   any explicit inline declarations already on a wrapper are never overwritten.
 */
export function preserveAnchorTextLeafStyles(
	root: HTMLElement,
	inlinePseudoPaintLinkClones: ReadonlySet<Element> = new Set(),
): void {
	for (const anchor of Array.from(root.querySelectorAll("a"))) {
		if (anchor.namespaceURI !== XHTML_NAMESPACE || anchor.closest("svg")) {
			continue;
		}
		const styleText = anchor.getAttribute("style") ?? "";
		if (!styleText.trim()) continue;

		const textLeafWrappers: Element[] = [];
		let hasOtherContentChild = false;
		for (const node of Array.from(anchor.childNodes)) {
			if (Node.TEXT_NODE === node.nodeType) {
				if ((node.nodeValue ?? "").trim()) hasOtherContentChild = true;
				continue;
			}
			if (Node.ELEMENT_NODE !== node.nodeType) continue;
			const child = node as Element;
			if (isAnchorTextLeafWrapper(child)) {
				textLeafWrappers.push(child);
				continue;
			}
			if (isGeneratedPseudoMarker(child)) continue;
			hasOtherContentChild = true;
		}
		if (!textLeafWrappers.length) continue;

		const declarations = splitCssDeclarations(styleText);
		const effective = effectiveDeclarations(declarations);
		const textDeclarationsToCopy: CssDeclaration[] = [];
		const boxDeclarationsToMove: CssDeclaration[] = [];
		const candidatePropertiesToMove = new Set<string>();
		let movedBackgroundColor = false;

		for (const declaration of effective.values()) {
			if (!COPIED_ANCHOR_TEXT_PROPERTIES.has(declaration.property)) continue;
			if (
				"font-weight" === declaration.property &&
				RELATIVE_FONT_WEIGHT_KEYWORDS.has(
					declaration.value.trim().toLowerCase(),
				)
			) {
				continue;
			}
			textDeclarationsToCopy.push(declaration);
		}

		const canTransferBoxDecorations =
			!hasOtherContentChild && !inlinePseudoPaintLinkClones.has(anchor);
		if (canTransferBoxDecorations) {
			const otherBorders = hasOtherVisibleBorderSide(effective);
			const paintedBackgroundImage =
				hasPaintedBackgroundImageOrGradient(effective);

			const orderedBorderBottom = declarations.filter(
				(declaration) =>
					BORDER_BOTTOM_PROPERTIES.has(declaration.property) &&
					effective.get(declaration.property) === declaration,
			);
			if (!otherBorders && hasActiveBorderBottom(orderedBorderBottom)) {
				for (const declaration of orderedBorderBottom) {
					boxDeclarationsToMove.push(declaration);
					candidatePropertiesToMove.add(declaration.property);
				}
			}

			const paddingBottom = effective.get("padding-bottom");
			if (paddingBottom && !isZeroCssLength(paddingBottom.value)) {
				boxDeclarationsToMove.push(paddingBottom);
				candidatePropertiesToMove.add("padding-bottom");
			}

			const backgroundColor = effective.get("background-color");
			if (
				backgroundColor &&
				0 !== parseCssColorAlpha(backgroundColor.value) &&
				!paintedBackgroundImage
			) {
				boxDeclarationsToMove.push(backgroundColor);
				candidatePropertiesToMove.add("background-color");
				movedBackgroundColor = true;
			}

			const borderRadius = effective.get("border-radius");
			if (
				borderRadius &&
				!isZeroCssLengthList(borderRadius.value) &&
				!otherBorders &&
				!paintedBackgroundImage
			) {
				boxDeclarationsToMove.push(borderRadius);
				candidatePropertiesToMove.add("border-radius");
			}
		}

		const wrapperExistingDeclarations = textLeafWrappers.map((wrapper) => {
			const existing = splitCssDeclarations(
				wrapper.getAttribute("style") ?? "",
			);
			return {
				existing,
				existingProperties: new Set(existing.map(({ property }) => property)),
				wrapper,
			};
		});

		const canMoveBoxDecorations =
			boxDeclarationsToMove.length > 0 &&
			wrapperExistingDeclarations.every(({ existingProperties }) =>
				boxDeclarationsToMove.every(
					(declaration) =>
						!childDeclaresConflictingProperty(
							existingProperties,
							declaration.property,
						),
				),
			);

		const declarationsToCarry = canMoveBoxDecorations
			? [...textDeclarationsToCopy, ...boxDeclarationsToMove]
			: textDeclarationsToCopy;

		if (!declarationsToCarry.length) continue;

		for (const {
			existing,
			existingProperties,
			wrapper,
		} of wrapperExistingDeclarations) {
			applyDeclarationsToTextLeaf(
				wrapper,
				existing,
				existingProperties,
				declarationsToCarry,
			);
		}

		if (canMoveBoxDecorations) {
			const propertiesToRemove = new Set<string>(candidatePropertiesToMove);
			if (movedBackgroundColor && effective.has("background")) {
				propertiesToRemove.add("background");
			}
			removePropertiesFromElement(anchor, propertiesToRemove);
		}
	}
}
