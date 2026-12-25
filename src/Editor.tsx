import { contextColumns } from "./sql-context";
import "monaco-editor/esm/vs/editor/editor.all";
import "monaco-editor/esm/vs/editor/standalone/browser/quickAccess/standaloneCommandsQuickAccess";
import "monaco-editor/esm/vs/editor/standalone/browser/quickAccess/standaloneGotoLineQuickAccess";
import { builtins } from "./Snippets";
import type { Prefs } from "./Settings";
import {
  qualified,
  quote,
  type Relation,
  type DbObject,
} from "./database/catalog";
import { lessons } from "./lessons";
import { saveLocal, removeLocal } from "./storage";
import { useEffect, useRef } from "react";
import * as m from "monaco-editor/esm/vs/editor/editor.api";
import "monaco-editor/esm/vs/basic-languages/sql/sql.contribution";
import "monaco-editor/esm/vs/editor/contrib/suggest/browser/suggestController";
import "monaco-editor/esm/vs/editor/contrib/find/browser/findController";
import EditorWorker from "monaco-editor/esm/vs/editor/editor.worker?worker";
import type { Column } from "./database/catalog";
self.MonacoEnvironment = { getWorker: () => new EditorWorker() };
m.editor.defineTheme("studio", {
  base: "vs-dark",
  inherit: true,
  rules: [
    { token: "keyword", foreground: "B5A2FF" },
    { token: "comment", foreground: "83998F" },
    { token: "string", foreground: "99DAAF" },
    { token: "string.sql", foreground: "99DAAF" },
    { token: "predefined.sql", foreground: "82B8F2" },
    { token: "operator.sql", foreground: "A2A9BB" },
  ],
  colors: {
    "editor.background": "#17191f",
    "editorLineNumber.foreground": "#687181",
    "editor.lineHighlightBackground": "#1d2029",
  },
});
export type EditorAPI = m.editor.IStandaloneCodeEditor;
export function mark(ed: EditorAPI | null, pos?: number, message = "") {
  const model = ed?.getModel();
  if (!model) return;
  const p = model.getPositionAt(Math.max(0, (pos || 1) - 1));
  m.editor.setModelMarkers(
    model,
    "postgres",
    message
      ? [
          {
            startLineNumber: p.lineNumber,
            endLineNumber: p.lineNumber,
            startColumn: p.column,
            endColumn: p.column + 1,
            message,
            severity: m.MarkerSeverity.Error,
          },
        ]
      : [],
  );
}
type Props = {
  prefix: string;
  id: string;
  sql: string;
  ids: string[];
  columns: Column[];
  font: number;
  prefs: Prefs;
  relations: Relation[];
  objects: DbObject[];
  custom: Record<string, string>;
  theme: string;
  ready: (e: EditorAPI) => void;
  change: (s: string) => void;
};
export function Editor(props: Props) {
  const host = useRef<HTMLDivElement>(null),
    ed = useRef<EditorAPI | null>(null),
    live = useRef(props),
    models = useRef(new Map<string, m.editor.ITextModel>()),
    states = useRef(new Map<string, m.editor.ICodeEditorViewState | null>());
  live.current = props;
  useEffect(() => {
    const e = m.editor.create(host.current!, {
      model: null,
      automaticLayout: true,
      theme: "studio",
      fontFamily: "Consolas,monospace",
      fontSize: 15,
      lineHeight: 25,
      minimap: { enabled: false },
      padding: { top: 18 },
      scrollBeyondLastLine: false,
      wordWrap: "on",
      fixedOverflowWidgets: true,
      ariaLabel: "Editor SQL",
    });
    ed.current = e;
    live.current.ready(e);
    const hover = m.languages.registerHoverProvider("sql", {
      provideHover(model, pos) {
        const token = model.getWordAtPosition(pos)?.word.toUpperCase();
        if (!token) return;
        const lesson = lessons.find(
          (item) => item.title.toUpperCase().split(" ")[0] === token,
        );
        const col = live.current.columns.find(
          (c) => c.column_name.toUpperCase() === token,
        );
        const text =
          lesson?.why ??
          (col
            ? col.table_schema + "." + col.table_name + " · " + col.data_type
            : "");
        if (text) return { contents: [{ value: text }] };
      },
    });
    const signatures = m.languages.registerSignatureHelpProvider("sql", {
      signatureHelpTriggerCharacters: ["("],
      provideSignatureHelp(model, pos) {
        const fn = model
          .getLineContent(pos.lineNumber)
          .slice(0, pos.column - 1)
          .match(/(SUM|AVG|MAX|MIN|COUNT)\($/i)?.[1];
        if (fn)
          return {
            value: {
              activeParameter: 0,
              activeSignature: 0,
              signatures: [
                {
                  label: fn + "(expressão)",
                  documentation: "Exemplo: " + fn + "(total)",
                  parameters: [{ label: "expressão" }],
                },
              ],
            },
            dispose() {},
          };
      },
    });
    const sub = e.onDidChangeModelContent(() => {
      mark(e);
      live.current.change(e.getValue());
    });
    let viewTimer: ReturnType<typeof setTimeout>;
    const persistView = () => {
      const { prefix, id } = live.current;
      if (e.getModel() !== models.current.get(id)) return;
      try {
        saveLocal(prefix + "view." + id, JSON.stringify(e.saveViewState()));
      } catch {
        /* Storage error surfaced by workspace */
      }
    };
    const cursor = e.onDidChangeCursorSelection(() => {
      clearTimeout(viewTimer);
      viewTimer = setTimeout(persistView, 150);
    });
    const scroll = e.onDidScrollChange(() => {
      clearTimeout(viewTimer);
      viewTimer = setTimeout(persistView, 150);
    });
    window.addEventListener("pagehide", persistView);
    const hints = m.languages.registerCompletionItemProvider("sql", {
      triggerCharacters: [".", " "],
      provideCompletionItems: async (model, pos, _context, token) => {
        const w = model.getWordUntilPosition(pos),
          range = new m.Range(
            pos.lineNumber,
            w.startColumn,
            pos.lineNumber,
            w.endColumn,
          ),
          prefix = model
            .getLineContent(pos.lineNumber)
            .slice(0, pos.column - 1),
          qualifier = prefix.match(
            /(?:"((?:""|[^"])*)"|([\p{L}_][\p{L}\p{N}_$]*))\.[\p{L}\p{N}_$]*$/u,
          ),
          alias = qualifier?.[1]?.replaceAll('""', '"') ?? qualifier?.[2],
          meta = live.current.columns;
        let list = meta;
        if (alias) {
          const src =
            model
              .getValue()
              .match(
                new RegExp(
                  "(?:FROM|JOIN)\\s+([\\w.]+)\\s+(?:AS\\s+)?" + alias + "\\b",
                  "i",
                ),
              )?.[1]
              ?.split(".")
              .pop() || alias;
          list = meta.filter(
            (c) => c.table_name.toLowerCase() === src.toLowerCase(),
          );
        }
        let inferred: string[] | undefined;
        if (alias || !/\b(FROM|JOIN)\s+\w*$/i.test(prefix)) {
          await new Promise((resolve) => setTimeout(resolve, 40));
          if (token.isCancellationRequested || model.isDisposed())
            return { suggestions: [] };
          const { statements } = await import("./statements");
          inferred = await contextColumns(
            model.getValue(),
            model.getOffsetAt(pos),
            meta,
            statements,
          );
          if (token.isCancellationRequested) return { suggestions: [] };
        }
        const labels = alias
          ? meta.some((c) => c.table_schema === alias)
            ? meta
                .filter((c) => c.table_schema === alias)
                .map((c) => c.table_name)
            : (inferred ?? list.map((c) => c.column_name))
          : /\b(FROM|JOIN)\s+\w*$/i.test(prefix)
            ? meta.map((c) =>
                c.table_schema === "public" ? c.table_name : qualified(c),
              )
            : [
                "SELECT",
                "INSERT INTO",
                "UPDATE",
                "DELETE FROM",
                "CREATE TABLE",
                "JOIN",
                "GROUP BY",
                "HAVING",
                "ORDER BY",
                "LIMIT",
                "WHERE",
                "ORDER BY",
                "SUM",
                "AVG",
                "COUNT",
                "MAX",
                "MIN",
                "COALESCE",
                "UPPER",
                "LOWER",
                "CURRENT_DATE",
                "DATE_TRUNC",
                "INTEGER",
                "NUMERIC",
                "TEXT",
                "BOOLEAN",
                "TIMESTAMP",
                "JSONB",
                "LIKE",
                "IN",
                "EXISTS",
                "BETWEEN",
                "AND",
                "OR",
                "CASE",
                "NULL",
                "WITH",
                "AS",
                "DISTINCT",
                "UNION",
                "LEFT JOIN",
                "RETURNING",
                ...meta.map((c) => c.table_schema),
                ...live.current.objects.map((o) => o.name),
                ...(inferred ?? []),
                ...meta.flatMap((c) => [c.table_name, c.column_name]),
              ];
        const suggestions: m.languages.CompletionItem[] = [
          ...new Set(labels),
        ].map((label) => ({
          label,
          kind: m.languages.CompletionItemKind.Field,
          range,
          insertText: label,
        }));
        if (!alias && !/\b(FROM|JOIN)\s+\w*$/i.test(prefix))
          for (const [label, insertText] of Object.entries({
            ...builtins,
            ...live.current.custom,
          }))
            suggestions.push({
              label: "sql: " + label,
              filterText: label,
              insertText,
              range,
              kind: m.languages.CompletionItemKind.Snippet,
              insertTextRules:
                m.languages.CompletionItemInsertTextRule.InsertAsSnippet,
            });
        if (/\bJOIN\s+\w*$/i.test(prefix)) {
          const from = model
            .getValue()
            .match(/\bFROM\s+([\w.]+)(?:\s+(?:AS\s+)?(\w+))?/i);
          const table = from?.[1].split(".").pop(),
            a =
              from?.[2] && !/^(JOIN|LEFT|RIGHT|INNER|FULL)$/i.test(from[2])
                ? from[2]
                : table;
          for (const r of live.current.relations) {
            const forward = table === r.origem;
            if (!forward && table !== r.destino) continue;
            const name = forward ? r.destino : r.origem,
              b = a === "rel" ? "rel2" : "rel";
            const insertText =
              quote(forward ? r.dst_schema : r.src_schema) +
              "." +
              quote(name) +
              " " +
              b +
              " ON " +
              r.src
                .map(
                  (x, i) =>
                    a +
                    "." +
                    quote(forward ? x : r.dst[i]) +
                    " = " +
                    b +
                    "." +
                    quote(forward ? r.dst[i] : x),
                )
                .join(" AND ");
            suggestions.push({
              label: name + " · ON",
              insertText,
              range,
              sortText: "000",
              detail: insertText,
              kind: m.languages.CompletionItemKind.Reference,
            });
          }
        }
        return { suggestions };
      },
    });
    return () => {
      hints.dispose();
      hover.dispose();
      signatures.dispose();
      sub.dispose();
      cursor.dispose();
      scroll.dispose();
      clearTimeout(viewTimer);
      window.removeEventListener("pagehide", persistView);
      e.dispose();
      models.current.forEach((x) => x.dispose());
    };
  }, []);
  useEffect(() => {
    const e = ed.current!;
    let model = models.current.get(props.id);
    if (!model) {
      model = m.editor.createModel(props.sql, "sql");
      models.current.set(props.id, model);
    }
    e.setModel(model);
    let s = states.current.get(props.id);
    if (!s) {
      try {
        s = JSON.parse(
          localStorage.getItem(props.prefix + "view." + props.id) ?? "null",
        );
      } catch {
        /* Invalid saved view state */
      }
    }
    if (s) e.restoreViewState(s);
    for (const [id, x] of models.current)
      if (!props.ids.includes(id)) {
        models.current.delete(id);
        x.dispose();
        states.current.delete(id);
        removeLocal(props.prefix + "view." + id);
      }
    return () => {
      states.current.set(props.id, e.saveViewState());
      if (props.ids.includes(props.id)) {
        try {
          saveLocal(
            props.prefix + "view." + props.id,
            JSON.stringify(e.saveViewState()),
          );
        } catch {
          /* Editing remains available */
        }
      }
    };
  }, [props.id]);
  useEffect(() => {
    const p = props.prefs;
    ed.current?.updateOptions({
      fontSize: props.font,
      lineHeight: Math.max(p.spacing, props.font + 3),
      minimap: { enabled: p.minimap },
    });
    ed.current
      ?.getModel()
      ?.updateOptions({ tabSize: p.tab, insertSpaces: true });
    m.editor.defineTheme("professional", {
      base: "vs-dark",
      inherit: true,
      colors: { "editor.background": "#141820" },
      rules: Object.entries({
        keyword: p.keyword,
        string: p.string,
        "string.sql": p.string,
        comment: p.comment,
        number: p.number,
        operator: p.operator,
        "operator.sql": p.operator,
        identifier: p.identifier,
        predefined: p.fn,
        "predefined.sql": p.fn,
        type: p.type,
      }).map(([token, color]) => ({ token, foreground: color.slice(1) })),
    });
    m.editor.setTheme(
      props.theme === "claro"
        ? "vs"
        : props.theme === "contraste"
          ? "hc-black"
          : props.theme === "profissional"
            ? "professional"
            : "studio",
    );
  }, [props.font, props.theme, props.prefs, props.id]);
  return <div ref={host} className="monaco-host" />;
}
