import {
  isReferenceLabelCaseFoldProfile,
  resolveEditorBlockIndexWorkerUrl,
  type ReferenceLabelCaseFoldProfile
} from '../ports/editor-block-index-port';
import {
  isPreviewFeatureKey,
  type PreviewFeatures,
  type SafePreviewHtml
} from '../ports/preview-request';
import type { NativePublishCategory } from '../ports/native-publish-port';
import {
  type GeneralSettings,
  isSummaryLength,
  type MarkdownSettings,
  type StatusBarMode,
  SUMMARY_MODES,
  type SummaryMode
} from '../settings-center-settings';
import {
  parseAppearanceBootstrap,
  type AppearanceBootstrap
} from './appearance-bootstrap';
import {
  parseDocumentSourceBootstrap,
  type DocumentSourceBootstrap
} from './document-source-bootstrap';
import {
  parseFontControlsBootstrap,
  parseFontControlsState,
  type FontControlsBootstrap
} from './font-controls-bootstrap';
import {
  parseImageUploadBootstrap,
  type ImageUploadBootstrap
} from './image-upload-bootstrap';
import {
  parseEditorLayoutBootstrap,
  type EditorLayoutBootstrap
} from './editor-layout-bootstrap';
import {
  parseMediaPickerBootstrap,
  type MediaPickerBootstrap
} from './media-picker-bootstrap';
import {
  parseLocalDraftsBootstrap,
  type LocalDraftsBootstrap
} from './local-drafts-bootstrap';
import {
  parsePreviewEnhancementBootstrap,
  type PreviewEnhancementBootstrap
} from './preview-enhancement-bootstrap';
import {
  parseToolbarBootstrap,
  type ToolbarBootstrap
} from './toolbar-bootstrap';
import {
  parseWechatExportBootstrap,
  type WechatExportBootstrap
} from './wechat-export-bootstrap';

export type EditorRootLocalDraftsBootstrap = LocalDraftsBootstrap &
  Readonly<{
    savedFingerprint: string;
  }>;

export type EditorRootPreviewBootstrap = Readonly<{
  features: PreviewFeatures;
  html: SafePreviewHtml;
  messages: Readonly<{
    empty: string;
    error: string;
    loading: string;
  }>;
  postId: number;
  signature: string;
}>;

export type EditorRootWordPressBootstrap = Readonly<{
  customCssUrl: string;
  isNewPost: boolean;
  nonce: string;
  previewUrl: string;
  publishCategories: ReadonlyArray<NativePublishCategory>;
  revisionsUrl: string;
}>;

export type EditorRootSettingsBootstrap = Readonly<{
  general: GeneralSettings;
  markdown: Pick<MarkdownSettings, 'wordWrap'>;
}>;

export type EditorContextMenuBootstrapStrings = Readonly<{
  alignCenter: string;
  alignLeft: string;
  alignRight: string;
  alignment: string;
  ariaLabel: string;
  bold: string;
  codeBlock: string;
  copy: string;
  copyAsHtml: string;
  copyAsMarkdown: string;
  copyCodeBlock: string;
  copyCodeContent: string;
  indentCodeBlock: string;
  indentSelectedCode: string;
  copyDiagramSource: string;
  copyGeneratedImage: string;
  copyGeneratedMathMl: string;
  copyImage: string;
  copyLinkAddress: string;
  copyPasteAs: string;
  copyMathSource: string;
  copySimplifiedFormatting: string;
  copyTable: string;
  formatTableSource: string;
  cut: string;
  deleteCodeBlock: string;
  deleteColumn: string;
  deleteGeneratedContent: string;
  deleteImage: string;
  deleteRow: string;
  deleteTable: string;
  deleteThematicBreak: string;
  diagramBlock: string;
  editGeneratedContent: string;
  image: string;
  imageScale: string;
  insert: string;
  insertAbove: string;
  insertBelow: string;
  insertCodeAbove: string;
  insertCodeBelow: string;
  insertImageAbove: string;
  insertImageBelow: string;
  insertColumnLeft: string;
  insertColumnRight: string;
  insertParagraphAboveGenerated: string;
  insertParagraphAboveTable: string;
  insertParagraphBelowGenerated: string;
  insertParagraphBelowTable: string;
  insertTableAbove: string;
  insertTableBelow: string;
  insertRowAbove: string;
  insertRowBelow: string;
  mathBlock: string;
  paste: string;
  pastePlainText: string;
  statusActionFailed: string;
  statusClipboardUnavailable: string;
  table: string;
  unsupported: string;
  uploadImage: string;
}>;

export type EditorRootBootstrap = Readonly<{
  appearance: AppearanceBootstrap;
  editorBlockIndexWorkerUrl: string;
  referenceLabelCaseFoldProfile: ReferenceLabelCaseFoldProfile;
  schemaVersion: 3;
  document: DocumentSourceBootstrap;
  fonts: FontControlsBootstrap;
  imageUpload: ImageUploadBootstrap;
  settings: EditorRootSettingsBootstrap;
  contextMenuStrings: EditorContextMenuBootstrapStrings;
  immersiveStrings: Readonly<{
    autoSave: string;
    autoSaveEnabled: string;
    articleOutline: string;
    cancel: string;
    close: string;
    column: string;
    edit: string;
    editMode: string;
    editorSettings: string;
    enter: string;
    expand: string;
    exit: string;
    hideOutline: string;
    history: string;
    historyEmpty: string;
    historyError: string;
    historyLoading: string;
    historyAll: string;
    historyVersions: string;
    immersive: string;
    insert: string;
    insertTable: string;
    line: string;
    manualSave: string;
    moreActions: string;
    markdown: string;
    noHeadings: string;
    outline: string;
    outlineDescription: string;
    preview: string;
    previewChangesRecorded: string;
    previewContentLoaded: string;
    previewEditable: string;
    previewEditorLabel: string;
    previewLockReadOnly: string;
    previewReadOnly: string;
    previewUnlockEdit: string;
    previewMode: string;
    protectedCardEditFormat: string;
    protectedCardFootnotes: string;
    protectedCardMath: string;
    protectedCardMermaid: string;
    protectedCardRaw: string;
    protectedCardSave: string;
    protectedCardSourceFormat: string;
    protectedCardToc: string;
    publish: string;
    restore: string;
    restoreConfirm: string;
    restoreThisVersion: string;
    resizeOutline: string;
    resizeSplit: string;
    saved: string;
    settings: string;
    showOutline: string;
    split: string;
    splitMode: string;
    splitPreview: string;
    splitPreviewDescription: string;
    table: string;
    tableColumns: string;
    tableRows: string;
    theme: string;
    themeSettings: string;
    title: string;
    unsaved: string;
    viewModes: string;
    wechat: string;
    wechatCopied: string;
    addTags: string;
    categories: string;
    categoriesDescription: string;
    categoriesSelected: string;
    closePublish: string;
    collapse: string;
    continueAddingTags: string;
    excerpt: string;
    excerptGenerated: string;
    excerptCharacterCount: string;
    excerptPlaceholder: string;
    featuredImage: string;
    imageRecommendation: string;
    imageRequirements: string;
    noWriteBeforeSubmit: string;
    openAfterPublish: string;
    openAfterPublishDescription: string;
    openAfterUpdate: string;
    password: string;
    passwordPlaceholder: string;
    passwordRequired: string;
    preparingPublish: string;
    private: string;
    privateDescription: string;
    public: string;
    publishDescription: string;
    publishFailed: string;
    publishLoadingPreview: string;
    publishOptions: string;
    remove: string;
    removeTag: string;
    replace: string;
    selectFeaturedImage: string;
    sticky: string;
    tags: string;
    tagsDescription: string;
    updateArticle: string;
    updateDescription: string;
    updateExisting: string;
    visibility: string;
  }>;
  layout: EditorLayoutBootstrap;
  localDrafts: EditorRootLocalDraftsBootstrap;
  labels: Readonly<{
    mediaPickerFailure: string;
    preview: string;
    source: string;
    toolbar: string;
  }>;
  preview: EditorRootPreviewBootstrap;
  previewEnhancement: PreviewEnhancementBootstrap;
  mediaPicker: MediaPickerBootstrap;
  toolbar: ToolbarBootstrap;
  wechatExport: WechatExportBootstrap;
  wordpress: EditorRootWordPressBootstrap;
}>;

export class EditorRootBootstrapError extends Error {
  public readonly code: string;

  public constructor(code: string) {
    super(code);
    this.name = 'EditorRootBootstrapError';
    this.code = code;
  }
}

function objectValue(value: unknown, code: string): Record<string, unknown> {
  if (!value || 'object' !== typeof value || Array.isArray(value)) {
    throw new EditorRootBootstrapError(code);
  }
  return value as Record<string, unknown>;
}

function boundedString(
  value: unknown,
  code: string,
  options: Readonly<{ allowEmpty?: boolean; maxLength?: number }> = {}
): string {
  const maxLength = options.maxLength ?? 512;
  if (
    'string' !== typeof value ||
    value.length > maxLength ||
    (!options.allowEmpty && '' === value.trim())
  ) {
    throw new EditorRootBootstrapError(code);
  }
  return value;
}

function unboundedString(
  value: unknown,
  code: string,
  allowEmpty = false
): string {
  if ('string' !== typeof value || (!allowEmpty && '' === value.trim())) {
    throw new EditorRootBootstrapError(code);
  }
  return value;
}

function parseFeatures(value: unknown): PreviewFeatures {
  const source = objectValue(value, 'editor-root-preview-invalid');
  const entries = Object.entries(source);
  const features: Record<string, boolean> = {};
  for (const [key, enabled] of entries) {
    if (
      !isPreviewFeatureKey(key) ||
      !/^[a-z0-9_-]{1,64}$/i.test(key) ||
      'boolean' !== typeof enabled
    ) {
      throw new EditorRootBootstrapError('editor-root-preview-invalid');
    }
    features[key] = enabled;
  }
  return features;
}

function parsePreview(value: unknown): EditorRootPreviewBootstrap {
  const preview = objectValue(value, 'editor-root-preview-invalid');
  const messages = objectValue(preview.messages, 'editor-root-preview-invalid');
  if (!Number.isInteger(preview.postId) || Number(preview.postId) < 0) {
    throw new EditorRootBootstrapError('editor-root-preview-invalid');
  }

  return {
    features: parseFeatures(preview.features),
    html: unboundedString(
      preview.html,
      'editor-root-preview-invalid',
      true
    ) as SafePreviewHtml,
    messages: {
      empty: boundedString(messages.empty, 'editor-root-preview-invalid'),
      error: boundedString(messages.error, 'editor-root-preview-invalid'),
      loading: boundedString(messages.loading, 'editor-root-preview-invalid')
    },
    postId: Number(preview.postId),
    signature: boundedString(preview.signature, 'editor-root-preview-invalid', {
      allowEmpty: true,
      maxLength: 256
    })
  };
}

function parseLocalDrafts(value: unknown): EditorRootLocalDraftsBootstrap {
  const localDrafts = objectValue(value, 'editor-root-local-drafts-invalid');
  const parsed = parseLocalDraftsBootstrap(localDrafts);
  return {
    ...parsed,
    savedFingerprint: boundedString(
      localDrafts.savedFingerprint,
      'editor-root-local-drafts-invalid',
      { allowEmpty: true, maxLength: 128 }
    )
  };
}

function parseWordPress(value: unknown): EditorRootWordPressBootstrap {
  const wordpress = objectValue(value, 'editor-root-wordpress-invalid');
  if ('boolean' !== typeof wordpress.isNewPost) {
    throw new EditorRootBootstrapError('editor-root-wordpress-invalid');
  }
  return {
    customCssUrl: boundedString(
      wordpress.customCssUrl,
      'editor-root-wordpress-invalid',
      {
        maxLength: 4096
      }
    ),
    isNewPost: wordpress.isNewPost,
    nonce: boundedString(wordpress.nonce, 'editor-root-wordpress-invalid'),
    publishCategories: parsePublishCategories(wordpress.publishCategories),
    previewUrl: boundedString(
      wordpress.previewUrl,
      'editor-root-wordpress-invalid',
      {
        maxLength: 4096
      }
    ),
    revisionsUrl: boundedString(
      wordpress.revisionsUrl,
      'editor-root-wordpress-invalid',
      { maxLength: 4096 }
    )
  };
}

function parsePublishCategories(
  value: unknown,
  depth = 0
): ReadonlyArray<NativePublishCategory> {
  if (!Array.isArray(value) || value.length > 5000 || depth > 32) {
    throw new EditorRootBootstrapError('editor-root-wordpress-invalid');
  }
  return value.map((candidate) => {
    const category = objectValue(candidate, 'editor-root-wordpress-invalid');
    return {
      children: parsePublishCategories(category.children, depth + 1),
      id: boundedString(category.id, 'editor-root-wordpress-invalid', {
        maxLength: 32
      }),
      label: boundedString(category.label, 'editor-root-wordpress-invalid', {
        maxLength: 256
      })
    };
  });
}

function parseContextMenuStrings(
  value: unknown
): EditorContextMenuBootstrapStrings {
  const strings = objectValue(value, 'editor-root-context-menu-label-invalid');
  const keys: ReadonlyArray<keyof EditorContextMenuBootstrapStrings> = [
    'alignCenter',
    'alignLeft',
    'alignRight',
    'alignment',
    'ariaLabel',
    'bold',
    'codeBlock',
    'copy',
    'copyAsHtml',
    'copyAsMarkdown',
    'copyCodeBlock',
    'copyCodeContent',
    'indentCodeBlock',
    'indentSelectedCode',
    'copyDiagramSource',
    'copyGeneratedImage',
    'copyGeneratedMathMl',
    'copyImage',
    'copyLinkAddress',
    'copyPasteAs',
    'copyMathSource',
    'copySimplifiedFormatting',
    'copyTable',
    'formatTableSource',
    'cut',
    'deleteCodeBlock',
    'deleteColumn',
    'deleteGeneratedContent',
    'deleteImage',
    'deleteRow',
    'deleteTable',
    'deleteThematicBreak',
    'diagramBlock',
    'editGeneratedContent',
    'image',
    'imageScale',
    'insert',
    'insertAbove',
    'insertBelow',
    'insertCodeAbove',
    'insertCodeBelow',
    'insertImageAbove',
    'insertImageBelow',
    'insertColumnLeft',
    'insertColumnRight',
    'insertParagraphAboveGenerated',
    'insertParagraphAboveTable',
    'insertParagraphBelowGenerated',
    'insertParagraphBelowTable',
    'insertTableAbove',
    'insertTableBelow',
    'insertRowAbove',
    'insertRowBelow',
    'mathBlock',
    'paste',
    'pastePlainText',
    'statusActionFailed',
    'statusClipboardUnavailable',
    'table',
    'unsupported',
    'uploadImage'
  ];
  return Object.fromEntries(
    keys.map((key) => [
      key,
      boundedString(strings[key], 'editor-root-context-menu-label-invalid')
    ])
  ) as EditorContextMenuBootstrapStrings;
}

function parseEditorBlockIndexWorkerUrl(
  value: unknown,
  assetBaseUrl: string
): string {
  const raw = boundedString(value, 'editor-root-block-index-worker-invalid', {
    maxLength: 4096
  });
  try {
    return resolveEditorBlockIndexWorkerUrl(raw, assetBaseUrl);
  } catch {
    throw new EditorRootBootstrapError(
      'editor-root-block-index-worker-invalid'
    );
  }
}

export function parseEditorRootBootstrap(value: unknown): EditorRootBootstrap {
  const bootstrap = objectValue(value, 'editor-root-bootstrap-invalid');
  if (3 !== bootstrap.schemaVersion) {
    throw new EditorRootBootstrapError('editor-root-schema-unsupported');
  }
  if (!isReferenceLabelCaseFoldProfile(bootstrap.referenceLabelCaseFoldProfile)) {
    throw new EditorRootBootstrapError('editor-root-reference-fold-profile-invalid');
  }
  const labels = objectValue(bootstrap.strings, 'editor-root-label-invalid');
  const immersive = objectValue(
    labels.immersive,
    'editor-root-immersive-label-invalid'
  );
  let document: DocumentSourceBootstrap;
  let appearance: AppearanceBootstrap;
  let fonts: FontControlsBootstrap;
  let imageUpload: ImageUploadBootstrap;
  let settings: EditorRootSettingsBootstrap;
  let layout: EditorLayoutBootstrap;
  let localDrafts: EditorRootLocalDraftsBootstrap;
  let mediaPicker: MediaPickerBootstrap;
  let previewEnhancement: PreviewEnhancementBootstrap;
  let editorBlockIndexWorkerUrl: string;
  let toolbar: ToolbarBootstrap;
  let wechatExport: WechatExportBootstrap;

  try {
    appearance = parseAppearanceBootstrap(bootstrap.appearance);
  } catch {
    throw new EditorRootBootstrapError('editor-root-appearance-invalid');
  }
  try {
    document = parseDocumentSourceBootstrap(bootstrap.document);
  } catch {
    throw new EditorRootBootstrapError('editor-root-document-invalid');
  }
  try {
    fonts = parseFontControlsBootstrap(bootstrap.fonts);
  } catch {
    throw new EditorRootBootstrapError('editor-root-fonts-invalid');
  }
  try {
    for (const theme of appearance.articleThemes) {
      if (theme.fontDefaults) {
        parseFontControlsState(theme.fontDefaults, fonts.options);
      }
    }
  } catch {
    throw new EditorRootBootstrapError('editor-root-appearance-invalid');
  }
  try {
    imageUpload = parseImageUploadBootstrap(bootstrap.imageUpload);
  } catch {
    throw new EditorRootBootstrapError('editor-root-image-upload-invalid');
  }
  try {
    const settingsValue = objectValue(
      bootstrap.settings,
      'editor-root-settings-invalid'
    );
    const general = objectValue(
      settingsValue.general,
      'editor-root-settings-invalid'
    );
    const markdown = objectValue(
      settingsValue.markdown,
      'editor-root-settings-invalid'
    );
    const stringFields = [
      'interfaceLanguage',
      'editingMode',
      'statusBarMode',
      'autoSaveInterval',
      'publishVisibility',
      'summaryMode'
    ] as const;
    const booleanFields = [
      'showLineNumbers',
      'autoSave',
      'syncScroll',
      'openPreviewAfterPublish',
      'applyEditorThemeToFrontend',
      'showPublishedCodeCopyButton',
      'autoGenerateSummary'
    ] as const;
    const allowedValues: Readonly<Record<string, ReadonlySet<string>>> = {
      autoSaveInterval: new Set(['5', '30', '60', '120', '300']),
      editingMode: new Set(['live-preview', 'source', 'preview']),
      interfaceLanguage: new Set(['zh-CN', 'zh-TW', 'en-US']),
      publishVisibility: new Set(['public', 'private', 'password']),
      statusBarMode: new Set(['detailed', 'compact', 'hidden']),
      summaryMode: new Set(SUMMARY_MODES)
    };
    const removedGeneralFields = [
      'autoFocusEditor',
      'cleanPastedContent',
      'smartListRecognition',
      'defaultCategory',
      'featuredImagePlaceholder'
    ] as const;
    if (
      removedGeneralFields.some((key) =>
        // biome-ignore lint/suspicious/noPrototypeBuiltins: Object.hasOwn is outside the supported browser baseline.
        Object.prototype.hasOwnProperty.call(general, key)
      ) ||
      stringFields.some((key) => 'string' !== typeof general[key]) ||
      booleanFields.some((key) => 'boolean' !== typeof general[key]) ||
      !isSummaryLength(general.customSummaryLength) ||
      'boolean' !== typeof markdown.wordWrap ||
      stringFields.some(
        (key) => !allowedValues[key]?.has(general[key] as string)
      )
    ) {
      throw new Error('editor-root-settings-invalid');
    }
    settings = {
      general: {
        applyEditorThemeToFrontend:
          general.applyEditorThemeToFrontend as boolean,
        showPublishedCodeCopyButton:
          general.showPublishedCodeCopyButton as boolean,
        autoSave: general.autoSave as boolean,
        autoSaveInterval: general.autoSaveInterval as string,
        editingMode: general.editingMode as string,
        interfaceLanguage: general.interfaceLanguage as string,
        openPreviewAfterPublish: general.openPreviewAfterPublish as boolean,
        publishVisibility: general.publishVisibility as string,
        showLineNumbers: general.showLineNumbers as boolean,
        statusBarMode: general.statusBarMode as StatusBarMode,
        autoGenerateSummary: general.autoGenerateSummary as boolean,
        summaryMode: general.summaryMode as SummaryMode,
        customSummaryLength: general.customSummaryLength,
        syncScroll: general.syncScroll as boolean
      } satisfies GeneralSettings,
      markdown: { wordWrap: markdown.wordWrap }
    };
  } catch {
    throw new EditorRootBootstrapError('editor-root-settings-invalid');
  }
  try {
    layout = parseEditorLayoutBootstrap(bootstrap.layout);
  } catch {
    throw new EditorRootBootstrapError('editor-root-layout-invalid');
  }
  try {
    localDrafts = parseLocalDrafts(bootstrap.localDrafts);
  } catch {
    throw new EditorRootBootstrapError('editor-root-local-drafts-invalid');
  }
  try {
    mediaPicker = parseMediaPickerBootstrap(bootstrap.mediaPicker);
  } catch {
    throw new EditorRootBootstrapError('editor-root-media-picker-invalid');
  }
  try {
    previewEnhancement = parsePreviewEnhancementBootstrap(
      bootstrap.previewEnhancement
    );
  } catch {
    throw new EditorRootBootstrapError(
      'editor-root-preview-enhancement-invalid'
    );
  }
  try {
    editorBlockIndexWorkerUrl = parseEditorBlockIndexWorkerUrl(
      bootstrap.editorBlockIndexWorkerUrl,
      previewEnhancement.assetBaseUrl
    );
  } catch (error) {
    if (error instanceof EditorRootBootstrapError) throw error;
    throw new EditorRootBootstrapError(
      'editor-root-block-index-worker-invalid'
    );
  }
  try {
    toolbar = parseToolbarBootstrap(bootstrap.toolbar);
  } catch {
    throw new EditorRootBootstrapError('editor-root-toolbar-invalid');
  }
  try {
    wechatExport = parseWechatExportBootstrap(
      bootstrap.wechatExport,
      previewEnhancement.assetBaseUrl
    );
  } catch {
    throw new EditorRootBootstrapError('editor-root-wechat-export-invalid');
  }

  return {
    appearance,
    referenceLabelCaseFoldProfile: bootstrap.referenceLabelCaseFoldProfile,
    editorBlockIndexWorkerUrl,
    schemaVersion: 3,
    document,
    fonts,
    imageUpload,
    settings,
    contextMenuStrings: parseContextMenuStrings(labels.contextMenu),
    immersiveStrings: Object.fromEntries(
      [
        'autoSave',
        'autoSaveEnabled',
        'articleOutline',
        'cancel',
        'close',
        'column',
        'edit',
        'editMode',
        'editorSettings',
        'enter',
        'expand',
        'exit',
        'hideOutline',
        'history',
        'historyEmpty',
        'historyError',
        'historyLoading',
        'historyAll',
        'historyVersions',
        'immersive',
        'insert',
        'insertTable',
        'line',
        'manualSave',
        'moreActions',
        'markdown',
        'noHeadings',
        'outline',
        'outlineDescription',
        'preview',
        'previewChangesRecorded',
        'previewContentLoaded',
        'previewEditable',
        'previewEditorLabel',
        'previewLockReadOnly',
        'previewReadOnly',
        'previewUnlockEdit',
        'previewMode',
        'protectedCardEditFormat',
        'protectedCardFootnotes',
        'protectedCardMath',
        'protectedCardMermaid',
        'protectedCardRaw',
        'protectedCardSave',
        'protectedCardSourceFormat',
        'protectedCardToc',
        'publish',
        'restore',
        'restoreConfirm',
        'restoreThisVersion',
        'resizeOutline',
        'resizeSplit',
        'saved',
        'settings',
        'showOutline',
        'split',
        'splitMode',
        'splitPreview',
        'splitPreviewDescription',
        'table',
        'tableColumns',
        'tableRows',
        'theme',
        'themeSettings',
        'title',
        'unsaved',
        'viewModes',
        'wechat',
        'wechatCopied',
        'addTags',
        'categories',
        'categoriesDescription',
        'categoriesSelected',
        'closePublish',
        'collapse',
        'continueAddingTags',
        'excerpt',
        'excerptGenerated',
        'excerptCharacterCount',
        'excerptPlaceholder',
        'featuredImage',
        'imageRecommendation',
        'imageRequirements',
        'noWriteBeforeSubmit',
        'openAfterPublish',
        'openAfterPublishDescription',
        'openAfterUpdate',
        'password',
        'passwordPlaceholder',
        'passwordRequired',
        'preparingPublish',
        'private',
        'privateDescription',
        'public',
        'publishDescription',
        'publishFailed',
        'publishLoadingPreview',
        'publishOptions',
        'remove',
        'removeTag',
        'replace',
        'selectFeaturedImage',
        'sticky',
        'tags',
        'tagsDescription',
        'updateArticle',
        'updateDescription',
        'updateExisting',
        'visibility'
      ].map((key) => [
        key,
        boundedString(immersive[key], 'editor-root-immersive-label-invalid')
      ])
    ) as EditorRootBootstrap['immersiveStrings'],
    layout,
    localDrafts,
    labels: {
      mediaPickerFailure: boundedString(
        labels.mediaPickerFailure,
        'editor-root-label-invalid'
      ),
      preview: boundedString(labels.preview, 'editor-root-label-invalid'),
      source: boundedString(labels.source, 'editor-root-label-invalid'),
      toolbar: boundedString(labels.toolbar, 'editor-root-label-invalid')
    },
    preview: parsePreview(bootstrap.preview),
    previewEnhancement,
    mediaPicker,
    toolbar,
    wechatExport,
    wordpress: parseWordPress(bootstrap.wordpress)
  };
}
