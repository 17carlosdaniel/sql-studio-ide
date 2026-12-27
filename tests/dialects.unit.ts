import { expect, test } from "vitest";
import {
  onlyReads,
  preview,
  quoteName,
  splitStatements,
  statementAt,
  type Engine,
} from "../src/database/dialects";
import { readCatalog } from "../src/database/external-catalog";
import type { Column, Output } from "../src/database/catalog";
test("só consultas conhecidas dispensam a confirmação", () => {
  const reads: [Engine, string][] = [
    ["sqlite", "SELECT 'DELETE; DROP' AS \"update\" -- INSERT\n;"],
    ["sqlite", "WITH a AS (SELECT 1) SELECT replace('a','b','c') FROM a"],
    ["sqlite", "PRAGMA table_info(clientes)"],
    ["mysql", "SELECT 5--1, `delete` FROM t # DROP\n; SHOW TABLES"],
    ["sqlserver", "SELECT TOP (5) * FROM [dbo].[update]"],
  ];
  for (const [engine, sql] of reads)
    expect(onlyReads(sql, engine), engine + " " + sql).toBe(true);
  const writes: [Engine, string][] = [
    ["sqlite", ""],
    ["sqlite", "PRAGMA user_version(5)"],
    ["sqlite", "PRAGMA foreign_keys = OFF"],
    ["sqlite", "WITH a AS (SELECT 1) DELETE FROM t"],
    ["sqlite", "SELECT 1; REPLACE INTO t VALUES(1)"],
    ["sqlserver", "SELECT 1 DELETE FROM t"],
    ["sqlserver", "SELECT * INTO copia FROM t"],
    ["mysql", "SELECT 5--1; DELETE FROM t"],
    ["mysql", "SELECT 1 /*!; DELETE FROM t */"],
    ["mysql", "SELECT '\\'; DELETE FROM t; -- '"],
    ["mysql", "SELECT `apagar`(1)"],
    ["mysql", "EXPLAIN ANALYZE DELETE FROM t"],
  ];
  for (const [engine, sql] of writes)
    expect(onlyReads(sql, engine), engine + " " + sql).toBe(false);
  expect(onlyReads("SELECT Apagar(1)", "mysql", ["apagar"])).toBe(false);
});
test("divide instruções sem quebrar textos, nomes e comentários", () => {
  const sql = "SELECT 'a;b'; -- c;\nSELECT [x;y] FROM t;\n;/* ; */ SELECT 3";
  expect(
    splitStatements(sql, "sqlite").map((s) => sql.slice(s.start, s.end).trim()),
  ).toEqual(["SELECT 'a;b'", "-- c;\nSELECT [x;y] FROM t", "/* ; */ SELECT 3"]);
  expect(statementAt(sql, 3, "sqlite")).toBe("SELECT 'a;b'");
  expect(statementAt(sql, sql.length, "sqlite")).toContain("SELECT 3");
  expect(() =>
    statementAt(
      "CREATE TRIGGER g AFTER INSERT ON t BEGIN SELECT 1; END;",
      5,
      "sqlite",
    ),
  ).toThrow(/Selecione/);
});
test("nomes e limites seguem cada dialeto", () => {
  expect(quoteName("mysql", "a`b")).toBe("`a``b`");
  expect(quoteName("sqlserver", "a]b")).toBe("[a]]b]");
  const c = { table_schema: "s", table_name: "t" } as Column;
  expect(preview("sqlserver", c)).toBe("SELECT TOP (100) * FROM [s].[t];");
  expect(preview("mariadb", c)).toBe("SELECT * FROM `s`.`t` LIMIT 100;");
});
// Rows in the shape sent by the drivers. The queries themselves need a server.
const output = (rows: Record<string, unknown>[]): Output => ({
  fields: Object.keys(rows[0] ?? {}).map((name) => ({ name, dataTypeID: 0 })),
  rows: rows.map((r) => Object.values(r)),
});
test("monta chaves e vínculos a partir das linhas de MySQL e SQL Server", async () => {
  const at = { table_schema: "loja", table_name: "pedidos" };
  const my = await readCatalog("mysql", async () => [
    output([
      { ...at, column_name: "id", data_type: "int", table_type: "BASE TABLE", nullable: "NO", extra: "auto_increment", default_value: null, expression: "", remark: "" },
      { ...at, column_name: "cliente", data_type: "int", table_type: "BASE TABLE", nullable: "YES", extra: "", default_value: null, expression: "", remark: "quem comprou" },
    ]),
    output([
      { ...at, constraint_name: "PRIMARY", constraint_type: "PRIMARY KEY", column_name: "id", target_schema: null, target_table: null, target_column: null },
      { ...at, constraint_name: "fk1", constraint_type: "FOREIGN KEY", column_name: "cliente", target_schema: "loja", target_table: "clientes", target_column: "id" },
    ]),
    output([{ ...at, index_name: "PRIMARY" }]),
    output([]),
    output([]),
  ]);
  expect(my.columns[0]).toMatchObject({ pk: true, fk: false, identity_mode: "d", required: true });
  expect(my.columns[1]).toMatchObject({ fk: true, comment: "quem comprou" });
  expect(my.relations[0]).toMatchObject({ destino: "clientes", single: false });
  expect(my.objects[0].definition).toBe(
    "SHOW INDEX FROM `loja`.`pedidos` WHERE Key_name = 'PRIMARY'",
  );
  const base = { table_schema: "dbo", table_name: "t", object_type: "U", num_precision: 10, num_scale: 2, nullable: false, is_identity: false, is_computed: false, default_value: null };
  const ms = await readCatalog("sqlserver", async () => [
    output([
      { ...base, column_name: "a", type_name: "nvarchar", max_length: 100 },
      { ...base, column_name: "b", type_name: "varchar", max_length: -1 },
      { ...base, column_name: "c", type_name: "decimal", max_length: 9, is_identity: true },
    ]),
    output([{ table_schema: "dbo", table_name: "t", constraint_name: "pk", constraint_type: "PK", column_name: "c" }]),
    output([]),
    output([]),
    output([]),
  ]);
  expect(ms.columns.map((c) => c.data_type)).toEqual([
    "nvarchar(50)",
    "varchar(max)",
    "decimal(10,2)",
  ]);
  expect(ms.columns[2]).toMatchObject({ pk: true, identity_mode: "a" });
});
