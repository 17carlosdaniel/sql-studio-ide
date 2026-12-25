import { useState, useEffect } from "react";
import {
  ddl,
  quote,
  qualified,
  type Column,
  type Output,
} from "./database/catalog";
import type { DatabaseAdapter } from "./database/adapter";
import { download } from "./Results";
import { csv, bigintJSON } from "./database/catalog";
export function Records({
  cols,
  db,
  open,
}: {
  cols: Column[];
  db: DatabaseAdapter;
  open: (s: string) => void;
}) {
  const table = qualified(cols[0]),
    keys = cols.flatMap((c, i) => (c.pk ? [i] : [])),
    editable = keys.length > 0 && cols[0].kind === "r";
  const [rows, setRows] = useState<(string | null)[][]>([]),
    [page, setPage] = useState(0),
    [index, select] = useState(-1),
    [values, set] = useState<(string | null | undefined)[]>([]),
    [action, choose] = useState(""),
    [error, report] = useState(""),
    [busy, wait] = useState(false);
  const names = cols.map((c) => quote(c.column_name));
  async function exportRows(format: "csv" | "json") {
    wait(true);
    try {
      const data = await db.call<Output>("query", {
        sql: "SELECT * FROM " + table,
        params: [],
      });
      download(
        cols[0].table_name + "." + format,
        format === "csv" ? csv(data) : JSON.stringify(data, bigintJSON, 2),
      );
    } catch (e) {
      report(String(e));
    } finally {
      wait(false);
    }
  }
  async function load() {
    wait(true);
    try {
      const r = await db.call<Output>("query", {
        sql:
          "SELECT " +
          names.map((n) => n + "::text").join(",") +
          " FROM " +
          table +
          (keys.length
            ? " ORDER BY " + keys.map((i) => names[i]).join(",")
            : "") +
          " LIMIT 51 OFFSET $1",
        params: [page * 50],
      });
      setRows(r.rows as (string | null)[][]);
    } catch (e) {
      report(String(e));
    } finally {
      wait(false);
    }
  }
  useEffect(() => {
    void load();
  }, [page]);
  function start(mode: string, i = -1) {
    select(i);
    report("");
    choose(mode);
    set(
      cols.map((c, j) =>
        i < 0 || c.generated || (mode === "INSERT" && (c.pk || c.identity_mode))
          ? undefined
          : rows[i][j],
      ),
    );
  }
  const params: (string | null)[] = [],
    bind = (v: string | null, i: number) => {
      params.push(v);
      return "$" + params.length + "::text::" + cols[i].data_type;
    };
  const included = cols.flatMap((c, i) =>
    values[i] === undefined ||
    c.generated ||
    c.identity_mode === "a" ||
    (action === "UPDATE" && rows[index]?.[i] === values[i])
      ? []
      : [i],
  );
  const sql =
    action === "INSERT"
      ? "INSERT INTO " +
        table +
        (included.length
          ? " (" +
            included.map((i) => names[i]).join(", ") +
            ") VALUES (" +
            included.map((i) => bind(values[i]!, i)).join(", ") +
            ")"
          : " DEFAULT VALUES")
      : !action
        ? ""
        : (action === "DELETE"
            ? "DELETE FROM " + table
            : "UPDATE " +
              table +
              " SET " +
              included
                .map((i) => names[i] + " = " + bind(values[i]!, i))
                .join(", ")) +
          " WHERE " +
          keys
            .map((i) => names[i] + " = " + bind(rows[index][i], i))
            .join(" AND ");
  async function save() {
    if (
      action === "DELETE" &&
      !confirm("Excluir este registro permanentemente?")
    )
      return;
    wait(true);
    try {
      await db.call("modify", { sql, params });
      choose("");
      report("");
      await load();
    } catch (e) {
      report(String(e));
    } finally {
      wait(false);
    }
  }
  return (
    <>
      <h3>{table}</h3>
      <details>
        <summary>Estrutura e restrições</summary>
        <pre>
          {cols[0].kind === "r"
            ? ddl(cols)
            : cols.map((c) => c.column_name + " " + c.data_type).join("\n")}
        </pre>
        {cols[0].kind === "r" && (
          <button
            onClick={() => download(cols[0].table_name + ".sql", ddl(cols))}
          >
            Exportar estrutura
          </button>
        )}
      </details>
      {!editable ? (
        <p>
          Somente leitura. Para editar, abra uma tabela comum com chave
          primária.
        </p>
      ) : (
        !action && (
          <button onClick={() => start("INSERT")}>Adicionar registro</button>
        )
      )}
      {error && <p role="alert">{error}</p>}
      {action ? (
        <>
          <h4>
            {action === "INSERT"
              ? "Novo registro"
              : action === "DELETE"
                ? "Excluir registro"
                : "Alterar registro"}
          </h4>
          {action !== "DELETE" &&
            cols.map((c, i) => {
              const v = values[i];
              if (c.generated || c.identity_mode === "a") return null;
              function change(value: string | null | undefined) {
                set(cols.map((_, j) => (j === i ? value : values[j])));
              }
              return (
                <label key={i}>
                  {c.column_name} · {c.data_type}
                  <select
                    aria-label={"Modo " + c.column_name}
                    value={
                      v === undefined
                        ? "default"
                        : v === null
                          ? "null"
                          : "value"
                    }
                    onChange={(e) =>
                      change(
                        e.target.value === "default"
                          ? undefined
                          : e.target.value === "null"
                            ? null
                            : "",
                      )
                    }
                  >
                    {action === "INSERT" && (
                      <option value="default">Padrão</option>
                    )}
                    <option value="value">Valor</option>
                    {!c.required && <option value="null">NULL</option>}
                  </select>
                  <input
                    aria-label={"Campo " + c.column_name}
                    value={v ?? ""}
                    onChange={(e) => change(e.target.value)}
                  />
                </label>
              );
            })}
          <pre className="previewSQL">
            {action === "UPDATE" && !included.length
              ? "Altere um campo para gerar o SQL."
              : sql + "\n" + JSON.stringify(params)}
          </pre>
          <button
            className="primary"
            disabled={busy || (action === "UPDATE" && !included.length)}
            onClick={save}
          >
            Salvar alterações
          </button>
          <button disabled={busy} onClick={() => choose("")}>
            Descartar
          </button>
        </>
      ) : (
        <>
          <div className="gridscroll">
            <table>
              <thead>
                <tr>
                  {editable && <th>Ações</th>}
                  {cols.map((c) => (
                    <th key={c.column_name}>
                      {c.pk ? "PK · " : ""}
                      {c.column_name}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {rows.slice(0, 50).map((row, i) => (
                  <tr key={i}>
                    {editable && (
                      <td>
                        {["Editar", "Duplicar", "Excluir"].map((label, j) => (
                          <button
                            key={label}
                            disabled={busy}
                            onClick={() =>
                              start(["UPDATE", "INSERT", "DELETE"][j], i)
                            }
                          >
                            {label}
                          </button>
                        ))}
                      </td>
                    )}
                    {row.map((v, j) => (
                      <td key={j}>{v ?? <i>NULL</i>}</td>
                    ))}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <button
            disabled={busy || page === 0}
            onClick={() => setPage(page - 1)}
          >
            Anterior
          </button>
          {page + 1}
          <button
            disabled={busy || rows.length < 51}
            onClick={() => setPage(page + 1)}
          >
            Próxima
          </button>
          <button onClick={() => open("SELECT * FROM " + table + ";")}>
            Consultar
          </button>
          <button disabled={busy} onClick={() => void exportRows("csv")}>
            Exportar CSV
          </button>
          <button disabled={busy} onClick={() => void exportRows("json")}>
            Exportar JSON
          </button>
          {cols[0].kind === "r" && (
            <>
              <button
                onClick={() => {
                  const n = prompt("Novo nome");
                  if (n)
                    open(
                      "ALTER TABLE " + table + " RENAME TO " + quote(n) + ";",
                    );
                }}
              >
                Renomear
              </button>
              <button onClick={() => open("DROP TABLE " + table + ";")}>
                Gerar DROP
              </button>
            </>
          )}
        </>
      )}
    </>
  );
}
