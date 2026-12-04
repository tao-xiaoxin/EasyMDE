import assert from "node:assert/strict";
import { readdirSync, readFileSync } from "node:fs";
import path from "node:path";
import test from "node:test";
import { fileURLToPath } from "node:url";

const repoRoot = path.dirname(
	path.dirname(path.dirname(fileURLToPath(import.meta.url))),
);
const frontendSrcRoot = path.join(repoRoot, "frontend", "src");

const ALLOWED_IGNORE_WIDTH_SET_ATTRIBUTE_FILES = new Set([
	"frontend/src/integrations/browser/wechat/wechat-list-table-layout.ts",
]);

const ALLOWED_SCROLL_OWNER_MARKER_CALLERS = new Set([
	"frontend/src/integrations/browser/wechat/wechat-list-table-layout.ts",
	"frontend/src/integrations/browser/wechat/wechat-math-vector-portable.ts",
	"frontend/src/integrations/browser/wechat/wechat-png-replacement.ts",
	"frontend/src/integrations/browser/wechat/wechat-portable-content.ts",
	"frontend/src/integrations/browser/wechat/wechat-svg-portable-integration.ts",
]);

const ALLOWED_IGNORE_DARKMODE_SET_ATTRIBUTE_FILES = new Set([
	"frontend/src/integrations/browser/wechat/wechat-heading-after-pseudo-flow.ts",
	"frontend/src/integrations/browser/wechat/wechat-style-policy.ts",
]);

const ALLOWED_DARKMODE_EXEMPTION_CALLERS = new Set([
	"frontend/src/integrations/browser/wechat/wechat-portable-serialization-finalize.ts",
]);

function toPosixRepoPath(absolutePath) {
	return path.relative(repoRoot, absolutePath).split(path.sep).join("/");
}

function walkProductionFrontendFiles(dir) {
	const results = [];
	for (const entry of readdirSync(dir, { withFileTypes: true })) {
		const fullPath = path.join(dir, entry.name);
		if (entry.isDirectory()) {
			results.push(...walkProductionFrontendFiles(fullPath));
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

const productionFiles = walkProductionFrontendFiles(frontendSrcRoot);

test("data-ignore-width writes and scroll-owner callers stay within the exact WeChat allowlist", () => {
	const listTableLayoutPath =
		"frontend/src/integrations/browser/wechat/wechat-list-table-layout.ts";
	const listTableLayoutSource = stripCommentsOnly(
		readFileSync(path.join(repoRoot, listTableLayoutPath), "utf8"),
	);

	assert.match(
		listTableLayoutSource,
		/export\s+const\s+WECHAT_IGNORE_WIDTH_ATTRIBUTE\s*=\s*['"]data-ignore-width['"]\s*;/,
		"WECHAT_IGNORE_WIDTH_ATTRIBUTE must remain pinned to data-ignore-width",
	);

	const setAttrPattern =
		/\.setAttribute\s*\(\s*(?:WECHAT_IGNORE_WIDTH_ATTRIBUTE|["'`]data-ignore-width["'`])\s*,\s*([^)]+)\)/gu;
	const observedSetAttributeFiles = new Set();
	const observedCallerFiles = new Set();
	const violations = [];

	for (const filePath of productionFiles) {
		const relPath = toPosixRepoPath(filePath);
		const code = stripCommentsOnly(readFileSync(filePath, "utf8"));

		for (const match of code.matchAll(setAttrPattern)) {
			const valueArg = match[1].trim();
			if (!ALLOWED_IGNORE_WIDTH_SET_ATTRIBUTE_FILES.has(relPath)) {
				violations.push(`${relPath}: unallowlisted data-ignore-width write (${match[0]})`);
			} else {
				observedSetAttributeFiles.add(relPath);
			}
			if (valueArg !== "''" && valueArg !== '""' && valueArg !== "``") {
				violations.push(
					`${relPath}: data-ignore-width must be written as empty string "", got ${valueArg}`,
				);
			}
		}

		if (
			/\bdataset\.ignoreWidth\s*=/u.test(code) ||
			/data-ignore-width\s*=/u.test(code)
		) {
			violations.push(`${relPath}: raw dataset/markup write to data-ignore-width`);
		}

		if (
			/(?<!function\s)\bmarkWechatOwnedScrollOwner\s*\(/u.test(code)
		) {
			if (!ALLOWED_SCROLL_OWNER_MARKER_CALLERS.has(relPath)) {
				violations.push(
					`${relPath}: unallowlisted caller of markWechatOwnedScrollOwner()`,
				);
			} else {
				observedCallerFiles.add(relPath);
			}
		}
	}

	assert.deepEqual(
		violations,
		[],
		`WeChat data-ignore-width ownership violations:\n${violations.join("\n")}`,
	);
	assert.deepEqual(
		[...ALLOWED_IGNORE_WIDTH_SET_ATTRIBUTE_FILES].filter(
			(file) => !observedSetAttributeFiles.has(file),
		),
		[],
		"Stale entries remain in ALLOWED_IGNORE_WIDTH_SET_ATTRIBUTE_FILES",
	);
	assert.deepEqual(
		[...ALLOWED_SCROLL_OWNER_MARKER_CALLERS].filter(
			(file) => !observedCallerFiles.has(file),
		),
		[],
		"Stale entries remain in ALLOWED_SCROLL_OWNER_MARKER_CALLERS",
	);
});

test('data-ignore-dm writes stay within the exact WeChat allowlist and only emit "text-bg-gradient"', () => {
	const catalogPath =
		"frontend/src/integrations/browser/wechat/wechat-style-policy-catalog.ts";
	const catalogSource = stripCommentsOnly(
		readFileSync(path.join(repoRoot, catalogPath), "utf8"),
	);

	assert.match(
		catalogSource,
		/export\s+const\s+WECHAT_IGNORE_DARKMODE_ATTRIBUTE\s*=\s*["']data-ignore-dm["']\s*;/,
		"WECHAT_IGNORE_DARKMODE_ATTRIBUTE must remain pinned to data-ignore-dm",
	);
	assert.match(
		catalogSource,
		/export\s+const\s+WECHAT_DARKMODE_GRADIENT_EXEMPTION\s*=\s*["']text-bg-gradient["']\s*;/,
		'WECHAT_DARKMODE_GRADIENT_EXEMPTION must remain pinned to "text-bg-gradient"',
	);

	const stylePolicyPath =
		"frontend/src/integrations/browser/wechat/wechat-style-policy.ts";
	const stylePolicySource = stripCommentsOnly(
		readFileSync(path.join(repoRoot, stylePolicyPath), "utf8"),
	);
	assert.match(
		stylePolicySource,
		/export\s+function\s+markWechatGradientDarkmodeExemptions\s*\([\s\S]*?if\s*\(\s*isSvgElement\s*\(\s*element\s*\)\s*\)\s*return;/u,
		"markWechatGradientDarkmodeExemptions must keep excluding SVG elements",
	);

	const setAttrPattern =
		/\.setAttribute\s*\(\s*(?:WECHAT_IGNORE_DARKMODE_ATTRIBUTE|["'`]data-ignore-dm["'`])\s*,\s*([^),]+?)(?:,\s*)?\)/gu;
	const observedSetAttributeFiles = new Set();
	const observedExemptionCallers = new Set();
	const violations = [];

	for (const filePath of productionFiles) {
		const relPath = toPosixRepoPath(filePath);
		const code = stripCommentsOnly(readFileSync(filePath, "utf8"));

		for (const match of code.matchAll(setAttrPattern)) {
			const valueArg = match[1].trim();
			if (!ALLOWED_IGNORE_DARKMODE_SET_ATTRIBUTE_FILES.has(relPath)) {
				violations.push(`${relPath}: unallowlisted data-ignore-dm write (${match[0]})`);
			} else {
				observedSetAttributeFiles.add(relPath);
			}
			if (
				valueArg !== "WECHAT_DARKMODE_GRADIENT_EXEMPTION" &&
				valueArg !== '"text-bg-gradient"' &&
				valueArg !== "'text-bg-gradient'"
			) {
				violations.push(
					`${relPath}: data-ignore-dm may only write "text-bg-gradient", got ${valueArg}`,
				);
			}
		}

		if (
			/\bdataset\.ignoreDm\s*=/u.test(code) ||
			/data-ignore-dm\s*=/u.test(code)
		) {
			violations.push(`${relPath}: raw dataset/markup write to data-ignore-dm`);
		}

		if (
			/(?<!function\s)\bmarkWechatGradientDarkmodeExemptions\s*\(/u.test(code)
		) {
			if (!ALLOWED_DARKMODE_EXEMPTION_CALLERS.has(relPath)) {
				violations.push(
					`${relPath}: unallowlisted caller of markWechatGradientDarkmodeExemptions()`,
				);
			} else {
				observedExemptionCallers.add(relPath);
			}
		}
	}

	assert.deepEqual(
		violations,
		[],
		`WeChat data-ignore-dm ownership violations:\n${violations.join("\n")}`,
	);
	assert.deepEqual(
		[...ALLOWED_IGNORE_DARKMODE_SET_ATTRIBUTE_FILES].filter(
			(file) => !observedSetAttributeFiles.has(file),
		),
		[],
		"Stale entries remain in ALLOWED_IGNORE_DARKMODE_SET_ATTRIBUTE_FILES",
	);
	assert.deepEqual(
		[...ALLOWED_DARKMODE_EXEMPTION_CALLERS].filter(
			(file) => !observedExemptionCallers.has(file),
		),
		[],
		"Stale entries remain in ALLOWED_DARKMODE_EXEMPTION_CALLERS",
	);
});

test("both data-ignore-width and data-ignore-dm remain unconditionally stripped as untrusted source attributes", () => {
	const catalogSource = stripCommentsOnly(
		readFileSync(
			path.join(
				repoRoot,
				"frontend/src/integrations/browser/wechat/wechat-style-policy-catalog.ts",
			),
			"utf8",
		),
	);
	const regexMatch = catalogSource.match(
		/export\s+const\s+TRANSIENT_ATTRIBUTE\s*=\s*\/([^/\n]+)\/([a-z]*)\s*;/u,
	);
	assert.ok(
		regexMatch,
		"TRANSIENT_ATTRIBUTE regex must be exported from wechat-style-policy-catalog.ts",
	);

	const transientAttributePattern = new RegExp(regexMatch[1], regexMatch[2]);
	for (const attr of [
		"data-ignore-width",
		"DATA-IGNORE-WIDTH",
		"data-ignore-dm",
		"DATA-IGNORE-DM",
	]) {
		assert.equal(
			transientAttributePattern.test(attr),
			true,
			`TRANSIENT_ATTRIBUTE must strip untrusted source attribute "${attr}"`,
		);
	}

	const stylePolicySource = stripCommentsOnly(
		readFileSync(
			path.join(
				repoRoot,
				"frontend/src/integrations/browser/wechat/wechat-style-policy.ts",
			),
			"utf8",
		),
	);
	const removeFnMatch = stylePolicySource.match(
		/export\s+function\s+removeTransientAttributes\s*\([^)]*\)\s*:\s*void\s*\{([\s\S]*?)\n\}/u,
	);
	assert.ok(
		removeFnMatch,
		"removeTransientAttributes must remain exported from wechat-style-policy.ts",
	);
	const removeFnBody = removeFnMatch[1];
	assert.match(
		removeFnBody,
		/if\s*\(\s*TRANSIENT_ATTRIBUTE\.test\(\s*name\s*\)\s*\)\s*\{\s*clone\.removeAttribute\(\s*attribute\.name\s*\)\s*;\s*continue\s*;\s*\}/u,
		"removeTransientAttributes must unconditionally strip attributes matched by TRANSIENT_ATTRIBUTE",
	);
	assert.doesNotMatch(
		removeFnBody,
		/data-ignore-width|data-ignore-dm|WECHAT_IGNORE_WIDTH_ATTRIBUTE|WECHAT_IGNORE_DARKMODE_ATTRIBUTE/u,
		"removeTransientAttributes must never exempt data-ignore-width or data-ignore-dm from untrusted source stripping",
	);

	const inlineStylesSource = stripCommentsOnly(
		readFileSync(
			path.join(
				repoRoot,
				"frontend/src/integrations/browser/wechat/wechat-portable-serialization-inline-styles.ts",
			),
			"utf8",
		),
	);
	assert.match(
		inlineStylesSource,
		/\bremoveTransientAttributes\s*\(/u,
		"portable serialization must invoke removeTransientAttributes() on source clones",
	);
});
