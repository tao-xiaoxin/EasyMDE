import { SVGPathData } from "svg-pathdata";
import { parseCssColorAlpha } from "./wechat-css-color";
import { splitCssList } from "./wechat-css-list";

export const SVG_NAMESPACE = "http://www.w3.org/2000/svg";

export const MAX_HR_SVG_DATA_URL_LENGTH = 16_384;
export const MAX_HR_SVG_MARKUP_LENGTH = 16_384;
export const MAX_HR_SVG_ELEMENTS = 64;
export const MAX_HR_SVG_DEPTH = 8;
export const MAX_HR_SVG_COORDINATE = 4_096;
export const MAX_HR_SVG_POINTS = 256;

const SAFE_SVG_NUMBER = /^-?(?:\d+(?:\.\d+)?|\.\d+)$/u;
const SAFE_SVG_VIEWBOX =
	/^-?(?:\d+(?:\.\d+)?|\.\d+)(?:[\s,]+-?(?:\d+(?:\.\d+)?|\.\d+)){3}$/u;
const SAFE_SVG_PRESERVE_ASPECT_RATIO =
	/^(?:none|x(?:Min|Mid|Max)Y(?:Min|Mid|Max)(?:\s+(?:meet|slice))?)$/u;
const DANGEROUS_ATTRIBUTE_VALUE =
	/(?:url\s*\(|javascript\s*:|vbscript\s*:|data\s*:|<|>|on[a-z]+\s*=|expression\s*\()/iu;
const FORBIDDEN_XML_CONSTRUCT =
	/<!doctype\b|<!\[cdata\[|<\?xml\b|<!entity\b/iu;
const SAFE_HEX_COLOR = /^#(?:[\da-f]{3}|[\da-f]{4}|[\da-f]{6}|[\da-f]{8})$/u;

const STANDARD_CSS_NAMED_COLORS: ReadonlySet<string> = new Set(
	(
		"aliceblue antiquewhite aqua aquamarine azure beige bisque black blanchedalmond blue blueviolet brown " +
		"burlywood cadetblue chartreuse chocolate coral cornflowerblue cornsilk crimson cyan darkblue darkcyan " +
		"darkgoldenrod darkgray darkgreen darkgrey darkkhaki darkmagenta darkolivegreen darkorange darkorchid " +
		"darkred darksalmon darkseagreen darkslateblue darkslategray darkslategrey darkturquoise darkviolet " +
		"deeppink deepskyblue dimgray dimgrey dodgerblue firebrick floralwhite forestgreen fuchsia gainsboro " +
		"ghostwhite gold goldenrod gray green greenyellow grey honeydew hotpink indianred indigo ivory khaki " +
		"lavender lavenderblush lawngreen lemonchiffon lightblue lightcoral lightcyan lightgoldenrodyellow " +
		"lightgray lightgreen lightgrey lightpink lightsalmon lightseagreen lightskyblue lightslategray " +
		"lightslategrey lightsteelblue lightyellow lime limegreen linen magenta maroon mediumaquamarine " +
		"mediumblue mediumorchid mediumpurple mediumseagreen mediumslateblue mediumspringgreen mediumturquoise " +
		"mediumvioletred midnightblue mintcream mistyrose moccasin navajowhite navy oldlace olive olivedrab " +
		"orange orangered orchid palegoldenrod palegreen paleturquoise palevioletred papayawhip peachpuff peru " +
		"pink plum powderblue purple rebeccapurple red rosybrown royalblue saddlebrown salmon sandybrown " +
		"seagreen seashell sienna silver skyblue slateblue slategray slategrey snow springgreen steelblue tan " +
		"teal thistle tomato turquoise violet wheat white whitesmoke yellow yellowgreen"
	).split(" "),
);

const ALLOWED_SVG_TAGS: ReadonlySet<string> = new Set([
	"svg",
	"g",
	"path",
	"circle",
	"ellipse",
	"rect",
	"line",
	"polygon",
	"polyline",
]);

const GEOMETRIC_PRIMITIVE_TAGS: ReadonlySet<string> = new Set([
	"path",
	"circle",
	"ellipse",
	"rect",
	"line",
	"polygon",
	"polyline",
]);

const COMMON_PAINT_ATTRIBUTES = [
	"fill",
	"fill-opacity",
	"fill-rule",
	"stroke",
	"stroke-opacity",
	"stroke-width",
	"stroke-linecap",
	"stroke-linejoin",
	"stroke-miterlimit",
	"stroke-dasharray",
	"stroke-dashoffset",
	"opacity",
] as const;

const COMMON_PAINT_ATTRIBUTE_SET: ReadonlySet<string> = new Set(
	COMMON_PAINT_ATTRIBUTES,
);

const ALLOWED_ATTRIBUTES_BY_TAG: Readonly<Record<string, ReadonlySet<string>>> =
	{
		svg: new Set([
			"xmlns",
			"viewbox",
			"width",
			"height",
			"preserveaspectratio",
			...COMMON_PAINT_ATTRIBUTES,
		]),
		g: new Set([...COMMON_PAINT_ATTRIBUTES]),
		path: new Set(["d", ...COMMON_PAINT_ATTRIBUTES]),
		circle: new Set(["cx", "cy", "r", ...COMMON_PAINT_ATTRIBUTES]),
		ellipse: new Set(["cx", "cy", "rx", "ry", ...COMMON_PAINT_ATTRIBUTES]),
		rect: new Set([
			"x",
			"y",
			"width",
			"height",
			"rx",
			"ry",
			...COMMON_PAINT_ATTRIBUTES,
		]),
		line: new Set(["x1", "y1", "x2", "y2", ...COMMON_PAINT_ATTRIBUTES]),
		polygon: new Set(["points", ...COMMON_PAINT_ATTRIBUTES]),
		polyline: new Set(["points", ...COMMON_PAINT_ATTRIBUTES]),
	};

const CANONICAL_ATTRIBUTE_NAME: Readonly<Record<string, string>> = {
	viewbox: "viewBox",
	preserveaspectratio: "preserveAspectRatio",
};

export type SafeStaticHrSvgNode = Readonly<{
	tag: string;
	attributes: ReadonlyArray<readonly [string, string]>;
	children: readonly SafeStaticHrSvgNode[];
}>;

export type SafeStaticHrSvg = Readonly<{
	viewBox: readonly [number, number, number, number];
	preserveAspectRatio: string | null;
	intrinsicWidth: number | null;
	intrinsicHeight: number | null;
	rootAttributes: ReadonlyArray<readonly [string, string]>;
	children: readonly SafeStaticHrSvgNode[];
}>;

type StrokeLinecap = "butt" | "round" | "square";

type InheritedPaint = Readonly<{
	fill: string;
	fillOpacity: number;
	stroke: string;
	strokeOpacity: number;
	strokeWidth: number;
	strokeLinecap: StrokeLinecap;
	opacity: number;
}>;

export function formatSvgNumber(value: number): string {
	return String(Math.round(value * 100) / 100);
}

/**
 * Formats a validated SVG user-unit length or coordinate at round-trip precision so
 * small positive dimensions (e.g. `0.004` inside a `0 0 .004 .004` viewBox)
 * never round down to `"0"` and disable SVG rendering.
 */
export function formatSvgCoordinate(value: number): string {
	return String(value);
}

function parseFiniteSvgNumber(
	value: string,
	options?: Readonly<{ min?: number; max?: number; allowPxSuffix?: boolean }>,
): number | null {
	const trimmed = value.trim();
	const raw =
		options?.allowPxSuffix && /px$/iu.test(trimmed)
			? trimmed.slice(0, -2).trim()
			: trimmed;
	if (!SAFE_SVG_NUMBER.test(raw)) return null;
	const parsed = Number(raw);
	if (!Number.isFinite(parsed)) return null;
	const min = options?.min ?? -MAX_HR_SVG_COORDINATE;
	const max = options?.max ?? MAX_HR_SVG_COORDINATE;
	return parsed < min || parsed > max ? null : parsed;
}

function parsePositiveSvgNumber(
	value: string,
	allowPxSuffix = false,
): number | null {
	const parsed = parseFiniteSvgNumber(value, {
		min: 0,
		max: MAX_HR_SVG_COORDINATE,
		allowPxSuffix,
	});
	return null !== parsed && parsed > 0 ? parsed : null;
}

function parseSvgOpacity(value: string): number | null {
	return parseFiniteSvgNumber(value, { min: 0, max: 1 });
}

function parseRgbChannel(token: string): boolean {
	const trimmed = token.trim();
	if (trimmed.endsWith("%")) {
		return (
			null !== parseFiniteSvgNumber(trimmed.slice(0, -1), { min: 0, max: 100 })
		);
	}
	return null !== parseFiniteSvgNumber(trimmed, { min: 0, max: 255 });
}

function parseAlphaChannel(token: string): boolean {
	const trimmed = token.trim();
	if (trimmed.endsWith("%")) {
		return (
			null !== parseFiniteSvgNumber(trimmed.slice(0, -1), { min: 0, max: 100 })
		);
	}
	return null !== parseFiniteSvgNumber(trimmed, { min: 0, max: 1 });
}

export function isSafeStaticSvgColor(value: string): boolean {
	const normalized = value.trim().toLowerCase();
	if (!normalized || normalized.length > 80) return false;
	if (
		"none" === normalized ||
		"transparent" === normalized ||
		"currentcolor" === normalized ||
		SAFE_HEX_COLOR.test(normalized) ||
		STANDARD_CSS_NAMED_COLORS.has(normalized)
	) {
		return true;
	}
	const rgbMatch = /^rgba?\(\s*([^()]+)\s*\)$/u.exec(normalized);
	if (!rgbMatch?.[1]) return false;
	const body = rgbMatch[1].trim();
	if (body.includes(",")) {
		if (body.includes("/")) return false;
		const parts = body.split(",").map((part) => part.trim());
		if (3 === parts.length) return parts.every(parseRgbChannel);
		if (4 === parts.length) {
			return (
				parts.slice(0, 3).every(parseRgbChannel) &&
				parseAlphaChannel(parts[3] ?? "")
			);
		}
		return false;
	}
	const slashParts = body.split("/");
	if (slashParts.length > 2) return false;
	const channels = (slashParts[0] ?? "").trim().split(/\s+/u).filter(Boolean);
	if (3 !== channels.length || !channels.every(parseRgbChannel)) return false;
	return 2 === slashParts.length ? parseAlphaChannel(slashParts[1] ?? "") : true;
}

function colorHasVisiblePaint(color: string): boolean {
	const normalized = color.trim().toLowerCase();
	if (!normalized || "none" === normalized) {
		return false;
	}
	const alpha = parseCssColorAlpha(normalized);
	return null === alpha ? "currentcolor" === normalized : alpha > 0;
}

function decodeBase64Utf8(payload: string): string | null {
	const cleaned = payload.replace(/\s+/gu, "");
	if (
		!cleaned ||
		cleaned.length > MAX_HR_SVG_DATA_URL_LENGTH ||
		cleaned.length % 4 !== 0 ||
		!/^[A-Za-z0-9+/]+=*$/u.test(cleaned)
	) {
		return null;
	}
	if ("function" !== typeof atob || "function" !== typeof TextDecoder) {
		return null;
	}
	try {
		const binary = atob(cleaned);
		if (binary.length > MAX_HR_SVG_MARKUP_LENGTH) return null;
		const bytes = new Uint8Array(binary.length);
		for (let index = 0; index < binary.length; index += 1) {
			bytes[index] = binary.charCodeAt(index);
		}
		return new TextDecoder("utf-8", { fatal: true }).decode(bytes);
	} catch {
		return null;
	}
}

export function extractSingleSvgDataUrlMarkup(
	rawBackgroundImage: string,
): string | null {
	const trimmed = rawBackgroundImage.trim();
	if (!trimmed) return null;
	const layers = splitCssList(trimmed);
	if (1 !== layers.length) return null;
	const singleLayer = layers[0]?.trim() ?? "";
	if (!/^url\(/iu.test(singleLayer) || !singleLayer.endsWith(")")) return null;
	const inner = singleLayer.slice(4, -1).trim();
	if (!inner) return null;

	let source = "";
	const firstChar = inner[0];
	if ('"' === firstChar || "'" === firstChar) {
		let index = 1;
		let closed = false;
		while (index < inner.length) {
			const character = inner[index];
			if ("\\" === character) {
				const next = inner[index + 1];
				if ('"' !== next && "'" !== next && "\\" !== next) return null;
				source += next;
				index += 2;
				continue;
			}
			if (character === firstChar) {
				closed = true;
				index += 1;
				break;
			}
			source += character;
			index += 1;
		}
		if (!closed || inner.slice(index).trim().length > 0) return null;
	} else {
		if (/[\s"'()]/u.test(inner)) return null;
		source = inner;
	}

	source = source.trim();
	if (!source || source.length > MAX_HR_SVG_DATA_URL_LENGTH) return null;
	const dataMatch =
		/^data:image\/svg\+xml((?:;[a-z0-9-]+(?:=[a-z0-9-]+)?)*),([\s\S]*)$/iu.exec(
			source,
		);
	if (!dataMatch) return null;
	const params = (dataMatch[1] ?? "")
		.toLowerCase()
		.split(";")
		.filter(Boolean);
	let isBase64 = false;
	for (const param of params) {
		if ("base64" === param) {
			if (isBase64) return null;
			isBase64 = true;
		} else if ("utf8" !== param && "charset=utf-8" !== param) {
			return null;
		}
	}
	const payload = dataMatch[2] ?? "";
	if (!payload) return null;

	let markup: string | null;
	if (isBase64) {
		markup = decodeBase64Utf8(payload);
	} else {
		try {
			markup = decodeURIComponent(payload);
		} catch {
			return null;
		}
	}
	if (!markup) return null;
	const normalizedMarkup = markup.trim();
	if (
		!normalizedMarkup ||
		normalizedMarkup.length > MAX_HR_SVG_MARKUP_LENGTH ||
		FORBIDDEN_XML_CONSTRUCT.test(normalizedMarkup)
	) {
		return null;
	}
	return normalizedMarkup;
}

function validateStrokeDasharray(value: string): string | null {
	const trimmed = value.trim().toLowerCase();
	if ("none" === trimmed) return "none";
	const parts = trimmed.split(/[\s,]+/u).filter(Boolean);
	if (!parts.length || parts.length > 16) return null;
	const numbers: string[] = [];
	for (const part of parts) {
		const num = parseFiniteSvgNumber(part, {
			min: 0,
			max: MAX_HR_SVG_COORDINATE,
		});
		if (null === num) return null;
		numbers.push(formatSvgCoordinate(num));
	}
	return numbers.join(" ");
}

function validatePoints(
	value: string,
	minPoints: number,
): Readonly<{
	points: string;
	hasFillableArea: boolean;
	hasStrokeSegment: boolean;
}> | null {
	const parts = value.trim().split(/[\s,]+/u).filter(Boolean);
	if (
		parts.length < minPoints * 2 ||
		parts.length > MAX_HR_SVG_POINTS ||
		parts.length % 2 !== 0
	) {
		return null;
	}
	const coords: number[] = [];
	const normalized: string[] = [];
	for (const part of parts) {
		const num = parseFiniteSvgNumber(part);
		if (null === num) return null;
		coords.push(num);
		normalized.push(formatSvgCoordinate(num));
	}
	const x0 = coords[0] as number;
	const y0 = coords[1] as number;
	let dx: number | null = null;
	let dy: number | null = null;
	let hasFillableArea = false;
	for (let index = 2; index < coords.length; index += 2) {
		const x = coords[index] as number;
		const y = coords[index + 1] as number;
		if (null === dx || null === dy) {
			if (x !== x0 || y !== y0) {
				dx = x - x0;
				dy = y - y0;
			}
			continue;
		}
		if (dx * (y - y0) - dy * (x - x0) !== 0) {
			hasFillableArea = true;
			break;
		}
	}
	return {
		points: normalized.join(" "),
		hasFillableArea,
		hasStrokeSegment: null !== dx && null !== dy,
	};
}

function validatePathData(
	value: string,
): Readonly<{
	d: string;
	hasFillableArea: boolean;
	hasStrokeSegment: boolean;
}> | null {
	const trimmed = value.trim();
	if (!trimmed) return null;
	let commands: ReturnType<typeof SVGPathData.parse>;
	try {
		commands = SVGPathData.parse(trimmed);
	} catch {
		return null;
	}
	if (!commands.length) return null;
	const numericFields = commands
		.flatMap((command) => Object.values(command))
		.filter((field): field is number => "number" === typeof field);
	if (
		numericFields.some(
			(number) =>
				!Number.isFinite(number) || Math.abs(number) > MAX_HR_SVG_COORDINATE,
		)
	) {
		return null;
	}
	const pathData = new SVGPathData(commands);
	let bounds: ReturnType<SVGPathData["getBounds"]>;
	try {
		bounds = pathData.getBounds();
	} catch {
		return null;
	}
	if (
		![bounds.minX, bounds.maxX, bounds.minY, bounds.maxY].every(
			(number) =>
				Number.isFinite(number) && Math.abs(number) <= MAX_HR_SVG_COORDINATE,
		) ||
		(bounds.maxX <= bounds.minX && bounds.maxY <= bounds.minY)
	) {
		return null;
	}
	return {
		d: pathData.encode(),
		hasFillableArea: bounds.maxX > bounds.minX && bounds.maxY > bounds.minY,
		hasStrokeSegment: commands.some(
			(command) =>
				command.type !== SVGPathData.MOVE_TO &&
				command.type !== SVGPathData.CLOSE_PATH,
		),
	};
}

function validateCommonPaintAttribute(
	name: string,
	rawValue: string,
	paint: {
		fill: string;
		fillOpacity: number;
		stroke: string;
		strokeOpacity: number;
		strokeWidth: number;
		strokeLinecap: StrokeLinecap;
		opacity: number;
	},
): string | null {
	const trimmed = rawValue.trim();
	switch (name) {
		case "fill": {
			if (!isSafeStaticSvgColor(trimmed)) return null;
			// Inside an isolated `data:image/svg+xml` background image,
			// `currentColor` resolves to the SVG root's initial `black`
			// rather than the host `<hr>` text color.
			const resolved =
				"currentcolor" === trimmed.toLowerCase() ? "#000000" : trimmed;
			paint.fill = resolved.toLowerCase();
			return resolved;
		}
		case "stroke": {
			if (!isSafeStaticSvgColor(trimmed)) return null;
			const resolved =
				"currentcolor" === trimmed.toLowerCase() ? "#000000" : trimmed;
			paint.stroke = resolved.toLowerCase();
			return resolved;
		}
		case "fill-opacity": {
			const num = parseSvgOpacity(trimmed);
			if (null === num) return null;
			paint.fillOpacity = num;
			return formatSvgCoordinate(num);
		}
		case "stroke-opacity": {
			const num = parseSvgOpacity(trimmed);
			if (null === num) return null;
			paint.strokeOpacity = num;
			return formatSvgCoordinate(num);
		}
		case "opacity": {
			const num = parseSvgOpacity(trimmed);
			if (null === num) return null;
			paint.opacity *= num;
			return formatSvgCoordinate(num);
		}
		case "stroke-width": {
			const num = parseFiniteSvgNumber(trimmed, {
				min: 0,
				max: MAX_HR_SVG_COORDINATE,
			});
			if (null === num) return null;
			paint.strokeWidth = num;
			return formatSvgCoordinate(num);
		}
		case "fill-rule":
			return ["nonzero", "evenodd"].includes(trimmed.toLowerCase())
				? trimmed.toLowerCase()
				: null;
		case "stroke-linecap": {
			const normalized = trimmed.toLowerCase();
			if (
				"butt" === normalized ||
				"round" === normalized ||
				"square" === normalized
			) {
				paint.strokeLinecap = normalized;
				return normalized;
			}
			return null;
		}
		case "stroke-linejoin":
			return ["arcs", "bevel", "miter", "miter-clip", "round"].includes(
				trimmed.toLowerCase(),
			)
				? trimmed.toLowerCase()
				: null;
		case "stroke-miterlimit": {
			const num = parsePositiveSvgNumber(trimmed);
			return null === num ? null : formatSvgNumber(num);
		}
		case "stroke-dasharray":
			return validateStrokeDasharray(trimmed);
		case "stroke-dashoffset": {
			const num = parseFiniteSvgNumber(trimmed);
			return null === num ? null : formatSvgCoordinate(num);
		}
		default:
			return null;
	}
}

export function parseSafeStaticHrSvg(
	rawBackgroundImage: string,
	ownerDocument: Document,
): SafeStaticHrSvg | null {
	const markup = extractSingleSvgDataUrlMarkup(rawBackgroundImage);
	if (!markup) return null;

	const Parser =
		ownerDocument.defaultView?.DOMParser ??
		(globalThis as typeof globalThis & { DOMParser?: typeof DOMParser })
			.DOMParser;
	if ("function" !== typeof Parser) return null;

	const parsed = new Parser().parseFromString(markup, "image/svg+xml");
	if (
		parsed.querySelector("parsererror") ||
		Array.from(parsed.getElementsByTagName("*")).some(
			(el) => "parsererror" === el.localName.toLowerCase(),
		)
	) {
		return null;
	}

	const root = parsed.documentElement;
	if (
		!root ||
		1 !== parsed.childNodes.length ||
		"svg" !== root.localName.toLowerCase() ||
		SVG_NAMESPACE !== root.namespaceURI ||
		root.textContent?.trim()
	) {
		return null;
	}

	let elementCount = 0;
	let primitiveCount = 0;
	let hasVisiblePaint = false;

	const parseElement = (
		element: Element,
		depth: number,
		inheritedPaint: InheritedPaint,
		isRoot: boolean,
	): Readonly<{
		node: SafeStaticHrSvgNode;
		viewBox: readonly [number, number, number, number] | null;
		preserveAspectRatio: string | null;
		intrinsicWidth: number | null;
		intrinsicHeight: number | null;
	}> | null => {
		elementCount += 1;
		if (elementCount > MAX_HR_SVG_ELEMENTS || depth > MAX_HR_SVG_DEPTH) {
			return null;
		}
		const tag = element.localName.toLowerCase();
		const allowedAttrs = ALLOWED_ATTRIBUTES_BY_TAG[tag];
		if (
			SVG_NAMESPACE !== element.namespaceURI ||
			!ALLOWED_SVG_TAGS.has(tag) ||
			!allowedAttrs ||
			(!isRoot && "svg" === tag)
		) {
			return null;
		}

		const paint = { ...inheritedPaint };
		const validatedAttrs: Array<readonly [string, string]> = [];
		const seenAttrs = new Set<string>();

		let viewBox: readonly [number, number, number, number] | null = null;
		let preserveAspectRatio: string | null = null;
		let intrinsicWidth: number | null = null;
		let intrinsicHeight: number | null = null;
		let pathValidation: ReturnType<typeof validatePathData> = null;
		let circleR: number | null = null;
		let ellipseRx: number | null = null;
		let ellipseRy: number | null = null;
		let rectW: number | null = null;
		let rectH: number | null = null;
		let lineX1 = 0;
		let lineY1 = 0;
		let lineX2 = 0;
		let lineY2 = 0;
		let pointsValidation: ReturnType<typeof validatePoints> = null;

		for (const attribute of Array.from(element.attributes)) {
			const rawName = attribute.name;
			const lowerName = rawName.toLowerCase();
			if (
				rawName.includes(":") ||
				attribute.prefix ||
				!allowedAttrs.has(lowerName) ||
				seenAttrs.has(lowerName) ||
				attribute.value.length > 4_096 ||
				DANGEROUS_ATTRIBUTE_VALUE.test(attribute.value)
			) {
				return null;
			}
			seenAttrs.add(lowerName);

			if ("svg" === tag) {
				if ("xmlns" === lowerName) {
					if (attribute.value !== SVG_NAMESPACE) return null;
					continue;
				}
				if ("viewbox" === lowerName) {
					const rawVb = attribute.value.trim();
					if (!SAFE_SVG_VIEWBOX.test(rawVb)) return null;
					const nums = rawVb.split(/[\s,]+/u).map(Number);
					if (
						4 !== nums.length ||
						nums.some(
							(n) =>
								!Number.isFinite(n) || Math.abs(n) > MAX_HR_SVG_COORDINATE,
						) ||
						(nums[2] ?? 0) <= 0 ||
						(nums[3] ?? 0) <= 0
					) {
						return null;
					}
					viewBox = [
						nums[0] as number,
						nums[1] as number,
						nums[2] as number,
						nums[3] as number,
					];
					continue;
				}
				if ("preserveaspectratio" === lowerName) {
					const normalizedPar = attribute.value.trim().replace(/\s+/gu, " ");
					if (!SAFE_SVG_PRESERVE_ASPECT_RATIO.test(normalizedPar)) return null;
					preserveAspectRatio = normalizedPar;
					continue;
				}
				if ("width" === lowerName || "height" === lowerName) {
					const num = parsePositiveSvgNumber(attribute.value, true);
					if (null === num) return null;
					if ("width" === lowerName) intrinsicWidth = num;
					else intrinsicHeight = num;
					continue;
				}
			}

			if (COMMON_PAINT_ATTRIBUTE_SET.has(lowerName)) {
				const validated = validateCommonPaintAttribute(
					lowerName,
					attribute.value,
					paint,
				);
				if (null === validated) return null;
				validatedAttrs.push([
					CANONICAL_ATTRIBUTE_NAME[lowerName] ?? lowerName,
					validated,
				]);
				continue;
			}

			if ("path" === tag && "d" === lowerName) {
				pathValidation = validatePathData(attribute.value);
				if (!pathValidation) return null;
				validatedAttrs.push(["d", pathValidation.d]);
				continue;
			}

			if ("circle" === tag) {
				const num =
					"r" === lowerName
						? parsePositiveSvgNumber(attribute.value)
						: parseFiniteSvgNumber(attribute.value);
				if (null === num) return null;
				if ("r" === lowerName) circleR = num;
				validatedAttrs.push([lowerName, formatSvgCoordinate(num)]);
				continue;
			}

			if ("ellipse" === tag) {
				const positive = "rx" === lowerName || "ry" === lowerName;
				const num = positive
					? parsePositiveSvgNumber(attribute.value)
					: parseFiniteSvgNumber(attribute.value);
				if (null === num) return null;
				if ("rx" === lowerName) ellipseRx = num;
				else if ("ry" === lowerName) ellipseRy = num;
				validatedAttrs.push([lowerName, formatSvgCoordinate(num)]);
				continue;
			}

			if ("rect" === tag) {
				const num =
					"width" === lowerName || "height" === lowerName
						? parsePositiveSvgNumber(attribute.value)
						: "rx" === lowerName || "ry" === lowerName
							? parseFiniteSvgNumber(attribute.value, {
									min: 0,
									max: MAX_HR_SVG_COORDINATE,
								})
							: parseFiniteSvgNumber(attribute.value);
				if (null === num) return null;
				if ("width" === lowerName) rectW = num;
				else if ("height" === lowerName) rectH = num;
				validatedAttrs.push([lowerName, formatSvgCoordinate(num)]);
				continue;
			}

			if ("line" === tag) {
				const num = parseFiniteSvgNumber(attribute.value);
				if (null === num) return null;
				if ("x1" === lowerName) lineX1 = num;
				else if ("y1" === lowerName) lineY1 = num;
				else if ("x2" === lowerName) lineX2 = num;
				else if ("y2" === lowerName) lineY2 = num;
				validatedAttrs.push([lowerName, formatSvgCoordinate(num)]);
				continue;
			}

			if (("polygon" === tag || "polyline" === tag) && "points" === lowerName) {
				pointsValidation = validatePoints(
					attribute.value,
					"polygon" === tag ? 3 : 2,
				);
				if (!pointsValidation) return null;
				validatedAttrs.push(["points", pointsValidation.points]);
				continue;
			}

			return null;
		}

		if (GEOMETRIC_PRIMITIVE_TAGS.has(tag)) {
			primitiveCount += 1;
			if (
				("path" === tag && !pathValidation) ||
				("circle" === tag && null === circleR) ||
				("ellipse" === tag && (null === ellipseRx || null === ellipseRy)) ||
				("rect" === tag && (null === rectW || null === rectH)) ||
				(("polygon" === tag || "polyline" === tag) && !pointsValidation)
			) {
				return null;
			}
			const canFill =
				paint.opacity > 0 &&
				paint.fillOpacity > 0 &&
				colorHasVisiblePaint(paint.fill);
			const canStroke =
				paint.opacity > 0 &&
				paint.strokeOpacity > 0 &&
				paint.strokeWidth > 0 &&
				colorHasVisiblePaint(paint.stroke);
			const hasZeroLengthStrokeCap =
				"round" === paint.strokeLinecap || "square" === paint.strokeLinecap;
			if ("path" === tag && pathValidation) {
				if (
					(canFill && pathValidation.hasFillableArea) ||
					(canStroke && pathValidation.hasStrokeSegment)
				) {
					hasVisiblePaint = true;
				}
			} else if ("line" === tag) {
				if (
					canStroke &&
					(lineX1 !== lineX2 || lineY1 !== lineY2 || hasZeroLengthStrokeCap)
				) {
					hasVisiblePaint = true;
				}
			} else if (("polygon" === tag || "polyline" === tag) && pointsValidation) {
				if (
					(canFill && pointsValidation.hasFillableArea) ||
					(canStroke &&
						(pointsValidation.hasStrokeSegment || hasZeroLengthStrokeCap))
				) {
					hasVisiblePaint = true;
				}
			} else if (canFill || canStroke) {
				hasVisiblePaint = true;
			}
		}

		const children: SafeStaticHrSvgNode[] = [];
		for (const child of Array.from(element.childNodes)) {
			if (3 === child.nodeType) {
				if (child.nodeValue?.trim()) return null;
				continue;
			}
			if (1 !== child.nodeType || GEOMETRIC_PRIMITIVE_TAGS.has(tag)) {
				return null;
			}
			const parsedChild = parseElement(child as Element, depth + 1, paint, false);
			if (!parsedChild) return null;
			children.push(parsedChild.node);
		}

		return {
			node: Object.freeze({
				tag,
				attributes: Object.freeze(validatedAttrs),
				children: Object.freeze(children),
			}),
			viewBox,
			preserveAspectRatio,
			intrinsicWidth,
			intrinsicHeight,
		};
	};

	const rootResult = parseElement(
		root,
		0,
		{
			fill: "black",
			fillOpacity: 1,
			stroke: "none",
			strokeOpacity: 1,
			strokeWidth: 1,
			strokeLinecap: "butt",
			opacity: 1,
		},
		true,
	);
	if (!rootResult || primitiveCount < 1 || !hasVisiblePaint) return null;

	const resolvedViewBox: readonly [number, number, number, number] | null =
		rootResult.viewBox ??
		(null !== rootResult.intrinsicWidth &&
		undefined !== rootResult.intrinsicWidth &&
		null !== rootResult.intrinsicHeight &&
		undefined !== rootResult.intrinsicHeight
			? [0, 0, rootResult.intrinsicWidth, rootResult.intrinsicHeight]
			: null);
	if (!resolvedViewBox) return null;

	return Object.freeze({
		viewBox: Object.freeze(resolvedViewBox),
		preserveAspectRatio: rootResult.preserveAspectRatio ?? null,
		intrinsicWidth: rootResult.intrinsicWidth ?? null,
		intrinsicHeight: rootResult.intrinsicHeight ?? null,
		rootAttributes: rootResult.node.attributes,
		children: rootResult.node.children,
	});
}
