import assert from "node:assert/strict";
import { readdirSync, readFileSync } from "node:fs";
import path from "node:path";
import test from "node:test";
import { fileURLToPath } from "node:url";

const repoRoot = path.dirname(
	path.dirname(path.dirname(fileURLToPath(import.meta.url))),
);
const frontendSrcRoot = path.join(repoRoot, "frontend", "src");

const WARN_PRODUCTION_FILE_LINES = 1200;
const MAX_PRODUCTION_FILE_LINES = 1500;
const MAX_ZERO_JSX_TSX_LINES = 400;

/**
 * Explicit monotonic line-count ceilings for pre-existing production files
 * exceeding 1,500 lines. These files may only shrink over time and must never
 * grow past their recorded ceiling. Once shrunk below 1,500 lines (or removed),
 * cleanup PRs can delete their entry from this map.
 */
const LEGACY_LARGE_FILE_LINE_CEILINGS = {};

/**
 * Pre-existing zero-JSX multi-thousand-line `.tsx` controllers slated for
 * replacement under ADR-002. No new `.tsx` file over 400 lines may omit JSX.
 */
const LEGACY_ZERO_JSX_LARGE_TSX_ALLOWLIST = new Set();

/**
 * Pre-existing cross-feature UI import exemptions from `editor-context-menu/`
 * into `immersive-editor/ui/`. Cleared to zero; no runtime or type import from
 * `immersive-editor/ui/` is permitted.
 */
const LEGACY_EDITOR_CONTEXT_MENU_IMMERSIVE_UI_IMPORTS = new Set();

/**
 * Pre-existing type-only port imports from `integrations/` into
 * `features/live-preview/ports/`. No runtime imports and no new edges from
 * `integrations/` into `features/`, `app/`, or `entrypoints/` are permitted.
 */
const LEGACY_INTEGRATIONS_FEATURE_TYPE_IMPORTS = new Set([
	"frontend/src/integrations/browser/preview/create-browser-preview-scroll.ts -> frontend/src/features/live-preview/ports/preview-scroll-port",
	"frontend/src/integrations/preview-runtime/browser-preview-enhancement-stylesheet-loader.ts -> frontend/src/features/live-preview/ports/preview-enhancement-port",
	"frontend/src/integrations/preview-runtime/browser-preview-enhancement.ts -> frontend/src/features/live-preview/ports/preview-enhancement-port",
]);

/**
 * Pre-existing direct adapter import from `app/editor/` into `integrations/`.
 * Monotonic ratchet: zero new `app/editor/` -> `integrations/` edges may be
 * added; inject new browser/WordPress adapters from `entrypoints/`.
 */
const LEGACY_APP_EDITOR_INTEGRATION_IMPORTS = new Set([
	"frontend/src/app/editor/use-editor-context-menu-bridge.ts -> frontend/src/integrations/browser/editor-context-menu/create-browser-editor-image-hydration-scheduler",
]);

/**
 * Strict allowlist for production `.innerHTML =` writes. All other production
 * HTML sink writes (including `.outerHTML =` and `.insertAdjacentHTML(`) are
 * prohibited so formal Preview output passes through one audited sink boundary.
 */
const ALLOWED_INNER_HTML_WRITE_FILES = new Set([
	"frontend/src/features/image-upload/remote-image-paste.ts",
	"frontend/src/features/live-preview/ui/SafePreviewHtmlSink.tsx",
	"frontend/src/features/live-preview/ui/preview-enhancement-staging.ts",
	"frontend/src/integrations/browser/wechat/wechat-clipboard-copy-legacy.ts",
	"frontend/src/integrations/preview-runtime/frontend-enhancement-runtime.ts",
]);

/**
 * Narrow non-adapter allowlist for `navigator.clipboard` / `execCommand(`.
 * Ordinary Editor components must delegate through `integrations/` or
 * `entrypoints/`; the independent Settings Center Transfer page may copy its
 * own read-only transfer metadata directly.
 */
const ALLOWED_CLIPBOARD_NON_ADAPTER_FILES = new Set([
	"frontend/src/app/settings/TransferSettingsPage.tsx",
]);

/**
 * Narrow non-entrypoint allowlist for `EasyMDE*Bootstrap` /
 * `EasyMDEFrontendConfig` window globals.
 */
const ALLOWED_BOOTSTRAP_GLOBAL_NON_ENTRYPOINT_FILES = new Set([
	"frontend/src/integrations/preview-runtime/frontend-enhancement-runtime.ts",
]);

function toPosixRepoPath(absolutePath) {
	return path.relative(repoRoot, absolutePath).split(path.sep).join("/");
}

function walkProductionSourceFiles(dir) {
	const results = [];
	for (const entry of readdirSync(dir, { withFileTypes: true })) {
		const fullPath = path.join(dir, entry.name);
		if (entry.isDirectory()) {
			results.push(...walkProductionSourceFiles(fullPath));
			continue;
		}
		if (
			/\.(ts|tsx)$/.test(entry.name) &&
			!/\.(test|spec)\.(ts|tsx)$/.test(entry.name) &&
			!/[-.]test-(?:harness|fixtures?)\.(ts|tsx)$/.test(entry.name)
		) {
			results.push(fullPath);
		}
	}
	return results.sort();
}

function countLines(source) {
	if (source.length === 0) return 0;
	const normalized = source.replace(/\r\n/g, "\n");
	const parts = normalized.split("\n");
	return normalized.endsWith("\n") ? parts.length - 1 : parts.length;
}

function stripCommentsAndStrings(code) {
	let output = "";
	let index = 0;
	const length = code.length;
	while (index < length) {
		const ch = code[index];
		const next = code[index + 1];
		if (ch === "/" && next === "/") {
			index += 2;
			while (index < length && code[index] !== "\n") index += 1;
			continue;
		}
		if (ch === "/" && next === "*") {
			index += 2;
			while (index < length && !(code[index] === "*" && code[index + 1] === "/")) {
				if (code[index] === "\n") output += "\n";
				index += 1;
			}
			index += 2;
			continue;
		}
		if (ch === '"' || ch === "'") {
			const quote = ch;
			output += " ";
			index += 1;
			while (index < length && code[index] !== quote) {
				if (code[index] === "\\") {
					index += 2;
				} else {
					if (code[index] === "\n") output += "\n";
					index += 1;
				}
			}
			index += 1;
			continue;
		}
		if (ch === "`") {
			output += " ";
			index += 1;
			while (index < length && code[index] !== "`") {
				if (code[index] === "\\") {
					index += 2;
				} else {
					if (code[index] === "\n") output += "\n";
					index += 1;
				}
			}
			index += 1;
			continue;
		}
		output += ch;
		index += 1;
	}
	return output;
}

function stripCommentsOnly(code) {
	let output = "";
	let index = 0;
	const length = code.length;
	while (index < length) {
		const ch = code[index];
		const next = code[index + 1];
		if (ch === "/" && next === "/") {
			index += 2;
			while (index < length && code[index] !== "\n") index += 1;
			continue;
		}
		if (ch === "/" && next === "*") {
			index += 2;
			while (index < length && !(code[index] === "*" && code[index + 1] === "/")) {
				if (code[index] === "\n") output += "\n";
				index += 1;
			}
			index += 2;
			continue;
		}
		if (ch === '"' || ch === "'" || ch === "`") {
			const quote = ch;
			output += ch;
			index += 1;
			while (index < length && code[index] !== quote) {
				if (code[index] === "\\") {
					output += code.slice(index, index + 2);
					index += 2;
				} else {
					output += code[index];
					index += 1;
				}
			}
			if (index < length) {
				output += code[index];
				index += 1;
			}
			continue;
		}
		output += ch;
		index += 1;
	}
	return output;
}

function extractRelativeImportTargets(relFile, source) {
	const code = stripCommentsOnly(source);
	const targets = [];
	const patterns = [
		/\b(?:import|export)\s+(?:type\s+)?(?:\*\s+as\s+[A-Za-z_$][\w$]*|\*|\{[^};"']*\}|[A-Za-z_$][\w$]*(?:\s*,\s*(?:\{[^};"']*\}|\*\s+as\s+[A-Za-z_$][\w$]*))?)\s+from\s+["']([^"']+)["']/gu,
		/\bimport\s+["']([^"']+)["']/gu,
		/\bimport\s*\(\s*["']([^"']+)["']\s*\)/gu,
	];
	for (const pattern of patterns) {
		for (const match of code.matchAll(pattern)) {
			const specifier = match[1];
			if (!specifier || !specifier.startsWith(".")) continue;
			const resolved = path.posix.normalize(
				path.posix.join(path.posix.dirname(relFile), specifier),
			);
			targets.push({ resolved, specifier });
		}
	}
	return targets;
}

function extractRelativeRuntimeImportTargets(relFile, source) {
	const code = stripCommentsOnly(source);
	const targets = [];
	// Match static value-bearing import/export statements, excluding `import type`
	// and `export type` declarations (which erase at runtime) and dynamic imports.
	const statementPattern =
		/(?:^|[;\n])\s*(import|export)\s+(?!type\b)([^;"']*?)\bfrom\s+["']([^"']+)["']|(?:^|[;\n])\s*import\s+["']([^"']+)["']/gu;
	for (const match of code.matchAll(statementPattern)) {
		const specifier = match[3] ?? match[4];
		if (!specifier || !specifier.startsWith(".")) continue;
		const clause = (match[2] ?? "").trim();
		// Skip named-only clauses where every binding is explicitly `type Foo`.
		if (clause.startsWith("{") && clause.endsWith("}")) {
			const bindings = clause
				.slice(1, -1)
				.split(",")
				.map((part) => part.trim())
				.filter(Boolean);
			if (
				bindings.length > 0 &&
				bindings.every((part) => /^type\s+/u.test(part))
			) {
				continue;
			}
		}
		const resolved = path.posix.normalize(
			path.posix.join(path.posix.dirname(relFile), specifier),
		);
		targets.push({ resolved, specifier });
	}
	return targets;
}

function hasJsxOrCreateElement(rawSource) {
	const stripped = stripCommentsAndStrings(rawSource);
	const hasBareCreateElement = /(?<!\.)\bcreateElement\s*\(/.test(stripped);
	const hasReactCreateElement = /\bReact\.createElement\s*\(/.test(stripped);
	const hasClosingJsxTag = /<\/[A-Za-z][A-Za-z0-9._-]*\s*>|<\/>/.test(stripped);
	const importsReactCreateElement =
		/\bimport\s*\{[^}]*\bcreateElement\b[^}]*\}\s*from\s*["'](?:@wordpress\/element|react)["']/.test(
			stripCommentsOnly(rawSource),
		);
	const hasSelfClosingJsxTag =
		importsReactCreateElement && /\/>/.test(stripped);
	return (
		hasBareCreateElement ||
		hasReactCreateElement ||
		hasClosingJsxTag ||
		hasSelfClosingJsxTag
	);
}

const productionFiles = walkProductionSourceFiles(frontendSrcRoot);

test("contracts/ and domain/ never import from features/, integrations/, app/, or entrypoints/", () => {
	const forbiddenPrefixes = [
		"frontend/src/features/",
		"frontend/src/integrations/",
		"frontend/src/app/",
		"frontend/src/entrypoints/",
	];
	const violations = [];

	for (const filePath of productionFiles) {
		const relPath = toPosixRepoPath(filePath);
		if (
			!relPath.startsWith("frontend/src/contracts/") &&
			!relPath.startsWith("frontend/src/domain/")
		) {
			continue;
		}
		const source = readFileSync(filePath, "utf8");
		for (const { resolved, specifier } of extractRelativeImportTargets(
			relPath,
			source,
		)) {
			if (forbiddenPrefixes.some((prefix) => resolved.startsWith(prefix))) {
				violations.push(`${relPath} imports "${specifier}" -> ${resolved}`);
			}
		}
	}

	assert.deepEqual(
		violations,
		[],
		`Layering violations in contracts/ or domain/:\n${violations.join("\n")}`,
	);
});

function extractAllImportSpecifiers(source) {
	const code = stripCommentsOnly(source);
	const results = [];
	const statementPattern =
		/(?:^|[;\n])\s*(import|export)\s+(type\s+)?([^;"']*?)\bfrom\s+["']([^"']+)["']|(?:^|[;\n])\s*import\s+["']([^"']+)["']|\bimport\s*\(\s*["']([^"']+)["']\s*\)|\brequire\s*\(\s*["']([^"']+)["']\s*\)/gu;
	for (const match of code.matchAll(statementPattern)) {
		const specifier = match[4] ?? match[5] ?? match[6] ?? match[7];
		if (!specifier) continue;
		const isTypeKeyword = Boolean(match[2]);
		const clause = (match[3] ?? "").trim();
		let isTypeOnly = isTypeKeyword;
		if (!isTypeOnly && clause.startsWith("{") && clause.endsWith("}")) {
			const bindings = clause
				.slice(1, -1)
				.split(",")
				.map((part) => part.trim())
				.filter(Boolean);
			if (
				bindings.length > 0 &&
				bindings.every((part) => /^type\s+/u.test(part))
			) {
				isTypeOnly = true;
			}
		}
		results.push({
			isTypeOnly,
			raw: match[0].trim(),
			specifier,
		});
	}
	return results;
}

function findLocaleLessIntlCalls(code) {
	const violations = [];
	const intlPattern =
		/\bnew\s+Intl\.(NumberFormat|DateTimeFormat|Collator|PluralRules)\s*\(/gu;
	for (const match of code.matchAll(intlPattern)) {
		const constructorName = match[1];
		const argsStart = match.index + match[0].length;
		let depth = 1;
		let firstArgEnd = -1;
		let quote = null;
		let escaped = false;
		for (let i = argsStart; i < code.length; i += 1) {
			const ch = code[i];
			if (quote) {
				if (escaped) {
					escaped = false;
				} else if (ch === "\\") {
					escaped = true;
				} else if (ch === quote) {
					quote = null;
				}
				continue;
			}
			if (ch === '"' || ch === "'" || ch === "`") {
				quote = ch;
				continue;
			}
			if (ch === "(" || ch === "[" || ch === "{") {
				depth += 1;
			} else if (ch === ")" || ch === "]" || ch === "}") {
				depth -= 1;
				if (depth === 0) {
					firstArgEnd = i;
					break;
				}
			} else if (ch === "," && depth === 1) {
				firstArgEnd = i;
				break;
			}
		}
		const firstArg =
			firstArgEnd >= argsStart ? code.slice(argsStart, firstArgEnd).trim() : "";
		if (
			firstArg === "" ||
			firstArg === "undefined" ||
			firstArg === "null" ||
			firstArg === '""' ||
			firstArg === "''" ||
			firstArg === "``" ||
			/^\[\s*\]$/u.test(firstArg)
		) {
			violations.push(`new Intl.${constructorName}(${firstArg})`);
		}
	}
	return violations;
}

test("shared/ never imports from features/, integrations/, app/, or entrypoints/", () => {
	const forbiddenPrefixes = [
		"frontend/src/features/",
		"frontend/src/integrations/",
		"frontend/src/app/",
		"frontend/src/entrypoints/",
	];
	const violations = [];

	for (const filePath of productionFiles) {
		const relPath = toPosixRepoPath(filePath);
		if (!relPath.startsWith("frontend/src/shared/")) continue;
		const source = readFileSync(filePath, "utf8");
		for (const { resolved, specifier } of extractRelativeImportTargets(
			relPath,
			source,
		)) {
			if (forbiddenPrefixes.some((prefix) => resolved.startsWith(prefix))) {
				violations.push(`${relPath} imports "${specifier}" -> ${resolved}`);
			}
		}
	}

	assert.deepEqual(
		violations,
		[],
		`Layering violations in shared/:\n${violations.join("\n")}`,
	);
});

test("features/ never imports from integrations/, app/, or entrypoints/", () => {
	const forbiddenPrefixes = [
		"frontend/src/integrations/",
		"frontend/src/app/",
		"frontend/src/entrypoints/",
	];
	const violations = [];

	for (const filePath of productionFiles) {
		const relPath = toPosixRepoPath(filePath);
		if (!relPath.startsWith("frontend/src/features/")) continue;
		const source = readFileSync(filePath, "utf8");
		for (const { resolved, specifier } of extractRelativeImportTargets(
			relPath,
			source,
		)) {
			if (forbiddenPrefixes.some((prefix) => resolved.startsWith(prefix))) {
				violations.push(`${relPath} imports "${specifier}" -> ${resolved}`);
			}
		}
	}

	assert.deepEqual(
		violations,
		[],
		`Layering violations in features/:\n${violations.join("\n")}`,
	);
});

test("features/ contains no wildcard barrel re-exports (export * from)", () => {
	const violations = [];

	for (const filePath of productionFiles) {
		const relPath = toPosixRepoPath(filePath);
		if (!relPath.startsWith("frontend/src/features/")) continue;
		const code = stripCommentsOnly(readFileSync(filePath, "utf8"));
		if (/\bexport\s+\*\s+from\b/u.test(code)) {
			violations.push(relPath);
		}
	}

	assert.deepEqual(
		violations,
		[],
		`Wildcard barrel re-exports in features/:\n${violations.join("\n")}`,
	);
});

test("app/editor/ and app/settings/ remain mutually isolated React roots", () => {
	const violations = [];

	for (const filePath of productionFiles) {
		const relPath = toPosixRepoPath(filePath);
		const isEditor = relPath.startsWith("frontend/src/app/editor/");
		const isSettings = relPath.startsWith("frontend/src/app/settings/");
		if (!isEditor && !isSettings) continue;

		const forbiddenPrefix = isEditor
			? "frontend/src/app/settings/"
			: "frontend/src/app/editor/";
		const source = readFileSync(filePath, "utf8");
		for (const { resolved, specifier } of extractRelativeImportTargets(
			relPath,
			source,
		)) {
			if (resolved.startsWith(forbiddenPrefix)) {
				violations.push(`${relPath} imports "${specifier}" -> ${resolved}`);
			}
		}
	}

	assert.deepEqual(
		violations,
		[],
		`Cross-root imports between app/editor/ and app/settings/:\n${violations.join("\n")}`,
	);
});

test("domain/ stays pure with no React, WordPress, DOM, Storage, or network dependencies", () => {
	const violations = [];
	const forbiddenGlobals =
		/\b(?:window|document|localStorage|sessionStorage|navigator|fetch)\b/gu;

	for (const filePath of productionFiles) {
		const relPath = toPosixRepoPath(filePath);
		if (!relPath.startsWith("frontend/src/domain/")) continue;
		const source = readFileSync(filePath, "utf8");
		for (const { specifier } of extractAllImportSpecifiers(source)) {
			if (
				specifier === "react" ||
				specifier.startsWith("react/") ||
				specifier === "react-dom" ||
				specifier.startsWith("react-dom/") ||
				specifier.startsWith("@wordpress/")
			) {
				violations.push(`${relPath} imports "${specifier}"`);
			}
		}
		const stripped = stripCommentsAndStrings(source);
		const globalMatches = [...new Set(stripped.match(forbiddenGlobals) ?? [])];
		if (globalMatches.length > 0) {
			violations.push(
				`${relPath} references forbidden browser/network globals: ${globalMatches.join(", ")}`,
			);
		}
	}

	assert.deepEqual(
		violations,
		[],
		`Purity violations in domain/:\n${violations.join("\n")}`,
	);
});

test("integrations/ never imports from features/, app/, or entrypoints/ (beyond ratcheted type-only port edges)", () => {
	const forbiddenPrefixes = [
		"frontend/src/features/",
		"frontend/src/app/",
		"frontend/src/entrypoints/",
	];
	const violations = [];
	const observedLegacyEdges = new Set();

	for (const filePath of productionFiles) {
		const relPath = toPosixRepoPath(filePath);
		if (!relPath.startsWith("frontend/src/integrations/")) continue;
		const source = readFileSync(filePath, "utf8");

		for (const { resolved, specifier } of extractRelativeRuntimeImportTargets(
			relPath,
			source,
		)) {
			if (forbiddenPrefixes.some((prefix) => resolved.startsWith(prefix))) {
				violations.push(
					`${relPath} has runtime import "${specifier}" -> ${resolved}`,
				);
			}
		}

		for (const { resolved, specifier } of extractRelativeImportTargets(
			relPath,
			source,
		)) {
			if (!forbiddenPrefixes.some((prefix) => resolved.startsWith(prefix))) {
				continue;
			}
			const edge = `${relPath} -> ${resolved}`;
			if (LEGACY_INTEGRATIONS_FEATURE_TYPE_IMPORTS.has(edge)) {
				observedLegacyEdges.add(edge);
				continue;
			}
			violations.push(`${relPath} imports "${specifier}" -> ${resolved}`);
		}
	}

	assert.deepEqual(
		violations,
		[],
		`Layering violations in integrations/:\n${violations.join("\n")}`,
	);
	assert.deepEqual(
		[...LEGACY_INTEGRATIONS_FEATURE_TYPE_IMPORTS].filter(
			(edge) => !observedLegacyEdges.has(edge),
		),
		[],
		"Stale entries remain in LEGACY_INTEGRATIONS_FEATURE_TYPE_IMPORTS; prune cleared edges.",
	);
});

test("app/editor/ does not add direct imports from integrations/ beyond the ratcheted legacy edge", () => {
	const violations = [];
	const observedLegacyEdges = new Set();

	for (const filePath of productionFiles) {
		const relPath = toPosixRepoPath(filePath);
		if (!relPath.startsWith("frontend/src/app/editor/")) continue;
		const source = readFileSync(filePath, "utf8");
		for (const { resolved, specifier } of extractRelativeImportTargets(
			relPath,
			source,
		)) {
			if (!resolved.startsWith("frontend/src/integrations/")) continue;
			const edge = `${relPath} -> ${resolved}`;
			if (LEGACY_APP_EDITOR_INTEGRATION_IMPORTS.has(edge)) {
				observedLegacyEdges.add(edge);
				continue;
			}
			violations.push(`${relPath} imports "${specifier}" -> ${resolved}`);
		}
	}

	assert.deepEqual(
		violations,
		[],
		`Forbidden app/editor/ -> integrations/ imports:\n${violations.join("\n")}`,
	);
	assert.deepEqual(
		[...LEGACY_APP_EDITOR_INTEGRATION_IMPORTS].filter(
			(edge) => !observedLegacyEdges.has(edge),
		),
		[],
		"Stale entries remain in LEGACY_APP_EDITOR_INTEGRATION_IMPORTS; prune cleared edges.",
	);
});

test("production frontend modules never import runtime values from react or react-dom", () => {
	const violations = [];

	for (const filePath of productionFiles) {
		const relPath = toPosixRepoPath(filePath);
		const source = readFileSync(filePath, "utf8");
		for (const { isTypeOnly, raw, specifier } of extractAllImportSpecifiers(
			source,
		)) {
			if (
				specifier !== "react" &&
				specifier !== "react-dom" &&
				!specifier.startsWith("react/") &&
				!specifier.startsWith("react-dom/")
			) {
				continue;
			}
			if (!isTypeOnly) {
				violations.push(`${relPath}: ${raw}`);
			}
		}
	}

	assert.deepEqual(
		violations,
		[],
		`Runtime value imports from react/react-dom (use @wordpress/element for runtime values and import type for types):\n${violations.join("\n")}`,
	);
});

test("production frontend modules never import @wordpress/i18n outside frontend/src/integrations/wordpress/i18n/", () => {
	const violations = [];
	const allowedPrefix = "frontend/src/integrations/wordpress/i18n/";

	for (const filePath of productionFiles) {
		const relPath = toPosixRepoPath(filePath);
		if (relPath.startsWith(allowedPrefix)) continue;
		const source = readFileSync(filePath, "utf8");
		for (const { raw, specifier } of extractAllImportSpecifiers(source)) {
			if (
				specifier === "@wordpress/i18n" ||
				specifier.startsWith("@wordpress/i18n/")
			) {
				violations.push(`${relPath}: ${raw}`);
			}
		}
	}

	assert.deepEqual(
		violations,
		[],
		`Direct @wordpress/i18n imports outside ${allowedPrefix} (consume strings from PHP bootstrap contracts):\n${violations.join("\n")}`,
	);
});

test("production frontend modules never reference theme CSS assets, legacy globals, debug logging, or test fixtures", () => {
	const violations = [];

	for (const filePath of productionFiles) {
		const relPath = toPosixRepoPath(filePath);
		const source = readFileSync(filePath, "utf8");
		const noComments = stripCommentsOnly(source);
		const noStrings = stripCommentsAndStrings(source);

		if (/assets\/themes\//u.test(noComments)) {
			violations.push(`${relPath}: references assets/themes/**`);
		}
		if (/\bjQuery\b/u.test(noComments)) {
			violations.push(`${relPath}: references legacy jQuery`);
		}
		if (/assets\/js\/admin\/bootstrap\.js|\bbootstrap\.js\b/u.test(noComments)) {
			violations.push(`${relPath}: references retired bootstrap.js`);
		}
		if (/\bcodeMacStyle\b|_easymde_code_mac_style/u.test(noComments)) {
			violations.push(
				`${relPath}: references inactive historical codeMacStyle / _easymde_code_mac_style`,
			);
		}
		if (/\bconsole\.(?:log|debug)\s*\(/u.test(noStrings)) {
			violations.push(`${relPath}: calls console.log() or console.debug()`);
		}
		if (/[-.]test-(?:harness|fixtures?)\b/u.test(noComments)) {
			violations.push(`${relPath}: imports test-only harness or fixtures`);
		}
		if (/\bdangerouslySetInnerHTML\b/u.test(noStrings)) {
			violations.push(`${relPath}: uses dangerouslySetInnerHTML`);
		}
	}

	assert.deepEqual(
		violations,
		[],
		`Forbidden frontend production references:\n${violations.join("\n")}`,
	);
});

test("features/, domain/, and contracts/ never access WordPress globals directly", () => {
	const violations = [];
	const wpGlobalPattern = /\b(?:window\.wp\b|wp\.(?:media|apiFetch|hooks)\b)/gu;

	for (const filePath of productionFiles) {
		const relPath = toPosixRepoPath(filePath);
		if (
			!relPath.startsWith("frontend/src/features/") &&
			!relPath.startsWith("frontend/src/domain/") &&
			!relPath.startsWith("frontend/src/contracts/")
		) {
			continue;
		}
		const stripped = stripCommentsAndStrings(readFileSync(filePath, "utf8"));
		const matches = [...new Set(stripped.match(wpGlobalPattern) ?? [])];
		if (matches.length > 0) {
			violations.push(`${relPath}: ${matches.join(", ")}`);
		}
	}

	assert.deepEqual(
		violations,
		[],
		`Direct WordPress global access outside adapters/entrypoints:\n${violations.join("\n")}`,
	);
});

test("HTML sink writes (.innerHTML, .outerHTML, .insertAdjacentHTML) stay within the audited allowlist", () => {
	const violations = [];
	const observedInnerHtmlFiles = new Set();

	for (const filePath of productionFiles) {
		const relPath = toPosixRepoPath(filePath);
		const stripped = stripCommentsAndStrings(readFileSync(filePath, "utf8"));

		if (/\.outerHTML\s*=(?!=)/u.test(stripped)) {
			violations.push(`${relPath}: writes .outerHTML`);
		}
		if (/\.insertAdjacentHTML\s*\(/u.test(stripped)) {
			violations.push(`${relPath}: calls .insertAdjacentHTML()`);
		}
		if (/\.innerHTML\s*=(?!=)/u.test(stripped)) {
			if (ALLOWED_INNER_HTML_WRITE_FILES.has(relPath)) {
				observedInnerHtmlFiles.add(relPath);
			} else {
				violations.push(`${relPath}: unallowlisted .innerHTML write`);
			}
		}
	}

	assert.deepEqual(
		violations,
		[],
		`HTML sink allowlist violations:\n${violations.join("\n")}`,
	);
	assert.deepEqual(
		[...ALLOWED_INNER_HTML_WRITE_FILES].filter(
			(file) => !observedInnerHtmlFiles.has(file),
		),
		[],
		"Stale entries remain in ALLOWED_INNER_HTML_WRITE_FILES; prune removed HTML write sites.",
	);
});

test("navigator.clipboard and document.execCommand stay within adapters, entrypoints, and allowlisted Settings transfer", () => {
	const violations = [];

	for (const filePath of productionFiles) {
		const relPath = toPosixRepoPath(filePath);
		const stripped = stripCommentsAndStrings(readFileSync(filePath, "utf8"));
		const usesClipboard =
			/\bnavigator\.clipboard\b/u.test(stripped) ||
			/\bexecCommand\s*\(/u.test(stripped);
		if (!usesClipboard) continue;

		const allowed =
			relPath.startsWith("frontend/src/integrations/") ||
			relPath.startsWith("frontend/src/entrypoints/") ||
			ALLOWED_CLIPBOARD_NON_ADAPTER_FILES.has(relPath);
		if (!allowed) {
			violations.push(`${relPath}: direct clipboard/execCommand access`);
		}
	}

	assert.deepEqual(
		violations,
		[],
		`Direct clipboard access outside adapters/entrypoints:\n${violations.join("\n")}`,
	);
});

test("EasyMDE*Bootstrap and EasyMDEFrontendConfig window globals stay within entrypoints and allowlisted runtime", () => {
	const violations = [];
	const bootstrapGlobalPattern =
		/\b(?:EasyMDE[A-Za-z]*Bootstrap|EasyMDEFrontendConfig)\b/u;

	for (const filePath of productionFiles) {
		const relPath = toPosixRepoPath(filePath);
		const stripped = stripCommentsOnly(readFileSync(filePath, "utf8"));
		if (!bootstrapGlobalPattern.test(stripped)) continue;

		const allowed =
			relPath.startsWith("frontend/src/entrypoints/") ||
			ALLOWED_BOOTSTRAP_GLOBAL_NON_ENTRYPOINT_FILES.has(relPath);
		if (!allowed) {
			violations.push(`${relPath}: reads bootstrap/config window global`);
		}
	}

	assert.deepEqual(
		violations,
		[],
		`Window bootstrap/config global access outside entrypoints:\n${violations.join("\n")}`,
	);
});

test("production frontend code respects WordPress locale authority (no navigator.language(s) or locale-less Intl)", () => {
	const violations = [];

	for (const filePath of productionFiles) {
		const relPath = toPosixRepoPath(filePath);
		const source = readFileSync(filePath, "utf8");
		const noStrings = stripCommentsAndStrings(source);
		const noComments = stripCommentsOnly(source);

		if (/\bnavigator\.languages?\b/u.test(noStrings)) {
			violations.push(`${relPath}: reads navigator.language(s)`);
		}
		for (const call of findLocaleLessIntlCalls(noComments)) {
			violations.push(`${relPath}: locale-less ${call}`);
		}
	}

	assert.deepEqual(
		violations,
		[],
		`Browser-locale authority violations:\n${violations.join("\n")}`,
	);
});

test("guardrail parsers catch runtime react imports and locale-less Intl calls without false positives", () => {
	const runtimeImports = extractAllImportSpecifiers(`
		import type { ReactNode } from "react";
		import { type CSSProperties, type FC } from "react";
		import React from "react";
		import { useState, type ReactNode as Node } from "react";
		import { createPortal } from "react-dom";
		const lazy = await import("react");
		const cjs = require("react-dom");
	`);
	assert.deepEqual(
		runtimeImports
			.filter((entry) => !entry.isTypeOnly)
			.map((entry) => entry.specifier),
		["react", "react", "react-dom", "react", "react-dom"],
	);

	const wpI18nImports = extractAllImportSpecifiers(`
		import { __ } from "@wordpress/i18n";
		import type { I18n } from "@wordpress/i18n";
		const dyn = await import("@wordpress/i18n");
		const sub = require("@wordpress/i18n/build-types");
	`);
	assert.deepEqual(
		wpI18nImports.map((entry) => entry.specifier),
		[
			"@wordpress/i18n",
			"@wordpress/i18n",
			"@wordpress/i18n",
			"@wordpress/i18n/build-types",
		],
	);

	const badIntl = findLocaleLessIntlCalls(`
		new Intl.NumberFormat();
		new Intl.DateTimeFormat(undefined, { dateStyle: "short" });
		new Intl.Collator([]);
		new Intl.PluralRules("");
		new Intl.NumberFormat(resolveLocalDraftLocale(locale));
		new Intl.DateTimeFormat("zh-CN", { dateStyle: "short" });
	`);
	assert.deepEqual(badIntl, [
		"new Intl.NumberFormat()",
		"new Intl.DateTimeFormat(undefined)",
		"new Intl.Collator([])",
		'new Intl.PluralRules("")',
	]);
});

test("repository maintains one root package.json and lockfile with no nested npm projects", () => {
	const ignoredDirs = new Set([
		".cache",
		".git",
		"dist",
		"node_modules",
		"vendor",
	]);
	const forbiddenNames = new Set([
		"package.json",
		"package-lock.json",
		"yarn.lock",
		"pnpm-lock.yaml",
	]);
	const violations = [];

	function walkRepo(dir) {
		for (const entry of readdirSync(dir, { withFileTypes: true })) {
			if (entry.isDirectory()) {
				if (ignoredDirs.has(entry.name)) continue;
				walkRepo(path.join(dir, entry.name));
				continue;
			}
			if (!entry.isFile() || !forbiddenNames.has(entry.name)) continue;
			const relPath = toPosixRepoPath(path.join(dir, entry.name));
			if (relPath !== "package.json" && relPath !== "package-lock.json") {
				violations.push(relPath);
			}
		}
	}

	walkRepo(repoRoot);

	assert.deepEqual(
		violations,
		[],
		`Unexpected nested package/lock files outside repo root:\n${violations.join("\n")}`,
	);
});

test("features/editor-context-menu/ never imports from features/immersive-editor/ui/", () => {
	const violations = [];

	for (const filePath of productionFiles) {
		const relPath = toPosixRepoPath(filePath);
		if (!relPath.startsWith("frontend/src/features/editor-context-menu/")) {
			continue;
		}
		const source = readFileSync(filePath, "utf8");
		for (const { resolved, specifier } of extractRelativeImportTargets(
			relPath,
			source,
		)) {
			if (!resolved.startsWith("frontend/src/features/immersive-editor/ui/")) {
				continue;
			}
			const edge = `${relPath} -> ${resolved}`;
			if (LEGACY_EDITOR_CONTEXT_MENU_IMMERSIVE_UI_IMPORTS.has(edge)) {
				continue;
			}
			violations.push(`${relPath} imports "${specifier}" -> ${resolved}`);
		}
	}

	assert.deepEqual(
		violations,
		[],
		`Forbidden cross-feature UI imports from editor-context-menu/ into immersive-editor/ui/:\n${violations.join("\n")}`,
	);
});

test("production frontend files respect the 1,500-line hard ceiling (1,200-line warning) and monotonic legacy ratchet", (t) => {
	const violations = [];
	const warnings = [];

	for (const filePath of productionFiles) {
		const relPath = toPosixRepoPath(filePath);
		const lineCount = countLines(readFileSync(filePath, "utf8"));
		// biome-ignore lint/suspicious/noPrototypeBuiltins: Keep ES2020 compatibility across all touched files.
		const ceiling = Object.prototype.hasOwnProperty.call(
			LEGACY_LARGE_FILE_LINE_CEILINGS,
			relPath,
		)
			? LEGACY_LARGE_FILE_LINE_CEILINGS[relPath]
			: MAX_PRODUCTION_FILE_LINES;

		if (lineCount > ceiling) {
			violations.push(
				`${relPath}: ${lineCount} lines exceeds hard ceiling of ${ceiling} lines`,
			);
		} else if (lineCount > WARN_PRODUCTION_FILE_LINES) {
			warnings.push(
				`${relPath}: ${lineCount} lines exceeds the ${WARN_PRODUCTION_FILE_LINES}-line warning threshold (hard ceiling: ${ceiling}). Agent action: review responsibilities, notify the user, and refactor or plan a focused modular split before reaching ${ceiling} lines.`,
			);
		}
	}

	for (const warning of warnings) {
		t.diagnostic(`[guardrail-warn] ${warning}`);
	}

	assert.deepEqual(
		violations,
		[],
		`Frontend production file-size ratchet violations:\n${violations.join("\n")}`,
	);
});

test("no new .tsx file over 400 lines is a zero-JSX controller", () => {
	const violations = [];

	for (const filePath of productionFiles) {
		if (!filePath.endsWith(".tsx")) continue;
		const relPath = toPosixRepoPath(filePath);
		if (LEGACY_ZERO_JSX_LARGE_TSX_ALLOWLIST.has(relPath)) continue;

		const source = readFileSync(filePath, "utf8");
		const lineCount = countLines(source);
		if (lineCount <= MAX_ZERO_JSX_TSX_LINES) continue;

		if (!hasJsxOrCreateElement(source)) {
			violations.push(
				`${relPath}: ${lineCount} lines in a .tsx file without JSX or createElement()`,
			);
		}
	}

	assert.deepEqual(
		violations,
		[],
		`Zero-JSX large .tsx controller violations:\n${violations.join("\n")}`,
	);
});

test("production frontend modules contain zero runtime circular dependencies", () => {
	const knownKeys = new Set(
		productionFiles.map((filePath) =>
			toPosixRepoPath(filePath).replace(/\.(ts|tsx)$/u, ""),
		),
	);
	const adjacency = new Map();

	for (const filePath of productionFiles) {
		const relPath = toPosixRepoPath(filePath);
		const key = relPath.replace(/\.(ts|tsx)$/u, "");
		const source = readFileSync(filePath, "utf8");
		const edges = [];
		for (const { resolved } of extractRelativeRuntimeImportTargets(
			relPath,
			source,
		)) {
			let target = resolved.replace(/\.(ts|tsx)$/u, "");
			if (!knownKeys.has(target) && knownKeys.has(`${target}/index`)) {
				target = `${target}/index`;
			}
			if (knownKeys.has(target)) {
				edges.push(target);
			}
		}
		adjacency.set(key, [...new Set(edges)]);
	}

	const visited = new Set();
	const active = new Set();
	const cycles = [];

	function visit(node, trail) {
		visited.add(node);
		active.add(node);
		for (const next of adjacency.get(node) ?? []) {
			if (active.has(next)) {
				cycles.push([...trail.slice(trail.indexOf(next)), next].join(" -> "));
			} else if (!visited.has(next)) {
				visit(next, [...trail, next]);
			}
		}
		active.delete(node);
	}

	for (const key of adjacency.keys()) {
		if (!visited.has(key)) {
			visit(key, [key]);
		}
	}

	assert.deepEqual(
		cycles,
		[],
		`Runtime circular import cycles detected:\n${cycles.join("\n")}`,
	);
});
