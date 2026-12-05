import {
  createElement,
  Fragment,
  useEffect,
  useLayoutEffect,
  useRef,
  useState
} from '@wordpress/element';

import type {
  AppearanceBootstrap,
  AppearanceSnapshot,
  AppearanceState,
  AppearanceStrings,
  CustomCssItem
} from '../../../contracts/bootstrap/appearance-bootstrap';
import type { AppearancePort } from '../../../contracts/ports/appearance-port';
import type { ImmersiveEnvironmentPort } from '../../../contracts/ports/immersive-environment-port';
import {
  ChevronDown,
  Palette
} from '../../../generated/lucide-icons';
import type { EditorMessageAlertType } from '../../../shared/ui/EditorMessageAlert';
import { OrdinarySelect } from '../../../shared/ui/OrdinarySelect';
import type { CustomCssDialogMode } from './ImmersiveCustomCssDialog';
import { appendDuplicateSuffix } from './immersive-custom-css-presets';
import { ImmersiveCustomThemeList } from './ImmersiveCustomThemeList';
import {
  associatedCodeTheme,
  buildArticleThemeOptions,
  buildCodeThemeOptions,
  customCssCodeTheme,
  ImmersiveThemeSelect,
  resolveActiveArticleSwatch,
  selectedArticleValue,
  selectedCodeThemeValue,
  ThemeSettingsIcon
} from './ImmersiveThemeSelect';
import { LazyImmersiveCustomCssDialog } from './LazyImmersiveCustomCssDialog';

type MessageAlertTimer = Pick<
  ImmersiveEnvironmentPort,
  'now' | 'schedule'
>;

export type AppearanceControlsSession = Readonly<{
  close: () => void;
  replaceSnapshot: (
    snapshot: AppearanceSnapshot,
    codeThemeExplicit: boolean
  ) => boolean;
}>;

export type AppearanceNotification = Readonly<{
  id: 'appearance-custom-css';
  message: string;
  type: EditorMessageAlertType;
}>;

type AppearanceControlsCommonProps = Readonly<{
  bootstrap: AppearanceBootstrap;
  port: AppearancePort;
  onFailure: () => void;
  onNotification?: (notification: AppearanceNotification) => void;
  onNotificationDismiss?: (id: AppearanceNotification['id']) => void;
  onReady: (session: AppearanceControlsSession) => void;
  immersiveLabel?: string;
  immersiveTitle?: string;
}>;
type AppearanceControlsProps = AppearanceControlsCommonProps & Readonly<
  | {
    messageAlertTimer: MessageAlertTimer;
    variant: 'immersive';
  }
  | {
    messageAlertTimer?: MessageAlertTimer;
    variant?: 'default' | 'embedded';
  }
>;

type ImmersivePanelPosition = Readonly<{
  left: number;
  top: number;
  width: number;
}>;

type CustomDialogDraft = Readonly<{
  editingId: string;
  initialArticleThemeName: string;
  initialCodeThemeName: string;
  initialCss: string;
  mode: CustomCssDialogMode;
}>;

const IMMERSIVE_PANEL_WIDTH = 316;

function requireMessageAlertTimer(
  timer: MessageAlertTimer | undefined
): MessageAlertTimer {
  if (!timer) throw new Error('custom-css-message-alert-timer-unavailable');
  return timer;
}

type CustomCssSaveFailure = Readonly<{
  status: 'failed';
  code: 'duplicate-name' | 'not-found' | 'save-failed';
  message: string;
}>;

function mapCustomCssSaveError(
  code: string | undefined,
  strings: AppearanceStrings
): CustomCssSaveFailure {
  if ('duplicate-name' === code) {
    return {
      status: 'failed',
      code: 'duplicate-name',
      message: strings.cssNameDuplicate
    };
  }
  if ('not-found' === code) {
    return {
      status: 'failed',
      code: 'not-found',
      message: strings.customThemeNotFound
    };
  }
  return {
    status: 'failed',
    code: 'save-failed',
    message: strings.cssSaveFailed
  };
}

export function AppearanceControls({
  bootstrap,
  port,
  onFailure,
  onNotification,
  onNotificationDismiss,
  onReady,
  immersiveLabel,
  immersiveTitle,
  messageAlertTimer,
  variant = 'default'
}: AppearanceControlsProps) {
  const controlLabel =
    'immersive' === variant
      ? (immersiveLabel ?? bootstrap.strings.appearance)
      : bootstrap.strings.appearance;
  const panelLabel =
    'immersive' === variant
      ? (immersiveTitle ?? controlLabel)
      : bootstrap.strings.appearance;
  const codeThemeExplicitRef = useRef(bootstrap.codeThemeExplicit);
  const desiredCodeThemeExplicitRef = useRef(bootstrap.codeThemeExplicit);
  const [snapshot, setSnapshot] = useState<AppearanceSnapshot>({
    customCss: bootstrap.customCss,
    state: bootstrap.state
  });
  const [desiredState, setDesiredState] = useState(bootstrap.state);
  const [desiredCodeThemeExplicit, setDesiredCodeThemeExplicit] = useState(
    bootstrap.codeThemeExplicit
  );
  const [isOpen, setIsOpen] = useState(false);
  const [openSelect, setOpenSelect] = useState<'article' | 'code' | null>(null);
  const [panelPosition, setPanelPosition] =
    useState<ImmersivePanelPosition | null>(null);
  const [customDialogDraft, setCustomDialogDraft] =
    useState<CustomDialogDraft | null>(null);
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);
  const [deletingId, setDeletingId] = useState<string | null>(null);
  const [isMutatingCustomCss, setIsMutatingCustomCss] = useState(false);
  const activeRef = useRef(true);
  const mutationInFlightRef = useRef(false);
  const snapshotRef = useRef(snapshot);
  const desiredStateRef = useRef(snapshot.state);
  const applyRequestRef = useRef(0);
  const applyCallRef = useRef(0);
  const applyPendingRef = useRef(false);
  const triggerRef = useRef<HTMLButtonElement>(null);
  const panelRef = useRef<HTMLDivElement>(null);

  const updateImmersivePanelPosition = () => {
    if ('immersive' !== variant) return;
    const trigger = triggerRef.current;
    const panel = panelRef.current;
    const windowRef = trigger?.ownerDocument.defaultView;
    if (!trigger || !panel || !windowRef) return;
    const viewportPadding = 12;
    const rect = trigger.getBoundingClientRect();
    const width = Math.min(
      IMMERSIVE_PANEL_WIDTH,
      windowRef.innerWidth - viewportPadding * 2
    );
    const left = Math.min(
      Math.max(viewportPadding, rect.right - width - 12),
      windowRef.innerWidth - width - viewportPadding
    );
    const below = rect.bottom + 8;
    const top =
      below + panel.offsetHeight > windowRef.innerHeight - viewportPadding
        ? Math.max(viewportPadding, rect.top - panel.offsetHeight - 8)
        : below;
    setPanelPosition({ left, top, width });
  };

  const replaceSnapshot = (
    nextSnapshot: AppearanceSnapshot,
    nextCodeThemeExplicit = codeThemeExplicitRef.current
  ): boolean => {
    if (!activeRef.current) {
      return false;
    }
    const preservePendingDesired =
      applyPendingRef.current
      && ('custom' !== desiredStateRef.current.markdownTheme
        || !desiredStateRef.current.customCssId
        || nextSnapshot.customCss.some(
          ({ id }) => id === desiredStateRef.current.customCssId
        ));
    snapshotRef.current = nextSnapshot;
    setSnapshot(nextSnapshot);
    if (!preservePendingDesired) {
      desiredStateRef.current = nextSnapshot.state;
      codeThemeExplicitRef.current = nextCodeThemeExplicit;
      desiredCodeThemeExplicitRef.current = nextCodeThemeExplicit;
      setDesiredState(nextSnapshot.state);
      setDesiredCodeThemeExplicit(nextCodeThemeExplicit);
    } else {
      codeThemeExplicitRef.current = nextCodeThemeExplicit;
    }
    return true;
  };
  const replaceSnapshotRef = useRef(replaceSnapshot);
  replaceSnapshotRef.current = replaceSnapshot;
  const sessionRef = useRef<AppearanceControlsSession>({
    close: () => {
      if (activeRef.current) {
        setIsOpen(false);
        setOpenSelect(null);
        setConfirmDeleteId(null);
        setCustomDialogDraft(null);
      }
    },
    replaceSnapshot: (nextSnapshot, nextCodeThemeExplicit) =>
      replaceSnapshotRef.current(nextSnapshot, nextCodeThemeExplicit)
  });

  useLayoutEffect(() => {
    activeRef.current = true;
    onReady(sessionRef.current);

    return () => {
      activeRef.current = false;
      applyRequestRef.current += 1;
      applyPendingRef.current = false;
    };
  }, [onReady]);

  useLayoutEffect(() => {
    if (isOpen) updateImmersivePanelPosition();
  }, [isOpen, variant, snapshot.customCss.length, confirmDeleteId]);

  useEffect(() => {
    if (!isOpen) {
      setOpenSelect(null);
      setConfirmDeleteId(null);
      return undefined;
    }

    const closeForPointer = (event: MouseEvent) => {
      const target = event.target;
      if (
        target instanceof Node &&
        (panelRef.current?.contains(target) ||
          triggerRef.current?.contains(target))
      ) {
        return;
      }
      setIsOpen(false);
    };
    const closeForEscape = (event: KeyboardEvent) => {
      if ('Escape' !== event.key) {
        return;
      }
      if (panelRef.current?.querySelector('[role="listbox"]')) return;
      event.preventDefault();
      event.stopPropagation();
      setIsOpen(false);
      triggerRef.current?.focus();
    };

    const windowRef = triggerRef.current?.ownerDocument.defaultView;
    const reposition = () => updateImmersivePanelPosition();
    document.addEventListener('click', closeForPointer);
    windowRef?.addEventListener('resize', reposition);
    windowRef?.addEventListener('scroll', reposition, true);
    windowRef?.addEventListener('keydown', closeForEscape, true);
    return () => {
      document.removeEventListener('click', closeForPointer);
      windowRef?.removeEventListener('resize', reposition);
      windowRef?.removeEventListener('scroll', reposition, true);
      windowRef?.removeEventListener('keydown', closeForEscape, true);
    };
  }, [isOpen]);

  const resetFailedApplyState = (request: number, notifyFailure: boolean) => {
    if (request !== applyRequestRef.current) return;
    applyPendingRef.current = false;
    desiredStateRef.current = snapshotRef.current.state;
    desiredCodeThemeExplicitRef.current = codeThemeExplicitRef.current;
    if (activeRef.current) {
      setDesiredState(snapshotRef.current.state);
      setDesiredCodeThemeExplicit(codeThemeExplicitRef.current);
      if (notifyFailure) onFailure();
    }
  };

  const applyState = async (
    nextState: AppearanceState,
    nextCodeThemeExplicit = desiredCodeThemeExplicitRef.current,
    forceRefresh = false
  ): Promise<'applied' | 'applied-inactive' | 'failed' | 'superseded'> => {
    const request = applyRequestRef.current + 1;
    applyRequestRef.current = request;
    const callId = applyCallRef.current + 1;
    applyCallRef.current = callId;
    desiredStateRef.current = nextState;
    desiredCodeThemeExplicitRef.current = nextCodeThemeExplicit;
    setDesiredState(nextState);
    setDesiredCodeThemeExplicit(nextCodeThemeExplicit);
    const currentState = snapshotRef.current.state;
    if (
      !forceRefresh
      && !applyPendingRef.current
      && currentState.markdownTheme === nextState.markdownTheme
      && currentState.codeTheme === nextState.codeTheme
      && currentState.customCssId === nextState.customCssId
      && codeThemeExplicitRef.current === nextCodeThemeExplicit
    ) {
      return 'applied';
    }
    applyPendingRef.current = true;
    try {
      if (!await port.applyState(nextState, nextCodeThemeExplicit)) {
        resetFailedApplyState(request, false);
        return callId !== applyCallRef.current ? 'superseded' : 'failed';
      }
    } catch {
      resetFailedApplyState(request, true);
      return callId !== applyCallRef.current ? 'superseded' : 'failed';
    }

    if (callId !== applyCallRef.current) return 'superseded';
    if (!activeRef.current || request !== applyRequestRef.current) {
      return 'applied-inactive';
    }

    applyPendingRef.current = false;
    codeThemeExplicitRef.current = nextCodeThemeExplicit;
    const nextSnapshot = { ...snapshotRef.current, state: nextState };
    snapshotRef.current = nextSnapshot;
    setSnapshot(nextSnapshot);
    return 'applied';
  };

  const openCustomDialog = (draft: CustomDialogDraft) => {
    if (mutationInFlightRef.current) return;
    setCustomDialogDraft(draft);
    if ('immersive' === variant) {
      setIsOpen(false);
    }
    onNotificationDismiss?.('appearance-custom-css');
  };

  const openCreateCustomDialog = () =>
    openCustomDialog({
      editingId: '',
      initialArticleThemeName: '',
      initialCodeThemeName: '',
      initialCss: '',
      mode: 'create'
    });

  const openEditCustomDialog = (item: CustomCssItem) =>
    openCustomDialog({
      editingId: item.id,
      initialArticleThemeName: item.articleThemeName,
      initialCodeThemeName: item.codeThemeName,
      initialCss: item.css,
      mode: 'edit'
    });

  const openDuplicateCustomDialog = (item: CustomCssItem) =>
    openCustomDialog({
      editingId: '',
      initialArticleThemeName: appendDuplicateSuffix(
        item.articleThemeName,
        bootstrap.strings.customCssDialog.duplicateSuffix
      ),
      initialCodeThemeName: appendDuplicateSuffix(
        item.codeThemeName,
        bootstrap.strings.customCssDialog.duplicateCodeSuffix
      ),
      initialCss: item.css,
      mode: 'duplicate'
    });

  const openSaveSnapshotAsMyThemeDialog = (item: CustomCssItem) =>
    openCustomDialog({
      editingId: '',
      initialArticleThemeName: item.articleThemeName,
      initialCodeThemeName: item.codeThemeName,
      initialCss: item.css,
      mode: 'create'
    });

  const saveCustomCss = async (
    input: Readonly<{
      articleThemeName: string;
      codeThemeName: string;
      css: string;
    }>,
    requestedId = '',
    strictUpdate = false
  ): Promise<
    Readonly<{ status: 'saved' }> |
    Readonly<{
      status: 'failed';
      code: 'duplicate-name' | 'not-found' | 'save-failed';
      message: string;
    }>
  > => {
    if (mutationInFlightRef.current) {
      return {
        code: 'save-failed',
        status: 'failed',
        message: bootstrap.strings.cssSaveFailed
      };
    }
    mutationInFlightRef.current = true;
    if (activeRef.current) {
      setIsMutatingCustomCss(true);
    }

    try {
      const result = await port.saveCustomCss({
        id: requestedId,
        articleThemeName: input.articleThemeName,
        codeThemeName: input.codeThemeName,
        css: input.css,
        ...(strictUpdate ? { strictUpdate: true } : {})
      });
      if ('saved' !== result.status) {
        const failure = mapCustomCssSaveError(result.code, bootstrap.strings);
        if (activeRef.current && onNotification && 'immersive' !== variant) {
          onNotification({
            id: 'appearance-custom-css',
            message: failure.message,
            type: 'error'
          });
        }
        return failure;
      }
      if (!activeRef.current) {
        return { status: 'saved' };
      }

      const nextSnapshot = {
        ...result.snapshot,
        state: {
          ...result.snapshot.state,
          codeTheme: customCssCodeTheme(
            bootstrap,
            result.snapshot.state.codeTheme,
            codeThemeExplicitRef.current
          )
        }
      };
      const savedLibrarySnapshot = {
        customCss: nextSnapshot.customCss,
        state: snapshotRef.current.state
      };
      replaceSnapshot(savedLibrarySnapshot);
      const applyOutcome = await applyState(
        nextSnapshot.state,
        codeThemeExplicitRef.current,
        true
      );
      if ('failed' === applyOutcome) {
        onNotification?.({
          id: 'appearance-custom-css',
          message: bootstrap.strings.themeApplyFailed,
          type: 'error'
        });
        return { status: 'saved' };
      }
      if ('applied' === applyOutcome) {
        replaceSnapshot(nextSnapshot);
      }
      if ('superseded' !== applyOutcome || activeRef.current) {
        onNotification?.({
          id: 'appearance-custom-css',
          message: bootstrap.strings.cssSaved,
          type: 'success'
        });
      }
      return { status: 'saved' };
    } catch {
      if (activeRef.current) {
        if (onNotification && 'immersive' !== variant) {
          onNotification({
            id: 'appearance-custom-css',
            message: bootstrap.strings.cssSaveFailed,
            type: 'error'
          });
        }
        onFailure();
      }
      return {
        code: 'save-failed',
        status: 'failed',
        message: bootstrap.strings.cssSaveFailed
      };
    } finally {
      mutationInFlightRef.current = false;
      if (activeRef.current) {
        setIsMutatingCustomCss(false);
      }
    }
  };

  const deleteCustomCss = async (id: string): Promise<void> => {
    if (mutationInFlightRef.current) return;
    mutationInFlightRef.current = true;
    setDeletingId(id);
    setIsMutatingCustomCss(true);
    try {
      const result = await port.deleteCustomCss(id);
      if (!activeRef.current) return;
      if ('deleted' === result.status) {
        setConfirmDeleteId(null);
        const nextLibrarySnapshot = {
          customCss: result.customCss,
          state: snapshotRef.current.state
        };
        const activeUnavailable =
          'custom' === snapshotRef.current.state.markdownTheme
          && '' !== snapshotRef.current.state.customCssId
          && !result.customCss.some(
            (item) => item.id === snapshotRef.current.state.customCssId
          );
        const hasOtherPendingIntent =
          applyPendingRef.current
          && (desiredStateRef.current.markdownTheme !== snapshotRef.current.state.markdownTheme
            || desiredStateRef.current.customCssId !== snapshotRef.current.state.customCssId
            || desiredStateRef.current.codeTheme !== snapshotRef.current.state.codeTheme)
          && ('custom' !== desiredStateRef.current.markdownTheme
            || !desiredStateRef.current.customCssId
            || result.customCss.some(
              (item) => item.id === desiredStateRef.current.customCssId
            ));
        const pendingExplicit = desiredCodeThemeExplicitRef.current;
        const pendingCodeTheme = desiredStateRef.current.codeTheme;
        const hasPendingExplicitChoice =
          applyPendingRef.current && pendingExplicit;
        replaceSnapshot(nextLibrarySnapshot);
        let fallbackApplied = true;
        if (undefined !== result.fallbackApplied) {
          fallbackApplied = result.fallbackApplied;
        } else if (activeUnavailable && !hasOtherPendingIntent) {
          const nextExplicit = hasPendingExplicitChoice
            ? pendingExplicit
            : codeThemeExplicitRef.current;
          const fallbackCodeSource = hasPendingExplicitChoice
            ? pendingCodeTheme
            : snapshotRef.current.state.codeTheme;
          const fallbackState: AppearanceState = {
            markdownTheme: 'default',
            codeTheme: nextExplicit
              ? fallbackCodeSource
              : associatedCodeTheme(bootstrap, 'default'),
            customCssId: ''
          };
          const fallbackOutcome = await applyState(
            fallbackState,
            nextExplicit,
            true
          );
          fallbackApplied = 'failed' !== fallbackOutcome;
        }
        onNotification?.({
          id: 'appearance-custom-css',
          message: fallbackApplied
            ? bootstrap.strings.themeDeleted
            : bootstrap.strings.themeApplyFailed,
          type: fallbackApplied ? 'success' : 'error'
        });
      } else {
        setConfirmDeleteId(null);
        onNotification?.({
          id: 'appearance-custom-css',
          message:
            'not-found' === result.code
              ? bootstrap.strings.customThemeNotFound
              : bootstrap.strings.deleteThemeFailed,
          type: 'error'
        });
      }
    } catch {
      if (activeRef.current) {
        setConfirmDeleteId(null);
        onNotification?.({
          id: 'appearance-custom-css',
          message: bootstrap.strings.deleteThemeFailed,
          type: 'error'
        });
        onFailure();
      }
    } finally {
      mutationInFlightRef.current = false;
      if (activeRef.current) {
        setDeletingId(null);
        setIsMutatingCustomCss(false);
      }
    }
  };

  const visibleSnapshot = { ...snapshot, state: desiredState };
  const articleOptions = buildArticleThemeOptions(bootstrap, snapshot.customCss);
  const selectedArticle = selectedArticleValue(visibleSnapshot);
  const activeArticleSwatch = resolveActiveArticleSwatch(
    desiredState.markdownTheme,
    selectedArticle,
    articleOptions
  );
  const codeOptions = buildCodeThemeOptions(bootstrap, snapshot.customCss);
  const selectArticleTheme = (value: string) => {
    if (value.startsWith('custom:')) {
      void applyState({
        ...desiredStateRef.current,
        markdownTheme: 'custom',
        codeTheme: customCssCodeTheme(
          bootstrap,
          desiredStateRef.current.codeTheme,
          desiredCodeThemeExplicitRef.current
        ),
        customCssId: value.slice(7)
      });
    } else {
      const markdownTheme = value.slice(6);
      void applyState({
        ...desiredStateRef.current,
        markdownTheme,
        codeTheme: desiredCodeThemeExplicitRef.current
          ? desiredStateRef.current.codeTheme
          : associatedCodeTheme(bootstrap, markdownTheme),
        customCssId: ''
      });
    }
  };
  const selectCodeTheme = (value: string) => {
    if (value.startsWith('custom:')) {
      // One customCssId owns the paired article and code CSS preset.
      void applyState(
        {
          ...desiredStateRef.current,
          markdownTheme: 'custom',
          codeTheme: associatedCodeTheme(bootstrap, 'default'),
          customCssId: value.slice(7)
        },
        false
      );
      return;
    }
    void applyState(
      {
        ...desiredStateRef.current,
        codeTheme: value.slice(6)
      },
      true
    );
  };
  const selectedCodeValue = selectedCodeThemeValue(
    visibleSnapshot,
    desiredCodeThemeExplicit
  );

  const ownedCustomThemes = snapshot.customCss.filter(
    (item) => true !== item.isSnapshotFallback
  );
  const snapshotFallbackItem = snapshot.customCss.find(
    (item) => true === item.isSnapshotFallback
  );

  const ordinaryFields = (
    <Fragment>
      <label className="easymde-toolbar-control">
        <span className="easymde-toolbar-control-label">
          {bootstrap.strings.articleTheme}
        </span>
        <select
          className="easymde-theme-select"
          value={selectedArticle}
          onChange={(event) => selectArticleTheme(event.currentTarget.value)}
        >
          {bootstrap.articleThemes.map((theme) => (
            <option key={theme.id} value={`theme:${theme.id}`}>
              {theme.label}
            </option>
          ))}
          {snapshot.customCss.length > 0 ? (
            <optgroup label={bootstrap.strings.namedCustomCss}>
              {snapshot.customCss.map((item) => (
                <option key={item.id} value={`custom:${item.id}`}>
                  {item.articleThemeName}
                </option>
              ))}
            </optgroup>
          ) : null}
        </select>
      </label>
      <label className="easymde-toolbar-control">
        <span className="easymde-toolbar-control-label">
          {bootstrap.strings.codeTheme}
        </span>
        <select
          className="easymde-code-theme-select"
          value={selectedCodeValue}
          onChange={(event) => selectCodeTheme(event.currentTarget.value)}
        >
          {bootstrap.codeThemes.map((theme) => (
            <option key={theme.id} value={`theme:${theme.id}`}>
              {theme.label}
            </option>
          ))}
          {snapshot.customCss.map((item) => (
            <option key={item.id} value={`custom:${item.id}`}>
              {item.codeThemeName}
            </option>
          ))}
        </select>
      </label>
    </Fragment>
  );

  if ('embedded' === variant) {
    return (
      <section className="easymde-editor-settings-section is-appearance">
        <h3>{bootstrap.strings.appearance}</h3>
        <div className="easymde-editor-settings-fields">
          <div className="easymde-toolbar-control">
            <span className="easymde-toolbar-control-label">
              {bootstrap.strings.articleTheme}
            </span>
            <OrdinarySelect
              className="easymde-theme-select"
              label={bootstrap.strings.articleTheme}
              value={selectedArticle}
              options={articleOptions}
              onChange={selectArticleTheme}
            />
          </div>
          <div className="easymde-toolbar-control">
            <span className="easymde-toolbar-control-label">
              {bootstrap.strings.codeTheme}
            </span>
            <OrdinarySelect
              className="easymde-code-theme-select"
              label={bootstrap.strings.codeTheme}
              value={selectedCodeValue}
              options={codeOptions}
              onChange={selectCodeTheme}
            />
          </div>
        </div>
      </section>
    );
  }

  return (
    <div
      className={`easymde-toolbar-popover-anchor easymde-toolbar-popover-appearance${'immersive' === variant ? ' is-immersive' : ''}`}
    >
      <button
        ref={triggerRef}
        type="button"
        className={`easymde-toolbar-button easymde-toolbar-button-menu easymde-toolbar-button-compact${isOpen ? ' is-active' : ''}`}
        title={controlLabel}
        aria-label={controlLabel}
        aria-haspopup="dialog"
        aria-expanded={isOpen}
        onMouseDown={(event) => event.preventDefault()}
        onClick={(event) => {
          event.preventDefault();
          event.stopPropagation();
          if (isOpen) {
            setIsOpen(false);
            triggerRef.current?.focus();
            return;
          }
          port.closeOtherPopovers();
          setIsOpen(true);
          triggerRef.current?.focus();
        }}
      >
        {'immersive' === variant ? (
          <Fragment>
            <Palette size={13} strokeWidth={2} aria-hidden="true" />
            <span className="easymde-immersive-control-label">
              {controlLabel}
            </span>
            <span
              className="easymde-immersive-theme-accent"
              data-theme={desiredState.markdownTheme}
              style={{ background: activeArticleSwatch }}
              aria-hidden="true"
            />
          </Fragment>
        ) : (
          <Fragment>
            <Palette
              className="easymde-toolbar-icon easymde-toolbar-icon-appearance"
              size={18}
              strokeWidth={2.1}
              aria-hidden="true"
            />
            <ChevronDown
              className="easymde-toolbar-chevron"
              size={12}
              strokeWidth={2.25}
              aria-hidden="true"
            />
          </Fragment>
        )}
      </button>
      <div
        ref={panelRef}
        className={`easymde-toolbar-popover easymde-toolbar-popover-appearance-panel${'immersive' === variant ? ' is-immersive-panel' : ''}`}
        style={
          'immersive' === variant
            ? {
                left: panelPosition?.left ?? -9999,
                top: panelPosition?.top ?? -9999,
                visibility: panelPosition ? 'visible' : 'hidden',
                width: panelPosition?.width ?? IMMERSIVE_PANEL_WIDTH
              }
            : undefined
        }
        role="dialog"
        aria-label={panelLabel}
        hidden={!isOpen}
        onClick={(event) => event.stopPropagation()}
        onKeyDown={(event) => {
          if ('Escape' === event.key) {
            return;
          }
          event.stopPropagation();
          if ('immersive' !== variant || 'Tab' !== event.key) {
            return;
          }
          const focusable = Array.from(
            event.currentTarget.querySelectorAll<HTMLElement>(
              'button:not([disabled]), select:not([disabled]), input:not([disabled]), textarea:not([disabled]), [href], [tabindex]:not([tabindex="-1"])'
            )
          ).filter((element) => !element.closest('[hidden]'));
          const first = focusable[0];
          const last = focusable[focusable.length - 1];
          if (!first || !last) {
            return;
          }
          if (event.shiftKey && document.activeElement === first) {
            event.preventDefault();
            last.focus();
          } else if (!event.shiftKey && document.activeElement === last) {
            event.preventDefault();
            first.focus();
          }
        }}
      >
        {'immersive' === variant ? (
          <Fragment>
            <div className="easymde-immersive-theme-panel-header">
              <span>
                <ThemeSettingsIcon />
                <strong>{immersiveTitle ?? bootstrap.strings.appearance}</strong>
              </span>
            </div>
            <div className="easymde-immersive-theme-panel-body">
              <ImmersiveThemeSelect
                customGroupLabel={bootstrap.strings.myCustomThemes}
                snapshotGroupLabel={bootstrap.strings.snapshotReadOnlyBadge}
                label={bootstrap.strings.articleTheme}
                open={'article' === openSelect}
                onOpenChange={(nextOpen) =>
                  setOpenSelect(nextOpen ? 'article' : null)
                }
                value={selectedArticle}
                options={articleOptions}
                onChange={selectArticleTheme}
              />
              <ImmersiveThemeSelect
                customGroupLabel={bootstrap.strings.myCustomThemes}
                snapshotGroupLabel={bootstrap.strings.snapshotReadOnlyBadge}
                label={bootstrap.strings.codeTheme}
                open={'code' === openSelect}
                onOpenChange={(nextOpen) =>
                  setOpenSelect(nextOpen ? 'code' : null)
                }
                value={selectedCodeValue}
                options={codeOptions}
                onChange={selectCodeTheme}
              />
              {bootstrap.canManageCustomCss ? (
                <ImmersiveCustomThemeList
                  confirmDeleteId={confirmDeleteId}
                  deletingId={deletingId}
                  desiredState={desiredState}
                  isDialogOpen={null !== customDialogDraft}
                  isMutatingCustomCss={isMutatingCustomCss}
                  ownedCustomThemes={ownedCustomThemes}
                  snapshotFallbackItem={snapshotFallbackItem}
                  strings={bootstrap.strings}
                  onConfirmDeleteChange={setConfirmDeleteId}
                  onCreateCustomTheme={openCreateCustomDialog}
                  onDeleteTheme={(id) => void deleteCustomCss(id)}
                  onDuplicateTheme={openDuplicateCustomDialog}
                  onEditTheme={openEditCustomDialog}
                  onSaveSnapshotAsMyTheme={openSaveSnapshotAsMyThemeDialog}
                  onSelectCustomTheme={(id) => selectArticleTheme(`custom:${id}`)}
                />
              ) : null}
            </div>
          </Fragment>
        ) : (
          ordinaryFields
        )}
      </div>
      {'immersive' === variant &&
      bootstrap.canManageCustomCss &&
      customDialogDraft ? (
        <LazyImmersiveCustomCssDialog
          initialCss={customDialogDraft.initialCss}
          initialArticleThemeName={customDialogDraft.initialArticleThemeName}
          initialCodeThemeName={customDialogDraft.initialCodeThemeName}
          messageAlertTimer={requireMessageAlertTimer(messageAlertTimer)}
          mode={customDialogDraft.mode}
          onApply={(input, options) =>
            saveCustomCss(
              input,
              'edit' === customDialogDraft.mode && !options?.saveAsNew
                ? customDialogDraft.editingId
                : '',
              'edit' === customDialogDraft.mode && !options?.saveAsNew
            )
          }
          onClose={() => {
            setCustomDialogDraft(null);
            triggerRef.current?.focus();
          }}
          onLoadFailure={() => {
            if (!activeRef.current) return;
            setCustomDialogDraft(null);
            const doc = triggerRef.current?.ownerDocument;
            const active = doc?.activeElement;
            if (
              !active ||
              active === doc?.body ||
              active === doc?.documentElement ||
              panelRef.current?.contains(active)
            ) {
              triggerRef.current?.focus();
            }
            onFailure();
          }}
          onPreview={port.previewCustomCss}
          strings={bootstrap.strings.customCssDialog}
          variables={bootstrap.customCssVariables}
        />
      ) : null}
    </div>
  );
}
