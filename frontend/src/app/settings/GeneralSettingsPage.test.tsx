import { fireEvent, render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { createElement } from "@wordpress/element";
import { describe, expect, it, vi } from "vitest";

import {
	SETTINGS_CENTER_STRING_KEYS,
	type SettingsCenterBootstrap,
} from "../../contracts/bootstrap/settings-center-bootstrap";
import { SETTINGS_CENTER_TEST_SETTINGS } from "../../test/settings-center-settings-fixture";
import { GeneralSettingsPage } from "./GeneralSettingsPage";

const strings = Object.fromEntries(
	SETTINGS_CENTER_STRING_KEYS.map((key) => [key, key]),
) as unknown as SettingsCenterBootstrap["strings"];

describe("GeneralSettingsPage", () => {
	it("does not duplicate the theme rendering preference moved to Markdown settings", () => {
		render(
			<GeneralSettingsPage
				query=""
				searchEmptyIllustrationUrl="/plugin/search-empty.png"
				settings={SETTINGS_CENTER_TEST_SETTINGS.general}
				strings={strings}
			/>,
		);

		expect(
			screen.queryByRole("switch", {
				name: "applyEditorThemeToFrontend",
			}),
		).toBeNull();
	});

	it("does not expose editor auto-focus because new articles focus by default", () => {
		render(
			<GeneralSettingsPage
				query=""
				searchEmptyIllustrationUrl="/plugin/search-empty.png"
				settings={SETTINGS_CENTER_TEST_SETTINGS.general}
				strings={strings}
			/>,
		);

		expect(
			screen.queryByRole("switch", { name: "autoFocusEditor" }),
		).toBeNull();
	});

	it("does not expose the retired Code Highlighting setting", () => {
		render(
			<GeneralSettingsPage
				query=""
				searchEmptyIllustrationUrl="/plugin/search-empty.png"
				settings={SETTINGS_CENTER_TEST_SETTINGS.general}
				strings={strings}
			/>,
		);

		expect(
			screen.queryByRole("switch", { name: "syntaxHighlight" }),
		).toBeNull();
	});

	it("shows the published code copy button enabled by default and reports changes", async () => {
		const user = userEvent.setup();
		const onChange = vi.fn();
		const settings = {
			...SETTINGS_CENTER_TEST_SETTINGS.general,
			showPublishedCodeCopyButton: true,
		};
		render(
			<GeneralSettingsPage
				onChange={onChange}
				query=""
				searchEmptyIllustrationUrl="/plugin/search-empty.png"
				settings={settings}
				strings={strings}
			/>,
		);
		const toggle = screen.getByRole("switch", {
			name: "showPublishedCodeCopyButton",
		});

		expect(toggle.getAttribute("aria-checked")).toBe("true");
		await user.click(toggle);
		expect(onChange).toHaveBeenLastCalledWith({
			...settings,
			showPublishedCodeCopyButton: false,
		});
	});

	it("offers a five-second auto-save interval and reports the selected setting", async () => {
		const user = userEvent.setup();
		const onChange = vi.fn();
		render(
			<GeneralSettingsPage
				onChange={onChange}
				query=""
				searchEmptyIllustrationUrl="/plugin/search-empty.png"
				settings={SETTINGS_CENTER_TEST_SETTINGS.general}
				strings={strings}
			/>,
		);

		await user.click(
			screen.getByRole("combobox", { name: "autoSaveInterval" }),
		);
		expect(
			screen.getAllByRole("option").map((option) => option.textContent),
		).toEqual(["seconds5", "seconds30", "seconds60", "minutes2", "minutes5"]);
		await user.click(screen.getByRole("option", { name: "seconds5" }));

		expect(onChange).toHaveBeenLastCalledWith({
			...SETTINGS_CENTER_TEST_SETTINGS.general,
			autoSaveInterval: "5",
		});
	});

	it("hides excerpt parameters until generation is enabled and offers only lengths", async () => {
		const user = userEvent.setup();
		render(
			<GeneralSettingsPage
				query=""
				searchEmptyIllustrationUrl="/plugin/search-empty.png"
				strings={strings}
			/>,
		);
		const toggle = screen.getByRole("switch", { name: "autoGenerateSummary" });
		expect(toggle.getAttribute("aria-checked")).toBe("false");
		expect(screen.queryByRole("combobox", { name: "summaryMode" })).toBeNull();
		await user.click(toggle);
		const select = screen.getByRole("combobox", { name: "summaryMode" });
		expect(select.textContent).toBe("summary55");
		await user.click(select);
		expect(
			screen.getAllByRole("option").map((option) => option.textContent),
		).toEqual(["summary55", "summary120", "summaryCustom"]);
	});

	it("excludes disabled excerpt parameters from the page search", () => {
		render(
			<GeneralSettingsPage
				query="summaryMode"
				searchEmptyIllustrationUrl="/plugin/search-empty.png"
				strings={strings}
			/>,
		);
		expect(screen.getByText(strings.noSearchResultsDescription)).not.toBeNull();
	});

	it("shows a bounded length control only for custom automatic summaries", async () => {
		const user = userEvent.setup();
		render(<GeneralSettingsPage query="" searchEmptyIllustrationUrl="/plugin/search-empty.png" strings={strings} />);
		await user.click(screen.getByRole("switch", { name: "autoGenerateSummary" }));
		const mode = screen.getByRole("combobox", { name: "summaryMode" });
		const length = () => screen.queryByRole<HTMLInputElement>("spinbutton", { name: "customSummaryLength" });
		expect(length()).toBeNull();
		await user.click(mode);
		await user.click(screen.getByRole("option", { name: "summaryCustom" }));
		const input = screen.getByRole<HTMLInputElement>("spinbutton", { name: "customSummaryLength" });
		expect(input.min).toBe("1");
		expect(input.max).toBe("1000");
		expect(input.value).toBe("120");
		await user.clear(input);
		expect(input.value).toBe("");
		await user.type(input, "73");
		expect(input.value).toBe("73");
		await user.tab();
		await user.clear(input);
		await user.type(input, "1001");
		await user.tab();
		expect(input.value).toBe("1001");
		expect(input.validity.rangeOverflow).toBe(true);
		await user.click(mode);
		await user.click(screen.getByRole("option", { name: "summary120" }));
		expect(length()).toBeNull();
		await user.click(mode);
		await user.click(screen.getByRole("option", { name: "summaryCustom" }));
		expect(length()?.value).toBe("73");
		for (const value of ["0", "1001", "1.5"]) {
			const current = screen.getByRole<HTMLInputElement>("spinbutton", { name: "customSummaryLength" });
			fireEvent.change(current, { target: { value } });
			expect(current.value).toBe("73");
		}
	});

	it("places status-bar display immediately after the default editing mode", () => {
		render(
			<GeneralSettingsPage
				query=""
				searchEmptyIllustrationUrl="/plugin/search-empty.png"
				settings={SETTINGS_CENTER_TEST_SETTINGS.general}
				strings={strings}
			/>,
		);

		const heading = screen.getByRole("heading", { name: "basePreferences" });
		const section = heading.closest("section");
		if (!section) throw new Error("general-base-preferences-section-missing");
		const labels = Array.from(
			section.querySelectorAll("[data-setting-label]"),
			(row) => row.getAttribute("data-setting-label"),
		);

		expect(labels.slice(0, 2)).toEqual([
			"defaultEditingMode",
			"statusBarDisplay",
		]);
	});

	it("saves the compact status-bar option with its canonical value", async () => {
		const user = userEvent.setup();
		const onChange = vi.fn();
		render(
			<GeneralSettingsPage
				onChange={onChange}
				query=""
				searchEmptyIllustrationUrl="/plugin/search-empty.png"
				settings={SETTINGS_CENTER_TEST_SETTINGS.general}
				strings={strings}
			/>,
		);

		await user.click(
			screen.getByRole("combobox", { name: "statusBarDisplay" }),
		);
		await user.click(screen.getByRole("option", { name: "compactStatusBar" }));

		expect(onChange).toHaveBeenLastCalledWith({
			...SETTINGS_CENTER_TEST_SETTINGS.general,
			statusBarMode: "compact",
		});
	});

	it("does not expose editor capabilities or WordPress category ownership as settings", () => {
		render(
			<GeneralSettingsPage
				query=""
				searchEmptyIllustrationUrl="/plugin/search-empty.png"
				settings={SETTINGS_CENTER_TEST_SETTINGS.general}
				strings={strings}
			/>,
		);

		expect(
			screen.queryByRole("switch", { name: "cleanPastedContent" }),
		).toBeNull();
		expect(
			screen.queryByRole("switch", { name: "smartListRecognition" }),
		).toBeNull();
		expect(
			screen.queryByRole("combobox", { name: "defaultCategory" }),
		).toBeNull();
		expect(
			screen.queryByRole("switch", { name: "featuredImagePlaceholder" }),
		).toBeNull();
	});
});
