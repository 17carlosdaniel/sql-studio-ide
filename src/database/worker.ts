import { PGlite } from "@electric-sql/pglite";
import { seeds, practiceSQL } from "./seeds";
import {
  catalogSQL,
  functionsSQL,
  objectsSQL,
  relationSQL,
  quote,
} from "./catalog";
import { applySheetChanges } from "../sheet-sql";
let db: PGlite;
let release: (() => void) | undefined;
async function open(data: {
  id: string;
  seed: string;
  restore?: Blob;
  lockId?: string;
}) {
  let acquired!: (v: boolean) => void;
  const ready = new Promise<boolean>((r) => (acquired = r));
  void navigator.locks
    .request(
      "studio-pg:" + (data.lockId ?? data.id),
      { mode: "exclusive", signal: AbortSignal.timeout(2000) },
      async (lock) => {
        acquired(!!lock);
        if (lock) await new Promise<void>((r) => (release = r));
      },
    )
    .catch(() => acquired(false));
  if (!(await ready))
    throw Error(
      "Este banco já está aberto em outra janela. Feche-a e tente novamente.",
    );
  db = await PGlite.create({
    dataDir: "idb://studio-" + data.id,
    ...(data.restore ? { loadDataDir: data.restore } : {}),
  });
  if (data.seed && !data.restore) {
    const exists = await db.query<{ found: string | null }>(
      "SELECT to_regclass('studio_meta.initialized') AS found",
    );
    if (!exists.rows[0].found)
      await db.exec(
        "BEGIN; CREATE SCHEMA studio_meta; CREATE TABLE studio_meta.initialized (version int); " +
          (seeds[data.seed] || "") +
          " COMMIT;",
      );
  }
}
async function dispatch(action: string, data: any) {
  if (
    db?.isInTransaction() &&
    ["import", "backup", "modify", "batchModify"].includes(action)
  )
    throw Error("Finalize a transação antes desta operação.");
  switch (action) {
    case "practice":
      db = await PGlite.create();
      await db.exec(practiceSQL);
      await db.exec("SET statement_timeout = 6000");
      return;
    case "open":
      return open(data);
    case "state":
      return db.isInTransaction();
    case "objects":
      return (await db.query(objectsSQL)).rows;
    case "run": {
      const notices: string[] = [];
      const results = await db.exec(data, {
        rowMode: "array",
        onNotice: (n) => notices.push(n.message ?? String(n)),
      });
      return { results, notices, transaction: db.isInTransaction() };
    }
    case "modify":
      return db.transaction(async (tx) => {
        const result = await tx.query(data.sql, data.params);
        if (result.affectedRows !== 1)
          throw Error("Registro alterado ou ausente. Reabra a tabela.");
      });
    case "batchModify":
      return applySheetChanges(db, data);
    case "exec":
      return db.exec(data, { rowMode: "array" });
    case "query":
      return db.query(data.sql, data.params, { rowMode: "array" });
    case "catalog":
      return (await db.query(catalogSQL)).rows;
    case "functions":
      return (await db.query(functionsSQL)).rows;
    case "relations":
      return (await db.query(relationSQL)).rows;
    case "import": {
      const fields: { name: string; type: string }[] = data.fields;
      if (
        fields.some(
          (f) =>
            ![
              "text",
              "integer",
              "numeric",
              "boolean",
              "date",
              "jsonb",
            ].includes(f.type),
        )
      )
        throw Error("Tipo desconhecido.");
      return db.transaction(async (tx) => {
        await tx.exec(
          "CREATE TABLE " +
            quote(data.name) +
            " (" +
            fields.map((f) => quote(f.name) + " " + f.type).join(",") +
            ")",
        );
        const sql =
          "INSERT INTO " +
          quote(data.name) +
          " VALUES (" +
          fields.map((f, i) => "$" + (i + 1) + "::text::" + f.type).join(",") +
          ")";
        for (const row of data.rows)
          await tx.query(
            sql,
            row.map((v: unknown) =>
              v == null
                ? null
                : typeof v === "object"
                  ? JSON.stringify(v)
                  : String(v),
            ),
          );
      });
    }
    case "backup":
      return db.dumpDataDir("gzip");
    case "close":
      await db?.close();
      release?.();
      return;
    default:
      throw Error("Operação desconhecida");
  }
}
let chain = Promise.resolve();
self.onmessage = ({ data: { seq, action, data } }) => {
  chain = chain.then(async () => {
    try {
      self.postMessage({ seq, value: await dispatch(action, data) });
    } catch (e: any) {
      self.postMessage({
        seq,
        error: {
          message: e.message,
          code: e.code,
          position: e.position,
          detail: e.detail,
          hint: e.hint,
        },
      });
    }
  });
};
