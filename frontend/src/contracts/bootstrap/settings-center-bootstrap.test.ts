import { describe, expect, it } from "vitest";
import {
	SETTINGS_CENTER_DEFAULT_SETTINGS,
	SETTINGS_CENTER_TEST_SETTINGS,
} from "../../test/settings-center-settings-fixture";
import {
	parseSettingsCenterBootstrap,
	parseSettingsCenterSettings,
	SETTINGS_CENTER_STRING_KEYS,
} from "./settings-center-bootstrap";

function bootstrap(noSearchResults = 'No settings related to "%s" were found') {
	return {
		schemaVersion: 4,
		closeUrl: "/wp-admin/options-general.php",
		api: {
			settingsUrl: "/wp-json/easymde/v1/settings",
			actionNonce: "test-action-nonce",
			imageHostingVerificationActionNonce: "test-image-hosting-action-nonce",
			imageHostingVerificationUrl:
				"/wp-json/easymde/v1/image-hosting/verification",
			imageHostingSecretRevealActionNonce:
				"test-image-hosting-secret-reveal-action-nonce",
			imageHostingSecretRevealUrl: "/wp-json/easymde/v1/image-hosting/secret",
			nonce: "test-nonce",
		},
		assets: {
			brandMarkUrl: "/plugin/brand.png",
			headerIllustrationUrl: "/plugin/header.png",
			searchEmptyIllustrationUrl: "/plugin/search-empty.png",
		},
		uploadLimits: {
			systemMaxBytes: 8 * 1024 * 1024,
		},
		links: {
			projectUrl: "https://github.com/tao-xiaoxin/EasyMDE",
			documentationUrl: "https://github.com/tao-xiaoxin/EasyMDE#readme",
			releasesUrl: "https://github.com/tao-xiaoxin/EasyMDE/releases",
			issuesUrl: "https://github.com/tao-xiaoxin/EasyMDE/issues",
			licenseUrl: "https://github.com/tao-xiaoxin/EasyMDE/blob/main/LICENSE",
		},
		drafts: {
			images: {
				domain: "https://img.example.test",
				backupDomain: "https://backup.example.test",
				primaryCredentialsConfigured: false,
				backupCredentialsConfigured: false,
			},
		},
		reservedShortcuts: [] as Array<{
			id: string;
			label: string;
			windows: string;
			mac: string;
		}>,
		settings: structuredClone(SETTINGS_CENTER_TEST_SETTINGS),
		defaultSettings: structuredClone(SETTINGS_CENTER_DEFAULT_SETTINGS),
		strings: {
			...Object.fromEntries(
				SETTINGS_CENTER_STRING_KEYS.map((key) => [key, key]),
			),
			searchPageDescription: 'Only settings matching "%s" are shown.',
			searchResultCount: "%s items",
			insertFileNameVariable: "Insert %s variable",
			maximumImageSizeSystemLimitExceeded:
				"The system currently allows up to %s MB.",
			editPrompt: "Edit %s",
			duplicatePrompt: "Duplicate %s",
			deletePrompt: "Delete %s",
			transferFileSelectedNotice: "Selected %s",
			transferChecksSummary: "%s key configuration items checked",
			transferChecksPassed: "%s items passed",
			lastVerified: "Last tested: %s",
			recordShortcut: "Record %s shortcut",
			clearShortcut: "Clear %s shortcut",
			shortcutConflictInline: "Conflicts with %s.",
			noSearchResults,
		},
	};
}

type MutableSettingsRecord = Record<string, unknown> & {
	general: Record<string, unknown>;
	images: Record<string, unknown>;
	markdown: Record<string, unknown>;
};

describe("parseSettingsCenterBootstrap", () => {
	it.each([undefined, null, 1, "false"])("rejects a non-boolean excerpt opt-in %j", (autoGenerateSummary) => {
		expect(() => parseSettingsCenterSettings({
			...SETTINGS_CENTER_TEST_SETTINGS,
			general: { ...SETTINGS_CENTER_TEST_SETTINGS.general, autoGenerateSummary },
		})).toThrow("settings-center-general-autoGenerateSummary-invalid");
	});

	it.each([0, 1001, 1.5, "55", null, true])("rejects invalid custom summary length %j", (customSummaryLength) => {
		expect(() => parseSettingsCenterSettings({
			...SETTINGS_CENTER_TEST_SETTINGS,
			general: { ...SETTINGS_CENTER_TEST_SETTINGS.general, summaryMode: "custom", customSummaryLength },
		})).toThrow("settings-center-general-customSummaryLength-invalid");
	});

	it("accepts the five-second auto-save interval", () => {
		expect(
			parseSettingsCenterSettings({
				...SETTINGS_CENTER_TEST_SETTINGS,
				general: {
					...SETTINGS_CENTER_TEST_SETTINGS.general,
					autoSaveInterval: "5",
				},
			}).general.autoSaveInterval,
		).toBe("5");
	});

	it("preserves the frontend theme application preference", () => {
		expect(
			parseSettingsCenterSettings(SETTINGS_CENTER_TEST_SETTINGS).general
				.applyEditorThemeToFrontend,
		).toBe(true);
	});

	it("preserves the published code copy button preference", () => {
		expect(
			parseSettingsCenterSettings({
				...SETTINGS_CENTER_TEST_SETTINGS,
				general: {
					...SETTINGS_CENTER_TEST_SETTINGS.general,
					showPublishedCodeCopyButton: true,
				},
			}).general.showPublishedCodeCopyButton,
		).toBe(true);
	});

	it("accepts the explicit image-hosting enablement flag", () => {
		const settings = structuredClone(
			SETTINGS_CENTER_TEST_SETTINGS,
		) as unknown as MutableSettingsRecord;
		settings.images.imageHostingEnabled = true;

		expect(
			parseSettingsCenterSettings(settings).images.imageHostingEnabled,
		).toBe(true);
	});

	it("accepts the canonical split image object-key fields", () => {
		const settings = structuredClone(
			SETTINGS_CENTER_TEST_SETTINGS,
		) as unknown as MutableSettingsRecord;
		settings.images.storagePath = "{year}/{month}";
		settings.images.fileNameRule = "{md5}";

		expect(parseSettingsCenterSettings(settings).images).toEqual(
			expect.objectContaining({
				storagePath: "{year}/{month}",
				fileNameRule: "{md5}",
			}),
		);
	});

	it("accepts Settings Center Bootstrap schema 4", () => {
		const value = bootstrap() as unknown as Record<string, unknown>;
		value.schemaVersion = 4;

		expect(parseSettingsCenterBootstrap(value).schemaVersion).toBe(4);
	});

	it("accepts the explicit WeChat PNG export enablement flag", () => {
		const settings = structuredClone(
			SETTINGS_CENTER_TEST_SETTINGS,
		) as unknown as MutableSettingsRecord;
		settings.images.wechatPngExportEnabled = true;

		expect(
			parseSettingsCenterSettings(settings).images.wechatPngExportEnabled,
		).toBe(true);
	});

	it("requires WeChat PNG export enablement to be a strict boolean", () => {
		const settings = structuredClone(
			SETTINGS_CENTER_TEST_SETTINGS,
		) as unknown as MutableSettingsRecord;
		delete settings.images.wechatPngExportEnabled;

		expect(() => parseSettingsCenterSettings(settings)).toThrow(
			"settings-center-images-wechatPngExportEnabled-invalid",
		);

		for (const value of ["true", 1, null]) {
			settings.images.wechatPngExportEnabled = value;
			expect(() => parseSettingsCenterSettings(settings)).toThrow(
				"settings-center-images-wechatPngExportEnabled-invalid",
			);
		}
	});

	it("requires image-hosting enablement to be a strict boolean", () => {
		const settings = structuredClone(
			SETTINGS_CENTER_TEST_SETTINGS,
		) as unknown as MutableSettingsRecord;
		delete settings.images.imageHostingEnabled;

		expect(() => parseSettingsCenterSettings(settings)).toThrow(
			"settings-center-images-imageHostingEnabled-invalid",
		);

		for (const value of ["true", 1, null]) {
			settings.images.imageHostingEnabled = value;
			expect(() => parseSettingsCenterSettings(settings)).toThrow(
				"settings-center-images-imageHostingEnabled-invalid",
			);
		}
	});

	it.each(["detailed", "compact", "hidden"])(
		"accepts the canonical status-bar mode %s",
		(statusBarMode) => {
			expect(
				parseSettingsCenterSettings({
					...SETTINGS_CENTER_TEST_SETTINGS,
					general: {
						...SETTINGS_CENTER_TEST_SETTINGS.general,
						statusBarMode,
					},
				}).general.statusBarMode,
			).toBe(statusBarMode);
		},
	);

	it.each(["words-reading-time", "words"])(
		"rejects the retired status-bar mode %s",
		(statusBarMode) => {
			expect(() =>
				parseSettingsCenterSettings({
					...SETTINGS_CENTER_TEST_SETTINGS,
					general: {
						...SETTINGS_CENTER_TEST_SETTINGS.general,
						statusBarMode,
					},
				}),
			).toThrow("settings-center-general-statusBarMode-invalid");
		},
	);

	it.each([
		[
			"an extra field",
			(settings: MutableSettingsRecord) => {
				settings.general.unexpected = true;
			},
		],
		[
			"a removed image field",
			(settings: MutableSettingsRecord) => {
				settings.images.retryCount = "none";
			},
		],
		[
			"no enabled upload format",
			(settings: MutableSettingsRecord) => {
				settings.images.uploadFormats = {
					webp: false,
					png: false,
					jpg: false,
					jpeg: false,
					jfif: false,
					gif: false,
				};
			},
		],
	])(
		"rejects settings with %s before they reach the REST save",
		(_label, mutate) => {
			const settings = structuredClone(
				SETTINGS_CENTER_TEST_SETTINGS,
			) as unknown as MutableSettingsRecord;
			mutate(settings);
			expect(() => parseSettingsCenterSettings(settings)).toThrow();
		},
	);

	it.each([0, 1, 5])(
		"accepts a bounded upload retry count of %s",
		(uploadRetryCount) => {
			const settings = structuredClone(
				SETTINGS_CENTER_TEST_SETTINGS,
			) as unknown as MutableSettingsRecord;
			settings.images.uploadRetryCount = uploadRetryCount;

			expect(
				parseSettingsCenterSettings(settings).images.uploadRetryCount,
			).toBe(uploadRetryCount);
		},
	);

	it.each([-1, 6, 1.5, "1", null])(
		"rejects an invalid upload retry count of %s",
		(uploadRetryCount) => {
			const settings = structuredClone(
				SETTINGS_CENTER_TEST_SETTINGS,
			) as unknown as MutableSettingsRecord;
			settings.images.uploadRetryCount = uploadRetryCount;

			expect(() => parseSettingsCenterSettings(settings)).toThrow(
				"settings-center-images-uploadRetryCount-invalid",
			);
		},
	);

	it("measures imported string limits as UTF-8 bytes like the REST contract", () => {
		const settings = structuredClone(
			SETTINGS_CENTER_TEST_SETTINGS,
		) as unknown as MutableSettingsRecord;
		settings.images.bucket = "界".repeat(160);

		expect(() => parseSettingsCenterSettings(settings)).toThrow(
			"settings-center-images-bucket-invalid",
		);
	});

	it("accepts only the canonical Cloudflare R2 API endpoint shape", () => {
		const settings = structuredClone(
			SETTINGS_CENTER_TEST_SETTINGS,
		) as unknown as MutableSettingsRecord;
		settings.images.endpoint = "https://api.example.test";
		expect(() => parseSettingsCenterSettings(settings)).toThrow(
			"settings-center-images-endpoint-invalid",
		);
	});

	it("accepts the same hyphenated R2 endpoint identity as PHP", () => {
		const settings = structuredClone(
			SETTINGS_CENTER_TEST_SETTINGS,
		) as unknown as MutableSettingsRecord;
		settings.images.endpoint =
			"https://synthetic-account.r2.cloudflarestorage.com";
		expect(parseSettingsCenterSettings(settings).images.endpoint).toBe(
			settings.images.endpoint,
		);
	});

	it.each(["eu", "us", "fedramp"])(
		"accepts the official Cloudflare R2 %s jurisdiction endpoint",
		(jurisdiction) => {
			const settings = structuredClone(
				SETTINGS_CENTER_TEST_SETTINGS,
			) as unknown as MutableSettingsRecord;
			settings.images.endpoint = `https://synthetic-account.${jurisdiction}.r2.cloudflarestorage.com`;
			expect(parseSettingsCenterSettings(settings).images.endpoint).toBe(
				settings.images.endpoint,
			);
		},
	);

	it.each([
		"https://synthetic-account.unknown.r2.cloudflarestorage.com",
		"https://synthetic-account.eu.r2.cloudflarestorage.com:443",
		"https://synthetic-account.eu.r2.cloudflarestorage.com/path",
		"https://synthetic-account.eu.r2.cloudflarestorage.com/",
	])("rejects a noncanonical R2 endpoint: %s", (endpoint) => {
		const settings = structuredClone(
			SETTINGS_CENTER_TEST_SETTINGS,
		) as unknown as MutableSettingsRecord;
		settings.images.endpoint = endpoint;
		expect(() => parseSettingsCenterSettings(settings)).toThrow(
			"settings-center-images-endpoint-invalid",
		);
	});

	it("rejects provider fields that do not belong to the selected service", () => {
		const qiniu = structuredClone(
			SETTINGS_CENTER_TEST_SETTINGS,
		) as unknown as MutableSettingsRecord;
		qiniu.images.service = "qiniu-kodo";
		qiniu.images.endpoint =
			"https://0123456789abcdef0123456789abcdef.r2.cloudflarestorage.com";
		expect(() => parseSettingsCenterSettings(qiniu)).toThrow(
			"settings-center-images-endpoint-invalid",
		);

		const oss = structuredClone(
			SETTINGS_CENTER_TEST_SETTINGS,
		) as unknown as MutableSettingsRecord;
		oss.images.service = "aliyun-oss";
		oss.images.endpoint = "https://oss-cn-hangzhou.aliyuncs.com";
		expect(parseSettingsCenterSettings(oss).images.endpoint).toBe(
			"https://oss-cn-hangzhou.aliyuncs.com",
		);
	});

	it.each([
		["a removed upload destination", "destination", "remote"],
		["a removed R2 account ID", "accountId", "synthetic-account"],
		["a removed primary Region", "region", "cn-hangzhou"],
		["a removed backup Region", "backupRegion", "ap-shanghai"],
	] as const)("rejects %s", (_label, key, value) => {
		const settings = structuredClone(
			SETTINGS_CENTER_TEST_SETTINGS,
		) as unknown as MutableSettingsRecord;
		settings.images[key] = value;

		expect(() => parseSettingsCenterSettings(settings)).toThrow();
	});

	it.each([
		"cloudflare-r2",
		"qiniu-kodo",
		"aliyun-oss",
		"tencent-cos",
	] as const)(
		"accepts the implemented %s provider for primary and backup storage",
		(service) => {
			const settings = structuredClone(
				SETTINGS_CENTER_TEST_SETTINGS,
			) as unknown as MutableSettingsRecord;
			settings.images.service = service;
			settings.images.backupService = service;
			if (service !== "cloudflare-r2") {
				settings.images.endpoint = "";
			}
			expect(parseSettingsCenterSettings(settings).images.service).toBe(
				service,
			);
		},
	);

	it.each([
		["domain", "http://img.example.test"],
		["backupDomain", "http://backup.example.test"],
	] as const)("accepts an HTTP viewing %s", (key, value) => {
		const settings = structuredClone(
			SETTINGS_CENTER_TEST_SETTINGS,
		) as unknown as MutableSettingsRecord;
		settings.images[key] = value;

		expect(parseSettingsCenterSettings(settings).images[key]).toBe(value);
	});

	it.each([
		["endpoint", "http://api.example.test"],
		["backupEndpoint", "http://api.example.test"],
		["domain", "//img.example.test"],
		["backupDomain", "ftp://backup.example.test"],
		["domain", "http://user:pass@img.example.test"],
		["backupDomain", "http://backup.example.test:8080"],
		["domain", "http://img.example.test:80"],
		["backupDomain", "https://backup.example.test:443"],
		["domain", "http://img.example.test/path"],
		["backupDomain", "http://backup.example.test?token=value"],
		["domain", "http://img.example.test#fragment"],
	] as const)("rejects an unsafe image %s", (key, value) => {
		const settings = structuredClone(
			SETTINGS_CENTER_TEST_SETTINGS,
		) as unknown as MutableSettingsRecord;
		settings.images[key] = value;

		expect(() => parseSettingsCenterSettings(settings)).toThrow();
	});

	it("physically rejects the removed General settings fields", () => {
		for (const key of [
			"autoFocusEditor",
			"cleanPastedContent",
			"smartListRecognition",
			"defaultCategory",
		] as const) {
			const settings = structuredClone(
				SETTINGS_CENTER_TEST_SETTINGS,
			) as unknown as MutableSettingsRecord;
			settings.general[key] = true;
			expect(() => parseSettingsCenterSettings(settings)).toThrow(
				"settings-center-general-settings-invalid",
			);
		}
	});

	it("physically rejects the retired syntax highlighting setting", () => {
		const settings = structuredClone(
			SETTINGS_CENTER_TEST_SETTINGS,
		) as unknown as MutableSettingsRecord;
		settings.general.syntaxHighlight = false;

		expect(() => parseSettingsCenterSettings(settings)).toThrow(
			"settings-center-general-settings-invalid",
		);
	});

	it.each([
		["fallbackDomain", "https://legacy.example.test"],
		["backupSameObjectKey", true],
		["backupFailureMode", "return-primary-url"],
		["backupRetryCount", 1],
		["retryCount", "none"],
		["insertMarkdown", true],
		["preserveFileName", true],
		["copyUrl", true],
		["maxImageSize", "2560"],
		["insertFormat", "markdown"],
		["altSource", "filename"],
		["captionMode", "none"],
		["featuredPlaceholder", true],
	] as const)("physically rejects the removed image field %s", (key, value) => {
		const settings = structuredClone(
			SETTINGS_CENTER_TEST_SETTINGS,
		) as unknown as MutableSettingsRecord;
		settings.images[key] = value;

		expect(() => parseSettingsCenterSettings(settings)).toThrow(
			"settings-center-images-settings-invalid",
		);
	});

	it.each([
		["../{name}.{ext}"],
		["/{date}/{uuid}.{ext}"],
		["{date}/{unknown}.{ext}"],
		["{date}/{uuid}"],
	] as const)("rejects an unsafe filename rule: %s", (fileNameRule) => {
		const settings = structuredClone(
			SETTINGS_CENTER_TEST_SETTINGS,
		) as unknown as MutableSettingsRecord;
		settings.images.fileNameRule = fileNameRule;

		expect(() => parseSettingsCenterSettings(settings)).toThrow(
			"settings-center-images-fileNameRule-invalid",
		);
	});

	it.each([
		"photo.webp",
		"photo.PNG",
		"photo.jpg",
		"photo.JPEG",
		"photo.jfif",
		"photo.GIF",
		"{name}.png",
	])("rejects a canonical filename stem ending in a supported extension: %s", (fileNameRule) => {
		const settings = structuredClone(
			SETTINGS_CENTER_TEST_SETTINGS,
		) as unknown as MutableSettingsRecord;
		settings.images.fileNameRule = fileNameRule;

		expect(() => parseSettingsCenterSettings(settings)).toThrow(
			"settings-center-images-fileNameRule-invalid",
		);
	});

	it("accepts an empty storage path for the bucket root", () => {
		const settings = structuredClone(
			SETTINGS_CENTER_TEST_SETTINGS,
		) as unknown as MutableSettingsRecord;
		settings.images.storagePath = "";

		expect(parseSettingsCenterSettings(settings).images.storagePath).toBe("");
	});

	it("rejects the ext placeholder in the storage path", () => {
		const settings = structuredClone(
			SETTINGS_CENTER_TEST_SETTINGS,
		) as unknown as MutableSettingsRecord;
		settings.images.storagePath = "{ext}";
		settings.images.fileNameRule = "image";

		expect(() => parseSettingsCenterSettings(settings)).toThrow(
			"settings-center-images-storagePath-invalid",
		);
	});

	it.each([
		["combined template at 160 bytes", "a".repeat(153), true],
		["combined template at 161 bytes", "a".repeat(154), false],
	] as const)(
		"enforces the combined UTF-8 byte limit for %s",
		(_label, storagePath, valid) => {
			const settings = structuredClone(
				SETTINGS_CENTER_TEST_SETTINGS,
			) as unknown as MutableSettingsRecord;
			settings.images.storagePath = storagePath;
			settings.images.fileNameRule = "x";

			if (valid) {
				expect(parseSettingsCenterSettings(settings).images.storagePath).toBe(
					storagePath,
				);
				return;
			}
			expect(() => parseSettingsCenterSettings(settings)).toThrow(
				"settings-center-images-fileNameRule-invalid",
			);
		},
	);

	it("accepts a canonical suffix-free stem without an extension variable", () => {
		const settings = structuredClone(
			SETTINGS_CENTER_TEST_SETTINGS,
		) as unknown as MutableSettingsRecord;
		settings.images.storagePath = "year";
		settings.images.fileNameRule = "image";

		expect(parseSettingsCenterSettings(settings).images.fileNameRule).toBe("image");
	});

	it.each([
		"/absolute",
		"../traversal",
		".",
		"a/./b",
		"nested//path",
		"nested\\path",
		"{unknown}",
	] as const)("rejects an unsafe storage path: %s", (storagePath) => {
		const settings = structuredClone(
			SETTINGS_CENTER_TEST_SETTINGS,
		) as unknown as MutableSettingsRecord;
		settings.images.storagePath = storagePath;

		expect(() => parseSettingsCenterSettings(settings)).toThrow(
			"settings-center-images-storagePath-invalid",
		);
	});

	it("does not admit AI strings into the settings bootstrap contract", () => {
		expect(
			SETTINGS_CENTER_STRING_KEYS.some(
				(key) => key.startsWith("ai") || key.includes("Ai"),
			),
		).toBe(false);
	});

	it("does not expose a second interface-language setting", () => {
		expect(SETTINGS_CENTER_STRING_KEYS).not.toContain("interfaceLanguage");
		expect(SETTINGS_CENTER_STRING_KEYS).not.toContain("simplifiedChinese");
		expect(SETTINGS_CENTER_STRING_KEYS).not.toContain("traditionalChinese");
		expect(SETTINGS_CENTER_STRING_KEYS).not.toContain("english");
	});

	it("does not expose strings for removed General settings", () => {
		expect(SETTINGS_CENTER_STRING_KEYS).not.toEqual(
			expect.arrayContaining([
				"cleanPastedContent",
				"cleanPastedContentDescription",
				"smartListRecognition",
				"smartListRecognitionDescription",
				"defaultCategory",
				"noAutomaticCategory",
				"currentCategory",
			]),
		);
	});

	it("does not expose an extension placeholder variable", () => {
		expect(SETTINGS_CENTER_STRING_KEYS).not.toContain("extensionVariable");
	});

	it("omits the Code Highlighting setting strings but keeps the About capability string", () => {
		expect(SETTINGS_CENTER_STRING_KEYS).not.toEqual(
			expect.arrayContaining(["syntaxHighlight", "syntaxHighlightDescription"]),
		);
		expect(SETTINGS_CENTER_STRING_KEYS).toContain("aboutCodeHighlighting");
	});

	it("uses semantic string keys for canonical status-bar modes", () => {
		expect(SETTINGS_CENTER_STRING_KEYS).toEqual(
			expect.arrayContaining(["detailedStatusBar", "compactStatusBar"]),
		);
		expect(SETTINGS_CENTER_STRING_KEYS).not.toEqual(
			expect.arrayContaining(["wordsAndReadingTime", "wordsOnly"]),
		);
	});

	it("does not expose removed Markdown settings strings", () => {
		expect(SETTINGS_CENTER_STRING_KEYS).not.toEqual(
			expect.arrayContaining([
				"editorTheme",
				"automaticFollowSystem",
				"light",
				"dark",
				"htmlRendering",
				"htmlRenderingDescription",
				"editorFontSize",
				"editorFont",
				"systemDefault",
				"monospaceFont",
				"sourceHanSans",
				"codeBlockTheme",
				"lightCodeTheme",
				"darkCodeTheme",
				"followEditor",
				"tocDirectory",
				"tocDirectoryDescription",
				"codeTheme",
				"toc",
				"markdownLivePreview",
				"livePreviewDescription",
				"fixedToolbar",
				"fixedToolbarDescription",
				"taskLists",
				"taskListsDescription",
				"emoji",
				"emojiDescription",
				"mathSupport",
				"mathSupportDescription",
				"markdownExtensions",
				"tableExtension",
				"tableExtensionDescription",
				"footnotes",
				"footnotesDescription",
				"definitionLists",
				"definitionListsDescription",
				"imageSizeSyntax",
				"imageSizeSyntaxDescription",
				"markdownLineNumbersDescription",
				"lineNumbers",
			]),
		);
		expect(SETTINGS_CENTER_STRING_KEYS).toEqual(
			expect.arrayContaining(["livePreview", "general", "about"]),
		);
		expect(SETTINGS_CENTER_STRING_KEYS).not.toEqual(
			expect.arrayContaining([
				"featuredImagePlaceholder",
				"featuredImagePlaceholderDescription",
				"aboutSecurityPolicy",
			]),
		);
	});

	it("parses the Markdown settings contract without removed presentation fields", () => {
		expect(
			Object.keys(
				parseSettingsCenterSettings(SETTINGS_CENTER_TEST_SETTINGS).markdown,
			),
		).toEqual([
			"wordWrap",
			"githubFlavor",
			"smartPunctuation",
			"tableAlignment",
			"codeLineNumbers",
			"pasteAsMarkdown",
		]);
	});

	it("rejects the retired editor theme field in the exact Markdown contract", () => {
		const settings = structuredClone(
			SETTINGS_CENTER_TEST_SETTINGS,
		) as unknown as MutableSettingsRecord;
		settings.markdown.editorTheme = "system";

		expect(() => parseSettingsCenterSettings(settings)).toThrow(
			"settings-center-markdown-settings-invalid",
		);
	});

	it.each([
		["general", "autoFocusEditor", true],
		["general", "featuredImagePlaceholder", true],
		["markdown", "htmlRendering", false],
	] as const)(
		"rejects the retired %s.%s field in the exact settings contract",
		(section, field, value) => {
			const settings = structuredClone(
				SETTINGS_CENTER_TEST_SETTINGS,
			) as unknown as MutableSettingsRecord;
			settings[section][field] = value;

			expect(() => parseSettingsCenterSettings(settings)).toThrow(
				`settings-center-${section}-settings-invalid`,
			);
		},
	);

	it.each(["lineEnding", "unorderedMarker", "orderedStart", "blockquoteStyle"])(
		"rejects the removed Markdown field %s as an exact-shape violation",
		(removedKey) => {
			const settings = structuredClone(
				SETTINGS_CENTER_TEST_SETTINGS,
			) as unknown as MutableSettingsRecord;
			settings.markdown[removedKey] = "removed";

			expect(() => parseSettingsCenterSettings(settings)).toThrow(
				"settings-center-markdown-settings-invalid",
			);
		},
	);

	it.each([
		"editorFontSize",
		"editorFont",
		"codeTheme",
		"toc",
		"livePreview",
		"fixedToolbar",
		"taskLists",
		"emoji",
		"math",
		"tableExtension",
		"footnotes",
		"definitionLists",
		"imageSizeSyntax",
	])(
		"rejects the removed Markdown field %s as an exact-shape violation",
		(removedKey) => {
			const settings = structuredClone(
				SETTINGS_CENTER_TEST_SETTINGS,
			) as unknown as MutableSettingsRecord;
			for (const key of [
				"editorFontSize",
				"editorFont",
				"codeTheme",
				"toc",
				"livePreview",
				"fixedToolbar",
				"taskLists",
				"emoji",
				"math",
				"tableExtension",
				"footnotes",
				"definitionLists",
				"imageSizeSyntax",
			])
				delete settings.markdown[key];
			settings.markdown[removedKey] = [
				"toc",
				"livePreview",
				"fixedToolbar",
				"taskLists",
				"emoji",
				"math",
				"tableExtension",
				"footnotes",
				"definitionLists",
				"imageSizeSyntax",
			].includes(removedKey)
				? false
				: "removed";

			expect(() => parseSettingsCenterSettings(settings)).toThrow(
				"settings-center-markdown-settings-invalid",
			);
		},
	);

	it("declares the PHP-owned remote image-host interaction strings", () => {
		expect(SETTINGS_CENTER_STRING_KEYS).not.toContain("uploadDestination");
		expect(SETTINGS_CENTER_STRING_KEYS).not.toContain("wordpressMediaLibrary");
		expect(SETTINGS_CENTER_STRING_KEYS).not.toContain("remoteImageHost");
		expect(SETTINGS_CENTER_STRING_KEYS).not.toContain("customUpload");
		for (const removedKey of [
			"insertMarkdownAfterUpload",
			"preserveOriginalFileName",
			"preserveOriginalFileNameDescription",
			"copyImageUrl",
			"copyImageUrlDescription",
			"defaultInsertion",
			"defaultInsertFormat",
			"markdownImage",
			"htmlImage",
			"urlOnly",
			"altTextSource",
			"imageTitleField",
			"imageFeaturedPlaceholder",
			"imageFeaturedPlaceholderDescription",
		]) {
			expect(SETTINGS_CENTER_STRING_KEYS).not.toContain(removedKey);
		}
		expect(SETTINGS_CENTER_STRING_KEYS).toEqual(
			expect.arrayContaining([
				"maximumImageSize",
				"maximumImageSizeDescription",
				"maximumImageSizeSystemLimitExceeded",
				"imageTitleDisplay",
			]),
		);
		for (const removedKey of [
			"providerApiEndpoint",
			"keepSameObjectPath",
			"keepSameObjectPathDescription",
			"backupFailureHandling",
			"backupFailureHandlingDescription",
			"returnPrimaryUrlOnBackupFailure",
			"failEntireUpload",
			"retryFailedUpload",
			"doNotRetry",
			"retryOnce",
			"retryTwice",
			"retryThreeTimes",
		]) {
			expect(SETTINGS_CENTER_STRING_KEYS).not.toContain(removedKey);
		}
		expect(SETTINGS_CENTER_STRING_KEYS).toEqual(
			expect.arrayContaining([
				"imageFallbackDomain",
				"duplicateImageHostTitle",
				"duplicateImageHostDescription",
				"primaryCredentialsConfigured",
				"backupCredentialsConfigured",
				"uploadVerificationStatus",
				"backupVerificationStatus",
				"uploadVerificationPending",
				"verifyingUpload",
				"uploadVerified",
				"uploadVerificationFailed",
				"uploadVerificationStale",
				"lastVerified",
				"verifyPrimaryUpload",
				"verifyBackupUpload",
				"uploadVerificationSuccessDescription",
				"uploadVerificationFailureDescription",
				"uploadVerificationFailureHint",
				"insecureViewingDomainWarning",
				"imageHostFailureConfiguration",
				"imageHostFailureAuthentication",
				"imageHostFailureAuthorization",
				"imageHostFailureNetwork",
				"imageHostFailureTimeout",
				"imageHostFailureProvider",
				"imageHostFailureInvalidResponse",
			]),
		);
	});

	it.each(["Last tested", "%s %s"])(
		"rejects an invalid last-tested template: %s",
		(template) => {
			const value = bootstrap();
			value.strings.lastVerified = template;
			expect(() => parseSettingsCenterBootstrap(value)).toThrow(
				"settings-center-lastVerified-template-invalid",
			);
		},
	);

	it("accepts exactly one search-query placeholder", () => {
		expect(
			parseSettingsCenterBootstrap(bootstrap()).strings.noSearchResults,
		).toContain("%s");
	});

	it.each(["No matching settings found", "%s %s"])(
		"rejects an invalid search-query template: %s",
		(template) => {
			expect(() => parseSettingsCenterBootstrap(bootstrap(template))).toThrow(
				"settings-center-noSearchResults-template-invalid",
			);
		},
	);

	it.each(["Only matching settings are shown.", "%s %s"])(
		"rejects an invalid search-page description template: %s",
		(template) => {
			const value = bootstrap();
			value.strings.searchPageDescription = template;
			expect(() => parseSettingsCenterBootstrap(value)).toThrow(
				"settings-center-searchPageDescription-template-invalid",
			);
		},
	);

	it.each(["Items", "%s %s"])(
		"rejects an invalid search-result count template: %s",
		(template) => {
			const value = bootstrap();
			value.strings.searchResultCount = template;
			expect(() => parseSettingsCenterBootstrap(value)).toThrow(
				"settings-center-searchResultCount-template-invalid",
			);
		},
	);

	it.each([
		["insertFileNameVariable", "Insert variable"],
		["maximumImageSizeSystemLimitExceeded", "%s %s"],
	] as const)("rejects an invalid Images template for %s", (key, template) => {
		const value = bootstrap();
		value.strings[key] = template;
		expect(() => parseSettingsCenterBootstrap(value)).toThrow(
			`settings-center-${key}-template-invalid`,
		);
	});

	it("rejects an invalid selected Transfer file template", () => {
		const value = bootstrap();
		value.strings.transferFileSelectedNotice = "Selected configuration file";
		expect(() => parseSettingsCenterBootstrap(value)).toThrow(
			"settings-center-transferFileSelectedNotice-template-invalid",
		);
	});

	it.each(["transferChecksSummary", "transferChecksPassed"] as const)(
		"rejects an invalid Transfer check template for %s",
		(key) => {
			const value = bootstrap();
			value.strings[key] = "Missing count";
			expect(() => parseSettingsCenterBootstrap(value)).toThrow(
				`settings-center-${key}-template-invalid`,
			);
		},
	);
	it("accepts empty optional image domains from the live defaults", () => {
		const value = bootstrap();
		value.drafts.images.domain = "";
		value.drafts.images.backupDomain = "";

		expect(parseSettingsCenterBootstrap(value).drafts.images).toEqual({
			domain: "",
			backupDomain: "",
			primaryCredentialsConfigured: false,
			backupCredentialsConfigured: false,
		});
	});
	it.each(["maxImageSizeMb", "titleDisplay"] as const)(
		"rejects a missing image field: %s",
		(key) => {
			const value = bootstrap();
			value.settings = {
				...value.settings,
				images: { ...value.settings.images },
			};
			const images = value.settings.images as unknown as Record<
				string,
				unknown
			>;
			delete images[key];

			expect(() => parseSettingsCenterBootstrap(value)).toThrow(
				`settings-center-images-${key}-invalid`,
			);
		},
	);

	it.each([0, 11, 1.5, "5", null])(
		"rejects an invalid maximum image size of %s MB",
		(maxImageSizeMb) => {
			const value = bootstrap();
			value.settings = {
				...value.settings,
				images: { ...value.settings.images },
			};
			const images = value.settings.images as unknown as Record<
				string,
				unknown
			>;
			images.maxImageSizeMb = maxImageSizeMb;

			expect(() => parseSettingsCenterBootstrap(value)).toThrow(
				"settings-center-images-maxImageSizeMb-invalid",
			);
		},
	);

	it.each([1, 5, 10])(
		"accepts a maximum image size of %s MB",
		(maxImageSizeMb) => {
			const value = bootstrap();
			(value.settings as unknown as MutableSettingsRecord).images = {
				...value.settings.images,
				maxImageSizeMb,
			};

			expect(
				parseSettingsCenterBootstrap(value).settings.images.maxImageSizeMb,
			).toBe(maxImageSizeMb);
		},
	);

	it.each(["filename", "none"] as const)(
		"accepts the %s image title display mode",
		(titleDisplay) => {
			const value = bootstrap();
			(value.settings as unknown as MutableSettingsRecord).images = {
				...value.settings.images,
				titleDisplay,
			};

			expect(
				parseSettingsCenterBootstrap(value).settings.images.titleDisplay,
			).toBe(titleDisplay);
		},
	);

	it.each([0, -1, 1.5, "5242880", null])(
		"rejects an invalid system upload limit of %s bytes",
		(systemMaxBytes) => {
			const value = bootstrap();
			(value.uploadLimits as { systemMaxBytes: number }).systemMaxBytes =
				systemMaxBytes as number;

			expect(() => parseSettingsCenterBootstrap(value)).toThrow(
				"settings-center-system-max-upload-bytes-invalid",
			);
		},
	);

	it("rejects a missing system upload limit", () => {
		const value = bootstrap();
		delete (value as { uploadLimits?: unknown }).uploadLimits;

		expect(() => parseSettingsCenterBootstrap(value)).toThrow(
			"settings-center-system-max-upload-bytes-invalid",
		);
	});

	it("accepts the complete current shortcut and pasted-image contracts", () => {
		const parsed = parseSettingsCenterBootstrap(bootstrap());

		expect(Object.keys(parsed.settings.shortcuts.values)).toHaveLength(19);
		expect(parsed.settings.images.autoUploadPastedImages).toBe(true);
		expect(parsed.settings.images.remoteImageUploadMode).toBe("both");
	});

	it("rejects an invalid remote image upload mode", () => {
		const value = bootstrap();
		(
			value.settings as unknown as MutableSettingsRecord
		).images.remoteImageUploadMode = "enabled";

		expect(() => parseSettingsCenterBootstrap(value)).toThrow(
			"settings-center-images-remoteImageUploadMode-invalid",
		);
	});

	it("rejects removed shortcut behavior fields", () => {
		const value = bootstrap();
		value.settings = {
			...value.settings,
			shortcuts: {
				...value.settings.shortcuts,
				showHints: true,
			} as typeof value.settings.shortcuts,
		};

		expect(() => parseSettingsCenterBootstrap(value)).toThrow(
			"settings-center-shortcuts-settings-invalid",
		);
	});

	it("rejects a missing heading-six shortcut", () => {
		const value = bootstrap();
		const shortcutValues = {
			...value.settings.shortcuts.values,
		} as Record<string, unknown>;
		delete shortcutValues["heading-six"];
		value.settings = {
			...value.settings,
			shortcuts: {
				...value.settings.shortcuts,
				values: shortcutValues as typeof value.settings.shortcuts.values,
			},
		};

		expect(() => parseSettingsCenterBootstrap(value)).toThrow(
			"settings-center-shortcut-heading-six-invalid",
		);
	});

	it.each([
		["windows", "control+b"],
		["windows", "Shift+B"],
		["mac", "Command+B"],
	] as const)("rejects a noncanonical %s shortcut", (platform, shortcut) => {
		const value = bootstrap();
		const shortcuts = value.settings.shortcuts.values as unknown as Record<
			string,
			{ windows: string; mac: string }
		>;
		const bold = shortcuts.bold;
		if (!bold) throw new Error("settings-center-test-fixture-bold-missing");
		bold[platform] = shortcut;

		expect(() => parseSettingsCenterBootstrap(value)).toThrow(
			"settings-center-shortcut-bold-invalid",
		);
	});

	it("parses read-only reserved shortcut bindings", () => {
		const value = bootstrap();
		value.reservedShortcuts = [
			{
				id: "copywechat",
				label: "Copy to WeChat",
				windows: "Ctrl+Shift+C",
				mac: "Cmd+Shift+C",
			},
		];

		expect(parseSettingsCenterBootstrap(value).reservedShortcuts).toEqual(
			value.reservedShortcuts,
		);
	});

	it("rejects an invalid reserved shortcut descriptor", () => {
		const value = bootstrap();
		value.reservedShortcuts = [
			{ id: "", label: "Copy to WeChat", windows: "Ctrl+C", mac: "" },
		];

		expect(() => parseSettingsCenterBootstrap(value)).toThrow(
			"settings-center-reserved-shortcut-0-invalid",
		);
	});
});
