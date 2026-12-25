import { saveLocal, removeLocal, flushStorage } from "./storage";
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
import { qualified, type DbObject, type Relation } from "./database/catalog";
import { risky, hint } from "./diagnostics";
import { useDialogKeys } from "./useDialogKeys";
import { ImportData } from "./ImportData";
import { Diagram } from "./Diagram";
import { Practice } from "./Practice";
import { Designer } from "./Designer";
import React, { useState, useEffect, useRef, useMemo } from "react";
import { createRoot } from "react-dom/client";
import {
  Database,
  Table2,
  Play,
  Plus,
  BookOpen,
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
import { type Column, type Output, quote } from "./database/catalog";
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
  async function interrupt() {
    const backup = checkpoint.current;
    if (
      !backup ||
      !adapter.current ||
      !confirm(
        "Interromper e restaurar o ponto seguro anterior? As alterações desta execução e da transação aberta serão descartadas.",
      )
    )
      return;
    ++runVersion.current;
    setCanInterrupt(false);
    setReady(false);
    setBusy(true);
    try {
      await adapter.current.restoreCheckpoint(backup);
      tx(false);
      await refresh();
      setResults([]);
      setError(
        "Execução interrompida. Banco restaurado para o ponto seguro anterior.",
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
    [cols, setCols] = useState<Column[]>([]),
    [results, setResults] = useState<Output[]>([]),
    [error, setError] = useState(""),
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
    [transaction, tx] = useState(false),
    [notice, notify] = useState(""),
    [hidden, hide] = useState(false),
    [elapsed, tick] = useState(0);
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
        act(() => replace(format(tab.sql, { language: "postgresql" })));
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
      }))
        saveLocal(k, JSON.stringify(v));
    } catch {
      setError(
        "Sem espaço para salvar scripts e preferências. Exporte seus arquivos.",
      );
    }
  }, [tabs, active, hist, font, theme, snippets, prefs, safe, ready]);
  const refresh = async () => {
    if (await adapter.current!.call("state")) return;
    setObjects(await adapter.current!.call("objects"));
    const c = await adapter.current!.call<Column[]>("catalog");
    setCols(c.filter((x) => x.table_schema !== "studio_meta"));
    setRelation(await adapter.current!.call("relations"));
  };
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
      const { currentStatement } = await import("./statements");
      await run(
        true,
        await currentStatement(model.getValue(), model.getOffsetAt(pos)),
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
  async function run(all: boolean, custom?: string) {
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
    if (safe) {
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
      if (lock.current) return;
    }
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
    let status = "OK",
      message = "",
      count = 0;
    try {
      const d = adapter.current!;
      if (!transaction)
        await d.call(
          "exec",
          "SET statement_timeout = " + Math.round(prefs.timeout * 1000),
        );
      if (!transaction) {
        checkpoint.current = await d.call<Blob>("backup");
      }
      if (version !== runVersion.current) return;
      setCanInterrupt(!!checkpoint.current);
      const out = await d.call("run", sql);
      if (version !== runVersion.current) return;
      tx(out.transaction);
      setResults(out.results);
      notify(out.notices.join(" · "));
      count = out.results.reduce(
        (n: number, r: Output) => n + (r.rows.length || r.affectedRows || 0),
        0,
      );
      if (!out.transaction)
        await refresh().catch((e) =>
          notify("Falha ao atualizar catálogo: " + e),
        );
    } catch (e: any) {
      if (version !== runVersion.current) return;
      status = e.code ?? "Erro";
      message = e.message;
      tx(await adapter.current!.call("state").catch(() => transaction));
      setResults([]);
      let location = "";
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
          location = "Linha " + p.lineNumber + ", coluna " + p.column;
          if (ed?.getModel() === sourceModel) mark(ed, offset + 1, e.message);
        }
      }
      setError(
        [e.code, location, e.message, hint[e.code]].filter(Boolean).join(" · "),
      );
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
  function show(t: string) {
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
        () => replace(format(tab.sql, { language: "postgresql" })),
      ],
      ["Buscar", () => editor.current?.trigger("menu", "actions.find", null)],
      ["Desfazer", () => editor.current?.trigger("menu", "undo", null)],
      ["Refazer", () => editor.current?.trigger("menu", "redo", null)],
    ],
    Banco: [
      ["Conexões e IA", () => setTool("Conexões e IA")],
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
      ["Iniciar transação", () => void run(true, "BEGIN")],
      ["Confirmar transação", () => void run(true, "COMMIT")],
      ["Desfazer transação", () => void run(true, "ROLLBACK")],
      ["Analisar desempenho", () => setTool("Desempenho")],
      ["Executar instrução atual", () => void current()],
      ["Executar seleção ou script", () => void run(false)],
      ["Executar script inteiro", () => void run(true)],
      [
        "Plano de execução",
        () =>
          void (async () => {
            try {
              const { statements } = await import("./statements");
              if ((await statements(tab.sql)).length !== 1)
                throw Error(
                  "Selecione um script com uma única instrução para EXPLAIN.",
                );
              await run(true, "EXPLAIN " + tab.sql);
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
      ["Referência SQL", () => setTool("Estudo")],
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
              <button onClick={() => show(k)}>{k}</button>
              {tool === k && (
                <section className="menu">
                  {v.map(([s, fn]) => (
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
          <i /> Ambiente local
        </span>
      </header>
      <div className="body">
        <aside className="rail">
          {[
            [FolderTree, "Explorador"],
            [History, "Histórico"],
            [Workflow, "Relações"],
            [BookOpen, "Estudo"],
            [Settings2, "Preferências"],
          ].map(([Icon, label]: any) => (
            <button
              key={label}
              title={label}
              aria-label={label}
              aria-pressed={label === "Explorador" ? explore : undefined}
              onClick={() =>
                label === "Explorador"
                  ? setExplore(!explore)
                  : ["Histórico", "Relações"].includes(label)
                    ? (hide(false), setPanel(label))
                    : show(label)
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
                value={project.id}
                onChange={(e) => switchTo(e.target.value)}
              >
                {projects.map((p) => (
                  <option key={p.id} value={p.id}>
                    {p.name}
                  </option>
                ))}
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
                              (view ? "View " : "Tabela ") +
                              n +
                              " · clique para abrir os dados"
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
                              selectSheet(s, n);
                            }}
                            onContextMenu={(e) => {
                              e.preventDefault();
                              handleTable(s, n);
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
                                add("SELECT * FROM " + id + " LIMIT 100;")
                              }
                            >
                              <Terminal size={13} />
                              SELECT
                            </button>
                            <button
                              aria-label="Dados e estrutura"
                              title="Dados e estrutura em formulário"
                              onClick={() => handleTable(s, n)}
                            >
                              <Rows3 size={13} />
                              Estrutura
                            </button>
                            {!view && (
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
                        </details>
                      );
                    })}
                  </details>
                );
              })}
              {ready && !tables.length && (
                <p className="tree-empty">
                  Este banco ainda não tem tabelas.
                  <button onClick={() => setTool("Criar tabela")}>
                    <Plus size={13} />
                    Criar a primeira
                  </button>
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
              {projects.length > 1 && (
                <details className="tree-group">
                  <summary data-count={projects.length - 1}>
                    <ChevronRight size={14} className="twist" />
                    <span>Outros bancos</span>
                  </summary>
                  {projects
                    .filter((p) => p.id !== project.id)
                    .map((p) => (
                      <button
                        key={p.id}
                        className="tree-leaf"
                        title={"Trocar para " + p.name}
                        onClick={() => switchTo(p.id)}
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
                PostgreSQL<small>PGlite · IndexedDB</small>
              </div>
            </div>
          </aside>
        )}
        <article>
          {sheetCols.length > 0 && adapter.current && (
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
              Workspace <span>/</span> {project.name} <span>/</span>{" "}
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
                  Interromper e recuperar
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
                onClick={() =>
                  act(() =>
                    replace(format(tab.sql, { language: "postgresql" })),
                  )
                }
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
                    onClick={() => void run(true, "COMMIT")}
                  >
                    Confirmar
                  </button>
                  <button
                    disabled={busy}
                    onClick={() => void run(true, "ROLLBACK")}
                  >
                    Desfazer transação
                  </button>
                </>
              ) : (
                <button
                  disabled={!ready || busy}
                  onClick={() => void run(true, "BEGIN")}
                >
                  BEGIN
                </button>
              )}
              <small>PostgreSQL</small>
            </div>
            <Editor
              prefix={key}
              id={tab.id}
              ids={tabs.map((t) => t.id)}
              sql={tab.sql}
              columns={cols}
              relations={relation}
              objects={objects}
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
                  cols={cols}
                  relations={relation}
                  prefix={key}
                  open={add}
                />
              )}
            </section>
          </div>
        </article>
      </div>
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
        {project.name} · PostgreSQL <span>UTF-8</span>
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
            {tool === "Conexões e IA" ? (
              <Integrations sql={tab.sql} open={add} />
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
