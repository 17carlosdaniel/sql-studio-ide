import { useState } from "react";
import Papa from "papaparse";
import type { DatabaseAdapter } from "./database/adapter";
export function ImportData({
  db,
  done,
}: {
  db: DatabaseAdapter;
  done: () => Promise<void>;
}) {
  const [file, setFile] = useState<File>(),
    [format, setFormat] = useState("CSV"),
    [encoding, setEncoding] = useState("utf-8"),
    [header, setHeader] = useState(true),
    [nullToken, setNullToken] = useState(""),
    [name, setName] = useState("importacao"),
    [fields, setFields] = useState<{ name: string; type: string }[]>([]),
    [rows, setRows] = useState<unknown[][]>([]),
    [error, setError] = useState(""),
    [busy, setBusy] = useState(false);
  async function preview() {
    if (!file) return;
    try {
      setError("");
      const text = new TextDecoder(encoding).decode(await file.arrayBuffer());
      let labels: string[], values: unknown[][];
      if (format === "JSON") {
        const obj = JSON.parse(text);
        if (Array.isArray(obj?.fields) && Array.isArray(obj?.rows)) {
          if (
            !obj.fields.length ||
            obj.fields.some((f: any) => typeof f?.name !== "string") ||
            obj.rows.some(
              (row: any) =>
                !Array.isArray(row) || row.length !== obj.fields.length,
            )
          )
            throw Error("Formato de resultado inválido.");
          setFields(
            obj.fields.map((f: any) => ({ name: f.name, type: "text" })),
          );
          setRows(obj.rows);
          return;
        }
        if (
          !Array.isArray(obj) ||
          !obj.length ||
          obj.some(
            (o) => o === null || Array.isArray(o) || typeof o !== "object",
          )
        )
          throw Error("Use uma lista JSON de objetos.");
        labels = Array.from(new Set(obj.flatMap((o) => Object.keys(o))));
        values = obj.map((o) => labels.map((l) => o[l] ?? null));
      } else {
        const res = Papa.parse<string[]>(text, {
          delimiter: format === "TSV" ? "\t" : format === "CSV (;)" ? ";" : ",",
          skipEmptyLines: true,
        });
        if (res.errors.length) throw Error(res.errors[0].message);
        const [first, ...rest] = res.data;
        if (!first) throw Error("Arquivo vazio.");
        labels = header ? first : first.map((_, i) => "coluna_" + (i + 1));
        values = header ? rest : res.data;
        if (values.some((v) => v.length !== labels.length))
          throw Error("Quantidade de campos inconsistente.");
        if (nullToken !== "")
          values = values.map((row) =>
            row.map((value) => (value === nullToken ? null : value)),
          );
      }
      setFields(labels.map((name) => ({ name, type: "text" })));
      setRows(values);
    } catch (e) {
      setFields([]);
      setError(String(e));
    }
  }
  function clear() {
    setFields([]);
    setRows([]);
    setError("");
  }
  return (
    <>
      <label>
        Arquivo
        <input
          type="file"
          accept=".csv,.tsv,.json"
          onChange={(e) => {
            clear();
            setFile(e.target.files?.[0]);
          }}
        />
      </label>
      <label>
        Formato
        <select
          value={format}
          onChange={(e) => {
            clear();
            setFormat(e.target.value);
          }}
        >
          {["CSV", "CSV (;)", "TSV", "JSON"].map((t) => (
            <option key={t}>{t}</option>
          ))}
        </select>
      </label>
      <label>
        Codificação
        <select
          value={encoding}
          onChange={(e) => {
            clear();
            setEncoding(e.target.value);
          }}
        >
          <option>utf-8</option>
          <option>windows-1252</option>
        </select>
      </label>
      {format !== "JSON" && (
        <>
          <label>
            Primeira linha contém nomes
            <input
              type="checkbox"
              checked={header}
              onChange={(e) => {
                clear();
                setHeader(e.target.checked);
              }}
            />
          </label>
          <label>
            Marcador de NULL (opcional)
            <input
              value={nullToken}
              placeholder="Ex.: NULL"
              onChange={(e) => {
                clear();
                setNullToken(e.target.value);
              }}
            />
          </label>
        </>
      )}
      <button disabled={!file || busy} onClick={preview}>
        Pré-visualizar
      </button>
      {fields.length > 0 && (
        <>
          <label>
            Nova tabela
            <input value={name} onChange={(e) => setName(e.target.value)} />
          </label>
          {fields.map((f, i) => (
            <div key={i}>
              <input
                value={f.name}
                aria-label={"Nome da coluna " + (i + 1)}
                onChange={(e) =>
                  setFields(
                    fields.map((x, j) =>
                      i === j ? { ...x, name: e.target.value } : x,
                    ),
                  )
                }
              />
              <select
                aria-label={"Tipo da coluna " + (i + 1)}
                value={f.type}
                onChange={(e) =>
                  setFields(
                    fields.map((x, j) =>
                      i === j ? { ...x, type: e.target.value } : x,
                    ),
                  )
                }
              >
                {["text", "integer", "numeric", "boolean", "date", "jsonb"].map(
                  (t) => (
                    <option key={t}>{t}</option>
                  ),
                )}
              </select>
            </div>
          ))}
          <p>{rows.length} registros</p>
          <pre className="previewSQL">
            {JSON.stringify(rows.slice(0, 3), null, 2)}
          </pre>
          <button
            className="primary"
            disabled={
              busy ||
              !name.trim() ||
              fields.some((f) => !f.name.trim()) ||
              new Set(fields.map((f) => f.name)).size !== fields.length
            }
            onClick={async () => {
              setBusy(true);
              try {
                await db.call("import", { name, fields, rows });
                await done();
              } catch (e) {
                setError(String(e));
              } finally {
                setBusy(false);
              }
            }}
          >
            Importar registros
          </button>
        </>
      )}
      {error && <p role="alert">{error}</p>}
    </>
  );
}
