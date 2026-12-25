import { DatabaseSync } from "node:sqlite";
export function sqliteConnection(path) {
  const db = new DatabaseSync(path, { allowExtension: false });
  db.exec("PRAGMA foreign_keys=ON; PRAGMA busy_timeout=5000;");
  return {
    engine: "SQLite",
    async execute(sql, params = []) {
      const results = [];
      let remaining = sql;
      while (remaining.trim()) {
        // SQLite supplies the exact statement text, including quoted semicolons.
        if (!remaining.replace(/--[^\n]*(\n|$)|\/\*[\s\S]*?\*\//g, "").trim())
          break;
        const stmt = db.prepare(remaining);
        const consumed = stmt.sourceSQL;
        if (!consumed) throw Error("Instrução SQLite vazia.");
        remaining = remaining.slice(consumed.length);
        if (params.length && remaining.trim())
          throw Error("Parâmetros exigem uma instrução única.");
        stmt.setReturnArrays(true);
        stmt.setReadBigInts(true);
        const columns = stmt.columns();
        if (columns.length)
          results.push({
            fields: columns.map((c) => ({ name: c.name, dataTypeID: 0 })),
            rows: stmt.all(...params),
          });
        else {
          const r = stmt.run(...params);
          results.push({
            fields: [],
            rows: [],
            affectedRows: Number(r.changes),
          });
        }
        if (params.length && remaining.trim())
          throw Error("Parâmetros exigem uma instrução única.");
      }
      return results;
    },
    close: () => db.close(),
  };
}
export async function connect(profile) {
  if (profile.engine === "postgresql") {
    const { Client } = await import("pg");
    const client = new Client({
      ...profile.options,
      connectionTimeoutMillis: 10000,
      query_timeout: 30000,
      ssl:
        profile.options?.ssl === false
          ? false
          : { rejectUnauthorized: true, ...profile.options?.ssl },
    });
    await client.connect();
    return {
      engine: "PostgreSQL",
      execute: async (sql, params = []) => {
        const res = await client.query({
          text: sql,
          values: params,
          rowMode: "array",
        });
        return (Array.isArray(res) ? res : [res]).map((r) => ({
          fields: r.fields.map((f) => ({
            name: f.name,
            dataTypeID: f.dataTypeID,
          })),
          rows: r.rows,
          affectedRows: r.rowCount,
        }));
      },
      close: () => client.end(),
    };
  }
  if (["mysql", "mariadb"].includes(profile.engine)) {
    const mysql = await import("mysql2/promise");
    const client = await mysql.createConnection({
      ...profile.options,
      connectTimeout: 10000,
      rowsAsArray: true,
      multipleStatements: true,
      ssl:
        profile.options?.ssl === false
          ? undefined
          : { rejectUnauthorized: true, ...profile.options?.ssl },
    });
    return {
      engine: profile.engine === "mysql" ? "MySQL" : "MariaDB",
      execute: async (sql, params = []) => {
        const [rows, fields] = await client.query({
          sql,
          values: params,
          timeout: 30000,
        });
        const multi =
          Array.isArray(fields) &&
          fields.some((f) => Array.isArray(f) || f === undefined);
        const records = multi ? rows : [rows],
          meta = multi ? fields : [fields];
        return records.map((r, i) => ({
          fields: (meta?.[i] ?? []).map((f) => ({
            name: f.name,
            dataTypeID: 0,
          })),
          rows: Array.isArray(r) ? r : [],
          affectedRows: r.affectedRows,
        }));
      },
      close: () => client.end(),
    };
  }
  if (profile.engine === "sqlserver") {
    const { default: mssql } = await import("mssql");
    const pool = await new mssql.ConnectionPool({
      ...profile.options,
      connectionTimeout: 10000,
      requestTimeout: 30000,
      arrayRowMode: true,
      options: {
        encrypt: true,
        trustServerCertificate: false,
        ...profile.options?.options,
      },
    }).connect();
    return {
      engine: "SQL Server",
      execute: async (sql, params = []) => {
        const req = pool.request();
        req.arrayRowMode = true;
        params.forEach((p, i) => req.input("p" + (i + 1), p));
        const result = await req.query(sql);
        return (result.recordsets ?? []).map((rows, i) => ({
          fields: (result.columns?.[i] ?? []).map((f) => ({
            name: f.name,
            dataTypeID: 0,
          })),
          rows,
          affectedRows: result.rowsAffected[i],
        }));
      },
      close: () => pool.close(),
    };
  }
  throw Error("Conector desconhecido.");
}
