import { describe, expect, it } from 'vitest';

import { previewEnhancementBootstrapFixture } from '../../test/preview-enhancement-bootstrap-fixture';
import {
  customCssDialogStrings,
  customCssManagementStrings,
  customCssVariables
} from '../../test/fixtures/appearance-bootstrap';
import { parseEditorRootBootstrap } from './editor-root-bootstrap';

function validBootstrap() {
  return {
    appearance: {
      articleThemes: [{
        id: 'default',
        label: 'Default',
        defaultCodeTheme: 'atom-one-dark',
        markupProfile: 'common-v1'
      }],
      canManageCustomCss: true,
      codeThemeExplicit: false,
      customMarkupProfile: 'common-v1',
      codeThemes: [{ id: 'atom-one-dark', label: 'Atom One Dark' }],
      customCss: [],
      customCssVariables,
      state: {
        codeTheme: 'atom-one-dark',
        customCssId: '',
        markdownTheme: 'default'
      },
      strings: {
        appearance: 'Appearance',
        articleTheme: 'Article theme',
        codeTheme: 'Code theme',
        cssName: 'CSS name',
        cssSaveFailed: 'CSS save failed',
        cssNameDuplicate: 'A theme with this name already exists',
        cssSaved: 'CSS saved',
        themeApplyFailed: 'Theme could not be applied. The saved theme is still available.',
        customCss: 'Custom CSS',
        customCssTheme: 'Custom CSS theme',
        ...customCssManagementStrings,
        customCssDialog: customCssDialogStrings,
        namedCustomCss: 'Named CSS',
        saveCss: 'Save CSS'
      }
    },
    schemaVersion: 3,
    referenceLabelCaseFoldProfile: 14,
    editorBlockIndexWorkerUrl:
      'https://example.test/wp-content/plugins/easymde/assets/build/editor-block-index-worker/assets/editor-block-index-worker-test.js',
    document: { strings: { editorLabel: 'Markdown source' } },
    fonts: {
      options: {
        appleFonts: [{ fontFamily: '', id: 'system', label: 'System' }],
        customFonts: [{ fontFamily: '', id: 'none', label: 'None' }],
        serifOptions: [{ fontFamily: '', id: 'off', label: 'Off' }],
        windowsFonts: [{ fontFamily: '', id: 'system', label: 'System' }]
      },
      state: {
        appleFont: 'system',
        customFont: 'none',
        serifFont: 'off',
        windowsFont: 'system'
      },
      strings: {
        appleFont: 'Apple font',
        customFont: 'Custom font',
        font: 'Font',
        fontStackHelp: 'Font stack help',
        serifFont: 'Serif',
        windowsFont: 'Windows font'
      }
    },
    imageUpload: {
      actionNonce: 'synthetic-action-nonce',
      allowedExtensions: ['webp', 'png', 'jpg', 'jpeg', 'jfif', 'gif'],
      allowedMimeTypes: ['image/jpeg', 'image/png', 'image/webp', 'image/gif'],
      autoUploadPastedImages: true,
      enabled: true,
      endpoint: 'https://example.test/wp-json/easymde/v1/image-hosting/upload',
      importEndpoint: 'https://example.test/wp-json/easymde/v1/image-hosting/import',
      insertion: { titleDisplay: 'none' },
      maxBytes: 1024,
      nonce: 'synthetic-nonce',
      postId: 7,
      remoteImageUploadMode: 'both',
      uploadOwner: 'image-hosting',
      strings: {
        defaultAlt: 'image',
        dropFailed: 'Drop failed',
        dropTooLarge: 'Drop too large',
        dropUploaded: 'Drop uploaded',
        dropUploading: 'Drop uploading',
        pasteAlreadyHosted: 'Paste already hosted',
        pasteChecking: 'Paste checking',
        pasteFailed: 'Paste failed',
        pasteUploadDisabled: 'Paste upload disabled',
        pasteTooLarge: 'Paste too large',
        pasteUploaded: 'Paste uploaded',
        pasteUploading: 'Paste uploading'
      }
    },
    settings: {
      general: {
			applyEditorThemeToFrontend: true,
        showPublishedCodeCopyButton: true,
        autoSave: true,
        autoSaveInterval: '60',
        editingMode: 'live-preview',
        interfaceLanguage: 'en-US',
        openPreviewAfterPublish: true,
        publishVisibility: 'public',
        showLineNumbers: true,
        statusBarMode: 'detailed',
        autoGenerateSummary: false,
        summaryMode: 'auto-55',
        customSummaryLength: 120,
        syncScroll: true
      },
      markdown: { wordWrap: true }
    },
    layout: {
      direction: 'ltr' as const,
      status: {
        lastEdited: 'Last edited by Editor on July 27, 2026 at 10:00',
        wordCount: 'Character count: %s'
      }
    },
    localDrafts: {
      enabled: true,
      locale: 'en_US',
      maxBytes: 1048576,
      postId: 7,
      savedFingerprint: 'saved-fingerprint',
      schemaVersion: 1,
      siteKey: 'synthetic-site',
      strings: {
        available: 'A newer local draft is available.',
        conflict: 'A different local draft was saved in another tab.',
        discard: 'Discard draft',
        discardFailed: 'Discard failed',
        discarded: 'Draft discarded',
        readFailed: 'Draft read failed',
        restore: 'Restore draft',
        restored: 'Draft restored',
        saveFailed: 'Draft save failed',
        saved: 'Local draft saved'
      },
      timeZone: 'UTC',
      userId: 42
    },
    mediaPicker: {
      canUseMedia: true,
      defaultAlt: 'image',
      frameUrl: '/wp-admin/admin-post.php?action=easymde_media_picker&post_id=7',
      insertMedia: 'Insert Media',
      insertion: { titleDisplay: 'none' },
      placeholderAlt: 'alt text'
    },
    preview: {
      features: { highlight: true, mermaid: false },
      html: '<p>Sanitized preview</p>',
      messages: { empty: 'Empty', error: 'Failed', loading: 'Loading' },
      postId: 7,
      signature: 'stored-signature'
    },
    previewEnhancement: previewEnhancementBootstrapFixture,
    strings: {
      contextMenu: {
        alignCenter: 'Align center',
        alignLeft: 'Align left',
        alignRight: 'Align right',
        alignment: 'Alignment',
        ariaLabel: 'Editor context menu',
        bold: 'Bold',
        codeBlock: 'Code block',
        copy: 'Copy',
        copyAsHtml: 'Copy as HTML code',
        copyAsMarkdown: 'Copy as Markdown',
        copyCodeBlock: 'Copy code block',
        copyCodeContent: 'Copy Code Block Content',
        indentCodeBlock: 'Adjust Code Block Indentation',
        indentSelectedCode: 'Adjust Selected Code Indentation',
        copyDiagramSource: 'Copy code',
        copyGeneratedImage: 'Copy as image',
        copyGeneratedMathMl: 'Copy MathML',
        copyImage: 'Copy image',
        copyLinkAddress: 'Copy link address',
        copyPasteAs: 'Copy / Paste as',
        copyMathSource: 'Copy TeX',
        copySimplifiedFormatting: 'Copy with simplified formatting',
        copyTable: 'Copy table',
        formatTableSource: 'Format Table Source',
        cut: 'Cut',
        deleteCodeBlock: 'Delete code block',
        deleteColumn: 'Delete column',
        deleteGeneratedContent: 'Delete',
        deleteImage: 'Delete image',
        deleteRow: 'Delete row',
        deleteTable: 'Delete table',
        deleteThematicBreak: 'Delete horizontal rule',
        diagramBlock: 'Diagram',
        editGeneratedContent: 'Edit',
        image: 'Image',
        imageScale: 'Image scale',
        insert: 'Insert',
        insertAbove: 'Insert paragraph above',
        insertBelow: 'Insert paragraph below',
        insertCodeAbove: 'Insert paragraph above code block',
        insertCodeBelow: 'Insert paragraph below code block',
        insertImageAbove: 'Insert image above',
        insertImageBelow: 'Insert image below',
        insertColumnLeft: 'Insert column left',
        insertColumnRight: 'Insert column right',
        insertParagraphAboveGenerated: 'Insert paragraph above',
        insertParagraphAboveTable: 'Insert paragraph above table',
        insertParagraphBelowGenerated: 'Insert paragraph below',
        insertParagraphBelowTable: 'Insert paragraph below table',
        insertTableAbove: 'Insert table above',
        insertTableBelow: 'Insert table below',
        insertRowAbove: 'Insert row above',
        insertRowBelow: 'Insert row below',
        mathBlock: 'Formula',
        paste: 'Paste',
        pastePlainText: 'Paste as plain text',
        statusActionFailed: 'The editor action could not be completed.',
        statusClipboardUnavailable:
          'Clipboard text is unavailable in this browser.',
        table: 'Table',
        unsupported: 'Unsupported for this selection.',
        uploadImage: 'Upload image'
      },
      immersive: {
        autoSave: 'Auto save',
        autoSaveEnabled: 'Auto save is enabled',
        articleOutline: 'Article outline',
        cancel: 'Cancel',
        close: 'Close',
        column: 'Column',
        edit: 'Edit',
        editMode: 'Edit mode',
        editorSettings: 'Editor settings',
        enter: 'Enter immersive writing',
        expand: 'Expand',
        exit: 'Exit immersive writing',
        hideOutline: 'Hide outline',
        history: 'History',
        historyEmpty: 'No revisions',
        historyError: 'Revision error',
        historyLoading: 'Loading revisions',
        historyAll: 'All',
        historyVersions: 'Revision history',
        immersive: 'Immersive writing',
        insert: 'Insert',
        insertTable: 'Insert table',
        line: 'Line',
        manualSave: 'Manual save',
        moreActions: 'More actions',
        markdown: 'Markdown',
        noHeadings: 'No headings',
        outline: 'Article outline',
        outlineDescription: 'Show heading navigation on the left',
        preview: 'Preview',
        previewChangesRecorded: 'Changes recorded',
        previewContentLoaded: 'Content loaded',
        previewEditable: 'Editable',
        previewEditorLabel: 'Visual article editor',
        previewLockReadOnly: 'Lock as read only',
        previewReadOnly: 'Read only',
        previewUnlockEdit: 'Unlock and edit',
        previewMode: 'Preview mode',
        protectedCardEditFormat: 'Edit %s',
        protectedCardFootnotes: 'Footnotes',
        protectedCardMath: 'Math',
        protectedCardMermaid: 'Mermaid',
        protectedCardRaw: 'Raw',
        protectedCardSave: 'Save',
        protectedCardSourceFormat: '%s source',
        protectedCardToc: 'TOC',
        publish: 'Publish article',
        restore: 'Restore revision',
        restoreConfirm: 'Unsaved changes will be lost',
        restoreThisVersion: 'Restore this revision',
        resizeOutline: 'Resize article outline',
        resizeSplit: 'Resize editor and Preview',
        saved: 'Saved',
        settings: 'Settings',
        showOutline: 'Show outline',
        split: 'Split',
        splitMode: 'Split mode',
        splitPreview: 'Split preview',
        splitPreviewDescription: 'Live preview editing area (what you see is what you get)',
        table: 'Table',
        tableColumns: 'Columns',
        tableRows: 'Rows',
        theme: 'Theme',
        themeSettings: 'Theme settings',
        addTags: 'Add tags',
        categories: 'Categories',
        categoriesDescription: 'Choose categories.',
        categoriesSelected: 'Selected: %s',
        closePublish: 'Close publish dialog',
        collapse: 'Collapse',
        continueAddingTags: 'Continue adding...',
        excerpt: 'Excerpt',
        excerptGenerated: 'Auto-generated',
        excerptCharacterCount: '%1$d of %2$d characters',
        excerptPlaceholder: 'Write an excerpt...',
        featuredImage: 'Featured image',
        imageRecommendation: 'Landscape images are recommended',
        imageRequirements: 'Supports JPG, PNG, and WebP, max 5MB',
        noWriteBeforeSubmit: 'Nothing is written before submission.',
        openAfterPublish: 'Open after publishing',
        openAfterPublishDescription: 'Open the article after submission.',
        openAfterUpdate: 'Open after updating',
        password: 'Password',
        passwordPlaceholder: 'Enter access password',
        passwordRequired: 'Enter an access password.',
        preparingPublish: 'Ready to publish',
        private: 'Private',
        privateDescription: 'Only editors can view this article.',
        public: 'Public',
        publishDescription: 'Confirm article details.',
        publishFailed: 'WordPress did not accept the publish request. Check the page state and try again.',
        publishLoadingPreview: 'Loading preview...',
        publishOptions: 'Publish options',
        remove: 'Remove',
        removeTag: 'Remove tag: %s',
        replace: 'Replace',
        selectFeaturedImage: 'Select featured image',
        sticky: 'Stick to the top',
        tags: 'Tags',
        tagsDescription: 'Press Enter or comma.',
        updateArticle: 'Update article',
        updateDescription: 'Confirm article changes.',
        updateExisting: 'Update existing article',
        visibility: 'Visibility',
        title: 'Article title',
        unsaved: 'Unsaved',
        viewModes: 'View modes',
        wechat: 'Copy to WeChat',
        wechatCopied: 'Copied'
      },
      mediaPickerFailure: 'The media library could not open.',
      preview: 'Preview',
      source: 'Markdown',
      toolbar: 'Markdown toolbar'
    },
    toolbar: {
      commands: [
        {
          action: 'wrap',
          group: 'format',
          icon: 'editor-bold',
          id: 'bold',
          label: 'Bold',
          prefix: '**',
          suffix: '**',
          surface: 'main'
        }
      ],
      shortcuts: { bold: { mac: 'Cmd+B', win: 'Ctrl+B' } },
      strings: {
        headingLabelFormat: 'Heading %s',
        headingLevel: 'Heading level',
        headings: 'Headings',
        linkText: 'link text',
        undo: 'Undo'
      }
    },
    wechatExport: {
      enabled: true,
      pngConversionEnabled: false,
      wechatMathAtlasContentVersion: '0123456789abcdef',
      wechatMathAtlasUrl: `${previewEnhancementBootstrapFixture.assetBaseUrl}assets/math/easymde-katex-glyph-atlas.json?contentversion=0123456789abcdef`,
      strings: {
        empty: 'There is no content to copy yet.',
        failed: 'Copy failed',
        failedWithUploads: 'Copy failed after uploading images',
        success: 'Copied',
        unsupported: 'Clipboard unsupported'
      }
    },
    wordpress: {
      customCssUrl: 'https://example.test/wp-json/easymde/v1/custom-css',
      isNewPost: false,
      nonce: 'synthetic-nonce',
      publishCategories: [
        {
          children: [{ children: [], id: '3', label: 'Child' }],
          id: '2',
          label: 'Parent'
        }
      ],
      previewUrl: 'https://example.test/wp-json/easymde/v1/preview',
      revisionsUrl: 'https://example.test/wp-json/easymde/v1/posts/'
    }
  };
}

describe('parseEditorRootBootstrap', () => {
  it.each([false, true])('preserves the explicit excerpt opt-in %s', (enabled) => {
    const value = validBootstrap();
    value.settings.general.autoGenerateSummary = enabled;
    expect(parseEditorRootBootstrap(value).settings.general.autoGenerateSummary).toBe(enabled);
  });

  it.each([undefined, null, 1, 'false'])('rejects a non-boolean excerpt opt-in %j', (autoGenerateSummary) => {
    const value = validBootstrap();
    Object.assign(value.settings.general, { autoGenerateSummary });
    expect(() => parseEditorRootBootstrap(value)).toThrowError(
      expect.objectContaining({ code: 'editor-root-settings-invalid' })
    );
  });

  it.each([0, 1001, 1.5, '55', null, true])('rejects invalid custom summary length %j', (length) => {
    const value = validBootstrap();
    Object.assign(value.settings.general, { summaryMode: 'custom', customSummaryLength: length });
    expect(() => parseEditorRootBootstrap(value)).toThrowError(
      expect.objectContaining({ code: 'editor-root-settings-invalid' })
    );
  });

  it.each([11, 13, 14, 16, 17, 'unsupported'] as const)(
    'accepts the explicit reference label case-fold profile %s',
    (profile) => {
      expect(parseEditorRootBootstrap({ ...validBootstrap(), referenceLabelCaseFoldProfile: profile }).referenceLabelCaseFoldProfile).toBe(profile);
    }
  );

  it.each([undefined, null, 12, 15, 18, '14', true, {}])(
    'rejects invalid reference label case-fold profile %#',
    (profile) => {
      expect(() => parseEditorRootBootstrap({ ...validBootstrap(), referenceLabelCaseFoldProfile: profile })).toThrowError(
        expect.objectContaining({ code: 'editor-root-reference-fold-profile-invalid' })
      );
    }
  );

  it('accepts the five-second auto-save interval', () => {
    const value = validBootstrap();
    value.settings.general.autoSaveInterval = '5';

    expect(
      parseEditorRootBootstrap(value).settings.general.autoSaveInterval
    ).toBe('5');
  });

  it.each([
    'autoFocusEditor',
    'cleanPastedContent',
    'smartListRecognition',
    'defaultCategory',
    'featuredImagePlaceholder'
  ] as const)('rejects the removed General setting %s', (key) => {
    const value = validBootstrap();
    (value.settings.general as Record<string, unknown>)[key] =
      'defaultCategory' === key ? 'none' : true;
    expect(() => parseEditorRootBootstrap(value)).toThrowError(
      expect.objectContaining({ code: 'editor-root-settings-invalid' })
    );
  });

  it('validates the complete single-root bootstrap contract', () => {
    expect(parseEditorRootBootstrap(validBootstrap())).toEqual({
      appearance: validBootstrap().appearance,
      schemaVersion: 3,
      referenceLabelCaseFoldProfile: 14,
      editorBlockIndexWorkerUrl: validBootstrap().editorBlockIndexWorkerUrl,
      document: { editorLabel: 'Markdown source' },
      fonts: validBootstrap().fonts,
      imageUpload: validBootstrap().imageUpload,
      settings: validBootstrap().settings,
      contextMenuStrings: validBootstrap().strings.contextMenu,
      immersiveStrings: validBootstrap().strings.immersive,
      layout: {
        direction: 'ltr',
        status: {
          lastEdited: 'Last edited by Editor on July 27, 2026 at 10:00',
          wordCount: 'Character count: %s'
        }
      },
      localDrafts: validBootstrap().localDrafts,
      labels: {
        mediaPickerFailure: 'The media library could not open.',
        preview: 'Preview',
        source: 'Markdown',
        toolbar: 'Markdown toolbar'
      },
      preview: {
        features: { highlight: true, mermaid: false },
        html: '<p>Sanitized preview</p>',
        messages: { empty: 'Empty', error: 'Failed', loading: 'Loading' },
        postId: 7,
        signature: 'stored-signature'
      },
      previewEnhancement: previewEnhancementBootstrapFixture,
      mediaPicker: validBootstrap().mediaPicker,
      toolbar: expect.objectContaining({
        headingLabelFormat: 'Heading %s',
        headingLevelLabel: 'Heading level',
        headingsLabel: 'Headings',
        linkText: 'link text',
        undoLabel: 'Undo'
      }),
      wechatExport: validBootstrap().wechatExport,
      wordpress: validBootstrap().wordpress
    });
  });

  it.each(['copyGeneratedImage', 'copyLinkAddress'] as const)(
    'rejects a missing context-menu label: %s',
    (key) => {
      const value = validBootstrap();
      const contextMenu = { ...value.strings.contextMenu } as Record<string, unknown>;
      delete contextMenu[key];
      value.strings = { ...value.strings, contextMenu } as typeof value.strings;

      expect(() => parseEditorRootBootstrap(value)).toThrowError(
        expect.objectContaining({ code: 'editor-root-context-menu-label-invalid' })
      );
    }
  );

  it('rejects a non-string generated-content label', () => {
    const value = validBootstrap();
    value.strings.contextMenu.copyGeneratedMathMl = 7 as unknown as string;

    expect(() => parseEditorRootBootstrap(value)).toThrowError(
      expect.objectContaining({ code: 'editor-root-context-menu-label-invalid' })
    );
  });

  it('accepts a version query on the manifest-backed worker URL', () => {
    const value = validBootstrap();
    value.editorBlockIndexWorkerUrl = `${value.editorBlockIndexWorkerUrl}?ver=abcdef0123456789`;

    expect(parseEditorRootBootstrap(value).editorBlockIndexWorkerUrl).toBe(
      value.editorBlockIndexWorkerUrl
    );
  });

  it('accepts the production localhost manifest URL', () => {
    const value = validBootstrap();
    value.previewEnhancement = JSON.parse(
      JSON.stringify(value.previewEnhancement).replaceAll(
        'https://example.test',
        'http://localhost:8094'
      )
    ) as typeof value.previewEnhancement;
    value.wechatExport = JSON.parse(
      JSON.stringify(value.wechatExport).replaceAll(
        'https://example.test',
        'http://localhost:8094'
      )
    ) as typeof value.wechatExport;
    value.editorBlockIndexWorkerUrl =
      'http://localhost:8094/wp-content/plugins/easymde/assets/build/editor-block-index-worker/assets/editor-block-index-worker-DKcdIWB6.js?ver=d01150a8fcd15fec';

    expect(parseEditorRootBootstrap(value).editorBlockIndexWorkerUrl).toBe(
      value.editorBlockIndexWorkerUrl
    );
  });

  it.each([
    [null, 'editor-root-bootstrap-invalid'],
    [
      { ...validBootstrap(), schemaVersion: 1 },
      'editor-root-schema-unsupported'
    ],
    [{ ...validBootstrap(), document: null }, 'editor-root-document-invalid'],
    [
      {
        ...validBootstrap(),
        editorBlockIndexWorkerUrl: 'https://other.example/worker.js'
      },
      'editor-root-block-index-worker-invalid'
    ],
    [
      {
        ...validBootstrap(),
        editorBlockIndexWorkerUrl:
          'https://example.test/wp-content/plugins/other/assets/build/editor-block-index-worker/assets/editor-block-index-worker-test.js'
      },
      'editor-root-block-index-worker-invalid'
    ],
    [
      {
        ...validBootstrap(),
        editorBlockIndexWorkerUrl:
          'https://example.test/wp-content/plugins/easymdeX/assets/build/editor-block-index-worker/assets/editor-block-index-worker-test.js'
      },
      'editor-root-block-index-worker-invalid'
    ],
    [
      {
        ...validBootstrap(),
        editorBlockIndexWorkerUrl:
          'https://example.test/wp-content/plugins/easymde/assets/build/editor-block-index-worker%2Fassets/editor-block-index-worker-test.js'
      },
      'editor-root-block-index-worker-invalid'
    ],
    [
      {
        ...validBootstrap(),
        editorBlockIndexWorkerUrl:
          'https://example.test/wp-content/plugins/easymde/assets/build/editor-block-index-worker%5Cassets/editor-block-index-worker-test.js'
      },
      'editor-root-block-index-worker-invalid'
    ],
    [
      { ...validBootstrap(), appearance: null },
      'editor-root-appearance-invalid'
    ],
    [
      {
        ...validBootstrap(),
        appearance: {
          ...validBootstrap().appearance,
          articleThemes: [
            {
              fontDefaults: {
                appleFont: 'missing',
                customFont: 'none',
                serifFont: 'off',
                windowsFont: 'system'
              },
              id: 'default',
              label: 'Default',
              defaultCodeTheme: 'atom-one-dark',
              markupProfile: 'common-v1'
            }
          ]
        }
      },
      'editor-root-appearance-invalid'
    ],
    [{ ...validBootstrap(), fonts: null }, 'editor-root-fonts-invalid'],
    [
      { ...validBootstrap(), imageUpload: null },
      'editor-root-image-upload-invalid'
    ],
    [{ ...validBootstrap(), layout: null }, 'editor-root-layout-invalid'],
    [
      { ...validBootstrap(), localDrafts: null },
      'editor-root-local-drafts-invalid'
    ],
    [
      { ...validBootstrap(), mediaPicker: null },
      'editor-root-media-picker-invalid'
    ],
    [
      { ...validBootstrap(), previewEnhancement: null },
      'editor-root-preview-enhancement-invalid'
    ],
    [{ ...validBootstrap(), toolbar: null }, 'editor-root-toolbar-invalid'],
    [
      { ...validBootstrap(), wechatExport: null },
      'editor-root-wechat-export-invalid'
    ],
    [
      {
        ...validBootstrap(),
        wechatExport: {
          ...validBootstrap().wechatExport,
          wechatMathAtlasUrl:
            `${previewEnhancementBootstrapFixture.assetBaseUrl}assets/math/easymde-katex-glyph-atlas.json?contentversion=0123456789abcdee`
        }
      },
      'editor-root-wechat-export-invalid'
    ],
    [
      {
        ...validBootstrap(),
        strings: { ...validBootstrap().strings, source: '' }
      },
      'editor-root-label-invalid'
    ],
    [
      {
        ...validBootstrap(),
        preview: { ...validBootstrap().preview, postId: -1 }
      },
      'editor-root-preview-invalid'
    ],
    [
      {
        ...validBootstrap(),
        preview: { ...validBootstrap().preview, features: { mermaid: 'yes' } }
      },
      'editor-root-preview-invalid'
    ],
    [
      {
        ...validBootstrap(),
        preview: { ...validBootstrap().preview, html: null }
      },
      'editor-root-preview-invalid'
    ],
    [
      {
        ...validBootstrap(),
        settings: {
          ...validBootstrap().settings,
          general: {
            ...validBootstrap().settings.general,
            autoSaveInterval: 'invalid'
          }
        }
      },
      'editor-root-settings-invalid'
    ],
    [
      {
        ...validBootstrap(),
        settings: {
          ...validBootstrap().settings,
          general: {
            ...validBootstrap().settings.general,
            showPublishedCodeCopyButton: 'yes'
          }
        }
      },
      'editor-root-settings-invalid'
    ],
    [
      {
        ...validBootstrap(),
        settings: {
          ...validBootstrap().settings,
          general: {
            ...validBootstrap().settings.general,
            applyEditorThemeToFrontend: 'yes'
          }
        }
      },
      'editor-root-settings-invalid'
    ],
    [
      {
        ...validBootstrap(),
        settings: {
          ...validBootstrap().settings,
          markdown: { wordWrap: 'yes' }
        }
      },
      'editor-root-settings-invalid'
    ],
    [
      {
        ...validBootstrap(),
        wordpress: { ...validBootstrap().wordpress, isNewPost: 'yes' }
      },
      'editor-root-wordpress-invalid'
    ]
  ])('rejects an invalid external contract with stable code', (value, code) => {
    expect(() => parseEditorRootBootstrap(value)).toThrowError(
      expect.objectContaining({ code })
    );
  });

  it.each(['__proto__', 'prototype', 'constructor'])(
    'rejects the prototype-reserved preview feature key %s',
    (key) => {
      const features = JSON.parse(`{"${key}":true}`) as Record<string, boolean>;
      const bootstrap = validBootstrap();

      expect(() =>
        parseEditorRootBootstrap({
          ...bootstrap,
          preview: { ...bootstrap.preview, features }
        })
      ).toThrowError(
        expect.objectContaining({ code: 'editor-root-preview-invalid' })
      );
    }
  );
});
