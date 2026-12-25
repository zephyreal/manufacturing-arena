// 代码编辑器：CodeMirror 6 加上本站需要的几样东西。打包命令见 tools/editor/README.md
import {EditorState, StateField, StateEffect} from '@codemirror/state';
import {EditorView, keymap, lineNumbers, highlightActiveLine, highlightActiveLineGutter, drawSelection, Decoration, WidgetType} from '@codemirror/view';
import {history, historyKeymap, defaultKeymap, indentMore, indentLess} from '@codemirror/commands';
import {indentUnit, bracketMatching, HighlightStyle, syntaxHighlighting, indentOnInput} from '@codemirror/language';
import {autocompletion, closeBrackets, closeBracketsKeymap, completionStatus, selectedCompletionIndex, moveCompletionSelection, acceptCompletion, startCompletion, closeCompletion} from '@codemirror/autocomplete';
import {python, localCompletionSource} from '@codemirror/lang-python';
import {tags as t} from '@lezer/highlight';

// 出错的那一行：整行标红，下面直接写原因
const setError = StateEffect.define();
class Reason extends WidgetType {
  constructor(text) { super(); this.text = text; }
  eq(o) { return o.text === this.text; }
  toDOM() { const d = document.createElement('div'); d.className = 'cm-reason'; d.textContent = this.text; return d; }
}
const errorField = StateField.define({
  create: () => Decoration.none,
  update(deco, tr) {
    deco = deco.map(tr.changes);
    for (const e of tr.effects) if (e.is(setError)) {
      if (!e.value) return Decoration.none;
      const line = tr.state.doc.line(Math.min(Math.max(1, e.value.line), tr.state.doc.lines));
      return Decoration.set([Decoration.line({class: 'cm-bad'}).range(line.from), Decoration.widget({widget: new Reason(e.value.text), block: true, side: 1}).range(line.to)]);
    }
    return tr.docChanged ? Decoration.none : deco;      // 一改代码就把红线去掉
  },
  provide: f => EditorView.decorations.from(f),
});

const look = EditorView.theme({
  '&': {backgroundColor: '#1e303a', color: '#eef5f6', fontSize: '14.5px'},
  '.cm-scroller': {fontFamily: 'Consolas, Menlo, "DejaVu Sans Mono", "PingFang SC", "Microsoft YaHei", monospace', lineHeight: '1.62', minHeight: '15rem', maxHeight: '32rem'},
  '.cm-content': {padding: '.6rem 0', caretColor: '#ffd9a0'},
  '.cm-gutters': {backgroundColor: '#1e303a', color: '#8ea2ab', border: 'none', paddingRight: '.3rem'},
  '.cm-activeLine, .cm-activeLineGutter': {backgroundColor: '#29404c80'},
  '.cm-cursor, .cm-dropCursor': {borderLeftColor: '#ffd9a0', borderLeftWidth: '2px'},
  '&.cm-focused .cm-selectionBackground, .cm-selectionBackground': {backgroundColor: '#3f6373 !important'},
  '&.cm-focused': {outline: 'none'},
  '.cm-matchingBracket': {backgroundColor: '#4d7383 !important', color: 'inherit !important'},
  '.cm-bad': {backgroundColor: '#7a2a20a6 !important'},
  '.cm-reason': {margin: '0 .6rem .3rem 2.6rem', padding: '.3rem .7rem', borderRadius: '0 0 8px 8px', backgroundColor: '#ffe3d6', color: '#7d2310', fontFamily: '"PingFang SC","Microsoft YaHei",system-ui,sans-serif', fontSize: '14px', whiteSpace: 'normal'},
  '.cm-tooltip': {border: '1px solid #b9c8c8', borderRadius: '8px', overflow: 'hidden', backgroundColor: '#fff', color: '#192d34', boxShadow: '0 8px 26px #0f262e47'},
  '.cm-tooltip.cm-tooltip-autocomplete > ul': {fontFamily: 'Consolas, Menlo, "PingFang SC", "Microsoft YaHei", monospace', maxWidth: 'min(560px, 92vw)', maxHeight: '15rem'},
  '.cm-tooltip.cm-tooltip-autocomplete > ul > li': {padding: '.28rem .7rem'},
  '.cm-tooltip-autocomplete ul li[aria-selected]': {backgroundColor: '#e2f0ea', color: '#075e55'},
  '.cm-completionDetail': {fontStyle: 'normal', color: '#4f656d', marginLeft: '.9em'},
  '.cm-completionMatchedText': {textDecoration: 'none', color: '#c8651b', fontWeight: '700'},
}, {dark: true});
const colors = syntaxHighlighting(HighlightStyle.define([
  {tag: [t.keyword, t.controlKeyword, t.operatorKeyword, t.definitionKeyword, t.modifier], color: '#f6bb89'},
  {tag: [t.comment, t.lineComment], color: '#9db4bd'},
  {tag: [t.string, t.special(t.string)], color: '#b7e0a8'},
  {tag: [t.number, t.bool, t.null], color: '#ffe08a'},
  {tag: [t.function(t.definition(t.variableName)), t.function(t.variableName), t.function(t.propertyName)], color: '#8fd3ea'},
  {tag: t.invalid, color: '#ff9d85'},
]));

// 只提示这个项目里能用的名字，再加上自己写过的变量
const source = words => ctx => {
  const w = ctx.matchBefore(/[\w.]+/);
  if (!w && !ctx.explicit) return null;
  const dot = w ? w.text.lastIndexOf('.') + 1 : 0, head = w ? w.text.slice(0, dot) : '';
  // 已经打完整的名字就不再提示，免得挡住下面的按钮
  const list = words.filter(o => (head ? o.name.startsWith(head) : !o.name.includes('.')) && o.name !== w?.text).map(o => ({label: o.name.slice(head.length), detail: o.say, apply: o.name.slice(head.length), type: 'variable', boost: 2}));
  if (!list.length) return null;
  return {from: (w ? w.from : ctx.pos) + dot, options: list};
};
const own = ctx => {
  const r = localCompletionSource(ctx), w = ctx.matchBefore(/\w+/)?.text, options = r ? r.options.filter(o => o.label !== w) : [];
  return options.length ? {from: r.from, options} : null;
};
const tab = view => {
  if (completionStatus(view.state) === 'active') {
    if (selectedCompletionIndex(view.state) === null || selectedCompletionIndex(view.state) < 0) moveCompletionSelection(true)(view);
    if (acceptCompletion(view)) return true;
  }
  if (view.state.selection.ranges.some(r => !r.empty)) return indentMore(view);
  const p = view.state.selection.main.head, col = p - view.state.doc.lineAt(p).from;
  view.dispatch(view.state.replaceSelection(' '.repeat(4 - col % 4)), {scrollIntoView: true, userEvent: 'input'});
  return true;
};

export function make(parent, {doc = '', words = [], label = '代码', change, run}) {
  const state = text => EditorState.create({doc: text, extensions: [
    lineNumbers(), highlightActiveLineGutter(), highlightActiveLine(), history(), drawSelection(), indentOnInput(), bracketMatching(), closeBrackets(),
    indentUnit.of('    '), EditorState.tabSize.of(4), python(), colors, look, errorField,
    autocompletion({override: [source(words), own], selectOnOpen: false, icons: false, defaultKeymap: false, maxRenderedOptions: 40}),
    keymap.of([{key: 'Mod-Enter', run: () => { run?.(); return true; }}, {key: 'Tab', run: tab, shift: indentLess},
      {key: 'Ctrl-Space', run: startCompletion}, {key: 'ArrowDown', run: moveCompletionSelection(true)}, {key: 'ArrowUp', run: moveCompletionSelection(false)}, {key: 'Enter', run: acceptCompletion}, {key: 'Escape', run: closeCompletion},
      ...closeBracketsKeymap, ...defaultKeymap, ...historyKeymap]),
    EditorView.contentAttributes.of({'aria-label': label, autocapitalize: 'off', autocorrect: 'off', spellcheck: 'false'}),
    EditorView.updateListener.of(u => u.docChanged && change?.(u.state.doc.toString())),
  ]});
  const view = new EditorView({state: state(doc), parent});
  return {
    get: () => view.state.doc.toString(),
    set(text) { view.setState(state(text)); },
    error(line, text) { view.dispatch({effects: setError.of(line ? {line, text} : null)});
      if (line) { const l = view.state.doc.line(Math.min(line, view.state.doc.lines)); view.dispatch({effects: EditorView.scrollIntoView(l.from, {y: 'center'})}); } },
    focus: () => view.focus(), view,
  };
}
