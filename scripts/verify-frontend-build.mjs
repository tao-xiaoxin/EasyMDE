import { existsSync, readFileSync, readdirSync } from "node:fs";
import {
	dirname,
	extname,
	join,
	posix,
	relative,
	resolve,
	sep,
} from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";

const repositoryRoot = dirname(dirname(fileURLToPath(import.meta.url)));
const contractSpec = {
	outputRoot: join(repositoryRoot, ".cache/easymde-frontend-contract"),
	sourceEntry: "frontend/test/build-contract/entry.tsx",
	expectedHandle: "easymde-build-contract",
	expectedDependencies: ["wp-element"],
	resourceField: "assets",
	expectedResourceCount: 1,
	resourceHasManifestRecord: true,
	resourceReferencedByScript: true,
	label: "build contract",
};
const FIRST_PARTY_FORBIDDEN_SCRIPT_PATTERNS = [
	{ pattern: /frontend\/src/, label: "frontend source path" },
	{ pattern: /\.at\(/, label: "post-ES2020 .at() call" },
	{ pattern: /Object\.hasOwn\(/, label: "post-ES2020 Object.hasOwn() call" },
	{ pattern: /\.replaceAll\(/, label: "post-ES2020 .replaceAll() call" },
];
const PUBLIC_BUNDLE_FORBIDDEN_REACT_PATTERNS = [
	{ pattern: /\bwp\.element\b/, label: "WordPress element runtime in public bundle" },
	{ pattern: /@wordpress\/element/, label: "WordPress element package marker in public bundle" },
	{ pattern: /\breact(?:-dom)?\b/i, label: "React runtime marker in public bundle" },
];
const ADMIN_EDITOR_FORBIDDEN_EAGER_VISUAL_PATTERNS = [
	{
		pattern: /\bpmViewDesc\b|Applying a mismatched transaction|prosemirror\.net\/docs\/guide|Invalid content for node /,
		label: "eagerly inlined ProseMirror runtime in initial admin-editor entry",
	},
	{
		pattern: /Wrong `markdown-it` preset|\bmarkdown-it\b|\bblock\.ruler\b|\bnormalizeLinkText\b/i,
		label: "eagerly inlined markdown-it runtime in initial admin-editor entry",
	},
];
const productionSpec = {
	outputRoot: join(repositoryRoot, "assets/build"),
	sourceEntry: "frontend/src/entrypoints/admin-editor.tsx",
	manifestResources: [
		{
			sourceEntry:
				"frontend/src/integrations/browser/wechat/wechat-png-encoder.worker.ts",
			filePattern: /^assets\/wechat-png-encoder-[A-Za-z0-9_-]+\.js$/,
		},
	],
	expectedHandle: "easymde-admin-editor-toolbar",
	expectedDependencies: [
		"wp-api-fetch",
		"wp-element",
		"wp-hooks",
		"wp-i18n",
	],
	allowDynamicChunks: true,
	expectedModuleFormat: "esm",
	chunkFilePattern: /^assets\/admin-editor-chunk-[A-Za-z0-9_-]+\.js$/,
	resourceField: null,
	expectedResourceCount: 1,
	resourceHasManifestRecord: false,
	resourceReferencedByScript: true,
	label: "production build",
	ignoredOutputPrefixes: ["admin-editor-loader/", "code-copy/", "editor-block-index-worker/", "frontend-enhancements/", "frontend-bootstrap/", "frontend-mermaid/", "media-picker/", "settings-center/"],
	requiredRuntimePatterns: [
		{ pattern: /\bwp\.element\b/, label: "WordPress element runtime" },
		{ pattern: /\bwp\.i18n\b/, label: "WordPress i18n runtime" },
	],
	forbiddenScriptPatterns: FIRST_PARTY_FORBIDDEN_SCRIPT_PATTERNS,
	forbiddenEntryStaticPatterns: ADMIN_EDITOR_FORBIDDEN_EAGER_VISUAL_PATTERNS,
};
const adminEditorLoaderProductionSpec = {
	outputRoot: join(repositoryRoot, "assets/build/admin-editor-loader"),
	sourceEntry: "frontend/src/entrypoints/admin-editor-loader.ts",
	expectedHandle: "easymde-admin-editor-toolbar",
	expectedDependencies: [
		"wp-api-fetch",
		"wp-element",
		"wp-hooks",
		"wp-i18n",
	],
	resourceField: null,
	expectedResourceCount: 0,
	resourceHasManifestRecord: false,
	resourceReferencedByScript: false,
	label: "admin editor loader production build",
	requiredRuntimePatterns: [
		{ pattern: /\.type=[`"']module[`"']/, label: "ES module script loader" },
		{ pattern: /fetch[Pp]riority|fetchpriority/, label: "high-priority editor fetch" },
		{ pattern: /MutationObserver/, label: "editor DOM gate" },
		{ pattern: /pagehide/, label: "editor loader teardown" },
	],
	forbiddenScriptPatterns: FIRST_PARTY_FORBIDDEN_SCRIPT_PATTERNS,
};
const adminEditorLoaderProductionCheckRoot = join(
	repositoryRoot,
	".cache/easymde-admin-editor-loader-production-check",
);
const productionCheckRoot = join(
	repositoryRoot,
	".cache/easymde-frontend-production-check",
);
const codeCopyProductionSpec = {
	outputRoot: join(repositoryRoot, "assets/build/code-copy"),
	sourceEntry: "frontend/src/entrypoints/frontend-code-copy.ts",
	expectedHandle: "easymde-code-copy",
	expectedDependencies: [],
	resourceField: null,
	expectedResourceCount: 0,
	resourceHasManifestRecord: false,
	resourceReferencedByScript: false,
	label: "code-copy production build",
	requiredRuntimePattern: /easymde-code-copy__button/,
	requiredRuntimeLabel: "code-copy runtime",
	forbiddenScriptPatterns: [
		...FIRST_PARTY_FORBIDDEN_SCRIPT_PATTERNS,
		...PUBLIC_BUNDLE_FORBIDDEN_REACT_PATTERNS,
	],
};
const codeCopyProductionCheckRoot = join(
	repositoryRoot,
	".cache/easymde-code-copy-production-check",
);
const settingsProductionSpec = {
	outputRoot: join(repositoryRoot, "assets/build/settings-center"),
	sourceEntry: "frontend/src/entrypoints/settings-center.tsx",
	expectedHandle: "easymde-admin-settings-center",
	expectedDependencies: ["wp-element"],
	resourceField: null,
	expectedResourceCount: 0,
	resourceHasManifestRecord: false,
	resourceReferencedByScript: false,
	label: "settings-center production build",
	requiredRuntimePattern: /EasyMDESettingsCenterBootstrap/,
	requiredRuntimeLabel: "settings-center bootstrap",
	forbiddenScriptPatterns: FIRST_PARTY_FORBIDDEN_SCRIPT_PATTERNS,
};
const settingsProductionCheckRoot = join(
	repositoryRoot,
	".cache/easymde-settings-production-check",
);

const enhancementsProductionSpec = {
	outputRoot: join(repositoryRoot, "assets/build/frontend-enhancements"),
	sourceEntry: "frontend/src/entrypoints/frontend-enhancements.ts",
	expectedHandle: "easymde-enhancements",
	expectedDependencies: [],
	resourceField: null,
	expectedResourceCount: 0,
	resourceHasManifestRecord: false,
	resourceReferencedByScript: false,
	label: "frontend enhancements production build",
	requiredRuntimePatterns: [
		{ pattern: /EasyMDEEnhancements/, label: "shared frontend enhancements" },
		{ pattern: /EasyMDEMathRenderer/, label: "Math renderer" },
		{ pattern: /EasyMDEMermaidRenderer/, label: "Mermaid renderer" },
		{
			pattern: /securityLevel:[`"']strict[`"']/,
			label: "Mermaid strict security level",
		},
	],
	forbiddenScriptPatterns: [
		...FIRST_PARTY_FORBIDDEN_SCRIPT_PATTERNS,
		...PUBLIC_BUNDLE_FORBIDDEN_REACT_PATTERNS,
	],
};
const enhancementsProductionCheckRoot = join(
	repositoryRoot,
	".cache/easymde-frontend-enhancements-production-check",
);
const bootstrapProductionSpec = {
	outputRoot: join(repositoryRoot, "assets/build/frontend-bootstrap"),
	sourceEntry: "frontend/src/entrypoints/frontend-bootstrap.ts",
	expectedHandle: "easymde-frontend",
	expectedDependencies: [],
	resourceField: null,
	expectedResourceCount: 0,
	resourceHasManifestRecord: false,
	resourceReferencedByScript: false,
	label: "frontend bootstrap production build",
	requiredRuntimePattern: /DOMContentLoaded/,
	requiredRuntimeLabel: "frontend DOM bootstrap",
	forbiddenScriptPatterns: [
		...FIRST_PARTY_FORBIDDEN_SCRIPT_PATTERNS,
		...PUBLIC_BUNDLE_FORBIDDEN_REACT_PATTERNS,
	],
};
const bootstrapProductionCheckRoot = join(
	repositoryRoot,
	".cache/easymde-frontend-bootstrap-production-check",
);
const mermaidProductionSpec = {
	outputRoot: join(repositoryRoot, "assets/build/frontend-mermaid"),
	sourceEntry: "frontend/src/entrypoints/frontend-mermaid-runtime.ts",
	expectedHandle: "easymde-mermaid",
	expectedDependencies: [],
	resourceField: null,
	expectedResourceCount: 0,
	resourceHasManifestRecord: false,
	resourceReferencedByScript: false,
	label: "frontend Mermaid runtime production build",
	requiredRuntimePatterns: [
		{ pattern: /\.mermaid=/, label: "Mermaid browser runtime" },
		{ pattern: /startOnLoad/, label: "Mermaid configuration" },
	],
	// Upstream mermaid@10.9.6 runtime bundle is intentionally exempt from FIRST_PARTY_FORBIDDEN_SCRIPT_PATTERNS,
	// but must never pull React or WordPress element runtime markers into public visitor pages.
	forbiddenScriptPatterns: PUBLIC_BUNDLE_FORBIDDEN_REACT_PATTERNS,
};
const mermaidProductionCheckRoot = join(
	repositoryRoot,
	".cache/easymde-frontend-mermaid-production-check",
);
const mediaPickerProductionSpec = {
	outputRoot: join(repositoryRoot, "assets/build/media-picker"),
	sourceEntry: "frontend/src/entrypoints/media-picker-bridge.ts",
	expectedHandle: "easymde-media-picker-bridge",
	expectedDependencies: ["media-editor"],
	resourceField: null,
	expectedResourceCount: 0,
	resourceHasManifestRecord: false,
	resourceReferencedByScript: false,
	label: "media picker bridge production build",
	requiredRuntimePattern: /easymde-media-picker-connect/,
	requiredRuntimeLabel: "media picker bridge handshake",
	forbiddenScriptPatterns: FIRST_PARTY_FORBIDDEN_SCRIPT_PATTERNS,
};
const mediaPickerProductionCheckRoot = join(
	repositoryRoot,
	".cache/easymde-media-picker-production-check",
);
const editorBlockIndexWorkerProductionSpec = {
	outputRoot: join(repositoryRoot, "assets/build/editor-block-index-worker"),
	sourceEntry: "frontend/src/entrypoints/editor-block-index-worker.ts",
	expectedHandle: "easymde-editor-block-index-worker",
	expectedDependencies: [],
	resourceField: null,
	expectedResourceCount: 0,
	resourceHasManifestRecord: false,
	resourceReferencedByScript: false,
	label: "editor block-index worker production build",
	requiredRuntimePattern: /editor-block-index/,
	requiredRuntimeLabel: "editor block-index worker protocol",
	forbiddenScriptPatterns: FIRST_PARTY_FORBIDDEN_SCRIPT_PATTERNS,
};
const editorBlockIndexWorkerProductionCheckRoot = join(
	repositoryRoot,
	".cache/easymde-editor-block-index-worker-production-check",
);
const forbiddenContent = [
	{
		pattern: /__SECRET_INTERNALS_DO_NOT_USE_OR_YOU_WILL_BE_FIRED/,
		label: "private React runtime",
	},
	{ pattern: /(?:localhost|127\.0\.0\.1)/i, label: "development host" },
	{ pattern: /https?:\/\//i, label: "remote runtime URL" },
	{
		pattern:
		/(?:file:\/\/\/|(?:^|[\s"'=:(])\/(?:Users|home|private|tmp|var|Volumes|workspace|workspaces|root|mnt|opt|srv|etc|usr)(?:\/|["'\s])|\b[A-Za-z]:[\\/](?:[A-Za-z0-9._~%+-]+[\\/])+|\\\\[A-Za-z0-9._-]+\\[A-Za-z0-9$._-]+)/m,
		label: "absolute local path",
	},
	{ pattern: /sourceMappingURL=/, label: "source map reference" },
];
const textOutputExtensions = new Set([
	".css",
	".html",
	".js",
	".json",
	".mjs",
	".php",
	".svg",
	".txt",
	".xml",
]);
const nonFetchingXmlNamespaceDeclarations = [
	/\s+xmlns\s*=\s*(["'])http:\/\/www\.w3\.org\/2000\/svg\1/g,
	/\s+xmlns:xlink\s*=\s*(["'])http:\/\/www\.w3\.org\/1999\/xlink\1/g,
];
const nonFetchingMarkdownUrlPlaceholders = [
	/\]\(https?:\/\/\)/gi,
	/(["'`])https?:\/\/\1/g,
];
const nonFetchingSchemaUrlLiterals = [
	/(["'`])http:\/\/www\.w3\.org\/1999\/xhtml\1/g,
	/(["'`])http:\/\/www\.w3\.org\/1999\/xlink\1/g,
	/(["'`])http:\/\/www\.w3\.org\/XML\/1998\/namespace\1/g,
	/(["'`])http:\/\/www\.w3\.org\/2000\/xmlns\/\1/g,
	/(["'`])http:\/\/www\.w3\.org\/1998\/Math\/MathML\1/g,
	/(["'`])http:\/\/www\.w3\.org\/2001\/XMLSchema#[A-Za-z]+\1/g,
	/(["'`])http:\/\/www\.eclipse\.org\/elk\/ElkGraph\1/g,
	/(["'`])http:\/\/\/org\/eclipse\/emf\/ecore\/util\/ExtendedMetaData\1/g,
	/(["'`])http:\/\/www\.eclipse\.org\/emf\/2002\/Ecore\1/g,
	/(["'`])http:\/\/www\.eclipse\.org\/emf\/2003\/XMLType\1/g,
	/\(see https:\/\/prosemirror\.net\/docs\/guide\/#generatable\)/g,
	/\(\?:localhost\|\$\{this\.get_ipv6_url_host\(\)\.source\}/g,
	/`http:\/\/\$\{[A-Za-z_$][\w$.]*\}`/g,
];
const nonFetchingSvgNamespaceLiteral =
	/(["'`])http:\/\/www\.w3\.org\/2000\/svg\1/g;

function readJson(path, label) {
	try {
		return JSON.parse(readFileSync(path, "utf8"));
	} catch (error) {
		const detail = error instanceof Error ? error.message : String(error);
		throw new Error(`Unable to read ${label}: ${detail}`);
	}
}

function assertObject(value, label) {
	if (!value || "object" !== typeof value || Array.isArray(value)) {
		throw new Error(`${label} must be an object.`);
	}

	return value;
}

function assertRelativeAssetPath(path, label) {
	if (
		"string" !== typeof path ||
		!path ||
		path.startsWith("/") ||
		path.includes("..") ||
		path.includes("\\")
	) {
		throw new Error(`${label} must be a normalized plugin-relative path.`);
	}
}

function collectFiles(root) {
	const files = [];

	function walk(directory) {
		for (const entry of readdirSync(directory, { withFileTypes: true })) {
			const path = join(directory, entry.name);
			if (entry.isDirectory()) {
				walk(path);
			} else if (entry.isFile()) {
				files.push(relative(root, path).split(sep).join("/"));
			}
		}
	}

	walk(root);

	return files.sort();
}

function collectSpecFiles(root, spec) {
	const ignoredPrefixes = spec.ignoredOutputPrefixes ?? [];
	return collectFiles(root).filter(
		(path) => !ignoredPrefixes.some((prefix) => path.startsWith(prefix)),
	);
}

function assertFile(root, path, label) {
	assertRelativeAssetPath(path, label);
	if (!existsSync(join(root, path))) {
		throw new Error(`${label} is missing: ${path}.`);
	}
}

function assertSafeProductionText(source, label) {
	for (const declaration of nonFetchingXmlNamespaceDeclarations) {
		source = source.replace(declaration, "");
	}
	for (const placeholder of nonFetchingMarkdownUrlPlaceholders) {
		source = source.replace(placeholder, "");
	}
	source = source.replace(nonFetchingSvgNamespaceLiteral, "");
	for (const literal of nonFetchingSchemaUrlLiterals) {
		source = source.replace(literal, "");
	}

	for (const forbidden of forbiddenContent) {
		if (forbidden.pattern.test(source)) {
			throw new Error(`${label} contains a prohibited ${forbidden.label}.`);
		}
	}
}

function assertSafeGeneratedTextFile(root, path) {
	const extension = extname(path).toLowerCase();
	if (!textOutputExtensions.has(extension)) {
		return;
	}

	let source = readFileSync(join(root, path), "utf8");
	if (".svg" === extension || ".xml" === extension) {
		for (const declaration of nonFetchingXmlNamespaceDeclarations) {
			source = source.replace(declaration, "");
		}
	}

	assertSafeProductionText(source, `Generated text output ${path}`);
}

function assertAssetList(value, expectedCount, label) {
	if (
		!Array.isArray(value) ||
		expectedCount !== value.length ||
		value.some((path) => "string" !== typeof path)
	) {
		throw new Error(
			`${label} must contain exactly ${expectedCount} asset paths.`,
		);
	}

	value.forEach((path) => {
		assertRelativeAssetPath(path, `${label} path`);
	});

	return value;
}

function validateBuild(spec, outputRoot = spec.outputRoot) {
	const root = resolve(outputRoot);
	const manifestPath = join(root, "manifest.json");
	const wordpressManifestPath = join(root, "wordpress-manifest.json");

	if (!existsSync(manifestPath) || !existsSync(wordpressManifestPath)) {
		throw new Error(
			"Frontend build requires both Vite and WordPress manifests.",
		);
	}

	const manifest = assertObject(
		readJson(manifestPath, "Vite manifest"),
		"Vite manifest",
	);
	const wordpressManifest = assertObject(
		readJson(wordpressManifestPath, "WordPress manifest"),
		"WordPress manifest",
	);
	const manifestKeys = Object.keys(manifest);
	if (1 !== wordpressManifest.schemaVersion) {
		throw new Error("WordPress manifest has an unsupported schema version.");
	}

	const viteEntry = assertObject(manifest[spec.sourceEntry], "Vite entry");
	const viteEntryCount = manifestKeys.filter((key) => {
		const candidate = manifest[key];
		return (
			candidate && "object" === typeof candidate && true === candidate.isEntry
		);
	}).length;
	if (1 !== viteEntryCount) {
		throw new Error("Vite manifest must contain exactly one built entry.");
	}
	const wordpressEntries = assertObject(
		wordpressManifest.entries,
		"WordPress entries",
	);
	const wordpressKeys = Object.keys(wordpressEntries);
	if (1 !== wordpressKeys.length || spec.sourceEntry !== wordpressKeys[0]) {
		throw new Error(
			`WordPress manifest must contain exactly the configured ${spec.label} entry.`,
		);
	}

	const wordpressEntry = assertObject(
		wordpressEntries[spec.sourceEntry],
		"WordPress entry",
	);
	if (true !== viteEntry.isEntry || "string" !== typeof viteEntry.file) {
		throw new Error("Vite entry must identify one built JavaScript entry.");
	}
	if (
		spec.expectedHandle !== wordpressEntry.handle ||
		viteEntry.file !== wordpressEntry.file
	) {
		throw new Error(
			"WordPress manifest does not match the Vite entry and stable handle.",
		);
	}
	if (
		!Array.isArray(wordpressEntry.dependencies) ||
		JSON.stringify(spec.expectedDependencies) !==
			JSON.stringify(wordpressEntry.dependencies)
	) {
		throw new Error(
			`WordPress entry dependencies do not match the configured ${spec.label} contract.`,
		);
	}

	const explicitResourceKeys = new Set(
		(spec.manifestResources ?? []).map((resource) => resource.sourceEntry),
	);
	const explicitManifestResources = (spec.manifestResources ?? []).map(
		(resource) => {
			assertRelativeAssetPath(resource.sourceEntry, "Vite resource source");
			if (undefined === manifest[resource.sourceEntry]) {
				throw new Error(
					`Vite manifest is missing the resource record ${resource.sourceEntry}.`,
				);
			}
			const record = assertObject(
				manifest[resource.sourceEntry],
				`Vite resource ${resource.sourceEntry}`,
			);
			if (
				record.isEntry !== false ||
				record.src !== resource.sourceEntry ||
				"string" !== typeof record.file
			) {
				throw new Error(
					`Vite manifest resource ${resource.sourceEntry} must be a non-entry record.`,
				);
			}
			assertRelativeAssetPath(
				record.file,
				`Vite resource ${resource.sourceEntry} file`,
			);
			resource.filePattern.lastIndex = 0;
			if (!resource.filePattern.test(record.file)) {
				throw new Error(
					`Vite manifest resource ${resource.sourceEntry} has an unexpected file name.`,
				);
			}
			return record.file;
		},
	);

	if (spec.expectedModuleFormat) {
		if (spec.expectedModuleFormat !== wordpressEntry.moduleFormat) {
			throw new Error(
				`WordPress entry moduleFormat does not match the configured ${spec.label} contract.`,
			);
		}
	} else if (undefined !== wordpressEntry.moduleFormat) {
		throw new Error(
			`Classic ${spec.label} entry must not declare moduleFormat.`,
		);
	}

	const viteResources = spec.resourceField
		? assertAssetList(
				viteEntry[spec.resourceField],
				spec.expectedResourceCount,
				"Vite resources",
			)
		: explicitManifestResources;
	const wordpressResources = assertAssetList(
		wordpressEntry.resources,
		spec.expectedResourceCount,
		"WordPress resources",
	);
	if (JSON.stringify(viteResources) !== JSON.stringify(wordpressResources)) {
		throw new Error(
			"WordPress resource metadata does not match the Vite entry.",
		);
	}

	let wordpressChunks = [];
	if (spec.allowDynamicChunks) {
		if (
			!Array.isArray(wordpressEntry.chunks) ||
			0 === wordpressEntry.chunks.length ||
			wordpressEntry.chunks.some((chunk) => "string" !== typeof chunk)
		) {
			throw new Error(
				`WordPress ${spec.label} entry must declare one or more dynamic chunk paths.`,
			);
		}
		for (const chunk of wordpressEntry.chunks) {
			assertRelativeAssetPath(chunk, "WordPress chunk path");
			if (spec.chunkFilePattern && !spec.chunkFilePattern.test(chunk)) {
				throw new Error(
					`WordPress chunk path has an unexpected filename: ${chunk}.`,
				);
			}
		}
		const sortedUniqueChunks = [...new Set(wordpressEntry.chunks)].sort();
		if (
			JSON.stringify(sortedUniqueChunks) !==
			JSON.stringify(wordpressEntry.chunks)
		) {
			throw new Error(
				"WordPress manifest chunks must be sorted and contain no duplicates.",
			);
		}
		wordpressChunks = sortedUniqueChunks;

		if (
			!Array.isArray(viteEntry.dynamicImports) ||
			0 === viteEntry.dynamicImports.length ||
			viteEntry.dynamicImports.some((value) => "string" !== typeof value)
		) {
			throw new Error(
				`Vite ${spec.label} entry must declare one or more dynamicImports.`,
			);
		}
		for (const dynamicImportKey of viteEntry.dynamicImports) {
			assertRelativeAssetPath(dynamicImportKey, "Vite dynamic import source");
			if (
				dynamicImportKey === spec.sourceEntry ||
				explicitResourceKeys.has(dynamicImportKey) ||
				!Object.hasOwn(manifest, dynamicImportKey)
			) {
				throw new Error(
					`Vite manifest dynamicImport does not reference a built chunk: ${dynamicImportKey}.`,
				);
			}
		}

		const viteChunkRecords = manifestKeys
			.filter(
				(key) => key !== spec.sourceEntry && !explicitResourceKeys.has(key),
			)
			.map((key) => {
				assertRelativeAssetPath(key, "Vite chunk source");
				return assertObject(manifest[key], `Vite chunk ${key}`);
			});
		const recordedChunkFiles = [
			...new Set(
				viteChunkRecords.map((record) => {
					if (true === record.isEntry || "string" !== typeof record.file) {
						throw new Error(
							"Vite chunk record must identify a non-entry JavaScript chunk.",
						);
					}
					assertRelativeAssetPath(record.file, "Vite chunk file");
					if (
						spec.chunkFilePattern &&
						!spec.chunkFilePattern.test(record.file)
					) {
						throw new Error(
							`Vite chunk file has an unexpected filename: ${record.file}.`,
						);
					}
					return record.file;
				}),
			),
		].sort();
		if (
			JSON.stringify(wordpressChunks) !== JSON.stringify(recordedChunkFiles)
		) {
			throw new Error(
				"Vite manifest chunk records do not match the WordPress manifest chunks.",
			);
		}
	} else if (undefined !== wordpressEntry.chunks) {
		throw new Error(
			`Classic ${spec.label} entry must not declare dynamic chunks.`,
		);
	}

	if (!spec.allowDynamicChunks && spec.manifestResources?.length) {
		const expectedManifestKeys = [
			spec.sourceEntry,
			...spec.manifestResources.map((resource) => resource.sourceEntry),
		].sort();
		if (
			JSON.stringify([...manifestKeys].sort()) !==
			JSON.stringify(expectedManifestKeys)
		) {
			throw new Error(
				"Vite manifest contains missing or unowned resource records.",
			);
		}
	} else if (spec.resourceHasManifestRecord) {
		const viteResourceRecords = manifestKeys
			.filter((key) => key !== spec.sourceEntry)
			.map((key) => {
				assertRelativeAssetPath(key, "Vite resource source");
				return assertObject(manifest[key], `Vite resource ${key}`);
			});
		const recordedResourceFiles = viteResourceRecords
			.map((record) => record.file)
			.sort();
		if (
			viteResourceRecords.some((record) => true === record.isEntry) ||
			JSON.stringify([...viteResources].sort()) !==
				JSON.stringify(recordedResourceFiles)
		) {
			throw new Error(
				"Vite manifest resource records do not match the entry resources.",
			);
		}
	} else if (!spec.allowDynamicChunks && 1 !== manifestKeys.length) {
		throw new Error(
			"The production Vite manifest contains an unexpected resource entry.",
		);
	}

	const expectedAsset = viteEntry.file.replace(/\.js$/, ".asset.php");
	if (
		expectedAsset === viteEntry.file ||
		expectedAsset !== wordpressEntry.asset
	) {
		throw new Error(
			"WordPress dependency metadata path does not match the built entry.",
		);
	}

	assertFile(root, viteEntry.file, "Built script");
	assertFile(root, wordpressEntry.asset, "WordPress dependency metadata");
	for (const resource of viteResources) {
		assertFile(root, resource, "Built resource");
	}
	for (const chunk of wordpressChunks) {
		assertFile(root, chunk, "Built chunk");
	}

	const script = readFileSync(join(root, viteEntry.file), "utf8");
	const assetMetadata = readFileSync(join(root, wordpressEntry.asset), "utf8");
	const forbiddenScriptPatterns = spec.forbiddenScriptPatterns ?? [];
	const assertSafeBuiltScript = (code, label) => {
		assertSafeProductionText(code, label);
		for (const forbidden of forbiddenScriptPatterns) {
			if (forbidden.pattern.test(code)) {
				throw new Error(`${label} contains a prohibited ${forbidden.label}.`);
			}
		}
	};
	assertSafeBuiltScript(script, "Built script");
	const chunkScriptsByFile = new Map();
	for (const chunk of wordpressChunks) {
		const chunkScript = readFileSync(join(root, chunk), "utf8");
		assertSafeBuiltScript(chunkScript, `Built chunk ${chunk}`);
		chunkScriptsByFile.set(chunk, chunkScript);
	}
	const entryStaticSources = [script];
	if (spec.allowDynamicChunks && Array.isArray(viteEntry.imports)) {
		const visitedImportKeys = new Set();
		const pendingImportKeys = [...viteEntry.imports];
		while (pendingImportKeys.length > 0) {
			const importKey = pendingImportKeys.pop();
			if ("string" !== typeof importKey || visitedImportKeys.has(importKey)) {
				continue;
			}
			visitedImportKeys.add(importKey);
			const importedRecord = manifest[importKey];
			if (!importedRecord || "object" !== typeof importedRecord) {
				continue;
			}
			if ("string" === typeof importedRecord.file) {
				const chunkScript = chunkScriptsByFile.get(importedRecord.file);
				if ("string" === typeof chunkScript) {
					entryStaticSources.push(chunkScript);
				}
			}
			if (Array.isArray(importedRecord.imports)) {
				for (const nestedImportKey of importedRecord.imports) {
					pendingImportKeys.push(nestedImportKey);
				}
			}
		}
	}
	const forbiddenEntryStaticPatterns = spec.forbiddenEntryStaticPatterns ?? [];
	for (const forbidden of forbiddenEntryStaticPatterns) {
		if (entryStaticSources.some((source) => forbidden.pattern.test(source))) {
			throw new Error(
				`Built entry script contains a prohibited ${forbidden.label}.`,
			);
		}
	}
	const requiredRuntimePatterns =
		spec.requiredRuntimePatterns ??
		(spec.requiredRuntimePattern
			? [
					{
						pattern: spec.requiredRuntimePattern,
						label: spec.requiredRuntimeLabel,
					},
				]
			: []);
	for (const requiredRuntime of requiredRuntimePatterns) {
		if (
			!entryStaticSources.some((source) => requiredRuntime.pattern.test(source))
		) {
			throw new Error(
				`Built script does not reference the ${requiredRuntime.label}.`,
			);
		}
	}
	const metadataDependencies =
		assetMetadata
			.match(/'dependencies'\s*=>\s*array\(([^)]*)\)/)?.[1]
			?.match(/'[^']+'/g)
			?.map((value) => value.slice(1, -1)) ?? [];
	if (
		JSON.stringify(spec.expectedDependencies) !==
		JSON.stringify(metadataDependencies)
	) {
		throw new Error(
			"WordPress dependency metadata does not match the manifest dependencies.",
		);
	}
	if (!/'version'\s*=>\s*'[a-f0-9]{16}'/.test(assetMetadata)) {
		throw new Error(
			"WordPress dependency metadata does not contain a deterministic build version.",
		);
	}

	const resourceName = viteResources[0] ? posix.basename(viteResources[0]) : "";
	const allBuiltScripts = [script, ...chunkScriptsByFile.values()];
	if (
		spec.resourceReferencedByScript &&
		!allBuiltScripts.some((source) => source.includes(resourceName))
	) {
		throw new Error(
			"Built script does not resolve the Vite manifest resource.",
		);
	}

	const expectedFiles = [
		"manifest.json",
		"wordpress-manifest.json",
		viteEntry.file,
		wordpressEntry.asset,
		...viteResources,
		...wordpressChunks,
	].sort();
	const actualFiles = collectSpecFiles(root, spec);
	if (JSON.stringify(expectedFiles) !== JSON.stringify(actualFiles)) {
		throw new Error(
			"Frontend build contains missing, stale, or unexpected output files.",
		);
	}
	for (const path of expectedFiles) {
		assertSafeGeneratedTextFile(root, path);
	}

	return {
		sourceEntry: spec.sourceEntry,
		script: viteEntry.file,
		asset: wordpressEntry.asset,
		handle: spec.expectedHandle,
		dependencies: spec.expectedDependencies,
		...(spec.allowDynamicChunks
			? {
					chunks: wordpressChunks,
					moduleFormat: wordpressEntry.moduleFormat,
				}
			: {}),
	};
}

export function validateFrontendBuild(outputRoot = contractSpec.outputRoot) {
	return validateBuild(contractSpec, outputRoot);
}

export function validateFrontendProductionBuild(
	outputRoot = productionSpec.outputRoot,
) {
	return validateBuild(productionSpec, outputRoot);
}

export function validateAdminEditorLoaderProductionBuild(
	outputRoot = adminEditorLoaderProductionSpec.outputRoot,
) {
	return validateBuild(adminEditorLoaderProductionSpec, outputRoot);
}

export function validateCodeCopyProductionBuild(
	outputRoot = codeCopyProductionSpec.outputRoot,
) {
	return validateBuild(codeCopyProductionSpec, outputRoot);
}
export function validateSettingsProductionBuild(
	outputRoot = settingsProductionSpec.outputRoot,
) {
	return validateBuild(settingsProductionSpec, outputRoot);
}


export function validateFrontendEnhancementsProductionBuild(
	outputRoot = enhancementsProductionSpec.outputRoot,
) {
	return validateBuild(enhancementsProductionSpec, outputRoot);
}

export function validateFrontendBootstrapProductionBuild(
	outputRoot = bootstrapProductionSpec.outputRoot,
) {
	return validateBuild(bootstrapProductionSpec, outputRoot);
}

export function validateFrontendMermaidProductionBuild(
	outputRoot = mermaidProductionSpec.outputRoot,
) {
	return validateBuild(mermaidProductionSpec, outputRoot);
}

export function validateMediaPickerProductionBuild(
	outputRoot = mediaPickerProductionSpec.outputRoot,
) {
	return validateBuild(mediaPickerProductionSpec, outputRoot);
}

export function validateEditorBlockIndexWorkerProductionBuild(
	outputRoot = editorBlockIndexWorkerProductionSpec.outputRoot,
) {
	return validateBuild(editorBlockIndexWorkerProductionSpec, outputRoot);
}

export function compareFrontendProductionBuilds(
	generatedRoot = productionCheckRoot,
	committedRoot = productionSpec.outputRoot,
) {
	compareProductionBuild(
		productionSpec,
		generatedRoot,
		committedRoot,
		"production frontend",
	);
}

export function compareAdminEditorLoaderProductionBuilds(
	generatedRoot = adminEditorLoaderProductionCheckRoot,
	committedRoot = adminEditorLoaderProductionSpec.outputRoot,
) {
	compareProductionBuild(
		adminEditorLoaderProductionSpec,
		generatedRoot,
		committedRoot,
		"admin editor loader production build",
	);
}

export function compareCodeCopyProductionBuilds(
	generatedRoot = codeCopyProductionCheckRoot,
	committedRoot = codeCopyProductionSpec.outputRoot,
) {
	compareProductionBuild(
		codeCopyProductionSpec,
		generatedRoot,
		committedRoot,
		"code-copy production",
	);
}
export function compareSettingsProductionBuilds(
	generatedRoot = settingsProductionCheckRoot,
	committedRoot = settingsProductionSpec.outputRoot,
) {
	compareProductionBuild(
		settingsProductionSpec,
		generatedRoot,
		committedRoot,
		"settings-center production",
	);
}


function compareProductionBuild(spec, generatedRoot, committedRoot, label) {
	validateBuild(spec, generatedRoot);
	validateBuild(spec, committedRoot);

	const generatedFiles = collectSpecFiles(resolve(generatedRoot), spec);
	const committedFiles = collectSpecFiles(resolve(committedRoot), spec);
	if (JSON.stringify(generatedFiles) !== JSON.stringify(committedFiles)) {
		throw new Error(
			`Committed ${label} artifacts are missing, stale, or unexpected. Run npm run build:frontend and review the generated files.`,
		);
	}

	for (const path of generatedFiles) {
		const generated = readFileSync(join(generatedRoot, path));
		const committed = readFileSync(join(committedRoot, path));
		if (!generated.equals(committed)) {
			throw new Error(
				`Committed ${label} artifact is stale: ${path}. Run npm run build:frontend and review the generated files.`,
			);
		}
	}
}

export function compareFrontendEnhancementsProductionBuilds(
	generatedRoot = enhancementsProductionCheckRoot,
	committedRoot = enhancementsProductionSpec.outputRoot,
) {
	compareProductionBuild(
		enhancementsProductionSpec,
		generatedRoot,
		committedRoot,
		"frontend enhancements production build",
	);
}

export function compareFrontendBootstrapProductionBuilds(
	generatedRoot = bootstrapProductionCheckRoot,
	committedRoot = bootstrapProductionSpec.outputRoot,
) {
	compareProductionBuild(
		bootstrapProductionSpec,
		generatedRoot,
		committedRoot,
		"frontend bootstrap production build",
	);
}

export function compareFrontendMermaidProductionBuilds(
	generatedRoot = mermaidProductionCheckRoot,
	committedRoot = mermaidProductionSpec.outputRoot,
) {
	compareProductionBuild(
		mermaidProductionSpec,
		generatedRoot,
		committedRoot,
		"frontend Mermaid runtime production build",
	);
}

export function compareMediaPickerProductionBuilds(
	generatedRoot = mediaPickerProductionCheckRoot,
	committedRoot = mediaPickerProductionSpec.outputRoot,
) {
	compareProductionBuild(
		mediaPickerProductionSpec,
		generatedRoot,
		committedRoot,
		"media picker bridge production build",
	);
}

export function compareEditorBlockIndexWorkerProductionBuilds(
	generatedRoot = editorBlockIndexWorkerProductionCheckRoot,
	committedRoot = editorBlockIndexWorkerProductionSpec.outputRoot,
) {
	compareProductionBuild(
		editorBlockIndexWorkerProductionSpec,
		generatedRoot,
		committedRoot,
		"editor block-index worker production build",
	);
}

if (
	process.argv[1] &&
	import.meta.url === pathToFileURL(resolve(process.argv[1])).href
) {
	try {
			if (process.argv.includes("--production-check")) {
				compareFrontendProductionBuilds();
				compareAdminEditorLoaderProductionBuilds();
			compareCodeCopyProductionBuilds();
			compareSettingsProductionBuilds();
			compareFrontendEnhancementsProductionBuilds();
			compareFrontendBootstrapProductionBuilds();
				compareFrontendMermaidProductionBuilds();
				compareMediaPickerProductionBuilds();
				compareEditorBlockIndexWorkerProductionBuilds();
			console.log(
				"Committed frontend production build matches the validated source build.",
			);
			} else if (process.argv.includes("--production")) {
				validateFrontendProductionBuild();
				validateAdminEditorLoaderProductionBuild();
			validateSettingsProductionBuild();
			validateCodeCopyProductionBuild();
			validateFrontendEnhancementsProductionBuild();
			validateFrontendBootstrapProductionBuild();
				validateFrontendMermaidProductionBuild();
				validateMediaPickerProductionBuild();
				validateEditorBlockIndexWorkerProductionBuild();
			console.log("Frontend production build is valid.");
		} else {
			validateFrontendBuild();
			console.log("Frontend build contract is valid.");
		}
	} catch (error) {
		console.error(error instanceof Error ? error.message : String(error));
		process.exitCode = 1;
	}
}
