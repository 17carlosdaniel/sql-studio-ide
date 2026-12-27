import { ErrorPanel, type Failure } from "./ErrorPanel";
import { VirtualRows } from "./VirtualRows";
import { compareCells } from "./result-utils";
import { useState, useMemo } from "react";
import { bigintJSON, cell, csv, type Output } from "./database/catalog";
export function download(name: string, data: string | Blob) {
  const url = URL.createObjectURL(
    typeof data === "string"
      ? new Blob([data], { type: "text/plain;charset=utf-8" })
      : data,
  );
  const a = document.createElement("a");
  a.href = url;
  a.download = name;
  a.click();
  setTimeout(() => URL.revokeObjectURL(url), 5000);
}

const types: Record<number, string> = {
  16: "bool",
  17: "bytea",
  20: "bigint",
  21: "smallint",
  23: "int",
  25: "text",
  114: "json",
  700: "real",
  701: "double",
  1043: "varchar",
  1082: "date",
  1114: "timestamp",
  1184: "timestamptz",
  1700: "numeric",
  2950: "uuid",
  3802: "jsonb",
};
const json = (v: unknown) => JSON.stringify(v, bigintJSON, 2);
export function Results({
  outputs,
  ms,
  error,
  limit = 1000,
  failure,
  names = { tables: [], columns: [] },
  locate = () => undefined,
}: {
  outputs: Output[];
  ms: number;
  error: string;
  limit?: number;
  failure?: Failure | null;
  names?: { tables: string[]; columns: string[] };
  locate?: (line: number, column: number) => void;
}) {
  const [i, I] = useState(0),
    r = outputs[Math.min(i, outputs.length - 1)];
  if (error)
    return (
      <ErrorPanel
        error={error}
        failure={failure}
        names={names}
        locate={locate}
      />
    );
  if (!r)
    return (
      <p className="empty">Execute uma consulta para ver os resultados.</p>
    );
  return (
    <>
      <div className="resultbar">
        <span className="ok">●</span>
        <strong>{r.rows.length} registros</strong>
        <small>{ms.toFixed(0)} ms</small>
        {outputs.length > 1 && (
          <select
            aria-label="Resultado da instrução"
            value={Math.min(i, outputs.length - 1)}
            onChange={(e) => I(+e.target.value)}
          >
            {outputs.map((_, n) => (
              <option key={n} value={n}>
                Instrução {n + 1}
              </option>
            ))}
          </select>
        )}
        <div className="grow" />
        <button onClick={() => download("resultado.csv", csv(r))}>CSV ↓</button>
        <button onClick={() => download("resultado.tsv", csv(r, "\t"))}>
          TSV ↓
        </button>
        <button onClick={() => download("resultado.json", json(r))}>
          JSON ↓
        </button>
      </div>
      <Grid key={i} r={r} limit={limit} />
    </>
  );
}
function Grid({ r, limit }: { r: Output; limit: number }) {
  const [view, V] = useState("Grade"),
    [filter, F] = useState(""),
    [page, P] = useState(0),
    [sort, S] = useState(-1),
    [desc, D] = useState(false),
    [visible, C] = useState(r.fields.map((_, i) => i)),
    [checked, K] = useState<number[]>([]),
    [detail, A] = useState(""),
    [full, U] = useState(false),
    [axis, X] = useState(0),
    [metric, Y] = useState(
      Math.max(
        0,
        r.fields.findIndex((f) =>
          [20, 21, 23, 700, 701, 1700].includes(f.dataTypeID),
        ),
      ),
    ),
    [column, B] = useState(-1);
  const rows = useMemo(() => {
    const items = (full ? r.rows : r.rows.slice(0, limit))
      .map((row, id) => ({ row, id }))
      .filter(
        ({ row }) =>
          !filter ||
          row.some(
            (v, j) =>
              (column === -1 || column === j) &&
              cell(v).toLowerCase().includes(filter.toLowerCase()),
          ),
      );
    if (sort >= 0)
      items.sort(
        (a, b) =>
          (desc ? -1 : 1) *
          compareCells(
            a.row[sort],
            b.row[sort],
            [20, 21, 23, 700, 701, 1700].includes(r.fields[sort].dataTypeID),
          ),
      );
    return items;
  }, [r, full, limit, filter, column, sort, desc]);
  const size = view === "Registro" ? 1 : 100,
    start =
      Math.max(0, Math.min(page, Math.ceil(rows.length / size) - 1)) * size,
    batch = rows.slice(start, start + size),
    max = Math.max(
      1,
      ...batch.map(({ row }) => Math.abs(Number(row[metric])) || 0),
    );
  const options = r.fields.map((f, i) => (
    <option key={i} value={i}>
      {f.name} · {i + 1}
    </option>
  ));
  function copy(headers: boolean) {
    const selection = rows
      .filter((x) => checked.length === 0 || checked.includes(x.id))
      .map((x) => visible.map((i) => cell(x.row[i])));
    if (headers) selection.unshift(visible.map((i) => r.fields[i].name));
    void navigator.clipboard
      .writeText(selection.map((row) => row.join("\t")).join("\n"))
      .then(() => A("Copiado."))
      .catch((e) => A(String(e)));
  }
  if (!r.fields.length)
    return (
      <p className="empty">
        Comando concluído · {r.affectedRows ?? 0} linhas afetadas.
      </p>
    );
  return (
    <>
      <div className="resultbar">
        <select
          aria-label="Visualização"
          value={view}
          onChange={(e) => {
            V(e.target.value);
            P(0);
            A("");
          }}
        >
          {[
            "Grade",
            "Grade contínua",
            "Gráfico",
            "Texto",
            "JSON",
            "Registro",
          ].map((t) => (
            <option key={t}>{t}</option>
          ))}
        </select>
        <input
          aria-label="Filtrar linhas"
          placeholder="Filtrar linhas…"
          value={filter}
          onChange={(e) => {
            F(e.target.value);
            P(0);
          }}
        />
        <select
          aria-label="Campo de filtro"
          value={column}
          onChange={(e) => B(+e.target.value)}
        >
          <option value={-1}>Todos os campos</option>
          {options}
        </select>
        {view === "Gráfico" ? (
          <>
            <select
              aria-label="Eixo"
              value={axis}
              onChange={(e) => X(+e.target.value)}
            >
              {options}
            </select>
            <select
              aria-label="Medida"
              value={metric}
              onChange={(e) => Y(+e.target.value)}
            >
              {options}
            </select>
          </>
        ) : (
          <>
            <button onClick={() => copy(false)}>
              Copiar {checked.length || ""}
            </button>
            <button onClick={() => copy(true)}>Com cabeçalho</button>
            <button onClick={() => V(view === "Colunas" ? "Grade" : "Colunas")}>
              Colunas
            </button>
          </>
        )}
        {r.rows.length > limit && (
          <button onClick={() => U(!full)}>
            {full ? "Limitar a " + limit : "Exibindo " + limit + " · ver tudo"}
          </button>
        )}
      </div>
      {detail && (
        <div className="inline">
          <pre>{detail}</pre>
          <button onClick={() => A("")}>Fechar detalhe</button>
        </div>
      )}
      {view === "Grade contínua" ? (
        <VirtualRows
          rows={rows}
          fields={r.fields}
          visible={visible}
          inspect={(v) => A(json(v))}
        />
      ) : (
        <div className="gridscroll">
          {view === "Colunas" ? (
            r.fields.map((f, i) => (
              <div key={i}>
                <label>
                  <input
                    type="checkbox"
                    checked={visible.includes(i)}
                    onChange={(e) =>
                      C(
                        e.target.checked
                          ? [...visible, i]
                          : visible.filter((x) => x !== i),
                      )
                    }
                  />
                  {f.name}
                </label>
                <button
                  onClick={() => C([i, ...visible.filter((x) => x !== i)])}
                >
                  Mover ao início
                </button>
              </div>
            ))
          ) : view === "Gráfico" ? (
            batch.map(({ id, row }) => (
              <div className="chart" key={id}>
                <span>{cell(row[axis])}</span>
                <div>
                  {row[metric] != null &&
                  Number.isFinite(Number(row[metric])) ? (
                    <i
                      style={{
                        width:
                          (Math.abs(Number(row[metric])) / max) * 100 + "%",
                        background:
                          Number(row[metric]) < 0 ? "#ec928d" : "var(--accent)",
                      }}
                    />
                  ) : (
                    "Sem valor numérico"
                  )}
                </div>
                <b>{cell(row[metric])}</b>
              </div>
            ))
          ) : view === "Registro" ? (
            batch.map(({ row, id }) => (
              <dl key={id}>
                {visible.map((i) => (
                  <div className="inline" key={i}>
                    <dt>{r.fields[i].name}</dt>
                    <dd>{cell(row[i])}</dd>
                  </div>
                ))}
              </dl>
            ))
          ) : view === "JSON" || view === "Texto" ? (
            <pre>
              {view === "JSON"
                ? json({ fields: r.fields, rows: batch.map((x) => x.row) })
                : batch.map((x) => x.row.map(cell).join("\t")).join("\n")}
            </pre>
          ) : (
            <table>
              <thead>
                <tr>
                  <th>#</th>
                  {visible.map((i) => (
                    <th key={i}>
                      <button
                        onClick={() => {
                          D(sort === i && !desc);
                          S(i);
                        }}
                      >
                        {r.fields[i].name}{" "}
                        {sort === i ? (desc ? "↓" : "↑") : ""}
                        <small>
                          {/* External engines other than PostgreSQL send no type. */}
                          {types[r.fields[i].dataTypeID] ??
                            (r.fields[i].dataTypeID
                              ? "OID " + r.fields[i].dataTypeID
                              : "")}
                        </small>
                      </button>
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {batch.map(({ row, id }, j) => (
                  <tr key={id}>
                    <td>
                      <input
                        aria-label={"Selecionar linha " + (j + 1)}
                        type="checkbox"
                        checked={checked.includes(id)}
                        onChange={(e) =>
                          K(
                            e.target.checked
                              ? [...checked, id]
                              : checked.filter((n) => n !== id),
                          )
                        }
                      />
                      {start + j + 1}
                    </td>
                    {visible.map((i) => (
                      <td
                        key={i}
                        tabIndex={0}
                        title="Clique para ver o valor e dê dois cliques para copiar"
                        onKeyDown={(e) => {
                          if (e.key === "Enter") A(json(row[i]));
                        }}
                        onClick={() => A(json(row[i]))}
                        onDoubleClick={() =>
                          void navigator.clipboard.writeText(cell(row[i]))
                        }
                        className={row[i] === null ? "null" : ""}
                      >
                        {cell(row[i])}
                      </td>
                    ))}
                  </tr>
                ))}
              </tbody>
            </table>
          )}
          {!rows.length && <p>Nenhum registro.</p>}
        </div>
      )}
      {view !== "Grade contínua" && rows.length > size && (
        <div>
          <button disabled={!start} onClick={() => P(start / size - 1)}>
            Anterior
          </button>
          {start + 1}–{Math.min(start + size, rows.length)} de {rows.length}
          <button
            disabled={start + size >= rows.length}
            onClick={() => P(start / size + 1)}
          >
            Próxima
          </button>
        </div>
      )}
    </>
  );
}
