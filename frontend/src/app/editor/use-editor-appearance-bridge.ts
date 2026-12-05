import {
  useCallback,
  useEffect,
  useLayoutEffect,
  useMemo,
  useRef,
  useState
} from '@wordpress/element';
import type { CSSProperties } from 'react';

import type {
  AppearanceBootstrap,
  AppearanceState,
  CustomCssItem
} from '../../contracts/bootstrap/appearance-bootstrap';
import type { FontControlsBootstrap } from '../../contracts/bootstrap/font-controls-bootstrap';
import type { AppearancePort } from '../../contracts/ports/appearance-port';
import type { EditorSessionOperation } from '../../contracts/ports/editor-session-port';
import type { FontControlsPort } from '../../contracts/ports/font-controls-port';
import { buildFontStack } from '../../domain/font-stack';
import type {
  AppearanceControlsSession,
  AppearanceNotification
} from '../../features/appearance/ui/AppearanceControls';
import type { EditorDocumentSession } from '../../features/document-source/ui/EditorDocumentSource';
import type { OrdinaryEditorSettingsSession } from '../../features/editor-settings/ui/OrdinaryEditorSettings';
import type { FontControlsSession } from '../../features/font-controls/ui/FontControls';
import {
  type PreparedCodeTheme,
  type PreviewEnhancementPort,
  previewEnhancementFailureCode
} from '../../features/live-preview/ports/preview-enhancement-port';
import type { PreviewSurfaceRuntime } from '../../features/live-preview/ui/PreviewSurfaceOwner';
import type { EditorToolbarSession } from '../../features/toolbar/ui/EditorToolbar';
import {
  articleMarkupProfile,
  syncCodeFrameBackgroundsSafely
} from './editor-root-helpers';
import type {
  CodeThemePreparation,
  EditorStatus,
  EditorStatusState,
  EditorSubmissionState,
  ImmersiveVisualEditorRuntime,
  PreviewPresentation,
  SharedRef
} from './editor-root-types';
import type { WechatCopyStatusStore } from '../../features/wechat-export/wechat-copy-status';

export type UseEditorAppearanceBridgeOptions = Readonly<{
  appearance: AppearanceBootstrap;
  appearancePort: AppearancePort;
  appearanceSessionRef: SharedRef<AppearanceControlsSession | null>;
  appearanceTransitionPendingRef: SharedRef<number | null>;
  cancelVisualUnlockPreparation: () => void;
  cancelWechatBackgroundPreparation: () => void;
  cancelWechatCopyForThemeChange: () => void;
  codeThemePreparationGenerationRef: SharedRef<number>;
  codeThemePreparationRef: SharedRef<CodeThemePreparation | null>;
  documentSession: EditorDocumentSession | null;
  enhancementPort: PreviewEnhancementPort;
  fontControlsPort: FontControlsPort;
  fontControlsSessionRef: SharedRef<FontControlsSession | null>;
  fonts: FontControlsBootstrap;
  ordinarySettingsSessionRef: SharedRef<OrdinaryEditorSettingsSession | null>;
  markVisualPreviewChanged: () => void;
  previewAppearanceRef: SharedRef<AppearanceState>;
  previewPresentation: PreviewPresentation;
  previewRefreshPendingRef: SharedRef<boolean>;
  previewRuntimeRef: SharedRef<PreviewSurfaceRuntime | null>;
  protectedOperationError: (operation: EditorSessionOperation) => Error | null;
  publishEditorStatus: (status: EditorStatus) => void;
  reportFailure: (code: string) => void;
  rootActiveRef: SharedRef<boolean>;
  scheduleCurrentWechatPreviewPreparation: () => void;
  schedulePreview: (immediate?: boolean) => void;
  scheduleWechatPreviewPreparation: (surface: HTMLElement | null) => void;
  setEditorStatusState: (
    updater: (current: EditorStatusState) => EditorStatusState
  ) => void;
  submissionStateRef: SharedRef<EditorSubmissionState>;
  toolbarSessionRef: SharedRef<EditorToolbarSession | null>;
  visualEditorRuntimeRef: SharedRef<ImmersiveVisualEditorRuntime | null>;
  visualPreviewEditingRef: SharedRef<boolean>;
  wechatCopyStatus: WechatCopyStatusStore;
}>;

function activeCustomCssSignature(
  customCss: ReadonlyArray<CustomCssItem>,
  state: AppearanceState
): string | null {
  if ('custom' !== state.markdownTheme) return null;
  const item = customCss.find(({ id }) => id === state.customCssId);
  return item ? `${item.id}\0${item.scopedCss}\0${item.css}` : state.customCssId;
}

export function useEditorAppearanceBridge({
  appearance,
  appearancePort: rawAppearancePort,
  appearanceSessionRef,
  appearanceTransitionPendingRef,
  cancelVisualUnlockPreparation,
  cancelWechatBackgroundPreparation,
  cancelWechatCopyForThemeChange,
  codeThemePreparationGenerationRef,
  codeThemePreparationRef,
  documentSession,
  enhancementPort,
  fontControlsPort: rawFontControlsPort,
  fontControlsSessionRef,
  fonts,
  markVisualPreviewChanged,
  ordinarySettingsSessionRef,
  previewAppearanceRef,
  previewPresentation,
  previewRefreshPendingRef,
  previewRuntimeRef,
  protectedOperationError,
  publishEditorStatus,
  reportFailure,
  rootActiveRef,
  scheduleCurrentWechatPreviewPreparation,
  schedulePreview,
  scheduleWechatPreviewPreparation,
  setEditorStatusState,
  submissionStateRef,
  toolbarSessionRef,
  visualEditorRuntimeRef,
  visualPreviewEditingRef,
  wechatCopyStatus
}: UseEditorAppearanceBridgeOptions) {
  const appearanceTransitionSequenceRef = useRef(0);
  const codeThemeFrameSyncSequenceRef = useRef(0);
  const codeThemeFrameSyncPendingRef = useRef<Readonly<{
    codeTheme: string;
    sequence: number;
  }> | null>(null);
  const codeThemeExplicitRef = useRef(appearance.codeThemeExplicit);
  const committedCodeThemeRef = useRef(appearance.state.codeTheme);
  const pendingApplyTargetRef = useRef<AppearanceState | null>(null);
  const pendingCodeThemeExplicitRef = useRef<boolean>(appearance.codeThemeExplicit);
  const customCssMutationQueueRef = useRef<Promise<unknown>>(Promise.resolve());
  const committedCustomCssSignatureRef = useRef(
    activeCustomCssSignature(appearance.customCss, appearance.state)
  );

  const [appearanceSnapshot, setAppearanceSnapshot] = useState(() => ({
    customCss: appearance.customCss,
    state: appearance.state
  }));
  const appearanceSnapshotRef = useRef(appearanceSnapshot);
  const appearanceState = appearanceSnapshot.state;

  const [codeThemeExplicit, setCodeThemeExplicit] = useState(
    appearance.codeThemeExplicit
  );
  const [renderedCodeTheme, setRenderedCodeTheme] = useState(
    appearance.state.codeTheme
  );
  const [codeThemeFrameSyncSequence, setCodeThemeFrameSyncSequence] =
    useState(0);
  const currentAppearance = useMemo<AppearanceBootstrap>(
    () => ({
      ...appearance,
      ...appearanceSnapshot,
      codeThemeExplicit
    }),
    [appearance, appearanceSnapshot, codeThemeExplicit]
  );

  const [fontState, setFontState] = useState(fonts.state);
  const currentFonts = useMemo<FontControlsBootstrap>(
    () => ({ ...fonts, state: fontState }),
    [fontState, fonts]
  );

  const setAppearanceNotification = useCallback(
    (notification: AppearanceNotification) =>
      publishEditorStatus({ ...notification, owner: 'editor' }),
    [publishEditorStatus]
  );

  const dismissAppearanceNotification = useCallback(
    (id: AppearanceNotification['id']) => {
      setEditorStatusState((currentState) =>
        id === currentState.status?.id
          ? { focused: false, status: null }
          : currentState
      );
    },
    [setEditorStatusState]
  );

  useEffect(() => () => rawAppearancePort.dispose(), [rawAppearancePort]);

  useEffect(
    () => () => {
      codeThemePreparationRef.current?.controller.abort();
      codeThemePreparationRef.current?.prepared?.cancel();
      codeThemePreparationRef.current = null;
      rawAppearancePort.cancelPendingApply();
    },
    [codeThemePreparationRef, rawAppearancePort]
  );

  const appearancePort = useMemo<AppearancePort>(() => {
    const enqueueCustomCssMutation = <T,>(
      task: () => Promise<T>
    ): Promise<T> => {
      const run = customCssMutationQueueRef.current.then(task, task);
      customCssMutationQueueRef.current = run.catch(() => undefined);
      return run;
    };

    const isCustomCssAvailable = (state: AppearanceState): boolean =>
      'custom' !== state.markdownTheme
      || !state.customCssId
      || appearanceSnapshotRef.current.customCss.some(
        ({ id }) => id === state.customCssId
      );

    const defaultFallbackState = (
      currentState = appearanceSnapshotRef.current.state,
      explicit = codeThemeExplicitRef.current
    ): AppearanceState => {
      const defaultCodeTheme =
        appearance.articleThemes.find(
          ({ id: themeId }) => 'default' === themeId
        )?.defaultCodeTheme ?? currentState.codeTheme;
      return {
        codeTheme: explicit ? currentState.codeTheme : defaultCodeTheme,
        customCssId: '',
        markdownTheme: 'default'
      };
    };

    const applyState = async (
      state: AppearanceState,
      nextCodeThemeExplicit: boolean,
      allowDeletedFallback = true
    ): Promise<boolean> => {
        if (!isCustomCssAvailable(state)) {
          return false;
        }
        const previousState = previewAppearanceRef.current;
        const previousCodeThemeExplicit = codeThemeExplicitRef.current;
        const codeThemeChanged = previousState.codeTheme !== state.codeTheme;
        const codeThemeStylesheetDirty =
          committedCodeThemeRef.current !== state.codeTheme;
        const shouldPrepareCodeTheme =
          codeThemeChanged || codeThemeStylesheetDirty;
        const nextCustomCssSignature = activeCustomCssSignature(
          appearanceSnapshotRef.current.customCss,
          state
        );
        const customCssContentChanged =
          committedCustomCssSignatureRef.current !== nextCustomCssSignature;
        const appearanceChanged =
          previousState.markdownTheme !== state.markdownTheme
          || shouldPrepareCodeTheme
          || previousState.customCssId !== state.customCssId
          || customCssContentChanged;
        const markupChanged =
          articleMarkupProfile(appearance, previousState)
          !== articleMarkupProfile(appearance, state);
        // Theme, code-theme, and Custom CSS switches apply live to an unlocked
        // visual editor: its host receives the new theme classes in place, and
        // the formal Preview refreshes when the user locks it again.
        const visualPreviewWasEditing = visualPreviewEditingRef.current;
        const appearanceTransition = appearanceChanged
          ? ++appearanceTransitionSequenceRef.current
          : null;
        if (null !== appearanceTransition) {
          appearanceTransitionPendingRef.current = appearanceTransition;
          wechatCopyStatus.setUnavailable(true);
          cancelWechatBackgroundPreparation();
          cancelWechatCopyForThemeChange();
        }
        const clearAppearanceTransition = () => {
          if (
            null !== appearanceTransition
            && appearanceTransitionPendingRef.current === appearanceTransition
          ) {
            appearanceTransitionPendingRef.current = null;
            wechatCopyStatus.setUnavailable(false);
          }
        };
        cancelVisualUnlockPreparation();
        codeThemePreparationRef.current?.controller.abort();
        codeThemePreparationRef.current?.prepared?.cancel();
        rawAppearancePort.cancelPendingApply();
        const controller = new AbortController();
        const generation = ++codeThemePreparationGenerationRef.current;
        pendingApplyTargetRef.current = state;
        pendingCodeThemeExplicitRef.current = nextCodeThemeExplicit;
        const clearPendingApplyTarget = () => {
          if (codeThemePreparationRef.current?.generation === generation) {
            pendingApplyTargetRef.current = null;
          }
        };
        const fallbackIfActiveDeleted = async (): Promise<void> => {
          if (
            !allowDeletedFallback
            || !rootActiveRef.current
            || codeThemePreparationGenerationRef.current !== generation
            || isCustomCssAvailable(appearanceSnapshotRef.current.state)
            || null !== pendingApplyTargetRef.current
          ) {
            return;
          }
          const applied = await applyState(
            defaultFallbackState(),
            codeThemeExplicitRef.current,
            false
          );
          if (
            !applied
            && rootActiveRef.current
            && !isCustomCssAvailable(appearanceSnapshotRef.current.state)
            && null === pendingApplyTargetRef.current
          ) {
            setAppearanceNotification({
              id: 'appearance-custom-css',
              message: appearance.strings.themeApplyFailed,
              type: 'error'
            });
          }
        };
        const preparation: CodeThemePreparation = {
          controller,
          generation,
          owner: 'appearance',
          prepared: null
        };
        codeThemePreparationRef.current = preparation;
        const isCurrentGeneration = () =>
          !controller.signal.aborted
          && codeThemePreparationRef.current?.generation === generation
          && codeThemePreparationGenerationRef.current === generation
          && rootActiveRef.current
          && isCustomCssAvailable(state);
        if (shouldPrepareCodeTheme) {
          try {
            preparation.prepared = await enhancementPort.prepareCodeTheme({
              codeTheme: state.codeTheme,
              signal: controller.signal
            });
          } catch (error: unknown) {
            const stillCurrent = isCurrentGeneration();
            clearPendingApplyTarget();
            if (codeThemePreparationRef.current?.generation === generation) {
              codeThemePreparationRef.current = null;
            }
            clearAppearanceTransition();
            if (stillCurrent) {
              reportFailure(previewEnhancementFailureCode(error));
            }
            await fallbackIfActiveDeleted();
            return false;
          }
          if (!isCurrentGeneration()) {
            preparation.prepared.cancel();
            preparation.prepared = null;
            clearPendingApplyTarget();
            if (codeThemePreparationRef.current?.generation === generation) {
              codeThemePreparationRef.current = null;
            }
            clearAppearanceTransition();
            await fallbackIfActiveDeleted();
            return false;
          }
        }
        let codeThemeCommitted = false;
        let codeThemeCommitError: unknown = null;
        let beforePublishStale = false;
        const onBeforePublish = () => {
          if (!isCurrentGeneration()) {
            beforePublishStale = true;
            throw new Error('appearance-before-publish-stale');
          }
          const prepared = preparation.prepared;
          if (!prepared) return;
          preparation.prepared = null;
          try {
            prepared.commit();
            committedCodeThemeRef.current = state.codeTheme;
            codeThemeCommitted = true;
          } catch (error: unknown) {
            codeThemeCommitError = error;
            prepared.cancel();
            throw error;
          }
        };
        const rollbackCommittedCodeTheme = async (): Promise<void> => {
          if (
            !codeThemeCommitted
            || committedCodeThemeRef.current === previousState.codeTheme
            || !isCurrentGeneration()
          ) {
            return;
          }
          let rollbackPrepared: PreparedCodeTheme | null = null;
          try {
            rollbackPrepared = await enhancementPort.prepareCodeTheme({
              codeTheme: previousState.codeTheme,
              signal: controller.signal
            });
            if (isCurrentGeneration()) {
              rollbackPrepared.commit();
              committedCodeThemeRef.current = previousState.codeTheme;
            } else {
              rollbackPrepared.cancel();
            }
          } catch {
            rollbackPrepared?.cancel();
          }
        };
        const preRawApplySignature = activeCustomCssSignature(
          appearanceSnapshotRef.current.customCss,
          state
        );
        let applied: boolean;
        try {
          applied = preparation.prepared
            ? await rawAppearancePort.applyState(
                state,
                nextCodeThemeExplicit,
                onBeforePublish
              )
            : await rawAppearancePort.applyState(
                state,
                nextCodeThemeExplicit
              );
        } catch {
          preparation.prepared?.cancel();
          preparation.prepared = null;
          if (null !== codeThemeCommitError) {
            const stillCurrent = isCurrentGeneration();
            clearPendingApplyTarget();
            if (codeThemePreparationRef.current?.generation === generation) {
              codeThemePreparationRef.current = null;
            }
            clearAppearanceTransition();
            if (stillCurrent) {
              reportFailure(previewEnhancementFailureCode(codeThemeCommitError));
            }
            await fallbackIfActiveDeleted();
            return false;
          }
          if (beforePublishStale) {
            clearPendingApplyTarget();
            if (codeThemePreparationRef.current?.generation === generation) {
              codeThemePreparationRef.current = null;
            }
            clearAppearanceTransition();
            await fallbackIfActiveDeleted();
            return false;
          }
          await rollbackCommittedCodeTheme();
          const stillCurrent = isCurrentGeneration();
          clearPendingApplyTarget();
          if (codeThemePreparationRef.current?.generation === generation) {
            codeThemePreparationRef.current = null;
          }
          clearAppearanceTransition();
          if (stillCurrent) {
            reportFailure('react-editor-appearance-failed');
          }
          await fallbackIfActiveDeleted();
          return false;
        }
        if (!applied || !isCurrentGeneration()) {
          preparation.prepared?.cancel();
          preparation.prepared = null;
          if (!applied) {
            await rollbackCommittedCodeTheme();
          }
          clearPendingApplyTarget();
          if (codeThemePreparationRef.current?.generation === generation) {
            codeThemePreparationRef.current = null;
          }
          clearAppearanceTransition();
          await fallbackIfActiveDeleted();
          return false;
        }
        let latestCustomCssSignature = activeCustomCssSignature(
          appearanceSnapshotRef.current.customCss,
          state
        );
        if (latestCustomCssSignature !== preRawApplySignature) {
          let revalidatedApplied = false;
          try {
            revalidatedApplied = await rawAppearancePort.applyState(
              state,
              nextCodeThemeExplicit
            );
          } catch {
            revalidatedApplied = false;
          }
          if (!revalidatedApplied || !isCurrentGeneration()) {
            preparation.prepared?.cancel();
            preparation.prepared = null;
            if (!revalidatedApplied) {
              await rollbackCommittedCodeTheme();
            }
            const stillCurrent = isCurrentGeneration();
            clearPendingApplyTarget();
            if (codeThemePreparationRef.current?.generation === generation) {
              codeThemePreparationRef.current = null;
            }
            clearAppearanceTransition();
            if (!revalidatedApplied && stillCurrent) {
              reportFailure('react-editor-appearance-failed');
            }
            await fallbackIfActiveDeleted();
            return false;
          }
          latestCustomCssSignature = activeCustomCssSignature(
            appearanceSnapshotRef.current.customCss,
            state
          );
        }
        if (!codeThemeCommitted && preparation.prepared) {
          const prepared = preparation.prepared;
          preparation.prepared = null;
          try {
            prepared.commit();
            committedCodeThemeRef.current = state.codeTheme;
            codeThemeCommitted = true;
          } catch (error: unknown) {
            prepared.cancel();
            const shouldRollback = isCurrentGeneration();
            if (shouldRollback) {
              documentSession?.replaceSubmissionState(
                submissionStateRef.current
              );
              try {
                const rolledBack = await rawAppearancePort.applyState(
                  previousState,
                  previousCodeThemeExplicit
                );
                if (!rolledBack && isCurrentGeneration()) {
                  documentSession?.replaceSubmissionState(
                    submissionStateRef.current
                  );
                }
              } catch {
                if (isCurrentGeneration()) {
                  documentSession?.replaceSubmissionState(
                    submissionStateRef.current
                  );
                }
                // Best-effort rollback of native fields and article theme; preserve primary commit error.
              }
            }
            const stillCurrent = isCurrentGeneration();
            clearPendingApplyTarget();
            if (codeThemePreparationRef.current?.generation === generation) {
              codeThemePreparationRef.current = null;
            }
            clearAppearanceTransition();
            if (stillCurrent) {
              reportFailure(previewEnhancementFailureCode(error));
            }
            await fallbackIfActiveDeleted();
            return false;
          }
        }
        const customCssChangedSinceCommit =
          committedCustomCssSignatureRef.current !== latestCustomCssSignature;
        clearPendingApplyTarget();
        if (appearanceChanged || customCssChangedSinceCommit) {
          cancelWechatCopyForThemeChange();
        }
        clearAppearanceTransition();
        codeThemePreparationRef.current = null;
        if (shouldPrepareCodeTheme) {
          const nextSyncSequence = ++codeThemeFrameSyncSequenceRef.current;
          codeThemeFrameSyncPendingRef.current = {
            codeTheme: state.codeTheme,
            sequence: nextSyncSequence
          };
          setRenderedCodeTheme(state.codeTheme);
          setCodeThemeFrameSyncSequence(nextSyncSequence);
        }
        codeThemeExplicitRef.current = nextCodeThemeExplicit;
        setCodeThemeExplicit(nextCodeThemeExplicit);
        const nextSnapshot = { ...appearanceSnapshotRef.current, state };
        appearanceSnapshotRef.current = nextSnapshot;
        setAppearanceSnapshot(nextSnapshot);
        appearanceSessionRef.current?.replaceSnapshot(
          nextSnapshot,
          nextCodeThemeExplicit
        );
        submissionStateRef.current = {
          ...submissionStateRef.current,
          ...state,
          codeThemeExplicit: nextCodeThemeExplicit
        };
        documentSession?.replaceSubmissionState(submissionStateRef.current);
        previewAppearanceRef.current = state;
        committedCustomCssSignatureRef.current = latestCustomCssSignature;
        const defaults = appearance.articleThemes.find(
          ({ id }) => id === state.markdownTheme
        )?.fontDefaults;
        if (defaults) {
          fontControlsSessionRef.current?.replaceState(defaults);
        }
        const customCssChanged =
          previousState.customCssId !== state.customCssId
          || customCssChangedSinceCommit
          || ('custom' === state.markdownTheme
            && 'custom' !== previousState.markdownTheme);
        if (visualPreviewEditingRef.current) {
          markVisualPreviewChanged();
        } else if (
          markupChanged
          || visualPreviewWasEditing
          || customCssChanged
        ) {
          previewRefreshPendingRef.current = true;
          schedulePreview(true);
        } else {
          scheduleCurrentWechatPreviewPreparation();
        }
        return true;
      };
    return {
      applyState: (state, nextCodeThemeExplicit) =>
        applyState(state, nextCodeThemeExplicit),
      cancelPendingApply: () => {
        cancelVisualUnlockPreparation();
        pendingApplyTargetRef.current = null;
        codeThemePreparationRef.current?.controller.abort();
        codeThemePreparationRef.current?.prepared?.cancel();
        codeThemePreparationRef.current = null;
        rawAppearancePort.cancelPendingApply();
      },
      closeOtherPopovers: () => {
        toolbarSessionRef.current?.closePopovers();
        fontControlsSessionRef.current?.close();
        ordinarySettingsSessionRef.current?.close();
        rawAppearancePort.closeOtherPopovers();
      },
      deleteCustomCss: (id) =>
        enqueueCustomCssMutation(async () => {
          const sessionError = protectedOperationError('authenticated');
          if (sessionError) throw sessionError;
          const result = await rawAppearancePort.deleteCustomCss(id);
          if ('deleted' === result.status) {
            let fallbackApplied = true;
            if (rootActiveRef.current) {
              const pendingTarget = pendingApplyTargetRef.current;
              const pendingExplicit = pendingCodeThemeExplicitRef.current;
              const nextSnapshot = {
                ...appearanceSnapshotRef.current,
                customCss: result.customCss
              };
              appearanceSnapshotRef.current = nextSnapshot;
              setAppearanceSnapshot(nextSnapshot);
              const activeUnavailable = !isCustomCssAvailable(nextSnapshot.state);
              const pendingUnavailable =
                null !== pendingTarget && !isCustomCssAvailable(pendingTarget);
              const validOtherPending =
                null !== pendingTarget && !pendingUnavailable;
              appearanceSessionRef.current?.replaceSnapshot(
                nextSnapshot,
                codeThemeExplicitRef.current
              );
              if (pendingUnavailable) {
                pendingApplyTargetRef.current = null;
                codeThemePreparationRef.current?.controller.abort();
                codeThemePreparationRef.current?.prepared?.cancel();
                codeThemePreparationRef.current = null;
                rawAppearancePort.cancelPendingApply();
              }
              if ((activeUnavailable && !validOtherPending) || pendingUnavailable) {
                const explicit = pendingUnavailable
                  ? pendingExplicit || codeThemeExplicitRef.current
                  : codeThemeExplicitRef.current;
                const codeChoiceState =
                  pendingUnavailable && pendingExplicit && pendingTarget
                    ? { ...nextSnapshot.state, codeTheme: pendingTarget.codeTheme }
                    : nextSnapshot.state;
                const targetState = activeUnavailable
                  ? defaultFallbackState(codeChoiceState, explicit)
                  : codeChoiceState;
                const applied = await applyState(targetState, explicit, false);
                const fallbackUnresolved =
                  !applied
                  && rootActiveRef.current
                  && !isCustomCssAvailable(appearanceSnapshotRef.current.state)
                  && null === pendingApplyTargetRef.current;
                fallbackApplied = !fallbackUnresolved;
                if (fallbackUnresolved) {
                  setAppearanceNotification({
                    id: 'appearance-custom-css',
                    message: appearance.strings.themeApplyFailed,
                    type: 'error'
                  });
                }
              }
            }
            return { ...result, fallbackApplied };
          }
          return result;
        }),
      dispose: () => undefined,
      previewCustomCss: (css, signal) =>
        rawAppearancePort.previewCustomCss(css, signal),
      saveCustomCss: (input) =>
        enqueueCustomCssMutation(async () => {
          const sessionError = protectedOperationError('authenticated');
          if (sessionError) throw sessionError;
          const result = await rawAppearancePort.saveCustomCss(input);
          if ('saved' === result.status) {
            // The server mutation and local theme activation are separate
            // operations. Publish the authoritative saved library immediately;
            // AppearanceControls applies the selected theme through applyState,
            // which compares committedCustomCssSignatureRef and commits preview
            // and submission state only after the stylesheet has loaded.
            if (rootActiveRef.current) {
              const nextSnapshot = {
                ...appearanceSnapshotRef.current,
                customCss: result.snapshot.customCss
              };
              appearanceSnapshotRef.current = nextSnapshot;
              setAppearanceSnapshot(nextSnapshot);
              appearanceSessionRef.current?.replaceSnapshot(
                nextSnapshot,
                codeThemeExplicitRef.current
              );
            }
          }
          return result;
        })
    };
  }, [
      appearance,
      appearanceSessionRef,
      appearanceTransitionPendingRef,
      cancelVisualUnlockPreparation,
      cancelWechatBackgroundPreparation,
      cancelWechatCopyForThemeChange,
      codeThemePreparationGenerationRef,
      codeThemePreparationRef,
      documentSession,
      enhancementPort,
      fontControlsSessionRef,
      markVisualPreviewChanged,
      ordinarySettingsSessionRef,
      previewAppearanceRef,
      previewRefreshPendingRef,
      protectedOperationError,
      rawAppearancePort,
      reportFailure,
      rootActiveRef,
      scheduleCurrentWechatPreviewPreparation,
      schedulePreview,
      submissionStateRef,
      toolbarSessionRef,
      visualPreviewEditingRef,
      wechatCopyStatus
    ]
  );

  const fontControlsPort = useMemo<FontControlsPort>(
    () => ({
      applyState: (state) => {
        rawFontControlsPort.applyState(state);
        setFontState(state);
        submissionStateRef.current = {
          ...submissionStateRef.current,
          ...state
        };
        documentSession?.replaceSubmissionState(submissionStateRef.current);
        scheduleWechatPreviewPreparation(
          previewRuntimeRef.current?.surface ?? null
        );
      },
      closeOtherPopovers: () => {
        toolbarSessionRef.current?.closePopovers();
        appearanceSessionRef.current?.close();
        ordinarySettingsSessionRef.current?.close();
        rawFontControlsPort.closeOtherPopovers();
      }
    }),
    [
      appearanceSessionRef,
      documentSession,
      ordinarySettingsSessionRef,
      previewRuntimeRef,
      rawFontControlsPort,
      scheduleWechatPreviewPreparation,
      submissionStateRef,
      toolbarSessionRef
    ]
  );

  useLayoutEffect(() => {
    const pendingSync = codeThemeFrameSyncPendingRef.current;
    if (
      null === pendingSync
      || pendingSync.sequence !== codeThemeFrameSyncSequence
      || pendingSync.codeTheme !== renderedCodeTheme
    ) {
      return;
    }
    codeThemeFrameSyncPendingRef.current = null;
    const surface = previewRuntimeRef.current?.surface;
    const visualSurface = visualPreviewEditingRef.current
      ? visualEditorRuntimeRef.current?.surface
      : null;
    if (visualSurface?.isConnected) {
      syncCodeFrameBackgroundsSafely(
        enhancementPort,
        visualSurface,
        reportFailure,
        true
      );
    }
    if (!surface) {
      if (!visualSurface) {
        reportFailure('preview-enhancement-runtime-unavailable');
      }
      return;
    }
    if (
      syncCodeFrameBackgroundsSafely(enhancementPort, surface, reportFailure)
    ) {
      scheduleCurrentWechatPreviewPreparation();
    }
  }, [
    codeThemeFrameSyncSequence,
    enhancementPort,
    previewRuntimeRef,
    renderedCodeTheme,
    reportFailure,
    scheduleCurrentWechatPreviewPreparation,
    visualEditorRuntimeRef,
    visualPreviewEditingRef
  ]);

  const activeArticleTheme = appearance.articleThemes.find(
    ({ id }) => id === appearanceState.markdownTheme
  );
  const previewFontStack = buildFontStack(
    fonts.options,
    fontState,
    activeArticleTheme?.usesThemeFontFamily
      ? 'var(--easymde-theme-font-family, sans-serif)'
      : ''
  );
  const usesCrimsonThemeDefaults =
    'crimson-focus' === appearanceState.markdownTheme
    && 'theme-default' === fontState.serifFont
    && Boolean(previewFontStack);
  const previewClassName = [
    'easymde-preview',
    `easymde-preview-presentation-${previewPresentation}`,
    'easymde-rendered-content',
    'easymde-code-mac',
    `easymde-markdown-theme-${appearanceState.markdownTheme}`,
    `easymde-code-theme-${renderedCodeTheme}`,
    'custom' === appearanceState.markdownTheme
      ? 'easymde-custom-css-active'
      : '',
    previewFontStack ? 'easymde-font-overrides' : '',
    usesCrimsonThemeDefaults ? 'easymde-theme-default-fonts' : ''
  ]
    .filter(Boolean)
    .join(' ');
  const previewStyle = {
    ...(previewFontStack
      ? {
          '--easymde-content-font-family': previewFontStack
        }
      : {})
  } as CSSProperties;

  return {
    appearancePort,
    currentAppearance,
    currentFonts,
    dismissAppearanceNotification,
    fontControlsPort,
    previewClassName,
    previewStyle,
    setAppearanceNotification
  };
}
