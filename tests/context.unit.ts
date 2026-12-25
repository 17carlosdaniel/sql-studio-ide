import { test, expect, beforeAll } from "vitest";
import { loadModule, parseSync } from "libpg-query";
import { contextColumns } from "../src/sql-context";
import { compareCells } from "../src/result-utils";
import type { Column } from "../src/database/catalog";
beforeAll(() => loadModule());
const meta = [
  { table_schema: "public", table_name: "clientes", column_name: "nome" },
  { table_schema: "public", table_name: "clientes", column_name: "id" },
  { table_schema: "public", table_name: "pedidos", column_name: "total" },
  { table_schema: "public", table_name: "pedidos", column_name: "cliente_id" },
  { table_schema: "privado", table_name: "Pessoa", column_name: "Apelido" },
] as Column[];
async function names(s: string) {
  const pos = s.indexOf("|");
  return contextColumns(
    s.replace("|", ""),
    pos,
    meta,
    async (sql) => parseSync(sql).stmts,
  );
}
test("CTEs, projeções derivadas, nomes citados e correlação", async () => {
  expect(await names("SELECT c.| FROM clientes AS c")).toEqual(["nome", "id"]);
  expect(await names("SELECT c.n|ome FROM clientes AS c")).toEqual([
    "nome",
    "id",
  ]);
  expect(
    await names(
      "WITH base AS (SELECT nome AS cliente FROM clientes) SELECT b.| FROM base b",
    ),
  ).toEqual(["cliente"]);
  expect(
    await names("SELECT x.| FROM (SELECT total AS valor FROM pedidos) x"),
  ).toEqual(["valor"]);
  expect(await names('SELECT "p".| FROM privado."Pessoa" AS "p"')).toEqual([
    "Apelido",
  ]);
  expect(
    await names(
      "SELECT (SELECT c.| FROM pedidos p WHERE p.cliente_id=c.id) FROM clientes c",
    ),
  ).toEqual(["nome", "id"]);
  expect(
    await names(
      "SELECT p.| FROM pedidos p WHERE EXISTS(SELECT 1 FROM clientes p)",
    ),
  ).toEqual(["total", "cliente_id"]);
  expect(
    await names(
      "WITH base(a,b) AS (SELECT nome,id FROM clientes) SELECT x.| FROM base x",
    ),
  ).toEqual(["a", "b"]);
  expect(await names("SELECT q.| FROM (SELECT c.* FROM clientes c) q")).toEqual(
    ["nome", "id"],
  );
});
test("ordenação mantém precisão de bigint e numeric", () => {
  expect(
    compareCells("9007199254740993", "9007199254740992", true),
  ).toBeGreaterThan(0);
  expect(
    compareCells(
      "999999999999999999.0000002",
      "999999999999999999.0000001",
      true,
    ),
  ).toBeGreaterThan(0);
  expect(compareCells("-100.2", "-99.8", true)).toBeLessThan(0);
  expect(compareCells("1.00", "1", true)).toBe(0);
  expect(compareCells(null, "", true)).toBeGreaterThan(0);
  expect(compareCells("NaN","Infinity",true)).toBeGreaterThan(0);
  expect(compareCells("Infinity","Infinity",true)).toBe(0);
});
