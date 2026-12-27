import { saveLocal, removeLocal, flushStorage } from "./storage";
import { About, Properties, Shortcuts } from "./Help";
import type { Failure } from "./ErrorPanel";
import { TableMenu, type MenuItem } from "./explorer/TableMenu";
import { TableObjects } from "./explorer/TableObjects";
import {
  dropStatement,
  externalDrop,
  externalRename,
  externalTemplate,
  renameStatement,
  template,
} from "./explorer/sql-templates";
import { RemoteDatabase, type Profile } from "./database/remote";
import type { Catalog } from "./database/external-catalog";
import {
  engineLabels,
  explainPrefix,
  formatterLanguage,
  onlyReads,
  preview,
  splitStatements,
  statementAt,
  tableName,
  type Engine,
} from "./database/dialects";
import { ReferencePanel } from "./documentation/ReferencePanel";
import { findReference, type Reference } from "./documentation/reference";
import { Performance } from "./Performance";
import { Integrations } from "./Integrations";
import { PWA } from "./PWA";
import {
  Workspace,
  Log,
  read,
  saveAll,
  type Tab,
  type Project,
  type Entry,
} from "./Workspace";
import { Records } from "./Records";
import { Spreadsheet } from "./Spreadsheet";
import { Settings, defaults } from "./Settings";
import { Snippets } from "./Snippets";
import { Study } from "./Study";
import {
  qualified,
  type DbFunction,
  type DbObject,
  type Relation,
} from "./database/catalog";
import { risky, readOnly } from "./diagnostics";
import { useDialogKeys } from "./useDialogKeys";
import { ImportData } from "./ImportData";
import { Diagram } from "./Diagram";
import { Practice } from "./Practice";
import { Designer } from "./Designer";
import React, {
  useState,
  useEffect,
  useRef,
  useMemo,
  useCallback,
} from "react";
import { createRoot } from "react-dom/client";
import {
  Database,
  Table2,
  Play,
  Plus,
  BookOpen,
  LibraryBig,
  History,
  Settings2,
  Columns3,
  FileCode2,
  ChevronRight,
  Eye,
  Pencil,
  Rows3,
  FolderTree,
  Workflow,
  Terminal,
  Download,
  Search,
} from "lucide-react";
import { format } from "sql-formatter";
import { DatabaseAdapter } from "./database/adapter";
import { type Column, type Output, csv, quote } from "./database/catalog";
import { seeds, demo } from "./database/seeds";
import { ColumnIcon, shortType } from "./ColumnIcon";
import { Editor, type EditorAPI, mark } from "./Editor";
import { Results, download } from "./Results";
import "./style.css";
const first = { id: "loja", name: "Loja virtual", seed: "Loja virtual" };
const projects = read<Project[]>("studio.projects", [first]);
const project =
  projects.find((x) => x.id === localStorage.getItem("studio.active")) ??
  projects[0];
const key = "studio." + project.id + ".",
  fresh = (sql: string, name = "consulta.sql"): Tab => ({
    id: crypto.randomUUID(),
    name,
    sql,
  });
function App() {
  const runVersion = useRef(0),
    checkpoint = useRef<Blob | null>(null);
  const [canInterrupt, setCanInterrupt] = useState(false);
  // A read-only query needs no checkpoint: the stored database is unchanged.
  const reading = useRef(false);
  async function interrupt() {
    if (remote.current) {
      if (
        confirm(
          "Pedir ao servidor que interrompa a consulta? No SQLite, a transação aberta também é desfeita.",
        )
      )
        // The running query answers with the cancellation error.
        await remote.current
          .cancel()
          .catch((e) => notify("Falha ao interromper: " + e.message));
      return;
    }
    const quick = reading.current,
      backup = checkpoint.current;
    if (
      (!backup && !quick) ||
      !adapter.current ||
      !confirm(
        quick
          ? "Interromper a consulta e reabrir o banco? Tabelas temporárias e configurações da sessão serão descartadas."
          : "Interromper e restaurar o ponto seguro anterior? As alterações desta execução e da transação aberta serão descartadas.",
      )
    )
      return;
    ++runVersion.current;
    setCanInterrupt(false);
    setReady(false);
    setBusy(true);
    try {
      if (quick) await adapter.current.reopen();
      else await adapter.current.restoreCheckpoint(backup!);
      tx(false);
      await refresh();
      setResults([]);
      setError(
        quick
          ? "Execução interrompida. Banco reaberto com os dados já gravados."
          : "Execução interrompida. Banco restaurado para o ponto seguro anterior.",
      );
      setReady(true);
    } catch (e) {
      setError(
        "Falha ao recuperar: " +
          String(e) +
          ". Exporte o ponto seguro para restaurar em outro banco.",
      );
    } finally {
      setBusy(false);
      lock.current = false;
    }
  }

  const [tabs, setTabs] = useState<Tab[]>(() =>
      read(key + "tabs", [
        fresh(
          project.id === "loja" ? demo : "SELECT CURRENT_DATE;",
          "consulta_01.sql",
        ),
      ]),
    ),
    [active, setActive] = useState(() => read(key + "active", tabs[0].id)),
    tab = tabs.find((x) => x.id === active) ?? tabs[0];
  const editor = useRef<EditorAPI | null>(null),
    adapter = useRef<DatabaseAdapter | null>(null),
    /** Set while an external connection replaces the project database. */
    remote = useRef<RemoteDatabase | null>(null),
    [external, setExternal] = useState<Profile | null>(null),
    [profiles, setProfiles] = useState<Profile[]>([]),
    [cols, setCols] = useState<Column[]>([]),
    [results, setResults] = useState<Output[]>([]),
    [error, setError] = useState(""),
    [failure, setFailure] = useState<Failure | null>(null),
    [ready, setReady] = useState(false),
    [busy, setBusy] = useState(false),
    [ms, setMs] = useState(0),
    [panel, setPanel] = useState("Resultados"),
    [tool, setTool] = useState(""),
    [explore, setExplore] = useState(true),
    [filter, setFilter] = useState(""),
    [theme, setTheme] = useState(() =>
      read(key + "theme", read("studio.theme", "escuro")),
    ),
    [font, setFont] = useState(() =>
      read(key + "font", read("studio.font", 15)),
    ),
    [hist, setHist] = useState<Entry[]>(() => read(key + "history", [])),
    [name, setName] = useState(""),
    [seed, setSeed] = useState("Vazio"),
    [relation, setRelation] = useState<Relation[]>([]),
    [backupFile, setBackupFile] = useState<File | null>(null);
  const file = useRef<HTMLInputElement>(null),
    restore = useRef<HTMLInputElement>(null),
    lock = useRef(false);
  useDialogKeys(tool, () => setTool(""));
  const [safe, setSafe] = useState(() =>
    read(key + "safe", read("studio.safe", false)),
  );
  const [prefs, setPrefs] = useState(() => ({
      ...defaults,
      ...read(key + "prefs", {}),
    })),
    [snippets, setSnippets] = useState<Record<string, string>>(() =>
      read(key + "snippets", {}),
    ),
    [target, setTarget] = useState(""),
    [objects, setObjects] = useState<DbObject[]>([]),
    [functions, setFunctions] = useState<DbFunction[]>([]),
    [docs, setDocs] = useState(() => read(key + "docs", false)),
    [topic, setTopic] = useState<Reference>(),
    [context, setContext] = useState<{ x: number; y: number; id: string }>(),
    [transaction, tx] = useState(false),
    [notice, notify] = useState(""),
    [hidden, hide] = useState(false),
    [elapsed, tick] = useState(0);
  const engine: Engine = (external && remote.current?.engine) || "postgresql",
    postgres = engine === "postgresql",
    title = external?.name ?? project.name;
  const closeContext = useCallback(() => setContext(undefined), []);
  const names = useMemo(
    () => ({
      tables: cols.map((c) => c.table_name),
      columns: cols.map((c) => c.column_name),
    }),
    [cols],
  );
  const signature = useRef<string>(undefined);
  const [height, resize] = useState(42);
  const resultsKey = useMemo(() => crypto.randomUUID(), [results]);
  const [sheet, setSheet] = useState("");
  const [sheetDirty, setSheetDirty] = useState(false);
  const sheetCols = cols.filter((c) => qualified(c) === sheet);
  function leaveSheet() {
    if (
      sheetDirty &&
      !confirm("Descartar as alterações da planilha ainda não salvas?")
    )
      return false;
    setSheetDirty(false);
    setSheet("");
    return true;
  }
  function selectSheet(s: string, n: string) {
    const next = quote(s) + "." + quote(n);
    if (sheet === next || !ready || busy) return;
    if (!leaveSheet()) return;
    setSheet(next);
    setTool("");
  }
  const [space, setSpace] = useState("");
  useEffect(() => {
    const failed = () =>
      setSpace(
        "Falha ao gravar o workspace no armazenamento local. Exporte um backup.",
      );
    window.addEventListener("studio-storage-error", failed);
    const estimate = () =>
      void navigator.storage
        ?.estimate()
        .then(({ quota, usage }) => {
          if (quota && usage && usage / quota > 0.85)
            setSpace(
              "Armazenamento local próximo do limite. Exporte um backup.",
            );
        })
        .catch(() => undefined);
    estimate();
    const timer = setInterval(estimate, 60000);
    return () => {
      window.removeEventListener("studio-storage-error", failed);
      clearInterval(timer);
    };
  }, []);
  const selectedCols = cols.filter((c) => qualified(c) === target);
  function handleTable(s: string, n: string) {
    if (!leaveSheet()) return;
    setTarget(quote(s) + "." + quote(n));
    setTool("Registros");
  }
  function save() {
    download(tab.name, tab.sql);
  }
  useEffect(() => {
    if (!busy) return;
    const start = performance.now();
    const id = setInterval(
      () => tick(Math.round(performance.now() - start)),
      100,
    );
    return () => clearInterval(id);
  }, [busy]);
  useEffect(() => {
    function hot(e: KeyboardEvent) {
      if (document.querySelector("[role=dialog]")) return;
      if (sheet) return;
      const sqlEditor = editor.current;
      if (
        e.key === "Tab" &&
        sqlEditor?.hasTextFocus() &&
        !e.ctrlKey &&
        !e.metaKey &&
        !e.altKey
      ) {
        const snippet = sqlEditor.getContribution<{
          isInSnippet: () => boolean;
          next: () => void;
          prev: () => void;
          dispose: () => void;
        }>("snippetController2");
        if (snippet?.isInSnippet()) {
          e.preventDefault();
          e.stopPropagation();
          sqlEditor.trigger("studio", "hideSuggestWidget", null);
          if (e.shiftKey) snippet.prev();
          else snippet.next();
          return;
        }
      }
      const ctrl = e.ctrlKey || e.metaKey;
      if (ctrl && e.shiftKey && e.key.toLowerCase() === "p") {
        e.preventDefault();
        e.stopPropagation();
        editor.current?.focus();
        editor.current?.trigger("studio", "editor.action.quickCommand", null);
      }
      if (ctrl && e.key === prefs.run) {
        e.preventDefault();
        e.stopPropagation();
        if (e.shiftKey) void run(true);
        else void current();
      }
      if (ctrl && e.key.toLowerCase() === prefs.save.toLowerCase()) {
        e.preventDefault();
        e.stopPropagation();
        save();
      }
      if (
        e.shiftKey &&
        e.altKey &&
        e.key.toLowerCase() === prefs.format.toLowerCase()
      ) {
        e.preventDefault();
        e.stopPropagation();
        act(formatScript);
      }
    }
    window.addEventListener("keydown", hot, true);
    return () => window.removeEventListener("keydown", hot, true);
  });
  useEffect(() => {
    if (!ready) return;
    try {
      for (const [k, v] of Object.entries({
        [key + "tabs"]: tabs,
        [key + "active"]: active,
        [key + "history"]: hist,
        [key + "theme"]: theme,
        [key + "font"]: font,
        [key + "safe"]: safe,
        [key + "snippets"]: snippets,
        [key + "prefs"]: prefs,
        [key + "docs"]: docs,
      }))
        saveLocal(k, JSON.stringify(v));
    } catch {
      setError(
        "Sem espaço para salvar scripts e preferências. Exporte seus arquivos.",
      );
    }
  }, [tabs, active, hist, font, theme, snippets, prefs, safe, docs, ready]);
  function show(catalog: Catalog) {
    setObjects(catalog.objects);
    setCols(catalog.columns);
    setRelation(catalog.relations);
    setFunctions(catalog.functions);
    signature.current = undefined;
    if (catalog.warning) notify(catalog.warning);
  }
  const refresh = async () => {
    if (remote.current) return show(await remote.current.catalog());
    if (await adapter.current!.call("state")) return;
    const found = await adapter.current!.call<DbObject[]>("objects");
    setObjects(found);
    const c = await adapter.current!.call<Column[]>("catalog");
    setCols(c.filter((x) => x.table_schema !== "studio_meta"));
    setRelation(await adapter.current!.call("relations"));
    // Built-in functions never change, so reload only after user changes.
    const routines = JSON.stringify(
      found
        .filter((o) => ["Funções", "Procedures"].includes(o.kind))
        .map((o) => [o.schema, o.name, o.definition]),
    );
    if (routines !== signature.current) {
      setFunctions(await adapter.current!.call("functions"));
      signature.current = routines;
    }
  };
  /** Moves the whole IDE to an external connection, or back to the project. */
  async function activate(profile: Profile | null) {
    if (!ready || lock.current) return;
    if (transaction) {
      setTool("");
      setError("Confirme ou desfaça a transação aberta antes de trocar de banco.");
      setPanel("Resultados");
      return;
    }
    if (!leaveSheet()) return;
    lock.current = true;
    const before = remote.current;
    setBusy(true);
    setTool("");
    setError("");
    notify("");
    setPanel("Resultados");
    try {
      const next = profile && new RemoteDatabase(profile);
      let open = false;
      if (next) {
        open = await next.state();
        const catalog = await next.catalog().catch((e) => {
          // A failed transaction rejects every query until it is undone.
          if (open)
            return { columns: [], relations: [], objects: [], functions: [] };
          throw e;
        });
        show(catalog);
        if (open)
          notify("Esta conexão tem uma transação aberta. Confirme ou desfaça.");
      }
      remote.current = next;
      if (!next) await refresh();
      setExternal(profile);
      setContext(undefined);
      setResults([]);
      mark(editor.current);
      tx(open);
    } catch (e) {
      remote.current = before;
      setError("Falha ao abrir a conexão: " + (e as Error).message);
    } finally {
      setBusy(false);
      lock.current = false;
    }
  }
  function pick(id: string) {
    const profile = profiles.find((p) => "ext:" + p.id === id);
    if (profile) void activate(profile);
    else if (external && id === project.id) void activate(null);
    else switchTo(id);
  }
  /** Reads a script with the parser of the active dialect. */
  async function countStatements(sql: string) {
    if (!postgres) return splitStatements(sql, engine).length;
    const { statements } = await import("./statements");
    return (await statements(sql)).length;
  }
  function formatScript() {
    replace(format(tab.sql, { language: formatterLanguage[engine] }));
  }
  useEffect(() => {
    const d = new DatabaseAdapter();
    adapter.current = d;
    void (async () => {
      try {
        await d.call("open", project);
        await refresh();
        setReady(true);
        if (
          project.id === "loja" &&
          tab.sql === demo &&
          !sessionStorage.getItem(key + "visited")
        ) {
          sessionStorage.setItem(key + "visited", "1");
          const start = performance.now();
          const out = await d.call("exec", demo);
          setMs(performance.now() - start);
          setResults(out);
        }
      } catch (e) {
        setError(String(e));
      }
    })();
  }, []);
  async function current() {
    const ed = editor.current;
    const model = ed?.getModel();
    const pos = ed?.getPosition();
    if (!ed || !model || !pos) return;
    if (!ed.getSelection()?.isEmpty()) return run(false);
    try {
      const { currentStatement } = await import("./statements"),
        sql = model.getValue(),
        offset = model.getOffsetAt(pos);
      await run(
        true,
        postgres
          ? await currentStatement(sql, offset)
          : statementAt(sql, offset, engine),
      );
    } catch (e) {
      setError(String(e));
      setPanel("Resultados");
    }
  }
  function add(sql = "SELECT ", title?: string) {
    if (!leaveSheet()) return;
    const t = fresh(
      sql,
      title ?? "consulta_" + String(tabs.length + 1).padStart(2, "0") + ".sql",
    );
    setTabs((prev) => [...prev, t]);
    setActive(t.id);
    setTool("");
  }
  function close() {
    if (!confirm("Fechar este script? Exporte uma cópia se precisar dele."))
      return;
    const rest = tabs.filter((x) => x.id !== tab.id);
    if (!rest.length) rest.push(fresh("SELECT "));
    setTabs(rest);
    setActive(rest[rest.length - 1].id);
  }
  /** `confirmed` is for commands the user has just approved or clicked. */
  async function run(all: boolean, custom?: string, confirmed = false) {
    if (sheet && !leaveSheet()) return;
    if (!ready || lock.current) return;
    const ed = editor.current,
      selection = ed?.getSelection();
    const sql =
      custom ??
      (!all && selection && !selection.isEmpty()
        ? ed!.getModel()!.getValueInRange(selection)
        : (ed?.getValue() ?? tab.sql));
    if (!sql.trim()) return;
    const outside = remote.current;
    let analyzed = false;
    try {
      const routines = new Set(
        objects.filter((o) => o.kind === "Funções").map((o) => o.name),
      );
      if (outside && outside.engine !== "postgresql")
        analyzed = onlyReads(sql, outside.engine, routines);
      else {
        const { statements } = await import("./statements");
        analyzed = readOnly(await statements(sql), routines);
      }
    } catch {
      /* Invalid syntax is reported by the engine */
    }
    if (outside) {
      if (
        !analyzed &&
        !confirmed &&
        !confirm(
          "Executar em " +
            outside.profile.name +
            " (" +
            engineLabels[outside.engine] +
            ")? O comando pode alterar dados, e conexões externas não têm ponto seguro para restaurar.",
        )
      )
        return;
    } else if (safe) {
      let warning = false;
      try {
        const { statements } = await import("./statements");
        warning = risky(await statements(sql));
      } catch {
        warning = true;
      }
      if (
        warning &&
        !confirm(
          "Modo seguro: o script contém uma operação destrutiva ou não pôde ser analisado. Executar mesmo assim?",
        )
      )
        return;
    }
    // Another run may have started while this script was being analyzed.
    if (lock.current) return;
    const version = ++runVersion.current;
    lock.current = true;
    tick(0);
    hide(false);
    notify("");
    setBusy(true);
    setPanel("Resultados");
    setTool("");
    setError("");
    mark(ed);
    const start = performance.now();
    const sourceModel = ed?.getModel(),
      sourceVersion = sourceModel?.getVersionId();
    reading.current = analyzed && !transaction;
    let status = "OK",
      message = "",
      count = 0;
    try {
      const d = adapter.current!;
      if (!outside && !transaction)
        await d.call(
          "exec",
          "SET statement_timeout = " + Math.round(prefs.timeout * 1000),
        );
      if (!outside && !transaction)
        checkpoint.current = analyzed ? null : await d.call<Blob>("backup");
      if (version !== runVersion.current) return;
      setCanInterrupt(
        !!outside || reading.current || !!checkpoint.current,
      );
      const out = outside
        ? { notices: [], ...(await outside.run(sql)) }
        : await d.call("run", sql);
      if (version !== runVersion.current) return;
      tx(out.transaction);
      setResults(out.results);
      notify(out.notices.join(" · "));
      count = out.results.reduce(
        (n: number, r: Output) => n + (r.rows.length || r.affectedRows || 0),
        0,
      );
      if (!out.transaction && !analyzed)
        await refresh().catch((e) =>
          notify("Falha ao atualizar catálogo: " + e),
        );
    } catch (e: any) {
      if (version !== runVersion.current) return;
      status = e.code ?? "Erro";
      message = e.message;
      // An unreachable service has already dropped its transaction.
      tx(
        outside
          ? await outside.state().catch(() => false)
          : await adapter.current!.call("state").catch(() => transaction),
      );
      setResults([]);
      let location = "",
        at: { lineNumber: number; column: number } | undefined;
      if (
        sourceModel &&
        !sourceModel.isDisposed() &&
        sourceModel.getVersionId() === sourceVersion &&
        e.position
      ) {
        const base = custom
          ? sourceModel.getValue().indexOf(sql)
          : selection && !all && !selection.isEmpty()
            ? sourceModel.getOffsetAt(selection.getStartPosition())
            : 0;
        if (base >= 0) {
          const offset =
            base +
            Array.from(sql)
              .slice(0, Number(e.position) - 1)
              .join("").length;
          const p = sourceModel.getPositionAt(offset);
          at = p;
          location = "Linha " + p.lineNumber + ", coluna " + p.column;
          if (ed?.getModel() === sourceModel) mark(ed, offset + 1, e.message);
        }
      }
      const text = [e.code, location, e.message].filter(Boolean).join(" · ");
      setError(text);
      setFailure({
        text,
        message: e.message,
        code: e.code,
        detail: e.detail,
        hint: e.hint,
        line: at?.lineNumber,
        column: at?.column,
      });
    } finally {
      if (version !== runVersion.current) return;
      setCanInterrupt(false);
      const n = performance.now() - start;
      setMs(n);
      if (!/password|credential|secret|token/i.test(sql))
        setHist((h) => [
          {
            sql,
            message,
            count,
            time: new Date().toLocaleString("pt-BR"),
            ms: n,
            status,
            origin: outside?.profile.name,
          },
          ...h.filter((x) => x.star),
          ...h.filter((x) => !x.star).slice(0, 99),
        ]);
      setBusy(false);
      lock.current = false;
    }
  }
  async function create() {
    if (!name.trim()) return;
    const p = { id: crypto.randomUUID(), name: name.trim(), seed };
    if (backupFile) {
      const d = new DatabaseAdapter();
      try {
        await d.call("open", { ...p, restore: backupFile });
        await d.close();
        p.seed = "";
      } catch (e) {
        setError("Falha ao restaurar: " + String(e));
        setTool("");
        return;
      }
    }
    saveLocal("studio.projects", JSON.stringify([...projects, p]));
    switchTo(p.id);
  }
  function switchTo(id: string) {
    if (!leaveSheet()) return;
    if (external && transaction) {
      // Reloading would leave it open in the server.
      setTool("");
      setError("Confirme ou desfaça a transação aberta antes de trocar de banco.");
      setPanel("Resultados");
      return;
    }
    if (
      transaction &&
      !confirm("Trocar de projeto desfaz a transação aberta. Continuar?")
    )
      return;
    saveLocal("studio.active", id);
    void flushStorage()
      .catch(() => undefined)
      .finally(() => location.reload());
  }
  function toggle(t: string) {
    setTool(tool === t ? "" : t);
  }
  const tables = Array.from(
    new Set(cols.map((c) => JSON.stringify([c.table_schema, c.table_name]))),
  ).map((k) => JSON.parse(k) as [string, string]);
  const matches = (s: string) =>
    s.toLowerCase().includes(filter.trim().toLowerCase());
  const edit = (s: string) =>
    setTabs((prev) =>
      prev.map((x) => (x.id === tab.id ? { ...x, sql: s } : x)),
    );
  const replace = (sql: string) => {
    const ed = editor.current;
    if (ed)
      ed.executeEdits("studio", [
        { range: ed.getModel()!.getFullModelRange(), text: sql },
      ]);
  };
  function act(fn: () => void) {
    setTool("");
    try {
      fn();
    } catch (e) {
      setError(String(e));
    }
  }
  function lookup(word: string) {
    setTopic(findReference(word));
    setDocs(true);
  }
  function openRows(own: Column[]) {
    void run(true, preview(engine, own[0], prefs.limit));
  }
  function externalActions(id: string, own: Column[]): MenuItem[][] {
    const { table_name: table, kind } = own[0],
      isTable = kind === "r";
    const script = (
      type: "SELECT" | "INSERT" | "UPDATE" | "DELETE",
    ): MenuItem => ({
      label: "Gerar " + type,
      run: () =>
        add(
          engine === "postgresql"
            ? template(type, own)
            : externalTemplate(type, own, engine),
          type.toLowerCase() + "_" + table + ".sql",
        ),
    });
    return [
      [
        { label: "Abrir dados", run: () => openRows(own) },
        {
          label: "Visualizar relacionamentos",
          run: () => {
            hide(false);
            setPanel("Relações");
          },
        },
      ],
      [
        script("SELECT"),
        ...(isTable ? [script("INSERT"), script("UPDATE"), script("DELETE")] : []),
        ...(isTable && remote.current?.describesTables
          ? [
              {
                label: "Gerar definição da tabela",
                run: () =>
                  void remote
                    .current!.definition(own)
                    .then((sql) => add(sql, "ddl_" + table + ".sql"))
                    .catch((e) => {
                      setError(String(e));
                      setPanel("Resultados");
                    }),
              },
            ]
          : []),
      ],
      [
        ...(isTable && postgres
          ? [
              {
                label: "Alterar estrutura",
                run: () => {
                  setTarget(id);
                  setTool("Alterar tabela");
                },
              },
            ]
          : []),
        ...(externalRename(own, table, engine)
          ? [
              {
                label: "Renomear",
                run: () => {
                  const name = prompt("Novo nome", table)?.trim();
                  if (name && name !== table)
                    void run(true, externalRename(own, name, engine));
                },
              },
            ]
          : []),
        { label: "Exportar dados em CSV", run: () => void exportTable(id) },
      ],
      [
        {
          label: "Excluir",
          danger: true,
          run: () => {
            if (
              confirm(
                "Excluir " +
                  id +
                  " e todos os seus dados em " +
                  title +
                  " (" +
                  engineLabels[engine] +
                  ")? A exclusão acontece no servidor e a IDE não guarda cópia.",
              )
            )
              void run(true, externalDrop(own, engine), true);
          },
        },
      ],
    ];
  }
  function tableActions(id: string): MenuItem[][] {
    const own = cols.filter((c) => qualified(c) === id);
    if (!own.length) return [];
    if (external) return externalActions(id, own);
    const { table_schema: schema, table_name: table, kind } = own[0],
      isTable = kind === "r",
      script = (type: Parameters<typeof template>[0]): MenuItem => ({
        label: type === "DDL" ? "Gerar definição da tabela" : "Gerar " + type,
        run: () => add(template(type, own), type.toLowerCase() + "_" + table + ".sql"),
      });
    return [
      [
        { label: "Abrir dados", run: () => selectSheet(schema, table) },
        {
          label: "Visualizar estrutura",
          run: () => handleTable(schema, table),
        },
        {
          label: "Visualizar relacionamentos",
          run: () => {
            if (!leaveSheet()) return;
            hide(false);
            setPanel("Relações");
          },
        },
      ],
      [
        script("SELECT"),
        ...(isTable
          ? [script("INSERT"), script("UPDATE"), script("DELETE"), script("DDL")]
          : []),
      ],
      [
        ...(isTable
          ? [
              {
                label: "Alterar estrutura",
                run: () => {
                  setTarget(id);
                  setTool("Alterar tabela");
                },
              },
            ]
          : []),
        {
          label: "Renomear",
          run: () => {
            const name = prompt("Novo nome", table)?.trim();
            if (name && name !== table)
              void run(true, renameStatement(own, name));
          },
        },
        { label: "Exportar dados em CSV", run: () => void exportTable(id) },
      ],
      [
        {
          label: "Excluir",
          danger: true,
          run: () => {
            // Safe mode asks for its own confirmation.
            if (
              safe ||
              confirm(
                "Excluir " +
                  id +
                  " e todos os seus dados? Fora de uma transação, isso não pode ser desfeito. Para guardar uma cópia, use antes Arquivo → Backup do banco.",
              )
            )
              void run(true, dropStatement(own));
          },
        },
      ],
    ];
  }
  async function exportTable(id: string) {
    try {
      const own = cols.find((c) => qualified(c) === id)!,
        data = remote.current
          ? (
              await remote.current.run(
                "SELECT * FROM " + tableName(engine, own) + ";",
              )
            ).results[0]
          : await adapter.current!.call<Output>("query", {
              sql: "SELECT * FROM " + id,
              params: [],
            });
      download(own.table_name + ".csv", csv(data));
    } catch (e) {
      setError(String(e));
      setPanel("Resultados");
    }
  }
  /** Entries that work on the project database or need its dialect. */
  const unavailable = new Set(
    external
      ? [
          "Importar dados",
          "Backup do banco",
          "Propriedades do banco",
          "Analisar desempenho",
          ...(postgres
            ? []
            : [
                "Criar schema",
                "Alterar tabela",
                "Criar tabela",
                "Construtor de consulta",
                "Validar sintaxe",
              ]),
          ...(engine === "sqlserver"
            ? [
                "Iniciar transação",
                "Confirmar transação",
                "Desfazer transação",
                "Plano de execução",
              ]
            : []),
        ]
      : [],
  );
  const menu: Record<string, [string, () => void][]> = {
    Arquivo: [
      [
        "Novo projeto",
        () => {
          setName("");
          setBackupFile(null);
          setTool("Projetos");
        },
      ],
      ["Gerenciar projeto", () => setTool("Gerenciar projeto")],
      ["Salvar", save],
      [
        "Salvar como",
        () => {
          const n = prompt("Nome do script", tab.name);
          if (n?.trim()) {
            const name = n.endsWith(".sql") ? n : n + ".sql";
            setTabs(tabs.map((t) => (t.id === tab.id ? { ...t, name } : t)));
            download(name, tab.sql);
          }
        },
      ],
      ["Salvar todos", () => saveAll(tabs)],
      ["Importar dados", () => setTool("Importar dados")],
      ["Novo script", () => add()],
      ["Abrir .sql", () => file.current?.click()],
      ["Exportar script", () => download(tab.name, tab.sql)],
      ["Fechar script", close],
      [
        "Backup do banco",
        () =>
          void adapter
            .current!.call<Blob>("backup")
            .then((b) => download(project.name + ".tar.gz", b))
            .catch((e) => setError(String(e))),
      ],
      ["Restaurar em novo banco", () => restore.current?.click()],
    ],
    Editar: [
      ["Snippets", () => setTool("Snippets")],
      ...Object.entries({
        Recortar: "editor.action.clipboardCutAction",
        Copiar: "editor.action.clipboardCopyAction",
        Colar: "editor.action.clipboardPasteAction",
        Substituir: "editor.action.startFindReplaceAction",
        "Selecionar tudo": "editor.action.selectAll",
        "Comentar / descomentar": "editor.action.commentLine",
        "Paleta de comandos": "editor.action.quickCommand",
        "Ir para linha": "editor.action.gotoLine",
      }).map(([label, id]): [string, () => void] => [
        label,
        () => {
          editor.current?.focus();
          editor.current?.trigger("menu", id, null);
        },
      ]),
      [
        "Formatar SQL",
        formatScript,
      ],
      ["Buscar", () => editor.current?.trigger("menu", "actions.find", null)],
      ["Desfazer", () => editor.current?.trigger("menu", "undo", null)],
      ["Refazer", () => editor.current?.trigger("menu", "redo", null)],
    ],
    Banco: [
      ["Conexões e IA", () => setTool("Conexões e IA")],
      ...(external
        ? [
            ["Voltar ao banco do projeto", () => void activate(null)] as [
              string,
              () => void,
            ],
          ]
        : []),
      [
        "Criar schema",
        () => {
          const n = prompt("Nome do schema");
          if (n) add("CREATE SCHEMA " + quote(n) + ";");
        },
      ],
      [
        "Alterar tabela",
        () => {
          setTarget("");
          setTool("Alterar tabela");
        },
      ],
      ["Criar tabela", () => setTool("Criar tabela")],
      ["Propriedades do banco", () => setTool("Propriedades do banco")],
      ["Construtor de consulta", () => setTool("Construtor de consulta")],
      [
        "Novo banco de treinamento",
        () => {
          setBackupFile(null);
          setName("");
          setTool("Projetos");
        },
      ],
      [
        "Atualizar explorador",
        () => void refresh().catch((e) => setError(String(e))),
      ],
      [
        "Relacionamentos",
        () => {
          hide(false);
          setPanel("Relações");
        },
      ],
    ],
    Consulta: [
      [
        "Validar sintaxe",
        async () => {
          setPanel("Resultados");
          try {
            const { statements } = await import("./statements");
            notify(
              (await statements(tab.sql)).length +
                " instruções reconhecidas · sintaxe válida",
            );
            setError("");
          } catch (e) {
            setError(String(e));
          }
        },
      ],
      ["Iniciar transação", () => void run(true, "BEGIN", true)],
      ["Confirmar transação", () => void run(true, "COMMIT", true)],
      ["Desfazer transação", () => void run(true, "ROLLBACK", true)],
      ["Analisar desempenho", () => setTool("Desempenho")],
      ["Executar instrução atual", () => void current()],
      ["Executar seleção ou script", () => void run(false)],
      ["Executar script inteiro", () => void run(true)],
      [
        "Plano de execução",
        () =>
          void (async () => {
            try {
              if ((await countStatements(tab.sql)) !== 1)
                throw Error(
                  "Selecione um script com uma única instrução para EXPLAIN.",
                );
              await run(true, explainPrefix[engine] + tab.sql);
            } catch (e) {
              setError(String(e));
              setPanel("Resultados");
            }
          })(),
      ],
    ],
    Exibir: [
      ["Resultados", () => hide(!hidden)],
      ...["Histórico", "Relações"].map((label): [string, () => void] => [
        label,
        () => {
          hide(false);
          setPanel(label);
        },
      ]),
      ["Documentação", () => setDocs(!docs)],
      ["Modo de estudo", () => setTool("Estudo")],
      ["Alternar explorador", () => setExplore(!explore)],
      ["Preferências", () => setTool("Preferências")],
      [
        "Tela cheia",
        () =>
          document.fullscreenElement
            ? void document.exitFullscreen()
            : void document.documentElement.requestFullscreen(),
      ],
    ],
    Ajuda: [
      ["Exercícios", () => setTool("Exercícios")],
      ["Referência SQL", () => lookup("")],
      ["Tutoriais", () => setTool("Estudo")],
      ["Atalhos de teclado", () => setTool("Atalhos de teclado")],
      [
        "Documentação do PostgreSQL",
        () =>
          void window.open(
            "https://www.postgresql.org/docs/current/",
            "_blank",
            "noopener",
          ),
      ],
      ["Sobre o SQL Studio", () => setTool("Sobre o SQL Studio")],
    ],
  };
  return (
    <main
      data-theme={theme}
      style={{ zoom: prefs.zoom / 100, height: 10000 / prefs.zoom + "dvh" }}
    >
      <header>
        <span className="brand">
          <span className="mark">
            <Columns3 size={18} />
          </span>{" "}
          SQL Studio <em>IDE</em>
        </span>
        <nav
          onBlur={(e) => {
            if (
              !e.currentTarget.contains(e.relatedTarget as Node) &&
              Object.hasOwn(menu, tool)
            )
              setTool("");
          }}
        >
          {Object.entries(menu).map(([k, v]) => (
            <div key={k}>
              <button onClick={() => toggle(k)}>{k}</button>
              {tool === k && (
                <section className="menu">
                  {v.filter(([s]) => !unavailable.has(s)).map(([s, fn]) => (
                    <button key={s} onClick={() => act(fn)}>
                      {s}
                    </button>
                  ))}
                </section>
              )}
            </div>
          ))}
        </nav>
        <div className="grow" />
        <span className="local">
          <i /> {external ? "Conexão externa" : "Ambiente local"}
        </span>
      </header>
      <div className="body">
        <aside className="rail">
          {[
            [FolderTree, "Explorador"],
            [History, "Histórico"],
            [Workflow, "Relações"],
            [LibraryBig, "Documentação"],
            [BookOpen, "Estudo"],
            [Settings2, "Preferências"],
          ].map(([Icon, label]: any) => (
            <button
              key={label}
              title={label}
              aria-label={label}
              aria-pressed={
                label === "Explorador"
                  ? explore
                  : label === "Documentação"
                    ? docs
                    : undefined
              }
              onClick={() =>
                label === "Explorador"
                  ? setExplore(!explore)
                  : label === "Documentação"
                    ? setDocs(!docs)
                    : ["Histórico", "Relações"].includes(label)
                    ? (hide(false), setPanel(label))
                    : toggle(label)
              }
            >
              <Icon size={19} />
            </button>
          ))}
        </aside>
        {explore && (
          <aside className="explorer">
            <div className="eyebrow">
              EXPLORADOR
              <button
                aria-label="Novo banco"
                onClick={() => {
                  setName("");
                  setBackupFile(null);
                  setTool("Projetos");
                }}
              >
                <Plus size={16} />
              </button>
            </div>
            <label className="project">
              <Database size={17} />
              <select
                aria-label="Banco ativo"
                value={external ? "ext:" + external.id : project.id}
                disabled={busy}
                onChange={(e) => pick(e.target.value)}
              >
                {projects.map((p) => (
                  <option key={p.id} value={p.id}>
                    {p.name}
                  </option>
                ))}
                {profiles.length > 0 && (
                  <optgroup label="Conexões externas">
                    {profiles.map((p) => (
                      <option key={p.id} value={"ext:" + p.id}>
                        {p.name}
                      </option>
                    ))}
                  </optgroup>
                )}
              </select>
            </label>
            <label className="search">
              <Search size={14} />
              <input
                placeholder="Buscar tabela…"
                value={filter}
                onChange={(e) => setFilter(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === "Escape") setFilter("");
                }}
              />
            </label>
            <div className="tree">
              {Array.from(new Set(tables.map((t) => t[0]))).map((schema) => {
                const list = tables.filter(
                  (t) => t[0] === schema && matches(t[1]),
                );
                if (!list.length) return null;
                return (
                  <details key={schema} open className="tree-group">
                    <summary data-count={list.length}>
                      <ChevronRight size={14} className="twist" />
                      <span>{schema}</span>
                    </summary>
                    {list.map(([s, n]) => {
                      const id = quote(s) + "." + quote(n),
                        columns = cols.filter((c) => qualified(c) === id),
                        view = ["v", "m"].includes(columns[0].kind);
                      return (
                        <details key={n} className="tree-table">
                          <summary
                            className={sheet === id ? "selected-table" : ""}
                            title={
                              (columns[0].kind === "m"
                                ? "View materializada "
                                : view
                                  ? "View "
                                  : "Tabela ") +
                              n +
                              " · clique para abrir os dados, botão direito para mais ações"
                            }
                            onClick={(e) => {
                              if ((e.target as Element).closest(".twist"))
                                return;
                              if (
                                sheet !== id &&
                                e.currentTarget.parentElement?.hasAttribute(
                                  "open",
                                )
                              )
                                e.preventDefault();
                              if (external) openRows(columns);
                              else selectSheet(s, n);
                            }}
                            onContextMenu={(e) => {
                              e.preventDefault();
                              setContext({ x: e.clientX, y: e.clientY, id });
                            }}
                          >
                            <ChevronRight size={14} className="twist" />
                            {view ? <Eye size={15} /> : <Table2 size={15} />}
                            <span>{n}</span>
                          </summary>
                          <div className="tree-actions">
                            <button
                              aria-label="Abrir SELECT"
                              title="Abrir SELECT no editor"
                              onClick={() =>
                                add(
                                  external
                                    ? preview(engine, columns[0])
                                    : "SELECT * FROM " + id + " LIMIT 100;",
                                )
                              }
                            >
                              <Terminal size={13} />
                              SELECT
                            </button>
                            {!external && (
                              <button
                                aria-label="Dados e estrutura"
                                title="Dados e estrutura em formulário"
                                onClick={() => handleTable(s, n)}
                              >
                                <Rows3 size={13} />
                                Estrutura
                              </button>
                            )}
                            {!view && postgres && (
                              <button
                                aria-label="Alterar tabela"
                                title="Alterar tabela"
                                onClick={() => {
                                  setTarget(id);
                                  setTool("Alterar tabela");
                                }}
                              >
                                <Pencil size={13} />
                                Alterar
                              </button>
                            )}
                          </div>
                          <ul className="tree-columns">
                            {columns.map((c) => (
                              <li key={c.column_name}>
                                <ColumnIcon column={c} />
                                <span title={c.comment || c.column_name}>
                                  {c.column_name}
                                </span>
                                <small title={c.data_type}>
                                  {shortType(c.data_type)}
                                </small>
                              </li>
                            ))}
                          </ul>
                          <TableObjects
                            columns={columns}
                            objects={objects}
                            open={add}
                          />
                        </details>
                      );
                    })}
                  </details>
                );
              })}
              {ready && !tables.length && (
                <p className="tree-empty">
                  Este banco ainda não tem tabelas.
                  {postgres && (
                    <button onClick={() => setTool("Criar tabela")}>
                      <Plus size={13} />
                      Criar a primeira
                    </button>
                  )}
                </p>
              )}
              {filter && !tables.some((t) => matches(t[1])) && (
                <p className="tree-empty">Nenhuma tabela com “{filter}”.</p>
              )}
              {Array.from(new Set(objects.map((o) => o.kind))).map((k) => {
                const list = objects.filter(
                  (o) => o.kind === k && matches(o.schema + "." + o.name),
                );
                if (!list.length) return null;
                return (
                  <details key={k} className="tree-group">
                    <summary data-count={list.length}>
                      <ChevronRight size={14} className="twist" />
                      <span>{k}</span>
                    </summary>
                    {list.map((o, i) => (
                      <button
                        key={i}
                        className="tree-leaf"
                        title={o.schema + "." + o.name}
                        onClick={() =>
                          add(
                            o.definition ||
                              "SELECT * FROM " +
                                quote(o.schema) +
                                "." +
                                quote(o.name) +
                                ";",
                          )
                        }
                      >
                        <span>{o.name}</span>
                      </button>
                    ))}
                  </details>
                );
              })}
              {(external || projects.length > 1) && (
                <details className="tree-group">
                  <summary
                    data-count={projects.length - (external ? 0 : 1)}
                  >
                    <ChevronRight size={14} className="twist" />
                    <span>Outros bancos</span>
                  </summary>
                  {projects
                    .filter((p) => external || p.id !== project.id)
                    .map((p) => (
                      <button
                        key={p.id}
                        className="tree-leaf"
                        title={"Trocar para " + p.name}
                        onClick={() => pick(p.id)}
                      >
                        <Database size={13} />
                        <span>{p.name}</span>
                      </button>
                    ))}
                </details>
              )}
            </div>
            <div className="engine">
              <Database size={16} />
              <div>
                {engineLabels[engine]}
                <small>
                  {external ? "Serviço local · 127.0.0.1" : "PGlite · IndexedDB"}
                </small>
              </div>
            </div>
          </aside>
        )}
        <article>
          {!external && sheetCols.length > 0 && adapter.current && (
            <Spreadsheet
              key={sheet}
              cols={sheetCols}
              db={adapter.current}
              open={add}
              onDirty={setSheetDirty}
              editor={() => {
                setSheetDirty(false);
                setSheet("");
              }}
              manage={() => {
                setSheetDirty(false);
                setSheet("");
                setTarget(sheet);
                setTool("Registros");
              }}
            />
          )}
          <div
            className="sql-workspace"
            style={sheetCols.length ? { display: "none" } : undefined}
          >
            <div className="crumb">
              Workspace <span>/</span> {title} <span>/</span>{" "}
              <b>Editor SQL</b>
            </div>
            <div className="tabs">
              {tabs.map((t) => (
                <button
                  className={tab.id === t.id ? "selected" : ""}
                  key={t.id}
                  onClick={() => setActive(t.id)}
                >
                  <FileCode2 size={14} />
                  {t.name}
                </button>
              ))}
              <button
                title="Novo script"
                aria-label="Novo script"
                onClick={() => add()}
              >
                <Plus size={16} />
              </button>
            </div>
            <div className="toolbar">
              <button
                className="primary"
                disabled={!ready || busy}
                onClick={() => void run(false)}
              >
                <Play size={14} />
                {busy ? "Executando…" : "Executar"}
              </button>
              {busy && (
                <button
                  disabled={!canInterrupt}
                  onClick={() => void interrupt()}
                >
                  {external ? "Interromper" : "Interromper e recuperar"}
                </button>
              )}
              {error.startsWith("Falha ao recuperar") && checkpoint.current && (
                <button
                  onClick={() =>
                    download("ponto-seguro.tar.gz", checkpoint.current!)
                  }
                >
                  Exportar ponto seguro
                </button>
              )}
              <kbd title="Executar instrução atual ou seleção">
                Ctrl + {prefs.run}
              </kbd>
              <div className="divider" />
              <button
                onClick={() => act(formatScript)}
              >
                Formatar
              </button>
              <div className="grow" />
              <button onClick={() => setTool("Snippets")}>Snippets</button>
              {transaction ? (
                <>
                  <b className="tx">Transação aberta</b>
                  <button
                    disabled={busy}
                    onClick={() => void run(true, "COMMIT", true)}
                  >
                    Confirmar
                  </button>
                  <button
                    disabled={busy}
                    onClick={() => void run(true, "ROLLBACK", true)}
                  >
                    Desfazer transação
                  </button>
                </>
              ) : (
                engine !== "sqlserver" && (
                  <button
                    disabled={!ready || busy}
                    onClick={() => void run(true, "BEGIN", true)}
                  >
                    BEGIN
                  </button>
                )
              )}
              <small>{engineLabels[engine]}</small>
            </div>
            <Editor
              prefix={key}
              id={tab.id}
              ids={tabs.map((t) => t.id)}
              sql={tab.sql}
              columns={cols}
              relations={relation}
              objects={objects}
              functions={functions}
              reference={lookup}
              engine={engine}
              custom={snippets}
              prefs={prefs}
              theme={theme}
              font={font}
              ready={(e) => (editor.current = e)}

              change={edit}
            />
            {!hidden && (
              <div
                role="separator"
                tabIndex={0}
                aria-label="Altura dos resultados"
                aria-valuemin={25}
                aria-valuemax={70}
                aria-valuenow={height}
                className="split"
                onKeyDown={(e) => {
                  if (e.key === "ArrowUp") resize(Math.min(70, height + 5));
                  if (e.key === "ArrowDown") resize(Math.max(25, height - 5));
                }}
                onPointerDown={(e) =>
                  e.currentTarget.setPointerCapture(e.pointerId)
                }
                onPointerMove={(e) => {
                  if (e.currentTarget.hasPointerCapture(e.pointerId)) {
                    const r =
                      e.currentTarget.parentElement!.getBoundingClientRect();
                    resize(
                      Math.round(
                        Math.min(
                          70,
                          Math.max(
                            25,
                            ((r.bottom - e.clientY) * 100) / r.height,
                          ),
                        ),
                      ),
                    );
                  }
                }}
              />
            )}
            <section
              className="result"
              style={hidden ? { display: "none" } : { height: height + "%" }}
            >
              <div className="panels">
                {["Resultados", "Histórico", "Relações"].map((s) => (
                  <button
                    className={panel === s ? "on" : ""}
                    key={s}
                    onClick={() => setPanel(s)}
                  >
                    {s}
                  </button>
                ))}
              </div>
              {panel === "Resultados" ? (
                <>
                  {notice && <small role="status">{notice}</small>}
                  <Results
                  key={resultsKey}
                    outputs={results}
                    ms={ms}
                    error={error}
                    failure={failure}
                    names={names}
                    locate={(lineNumber, column) => {
                      const ed = editor.current;
                      ed?.setPosition({ lineNumber, column });
                      ed?.revealLineInCenter(lineNumber);
                      ed?.focus();
                    }}
                    limit={prefs.limit}
                  />
                </>
              ) : panel === "Histórico" ? (
                <Log
                  entries={hist}
                  change={setHist}
                  open={add}
                  run={(s) => void run(true, s)}
                />
              ) : (
                <Diagram
                  key={external?.id ?? ""}
                  generate={postgres}
                  cols={cols}
                  relations={relation}
                  objects={objects}
                  prefix={key + (external ? "ext." + external.id + "." : "")}
                  open={add}
                />
              )}
            </section>
          </div>
        </article>
        {docs && (
          <ReferencePanel
            item={topic}
            select={setTopic}
            open={add}
            close={() => setDocs(false)}
          />
        )}
      </div>
      {context && (
        <TableMenu
          x={context.x}
          y={context.y}
          zoom={prefs.zoom / 100}
          title={cols.find((c) => qualified(c) === context.id)?.table_name ?? ""}
          groups={tableActions(context.id)}
          close={closeContext}
        />
      )}
      <footer>
        <PWA />
        <Terminal size={13} />
        {busy
          ? "Executando · " + elapsed + " ms"
          : ready
            ? "Conectado"
            : error
              ? "Falha na conexão"
              : "Iniciando banco…"}
        <div className="grow" />
        {space && <span role="status">{space}</span>}
        <button onClick={() => hide(!hidden)}>
          {hidden ? "Mostrar resultados" : "Recolher resultados"}
        </button>
        {title} · {engineLabels[engine]} <span>UTF-8</span>
      </footer>
      {[
        "Projetos",
        "Registros",
        "Snippets",
        "Gerenciar projeto",
        "Alterar tabela",
        "Desempenho",
        "Conexões e IA",
        "Importar dados",
        "Preferências",
        "Estudo",
        "Exercícios",
        "Criar tabela",
        "Construtor de consulta",
        "Atalhos de teclado",
        "Propriedades do banco",
        "Sobre o SQL Studio",
      ].includes(tool) && (
        <div className="overlay">
          <section
            className="dialog"
            aria-modal="true"
            role="dialog"
            aria-label={tool}
          >
            <div className="eyebrow">
              SQL STUDIO
              <button onClick={() => setTool("")} aria-label="Fechar">
                ✕
              </button>
            </div>
            <h2>
              {tool === "Projetos"
                ? backupFile
                  ? "Restaurar backup"
                  : "Novo banco de treinamento"
                : tool}
            </h2>
            {tool === "Atalhos de teclado" ? (
              <Shortcuts prefs={prefs} edit={() => setTool("Preferências")} />
            ) : tool === "Sobre o SQL Studio" ? (
              <About />
            ) : tool === "Propriedades do banco" && adapter.current ? (
              <Properties
                db={adapter.current}
                name={project.name}
                cols={cols}
                objects={objects}
              />
            ) : tool === "Conexões e IA" ? (
              <Integrations
                sql={tab.sql}
                open={add}
                profiles={profiles}
                found={setProfiles}
                activate={(profile) => void activate(profile)}
              />
            ) : tool === "Snippets" ? (
              <Snippets
                custom={snippets}
                save={setSnippets}
                insert={(body) => {
                  setTool("");
                  requestAnimationFrame(() => {
                    const ed = editor.current!;
                    ed.focus();
                    const controller = ed.getContribution<{
                      insert: (body: string) => void;
                      dispose: () => void;
                    }>("snippetController2");
                    if (controller) controller.insert(body);
                    else ed.trigger("menu", "type", { text: body });
                  });
                }}
              />
            ) : tool === "Registros" &&
              adapter.current &&
              selectedCols.length ? (
              <Records cols={selectedCols} db={adapter.current} open={add} />
            ) : tool === "Gerenciar projeto" && adapter.current ? (
              <Workspace
                db={adapter.current}
                project={project}
                projects={projects}
                prefix={key}
                switchTo={switchTo}
              />
            ) : tool === "Desempenho" && adapter.current ? (
              <Performance
                db={adapter.current}
                tabs={tabs}
                active={tab}
                refresh={refresh}
              />
            ) : tool === "Importar dados" && adapter.current ? (
              <ImportData
                db={adapter.current}
                done={async () => {
                  await refresh();
                  setTool("");
                }}
              />
            ) : tool === "Exercícios" ? (
              <Practice prefix={key} />
            ) : [
                "Criar tabela",
                "Alterar tabela",
                "Construtor de consulta",
              ].includes(tool) ? (
              <Designer
                relations={relation}
                initial={target}
                key={tool}
                mode={tool}
                cols={cols}
                open={add}
                execute={(sql) => {
                  add(sql);
                  void run(true, sql);
                }}
              />
            ) : tool === "Projetos" ? (
              <form
                onSubmit={(e) => {
                  e.preventDefault();
                  void create();
                }}
              >
                <label>
                  Nome
                  <input
                    autoFocus
                    required
                    value={name}
                    onChange={(e) => setName(e.target.value)}
                  />
                </label>
                {!backupFile && (
                  <label>
                    Dados iniciais
                    <select
                      value={seed}
                      onChange={(e) => setSeed(e.target.value)}
                    >
                      {Object.keys(seeds).map((s) => (
                        <option key={s}>{s}</option>
                      ))}
                    </select>
                  </label>
                )}
                <button disabled={!ready || busy} className="primary">
                  Criar banco
                </button>
              </form>
            ) : tool === "Preferências" ? (
              <>
                <label>
                  Tema
                  <select
                    aria-label="Tema"
                    value={theme}
                    onChange={(e) => setTheme(e.target.value)}
                  >
                    {["escuro", "profissional", "claro", "contraste"].map(
                      (x) => (
                        <option key={x}>{x}</option>
                      ),
                    )}
                  </select>
                </label>
                <label>
                  Modo seguro
                  <input
                    type="checkbox"
                    checked={safe}
                    onChange={(e) => {
                      setSafe(e.target.checked);
                      saveLocal(
                        "studio.safe",
                        JSON.stringify(e.target.checked),
                      );
                    }}
                  />
                </label>
                <label>
                  Fonte do editor
                  <input
                    type="range"
                    min="12"
                    max="24"
                    value={font}
                    onChange={(e) => setFont(+e.target.value)}
                  />
                  {font} px
                </label>
                <Settings prefs={prefs} change={setPrefs} />
                <p>
                  Limpar os dados do navegador remove os bancos locais. Use
                  Arquivo → Backup do banco para guardar uma cópia.
                </p>
              </>
            ) : (
              <Study
                prefix={key}
                open={add}
                practice={() => setTool("Exercícios")}
                error={error}
                sql={tab.sql}
              />
            )}
          </section>
        </div>
      )}
      <input
        ref={file}
        hidden
        type="file"
        accept=".sql,.txt"
        onChange={async (e) => {
          const f = e.target.files?.[0];
          if (f) add(await f.text(), f.name);
          e.target.value = "";
        }}
      />
      <input
        ref={restore}
        hidden
        type="file"
        onChange={(e) => {
          const f = e.target.files?.[0];
          if (f) {
            setBackupFile(f);
            setName("Restaurado");
            setTool("Projetos");
          }
          e.target.value = "";
        }}
      />
    </main>
  );
}
createRoot(document.getElementById("root")!).render(<App />);
