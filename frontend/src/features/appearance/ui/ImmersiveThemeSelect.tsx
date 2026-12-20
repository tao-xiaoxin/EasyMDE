import {
  createElement,
  useEffect,
  useId,
  useLayoutEffect,
  useRef,
  useState
} from '@wordpress/element';

import type {
  AppearanceBootstrap,
  AppearanceSnapshot,
  CustomCssItem
} from '../../../contracts/bootstrap/appearance-bootstrap';
import { Check, ChevronDown } from '../../../generated/lucide-icons';
import type { OrdinarySelectSwatch } from '../../../shared/ui/OrdinarySelect';
import {
  DEFAULT_CODE_SWATCH,
  DEFAULT_CUSTOM_ARTICLE_SWATCH,
  deriveCustomCssCodeSwatch,
  deriveCustomCssSwatch
} from './immersive-custom-css-presets';

export type ImmersiveThemeOption = Readonly<{
  group?: 'built-in' | 'custom' | 'snapshot';
  id: string;
  label: string;
  swatch: OrdinarySelectSwatch;
}>;

// Match the computed background and base text of pre code.hljs without loading every stylesheet.
const CODE_THEME_SWATCHES = new Map<string, readonly [background: string, text: string]>([
  ['github', ['#FFFFFF', '#24292E']],
  ['github-dark', ['#0D1117', '#C9D1D9']],
  ['atom-one-dark', ['#282C34', '#ABB2BF']],
  ['atom-one-light', ['#FAFAFA', '#383A42']],
  ['monokai', ['#272822', '#DDDDDD']],
  ['vs2015', ['#1E1E1E', '#DCDCDC']],
  ['xcode', ['#FFFFFF', '#000000']],
  ['wechat-inspired', ['#F7F7F7', '#353535']],
  ['terminal-noir', ['#0D1017', '#CAD1D9']],
  ['fullstack-blue', ['#282C34', '#ABB2BF']],
  ['inkwell-code', ['#F6F8FB', '#3D4852']],
  ['animal-island-code', ['#EFE9D6', '#725D42']],
  ['phycat-code', ['#F8F8F8', '#4F5467']],
  ['mdmdt-code', ['#ECECEE', '#2F479F']],
  ['dogschoice-pink-code', ['#E4F3FF', '#333333']],
  ['bloom-petal-code', ['#FAEEF3', '#2A1E22']],
  ['bloom-mist-code', ['#E5ECF1', '#19232A']],
  ['bloom-verdant-code', ['#E6EDE9', '#19251E']],
  ['bloom-stone-code', ['#F2E9E7', '#2B1E1C']],
  ['bloom-wheat-code', ['#F1EEE9', '#262118']],
  ['bloom-ink-code', ['#F0EEEA', '#1A1813']],
  ['bloom-amber-code', ['#F4F0E9', '#251E15']],
  ['bloom-lapis-code', ['#ECF1F5', '#161E26']],
  ['bloom-ripple-code', ['#E4EDED', '#162525']],
  ['bloom-cinnabar-code', ['#F2EDED', '#2B1E1D']],
  ['bloom-sage-code', ['#EEEFE8', '#212318']],
  ['bloom-spring-code', ['#EEEEF2', '#20202B']],
  ['spring-code', ['#FFFFFF', '#2F4F4F']]
]);

export const DEFAULT_ARTICLE_THEME_SWATCH = '#333333';

function rectanglesIntersect(first: DOMRect, second: DOMRect): boolean {
  return (
    first.bottom > second.top
    && first.right > second.left
    && first.top < second.bottom
    && first.left < second.right
  );
}

function triggerIsVisibleForScroll(
  trigger: HTMLButtonElement,
  scrollOwner: EventTarget | null,
  windowRef: Window
): boolean {
  const triggerRect = trigger.getBoundingClientRect();
  if (0 === triggerRect.width && 0 === triggerRect.height) {
    return true;
  }
  const viewportRect = DOMRect.fromRect({
    width: windowRef.innerWidth,
    height: windowRef.innerHeight
  });
  if (!rectanglesIntersect(triggerRect, viewportRect)) {
    return false;
  }
  return !(
    scrollOwner instanceof Element
    && scrollOwner.contains(trigger)
    && !rectanglesIntersect(triggerRect, scrollOwner.getBoundingClientRect())
  );
}

export function ThemeSettingsIcon() {
  return (
    <svg
      aria-hidden="true"
      viewBox="0 0 24 24"
      width="18"
      height="18"
      fill="none"
    >
      <path
        d="M11.45 14.15C9.35 11.75 6.8 10.65 4.45 10.55C4.55 15.35 6.85 18.65 10.55 19.45C12.15 17.95 12.55 16.15 11.45 14.15Z"
        stroke="#2CCB72"
        strokeWidth="2.5"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
      <path
        d="M12.15 13.45C12.05 9.05 14.8 5.75 19.8 4.75C20 9.55 17.2 13.1 12.15 13.45Z"
        stroke="#2CCB72"
        strokeWidth="2.5"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </svg>
  );
}

export function ImmersiveThemeSwatch({
  swatch
}: Readonly<{ swatch: ImmersiveThemeOption['swatch'] }>) {
  return Array.isArray(swatch) ? (
    <span className="easymde-immersive-theme-swatch is-split" aria-hidden="true">
      <span style={{ background: swatch[0] }} />
      <span style={{ background: swatch[1] }} />
    </span>
  ) : (
    <span
      className="easymde-immersive-theme-swatch"
      aria-hidden="true"
      style={{ background: swatch as string }}
    />
  );
}

export function ImmersiveThemeSelect({
  customGroupLabel,
  label,
  onChange,
  onOpenChange,
  open: controlledOpen,
  options,
  snapshotGroupLabel,
  value
}: Readonly<{
  customGroupLabel?: string;
  label: string;
  onChange: (id: string) => void;
  onOpenChange?: (open: boolean) => void;
  open?: boolean;
  options: ReadonlyArray<ImmersiveThemeOption>;
  snapshotGroupLabel?: string;
  value: string;
}>) {
  const customGroupId = useId();
  const snapshotGroupId = useId();
  const [uncontrolledOpen, setUncontrolledOpen] = useState(false);
  const open = undefined !== controlledOpen ? controlledOpen : uncontrolledOpen;
  const setOpen = (next: boolean | ((current: boolean) => boolean)) => {
    const resolved = 'function' === typeof next ? next(open) : next;
    if (undefined === controlledOpen) {
      setUncontrolledOpen(resolved);
    }
    onOpenChange?.(resolved);
  };
  const [activeId, setActiveId] = useState(value);
  const [menuPosition, setMenuPosition] = useState<Readonly<{
    left: number;
    maxHeight: number;
    top: number;
    width: number;
  }> | null>(null);
  const rootRef = useRef<HTMLDivElement>(null);
  const menuRef = useRef<HTMLDivElement>(null);
  const optionRefs = useRef<Record<string, HTMLButtonElement | null>>({});
  const triggerRef = useRef<HTMLButtonElement>(null);
  const builtInOptions = options.filter(
    (option) => 'custom' !== option.group && 'snapshot' !== option.group
  );
  const customOptions = options.filter((option) => 'custom' === option.group);
  const snapshotOptions = options.filter(
    (option) => 'snapshot' === option.group
  );
  const flatOptions = [...builtInOptions, ...customOptions, ...snapshotOptions];
  const selected = flatOptions.find((option) => option.id === value);
  const effectiveActiveId = flatOptions.some((option) => option.id === activeId)
    ? activeId
    : selected?.id ?? flatOptions[0]?.id ?? '';

  const updateMenuPosition = () => {
    const trigger = triggerRef.current;
    const menu = menuRef.current;
    const windowRef = trigger?.ownerDocument.defaultView;
    if (!trigger || !menu || !windowRef) return;
    const viewportPadding = 12;
    const menuGap = 5;
    const maxMenuHeight = 224;
    const minMenuHeight = 96;
    const rect = trigger.getBoundingClientRect();
    const width = Math.min(
      Math.max(rect.width, 180),
      windowRef.innerWidth - viewportPadding * 2
    );
    const left = Math.min(
      Math.max(viewportPadding, rect.left),
      windowRef.innerWidth - width - viewportPadding
    );
    const fallbackHeight = flatOptions.length * 32 + 12;
    const measuredHeight = menu.scrollHeight
      ? menu.scrollHeight + Math.max(0, menu.offsetHeight - menu.clientHeight)
      : fallbackHeight;
    const desiredHeight = Math.min(maxMenuHeight, measuredHeight);
    const belowTop = rect.bottom + menuGap;
    const availableBelow = Math.max(
      0,
      windowRef.innerHeight - belowTop - viewportPadding
    );
    const availableAbove = Math.max(
      0,
      rect.top - menuGap - viewportPadding
    );
    const maxViewportHeight = Math.max(
      0,
      windowRef.innerHeight - viewportPadding * 2
    );
    const minimumHeight = Math.min(desiredHeight, minMenuHeight);
    const canOpenBelow = availableBelow >= minimumHeight;
    const canOpenAbove = availableAbove >= minimumHeight;
    const opensAbove =
      !canOpenBelow && (canOpenAbove || availableAbove > availableBelow);
    const availableSpace = opensAbove ? availableAbove : availableBelow;
    const maxHeight = canOpenBelow || canOpenAbove
      ? Math.max(minimumHeight, Math.min(desiredHeight, availableSpace))
      : Math.min(desiredHeight, availableSpace);
    const visibleHeight = Math.min(maxHeight, maxViewportHeight);
    const top = opensAbove
      ? Math.max(viewportPadding, rect.top - menuGap - visibleHeight)
      : Math.min(
          Math.max(viewportPadding, belowTop),
          windowRef.innerHeight - viewportPadding - visibleHeight
        );
    setMenuPosition({ left, maxHeight: visibleHeight, top, width });
  };

  useEffect(() => {
    if (open) setActiveId(value);
  }, [open, value]);

  useLayoutEffect(() => {
    if (open) {
      updateMenuPosition();
    } else {
      setMenuPosition(null);
    }
  }, [open, flatOptions.length]);

  const isMenuPositioned = null !== menuPosition;

  useEffect(() => {
    if (open && effectiveActiveId !== activeId) {
      setActiveId(effectiveActiveId);
    }
  }, [activeId, effectiveActiveId, open]);

  useEffect(() => {
    if (open && isMenuPositioned && '' !== effectiveActiveId) {
      optionRefs.current[effectiveActiveId]?.focus();
    }
  }, [effectiveActiveId, isMenuPositioned, open]);

  useEffect(() => {
    if (!open) return undefined;
    const documentRef = triggerRef.current?.ownerDocument;
    const windowRef = documentRef?.defaultView;
    if (!documentRef) return undefined;
    const closeListbox = () => {
      if (undefined === controlledOpen) {
        setUncontrolledOpen(false);
      }
      onOpenChange?.(false);
    };
    const closeOnOutsidePointer = (event: MouseEvent) => {
      if (
        event.target instanceof Node
        && rootRef.current?.contains(event.target)
      ) {
        return;
      }
      closeListbox();
    };
    const closeOnEscape = (event: KeyboardEvent) => {
      if ('Escape' !== event.key) {
        return;
      }
      event.preventDefault();
      event.stopPropagation();
      closeListbox();
      triggerRef.current?.focus();
    };
    const reposition = () => updateMenuPosition();
    const repositionOnScroll = (event: Event) => {
      if (event.target === menuRef.current) return;
      const trigger = triggerRef.current;
      if (
        trigger
        && windowRef
        && !triggerIsVisibleForScroll(trigger, event.target, windowRef)
      ) {
        if (menuRef.current?.contains(documentRef.activeElement)) {
          trigger.focus({ preventScroll: true });
        }
        closeListbox();
        return;
      }
      updateMenuPosition();
    };
    documentRef.addEventListener('pointerdown', closeOnOutsidePointer, true);
    documentRef.addEventListener('click', closeOnOutsidePointer, true);
    documentRef.addEventListener('keydown', closeOnEscape, true);
    windowRef?.addEventListener('resize', reposition);
    windowRef?.addEventListener('scroll', repositionOnScroll, true);
    return () => {
      documentRef.removeEventListener('pointerdown', closeOnOutsidePointer, true);
      documentRef.removeEventListener('click', closeOnOutsidePointer, true);
      documentRef.removeEventListener('keydown', closeOnEscape, true);
      windowRef?.removeEventListener('resize', reposition);
      windowRef?.removeEventListener('scroll', repositionOnScroll, true);
    };
  }, [controlledOpen, onOpenChange, open]);

  const moveActive = (delta: number) => {
    const index = Math.max(
      0,
      flatOptions.findIndex((option) => option.id === effectiveActiveId)
    );
    const next = Math.min(flatOptions.length - 1, Math.max(0, index + delta));
    setActiveId(flatOptions[next]?.id ?? value);
  };

  const renderOption = (option: ImmersiveThemeOption) => {
    const active = option.id === value;
    return (
      <button
        key={option.id}
        type="button"
        role="option"
        id={`easymde-theme-option-${option.id}`}
        ref={(element) => {
          optionRefs.current[option.id] = element;
        }}
        tabIndex={effectiveActiveId === option.id ? 0 : -1}
        aria-selected={active}
        className={active ? 'is-active' : ''}
        onKeyDown={(event) => {
          if ('ArrowDown' === event.key) {
            event.preventDefault();
            moveActive(1);
          } else if ('ArrowUp' === event.key) {
            event.preventDefault();
            moveActive(-1);
          } else if ('Home' === event.key) {
            event.preventDefault();
            setActiveId(flatOptions[0]?.id ?? value);
          } else if ('End' === event.key) {
            event.preventDefault();
            setActiveId(flatOptions[flatOptions.length - 1]?.id ?? value);
          } else if ('Escape' === event.key) {
            event.preventDefault();
            event.stopPropagation();
            setOpen(false);
            triggerRef.current?.focus();
          } else if ('Enter' === event.key || ' ' === event.key) {
            event.preventDefault();
            onChange(option.id);
            setOpen(false);
            triggerRef.current?.focus();
          } else if ('Tab' === event.key) {
            event.preventDefault();
            event.stopPropagation();
            const trigger = triggerRef.current;
            if (event.shiftKey || !trigger) {
              trigger?.focus({ preventScroll: true });
            } else {
              const container =
                trigger.closest('[role="dialog"]') ?? trigger.ownerDocument.body;
              const focusables = Array.from(
                container.querySelectorAll<HTMLElement>(
                  'button:not([disabled]), select:not([disabled]), input:not([disabled]), textarea:not([disabled]), [href], [tabindex]:not([tabindex="-1"])'
                )
              ).filter(
                (element) =>
                  !element.closest('[hidden]')
                  && !menuRef.current?.contains(element)
              );
              const triggerIndex = focusables.indexOf(trigger);
              const next =
                -1 !== triggerIndex && focusables.length > 0
                  ? focusables[(triggerIndex + 1) % focusables.length]
                  : trigger;
              (next ?? trigger).focus({ preventScroll: true });
            }
            setOpen(false);
          }
        }}
        onClick={() => {
          onChange(option.id);
          setOpen(false);
        }}
      >
        <span className="easymde-immersive-theme-option-check">
          {active ? <Check size={9} aria-hidden="true" /> : null}
        </span>
        <ImmersiveThemeSwatch swatch={option.swatch} />
        <span>{option.label}</span>
      </button>
    );
  };

  const renderGroupedSection = (
    sectionOptions: ReadonlyArray<ImmersiveThemeOption>,
    groupLabel: string | undefined,
    groupId: string
  ) => {
    if (0 === sectionOptions.length) return null;
    if (!groupLabel) {
      return sectionOptions.map(renderOption);
    }
    return (
      // biome-ignore lint/a11y/useSemanticElements: WAI-ARIA listbox option groups use role="group" on a non-form container rather than <fieldset>.
      <div role="group" aria-labelledby={groupId}>
        <div id={groupId} className="easymde-immersive-theme-group-label">
          {groupLabel}
        </div>
        {sectionOptions.map(renderOption)}
      </div>
    );
  };

  return (
    <div className="easymde-immersive-theme-field">
      <span className="easymde-immersive-theme-field-label">{label}</span>
      <div ref={rootRef} className="easymde-immersive-theme-select">
        <button
          ref={triggerRef}
          type="button"
          aria-haspopup="listbox"
          aria-expanded={open}
          aria-label={label}
          onClick={() => setOpen((current) => !current)}
          onKeyDown={(event) => {
            if ('ArrowDown' === event.key || 'Enter' === event.key || ' ' === event.key) {
              event.preventDefault();
              setOpen(true);
            } else if ('ArrowUp' === event.key) {
              event.preventDefault();
              setOpen(true);
              moveActive(-1);
            }
          }}
        >
          <span>
            {selected ? <ImmersiveThemeSwatch swatch={selected.swatch} /> : null}
            <span>{selected?.label ?? ''}</span>
          </span>
          <ChevronDown size={13} strokeWidth={2.3} aria-hidden="true" />
        </button>
        {open ? (
          <div
            ref={menuRef}
            className="easymde-immersive-theme-options"
            role="listbox"
            aria-label={label}
            style={{
              left: menuPosition?.left ?? -9999,
              maxHeight: menuPosition?.maxHeight ?? 224,
              top: menuPosition?.top ?? -9999,
              visibility: menuPosition ? 'visible' : 'hidden',
              width: menuPosition?.width ?? 220
            }}
          >
            {builtInOptions.map(renderOption)}
            {renderGroupedSection(customOptions, customGroupLabel, customGroupId)}
            {renderGroupedSection(
              snapshotOptions,
              snapshotGroupLabel,
              snapshotGroupId
            )}
          </div>
        ) : null}
      </div>
    </div>
  );
}

export function selectedCustomCss(
  snapshot: AppearanceSnapshot
): CustomCssItem | undefined {
  if ('custom' !== snapshot.state.markdownTheme) {
    return undefined;
  }

  return snapshot.customCss.find(({ id }) => id === snapshot.state.customCssId);
}

export function selectedArticleValue(snapshot: AppearanceSnapshot): string {
  const item = selectedCustomCss(snapshot);
  if (item) {
    return `custom:${item.id}`;
  }
  return 'custom' === snapshot.state.markdownTheme
    ? 'theme:default'
    : `theme:${snapshot.state.markdownTheme}`;
}

export function associatedCodeTheme(
  bootstrap: AppearanceBootstrap,
  markdownTheme: string
): string {
  const theme = bootstrap.articleThemes.find(({ id }) => id === markdownTheme);
  if (!theme) {
    throw new Error('appearance-associated-code-theme-missing');
  }

  return theme.defaultCodeTheme;
}

export function customCssCodeTheme(
  bootstrap: AppearanceBootstrap,
  currentCodeTheme: string,
  codeThemeExplicit: boolean
): string {
  return codeThemeExplicit
    ? currentCodeTheme
    : associatedCodeTheme(bootstrap, 'default');
}

export function buildArticleThemeOptions(
  bootstrap: AppearanceBootstrap,
  customCss: ReadonlyArray<CustomCssItem>
): ReadonlyArray<ImmersiveThemeOption> {
  const ownedCustom = customCss.filter(
    (item) => true !== item.isSnapshotFallback
  );
  const snapshotCustom = customCss.filter(
    (item) => true === item.isSnapshotFallback
  );
  return [
    ...bootstrap.articleThemes.map((theme) => ({
      group: 'built-in' as const,
      id: `theme:${theme.id}`,
      label: theme.label,
      swatch: theme.swatch ?? DEFAULT_ARTICLE_THEME_SWATCH
    })),
    ...ownedCustom.map((item) => ({
      group: 'custom' as const,
      id: `custom:${item.id}`,
      label: item.articleThemeName,
      swatch: deriveCustomCssSwatch(item.css)
    })),
    ...snapshotCustom.map((item) => ({
      group: 'snapshot' as const,
      id: `custom:${item.id}`,
      label: item.articleThemeName,
      swatch: deriveCustomCssSwatch(item.css)
    }))
  ];
}

export function buildCodeThemeOptions(
  bootstrap: AppearanceBootstrap,
  customCss: ReadonlyArray<CustomCssItem>
): ReadonlyArray<ImmersiveThemeOption> {
  const ownedCustom = customCss.filter(
    (item) => true !== item.isSnapshotFallback
  );
  const snapshotCustom = customCss.filter(
    (item) => true === item.isSnapshotFallback
  );
  return [
    ...bootstrap.codeThemes.map((theme) => ({
      group: 'built-in' as const,
      id: `theme:${theme.id}`,
      label: theme.label,
      swatch: CODE_THEME_SWATCHES.get(theme.id) ?? DEFAULT_CODE_SWATCH
    })),
    ...ownedCustom.map((item) => ({
      group: 'custom' as const,
      id: `custom:${item.id}`,
      label: item.codeThemeName,
      swatch: deriveCustomCssCodeSwatch(item.css)
    })),
    ...snapshotCustom.map((item) => ({
      group: 'snapshot' as const,
      id: `custom:${item.id}`,
      label: item.codeThemeName,
      swatch: deriveCustomCssCodeSwatch(item.css)
    }))
  ];
}

export function resolveActiveArticleSwatch(
  markdownTheme: string,
  selectedValue: string,
  articleOptions: ReadonlyArray<ImmersiveThemeOption>
): string {
  if ('custom' === markdownTheme && !selectedValue.startsWith('custom:')) {
    return DEFAULT_CUSTOM_ARTICLE_SWATCH;
  }
  const matched = articleOptions.find(({ id }) => id === selectedValue)?.swatch;
  if ('custom' === markdownTheme) {
    return typeof matched === 'string'
      ? matched
      : DEFAULT_CUSTOM_ARTICLE_SWATCH;
  }
  return typeof matched === 'string' ? matched : DEFAULT_ARTICLE_THEME_SWATCH;
}

export function selectedCodeThemeValue(
  snapshot: AppearanceSnapshot,
  codeThemeExplicit: boolean
): string {
  return !codeThemeExplicit && selectedCustomCss(snapshot) !== undefined
    ? `custom:${snapshot.state.customCssId}`
    : `theme:${snapshot.state.codeTheme}`;
}
