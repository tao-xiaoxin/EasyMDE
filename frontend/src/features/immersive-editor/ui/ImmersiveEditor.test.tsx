import { act, fireEvent, render, screen, waitFor } from '@testing-library/react';
import {
  createElement,
  startTransition,
  Suspense
} from '@wordpress/element';
import type { ImmersiveEnvironmentPort } from '../../../contracts/ports/immersive-environment-port';
import type { ImmersiveI18nPort } from '../../../contracts/ports/immersive-i18n-port';
import type { ImmersivePreferencesPort } from '../../../contracts/ports/immersive-preferences-port';
import type { GeneralSettings } from '../../../contracts/settings-center-settings';
import { createBrowserImmersiveEnvironment } from '../../../integrations/browser/immersive/create-browser-immersive-environment';
import type { EditorDocumentSession } from '../../document-source/editor-document-session';
import { createWechatCopyStatusStore } from '../../wechat-export/wechat-copy-status';
import { afterEach, describe, expect, it, vi } from 'vitest';

import {
  ImmersiveEditor,
  useImmersiveDocumentDerivations
} from './ImmersiveEditor';
import type { ImmersiveStrings } from './immersive-editor-ui-types';

const scheduleDerivation = (callback: () => void, delay: number) => {
  const timer = window.setTimeout(callback, delay);
  return () => window.clearTimeout(timer);
};

function DerivationProbe({
  markdown,
  schedule = scheduleDerivation
}: Readonly<{
  markdown: string;
  schedule?: (callback: () => void, delay: number) => () => void;
}>) {
  const { outline, stats } = useImmersiveDocumentDerivations(
    markdown,
    schedule
  );
  return (
    <div>
      <output data-testid="canonical">{markdown}</output>
      <output data-testid="characters">{stats.characters}</output>
      <output data-testid="headings">{outline.length}</output>
      <output data-testid="outline">
        {outline.map((item) => item.text).join('|')}
      </output>
    </div>
  );
}

function createImmersiveEditorFixture(initial: string, viewportWidth = 1280) {
  let documentSnapshot = { savedValue: initial, value: initial };
  let currentViewportWidth = viewportWidth;
  let currentActiveElement: HTMLElement | null = null;
  let documentListener: (() => void) | null = null;
  let stringReadSuspension: Promise<void> | null = null;
  let stringReadSuspensionCount = 0;
  const resizeListeners = new Set<() => void>();
  const getValue = vi.fn(() => initial);
  const documentSubscribe = vi.fn((listener: () => void) => {
    documentListener = listener;
    return () => {
      if (documentListener === listener) documentListener = null;
    };
  });
  const revealPosition = vi.fn();
  const readActiveElement = vi.fn(() => currentActiveElement);
  const readViewportWidth = vi.fn(() => currentViewportWidth);
  const focusVisualPreview = vi.fn(() => true);
  const onFailure = vi.fn();
  const subscribeResize = vi.fn((listener: () => void) => {
    resizeListeners.add(listener);
    return () => resizeListeners.delete(listener);
  });
  const keydownListeners = new Set<(event: KeyboardEvent) => void>();
  const subscribeKeydown = vi.fn((listener: (event: KeyboardEvent) => void) => {
    keydownListeners.add(listener);
    return () => keydownListeners.delete(listener);
  });
  const documentSession = {
    document: {
      applyTextChange: vi.fn(),
      canRedo: () => false,
      canUndo: () => false,
      destroy: vi.fn(),
      flush: vi.fn(),
      focus: vi.fn(),
      getCursorPosition: () => ({ column: 0, line: 1 }),
      getInputElement: () => document.createElement('textarea'),
      getScrollElement: () => document.createElement('div'),
      getSelection: () => ({ direction: 'none', end: 0, start: 0 }),
      getSnapshot: vi.fn(() => documentSnapshot),
      getValue,
      replaceSavedValue: vi.fn(),
      redo: () => false,
      revealPosition,
      subscribe: documentSubscribe,
      subscribeSelection: () => () => {},
      setVisualEditingActive: vi.fn(),
      syncFromSubmissionField: vi.fn(),
      undo: () => false
    },
    destroy: vi.fn(),
    getSnapshot: () => ({ dirty: false }),
    registerSubmissionState: vi.fn(),
    reconcileSavedBaseline: vi.fn(),
    replaceSubmissionState: vi.fn(),
    subscribe: () => () => {},
    title: {
      destroy: vi.fn(),
      getSnapshot: () => ({ savedValue: '', value: '' }),
      replaceSavedValue: vi.fn(),
      setValue: vi.fn(),
      subscribe: () => () => {}
    }
  } as unknown as EditorDocumentSession;

  const cleanup = () => {};
  const environment = {
    activeElement: readActiveElement,
    activateFavicon: () => cleanup,
    activateFocusBoundary: () => cleanup,
    hasOpenToolbarPopover: () => false,
    now: () => 0,
    observePreviewLayout: () => cleanup,
    schedule: scheduleDerivation,
    subscribeKeydown,
    subscribeResize,
    viewportWidth: readViewportWidth
  } as unknown as ImmersiveEnvironmentPort;
  const i18n = {
    characters: (count: number) => `characters:${count}`,
    readingTime: (minutes: number) => `reading:${minutes}`,
    revisions: (count: number) => `revisions:${count}`,
    words: (count: number) => `words:${count}`
  } satisfies ImmersiveI18nPort;
  const immersivePreferencesPort = {
    read: () => ({ status: 'missing' as const }),
    write: () => ({ status: 'saved' as const })
  } satisfies ImmersivePreferencesPort;
  const generalSettings = {
    applyEditorThemeToFrontend: false,
    autoSave: false,
    autoSaveInterval: '60',
    editingMode: 'immersive',
    interfaceLanguage: 'en_US',
    openPreviewAfterPublish: false,
    publishVisibility: 'public',
    showLineNumbers: false,
    showPublishedCodeCopyButton: false,
    statusBarMode: 'compact',
    autoGenerateSummary: false,
    summaryMode: 'auto-55',
    customSummaryLength: 120,
    syncScroll: true
  } satisfies GeneralSettings;
  const strings = new Proxy(
    {},
    {
      get: (_target, property) => {
        if (stringReadSuspension) {
          stringReadSuspensionCount += 1;
          throw stringReadSuspension;
        }
        return String(property);
      }
    }
  ) as unknown as ImmersiveStrings;
  const publishSnapshot = {
    availableFields: {
      categories: false,
      excerpt: false,
      featuredImage: false,
      sticky: false,
      tags: false,
      visibility: false
    },
    categories: [],
    categoryIds: [],
    excerpt: '',
    existing: false,
    featuredImage: null,
    openPreview: false,
    password: '',
    sticky: false,
    tags: [],
    visibility: 'public'
  } as const;

  return {
    documentSession,
    documentSubscribe,
    emitDocument(value: string) {
      documentSnapshot = { savedValue: initial, value };
      documentListener?.();
    },
    environment,
    getValue,
    generalSettings,
    i18n,
    immersivePreferencesPort,
    focusVisualPreview,
    onFailure,
    readViewportWidth,
    readActiveElement,
    readStringReadSuspensionCount() {
      return stringReadSuspensionCount;
    },
    resumeStringReads() {
      stringReadSuspension = null;
    },
    setActiveElement(element: HTMLElement | null) {
      currentActiveElement = element;
    },
    emitKeydown(event: KeyboardEvent) {
      for (const listener of keydownListeners) listener(event);
    },
    suspendStringReads(promise: Promise<void>) {
      stringReadSuspension = promise;
    },
    revealPosition,
    resizeTo(width: number) {
      currentViewportWidth = width;
      for (const listener of resizeListeners) listener();
    },
    props: {
      direction: 'ltr' as const,
      documentSession,
      environment,
      focusVisualPreview,
      generalSettings,
      i18n,
      immersivePreferencesPort,
      initialPreferences: { outline: true },
      visualPreviewEditable: false,
      mode: 'source' as const,
      onBeforeSourceMutation: () => true,
      onConfirmPublish: () => true,
      onCopyWechat: async () => true,
      wechatCopyStatus: createWechatCopyStatusStore(),
      onExit: () => {},
      onFailure,
      onSelectFeaturedImage: async () => null,
      onViewModeChange: () => {},
      readPublishSnapshot: () => publishSnapshot,
      restoreRevision: () => {},
      revisionPort: null,
      strings,
      styleControls: null,
      toolbar: null
    }
  };
}

describe('ImmersiveEditor document derivations', () => {
  afterEach(() => {
    vi.useRealTimers();
  });

  it('keeps the canonical value immediate while deferred stats and outline settle', async () => {
    const initial = '# Initial\n\nshort';
    const next = `${Array.from(
      { length: 1200 },
      (_, index) => `## Section ${index}\n\nbody ${index}`
    ).join('\n\n')}\n\nend`;
    const view = render(<DerivationProbe markdown={initial} />);

    expect(view.getByTestId('canonical').textContent).toBe(initial);
    expect(view.getByTestId('characters').textContent).toBe('12');
    expect(view.getByTestId('headings').textContent).toBe('1');

    view.rerender(<DerivationProbe markdown={next} />);

    expect(view.getByTestId('canonical').textContent).toBe(next);
    await waitFor(
      () => {
        expect(view.getByTestId('characters').textContent).toBe(
          String(next.replace(/[#*_~`>|()[\]]/g, '').replace(/\s/gu, '').length)
        );
        expect(view.getByTestId('headings').textContent).toBe('1200');
      },
      { timeout: 3_000 }
    );
  });

  it('schedules the initial derivation for a long document after mount', () => {
    const scheduled: Array<{
      callback: () => void;
      cancelled: boolean;
      delay: number;
    }> = [];
    const schedule = (callback: () => void, delay: number) => {
      const entry = { callback, cancelled: false, delay };
      scheduled.push(entry);
      return () => {
        entry.cancelled = true;
      };
    };
    const markdown = `# Heading\n${'long ordinary line '.repeat(2000)}`;
    const view = render(<DerivationProbe markdown={markdown} schedule={schedule} />);

    expect(markdown.length).toBeGreaterThan(16 * 1024);
    expect(scheduled).toHaveLength(1);
    expect(scheduled[0]?.delay).toBe(180);
    expect(view.getByTestId('characters').textContent).toBe('0');

    act(() => scheduled[0]?.callback());
    expect(scheduled[1]?.delay).toBe(0);
    view.unmount();
  });

  it('settles on the final derivation after rapid consecutive edits', async () => {
    const first = '# First\n\nbody';
    const second = '# Second\n\n## Intermediate\n\nbody';
    const final = '# Final\n\n## Stable\n\n## More\n\nbody';
    const view = render(<DerivationProbe markdown={first} />);

    view.rerender(<DerivationProbe markdown={second} />);
    view.rerender(<DerivationProbe markdown={final} />);

    expect(view.getByTestId('canonical').textContent).toBe(final);
    await waitFor(() => {
      expect(view.getByTestId('headings').textContent).toBe('3');
      expect(view.getByTestId('characters').textContent).toBe('19');
    });
  });

  it('debounces rapid edits and cancels an obsolete derivation', () => {
    vi.useFakeTimers();
    const first = '# First\n\nbody';
    const second = '# Second\n\n## Intermediate\n\nbody';
    const final = '# Final\n\n## Stable\n\n## More\n\nbody';
    const view = render(<DerivationProbe markdown={first} />);

    view.rerender(<DerivationProbe markdown={second} />);
    act(() => vi.advanceTimersByTime(179));
    expect(view.getByTestId('characters').textContent).toBe('9');
    expect(view.getByTestId('headings').textContent).toBe('1');

    view.rerender(<DerivationProbe markdown={final} />);
    act(() => vi.advanceTimersByTime(179));
    expect(view.getByTestId('characters').textContent).toBe('9');
    expect(view.getByTestId('headings').textContent).toBe('1');

    act(() => vi.advanceTimersByTime(1));
    expect(view.getByTestId('characters').textContent).toBe('19');
    expect(view.getByTestId('headings').textContent).toBe('3');
  });

  it('publishes a large outline in bounded frames within the debounce budget', () => {
    const scheduled: Array<{
      callback: () => void;
      cancelled: boolean;
      delay: number;
    }> = [];
    const schedule = (callback: () => void, delay: number) => {
      const entry = { callback, cancelled: false, delay };
      scheduled.push(entry);
      return () => {
        entry.cancelled = true;
      };
    };
    const final = Array.from(
      { length: 346 },
      (_, index) => `# Section ${index}\n\nbody ${index}`
    ).join('\n\n');
    const view = render(
      <DerivationProbe markdown="# Initial\n\nshort" schedule={schedule} />
    );

    view.rerender(<DerivationProbe markdown={final} schedule={schedule} />);
    expect(scheduled).toHaveLength(1);
    expect(scheduled[0]?.delay).toBe(180);

    act(() => scheduled[0]?.callback());
    let scanFrames = 0;
    while ('1' === view.getByTestId('headings').textContent) {
      const frame = scheduled.at(-1);
      if (!frame) throw new Error('immersive-derivation-frame-missing');
      expect(frame.delay).toBe(0);
      act(() => frame.callback());
      scanFrames += 1;
      if (scanFrames > 16) {
        throw new Error('immersive-derivation-frame-budget-exceeded');
      }
    }
    expect(view.getByTestId('headings').textContent).toBe('16');
    expect(view.getByTestId('characters').textContent).toBe(
      String(final.replace(/[#*_~`>|()[\]]/g, '').replace(/\s/gu, '').length)
    );

    for (let expected = 32; expected < 346; expected += 16) {
      const frame = scheduled.at(-1);
      if (!frame) throw new Error('immersive-outline-frame-missing');
      expect(frame.delay).toBe(4);
      act(() => frame.callback());
      expect(view.getByTestId('headings').textContent).toBe(String(expected));
    }

    const finalFrame = scheduled.at(-1);
    if (!finalFrame) throw new Error('immersive-outline-final-frame-missing');
    expect(finalFrame.delay).toBe(4);
    act(() => finalFrame.callback());
    expect(view.getByTestId('headings').textContent).toBe('346');
    expect(
      scheduled.reduce((total, entry) => total + entry.delay, 0)
    ).toBeLessThanOrEqual(300);
  });

  it('rejects a forced stale progressive frame after a newer derivation', () => {
    const scheduled: Array<{
      callback: () => void;
      cancelled: boolean;
      delay: number;
    }> = [];
    const schedule = (callback: () => void, delay: number) => {
      const entry = { callback, cancelled: false, delay };
      scheduled.push(entry);
      return () => {
        entry.cancelled = true;
      };
    };
    const large = Array.from(
      { length: 130 },
      (_, index) => `# Old ${index}`
    ).join('\n');
    const view = render(
      <DerivationProbe markdown="# Initial" schedule={schedule} />
    );

    view.rerender(<DerivationProbe markdown={large} schedule={schedule} />);
    act(() => scheduled[0]?.callback());
    expect(view.getByTestId('headings').textContent).toBe('16');
    const staleFrame = scheduled[1];
    if (!staleFrame) throw new Error('immersive-outline-stale-frame-missing');

    view.rerender(
      <DerivationProbe markdown="# Replacement" schedule={schedule} />
    );
    expect(staleFrame.cancelled).toBe(true);
    act(() => staleFrame.callback());
    expect(view.getByTestId('headings').textContent).toBe('16');
    expect(view.getByTestId('outline').textContent).not.toContain('Old 16');
  });

  it('does not publish a forced progressive frame after unmount', () => {
    const scheduled: Array<{
      callback: () => void;
      cancelled: boolean;
      delay: number;
    }> = [];
    const schedule = (callback: () => void, delay: number) => {
      const entry = { callback, cancelled: false, delay };
      scheduled.push(entry);
      return () => {
        entry.cancelled = true;
      };
    };
    const large = Array.from(
      { length: 130 },
      (_, index) => `# Heading ${index}`
    ).join('\n');
    const view = render(
      <DerivationProbe markdown="# Initial" schedule={schedule} />
    );

    view.rerender(<DerivationProbe markdown={large} schedule={schedule} />);
    act(() => scheduled[0]?.callback());
    const frame = scheduled[1];
    if (!frame) throw new Error('immersive-outline-unmount-frame-missing');
    view.unmount();

    expect(frame.cancelled).toBe(true);
    expect(() => act(() => frame.callback())).not.toThrow();
  });

  it('keeps final statistics and outline accurate while excluding fenced lines', () => {
    vi.useFakeTimers();
    const initial = '# Initial\n\nshort';
    const final = [
      'visible words',
      '```markdown',
      '# Hidden heading',
      'hidden words',
      '```',
      '~~~text',
      '## Also hidden',
      '~~~',
      '## Visible heading'
    ].join('\n');
    const view = render(<DerivationProbe markdown={initial} />);

    view.rerender(<DerivationProbe markdown={final} />);
    act(() => vi.advanceTimersByTime(180));

    expect(view.getByTestId('characters').textContent).toBe('26');
    expect(view.getByTestId('headings').textContent).toBe('1');
    expect(view.getByTestId('outline').textContent).toBe('Visible heading');
  });

  it('cancels a pending derivation on unmount', () => {
    vi.useFakeTimers();
    const view = render(<DerivationProbe markdown="# Initial\n\nshort" />);

    view.rerender(<DerivationProbe markdown="# Updated\n\nbody" />);
    expect(vi.getTimerCount()).toBe(1);
    view.unmount();
    expect(vi.getTimerCount()).toBe(0);

    expect(() => {
      act(() => vi.advanceTimersByTime(180));
    }).not.toThrow();
  });

  it('rejects a forced stale callback before publishing the final derivation', () => {
    const scheduled: Array<{
      callback: () => void;
      cancelled: boolean;
      delay: number;
    }> = [];
    const schedule = (callback: () => void, delay: number) => {
      const entry = { callback, cancelled: false, delay };
      scheduled.push(entry);
      return () => {
        entry.cancelled = true;
      };
    };
    const view = render(
      <DerivationProbe markdown={'# Initial\n\nbody'} schedule={schedule} />
    );

    view.rerender(
      <DerivationProbe markdown={'# Stale\n\nbody'} schedule={schedule} />
    );
    view.rerender(
      <DerivationProbe
        markdown={'# Final\n\n## Stable\n\nbody'}
        schedule={schedule}
      />
    );

    expect(scheduled).toHaveLength(2);
    expect(scheduled[0]).toMatchObject({ cancelled: true, delay: 180 });
    expect(scheduled[1]).toMatchObject({ cancelled: false, delay: 180 });
    act(() => scheduled[0]?.callback());
    expect(view.getByTestId('outline').textContent).toBe('Initial');
    act(() => scheduled[1]?.callback());
    expect(view.getByTestId('outline').textContent).toBe('Final|Stable');

    view.rerender(
      <DerivationProbe markdown={'# Unmounted\n\nbody'} schedule={schedule} />
    );
    const late = scheduled.at(-1);
    view.unmount();
    expect(late?.cancelled).toBe(true);
    expect(() => act(() => late?.callback())).not.toThrow();
  });

  it('uses the document snapshot for subscription updates without re-reading the document', async () => {
    const fixture = createImmersiveEditorFixture('# Initial\n\nshort');
    const view = render(<ImmersiveEditor {...fixture.props} />);

    expect(fixture.documentSubscribe).toHaveBeenCalledOnce();
    expect(fixture.getValue).toHaveBeenCalledOnce();
    expect(view.getByText('characters:12')).toBeTruthy();

    fixture.getValue.mockImplementation(() => {
      throw new Error('immersive-document-subscription-used-getValue');
    });

    act(() => {
      fixture.emitDocument('# Snapshot\n\nupdated body');
    });

    await waitFor(() => {
      expect(view.getByText('characters:19')).toBeTruthy();
    });
    expect(fixture.getValue).toHaveBeenCalledOnce();
  });

  it('reuses the visible outline while resolving its latest source position', () => {
    vi.useFakeTimers();
    const fixture = createImmersiveEditorFixture('# Heading\n\nbody');
    const view = render(<ImmersiveEditor {...fixture.props} />);
    const heading = view.getByRole('button', { name: 'Heading' });

    act(() => fixture.emitDocument('prefix\n\n# Heading\n\nbody'));
    act(() => vi.advanceTimersByTime(180));

    const currentHeading = view.getByRole('button', { name: 'Heading' });
    expect(currentHeading).toBe(heading);
    act(() => currentHeading.click());
    expect(fixture.revealPosition).toHaveBeenCalledWith(8);
  });

  it('keeps the compact outline open while Preview is not editable', () => {
    const fixture = createImmersiveEditorFixture('# Heading\n\nbody', 744);
    const view = render(
      <ImmersiveEditor {...fixture.props} mode="preview" />
    );

    expect(view.container.querySelector('.easymde-immersive-outline'))
      .not.toBeNull();

    view.rerender(
      <ImmersiveEditor
        {...fixture.props}
        mode="preview"
        visualPreviewEditable={false}
      />
    );

    expect(view.container.querySelector('.easymde-immersive-outline'))
      .not.toBeNull();
    expect(fixture.readViewportWidth).toHaveBeenCalledOnce();
  });

  it('keeps a composed native 229 Escape from exiting the mode through the real document listener', () => {
    // The real environment subscribes on `document`, so this exercises the
    // actual composition boundary: the dialog's React handler and the host's
    // native listener both see the same escaping event.
    const environment = createBrowserImmersiveEnvironment(document, '/favicon.png');
    const fixture = createImmersiveEditorFixture('# Heading\n\nbody');
    const onExit = vi.fn();
    render(
      <ImmersiveEditor
        {...fixture.props}
        environment={environment}
        onExit={onExit}
      />
    );

    const trigger = document.querySelector<HTMLButtonElement>(
      '.easymde-immersive-table-trigger'
    );
    if (!trigger) throw new Error('test-table-trigger-unavailable');
    fireEvent.click(trigger);
    const dialog = screen.getByRole('dialog');

    const imeEscape = new KeyboardEvent('keydown', {
      bubbles: true,
      cancelable: true,
      isComposing: false,
      key: 'Escape'
    });
    Object.defineProperty(imeEscape, 'keyCode', { value: 229 });
    fireEvent(dialog, imeEscape);
    expect(onExit).not.toHaveBeenCalled();
    expect(screen.queryByRole('dialog')).not.toBeNull();

    const composingEscape = new KeyboardEvent('keydown', {
      bubbles: true,
      cancelable: true,
      isComposing: true,
      key: 'Escape'
    });
    fireEvent(dialog, composingEscape);
    expect(onExit).not.toHaveBeenCalled();
    expect(screen.queryByRole('dialog')).not.toBeNull();

    // A real, non-IME Escape is consumed by the open dialog: the mode stays.
    const plain = new KeyboardEvent('keydown', {
      bubbles: true,
      cancelable: true,
      key: 'Escape'
    });
    fireEvent(dialog, plain);
    expect(onExit).not.toHaveBeenCalled();
    expect(plain.defaultPrevented).toBe(true);
    expect(screen.queryByRole('dialog')).toBeNull();

    // With no dialog open the same native Escape still exits once.
    const exitNow = new KeyboardEvent('keydown', {
      bubbles: true,
      cancelable: true,
      key: 'Escape'
    });
    document.dispatchEvent(exitNow);
    expect(onExit).toHaveBeenCalledTimes(1);
    expect(exitNow.defaultPrevented).toBe(true);
  });

  it('leaves an Escape already consumed by an open dialog to that dialog', () => {
    const fixture = createImmersiveEditorFixture('# Heading\n\nbody');
    const onExit = vi.fn();
    render(<ImmersiveEditor {...fixture.props} onExit={onExit} />);

    const consumed = new KeyboardEvent('keydown', {
      bubbles: true,
      cancelable: true,
      key: 'Escape'
    });
    consumed.preventDefault();
    fixture.emitKeydown(consumed);
    expect(onExit).not.toHaveBeenCalled();

    // An IME composition keystroke is likewise not an exit demand.
    fixture.emitKeydown(new KeyboardEvent('keydown', {
      bubbles: true,
      cancelable: true,
      isComposing: true,
      key: 'Escape'
    }));
    expect(onExit).not.toHaveBeenCalled();

    // A plain Escape still exits the mode exactly once.
    const plain = new KeyboardEvent('keydown', {
      bubbles: true,
      cancelable: true,
      key: 'Escape'
    });
    fixture.emitKeydown(plain);
    expect(onExit).toHaveBeenCalledTimes(1);
    expect(plain.defaultPrevented).toBe(true);
  });

  it('closes the compact outline once on the editable Preview transition and preserves manual reopen', () => {
    const fixture = createImmersiveEditorFixture('# Heading\n\nbody', 744);
    const view = render(
      <ImmersiveEditor {...fixture.props} mode="preview" />
    );

    expect(view.container.querySelector('.easymde-immersive-outline'))
      .not.toBeNull();
    const outlineControl = view.container.querySelector<HTMLButtonElement>(
      '.easymde-immersive-outline button'
    );
    if (!outlineControl) throw new Error('test-outline-control-unavailable');
    fixture.setActiveElement(outlineControl);
    fixture.readViewportWidth.mockClear();
    view.rerender(
      <ImmersiveEditor
        {...fixture.props}
        mode="preview"
        visualPreviewEditable
      />
    );

    expect(view.container.querySelector('.easymde-immersive-outline'))
      .toBeNull();
    expect(fixture.readViewportWidth).toHaveBeenCalledOnce();
    expect(fixture.focusVisualPreview).toHaveBeenCalledOnce();

    fireEvent.click(view.getByRole('button', { name: 'showOutline' }));
    expect(view.container.querySelector('.easymde-immersive-outline'))
      .not.toBeNull();

    view.rerender(
      <ImmersiveEditor
        {...fixture.props}
        mode="preview"
        visualPreviewEditable
      />
    );
    expect(view.container.querySelector('.easymde-immersive-outline'))
      .not.toBeNull();
    expect(fixture.readViewportWidth).toHaveBeenCalledOnce();
    expect(fixture.focusVisualPreview).toHaveBeenCalledOnce();
  });

  it.each([
    { mode: 'preview' as const, viewportWidth: 783 },
    { mode: 'preview' as const, viewportWidth: 1133 },
    { mode: 'preview' as const, viewportWidth: 1280 },
    { mode: 'source' as const, viewportWidth: 744 },
    { mode: 'split' as const, viewportWidth: 744 },
    { mode: 'split' as const, viewportWidth: 782 }
  ])(
    'keeps the outline open for $mode at $viewportWidth pixels',
    ({ mode, viewportWidth }) => {
      const fixture = createImmersiveEditorFixture(
        '# Heading\n\nbody',
        viewportWidth
      );
      const view = render(<ImmersiveEditor {...fixture.props} mode={mode} />);
      fixture.readViewportWidth.mockClear();
      view.rerender(
        <ImmersiveEditor
          {...fixture.props}
          mode={mode}
          visualPreviewEditable
        />
      );

      expect(view.container.querySelector('.easymde-immersive-outline'))
        .not.toBeNull();
      if ('preview' === mode) {
        expect(fixture.readViewportWidth).toHaveBeenCalledOnce();
      } else {
        expect(fixture.readViewportWidth).not.toHaveBeenCalled();
      }
    }
  );

  it('closes once for each wide-to-compact editable Preview visit', () => {
    const fixture = createImmersiveEditorFixture('# Heading\n\nbody', 1133);
    const view = render(
      <ImmersiveEditor
        {...fixture.props}
        mode="preview"
        visualPreviewEditable={false}
      />
    );
    view.rerender(
      <ImmersiveEditor
        {...fixture.props}
        mode="preview"
        visualPreviewEditable
      />
    );
    fixture.setActiveElement(document.createElement('article'));

    expect(view.container.querySelector('.easymde-immersive-outline'))
      .not.toBeNull();

    act(() => fixture.resizeTo(783));
    expect(view.container.querySelector('.easymde-immersive-outline'))
      .not.toBeNull();
    act(() => fixture.resizeTo(782));
    expect(view.container.querySelector('.easymde-immersive-outline'))
      .toBeNull();
    expect(fixture.focusVisualPreview).not.toHaveBeenCalled();

    fireEvent.click(view.getByRole('button', { name: 'showOutline' }));
    expect(view.container.querySelector('.easymde-immersive-outline'))
      .not.toBeNull();
    act(() => fixture.resizeTo(744));
    expect(view.container.querySelector('.easymde-immersive-outline'))
      .not.toBeNull();

    act(() => fixture.resizeTo(1133));
    expect(view.container.querySelector('.easymde-immersive-outline'))
      .not.toBeNull();
    const focusedOutlineControl = view.container.querySelector<HTMLButtonElement>(
      '.easymde-immersive-outline button'
    );
    if (!focusedOutlineControl) {
      throw new Error('test-focused-outline-control-unavailable');
    }
    fixture.setActiveElement(focusedOutlineControl);
    act(() => fixture.resizeTo(744));
    expect(view.container.querySelector('.easymde-immersive-outline'))
      .toBeNull();
    expect(fixture.focusVisualPreview).toHaveBeenCalledOnce();
  });

  it('keeps resize decisions on committed Preview props during a suspended transition', async () => {
    const fixture = createImmersiveEditorFixture('# Heading\n\nbody', 1133);
    const editorElement = (visualPreviewEditable: boolean) => (
      <Suspense fallback={<output data-testid="suspended-editor">pending</output>}>
        <ImmersiveEditor
          {...fixture.props}
          mode="preview"
          visualPreviewEditable={visualPreviewEditable}
        />
      </Suspense>
    );
    const view = render(editorElement(false));
    let resumeSuspension = () => {};
    const suspendedRender = new Promise<void>((resolve) => {
      resumeSuspension = resolve;
    });
    fixture.suspendStringReads(suspendedRender);

    act(() => {
      startTransition(() => view.rerender(editorElement(true)));
    });
    expect(fixture.readStringReadSuspensionCount()).toBeGreaterThan(0);
    expect(view.queryByTestId('suspended-editor')).toBeNull();
    expect(view.container.querySelector('.easymde-immersive-outline'))
      .not.toBeNull();

    fixture.readActiveElement.mockClear();
    act(() => fixture.resizeTo(744));
    expect(fixture.readActiveElement).not.toHaveBeenCalled();
    expect(view.container.querySelector('.easymde-immersive-outline'))
      .not.toBeNull();

    fixture.resumeStringReads();
    await act(async () => {
      resumeSuspension();
      await suspendedRender;
    });
    await waitFor(() => {
      expect(view.container.querySelector('.easymde-immersive-outline'))
        .toBeNull();
    });
  });

  it('propagates live viewport width to the docked Outline resizer bounds across resizes', () => {
    const fixture = createImmersiveEditorFixture('# Heading\n\nbody', 800);
    const view = render(<ImmersiveEditor {...fixture.props} mode="split" />);
    const outline = view.container.querySelector<HTMLElement>(
      '.easymde-immersive-outline'
    );
    const resizer = view.getByRole('separator', { name: 'resizeOutline' });
    expect(outline?.style.width).toBe('192px');
    expect(resizer.getAttribute('aria-valuemin')).toBe('160');
    expect(resizer.getAttribute('aria-valuemax')).toBe('192');
    expect(resizer.getAttribute('aria-valuenow')).toBe('192');

    act(() => fixture.resizeTo(1280));
    expect(outline?.style.width).toBe('240px');
    expect(resizer.getAttribute('aria-valuemin')).toBe('190');
    expect(resizer.getAttribute('aria-valuemax')).toBe('360');
    expect(resizer.getAttribute('aria-valuenow')).toBe('240');
  });
});
