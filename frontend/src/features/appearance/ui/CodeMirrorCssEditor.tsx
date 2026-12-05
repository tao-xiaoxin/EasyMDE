import {
  defaultKeymap,
  history,
  historyKeymap,
  indentLess,
  indentMore
} from '@codemirror/commands';
import { css } from '@codemirror/lang-css';
import {
  HighlightStyle,
  bracketMatching,
  indentOnInput,
  syntaxHighlighting
} from '@codemirror/language';
import { Compartment, EditorState } from '@codemirror/state';
import {
  EditorView,
  highlightActiveLineGutter,
  keymap,
  lineNumbers,
  placeholder as cmPlaceholder
} from '@codemirror/view';
import { tags } from '@lezer/highlight';
import { createElement, useEffect, useRef } from '@wordpress/element';

const cssHighlightStyle = HighlightStyle.define([
  { tag: tags.comment, color: '#64748B', fontStyle: 'italic' },
  { tag: [tags.keyword, tags.definitionKeyword], color: '#7C3AED', fontWeight: '600' },
  { tag: [tags.tagName, tags.className], color: '#2563EB', fontWeight: '600' },
  { tag: [tags.propertyName, tags.attributeName], color: '#0F766E' },
  { tag: [tags.variableName, tags.special(tags.variableName)], color: '#B45309' },
  { tag: [tags.string, tags.atom], color: '#C2410C' },
  { tag: [tags.number, tags.unit, tags.color], color: '#047857' },
  { tag: [tags.punctuation, tags.bracket, tags.brace], color: '#475569' }
]);

const cssEditorTheme = EditorView.theme({
  '&': {
    backgroundColor: '#FFFFFF',
    color: '#1E293B',
    fontFamily: '"EasyMDE JetBrains Mono", ui-monospace, SFMono-Regular, Menlo, monospace',
    fontSize: '13px',
    height: '100%'
  },
  '.cm-scroller': {
    fontFamily: 'inherit',
    lineHeight: '1.65',
    overflow: 'auto'
  },
  '.cm-content': {
    minHeight: '100%',
    padding: '10px 12px'
  },
  '.cm-gutters': {
    backgroundColor: '#FAFBFD',
    borderRight: '1px solid #E5EAF1',
    color: '#8795AA',
    minWidth: '44px'
  },
  '.cm-lineNumbers .cm-gutterElement': {
    minWidth: '40px',
    padding: '0 10px 0 6px'
  },
  '.cm-activeLineGutter': {
    backgroundColor: '#EFF4FB',
    color: '#334155',
    fontWeight: '600'
  },
  '&.cm-focused': {
    outline: 'none'
  }
});

export type CodeMirrorCssEditorProps = Readonly<{
  disabled: boolean;
  label: string;
  onChange: (value: string) => void;
  placeholder: string;
  value: string;
}>;

function editableExtensions(disabled: boolean, label: string) {
  return [
    EditorState.readOnly.of(disabled),
    EditorView.editable.of(!disabled),
    EditorView.contentAttributes.of({
      'aria-label': label,
      'aria-multiline': 'true',
      role: 'textbox',
      ...(disabled ? { 'aria-disabled': 'true' } : {})
    })
  ];
}

export function CodeMirrorCssEditor({
  disabled,
  label,
  onChange,
  placeholder,
  value
}: CodeMirrorCssEditorProps) {
  const hostRef = useRef<HTMLDivElement>(null);
  const viewRef = useRef<EditorView | null>(null);
  const onChangeRef = useRef(onChange);
  onChangeRef.current = onChange;
  const applyingExternalRef = useRef(false);
  const initialValueRef = useRef(value);
  const initialDisabledRef = useRef(disabled);
  const initialLabelRef = useRef(label);
  const initialPlaceholderRef = useRef(placeholder);
  const editableCompartmentRef = useRef(new Compartment());
  const placeholderCompartmentRef = useRef(new Compartment());

  useEffect(() => {
    const host = hostRef.current;
    if (!host) return undefined;

    const editableCompartment = editableCompartmentRef.current;
    const placeholderCompartment = placeholderCompartmentRef.current;

    const state = EditorState.create({
      doc: initialValueRef.current,
      extensions: [
        lineNumbers(),
        highlightActiveLineGutter(),
        history(),
        indentOnInput(),
        bracketMatching(),
        css(),
        syntaxHighlighting(cssHighlightStyle),
        EditorView.lineWrapping,
        cssEditorTheme,
        keymap.of([
          ...defaultKeymap,
          ...historyKeymap,
          { key: 'Mod-]', run: indentMore },
          { key: 'Mod-[', run: indentLess }
        ]),
        placeholderCompartment.of(cmPlaceholder(initialPlaceholderRef.current)),
        editableCompartment.of(
          editableExtensions(initialDisabledRef.current, initialLabelRef.current)
        ),
        EditorView.updateListener.of((update) => {
          if (update.docChanged && !applyingExternalRef.current) {
            onChangeRef.current(update.state.doc.toString());
          }
        })
      ]
    });

    const view = new EditorView({ parent: host, state });
    viewRef.current = view;

    return () => {
      view.destroy();
      viewRef.current = null;
    };
  }, []);

  useEffect(() => {
    const view = viewRef.current;
    if (!view) return;
    const current = view.state.doc.toString();
    if (current === value) return;
    applyingExternalRef.current = true;
    try {
      view.dispatch({
        changes: { from: 0, to: current.length, insert: value }
      });
    } finally {
      applyingExternalRef.current = false;
    }
  }, [value]);

  useEffect(() => {
    const view = viewRef.current;
    if (!view) return;
    view.dispatch({
      effects: editableCompartmentRef.current.reconfigure(
        editableExtensions(disabled, label)
      )
    });
  }, [disabled, label]);

  useEffect(() => {
    const view = viewRef.current;
    if (!view) return;
    view.dispatch({
      effects: placeholderCompartmentRef.current.reconfigure(
        cmPlaceholder(placeholder)
      )
    });
  }, [placeholder]);

  return (
    <div
      ref={hostRef}
      className={`easymde-custom-css-code-editor${disabled ? ' is-disabled' : ''}`}
    />
  );
}
