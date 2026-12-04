import { describe, expect, it } from 'vitest';

import {
  customCssDialogStrings,
  customCssManagementStrings,
  customCssVariables
} from '../../test/fixtures/appearance-bootstrap';
import {
  type AppearanceBootstrapError,
  parseAppearanceBootstrap,
  parseAppearanceSnapshot
} from './appearance-bootstrap';

const bootstrap = {
  articleThemes: [
    {
      cssUrl: 'https://example.test/wp-content/plugins/easymde/assets/themes/article/default.css',
      fontDefaults: {
        appleFont: 'system', customFont: 'none', serifFont: 'off', windowsFont: 'system'
      },
      id: 'default',
      label: 'Default',
      defaultCodeTheme: 'atom-one-dark',
      markupProfile: 'common-v1',
      swatch: '#1d2327'
    },
    {
      id: 'newsprint',
      label: 'Newsprint',
      defaultCodeTheme: 'fullstack-blue',
      markupProfile: 'common-v1',
      swatch: '#3c70c6'
    }
  ],
  canManageCustomCss: true,
  codeThemeExplicit: false,
  customMarkupProfile: 'common-v1',
  codeThemes: [
    { id: 'atom-one-dark', label: 'Atom One Dark' },
    { id: 'github', label: 'GitHub' },
    { id: 'fullstack-blue', label: 'Fullstack Blue' }
  ],
  customCss: [
    {
      id: 'writer-css',
      articleThemeName: 'Writer Article',
      codeThemeName: 'Writer Code',
      css: '.note { color: navy; }',
      scopedCss: '.easymde-rendered-content .note { color: navy; }'
    }
  ],
  customCssVariables,
  state: {
    markdownTheme: 'default',
    codeTheme: 'atom-one-dark',
    customCssId: ''
  },
  strings: {
    appearance: 'Appearance',
    articleTheme: 'Article theme',
    codeTheme: 'Code theme',
    customCss: 'Custom CSS',
    customCssTheme: 'Custom CSS theme',
    ...customCssManagementStrings,
    customCssDialog: customCssDialogStrings,
    cssName: 'CSS name',
    saveCss: 'Save CSS',
    cssSaved: 'CSS saved.',
    cssSaveFailed: 'CSS save failed.',
    themeApplyFailed: 'Theme could not be applied. The saved theme is still available.',
    cssNameDuplicate: 'A theme with this name already exists.',
    namedCustomCss: 'Named custom CSS'
  }
};

describe('parseAppearanceBootstrap', () => {
  it('preserves registries, custom CSS library, selected state, and translated strings', () => {
    expect(parseAppearanceBootstrap(bootstrap)).toEqual(bootstrap);
  });

  it('preserves stored Custom CSS theme names beyond the current save limit', () => {
    const articleThemeName = 'Legacy article '.repeat(3);
    const codeThemeName = String.fromCodePoint(0x1f3a8).repeat(31);

    expect(parseAppearanceBootstrap({
      ...bootstrap,
      customCss: [{
        ...bootstrap.customCss[0],
        articleThemeName,
        codeThemeName
      }]
    }).customCss[0]).toMatchObject({
      articleThemeName,
      codeThemeName
    });
  });

  it('rejects an invalid article markup profile at the bootstrap boundary', () => {
    expect(() => parseAppearanceBootstrap({
      ...bootstrap,
      articleThemes: [{
        ...bootstrap.articleThemes[0],
        markupProfile: 'not valid'
      }]
    })).toThrowError('invalid-article-theme-markup-profile');
  });

  it('rejects the removed single-name Custom CSS contract', () => {
    const item = bootstrap.customCss[0];
    if (!item) {
      throw new Error('custom-css-fixture-unavailable');
    }

    expect(() => parseAppearanceBootstrap({
      ...bootstrap,
      customCss: [{ id: item.id, name: 'Combined Name', css: item.css, scopedCss: item.scopedCss }]
    })).toThrowError(
      expect.objectContaining<Partial<AppearanceBootstrapError>>({
        code: 'invalid-custom-css-article-theme-name'
      })
    );
  });

  it.each([
    {
      name: 'invalid custom CSS capability',
      value: {
        ...bootstrap,
        canManageCustomCss: 'true'
      },
      code: 'invalid-custom-css-capability'
    },
    {
      name: 'invalid explicit code-theme marker',
      value: {
        ...bootstrap,
        codeThemeExplicit: 'false'
      },
      code: 'invalid-code-theme-explicit-state'
    },
    {
      name: 'duplicate article theme IDs',
      value: {
        ...bootstrap,
        articleThemes: [...bootstrap.articleThemes, bootstrap.articleThemes[0]]
      },
      code: 'duplicate-appearance-option-id'
    },
    {
      name: 'invalid custom CSS IDs',
      value: {
        ...bootstrap,
        customCss: [{ ...bootstrap.customCss[0], id: 'Not Valid' }]
      },
      code: 'invalid-custom-css-id'
    },
    {
      name: 'oversized custom CSS',
      value: {
        ...bootstrap,
        customCss: [{ ...bootstrap.customCss[0], css: 'a'.repeat(30_001) }]
      },
      code: 'invalid-custom-css-code'
    },
    {
      name: 'unknown associated code theme',
      value: {
        ...bootstrap,
        articleThemes: [{ ...bootstrap.articleThemes[0], defaultCodeTheme: 'missing' }]
      },
      code: 'invalid-associated-code-theme'
    },
    {
      name: 'invalid article theme swatch',
      value: {
        ...bootstrap,
        articleThemes: [{ ...bootstrap.articleThemes[0], swatch: 'not-a-color' }]
      },
      code: 'invalid-article-theme-swatch'
    },
    {
      name: 'unknown code theme selection',
      value: {
        ...bootstrap,
        state: { ...bootstrap.state, codeTheme: 'missing' }
      },
      code: 'invalid-code-theme-selection'
    },
    {
      name: 'missing translated string',
      value: {
        ...bootstrap,
        strings: { ...bootstrap.strings, customCssTheme: '' }
      },
      code: 'invalid-appearance-string'
    },
    {
      name: 'missing Custom CSS variables',
      value: {
        ...bootstrap,
        customCssVariables: bootstrap.customCssVariables.slice(1)
      },
      code: 'invalid-custom-css-variables'
    }
  ])('rejects $name', ({ value, code }) => {
    expect(() => parseAppearanceBootstrap(value)).toThrowError(
      expect.objectContaining<Partial<AppearanceBootstrapError>>({ code })
    );
  });
});

describe('parseAppearanceSnapshot', () => {
  it('accepts a selected custom CSS item from a refreshed library', () => {
    const parsed = parseAppearanceBootstrap(bootstrap);

    expect(parseAppearanceSnapshot({
      customCss: bootstrap.customCss,
      state: {
        markdownTheme: 'custom',
        codeTheme: 'github',
        customCssId: 'writer-css'
      }
    }, parsed)).toEqual({
      customCss: bootstrap.customCss,
      state: {
        markdownTheme: 'custom',
        codeTheme: 'github',
        customCssId: 'writer-css'
      }
    });
  });

  it('preserves a stored custom CSS snapshot selection absent from the current user library', () => {
    const parsed = parseAppearanceBootstrap(bootstrap);

    expect(parseAppearanceSnapshot({
      customCss: [],
      state: {
        markdownTheme: 'custom',
        codeTheme: 'atom-one-dark',
        customCssId: 'missing'
      }
    }, parsed)).toEqual({
      customCss: [],
      state: {
        markdownTheme: 'custom',
        codeTheme: 'atom-one-dark',
        customCssId: 'missing'
      }
    });
  });
});
