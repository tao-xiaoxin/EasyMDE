import type {
  AppearanceSnapshot,
  AppearanceState,
  CustomCssItem
} from '../bootstrap/appearance-bootstrap';

export type CustomCssSaveInput = Readonly<{
  id: string;
  articleThemeName: string;
  codeThemeName: string;
  css: string;
  strictUpdate?: boolean;
}>;

export type CustomCssSaveResult =
  | Readonly<{ status: 'saved'; snapshot: AppearanceSnapshot }>
  | Readonly<{
    status: 'failed';
    code: 'duplicate-name' | 'not-found' | 'custom-css-save-failed';
  }>;

export type CustomCssDeleteResult =
  | Readonly<{
      status: 'deleted';
      customCss: ReadonlyArray<CustomCssItem>;
      fallbackApplied?: boolean;
    }>
  | Readonly<{
      status: 'failed';
      code: 'not-found' | 'custom-css-delete-failed';
    }>;

export type CustomCssPreviewErrorCode = 'blocked' | 'too-large' | 'invalid';

export type CustomCssPreviewResult =
  | Readonly<{ status: 'ready'; scopedCss: string }>
  | Readonly<{ status: 'invalid'; code?: CustomCssPreviewErrorCode }>;

export interface AppearancePort {
  applyState(
    state: AppearanceState,
    codeThemeExplicit: boolean,
    onBeforePublish?: () => void
  ): Promise<boolean>;
  cancelPendingApply(): void;
  closeOtherPopovers(): void;
  deleteCustomCss(id: string): Promise<CustomCssDeleteResult>;
  dispose(): void;
  previewCustomCss(
    css: string,
    signal: AbortSignal
  ): Promise<CustomCssPreviewResult>;
  saveCustomCss(input: CustomCssSaveInput): Promise<CustomCssSaveResult>;
}
