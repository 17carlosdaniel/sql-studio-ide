import { ddl, qualified, quote, type Column } from "../database/catalog";
import {
  preview,
  quoteName,
  tableName,
  type Engine,
} from "../database/dialects";
/** Literals accepted by the other engines, which convert text on their own. */
function portable(c: Column, engine: Engine) {
  const type = c.data_type.toLowerCase();
  if (/int|numeric|decimal|real|double|float|money|^bit|bool/.test(type))
    return "0";
  if (/^date$/.test(type))
    return engine === "sqlserver" ? "CAST(GETDATE() AS date)" : "CURRENT_DATE";
  if (/^(datetime|smalldatetime|timestamp$)/.test(type))
    return "CURRENT_TIMESTAMP";
  if (/char|text|clob/.test(type)) return "'texto'";
  return "NULL";
}
/** A valid literal for the column type, meant to be replaced by the user. */
function sample(c: Column) {
  const type = c.data_type.toLowerCase();
  if (type.endsWith("[]")) return "NULL::" + c.data_type;
  if (/^(smallint|integer|bigint|numeric|decimal|real|double)/.test(type))
    return "0";
  if (/^(text|character|varchar|char)/.test(type)) return "'texto'";
  if (type === "boolean") return "true";
  if (type === "date") return "current_date";
  if (type.startsWith("timestamp")) return "now()";
  if (type === "uuid") return "gen_random_uuid()";
  if (/^jsonb?$/.test(type)) return "'{}'";
  return "NULL::" + c.data_type;
}
export type Template = "SELECT" | "INSERT" | "UPDATE" | "DELETE" | "DDL";
/** INSERT, UPDATE, DELETE and SELECT in the dialect of an external database. */
export function externalTemplate(
  kind: Exclude<Template, "DDL">,
  cols: Column[],
  engine: Exclude<Engine, "postgresql">,
): string {
  const table = tableName(engine, cols[0]),
    name = (c: Column) => quoteName(engine, c.column_name),
    keys = cols.filter((c) => c.pk),
    writable = cols.filter((c) => !c.generated && !c.identity_mode),
    values = writable.filter((c) => !c.pk),
    pair = (c: Column) => name(c) + " = " + portable(c, engine),
    where = keys.length
      ? keys.map(pair).join(" AND ")
      : "1 = 0 /* escreva a condição */";
  switch (kind) {
    case "SELECT":
      return preview(engine, cols[0]).replace(
        "*",
        "\n  " + cols.map(name).join(",\n  ") + "\n",
      );
    case "INSERT":
      return writable.length
        ? "INSERT INTO " +
            table +
            " (" +
            writable.map(name).join(", ") +
            ")\nVALUES (" +
            writable.map((c) => portable(c, engine)).join(", ") +
            ");"
        : "INSERT INTO " +
            table +
            (engine === "mysql" || engine === "mariadb"
              ? " () VALUES ();"
              : " DEFAULT VALUES;");
    case "UPDATE":
      return (
        "UPDATE " +
        table +
        "\nSET " +
        (values.length ? values : keys).map(pair).join(",\n    ") +
        "\nWHERE " +
        where +
        ";"
      );
    case "DELETE":
      return "DELETE FROM " + table + "\nWHERE " + where + ";";
  }
}
export function template(kind: Template, cols: Column[]): string {
  const table = qualified(cols[0]),
    keys = cols.filter((c) => c.pk),
    writable = cols.filter((c) => !c.generated && c.identity_mode !== "a"),
    where = keys.length
      ? keys.map((c) => quote(c.column_name) + " = " + sample(c)).join(" AND ")
      : "false /* escreva a condição */";
  switch (kind) {
    case "SELECT":
      return (
        "SELECT\n  " +
        cols.map((c) => quote(c.column_name)).join(",\n  ") +
        "\nFROM " +
        table +
        "\nLIMIT 100;"
      );
    case "INSERT":
      return writable.length
        ? "INSERT INTO " +
            table +
            " (" +
            writable.map((c) => quote(c.column_name)).join(", ") +
            ")\nVALUES (" +
            writable.map(sample).join(", ") +
            ");"
        : "INSERT INTO " + table + " DEFAULT VALUES;";
    case "UPDATE": {
      const values = writable.filter((c) => !c.pk);
      return (
        "UPDATE " +
        table +
        "\nSET " +
        (values.length ? values : writable)
          .map((c) => quote(c.column_name) + " = " + sample(c))
          .join(",\n    ") +
        "\nWHERE " +
        where +
        ";"
      );
    }
    case "DELETE":
      return "DELETE FROM " + table + "\nWHERE " + where + ";";
    case "DDL":
      return ddl(cols);
  }
}
export function externalDrop(cols: Column[], engine: Engine) {
  if (engine === "postgresql") return dropStatement(cols);
  return (
    "DROP " +
    (cols[0].kind === "v" ? "VIEW " : "TABLE ") +
    tableName(engine, cols[0]) +
    ";"
  );
}
/** Undefined when the engine cannot rename this kind of object. */
export function externalRename(cols: Column[], name: string, engine: Engine) {
  const table = tableName(engine, cols[0]),
    text = (s: string) => "N'" + s.replaceAll("'", "''") + "'";
  switch (engine) {
    case "postgresql":
      return renameStatement(cols, name);
    case "sqlite":
      return cols[0].kind === "v"
        ? undefined
        : "ALTER TABLE " + table + " RENAME TO " + quoteName(engine, name) + ";";
    case "sqlserver":
      return "EXEC sp_rename " + text(table) + ", " + text(name) + ";";
    default:
      return (
        "RENAME TABLE " +
        table +
        " TO " +
        quoteName(engine, cols[0].table_schema) +
        "." +
        quoteName(engine, name) +
        ";"
      );
  }
}
export function dropStatement(cols: Column[]) {
  const kind = { v: "VIEW", m: "MATERIALIZED VIEW", f: "FOREIGN TABLE" }[
    cols[0].kind
  ];
  return "DROP " + (kind ?? "TABLE") + " " + qualified(cols[0]) + ";";
}
export function renameStatement(cols: Column[], name: string) {
  const kind = { v: "VIEW", m: "MATERIALIZED VIEW", f: "FOREIGN TABLE" }[
    cols[0].kind
  ];
  return (
    "ALTER " +
    (kind ?? "TABLE") +
    " " +
    qualified(cols[0]) +
    " RENAME TO " +
    quote(name) +
    ";"
  );
}
