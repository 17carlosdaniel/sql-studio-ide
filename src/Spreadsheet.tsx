import { useState, useEffect, useMemo, useRef } from "react";
import {
  ArrowDown,
  ArrowUp,
  ChevronsLeft,
  ChevronsRight,
  Copy,
  Download,
  FileCode2,
  Plus,
  RefreshCw,
  RotateCcw,
  Rows3,
  Save,
  Search,
  Table2,
  Trash2,
} from "lucide-react";
import { ColumnIcon, isNumeric, shortType } from "./ColumnIcon";
import { Structure } from "./Structure";
import type { DatabaseAdapter } from "./database/adapter";
import { qualified, quote, type Column, type Output } from "./database/catalog";
import {
  changesForSheet,
  excelColumn,
  type SheetRow,
  type SheetValue,
} from "./sheet-sql";
import { download } from "./Results";
import { csv } from "./database/catalog";
export function Spreadsheet({
  cols,
  db,
  editor,
  manage,
  open,
  onDirty,
}: {
  cols: Column[];
  db: DatabaseAdapter;
  editor: () => void;
  manage: () => void;
  open: (sql: string) => void;
  onDirty: (dirty: boolean) => void;
}) {
  const table = qualified(cols[0]),
    editable = cols[0].kind === "r" && cols.some((c) => c.pk);
  const [rows, R] = useState<SheetRow[]>([]),
    [draft, D] = useState<Record<number, SheetRow>>({}),
    [added, A] = useState<SheetRow[]>([]),
    [removed, Z] = useState<number[]>([]),
    [page, P] = useState(0),
    [query, Q] = useState(""),
    [search, S] = useState(""),
    [sort, O] = useState(cols.findIndex((c) => c.pk)),
    [desc, V] = useState(false),
    [busy, B] = useState(true),
    [error, E] = useState(""),
    [notice, N] = useState(""),
    [selected, C] = useState<[number, number]>([0, 0]),
    [showSQL, G] = useState(false),
    [tab, T] = useState("Dados"),
    [size, W] = useState(100),
    [total, U] = useState<number>(),
    [ms, X] = useState(0),
    [picked, K] = useState<number[]>([]);
  const grid = useRef<HTMLTableElement>(null),
    request = useRef(0);
  const pending = Object.keys(draft).length + added.length + removed.length;
  useEffect(() => {
    onDirty(!!pending);
    return () => onDirty(false);
  }, [pending, onDirty]);
  useEffect(() => {
    function leave(e: BeforeUnloadEvent) {
      if (pending) {
        e.preventDefault();
        e.returnValue = "";
      }
    }
    window.addEventListener("beforeunload", leave);
    return () => window.removeEventListener("beforeunload", leave);
  }, [pending]);
  const statements = useMemo(
    () => (editable ? changesForSheet(cols, rows, draft, removed, added) : []),
    [cols, rows, draft, removed, added, editable],
  );
  const visible = rows.slice(0, size);
  const widths = useMemo(
    () =>
      cols.map((c, i) =>
        Math.min(
          340,
          Math.max(
            110,
            c.column_name.length * 8 + 74,
            ...rows.map((r) => (r[i]?.length ?? 4) * 7.3 + 24),
          ),
        ),
      ),
    [cols[0], rows],
  );
  function clear() {
    K([]);
    D({});
    A([]);
    Z([]);
  }
  async function load() {
    const id = ++request.current;
    B(true);
    E("");
    K([]);
    try {
      const filter = search
          ? " WHERE " +
            cols
              .map((c) => quote(c.column_name) + "::text ILIKE $1")
              .join(" OR ")
          : "",
        order =
          sort >= 0
            ? " ORDER BY " +
              '"__sheet".' +
              quote(cols[sort].column_name) +
              (desc ? " DESC" : " ASC") +
              cols
                .filter((c, i) => c.pk && i !== sort)
                .map((c) => ', "__sheet".' + quote(c.column_name))
                .join("")
            : "",
        params = search ? ["%" + search + "%"] : [],
        start = performance.now();
      const result = await db.call<Output>("query", {
        sql:
          "SELECT " +
          cols.map((c) => quote(c.column_name) + "::text").join(", ") +
          " FROM " +
          table +
          ' AS "__sheet"' +
          filter +
          order +
          " LIMIT " +
          (size + 1) +
          " OFFSET " +
          page * size,
        params,
      });
      if (id !== request.current) return;
      X(performance.now() - start);
      R(result.rows as SheetRow[]);
      B(false);
      U(undefined);
      const all = await db.call<Output>("query", {
        sql: "SELECT count(*) FROM " + table + filter,
        params,
      });
      if (id === request.current) U(Number(all.rows[0][0]));
    } catch (e) {
      if (id === request.current) E(String(e));
    } finally {
      if (id === request.current) B(false);
    }
  }
  useEffect(() => {
    void load();
    return () => {
      request.current++;
    };
  }, [table, page, size, search, sort, desc]);
  useEffect(() => {
    const timer = setTimeout(() => {
      if (!pending && query !== search) {
        P(0);
        S(query);
      }
    }, 300);
    return () => clearTimeout(timer);
  }, [query, pending, search]);
  function change(row: number, column: number, value: SheetValue) {
    if (
      !editable ||
      busy ||
      removed.includes(row) ||
      cols[column].generated ||
      cols[column].identity_mode === "a"
    )
      return;
    N("");
    if (row >= visible.length) {
      const next = added.map((r) => [...r]);
      if (!next[row - visible.length]) return;
      next[row - visible.length][column] = value;
      A(next);
      return;
    }
    const next = [...(draft[row] ?? rows[row])];
    next[column] = value;
    const updated = { ...draft, [row]: next };
    if (next.every((v, i) => v === rows[row][i])) delete updated[row];
    D(updated);
  }
  function focus(row: number, col: number) {
    const target = grid.current?.querySelector<HTMLInputElement>(
      '[data-row="' + row + '"][data-col="' + col + '"]',
    );
    if (target) {
      target.focus();
      target.select();
      C([row, col]);
      return true;
    }
    return false;
  }
  function key(
    e: React.KeyboardEvent<HTMLInputElement>,
    row: number,
    col: number,
  ) {
    if (e.key === "Enter") {
      e.preventDefault();
      focus(row + (e.shiftKey ? -1 : 1), col);
    }
    if (e.altKey && e.key === "Delete" && !cols[col].required) {
      e.preventDefault();
      change(row, col, null);
    }
    if (e.key === "Escape") {
      e.preventDefault();
      if (row < visible.length) change(row, col, rows[row][col]);
      else change(row, col, undefined);
    }
    if (e.key === "Tab") {
      const next = e.shiftKey ? -1 : 1,
        colIndex = col + next;
      if (colIndex >= 0 && colIndex < cols.length) {
        if (focus(row, colIndex)) e.preventDefault();
      } else {
        if (focus(row + next, e.shiftKey ? cols.length - 1 : 0))
          e.preventDefault();
      }
    }
  }
  async function paste(
    e: React.ClipboardEvent<HTMLInputElement>,
    row: number,
    col: number,
  ) {
    const text = e.clipboardData.getData("text/plain");
    if (!/[\t\r\n]/.test(text)) return;
    e.preventDefault();
    const block = text
      .replace(/\r\n/g, "\n")
      .replace(/\n$/, "")
      .split("\n")
      .map((line) => line.split("\t"));
    if (
      block.length > 500 ||
      block.some((line) => line.length + col > cols.length)
    ) {
      E("Cole até 500 linhas dentro das colunas disponíveis.");
      return;
    }
    const existing = { ...draft },
      newRows = added.map((r) => [...r]);
    for (let a = 0; a < block.length; a++) {
      const rowIndex = row + a;
      if (removed.includes(rowIndex)) continue;
      if (rowIndex >= visible.length) {
        if (!editable) break;
        while (newRows.length <= rowIndex - visible.length)
          newRows.push(cols.map(() => undefined));
      }
      const target =
        rowIndex < visible.length
          ? [...(existing[rowIndex] ?? rows[rowIndex])]
          : newRows[rowIndex - visible.length];
      for (let b = 0; b < block[a].length; b++) {
        const column = col + b;
        if (!cols[column].generated && cols[column].identity_mode !== "a")
          target[column] = block[a][b];
      }
      if (rowIndex < visible.length) {
        if (target.every((v, i) => v === rows[rowIndex][i]))
          delete existing[rowIndex];
        else existing[rowIndex] = target;
      }
    }
    D(existing);
    A(newRows);
    N("Bloco colado. Confira e salve para aplicar ao banco.");
  }
  async function save() {
    if (!statements.length) return;
    if (
      removed.length &&
      !confirm(
        "Excluir " +
          removed.length +
          " registro(s) e salvar as demais alterações?",
      )
    )
      return;
    B(true);
    E("");
    try {
      await db.call("batchModify", statements);
      clear();
      N("Alterações salvas no banco.");
      await load();
    } catch (e) {
      E(String(e));
    } finally {
      B(false);
    }
  }
  function discard() {
    if (!pending || confirm("Descartar as alterações ainda não salvas?")) {
      clear();
      E("");
      N("Alterações descartadas.");
    }
  }
  function navigate(fn: () => void) {
    if (
      !pending ||
      confirm("Descartar as alterações ainda não salvas antes de continuar?")
    ) {
      clear();
      fn();
    }
  }
  const combined = [...visible.map((r, i) => draft[i] ?? r), ...added],
    current = combined[selected[0]],
    currentColumn = cols[selected[1]],
    first = page * size,
    last = first + visible.length,
    pages = total === undefined ? undefined : Math.ceil(total / size) || 1,
    number = (n: number) => n.toLocaleString("pt-BR"),
    literal = "'%" + search.replaceAll("'", "''") + "%'",
    shownSQL =
      "SELECT * FROM " +
      table +
      (search
        ? " WHERE " +
          cols
            .map((c) => quote(c.column_name) + "::text ILIKE " + literal)
            .join(" OR ")
        : "") +
      (sort >= 0
        ? " ORDER BY " +
          quote(cols[sort].column_name) +
          (desc ? " DESC" : "") +
          cols
            .filter((c, i) => c.pk && i !== sort)
            .map((c) => ", " + quote(c.column_name))
            .join("")
        : "") +
      " LIMIT " +
      size +
      (page ? " OFFSET " + first : "");
  function duplicate(indexes: number[]) {
    A([
      ...added,
      ...indexes.map((i) =>
        cols.map((c, j) =>
          c.pk || c.generated || c.identity_mode ? undefined : combined[i][j],
        ),
      ),
    ]);
    K([]);
    N("Cópia pronta no fim da página. Confira e salve.");
  }
  function toClipboard(text: string, message: string) {
    navigator.clipboard
      .writeText(text)
      .then(() => N(message))
      .catch((e) => E(String(e)));
  }
  const count = (n: number) => n + (n === 1 ? " linha" : " linhas");
  return (
    <section
      className="sheet"
      aria-label={"Planilha " + cols[0].table_name}
      aria-busy={busy}
      onKeyDown={(e) => {
        if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === "s") {
          e.preventDefault();
          if (!busy) void save();
        }
      }}
    >
      <div className="sheet-heading">
        <h2 title={cols[0].table_schema + "." + cols[0].table_name}>
          <Table2 size={17} aria-hidden />
          <span>{cols[0].table_schema}.</span>
          {cols[0].table_name}
        </h2>
        <div className="sheet-tabs" role="tablist">
          {["Dados", "Estrutura"].map((t) => (
            <button
              key={t}
              role="tab"
              aria-selected={tab === t}
              onClick={() => T(t)}
            >
              {t}
            </button>
          ))}
        </div>
        <div className="grow" />
        <button
          disabled={busy}
          title="Exportar a tabela inteira em CSV"
          onClick={async () => {
            try {
              const r = await db.call<Output>("query", {
                sql: "SELECT * FROM " + table,
                params: [],
              });
              download(cols[0].table_name + ".csv", csv(r));
            } catch (e) {
              E(String(e));
            }
          }}
        >
          <Download size={15} />
          Exportar CSV
        </button>
        <button
          disabled={busy}
          title="Editar registros em formulário"
          onClick={() => navigate(manage)}
        >
          <Rows3 size={15} />
          Formulário
        </button>
        <button title="Voltar ao editor SQL" onClick={() => navigate(editor)}>
          <FileCode2 size={15} />
          Editor SQL
        </button>
      </div>
      {error && (
        <p role="alert" className="error">
          {error}
        </p>
      )}
      {tab === "Estrutura" ? (
        <Structure cols={cols} />
      ) : (
        <>
          <div className="sheet-query">
            <p>
              {busy
                ? "Carregando…"
                : (last ? number(first + 1) + "–" + number(last) : "0") +
                  (total === undefined ? "" : " de " + number(total)) +
                  " · " +
                  ms.toFixed(0) +
                  " ms"}
            </p>
            <code title={shownSQL}>
              {shownSQL
                .split(/("(?:[^"]|"")*"|'(?:[^']|'')*'|\b[A-Z]+\b)/)
                .map((part, i) =>
                  /^[A-Z]+$/.test(part) ? <b key={i}>{part}</b> : part,
                )}
            </code>
            <button
              title="Copiar SQL"
              aria-label="Copiar SQL"
              onClick={() => toClipboard(shownSQL + ";", "SQL copiado.")}
            >
              <Copy size={14} />
            </button>
            <button onClick={() => open(shownSQL + ";")}>
              Abrir no editor
            </button>
          </div>
          <div className="sheet-tools">
            <button
              className={pending ? "" : "primary"}
              disabled={busy || !editable}
              onClick={() => {
                const row = combined.length;
                A([...added, cols.map(() => undefined)]);
                N("Preencha a linha nova e salve.");
                requestAnimationFrame(() =>
                  focus(
                    row,
                    Math.max(
                      0,
                      cols.findIndex((c) => !c.generated && !c.identity_mode),
                    ),
                  ),
                );
              }}
            >
              <Plus size={15} />
              Nova linha
            </button>
            <button
              className={pending ? "primary" : ""}
              disabled={busy || !statements.length}
              onClick={save}
            >
              <Save size={15} />
              Salvar alterações{pending ? " (" + statements.length + ")" : ""}
            </button>
            <button disabled={busy || !pending} onClick={discard}>
              <RotateCcw size={15} />
              Descartar
            </button>
            <button disabled={busy} onClick={() => navigate(() => void load())}>
              <RefreshCw size={15} />
              Atualizar
            </button>
            <div className="grow" />
            <label
              className="search"
              title={
                pending
                  ? "Salve ou descarte as alterações para pesquisar"
                  : undefined
              }
            >
              <Search size={14} />
              <input
                aria-label="Pesquisar na planilha"
                disabled={!!pending}
                value={query}
                onChange={(e) => Q(e.target.value)}
                placeholder="Pesquisar registros…"
              />
            </label>
          </div>
          <div className="sheet-formula">
            <strong title="Célula selecionada">
              {excelColumn(selected[1])}
              {first + selected[0] + 1}
            </strong>
            <span>{currentColumn.column_name}</span>
            <input
              aria-label="Valor da célula selecionada"
              disabled={
                busy ||
                !editable ||
                !current ||
                !!currentColumn.generated ||
                currentColumn.identity_mode === "a" ||
                removed.includes(selected[0])
              }
              value={current?.[selected[1]] ?? ""}
              placeholder={
                current?.[selected[1]] === null
                  ? "NULL"
                  : current && current[selected[1]] === undefined
                    ? "Valor padrão"
                    : ""
              }
              onChange={(e) => change(selected[0], selected[1], e.target.value)}
            />
            <button
              title="Gravar NULL na célula (Alt + Delete)"
              disabled={
                busy ||
                !editable ||
                !current ||
                currentColumn.required ||
                !!currentColumn.generated ||
                currentColumn.identity_mode === "a" ||
                removed.includes(selected[0])
              }
              onClick={() => change(selected[0], selected[1], null)}
            >
              NULL
            </button>
            {selected[0] >= visible.length && (
              <button
                disabled={
                  busy ||
                  !editable ||
                  !current ||
                  !!currentColumn.generated ||
                  currentColumn.identity_mode === "a"
                }
                onClick={() => change(selected[0], selected[1], undefined)}
              >
                Padrão
              </button>
            )}
          </div>
          {!editable && (
            <p className="sheet-message">
              Somente leitura. A edição exige tabela com chave primária.
            </p>
          )}
          <div className="sheet-scroll">
            <table ref={grid} className="sheet-grid">
              <thead>
                <tr>
                  <th>
                    <div className="sheet-row">
                      <input
                        type="checkbox"
                        aria-label="Marcar todas as linhas"
                        disabled={busy || !visible.length}
                        checked={
                          !!visible.length && picked.length === visible.length
                        }
                        ref={(el) => {
                          if (el)
                            el.indeterminate =
                              !!picked.length && picked.length < visible.length;
                        }}
                        onChange={(e) =>
                          K(e.target.checked ? visible.map((_, i) => i) : [])
                        }
                      />
                      #
                    </div>
                  </th>
                  {cols.map((c, i) => (
                    <th
                      key={c.column_name}
                      style={{ minWidth: widths[i] }}
                      className={isNumeric(c) ? "is-number" : ""}
                      aria-sort={
                        sort === i
                          ? desc
                            ? "descending"
                            : "ascending"
                          : undefined
                      }
                    >
                      <button
                        disabled={busy || !!pending}
                        title={"Ordenar por " + c.column_name}
                        onClick={() => {
                          P(0);
                          V(sort === i ? !desc : false);
                          O(i);
                        }}
                      >
                        <ColumnIcon column={c} />
                        <span>{c.column_name}</span>
                        {sort === i &&
                          (desc ? (
                            <ArrowDown size={13} />
                          ) : (
                            <ArrowUp size={13} />
                          ))}
                        <i>{excelColumn(i)}</i>
                      </button>
                      <small>
                        {shortType(c.data_type)}
                        {c.required ? " · obrigatório" : ""}
                      </small>
                      {c.comment && <small title={c.comment}>{c.comment}</small>}
                    </th>
                  ))}
                  <th className="sheet-fill" aria-hidden />
                </tr>
              </thead>
              <tbody>
                {combined.map((row, i) => {
                  const gone = removed.includes(i),
                    isNew = i >= visible.length;
                  return (
                    <tr
                      key={i}
                      className={
                        gone
                          ? "sheet-deleted"
                          : isNew
                            ? "sheet-new"
                            : picked.includes(i)
                              ? "sheet-picked"
                              : ""
                      }
                    >
                      <th>
                        <div className="sheet-row">
                          {isNew ? (
                            <Plus size={13} aria-label="Linha nova" />
                          ) : (
                            <input
                              type="checkbox"
                              aria-label={"Marcar linha " + (first + i + 1)}
                              disabled={busy}
                              checked={picked.includes(i)}
                              onChange={(e) =>
                                K(
                                  e.target.checked
                                    ? [...picked, i]
                                    : picked.filter((x) => x !== i),
                                )
                              }
                            />
                          )}
                          <span>{number(first + i + 1)}</span>
                          {editable && (
                            <>
                              <button
                                title="Duplicar linha"
                                aria-label={"Duplicar linha " + (i + 1)}
                                disabled={busy || gone}
                                onClick={() => duplicate([i])}
                              >
                                <Copy size={14} />
                              </button>
                              <button
                                title={
                                  gone ? "Restaurar linha" : "Excluir linha"
                                }
                                aria-label={
                                  (gone ? "Restaurar" : "Excluir") +
                                  " linha " +
                                  (i + 1)
                                }
                                disabled={busy}
                                onClick={() =>
                                  isNew
                                    ? A(
                                        added.filter(
                                          (_, j) => j !== i - visible.length,
                                        ),
                                      )
                                    : Z(
                                        gone
                                          ? removed.filter((x) => x !== i)
                                          : [...removed, i],
                                      )
                                }
                              >
                                {gone ? (
                                  <RotateCcw size={14} />
                                ) : (
                                  <Trash2 size={14} />
                                )}
                              </button>
                            </>
                          )}
                        </div>
                      </th>
                      {cols.map((c, j) => {
                        const changed = isNew || row[j] !== rows[i]?.[j];
                        return (
                          <td
                            key={c.column_name}
                            className={
                              (changed ? "sheet-changed " : "") +
                              (isNumeric(c) ? "is-number " : "") +
                              (selected[0] === i && selected[1] === j
                                ? "sheet-selected"
                                : "")
                            }
                          >
                            <input
                              size={1}
                              data-row={i}
                              data-col={j}
                              aria-label={
                                "Linha " + (first + i + 1) + ", " + c.column_name
                              }
                              readOnly={
                                !editable ||
                                !!c.generated ||
                                c.identity_mode === "a" ||
                                gone
                              }
                              disabled={busy}
                              className={row[j] == null ? "sheet-null" : ""}
                              value={row[j] ?? ""}
                              placeholder={
                                row[j] === null
                                  ? "NULL"
                                  : row[j] === undefined
                                    ? c.identity_mode
                                      ? "Automático"
                                      : "Padrão"
                                    : ""
                              }
                              onFocus={() => C([i, j])}
                              onChange={(e) => change(i, j, e.target.value)}
                              onKeyDown={(e) => key(e, i, j)}
                              onPaste={(e) => editable && paste(e, i, j)}
                            />
                          </td>
                        );
                      })}
                      <td className="sheet-fill" aria-hidden />
                    </tr>
                  );
                })}
              </tbody>
            </table>
            {!combined.length && !busy && !error && (
              <p className="empty">
                {search
                  ? "Nenhum registro contém “" + search + "”."
                  : "A tabela está vazia. Use Nova linha para adicionar o primeiro registro."}
              </p>
            )}
          </div>
          {showSQL && (
            <pre className="sheet-sql">
              {statements.length
                ? statements
                    .map(
                      (s) =>
                        s.sql + ";\n-- Parâmetros: " + JSON.stringify(s.params),
                    )
                    .join("\n\n")
                : "Edite uma célula para visualizar o SQL parametrizado."}
            </pre>
          )}
          <div className="sheet-footer">
            {picked.length > 0 ? (
              <div className="sheet-bulk">
                <strong>
                  {count(picked.length)} {picked.length === 1 ? "marcada" : "marcadas"}
                </strong>
                <button
                  onClick={() =>
                    toClipboard(
                      [
                        cols.map((c) => c.column_name),
                        ...[...picked]
                          .sort((a, b) => a - b)
                          .map((i) => combined[i].map((v) => v ?? "NULL")),
                      ]
                        .map((line) => line.join("\t"))
                        .join("\n"),
                      "Linhas copiadas com cabeçalho.",
                    )
                  }
                >
                  Copiar
                </button>
                {editable && (
                  <>
                    <button
                      disabled={busy}
                      onClick={() =>
                        duplicate([...picked].sort((a, b) => a - b))
                      }
                    >
                      Duplicar
                    </button>
                    <button
                      disabled={busy}
                      className="danger"
                      onClick={() => {
                        Z([...new Set([...removed, ...picked])]);
                        K([]);
                        N("Linhas marcadas para exclusão. Salve para aplicar.");
                      }}
                    >
                      Excluir
                    </button>
                  </>
                )}
                <button onClick={() => K([])}>Desmarcar</button>
              </div>
            ) : notice ? null : (
              <small>
                {pending
                  ? "Alterações ainda não salvas"
                  : "Enter avança · Tab muda a coluna · Esc desfaz a célula"}
              </small>
            )}
            {notice && (
              <p role="status" className="sheet-notice">
                {notice}
              </p>
            )}
            <div className="grow" />
            {editable && (
              <button aria-pressed={showSQL} onClick={() => G(!showSQL)}>
                SQL das alterações
              </button>
            )}
            <label>
              Por página
              <select
                aria-label="Registros por página"
                value={size}
                disabled={busy || !!pending}
                onChange={(e) => {
                  P(0);
                  W(+e.target.value);
                }}
              >
                {[25, 50, 100, 250, 500].map((n) => (
                  <option key={n}>{n}</option>
                ))}
              </select>
            </label>
            <div className="sheet-pager">
              <button
                aria-label="Primeira página"
                title="Primeira página"
                disabled={busy || page === 0}
                onClick={() => navigate(() => P(0))}
              >
                <ChevronsLeft size={15} />
              </button>
              <button
                disabled={busy || page === 0}
                onClick={() => navigate(() => P(page - 1))}
              >
                Anterior
              </button>
              <span>Página {page + 1}</span>
              {pages && <small>de {number(pages)}</small>}
              <button
                disabled={busy || rows.length <= size}
                onClick={() => navigate(() => P(page + 1))}
              >
                Próxima
              </button>
              <button
                aria-label="Última página"
                title="Última página"
                disabled={busy || !pages || page + 1 >= pages}
                onClick={() => navigate(() => P(pages! - 1))}
              >
                <ChevronsRight size={15} />
              </button>
            </div>
          </div>
        </>
      )}
    </section>
  );
}
