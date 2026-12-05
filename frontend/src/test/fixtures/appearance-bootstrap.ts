import type {
  CustomCssDialogStrings,
  CustomCssVariable
} from '../../contracts/bootstrap/appearance-bootstrap';
import {
  CUSTOM_CSS_VARIABLE_IDS
} from '../../contracts/bootstrap/appearance-bootstrap';

export const customCssDialogStrings = {
  addCustomRulesComment: 'Add custom rules below',
  alertsCategory: 'Alerts',
  applyCustomTheme: 'Apply theme',
  articleCss: 'Article CSS',
  articleCssHelp: 'Article CSS help',
  articleNamePlaceholder: 'Article theme name',
  articleThemeName: 'Article theme name',
  backToThemeVariables: 'Back to theme variables',
  backToVariables: 'Back to variables',
  blocksCategory: 'Blocks',
  cancel: 'Cancel',
  close: 'Close',
  codeCategory: 'Code',
  codeCss: 'Code CSS',
  codeCssHelp: 'Code CSS help',
  codeNamePlaceholder: 'Code theme name',
  codeThemeName: 'Code theme name',
  colorPickerLabel: '%s color picker',
  closeTitle: 'Close',
  createTitle: 'Create custom CSS theme',
  currentThemeVariablesComment: 'Current theme variables',
  customCssCode: 'Custom CSS code',
  customCssCodeHelp: 'Add detailed CSS rules',
  customCssCodeHint: 'Appends custom override rules after theme variables',
  customCssCodeTitle: 'Custom CSS code',
  defaultArticleName: 'EasyMDE Blue',
  defaultCodeName: 'EasyMDE Blue Code',
  description: 'Create a custom theme.',
  duplicateCodeSuffix: 'Copy',
  duplicateSuffix: 'Copy',
  duplicateTitle: 'Duplicate custom CSS theme',
  editTitle: 'Edit custom CSS theme',
  editorModeGroupLabel: 'Customization mode',
  enableVariableLayer: 'Enable visual variable layer',
  expandCode: 'Expand code editor',
  foundationCategory: 'Foundation',
  invalidColor: 'Invalid color',
  legacyRawCssNotice: 'Direct CSS rules without theme variables.',
  livePreview: 'Live',
  missingName: 'Missing name',
  modifiedPendingSave: 'Modified, pending save',
  presetBlue: 'EasyMDE Blue',
  presetDarkSlate: 'Dark Slate',
  presetEmeraldInk: 'Emerald Ink',
  presetWarmPaper: 'Warm Paper',
  previewBlockquote: 'Blockquote preview',
  previewBlockedError: 'CSS contains a blocked rule or function (such as @import or url()).',
  previewBodyText: 'Body text preview.',
  previewBoldText: 'bold text',
  previewCodeComment: 'Theme preview',
  previewCompletedTask: 'Completed task',
  previewDanger: 'Danger',
  previewDeletedText: 'deleted text',
  previewDetails: 'Additional details',
  previewDetailsContent: 'Supporting content.',
  previewDefinitionDescription: 'Definition description',
  previewDefinitionTerm: 'Definition list',
  previewFootnote: '[1] Footnote and supporting text color sample.',
  previewHeadingOne: 'Heading 1',
  previewHeadingTwo: 'Heading 2',
  previewHelp: 'Preview help',
  previewInvalid: 'Fix invalid CSS to update the live preview.',
  previewInvalidBadge: 'CSS syntax or policy error',
  previewTooLargeError: 'CSS exceeds the 30,000-byte size limit.',
  previewUnavailable: 'Live preview is temporarily unavailable.',
  previewHighlight: 'highlight',
  previewInformation: 'Information',
  previewInlineConjunction: 'and ',
  previewInlineCode: 'inline code',
  previewInlineSeparator: ',',
  previewItalicText: 'italic text',
  previewLink: 'Link preview',
  previewNoteLabel: 'Localized note label',
  previewTipLabel: 'Localized tip label',
  previewWarningLabel: 'Localized warning label',
  previewCautionLabel: 'Localized caution label',
  previewOrderedItem: 'Ordered list item',
  previewParagraph: 'Theme preview with',
  previewSecondStep: 'Second step',
  previewSuccess: 'Success',
  previewSupplementalHeading: 'Tertiary heading and supporting content',
  previewSupplementalText: 'Images, math, and footnotes use body styles. Example footnote',
  previewTableContent: 'Content',
  previewTableHeader: 'Header',
  previewTitle: 'Preview',
  previewUnorderedItem: 'Unordered list item',
  previewWarning: 'Warning',
  previewSentenceEnd: '.',
  readyStatus: 'Ready',
  reset: 'Reset',
  resetAll: 'Reset all',
  resetChanges: 'Reset changes',
  restoreDefaults: 'Restore defaults',
  saveChanges: 'Save changes',
  saveAsNew: 'Save as new',
  saveTarget: 'CSS target',
  shrinkCode: 'Shrink code editor',
  starterPresetLabel: 'Starter preset',
  themeVariables: 'Theme variables',
  themeVariableCategories: 'Theme variable categories',
  themeVariablePanelLabel: '%s theme variables',
  unsavedChanges: 'Changes have not been applied'
} satisfies CustomCssDialogStrings;

export const customCssManagementStrings = {
  activeBadge: 'Active',
  builtInThemes: 'Built-in themes',
  cancelDeleteAction: 'Cancel',
  confirmDeleteAction: 'Delete',
  confirmDeleteQuestion: 'Delete this theme?',
  createCustomTheme: 'Create custom theme',
  customThemesSection: 'Custom themes',
  customThemeNotFound: 'This custom theme no longer exists. Save it as a new theme instead.',
  deleteTheme: 'Delete theme',
  deleteThemeFailed: 'Theme could not be deleted.',
  duplicateTheme: 'Duplicate theme',
  editCurrentTheme: 'Edit current theme',
  editTheme: 'Edit theme',
  myCustomThemes: 'My custom themes',
  saveAsMyTheme: 'Save as my theme',
  snapshotReadOnlyBadge: 'Read-only snapshot',
  themeDeleted: 'Custom theme deleted.'
} as const;

const blockVariableIds = new Set([
  'emphasisBackground',
  'selectionBackground',
  'quoteColor',
  'quoteBackground',
  'tableHeaderBackground',
  'tableStripeBackground'
]);
const codeVariableIds = new Set([
  'inlineCodeColor',
  'inlineCodeBackground',
  'codeBlockTextColor',
  'codeBlockBackground',
  'codeKeywordColor',
  'codeStringColor',
  'codeCommentColor'
]);
const alertVariableIds = new Set([
  'infoColor',
  'infoBackground',
  'successColor',
  'successBackground',
  'warningColor',
  'warningBackground',
  'dangerColor',
  'dangerBackground'
]);

export const customCssVariables: ReadonlyArray<CustomCssVariable> =
  CUSTOM_CSS_VARIABLE_IDS.map((id) => ({
    category: blockVariableIds.has(id)
      ? 'blocks'
      : codeVariableIds.has(id)
        ? 'code'
        : alertVariableIds.has(id)
          ? 'alerts'
          : 'foundation',
    description: `${id} description`,
    id,
    label: 'primaryColor' === id
      ? 'Primary color'
      : 'quoteColor' === id
        ? 'Quote accent'
        : 'codeBlockBackground' === id
          ? 'Code block background'
          : 'infoColor' === id
            ? 'Information accent'
            : id
  }));
