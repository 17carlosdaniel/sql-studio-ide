import type { Column } from "./catalog";
export type Engine =
  | "postgresql"
  | "mysql"
  | "mariadb"
  | "sqlserver"
  | "sqlite";
export const engineLabels: Record<Engine, string> = {
  postgresql: "PostgreSQL",
  mysql: "MySQL",
  mariadb: "MariaDB",
  sqlserver: "SQL Server",
  sqlite: "SQLite",
};
export function engineOf(name: string): Engine {
  const engine = name.toLowerCase();
  if (!Object.hasOwn(engineLabels, engine))
    throw Error("Mecanismo desconhecido: " + name);
  return engine as Engine;
}
const isMySQL = (engine: Engine) => engine === "mysql" || engine === "mariadb";
export const formatterLanguage = {
  postgresql: "postgresql",
  mysql: "mysql",
  mariadb: "mariadb",
  sqlserver: "transactsql",
  sqlite: "sqlite",
} as const;
/** Prefix that shows the plan without running the statement. */
export const explainPrefix: Record<Engine, string | undefined> = {
  postgresql: "EXPLAIN ",
  mysql: "EXPLAIN ",
  mariadb: "EXPLAIN ",
  sqlite: "EXPLAIN QUERY PLAN ",
  sqlserver: undefined,
};
/** Suggestions of the editor that the dialect does not accept. */
const unsupported: Record<Engine, string> = {
  postgresql: "",
  mysql: "FULL JOIN|ILIKE|NULLS LAST|RETURNING|ON CONFLICT",
  mariadb: "FULL JOIN|ILIKE|NULLS LAST|ON CONFLICT",
  sqlite:
    "ILIKE|TRUNCATE|CREATE FUNCTION|EXTRACT|GREATEST|LEAST|EXPLAIN ANALYZE",
  sqlserver:
    "ILIKE|LIMIT|USING|NULLS LAST|RETURNING|ON CONFLICT|EXTRACT|TRUE|FALSE|WITH RECURSIVE|CURRENT_DATE|SAVEPOINT|EXPLAIN|EXPLAIN ANALYZE",
};
export const supportsKeyword = (engine: Engine, word: string) =>
  !unsupported[engine].split("|").includes(word);
export function quoteName(engine: Engine, name: string) {
  if (isMySQL(engine)) return "`" + name.replaceAll("`", "``") + "`";
  if (engine === "sqlserver") return "[" + name.replaceAll("]", "]]") + "]";
  return '"' + name.replaceAll('"', '""') + '"';
}
export const tableName = (engine: Engine, c: Column) =>
  quoteName(engine, c.table_schema) + "." + quoteName(engine, c.table_name);
/** Schema that may be omitted in the names of tables. */
export function defaultSchema(engine: Engine, cols: Column[]) {
  if (!isMySQL(engine))
    return { postgresql: "public", sqlserver: "dbo", sqlite: "main" }[
      engine as "postgresql" | "sqlserver" | "sqlite"
    ];
  const found = new Set(cols.map((c) => c.table_schema));
  return found.size === 1 ? [...found][0] : undefined;
}
export function preview(engine: Engine, c: Column, rows = 100) {
  const table = tableName(engine, c);
  return engine === "sqlserver"
    ? "SELECT TOP (" + rows + ") * FROM " + table + ";"
    : "SELECT * FROM " + table + " LIMIT " + rows + ";";
}
type Piece = { kind: "comment" | "text" | "name"; start: number; end: number };
const patterns: Record<"mysql" | "sqlserver" | "sqlite", RegExp> = {
  mysql:
    /(?<comment>--(?=\s|$)[^\n]*|#[^\n]*|\/\*[\s\S]*?(?:\*\/|$))|(?<text>'(?:[^'\\]|\\[\s\S]|'')*(?:'|$)|"(?:[^"\\]|\\[\s\S]|"")*(?:"|$))|(?<name>`(?:[^`]|``)*(?:`|$))/g,
  sqlserver:
    /(?<comment>--[^\n]*|\/\*[\s\S]*?(?:\*\/|$))|(?<text>'(?:[^']|'')*(?:'|$))|(?<name>"(?:[^"]|"")*(?:"|$)|\[(?:[^\]]|\]\])*(?:\]|$))/g,
  sqlite:
    /(?<comment>--[^\n]*|\/\*[\s\S]*?(?:\*\/|$))|(?<text>'(?:[^']|'')*(?:'|$))|(?<name>"(?:[^"]|"")*(?:"|$)|`(?:[^`]|``)*(?:`|$)|\[[^\]]*(?:\]|$))/g,
};
/** PostgreSQL scripts are read by its own parser, in statements.ts. */
function scan(sql: string, engine: Engine) {
  if (engine === "postgresql") throw Error("Use o parser PostgreSQL.");
  const pieces: Piece[] = [],
    pattern = patterns[engine === "mariadb" ? "mysql" : engine];
  const code = sql.replace(pattern, (match, ...rest) => {
    const groups = rest.at(-1) as Record<string, string | undefined>,
      start = rest.at(-3) as number;
    pieces.push({
      kind: groups.comment !== undefined
        ? "comment"
        : groups.text !== undefined
          ? "text"
          : "name",
      start,
      end: start + match.length,
    });
    return " ".repeat(match.length);
  });
  return { code, pieces };
}
/** Ranges between semicolons, without the empty ones. */
export function splitStatements(sql: string, engine: Engine) {
  const { code, pieces } = scan(sql, engine),
    list: { start: number; end: number }[] = [];
  let start = 0;
  for (let i = 0; i <= code.length; i++) {
    if (i < code.length && code[i] !== ";") continue;
    const from = start,
      filled =
        code.slice(from, i).trim() ||
        pieces.some(
          (p) => p.kind !== "comment" && p.start >= from && p.end <= i,
        );
    if (filled) list.push({ start: from, end: i });
    start = i + 1;
  }
  return list;
}
export function statementAt(sql: string, offset: number, engine: Engine) {
  if (
    /\bCREATE\b[^;]*\b(TRIGGER|PROCEDURE|PROC|FUNCTION|EVENT)\b/i.test(
      scan(sql, engine).code,
    )
  )
    throw Error(
      "O script cria rotinas ou triggers, que contêm ponto e vírgula. Selecione o trecho ou execute o script inteiro.",
    );
  const list = splitStatements(sql, engine),
    found = list.find((s) => offset <= s.end) ?? list.at(-1);
  return found ? sql.slice(found.start, found.end) : sql;
}
const writes =
  /\b(INSERT|UPDATE|DELETE|MERGE|INTO|DROP|ALTER|CREATE|TRUNCATE|RENAME|EXEC|EXECUTE|CALL|GRANT|REVOKE|DENY|SET|ATTACH|DETACH|VACUUM|REINDEX|LOAD|IMPORT|HANDLER|LOCK|KILL|SHUTDOWN|BACKUP|RESTORE|DBCC|BULK|OPENQUERY|OPENROWSET|OPENDATASOURCE|NEXTVAL|SETVAL|LASTVAL|LOAD_EXTENSION|WRITEFILE)\b|\bREPLACE\b(?!\s*\()|\bNEXT\s+VALUE\b/i;
const readers = /^\(*\s*(SELECT|WITH|VALUES|SHOW|EXPLAIN|DESCRIBE|DESC)\b/i;
const pragmas =
  /^PRAGMA\s+(\w+\s*\.\s*)?(table_info|table_xinfo|table_list|index_list|index_info|index_xinfo|foreign_key_list|foreign_key_check|integrity_check|quick_check|database_list|function_list|collation_list|compile_options)\b[^=]*$/i;
/**
 * True only when the script is known to be a query. In doubt the answer is
 * false, and the user confirms the execution.
 */
export function onlyReads(
  sql: string,
  engine: Engine,
  userFunctions: Iterable<string> = [],
) {
  const { code, pieces } = scan(sql, engine);
  if (isMySQL(engine)) {
    // Backslashes depend on sql_mode, and /*! … */ is executed by the server.
    if (sql.includes("\\")) return false;
    if (
      pieces.some(
        (p) =>
          p.kind === "comment" &&
          /^\/\*M?!/.test(sql.slice(p.start, p.start + 4)),
      )
    )
      return false;
  }
  // A quoted name before a parenthesis can call any function.
  if (
    pieces.some((p) => p.kind === "name" && /^\s*\(/.test(code.slice(p.end)))
  )
    return false;
  if (writes.test(code)) return false;
  const words = new Set(code.toLowerCase().match(/[\p{L}_][\p{L}\p{N}_$]*/gu));
  for (const name of userFunctions)
    if (words.has(name.toLowerCase())) return false;
  const list = splitStatements(sql, engine);
  return (
    list.length > 0 &&
    list.every(({ start, end }) => {
      const text = code.slice(start, end).trim();
      return readers.test(text) || (engine === "sqlite" && pragmas.test(text));
    })
  );
}
