import { Buffer } from "node:buffer";
import { spawnSync } from "node:child_process";
import {
	existsSync,
	mkdtempSync,
	readdirSync,
	readFileSync,
	rmSync,
	statSync,
	writeFileSync,
} from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join, relative } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";

const defaultRoot = dirname(dirname(fileURLToPath(import.meta.url)));
const textDomain = "easymde";
const potPath = "languages/easymde.pot";
const zhPoPath = "languages/easymde-zh_CN.po";
const zhMoPath = "languages/easymde-zh_CN.mo";
const zhJsPath = "languages/easymde-zh_CN-easymde-admin-editor-toolbar.json";
export const managedJsCatalogs = Object.freeze([
	Object.freeze({
		handle: "easymde-admin-editor-toolbar",
		outputPath: zhJsPath,
		sources: Object.freeze([
			"frontend/src/integrations/wordpress/i18n/create-wordpress-immersive-i18n-port.ts",
		]),
	}),
]);
const jsSourceFiles = managedJsCatalogs.flatMap((catalog) => catalog.sources);
const jsGettextKeywords = ["__:1", "_x:1,2c", "_n:1,2", "_nx:1,2,4c"];
const jsGettextSignatures = {
	__: { argCount: 2, literalIndexes: [0], domainIndex: 1 },
	_x: { argCount: 3, literalIndexes: [0, 1], domainIndex: 2 },
	_n: { argCount: 4, literalIndexes: [0, 1], domainIndex: 3 },
	_nx: { argCount: 5, literalIndexes: [0, 1, 3], domainIndex: 4 },
};
const phpSourceRoots = ["easymde.php", "includes", "src", "templates"];
const gettextKeywords = [
	"__:1",
	"_e:1",
	"_x:1,2c",
	"_ex:1,2c",
	"_n:1,2",
	"_nx:1,2,4c",
	"esc_html__:1",
	"esc_html_e:1",
	"esc_html_x:1,2c",
	"esc_attr__:1",
	"esc_attr_e:1",
	"esc_attr_x:1,2c",
	"source_label:1",
];

function fromRoot(root, path) {
	return join(root, path);
}

function run(command, args, options = {}) {
	const result = spawnSync(command, args, {
		cwd: options.cwd || defaultRoot,
		encoding: options.encoding || "utf8",
		stdio: options.stdio || "pipe",
	});

	if (0 !== result.status) {
		const detail = [result.stderr, result.stdout]
			.filter(Boolean)
			.join("\n")
			.trim();
		throw new Error(`${command} failed${detail ? `:\n${detail}` : "."}`);
	}

	return result;
}

function requireCommand(command) {
	const result = spawnSync(command, ["--version"], {
		encoding: "utf8",
		stdio: "pipe",
	});

	if (0 !== result.status) {
		throw new Error(
			`Missing required command: ${command}. Install GNU gettext before running EasyMDE i18n commands.`,
		);
	}
}

function pluginVersion(root) {
	const mainFile = readFileSync(fromRoot(root, "easymde.php"), "utf8");
	const header = mainFile
		.slice(0, 8192)
		.match(/\/\*\*[\s\S]*?^\s*\*\s*Plugin Name:\s*EasyMDE\s*$[\s\S]*?\*\//m);
	const match = header ? header[0].match(/^\s*\*\s*Version:\s*(.+)$/m) : null;

	if (!match) {
		throw new Error("Could not read plugin header Version from easymde.php.");
	}

	return match[1].trim();
}

function collectPhpFiles(root, path, files) {
	const absolute = fromRoot(root, path);

	if (!existsSync(absolute)) {
		return;
	}

	if (statSync(absolute).isFile()) {
		if (path.endsWith(".php")) {
			files.push(path);
		}
		return;
	}

	readdirSync(absolute)
		.sort()
		.forEach((entry) => {
			collectPhpFiles(root, join(path, entry), files);
		});
}

export function collectPhpSourceFiles(root = defaultRoot) {
	const files = [];

	phpSourceRoots.forEach((path) => collectPhpFiles(root, path, files));

	return files.sort();
}

function isProductionFrontendSource(repoRelativePath) {
	const normalized = repoRelativePath.replaceAll("\\", "/");
	if (!normalized.startsWith("frontend/src/")) {
		return false;
	}
	if (normalized.startsWith("frontend/src/test/")) {
		return false;
	}
	if (!/\.(?:ts|tsx)$/.test(normalized) || normalized.endsWith(".d.ts")) {
		return false;
	}
	if (/(?:\.(?:test|spec)|-test-harness|\.test-harness)\.(?:ts|tsx)$/.test(normalized)) {
		return false;
	}
	return true;
}

function collectFrontendTsFiles(root, currentPath, files) {
	const absolute = fromRoot(root, currentPath);
	if (!existsSync(absolute)) {
		return;
	}
	if (statSync(absolute).isFile()) {
		const normalized = currentPath.replaceAll("\\", "/");
		if (isProductionFrontendSource(normalized)) {
			files.push(normalized);
		}
		return;
	}
	readdirSync(absolute)
		.sort()
		.forEach((entry) => {
			collectFrontendTsFiles(root, join(currentPath, entry), files);
		});
}

function canStartRegexLiteral(previousToken) {
	return (
		"" === previousToken ||
		[
			"(",
			"[",
			"{",
			",",
			";",
			"=",
			":",
			"!",
			"&",
			"|",
			"?",
			"+",
			"-",
			"*",
			"%",
			"^",
			"~",
			"<",
			">",
			"return",
			"case",
			"throw",
			"typeof",
			"void",
			"delete",
			"in",
			"of",
			"instanceof",
			"yield",
			"await",
		].includes(previousToken)
	);
}

function skipRegexLiteral(source, startIndex) {
	let index = startIndex + 1;
	let inCharClass = false;
	while (index < source.length) {
		const ch = source[index];
		if ("\\" === ch) {
			index += 2;
			continue;
		}
		if ("\n" === ch || "\r" === ch) {
			return startIndex + 1;
		}
		if ("[" === ch) {
			inCharClass = true;
		} else if ("]" === ch) {
			inCharClass = false;
		} else if ("/" === ch && !inCharClass) {
			index += 1;
			while (index < source.length && /[a-z]/i.test(source[index])) {
				index += 1;
			}
			return index;
		}
		index += 1;
	}
	return index;
}

function stripJsCommentsPreserveStrings(source) {
	let output = "";
	let index = 0;

	while (index < source.length) {
		const ch = source[index];
		const next = source[index + 1];

		if ("/" === ch && "/" === next) {
			index += 2;
			while (index < source.length && "\n" !== source[index]) {
				index += 1;
			}
			continue;
		}
		if ("/" === ch && "*" === next) {
			index += 2;
			while (
				index < source.length &&
				!("*" === source[index] && "/" === source[index + 1])
			) {
				if ("\n" === source[index]) {
					output += "\n";
				}
				index += 1;
			}
			index += 2;
			output += " ";
			continue;
		}
		if ("'" === ch || '"' === ch || "`" === ch) {
			const quote = ch;
			output += ch;
			index += 1;
			while (index < source.length) {
				const current = source[index];
				output += current;
				if ("\\" === current && index + 1 < source.length) {
					index += 1;
					output += source[index];
					index += 1;
					continue;
				}
				index += 1;
				if (current === quote) {
					break;
				}
			}
			continue;
		}
		output += ch;
		index += 1;
	}

	return output;
}

function stripJsCommentsAndNonI18nStrings(source) {
	let output = "";
	let index = 0;

	while (index < source.length) {
		const ch = source[index];
		const next = source[index + 1];

		if ("/" === ch && "/" === next) {
			index += 2;
			while (index < source.length && "\n" !== source[index]) {
				index += 1;
			}
			continue;
		}
		if ("/" === ch && "*" === next) {
			index += 2;
			while (
				index < source.length &&
				!("*" === source[index] && "/" === source[index + 1])
			) {
				if ("\n" === source[index]) {
					output += "\n";
				}
				index += 1;
			}
			index += 2;
			output += " ";
			continue;
		}
		if ("'" === ch || '"' === ch || "`" === ch) {
			const quote = ch;
			const start = index;
			index += 1;
			while (index < source.length) {
				const current = source[index];
				if ("\\" === current && index + 1 < source.length) {
					index += 2;
					continue;
				}
				index += 1;
				if (current === quote) {
					break;
				}
			}
			const literal = source.slice(start, index);
			const inner = literal.slice(1, -1);
			if ("@wordpress/i18n" === inner && ("'" === quote || '"' === quote)) {
				output += literal;
			} else {
				output += `${quote}${quote}`;
			}
			continue;
		}
		output += ch;
		index += 1;
	}

	return output;
}

export function hasRuntimeWordPressI18nImport(source) {
	const stripped = stripJsCommentsAndNonI18nStrings(source);
	const importPattern =
		/\bimport\s+([^;"']*?)\s+from\s+["']@wordpress\/i18n["']|\bimport\s+["']@wordpress\/i18n["']|\bimport\s*\(\s*["']@wordpress\/i18n["']\s*\)|\brequire\s*\(\s*["']@wordpress\/i18n["']\s*\)/g;

	for (const match of stripped.matchAll(importPattern)) {
		const clause = match[1];
		if (undefined === clause) {
			return true;
		}
		const trimmed = clause.trim();
		if (/^type\b/.test(trimmed)) {
			continue;
		}
		if (trimmed.startsWith("{") && trimmed.endsWith("}")) {
			const specifiers = trimmed
				.slice(1, -1)
				.split(",")
				.map((part) => part.trim())
				.filter(Boolean);
			if (
				specifiers.length > 0 &&
				specifiers.every((specifier) => /^type\s+/.test(specifier))
			) {
				continue;
			}
		}
		return true;
	}

	return false;
}

export function discoverJsI18nImporters(root = defaultRoot) {
	const files = [];
	collectFrontendTsFiles(root, "frontend/src", files);

	return files
		.filter((file) =>
			hasRuntimeWordPressI18nImport(readFileSync(fromRoot(root, file), "utf8")),
		)
		.sort();
}

function parseJsStringLiteral(expression) {
	const trimmed = stripJsCommentsPreserveStrings(expression).trim();
	if (trimmed.length < 2) {
		return null;
	}
	const quote = trimmed[0];
	if ("'" !== quote && '"' !== quote && "`" !== quote) {
		return null;
	}
	if (trimmed[trimmed.length - 1] !== quote) {
		return null;
	}

	let value = "";
	for (let index = 1; index < trimmed.length - 1; index += 1) {
		const ch = trimmed[index];
		if ("\\" === ch) {
			if (index + 1 >= trimmed.length - 1) {
				return null;
			}
			const escaped = trimmed[index + 1];
			index += 1;
			if ("n" === escaped) value += "\n";
			else if ("r" === escaped) value += "\r";
			else if ("t" === escaped) value += "\t";
			else if ("'" === escaped || '"' === escaped || "`" === escaped || "\\" === escaped) {
				value += escaped;
			} else if ("u" === escaped || "x" === escaped) {
				const hexLen = "x" === escaped ? 2 : 4;
				const hex = trimmed.slice(index + 1, index + 1 + hexLen);
				if (!/^[0-9a-fA-F]+$/.test(hex) || hex.length !== hexLen) {
					return null;
				}
				value += String.fromCharCode(Number.parseInt(hex, 16));
				index += hexLen;
			} else {
				value += escaped;
			}
			continue;
		}
		if (ch === quote) {
			return null;
		}
		if ("`" === quote && "$" === ch && "{" === trimmed[index + 1]) {
			return null;
		}
		value += ch;
	}

	return value;
}

function parseCallArguments(source, openParenIndex) {
	const args = [];
	let currentStart = openParenIndex + 1;
	let parenDepth = 1;
	let bracketDepth = 0;
	let braceDepth = 0;
	let index = openParenIndex + 1;

	while (index < source.length) {
		const ch = source[index];
		const next = source[index + 1];

		if ("/" === ch && "/" === next) {
			index += 2;
			while (index < source.length && "\n" !== source[index]) {
				index += 1;
			}
			continue;
		}
		if ("/" === ch && "*" === next) {
			index += 2;
			while (
				index < source.length &&
				!("*" === source[index] && "/" === source[index + 1])
			) {
				index += 1;
			}
			index += 2;
			continue;
		}
		if ("'" === ch || '"' === ch) {
			const quote = ch;
			index += 1;
			while (index < source.length) {
				if ("\\" === source[index]) {
					index += 2;
					continue;
				}
				const current = source[index];
				index += 1;
				if (current === quote) {
					break;
				}
			}
			continue;
		}
		if ("`" === ch) {
			index += 1;
			let templateBraceDepth = 0;
			while (index < source.length) {
				if ("\\" === source[index]) {
					index += 2;
					continue;
				}
				if ("$" === source[index] && "{" === source[index + 1]) {
					templateBraceDepth += 1;
					index += 2;
					continue;
				}
				if ("}" === source[index] && templateBraceDepth > 0) {
					templateBraceDepth -= 1;
					index += 1;
					continue;
				}
				if ("`" === source[index] && 0 === templateBraceDepth) {
					index += 1;
					break;
				}
				index += 1;
			}
			continue;
		}

		if ("(" === ch) parenDepth += 1;
		else if (")" === ch) {
			parenDepth -= 1;
			if (0 === parenDepth) {
				const tail = source.slice(currentStart, index);
				if (stripJsCommentsPreserveStrings(tail).trim()) {
					args.push(tail);
				}
				return { args, endIndex: index };
			}
		} else if ("[" === ch) bracketDepth += 1;
		else if ("]" === ch) bracketDepth = Math.max(0, bracketDepth - 1);
		else if ("{" === ch) braceDepth += 1;
		else if ("}" === ch) braceDepth = Math.max(0, braceDepth - 1);
		else if (
			"," === ch &&
			1 === parenDepth &&
			0 === bracketDepth &&
			0 === braceDepth
		) {
			args.push(source.slice(currentStart, index));
			currentStart = index + 1;
		}

		index += 1;
	}

	return null;
}

function lineNumberAt(source, index) {
	let line = 1;
	for (let cursor = 0; cursor < index; cursor += 1) {
		if ("\n" === source[cursor]) {
			line += 1;
		}
	}
	return line;
}

export function validateJsI18nCalls(source, filePath = "source.ts") {
	const violations = [];
	const strippedForImports = stripJsCommentsPreserveStrings(source);
	const namedImportPattern =
		/\bimport\s*\{([^}]*)\}\s*from\s*["']@wordpress\/i18n["']/g;

	for (const match of strippedForImports.matchAll(namedImportPattern)) {
		const specifiers = match[1].split(",").map((item) => item.trim());
		for (const specifier of specifiers) {
			if (/^type\s+/.test(specifier)) {
				continue;
			}
			const aliasMatch = specifier.match(/^(__|_x|_n|_nx)\s+as\s+([A-Za-z_$][A-Za-z0-9_$]*)$/);
			if (aliasMatch && aliasMatch[1] !== aliasMatch[2]) {
				violations.push(
					`${filePath}: aliased @wordpress/i18n import "${specifier}" breaks gettext extraction.`,
				);
			}
		}
	}

	let index = 0;
	let previousToken = "";
	const templateBraceStack = [];

	while (index < source.length) {
		const ch = source[index];
		const next = source[index + 1];

		if (/\s/.test(ch)) {
			index += 1;
			continue;
		}
		if ("/" === ch && "/" === next) {
			index += 2;
			while (index < source.length && "\n" !== source[index]) {
				index += 1;
			}
			continue;
		}
		if ("/" === ch && "*" === next) {
			index += 2;
			while (
				index < source.length &&
				!("*" === source[index] && "/" === source[index + 1])
			) {
				index += 1;
			}
			index += 2;
			continue;
		}
		if ("/" === ch && canStartRegexLiteral(previousToken)) {
			index = skipRegexLiteral(source, index);
			previousToken = "regex";
			continue;
		}
		if ("'" === ch || '"' === ch) {
			const quote = ch;
			index += 1;
			while (index < source.length) {
				if ("\\" === source[index]) {
					index += 2;
					continue;
				}
				const current = source[index];
				index += 1;
				if (current === quote) {
					break;
				}
			}
			previousToken = "string";
			continue;
		}
		if ("`" === ch) {
			index += 1;
			while (index < source.length) {
				if ("\\" === source[index]) {
					index += 2;
					continue;
				}
				if ("$" === source[index] && "{" === source[index + 1]) {
					templateBraceStack.push(1);
					previousToken = "{";
					index += 2;
					break;
				}
				if ("`" === source[index]) {
					index += 1;
					previousToken = "string";
					break;
				}
				index += 1;
			}
			continue;
		}
		if ("{" === ch && templateBraceStack.length > 0) {
			templateBraceStack[templateBraceStack.length - 1] += 1;
			previousToken = "{";
			index += 1;
			continue;
		}
		if ("}" === ch && templateBraceStack.length > 0) {
			templateBraceStack[templateBraceStack.length - 1] -= 1;
			index += 1;
			if (0 === templateBraceStack[templateBraceStack.length - 1]) {
				templateBraceStack.pop();
				while (index < source.length) {
					if ("\\" === source[index]) {
						index += 2;
						continue;
					}
					if ("$" === source[index] && "{" === source[index + 1]) {
						templateBraceStack.push(1);
						previousToken = "{";
						index += 2;
						break;
					}
					if ("`" === source[index]) {
						index += 1;
						previousToken = "string";
						break;
					}
					index += 1;
				}
			} else {
				previousToken = "}";
			}
			continue;
		}

		if (/[A-Za-z_$]/.test(ch)) {
			const start = index;
			while (index < source.length && /[A-Za-z0-9_$]/.test(source[index])) {
				index += 1;
			}
			const identifier = source.slice(start, index);
			const prevBeforeIdentifier = previousToken;
			previousToken = identifier;
			const signature = Object.hasOwn(jsGettextSignatures, identifier)
				? jsGettextSignatures[identifier]
				: undefined;
			if (!signature) {
				continue;
			}

			let cursor = index;
			while (cursor < source.length && /\s/.test(source[cursor])) {
				cursor += 1;
			}
			if ("(" !== source[cursor]) {
				continue;
			}

			if ("function" === prevBeforeIdentifier) {
				continue;
			}

			const parsed = parseCallArguments(source, cursor);
			const line = lineNumberAt(source, start);
			if (!parsed) {
				violations.push(
					`${filePath}:${line}: unterminated ${identifier}() call.`,
				);
				continue;
			}

			if (parsed.args.length !== signature.argCount) {
				violations.push(
					`${filePath}:${line}: ${identifier}() must receive ${signature.argCount} arguments (got ${parsed.args.length}).`,
				);
				continue;
			}

			for (const literalIndex of signature.literalIndexes) {
				const literal = parseJsStringLiteral(parsed.args[literalIndex]);
				if (null === literal || "" === literal) {
					violations.push(
						`${filePath}:${line}: ${identifier}() argument ${literalIndex + 1} must be a non-empty string literal.`,
					);
				}
			}

			const domainLiteral = parseJsStringLiteral(
				parsed.args[signature.domainIndex],
			);
			if (textDomain !== domainLiteral) {
				violations.push(
					`${filePath}:${line}: ${identifier}() domain argument must be literal "${textDomain}".`,
				);
			}
			continue;
		}

		previousToken = ch;
		index += 1;
	}

	return violations;
}

export function validateJsI18nSources(root = defaultRoot) {
	const mapped = new Set(jsSourceFiles);
	const discovered = discoverJsI18nImporters(root);
	const unmapped = discovered.filter((file) => !mapped.has(file));

	if (unmapped.length) {
		throw new Error(
			[
				"Unmapped @wordpress/i18n source file(s) must be registered to a managed Jed catalog in scripts/i18n.mjs:",
				...unmapped.map((file) => `- ${file}`),
			].join("\n"),
		);
	}

	const existingMapped = jsSourceFiles.filter((path) =>
		existsSync(fromRoot(root, path)),
	);
	const violations = [];
	for (const file of existingMapped) {
		const content = readFileSync(fromRoot(root, file), "utf8");
		violations.push(...validateJsI18nCalls(content, file));
	}

	if (violations.length) {
		throw new Error(
			[
				"Invalid @wordpress/i18n gettext call(s) detected:",
				...violations.map((violation) => `- ${violation}`),
			].join("\n"),
		);
	}

	return existingMapped;
}

function collectJsSourceFiles(root) {
	return validateJsI18nSources(root);
}

function makeJsPot(root, output) {
	const sources = collectJsSourceFiles(root);
	if (!sources.length) return false;
	const result = run(
		"xgettext",
		[
			"--language=JavaScript",
			"--from-code=UTF-8",
			"--add-comments=translators:",
			...jsGettextKeywords.map((keyword) => `--keyword=${keyword}`),
			"-o",
			output,
			...sources,
		],
		{ cwd: root },
	);
	if (result.stderr.trim()) {
		throw new Error(
			`xgettext reported JavaScript warnings:\n${result.stderr.trim()}`,
		);
	}
	return true;
}

function potHeader(version) {
	return [
		"# Copyright (C) Tao Xiaoxin",
		"# This file is distributed under the EasyMDE-MITNC-1.0 license.",
		'msgid ""',
		'msgstr ""',
		`"Project-Id-Version: EasyMDE ${version}\\n"`,
		'"Report-Msgid-Bugs-To: https://github.com/tao-xiaoxin/EasyMDE/issues\\n"',
		'"MIME-Version: 1.0\\n"',
		'"Content-Type: text/plain; charset=UTF-8\\n"',
		'"Content-Transfer-Encoding: 8bit\\n"',
		`"X-Domain: ${textDomain}\\n"`,
		"",
	].join("\n");
}

function stripGeneratedPotHeader(content) {
	const headerStart = content.indexOf('msgid ""\nmsgstr ""\n');
	const bodyStart =
		-1 === headerStart ? -1 : content.indexOf("\n\n", headerStart);

	if (-1 === bodyStart) {
		throw new Error(
			"Could not separate the generated gettext header from POT messages.",
		);
	}

	return content.slice(bodyStart + 2).trim();
}

export function normalizePotSourceReferences(content) {
	return content.replace(/^#: .*$/gm, (reference) =>
		reference.replaceAll("\\", "/"),
	);
}

export function makePot(options = {}) {
	const root = options.root || defaultRoot;
	const output = options.output || fromRoot(root, potPath);
	const tempDir = mkdtempSync(join(tmpdir(), "easymde-pot-"));
	const bodyPath = join(tempDir, "messages.pot");
	const jsBodyPath = join(tempDir, "messages-js.pot");
	const mergedBodyPath = join(tempDir, "messages-merged.pot");
	const sources = collectPhpSourceFiles(root);

	try {
		requireCommand("xgettext");

		if (!sources.length) {
			throw new Error("No PHP source files found for POT generation.");
		}

		const result = run(
			"xgettext",
			[
				"--language=PHP",
				"--from-code=UTF-8",
				"--add-comments=translators:",
				...gettextKeywords.map((keyword) => `--keyword=${keyword}`),
				"-o",
				bodyPath,
				...sources,
			],
			{ cwd: root },
		);

		if (result.stderr.trim()) {
			throw new Error(`xgettext reported warnings:\n${result.stderr.trim()}`);
		}

		const catalogs = [bodyPath];
		if (makeJsPot(root, jsBodyPath)) {
			catalogs.push(jsBodyPath);
		}
		let mergedCatalog = catalogs[0];
		if (catalogs.length > 1) {
			requireCommand("msgcat");
			const merge = run(
				"msgcat",
				[
					"--force-po",
					"-o",
					mergedBodyPath,
					...catalogs,
				],
				{ cwd: root },
			);
			if (merge.stderr.trim()) {
				throw new Error(`msgcat reported warnings:\n${merge.stderr.trim()}`);
			}
			mergedCatalog = mergedBodyPath;
		}
		const body = normalizePotSourceReferences(
			stripGeneratedPotHeader(readFileSync(mergedCatalog, "utf8")),
		);
		if (!body) {
			throw new Error("POT generation produced no messages.");
		}

		writeFileSync(
			output,
			`${potHeader(pluginVersion(root))}\n${body}\n`,
		);
	} finally {
		rmSync(tempDir, { recursive: true, force: true });
	}
}

function decodePoQuoted(value) {
	return JSON.parse(value);
}

export function parsePoEntries(path) {
	const content = readFileSync(path, "utf8");
	const entries = [];
	let entry = {};
	let current = null;

	function ensureEntry() {
		if (!entry.msgstr) {
			entry.msgstr = {};
		}
	}

	function finishEntry() {
		if (Object.prototype.hasOwnProperty.call(entry, "msgid")) {
			entries.push(entry);
		}
		entry = {};
		current = null;
	}

	content.split(/\r?\n/).forEach((line) => {
		if ("" === line.trim()) {
			finishEntry();
			return;
		}

		if (line.startsWith("#")) {
			if (line.startsWith("#,")) {
				entry.flags = line
					.slice(2)
					.split(",")
					.map((flag) => flag.trim())
					.filter(Boolean);
			}
			return;
		}

		if (line.startsWith("msgctxt ")) {
			entry.msgctxt = decodePoQuoted(line.slice(8).trim());
			current = ["msgctxt"];
			return;
		}

		if (line.startsWith("msgid_plural ")) {
			entry.msgidPlural = decodePoQuoted(line.slice(13).trim());
			current = ["msgidPlural"];
			return;
		}

		if (line.startsWith("msgid ")) {
			entry.msgid = decodePoQuoted(line.slice(6).trim());
			current = ["msgid"];
			return;
		}

		if (line.startsWith("msgstr[")) {
			const match = line.match(/^msgstr\[(\d+)]\s+(.*)$/);
			if (!match) {
				throw new Error(`Could not parse PO plural string in ${path}: ${line}`);
			}
			ensureEntry();
			entry.msgstr[match[1]] = decodePoQuoted(match[2].trim());
			current = ["msgstr", match[1]];
			return;
		}

		if (line.startsWith("msgstr ")) {
			ensureEntry();
			entry.msgstr[0] = decodePoQuoted(line.slice(7).trim());
			current = ["msgstr", "0"];
			return;
		}

		if (line.startsWith('"') && current) {
			const value = decodePoQuoted(line.trim());
			if ("msgstr" === current[0]) {
				ensureEntry();
				entry.msgstr[current[1]] = (entry.msgstr[current[1]] || "") + value;
			} else {
				entry[current[0]] = (entry[current[0]] || "") + value;
			}
		}
	});

	finishEntry();

	return entries;
}

function entryKey(entry) {
	return `${entry.msgctxt || ""}\u0004${entry.msgid || ""}`;
}

function hasPoFlag(entry, flag) {
	return Array.isArray(entry.flags) && entry.flags.includes(flag);
}

function assertPoHeaders(entries) {
	const header = entries.find((entry) => "" === entry.msgid);
	const headerText = header && header.msgstr ? header.msgstr[0] || "" : "";
	const requiredHeaders = [
		"Language: zh_CN",
		"Content-Type: text/plain; charset=UTF-8",
		`X-Domain: ${textDomain}`,
	];

	requiredHeaders.forEach((required) => {
		if (!headerText.includes(required)) {
			throw new Error(
				`languages/easymde-zh_CN.po is missing header: ${required}`,
			);
		}
	});
}

export function extractPrintfPlaceholders(text) {
	if ("string" !== typeof text || !text.includes("%")) {
		return [];
	}

	const placeholders = [];
	const pattern = /%%|%(?:(\d+)\$)?([+#0-]?(?:\d+)?(?:\.\d+)?[bcdeEfFgGosuxX])/g;
	let sequentialIndex = 0;

	for (const match of text.matchAll(pattern)) {
		if ("%%" === match[0]) {
			continue;
		}
		const position = match[1] ? Number(match[1]) : (sequentialIndex += 1);
		placeholders.push(`${position}$${match[2]}`);
	}

	return placeholders.sort();
}

function samePlaceholderList(left, right) {
	return (
		left.length === right.length &&
		left.every((value, index) => value === right[index])
	);
}

export function findPoPlaceholderMismatches(poEntries, pluralCount = 1) {
	const mismatches = [];

	poEntries
		.filter((entry) => "" !== entry.msgid)
		.forEach((entry) => {
			if (
				hasPoFlag(entry, "no-php-format") ||
				hasPoFlag(entry, "no-javascript-format") ||
				hasPoFlag(entry, "no-c-format")
			) {
				return;
			}

			const singularPlaceholders = extractPrintfPlaceholders(entry.msgid);
			const pluralPlaceholders = entry.msgidPlural
				? extractPrintfPlaceholders(entry.msgidPlural)
				: null;

			if (entry.msgidPlural) {
				for (let index = 0; index < pluralCount; index += 1) {
					const translated = entry.msgstr?.[index];
					if (!translated) {
						continue;
					}
					const translatedPlaceholders = extractPrintfPlaceholders(translated);
					const matchesPlural = samePlaceholderList(
						translatedPlaceholders,
						pluralPlaceholders,
					);
					const matchesSingular =
						pluralCount > 1 &&
						0 === index &&
						samePlaceholderList(translatedPlaceholders, singularPlaceholders);
					if (!matchesPlural && !matchesSingular) {
						mismatches.push(
							`${entry.msgid} (msgstr[${index}] expected [${pluralPlaceholders.join(", ")}], got [${translatedPlaceholders.join(", ")}])`,
						);
					}
				}
				return;
			}

			const translated = entry.msgstr?.[0];
			if (!translated) {
				return;
			}
			const translatedPlaceholders = extractPrintfPlaceholders(translated);
			if (!samePlaceholderList(translatedPlaceholders, singularPlaceholders)) {
				mismatches.push(
					`${entry.msgid} (expected [${singularPlaceholders.join(", ")}], got [${translatedPlaceholders.join(", ")}])`,
				);
			}
		});

	return mismatches;
}

export function findPoActiveEntriesAfterObsoleteBlock(content) {
	const lines = content.split(/\r?\n/);
	let firstObsoleteLine = null;
	const violations = [];
	let currentEntry = null;

	function finishEntry() {
		if (currentEntry) {
			violations.push({
				firstObsoleteLine: currentEntry.firstObsoleteLine,
				line: currentEntry.line,
				msgid: currentEntry.msgid,
			});
			currentEntry = null;
		}
	}

	for (let index = 0; index < lines.length; index += 1) {
		const line = lines[index];
		const lineNumber = index + 1;

		if (line.startsWith("#~")) {
			finishEntry();
			if (null === firstObsoleteLine) {
				firstObsoleteLine = lineNumber;
			}
			continue;
		}

		if (null === firstObsoleteLine) {
			continue;
		}

		if ("" === line.trim() || line.startsWith("#")) {
			finishEntry();
			continue;
		}

		if (line.startsWith("msgid ")) {
			finishEntry();
			currentEntry = {
				firstObsoleteLine,
				line: lineNumber,
				msgid: decodePoQuoted(line.slice(6).trim()),
				readingMsgid: true,
			};
			continue;
		}

		if (line.startsWith('"') && currentEntry?.readingMsgid) {
			currentEntry.msgid += decodePoQuoted(line.trim());
			continue;
		}

		if (currentEntry) {
			currentEntry.readingMsgid = false;
		}
	}

	finishEntry();

	return violations;
}

function assertPoCatalogOrdering(root) {
	const languagesDir = fromRoot(root, "languages");
	if (!existsSync(languagesDir)) {
		return;
	}

	const poFiles = readdirSync(languagesDir)
		.filter((entry) => entry.endsWith(".po"))
		.sort();

	for (const file of poFiles) {
		const relPath = `languages/${file}`;
		const violations = findPoActiveEntriesAfterObsoleteBlock(
			readFileSync(fromRoot(root, relPath), "utf8"),
		);
		if (violations.length) {
			throw new Error(
				[
					`${relPath} has active msgid entry/entries after the obsolete #~ block starting at line ${violations[0].firstObsoleteLine} (place active entries before obsolete #~ entries):`,
					...violations.map(({ line, msgid }) => `- line ${line}: ${msgid}`),
				].join("\n"),
			);
		}
	}
}

function assertPoCoversPot(root) {
	const potEntries = parsePoEntries(fromRoot(root, potPath)).filter(
		(entry) => "" !== entry.msgid,
	);
	const poEntries = parsePoEntries(fromRoot(root, zhPoPath));
	const poByKey = new Map(poEntries.map((entry) => [entryKey(entry), entry]));
	const missing = [];
	const untranslated = [];
	const fuzzy = [];

	assertPoHeaders(poEntries);
	const pluralCount = Number(
		poHeaderValue(poEntries, "Plural-Forms").match(
			/(?:^|;\s*)nplurals=(\d+)/,
		)?.[1],
	);
	if (!Number.isInteger(pluralCount) || pluralCount < 1) {
		throw new Error(
			"languages/easymde-zh_CN.po has an invalid Plural-Forms nplurals value.",
		);
	}

	potEntries.forEach((potEntry) => {
		const poEntry = poByKey.get(entryKey(potEntry));

		if (!poEntry) {
			missing.push(potEntry.msgid);
			return;
		}

		if (hasPoFlag(poEntry, "fuzzy")) {
			fuzzy.push(potEntry.msgid);
			return;
		}

		if (potEntry.msgidPlural) {
			if (
				!poEntry.msgstr ||
				Array.from({ length: pluralCount }, (_, index) => index).some(
					(index) => !poEntry.msgstr[index],
				)
			) {
				untranslated.push(potEntry.msgid);
			}
			return;
		}

		if (!poEntry.msgstr || !poEntry.msgstr[0]) {
			untranslated.push(potEntry.msgid);
		}
	});

	if (missing.length || untranslated.length || fuzzy.length) {
		throw new Error(
			[
				"languages/easymde-zh_CN.po must cover all POT messages.",
				...missing.map((msgid) => `- missing: ${msgid}`),
				...fuzzy.map((msgid) => `- fuzzy: ${msgid}`),
				...untranslated.map((msgid) => `- untranslated: ${msgid}`),
			].join("\n"),
		);
	}

	const placeholderMismatches = findPoPlaceholderMismatches(
		poEntries,
		pluralCount,
	);
	if (placeholderMismatches.length) {
		throw new Error(
			[
				"languages/easymde-zh_CN.po has printf placeholder mismatches:",
				...placeholderMismatches.map((mismatch) => `- ${mismatch}`),
			].join("\n"),
		);
	}
}

function assertFileExists(root, path) {
	if (!existsSync(fromRoot(root, path))) {
		throw new Error(`Missing required i18n file: ${path}`);
	}
}

function assertPotCurrent(root) {
	const tempDir = mkdtempSync(join(tmpdir(), "easymde-i18n-check-"));
	const tempPot = join(tempDir, "easymde.pot");

	try {
		makePot({ root, output: tempPot });

		const expected = readFileSync(tempPot, "utf8");
		const actual = readFileSync(fromRoot(root, potPath), "utf8");

		if (actual !== expected) {
			throw new Error(`${potPath} is out of date. Run npm run i18n:make-pot.`);
		}
	} finally {
		rmSync(tempDir, { recursive: true, force: true });
	}
}

export function compileMo(options = {}) {
	const root = options.root || defaultRoot;
	const output = options.output || fromRoot(root, zhMoPath);

	requireCommand("msgfmt");
	run(
		"msgfmt",
		["--check", "--check-header", "-o", output, fromRoot(root, zhPoPath)],
		{ cwd: root },
	);
}

function poHeader(entries) {
	return entries.find((entry) => "" === entry.msgid)?.msgstr?.[0] || "";
}

function poHeaderValue(entries, name) {
	const match = poHeader(entries).match(new RegExp(`^${name}:\\s*(.+)$`, "m"));
	if (!match?.[1]) throw new Error(`Missing PO header: ${name}`);
	return match[1].trim();
}

function jsPotEntries(root) {
	const tempDir = mkdtempSync(join(tmpdir(), "easymde-js-pot-"));
	const output = join(tempDir, "messages.pot");
	try {
		if (!makeJsPot(root, output)) return [];
		return parsePoEntries(output).filter((entry) => "" !== entry.msgid);
	} finally {
		rmSync(tempDir, { recursive: true, force: true });
	}
}

export function compileJsCatalog(options = {}) {
	const root = options.root || defaultRoot;
	const output = options.output || fromRoot(root, zhJsPath);
	const sourceEntries = jsPotEntries(root);
	const poEntries = parsePoEntries(fromRoot(root, zhPoPath));
	const poByKey = new Map(poEntries.map((entry) => [entryKey(entry), entry]));
	const messages = {
		"": {
			domain: textDomain,
			lang: poHeaderValue(poEntries, "Language"),
			"plural-forms": poHeaderValue(poEntries, "Plural-Forms"),
		},
	};

	sourceEntries.forEach((sourceEntry) => {
		const translated = poByKey.get(entryKey(sourceEntry));
		const values = translated?.msgstr
			? Object.keys(translated.msgstr)
					.sort((left, right) => Number(left) - Number(right))
					.map((index) => translated.msgstr[index])
			: [];
		if (!values.length || values.some((value) => !value)) {
			throw new Error(`Missing JavaScript translation: ${sourceEntry.msgid}`);
		}
		messages[
			sourceEntry.msgctxt
				? `${sourceEntry.msgctxt}\u0004${sourceEntry.msgid}`
				: sourceEntry.msgid
		] = values;
	});

	const catalog = {
		"translation-revision-date": poHeaderValue(poEntries, "PO-Revision-Date"),
		generator: "EasyMDE i18n script",
		source: jsSourceFiles.join(","),
		domain: textDomain,
		locale_data: { [textDomain]: messages },
	};
	writeFileSync(output, `${JSON.stringify(catalog, null, 2)}\n`);
}

function assertMoCurrent(root) {
	const tempDir = mkdtempSync(join(tmpdir(), "easymde-mo-check-"));
	const tempMo = join(tempDir, "easymde-zh_CN.mo");

	try {
		compileMo({ root, output: tempMo });

		const expected = readFileSync(tempMo);
		const actual = readFileSync(fromRoot(root, zhMoPath));

		if (!actual.length) {
			throw new Error(`${zhMoPath} is empty.`);
		}

		if (0 !== Buffer.compare(actual, expected)) {
			throw new Error(`${zhMoPath} is out of date. Run npm run i18n:compile.`);
		}
	} finally {
		rmSync(tempDir, { recursive: true, force: true });
	}
}

function assertJsCatalogCurrent(root) {
	const tempDir = mkdtempSync(join(tmpdir(), "easymde-js-i18n-check-"));
	const output = join(tempDir, "catalog.json");
	try {
		compileJsCatalog({ root, output });
		if (
			readFileSync(output, "utf8") !==
			readFileSync(fromRoot(root, zhJsPath), "utf8")
		) {
			throw new Error(`${zhJsPath} is out of date. Run npm run i18n:compile.`);
		}
	} finally {
		rmSync(tempDir, { recursive: true, force: true });
	}
}

export function checkI18n(options = {}) {
	const root = options.root || defaultRoot;

	[potPath, zhPoPath, zhMoPath, zhJsPath].forEach((path) =>
		assertFileExists(root, path),
	);
	requireCommand("msgfmt");
	assertPotCurrent(root);
	run(
		"msgfmt",
		["--check", "--check-header", "-o", "/dev/null", fromRoot(root, zhPoPath)],
		{ cwd: root },
	);
	assertPoCatalogOrdering(root);
	assertPoCoversPot(root);
	assertMoCurrent(root);
	assertJsCatalogCurrent(root);
}

function parseCliOptions(argv) {
	const options = {
		command: argv[0] || "check",
	};

	for (let index = 1; index < argv.length; index += 1) {
		if ("--root" === argv[index] && argv[index + 1]) {
			options.root = argv[index + 1];
			index += 1;
		}
	}

	return options;
}

if (
	process.argv[1] &&
	import.meta.url === pathToFileURL(process.argv[1]).href
) {
	try {
		const options = parseCliOptions(process.argv.slice(2));
		const root = options.root || defaultRoot;

		if ("make-pot" === options.command) {
			makePot({ root });
			console.log(`Updated ${relative(root, fromRoot(root, potPath))}`);
		} else if ("compile" === options.command) {
			compileMo({ root });
			compileJsCatalog({ root });
			console.log(
				`Compiled ${relative(root, fromRoot(root, zhMoPath))} and ${relative(
					root,
					fromRoot(root, zhJsPath),
				)}`,
			);
		} else if ("check" === options.command) {
			checkI18n({ root });
			console.log("EasyMDE i18n files are current.");
		} else {
			throw new Error(`Unknown i18n command: ${options.command}`);
		}
	} catch (error) {
		console.error(error.message);
		process.exit(1);
	}
}
