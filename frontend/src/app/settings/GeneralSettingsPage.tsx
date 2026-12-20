import { createElement, useState } from "@wordpress/element";
import type { ReactNode } from "react";
import type { SettingsCenterBootstrap } from "../../contracts/bootstrap/settings-center-bootstrap";
import {
	DEFAULT_CUSTOM_SUMMARY_LENGTH,
	type GeneralSettings,
	PUBLISH_EXCERPT_LIMIT,
	type StatusBarMode,
	type SummaryMode,
} from "../../contracts/settings-center-settings";
import {
	matchesSettingsQuery,
	SettingsNumberInput,
	SettingsRow,
	SettingsSelect,
	SettingsToggle,
} from "./SettingsControls";
import {
	DocumentIcon,
	EditPencilIcon,
	SlidersIcon,
} from "./settings-center-icons";
import { formatSinglePlaceholder } from "./settings-center-utils";

type Draft = GeneralSettings;

type Strings = SettingsCenterBootstrap["strings"];

const DEFAULT_DRAFT: Draft = {
	interfaceLanguage: "zh-CN",
	editingMode: "live-preview",
	showLineNumbers: true,
	statusBarMode: "detailed",
	autoSave: true,
	autoSaveInterval: "30",
	syncScroll: true,
	publishVisibility: "public",
	openPreviewAfterPublish: true,
	applyEditorThemeToFrontend: true,
	showPublishedCodeCopyButton: true,
	autoGenerateSummary: false,
	summaryMode: "auto-55",
	customSummaryLength: DEFAULT_CUSTOM_SUMMARY_LENGTH,
};

function NativeSelect({
	label,
	onChange,
	options,
	value,
}: {
	label: string;
	onChange: (value: string) => void;
	options: ReadonlyArray<readonly [string, string]>;
	value: string;
}) {
	return (
		<SettingsSelect
			label={label}
			value={value}
			onChange={onChange}
			options={options.map(([optionValue, optionLabel]) => ({
				value: optionValue,
				label: optionLabel,
			}))}
		/>
	);
}

function matchesGeneralSettingsQuery(
	query: string,
	s: Strings,
	draft: Draft,
): boolean {
	const searchFields = [
		[s.defaultEditingMode],
		[s.showLineNumbers, s.showLineNumbersDescription],
		[s.statusBarDisplay],
		[s.autoSave, s.autoSaveDescription],
		[s.autoSaveInterval],
		[s.syncScroll, s.syncScrollDescription],
		[s.defaultVisibility],
		[s.openPreviewAfterPublish, s.openPreviewAfterPublishDescription],
		[s.showPublishedCodeCopyButton, s.showPublishedCodeCopyButtonDescription],
		[s.autoGenerateSummary, s.autoGenerateSummaryDescription],
	];
	if (draft.autoGenerateSummary) {
		searchFields.push([
			s.summaryMode,
			s.summaryModeDescription,
			s.summary55,
			s.summary120,
			s.summaryCustom,
		]);
		if (draft.summaryMode === "custom") {
			searchFields.push([
				s.customSummaryLength,
				s.customSummaryLengthDescription,
			]);
		}
	}

	return searchFields.some((field) => matchesSettingsQuery(query, field));
}

function SettingsSection({
	children,
	icon: Icon,
	title,
}: {
	children: ReactNode;
	icon: typeof SlidersIcon;
	title: string;
}) {
	return (
		<section className="easymde-settings-center__section">
			<h2>
				<Icon size={24} />
				<span>{title}</span>
			</h2>
			<div className="easymde-settings-center__section-body">{children}</div>
		</section>
	);
}

export function GeneralSettingsPage({
	draftGeneration,
	embedded = false,
	onChange,
	query,
	searchEmptyIllustrationUrl,
	settings,
	strings: s,
}: {
	draftGeneration?: number;
	embedded?: boolean;
	onChange?: (settings: Draft) => void;
	query: string;
	searchEmptyIllustrationUrl: string;
	settings?: Draft;
	strings: Strings;
}) {
	const [localDraft, setLocalDraft] = useState<Draft>(DEFAULT_DRAFT);
	const draft = settings ?? localDraft;
	const normalizedQuery = query.trim().toLowerCase();
	const setValue = <Key extends keyof Draft>(key: Key, value: Draft[Key]) => {
		const next = { ...draft, [key]: value };
		if (onChange) onChange(next);
		else setLocalDraft(next);
	};

	if (normalizedQuery && !matchesGeneralSettingsQuery(normalizedQuery, s, draft)) {
		return (
			<section
				className="easymde-settings-center__no-results"
				aria-live="polite"
			>
				<div className="easymde-settings-center__no-results-body">
					<div aria-hidden="true">
						<img src={searchEmptyIllustrationUrl} alt="" />
					</div>
					<h2>{formatSinglePlaceholder(s.noSearchResults, query.trim())}</h2>
					<p>{s.noSearchResultsDescription}</p>
				</div>
			</section>
		);
	}

	return (
		<div
			className={
				embedded
					? "easymde-settings-center__general-settings"
					: "easymde-settings-center__sections"
			}
		>
			<SettingsSection icon={SlidersIcon} title={s.basePreferences}>
				<SettingsRow label={s.defaultEditingMode} query={normalizedQuery}>
					<NativeSelect
						label={s.defaultEditingMode}
						value={draft.editingMode}
						onChange={(value) => setValue("editingMode", value)}
						options={[
							["live-preview", s.livePreview],
							["source", s.sourceEditing],
							["preview", s.previewOnly],
						]}
					/>
				</SettingsRow>
				<SettingsRow label={s.statusBarDisplay} query={normalizedQuery}>
					<NativeSelect
						label={s.statusBarDisplay}
						value={draft.statusBarMode}
						onChange={(value) =>
							setValue("statusBarMode", value as StatusBarMode)
						}
						options={[
							["detailed", s.detailedStatusBar],
							["compact", s.compactStatusBar],
							["hidden", s.hiddenStatusBar],
						]}
					/>
				</SettingsRow>
				<SettingsRow
					label={s.showLineNumbers}
					description={s.showLineNumbersDescription}
					query={normalizedQuery}
				>
					<SettingsToggle
						label={s.showLineNumbers}
						checked={draft.showLineNumbers}
						onChange={() => setValue("showLineNumbers", !draft.showLineNumbers)}
					/>
				</SettingsRow>
			</SettingsSection>
			<SettingsSection icon={EditPencilIcon} title={s.editorBehavior}>
				<SettingsRow
					label={s.autoSave}
					description={s.autoSaveDescription}
					query={normalizedQuery}
				>
					<SettingsToggle
						label={s.autoSave}
						checked={draft.autoSave}
						onChange={() => setValue("autoSave", !draft.autoSave)}
					/>
				</SettingsRow>
				<SettingsRow label={s.autoSaveInterval} query={normalizedQuery}>
					<NativeSelect
						label={s.autoSaveInterval}
						value={draft.autoSaveInterval}
						onChange={(value) => setValue("autoSaveInterval", value)}
						options={[
							["5", s.seconds5],
							["30", s.seconds30],
							["60", s.seconds60],
							["120", s.minutes2],
							["300", s.minutes5],
						]}
					/>
				</SettingsRow>
				<SettingsRow
					label={s.syncScroll}
					description={s.syncScrollDescription}
					query={normalizedQuery}
				>
					<SettingsToggle
						label={s.syncScroll}
						checked={draft.syncScroll}
						onChange={() => setValue("syncScroll", !draft.syncScroll)}
					/>
				</SettingsRow>
			</SettingsSection>
			<SettingsSection icon={DocumentIcon} title={s.documentDefaults}>
				<SettingsRow label={s.defaultVisibility} query={normalizedQuery}>
					<NativeSelect
						label={s.defaultVisibility}
						value={draft.publishVisibility}
						onChange={(value) => setValue("publishVisibility", value)}
						options={[
							["public", s.publicVisibility],
							["private", s.privateVisibility],
							["password", s.passwordProtected],
						]}
					/>
				</SettingsRow>
				<SettingsRow
					label={s.openPreviewAfterPublish}
					description={s.openPreviewAfterPublishDescription}
					query={normalizedQuery}
				>
					<SettingsToggle
						label={s.openPreviewAfterPublish}
						checked={draft.openPreviewAfterPublish}
						onChange={() =>
							setValue(
								"openPreviewAfterPublish",
								!draft.openPreviewAfterPublish,
							)
						}
					/>
				</SettingsRow>
				<SettingsRow
					label={s.showPublishedCodeCopyButton}
					description={s.showPublishedCodeCopyButtonDescription}
					query={normalizedQuery}
				>
					<SettingsToggle
						label={s.showPublishedCodeCopyButton}
						checked={draft.showPublishedCodeCopyButton}
						onChange={() =>
							setValue(
								"showPublishedCodeCopyButton",
								!draft.showPublishedCodeCopyButton,
							)
						}
					/>
				</SettingsRow>
				<SettingsRow
					label={s.autoGenerateSummary}
					description={s.autoGenerateSummaryDescription}
					query={normalizedQuery}
				>
					<SettingsToggle
						label={s.autoGenerateSummary}
						checked={draft.autoGenerateSummary}
						onChange={() =>
							setValue("autoGenerateSummary", !draft.autoGenerateSummary)
						}
					/>
				</SettingsRow>
				{draft.autoGenerateSummary && (
					<SettingsRow
						label={s.summaryMode}
						description={s.summaryModeDescription}
						searchableText={`${s.summary55} ${s.summary120} ${s.summaryCustom}`}
						query={normalizedQuery}
					>
						<NativeSelect
							label={s.summaryMode}
							value={draft.summaryMode}
							onChange={(value) => setValue("summaryMode", value as SummaryMode)}
							options={[
								["auto-55", s.summary55],
								["auto-120", s.summary120],
								["custom", s.summaryCustom],
							]}
						/>
					</SettingsRow>
				)}
				{draft.autoGenerateSummary && draft.summaryMode === "custom" && (
					<SettingsRow
						label={s.customSummaryLength}
						description={s.customSummaryLengthDescription}
						query={normalizedQuery}
					>
						<SettingsNumberInput
							key={draftGeneration}
							label={s.customSummaryLength}
							min={1}
							max={PUBLISH_EXCERPT_LIMIT}
							value={draft.customSummaryLength}
							onChange={(value) => setValue("customSummaryLength", value)}
						/>
					</SettingsRow>
				)}
			</SettingsSection>
		</div>
	);
}
