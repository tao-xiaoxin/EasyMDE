import { createElement, useEffect, useRef } from '@wordpress/element';
import type {
  CSSProperties,
  KeyboardEvent as ReactKeyboardEvent
} from 'react';

import type {
  CustomCssDialogStrings,
  CustomCssVariable,
  CustomCssVariableId
} from '../../../contracts/bootstrap/appearance-bootstrap';
import { Info, Link2 } from '../../../generated/lucide-icons';
import { CodeMirrorCssEditor } from './CodeMirrorCssEditor';
import {
  CATEGORY_ORDER,
  CSS_TARGETS,
  CUSTOM_CSS_PRESETS,
  type CustomCssPresetId,
  isHexColor,
  isThemeVariableKey,
  type ThemeVariableCategory,
  type ThemeVariables
} from './immersive-custom-css-presets';

export function handleTabKeyDown<T extends string>(
  event: ReactKeyboardEvent<HTMLButtonElement>,
  options: ReadonlyArray<T>,
  current: T,
  onSelect: (value: T) => void
) {
  const currentIndex = options.indexOf(current);
  let nextIndex: number;

  switch (event.key) {
    case 'ArrowLeft':
    case 'ArrowUp':
      nextIndex = (currentIndex - 1 + options.length) % options.length;
      break;
    case 'ArrowRight':
    case 'ArrowDown':
      nextIndex = (currentIndex + 1) % options.length;
      break;
    case 'Home':
      nextIndex = 0;
      break;
    case 'End':
      nextIndex = options.length - 1;
      break;
    default:
      return;
  }

  event.preventDefault();
  const next = options[nextIndex];
  if (undefined === next) {
    throw new Error('Tab keyboard navigation resolved an invalid index.');
  }
  onSelect(next);
  const tabs = event.currentTarget.parentElement?.querySelectorAll<HTMLElement>(
    '[role="tab"]'
  );
  tabs?.[nextIndex]?.focus();
}

export function ThemeSparkIcon() {
  return (
    <svg aria-hidden="true" viewBox="0 0 28 28" width="23" height="23">
      <path
        d="M13.1 1.8c.9 5.8 4.3 9.2 10.1 10.1-5.8.9-9.2 4.3-10.1 10.1C12.2 16.2 8.8 12.8 3 11.9c5.8-.9 9.2-4.3 10.1-10.1Z"
        fill="#5674F7"
      />
      <path
        d="M22.5 18.4c.35 2.25 1.7 3.6 3.95 3.95-2.25.35-3.6 1.7-3.95 3.95-.35-2.25-1.7-3.6-3.95-3.95 2.25-.35 3.6-1.7 3.95-3.95Z"
        fill="#8A67F7"
      />
    </svg>
  );
}

export function PreviewContent({
  strings,
  style
}: Readonly<{
  strings: CustomCssDialogStrings;
  style: CSSProperties;
}>) {
  const previewRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const node = previewRef.current;
    if (!node) return undefined;
    const blockInteractiveDefaults = (event: MouseEvent) => {
      const target = event.target as HTMLElement | null;
      if (target?.closest('a, summary, input')) {
        event.preventDefault();
      }
    };
    node.addEventListener('click', blockInteractiveDefaults);
    node.addEventListener('mousedown', blockInteractiveDefaults);
    node.addEventListener('auxclick', blockInteractiveDefaults);
    return () => {
      node.removeEventListener('click', blockInteractiveDefaults);
      node.removeEventListener('mousedown', blockInteractiveDefaults);
      node.removeEventListener('auxclick', blockInteractiveDefaults);
    };
  }, []);

  return (
    <div
      ref={previewRef}
      className="easymde-custom-theme-preview easymde-immersive-workspace__custom-css-preview-content"
      style={style}
    >
      <h1>{strings.previewHeadingOne}</h1>
      <h2>{strings.previewHeadingTwo}</h2>
      <p>{strings.previewBodyText}</p>
      <p>
        {strings.previewParagraph} <strong>{strings.previewBoldText}</strong>
        {strings.previewInlineSeparator}
        <em>{strings.previewItalicText}</em>
        {strings.previewInlineSeparator}
        <del>{strings.previewDeletedText}</del>
        {strings.previewInlineSeparator}
        <mark>{strings.previewHighlight}</mark>
        {strings.previewInlineSeparator}
        <code>{strings.previewInlineCode}</code>{' '}
        {strings.previewInlineConjunction}<kbd>Ctrl K</kbd>
        {strings.previewSentenceEnd}
      </p>
      <pre>
        <code className="code-block hljs">
          <span className="code-preview-line">
            <span>
              <span className="hljs-keyword">const</span> message ={' '}
              <span className="hljs-string">&quot;Hello, EasyMDE!&quot;</span>
              {';'}
            </span>
          </span>
          <span className="code-preview-line">
            <span className="hljs-comment">
              {'// '}
              {strings.previewCodeComment}
            </span>
          </span>
          <span className="code-preview-line">
            <span>
              <span className="hljs-title function_">renderTheme</span>(message);
            </span>
          </span>
        </code>
      </pre>
      <blockquote>{strings.previewBlockquote}</blockquote>
      <div className="preview-list-grid">
        <ul>
          <li>{strings.previewUnorderedItem}</li>
          <li className="task-item">
            <input
              type="checkbox"
              checked
              readOnly
              tabIndex={-1}
              aria-hidden="true"
            />
            {strings.previewCompletedTask}
          </li>
        </ul>
        <ol>
          <li>{strings.previewOrderedItem}</li>
          <li>{strings.previewSecondStep}</li>
        </ol>
      </div>
      <table>
        <thead>
          <tr>
            {[1, 2, 3].map((number) => (
              <th key={number}>{strings.previewTableHeader} {number}</th>
            ))}
          </tr>
        </thead>
        <tbody>
          <tr>
            {[1, 2, 3].map((number) => (
              <td key={number}>{strings.previewTableContent} {number}</td>
            ))}
          </tr>
          <tr>
            {[4, 5, 6].map((number) => (
              <td key={number}>{strings.previewTableContent} {number}</td>
            ))}
          </tr>
        </tbody>
      </table>
      <a
        id="preview-link"
        href="#preview-link"
        tabIndex={-1}
      >
        <Link2 aria-hidden="true" size={15} />
        {strings.previewLink}
      </a>
      <div className="preview-alert-grid">
        <aside className="markdown-alert-note">
          <strong>{strings.previewNoteLabel}</strong>
          <span>{strings.previewInformation}</span>
        </aside>
        <aside className="markdown-alert-tip">
          <strong>{strings.previewTipLabel}</strong>
          <span>{strings.previewSuccess}</span>
        </aside>
        <aside className="markdown-alert-warning">
          <strong>{strings.previewWarningLabel}</strong>
          <span>{strings.previewWarning}</span>
        </aside>
        <aside className="markdown-alert-caution">
          <strong>{strings.previewCautionLabel}</strong>
          <span>{strings.previewDanger}</span>
        </aside>
      </div>
      <details open>
        <summary tabIndex={-1}>
          {strings.previewDetails}
        </summary>
        <p>{strings.previewDetailsContent}</p>
      </details>
      <dl>
        <dt>{strings.previewDefinitionTerm}</dt>
        <dd>{strings.previewDefinitionDescription}</dd>
      </dl>
      <hr />
      <h3>{strings.previewSupplementalHeading}</h3>
      <p>
        {strings.previewSupplementalText}
        <sup>
          <a
            href="#preview-footnote"
            tabIndex={-1}
          >
            [1]
          </a>
        </sup>
      </p>
      <div id="preview-footnote" className="footnotes">
        {strings.previewFootnote}
      </div>
    </div>
  );
}

export function CustomCssCodePanel({
  articleCustomCss,
  codeCustomCss,
  cssTarget,
  cssTargetPanelId,
  cssTargetTabId,
  isSaving,
  onArticleCustomCssChange,
  onCodeCustomCssChange,
  onCssTargetChange,
  placeholder,
  strings,
  useVariableLayer
}: Readonly<{
  articleCustomCss: string;
  codeCustomCss: string;
  cssTarget: 'article' | 'code';
  cssTargetPanelId: string;
  cssTargetTabId: string;
  isSaving: boolean;
  onArticleCustomCssChange: (value: string) => void;
  onCodeCustomCssChange: (value: string) => void;
  onCssTargetChange: (target: 'article' | 'code') => void;
  placeholder: string;
  strings: CustomCssDialogStrings;
  useVariableLayer: boolean;
}>) {
  return (
    <div className="easymde-immersive-custom-css-code-panel">
      <div
        role="tablist"
        aria-label={strings.saveTarget}
        className="easymde-immersive-custom-css-targets"
      >
        {CSS_TARGETS.map((target) => (
          <button
            key={target}
            id={`${cssTargetTabId}-${target}`}
            type="button"
            disabled={isSaving}
            role="tab"
            aria-selected={target === cssTarget}
            aria-controls={
              target === cssTarget ? `${cssTargetPanelId}-${target}` : undefined
            }
            tabIndex={target === cssTarget ? 0 : -1}
            onClick={() => onCssTargetChange(target)}
            onKeyDown={(event) =>
              handleTabKeyDown(event, CSS_TARGETS, target, onCssTargetChange)
            }
          >
            {'article' === target ? strings.articleCss : strings.codeCss}
          </button>
        ))}
      </div>
      <div
        key={cssTarget}
        id={`${cssTargetPanelId}-${cssTarget}`}
        role="tabpanel"
        aria-labelledby={`${cssTargetTabId}-${cssTarget}`}
        className="easymde-immersive-custom-css-code-content"
      >
        <p>
          <Info size={15} />
          <span>
            {'article' === cssTarget
              ? strings.articleCssHelp
              : strings.codeCssHelp}
            {useVariableLayer ? ` · ${strings.customCssCodeHint}` : ''}
          </span>
        </p>
        <CodeMirrorCssEditor
          disabled={isSaving}
          label={strings.customCssCodeTitle}
          value={'article' === cssTarget ? articleCustomCss : codeCustomCss}
          onChange={
            'article' === cssTarget
              ? onArticleCustomCssChange
              : onCodeCustomCssChange
          }
          placeholder={placeholder}
        />
      </div>
    </div>
  );
}

export function CustomCssVariablePanel({
  activeCategory,
  canShowStarterPresets,
  categoryLabels,
  categoryPanelId,
  categoryTabId,
  isSaving,
  onActiveCategoryChange,
  onSelectStarterPreset,
  onUseVariableLayerChange,
  onVariableChange,
  selectedPresetId,
  showLegacyNotice,
  strings,
  themeVariables,
  useVariableLayer,
  variableLayerToggleId,
  variables
}: Readonly<{
  activeCategory: ThemeVariableCategory;
  canShowStarterPresets: boolean;
  categoryLabels: Readonly<Record<ThemeVariableCategory, string>>;
  categoryPanelId: string;
  categoryTabId: string;
  isSaving: boolean;
  onActiveCategoryChange: (category: ThemeVariableCategory) => void;
  onSelectStarterPreset: (presetId: CustomCssPresetId) => void;
  onUseVariableLayerChange: (enabled: boolean) => void;
  onVariableChange: (id: CustomCssVariableId, value: string) => void;
  selectedPresetId: CustomCssPresetId;
  showLegacyNotice: boolean;
  strings: CustomCssDialogStrings;
  themeVariables: ThemeVariables;
  useVariableLayer: boolean;
  variableLayerToggleId: string;
  variables: ReadonlyArray<CustomCssVariable>;
}>) {
  return (
    <div className="easymde-immersive-custom-css-variable-panel">
      {canShowStarterPresets ? (
        <fieldset
          className="easymde-immersive-custom-css-presets"
          aria-label={strings.starterPresetLabel}
        >
          <span className="easymde-immersive-custom-css-presets-label">
            {strings.starterPresetLabel}
          </span>
          <div className="easymde-immersive-custom-css-presets-list">
            {CUSTOM_CSS_PRESETS.map((preset) => (
              <button
                key={preset.id}
                type="button"
                disabled={isSaving}
                aria-pressed={preset.id === selectedPresetId}
                onClick={() => onSelectStarterPreset(preset.id)}
              >
                <span
                  className="easymde-immersive-custom-css-preset-dot"
                  aria-hidden="true"
                  style={{ background: preset.variables.primaryColor }}
                />
                {strings[preset.labelKey]}
              </button>
            ))}
          </div>
        </fieldset>
      ) : null}

      {showLegacyNotice ? (
        <div className="easymde-immersive-custom-css-legacy-notice">
          <label htmlFor={variableLayerToggleId}>
            <input
              id={variableLayerToggleId}
              type="checkbox"
              disabled={isSaving}
              checked={useVariableLayer}
              onChange={(event) =>
                onUseVariableLayerChange(event.currentTarget.checked)
              }
            />
            <span>{strings.enableVariableLayer}</span>
          </label>
          <p>{strings.legacyRawCssNotice}</p>
        </div>
      ) : null}

      <div
        role="tablist"
        aria-label={strings.themeVariableCategories}
        className="easymde-immersive-custom-css-categories"
      >
        {CATEGORY_ORDER.map((category) => (
          <button
            key={category}
            id={`${categoryTabId}-${category}`}
            type="button"
            disabled={isSaving}
            role="tab"
            aria-selected={category === activeCategory}
            aria-controls={
              category === activeCategory
                ? `${categoryPanelId}-${category}`
                : undefined
            }
            tabIndex={category === activeCategory ? 0 : -1}
            onClick={() => onActiveCategoryChange(category)}
            onKeyDown={(event) =>
              handleTabKeyDown(
                event,
                CATEGORY_ORDER,
                category,
                onActiveCategoryChange
              )
            }
          >
            {categoryLabels[category]}
          </button>
        ))}
      </div>
      <div
        key={activeCategory}
        id={`${categoryPanelId}-${activeCategory}`}
        role="tabpanel"
        aria-label={strings.themeVariablePanelLabel.replace(
          '%s',
          categoryLabels[activeCategory]
        )}
        aria-labelledby={`${categoryTabId}-${activeCategory}`}
        className="easymde-immersive-custom-css-variable-list"
      >
        {variables
          .filter(
            (variable) =>
              variable.category === activeCategory
              && isThemeVariableKey(variable.id)
          )
          .map((variable) => {
            if (!isThemeVariableKey(variable.id)) return null;
            const variableId = variable.id;
            const value = themeVariables[variableId];
            const valid = isHexColor(value);
            return (
              <div key={variableId}>
                <div>
                  <label>
                    <span
                      aria-hidden="true"
                      style={valid ? { background: value } : undefined}
                    />
                    <input
                      type="color"
                      disabled={isSaving}
                      aria-label={strings.colorPickerLabel.replace(
                        '%s',
                        variable.label
                      )}
                      value={valid ? value : '#000000'}
                      onChange={(event) =>
                        onVariableChange(
                          variableId,
                          event.currentTarget.value.toUpperCase()
                        )
                      }
                    />
                  </label>
                  <span className="easymde-immersive-custom-css-variable-label">
                    {variable.label}
                  </span>
                </div>
                <span>{variable.description}</span>
                <input
                  aria-label={variable.label}
                  disabled={isSaving}
                  aria-invalid={!valid}
                  value={value}
                  maxLength={7}
                  onChange={(event) =>
                    onVariableChange(
                      variableId,
                      event.currentTarget.value.toUpperCase()
                    )
                  }
                />
              </div>
            );
          })}
      </div>
    </div>
  );
}
