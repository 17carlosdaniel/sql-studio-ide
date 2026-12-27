import {
  catalogSQL,
  functionsSQL,
  objectsSQL,
  relationSQL,
  quote,
  type Column,
  type DbFunction,
  type DbObject,
  type Output,
  type Relation,
} from "./catalog";
import { quoteName, type Engine } from "./dialects";
export type Catalog = {
  columns: Column[];
  relations: Relation[];
  objects: DbObject[];
  functions: DbFunction[];
  warning?: string;
};
type Query = (sql: string) => Promise<Output[]>;
type Row = Record<string, any>;
type Key = {
  schema: string;
  table: string;
  type: "p" | "u";
  columns: string[];
};
type Link = {
  schema: string;
  table: string;
  columns: string[];
  targetSchema: string;
  target: string;
  targetColumns: string[];
};
const records = (o: Output): Row[] =>
  o.rows.map((row) =>
    Object.fromEntries(o.fields.map((f, i) => [f.name, row[i]])),
  );
/** Drivers return flags as booleans, numbers or text. */
const flag = (v: unknown) => v === true || Number(v) > 0;
const plain = (s: string) => (/^[a-z_][a-z0-9_]*$/i.test(s) ? s : quote(s));
const names = (list: string[]) => "(" + list.map(plain).join(", ") + ")";
function group(rows: Row[], id: (r: Row) => unknown[]) {
  const map = new Map<string, Row[]>();
  for (const r of rows) {
    const key = JSON.stringify(id(r));
    map.set(key, [...(map.get(key) ?? []), r]);
  }
  return [...map.values()];
}
type Raw = Omit<Column, "pk" | "fk" | "rules">;
/** Same shape that PostgreSQL returns, from the keys of any engine. */
function assemble(raw: Raw[], keys: Key[], links: Link[]) {
  const of = <T extends { schema: string; table: string }>(
    list: T[],
    schema: string,
    table: string,
  ) => list.filter((x) => x.schema === schema && x.table === table);
  const describe = (l: Link) =>
    "FOREIGN KEY " +
    names(l.columns) +
    " REFERENCES " +
    plain(l.target) +
    names(l.targetColumns);
  const cache = new Map<string, { keys: Key[]; links: Link[]; rules: string[] }>();
  const columns = raw.map((c): Column => {
    const id = quote(c.table_schema) + "." + quote(c.table_name);
    let own = cache.get(id);
    if (!own) {
      const k = of(keys, c.table_schema, c.table_name),
        l = of(links, c.table_schema, c.table_name);
      own = {
        keys: k,
        links: l,
        rules: [
          ...k.map(
            (x) =>
              (x.type === "p" ? "PRIMARY KEY " : "UNIQUE ") + names(x.columns),
          ),
          ...l.map(describe),
        ],
      };
      cache.set(id, own);
    }
    return {
      ...c,
      pk: own.keys.some(
        (k) => k.type === "p" && k.columns.includes(c.column_name),
      ),
      fk: own.links.some((l) => l.columns.includes(c.column_name)),
      rules: own.rules.length ? own.rules : null,
    };
  });
  const relations = links.map(
    (l): Relation => ({
      src_schema: l.schema,
      dst_schema: l.targetSchema,
      origem: l.table,
      destino: l.target,
      regra: describe(l),
      src: l.columns,
      dst: l.targetColumns,
      single: of(keys, l.schema, l.table).some((k) =>
        k.columns.every((x) => l.columns.includes(x)),
      ),
    }),
  );
  return { columns, relations };
}
const sqliteColumns = (types: string) =>
  `SELECT m.name AS table_name, m.type AS kind, p.name AS column_name, p.type AS data_type, p."notnull" AS required, p.dflt_value AS default_value, p.pk AS pk, p.hidden AS hidden
FROM sqlite_master m JOIN pragma_table_xinfo(m.name) p
WHERE m.type IN (${types}) AND m.name NOT LIKE 'sqlite\\_%' ESCAPE '\\' AND p.hidden <> 1 ORDER BY m.name, p.cid`;
async function sqlite(query: Query): Promise<Catalog> {
  let warning: string | undefined;
  // One view over a missing table makes SQLite reject the whole listing.
  const cols = records(
    (
      await query(sqliteColumns("'table','view'")).catch((e) => {
        warning = "Views não listadas: " + (e as Error).message;
        return query(sqliteColumns("'table'"));
      })
    )[0],
  );
  const [fk, idx, master, fn] = (
    await query(`SELECT m.name AS table_name, f.id AS id, f."table" AS target, f."from" AS src, f."to" AS dst FROM sqlite_master m JOIN pragma_foreign_key_list(m.name) f WHERE m.type='table' ORDER BY m.name, f.id, f.seq;
SELECT m.name AS table_name, i.name AS name, i.origin AS origin, x.name AS column_name FROM sqlite_master m JOIN pragma_index_list(m.name) i JOIN pragma_index_info(i.name) x WHERE m.type='table' AND i.origin='u' ORDER BY m.name, i.name, x.seqno;
SELECT type, name, tbl_name AS parent, sql AS definition FROM sqlite_master WHERE type IN ('index','trigger') AND sql IS NOT NULL ORDER BY type, name;
SELECT DISTINCT name, type, narg FROM pragma_function_list ORDER BY name, narg;`)
  ).map(records);
  const keys: Key[] = [
    ...group(
      cols.filter((c) => Number(c.pk) > 0),
      (c) => [c.table_name],
    ).map((own): Key => ({
      schema: "main",
      table: own[0].table_name,
      type: "p",
      columns: [...own]
        .sort((a, b) => Number(a.pk) - Number(b.pk))
        .map((c) => c.column_name),
    })),
    ...group(idx, (i) => [i.table_name, i.name]).map((own): Key => ({
      schema: "main",
      table: own[0].table_name,
      type: "u",
      columns: own.map((i) => i.column_name),
    })),
  ];
  // SQLite names are case-insensitive: use the spelling of the catalog.
  const spelling = new Map(
    cols.map((c) => [c.table_name.toLowerCase(), c.table_name as string]),
  );
  const links = group(fk, (f) => [f.table_name, f.id]).map((own): Link => {
    const target =
        spelling.get(own[0].target.toLowerCase()) ?? own[0].target,
      implied = keys.find((k) => k.table === target && k.type === "p")?.columns;
    return {
      schema: "main",
      table: own[0].table_name,
      columns: own.map((f) => f.src),
      targetSchema: "main",
      target,
      targetColumns: own.map((f, i) => f.dst ?? implied?.[i] ?? "rowid"),
    };
  });
  const rowid = (c: Row) =>
    Number(c.pk) > 0 &&
    /^integer$/i.test(c.data_type) &&
    keys.find((k) => k.table === c.table_name && k.type === "p")!.columns
      .length === 1;
  return {
    ...assemble(
      cols.map((c) => ({
        table_schema: "main",
        table_name: c.table_name,
        column_name: c.column_name,
        data_type: c.data_type,
        kind: c.kind === "view" ? "v" : "r",
        required: flag(c.required),
        identity_mode: rowid(c) ? "d" : "",
        generated: Number(c.hidden) > 1 ? "s" : "",
        default_value: c.default_value,
      })),
      keys,
      links,
    ),
    objects: master.map((o) => ({
      schema: "main",
      name: o.name,
      kind: o.type === "index" ? "Índices" : "Triggers",
      definition: o.definition,
      parent: o.parent,
    })),
    functions: fn
      .filter((f) => /^[a-z]\w*$/i.test(f.name))
      .map((f) => ({
        name: f.name,
        schema: "pg_catalog",
        args:
          Number(f.narg) < 0
            ? "…"
            : Array.from({ length: Number(f.narg) }, (_, i) => "arg" + (i + 1))
                .join(", "),
        result: "",
        kind: "f",
        doc: null,
      })),
    warning,
  };
}
const system = "('mysql','sys','information_schema','performance_schema')";
async function mysql(query: Query, engine: Engine): Promise<Catalog> {
  const [cols, usage, idx, routines, triggers] = (
    await query(`SELECT c.TABLE_SCHEMA AS table_schema, c.TABLE_NAME AS table_name, c.COLUMN_NAME AS column_name, c.COLUMN_TYPE AS data_type, t.TABLE_TYPE AS table_type, c.IS_NULLABLE AS nullable, c.EXTRA AS extra, c.COLUMN_DEFAULT AS default_value, c.GENERATION_EXPRESSION AS expression, c.COLUMN_COMMENT AS remark
FROM information_schema.COLUMNS c JOIN information_schema.TABLES t ON t.TABLE_SCHEMA = c.TABLE_SCHEMA AND t.TABLE_NAME = c.TABLE_NAME
WHERE c.TABLE_SCHEMA NOT IN ${system} ORDER BY c.TABLE_SCHEMA, c.TABLE_NAME, c.ORDINAL_POSITION;
SELECT k.TABLE_SCHEMA AS table_schema, k.TABLE_NAME AS table_name, k.CONSTRAINT_NAME AS constraint_name, t.CONSTRAINT_TYPE AS constraint_type, k.COLUMN_NAME AS column_name, k.REFERENCED_TABLE_SCHEMA AS target_schema, k.REFERENCED_TABLE_NAME AS target_table, k.REFERENCED_COLUMN_NAME AS target_column
FROM information_schema.KEY_COLUMN_USAGE k JOIN information_schema.TABLE_CONSTRAINTS t ON t.CONSTRAINT_SCHEMA = k.CONSTRAINT_SCHEMA AND t.CONSTRAINT_NAME = k.CONSTRAINT_NAME AND t.TABLE_SCHEMA = k.TABLE_SCHEMA AND t.TABLE_NAME = k.TABLE_NAME
WHERE k.TABLE_SCHEMA NOT IN ${system} ORDER BY k.TABLE_SCHEMA, k.TABLE_NAME, k.CONSTRAINT_NAME, k.ORDINAL_POSITION;
SELECT DISTINCT TABLE_SCHEMA AS table_schema, TABLE_NAME AS table_name, INDEX_NAME AS index_name FROM information_schema.STATISTICS WHERE TABLE_SCHEMA NOT IN ${system};
SELECT ROUTINE_SCHEMA AS routine_schema, ROUTINE_NAME AS routine_name, ROUTINE_TYPE AS routine_type, DTD_IDENTIFIER AS result FROM information_schema.ROUTINES WHERE ROUTINE_SCHEMA NOT IN ${system};
SELECT TRIGGER_SCHEMA AS trigger_schema, TRIGGER_NAME AS trigger_name, EVENT_OBJECT_TABLE AS table_name FROM information_schema.TRIGGERS WHERE TRIGGER_SCHEMA NOT IN ${system};`)
  ).map(records);
  const constraints = group(usage, (u) => [
    u.table_schema,
    u.table_name,
    u.constraint_name,
  ]);
  const q = (s: string) => quoteName(engine, s),
    text = (s: string) => "'" + s.replaceAll("'", "''") + "'";
  return {
    ...assemble(
      cols.map((c) => ({
        table_schema: c.table_schema,
        table_name: c.table_name,
        column_name: c.column_name,
        data_type: c.data_type,
        kind: /VIEW/i.test(c.table_type) ? "v" : "r",
        required: c.nullable === "NO",
        identity_mode: /auto_increment/i.test(c.extra ?? "") ? "d" : "",
        generated: c.expression ? "s" : "",
        default_value: c.expression || c.default_value,
        comment: c.remark || null,
      })),
      constraints
        .filter((own) => own[0].constraint_type !== "FOREIGN KEY")
        .map((own) => ({
          schema: own[0].table_schema,
          table: own[0].table_name,
          type: own[0].constraint_type === "PRIMARY KEY" ? "p" : "u",
          columns: own.map((u) => u.column_name),
        })),
      constraints
        .filter((own) => own[0].constraint_type === "FOREIGN KEY")
        .map((own) => ({
          schema: own[0].table_schema,
          table: own[0].table_name,
          columns: own.map((u) => u.column_name),
          targetSchema: own[0].target_schema,
          target: own[0].target_table,
          targetColumns: own.map((u) => u.target_column),
        })),
    ),
    // The full text of each object comes from the server, with SHOW.
    objects: [
      ...idx.map((i) => ({
        schema: i.table_schema,
        name: i.index_name,
        kind: "Índices",
        parent: i.table_name,
        definition:
          "SHOW INDEX FROM " +
          q(i.table_schema) +
          "." +
          q(i.table_name) +
          " WHERE Key_name = " +
          text(i.index_name),
      })),
      ...routines.map((r) => ({
        schema: r.routine_schema,
        name: r.routine_name,
        kind: r.routine_type === "FUNCTION" ? "Funções" : "Procedures",
        definition:
          "SHOW CREATE " +
          (r.routine_type === "FUNCTION" ? "FUNCTION " : "PROCEDURE ") +
          q(r.routine_schema) +
          "." +
          q(r.routine_name),
      })),
      ...triggers.map((t) => ({
        schema: t.trigger_schema,
        name: t.trigger_name,
        kind: "Triggers",
        parent: t.table_name,
        definition:
          "SHOW CREATE TRIGGER " + q(t.trigger_schema) + "." + q(t.trigger_name),
      })),
    ],
    functions: routines
      .filter((r) => r.routine_type === "FUNCTION")
      .map((r) => ({
        name: r.routine_name,
        schema: r.routine_schema,
        args: "…",
        result: r.result ?? "",
        kind: "f",
        doc: null,
      })),
  };
}
function sqlServerType(c: Row) {
  const size = Number(c.max_length);
  if (/^(var)?(char|binary)$/.test(c.type_name))
    return c.type_name + "(" + (size < 0 ? "max" : size) + ")";
  if (/^n(var)?char$/.test(c.type_name))
    return c.type_name + "(" + (size < 0 ? "max" : size / 2) + ")";
  if (/^(decimal|numeric)$/.test(c.type_name))
    return c.type_name + "(" + c.num_precision + "," + c.num_scale + ")";
  return c.type_name;
}
async function sqlserver(query: Query, engine: Engine): Promise<Catalog> {
  const [cols, keys, fks, idx, modules] = (
    await query(`SELECT s.name AS table_schema, o.name AS table_name, RTRIM(o.type) AS object_type, c.name AS column_name, t.name AS type_name, c.max_length AS max_length, c.precision AS num_precision, c.scale AS num_scale, c.is_nullable AS nullable, c.is_identity AS is_identity, c.is_computed AS is_computed, COALESCE(k.definition, d.definition) AS default_value
FROM sys.columns c JOIN sys.objects o ON o.object_id = c.object_id AND o.type IN ('U','V') AND o.is_ms_shipped = 0 JOIN sys.schemas s ON s.schema_id = o.schema_id JOIN sys.types t ON t.user_type_id = c.user_type_id LEFT JOIN sys.default_constraints d ON d.object_id = c.default_object_id LEFT JOIN sys.computed_columns k ON k.object_id = c.object_id AND k.column_id = c.column_id
ORDER BY s.name, o.name, c.column_id;
SELECT s.name AS table_schema, t.name AS table_name, k.name AS constraint_name, RTRIM(k.type) AS constraint_type, c.name AS column_name
FROM sys.key_constraints k JOIN sys.tables t ON t.object_id = k.parent_object_id JOIN sys.schemas s ON s.schema_id = t.schema_id JOIN sys.index_columns i ON i.object_id = k.parent_object_id AND i.index_id = k.unique_index_id AND i.key_ordinal > 0 JOIN sys.columns c ON c.object_id = i.object_id AND c.column_id = i.column_id
ORDER BY s.name, t.name, k.name, i.key_ordinal;
SELECT s.name AS table_schema, t.name AS table_name, f.object_id AS id, c.name AS column_name, rs.name AS target_schema, r.name AS target_table, rc.name AS target_column
FROM sys.foreign_keys f JOIN sys.foreign_key_columns k ON k.constraint_object_id = f.object_id JOIN sys.tables t ON t.object_id = f.parent_object_id JOIN sys.schemas s ON s.schema_id = t.schema_id JOIN sys.columns c ON c.object_id = k.parent_object_id AND c.column_id = k.parent_column_id JOIN sys.tables r ON r.object_id = f.referenced_object_id JOIN sys.schemas rs ON rs.schema_id = r.schema_id JOIN sys.columns rc ON rc.object_id = k.referenced_object_id AND rc.column_id = k.referenced_column_id
ORDER BY f.object_id, k.constraint_column_id;
SELECT s.name AS table_schema, t.name AS table_name, i.name AS index_name, CAST(CASE WHEN i.is_primary_key = 1 OR i.is_unique_constraint = 1 THEN 1 ELSE 0 END AS int) AS implicit
FROM sys.indexes i JOIN sys.tables t ON t.object_id = i.object_id AND t.is_ms_shipped = 0 JOIN sys.schemas s ON s.schema_id = t.schema_id WHERE i.name IS NOT NULL ORDER BY s.name, i.name;
SELECT s.name AS object_schema, o.name AS object_name, RTRIM(o.type) AS object_type, p.name AS parent, OBJECT_DEFINITION(o.object_id) AS definition
FROM sys.objects o JOIN sys.schemas s ON s.schema_id = o.schema_id LEFT JOIN sys.objects p ON p.object_id = o.parent_object_id
WHERE o.type IN ('P','FN','IF','TF','TR') AND o.is_ms_shipped = 0 ORDER BY s.name, o.name;`)
  ).map(records);
  const kinds: Record<string, string> = { P: "Procedures", TR: "Triggers" };
  return {
    ...assemble(
      cols.map((c) => ({
        table_schema: c.table_schema,
        table_name: c.table_name,
        column_name: c.column_name,
        data_type: sqlServerType(c),
        kind: c.object_type === "V" ? "v" : "r",
        required: !flag(c.nullable),
        identity_mode: flag(c.is_identity) ? "a" : "",
        generated: flag(c.is_computed) ? "s" : "",
        default_value: c.default_value,
      })),
      group(keys, (k) => [
        k.table_schema,
        k.table_name,
        k.constraint_name,
      ]).map((own) => ({
        schema: own[0].table_schema,
        table: own[0].table_name,
        type: own[0].constraint_type === "PK" ? "p" : "u",
        columns: own.map((k) => k.column_name),
      })),
      group(fks, (f) => [f.id]).map((own) => ({
        schema: own[0].table_schema,
        table: own[0].table_name,
        columns: own.map((f) => f.column_name),
        targetSchema: own[0].target_schema,
        target: own[0].target_table,
        targetColumns: own.map((f) => f.target_column),
      })),
    ),
    objects: [
      ...idx.map((i) => ({
        schema: i.table_schema,
        name: i.index_name,
        kind: "Índices",
        parent: i.table_name,
        implicit: flag(i.implicit),
        definition:
          "EXEC sp_helpindex N'" +
          (
            quoteName(engine, i.table_schema) +
            "." +
            quoteName(engine, i.table_name)
          ).replaceAll("'", "''") +
          "'",
      })),
      ...modules.map((m) => ({
        schema: m.object_schema,
        name: m.object_name,
        kind: kinds[m.object_type] ?? "Funções",
        parent: m.parent,
        // Encrypted modules have no text.
        definition: m.definition ?? "-- Definição indisponível no servidor",
      })),
    ],
    functions: modules
      .filter((m) => !Object.hasOwn(kinds, m.object_type))
      .map((m) => ({
        name: m.object_name,
        schema: m.object_schema,
        args: "…",
        result: "",
        kind: "f",
        doc: null,
      })),
  };
}
async function postgres(query: Query): Promise<Catalog> {
  const [columns, relations, objects, functions] = (
    await query([catalogSQL, relationSQL, objectsSQL, functionsSQL].join(";\n"))
  ).map(records);
  return {
    columns: columns as Column[],
    relations: relations as Relation[],
    objects: objects as DbObject[],
    functions: functions as DbFunction[],
  };
}
export function readCatalog(engine: Engine, query: Query): Promise<Catalog> {
  switch (engine) {
    case "postgresql":
      return postgres(query);
    case "sqlite":
      return sqlite(query);
    case "sqlserver":
      return sqlserver(query, engine);
    default:
      return mysql(query, engine);
  }
}
