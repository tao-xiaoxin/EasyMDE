import { canonicalizeKeyboardShortcut } from "../../shared/keyboard/keyboard-shortcut";
import { utf8ByteLength } from "../../shared/utf8-byte-length";
import type {
	SettingsCenterApi,
	SettingsCenterSettings,
} from "../settings-center-settings";
import {
	IMAGE_UPLOAD_EXTENSIONS,
	isSummaryLength,
	SHORTCUT_IDS,
	SUMMARY_MODES,
} from "../settings-center-settings";
import {
	assertCombinedImageObjectKeyTemplate,
	assertImageFileNameRule,
	assertImageStoragePath,
	assertLegacyImageObjectKeyTemplate,
	assertProviderSpecificFields,
	assertSettingsDomain,
} from "./settings-center-image-validation";
import {
	SETTINGS_CENTER_STRING_KEYS,
	type SettingsCenterStringKey,
} from "./settings-center-string-keys";

export {
	assertLegacyImageObjectKeyTemplate,
	SETTINGS_CENTER_STRING_KEYS,
	type SettingsCenterStringKey,
};

export type SettingsCenterBootstrap = Readonly<{
	schemaVersion: 4;
	closeUrl: string;
	uploadLimits: Readonly<{ systemMaxBytes: number }>;
	api: SettingsCenterApi;
	assets: Readonly<{
		brandMarkUrl: string;
		headerIllustrationUrl: string;
		searchEmptyIllustrationUrl: string;
	}>;
	links: Readonly<{
		projectUrl: string;
		documentationUrl: string;
		releasesUrl: string;
		issuesUrl: string;
		licenseUrl: string;
	}>;
	drafts: Readonly<{
		images: Readonly<{
			domain: string;
			backupDomain: string;
			primaryCredentialsConfigured: boolean;
			backupCredentialsConfigured: boolean;
		}>;
	}>;
	settings: SettingsCenterSettings;
	defaultSettings: SettingsCenterSettings;
	reservedShortcuts: ReadonlyArray<
		Readonly<{
			id: string;
			label: string;
			windows: string;
			mac: string;
		}>
	>;
	strings: Readonly<Record<SettingsCenterStringKey, string>>;
}>;

function parseSettingsStringFields(
	root: Record<string, unknown>,
	section: "general" | "images" | "markdown",
	fields: Readonly<Record<string, number>>,
): Record<string, unknown> {
	const value = parseObject(
		root[section],
		`settings-center-${section}-settings-invalid`,
	);
	for (const [key, maximumLength] of Object.entries(fields)) {
		const field = value[key];
		if (typeof field !== "string" || utf8ByteLength(field) > maximumLength)
			throw new Error(`settings-center-${section}-${key}-invalid`);
	}
	return value;
}

function assertExactKeys(
	value: Record<string, unknown>,
	expected: ReadonlyArray<string>,
	code: string,
): void {
	const actual = Object.keys(value);
	if (
		actual.length !== expected.length ||
		expected.some(
			// biome-ignore lint/suspicious/noPrototypeBuiltins: Object.hasOwn is outside the supported browser baseline.
			(key) => !Object.prototype.hasOwnProperty.call(value, key),
		)
	) {
		throw new Error(code);
	}
}

function assertEnumFields(
	value: Record<string, unknown>,
	section: string,
	fields: Readonly<Record<string, ReadonlyArray<string>>>,
): void {
	for (const [key, allowed] of Object.entries(fields)) {
		if (!allowed.includes(value[key] as string))
			throw new Error(`settings-center-${section}-${key}-invalid`);
	}
}

function parseSettingsBooleanFields(
	value: Record<string, unknown>,
	section: string,
	keys: ReadonlyArray<string>,
): void {
	for (const key of keys) {
		if (typeof value[key] !== "boolean")
			throw new Error(`settings-center-${section}-${key}-invalid`);
	}
}

function parseObject(value: unknown, code: string): Record<string, unknown> {
	if (!value || typeof value !== "object" || Array.isArray(value)) {
		throw new Error(code);
	}

	return value as Record<string, unknown>;
}

function parseProjectUrl(value: unknown, code: string): string {
	const url = parseString(value, code);
	try {
		const parsed = new URL(url);
		if (
			parsed.protocol !== "https:" ||
			parsed.hostname !== "github.com" ||
			!parsed.pathname.startsWith("/tao-xiaoxin/EasyMDE")
		) {
			throw new Error(code);
		}
	} catch {
		throw new Error(code);
	}
	return url;
}

function parseString(value: unknown, code: string): string {
	if (typeof value !== "string" || !value.trim()) {
		throw new Error(code);
	}

	return value;
}

function parsePossiblyEmptyString(value: unknown, code: string): string {
	if (typeof value !== "string") {
		throw new Error(code);
	}

	return value;
}

export function parseSettingsCenterSettings(
	value: unknown,
): SettingsCenterSettings {
	const root = parseObject(value, "settings-center-settings-invalid");
	assertExactKeys(
		root,
		["revision", "general", "images", "markdown", "shortcuts"],
		"settings-center-settings-invalid",
	);
	if (!Number.isInteger(root.revision) || (root.revision as number) < 0) {
		throw new Error("settings-center-revision-invalid");
	}

	const generalStrings = {
		interfaceLanguage: 16,
		editingMode: 16,
		statusBarMode: 32,
		autoSaveInterval: 8,
		publishVisibility: 16,
		summaryMode: 16,
	};
	const generalBooleans = [
		"showLineNumbers",
		"autoSave",
		"syncScroll",
		"openPreviewAfterPublish",
		"applyEditorThemeToFrontend",
		"showPublishedCodeCopyButton",
		"autoGenerateSummary",
	];
	const general = parseSettingsStringFields(root, "general", generalStrings);
	parseSettingsBooleanFields(general, "general", generalBooleans);
	assertExactKeys(
		general,
		[...Object.keys(generalStrings), ...generalBooleans, "customSummaryLength"],
		"settings-center-general-settings-invalid",
	);
	if (!isSummaryLength(general.customSummaryLength)) {
		throw new Error("settings-center-general-customSummaryLength-invalid");
	}
	assertEnumFields(general, "general", {
		interfaceLanguage: ["zh-CN", "zh-TW", "en-US"],
		editingMode: ["live-preview", "source", "preview"],
		statusBarMode: ["detailed", "compact", "hidden"],
		autoSaveInterval: ["5", "30", "60", "120", "300"],
		publishVisibility: ["public", "private", "password"],
		summaryMode: SUMMARY_MODES,
	});

	const imageStrings = {
		service: 32,
		endpoint: 255,
		bucket: 128,
		domain: 255,
		accessKey: 255,
		secretKey: 255,
		storagePath: 160,
		fileNameRule: 160,
		backupService: 32,
		backupEndpoint: 255,
		backupBucket: 128,
		backupDomain: 255,
		backupAccessKey: 255,
		backupSecretKey: 255,
		remoteImageUploadMode: 16,
		titleDisplay: 16,
	};
	const imageBooleans = [
		"imageHostingEnabled",
		"wechatPngExportEnabled",
		"backupEnabled",
		"compressImages",
		"autoUploadPastedImages",
	];
	const images = parseSettingsStringFields(root, "images", imageStrings);
	parseSettingsBooleanFields(images, "images", imageBooleans);
	if (
		!Number.isInteger(images.maxImageSizeMb) ||
		(images.maxImageSizeMb as number) < 1 ||
		(images.maxImageSizeMb as number) > 10
	) {
		throw new Error("settings-center-images-maxImageSizeMb-invalid");
	}
	if (
		!Number.isInteger(images.uploadRetryCount) ||
		(images.uploadRetryCount as number) < 0 ||
		(images.uploadRetryCount as number) > 5
	) {
		throw new Error("settings-center-images-uploadRetryCount-invalid");
	}
	assertExactKeys(
		images,
		[
			...Object.keys(imageStrings),
			...imageBooleans,
			"maxImageSizeMb",
			"uploadRetryCount",
			"uploadFormats",
		],
		"settings-center-images-settings-invalid",
	);
	assertImageStoragePath(images.storagePath);
	assertImageFileNameRule(images.fileNameRule);
	assertCombinedImageObjectKeyTemplate(images.storagePath, images.fileNameRule);
	assertEnumFields(images, "images", {
		service: ["cloudflare-r2", "qiniu-kodo", "aliyun-oss", "tencent-cos"],
		backupService: ["cloudflare-r2", "qiniu-kodo", "aliyun-oss", "tencent-cos"],
		remoteImageUploadMode: ["both", "visual", "source", "off"],
		titleDisplay: ["none", "filename"],
	});
	assertSettingsDomain(images.domain, "settings-center-images-domain-invalid");
	assertSettingsDomain(
		images.backupDomain,
		"settings-center-images-backupDomain-invalid",
	);
	assertProviderSpecificFields(images.service, images.endpoint, "");
	assertProviderSpecificFields(
		images.backupService,
		images.backupEndpoint,
		"backup",
	);
	const uploadFormats = parseObject(
		images.uploadFormats,
		"settings-center-images-upload-formats-invalid",
	);
	assertExactKeys(
		uploadFormats,
		IMAGE_UPLOAD_EXTENSIONS,
		"settings-center-images-upload-formats-invalid",
	);
	for (const format of IMAGE_UPLOAD_EXTENSIONS) {
		if (typeof uploadFormats[format] !== "boolean") {
			throw new Error(`settings-center-images-upload-format-${format}-invalid`);
		}
	}
	if (!IMAGE_UPLOAD_EXTENSIONS.some((format) => uploadFormats[format])) {
		throw new Error("settings-center-images-upload-formats-empty");
	}

	const markdownStrings = {
		tableAlignment: 16,
		codeLineNumbers: 16,
	};
	const markdownBooleans = [
		"wordWrap",
		"githubFlavor",
		"smartPunctuation",
		"pasteAsMarkdown",
	];
	const markdown = parseSettingsStringFields(root, "markdown", markdownStrings);
	parseSettingsBooleanFields(markdown, "markdown", markdownBooleans);
	assertExactKeys(
		markdown,
		[...Object.keys(markdownStrings), ...markdownBooleans],
		"settings-center-markdown-settings-invalid",
	);
	assertEnumFields(markdown, "markdown", {
		tableAlignment: ["auto", "left", "center"],
		codeLineNumbers: ["show", "hide"],
	});

	const shortcuts = parseObject(
		root.shortcuts,
		"settings-center-shortcuts-settings-invalid",
	);
	assertExactKeys(
		shortcuts,
		["values"],
		"settings-center-shortcuts-settings-invalid",
	);
	const shortcutValues = parseObject(
		shortcuts.values,
		"settings-center-shortcut-values-invalid",
	);
	for (const id of SHORTCUT_IDS) {
		const shortcut = parseObject(
			shortcutValues[id],
			`settings-center-shortcut-${id}-invalid`,
		);
		assertExactKeys(
			shortcut,
			["windows", "mac"],
			`settings-center-shortcut-${id}-invalid`,
		);
		if (
			typeof shortcut.windows !== "string" ||
			utf8ByteLength(shortcut.windows) > 64 ||
			typeof shortcut.mac !== "string" ||
			utf8ByteLength(shortcut.mac) > 64
		) {
			throw new Error(`settings-center-shortcut-${id}-invalid`);
		}
		if (
			canonicalizeKeyboardShortcut(shortcut.windows, "win") !==
				shortcut.windows ||
			canonicalizeKeyboardShortcut(shortcut.mac, "mac") !== shortcut.mac
		) {
			throw new Error(`settings-center-shortcut-${id}-invalid`);
		}
	}
	assertExactKeys(
		shortcutValues,
		SHORTCUT_IDS,
		"settings-center-shortcut-values-invalid",
	);

	return root as unknown as SettingsCenterSettings;
}

export function parseSettingsCenterBootstrap(
	value: unknown,
): SettingsCenterBootstrap {
	const root = parseObject(value, "settings-center-bootstrap-invalid");
	if (root.schemaVersion !== 4) {
		throw new Error("settings-center-bootstrap-version-unsupported");
	}

	const assets = parseObject(root.assets, "settings-center-assets-invalid");
	const links = parseObject(root.links, "settings-center-links-invalid");
	const drafts = parseObject(root.drafts, "settings-center-drafts-invalid");
	const imageDraft = parseObject(
		drafts.images,
		"settings-center-images-draft-invalid",
	);
	assertExactKeys(
		imageDraft,
		[
			"domain",
			"backupDomain",
			"primaryCredentialsConfigured",
			"backupCredentialsConfigured",
		],
		"settings-center-images-draft-invalid",
	);
	if (
		typeof imageDraft.primaryCredentialsConfigured !== "boolean" ||
		typeof imageDraft.backupCredentialsConfigured !== "boolean"
	) {
		throw new Error("settings-center-images-credential-status-invalid");
	}
	const api = parseObject(root.api, "settings-center-api-invalid");
	const sourceStrings = parseObject(
		root.strings,
		"settings-center-strings-invalid",
	);
	const strings = {} as Record<SettingsCenterStringKey, string>;
	if (!Array.isArray(root.reservedShortcuts)) {
		throw new Error("settings-center-reserved-shortcuts-invalid");
	}
	const reservedShortcutIds = new Set<string>();
	const reservedShortcuts = root.reservedShortcuts.map((value, index) => {
		const shortcut = parseObject(
			value,
			`settings-center-reserved-shortcut-${index}-invalid`,
		);
		assertExactKeys(
			shortcut,
			["id", "label", "windows", "mac"],
			`settings-center-reserved-shortcut-${index}-invalid`,
		);
		for (const key of ["id", "label", "windows", "mac"] as const) {
			if (
				typeof shortcut[key] !== "string" ||
				utf8ByteLength(shortcut[key] as string) > 128 ||
				((key === "id" || key === "label") && !(shortcut[key] as string).trim())
			) {
				throw new Error(`settings-center-reserved-shortcut-${index}-invalid`);
			}
		}
		const id = shortcut.id as string;
		if (
			SHORTCUT_IDS.includes(id as (typeof SHORTCUT_IDS)[number]) ||
			reservedShortcutIds.has(id) ||
			(!(shortcut.windows as string).trim() && !(shortcut.mac as string).trim())
		) {
			throw new Error(`settings-center-reserved-shortcut-${index}-invalid`);
		}
		reservedShortcutIds.add(id);
		return shortcut as {
			id: string;
			label: string;
			windows: string;
			mac: string;
		};
	});

	for (const key of SETTINGS_CENTER_STRING_KEYS) {
		strings[key] = parseString(
			sourceStrings[key],
			`settings-center-string-${key}-invalid`,
		);
	}
	for (const key of [
		"noSearchResults",
		"searchPageDescription",
		"searchResultCount",
		"insertFileNameVariable",
		"maximumImageSizeSystemLimitExceeded",
		"transferFileSelectedNotice",
		"transferChecksSummary",
		"transferChecksPassed",
		"lastVerified",
		"recordShortcut",
		"clearShortcut",
		"shortcutConflictInline",
	] as const) {
		if ((strings[key].match(/%s/g) ?? []).length !== 1) {
			throw new Error(`settings-center-${key}-template-invalid`);
		}
	}
	return {
		schemaVersion: 4,
		closeUrl: parseString(root.closeUrl, "settings-center-close-url-invalid"),
		uploadLimits: {
			systemMaxBytes: (() => {
				const uploadLimits = parseObject(
					root.uploadLimits,
					"settings-center-system-max-upload-bytes-invalid",
				);
				assertExactKeys(
					uploadLimits,
					["systemMaxBytes"],
					"settings-center-upload-limits-invalid",
				);
				if (
					!Number.isInteger(uploadLimits.systemMaxBytes) ||
					(uploadLimits.systemMaxBytes as number) < 1
				) {
					throw new Error("settings-center-system-max-upload-bytes-invalid");
				}
				return uploadLimits.systemMaxBytes as number;
			})(),
		},
		api: {
			actionNonce: parseString(
				api.actionNonce,
				"settings-center-api-action-nonce-invalid",
			),
			imageHostingVerificationActionNonce: parseString(
				api.imageHostingVerificationActionNonce,
				"settings-center-image-hosting-action-nonce-invalid",
			),
			imageHostingVerificationUrl: parseString(
				api.imageHostingVerificationUrl,
				"settings-center-image-hosting-url-invalid",
			),
			imageHostingSecretRevealActionNonce: parseString(
				api.imageHostingSecretRevealActionNonce,
				"settings-center-image-hosting-secret-action-nonce-invalid",
			),
			imageHostingSecretRevealUrl: parseString(
				api.imageHostingSecretRevealUrl,
				"settings-center-image-hosting-secret-url-invalid",
			),
			settingsUrl: parseString(
				api.settingsUrl,
				"settings-center-api-url-invalid",
			),
			nonce: parseString(api.nonce, "settings-center-api-nonce-invalid"),
		},
		assets: {
			brandMarkUrl: parseString(
				assets.brandMarkUrl,
				"settings-center-brand-url-invalid",
			),
			headerIllustrationUrl: parseString(
				assets.headerIllustrationUrl,
				"settings-center-header-url-invalid",
			),
			searchEmptyIllustrationUrl: parseString(
				assets.searchEmptyIllustrationUrl,
				"settings-center-search-empty-url-invalid",
			),
		},
		links: {
			projectUrl: parseProjectUrl(
				links.projectUrl,
				"settings-center-project-url-invalid",
			),
			documentationUrl: parseProjectUrl(
				links.documentationUrl,
				"settings-center-documentation-url-invalid",
			),
			releasesUrl: parseProjectUrl(
				links.releasesUrl,
				"settings-center-releases-url-invalid",
			),
			issuesUrl: parseProjectUrl(
				links.issuesUrl,
				"settings-center-issues-url-invalid",
			),
			licenseUrl: parseProjectUrl(
				links.licenseUrl,
				"settings-center-license-url-invalid",
			),
		},
		drafts: {
			images: {
				domain: parsePossiblyEmptyString(
					imageDraft.domain,
					"settings-center-images-domain-invalid",
				),
				backupDomain: parsePossiblyEmptyString(
					imageDraft.backupDomain,
					"settings-center-images-backup-domain-invalid",
				),
				primaryCredentialsConfigured: imageDraft.primaryCredentialsConfigured,
				backupCredentialsConfigured: imageDraft.backupCredentialsConfigured,
			},
		},
		settings: parseSettingsCenterSettings(root.settings),
		defaultSettings: parseSettingsCenterSettings(root.defaultSettings),
		reservedShortcuts,
		strings,
	};
}
