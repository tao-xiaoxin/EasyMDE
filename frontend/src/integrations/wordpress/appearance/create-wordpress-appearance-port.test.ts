import { describe, expect, it, vi } from 'vitest';

import type { AppearanceBootstrap } from '../../../contracts/bootstrap/appearance-bootstrap';
import {
  customCssDialogStrings,
  customCssManagementStrings,
  customCssVariables
} from '../../../test/fixtures/appearance-bootstrap';
import { createWordPressAppearancePort } from './create-wordpress-appearance-port';

const assetBaseUrl = 'https://example.test/wp-content/plugins/easymde/';

function attachStylesheet(link: HTMLLinkElement | null | undefined): void {
  if (!link) return;
  const style = document.createElement('style');
  style.textContent = '.easymde-rendered-content { color: black; }';
  document.head.append(style);
  Object.defineProperty(link, 'sheet', {
    configurable: true,
    value: style.sheet
  });
}

function fixture() {
  document.head.innerHTML = `<link id="easymde-article-theme-css" rel="stylesheet" href="${assetBaseUrl}assets/themes/article/default.css">`;
  attachStylesheet(document.querySelector<HTMLLinkElement>('#easymde-article-theme-css'));
  const field = () => document.createElement('input');
  const bootstrap: AppearanceBootstrap = {
    articleThemes: [{
      cssUrl: `${assetBaseUrl}assets/themes/article/default.css`,
      id: 'default',
      label: 'Default',
      defaultCodeTheme: 'atom-one-dark',
      markupProfile: 'common-v1'
    }, {
      cssUrl: `${assetBaseUrl}assets/themes/article/newsprint.css`,
      id: 'newsprint',
      label: 'Newsprint',
      defaultCodeTheme: 'atom-one-dark',
      markupProfile: 'common-v1'
    }],
    canManageCustomCss: true,
    codeThemeExplicit: false,
    customMarkupProfile: 'common-v1',
    codeThemes: [{ id: 'atom-one-dark', label: 'Atom One Dark' }],
    customCss: [{
      articleThemeName: 'Writer Article',
      codeThemeName: 'Writer Code',
      css: '.note { color: navy; }',
      id: 'writer-css',
      scopedCss: '.easymde-rendered-content .note { color: navy; }'
    }],
    customCssVariables,
    state: { codeTheme: 'atom-one-dark', customCssId: '', markdownTheme: 'default' },
    strings: {
      appearance: 'Appearance', articleTheme: 'Article theme', codeTheme: 'Code theme',
      cssName: 'CSS name', cssNameDuplicate: 'This theme name is already in use. Choose another name and try again.',
      cssSaveFailed: 'CSS save failed', cssSaved: 'CSS saved',
      themeApplyFailed: 'Theme could not be applied. The saved theme is still available.',
      customCss: 'Custom CSS', customCssTheme: 'Custom CSS theme',
      ...customCssManagementStrings,
      customCssDialog: customCssDialogStrings,
      namedCustomCss: 'Named CSS', saveCss: 'Save CSS'
    }
  };
  return {
    apiFetch: vi.fn(),
    assetBaseUrl,
    bootstrap,
    customCssUrl: 'https://example.test/wp-json/easymde/v1/custom-css',
    document,
    fields: {
      codeTheme: field(),
      codeThemeExplicit: field(),
      customCssId: field(),
      markdownTheme: field()
    },
    nonce: 'synthetic-nonce',
    siteUrl: 'https://example.test/wp-admin/post.php'
  };
}

function fixtureWithInitialCustomCss() {
  const options = fixture();
  const customCss = options.bootstrap.customCss[0];
  if (!customCss) throw new Error('test-custom-css-missing');
  const customStyle = document.createElement('style');
  customStyle.id = 'easymde-custom-css-preview';
  customStyle.textContent = customCss.scopedCss;
  document.head.append(customStyle);
  options.bootstrap = {
    ...options.bootstrap,
    state: {
      codeTheme: 'atom-one-dark',
      customCssId: customCss.id,
      markdownTheme: 'custom'
    }
  };
  return options;
}

function editorAliasCount(style: HTMLStyleElement): number {
  const sheet = style.sheet;
  if (!sheet) throw new Error('test-custom-style-sheet-missing');
  return Array.from(sheet.cssRules).filter(({ cssText }) =>
    cssText.includes('#easymde-editor-root')
  ).length;
}

describe('createWordPressAppearancePort', () => {
  it('cancels a pending article stylesheet without committing hidden fields', async () => {
    const options = fixture();
    const port = createWordPressAppearancePort(options);
    const pending = port.applyState(
      { codeTheme: 'github', customCssId: '', markdownTheme: 'newsprint' },
      true
    );

    port.cancelPendingApply();

    await expect(pending).resolves.toBe(false);
    expect(options.fields.markdownTheme.value).toBe('default');
    expect(options.fields.codeTheme.value).toBe('atom-one-dark');
    expect(document.querySelector(
      'link[href*="newsprint"]:not(#easymde-article-theme-css)'
    )).toBeNull();
  });

  it('applies the saved appearance before the first user interaction', () => {
    const options = fixture();
    options.bootstrap = {
      ...options.bootstrap,
      codeThemeExplicit: true,
      state: {
        codeTheme: 'atom-one-dark',
        customCssId: 'writer-css',
        markdownTheme: 'custom'
      }
    };

    createWordPressAppearancePort(options);

    expect(options.fields.markdownTheme.value).toBe('custom');
    expect(options.fields.codeTheme.value).toBe('atom-one-dark');
    expect(options.fields.codeThemeExplicit.value).toBe('1');
    expect(options.fields.customCssId.value).toBe('writer-css');
    expect(document.querySelector<HTMLStyleElement>('#easymde-custom-css-preview')?.textContent)
      .toBe('.easymde-rendered-content .note { color: navy; }');
  });

  it('fails fast when Bootstrap references unavailable Custom CSS', () => {
    const options = fixture();
    options.bootstrap = {
      ...options.bootstrap,
      customCss: [],
      state: {
        codeTheme: 'atom-one-dark',
        customCssId: 'missing-css',
        markdownTheme: 'custom'
      }
    };

    expect(() => createWordPressAppearancePort(options))
      .toThrowError('appearance-custom-css-unavailable');
  });

  it('updates only delegated fields and local preview assets', () => {
    const options = fixture();
    const port = createWordPressAppearancePort(options);

    port.applyState(
      { codeTheme: 'atom-one-dark', customCssId: 'writer-css', markdownTheme: 'custom' },
      true
    );

    expect(options.fields.markdownTheme.value).toBe('custom');
    expect(options.fields.codeTheme.value).toBe('atom-one-dark');
    expect(options.fields.codeThemeExplicit.value).toBe('1');
    expect(options.fields.customCssId.value).toBe('writer-css');
    expect(document.querySelector<HTMLLinkElement>('#easymde-article-theme-css')?.href)
      .toBe(`${assetBaseUrl}assets/themes/article/default.css`);
    expect(document.querySelector<HTMLStyleElement>('#easymde-custom-css-preview')?.textContent)
      .toBe('.easymde-rendered-content .note { color: navy; }');
  });

  it('reuses a valid scoped custom style for code-only changes', async () => {
    const options = fixtureWithInitialCustomCss();
    const port = createWordPressAppearancePort(options);
    const customStyle = document.querySelector<HTMLStyleElement>(
      '#easymde-custom-css-preview'
    );
    const customSheet = customStyle?.sheet;
    if (!customStyle || !customSheet) throw new Error('test-custom-style-missing');
    const originalText = customStyle.textContent;
    const originalAliasCount = editorAliasCount(customStyle);
    if (0 === originalAliasCount) throw new Error('test-custom-style-alias-missing');

    await expect(port.applyState({
      codeTheme: 'atom-one-dark',
      customCssId: 'writer-css',
      markdownTheme: 'custom'
    }, true)).resolves.toBe(true);

    expect(document.querySelector('#easymde-custom-css-preview')).toBe(customStyle);
    expect(customStyle.textContent).toBe(originalText);
    expect(customStyle.sheet).toBe(customSheet);
    expect(editorAliasCount(customStyle)).toBe(originalAliasCount);
    expect(options.fields.codeThemeExplicit.value).toBe('1');
    port.dispose();
  });

  it('commits a changed article theme only after its stylesheet loads', async () => {
    const options = fixture();
    const port = createWordPressAppearancePort(options);
    const activeLink = document.querySelector<HTMLLinkElement>(
      '#easymde-article-theme-css'
    );
    if (!activeLink) throw new Error('test-active-article-link-missing');
    const activeParent = activeLink.parentElement;
    const applied = port.applyState(
      { codeTheme: 'atom-one-dark', customCssId: '', markdownTheme: 'newsprint' },
      false
    );
    const candidate = Array.from(document.head.querySelectorAll('link'))
      .find((link) => link.id !== 'easymde-article-theme-css');

    expect(candidate?.href).toBe(`${assetBaseUrl}assets/themes/article/newsprint.css`);
    expect(options.fields.markdownTheme.value).toBe('default');

    attachStylesheet(candidate);
    attachStylesheet(candidate);
    candidate?.dispatchEvent(new Event('load'));

    await expect(applied).resolves.toBe(true);
    expect(options.fields.markdownTheme.value).toBe('newsprint');
    expect(document.querySelector<HTMLLinkElement>('#easymde-article-theme-css'))
      .toBe(candidate);
    expect(activeLink.isConnected).toBe(false);
    expect(candidate?.parentElement).toBe(activeParent);
    expect(candidate?.href)
      .toBe(`${assetBaseUrl}assets/themes/article/newsprint.css`);
  });

  it('rejects a commit failure even when candidate lease cleanup fails', async () => {
    const options = fixture();
    const port = createWordPressAppearancePort(options);
    const activeLink = document.querySelector<HTMLLinkElement>(
      '#easymde-article-theme-css'
    );
    const activeSheet = activeLink?.sheet;
    const customStyle = document.querySelector<HTMLStyleElement>(
      '#easymde-custom-css-preview'
    );
    if (!activeLink || !activeSheet || !customStyle) {
      throw new Error('test-active-article-link-missing');
    }
    const originalCustomText = customStyle.textContent;
    const removeArticleLink = vi.spyOn(activeLink, 'remove').mockImplementation(() => {
      throw new Error('appearance-article-theme-dom-handoff-failed');
    });
    const candidateStyle = document.createElement('style');
    candidateStyle.textContent = '.easymde-rendered-content { color: green; }';
    document.head.append(candidateStyle);
    const candidateSheet = candidateStyle.sheet;
    if (!candidateSheet) throw new Error('test-candidate-style-missing');
    const candidateDispose = vi.fn(() => {
      throw new Error('appearance-candidate-dispose-failed');
    });
    Object.defineProperty(candidateSheet, 'deleteRule', {
      configurable: true,
      value: candidateDispose
    });

    try {
      const applied = port.applyState(
        { codeTheme: 'atom-one-dark', customCssId: '', markdownTheme: 'newsprint' },
        false
      );
      const candidate = Array.from(document.head.querySelectorAll('link'))
        .find((link) => link !== activeLink);
      if (!candidate) throw new Error('test-article-candidate-missing');
      Object.defineProperty(candidate, 'sheet', {
        configurable: true,
        value: candidateSheet
      });
      candidate.dispatchEvent(new Event('load'));

      const error = await applied.catch((value: unknown) => value);
      expect(error).toBeInstanceOf(Error);
      expect((error as Error).message)
        .toBe('appearance-article-theme-dom-handoff-failed');
      expect((error as Error & { cause?: Error }).cause?.message)
        .toBe('editor-stylesheet-rollback-failed');
      expect(candidateDispose).toHaveBeenCalledOnce();
      expect(candidate.isConnected).toBe(false);
      expect(document.querySelector('#easymde-article-theme-css')).toBe(activeLink);
      expect(customStyle.isConnected).toBe(true);
      expect(customStyle.textContent).toBe(originalCustomText);
      expect(options.fields.codeTheme.value).toBe('atom-one-dark');
      expect(options.fields.codeThemeExplicit.value).toBe('0');
      expect(options.fields.customCssId.value).toBe('');
      expect(options.fields.markdownTheme.value).toBe('default');
    } finally {
      removeArticleLink.mockRestore();
      try {
        port.dispose();
      } catch {
        // The injected lease intentionally fails on disposal.
      }
    }
  });

  it('preserves a scoped custom style when article preparation fails', async () => {
    const options = fixtureWithInitialCustomCss();
    const port = createWordPressAppearancePort(options);
    const customStyle = document.querySelector<HTMLStyleElement>(
      '#easymde-custom-css-preview'
    );
    const customSheet = customStyle?.sheet;
    if (!customStyle || !customSheet) throw new Error('test-custom-style-missing');
    const originalText = customStyle.textContent;
    const originalAliasCount = editorAliasCount(customStyle);
    if (0 === originalAliasCount) throw new Error('test-custom-style-alias-missing');

    const applied = port.applyState(
      { codeTheme: 'atom-one-dark', customCssId: '', markdownTheme: 'newsprint' },
      false
    );
    const candidate = Array.from(document.head.querySelectorAll('link'))
      .find((link) => 'easymde-article-theme-css' !== link.id);
    if (!candidate) throw new Error('test-article-candidate-missing');
    Object.defineProperty(candidate, 'sheet', {
      configurable: true,
      value: {
        get cssRules(): CSSRuleList {
          throw new Error('synthetic-article-sheet-read-failed');
        }
      }
    });
    candidate.dispatchEvent(new Event('load'));

    await expect(applied).rejects.toThrowError('editor-stylesheet-read-failed');
    expect(customStyle).toBe(document.querySelector('#easymde-custom-css-preview'));
    expect(customStyle.isConnected).toBe(true);
    expect(customStyle.textContent).toBe(originalText);
    expect(customStyle.sheet).toBe(customSheet);
    expect(editorAliasCount(customStyle)).toBe(originalAliasCount);
    expect(candidate.isConnected).toBe(false);
    port.dispose();
  });

  it('keeps the old canonical link when its lease disposal fails', async () => {
    const options = fixtureWithInitialCustomCss();
    const port = createWordPressAppearancePort(options);
    const activeLink = document.querySelector<HTMLLinkElement>(
      '#easymde-article-theme-css'
    );
    const activeSheet = activeLink?.sheet;
    if (!activeLink || !activeSheet) throw new Error('test-active-article-link-missing');
    const originalMedia = activeLink.media;
    const customStyle = document.querySelector<HTMLStyleElement>(
      '#easymde-custom-css-preview'
    );
    if (!customStyle) throw new Error('test-custom-style-missing');
    const originalCustomText = customStyle.textContent;
    const activeDispose = vi.fn(() => {
      throw new Error('appearance-old-lease-dispose-failed');
    });
    Object.defineProperty(activeSheet, 'deleteRule', {
      configurable: true,
      value: activeDispose
    });

    try {
      const applied = port.applyState(
        { codeTheme: 'github', customCssId: '', markdownTheme: 'newsprint' },
        true
      );
      const candidate = Array.from(document.head.querySelectorAll('link'))
        .find((link) => link !== activeLink);
      if (!candidate) throw new Error('test-article-candidate-missing');
      attachStylesheet(candidate);
      candidate.dispatchEvent(new Event('load'));

      await expect(applied).rejects.toThrowError(
        'editor-stylesheet-rollback-failed'
      );
      expect(activeDispose).toHaveBeenCalledOnce();
      expect(candidate.isConnected).toBe(false);
      expect(document.querySelector('#easymde-article-theme-css')).toBe(activeLink);
      expect(activeLink.isConnected).toBe(true);
      expect(activeLink.media).toBe(originalMedia);
      expect(document.querySelector('#easymde-custom-css-preview')).toBe(customStyle);
      expect(customStyle.isConnected).toBe(true);
      expect(customStyle.textContent).toBe(originalCustomText);
      expect(options.fields.codeTheme.value).toBe('atom-one-dark');
      expect(options.fields.codeThemeExplicit.value).toBe('0');
      expect(options.fields.customCssId.value).toBe('writer-css');
      expect(options.fields.markdownTheme.value).toBe('custom');
      options.apiFetch.mockResolvedValueOnce({
        customCss: options.bootstrap.customCss,
        item: { id: 'writer-css' }
      });
      await expect(port.saveCustomCss({
        articleThemeName: 'Writer Article',
        codeThemeName: 'Writer Code',
        css: '.note { color: navy; }',
        id: 'writer-css'
      })).resolves.toMatchObject({
        snapshot: { state: { codeTheme: 'atom-one-dark', markdownTheme: 'custom' } },
        status: 'saved'
      });
      await expect(
        port.applyState(
          { codeTheme: 'atom-one-dark', customCssId: '', markdownTheme: 'default' },
          false
        )
      ).rejects.toThrowError('appearance-state-unverified');
    } finally {
      try {
        port.dispose();
      } catch {
        // The injected lease intentionally fails on disposal.
      }
    }
  });

  it('rejects stylesheet load failure without replacing the active theme', async () => {
    const options = fixture();
    const port = createWordPressAppearancePort(options);
    const activeLink = document.querySelector<HTMLLinkElement>(
      '#easymde-article-theme-css'
    );
    const applied = port.applyState(
      { codeTheme: 'atom-one-dark', customCssId: '', markdownTheme: 'newsprint' },
      false
    );
    const candidate = Array.from(document.head.querySelectorAll('link'))
      .find((link) => link !== activeLink);

    attachStylesheet(candidate);
    candidate?.dispatchEvent(new Event('error'));

    await expect(applied).rejects.toThrowError(
      'appearance-article-theme-stylesheet-load-failed'
    );
    expect(document.querySelector('#easymde-article-theme-css')).toBe(activeLink);
    expect(options.fields.markdownTheme.value).toBe('default');
  });

  it('times out a stalled stylesheet without replacing the active theme', async () => {
    vi.useFakeTimers();
    try {
      const options = fixture();
      const port = createWordPressAppearancePort(options);
      const activeLink = document.querySelector<HTMLLinkElement>(
        '#easymde-article-theme-css'
      );
      const applied = port.applyState(
        { codeTheme: 'atom-one-dark', customCssId: '', markdownTheme: 'newsprint' },
        false
      );
      const rejection = expect(applied).rejects.toThrowError(
        'appearance-article-theme-stylesheet-load-timeout'
      );

      await vi.advanceTimersByTimeAsync(15_000);
      await rejection;

      expect(document.querySelector('#easymde-article-theme-css')).toBe(activeLink);
      expect(document.head.querySelectorAll('link')).toHaveLength(1);
      expect(options.fields.markdownTheme.value).toBe('default');
    } finally {
      vi.useRealTimers();
    }
  });

  it.each(['load', 'error', 'cancel', 'dispose'] as const)(
    'clears the stylesheet timeout after %s',
    async (exit) => {
      vi.useFakeTimers();
      try {
        const options = fixture();
        const port = createWordPressAppearancePort(options);
        const applied = port.applyState(
          { codeTheme: 'atom-one-dark', customCssId: '', markdownTheme: 'newsprint' },
          false
        );
        const candidate = Array.from(document.head.querySelectorAll('link'))
          .find((link) => link.id !== 'easymde-article-theme-css');

        if ('load' === exit) { attachStylesheet(candidate); candidate?.dispatchEvent(new Event('load')); }
        if ('error' === exit) candidate?.dispatchEvent(new Event('error'));
        if ('cancel' === exit) {
          await port.applyState(
            { codeTheme: 'github', customCssId: '', markdownTheme: 'default' },
            true
          );
        }
        if ('dispose' === exit) port.dispose();

        if ('error' === exit) {
          await expect(applied).rejects.toThrowError(
            'appearance-article-theme-stylesheet-load-failed'
          );
        } else {
          await expect(applied).resolves.toBe('load' === exit);
        }
        expect(vi.getTimerCount()).toBe(0);
      } finally {
        vi.useRealTimers();
      }
    }
  );

  it('lets only the latest rapid article-theme request commit', async () => {
    const options = fixture();
    const port = createWordPressAppearancePort(options);
    const first = port.applyState(
      { codeTheme: 'atom-one-dark', customCssId: '', markdownTheme: 'newsprint' },
      false
    );
    const firstCandidate = Array.from(document.head.querySelectorAll('link'))
      .find((link) => link.id !== 'easymde-article-theme-css');
    const second = port.applyState(
      { codeTheme: 'github', customCssId: '', markdownTheme: 'default' },
      true
    );

    attachStylesheet(firstCandidate);
    firstCandidate?.dispatchEvent(new Event('load'));

    await expect(first).resolves.toBe(false);
    await expect(second).resolves.toBe(true);
    expect(options.fields.markdownTheme.value).toBe('default');
    expect(options.fields.codeTheme.value).toBe('github');
    expect(options.fields.codeThemeExplicit.value).toBe('1');
  });

  it('cancels a pending stylesheet without a late commit when disposed', async () => {
    const options = fixture();
    const port = createWordPressAppearancePort(options);
    const applied = port.applyState(
      { codeTheme: 'atom-one-dark', customCssId: '', markdownTheme: 'newsprint' },
      false
    );
    const candidate = Array.from(document.head.querySelectorAll('link'))
      .find((link) => link.id !== 'easymde-article-theme-css');

    port.dispose();
    candidate?.dispatchEvent(new Event('load'));

    await expect(applied).resolves.toBe(false);
    expect(candidate?.isConnected).toBe(false);
    expect(options.fields.markdownTheme.value).toBe('default');
  });

  it('uses the server snapshot after a successful Custom CSS mutation', async () => {
    const options = fixture();
    options.apiFetch.mockResolvedValue({
      customCss: [{
        articleThemeName: 'Saved Article', codeThemeName: 'Saved Code',
        css: '.saved { color: green; }', id: 'saved-css',
        scopedCss: '.easymde-rendered-content .saved { color: green; }'
      }],
      item: { id: 'saved-css' }
    });
    const port = createWordPressAppearancePort(options);

    await expect(port.saveCustomCss({
      articleThemeName: 'Saved Article',
      codeThemeName: 'Saved Code',
      css: '.saved { color: green; }',
      id: ''
    }))
      .resolves.toMatchObject({ status: 'saved', snapshot: { state: { customCssId: 'saved-css' } } });
    expect(options.apiFetch).toHaveBeenCalledWith({
      data: {
        articleThemeName: 'Saved Article',
        codeThemeName: 'Saved Code',
        css: '.saved { color: green; }',
        id: ''
      },
      headers: { 'X-WP-Nonce': 'synthetic-nonce' },
      method: 'POST',
      url: 'https://example.test/wp-json/easymde/v1/custom-css'
    });

    await expect(port.applyState({
      markdownTheme: 'custom',
      codeTheme: 'atom-one-dark',
      customCssId: 'saved-css'
    }, false)).resolves.toBe(true);
  });

  it('maps duplicate-name failures to a controlled code without exposing the REST message', async () => {
    const options = fixture();
    options.apiFetch.mockRejectedValue({
      code: 'easymde_duplicate_custom_css_name',
      message: 'Sensitive server detail'
    });
    const port = createWordPressAppearancePort(options);

    await expect(port.saveCustomCss({
      articleThemeName: 'Saved Article',
      codeThemeName: 'Saved Code',
      css: '.saved { color: green; }',
      id: ''
    })).resolves.toEqual({
      code: 'duplicate-name',
      status: 'failed'
    });
  });

  it('does not expose messages from non-duplicate Custom CSS failures', async () => {
    const options = fixture();
    options.apiFetch.mockRejectedValue({
      code: 'rest_internal_error',
      message: 'Sensitive server detail'
    });
    const port = createWordPressAppearancePort(options);

    await expect(port.saveCustomCss({
      articleThemeName: 'Saved Article',
      codeThemeName: 'Saved Code',
      css: '.saved { color: green; }',
      id: ''
    })).resolves.toEqual({
      code: 'custom-css-save-failed',
      status: 'failed'
    });
  });

  it('uses the existing server policy endpoint for scoped Custom CSS previews', async () => {
    const options = fixture();
    options.apiFetch.mockResolvedValue({
      css: '.note { color: green; }',
      scopedCss:
        '.easymde-immersive-workspace__custom-css-preview-content .note { color: green; }'
    });
    const port = createWordPressAppearancePort(options);
    const controller = new AbortController();

    await expect(
      port.previewCustomCss('.note { color: green; }', controller.signal)
    ).resolves.toMatchObject({
      scopedCss:
        expect.stringContaining(
          '.easymde-immersive-workspace__custom-css-preview-content .note'
        ),
      status: 'ready'
    });
    expect(options.apiFetch).toHaveBeenCalledWith({
      data: { css: '.note { color: green; }' },
      headers: { 'X-WP-Nonce': 'synthetic-nonce' },
      method: 'POST',
      signal: controller.signal,
      url: 'https://example.test/wp-json/easymde/v1/custom-css/preview'
    });
  });

  it('distinguishes expected CSS validation failures from transport failures', async () => {
    const options = fixture();
    const port = createWordPressAppearancePort(options);
    options.apiFetch.mockRejectedValueOnce({
      code: 'easymde_invalid_custom_css'
    });

    await expect(
      port.previewCustomCss('h2 {', new AbortController().signal)
    ).resolves.toEqual({ code: 'invalid', status: 'invalid' });

    options.apiFetch.mockRejectedValueOnce({
      code: 'easymde_blocked_custom_css'
    });
    await expect(
      port.previewCustomCss('@import url(foo);', new AbortController().signal)
    ).resolves.toEqual({ code: 'blocked', status: 'invalid' });

    options.apiFetch.mockRejectedValueOnce({
      code: 'easymde_custom_css_too_large'
    });
    await expect(
      port.previewCustomCss('a{}'.repeat(20_000), new AbortController().signal)
    ).resolves.toEqual({ code: 'too-large', status: 'invalid' });

    options.apiFetch.mockRejectedValueOnce({ code: 'rest_cookie_invalid_nonce' });
    await expect(
      port.previewCustomCss('h2 {}', new AbortController().signal)
    ).rejects.toEqual({ code: 'rest_cookie_invalid_nonce' });
  });

  it('aborts atomically before mutating fields or active leases when onBeforePublish throws', async () => {
    const options = fixture();
    const port = createWordPressAppearancePort(options);
    const activeLink = document.querySelector<HTMLLinkElement>(
      '#easymde-article-theme-css'
    );
    const activeSheet = activeLink?.sheet;
    if (!activeLink || !activeSheet) {
      throw new Error('test-active-article-link-missing');
    }
    const activeDeleteRuleSpy = vi.spyOn(activeSheet, 'deleteRule');
    const observedFieldWrites: Array<Record<string, string>> = [];
    const observeField = (
      input: HTMLInputElement,
      name: string
    ): (() => void) => {
      const descriptor = Object.getOwnPropertyDescriptor(
        HTMLInputElement.prototype,
        'value'
      );
      if (!descriptor?.get || !descriptor.set) {
        throw new Error('input-value-descriptor-missing');
      }
      Object.defineProperty(input, 'value', {
        configurable: true,
        get() {
          return descriptor.get?.call(this);
        },
        set(nextValue: string) {
          observedFieldWrites.push({ [name]: nextValue });
          descriptor.set?.call(this, nextValue);
        }
      });
      return () => {
        delete (input as unknown as Record<string, unknown>).value;
      };
    };
    const restoreObservers = [
      observeField(options.fields.markdownTheme, 'markdownTheme'),
      observeField(options.fields.codeTheme, 'codeTheme'),
      observeField(options.fields.codeThemeExplicit, 'codeThemeExplicit'),
      observeField(options.fields.customCssId, 'customCssId')
    ];

    try {
      // 1. Async article-theme + code-theme switch: onBeforePublish runs after candidate
      //    load/scope and before disposing previousArticleLease or writing fields.
      let sawScopedCandidate = false;
      const asyncApplied = port.applyState(
        { codeTheme: 'github', customCssId: '', markdownTheme: 'newsprint' },
        false,
        () => {
          expect(activeDeleteRuleSpy).not.toHaveBeenCalled();
          expect(activeLink.isConnected).toBe(true);
          expect(activeLink.id).toBe('easymde-article-theme-css');
          expect(observedFieldWrites).toEqual([]);
          expect(options.fields.markdownTheme.value).toBe('default');
          expect(options.fields.codeTheme.value).toBe('atom-one-dark');
          expect(options.fields.codeThemeExplicit.value).toBe('0');
          expect(options.fields.customCssId.value).toBe('');
          sawScopedCandidate = Boolean(
            candidate?.sheet
            && Array.from(candidate.sheet.cssRules).some(({ cssText }) =>
              cssText.includes('#easymde-editor-root')
            )
          );
          throw new Error('editor-stylesheet-rollback-failed');
        }
      );
      const candidate = Array.from(document.head.querySelectorAll('link'))
        .find((link) => link !== activeLink);
      if (!candidate) throw new Error('test-article-candidate-missing');
      attachStylesheet(candidate);
      const candidateSheet = candidate.sheet;
      if (!candidateSheet) throw new Error('test-candidate-sheet-missing');
      candidate.dispatchEvent(new Event('load'));

      await expect(asyncApplied).rejects.toThrowError(
        'editor-stylesheet-rollback-failed'
      );
      expect(sawScopedCandidate).toBe(true);
      expect(activeDeleteRuleSpy).not.toHaveBeenCalled();
      expect(candidate.isConnected).toBe(false);
      expect(
        Array.from(candidateSheet.cssRules).some(({ cssText }) =>
          cssText.includes('#easymde-editor-root')
        )
      ).toBe(false);
      expect(document.querySelector('#easymde-article-theme-css')).toBe(activeLink);
      expect(activeLink.isConnected).toBe(true);
      // Fields were NEVER written with the rejected values ('newsprint' / 'github').
      expect(
        observedFieldWrites.some((entry) =>
          Object.values(entry).some((value) => 'newsprint' === value || 'github' === value)
        )
      ).toBe(false);
      expect(options.fields.markdownTheme.value).toBe('default');
      expect(options.fields.codeTheme.value).toBe('atom-one-dark');
      expect(options.fields.codeThemeExplicit.value).toBe('0');
      expect(options.fields.customCssId.value).toBe('');

      // 2. Synchronous same-article-theme code-theme switch also aborts atomically.
      observedFieldWrites.length = 0;
      await expect(
        port.applyState(
          { codeTheme: 'github', customCssId: '', markdownTheme: 'default' },
          true,
          () => {
            expect(observedFieldWrites).toEqual([]);
            throw new Error('preview-enhancement-resource-stale');
          }
        )
      ).rejects.toThrowError('preview-enhancement-resource-stale');
      expect(
        observedFieldWrites.some((entry) =>
          Object.values(entry).some((value) => 'github' === value || '1' === value)
        )
      ).toBe(false);
      expect(options.fields.codeTheme.value).toBe('atom-one-dark');
      expect(options.fields.codeThemeExplicit.value).toBe('0');

      // 3. Port remains verified and usable for a subsequent valid switch.
      const recovery = port.applyState(
        { codeTheme: 'github', customCssId: '', markdownTheme: 'newsprint' },
        true
      );
      const nextCandidate = Array.from(document.head.querySelectorAll('link'))
        .find((link) => link !== activeLink);
      if (!nextCandidate) throw new Error('test-recovery-candidate-missing');
      attachStylesheet(nextCandidate);
      nextCandidate.dispatchEvent(new Event('load'));
      await expect(recovery).resolves.toBe(true);
      expect(options.fields.markdownTheme.value).toBe('newsprint');
      expect(options.fields.codeTheme.value).toBe('github');
      expect(options.fields.codeThemeExplicit.value).toBe('1');
    } finally {
      for (const restore of restoreObservers) restore();
      port.dispose();
    }
  });

  it('maps not-found failures when strictUpdate targets a deleted theme', async () => {
    const options = fixture();
    options.apiFetch.mockRejectedValue({
      code: 'easymde_custom_css_not_found',
      message: 'Custom CSS style not found.'
    });
    const port = createWordPressAppearancePort(options);

    await expect(port.saveCustomCss({
      articleThemeName: 'Writer Article',
      codeThemeName: 'Writer Code',
      css: '.saved { color: green; }',
      id: 'missing-id',
      strictUpdate: true
    })).resolves.toEqual({
      code: 'not-found',
      status: 'failed'
    });
    expect(options.apiFetch).toHaveBeenCalledWith(
      expect.objectContaining({
        data: expect.objectContaining({
          id: 'missing-id',
          strictUpdate: true
        })
      })
    );
  });

  it('deletes a saved custom CSS item via DELETE and updates the active custom style on fallback', async () => {
    const options = fixtureWithInitialCustomCss();
    options.apiFetch.mockResolvedValue({ customCss: [] });
    const port = createWordPressAppearancePort(options);

    await expect(port.deleteCustomCss('writer-css')).resolves.toEqual({
      customCss: [],
      status: 'deleted'
    });
    expect(options.apiFetch).toHaveBeenCalledWith({
      headers: { 'X-WP-Nonce': 'synthetic-nonce' },
      method: 'DELETE',
      url: 'https://example.test/wp-json/easymde/v1/custom-css/writer-css'
    });

    await expect(port.applyState({
      codeTheme: 'atom-one-dark',
      customCssId: '',
      markdownTheme: 'default'
    }, false)).resolves.toBe(true);
    expect(document.querySelector<HTMLStyleElement>('#easymde-custom-css-preview')?.textContent)
      .toBe('');
    port.dispose();
  });

  it('replaces the active custom style element when the same customCssId is edited in place', async () => {
    const options = fixtureWithInitialCustomCss();
    const port = createWordPressAppearancePort(options);
    options.apiFetch.mockResolvedValue({
      customCss: [{
        articleThemeName: 'Writer Article',
        codeThemeName: 'Writer Code',
        css: '.note { color: teal; }',
        id: 'writer-css',
        scopedCss: '.easymde-rendered-content .note { color: teal; }'
      }],
      item: { id: 'writer-css' }
    });

    const saved = await port.saveCustomCss({
      articleThemeName: 'Writer Article',
      codeThemeName: 'Writer Code',
      css: '.note { color: teal; }',
      id: 'writer-css',
      strictUpdate: true
    });
    expect(saved.status).toBe('saved');

    await expect(port.applyState({
      codeTheme: 'atom-one-dark',
      customCssId: 'writer-css',
      markdownTheme: 'custom'
    }, false)).resolves.toBe(true);
    expect(document.querySelector<HTMLStyleElement>('#easymde-custom-css-preview')?.textContent)
      .toBe('.easymde-rendered-content .note { color: teal; }');
    port.dispose();
  });

  it('reconciles the cached library when DELETE returns 404 not-found', async () => {
    const options = fixtureWithInitialCustomCss();
    options.apiFetch.mockRejectedValue({
      code: 'easymde_custom_css_not_found'
    });
    const port = createWordPressAppearancePort(options);

    await expect(port.deleteCustomCss('writer-css')).resolves.toEqual({
      customCss: [],
      status: 'deleted'
    });
    await expect(port.applyState({
      codeTheme: 'atom-one-dark',
      customCssId: '',
      markdownTheme: 'default'
    }, false)).resolves.toBe(true);
    expect(document.querySelector<HTMLStyleElement>('#easymde-custom-css-preview')?.textContent)
      .toBe('');
    port.dispose();
  });

  it('preserves active snapshot fallback item when deleting another personal custom theme', async () => {
    const options = fixture();
    options.bootstrap = {
      ...options.bootstrap,
      customCss: [
        {
          id: 'snapshot-css',
          articleThemeName: 'Snapshot Article',
          codeThemeName: 'Snapshot Code',
          css: '.snapshot { color: teal; }',
          scopedCss: '.easymde-rendered-content .snapshot { color: teal; }',
          isSnapshotFallback: true
        },
        {
          id: 'personal-css',
          articleThemeName: 'Personal Article',
          codeThemeName: 'Personal Code',
          css: '.personal { color: navy; }',
          scopedCss: '.easymde-rendered-content .personal { color: navy; }'
        }
      ],
      state: {
        codeTheme: 'atom-one-dark',
        customCssId: 'snapshot-css',
        markdownTheme: 'custom'
      }
    };
    options.apiFetch.mockResolvedValue({ customCss: [] });
    const port = createWordPressAppearancePort(options);

    const deleted = await port.deleteCustomCss('personal-css');
    expect(deleted).toEqual({
      status: 'deleted',
      customCss: [
        expect.objectContaining({
          id: 'snapshot-css',
          isSnapshotFallback: true
        })
      ]
    });
  });

  it('builds /preview and DELETE URLs safely when customCssUrl carries query parameters or rest_route', async () => {
    const langOptions = fixture();
    langOptions.customCssUrl = 'https://example.test/wp-json/easymde/v1/custom-css?lang=zh';
    langOptions.apiFetch.mockResolvedValue({ scopedCss: '', status: 'ready' });
    const langPort = createWordPressAppearancePort(langOptions);
    await langPort.previewCustomCss('p { color: red; }', new AbortController().signal);
    expect(langOptions.apiFetch).toHaveBeenCalledWith(expect.objectContaining({
      url: 'https://example.test/wp-json/easymde/v1/custom-css/preview?lang=zh'
    }));
    langOptions.apiFetch.mockResolvedValue({ customCss: [] });
    await langPort.deleteCustomCss('writer-css');
    expect(langOptions.apiFetch).toHaveBeenLastCalledWith(expect.objectContaining({
      method: 'DELETE',
      url: 'https://example.test/wp-json/easymde/v1/custom-css/writer-css?lang=zh'
    }));

    const restRouteOptions = fixture();
    restRouteOptions.customCssUrl = 'https://example.test/index.php?rest_route=/easymde/v1/custom-css&_locale=user';
    restRouteOptions.apiFetch.mockResolvedValue({ scopedCss: '', status: 'ready' });
    const restRoutePort = createWordPressAppearancePort(restRouteOptions);
    await restRoutePort.previewCustomCss('p { color: red; }', new AbortController().signal);
    expect(restRouteOptions.apiFetch).toHaveBeenCalledWith(expect.objectContaining({
      url: 'https://example.test/index.php?rest_route=%2Feasymde%2Fv1%2Fcustom-css%2Fpreview&_locale=user'
    }));
    restRouteOptions.apiFetch.mockResolvedValue({ customCss: [] });
    await restRoutePort.deleteCustomCss('writer-css');
    expect(restRouteOptions.apiFetch).toHaveBeenLastCalledWith(expect.objectContaining({
      method: 'DELETE',
      url: 'https://example.test/index.php?rest_route=%2Feasymde%2Fv1%2Fcustom-css%2Fwriter-css&_locale=user'
    }));
  });

  it.each([
    { customCssUrl: 'https://remote.test/custom-css' },
    { bootstrap: { ...fixture().bootstrap, articleThemes: [{ cssUrl: 'https://remote.test/theme.css', id: 'default', label: 'Default', defaultCodeTheme: 'atom-one-dark', markupProfile: 'common-v1' }] } },
    { bootstrap: { ...fixture().bootstrap, articleThemes: [{ cssUrl: `${assetBaseUrl}%2e%2e/%2e%2e/escape.css`, id: 'default', label: 'Default', defaultCodeTheme: 'atom-one-dark', markupProfile: 'common-v1' }] } }
  ])('rejects remote or escaping runtime URLs', (override) => {
    expect(() => createWordPressAppearancePort({ ...fixture(), ...override }))
      .toThrowError();
  });

  it('ignores Object.prototype error codes when mapping previewCustomCss errors', async () => {
    const options = fixture();
    options.apiFetch.mockRejectedValue({ code: 'toString' });
    const port = createWordPressAppearancePort(options);

    await expect(
      port.previewCustomCss('p { color: red; }', new AbortController().signal)
    ).rejects.toEqual({ code: 'toString' });
  });

  it('preserves active snapshot fallback item when saving another custom theme', async () => {
    const options = fixture();
    options.bootstrap = {
      ...options.bootstrap,
      customCss: [
        {
          id: 'snapshot-css',
          articleThemeName: 'Snapshot Article',
          codeThemeName: 'Snapshot Code',
          css: '.snapshot { color: teal; }',
          scopedCss: '.easymde-rendered-content .snapshot { color: teal; }',
          isSnapshotFallback: true
        }
      ],
      state: {
        codeTheme: 'atom-one-dark',
        customCssId: 'snapshot-css',
        markdownTheme: 'custom'
      }
    };
    const newItem = {
      id: 'new-css',
      articleThemeName: 'New Article',
      codeThemeName: 'New Code',
      css: '.new { color: blue; }',
      scopedCss: '.easymde-rendered-content .new { color: blue; }'
    };
    options.apiFetch.mockResolvedValue({
      customCss: [newItem],
      item: newItem
    });
    const port = createWordPressAppearancePort(options);

    const saved = await port.saveCustomCss({
      articleThemeName: 'New Article',
      codeThemeName: 'New Code',
      css: '.new { color: blue; }',
      id: ''
    });
    expect(saved.status).toBe('saved');
    if ('saved' === saved.status) {
      expect(saved.snapshot.customCss).toEqual([
        newItem,
        expect.objectContaining({
          id: 'snapshot-css',
          isSnapshotFallback: true
        })
      ]);
    }
    port.dispose();
  });

  it('serializes overlapping DELETE mutations in order inside the port', async () => {
    const options = fixture();
    options.bootstrap = {
      ...options.bootstrap,
      customCss: [
        {
          id: 'a-css',
          articleThemeName: 'A Article',
          codeThemeName: 'A Code',
          css: '.a { color: red; }',
          scopedCss: '.easymde-rendered-content .a { color: red; }'
        },
        {
          id: 'b-css',
          articleThemeName: 'B Article',
          codeThemeName: 'B Code',
          css: '.b { color: blue; }',
          scopedCss: '.easymde-rendered-content .b { color: blue; }'
        }
      ]
    };
    const callOrder: string[] = [];
    let resolveFirst: ((value: unknown) => void) | undefined;
    options.apiFetch
      .mockImplementationOnce(
        (request: { method?: string; url?: string }) =>
          new Promise((resolve) => {
            callOrder.push(`${request.method ?? ''} ${request.url ?? ''}`);
            resolveFirst = resolve;
          })
      )
      .mockImplementationOnce(
        async (request: { method?: string; url?: string }) => {
          callOrder.push(`${request.method ?? ''} ${request.url ?? ''}`);
          return { customCss: [] };
        }
      );

    const port = createWordPressAppearancePort(options);
    const firstDelete = port.deleteCustomCss('b-css');
    const secondDelete = port.deleteCustomCss('a-css');

    await vi.waitFor(() => {
      expect(callOrder).toEqual([
        'DELETE https://example.test/wp-json/easymde/v1/custom-css/b-css'
      ]);
    });
    resolveFirst?.({
      customCss: [options.bootstrap.customCss[0]]
    });

    await expect(firstDelete).resolves.toEqual({
      status: 'deleted',
      customCss: [expect.objectContaining({ id: 'a-css' })]
    });
    await expect(secondDelete).resolves.toEqual({
      status: 'deleted',
      customCss: []
    });
    expect(callOrder).toEqual([
      'DELETE https://example.test/wp-json/easymde/v1/custom-css/b-css',
      'DELETE https://example.test/wp-json/easymde/v1/custom-css/a-css'
    ]);
    port.dispose();
  });

  it('commits the latest custom CSS snapshot if updated before article stylesheet load settles', async () => {
    const options = fixtureWithInitialCustomCss();
    options.bootstrap = {
      ...options.bootstrap,
      state: {
        codeTheme: 'atom-one-dark',
        customCssId: '',
        markdownTheme: 'newsprint'
      }
    };
    const articleLink = document.getElementById('easymde-article-theme-css');
    if (!(articleLink instanceof HTMLLinkElement)) {
      throw new Error('article-link-missing');
    }
    articleLink.href = `${assetBaseUrl}assets/themes/article/newsprint.css`;

    const port = createWordPressAppearancePort(options);
    const applyPromise = port.applyState(
      {
        codeTheme: 'atom-one-dark',
        customCssId: 'writer-css',
        markdownTheme: 'custom'
      },
      false
    );

    options.apiFetch.mockResolvedValue({
      customCss: [{
        articleThemeName: 'Writer Article',
        codeThemeName: 'Writer Code',
        css: '.note { color: crimson; }',
        id: 'writer-css',
        scopedCss: '.easymde-rendered-content .note { color: crimson; }'
      }],
      item: { id: 'writer-css' }
    });
    await expect(port.saveCustomCss({
      articleThemeName: 'Writer Article',
      codeThemeName: 'Writer Code',
      css: '.note { color: crimson; }',
      id: 'writer-css',
      strictUpdate: true
    })).resolves.toMatchObject({ status: 'saved' });

    const candidate = Array.from(document.querySelectorAll('link')).find(
      (link) => link !== articleLink && link.href.includes('default.css')
    );
    if (!(candidate instanceof HTMLLinkElement)) {
      throw new Error('candidate-link-missing');
    }
    attachStylesheet(candidate);
    candidate.dispatchEvent(new Event('load'));

    await expect(applyPromise).resolves.toBe(true);
    expect(document.querySelector<HTMLStyleElement>('#easymde-custom-css-preview')?.textContent)
      .toBe('.easymde-rendered-content .note { color: crimson; }');
    port.dispose();
  });
});
