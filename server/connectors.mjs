import { DatabaseSync } from "node:sqlite";
export function sqliteConnection(path) {
  const db = new DatabaseSync(path, { allowExtension: false });
  db.exec("PRAGMA foreign_keys=ON; PRAGMA busy_timeout=5000;");
  return {
    engine: "SQLite",
    transaction: () => db.isTransaction,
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
    const { default: pg } = await import("pg");
    const options = {
      ...profile.options,
      connectionTimeoutMillis: 10000,
      statement_timeout: 30000,
      // Only reached when the server does not answer its own limit.
      query_timeout: 35000,
      ssl:
        profile.options?.ssl === false
          ? false
          : { rejectUnauthorized: true, ...profile.options?.ssl },
      types: {
        getTypeParser(oid, format) {
          // Dates keep the server text: a JS Date would shift the time zone.
          if (format !== "binary") {
            if ([1082, 1083, 1114, 1184, 1266, 1186].includes(oid))
              return (v) => v;
            if (oid === 1003) return pg.types.getTypeParser(1009);
          }
          return pg.types.getTypeParser(oid, format);
        },
      },
    };
    const client = new pg.Client(options);
    let closed = false;
    // Without a listener, a dropped connection would end the service.
    client.on("error", () => (closed = true));
    client.on("end", () => (closed = true));
    await client.connect();
    return {
      engine: "PostgreSQL",
      get closed() {
        return closed;
      },
      transaction: () => ["T", "E"].includes(client.getTransactionStatus()),
      async cancel() {
        const other = new pg.Client(options);
        other.on("error", () => undefined);
        await other.connect();
        try {
          await other.query("SELECT pg_cancel_backend($1)", [client.processID]);
        } finally {
          await other.end();
        }
      },
      execute: async (sql, params = []) => {
        const res = await client
          .query({ text: sql, values: params, rowMode: "array" })
          .catch((e) => {
            if (e.message === "Query read timeout") {
              closed = true;
              void client.end().catch(() => undefined);
            }
            throw e;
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
    const options = {
      // Exact values: no time zone shift and no rounding of large integers.
      dateStrings: true,
      supportBigNumbers: true,
      ...profile.options,
      connectTimeout: 10000,
      rowsAsArray: true,
      multipleStatements: true,
      ssl:
        profile.options?.ssl === false
          ? undefined
          : { rejectUnauthorized: true, ...profile.options?.ssl },
    };
    const client = await mysql.createConnection(options);
    let closed = false;
    client.on("error", () => (closed = true));
    return {
      engine: profile.engine === "mysql" ? "MySQL" : "MariaDB",
      get closed() {
        return closed;
      },
      // The status flag of the OK packet tells whether a transaction is open.
      transaction: async () => {
        const [status] = await client.query("DO 0");
        return Boolean(status.serverStatus & 1);
      },
      async cancel() {
        const other = await mysql.createConnection(options);
        try {
          await other.query("KILL QUERY " + Number(client.threadId));
        } finally {
          await other.end();
        }
      },
      execute: async (sql, params = []) => {
        const [rows, fields] = await client
          .query({ sql, values: params, timeout: 30000 })
          .catch((e) => {
            if (e.fatal || e.code === "PROTOCOL_SEQUENCE_TIMEOUT") {
              closed = true;
              client.destroy();
            }
            throw e;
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
    pool.on("error", () => undefined);
    let running;
    return {
      engine: "SQL Server",
      get closed() {
        return !pool.connected;
      },
      // Each request may use another pooled connection: no open transaction.
      transaction: () => false,
      cancel: async () => running?.cancel(),
      execute: async (sql, params = []) => {
        const req = pool.request();
        running = req;
        req.arrayRowMode = true;
        params.forEach((p, i) => req.input("p" + (i + 1), p));
        const result = await req.query(sql).finally(() => {
          running = undefined;
        });
        if (!result.recordsets?.length)
          return [
            {
              fields: [],
              rows: [],
              affectedRows: result.rowsAffected.reduce((a, b) => a + b, 0),
            },
          ];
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
