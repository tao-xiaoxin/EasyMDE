import { describe, expect, it } from "vitest";
import {
	stripZeroLineHeightFromFontShorthand,
	TASK_CHECKBOX_PORTABLE_CHECKMARK_FONT_FAMILY,
	taskCheckboxPortableGlyphFont,
} from "./wechat-task-checkbox-style";

describe("wechat-task-checkbox-style", () => {
	function createTaskCheckbox(): HTMLInputElement {
		const ul = document.createElement("ul");
		ul.className = "task-list";
		const li = document.createElement("li");
		li.className = "task-list-item";
		const input = document.createElement("input");
		input.type = "checkbox";
		input.className = "easymde-task-checkbox";
		li.appendChild(input);
		ul.appendChild(li);
		return input;
	}

	it("replaces non-system font families after calc(), clamp(), min(), and max() font-size tokens in font shorthands", () => {
		const checkbox = createTaskCheckbox();
		expect(
			taskCheckboxPortableGlyphFont(
				checkbox,
				"font",
				'700 calc(10px + 2px) "CustomSerif"',
				true,
				"✓",
			),
		).toBe(`700 calc(10px + 2px) ${TASK_CHECKBOX_PORTABLE_CHECKMARK_FONT_FAMILY}`);

		expect(
			taskCheckboxPortableGlyphFont(
				checkbox,
				"font",
				'600 clamp(10px, 2vw, 14px) Georgia, serif',
				true,
				"✓",
			),
		).toBe(
			`600 clamp(10px, 2vw, 14px) ${TASK_CHECKBOX_PORTABLE_CHECKMARK_FONT_FAMILY}`,
		);

		expect(
			taskCheckboxPortableGlyphFont(
				checkbox,
				"font",
				'min(12px, 14px) "CustomSerif"',
				true,
				"✔",
			),
		).toBe(`min(12px, 14px) ${TASK_CHECKBOX_PORTABLE_CHECKMARK_FONT_FAMILY}`);

		expect(
			taskCheckboxPortableGlyphFont(
				checkbox,
				"font",
				'max(10px, 12px) "CustomSerif"',
				true,
				"✓",
			),
		).toBe(`max(10px, 12px) ${TASK_CHECKBOX_PORTABLE_CHECKMARK_FONT_FAMILY}`);

		// System sans family remains untouched even with calc() size.
		expect(
			taskCheckboxPortableGlyphFont(
				checkbox,
				"font",
				"700 calc(10px + 2px) Arial, sans-serif",
				true,
				"✓",
			),
		).toBe("700 calc(10px + 2px) Arial, sans-serif");
	});

	it("strips zero line-height from font shorthands while ignoring slashes inside quotes and math functions", () => {
		expect(
			stripZeroLineHeightFromFontShorthand(
				'700 calc(10px / 2 + 8px) / 0px "CustomSerif"',
			),
		).toBe('700 calc(10px / 2 + 8px) "CustomSerif"');
		expect(
			stripZeroLineHeightFromFontShorthand('12px / 0 "Font / Name"'),
		).toBe('12px "Font / Name"');
		expect(
			stripZeroLineHeightFromFontShorthand('12px "Font / 0px Name"'),
		).toBe('12px "Font / 0px Name"');
	});
});
