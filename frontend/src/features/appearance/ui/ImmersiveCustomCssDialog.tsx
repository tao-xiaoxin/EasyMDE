import {
  createElement,
  useEffect,
  useId,
  useLayoutEffect,
  useMemo,
  useRef,
  useState
} from '@wordpress/element';

import type {
  CustomCssDialogStrings,
  CustomCssVariable
} from '../../../contracts/bootstrap/appearance-bootstrap';
import type {
  CustomCssPreviewErrorCode,
  CustomCssPreviewResult
} from '../../../contracts/ports/appearance-port';
import type { ImmersiveEnvironmentPort } from '../../../contracts/ports/immersive-environment-port';
import {
  CheckCircle2,
  CircleAlert,
  Info,
  Maximize,
  Minimize,
  RotateCcw,
  X
} from '../../../generated/lucide-icons';
import { scopeEditorStyleElement } from '../../../shared/css/editor-stylesheet-scope';
import {
  EDITOR_MESSAGE_ALERT_AUTO_DISMISS_MS,
  EditorMessageAlert
} from '../../../shared/ui/EditorMessageAlert';
import {
  CodeEditor,
  PreviewContent,
  ThemeSparkIcon
} from './ImmersiveCustomCssDialogParts';
import {
  buildImmersiveCustomCss,
  buildPreviewStyle,
  CATEGORY_ORDER,
  CSS_TARGETS,
  CUSTOM_CSS_PRESETS,
  type CustomCssPresetId,
  type CustomCssSaveError,
  customCssPlaceholder,
  customThemeNameLength,
  DEFAULT_THEME_VARIABLES,
  handleTabKeyDown,
  isHexColor,
  isThemeVariableKey,
  limitCustomThemeName,
  parseImmersiveCustomCss,
  type ThemeVariableCategory,
  type ThemeVariables
} from './immersive-custom-css-helpers';

export { buildImmersiveCustomCss };

export type CustomCssDialogMode = 'create' | 'edit' | 'duplicate';

type MessageAlertTimer = Pick<
  ImmersiveEnvironmentPort,
  'now' | 'schedule'
>;

type ImmersiveCustomCssDialogProps = Readonly<{
  initialCss: string;
  initialArticleThemeName: string;
  initialCodeThemeName: string;
  messageAlertTimer: MessageAlertTimer;
  mode?: CustomCssDialogMode;
  onApply: (input: Readonly<{
    articleThemeName: string;
    codeThemeName: string;
    css: string;
  }>) => Promise<
    Readonly<{ status: 'saved' }> |
    Readonly<{
      status: 'failed';
      code: 'duplicate-name' | 'not-found' | 'save-failed';
      message: string;
    }>
  >;
  onClose: () => void;
  onPreview: (
    css: string,
    signal: AbortSignal
  ) => Promise<CustomCssPreviewResult>;
  strings: CustomCssDialogStrings;
  title?: string;
  variables: ReadonlyArray<CustomCssVariable>;
}>;

const FOCUSABLE_SELECTOR = [
  'button:not([disabled])',
  'input:not([disabled])',
  'select:not([disabled])',
  'textarea:not([disabled])',
  '[contenteditable="true"]:not([aria-disabled="true"])',
  '[href]',
  '[tabindex]:not([tabindex="-1"])'
].join(', ');

function previewErrorMessage(
  strings: CustomCssDialogStrings,
  code?: CustomCssPreviewErrorCode
): string {
  if ('blocked' === code) return strings.previewBlockedError;
  if ('too-large' === code) return strings.previewTooLargeError;
  return strings.previewInvalid;
}

export function ImmersiveCustomCssDialog({
  initialCss,
  initialArticleThemeName,
  initialCodeThemeName,
  messageAlertTimer,
  mode = 'create',
  onApply,
  onClose,
  onPreview,
  strings,
  title,
  variables
}: ImmersiveCustomCssDialogProps) {
  const titleId = useId();
  const articleNameId = useId();
  const codeNameId = useId();
  const categoryTabId = useId();
  const categoryPanelId = useId();
  const cssTargetTabId = useId();
  const cssTargetPanelId = useId();
  const noticeId = useId();
  const variableLayerToggleId = useId();
  const dialogRef = useRef<HTMLElement>(null);
  const previewStyleRef = useRef<HTMLStyleElement>(null);
  const applyButtonRef = useRef<HTMLButtonElement>(null);
  const onCloseRef = useRef(onClose);
  const activeRef = useRef(true);
  const savingRef = useRef(false);
  const restoreApplyFocusRef = useRef(false);
  const saveErrorTimerRef = useRef<{
    deadline: number | null;
    error: CustomCssSaveError | null;
    remaining: number;
  }>({
    deadline: null,
    error: null,
    remaining: EDITOR_MESSAGE_ALERT_AUTO_DISMISS_MS
  });

  const parsedInitial = useMemo(
    () => parseImmersiveCustomCss(initialCss),
    [initialCss]
  );
  const hasInitialCss = '' !== initialCss.trim();
  const defaultArticleName = initialArticleThemeName || strings.defaultArticleName;
  const defaultCodeName = initialCodeThemeName || strings.defaultCodeName;

  const [selectedPresetId, setSelectedPresetId] =
    useState<CustomCssPresetId>('blue');
  const [articleName, setArticleName] = useState(defaultArticleName);
  const [codeName, setCodeName] = useState(defaultCodeName);
  const [themeVariables, setThemeVariables] = useState<ThemeVariables>(
    () => ({ ...parsedInitial.variables })
  );
  const [articleCustomCss, setArticleCustomCss] = useState(
    () => parsedInitial.articleCustomCss
  );
  const [codeCustomCss, setCodeCustomCss] = useState(
    () => parsedInitial.codeCustomCss
  );
  const [useVariableLayer, setUseVariableLayer] = useState(
    () => !hasInitialCss || parsedInitial.hasVariableSystem
  );
  const [cssTarget, setCssTarget] = useState<'article' | 'code'>('article');
  const [activeCategory, setActiveCategory] =
    useState<ThemeVariableCategory>('foundation');
  const [showCssEditor, setShowCssEditor] = useState(
    () => hasInitialCss && !parsedInitial.hasVariableSystem
  );
  const [cssEditorExpanded, setCssEditorExpanded] = useState(false);
  const cssEditorExpandedRef = useRef(cssEditorExpanded);
  cssEditorExpandedRef.current = cssEditorExpanded;
  const [isSaving, setIsSaving] = useState(false);
  const [saveError, setSaveError] = useState<CustomCssSaveError | null>(null);
  const [saveErrorFocused, setSaveErrorFocused] = useState(false);
  const [scopedPreviewCss, setScopedPreviewCss] = useState('');
  const [previewStatus, setPreviewStatus] =
    useState<'ready' | 'invalid' | 'unavailable'>('ready');
  const [previewErrorCode, setPreviewErrorCode] =
    useState<CustomCssPreviewErrorCode | undefined>(undefined);

  const resolvedTitle =
    title
    ?? ('edit' === mode
      ? strings.editTitle
      : 'duplicate' === mode
        ? strings.duplicateTitle
        : strings.createTitle);

  useEffect(() => {
    activeRef.current = true;
    return () => {
      activeRef.current = false;
    };
  }, []);

  useEffect(() => {
    onCloseRef.current = onClose;
  }, [onClose]);

  useEffect(() => {
    if (!isSaving && restoreApplyFocusRef.current) {
      restoreApplyFocusRef.current = false;
      applyButtonRef.current?.focus();
    }
  }, [isSaving]);

  useEffect(() => {
    const timerState = saveErrorTimerRef.current;
    if (!saveError) {
      timerState.deadline = null;
      timerState.error = null;
      timerState.remaining = EDITOR_MESSAGE_ALERT_AUTO_DISMISS_MS;
      return undefined;
    }
    if (timerState.error !== saveError) {
      timerState.deadline = null;
      timerState.error = saveError;
      timerState.remaining = EDITOR_MESSAGE_ALERT_AUTO_DISMISS_MS;
    }
    if (saveErrorFocused) return undefined;

    const scheduledError = saveError;
    const delay = timerState.remaining;
    timerState.deadline = messageAlertTimer.now() + delay;
    const cancel = messageAlertTimer.schedule(() => {
      timerState.deadline = null;
      timerState.remaining = 0;
      setSaveErrorFocused(false);
      setSaveError((currentError) =>
        currentError === scheduledError ? null : currentError
      );
    }, delay);
    return () => {
      cancel();
      if (
        timerState.error === scheduledError &&
        null !== timerState.deadline
      ) {
        timerState.remaining = Math.max(
          0,
          timerState.deadline - messageAlertTimer.now()
        );
        timerState.deadline = null;
      }
    };
  }, [messageAlertTimer, saveError, saveErrorFocused]);

  useEffect(() => {
    const dialog = dialogRef.current;
    if (!dialog) return undefined;
    const getFocusable = () =>
      Array.from(dialog.querySelectorAll<HTMLElement>(FOCUSABLE_SELECTOR)).filter(
        (element) => !element.closest('[hidden], [inert]')
      );
    getFocusable()[0]?.focus();

    const onKeyDown = (event: KeyboardEvent) => {
      if ('Escape' === event.key) {
        event.preventDefault();
        event.stopImmediatePropagation();
        if (savingRef.current) return;
        if (cssEditorExpandedRef.current) {
          setCssEditorExpanded(false);
        } else {
          onCloseRef.current();
        }
        return;
      }
      const focusable = getFocusable();
      if ('Tab' !== event.key || 0 === focusable.length) return;
      const first = focusable[0];
      const last = focusable[focusable.length - 1];
      if (event.shiftKey && document.activeElement === first) {
        event.preventDefault();
        last?.focus();
      } else if (!event.shiftKey && document.activeElement === last) {
        event.preventDefault();
        first?.focus();
      }
    };
    const documentRef = dialog.ownerDocument;
    documentRef.addEventListener('keydown', onKeyDown, true);
    return () => documentRef.removeEventListener('keydown', onKeyDown, true);
  }, []);

  useLayoutEffect(() => {
    const styleElement = previewStyleRef.current;
    if (!styleElement || !scopedPreviewCss || !styleElement.sheet) {
      return undefined;
    }
    try {
      const lease = scopeEditorStyleElement(styleElement, {
        rootSelector: '#easymde-editor-root'
      });
      return () => lease.dispose();
    } catch {
      return undefined;
    }
  }, [scopedPreviewCss]);

  const hasInvalidColor =
    useVariableLayer
    && Object.values(themeVariables).some((value) => !isHexColor(value));
  const hasMissingName = !articleName.trim() || !codeName.trim();
  const hasFormError =
    hasInvalidColor || hasMissingName || 'invalid' === previewStatus;

  const isCssDirty = useMemo(() => {
    if (!hasInitialCss) return true;
    if (
      articleCustomCss !== parsedInitial.articleCustomCss
      || codeCustomCss !== parsedInitial.codeCustomCss
      || useVariableLayer !== parsedInitial.hasVariableSystem
    ) {
      return true;
    }
    return Object.keys(themeVariables).some(
      (key) =>
        themeVariables[key as keyof ThemeVariables]
        !== parsedInitial.variables[key as keyof ThemeVariables]
    );
  }, [
    articleCustomCss,
    codeCustomCss,
    hasInitialCss,
    parsedInitial,
    themeVariables,
    useVariableLayer
  ]);

  const isDirty =
    articleName !== defaultArticleName
    || codeName !== defaultCodeName
    || isCssDirty;

  const categoryLabels: Readonly<Record<ThemeVariableCategory, string>> = {
    foundation: strings.foundationCategory,
    blocks: strings.blocksCategory,
    code: strings.codeCategory,
    alerts: strings.alertsCategory
  };
  const previewStyle = useMemo(
    () => (useVariableLayer ? buildPreviewStyle(themeVariables) : {}),
    [themeVariables, useVariableLayer]
  );
  const placeholder = useMemo(
    () => customCssPlaceholder(themeVariables, strings),
    [strings, themeVariables]
  );
  const previewCss = useMemo(
    () =>
      isCssDirty
        ? buildImmersiveCustomCss(
            themeVariables,
            articleCustomCss,
            codeCustomCss,
            useVariableLayer,
            parsedInitial.preservedOrder
          )
        : initialCss,
    [
      articleCustomCss,
      codeCustomCss,
      initialCss,
      isCssDirty,
      parsedInitial.preservedOrder,
      themeVariables,
      useVariableLayer
    ]
  );

  useEffect(() => {
    const controller = new AbortController();
    const timeout = window.setTimeout(() => {
      void onPreview(previewCss, controller.signal)
        .then((result) => {
          if (!controller.signal.aborted) {
            setPreviewStatus(result.status);
            if ('ready' === result.status) {
              setScopedPreviewCss(result.scopedCss);
              setPreviewErrorCode(undefined);
            } else {
              setPreviewErrorCode(result.code);
            }
          }
        })
        .catch(() => {
          if (!controller.signal.aborted) {
            setPreviewStatus('unavailable');
            setPreviewErrorCode(undefined);
          }
        });
    }, 180);
    return () => {
      window.clearTimeout(timeout);
      controller.abort();
    };
  }, [onPreview, previewCss]);

  const selectStarterPreset = (presetId: CustomCssPresetId) => {
    const preset = CUSTOM_CSS_PRESETS.find(({ id }) => id === presetId);
    if (!preset) return;
    setSelectedPresetId(preset.id);
    setThemeVariables({ ...preset.variables });
    setUseVariableLayer(true);

    const knownArticleDefaults = new Set([
      strings.defaultArticleName,
      ...CUSTOM_CSS_PRESETS.map((item) => item.defaultArticleName),
      ...CUSTOM_CSS_PRESETS.map((item) => strings[item.labelKey])
    ]);
    const knownCodeDefaults = new Set([
      strings.defaultCodeName,
      ...CUSTOM_CSS_PRESETS.map((item) => item.defaultCodeName),
      ...CUSTOM_CSS_PRESETS.map(
        (item) => `${strings[item.labelKey]} ${strings.codeCategory}`.trim()
      )
    ]);
    if (!articleName.trim() || knownArticleDefaults.has(articleName)) {
      setArticleName(
        limitCustomThemeName(
          'blue' === preset.id ? strings.defaultArticleName : strings[preset.labelKey]
        )
      );
    }
    if (!codeName.trim() || knownCodeDefaults.has(codeName)) {
      setCodeName(
        limitCustomThemeName(
          'blue' === preset.id
            ? strings.defaultCodeName
            : `${strings[preset.labelKey]} ${strings.codeCategory}`
        )
      );
    }
  };

  const resetAll = () => {
    if ('edit' === mode || 'duplicate' === mode || hasInitialCss) {
      setArticleName(defaultArticleName);
      setCodeName(defaultCodeName);
      setThemeVariables({ ...parsedInitial.variables });
      setArticleCustomCss(parsedInitial.articleCustomCss);
      setCodeCustomCss(parsedInitial.codeCustomCss);
      setUseVariableLayer(!hasInitialCss || parsedInitial.hasVariableSystem);
    } else {
      const preset =
        CUSTOM_CSS_PRESETS.find(({ id }) => id === selectedPresetId)
        ?? CUSTOM_CSS_PRESETS[0];
      setArticleName(strings.defaultArticleName);
      setCodeName(strings.defaultCodeName);
      setSelectedPresetId('blue');
      setThemeVariables({
        ...(preset && 'blue' === preset.id
          ? preset.variables
          : DEFAULT_THEME_VARIABLES)
      });
      setArticleCustomCss('');
      setCodeCustomCss('');
      setUseVariableLayer(true);
    }
    setCssTarget('article');
    setActiveCategory('foundation');
    setCssEditorExpanded(false);
    setSaveErrorFocused(false);
    setSaveError(null);
  };

  const resetCurrentPanel = () => {
    if (showCssEditor) {
      if ('article' === cssTarget) {
        setArticleCustomCss('edit' === mode ? parsedInitial.articleCustomCss : '');
      } else {
        setCodeCustomCss('edit' === mode ? parsedInitial.codeCustomCss : '');
      }
      return;
    }
    if ('edit' === mode) {
      setThemeVariables({ ...parsedInitial.variables });
      return;
    }
    const preset =
      CUSTOM_CSS_PRESETS.find(({ id }) => id === selectedPresetId)
      ?? CUSTOM_CSS_PRESETS[0];
    setThemeVariables({ ...(preset?.variables ?? DEFAULT_THEME_VARIABLES) });
    setUseVariableLayer(true);
  };

  const closeDialog = () => {
    if (!savingRef.current) onClose();
  };

  const applyCustomTheme = async () => {
    if (savingRef.current || hasFormError) return;
    restoreApplyFocusRef.current =
      dialogRef.current?.ownerDocument.activeElement === applyButtonRef.current;
    savingRef.current = true;
    setIsSaving(true);
    setSaveErrorFocused(false);
    setSaveError(null);
    try {
      const result = await onApply({
        articleThemeName: articleName.trim(),
        codeThemeName: codeName.trim(),
        css: isCssDirty
          ? buildImmersiveCustomCss(
              themeVariables,
              articleCustomCss,
              codeCustomCss,
              useVariableLayer,
              parsedInitial.preservedOrder
            )
          : initialCss
      });
      if (!activeRef.current) return;
      if ('saved' === result.status) {
        onClose();
      } else {
        setSaveError(result);
      }
    } finally {
      savingRef.current = false;
      if (activeRef.current) setIsSaving(false);
    }
  };

  const statusText = hasInvalidColor
    ? strings.invalidColor
    : hasMissingName
      ? strings.missingName
      : 'invalid' === previewStatus
        ? strings.previewInvalidBadge
        : 'edit' === mode
          ? isDirty
            ? strings.modifiedPendingSave
            : strings.readyStatus
          : strings.unsavedChanges;

  const duplicateNameInvalid = 'duplicate-name' === saveError?.code;

  return (
    <div className="easymde-immersive-custom-css-backdrop">
      <section
        ref={dialogRef}
        role="dialog"
        aria-modal="true"
        aria-labelledby={titleId}
        aria-busy={isSaving}
        className={`easymde-immersive-custom-css-dialog${
          cssEditorExpanded ? ' is-code-expanded' : ''
        }`}
      >
        <header hidden={cssEditorExpanded}>
          <div>
            <ThemeSparkIcon />
            <h1 id={titleId}>{resolvedTitle}</h1>
          </div>
          <p>{strings.description}</p>
          <button
            type="button"
            aria-label={strings.close}
            title={strings.closeTitle}
            disabled={isSaving}
            onClick={closeDialog}
          >
            <X size={24} strokeWidth={1.8} />
          </button>
        </header>

        {saveError && !cssEditorExpanded ? (
          <div className="easymde-immersive-custom-css-error-row">
            <div className="easymde-editor-message-alert-host is-dialog-compact">
              <EditorMessageAlert
                closeLabel={strings.close}
                density="compact"
                message={saveError.message}
                messageId={noticeId}
                onDismiss={() => {
                  setSaveErrorFocused(false);
                  setSaveError(null);
                }}
                onFocusChange={setSaveErrorFocused}
                returnFocusTo={() => applyButtonRef.current}
                type="error"
              />
            </div>
          </div>
        ) : null}

        <div
          className="easymde-immersive-custom-css-names"
          hidden={cssEditorExpanded}
        >
          <label htmlFor={articleNameId}>{strings.articleThemeName}</label>
          <div>
            <input
              id={articleNameId}
              aria-describedby={duplicateNameInvalid ? noticeId : undefined}
              aria-invalid={duplicateNameInvalid ? true : undefined}
              disabled={isSaving}
              value={articleName}
              placeholder={strings.articleNamePlaceholder}
              onChange={(event) => {
                setArticleName(limitCustomThemeName(event.currentTarget.value));
                setSaveError((current) =>
                  'duplicate-name' === current?.code ? null : current
                );
              }}
            />
            <span>{customThemeNameLength(articleName)}/30</span>
          </div>
          <label htmlFor={codeNameId}>{strings.codeThemeName}</label>
          <div>
            <input
              id={codeNameId}
              aria-describedby={duplicateNameInvalid ? noticeId : undefined}
              aria-invalid={duplicateNameInvalid ? true : undefined}
              disabled={isSaving}
              value={codeName}
              placeholder={strings.codeNamePlaceholder}
              onChange={(event) => {
                setCodeName(limitCustomThemeName(event.currentTarget.value));
                setSaveError((current) =>
                  'duplicate-name' === current?.code ? null : current
                );
              }}
            />
            <span>{customThemeNameLength(codeName)}/30</span>
          </div>
          <div
            className={`easymde-immersive-custom-css-validity${
              hasFormError ? ' is-error' : ''
            }`}
          >
            {hasFormError ? (
              <CircleAlert size={18} strokeWidth={2} />
            ) : (
              <CheckCircle2 size={18} strokeWidth={2} />
            )}
            <span>{statusText}</span>
          </div>
        </div>

        <div className="easymde-immersive-custom-css-main">
          <div className="easymde-immersive-custom-css-grid">
            <section
              className="easymde-immersive-custom-css-preview"
              hidden={cssEditorExpanded}
            >
              <div>
                <span>
                  <h2>{strings.previewTitle}</h2>
                  <span className="easymde-immersive-custom-css-live">
                    {strings.livePreview}
                  </span>
                </span>
                <small title={strings.previewHelp}>
                  <Info size={13} />
                  <span>{strings.previewHelp}</span>
                </small>
              </div>
              <div>
                <style key={scopedPreviewCss} ref={previewStyleRef}>
                  {scopedPreviewCss}
                </style>
                <PreviewContent strings={strings} style={previewStyle} />
              </div>
            </section>

            <section className="easymde-immersive-custom-css-controls">
              <div className="easymde-immersive-custom-css-controls-header">
                <fieldset
                  aria-label={strings.editorModeGroupLabel}
                  className="easymde-immersive-custom-css-mode-switch"
                >
                  <button
                    type="button"
                    disabled={isSaving}
                    aria-pressed={!showCssEditor}
                    onClick={() => {
                      setCssEditorExpanded(false);
                      setShowCssEditor(false);
                    }}
                  >
                    {strings.themeVariables}
                  </button>
                  <button
                    type="button"
                    disabled={isSaving}
                    aria-pressed={showCssEditor}
                    onClick={() => setShowCssEditor(true)}
                  >
                    {strings.customCssCode}
                  </button>
                </fieldset>
                <div className="easymde-immersive-custom-css-controls-actions">
                  <button
                    type="button"
                    disabled={isSaving}
                    onClick={resetCurrentPanel}
                  >
                    <RotateCcw size={15} strokeWidth={1.8} />
                    {strings.reset}
                  </button>
                  {showCssEditor ? (
                    <button
                      type="button"
                      disabled={isSaving}
                      aria-expanded={cssEditorExpanded}
                      aria-label={
                        cssEditorExpanded
                          ? strings.shrinkCode
                          : strings.expandCode
                      }
                      title={
                        cssEditorExpanded
                          ? strings.shrinkCode
                          : strings.expandCode
                      }
                      onClick={() => setCssEditorExpanded((value) => !value)}
                    >
                      {cssEditorExpanded ? (
                        <Minimize size={15} strokeWidth={1.8} />
                      ) : (
                        <Maximize size={15} strokeWidth={1.8} />
                      )}
                    </button>
                  ) : null}
                </div>
              </div>

              {showCssEditor ? (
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
                        aria-controls={`${cssTargetPanelId}-${target}`}
                        tabIndex={target === cssTarget ? 0 : -1}
                        onClick={() => setCssTarget(target)}
                        onKeyDown={(event) =>
                          handleTabKeyDown(
                            event,
                            CSS_TARGETS,
                            target,
                            setCssTarget
                          )
                        }
                      >
                        {'article' === target
                          ? strings.articleCss
                          : strings.codeCss}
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
                        {useVariableLayer
                          ? ` · ${strings.customCssCodeHint}`
                          : ''}
                      </span>
                    </p>
                    <CodeEditor
                      disabled={isSaving}
                      label={strings.customCssCodeTitle}
                      value={
                        'article' === cssTarget
                          ? articleCustomCss
                          : codeCustomCss
                      }
                      onChange={
                        'article' === cssTarget
                          ? setArticleCustomCss
                          : setCodeCustomCss
                      }
                      placeholder={placeholder}
                    />
                  </div>
                </div>
              ) : (
                <div className="easymde-immersive-custom-css-variable-panel">
                  {'create' === mode && !hasInitialCss ? (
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
                            onClick={() => selectStarterPreset(preset.id)}
                          >
                            <span
                              className="easymde-immersive-custom-css-preset-dot"
                              aria-hidden="true"
                              style={{
                                background: preset.variables.primaryColor
                              }}
                            />
                            {strings[preset.labelKey]}
                          </button>
                        ))}
                      </div>
                    </fieldset>
                  ) : null}

                  {hasInitialCss && !parsedInitial.hasVariableSystem ? (
                    <div className="easymde-immersive-custom-css-legacy-notice">
                      <label htmlFor={variableLayerToggleId}>
                        <input
                          id={variableLayerToggleId}
                          type="checkbox"
                          disabled={isSaving}
                          checked={useVariableLayer}
                          onChange={(event) =>
                            setUseVariableLayer(event.currentTarget.checked)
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
                        aria-controls={`${categoryPanelId}-${category}`}
                        tabIndex={category === activeCategory ? 0 : -1}
                        onClick={() => setActiveCategory(category)}
                        onKeyDown={(event) =>
                          handleTabKeyDown(
                            event,
                            CATEGORY_ORDER,
                            category,
                            setActiveCategory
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
                          variable.category === activeCategory &&
                          isThemeVariableKey(variable.id)
                      )
                      .map((variable) => {
                        if (!isThemeVariableKey(variable.id)) return null;
                        const value = themeVariables[variable.id];
                        const valid = isHexColor(value);
                        return (
                          <div key={variable.id}>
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
                                  onChange={(event) => {
                                    const nextValue =
                                      event.currentTarget.value.toUpperCase();
                                    setUseVariableLayer(true);
                                    setThemeVariables((current) => ({
                                      ...current,
                                      [variable.id]: nextValue
                                    }));
                                  }}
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
                              onChange={(event) => {
                                const nextValue =
                                  event.currentTarget.value.toUpperCase();
                                setUseVariableLayer(true);
                                setThemeVariables((current) => ({
                                  ...current,
                                  [variable.id]: nextValue
                                }));
                              }}
                            />
                          </div>
                        );
                      })}
                  </div>
                </div>
              )}
            </section>
          </div>
        </div>

        <footer
          hidden={
            cssEditorExpanded
            && 'invalid' !== previewStatus
            && 'unavailable' !== previewStatus
          }
        >
          {'invalid' === previewStatus || 'unavailable' === previewStatus ? (
            <div
              className={`easymde-immersive-custom-css-notice ${
                'invalid' === previewStatus ? 'is-error' : 'is-info'
              }`}
              role="status"
              aria-live="polite"
              aria-atomic="true"
            >
              {'invalid' === previewStatus ? (
                <CircleAlert size={18} strokeWidth={2} aria-hidden="true" />
              ) : (
                <Info size={18} strokeWidth={2} aria-hidden="true" />
              )}
              <span>
                {'invalid' === previewStatus
                  ? previewErrorMessage(strings, previewErrorCode)
                  : strings.previewUnavailable}
              </span>
            </div>
          ) : null}
          <div
            className="easymde-immersive-custom-css-actions"
            hidden={cssEditorExpanded}
          >
            <button type="button" disabled={isSaving} onClick={closeDialog}>
              {strings.cancel}
            </button>
            <button type="button" disabled={isSaving} onClick={resetAll}>
              {'edit' === mode ? strings.resetChanges : strings.resetAll}
            </button>
            <button
              ref={applyButtonRef}
              type="button"
              className="is-primary"
              disabled={hasFormError || isSaving}
              onClick={applyCustomTheme}
            >
              {'edit' === mode ? strings.saveChanges : strings.applyCustomTheme}
            </button>
          </div>
        </footer>
      </section>
    </div>
  );
}
