import { EditorView } from '@codemirror/view';
import { createElement } from '@wordpress/element';
import {
  act,
  fireEvent,
  render,
  screen,
  waitFor,
  within
} from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it, vi } from 'vitest';

import type { AppearanceBootstrap } from '../../../contracts/bootstrap/appearance-bootstrap';
import type { AppearancePort } from '../../../contracts/ports/appearance-port';
import {
  customCssDialogStrings,
  customCssManagementStrings,
  customCssVariables
} from '../../../test/fixtures/appearance-bootstrap';
import {
  AppearanceControls,
  type AppearanceControlsSession
} from './AppearanceControls';
import { ImmersiveThemeSelect } from './ImmersiveThemeSelect';

const bootstrap: AppearanceBootstrap = {
  articleThemes: [
    {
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
    { id: 'terminal-noir', label: 'Terminal Noir' },
    { id: 'fullstack-blue', label: 'Fullstack Blue' }
  ],
  customCss: [{
    id: 'writer-css',
    articleThemeName: 'Writer Article',
    codeThemeName: 'Writer Code',
    css: '.note { color: navy; }',
    scopedCss: '.easymde-rendered-content .note { color: navy; }'
  }],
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
    customCssDialog: customCssDialogStrings,
    cssName: 'CSS name',
    cssNameDuplicate: 'This theme name is already in use. Choose another name and try again.',
    saveCss: 'Save CSS',
    cssSaved: 'CSS saved.',
    cssSaveFailed: 'CSS save failed.',
    themeApplyFailed: 'Theme could not be applied. The saved theme is still available.',
    namedCustomCss: 'Named custom CSS',
    ...customCssManagementStrings
  }
};

function createPort(overrides: Partial<AppearancePort> = {}): AppearancePort {
  return {
    applyState: vi.fn().mockResolvedValue(true),
    cancelPendingApply: vi.fn(),
    closeOtherPopovers: vi.fn(),
    deleteCustomCss: vi.fn().mockResolvedValue({
      status: 'deleted',
      customCss: []
    }),
    dispose: vi.fn(),
    previewCustomCss: vi.fn().mockResolvedValue({
      scopedCss: '',
      status: 'ready'
    }),
    saveCustomCss: vi.fn().mockResolvedValue({
      status: 'failed',
      code: 'custom-css-save-failed'
    }),
    ...overrides
  };
}

const messageAlertTimer = {
  now: () => Date.now(),
  schedule: (callback: () => void, delay: number) => {
    const timer = window.setTimeout(callback, delay);
    return () => window.clearTimeout(timer);
  }
};

function updateCodeMirrorValue(editorElement: HTMLElement, nextValue: string): void {
  const view = EditorView.findFromDOM(editorElement);
  if (!view) {
    throw new Error('Expected CodeMirror EditorView instance');
  }
  act(() => {
    view.dispatch({
      changes: {
        from: 0,
        to: view.state.doc.length,
        insert: nextValue
      }
    });
  });
}

function readCodeMirrorValue(editorElement: HTMLElement): string {
  const view = EditorView.findFromDOM(editorElement);
  if (!view) {
    throw new Error('Expected CodeMirror EditorView instance');
  }
  return view.state.doc.toString();
}

describe('AppearanceControls', () => {
  it('uses the local palette icon and shared dropdown chevron in ordinary mode', () => {
    render(
      <AppearanceControls
        bootstrap={bootstrap}
        port={createPort()}
        onFailure={vi.fn()}
        onReady={vi.fn()}
      />
    );
    const trigger = screen.getByRole('button', { name: 'Appearance' });

    expect(
      trigger.querySelector('.easymde-toolbar-icon-appearance')
    ).not.toBeNull();
    expect(trigger.querySelector('.easymde-toolbar-chevron')).not.toBeNull();
    expect(trigger.querySelector('.dashicons')).toBeNull();
  });

  it('renders the registry palette trigger and live theme accent in immersive mode', () => {
    render(
      <AppearanceControls
        bootstrap={bootstrap}
        port={createPort()}
        onFailure={vi.fn()}
        onReady={vi.fn()}
        messageAlertTimer={messageAlertTimer}
        variant="immersive"
      />
    );

    const trigger = screen.getByRole('button', { name: 'Appearance' });
    expect(trigger.querySelector('svg')).not.toBeNull();
    expect(
      trigger.querySelector('.easymde-immersive-theme-accent')?.getAttribute(
        'data-theme'
      )
    ).toBe('default');
    expect(
      trigger.querySelector<HTMLElement>('.easymde-immersive-theme-accent')?.style.background
    ).toBe('rgb(29, 35, 39)');
    expect(trigger.querySelector('.dashicons')).toBeNull();
  });

  it('renders the translated custom CSS theme action in immersive mode', async () => {
    const user = userEvent.setup();
    render(
      <AppearanceControls
        bootstrap={bootstrap}
        port={createPort()}
        onFailure={vi.fn()}
        onReady={vi.fn()}
        messageAlertTimer={messageAlertTimer}
        variant="immersive"
      />
    );

    await user.click(screen.getByRole('button', { name: 'Appearance' }));

    expect(
      screen.getByRole('button', { name: 'Create custom theme' }).textContent
    ).toContain('Create custom theme');
  });

  it('hides the immersive custom CSS action without the required capability', async () => {
    const user = userEvent.setup();
    render(
      <AppearanceControls
        bootstrap={{ ...bootstrap, canManageCustomCss: false }}
        port={createPort()}
        onFailure={vi.fn()}
        onReady={vi.fn()}
        messageAlertTimer={messageAlertTimer}
        variant="immersive"
      />
    );

    await user.click(screen.getByRole('button', { name: 'Appearance' }));

    expect(
      screen.queryByRole('button', { name: 'Create custom theme' })
    ).toBeNull();
  });

  it('opens Custom CSS as a dedicated immersive modal instead of expanding the theme popover', async () => {
    const user = userEvent.setup();
    const { container } = render(
      <AppearanceControls
        bootstrap={bootstrap}
        port={createPort()}
        onFailure={vi.fn()}
        onReady={vi.fn()}
        immersiveTitle="Theme settings"
        messageAlertTimer={messageAlertTimer}
        variant="immersive"
      />
    );

    await user.click(screen.getByRole('button', { name: 'Appearance' }));
    await user.click(screen.getByRole('button', { name: 'Create custom theme' }));

    expect(
      (await screen.findByRole('dialog', { name: 'Create custom CSS theme' }))
      .getAttribute('aria-modal')
    ).toBe('true');
    expect(
      container.querySelector<HTMLElement>(
        '[role="dialog"][aria-label="Theme settings"]'
      )?.hidden
    ).toBe(true);
    expect(
      screen.queryByRole('textbox', { name: 'CSS name' })
    ).toBeNull();
    expect(screen.getByText('Localized note label')).not.toBeNull();
    expect(screen.getByText('Localized tip label')).not.toBeNull();
    expect(screen.getByText('Localized warning label')).not.toBeNull();
    expect(screen.getByText('Localized caution label')).not.toBeNull();
  });

  it('keeps the dialog open and preserves edited names when the server rejects a duplicate theme name', async () => {
    const user = userEvent.setup();
    const onNotification = vi.fn();
    const saveCustomCss = vi.fn().mockResolvedValue({
      status: 'failed',
      code: 'duplicate-name',
      message: 'Sensitive server detail'
    });
    render(
      <div className="easymde-editor">
        <AppearanceControls
          bootstrap={bootstrap}
          port={createPort({ saveCustomCss })}
          onFailure={vi.fn()}
          onNotification={onNotification}
          onReady={vi.fn()}
          messageAlertTimer={messageAlertTimer}
          variant="immersive"
        />
      </div>
    );

    await user.click(screen.getByRole('button', { name: 'Appearance' }));
    await user.click(screen.getByRole('button', { name: 'Create custom theme' }));

    const articleName = await screen.findByRole('textbox', {
      name: 'Article theme name'
    });
    const codeName = screen.getByRole('textbox', { name: 'Code theme name' });
    await user.clear(articleName);
    await user.type(articleName, 'Existing Article');
    await user.clear(codeName);
    await user.type(codeName, 'Existing Code');

    const apply = screen.getByRole('button', { name: 'Apply theme' });
    apply.focus();
    await user.keyboard('{Enter}');

    const alert = await screen.findByRole('alert');
    expect(onNotification).not.toHaveBeenCalled();
    expect(screen.queryByText('Sensitive server detail')).toBeNull();
    const dialog = screen.getByRole('dialog', { name: 'Create custom CSS theme' });
    expect(dialog.contains(alert)).toBe(true);
    expect(alert.classList.contains('is-compact')).toBe(true);
    expect(
      alert.parentElement?.classList.contains('is-dialog-compact')
    ).toBe(true);
    const dialogHeader = dialog.querySelector(':scope > header');
    expect(dialogHeader?.contains(alert)).toBe(false);
    expect(
      dialog.querySelector('.easymde-immersive-custom-css-error-row')?.contains(alert)
    ).toBe(true);
    expect(alert.textContent).toContain(
      'This theme name is already in use. Choose another name and try again.'
    );
    expect((articleName as HTMLInputElement).value).toBe('Existing Article');
    expect((codeName as HTMLInputElement).value).toBe('Existing Code');
    expect(articleName.getAttribute('aria-invalid')).toBe('true');
    expect(codeName.getAttribute('aria-invalid')).toBe('true');
    const descriptionId = articleName.getAttribute('aria-describedby');
    expect(descriptionId).not.toBeNull();
    expect(codeName.getAttribute('aria-describedby')).toBe(descriptionId);
    expect(document.getElementById(descriptionId ?? '')?.textContent).toBe(
      'This theme name is already in use. Choose another name and try again.'
    );
    expect(document.activeElement).toBe(apply);
    const notificationClose = within(alert).getByRole('button', {
      name: 'Close'
    });
    const firstMainControl = within(dialog).getByRole('button', {
      name: 'Theme variables'
    });
    const dialogClose = dialogHeader?.querySelector<HTMLElement>(
      ':scope > button[aria-label="Close"]'
    );
    expect(dialogClose).not.toBeNull();
    apply.focus();
    await user.keyboard('{Tab}');
    expect(document.activeElement).toBe(dialogClose);
    await user.keyboard('{Tab}');
    expect(document.activeElement).toBe(notificationClose);
    await user.keyboard('{Tab}');
    expect(document.activeElement).toBe(articleName);
    codeName.focus();
    await user.keyboard('{Tab}');
    expect(document.activeElement).toBe(firstMainControl);
    await user.keyboard('{Shift>}{Tab}{/Shift}');
    expect(document.activeElement).toBe(codeName);
    notificationClose.focus();
    await user.keyboard('{Enter}');
    expect(screen.queryByRole('alert')).toBeNull();
    expect(document.activeElement).toBe(apply);
    expect(saveCustomCss).toHaveBeenCalledWith(expect.objectContaining({
      articleThemeName: 'Existing Article',
      codeThemeName: 'Existing Code',
      id: '',
    }));

    apply.focus();
    await user.keyboard('{Enter}');
    expect(await screen.findByRole('alert')).not.toBeNull();
    await user.type(articleName, ' updated');

    expect(screen.queryByRole('alert')).toBeNull();
    expect(articleName.getAttribute('aria-invalid')).toBeNull();
    expect(codeName.getAttribute('aria-invalid')).toBeNull();
    expect(articleName.getAttribute('aria-describedby')).toBeNull();
    expect(codeName.getAttribute('aria-describedby')).toBeNull();
  });

  it('resumes Custom CSS error dismissal with only the remaining time after focus leaves', async () => {
    const user = userEvent.setup();
    const saveCustomCss = vi.fn().mockResolvedValue({
      status: 'failed',
      code: 'duplicate-name',
      message: 'Sensitive server detail'
    });
    render(
      <div className="easymde-editor">
        <AppearanceControls
          bootstrap={bootstrap}
          port={createPort({ saveCustomCss })}
          onFailure={vi.fn()}
          onReady={vi.fn()}
          messageAlertTimer={messageAlertTimer}
          variant="immersive"
        />
      </div>
    );

    await user.click(screen.getByRole('button', { name: 'Appearance' }));
    await user.click(screen.getByRole('button', { name: 'Create custom theme' }));
    const articleName = await screen.findByRole('textbox', {
      name: 'Article theme name'
    });
    const codeName = screen.getByRole('textbox', { name: 'Code theme name' });

    vi.useFakeTimers();
    try {
      await act(async () => {
        fireEvent.click(screen.getByRole('button', { name: 'Apply theme' }));
        await Promise.resolve();
      });
      expect(screen.getByRole('alert')).not.toBeNull();

      act(() => {
        vi.advanceTimersByTime(2500);
      });
      const close = within(screen.getByRole('alert')).getByRole('button', {
        name: 'Close'
      });
      fireEvent.focus(close);

      act(() => {
        vi.advanceTimersByTime(6000);
      });
      expect(screen.getByRole('alert')).not.toBeNull();
      expect(articleName.getAttribute('aria-invalid')).toBe('true');
      expect(codeName.getAttribute('aria-invalid')).toBe('true');

      fireEvent.blur(close);
      act(() => {
        vi.advanceTimersByTime(499);
      });
      expect(screen.getByRole('alert')).not.toBeNull();

      act(() => {
        vi.advanceTimersByTime(1);
      });
      expect(screen.queryByRole('alert')).toBeNull();
      expect(articleName.getAttribute('aria-invalid')).toBeNull();
      expect(codeName.getAttribute('aria-invalid')).toBeNull();
    } finally {
      vi.useRealTimers();
    }
  });

  it('keeps preview availability feedback separate from save errors', async () => {
    const user = userEvent.setup();
    render(
      <AppearanceControls
        bootstrap={bootstrap}
        port={createPort({
          previewCustomCss: vi.fn().mockResolvedValue({ status: 'invalid' })
        })}
        onFailure={vi.fn()}
        onReady={vi.fn()}
        messageAlertTimer={messageAlertTimer}
        variant="immersive"
      />
    );

    await user.click(screen.getByRole('button', { name: 'Appearance' }));
    await user.click(screen.getByRole('button', { name: 'Create custom theme' }));

    const status = await screen.findByRole('status');
    expect(status.textContent).toBe(customCssDialogStrings.previewInvalid);
    expect(status.getAttribute('aria-live')).toBe('polite');
    expect(status.getAttribute('aria-atomic')).toBe('true');
    expect(screen.queryByRole('alert')).toBeNull();
  });

  it('renders the complete reference Custom CSS dialog preview fixture', async () => {
    const user = userEvent.setup();
    const port = createPort();
    const { container } = render(
      <AppearanceControls
        bootstrap={bootstrap}
        port={port}
        onFailure={vi.fn()}
        onReady={vi.fn()}
        messageAlertTimer={messageAlertTimer}
        variant="immersive"
      />
    );

    await user.click(screen.getByRole('button', { name: 'Appearance' }));
    await user.click(screen.getByRole('button', { name: 'Create custom theme' }));

    const dialog = await screen.findByRole('dialog', { name: 'Create custom CSS theme' });
    expect(
      within(dialog).getByRole('heading', {
        level: 1,
        name: 'Create custom CSS theme'
      })
    ).not.toBeNull();
    expect(
      within(dialog).getByRole('heading', { level: 2, name: 'Preview' })
    ).not.toBeNull();
    expect(
      within(dialog).getByRole('group', {
        name: 'Customization mode'
      })
    ).not.toBeNull();

    const preview = container.querySelector(
      '.easymde-custom-theme-preview'
    );
    expect(preview).not.toBeNull();
    const previewCode = preview?.querySelector('pre > code.code-block.hljs');
    expect(previewCode?.textContent).toContain('Hello, EasyMDE!');
    expect(previewCode?.querySelector('.hljs-keyword')?.textContent).toBe(
      'const'
    );
    expect(previewCode?.querySelector('.hljs-string')).not.toBeNull();
    expect(previewCode?.querySelector('.hljs-comment')).not.toBeNull();
    expect(previewCode?.querySelector('.hljs-title.function_')?.textContent).toBe(
      'renderTheme'
    );
    expect(previewCode?.querySelector('.code-line-number')).toBeNull();
    expect(previewCode?.querySelector('[class^="token-"]')).toBeNull();
    await waitFor(() => {
      expect(port.previewCustomCss).toHaveBeenCalled();
    });
    expect(vi.mocked(port.previewCustomCss).mock.calls.at(-1)?.[0]).not.toContain(
      '.code-line-number'
    );
    expect(preview?.querySelector('a')?.textContent).toContain('Link preview');
    expect(preview?.querySelector('dl')?.textContent).toContain(
      'Definition list'
    );
    expect(preview?.querySelector('hr')).not.toBeNull();
    expect(preview?.querySelector('h3')?.textContent).toBe(
      'Tertiary heading and supporting content'
    );
    expect(preview?.querySelector('.footnotes')?.textContent).toBe(
      '[1] Footnote and supporting text color sample.'
    );
    const validity = within(dialog).getByText(
      customCssDialogStrings.unsavedChanges
    ).parentElement;
    expect(validity).not.toBeNull();
    expect(validity?.querySelector('circle[cx="12"][cy="12"][r="10"]')).not.toBeNull();
    expect(validity?.querySelector('path[d="m9 12 2 2 4-4"]')).not.toBeNull();
  });

  it('switches both immersive Custom CSS tab groups with pointer and keyboard activation', async () => {
    const user = userEvent.setup();
    const { container } = render(
      <AppearanceControls
        bootstrap={bootstrap}
        port={createPort()}
        onFailure={vi.fn()}
        onReady={vi.fn()}
        messageAlertTimer={messageAlertTimer}
        variant="immersive"
      />
    );

    await user.click(screen.getByRole('button', { name: 'Appearance' }));
    await user.click(screen.getByRole('button', { name: 'Create custom theme' }));

    const categoryTabs = within(
      await screen.findByRole('tablist', { name: 'Theme variable categories' })
    );
    const foundationTab = categoryTabs.getByRole('tab', {
      name: 'Foundation'
    });
    const blocksTab = categoryTabs.getByRole('tab', { name: 'Blocks' });
    expect(foundationTab.getAttribute('aria-selected')).toBe('true');
    expect(foundationTab.getAttribute('aria-controls')).not.toBeNull();
    expect(foundationTab.getAttribute('tabindex')).toBe('0');
    expect(blocksTab.getAttribute('aria-controls')).toBeNull();
    expect(blocksTab.getAttribute('tabindex')).toBe('-1');

    const foundationPanel = screen.getByRole('tabpanel', {
      name: 'Foundation'
    });
    foundationPanel.scrollTop = 32;
    await user.click(blocksTab);
    expect(
      container.querySelectorAll(
        '.easymde-immersive-custom-css-variable-list'
      )
    ).toHaveLength(1);
    await user.click(foundationTab);
    const returnedFoundationPanel = screen.getByRole('tabpanel', {
      name: 'Foundation'
    });
    expect(returnedFoundationPanel).not.toBe(foundationPanel);
    expect(returnedFoundationPanel.scrollTop).toBe(0);
    await user.click(blocksTab);
    expect(blocksTab.getAttribute('aria-selected')).toBe('true');
    const blocksPanel = screen.getByRole('tabpanel', { name: 'Blocks' });
    expect(blocksPanel.id).toBe(blocksTab.getAttribute('aria-controls'));
    expect(blocksPanel.getAttribute('aria-labelledby')).toBe(blocksTab.id);
    expect(within(blocksPanel).getByText('emphasisBackground')).not.toBeNull();
    expect(within(blocksPanel).getByText('selectionBackground')).not.toBeNull();
    expect(within(blocksPanel).getByText('Quote accent')).not.toBeNull();

    await user.keyboard('{ArrowRight}');
    expect(document.activeElement).toBe(
      categoryTabs.getByRole('tab', { name: 'Code' })
    );
    expect(
      categoryTabs.getByRole('tab', { name: 'Code' }).getAttribute(
        'aria-selected'
      )
    ).toBe('true');
    await user.keyboard('{End}');
    expect(document.activeElement).toBe(
      categoryTabs.getByRole('tab', { name: 'Alerts' })
    );
    await user.keyboard('{Home}');
    expect(document.activeElement).toBe(foundationTab);

    await user.click(screen.getByRole('button', {
      name: /^Custom CSS code/u
    }));
    const targetTabs = within(
      screen.getByRole('tablist', { name: 'CSS target' })
    );
    const articleTab = targetTabs.getByRole('tab', { name: 'Article CSS' });
    const codeTab = targetTabs.getByRole('tab', { name: 'Code CSS' });
    expect(
      container.querySelectorAll(
        '.easymde-immersive-custom-css-code-content'
      )
    ).toHaveLength(1);
    expect(articleTab.getAttribute('aria-selected')).toBe('true');
    expect(articleTab.getAttribute('aria-controls')).not.toBeNull();
    expect(articleTab.getAttribute('tabindex')).toBe('0');
    expect(codeTab.getAttribute('aria-controls')).toBeNull();
    expect(codeTab.getAttribute('tabindex')).toBe('-1');

    articleTab.focus();
    await user.keyboard('{ArrowRight}');
    expect(document.activeElement).toBe(codeTab);
    expect(codeTab.getAttribute('aria-selected')).toBe('true');
    const codePanel = screen.getByRole('tabpanel', { name: 'Code CSS' });
    expect(codePanel.id).toBe(codeTab.getAttribute('aria-controls'));
    expect(codePanel.getAttribute('aria-labelledby')).toBe(codeTab.id);
    expect(screen.getByText(/Code CSS help/u)).not.toBeNull();
    expect(screen.queryByRole('tabpanel', { name: 'Article CSS' })).toBeNull();
  });

  it('uses the existing authoritative Custom CSS save port and closes only after success', async () => {
    const user = userEvent.setup();
    const saveCustomCss = vi.fn().mockResolvedValue({
      status: 'saved',
      snapshot: {
        customCss: [{
          articleThemeName: 'EasyMDE Blue',
          codeThemeName: 'EasyMDE Blue Code',
          css: ':root { color: #1F2937; }',
          id: 'easymde-blue',
          scopedCss: '.easymde-rendered-content { color: #1F2937; }'
        }],
        state: {
          codeTheme: 'atom-one-dark',
          customCssId: 'easymde-blue',
          markdownTheme: 'custom'
        }
      }
    });
    render(
      <AppearanceControls
        bootstrap={bootstrap}
        port={createPort({ saveCustomCss })}
        onFailure={vi.fn()}
        onReady={vi.fn()}
        messageAlertTimer={messageAlertTimer}
        variant="immersive"
      />
    );

    await user.click(screen.getByRole('button', { name: 'Appearance' }));
    await user.click(screen.getByRole('button', { name: 'Create custom theme' }));
    await user.click(await screen.findByRole('button', { name: 'Apply theme' }));

    expect(saveCustomCss).toHaveBeenCalledTimes(1);
    expect(saveCustomCss).toHaveBeenCalledWith(expect.objectContaining({
      id: '',
      articleThemeName: 'EasyMDE Blue',
      codeThemeName: 'EasyMDE Blue Code',
      css: expect.stringMatching(
        /--easymde-primary-color: #3B82F6;[\s\S]*code:not\(\.hljs\):not\(\[class\*="language-"\]\)[\s\S]*\.hljs-keyword/
      )
    }));
    expect(saveCustomCss.mock.calls[0]?.[0].css).not.toContain('.token-keyword');
    expect(saveCustomCss.mock.calls[0]?.[0].css).not.toContain(
      'code:not(.code-block)'
    );
    await waitFor(() => {
      expect(
        screen.queryByRole('dialog', { name: 'Create custom CSS theme' })
      ).toBeNull();
    });
  });

  it('limits immersive Custom CSS names by Unicode code point', async () => {
    const user = userEvent.setup();
    const symbol = String.fromCodePoint(0x1f3a8);
    render(
      <AppearanceControls
        bootstrap={bootstrap}
        port={createPort()}
        onFailure={vi.fn()}
        onReady={vi.fn()}
        messageAlertTimer={messageAlertTimer}
        variant="immersive"
      />
    );

    await user.click(screen.getByRole('button', { name: 'Appearance' }));
    await user.click(screen.getByRole('button', { name: 'Create custom theme' }));
    const articleName = await screen.findByRole('textbox', { name: 'Article theme name' });
    const codeName = screen.getByRole('textbox', { name: 'Code theme name' });

    fireEvent.change(articleName, { target: { value: symbol.repeat(20) } });
    fireEvent.change(codeName, { target: { value: symbol.repeat(31) } });

    expect((articleName as HTMLInputElement).value).toBe(symbol.repeat(20));
    expect((codeName as HTMLInputElement).value).toBe(symbol.repeat(30));
    expect(screen.getByText('20/30')).not.toBeNull();
    expect(screen.getByText('30/30')).not.toBeNull();
  });

  it('renders only server-scoped authored CSS in the live preview', async () => {
    const user = userEvent.setup();
    const authoredCss = 'h2 { color: #12ab34; }';
    const invalidCss = `${authoredCss}{`;
    const unavailableCss = `${authoredCss}{{`;
    const repeatedInvalidCss = `${authoredCss}{{{`;
    const previewCustomCss = vi.fn().mockImplementation((css: string) => {
      if (css.includes(repeatedInvalidCss)) {
        return Promise.resolve({ status: 'invalid' });
      }
      if (css.includes(unavailableCss)) {
        return Promise.reject(new Error('synthetic-network-error'));
      }
      if (css.includes(invalidCss)) {
        return Promise.resolve({ status: 'invalid' });
      }
      return Promise.resolve({
        scopedCss:
          '.easymde-immersive-workspace__custom-css-preview-content h2 { color: rgb(18, 171, 52); }',
        status: 'ready'
      });
    });
    render(
      <AppearanceControls
        bootstrap={bootstrap}
        port={createPort({ previewCustomCss })}
        onFailure={vi.fn()}
        onReady={vi.fn()}
        messageAlertTimer={messageAlertTimer}
        variant="immersive"
      />
    );

    await user.click(screen.getByRole('button', { name: 'Appearance' }));
    await user.click(screen.getByRole('button', { name: 'Create custom theme' }));
    await user.click(
      await screen.findByRole('button', { name: /Custom CSS code/ })
    );
    const editor = screen.getByRole('textbox', { name: 'Custom CSS code' });
    updateCodeMirrorValue(editor, authoredCss);
    expect(readCodeMirrorValue(editor)).toBe(authoredCss);

    await waitFor(() => {
      expect(previewCustomCss.mock.calls.at(-1)?.[0]).toContain(authoredCss);
    });
    await waitFor(() => {
      expect(
        document.querySelector(
          '.easymde-immersive-custom-css-preview style'
        )?.textContent
      ).toContain(
        '.easymde-immersive-workspace__custom-css-preview-content h2'
      );
    });

    const validPreview = document.querySelector(
      '.easymde-immersive-custom-css-preview style'
    )?.textContent;
    updateCodeMirrorValue(editor, invalidCss);
    expect(readCodeMirrorValue(editor)).toBe(invalidCss);
    await waitFor(() => {
      expect(previewCustomCss.mock.calls.at(-1)?.[0]).toContain(invalidCss);
      expect(screen.getByRole('status').textContent).toBe(
        'Fix invalid CSS to update the live preview.'
      );
    });
    expect(
      (screen.getByRole('button', {
        name: 'Apply theme'
      }) as HTMLButtonElement).disabled
    ).toBe(true);
    expect(
      document.querySelector(
        '.easymde-immersive-custom-css-preview style'
      )?.textContent
    ).toBe(validPreview);
    updateCodeMirrorValue(editor, unavailableCss);
    expect(readCodeMirrorValue(editor)).toBe(unavailableCss);
    await waitFor(() => {
      expect(previewCustomCss.mock.calls.at(-1)?.[0]).toContain(unavailableCss);
      expect(
        screen.getByRole('status').textContent
      ).toBe('Live preview is temporarily unavailable.');
    });
    expect(
      (screen.getByRole('button', {
        name: 'Apply theme'
      }) as HTMLButtonElement).disabled
    ).toBe(false);
    updateCodeMirrorValue(editor, repeatedInvalidCss);
    expect(readCodeMirrorValue(editor)).toBe(repeatedInvalidCss);
    await waitFor(() => {
      expect(previewCustomCss.mock.calls.at(-1)?.[0]).toContain(
        repeatedInvalidCss
      );
      expect(
        screen.getByRole('status').textContent
      ).toBe('Fix invalid CSS to update the live preview.');
    });
    expect(
      (screen.getByRole('button', {
        name: 'Apply theme'
      }) as HTMLButtonElement).disabled
    ).toBe(true);
    expect(
      document.querySelector(
        '.easymde-immersive-custom-css-preview style'
      )?.textContent
    ).toBe(validPreview);
  });

  it('captures a changed theme-variable value before the React input event expires', async () => {
    const user = userEvent.setup();
    const saveCustomCss = vi.fn().mockResolvedValue({
      status: 'saved',
      snapshot: {
        customCss: bootstrap.customCss,
        state: {
          codeTheme: 'atom-one-dark',
          customCssId: 'new-theme',
          markdownTheme: 'custom'
        }
      }
    });
    render(
      <AppearanceControls
        bootstrap={bootstrap}
        port={createPort({ saveCustomCss })}
        onFailure={vi.fn()}
        onReady={vi.fn()}
        messageAlertTimer={messageAlertTimer}
        variant="immersive"
      />
    );

    await user.click(screen.getByRole('button', { name: 'Appearance' }));
    await user.click(screen.getByRole('button', { name: 'Create custom theme' }));
    const primaryColor = await screen.findByRole('textbox', { name: 'Primary color' });
    await user.clear(primaryColor);
    await user.type(primaryColor, '#12ab34');
    await user.click(screen.getByRole('button', { name: 'Apply theme' }));

    expect(saveCustomCss).toHaveBeenCalledWith(expect.objectContaining({
      css: expect.stringContaining('--easymde-primary-color: #12AB34;')
    }));
  });

  it('creates a fresh immersive theme without appending or overwriting the selected Custom CSS', async () => {
    const user = userEvent.setup();
    const saveCustomCss = vi.fn().mockResolvedValue({
      status: 'saved',
      snapshot: {
        customCss: bootstrap.customCss,
        state: {
          codeTheme: 'atom-one-dark',
          customCssId: 'new-theme',
          markdownTheme: 'custom'
        }
      }
    });
    render(
      <AppearanceControls
        bootstrap={{
          ...bootstrap,
          state: {
            codeTheme: 'atom-one-dark',
            customCssId: 'writer-css',
            markdownTheme: 'custom'
          }
        }}
        port={createPort({ saveCustomCss })}
        onFailure={vi.fn()}
        onReady={vi.fn()}
        messageAlertTimer={messageAlertTimer}
        variant="immersive"
      />
    );

    await user.click(screen.getByRole('button', { name: 'Appearance' }));
    await user.click(screen.getByRole('button', { name: 'Create custom theme' }));
    await user.click(await screen.findByRole('button', { name: 'Apply theme' }));

    const input = saveCustomCss.mock.calls[0]?.[0];
    expect(input).toEqual(expect.objectContaining({
      id: '',
      articleThemeName: 'EasyMDE Blue',
      codeThemeName: 'EasyMDE Blue Code'
    }));
    expect(input?.css).not.toContain('.note { color: navy; }');
  });

  it('persists the editable article and code theme names as separate fields', async () => {
    const user = userEvent.setup();
    const saveCustomCss = vi.fn().mockResolvedValue({
      status: 'saved',
      snapshot: {
        customCss: bootstrap.customCss,
        state: {
          codeTheme: 'atom-one-dark',
          customCssId: 'new-theme',
          markdownTheme: 'custom'
        }
      }
    });
    render(
      <AppearanceControls
        bootstrap={bootstrap}
        port={createPort({ saveCustomCss })}
        onFailure={vi.fn()}
        onReady={vi.fn()}
        messageAlertTimer={messageAlertTimer}
        variant="immersive"
      />
    );

    await user.click(screen.getByRole('button', { name: 'Appearance' }));
    await user.click(screen.getByRole('button', { name: 'Create custom theme' }));
    const codeName = await screen.findByRole('textbox', { name: 'Code theme name' });
    await user.clear(codeName);
    await user.type(codeName, 'Midnight Code');
    await user.click(screen.getByRole('button', { name: 'Apply theme' }));

    expect(saveCustomCss).toHaveBeenCalledWith(expect.objectContaining({
      articleThemeName: 'EasyMDE Blue',
      codeThemeName: 'Midnight Code'
    }));
  });

  it('keeps the immersive dialog active until an in-flight authoritative save completes', async () => {
    let resolveSave:
      | ((value: Awaited<ReturnType<AppearancePort['saveCustomCss']>>) => void)
      | undefined;
    const saveCustomCss = vi.fn().mockImplementation(
      () => new Promise((resolve) => {
        resolveSave = resolve;
      })
    );
    const user = userEvent.setup();
    render(
      <AppearanceControls
        bootstrap={bootstrap}
        port={createPort({ saveCustomCss })}
        onFailure={vi.fn()}
        onReady={vi.fn()}
        messageAlertTimer={messageAlertTimer}
        variant="immersive"
      />
    );

    await user.click(screen.getByRole('button', { name: 'Appearance' }));
    await user.click(screen.getByRole('button', { name: 'Create custom theme' }));
    await user.click(await screen.findByRole('button', { name: 'Apply theme' }));
    await user.keyboard('{Escape}');

    expect(
      screen.getByRole('dialog', { name: 'Create custom CSS theme' })
    ).not.toBeNull();
    expect(
      (screen.getByRole('button', { name: 'Close' }) as HTMLButtonElement)
        .disabled
    ).toBe(true);
    expect(
      (screen.getByRole('button', { name: 'Cancel' }) as HTMLButtonElement)
        .disabled
    ).toBe(true);
    expect(
      (screen.getByRole('button', { name: 'Reset all' }) as HTMLButtonElement)
        .disabled
    ).toBe(true);
    expect(
      (screen.getByRole('textbox', {
        name: 'Article theme name'
      }) as HTMLInputElement).disabled
    ).toBe(true);

    resolveSave?.({
      status: 'saved',
      snapshot: {
        customCss: bootstrap.customCss,
        state: {
          codeTheme: 'atom-one-dark',
          customCssId: 'new-theme',
          markdownTheme: 'custom'
        }
      }
    });
    await waitFor(() => {
      expect(
        screen.queryByRole('dialog', { name: 'Create custom CSS theme' })
      ).toBeNull();
    });
  });

  it('closes the immersive Custom CSS dialog with Escape and restores trigger focus', async () => {
    const user = userEvent.setup();
    render(
      <AppearanceControls
        bootstrap={bootstrap}
        port={createPort()}
        onFailure={vi.fn()}
        onReady={vi.fn()}
        messageAlertTimer={messageAlertTimer}
        variant="immersive"
      />
    );
    const trigger = screen.getByRole('button', { name: 'Appearance' });

    await user.click(trigger);
    await user.click(screen.getByRole('button', { name: 'Create custom theme' }));
    await screen.findByRole('dialog', { name: 'Create custom CSS theme' });
    await user.keyboard('{Escape}');

    expect(
      screen.queryByRole('dialog', { name: 'Create custom CSS theme' })
    ).toBeNull();
    expect(document.activeElement).toBe(trigger);
  });

  it('omits the custom CSS editing entry from the ordinary appearance panel', async () => {
    const user = userEvent.setup();
    render(
      <AppearanceControls
        bootstrap={bootstrap}
        port={createPort()}
        onFailure={vi.fn()}
        onReady={vi.fn()}
      />
    );

    await user.click(screen.getByRole('button', { name: 'Appearance' }));

    expect(screen.queryByRole('button', { name: 'Custom CSS' })).toBeNull();
    expect(screen.queryByRole('button', { name: 'Save CSS' })).toBeNull();
    expect(screen.queryByRole('textbox', { name: 'CSS name' })).toBeNull();
    expect(screen.queryByRole('textbox', { name: 'Custom CSS' })).toBeNull();
    expect(screen.getByRole('combobox', { name: 'Article theme' })).not.toBeNull();
    expect(screen.getByRole('combobox', { name: 'Code theme' })).not.toBeNull();
  });

  it('shows each saved custom theme name only in its owned embedded menu', async () => {
    const user = userEvent.setup();
    const applyState = vi.fn().mockResolvedValue(true);
    render(
      <AppearanceControls
        bootstrap={bootstrap}
        port={createPort({ applyState })}
        onFailure={vi.fn()}
        onReady={vi.fn()}
        variant="embedded"
      />
    );

    const articleTheme = screen.getByRole('combobox', {
      name: 'Article theme'
    });
    await user.click(articleTheme);
    const articleOptions = screen.getByRole('listbox', {
      name: 'Article theme'
    });
    expect(articleOptions.textContent).not.toContain('Named custom CSS');
    expect(articleOptions.textContent).toContain('Writer Article');
    expect(articleOptions.textContent).not.toContain('Writer Code');
    await user.click(screen.getByRole('option', { name: 'Writer Article' }));

    expect(applyState).toHaveBeenLastCalledWith({
      markdownTheme: 'custom',
      codeTheme: 'atom-one-dark',
      customCssId: 'writer-css'
    }, false);

    const codeTheme = screen.getByRole('combobox', { name: 'Code theme' });
    expect(codeTheme.textContent).toContain('Writer Code');
    await user.click(codeTheme);
    const codeOptions = screen.getByRole('listbox', { name: 'Code theme' });
    expect(codeOptions.textContent).not.toContain('Named custom CSS');
    expect(codeOptions.textContent).toContain('Writer Code');
    expect(codeOptions.textContent).not.toContain('Writer Article');
    expect(
      screen.getByRole('option', { name: 'Writer Code' }).getAttribute(
        'aria-selected'
      )
    ).toBe('true');

    await user.click(screen.getByRole('option', { name: 'GitHub' }));
    expect(applyState).toHaveBeenLastCalledWith({
      markdownTheme: 'custom',
      codeTheme: 'github',
      customCssId: 'writer-css'
    }, true);
  });

  it('uses a custom code label to select its paired Custom CSS preset', async () => {
    const applyState = vi.fn().mockResolvedValue(true);
    const user = userEvent.setup();
    render(
      <AppearanceControls
        bootstrap={{
          ...bootstrap,
          state: {
            markdownTheme: 'newsprint',
            codeTheme: 'github',
            customCssId: ''
          },
          codeThemeExplicit: true
        }}
        port={createPort({ applyState })}
        onFailure={vi.fn()}
        onReady={vi.fn()}
        variant="embedded"
      />
    );

    await user.click(screen.getByRole('combobox', { name: 'Code theme' }));
    await user.click(screen.getByRole('option', { name: 'Writer Code' }));

    expect(applyState).toHaveBeenLastCalledWith({
      markdownTheme: 'custom',
      codeTheme: 'atom-one-dark',
      customCssId: 'writer-css'
    }, false);
    expect(
      screen.getByRole('combobox', { name: 'Article theme' }).textContent
    ).toContain('Writer Article');
    expect(
      screen.getByRole('combobox', { name: 'Code theme' }).textContent
    ).toContain('Writer Code');
  });

  it('reuses immersive article and code palettes in the embedded theme menus', async () => {
    const user = userEvent.setup();
    render(
      <AppearanceControls
        bootstrap={bootstrap}
        port={createPort()}
        onFailure={vi.fn()}
        onReady={vi.fn()}
        variant="embedded"
      />
    );

    const articleTheme = screen.getByRole('combobox', {
      name: 'Article theme'
    });
    expect(
      articleTheme.querySelector<HTMLElement>(
        '.easymde-ordinary-select-swatch'
      )?.style.background
    ).toBe('rgb(29, 35, 39)');

    await user.click(articleTheme);
    expect(
      screen.getByRole('option', { name: 'Writer Article' })
        .querySelector<HTMLElement>('.easymde-ordinary-select-swatch')
        ?.style.background
    ).toBe('rgb(79, 99, 128)');
    await user.keyboard('{Escape}');

    const codeTheme = screen.getByRole('combobox', { name: 'Code theme' });
    const triggerColors = Array.from(
      codeTheme.querySelectorAll<HTMLElement>(
        '.easymde-ordinary-select-swatch > span'
      )
    ).map((element) => element.style.background);
    expect(triggerColors).toEqual(['rgb(40, 44, 52)', 'rgb(171, 178, 191)']);

    await user.click(codeTheme);
    const terminalNoir = screen.getByRole('option', {
      name: 'Terminal Noir'
    });
    expect(
      Array.from(terminalNoir.querySelectorAll<HTMLElement>(
        '.easymde-ordinary-select-swatch > span'
      )).map((element) => element.style.background)
    ).toEqual(['rgb(13, 16, 23)', 'rgb(202, 209, 217)']);
  });

  it('keeps the neutral fallback for article themes without a registry swatch', () => {
    const defaultArticleTheme = bootstrap.articleThemes[0];
    if (!defaultArticleTheme) throw new Error('default-article-theme-fixture-unavailable');

    render(
      <AppearanceControls
        bootstrap={{
          ...bootstrap,
          articleThemes: [{
            id: defaultArticleTheme.id,
            label: defaultArticleTheme.label,
            defaultCodeTheme: defaultArticleTheme.defaultCodeTheme,
            markupProfile: defaultArticleTheme.markupProfile
          }]
        }}
        port={createPort()}
        onFailure={vi.fn()}
        onReady={vi.fn()}
        variant="embedded"
      />
    );

    expect(
      screen.getByRole('combobox', { name: 'Article theme' })
        .querySelector<HTMLElement>('.easymde-ordinary-select-swatch')
        ?.style.background
    ).toBe('rgb(51, 51, 51)');
  });

  it('keeps the custom accent when its saved preset is no longer available', () => {
    render(
      <AppearanceControls
        bootstrap={{
          ...bootstrap,
          customCss: [],
          state: {
            ...bootstrap.state,
            markdownTheme: 'custom',
            customCssId: 'deleted-preset'
          }
        }}
        port={createPort()}
        onFailure={vi.fn()}
        onReady={vi.fn()}
        variant="immersive"
        messageAlertTimer={messageAlertTimer}
      />
    );

    expect(
      screen.getByRole('button', { name: 'Appearance' })
        .querySelector<HTMLElement>('.easymde-immersive-theme-accent')
        ?.style.background
    ).toBe('rgb(79, 99, 128)');
  });

  it('shows background and default text colors in the immersive code theme menu', async () => {
    const user = userEvent.setup();
    render(
      <AppearanceControls
        bootstrap={{
          ...bootstrap,
          codeThemes: [
            ...bootstrap.codeThemes,
            { id: 'mdmdt-code', label: 'Mdmdt' },
            { id: 'constructor', label: 'Extension theme' }
          ],
          customCss: [{
            id: 'snapshot-css',
            articleThemeName: 'Snapshot Article',
            codeThemeName: 'Snapshot Code',
            css: ':root { --easymde-code-block-background: #abc; --easymde-code-block-text-color: #123; --easymde-code-keyword-color: #456; }',
            scopedCss: '',
            isSnapshotFallback: true
          }]
        }}
        port={createPort()}
        onFailure={vi.fn()}
        onReady={vi.fn()}
        messageAlertTimer={messageAlertTimer}
        variant="immersive"
      />
    );

    await user.click(screen.getByRole('button', { name: 'Appearance' }));
    await user.click(screen.getByRole('button', { name: 'Code theme' }));
    const colors = (name: string) => Array.from(
      screen.getByRole('option', { name }).querySelectorAll<HTMLElement>(
        '.easymde-immersive-theme-swatch.is-split > span'
      ),
      (half) => half.style.background
    );
    expect(colors('Terminal Noir')).toEqual(['rgb(13, 16, 23)', 'rgb(202, 209, 217)']);
    expect(colors('Fullstack Blue')).toEqual(['rgb(40, 44, 52)', 'rgb(171, 178, 191)']);
    expect(colors('GitHub')).toEqual(['rgb(255, 255, 255)', 'rgb(36, 41, 46)']);
    expect(colors('Mdmdt')).toEqual(['rgb(236, 236, 238)', 'rgb(47, 71, 159)']);
    expect(colors('Snapshot Code')).toEqual(['rgb(170, 187, 204)', 'rgb(17, 34, 51)']);
    expect(colors('Extension theme')).toEqual(['rgb(244, 244, 244)', 'rgb(51, 51, 51)']);
  });

  it('moves focus through immersive theme options with the keyboard', async () => {
    const user = userEvent.setup();
    render(
      <AppearanceControls
        bootstrap={bootstrap}
        port={createPort()}
        onFailure={vi.fn()}
        onReady={vi.fn()}
        messageAlertTimer={messageAlertTimer}
        variant="immersive"
      />
    );

    await user.click(screen.getByRole('button', { name: 'Appearance' }));
    const select = screen.getByRole('button', { name: 'Article theme' });
    select.focus();
    await user.keyboard('{ArrowDown}');
    expect(document.activeElement).toBe(screen.getByRole('option', { name: /Default/u }));
    await user.keyboard('{End}');
    expect(document.activeElement).toBe(screen.getByRole('option', { name: /Writer Article/u }));
    await user.keyboard('{Escape}');
    expect(document.activeElement).toBe(select);
  });

  it('anchors the panel to the appearance trigger instead of the page', async () => {
    const user = userEvent.setup();
    render(
      <AppearanceControls
        bootstrap={bootstrap}
        port={createPort()}
        onFailure={vi.fn()}
        onReady={vi.fn()}
      />
    );
    const trigger = screen.getByRole('button', { name: 'Appearance' });

    await user.click(trigger);
    const panel = screen.getByRole('dialog', { name: 'Appearance' });
    const anchor = trigger.closest(
      '.easymde-toolbar-popover-anchor.easymde-toolbar-popover-appearance'
    );

    expect(anchor).not.toBeNull();
    expect(anchor?.contains(panel)).toBe(true);
  });

  it('opens an accessible popover without moving focus and returns focus on Escape', async () => {
    const user = userEvent.setup();
    render(
      <AppearanceControls
        bootstrap={bootstrap}
        port={createPort()}
        onFailure={vi.fn()}
        onReady={vi.fn()}
      />
    );
    const trigger = screen.getByRole('button', { name: 'Appearance' });

    await user.click(trigger);
    expect(trigger.getAttribute('aria-expanded')).toBe('true');
    expect(screen.getByRole('dialog', { name: 'Appearance' }).hidden).toBe(false);
    expect(document.activeElement).toBe(trigger);

    await user.keyboard('{Escape}');
    expect(trigger.getAttribute('aria-expanded')).toBe('false');
    expect(document.activeElement).toBe(trigger);
  });

  it('allows keyboard focus to follow the legacy non-modal popover order', async () => {
    const user = userEvent.setup();
    render(
      <AppearanceControls
        bootstrap={bootstrap}
        port={createPort()}
        onFailure={vi.fn()}
        onReady={vi.fn()}
      />
    );

    await user.click(screen.getByRole('button', { name: 'Appearance' }));
    const articleTheme = screen.getByRole('combobox', { name: 'Article theme' });
    expect(document.activeElement).toBe(screen.getByRole('button', { name: 'Appearance' }));

    await user.keyboard('{Tab}');
    expect(document.activeElement).toBe(articleTheme);

    await user.keyboard('{Shift>}{Tab}{/Shift}');
    expect(document.activeElement).toBe(screen.getByRole('button', { name: 'Appearance' }));
  });

  it('keeps the immersive dialog open while the retained legacy document listener closes the popover', async () => {
    const user = userEvent.setup();
    let session: AppearanceControlsSession | undefined;
    const closeForLegacyDocumentClick = () => session?.close();
    document.addEventListener('click', closeForLegacyDocumentClick);

    try {
      render(
        <AppearanceControls
          bootstrap={bootstrap}
          port={createPort()}
          onFailure={vi.fn()}
          onReady={(nextSession) => {
            session = nextSession;
          }}
          messageAlertTimer={messageAlertTimer}
          variant="immersive"
        />
      );
      const trigger = screen.getByRole('button', { name: 'Appearance' });
      await user.click(trigger);
      await user.click(screen.getByRole('button', { name: 'Create custom theme' }));

      expect(trigger.getAttribute('aria-expanded')).toBe('false');
      expect(
        await screen.findByRole('dialog', { name: 'Create custom CSS theme' })
      ).not.toBeNull();
    } finally {
      document.removeEventListener('click', closeForLegacyDocumentClick);
    }
  });

  it('applies complete theme state for registered article, custom CSS, and code selections', async () => {
    const applyState = vi.fn().mockResolvedValue(true);
    const user = userEvent.setup();
    render(
      <AppearanceControls
        bootstrap={bootstrap}
        port={createPort({ applyState })}
        onFailure={vi.fn()}
        onReady={vi.fn()}
      />
    );

    await user.click(screen.getByRole('button', { name: 'Appearance' }));
    await user.selectOptions(screen.getByRole('combobox', { name: 'Article theme' }), 'theme:newsprint');
    expect(applyState).toHaveBeenLastCalledWith({
      markdownTheme: 'newsprint',
      codeTheme: 'fullstack-blue',
      customCssId: ''
    }, false);

    await user.selectOptions(screen.getByRole('combobox', { name: 'Article theme' }), 'custom:writer-css');
    expect(applyState).toHaveBeenLastCalledWith({
      markdownTheme: 'custom',
      codeTheme: 'atom-one-dark',
      customCssId: 'writer-css'
    }, false);

    await user.selectOptions(
      screen.getByRole('combobox', { name: 'Code theme' }),
      'theme:github'
    );
    expect(applyState).toHaveBeenLastCalledWith({
      markdownTheme: 'custom',
      codeTheme: 'github',
      customCssId: 'writer-css'
    }, true);

    await user.selectOptions(screen.getByRole('combobox', { name: 'Article theme' }), 'theme:default');
    expect(applyState).toHaveBeenLastCalledWith({
      markdownTheme: 'default',
      codeTheme: 'github',
      customCssId: ''
    }, true);
  });

  it('merges a code theme selection into the pending article theme intent', async () => {
    let resolveArticleApply: ((applied: boolean) => void) | undefined;
    const applyState = vi.fn()
      .mockImplementationOnce(() => new Promise<boolean>((resolve) => {
        resolveArticleApply = resolve;
      }))
      .mockResolvedValueOnce(true);
    const user = userEvent.setup();
    render(
      <AppearanceControls
        bootstrap={bootstrap}
        port={createPort({ applyState })}
        onFailure={vi.fn()}
        onReady={vi.fn()}
      />
    );

    await user.click(screen.getByRole('button', { name: 'Appearance' }));
    await user.selectOptions(
      screen.getByRole('combobox', { name: 'Article theme' }),
      'theme:newsprint'
    );
    await user.selectOptions(
      screen.getByRole('combobox', { name: 'Code theme' }),
      'theme:github'
    );

    expect(applyState).toHaveBeenNthCalledWith(2, {
      markdownTheme: 'newsprint',
      codeTheme: 'github',
      customCssId: ''
    }, true);

    resolveArticleApply?.(false);
    await waitFor(() => {
      expect(
        screen.getByRole<HTMLSelectElement>('combobox', {
          name: 'Article theme'
        }).value
      ).toBe('theme:newsprint');
      expect(
        screen.getByRole<HTMLSelectElement>('combobox', {
          name: 'Code theme'
        }).value
      ).toBe('theme:github');
    });
  });

  it('cancels a pending article theme intent when the committed theme is reselected', async () => {
    const applyState = vi.fn()
      .mockImplementationOnce(() => new Promise<boolean>(() => undefined))
      .mockResolvedValueOnce(true);
    const user = userEvent.setup();
    render(
      <AppearanceControls
        bootstrap={bootstrap}
        port={createPort({ applyState })}
        onFailure={vi.fn()}
        onReady={vi.fn()}
      />
    );

    await user.click(screen.getByRole('button', { name: 'Appearance' }));
    const articleTheme = screen.getByRole('combobox', {
      name: 'Article theme'
    });
    await user.selectOptions(articleTheme, 'theme:newsprint');
    expect((articleTheme as HTMLSelectElement).value).toBe('theme:newsprint');
    await user.selectOptions(articleTheme, 'theme:default');

    expect(applyState).toHaveBeenNthCalledWith(2, {
      markdownTheme: 'default',
      codeTheme: 'atom-one-dark',
      customCssId: ''
    }, false);
  });

  it('shows and rolls back the latest failed immersive theme intent', async () => {
    let rejectApply: ((reason?: unknown) => void) | undefined;
    const applyState = vi.fn(() => new Promise<boolean>((_resolve, reject) => {
      rejectApply = reject;
    }));
    const onFailure = vi.fn();
    const user = userEvent.setup();
    render(
      <AppearanceControls
        bootstrap={bootstrap}
        port={createPort({ applyState })}
        onFailure={onFailure}
        onReady={vi.fn()}
        messageAlertTimer={messageAlertTimer}
        variant="immersive"
      />
    );

    await user.click(screen.getByRole('button', { name: 'Appearance' }));
    await user.click(screen.getByRole('button', { name: 'Article theme' }));
    await user.click(screen.getByRole('option', { name: 'Newsprint' }));

    expect(
      screen.getByRole('button', { name: 'Article theme' }).textContent
    ).toContain('Newsprint');
    expect(
      screen.getByRole('button', { name: 'Appearance' })
        .querySelector('.easymde-immersive-theme-accent')
        ?.getAttribute('data-theme')
    ).toBe('newsprint');

    rejectApply?.(new Error('synthetic apply failure'));
    await waitFor(() => {
      expect(onFailure).toHaveBeenCalledOnce();
      expect(
        screen.getByRole('button', { name: 'Article theme' }).textContent
      ).toContain('Default');
    });
  });

  it('uses the default article code theme for implicit custom CSS in immersive mode', async () => {
    const applyState = vi.fn().mockResolvedValue(true);
    const user = userEvent.setup();
    render(
      <AppearanceControls
        bootstrap={{
          ...bootstrap,
          state: {
            markdownTheme: 'newsprint',
            codeTheme: 'fullstack-blue',
            customCssId: ''
          }
        }}
        port={createPort({ applyState })}
        onFailure={vi.fn()}
        onReady={vi.fn()}
        messageAlertTimer={messageAlertTimer}
        variant="immersive"
      />
    );

    await user.click(screen.getByRole('button', { name: 'Appearance' }));
    await user.click(screen.getByRole('button', { name: 'Article theme' }));
    await user.click(screen.getByRole('option', { name: /Writer Article/u }));

    expect(applyState).toHaveBeenLastCalledWith({
      markdownTheme: 'custom',
      codeTheme: 'atom-one-dark',
      customCssId: 'writer-css'
    }, false);
    expect(
      screen.getByRole('button', { name: 'Code theme' }).textContent
    ).toContain('Writer Code');
  });

  it('applies the implicit custom CSS code theme after a successful save', async () => {
    const applyState = vi.fn().mockResolvedValue(true);
    const saveCustomCss = vi.fn().mockResolvedValue({
      status: 'saved',
      snapshot: {
        customCss: [{
          id: 'saved-css',
          articleThemeName: 'Saved Article',
          codeThemeName: 'Saved Code',
          css: '.saved { color: green; }',
          scopedCss: '.easymde-rendered-content .saved { color: green; }'
        }],
        state: {
          markdownTheme: 'custom',
          codeTheme: 'fullstack-blue',
          customCssId: 'saved-css'
        }
      }
    });
    const user = userEvent.setup();
    render(
      <AppearanceControls
        bootstrap={{
          ...bootstrap,
          state: {
            markdownTheme: 'newsprint',
            codeTheme: 'fullstack-blue',
            customCssId: ''
          }
        }}
        port={createPort({ applyState, saveCustomCss })}
        onFailure={vi.fn()}
        onReady={vi.fn()}
        messageAlertTimer={messageAlertTimer}
        variant="immersive"
      />
    );

    await user.click(screen.getByRole('button', { name: 'Appearance' }));
    await user.click(screen.getByRole('button', { name: 'Create custom theme' }));
    await user.click(await screen.findByRole('button', { name: 'Apply theme' }));

    await waitFor(() => {
      expect(applyState).toHaveBeenLastCalledWith({
        markdownTheme: 'custom',
        codeTheme: 'atom-one-dark',
        customCssId: 'saved-css'
      }, false);
    });
  });

  it('retains a server-saved Custom CSS item without committing its failed preview state', async () => {
    const applyState = vi.fn(() => {
      throw new Error('synthetic apply failure');
    });
    const saveCustomCss = vi.fn().mockResolvedValue({
      status: 'saved',
      snapshot: {
        customCss: [{
          id: 'saved-css',
          articleThemeName: 'Saved Article',
          codeThemeName: 'Saved Code',
          css: '.saved { color: green; }',
          scopedCss: '.easymde-rendered-content .saved { color: green; }'
        }],
        state: {
          markdownTheme: 'custom',
          codeTheme: 'atom-one-dark',
          customCssId: 'saved-css'
        }
      }
    });
    const onFailure = vi.fn();
    const onNotification = vi.fn();
    const user = userEvent.setup();
    render(
      <AppearanceControls
        bootstrap={bootstrap}
        port={createPort({ applyState, saveCustomCss })}
        onFailure={onFailure}
        onNotification={onNotification}
        onReady={vi.fn()}
        messageAlertTimer={messageAlertTimer}
        variant="immersive"
      />
    );

    await user.click(screen.getByRole('button', { name: 'Appearance' }));
    await user.click(screen.getByRole('button', { name: 'Create custom theme' }));
    await user.click(await screen.findByRole('button', { name: 'Apply theme' }));

    await waitFor(() => expect(onNotification).toHaveBeenCalledWith({
      id: 'appearance-custom-css',
      message: 'Theme could not be applied. The saved theme is still available.',
      type: 'error'
    }));
    expect(onFailure).toHaveBeenCalledOnce();
    expect(saveCustomCss).toHaveBeenCalledOnce();
    await user.click(screen.getByRole('button', { name: 'Appearance' }));
    expect(
      screen.getByRole('button', { name: 'Article theme' }).textContent
    ).toContain('Default');
    await user.click(screen.getByRole('button', { name: 'Article theme' }));
    expect(screen.getByRole('option', { name: 'Saved Article' })).toBeTruthy();
  });

  it('keeps a valid persisted code theme authoritative when the article theme changes', async () => {
    const applyState = vi.fn().mockResolvedValue(true);
    const user = userEvent.setup();
    render(
      <AppearanceControls
        bootstrap={{ ...bootstrap, codeThemeExplicit: true }}
        port={createPort({ applyState })}
        onFailure={vi.fn()}
        onReady={vi.fn()}
      />
    );

    await user.click(screen.getByRole('button', { name: 'Appearance' }));
    await user.selectOptions(screen.getByRole('combobox', { name: 'Article theme' }), 'theme:newsprint');

    expect(applyState).toHaveBeenLastCalledWith({
      markdownTheme: 'newsprint',
      codeTheme: 'atom-one-dark',
      customCssId: ''
    }, true);
  });

  it('does not retain an explicit code theme intent when applying it fails', async () => {
    const applyState = vi.fn()
      .mockImplementationOnce(() => {
        throw new Error('synthetic apply failure');
      });
    const onFailure = vi.fn();
    const user = userEvent.setup();
    render(
      <AppearanceControls
        bootstrap={bootstrap}
        port={createPort({ applyState })}
        onFailure={onFailure}
        onReady={vi.fn()}
      />
    );

    await user.click(screen.getByRole('button', { name: 'Appearance' }));
    await user.selectOptions(
      screen.getByRole('combobox', { name: 'Code theme' }),
      'theme:terminal-noir'
    );
    expect(onFailure).toHaveBeenCalledOnce();

    await user.selectOptions(
      screen.getByRole('combobox', { name: 'Article theme' }),
      'theme:newsprint'
    );
    expect(applyState).toHaveBeenLastCalledWith({
      markdownTheme: 'newsprint',
      codeTheme: 'fullstack-blue',
      customCssId: ''
    }, false);
  });

  it('keeps custom CSS save single-flight and reports the authoritative result', async () => {
    let resolveSave: ((value: Awaited<ReturnType<AppearancePort['saveCustomCss']>>) => void) | undefined;
    const saveCustomCss = vi.fn().mockImplementation(() => new Promise((resolve) => {
      resolveSave = resolve;
    }));
    const user = userEvent.setup();
    render(
      <AppearanceControls
        bootstrap={bootstrap}
        port={createPort({ saveCustomCss })}
        onFailure={vi.fn()}
        onReady={vi.fn()}
        messageAlertTimer={messageAlertTimer}
        variant="immersive"
      />
    );

    await user.click(screen.getByRole('button', { name: 'Appearance' }));
    await user.click(screen.getByRole('button', { name: 'Create custom theme' }));
    const articleName = await screen.findByRole('textbox', {
      name: 'Article theme name'
    });
    await user.clear(articleName);
    await user.type(articleName, 'New theme');
    const save = screen.getByRole('button', { name: 'Apply theme' });
    await user.click(save);
    await user.click(save);

    expect(saveCustomCss).toHaveBeenCalledTimes(1);
    expect((save as HTMLButtonElement).disabled).toBe(true);

    resolveSave?.({ status: 'failed', code: 'custom-css-save-failed' });
    await screen.findByText('CSS save failed.');
    expect((save as HTMLButtonElement).disabled).toBe(false);
  });

  it('shows an authoritative failure when custom CSS saving throws', async () => {
    const onFailure = vi.fn();
    const user = userEvent.setup();
    render(
      <AppearanceControls
        bootstrap={bootstrap}
        port={createPort({ saveCustomCss: vi.fn().mockRejectedValue(new Error('session-expired')) })}
        onFailure={onFailure}
        onReady={vi.fn()}
        messageAlertTimer={messageAlertTimer}
        variant="immersive"
      />
    );

    await user.click(screen.getByRole('button', { name: 'Appearance' }));
    await user.click(screen.getByRole('button', { name: 'Create custom theme' }));
    await user.click(await screen.findByRole('button', { name: 'Apply theme' }));

    await screen.findByText('CSS save failed.');
    expect(onFailure).toHaveBeenCalledOnce();
  });

  it('coordinates single-open immersive theme listboxes and closes on outside click', async () => {
    const user = userEvent.setup();
    render(
      <div>
        <button type="button">Outside</button>
        <AppearanceControls
          bootstrap={bootstrap}
          port={createPort()}
          onFailure={vi.fn()}
          onReady={vi.fn()}
          messageAlertTimer={messageAlertTimer}
          variant="immersive"
        />
      </div>
    );

    await user.click(screen.getByRole('button', { name: 'Appearance' }));
    const articleSelect = screen.getByRole('button', { name: 'Article theme' });
    const codeSelect = screen.getByRole('button', { name: 'Code theme' });

    await user.click(articleSelect);
    expect(articleSelect.getAttribute('aria-expanded')).toBe('true');
    expect(codeSelect.getAttribute('aria-expanded')).toBe('false');

    await user.click(codeSelect);
    expect(articleSelect.getAttribute('aria-expanded')).toBe('false');
    expect(codeSelect.getAttribute('aria-expanded')).toBe('true');

    await user.click(screen.getByRole('button', { name: 'Outside' }));
    expect(codeSelect.getAttribute('aria-expanded')).toBe('false');
  });

  it('edits the active custom theme in place with strictUpdate and forces preview refresh', async () => {
    const user = userEvent.setup();
    const applyState = vi.fn().mockResolvedValue(true);
    const saveCustomCss = vi.fn().mockResolvedValue({
      status: 'saved',
      snapshot: {
        customCss: [{
          id: 'writer-css',
          articleThemeName: 'Writer Article V2',
          codeThemeName: 'Writer Code',
          css: ':root { --easymde-primary-color: #16A34A; }',
          scopedCss: '.easymde-rendered-content { --easymde-primary-color: #16A34A; }'
        }],
        state: {
          markdownTheme: 'custom',
          codeTheme: 'atom-one-dark',
          customCssId: 'writer-css'
        }
      }
    });
    render(
      <AppearanceControls
        bootstrap={{
          ...bootstrap,
          customCss: [{
            id: 'writer-css',
            articleThemeName: 'Writer Article',
            codeThemeName: 'Writer Code',
            css: ':root { --easymde-primary-color: #3B82F6; }',
            scopedCss: '.easymde-rendered-content { --easymde-primary-color: #3B82F6; }'
          }],
          state: {
            markdownTheme: 'custom',
            codeTheme: 'atom-one-dark',
            customCssId: 'writer-css'
          }
        }}
        port={createPort({ applyState, saveCustomCss })}
        onFailure={vi.fn()}
        onReady={vi.fn()}
        messageAlertTimer={messageAlertTimer}
        variant="immersive"
      />
    );

    await user.click(screen.getByRole('button', { name: 'Appearance' }));
    await user.click(
      screen.getByRole('button', { name: 'Edit current theme: Writer Article' })
    );

    const dialog = await screen.findByRole('dialog', {
      name: 'Edit custom CSS theme'
    });
    const articleName = within(dialog).getByRole('textbox', {
      name: 'Article theme name'
    });
    await user.clear(articleName);
    await user.type(articleName, 'Writer Article V2');
    await user.click(within(dialog).getByRole('button', { name: 'Save changes' }));

    expect(saveCustomCss).toHaveBeenCalledWith(expect.objectContaining({
      id: 'writer-css',
      strictUpdate: true,
      articleThemeName: 'Writer Article V2',
      codeThemeName: 'Writer Code'
    }));
    await waitFor(() => {
      expect(applyState).toHaveBeenCalledWith({
        markdownTheme: 'custom',
        codeTheme: 'atom-one-dark',
        customCssId: 'writer-css'
      }, false);
    });
  });

  it('duplicates a saved theme and deletes the active theme via inline 2-step confirmation', async () => {
    const user = userEvent.setup();
    const deleteCustomCss = vi.fn().mockResolvedValue({
      status: 'deleted',
      customCss: []
    });
    const applyState = vi.fn().mockResolvedValue(true);
    const onNotification = vi.fn();
    render(
      <AppearanceControls
        bootstrap={{
          ...bootstrap,
          state: {
            markdownTheme: 'custom',
            codeTheme: 'atom-one-dark',
            customCssId: 'writer-css'
          }
        }}
        port={createPort({ applyState, deleteCustomCss })}
        onFailure={vi.fn()}
        onNotification={onNotification}
        onReady={vi.fn()}
        messageAlertTimer={messageAlertTimer}
        variant="immersive"
      />
    );

    await user.click(screen.getByRole('button', { name: 'Appearance' }));
    await user.click(
      screen.getByRole('button', { name: 'Duplicate theme: Writer Article' })
    );
    const dupDialog = await screen.findByRole('dialog', {
      name: 'Duplicate custom CSS theme'
    });
    expect(
      (within(dupDialog).getByRole('textbox', {
        name: 'Article theme name'
      }) as HTMLInputElement).value
    ).toBe('Writer Article (Copy)');
    await user.click(within(dupDialog).getByRole('button', { name: 'Cancel' }));

    await user.click(screen.getByRole('button', { name: 'Appearance' }));
    await user.click(
      screen.getByRole('button', { name: 'Delete theme: Writer Article' })
    );
    const confirmGroup = screen.getByRole('group', {
      name: 'Delete "Writer Article"?'
    });
    const cancelButton = within(confirmGroup).getByRole('button', {
      name: 'Cancel'
    });
    const deleteButton = within(confirmGroup).getByRole('button', {
      name: 'Delete'
    });
    expect(document.activeElement).toBe(cancelButton);
    const promptId = confirmGroup.getAttribute('aria-labelledby');
    expect(promptId).toBeTruthy();
    expect(cancelButton.getAttribute('aria-describedby')).toBe(promptId);
    expect(deleteButton.getAttribute('aria-describedby')).toBe(promptId);
    await user.click(deleteButton);

    await waitFor(() => {
      expect(deleteCustomCss).toHaveBeenCalledWith('writer-css');
    });
    await waitFor(() => {
      expect(applyState).toHaveBeenCalledWith({
        markdownTheme: 'default',
        codeTheme: 'atom-one-dark',
        customCssId: ''
      }, false);
    });
    expect(onNotification).toHaveBeenCalledWith(expect.objectContaining({
      id: 'appearance-custom-css',
      type: 'success'
    }));
  });

  it('shows read-only badge and Save as my theme for snapshot fallback custom themes', async () => {
    const user = userEvent.setup();
    render(
      <AppearanceControls
        bootstrap={{
          ...bootstrap,
          customCss: [{
            id: 'snapshot-css',
            articleThemeName: 'Snapshot Article',
            codeThemeName: 'Snapshot Code',
            css: '.snapshot { color: teal; }',
            scopedCss: '.easymde-rendered-content .snapshot { color: teal; }',
            isSnapshotFallback: true
          }],
          state: {
            markdownTheme: 'custom',
            codeTheme: 'atom-one-dark',
            customCssId: 'snapshot-css'
          }
        }}
        port={createPort()}
        onFailure={vi.fn()}
        onReady={vi.fn()}
        messageAlertTimer={messageAlertTimer}
        variant="immersive"
      />
    );

    await user.click(screen.getByRole('button', { name: 'Appearance' }));
    expect(screen.getByText('Read-only snapshot')).not.toBeNull();
    expect(
      screen.queryByRole('button', { name: /^Edit(?: current)? theme\b/i })
    ).toBeNull();

    await user.click(screen.getByRole('button', { name: 'Save as my theme' }));
    const createDialog = await screen.findByRole('dialog', {
      name: 'Create custom CSS theme'
    });
    expect(
      (within(createDialog).getByRole('textbox', {
        name: 'Article theme name'
      }) as HTMLInputElement).value
    ).toBe('Snapshot Article');
    expect(
      readCodeMirrorValue(
        await within(createDialog).findByRole('textbox', {
          name: 'Custom CSS code'
        })
      )
    ).toContain('.snapshot { color: teal; }');
    await user.click(
      within(createDialog).getByRole('button', { name: 'Theme variables' })
    );
    expect(
      within(createDialog).getByText(
        'Direct CSS rules without theme variables.'
      )
    ).not.toBeNull();
  });

  it('keeps expanded code editor focus intact, leaves preview non-tabbable, and reports blocked preview errors', async () => {
    const user = userEvent.setup();
    const previewCustomCss = vi.fn().mockImplementation((css: string) => {
      if (css.includes('@import')) {
        return Promise.resolve({ status: 'invalid', code: 'blocked' });
      }
      if (css.length > 1000) {
        return Promise.resolve({ status: 'invalid', code: 'too-large' });
      }
      return Promise.resolve({ scopedCss: '', status: 'ready' });
    });
    render(
      <AppearanceControls
        bootstrap={bootstrap}
        port={createPort({ previewCustomCss })}
        onFailure={vi.fn()}
        onReady={vi.fn()}
        messageAlertTimer={messageAlertTimer}
        variant="immersive"
      />
    );

    await user.click(screen.getByRole('button', { name: 'Appearance' }));
    await user.click(screen.getByRole('button', { name: 'Create custom theme' }));

    const dialog = await screen.findByRole('dialog', {
      name: 'Create custom CSS theme'
    });
    const preview = dialog.querySelector('.easymde-custom-theme-preview');
    expect(preview).not.toBeNull();
    const previewControls = Array.from(
      preview?.querySelectorAll('a, summary, input') ?? []
    );
    expect(previewControls.length).toBeGreaterThan(0);
    expect(
      previewControls.every((el) => el.getAttribute('tabindex') === '-1')
    ).toBe(true);

    await user.click(
      await screen.findByRole('button', { name: /Custom CSS code/ })
    );
    const expandButton = screen.getByRole('button', {
      name: 'Expand code editor'
    });
    expandButton.focus();
    expect(document.activeElement).toBe(expandButton);
    await user.keyboard('{Enter}');
    const shrinkButton = screen.getByRole('button', {
      name: 'Shrink code editor'
    });
    expect(shrinkButton.getAttribute('aria-expanded')).toBe('true');
    expect(document.activeElement).toBe(shrinkButton);

    const editor = screen.getByRole('textbox', { name: 'Custom CSS code' });
    await user.tab();
    expect(document.activeElement).toBe(
      screen.getByRole('tab', { name: 'Article CSS' })
    );
    await user.tab();
    expect(document.activeElement).toBe(editor);
    updateCodeMirrorValue(editor, '@import url("bad.css");');
    await waitFor(() => {
      expect(screen.getByRole('status').textContent).toBe(
        customCssDialogStrings.previewBlockedError
      );
    });
    expect(
      screen.getByText(customCssDialogStrings.previewInvalidBadge)
    ).not.toBeNull();
  });

  it('applies starter presets cleanly in create mode', async () => {
    const user = userEvent.setup();
    const saveCustomCss = vi.fn().mockResolvedValue({
      status: 'saved',
      snapshot: {
        customCss: bootstrap.customCss,
        state: {
          codeTheme: 'atom-one-dark',
          customCssId: 'dark-slate',
          markdownTheme: 'custom'
        }
      }
    });
    render(
      <AppearanceControls
        bootstrap={bootstrap}
        port={createPort({ saveCustomCss })}
        onFailure={vi.fn()}
        onReady={vi.fn()}
        messageAlertTimer={messageAlertTimer}
        variant="immersive"
      />
    );

    await user.click(screen.getByRole('button', { name: 'Appearance' }));
    await user.click(screen.getByRole('button', { name: 'Create custom theme' }));

    await user.click(
      await screen.findByRole('button', { name: 'Dark Slate' })
    );
    expect(
      (screen.getByRole('textbox', {
        name: 'Primary color'
      }) as HTMLInputElement).value
    ).toBe('#60A5FA');
    await user.click(screen.getByRole('button', { name: 'Apply theme' }));

    expect(saveCustomCss).toHaveBeenCalledWith(expect.objectContaining({
      articleThemeName: 'Dark Slate',
      css: expect.stringContaining('--easymde-primary-color: #60A5FA;')
    }));
  });

  it('closes an open immersive theme listbox on header clicks and Escape regardless of focus', async () => {
    const user = userEvent.setup();
    render(
      <AppearanceControls
        bootstrap={bootstrap}
        port={createPort()}
        onFailure={vi.fn()}
        onReady={vi.fn()}
        immersiveTitle="Theme settings"
        messageAlertTimer={messageAlertTimer}
        variant="immersive"
      />
    );

    await user.click(screen.getByRole('button', { name: 'Appearance' }));
    const articleSelect = screen.getByRole('button', { name: 'Article theme' });

    await user.click(articleSelect);
    expect(screen.getByRole('listbox', { name: 'Article theme' })).not.toBeNull();

    await user.click(screen.getByText('Theme settings'));
    expect(screen.queryByRole('listbox')).toBeNull();
    expect(
      screen.getByRole('dialog', { name: 'Theme settings' }).hidden
    ).toBe(false);

    await user.click(articleSelect);
    expect(screen.getByRole('listbox', { name: 'Article theme' })).not.toBeNull();
    const createButton = screen.getByRole('button', {
      name: 'Create custom theme'
    });
    createButton.focus();
    await user.keyboard('{Escape}');
    expect(screen.queryByRole('listbox')).toBeNull();
    expect(document.activeElement).toBe(articleSelect);
    expect(
      screen.getByRole('dialog', { name: 'Theme settings' }).hidden
    ).toBe(false);
  });

  it('serializes custom theme delete and create/edit mutations cleanly', async () => {
    const user = userEvent.setup();
    let resolveDelete:
      | ((value: Awaited<ReturnType<AppearancePort['deleteCustomCss']>>) => void)
      | undefined;
    const deleteCustomCss = vi.fn().mockImplementation(
      () =>
        new Promise((resolve) => {
          resolveDelete = resolve;
        })
    );
    render(
      <AppearanceControls
        bootstrap={bootstrap}
        port={createPort({ deleteCustomCss })}
        onFailure={vi.fn()}
        onReady={vi.fn()}
        messageAlertTimer={messageAlertTimer}
        variant="immersive"
      />
    );

    await user.click(screen.getByRole('button', { name: 'Appearance' }));
    await user.click(
      screen.getByRole('button', { name: 'Delete theme: Writer Article' })
    );
    await user.click(screen.getByRole('button', { name: 'Delete' }));

    expect(deleteCustomCss).toHaveBeenCalledTimes(1);
    expect(
      (screen.getByRole('button', {
        name: 'Create custom theme'
      }) as HTMLButtonElement).disabled
    ).toBe(true);
    expect(
      (screen.getByRole('button', { name: 'Cancel' }) as HTMLButtonElement)
        .disabled
    ).toBe(true);

    resolveDelete?.({ status: 'deleted', customCss: [] });
    await waitFor(() => {
      expect(
        (screen.getByRole('button', {
          name: 'Create custom theme'
        }) as HTMLButtonElement).disabled
      ).toBe(false);
    });
  });

  it('manages inline delete confirmation focus and preserves newer theme selection when active delete finishes', async () => {
    const user = userEvent.setup();
    let resolveDelete:
      | ((value: Awaited<ReturnType<AppearancePort['deleteCustomCss']>>) => void)
      | undefined;
    let resolveApply: ((value: boolean) => void) | undefined;
    const applyState = vi.fn().mockImplementation(
      () =>
        new Promise<boolean>((resolve) => {
          resolveApply = resolve;
        })
    );
    const deleteCustomCss = vi.fn().mockImplementation(
      () =>
        new Promise((resolve) => {
          resolveDelete = resolve;
        })
    );
    render(
      <AppearanceControls
        bootstrap={{
          ...bootstrap,
          state: {
            markdownTheme: 'custom',
            codeTheme: 'atom-one-dark',
            customCssId: 'writer-css'
          }
        }}
        port={createPort({ applyState, deleteCustomCss })}
        onFailure={vi.fn()}
        onReady={vi.fn()}
        messageAlertTimer={messageAlertTimer}
        variant="immersive"
      />
    );

    await user.click(screen.getByRole('button', { name: 'Appearance' }));
    const deleteRowButton = screen.getByRole('button', {
      name: 'Delete theme: Writer Article'
    });
    await user.click(deleteRowButton);
    const cancelDeleteButton = screen.getByRole('button', { name: 'Cancel' });
    expect(document.activeElement).toBe(cancelDeleteButton);

    await user.click(cancelDeleteButton);
    expect(document.activeElement).toBe(
      screen.getByRole('button', { name: 'Delete theme: Writer Article' })
    );

    await user.click(
      screen.getByRole('button', { name: 'Delete theme: Writer Article' })
    );
    await user.click(screen.getByRole('button', { name: 'Delete' }));

    await user.click(screen.getByRole('button', { name: 'Article theme' }));
    await user.click(screen.getByRole('option', { name: 'Newsprint' }));

    resolveDelete?.({ status: 'deleted', customCss: [] });
    await waitFor(() => {
      expect(applyState).toHaveBeenCalledTimes(1);
    });
    expect(applyState).toHaveBeenCalledWith(
      {
        markdownTheme: 'newsprint',
        codeTheme: 'fullstack-blue',
        customCssId: ''
      },
      false
    );
    resolveApply?.(true);
  });

  it('preserves initialCss verbatim when renaming an existing theme without CSS or variable changes', async () => {
    const user = userEvent.setup();
    const verbatimCss =
      'h1 { color: red; }\n\n:root { --easymde-primary-color: #123456; }\n\np { color: navy; }';
    const saveCustomCss = vi.fn().mockResolvedValue({
      status: 'saved',
      snapshot: {
        customCss: [{
          id: 'writer-css',
          articleThemeName: 'Renamed Article',
          codeThemeName: 'Writer Code',
          css: verbatimCss,
          scopedCss: '.easymde-rendered-content h1 { color: red; }'
        }],
        state: {
          markdownTheme: 'custom',
          codeTheme: 'atom-one-dark',
          customCssId: 'writer-css'
        }
      }
    });
    render(
      <AppearanceControls
        bootstrap={{
          ...bootstrap,
          customCss: [{
            id: 'writer-css',
            articleThemeName: 'Writer Article',
            codeThemeName: 'Writer Code',
            css: verbatimCss,
            scopedCss: '.easymde-rendered-content h1 { color: red; }'
          }],
          state: {
            markdownTheme: 'custom',
            codeTheme: 'atom-one-dark',
            customCssId: 'writer-css'
          }
        }}
        port={createPort({ saveCustomCss })}
        onFailure={vi.fn()}
        onReady={vi.fn()}
        messageAlertTimer={messageAlertTimer}
        variant="immersive"
      />
    );

    await user.click(screen.getByRole('button', { name: 'Appearance' }));
    await user.click(
      screen.getByRole('button', { name: 'Edit current theme: Writer Article' })
    );
    const dialog = await screen.findByRole('dialog', {
      name: 'Edit custom CSS theme'
    });
    const articleName = within(dialog).getByRole('textbox', {
      name: 'Article theme name'
    });
    await user.clear(articleName);
    await user.type(articleName, 'Renamed Article');
    await user.click(within(dialog).getByRole('button', { name: 'Save changes' }));

    expect(saveCustomCss).toHaveBeenCalledWith(expect.objectContaining({
      id: 'writer-css',
      strictUpdate: true,
      articleThemeName: 'Renamed Article',
      css: verbatimCss
    }));
  });

  it('restores legacy raw variable-layer toggle and initial CSS on panel reset in edit and duplicate modes', async () => {
    const user = userEvent.setup();
    const rawCss = 'h1 { color: red; }\n\npre { color: blue; }';
    const saveCustomCss = vi.fn().mockResolvedValue({
      status: 'saved',
      snapshot: {
        customCss: [{
          id: 'writer-css',
          articleThemeName: 'Writer Article',
          codeThemeName: 'Writer Code',
          css: rawCss,
          scopedCss: '.easymde-rendered-content h1 { color: red; }'
        }],
        state: {
          markdownTheme: 'custom',
          codeTheme: 'atom-one-dark',
          customCssId: 'writer-css'
        }
      }
    });

    render(
      <AppearanceControls
        bootstrap={{
          ...bootstrap,
          customCss: [{
            id: 'writer-css',
            articleThemeName: 'Writer Article',
            codeThemeName: 'Writer Code',
            css: rawCss,
            scopedCss: '.easymde-rendered-content h1 { color: red; }'
          }],
          state: {
            markdownTheme: 'custom',
            codeTheme: 'atom-one-dark',
            customCssId: 'writer-css'
          }
        }}
        port={createPort({ saveCustomCss })}
        onFailure={vi.fn()}
        onReady={vi.fn()}
        messageAlertTimer={messageAlertTimer}
        variant="immersive"
      />
    );

    await user.click(screen.getByRole('button', { name: 'Appearance' }));
    await user.click(
      screen.getByRole('button', { name: 'Edit current theme: Writer Article' })
    );
    const editDialog = await screen.findByRole('dialog', {
      name: 'Edit custom CSS theme'
    });
    await user.click(
      within(editDialog).getByRole('button', { name: 'Theme variables' })
    );
    const variableLayerCheckbox = within(editDialog).getByRole('checkbox', {
      name: 'Enable visual variable layer'
    }) as HTMLInputElement;
    expect(variableLayerCheckbox.checked).toBe(false);

    await user.click(variableLayerCheckbox);
    expect(variableLayerCheckbox.checked).toBe(true);

    await user.click(within(editDialog).getByRole('button', { name: 'Reset' }));
    expect(variableLayerCheckbox.checked).toBe(false);

    await user.click(
      within(editDialog).getByRole('button', { name: 'Save changes' })
    );
    expect(saveCustomCss).toHaveBeenCalledWith(expect.objectContaining({
      css: rawCss
    }));

    await waitFor(() => {
      expect(screen.queryByRole('dialog', { name: 'Edit custom CSS theme' })).toBeNull();
    });

    await user.click(screen.getByRole('button', { name: 'Appearance' }));
    await user.click(
      screen.getByRole('button', { name: 'Duplicate theme: Writer Article' })
    );
    const duplicateDialog = await screen.findByRole('dialog', {
      name: 'Duplicate custom CSS theme'
    });
    const editor = within(duplicateDialog).getByRole('textbox', {
      name: 'Custom CSS code'
    });
    updateCodeMirrorValue(editor, 'h1 { color: green; }');
    expect(readCodeMirrorValue(editor)).toBe('h1 { color: green; }');

    await user.click(within(duplicateDialog).getByRole('button', { name: 'Reset' }));
    expect(readCodeMirrorValue(editor)).toBe('h1 { color: red; }');
  });

  it('disables Apply/Save and shows an error notice when legacy raw CSS is cleared to empty', async () => {
    const user = userEvent.setup();
    const saveCustomCss = vi.fn();

    render(
      <AppearanceControls
        bootstrap={{
          ...bootstrap,
          customCss: [{
            id: 'writer-css',
            articleThemeName: 'Writer Article',
            codeThemeName: 'Writer Code',
            css: 'h1 { color: red; }',
            scopedCss: '.easymde-rendered-content h1 { color: red; }'
          }],
          state: {
            markdownTheme: 'custom',
            codeTheme: 'atom-one-dark',
            customCssId: 'writer-css'
          }
        }}
        port={createPort({ saveCustomCss })}
        onFailure={vi.fn()}
        onReady={vi.fn()}
        messageAlertTimer={messageAlertTimer}
        variant="immersive"
      />
    );

    await user.click(screen.getByRole('button', { name: 'Appearance' }));
    await user.click(
      screen.getByRole('button', { name: 'Edit current theme: Writer Article' })
    );
    const dialog = await screen.findByRole('dialog', {
      name: 'Edit custom CSS theme'
    });
    const editor = within(dialog).getByRole('textbox', {
      name: 'Custom CSS code'
    });
    updateCodeMirrorValue(editor, '   \n  ');

    const saveButton = within(dialog).getByRole('button', {
      name: 'Save changes'
    }) as HTMLButtonElement;
    expect(saveButton.disabled).toBe(true);
    expect(within(dialog).getByRole('status').textContent).toBe(
      customCssDialogStrings.customCssCodeHelp
    );
    await user.click(saveButton);
    expect(saveCustomCss).not.toHaveBeenCalled();
  });

  it('clears stale invalid preview status immediately when previewCss changes during debounce', async () => {
    const user = userEvent.setup();
    let resolvePendingValidPreview:
      | ((value: { scopedCss: string; status: 'ready' }) => void)
      | undefined;
    const previewCustomCss = vi.fn().mockImplementation((css: string) => {
      if (css.includes('@import')) {
        return Promise.resolve({ status: 'invalid', code: 'blocked' });
      }
      if (css.includes('color: navy')) {
        return new Promise((resolve) => {
          resolvePendingValidPreview = resolve;
        });
      }
      return Promise.resolve({ scopedCss: '', status: 'ready' });
    });

    render(
      <AppearanceControls
        bootstrap={bootstrap}
        port={createPort({ previewCustomCss })}
        onFailure={vi.fn()}
        onReady={vi.fn()}
        messageAlertTimer={messageAlertTimer}
        variant="immersive"
      />
    );

    await user.click(screen.getByRole('button', { name: 'Appearance' }));
    await user.click(screen.getByRole('button', { name: 'Create custom theme' }));
    const dialog = await screen.findByRole('dialog', {
      name: 'Create custom CSS theme'
    });
    await user.click(within(dialog).getByRole('button', { name: /^Custom CSS code/u }));
    const editor = within(dialog).getByRole('textbox', { name: 'Custom CSS code' });

    updateCodeMirrorValue(editor, '@import url("bad.css");');
    await waitFor(() => {
      expect(within(dialog).getByText(customCssDialogStrings.previewInvalidBadge)).not.toBeNull();
    });
    const applyButton = within(dialog).getByRole('button', {
      name: 'Apply theme'
    }) as HTMLButtonElement;
    expect(applyButton.disabled).toBe(true);

    updateCodeMirrorValue(editor, 'p { color: navy; }');
    expect(within(dialog).queryByText(customCssDialogStrings.previewInvalidBadge)).toBeNull();
    expect(applyButton.disabled).toBe(false);
    resolvePendingValidPreview?.({ scopedCss: '', status: 'ready' });
  });

  it('surfaces themeApplyFailed error instead of themeDeleted when fallback applyState returns false after active DELETE', async () => {
    const user = userEvent.setup();
    const onNotification = vi.fn();
    render(
      <AppearanceControls
        bootstrap={{
          ...bootstrap,
          state: {
            markdownTheme: 'custom',
            codeTheme: 'atom-one-dark',
            customCssId: 'writer-css'
          }
        }}
        port={createPort({
          applyState: vi.fn().mockResolvedValue(false),
          deleteCustomCss: vi.fn().mockResolvedValue({
            status: 'deleted',
            customCss: []
          })
        })}
        onFailure={vi.fn()}
        onNotification={onNotification}
        onReady={vi.fn()}
        messageAlertTimer={messageAlertTimer}
        variant="immersive"
      />
    );

    await user.click(screen.getByRole('button', { name: 'Appearance' }));
    await user.click(screen.getByRole('button', { name: 'Delete theme: Writer Article' }));
    await user.click(screen.getByRole('button', { name: 'Delete' }));

    await waitFor(() => {
      expect(onNotification).toHaveBeenCalledWith({
        id: 'appearance-custom-css',
        message: bootstrap.strings.themeApplyFailed,
        type: 'error'
      });
    });
    expect(onNotification).not.toHaveBeenCalledWith(expect.objectContaining({
      message: bootstrap.strings.themeDeleted
    }));
  });

  it('offers Save as new after a 404 not-found save error while keeping Save changes strict', async () => {
    const user = userEvent.setup();
    const saveCustomCss = vi
      .fn()
      .mockResolvedValueOnce({ code: 'not-found', status: 'failed' })
      .mockResolvedValueOnce({ code: 'not-found', status: 'failed' })
      .mockResolvedValueOnce({
        status: 'saved',
        snapshot: {
          customCss: [{
            id: 'recreated-css',
            articleThemeName: 'Recovered Article',
            codeThemeName: 'Writer Code',
            css: '.note { color: navy; }',
            scopedCss: '.easymde-rendered-content .note { color: navy; }'
          }],
          state: {
            codeTheme: 'atom-one-dark',
            customCssId: 'recreated-css',
            markdownTheme: 'custom'
          }
        }
      });

    render(
      <AppearanceControls
        bootstrap={bootstrap}
        port={createPort({ saveCustomCss })}
        onFailure={vi.fn()}
        onReady={vi.fn()}
        messageAlertTimer={messageAlertTimer}
        variant="immersive"
      />
    );

    await user.click(screen.getByRole('button', { name: 'Appearance' }));
    await user.click(screen.getByRole('button', { name: 'Edit theme: Writer Article' }));
    const dialog = await screen.findByRole('dialog', {
      name: 'Edit custom CSS theme'
    });
    const articleNameInput = within(dialog).getByLabelText('Article theme name');
    await user.clear(articleNameInput);
    await user.type(articleNameInput, 'Recovered Article');

    await user.click(within(dialog).getByRole('button', { name: 'Save changes' }));
    expect(saveCustomCss).toHaveBeenNthCalledWith(1, expect.objectContaining({
      articleThemeName: 'Recovered Article',
      id: 'writer-css',
      strictUpdate: true
    }));

    const saveAsNewButton = await within(dialog).findByRole('button', {
      name: 'Save as new'
    });
    // Dismissing the error banner keeps Save as new available.
    const alert = within(dialog).getByRole('alert');
    await user.click(within(alert).getByRole('button', { name: 'Close' }));
    expect(within(dialog).getByRole('button', { name: 'Save as new' })).toBe(
      saveAsNewButton
    );

    // Retrying Save changes still submits strictUpdate with the edited ID.
    await user.click(within(dialog).getByRole('button', { name: 'Save changes' }));
    expect(saveCustomCss).toHaveBeenNthCalledWith(2, expect.objectContaining({
      id: 'writer-css',
      strictUpdate: true
    }));

    // Save as new submits without the deleted ID or strictUpdate.
    await user.click(within(dialog).getByRole('button', { name: 'Save as new' }));
    expect(saveCustomCss).toHaveBeenNthCalledWith(3, {
      articleThemeName: 'Recovered Article',
      codeThemeName: 'Writer Code',
      css: '.note { color: navy; }',
      id: ''
    });
    await waitFor(() => {
      expect(screen.queryByRole('dialog', { name: 'Edit custom CSS theme' })).toBeNull();
    });
  });

  it('groups custom and snapshot themes in ARIA role=group sections inside ImmersiveThemeSelect', async () => {
    const user = userEvent.setup();
    render(
      <AppearanceControls
        bootstrap={{
          ...bootstrap,
          customCss: [
            ...bootstrap.customCss,
            {
              id: 'snapshot-css',
              articleThemeName: 'Snapshot Article',
              codeThemeName: 'Snapshot Code',
              css: '.snapshot { color: teal; }',
              scopedCss: '.easymde-rendered-content .snapshot { color: teal; }',
              isSnapshotFallback: true
            }
          ]
        }}
        port={createPort()}
        onFailure={vi.fn()}
        onReady={vi.fn()}
        messageAlertTimer={messageAlertTimer}
        variant="immersive"
      />
    );

    await user.click(screen.getByRole('button', { name: 'Appearance' }));
    await user.click(screen.getByRole('button', { name: 'Article theme' }));
    const listbox = screen.getByRole('listbox', { name: 'Article theme' });

    const customGroup = within(listbox).getByRole('group', {
      name: 'My custom themes'
    });
    expect(within(customGroup).getByRole('option', { name: 'Writer Article' })).not.toBeNull();
    expect(within(customGroup).queryByRole('option', { name: 'Snapshot Article' })).toBeNull();

    const snapshotGroup = within(listbox).getByRole('group', {
      name: 'Read-only snapshot'
    });
    expect(within(snapshotGroup).getByRole('option', { name: 'Snapshot Article' })).not.toBeNull();
  });

  it('restores focus to neighbor or Create button on confirmed delete and to Delete on failure', async () => {
    const user = userEvent.setup();
    const deleteCustomCss = vi
      .fn()
      .mockResolvedValueOnce({ code: 'custom-css-delete-failed', status: 'failed' })
      .mockResolvedValueOnce({
        status: 'deleted',
        customCss: [{
          id: 'second-css',
          articleThemeName: 'Second Article',
          codeThemeName: 'Second Code',
          css: '.second { color: teal; }',
          scopedCss: '.easymde-rendered-content .second { color: teal; }'
        }]
      })
      .mockResolvedValueOnce({
        status: 'deleted',
        customCss: []
      });

    render(
      <AppearanceControls
        bootstrap={{
          ...bootstrap,
          customCss: [
            ...bootstrap.customCss,
            {
              id: 'second-css',
              articleThemeName: 'Second Article',
              codeThemeName: 'Second Code',
              css: '.second { color: teal; }',
              scopedCss: '.easymde-rendered-content .second { color: teal; }'
            }
          ]
        }}
        port={createPort({ deleteCustomCss })}
        onFailure={vi.fn()}
        onReady={vi.fn()}
        messageAlertTimer={messageAlertTimer}
        variant="immersive"
      />
    );

    await user.click(screen.getByRole('button', { name: 'Appearance' }));

    // Failed delete restores focus to the original row's Delete button.
    await user.click(screen.getByRole('button', { name: 'Delete theme: Writer Article' }));
    await user.click(screen.getByRole('button', { name: 'Delete' }));
    await waitFor(() => {
      expect(document.activeElement).toBe(
        screen.getByRole('button', { name: 'Delete theme: Writer Article' })
      );
    });

    // Successful delete of first row moves focus to neighboring row.
    await user.click(screen.getByRole('button', { name: 'Delete theme: Writer Article' }));
    await user.click(screen.getByRole('button', { name: 'Delete' }));
    await waitFor(() => {
      expect(document.activeElement).toBe(
        screen.getByRole('button', { name: 'Second Article' })
      );
    });

    // Deleting the last remaining row moves focus to Create custom theme.
    await user.click(screen.getByRole('button', { name: 'Delete theme: Second Article' }));
    await user.click(screen.getByRole('button', { name: 'Delete' }));
    await waitFor(() => {
      expect(document.activeElement).toBe(
        screen.getByRole('button', { name: 'Create custom theme' })
      );
    });
  });

  it('carries an explicit pending code theme choice into default fallback when active custom theme is deleted first', async () => {
    const user = userEvent.setup();
    let resolveDelete:
      | ((value: Awaited<ReturnType<AppearancePort['deleteCustomCss']>>) => void)
      | undefined;
    let resolveFirstApply: ((value: boolean) => void) | undefined;
    const applyState = vi
      .fn()
      .mockImplementationOnce(
        () =>
          new Promise<boolean>((resolve) => {
            resolveFirstApply = resolve;
          })
      )
      .mockResolvedValue(true);
    const deleteCustomCss = vi.fn().mockImplementation(
      () =>
        new Promise((resolve) => {
          resolveDelete = resolve;
        })
    );

    render(
      <AppearanceControls
        bootstrap={{
          ...bootstrap,
          state: {
            markdownTheme: 'custom',
            codeTheme: 'atom-one-dark',
            customCssId: 'writer-css'
          }
        }}
        port={createPort({ applyState, deleteCustomCss })}
        onFailure={vi.fn()}
        onReady={vi.fn()}
        messageAlertTimer={messageAlertTimer}
        variant="immersive"
      />
    );

    await user.click(screen.getByRole('button', { name: 'Appearance' }));
    await user.click(screen.getByRole('button', { name: 'Delete theme: Writer Article' }));
    await user.click(screen.getByRole('button', { name: 'Delete' }));

    await user.click(screen.getByRole('button', { name: 'Code theme' }));
    await user.click(screen.getByRole('option', { name: 'GitHub' }));

    resolveDelete?.({ status: 'deleted', customCss: [] });
    await waitFor(() => {
      expect(applyState).toHaveBeenLastCalledWith(
        {
          markdownTheme: 'default',
          codeTheme: 'github',
          customCssId: ''
        },
        true
      );
    });
    resolveFirstApply?.(false);
  });

  it('closes ImmersiveThemeSelect listbox on Tab/Shift+Tab and when scrolling the panel body hides the trigger', async () => {
    const user = userEvent.setup();
    render(
      <AppearanceControls
        bootstrap={bootstrap}
        port={createPort()}
        onFailure={vi.fn()}
        onReady={vi.fn()}
        messageAlertTimer={messageAlertTimer}
        variant="immersive"
      />
    );

    await user.click(screen.getByRole('button', { name: 'Appearance' }));
    const articleSelect = screen.getByRole('button', { name: 'Article theme' });
    const codeSelect = screen.getByRole('button', { name: 'Code theme' });

    // Shift+Tab from open listbox option returns focus to trigger and closes listbox.
    await user.click(articleSelect);
    expect(screen.getByRole('listbox', { name: 'Article theme' })).not.toBeNull();
    await user.tab({ shift: true });
    expect(screen.queryByRole('listbox')).toBeNull();
    expect(document.activeElement).toBe(articleSelect);

    // Tab from open listbox option closes listbox and advances focus to Code theme trigger.
    await user.click(articleSelect);
    expect(screen.getByRole('listbox', { name: 'Article theme' })).not.toBeNull();
    await user.tab();
    expect(screen.queryByRole('listbox')).toBeNull();
    expect(document.activeElement).toBe(codeSelect);

    // Scrolling the panel body so the trigger leaves the scrollport closes the fixed listbox.
    await user.click(articleSelect);
    const listbox = screen.getByRole('listbox', { name: 'Article theme' });
    const panelBody = articleSelect.closest('.easymde-immersive-theme-panel-body');
    if (!(panelBody instanceof HTMLElement)) {
      throw new Error('panel-body-missing');
    }
    vi.spyOn(articleSelect, 'getBoundingClientRect').mockReturnValue(
      DOMRect.fromRect({ x: 20, y: 10, width: 200, height: 38 })
    );
    vi.spyOn(panelBody, 'getBoundingClientRect').mockReturnValue(
      DOMRect.fromRect({ x: 0, y: 60, width: 316, height: 280 })
    );
    fireEvent.scroll(panelBody);
    expect(screen.queryByRole('listbox')).toBeNull();
    expect(listbox.isConnected).toBe(false);
    expect(document.activeElement).toBe(articleSelect);
  });

  it('reconciles edited legacy :root variables in Save output and restores them on Reset', async () => {
    const user = userEvent.setup();
    const legacyCss = ':root {\n  --easymde-primary-color: #123456;\n  --brand: 4px;\n}\n\n.note { color: var(--easymde-primary-color); }';
    const legacyItem = {
      id: 'legacy-css',
      articleThemeName: 'Legacy Article',
      codeThemeName: 'Legacy Code',
      css: legacyCss,
      scopedCss: ''
    };
    const saveCustomCss = vi.fn().mockResolvedValue({
      status: 'saved',
      snapshot: {
        customCss: [legacyItem],
        state: bootstrap.state
      }
    });

    render(
      <AppearanceControls
        bootstrap={{
          ...bootstrap,
          customCss: [legacyItem]
        }}
        port={createPort({ saveCustomCss })}
        onFailure={vi.fn()}
        onReady={vi.fn()}
        messageAlertTimer={messageAlertTimer}
        variant="immersive"
      />
    );

    await user.click(screen.getByRole('button', { name: 'Appearance' }));
    await user.click(
      screen.getByRole('button', { name: 'Edit theme: Legacy Article' })
    );
    const dialog = await screen.findByRole('dialog', {
      name: 'Edit custom CSS theme'
    });
    await user.click(
      within(dialog).getByRole('button', { name: /Theme variables/ })
    );
    const primaryInput = within(dialog).getByRole('textbox', {
      name: 'Primary color'
    }) as HTMLInputElement;
    fireEvent.change(primaryInput, { target: { value: '#654321' } });
    await user.click(
      within(dialog).getByRole('button', { name: 'Save changes' })
    );

    await waitFor(() => {
      expect(saveCustomCss).toHaveBeenCalledTimes(1);
    });
    const savedCss = saveCustomCss.mock.calls[0]?.[0]?.css as string;
    expect(savedCss).toContain('--easymde-primary-color: #654321;');
    expect(savedCss).not.toContain('--easymde-primary-color: #123456;');
    expect(savedCss).toContain('--brand: 4px;');

    await user.click(screen.getByRole('button', { name: 'Appearance' }));
    await user.click(
      screen.getByRole('button', { name: 'Edit theme: Legacy Article' })
    );
    const resetDialog = await screen.findByRole('dialog', {
      name: 'Edit custom CSS theme'
    });
    await user.click(
      within(resetDialog).getByRole('button', { name: /Theme variables/ })
    );
    fireEvent.change(
      within(resetDialog).getByRole('textbox', { name: 'Primary color' }),
      { target: { value: '#654321' } }
    );
    await user.click(within(resetDialog).getByRole('button', { name: 'Reset' }));
    await user.click(
      within(resetDialog).getByRole('button', { name: 'Save changes' })
    );
    await waitFor(() => {
      expect(saveCustomCss).toHaveBeenCalledTimes(2);
    });
    expect(saveCustomCss.mock.calls[1]?.[0]?.css).toBe(legacyCss);
  });

  it('rejects oversized drafts client-side without calling preview, disables Save, and keeps editor editable', async () => {
    const user = userEvent.setup();
    const previewCustomCss = vi.fn().mockResolvedValue({
      scopedCss: '',
      status: 'ready'
    });

    render(
      <AppearanceControls
        bootstrap={bootstrap}
        port={createPort({ previewCustomCss })}
        onFailure={vi.fn()}
        onReady={vi.fn()}
        messageAlertTimer={messageAlertTimer}
        variant="immersive"
      />
    );

    await user.click(screen.getByRole('button', { name: 'Appearance' }));
    await user.click(screen.getByRole('button', { name: 'Create custom theme' }));
    const dialog = await screen.findByRole('dialog', {
      name: 'Create custom CSS theme'
    });
    await user.click(
      within(dialog).getByRole('button', { name: /Custom CSS code/ })
    );
    previewCustomCss.mockClear();

    const editor = within(dialog).getByRole('textbox', {
      name: 'Custom CSS code'
    });
    const oversized = '.a{color:red}'.repeat(3000);
    updateCodeMirrorValue(editor, oversized);

    expect(within(dialog).getByRole('status').textContent).toBe(
      customCssDialogStrings.previewTooLargeError
    );
    expect(
      within(dialog).getByText(customCssDialogStrings.previewInvalidBadge)
    ).not.toBeNull();
    expect(
      (
        within(dialog).getByRole('button', {
          name: 'Apply theme'
        }) as HTMLButtonElement
      ).disabled
    ).toBe(true);
    expect(editor.getAttribute('contenteditable')).toBe('true');

    await new Promise((resolve) => setTimeout(resolve, 250));
    expect(previewCustomCss).not.toHaveBeenCalled();

    updateCodeMirrorValue(editor, '.ok { color: green; }');
    await waitFor(() => {
      expect(previewCustomCss).toHaveBeenCalled();
    });
  });

  it('cancels default mousedown, auxclick, and click on preview interactive elements', async () => {
    const user = userEvent.setup();
    render(
      <AppearanceControls
        bootstrap={bootstrap}
        port={createPort()}
        onFailure={vi.fn()}
        onReady={vi.fn()}
        messageAlertTimer={messageAlertTimer}
        variant="immersive"
      />
    );

    await user.click(screen.getByRole('button', { name: 'Appearance' }));
    await user.click(screen.getByRole('button', { name: 'Create custom theme' }));
    const dialog = await screen.findByRole('dialog', {
      name: 'Create custom CSS theme'
    });
    const previewLink = dialog.querySelector('#preview-link');
    if (!(previewLink instanceof HTMLAnchorElement)) {
      throw new Error('preview-link-missing');
    }

    for (const type of ['mousedown', 'auxclick', 'click'] as const) {
      const event = new MouseEvent(type, { bubbles: true, cancelable: true });
      previewLink.dispatchEvent(event);
      expect(event.defaultPrevented).toBe(true);
    }
  });

  it('escapes $ replacement patterns in delete confirm prompt and keeps manual CodeMirror :root edits over prior visual edits', async () => {
    const user = userEvent.setup();
    const legacyCss = ':root {\n  --easymde-primary-color: #123456;\n}\n\n.note { color: var(--easymde-primary-color); }';
    const saveCustomCss = vi.fn().mockResolvedValue({
      status: 'saved',
      snapshot: {
        customCss: bootstrap.customCss,
        state: bootstrap.state
      }
    });

    render(
      <AppearanceControls
        bootstrap={{
          ...bootstrap,
          customCss: [{
            id: 'dollar-css',
            articleThemeName: 'Price $& Tax',
            codeThemeName: 'Dollar Code',
            css: legacyCss,
            scopedCss: ''
          }]
        }}
        port={createPort({ saveCustomCss })}
        onFailure={vi.fn()}
        onReady={vi.fn()}
        messageAlertTimer={messageAlertTimer}
        variant="immersive"
      />
    );

    await user.click(screen.getByRole('button', { name: 'Appearance' }));
    await user.click(
      screen.getByRole('button', { name: 'Delete theme: Price $& Tax' })
    );
    expect(
      screen.getByRole('group', { name: 'Delete "Price $& Tax"?' })
    ).not.toBeNull();
    await user.click(screen.getByRole('button', { name: 'Cancel' }));

    await user.click(
      screen.getByRole('button', { name: 'Edit theme: Price $& Tax' })
    );
    const dialog = await screen.findByRole('dialog', {
      name: 'Edit custom CSS theme'
    });
    await user.click(
      within(dialog).getByRole('button', { name: /Theme variables/ })
    );
    fireEvent.change(
      within(dialog).getByRole('textbox', { name: 'Primary color' }),
      { target: { value: '#654321' } }
    );
    await user.click(
      within(dialog).getByRole('button', { name: /Custom CSS code/ })
    );
    const editor = within(dialog).getByRole('textbox', {
      name: 'Custom CSS code'
    });
    updateCodeMirrorValue(
      editor,
      ':root {\n  --easymde-primary-color: #ABCDEF;\n}\n\n.note { color: var(--easymde-primary-color); }'
    );
    await user.click(
      within(dialog).getByRole('button', { name: 'Save changes' })
    );

    await waitFor(() => {
      expect(saveCustomCss).toHaveBeenCalledTimes(1);
    });
    const savedCss = saveCustomCss.mock.calls[0]?.[0]?.css as string;
    const manualIndex = savedCss.lastIndexOf('--easymde-primary-color: #ABCDEF;');
    const visualIndex = savedCss.lastIndexOf('--easymde-primary-color: #654321;');
    expect(manualIndex).toBeGreaterThan(-1);
    expect(manualIndex).toBeGreaterThan(visualIndex);
  });

  it('rejects combined split-pane drafts exceeding 30,000 bytes even when each pane is under 30,000 bytes', async () => {
    const user = userEvent.setup();
    const previewCustomCss = vi.fn().mockResolvedValue({
      scopedCss: '',
      status: 'ready'
    });

    render(
      <AppearanceControls
        bootstrap={bootstrap}
        port={createPort({ previewCustomCss })}
        onFailure={vi.fn()}
        onReady={vi.fn()}
        messageAlertTimer={messageAlertTimer}
        variant="immersive"
      />
    );

    await user.click(screen.getByRole('button', { name: 'Appearance' }));
    await user.click(screen.getByRole('button', { name: 'Create custom theme' }));
    const dialog = await screen.findByRole('dialog', {
      name: 'Create custom CSS theme'
    });
    await user.click(
      within(dialog).getByRole('button', { name: /Custom CSS code/ })
    );
    previewCustomCss.mockClear();

    const chunk20k = '.a{color:red}'.repeat(1666); // ~19,992 bytes < 30KB
    updateCodeMirrorValue(
      within(dialog).getByRole('textbox', { name: 'Custom CSS code' }),
      chunk20k
    );
    await user.click(within(dialog).getByRole('tab', { name: 'Code CSS' }));
    for (const [css] of previewCustomCss.mock.calls) {
      expect(new TextEncoder().encode(String(css)).length).toBeLessThanOrEqual(
        30_000
      );
    }
    previewCustomCss.mockClear();
    updateCodeMirrorValue(
      within(dialog).getByRole('textbox', { name: 'Custom CSS code' }),
      chunk20k.replace(/\.a/g, 'pre')
    );

    expect(within(dialog).getByRole('status').textContent).toBe(
      customCssDialogStrings.previewTooLargeError
    );
    expect(
      (
        within(dialog).getByRole('button', {
          name: 'Apply theme'
        }) as HTMLButtonElement
      ).disabled
    ).toBe(true);
    await new Promise((resolve) => setTimeout(resolve, 250));
    expect(previewCustomCss).not.toHaveBeenCalled();
  });

  it('sets fallback preview variables on the preview wrapper instead of inline on .easymde-custom-theme-preview', async () => {
    const user = userEvent.setup();
    render(
      <AppearanceControls
        bootstrap={bootstrap}
        port={createPort()}
        onFailure={vi.fn()}
        onReady={vi.fn()}
        messageAlertTimer={messageAlertTimer}
        variant="immersive"
      />
    );

    await user.click(screen.getByRole('button', { name: 'Appearance' }));
    await user.click(screen.getByRole('button', { name: 'Create custom theme' }));
    const dialog = await screen.findByRole('dialog', {
      name: 'Create custom CSS theme'
    });
    const preview = dialog.querySelector<HTMLElement>(
      '.easymde-custom-theme-preview'
    );
    expect(preview).not.toBeNull();
    expect(preview?.style.getPropertyValue('--easymde-primary-color')).toBe('');
    expect(
      preview?.parentElement?.style.getPropertyValue('--easymde-primary-color')
    ).toBe('#3B82F6');
  });

  it('keeps listbox focusable when the currently focused custom option is removed while open', async () => {
    const user = userEvent.setup();
    const initialOptions = [
      { id: 'default', label: 'Default', swatch: '#1d2327' },
      {
        group: 'custom' as const,
        id: 'custom:alpha',
        label: 'Alpha',
        swatch: '#123456'
      },
      {
        group: 'custom' as const,
        id: 'custom:beta',
        label: 'Beta',
        swatch: '#654321'
      }
    ];
    const { rerender } = render(
      <ImmersiveThemeSelect
        customGroupLabel="Custom themes"
        label="Article theme"
        onChange={vi.fn()}
        options={initialOptions}
        value="default"
      />
    );

    await user.click(screen.getByRole('button', { name: 'Article theme' }));
    const alphaOption = screen.getByRole('option', { name: 'Alpha' });
    await user.keyboard('{ArrowDown}');
    expect(document.activeElement).toBe(alphaOption);

    rerender(
      <ImmersiveThemeSelect
        customGroupLabel="Custom themes"
        label="Article theme"
        onChange={vi.fn()}
        options={initialOptions.filter((option) => option.id !== 'custom:alpha')}
        value="default"
      />
    );

    const defaultOption = screen.getByRole('option', { name: 'Default' });
    await waitFor(() => {
      expect(defaultOption.getAttribute('tabindex')).toBe('0');
      expect(document.activeElement).toBe(defaultOption);
    });
  });

  it('includes vertical border thickness in border-box listbox maxHeight so short menus do not clip', async () => {
    const user = userEvent.setup();
    render(
      <ImmersiveThemeSelect
        label="Article theme"
        onChange={vi.fn()}
        options={[
          { id: 'default', label: 'Default', swatch: '#1d2327' },
          { id: 'newsprint', label: 'Newsprint', swatch: '#3c70c6' }
        ]}
        value="default"
      />
    );

    await user.click(screen.getByRole('button', { name: 'Article theme' }));
    const listbox = screen.getByRole('listbox', { name: 'Article theme' });
    Object.defineProperty(listbox, 'scrollHeight', {
      configurable: true,
      value: 104
    });
    Object.defineProperty(listbox, 'clientHeight', {
      configurable: true,
      value: 104
    });
    Object.defineProperty(listbox, 'offsetHeight', {
      configurable: true,
      value: 106
    });
    fireEvent(window, new Event('resize'));

    await waitFor(() => {
      expect(listbox.style.maxHeight).toBe('106px');
    });
  });

  it('does not emit themeApplyFailed when AppearanceControls unmounts while a successful save apply is pending, but still reports real post-unmount apply failures', async () => {
    const user = userEvent.setup();
    let resolveApplySuccess: ((applied: boolean) => void) | undefined;
    const onNotificationSuccess = vi.fn();
    const savedItem = {
      articleThemeName: 'Remount Theme',
      codeThemeName: 'Remount Code',
      css: '.remount { color: teal; }',
      id: 'remount-theme',
      scopedCss: '.easymde-rendered-content .remount { color: teal; }'
    };
    const saveCustomCss = vi.fn().mockResolvedValue({
      item: savedItem,
      snapshot: {
        customCss: [savedItem],
        state: {
          codeTheme: 'atom-one-dark',
          customCssId: 'remount-theme',
          markdownTheme: 'custom'
        }
      },
      status: 'saved' as const
    });
    const applyStateSuccess = vi.fn(
      () =>
        new Promise<boolean>((resolve) => {
          resolveApplySuccess = resolve;
        })
    );

    const first = render(
      <AppearanceControls
        bootstrap={bootstrap}
        port={createPort({ applyState: applyStateSuccess, saveCustomCss })}
        onFailure={vi.fn()}
        onNotification={onNotificationSuccess}
        onReady={vi.fn()}
        messageAlertTimer={messageAlertTimer}
        variant="immersive"
      />
    );
    await user.click(screen.getByRole('button', { name: 'Appearance' }));
    await user.click(screen.getByRole('button', { name: 'Create custom theme' }));
    const dialog1 = await screen.findByRole('dialog', {
      name: 'Create custom CSS theme'
    });
    await user.click(within(dialog1).getByRole('button', { name: 'Apply theme' }));
    await waitFor(() => {
      expect(applyStateSuccess).toHaveBeenCalledTimes(1);
    });
    first.unmount();
    await act(async () => {
      resolveApplySuccess?.(true);
    });
    await waitFor(() => {
      expect(onNotificationSuccess).toHaveBeenCalledWith({
        id: 'appearance-custom-css',
        message: bootstrap.strings.cssSaved,
        type: 'success'
      });
    });

    let resolveApplyFailure: ((applied: boolean) => void) | undefined;
    const onNotificationFailure = vi.fn();
    const applyStateFailure = vi.fn(
      () =>
        new Promise<boolean>((resolve) => {
          resolveApplyFailure = resolve;
        })
    );
    const second = render(
      <AppearanceControls
        bootstrap={bootstrap}
        port={createPort({ applyState: applyStateFailure, saveCustomCss })}
        onFailure={vi.fn()}
        onNotification={onNotificationFailure}
        onReady={vi.fn()}
        messageAlertTimer={messageAlertTimer}
        variant="immersive"
      />
    );
    await user.click(screen.getByRole('button', { name: 'Appearance' }));
    await user.click(screen.getByRole('button', { name: 'Create custom theme' }));
    const dialog2 = await screen.findByRole('dialog', {
      name: 'Create custom CSS theme'
    });
    await user.click(within(dialog2).getByRole('button', { name: 'Apply theme' }));
    await waitFor(() => {
      expect(applyStateFailure).toHaveBeenCalledTimes(1);
    });
    second.unmount();
    await act(async () => {
      resolveApplyFailure?.(false);
    });
    await waitFor(() => {
      expect(onNotificationFailure).toHaveBeenCalledWith({
        id: 'appearance-custom-css',
        message: bootstrap.strings.themeApplyFailed,
        type: 'error'
      });
    });
  });

  it('clears the preview style element and marks preview unavailable when client-side scoping fails', async () => {
    const user = userEvent.setup();
    const previewCustomCss = vi.fn().mockResolvedValue({
      scopedCss: '.easymde-immersive-workspace__custom-css-preview-content p { color: red; }',
      status: 'ready' as const
    });
    const insertRuleSpy = vi
      .spyOn(CSSStyleSheet.prototype, 'insertRule')
      .mockImplementation(() => {
        throw new Error('synthetic-preview-scope-failure');
      });

    try {
      render(
        <AppearanceControls
          bootstrap={bootstrap}
          port={createPort({ previewCustomCss })}
          onFailure={vi.fn()}
          onReady={vi.fn()}
          messageAlertTimer={messageAlertTimer}
          variant="immersive"
        />
      );

      await user.click(screen.getByRole('button', { name: 'Appearance' }));
      await user.click(
        screen.getByRole('button', { name: 'Create custom theme' })
      );
      const dialog = await screen.findByRole('dialog', {
        name: 'Create custom CSS theme'
      });

      await waitFor(() => {
        expect(previewCustomCss).toHaveBeenCalled();
      });
      await waitFor(() => {
        expect(within(dialog).getByRole('status').textContent).toBe(
          customCssDialogStrings.previewUnavailable
        );
      });
      const styleElement = dialog.querySelector('style');
      expect(styleElement?.textContent ?? '').toBe('');
    } finally {
      insertRuleSpy.mockRestore();
    }
  });
});
