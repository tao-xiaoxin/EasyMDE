import {
  createElement,
  Fragment,
  useEffect,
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
  const cancelDeleteButtonRefs = useRef<Record<string, HTMLButtonElement | null>>({});
  const deleteRowButtonRefs = useRef<Record<string, HTMLButtonElement | null>>({});
  const pendingDeleteFocusRef = useRef<{
    id: string;
    kind: 'cancel' | 'delete';
  } | null>(null);

  useEffect(() => {
    const focusIntent = pendingDeleteFocusRef.current;
    if (!focusIntent) return;
    if ('cancel' === focusIntent.kind && confirmDeleteId === focusIntent.id) {
      pendingDeleteFocusRef.current = null;
      cancelDeleteButtonRefs.current[focusIntent.id]?.focus();
    } else if ('delete' === focusIntent.kind && null === confirmDeleteId) {
      pendingDeleteFocusRef.current = null;
      deleteRowButtonRefs.current[focusIntent.id]?.focus();
    }
  }, [confirmDeleteId]);

  return (
    <div className="easymde-immersive-custom-themes-section">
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
          {ownedCustomThemes.map((item) => {
            const isActiveTheme =
              'custom' === desiredState.markdownTheme
              && item.id === desiredState.customCssId;
            const isConfirming = confirmDeleteId === item.id;
            const isDeleting = deletingId === item.id;
            return (
              <li
                key={item.id}
                className={`easymde-immersive-custom-theme-row${
                  isActiveTheme ? ' is-active' : ''
                }`}
              >
                {isConfirming ? (
                  <div className="easymde-immersive-custom-theme-confirm">
                    <span>{strings.confirmDeleteQuestion}</span>
                    <div>
                      <button
                        ref={(element) => {
                          cancelDeleteButtonRefs.current[item.id] = element;
                        }}
                        type="button"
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
                        disabled={isDeleting || isMutatingCustomCss}
                        aria-busy={isDeleting}
                        onClick={() => onDeleteTheme(item.id)}
                      >
                        {strings.confirmDeleteAction}
                      </button>
                    </div>
                  </div>
                ) : (
                  <Fragment>
                    <button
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
