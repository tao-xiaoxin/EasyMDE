import assert from "node:assert/strict";
import {
	existsSync,
	mkdirSync,
	mkdtempSync,
	readdirSync,
	readFileSync,
	rmSync,
	statSync,
	writeFileSync,
} from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { spawnSync } from "node:child_process";
import test from "node:test";

import {
	checkI18n,
	collectPhpSourceFiles,
	compileJsCatalog,
	compileMo,
	discoverJsI18nImporters,
	extractPrintfPlaceholders,
	findPoActiveEntriesAfterObsoleteBlock,
	findPoPlaceholderMismatches,
	hasRuntimeWordPressI18nImport,
	makePot,
	managedJsCatalogs,
	normalizePotSourceReferences,
	parsePoEntries,
	validateJsI18nCalls,
	validateJsI18nSources,
} from "../../scripts/i18n.mjs";

const repoRoot = new URL("../..", import.meta.url).pathname;
const productionRoots = [
	"easymde.php",
	"includes",
	"src",
	"templates",
	"frontend/src",
];
const translationFunctions = [
	"__",
	"_e",
	"_x",
	"_ex",
	"_n",
	"_nx",
	"esc_html__",
	"esc_html_e",
	"esc_html_x",
	"esc_attr__",
	"esc_attr_e",
	"esc_attr_x",
];

function collectFiles(path, predicate, files = []) {
	const absolute = join(repoRoot, path);

	if (!existsSync(absolute)) {
		return files;
	}

	if (statSync(absolute).isFile()) {
		if (predicate(absolute)) {
			files.push(absolute);
		}
		return files;
	}

	readdirSync(absolute).forEach((entry) => {
		collectFiles(join(path, entry), predicate, files);
	});

	return files;
}

function isProductionTextFile(file) {
	const normalized = file.replaceAll("\\", "/");
	if (normalized.includes("/frontend/src/test/")) {
		return false;
	}
	if (/(?:\.(?:test|spec)|-test-harness|\.test-harness)\.(?:ts|tsx|js|jsx)$/.test(normalized)) {
		return false;
	}
	return /\.(?:php|js|ts|tsx)$/.test(normalized);
}

function productionText() {
	return productionRoots
		.flatMap((root) => collectFiles(root, isProductionTextFile))
		.map((file) => readFileSync(file, "utf8"))
		.join("\n");
}

function sourceSlice(file, marker) {
	const source = readFileSync(join(repoRoot, file), "utf8");
	const index = source.indexOf(marker);

	assert.notEqual(index, -1, `${marker} not found in ${file}`);

	return source.slice(index);
}

function sourceBetween(file, startMarker, endMarker) {
	const source = readFileSync(join(repoRoot, file), "utf8");
	const start = source.indexOf(startMarker);
	assert.notEqual(start, -1, `${startMarker} not found in ${file}`);

	const contentStart = start + startMarker.length;
	if (!endMarker) {
		return source.slice(contentStart);
	}

	const end = source.indexOf(endMarker, contentStart);
	assert.notEqual(
		end,
		-1,
		`${endMarker} not found after ${startMarker} in ${file}`,
	);

	return source.slice(contentStart, end);
}

function phpMethodBody(file, methodSignature) {
	const source = readFileSync(join(repoRoot, file), "utf8");
	const start = source.indexOf(methodSignature);
	assert.notEqual(start, -1, `${methodSignature} not found in ${file}`);
	const nextMethod = source.indexOf(
		"\n\tpublic ",
		start + methodSignature.length,
	);
	const nextPrivate = source.indexOf(
		"\n\tprivate ",
		start + methodSignature.length,
	);
	const boundaries = [nextMethod, nextPrivate].filter((idx) => idx !== -1);
	const end = boundaries.length ? Math.min(...boundaries) : source.length;
	return source.slice(start, end);
}

function makeTempRoot() {
	return mkdtempSync(join(tmpdir(), "easymde-i18n-"));
}

function writeText(root, path, content) {
	const target = join(root, path);
	mkdirSync(dirname(target), { recursive: true });
	writeFileSync(target, content);
}

function phpStringKeys(source) {
	return new Set(
		[...source.matchAll(/'([A-Za-z][A-Za-z0-9]*)'\s*=>/g)].map(
			(match) => match[1],
		),
	);
}

function tsQuotedStringKeys(source) {
	return new Set(
		[...source.matchAll(/['"]([A-Za-z][A-Za-z0-9]*)['"]/g)].map(
			(match) => match[1],
		),
	);
}

function tsObjectLiteralPropertyKeys(source) {
	return new Set(
		[...source.matchAll(/\b([A-Za-z][A-Za-z0-9]*)\s*:/g)].map(
			(match) => match[1],
		),
	);
}

function assertKeyParity(label, phpKeys, tsKeys, allowedPhpOrphans = new Set()) {
	assert.ok(phpKeys.size > 0, `${label}: PHP string key set must be non-empty`);
	assert.ok(tsKeys.size > 0, `${label}: TS string key set must be non-empty`);

	const missingInPhp = [...tsKeys].filter((key) => !phpKeys.has(key)).sort();
	const orphanedInPhp = [...phpKeys]
		.filter((key) => !tsKeys.has(key) && !allowedPhpOrphans.has(key))
		.sort();

	assert.deepEqual(
		missingInPhp,
		[],
		`${label}: TS bootstrap keys missing in PHP`,
	);
	assert.deepEqual(
		orphanedInPhp,
		[],
		`${label}: unexpected orphaned PHP string keys`,
	);
}

function jsFrontendStringKeys() {
	const keys = new Set();

	collectFiles(
		"frontend/src/integrations/preview-runtime",
		(file) => file.endsWith(".ts") && !file.endsWith(".test.ts"),
	).forEach((file) => {
		const source = readFileSync(file, "utf8");
		for (const match of source.matchAll(
			/stringValue\(\s*config\s*,\s*['"]([A-Za-z][A-Za-z0-9]*)['"]/g,
		)) {
			keys.add(match[1]);
		}
	});

	collectFiles(
		"frontend/src/integrations/browser/code-copy",
		(file) => file.endsWith(".ts") && !file.endsWith(".test.ts"),
	).forEach((file) => {
		const source = readFileSync(file, "utf8");
		for (const match of source.matchAll(
			/requiredString\(\s*config\s*,\s*['"]([A-Za-z][A-Za-z0-9]*)['"]/g,
		)) {
			keys.add(match[1]);
		}
	});

	return keys;
}

function findFileScopePhpGettextCalls(source, file = "source.php") {
	const topLevelChunks = [];
	let currentChunk = "";
	let depth = 0;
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
		if ("#" === ch && "[" !== next) {
			index += 1;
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
			index = Math.min(source.length, index + 2);
			if (0 === depth) {
				currentChunk += " ";
			}
			continue;
		}
		if ("<" === ch && "<" === next && "<" === source[index + 2]) {
			const rest = source.slice(index + 3);
			const heredocMatch = rest.match(/^[ \t]*(['"]?)([A-Za-z_][A-Za-z0-9_]*)\1[ \t]*\r?\n/);
			if (heredocMatch) {
				const tag = heredocMatch[2];
				index += 3 + heredocMatch[0].length;
				const closePattern = new RegExp(`^[ \\t]*${tag}(?:;|\\r?\\n|$)`, "m");
				const closeMatch = source.slice(index).match(closePattern);
				if (closeMatch) {
					index += closeMatch.index + closeMatch[0].length;
				} else {
					index = source.length;
				}
				if (0 === depth) {
					currentChunk += " ";
				}
				continue;
			}
		}
		if ("'" === ch || '"' === ch) {
			const quote = ch;
			const start = index;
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
			if (0 === depth) {
				currentChunk += source.slice(start, index);
			}
			continue;
		}
		if ("{" === ch) {
			if (0 === depth && currentChunk.length > 0) {
				topLevelChunks.push(currentChunk);
				currentChunk = "";
			}
			depth += 1;
			index += 1;
			continue;
		}
		if ("}" === ch) {
			depth = Math.max(0, depth - 1);
			index += 1;
			continue;
		}

		if (0 === depth) {
			currentChunk += ch;
		}
		index += 1;
	}

	if (currentChunk.length > 0) {
		topLevelChunks.push(currentChunk);
	}

	const topLevel = topLevelChunks.join("\n");
	return [...topLevel.matchAll(phpTranslationCallPattern())].map(
		(match) => `${file}: ${match[1]}(${match[2].replace(/\s+/g, " ")})`,
	);
}

test("POT source references normalize Windows path separators", () => {
	assert.equal(
		normalizePotSourceReferences(
			'#: src\\Admin\\Editor.php:18 templates\\admin\\editor.php:7\nmsgid "Editor"\n',
		),
		'#: src/Admin/Editor.php:18 templates/admin/editor.php:7\nmsgid "Editor"\n',
	);
});

function phpTranslationCallPattern() {
	const singleQuoted = "'(?:\\\\.|[^'\\\\])*'";
	const doubleQuoted = '"(?:\\\\.|[^"\\\\])*"';
	const nonParen = "[^()'\"]+";
	const shallowParen = "\\([^()]*\\)";
	const argumentChunk = `(?:${singleQuoted}|${doubleQuoted}|${shallowParen}|${nonParen})*?`;

	return new RegExp(
		`(?<![A-Za-z0-9_])(${translationFunctions.join("|")})\\s*\\((${argumentChunk})\\)`,
		"gs",
	);
}

function decodePhpStringLiteral(value) {
	if (!value || value.length < 2) {
		return "";
	}

	return value.slice(1, -1).replace(/\\(['"\\])/g, "$1");
}

function phpStringArguments(source) {
	return [...source.matchAll(/'(?:\\.|[^'\\])*'|"(?:\\.|[^"\\])*"/g)].map(
		(match) => decodePhpStringLiteral(match[0]),
	);
}

function expectedTextDomainArgumentIndex(functionName) {
	if (["_x", "_ex", "esc_html_x", "esc_attr_x"].includes(functionName)) {
		return 2;
	}

	if (["_n"].includes(functionName)) {
		return 2;
	}

	if (["_nx"].includes(functionName)) {
		return 4;
	}

	return 1;
}

function phpTranslationDomainOffenders(source, file = "source.php") {
	const offenders = [];

	for (const match of source.matchAll(phpTranslationCallPattern())) {
		const stringArguments = phpStringArguments(match[2]);
		const domainIndex = expectedTextDomainArgumentIndex(match[1]);

		if ("easymde" !== stringArguments[domainIndex]) {
			offenders.push(`${file}: ${match[1]}(${match[2].replace(/\s+/g, " ")})`);
		}
	}

	return offenders;
}

test("legacy runtime translations are not loaded from production code", () => {
	assert.equal(
		existsSync(join(repoRoot, "src/Support/LegacyTranslations.php")),
		false,
	);

	const source = productionText();

	assert.equal(source.includes("LegacyTranslations"), false);
	assert.equal(source.includes("gettext_easymde"), false);
	assert.equal(source.includes("translate_simplified_chinese"), false);
});

test("PHP translation calls use the EasyMDE text domain", () => {
	const offenders = [];

	collectPhpSourceFiles(repoRoot).forEach((file) => {
		const source = readFileSync(join(repoRoot, file), "utf8");
		offenders.push(...phpTranslationDomainOffenders(source, file));
	});

	assert.deepEqual(offenders, []);
});

test("theme registry labels use English source messages", () => {
	const registryFiles = [
		"src/Theme/ArticleThemeRegistry.php",
		"src/Theme/CodeThemeRegistry.php",
	];
	const nonEnglishLabels = [];

	for (const file of registryFiles) {
		const source = readFileSync(join(repoRoot, file), "utf8");
		const labels = [...source.matchAll(phpTranslationCallPattern())]
			.filter((match) => "__" === match[1])
			.map((match) => phpStringArguments(match[2])[0]);

		assert.ok(labels.length > 0, `${file} should expose translated labels`);
		for (const label of labels) {
			if (/[^\x20-\x7e]/u.test(label)) {
				nonEnglishLabels.push(`${file}: ${label}`);
			}
		}
	}

	assert.deepEqual(nonEnglishLabels, []);
});

test("PHP translation domain check matches real gettext calls", () => {
	const source = [
		"<?php",
		"__('Foo', 'easymde');",
		"_x('Foo', 'context', 'easymde');",
		"esc_html__('Foo', 'easymde');",
		"__('Invalid shortcut value for %1$s (%2$s).', 'easymde');",
		"__('easymde literal text', 'wrong-domain');",
		"__('Foo', 'wrong-domain');",
	].join("\n");

	const matches = [...source.matchAll(phpTranslationCallPattern())].map(
		(match) => [match[1], match[2]],
	);

	assert.deepEqual(matches, [
		["__", "'Foo', 'easymde'"],
		["_x", "'Foo', 'context', 'easymde'"],
		["esc_html__", "'Foo', 'easymde'"],
		["__", "'Invalid shortcut value for %1$s (%2$s).', 'easymde'"],
		["__", "'easymde literal text', 'wrong-domain'"],
		["__", "'Foo', 'wrong-domain'"],
	]);
	assert.deepEqual(phpTranslationDomainOffenders(source, "fixture.php"), [
		"fixture.php: __('easymde literal text', 'wrong-domain')",
		"fixture.php: __('Foo', 'wrong-domain')",
	]);
});

test("PHP-injected string config covers JavaScript user-facing string reads", () => {
	// 1. Public frontend bootstrap strings.
	const frontendPhpKeys = phpStringKeys(
		sourceBetween(
			"src/Frontend/FrontendAssets.php",
			"'strings'    => array(",
			"\n\t\t\t\t),",
		),
	);
	const frontendJsKeys = jsFrontendStringKeys();
	assertKeyParity("public frontend strings", frontendPhpKeys, frontendJsKeys);

	// 2. AdminEditorStrings::get_strings() keys are completely consumed by AdminAssets & get_context_menu_strings().
	const adminStringsPhpKeys = phpStringKeys(
		phpMethodBody(
			"src/Admin/AdminEditorStrings.php",
			"public static function get_strings()",
		),
	);
	const adminAssetsSource = readFileSync(
		join(repoRoot, "src/Admin/AdminAssets.php"),
		"utf8",
	);
	const contextMenuPhpBody = phpMethodBody(
		"src/Admin/AdminEditorStrings.php",
		"public static function get_context_menu_strings(",
	);
	const adminStringsConsumed = new Set([
		...[...adminAssetsSource.matchAll(/\$strings\['([A-Za-z][A-Za-z0-9]*)'\]/g)].map(
			(match) => match[1],
		),
		...[...contextMenuPhpBody.matchAll(/\$strings\['([A-Za-z][A-Za-z0-9]*)'\]/g)].map(
			(match) => match[1],
		),
	]);
	assertKeyParity(
		"AdminEditorStrings::get_strings() consumption",
		adminStringsPhpKeys,
		adminStringsConsumed,
	);

	// 3. Context menu strings parity.
	assertKeyParity(
		"contextMenu strings",
		phpStringKeys(contextMenuPhpBody),
		tsQuotedStringKeys(
			sourceBetween(
				"frontend/src/contracts/bootstrap/editor-root-bootstrap.ts",
				"const keys: ReadonlyArray<keyof EditorContextMenuBootstrapStrings> = [",
				"];",
			),
		),
	);

	// 4. Immersive editor strings parity.
	assertKeyParity(
		"immersiveStrings",
		phpStringKeys(
			phpMethodBody(
				"src/Admin/AdminEditorStrings.php",
				"public static function get_immersive_strings(",
			),
		),
		tsQuotedStringKeys(
			sourceBetween(
				"frontend/src/contracts/bootstrap/editor-root-bootstrap.ts",
				"immersiveStrings: Object.fromEntries(",
				"].map(",
			),
		),
	);

	// 5. Custom CSS dialog strings & variable IDs parity.
	assertKeyParity(
		"customCssDialog strings",
		phpStringKeys(
			phpMethodBody(
				"src/Admin/AdminEditorStrings.php",
				"public static function get_custom_css_dialog_strings()",
			),
		),
		tsQuotedStringKeys(
			sourceBetween(
				"frontend/src/contracts/bootstrap/appearance-bootstrap.ts",
				"const CUSTOM_CSS_DIALOG_STRING_KEYS = [",
				"] as const;",
			),
		),
	);
	const customCssVarPhpIds = new Set(
		[
			...phpMethodBody(
				"src/Admin/AdminEditorStrings.php",
				"public static function get_custom_css_variables()",
			).matchAll(/'id'\s*=>\s*'([A-Za-z][A-Za-z0-9]*)'/g),
		].map((match) => match[1]),
	);
	assertKeyParity(
		"customCssVariables IDs",
		customCssVarPhpIds,
		tsQuotedStringKeys(
			sourceBetween(
				"frontend/src/contracts/bootstrap/appearance-bootstrap.ts",
				"export const CUSTOM_CSS_VARIABLE_IDS = [",
				"] as const;",
			),
		),
	);

	// 6. EditorRoot bootstrap sub-section strings parity against TS bootstrap contracts.
	assertKeyParity(
		"document.strings",
		phpStringKeys(
			sourceBetween(
				"src/Admin/AdminAssets.php",
				"'document'                      => array(",
				"'appearance'",
			).split("'strings'")[1],
		),
		new Set(["editorLabel"]),
	);
	const appearancePhpStrings = phpStringKeys(
		sourceBetween(
			"src/Admin/AdminAssets.php",
			"'appearance'                    => array(",
			"'fonts'",
		).split("'strings'")[1],
	);
	appearancePhpStrings.delete("customCssDialog");
	assertKeyParity(
		"appearance.strings",
		appearancePhpStrings,
		tsQuotedStringKeys(
			sourceBetween(
				"frontend/src/contracts/bootstrap/appearance-bootstrap.ts",
				"    'customCssDialog'\n  >> = [",
				"];",
			),
		),
	);
	assertKeyParity(
		"fonts.strings",
		phpStringKeys(
			sourceBetween(
				"src/Admin/AdminAssets.php",
				"'fonts'                         => array(",
				"'imageUpload'",
			).split("'strings'")[1],
		),
		tsObjectLiteralPropertyKeys(
			sourceBetween(
				"frontend/src/contracts/bootstrap/font-controls-bootstrap.ts",
				"function parseStrings(value: unknown): FontControlsStrings {",
				"};",
			).split("return {")[1],
		),
	);
	assertKeyParity(
		"imageUpload.strings",
		phpStringKeys(
			sourceBetween(
				"src/Admin/AdminAssets.php",
				"'imageUpload'                   => array(",
				"'settings'",
			).split("'strings'")[1],
		),
		tsObjectLiteralPropertyKeys(
			sourceBetween(
				"frontend/src/contracts/bootstrap/image-upload-bootstrap.ts",
				"strings: {",
				"},",
			),
		),
	);
	assertKeyParity(
		"layout.status strings",
		phpStringKeys(
			sourceBetween(
				"src/Admin/AdminAssets.php",
				"'layout'                        => array(",
				"'localDrafts'",
			).split("'status'")[1],
		),
		tsObjectLiteralPropertyKeys(
			sourceBetween(
				"frontend/src/contracts/bootstrap/editor-layout-bootstrap.ts",
				"status: Readonly<{",
				"}>;",
			),
		),
	);
	assertKeyParity(
		"localDrafts.strings",
		phpStringKeys(
			sourceBetween(
				"src/Admin/AdminAssets.php",
				"'localDrafts'                   => array(",
				"'mediaPicker'",
			).split("'strings'")[1],
		),
		tsObjectLiteralPropertyKeys(
			sourceBetween(
				"frontend/src/contracts/bootstrap/local-drafts-bootstrap.ts",
				"strings: {",
				"},",
			),
		),
	);
	const mediaPickerPhpStrings = new Set(
		[
			...phpStringKeys(
				sourceBetween(
					"src/Admin/AdminAssets.php",
					"'mediaPicker'                   => array(",
					"'preview'",
				),
			),
		].filter((key) =>
			["defaultAlt", "insertMedia", "placeholderAlt"].includes(key),
		),
	);
	const mediaPickerTsStrings = new Set(
		[
			...sourceBetween(
				"frontend/src/contracts/bootstrap/media-picker-bootstrap.ts",
				"export function parseMediaPickerBootstrap",
				"",
			).matchAll(/stringValue\(\s*bootstrap\.([A-Za-z][A-Za-z0-9]*)\s*\)/g),
		].map((match) => match[1]),
	);
	assertKeyParity(
		"mediaPicker strings",
		mediaPickerPhpStrings,
		mediaPickerTsStrings,
	);
	assertKeyParity(
		"preview.messages",
		phpStringKeys(
			sourceBetween(
				"src/Admin/AdminAssets.php",
				"'messages'  => array(",
				"\n\t\t\t\t),",
			),
		),
		tsObjectLiteralPropertyKeys(
			sourceBetween(
				"frontend/src/contracts/bootstrap/editor-root-bootstrap.ts",
				"messages: {",
				"},",
			),
		),
	);
	assertKeyParity(
		"previewEnhancement.strings",
		phpStringKeys(
			sourceBetween(
				"src/Admin/AdminAssets.php",
				"'previewEnhancement'            => array(",
				"'toolbar'",
			).split("'strings'")[1],
		),
		tsObjectLiteralPropertyKeys(
			sourceBetween(
				"frontend/src/contracts/bootstrap/preview-enhancement-bootstrap.ts",
				"strings: {",
				"    }",
			),
		),
	);
	assertKeyParity(
		"toolbar.strings",
		phpStringKeys(
			sourceBetween(
				"src/Admin/AdminAssets.php",
				"'toolbar'                       => array(",
				"'wechatExport'",
			).split("'strings'")[1],
		),
		new Set(
			[
				...sourceBetween(
					"frontend/src/contracts/bootstrap/toolbar-bootstrap.ts",
					"export function parseToolbarBootstrap",
					"",
				).matchAll(/strings\.([A-Za-z][A-Za-z0-9]*)/g),
			].map((match) => match[1]),
		),
	);
	assertKeyParity(
		"wechatExport.strings",
		phpStringKeys(
			sourceBetween(
				"src/Admin/AdminAssets.php",
				"'wechatExport'                  => array(",
				"\n\t\t\t'strings'                       => array(",
			).split("'strings'")[1],
		),
		tsObjectLiteralPropertyKeys(
			sourceBetween(
				"frontend/src/contracts/bootstrap/wechat-export-bootstrap.ts",
				"strings: {",
				"},",
			),
		),
	);
	const rootLabelPhpKeys = phpStringKeys(
		sourceBetween(
			"src/Admin/AdminAssets.php",
			"\n\t\t\t'strings'                       => array(",
			"'wordpress'",
		),
	);
	rootLabelPhpKeys.delete("contextMenu");
	rootLabelPhpKeys.delete("immersive");
	assertKeyParity(
		"editorRoot.labels",
		rootLabelPhpKeys,
		tsObjectLiteralPropertyKeys(
			sourceBetween(
				"frontend/src/contracts/bootstrap/editor-root-bootstrap.ts",
				"labels: {",
				"},",
			),
		),
	);

	// 7. SettingsCenterStrings::get() vs SETTINGS_CENTER_STRING_KEYS.
	// Pre-existing unused PHP keys grandfathered as a shrinking-only ratchet;
	// adding any new orphaned key or omitting any TS key fails immediately.
	const grandfatheredSettingsOrphans = new Set([
		"aboutActionPendingNotice",
		"aboutConfigurationStatus",
		"aboutStatusNormal",
		"backupEnabled",
		"backupService",
		"closeAboutFeedback",
		"codeLineNumbers",
		"domain",
		"editingMode",
		"image",
		"link",
		"math",
		"publishVisibility",
		"save",
		"service",
		"statusBarMode",
	]);
	assertKeyParity(
		"SettingsCenterStrings::get()",
		phpStringKeys(
			phpMethodBody(
				"src/Admin/SettingsCenterStrings.php",
				"public static function get()",
			),
		),
		tsQuotedStringKeys(
			sourceBetween(
				"frontend/src/contracts/bootstrap/settings-center-string-keys.ts",
				"export const SETTINGS_CENTER_STRING_KEYS = [",
				"] as const;",
			),
		),
		grandfatheredSettingsOrphans,
	);
});

test("PHP source files do not invoke gettext at file scope", () => {
	const phpRoots = ["easymde.php", "includes", "src"];
	const phpFiles = phpRoots.flatMap((root) =>
		collectFiles(root, (file) => file.endsWith(".php")),
	);
	assert.ok(phpFiles.length > 0, "expected PHP source files to inspect");

	const offenders = [];
	for (const file of phpFiles) {
		const content = readFileSync(file, "utf8");
		const rel = file.slice(repoRoot.length).replace(/^\/+/, "");
		offenders.push(...findFileScopePhpGettextCalls(content, rel));
	}
	assert.deepEqual(offenders, []);

	// Verify the detector catches top-level gettext while ignoring methods and heredocs.
	const synthetic = [
		"<?php",
		"class Example {",
		"  public function ok() { return __('Inside method', 'easymde'); }",
		"  private function js() {",
		"    return <<<'JS'",
		"    __('Not PHP', 'easymde');",
		"JS;",
		"  }",
		"}",
		"$early = __('File scope call', 'easymde');",
	].join("\n");
	assert.deepEqual(findFileScopePhpGettextCalls(synthetic, "synthetic.php"), [
		"synthetic.php: __('File scope call', 'easymde')",
	]);
});

test("file-scope PHP gettext detector ignores top-level commented examples while catching real calls", () => {
	const commentedOnly = [
		"<?php",
		"// Never call __('example', 'easymde') at file scope.",
		"# Never call _e('hash example', 'easymde') at file scope.",
		"/* Never call esc_html__('block example', 'easymde') at file scope. */",
		"/**",
		" * @example _x('docblock example', 'context', 'easymde')",
		" */",
		"class Example {",
		"  public function ok() { return __('Inside method', 'easymde'); }",
		"}",
		"// Trailing comment __('after class', 'easymde')",
	].join("\n");

	assert.deepEqual(
		findFileScopePhpGettextCalls(commentedOnly, "commented-only.php"),
		[],
	);

	const commentedAndReal = [
		commentedOnly,
		"$early = __('Real file scope call', 'easymde');",
	].join("\n");

	assert.deepEqual(
		findFileScopePhpGettextCalls(commentedAndReal, "commented-and-real.php"),
		["commented-and-real.php: __('Real file scope call', 'easymde')"],
	);
});

test("default toolbar labels do not trigger gettext during plugin construction", () => {
	const mainFile = readFileSync(join(repoRoot, "easymde.php"), "utf8");
	const toolbarDefaults = sourceSlice(
		"src/Support/ToolbarRegistry.php",
		"private function register_default_toolbar_buttons",
	);

	assert.match(
		mainFile,
		/add_action\(\s*'init'\s*,\s*array\(\s*'EasyMDE_Plugin'\s*,\s*'init'\s*\)\s*\)/,
	);
	assert.doesNotMatch(
		mainFile,
		/add_action\(\s*'plugins_loaded'\s*,\s*array\(\s*'EasyMDE_Plugin'\s*,\s*'init'\s*\)\s*\)/,
	);
	assert.doesNotMatch(toolbarDefaults, /(?<![A-Za-z0-9_])__\s*\(/);
	assert.match(toolbarDefaults, /source_label\(\s*'Save post'\s*\)/);
});

test("WordPress i18n verifier reloads text domains compatibly", () => {
	const verifier = readFileSync(
		join(repoRoot, "scripts/verify-wordpress-i18n.php"),
		"utf8",
	);
	const runtimeChecks = sourceSlice(
		"scripts/verify-wordpress-i18n.php",
		"if ( ! defined( 'ABSPATH' ) )",
	);

	assert.match(verifier, /new ReflectionFunction\(\s*'unload_textdomain'\s*\)/);
	assert.match(verifier, /unload_textdomain\(\s*\$domain,\s*true\s*\)/);
	assert.doesNotMatch(runtimeChecks, /unload_textdomain\(\s*'easymde'\s*\)/);
	assert.match(
		runtimeChecks,
		/easymde_verify_i18n_unload_for_reload\(\s*'easymde'\s*\)/,
	);
});

test("gettext catalog files are current and contain real zh_CN translations", () => {
	checkI18n({ root: repoRoot });

	const poEntries = parsePoEntries(
		join(repoRoot, "languages/easymde-zh_CN.po"),
	);
	const settingsCenterEntry = poEntries.find(
		(entry) => "Settings Center" === entry.msgid,
	);
	const noSearchResultsEntry = poEntries.find(
		(entry) => 'No settings related to "%s" were found' === entry.msgid,
	);
	const searchPageDescriptionEntry = poEntries.find(
		(entry) => 'Only settings matching "%s" are shown.' === entry.msgid,
	);
	const noSearchResultsDescriptionEntry = poEntries.find(
		(entry) =>
			"Try a setting name, feature keyword, or service name." === entry.msgid,
	);
	const searchSettingsEntry = poEntries.find(
		(entry) => "Search all settings" === entry.msgid,
	);
	const clearSearchEntry = poEntries.find(
		(entry) => "Clear search" === entry.msgid,
	);
	const qiniuKodoEntry = poEntries.find(
		(entry) => "Qiniu Kodo" === entry.msgid,
	);
	const alibabaCloudOssEntry = poEntries.find(
		(entry) => "Alibaba Cloud OSS" === entry.msgid,
	);
	const tencentCloudCosEntry = poEntries.find(
		(entry) => "Tencent Cloud COS" === entry.msgid,
	);
	const expectedImageHostTranslations = new Map([
		["Storage Bucket", "存储 Bucket"],
		["Custom Endpoint", "自定义 Endpoint"],
		["Viewing Image Domain", "查看图片域名"],
		[
			"Use this domain to generate the image URL returned after upload.",
			"上传成功后，使用此域名生成返回的图片链接。",
		],
		["Upload Failure Retry Count", "上传失败重试次数"],
		[
			"Use the same number of additional attempts after the first failure for the primary and enabled backup image hosts (0–5).",
			"主图床与已启用的备份图床共用相同的失败重试次数，均为首次失败后的额外尝试（0–5 次）。",
		],
		["Backup Storage Bucket", "备份存储 Bucket"],
		["Backup Custom Domain Endpoint", "备份自定义域名 Endpoint"],
		[
			"After the primary image host succeeds, write the same object to backup storage. The upload succeeds only when every enabled destination succeeds.",
			"主图床写入成功后，将同一对象写入备份存储。仅当所有已启用的目标均写入成功时，整次上传才算成功。",
		],
		[
			"For Tencent Cloud COS, enter the complete bucket name in BucketName-APPID format.",
			"腾讯云 COS 请填写完整的存储桶名称，格式为 BucketName-APPID。",
		],
		["Primary and Backup Image Hosts Match", "主备图床目标重复"],
		[
			"Change the backup service, bucket, or endpoint so it does not duplicate the primary upload target.",
			"请修改备份图床的服务、存储桶或端点，避免与主图床使用相同的上传目标。",
		],
		["Revealing…", "正在显示……"],
		["The saved credential could not be revealed.", "无法显示已保存的凭据。"],
		["Upload Verification Status", "上传验证状态"],
		["Backup Upload Verification Status", "备份上传验证状态"],
		["Not Verified", "尚未验证"],
		["Verifying Upload…", "正在验证上传……"],
		["Upload Verified", "上传验证成功"],
		["Settings Changed; Verify Again", "设置已更改，请重新验证"],
		["Last verified: %s", "上次验证：%s"],
		["Verify Upload", "验证上传"],
		["Verify Backup Upload", "验证备份上传"],
		["Upload Verification Succeeded", "上传验证成功"],
		["Upload Verification Failed", "上传验证失败"],
		[
			"The test image was uploaded successfully. The URL below is the address inserted into articles.",
			"测试图片已成功上传。下方链接是插入文章时使用的地址。",
		],
		["No article image URL was created.", "未生成文章图片链接。"],
		[
			"Check the image host configuration, then verify the upload again.",
			"请检查图床配置，然后重新验证上传。",
		],
		[
			"This HTTP image URL may be blocked when an article is viewed over HTTPS.",
			"文章通过 HTTPS 访问时，此 HTTP 图片链接可能会被浏览器拦截。",
		],
		["Uploaded Object Path", "已上传对象路径"],
		["Uploaded Image URL", "已上传图片链接"],
		[
			"Pasted image upload failed after the configured attempts were exhausted. Please try uploading the image again.",
			"粘贴图片上传在配置的重试次数耗尽后失败。请重新上传图片。",
		],
		[
			"Dropped image upload failed after the configured attempts were exhausted. Please try uploading the image again.",
			"拖放图片上传在配置的重试次数耗尽后失败。请重新上传图片。",
		],
	]);
	const removedSettingsMessages = [
		"API Endpoint",
		"Storage Space / Bucket",
		"Custom Domain",
		"Image Fallback Domain",
		"Backup Storage Space / Bucket",
		"Backup Custom Domain",
		"Keep the Same Object Path",
		"Backup Failure Handling",
		"Retry Count",
		"Backup Retry Count",
		"Number of additional attempts after the first backup failure (0–5).",
		"Cloudflare Account ID",
		"Clean Pasted Content",
		"Automatically remove unnecessary formatting when pasting",
		"Smart List Recognition",
		"Convert - or 1. to a list automatically",
		"Default Category Behavior",
		"Do Not Categorize Automatically",
		"Use Current Category",
	];

	assert.equal(settingsCenterEntry.msgstr[0], "配置中心");
	assert.equal(noSearchResultsEntry.msgstr[0], "未找到“%s”相关设置");
	assert.equal(
		searchPageDescriptionEntry.msgstr[0],
		"仅展示与“%s”匹配的配置项。",
	);
	assert.equal(
		noSearchResultsDescriptionEntry.msgstr[0],
		"请尝试设置名称、功能关键词或服务名称。",
	);
	assert.equal(searchSettingsEntry.msgstr[0], "搜索全部设置");
	assert.equal(clearSearchEntry.msgstr[0], "清空搜索");
	assert.equal(qiniuKodoEntry.msgstr[0], "七牛云 Kodo");
	assert.equal(alibabaCloudOssEntry.msgstr[0], "阿里云 OSS");
	assert.equal(tencentCloudCosEntry.msgstr[0], "腾讯云 COS");
	for (const [msgid, translation] of expectedImageHostTranslations) {
		const entry = poEntries.find((candidate) => msgid === candidate.msgid);
		assert.equal(entry?.msgstr[0], translation, msgid);
	}
	for (const msgid of removedSettingsMessages) {
		assert.equal(
			poEntries.some((entry) => msgid === entry.msgid),
			false,
			msgid,
		);
	}
	assert.ok(statSync(join(repoRoot, "languages/easymde-zh_CN.mo")).size > 0);

	const result = spawnSync(
		"msgunfmt",
		[join(repoRoot, "languages/easymde-zh_CN.mo")],
		{
			encoding: "utf8",
		},
	);

	assert.equal(result.status, 0, result.stderr);
	assert.match(result.stdout, /msgid "Settings Center"\nmsgstr "配置中心"/);
	assert.match(
		result.stdout,
		/msgid "No settings related to \\"%s\\" were found"\nmsgstr "未找到“%s”相关设置"/,
	);
});

test("React immersive counters ship one handle-based WordPress Jed catalog", () => {
	const path = join(
		repoRoot,
		"languages/easymde-zh_CN-easymde-admin-editor-toolbar.json",
	);
	assert.equal(existsSync(path), true);
	const catalog = JSON.parse(readFileSync(path, "utf8"));
	const messages = catalog.locale_data?.easymde;

	assert.equal(catalog.domain, "easymde");
	assert.equal(messages?.[""]?.lang, "zh_CN");
	assert.equal(messages?.[""]?.["plural-forms"], "nplurals=1; plural=0;");
	assert.deepEqual(messages?.["%s word"], ["%s 个词"]);
	assert.deepEqual(messages?.["%s character"], ["%s 个字符"]);
	assert.deepEqual(messages?.["About %s minute"], ["约 %s 分钟"]);
	assert.deepEqual(messages?.["%s revision"], ["%s 个修订版本"]);
});

test("removed browser spellcheck setting is absent from runtime docs and catalogs", () => {
	const files = [
		"src/Admin/SettingsPage.php",
		"src/Admin/EditorScreen.php",
		"src/Support/Options.php",
		"templates/admin/settings-center.php",
		"templates/admin/editor-shell.php",
		"README.md",
		"README.en.md",
		"readme.txt",
		"docs/USER_GUIDE.md",
		"languages/easymde.pot",
		"languages/easymde-zh_CN.po",
	];
	const text = files
		.map((file) => readFileSync(join(repoRoot, file), "utf8"))
		.join("\n");

	assert.doesNotMatch(text, /spellcheck_enabled/);
	assert.doesNotMatch(text, /Enable browser spellcheck in the Markdown editor/);
	assert.doesNotMatch(text, /Optional browser spellcheck/i);
	assert.doesNotMatch(text, /Uses the browser spellchecker only/i);
	assert.doesNotMatch(text, /浏览器拼写检查/);
});

test("POT generation preserves UTF-8 message identifiers", () => {
	const root = makeTempRoot();

	try {
		writeText(
			root,
			"easymde.php",
			`<?php
/**
 * Plugin Name: EasyMDE
 * Version: 0.1.8
 */
__('Enter theme name…', 'easymde');
`,
		);
		mkdirSync(join(root, "languages"), { recursive: true });
		makePot({ root });

		const entries = parsePoEntries(join(root, "languages/easymde.pot"));
		assert.ok(entries.some((entry) => "Enter theme name…" === entry.msgid));
		assert.equal(
			entries.some((entry) => "Enter theme name" === entry.msgid),
			false,
		);
	} finally {
		rmSync(root, { recursive: true, force: true });
	}
});

test("POT generation uses portable source reference paths", () => {
	const root = makeTempRoot();

	try {
		writeText(
			root,
			"easymde.php",
			`<?php
/**
 * Plugin Name: EasyMDE
 * Version: 0.1.8
 */
`,
		);
		writeText(
			root,
			"src/Admin/Nested.php",
			"<?php __('Portable reference', 'easymde');\n",
		);
		mkdirSync(join(root, "languages"), { recursive: true });
		makePot({ root });

		const pot = readFileSync(join(root, "languages/easymde.pot"), "utf8");
		assert.match(pot, /^#: src\/Admin\/Nested\.php:1$/m);
		assert.doesNotMatch(pot, /^#: .*\\/m);
	} finally {
		rmSync(root, { recursive: true, force: true });
	}
});

test("POT generation merges duplicate PHP and TypeScript messages", () => {
	const root = makeTempRoot();

	try {
		writeText(
			root,
			"easymde.php",
			`<?php
/**
 * Plugin Name: EasyMDE
 * Version: 0.1.8
 */
_n('%s shared item', '%s shared items', 2, 'easymde');
`,
		);
		writeText(
			root,
			"frontend/src/integrations/wordpress/i18n/create-wordpress-immersive-i18n-port.ts",
			`_n("%s shared item", "%s shared items", 2, "easymde");\n`,
		);
		mkdirSync(join(root, "languages"), { recursive: true });
		makePot({ root });

		const matches = parsePoEntries(join(root, "languages/easymde.pot"))
			.filter((entry) => "%s shared item" === entry.msgid);
		assert.equal(matches.length, 1);
		assert.equal(matches[0].msgidPlural, "%s shared items");
	} finally {
		rmSync(root, { recursive: true, force: true });
	}
});

test("i18n check rejects fuzzy PO entries that msgfmt omits from the MO", () => {
	const root = makeTempRoot();

	try {
		writeText(
			root,
			"easymde.php",
			`<?php
/**
 * Plugin Name: EasyMDE
 * Version: 0.1.7
 */
__('Shortcut settings', 'easymde');
`,
		);
		mkdirSync(join(root, "languages"), { recursive: true });
		makePot({ root });
		writeText(
			root,
			"languages/easymde-zh_CN.po",
			`msgid ""
msgstr ""
"Project-Id-Version: EasyMDE 0.1.7\\n"
"PO-Revision-Date: 2026-07-26 00:00+0000\\n"
"Language: zh_CN\\n"
"MIME-Version: 1.0\\n"
"Content-Type: text/plain; charset=UTF-8\\n"
"Content-Transfer-Encoding: 8bit\\n"
"Plural-Forms: nplurals=1; plural=0;\\n"
"X-Domain: easymde\\n"

#, fuzzy
msgid "Shortcut settings"
msgstr "快捷键设置"
`,
		);
		compileMo({ root });
		compileJsCatalog({ root });

		assert.throws(() => checkI18n({ root }), /fuzzy: Shortcut settings/);
	} finally {
		rmSync(root, { recursive: true, force: true });
	}
});

test("managed JS i18n catalogs match discovered @wordpress/i18n importers and WordPress registration", () => {
	const discovered = discoverJsI18nImporters(repoRoot);
	const mapped = managedJsCatalogs.flatMap((catalog) => catalog.sources);
	assert.ok(discovered.length > 0, "expected at least one @wordpress/i18n importer");
	assert.deepEqual(discovered, [...mapped].sort());

	const adminAssets = readFileSync(
		join(repoRoot, "src/Admin/AdminAssets.php"),
		"utf8",
	);
	const buildRelease = readFileSync(
		join(repoRoot, "scripts/build-release.mjs"),
		"utf8",
	);

	for (const catalog of managedJsCatalogs) {
		assert.ok(
			existsSync(join(repoRoot, catalog.outputPath)),
			`missing compiled catalog ${catalog.outputPath}`,
		);
		assert.ok(
			adminAssets.includes(`'${catalog.handle}'`) &&
				adminAssets.includes("wp_set_script_translations("),
			`expected wp_set_script_translations registration for handle ${catalog.handle}`,
		);
		assert.ok(
			buildRelease.includes(catalog.outputPath),
			`expected build-release.mjs to manage ${catalog.outputPath}`,
		);
	}
});

test("i18n validation rejects unmapped @wordpress/i18n importers under frontend/src", () => {
	const root = makeTempRoot();

	try {
		writeText(
			root,
			"frontend/src/features/example/unmapped.ts",
			`import { __ } from "@wordpress/i18n";\nexport const label = __("Unmapped", "easymde");\n`,
		);

		assert.throws(
			() => validateJsI18nSources(root),
			/Unmapped @wordpress\/i18n source file\(s\)[\s\S]*frontend\/src\/features\/example\/unmapped\.ts/,
		);
	} finally {
		rmSync(root, { recursive: true, force: true });
	}
});

test("hasRuntimeWordPressI18nImport does not misclassify multi-statement value import followed by import type", () => {
	const typeOnlyAfterValueImport = [
		'import { foo } from "./foo";',
		'import type { I18n } from "@wordpress/i18n";',
		"export type MaybeI18n = I18n | null;",
	].join("\n");
	assert.equal(hasRuntimeWordPressI18nImport(typeOnlyAfterValueImport), false);

	const inlineTypeOnlyAfterValueImport = [
		'import { foo } from "./foo"',
		'import { type I18n } from "@wordpress/i18n"',
	].join("\n");
	assert.equal(
		hasRuntimeWordPressI18nImport(inlineTypeOnlyAfterValueImport),
		false,
	);

	const runtimeAfterValueImport = [
		'import { foo } from "./foo";',
		'import { __ } from "@wordpress/i18n";',
	].join("\n");
	assert.equal(hasRuntimeWordPressI18nImport(runtimeAfterValueImport), true);

	const mixedSpecifiersAfterValueImport = [
		'import { foo } from "./foo";',
		'import { type I18n, __ } from "@wordpress/i18n";',
	].join("\n");
	assert.equal(
		hasRuntimeWordPressI18nImport(mixedSpecifiersAfterValueImport),
		true,
	);

	// Import syntax inside string or template literals must not trigger false positives.
	assert.equal(
		hasRuntimeWordPressI18nImport(
			'const example = \'import("@wordpress/i18n")\';\nconst req = `require("@wordpress/i18n")`;',
		),
		false,
	);
	assert.equal(
		hasRuntimeWordPressI18nImport(
			'const mod = await import("@wordpress/i18n");',
		),
		true,
	);

	const root = makeTempRoot();
	try {
		writeText(
			root,
			"frontend/src/features/example/type-only.ts",
			`${typeOnlyAfterValueImport}\n`,
		);
		assert.deepEqual(discoverJsI18nImporters(root), []);
		assert.deepEqual(validateJsI18nSources(root), []);
	} finally {
		rmSync(root, { recursive: true, force: true });
	}
});

test("JS extraction extracts __, _x, _n, and _nx from TypeScript into POT and Jed JSON", () => {
	const root = makeTempRoot();

	try {
		writeText(
			root,
			"easymde.php",
			`<?php
/**
 * Plugin Name: EasyMDE
 * Version: 0.1.9
 */
__('PHP anchor', 'easymde');
`,
		);
		writeText(
			root,
			"frontend/src/integrations/wordpress/i18n/create-wordpress-immersive-i18n-port.ts",
			[
				'import { __, _x, _n, _nx } from "@wordpress/i18n";',
				'export const a = __("Simple JS label", "easymde");',
				'export const b = _x("Open", "toolbar verb", "easymde");',
				'export const c = _n("%s item", "%s items", 2, "easymde");',
				'export const d = _nx("%s note", "%s notes", 2, "editor counter", "easymde");',
			].join("\n"),
		);
		mkdirSync(join(root, "languages"), { recursive: true });
		makePot({ root });

		const entries = parsePoEntries(join(root, "languages/easymde.pot"));
		assert.ok(entries.some((entry) => "Simple JS label" === entry.msgid));
		assert.ok(
			entries.some(
				(entry) => "Open" === entry.msgid && "toolbar verb" === entry.msgctxt,
			),
		);
		assert.ok(
			entries.some(
				(entry) =>
					"%s item" === entry.msgid && "%s items" === entry.msgidPlural,
			),
		);
		assert.ok(
			entries.some(
				(entry) =>
					"%s note" === entry.msgid &&
					"%s notes" === entry.msgidPlural &&
					"editor counter" === entry.msgctxt,
			),
		);
	} finally {
		rmSync(root, { recursive: true, force: true });
	}
});

test("JS i18n static validator rejects dynamic msgid/context, wrong domain, and aliased imports", () => {
	assert.deepEqual(
		validateJsI18nCalls(
			[
				'import { __, _x, _n, _nx } from "@wordpress/i18n";',
				'const regexWithQuote = /\x27/g;',
				'const a = __("Valid", "easymde",);',
				'const b = _x("Open", "button", "easymde");',
				'const c = i18n._n("%s item", "%s items", count, "easymde");',
				'const d = _nx("%s item", "%s items", count, "list", "easymde");',
				"class Example { constructor() {} toString() { return ''; } }",
			].join("\n"),
			"valid.ts",
		),
		[],
	);

	const violations = validateJsI18nCalls(
		[
			'import { __ as translate, _x, _n } from "@wordpress/i18n";',
			'const a = __(dynamicKey, "easymde");',
			'const b = __(`Hello ${name}`, "easymde");',
			'const c = _x("Open", dynamicCtx, "easymde");',
			'const d = _n("%s item", "%s items", count, "wrong-domain");',
		].join("\n"),
		"bad.ts",
	);

	assert.equal(violations.length, 5, violations.join("\n"));
	assert.match(violations[0], /aliased @wordpress\/i18n import/);
	assert.match(violations[1], /argument 1 must be a non-empty string literal/);
	assert.match(violations[2], /argument 1 must be a non-empty string literal/);
	assert.match(violations[3], /argument 2 must be a non-empty string literal/);
	assert.match(violations[4], /domain argument must be literal "easymde"/);
});

test("printf placeholder parity accepts reordered positional placeholders and rejects mismatches", () => {
	assert.deepEqual(
		extractPrintfPlaceholders("Last edited by %1$s on %2$s (100%% ready)"),
		["1$s", "2$s"],
	);
	assert.deepEqual(extractPrintfPlaceholders("Save 50% disk space"), []);

	assert.deepEqual(
		findPoPlaceholderMismatches(
			[
				{
					msgid: "Last edited by %1$s on %2$s",
					msgstr: { 0: "于 %2$s 由 %1$s 最后编辑" },
				},
				{
					msgid: "%s word",
					msgidPlural: "%s words",
					msgstr: { 0: "%s 个词" },
				},
			],
			1,
		),
		[],
	);

	const mismatches = findPoPlaceholderMismatches(
		[
			{
				msgid: "Last edited by %1$s on %2$s",
				msgstr: { 0: "最后由 %1$s 编辑" },
			},
			{
				msgid: "%s items",
				msgstr: { 0: "%d 项" },
			},
			{
				msgid: "%s word",
				msgidPlural: "%s words",
				msgstr: { 0: "多个词" },
			},
		],
		1,
	);
	assert.equal(mismatches.length, 3, mismatches.join("\n"));

	// End-to-end checkI18n rejects a mismatched placeholder in zh_CN.po.
	const root = makeTempRoot();
	try {
		writeText(
			root,
			"easymde.php",
			`<?php
/**
 * Plugin Name: EasyMDE
 * Version: 0.1.9
 */
__('Selected: %s', 'easymde');
`,
		);
		mkdirSync(join(root, "languages"), { recursive: true });
		makePot({ root });
		writeText(
			root,
			"languages/easymde-zh_CN.po",
			`msgid ""
msgstr ""
"Project-Id-Version: EasyMDE 0.1.9\\n"
"PO-Revision-Date: 2026-07-26 00:00+0000\\n"
"Language: zh_CN\\n"
"MIME-Version: 1.0\\n"
"Content-Type: text/plain; charset=UTF-8\\n"
"Content-Transfer-Encoding: 8bit\\n"
"Plural-Forms: nplurals=1; plural=0;\\n"
"X-Domain: easymde\\n"

msgid "Selected: %s"
msgstr "已选"
`,
		);
		compileMo({ root });
		compileJsCatalog({ root });

		assert.throws(
			() => checkI18n({ root }),
			/printf placeholder mismatches[\s\S]*Selected: %s/,
		);
	} finally {
		rmSync(root, { recursive: true, force: true });
	}
});

test("i18n check rejects active PO msgid entries placed after an obsolete #~ block", () => {
	const cleanPo = [
		'msgid ""',
		'msgstr ""',
		'"Language: zh_CN\\n"',
		"",
		'msgid "Active message"',
		'msgstr "活跃消息"',
		"",
		'#~ msgid "Retired message"',
		'#~ msgstr "已移除消息"',
		"",
	].join("\n");
	assert.deepEqual(findPoActiveEntriesAfterObsoleteBlock(cleanPo), []);

	const misorderedPo = [
		'msgid ""',
		'msgstr ""',
		'"Language: zh_CN\\n"',
		"",
		'#~ msgid "Retired message"',
		'#~ msgstr "已移除消息"',
		"",
		'msgid "Appended after obsolete"',
		'msgstr "追加在废弃块之后"',
		"",
		'msgid ""',
		'"Multiline "',
		'"appended entry"',
		'msgstr ""',
		'"多行追加条目"',
		"",
	].join("\n");
	assert.deepEqual(findPoActiveEntriesAfterObsoleteBlock(misorderedPo), [
		{
			firstObsoleteLine: 5,
			line: 8,
			msgid: "Appended after obsolete",
		},
		{
			firstObsoleteLine: 5,
			line: 11,
			msgid: "Multiline appended entry",
		},
	]);

	// End-to-end checkI18n rejects a valid-msgfmt PO when an active msgid appears after #~.
	const root = makeTempRoot();
	try {
		writeText(
			root,
			"easymde.php",
			`<?php
/**
 * Plugin Name: EasyMDE
 * Version: 0.1.9
 */
__('Active after obsolete', 'easymde');
`,
		);
		mkdirSync(join(root, "languages"), { recursive: true });
		makePot({ root });
		writeText(
			root,
			"languages/easymde-zh_CN.po",
			`msgid ""
msgstr ""
"Project-Id-Version: EasyMDE 0.1.9\\n"
"PO-Revision-Date: 2026-07-26 00:00+0000\\n"
"Language: zh_CN\\n"
"MIME-Version: 1.0\\n"
"Content-Type: text/plain; charset=UTF-8\\n"
"Content-Transfer-Encoding: 8bit\\n"
"Plural-Forms: nplurals=1; plural=0;\\n"
"X-Domain: easymde\\n"

#~ msgid "Retired label"
#~ msgstr "已废弃标签"

#: easymde.php:6
msgid "Active after obsolete"
msgstr "废弃块之后的活跃条目"
`,
		);
		compileMo({ root });
		compileJsCatalog({ root });

		assert.throws(
			() => checkI18n({ root }),
			/active msgid entry\/entries after the obsolete #~ block[\s\S]*Active after obsolete/,
		);
	} finally {
		rmSync(root, { recursive: true, force: true });
	}
});
