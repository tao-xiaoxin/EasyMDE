import assert from "node:assert/strict";
import { readdirSync, readFileSync } from "node:fs";
import path from "node:path";
import test from "node:test";
import { fileURLToPath } from "node:url";

const repoRoot = path.dirname(
	path.dirname(path.dirname(fileURLToPath(import.meta.url))),
);
const phpSrcRoot = path.join(repoRoot, "src");
const phpIncludesRoot = path.join(repoRoot, "includes");
const phpTemplatesRoot = path.join(repoRoot, "templates");
const phpAdminTemplatesRoot = path.join(repoRoot, "templates", "admin");
const phpThemeRoot = path.join(repoRoot, "src", "Theme");

const WARN_PHP_PRODUCTION_FILE_LINES = 1200;
const MAX_PHP_PRODUCTION_FILE_LINES = 1500;
const MAX_PLUGIN_BOOTSTRAP_LINES = 220;

const ALLOWED_SAFE_REDIRECT_FILES = new Set([
	"src/Admin/SettingsPage.php",
	"src/Admin/PostModeController.php",
	"src/Admin/GitHubReleaseUpdater.php",
]);

const ALLOWED_MARKDOWN_META_READ_FILES = new Set([
	"src/Support/Migration.php",
	"src/Content/RevisionManager.php",
]);

const ALLOWED_SRC_SUBDIRECTORIES = new Set([
	"Admin",
	"Content",
	"Frontend",
	"ImageHosting",
	"Rest",
	"Support",
	"Theme",
]);

function toPosixRepoPath(absolutePath) {
	return path.relative(repoRoot, absolutePath).split(path.sep).join("/");
}

function walkPhpSourceFiles(dir) {
	const results = [];
	for (const entry of readdirSync(dir, { withFileTypes: true })) {
		const fullPath = path.join(dir, entry.name);
		if (entry.isDirectory()) {
			results.push(...walkPhpSourceFiles(fullPath));
			continue;
		}
		if (entry.name.endsWith(".php")) {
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

function skipPhpStringOrHeredoc(code, startIndex) {
	const length = code.length;
	const ch = code[startIndex];
	if (ch === "'" || ch === '"') {
		let index = startIndex + 1;
		while (index < length && code[index] !== ch) {
			if (code[index] === "\\") {
				index += 2;
			} else {
				index += 1;
			}
		}
		return index < length ? index + 1 : length;
	}

	if (code.slice(startIndex, startIndex + 3) === "<<<") {
		const headerMatch = code
			.slice(startIndex)
			.match(/^<<<[ \t]*(['"]?)([A-Za-z_][A-Za-z0-9_]*)\1[ \t]*\r?\n/);
		if (headerMatch) {
			const label = headerMatch[2];
			let index = startIndex + headerMatch[0].length;
			const closePattern = new RegExp(`^[ \\t]*${label}(?![A-Za-z0-9_])`);
			while (index < length) {
				const lineEnd = code.indexOf("\n", index);
				const nextLineStart = lineEnd === -1 ? length : lineEnd + 1;
				const line = code.slice(index, lineEnd === -1 ? length : lineEnd);
				const closeMatch = line.match(closePattern);
				if (closeMatch) {
					return index + closeMatch[0].length;
				}
				index = nextLineStart;
			}
			return length;
		}
	}

	return startIndex;
}

function stripPhpCommentsOnly(code) {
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
		if (ch === "#") {
			index += 1;
			while (index < length && code[index] !== "\n") index += 1;
			continue;
		}
		if (ch === "/" && next === "*") {
			index += 2;
			while (
				index < length &&
				!(code[index] === "*" && code[index + 1] === "/")
			) {
				if (code[index] === "\n") output += "\n";
				index += 1;
			}
			index += 2;
			continue;
		}
		if (
			ch === '"' ||
			ch === "'" ||
			(ch === "<" && code.slice(index, index + 3) === "<<<")
		) {
			const nextIndex = skipPhpStringOrHeredoc(code, index);
			if (nextIndex > index) {
				output += code.slice(index, nextIndex);
				index = nextIndex;
				continue;
			}
		}
		output += ch;
		index += 1;
	}
	return output;
}

function lineNumberAt(code, index) {
	let line = 1;
	for (let i = 0; i < index && i < code.length; i += 1) {
		if (code[i] === "\n") line += 1;
	}
	return line;
}

function findMatchingDelimiter(code, openIndex, openChar, closeChar) {
	let depth = 0;
	let index = openIndex;
	const length = code.length;
	while (index < length) {
		const ch = code[index];
		if (
			ch === "'" ||
			ch === '"' ||
			(ch === "<" && code.slice(index, index + 3) === "<<<")
		) {
			const nextIndex = skipPhpStringOrHeredoc(code, index);
			if (nextIndex > index) {
				index = nextIndex;
				continue;
			}
		}
		if (ch === openChar) {
			depth += 1;
		} else if (ch === closeChar) {
			depth -= 1;
			if (depth === 0) {
				return index;
			}
		}
		index += 1;
	}
	return -1;
}

function splitTopLevelPhpList(source) {
	const items = [];
	let currentStart = 0;
	let parenDepth = 0;
	let bracketDepth = 0;
	let braceDepth = 0;
	let index = 0;
	const length = source.length;

	while (index < length) {
		const ch = source[index];
		if (
			ch === "'" ||
			ch === '"' ||
			(ch === "<" && source.slice(index, index + 3) === "<<<")
		) {
			const nextIndex = skipPhpStringOrHeredoc(source, index);
			if (nextIndex > index) {
				index = nextIndex;
				continue;
			}
		}
		if (ch === "(") parenDepth += 1;
		else if (ch === ")") parenDepth -= 1;
		else if (ch === "[") bracketDepth += 1;
		else if (ch === "]") bracketDepth -= 1;
		else if (ch === "{") braceDepth += 1;
		else if (ch === "}") braceDepth -= 1;
		else if (
			ch === "," &&
			parenDepth === 0 &&
			bracketDepth === 0 &&
			braceDepth === 0
		) {
			items.push(source.slice(currentStart, index).trim());
			currentStart = index + 1;
		}
		index += 1;
	}

	const tail = source.slice(currentStart).trim();
	if (tail.length > 0) {
		items.push(tail);
	}
	return items;
}

function splitTopLevelPhpArrow(entry) {
	let parenDepth = 0;
	let bracketDepth = 0;
	let braceDepth = 0;
	let index = 0;
	const length = entry.length;

	while (index < length) {
		const ch = entry[index];
		if (
			ch === "'" ||
			ch === '"' ||
			(ch === "<" && entry.slice(index, index + 3) === "<<<")
		) {
			const nextIndex = skipPhpStringOrHeredoc(entry, index);
			if (nextIndex > index) {
				index = nextIndex;
				continue;
			}
		}
		if (ch === "(") parenDepth += 1;
		else if (ch === ")") parenDepth -= 1;
		else if (ch === "[") bracketDepth += 1;
		else if (ch === "]") bracketDepth -= 1;
		else if (ch === "{") braceDepth += 1;
		else if (ch === "}") braceDepth -= 1;
		else if (
			ch === "=" &&
			entry[index + 1] === ">" &&
			parenDepth === 0 &&
			bracketDepth === 0 &&
			braceDepth === 0
		) {
			return [entry.slice(0, index).trim(), entry.slice(index + 2).trim()];
		}
		index += 1;
	}

	return null;
}

function unwrapPhpArrayLiteral(expr) {
	const trimmed = expr.trim();
	if (trimmed.startsWith("[") && trimmed.endsWith("]")) {
		const closeIndex = findMatchingDelimiter(trimmed, 0, "[", "]");
		if (closeIndex === trimmed.length - 1) {
			return trimmed.slice(1, -1).trim();
		}
	}
	const arrayMatch = trimmed.match(/^array\s*\(/i);
	if (arrayMatch) {
		const openIndex = trimmed.indexOf("(");
		const closeIndex = findMatchingDelimiter(trimmed, openIndex, "(", ")");
		if (closeIndex === trimmed.length - 1) {
			return trimmed.slice(openIndex + 1, closeIndex).trim();
		}
	}
	return null;
}

function extractFunctionCalls(code, fnName) {
	const calls = [];
	const targetLower = fnName.toLowerCase();
	const targetLen = targetLower.length;
	const length = code.length;
	let index = 0;

	while (index < length) {
		const ch = code[index];
		if (
			ch === "'" ||
			ch === '"' ||
			(ch === "<" && code.slice(index, index + 3) === "<<<")
		) {
			const nextIndex = skipPhpStringOrHeredoc(code, index);
			if (nextIndex > index) {
				index = nextIndex;
				continue;
			}
		}

		if (
			code.slice(index, index + targetLen).toLowerCase() === targetLower &&
			!/[A-Za-z0-9_]/.test(code[index + targetLen] ?? "")
		) {
			let before = index - 1;
			if (before >= 0 && code[before] === "\\") {
				before -= 1;
			}
			const prevChar = before >= 0 ? code[before] : "";
			if (!/[A-Za-z0-9_$\\]/.test(prevChar)) {
				const prefixText = code.slice(0, before + 1).trimEnd();
				const isMethodOrDeclaration =
					prefixText.endsWith("->") ||
					prefixText.endsWith("::") ||
					/\b(?:function|new)\s*$/i.test(prefixText);

				if (!isMethodOrDeclaration) {
					let cursor = index + targetLen;
					while (cursor < length && /\s/.test(code[cursor])) {
						cursor += 1;
					}
					if (code[cursor] === "(") {
						const closeIndex = findMatchingDelimiter(code, cursor, "(", ")");
						if (closeIndex !== -1) {
							const rawArgs = code.slice(cursor + 1, closeIndex);
							calls.push({
								name: code.slice(index, index + targetLen),
								startIndex: index,
								openParenIndex: cursor,
								closeParenIndex: closeIndex,
								line: lineNumberAt(code, index),
								rawArgs,
								args: splitTopLevelPhpList(rawArgs),
							});
							index = cursor + 1;
							continue;
						}
					}
				}
			}
		}

		index += 1;
	}

	return calls;
}

function extractPhpFunctionBody(code, name) {
	const pattern = new RegExp(`\\bfunction\\s+${name}\\s*\\(`, "i");
	const match = pattern.exec(code);
	if (!match) {
		return null;
	}
	const openParen = code.indexOf("(", match.index);
	const closeParen = findMatchingDelimiter(code, openParen, "(", ")");
	if (closeParen === -1) {
		return null;
	}
	const openBrace = code.indexOf("{", closeParen);
	if (openBrace === -1) {
		return null;
	}
	const closeBrace = findMatchingDelimiter(code, openBrace, "{", "}");
	if (closeBrace === -1) {
		return null;
	}
	return code.slice(openBrace + 1, closeBrace);
}

function getPhpArrayEntryKey(entry) {
	const pair = splitTopLevelPhpArrow(entry);
	if (!pair) {
		return null;
	}
	const rawKey = pair[0];
	if (
		(rawKey.startsWith("'") && rawKey.endsWith("'")) ||
		(rawKey.startsWith('"') && rawKey.endsWith('"'))
	) {
		return rawKey.slice(1, -1);
	}
	return null;
}

function hasRestEndpointKey(entries) {
	return entries.some((entry) => {
		const key = getPhpArrayEntryKey(entry);
		return key === "callback" || key === "methods";
	});
}

function extractRestRouteEndpointConfigs(routeConfigInner) {
	const topLevelItems = splitTopLevelPhpList(routeConfigInner);
	const nestedArrays = topLevelItems
		.map((item) => {
			const pair = splitTopLevelPhpArrow(item);
			if (!pair) {
				return unwrapPhpArrayLiteral(item);
			}
			if (/^\d+$/.test(pair[0])) {
				return unwrapPhpArrayLiteral(pair[1]);
			}
			return null;
		})
		.filter((inner) => inner !== null)
		.map((inner) => splitTopLevelPhpList(inner));
	const hasNestedEndpoint = nestedArrays.some((entries) =>
		hasRestEndpointKey(entries),
	);
	const isSingleEndpoint =
		!hasNestedEndpoint &&
		(hasRestEndpointKey(topLevelItems) ||
			topLevelItems.some((item) => splitTopLevelPhpArrow(item) !== null));

	return isSingleEndpoint ? [topLevelItems] : nestedArrays;
}

function collectRestRouteViolations(source, relPath) {
	const code = stripPhpCommentsOnly(source);
	const calls = extractFunctionCalls(code, "register_rest_route");
	const violations = [];

	for (const call of calls) {
		if (!/^src\/Rest\/[^/]+\.php$/.test(relPath)) {
			violations.push(
				`${relPath}:${call.line}: register_rest_route() must live inside src/Rest/*.php`,
			);
		}

		if (call.args.length < 3) {
			violations.push(
				`${relPath}:${call.line}: register_rest_route() must supply namespace, route, and config array`,
			);
			continue;
		}

		const namespaceArg = call.args[0].trim();
		if (
			namespaceArg !== "'easymde/v1'" &&
			namespaceArg !== '"easymde/v1"'
		) {
			violations.push(
				`${relPath}:${call.line}: register_rest_route() must use literal namespace 'easymde/v1' (found ${namespaceArg})`,
			);
		}

		const routeConfigInner = unwrapPhpArrayLiteral(call.args[2]);
		if (routeConfigInner === null) {
			violations.push(
				`${relPath}:${call.line}: register_rest_route() route configuration must be an inline array literal`,
			);
			continue;
		}

		const endpointConfigs = extractRestRouteEndpointConfigs(routeConfigInner);
		if (endpointConfigs.length === 0) {
			violations.push(
				`${relPath}:${call.line}: register_rest_route() declares no inspectable endpoint configuration`,
			);
			continue;
		}

		for (const entries of endpointConfigs) {
			let permissionCallbackExpr = null;
			for (const entry of entries) {
				const pair = splitTopLevelPhpArrow(entry);
				if (!pair) continue;
				const [rawKey, rawValue] = pair;
				if (
					rawKey === "'permission_callback'" ||
					rawKey === '"permission_callback"'
				) {
					permissionCallbackExpr = rawValue;
					break;
				}
			}

			if (permissionCallbackExpr === null) {
				violations.push(
					`${relPath}:${call.line}: register_rest_route() endpoint is missing permission_callback`,
				);
			} else if (
				isPermissiveRestPermissionCallback(permissionCallbackExpr)
			) {
				violations.push(
					`${relPath}:${call.line}: register_rest_route() uses permissive permission_callback (${permissionCallbackExpr})`,
				);
			}
		}
	}

	return {
		totalRoutes: calls.length,
		violations,
	};
}

function isPermissiveRestPermissionCallback(expr) {
	const trimmed = expr.trim();
	if (trimmed.length === 0) {
		return true;
	}
	if (/^['"]\\?__return_true['"]$/i.test(trimmed)) {
		return true;
	}
	if (/^\\?__return_true$/i.test(trimmed)) {
		return true;
	}
	if (/^true$/i.test(trimmed)) {
		return true;
	}
	if (
		/^(?:static\s+)?fn\s*\([^)]*\)(?:\s*:\s*[^\s=]+)?\s*=>\s*\(?\s*true\s*\)?\b/i.test(
			trimmed,
		)
	) {
		return true;
	}
	if (
		/^(?:static\s+)?function\s*\([^)]*\)(?:\s*use\s*\([^)]*\))?(?:\s*:\s*[^\s{]+)?\s*\{\s*(?:unset\s*\([^;]*\)\s*;\s*)*return\s+\(?\s*true\s*\)?\s*;\s*\}$/i.test(
			trimmed,
		)
	) {
		return true;
	}
	return false;
}

const phpProductionFiles = walkPhpSourceFiles(phpSrcRoot);
const phpAdminTemplateFiles = walkPhpSourceFiles(phpAdminTemplatesRoot);
const phpThemeFiles = walkPhpSourceFiles(phpThemeRoot);
const phpAllProductionFiles = [
	path.join(repoRoot, "easymde.php"),
	path.join(repoRoot, "uninstall.php"),
	...walkPhpSourceFiles(phpIncludesRoot),
	...phpProductionFiles,
	...walkPhpSourceFiles(phpTemplatesRoot),
].sort();

test("all PHP production files under src/ respect the strict 1,500-line hard ceiling (1,200-line warning) with zero legacy exemptions", (t) => {
	assert.ok(
		phpProductionFiles.length > 0,
		"Expected PHP production files under src/",
	);

	const violations = [];
	const warnings = [];

	for (const filePath of phpProductionFiles) {
		const relPath = toPosixRepoPath(filePath);
		const lineCount = countLines(readFileSync(filePath, "utf8"));
		if (lineCount > MAX_PHP_PRODUCTION_FILE_LINES) {
			violations.push(
				`${relPath}: ${lineCount} lines exceeds strict hard ceiling of ${MAX_PHP_PRODUCTION_FILE_LINES} lines`,
			);
		} else if (lineCount > WARN_PHP_PRODUCTION_FILE_LINES) {
			warnings.push(
				`${relPath}: ${lineCount} lines exceeds the ${WARN_PHP_PRODUCTION_FILE_LINES}-line warning threshold (hard ceiling: ${MAX_PHP_PRODUCTION_FILE_LINES}). Agent action: review responsibilities, notify the user, and refactor or plan a focused modular split before reaching ${MAX_PHP_PRODUCTION_FILE_LINES} lines.`,
			);
		}
	}

	for (const warning of warnings) {
		t.diagnostic(`[guardrail-warn] ${warning}`);
	}

	assert.deepEqual(
		violations,
		[],
		`PHP production file-size ceiling violations:\n${violations.join("\n")}`,
	);
});

test("all PHP production files under src/ follow PSR-4 namespace, PascalCase filename, and ABSPATH guard invariants", () => {
	const violations = [];

	for (const filePath of phpProductionFiles) {
		const relPath = toPosixRepoPath(filePath);
		const relFromSrc = path.posix.relative("src", relPath);
		const dir = path.posix.dirname(relFromSrc);
		const baseName = path.posix.basename(relPath, ".php");
		const source = readFileSync(filePath, "utf8");
		const code = stripPhpCommentsOnly(source);

		if (dir === ".") {
			if (baseName !== "Plugin") {
				violations.push(
					`${relPath}: root src/ PHP file must be Plugin.php (found ${baseName}.php)`,
				);
			}
		} else {
			const topLevelDir = dir.split("/")[0];
			if (!ALLOWED_SRC_SUBDIRECTORIES.has(topLevelDir)) {
				violations.push(
					`${relPath}: unexpected src/ subdirectory "${topLevelDir}"`,
				);
			}
		}

		if (!/^[A-Z][A-Za-z0-9]*$/.test(baseName)) {
			violations.push(
				`${relPath}: filename "${baseName}.php" must be PascalCase`,
			);
		}

		const expectedNamespace =
			dir === "." ? "EasyMDE" : `EasyMDE\\${dir.split("/").join("\\")}`;
		const namespaceMatch = code.match(
			/^\s*namespace\s+([A-Za-z_][A-Za-z0-9_\\]*)\s*;/m,
		);
		if (!namespaceMatch) {
			violations.push(
				`${relPath}: missing namespace declaration (expected ${expectedNamespace})`,
			);
		} else if (namespaceMatch[1] !== expectedNamespace) {
			violations.push(
				`${relPath}: namespace "${namespaceMatch[1]}" does not match expected "${expectedNamespace}"`,
			);
		}

		const typeMatch = code.match(
			/(?:^|\s)(?:(?:final|abstract)\s+)*(?:class|interface|trait)\s+([A-Za-z_][A-Za-z0-9_]*)\b/m,
		);
		if (!typeMatch) {
			violations.push(
				`${relPath}: missing class, interface, or trait declaration matching "${baseName}"`,
			);
		} else if (typeMatch[1] !== baseName) {
			violations.push(
				`${relPath}: declared type "${typeMatch[1]}" does not match filename "${baseName}.php"`,
			);
		}

		if (
			!/if\s*\(\s*!\s*defined\(\s*['"]ABSPATH['"]\s*\)\s*\)\s*\{\s*(?:exit|die)\s*(?:\(\s*\))?\s*;\s*\}/s.test(
				code,
			)
		) {
			violations.push(
				`${relPath}: missing ABSPATH direct-access guard`,
			);
		}
	}

	assert.deepEqual(
		violations,
		[],
		`PHP namespace, naming, and ABSPATH guard violations:\n${violations.join("\n")}`,
	);
});

test("src/Support/ and src/Frontend/ never reference EasyMDE\\Admin\\ or EasyMDE\\Rest\\", () => {
	const protectedPrefixes = ["src/Support/", "src/Frontend/"];
	const forbiddenReferencePattern = /\\?EasyMDE\\(Admin|Rest)(?:\\|\b)/g;
	const violations = [];

	for (const filePath of phpProductionFiles) {
		const relPath = toPosixRepoPath(filePath);
		if (!protectedPrefixes.some((prefix) => relPath.startsWith(prefix))) {
			continue;
		}
		const source = readFileSync(filePath, "utf8");
		const code = stripPhpCommentsOnly(source);
		for (const match of code.matchAll(forbiddenReferencePattern)) {
			violations.push(
				`${relPath}: forbidden reference to "${match[0]}"`,
			);
		}
	}

	assert.deepEqual(
		violations,
		[],
		`PHP architectural boundary violations:\n${violations.join("\n")}`,
	);
});

test("REST route registrations live exclusively under src/Rest/, use namespace 'easymde/v1', and declare a non-permissive permission_callback", () => {
	const violations = [];
	let totalRoutes = 0;

	for (const filePath of phpAllProductionFiles) {
		const relPath = toPosixRepoPath(filePath);
		const result = collectRestRouteViolations(
			readFileSync(filePath, "utf8"),
			relPath,
		);
		totalRoutes += result.totalRoutes;
		violations.push(...result.violations);
	}

	assert.ok(
		totalRoutes > 0,
		"Expected at least one register_rest_route() call under src/Rest/",
	);
	assert.deepEqual(
		violations,
		[],
		`PHP REST security boundary violations:\n${violations.join("\n")}`,
	);
});

test("templates/admin/*.php stay presentation-only with no DB, persistence, REST, HTTP, or raw superglobal access", () => {
	assert.ok(
		phpAdminTemplateFiles.length > 0,
		"Expected PHP admin templates under templates/admin/",
	);

	const forbiddenPatterns = [
		{ label: "$wpdb", pattern: /\B\$wpdb\b/g },
		{
			label: "post/meta/option/post mutation API",
			pattern:
				/\b(?:update_post_meta|add_post_meta|delete_post_meta|update_metadata|add_metadata|delete_metadata|update_option|add_option|delete_option|wp_insert_post|wp_update_post|wp_delete_post|register_rest_route)\s*\(/gi,
		},
		{
			label: "wp_remote_* HTTP call",
			pattern: /\bwp_remote_[a-z0-9_]+\s*\(/gi,
		},
		{
			label: "raw request superglobal",
			pattern: /\B\$_(?:POST|GET|REQUEST)\b/g,
		},
	];

	const violations = [];
	for (const filePath of phpAdminTemplateFiles) {
		const relPath = toPosixRepoPath(filePath);
		const code = stripPhpCommentsOnly(readFileSync(filePath, "utf8"));
		for (const { label, pattern } of forbiddenPatterns) {
			for (const match of code.matchAll(pattern)) {
				violations.push(
					`${relPath}:${lineNumberAt(code, match.index)}: forbidden ${label} "${match[0]}" in admin template`,
				);
			}
		}
	}

	assert.deepEqual(
		violations,
		[],
		`PHP admin template purity violations:\n${violations.join("\n")}`,
	);
});

test("src/Plugin.php stays a concise wiring-only bootstrap (<= 220 lines) with no direct DB, meta, option, or remote HTTP calls", () => {
	const pluginPath = path.join(phpSrcRoot, "Plugin.php");
	const source = readFileSync(pluginPath, "utf8");
	const lineCount = countLines(source);
	const code = stripPhpCommentsOnly(source);
	const violations = [];

	if (lineCount > MAX_PLUGIN_BOOTSTRAP_LINES) {
		violations.push(
			`src/Plugin.php: ${lineCount} lines exceeds wiring-only ceiling of ${MAX_PLUGIN_BOOTSTRAP_LINES} lines`,
		);
	}

	const forbiddenPatterns = [
		{ label: "$wpdb", pattern: /\B\$wpdb\b/g },
		{
			label: "direct meta/option API",
			pattern:
				/\b(?:get_post_meta|update_post_meta|add_post_meta|delete_post_meta|get_option|update_option|add_option|delete_option)\s*\(/gi,
		},
		{
			label: "wp_remote_* HTTP call",
			pattern: /\bwp_remote_[a-z0-9_]+\s*\(/gi,
		},
	];

	for (const { label, pattern } of forbiddenPatterns) {
		for (const match of code.matchAll(pattern)) {
			violations.push(
				`src/Plugin.php:${lineNumberAt(code, match.index)}: forbidden ${label} "${match[0]}" in Plugin.php`,
			);
		}
	}

	assert.deepEqual(
		violations,
		[],
		`src/Plugin.php wiring-only guardrail violations:\n${violations.join("\n")}`,
	);
});

test("src/Theme/*.php never scan theme directories dynamically at runtime", () => {
	assert.ok(
		phpThemeFiles.length > 0,
		"Expected PHP theme files under src/Theme/",
	);

	const forbiddenScanPattern =
		/\b(?:scandir|glob|readdir|opendir)\s*\(|\b(?:DirectoryIterator|FilesystemIterator|RecursiveDirectoryIterator)\b/gi;
	const violations = [];

	for (const filePath of phpThemeFiles) {
		const relPath = toPosixRepoPath(filePath);
		const code = stripPhpCommentsOnly(readFileSync(filePath, "utf8"));
		for (const match of code.matchAll(forbiddenScanPattern)) {
			violations.push(
				`${relPath}:${lineNumberAt(code, match.index)}: forbidden dynamic directory scan "${match[0]}"`,
			);
		}
	}

	assert.deepEqual(
		violations,
		[],
		`PHP theme registry explicitness violations:\n${violations.join("\n")}`,
	);
});

test("wp_redirect/wp_safe_redirect stay strictly allowlisted and register_activation_hook performs zero redirects or post writes", () => {
	const violations = [];
	const observedSafeRedirectFiles = new Set();
	const strippedByRelPath = new Map();

	for (const filePath of phpAllProductionFiles) {
		const relPath = toPosixRepoPath(filePath);
		const code = stripPhpCommentsOnly(readFileSync(filePath, "utf8"));
		strippedByRelPath.set(relPath, code);

		for (const call of extractFunctionCalls(code, "wp_redirect")) {
			violations.push(
				`${relPath}:${call.line}: forbidden wp_redirect() call`,
			);
		}

		for (const call of extractFunctionCalls(code, "wp_safe_redirect")) {
			observedSafeRedirectFiles.add(relPath);
			if (!ALLOWED_SAFE_REDIRECT_FILES.has(relPath)) {
				violations.push(
					`${relPath}:${call.line}: unallowlisted wp_safe_redirect() call`,
				);
			}
		}
	}

	for (const allowedFile of ALLOWED_SAFE_REDIRECT_FILES) {
		if (!observedSafeRedirectFiles.has(allowedFile)) {
			violations.push(
				`${allowedFile}: listed in ALLOWED_SAFE_REDIRECT_FILES but no wp_safe_redirect() call found (prune stale allowlist entry)`,
			);
		}
	}

	const forbiddenActivationPattern =
		/\B\$wpdb\b|\b(?:wp_redirect|wp_safe_redirect|wp_insert_post|wp_update_post|wp_delete_post|update_post_meta|add_post_meta|delete_post_meta|update_metadata|add_metadata|delete_metadata)\s*\(/gi;

	for (const [relPath, code] of strippedByRelPath.entries()) {
		for (const call of extractFunctionCalls(
			code,
			"register_activation_hook",
		)) {
			if (call.args.length < 2) {
				violations.push(
					`${relPath}:${call.line}: register_activation_hook() missing callback argument`,
				);
				continue;
			}

			const callbackExpr = call.args[1].trim();
			let callbackBody = null;

			if (/^(?:static\s+)?(?:function|fn)\s*\(/i.test(callbackExpr)) {
				callbackBody = callbackExpr;
			} else {
				const fnNameMatch = callbackExpr.match(
					/^['"]\\?([A-Za-z_][A-Za-z0-9_]*)['"]$/,
				);
				if (fnNameMatch) {
					for (const candidateCode of strippedByRelPath.values()) {
						const body = extractPhpFunctionBody(
							candidateCode,
							fnNameMatch[1],
						);
						if (body !== null) {
							callbackBody = body;
							break;
						}
					}
				} else {
					const arrayInner = unwrapPhpArrayLiteral(callbackExpr);
					if (arrayInner !== null) {
						const parts = splitTopLevelPhpList(arrayInner);
						const methodMatch =
							parts.length === 2
								? parts[1].match(/^['"]([A-Za-z_][A-Za-z0-9_]*)['"]$/)
								: null;
						if (methodMatch) {
							const rawTarget = parts[0].trim();
							if (
								rawTarget === "$this" ||
								rawTarget === "__CLASS__" ||
								/^(?:self|static)::class$/i.test(rawTarget)
							) {
								callbackBody = extractPhpFunctionBody(code, methodMatch[1]);
							} else {
								const classRef = rawTarget
									.replace(/::class$/i, "")
									.replace(/^['"]|['"]$/g, "")
									.replace(/^\\+/, "");
								const shortClass = classRef.split("\\").pop();
								for (const [
									candidatePath,
									candidateCode,
								] of strippedByRelPath.entries()) {
									if (
										candidatePath.endsWith(`/${shortClass}.php`) ||
										new RegExp(`\\bclass\\s+${shortClass}\\b`).test(
											candidateCode,
										)
									) {
										const body = extractPhpFunctionBody(
											candidateCode,
											methodMatch[1],
										);
										if (body !== null) {
											callbackBody = body;
											break;
										}
									}
								}
							}
						}
					}
				}
			}

			if (callbackBody === null) {
				violations.push(
					`${relPath}:${call.line}: register_activation_hook() callback (${callbackExpr}) could not be statically verified for zero redirects/post writes`,
				);
				continue;
			}

			for (const match of callbackBody.matchAll(forbiddenActivationPattern)) {
				violations.push(
					`${relPath}:${call.line}: register_activation_hook() callback performs forbidden "${match[0]}"`,
				);
			}
			if (/\bheader\s*\([^)]*location\s*:/i.test(callbackBody)) {
				violations.push(
					`${relPath}:${call.line}: register_activation_hook() callback emits Location redirect header`,
				);
			}
		}
	}

	assert.deepEqual(
		violations,
		[],
		`PHP redirect and activation safety violations:\n${violations.join("\n")}`,
	);
});

test("production PHP files exclude inactive Mac-style meta, legacy bootstrap.js, jQuery enqueues, and raw debug logging", () => {
	const violations = [];
	const legacyTokenPatterns = [
		{
			label: "inactive historical Mac-style meta",
			pattern: /\b(?:_easymde_code_mac_style|codeMacStyle)\b/g,
		},
		{
			label: "removed legacy bootstrap.js path",
			pattern: /assets\/js\/admin\/bootstrap\.js/g,
		},
	];
	const debugFunctions = ["error_log", "var_dump", "print_r"];

	for (const filePath of phpAllProductionFiles) {
		const relPath = toPosixRepoPath(filePath);
		const code = stripPhpCommentsOnly(readFileSync(filePath, "utf8"));

		for (const { label, pattern } of legacyTokenPatterns) {
			for (const match of code.matchAll(pattern)) {
				violations.push(
					`${relPath}:${lineNumberAt(code, match.index)}: forbidden ${label} "${match[0]}"`,
				);
			}
		}

		for (const fnName of ["wp_enqueue_script", "wp_register_script"]) {
			for (const call of extractFunctionCalls(code, fnName)) {
				if (/['"]jquery(?:-[a-z0-9-]+)?['"]/i.test(call.rawArgs)) {
					violations.push(
						`${relPath}:${call.line}: forbidden jQuery handle/dependency in ${fnName}()`,
					);
				}
			}
		}

		if (relPath.startsWith("src/")) {
			for (const match of code.matchAll(/\bjquery\b/gi)) {
				violations.push(
					`${relPath}:${lineNumberAt(code, match.index)}: forbidden jQuery reference "${match[0]}" in src/`,
				);
			}
		}

		for (const fnName of debugFunctions) {
			for (const call of extractFunctionCalls(code, fnName)) {
				violations.push(
					`${relPath}:${call.line}: forbidden debug logging call ${fnName}()`,
				);
			}
		}
	}

	assert.deepEqual(
		violations,
		[],
		`PHP legacy/dead/debug ban violations:\n${violations.join("\n")}`,
	);
});

test("production PHP asset enqueues never load remote https?:// URLs and src/templates contain zero CDN hostnames", () => {
	const violations = [];
	const enqueueFunctions = [
		"wp_enqueue_script",
		"wp_enqueue_style",
		"wp_register_script",
		"wp_register_style",
	];
	const cdnHostPattern =
		/\b(?:cdn\.[a-z0-9.-]+|unpkg\.com|jsdelivr\.net|cdnjs\.cloudflare\.com|fonts\.googleapis\.com|fonts\.gstatic\.com|ajax\.googleapis\.com)\b/gi;

	let inspectedEnqueues = 0;

	for (const filePath of phpAllProductionFiles) {
		const relPath = toPosixRepoPath(filePath);
		const code = stripPhpCommentsOnly(readFileSync(filePath, "utf8"));

		for (const fnName of enqueueFunctions) {
			for (const call of extractFunctionCalls(code, fnName)) {
				inspectedEnqueues += 1;
				if (/https?:\/\//i.test(call.rawArgs)) {
					violations.push(
						`${relPath}:${call.line}: forbidden remote URL inside ${fnName}()`,
					);
				}
			}
		}

		if (relPath.startsWith("src/") || relPath.startsWith("templates/")) {
			for (const match of code.matchAll(cdnHostPattern)) {
				violations.push(
					`${relPath}:${lineNumberAt(code, match.index)}: forbidden CDN hostname "${match[0]}"`,
				);
			}
		}
	}

	assert.ok(
		inspectedEnqueues > 0,
		"Expected wp_enqueue_*/wp_register_* calls in production PHP",
	);
	assert.deepEqual(
		violations,
		[],
		`PHP remote/CDN runtime asset violations:\n${violations.join("\n")}`,
	);
});

test("legacy Markdown presence uses metadata_exists() rather than truthy get_post_meta(..., '_easymde_markdown', ...)", () => {
	const violations = [];

	const migrationPath = path.join(phpSrcRoot, "Support", "Migration.php");
	const migrationCode = stripPhpCommentsOnly(readFileSync(migrationPath, "utf8"));
	const hasLegacyBody = extractPhpFunctionBody(
		migrationCode,
		"has_legacy_markdown",
	);
	assert.ok(
		hasLegacyBody !== null,
		"Expected Migration::has_legacy_markdown() method",
	);
	assert.match(
		hasLegacyBody,
		/\bmetadata_exists\s*\(\s*['"]post['"]\s*,[^,]+,\s*PostDocument::META_MARKDOWN\s*\)/,
		"Migration::has_legacy_markdown() must detect legacy Markdown via metadata_exists()",
	);
	assert.equal(
		extractFunctionCalls(hasLegacyBody, "get_post_meta").length,
		0,
		"Migration::has_legacy_markdown() must never call get_post_meta()",
	);

	const markdownMetaKeyPattern =
		/(?:\bMETA_MARKDOWN\b|['"]_easymde_markdown['"])/;
	const truthyBeforePattern =
		/(?:(?:if|elseif|while)\s*\(\s*(?:!\s*)?|\bempty\s*\(\s*|!\s*|&&\s*|\|\|\s*|['"]['"]\s*[!=]==?\s*)(?:\(\s*(?:string|bool|boolean)\s*\)\s*)?$/;
	const truthyAfterPattern = /^\s*(?:[!=]==?\s*['"]['"]|\?|&&|\|\||\)\s*\{)/;

	for (const filePath of phpProductionFiles) {
		const relPath = toPosixRepoPath(filePath);
		const code = stripPhpCommentsOnly(readFileSync(filePath, "utf8"));

		for (const call of extractFunctionCalls(code, "get_post_meta")) {
			const metaKeyArg = call.args[1] ?? "";
			if (!markdownMetaKeyPattern.test(metaKeyArg)) {
				continue;
			}

			if (!ALLOWED_MARKDOWN_META_READ_FILES.has(relPath)) {
				violations.push(
					`${relPath}:${call.line}: direct get_post_meta() read of _easymde_markdown is forbidden outside Migration/RevisionManager (use PostDocument::has_stored_markdown() / metadata_exists())`,
				);
				continue;
			}

			const beforeContext = code.slice(
				Math.max(0, call.startIndex - 64),
				call.startIndex,
			);
			const afterContext = code.slice(
				call.closeParenIndex + 1,
				Math.min(code.length, call.closeParenIndex + 48),
			);
			if (
				truthyBeforePattern.test(beforeContext) ||
				truthyAfterPattern.test(afterContext)
			) {
				violations.push(
					`${relPath}:${call.line}: truthy/emptiness check on get_post_meta(..., _easymde_markdown, ...) is forbidden; use metadata_exists()`,
				);
			}
		}
	}

	assert.deepEqual(
		violations,
		[],
		`PHP lazy-migration metadata_exists() guardrail violations:\n${violations.join("\n")}`,
	);
});

test("guardrail helpers reject permissive REST permission_callback variants and ignore commented calls", () => {
	const permissiveExamples = [
		"'__return_true'",
		'"__return_true"',
		"'\\__return_true'",
		"__return_true",
		"true",
		"function () { return true; }",
		"static function ( WP_REST_Request $request ): bool { unset( $request ); return true; }",
		"fn() => true",
		"static fn( $request ) => ( true )",
	];
	for (const example of permissiveExamples) {
		assert.equal(
			isPermissiveRestPermissionCallback(example),
			true,
			`Expected permissive permission_callback to be rejected: ${example}`,
		);
	}

	const validExamples = [
		"array( $this->capabilities, 'can_preview' )",
		"array( $this, 'can_upload' )",
		"static function ( WP_REST_Request $request ) { return current_user_can( 'edit_posts' ); }",
	];
	for (const example of validExamples) {
		assert.equal(
			isPermissiveRestPermissionCallback(example),
			false,
			`Expected legitimate permission_callback to be accepted: ${example}`,
		);
	}

	const commentedSample = stripPhpCommentsOnly(
		"<?php\n// register_rest_route( 'bad/v1', '/x', array() );\n/* wp_redirect( 'https://example.test' ); */\n$label = 'wp_redirect( 1 )';\n",
	);
	assert.equal(
		extractFunctionCalls(commentedSample, "register_rest_route").length,
		0,
	);
	assert.equal(extractFunctionCalls(commentedSample, "wp_redirect").length, 0);
});

test("REST route inspector handles multi-endpoint route arrays with top-level schema without false positives", () => {
	const validMultiEndpointWithSchema = `<?php
register_rest_route(
	'easymde/v1',
	'/items/(?P<id>[\\d]+)',
	array(
		'args' => array(
			'id' => array( 'type' => 'integer' ),
		),
		array(
			'methods'             => WP_REST_Server::READABLE,
			'callback'            => array( $this, 'get_item' ),
			'permission_callback' => array( $this->capabilities, 'can_read' ),
		),
		array(
			'methods'             => WP_REST_Server::DELETABLE,
			'callback'            => array( $this, 'delete_item' ),
			'permission_callback' => array( $this->capabilities, 'can_delete' ),
		),
		'schema' => array( $this, 'get_public_item_schema' ),
	)
);
`;
	const validResult = collectRestRouteViolations(
		validMultiEndpointWithSchema,
		"src/Rest/ItemsController.php",
	);
	assert.equal(validResult.totalRoutes, 1);
	assert.deepEqual(validResult.violations, []);

	const invalidMultiEndpointWithSchema = `<?php
register_rest_route(
	'easymde/v1',
	'/items/(?P<id>[\\d]+)',
	array(
		array(
			'methods'             => WP_REST_Server::READABLE,
			'callback'            => array( $this, 'get_item' ),
			'permission_callback' => '__return_true',
		),
		array(
			'methods'             => WP_REST_Server::DELETABLE,
			'callback'            => array( $this, 'delete_item' ),
		),
		'schema' => array( $this, 'get_public_item_schema' ),
	)
);
`;
	const invalidResult = collectRestRouteViolations(
		invalidMultiEndpointWithSchema,
		"src/Rest/ItemsController.php",
	);
	assert.equal(invalidResult.totalRoutes, 1);
	assert.equal(invalidResult.violations.length, 2);
	assert.match(
		invalidResult.violations[0],
		/permissive permission_callback/,
	);
	assert.match(
		invalidResult.violations[1],
		/missing permission_callback/,
	);

	const validSingleEndpointWithSchema = `<?php
register_rest_route(
	'easymde/v1',
	'/item',
	array(
		'methods'             => WP_REST_Server::READABLE,
		'callback'            => array( $this, 'get_item' ),
		'permission_callback' => array( $this->capabilities, 'can_read' ),
		'schema'              => array( $this, 'get_public_item_schema' ),
	)
);
`;
	const singleResult = collectRestRouteViolations(
		validSingleEndpointWithSchema,
		"src/Rest/ItemsController.php",
	);
	assert.equal(singleResult.totalRoutes, 1);
	assert.deepEqual(singleResult.violations, []);
});
