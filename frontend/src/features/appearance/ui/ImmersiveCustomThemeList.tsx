import {
  createElement,
  Fragment,
  useEffect,
  useId,
  useRef
} from '@wordpress/element';

import type {
  AppearanceState,
  AppearanceStrings,
  CustomCssItem
} from '../../../contracts/bootstrap/appearance-bootstrap';
import {
  Copy,
  Pencil,
  Plus,
  Trash2
} from '../../../generated/lucide-icons';
import { deriveCustomCssSwatch } from './immersive-custom-css-presets';
import { ImmersiveThemeSwatch } from './ImmersiveThemeSelect';

type ImmersiveCustomThemeListProps = Readonly<{
  confirmDeleteId: string | null;
  deletingId: string | null;
  desiredState: AppearanceState;
  isDialogOpen: boolean;
  isMutatingCustomCss: boolean;
  ownedCustomThemes: ReadonlyArray<CustomCssItem>;
  snapshotFallbackItem?: CustomCssItem | undefined;
  strings: AppearanceStrings;
  onConfirmDeleteChange: (id: string | null) => void;
  onCreateCustomTheme: () => void;
  onDeleteTheme: (id: string) => void;
  onDuplicateTheme: (item: CustomCssItem) => void;
  onEditTheme: (item: CustomCssItem) => void;
  onSaveSnapshotAsMyTheme: (item: CustomCssItem) => void;
  onSelectCustomTheme: (id: string) => void;
}>;

export function ImmersiveCustomThemeList({
  confirmDeleteId,
  deletingId,
  desiredState,
  isDialogOpen,
  isMutatingCustomCss,
  ownedCustomThemes,
  snapshotFallbackItem,
  strings,
  onConfirmDeleteChange,
  onCreateCustomTheme,
  onDeleteTheme,
  onDuplicateTheme,
  onEditTheme,
  onSaveSnapshotAsMyTheme,
  onSelectCustomTheme
}: ImmersiveCustomThemeListProps) {
  const listSectionRef = useRef<HTMLDivElement>(null);
  const confirmPromptBaseId = useId();
  const createButtonRef = useRef<HTMLButtonElement>(null);
  const applyRowButtonRefs = useRef<Record<string, HTMLButtonElement | null>>({});
  const cancelDeleteButtonRefs = useRef<Record<string, HTMLButtonElement | null>>({});
  const deleteRowButtonRefs = useRef<Record<string, HTMLButtonElement | null>>({});
  const pendingDeleteFocusRef = useRef<
    | { id: string; kind: 'cancel' | 'delete' }
    | {
        id: string;
        kind: 'confirm-delete';
        nextId: string | null;
        prevId: string | null;
      }
    | null
  >(null);

  useEffect(() => {
    const focusIntent = pendingDeleteFocusRef.current;
    if (!focusIntent) return;
    if ('cancel' === focusIntent.kind && confirmDeleteId === focusIntent.id) {
      pendingDeleteFocusRef.current = null;
      cancelDeleteButtonRefs.current[focusIntent.id]?.focus();
    } else if ('delete' === focusIntent.kind && null === confirmDeleteId) {
      pendingDeleteFocusRef.current = null;
      deleteRowButtonRefs.current[focusIntent.id]?.focus();
    } else if (
      'confirm-delete' === focusIntent.kind
      && null === confirmDeleteId
      && !isMutatingCustomCss
    ) {
      pendingDeleteFocusRef.current = null;
      const doc = listSectionRef.current?.ownerDocument;
      const active = doc?.activeElement;
      const shouldRestoreFocus =
        !active || active === doc?.body || active === doc?.documentElement;
      if (!shouldRestoreFocus) return;
      const target =
        (ownedCustomThemes.some((entry) => entry.id === focusIntent.id)
          ? deleteRowButtonRefs.current[focusIntent.id]
          : null)
        ?? (focusIntent.nextId
          ? applyRowButtonRefs.current[focusIntent.nextId]
          : null)
        ?? (focusIntent.prevId
          ? applyRowButtonRefs.current[focusIntent.prevId]
          : null)
        ?? (ownedCustomThemes[0]
          ? applyRowButtonRefs.current[ownedCustomThemes[0].id]
          : null)
        ?? createButtonRef.current;
      if (target && !target.closest('[hidden]')) {
        target.focus();
      }
    }
  }, [confirmDeleteId, isMutatingCustomCss, ownedCustomThemes]);

  return (
    <div
      ref={listSectionRef}
      className="easymde-immersive-custom-themes-section"
    >
      <div className="easymde-immersive-custom-themes-header">
        <span>{strings.customThemesSection}</span>
      </div>
      {snapshotFallbackItem ? (
        <div className="easymde-immersive-snapshot-fallback">
          <div className="easymde-immersive-snapshot-fallback-meta">
            <ImmersiveThemeSwatch
              swatch={deriveCustomCssSwatch(snapshotFallbackItem.css)}
            />
            <span>{snapshotFallbackItem.articleThemeName}</span>
            <span className="easymde-immersive-snapshot-badge">
              {strings.snapshotReadOnlyBadge}
            </span>
          </div>
          <button
            type="button"
            className="easymde-immersive-snapshot-save"
            disabled={isMutatingCustomCss}
            onClick={() => onSaveSnapshotAsMyTheme(snapshotFallbackItem)}
          >
            {strings.saveAsMyTheme}
          </button>
        </div>
      ) : null}
      {ownedCustomThemes.length > 0 ? (
        <ul
          className="easymde-immersive-custom-theme-list"
          aria-label={strings.myCustomThemes}
        >
          {ownedCustomThemes.map((item, index) => {
            const isActiveTheme =
              'custom' === desiredState.markdownTheme
              && item.id === desiredState.customCssId;
            const isConfirming = confirmDeleteId === item.id;
            const isDeleting = deletingId === item.id;
            const confirmPromptId = `${confirmPromptBaseId}-${index}`;
            const confirmPrompt = strings.confirmDeleteQuestion.includes('%s')
              ? strings.confirmDeleteQuestion.replace(
                  '%s',
                  () => item.articleThemeName
                )
              : `${strings.confirmDeleteQuestion} ${item.articleThemeName}`;
            return (
              <li
                key={item.id}
                className={`easymde-immersive-custom-theme-row${
                  isActiveTheme ? ' is-active' : ''
                }`}
              >
                {isConfirming ? (
                  <fieldset
                    aria-labelledby={confirmPromptId}
                    className="easymde-immersive-custom-theme-confirm"
                  >
                    <span id={confirmPromptId} title={confirmPrompt}>
                      {confirmPrompt}
                    </span>
                    <div>
                      <button
                        ref={(element) => {
                          cancelDeleteButtonRefs.current[item.id] = element;
                        }}
                        type="button"
                        aria-describedby={confirmPromptId}
                        disabled={isDeleting || isMutatingCustomCss}
                        onClick={() => {
                          pendingDeleteFocusRef.current = {
                            id: item.id,
                            kind: 'delete'
                          };
                          onConfirmDeleteChange(null);
                        }}
                      >
                        {strings.cancelDeleteAction}
                      </button>
                      <button
                        type="button"
                        className="is-danger"
                        aria-describedby={confirmPromptId}
                        disabled={isDeleting || isMutatingCustomCss}
                        aria-busy={isDeleting}
                        onClick={() => {
                          const itemIndex = ownedCustomThemes.findIndex(
                            (entry) => entry.id === item.id
                          );
                          pendingDeleteFocusRef.current = {
                            id: item.id,
                            kind: 'confirm-delete',
                            nextId: ownedCustomThemes[itemIndex + 1]?.id ?? null,
                            prevId:
                              itemIndex > 0
                                ? ownedCustomThemes[itemIndex - 1]?.id ?? null
                                : null
                          };
                          onDeleteTheme(item.id);
                        }}
                      >
                        {strings.confirmDeleteAction}
                      </button>
                    </div>
                  </fieldset>
                ) : (
                  <Fragment>
                    <button
                      ref={(element) => {
                        applyRowButtonRefs.current[item.id] = element;
                      }}
                      type="button"
                      className="easymde-immersive-custom-theme-apply"
                      aria-pressed={isActiveTheme}
                      onClick={() => onSelectCustomTheme(item.id)}
                    >
                      <ImmersiveThemeSwatch
                        swatch={deriveCustomCssSwatch(item.css)}
                      />
                      <span className="easymde-immersive-custom-theme-name">
                        {item.articleThemeName}
                      </span>
                      {isActiveTheme ? (
                        <span className="easymde-immersive-custom-theme-active-badge">
                          {strings.activeBadge}
                        </span>
                      ) : null}
                    </button>
                    <div className="easymde-immersive-custom-theme-actions">
                      <button
                        type="button"
                        disabled={isMutatingCustomCss}
                        aria-label={`${
                          isActiveTheme
                            ? strings.editCurrentTheme
                            : strings.editTheme
                        }: ${item.articleThemeName}`}
                        title={
                          isActiveTheme
                            ? strings.editCurrentTheme
                            : strings.editTheme
                        }
                        onClick={() => onEditTheme(item)}
                      >
                        <Pencil size={13} strokeWidth={2} aria-hidden="true" />
                      </button>
                      <button
                        type="button"
                        disabled={isMutatingCustomCss}
                        aria-label={`${strings.duplicateTheme}: ${item.articleThemeName}`}
                        title={strings.duplicateTheme}
                        onClick={() => onDuplicateTheme(item)}
                      >
                        <Copy size={13} strokeWidth={2} aria-hidden="true" />
                      </button>
                      <button
                        ref={(element) => {
                          deleteRowButtonRefs.current[item.id] = element;
                        }}
                        type="button"
                        className="is-danger"
                        disabled={isMutatingCustomCss}
                        aria-label={`${strings.deleteTheme}: ${item.articleThemeName}`}
                        title={strings.deleteTheme}
                        onClick={() => {
                          pendingDeleteFocusRef.current = {
                            id: item.id,
                            kind: 'cancel'
                          };
                          onConfirmDeleteChange(item.id);
                        }}
                      >
                        <Trash2 size={13} strokeWidth={2} aria-hidden="true" />
                      </button>
                    </div>
                  </Fragment>
                )}
              </li>
            );
          })}
        </ul>
      ) : null}
      <div className="easymde-immersive-custom-css-action">
        <button
          ref={createButtonRef}
          type="button"
          className="easymde-immersive-custom-css-trigger"
          disabled={isMutatingCustomCss}
          aria-expanded={isDialogOpen}
          onClick={onCreateCustomTheme}
        >
          <Plus size={16} strokeWidth={2.2} aria-hidden="true" />
          {strings.createCustomTheme}
        </button>
      </div>
    </div>
  );
}
