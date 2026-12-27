import { beforeAll, expect, test } from "vitest";
import { hasSqlDetails, loadModule, parseSync, scanSync } from "libpg-query";
import { diagnose, readOnly } from "../src/diagnostics";
import { advise } from "../src/sql-advice";
import { enclosingCall, splitArguments } from "../src/sql-context";
import { semanticTokens } from "../src/sql-tokens";
import type { Column } from "../src/database/catalog";
beforeAll(() => loadModule());
const meta = [
  ["public", "clientes", "id"],
  ["public", "clientes", "nome"],
  ["public", "clientes", "data"],
  ["public", "pedidos", "cliente_id"],
  ["rh", "Pessoa", "Função"],
].map(([table_schema, table_name, column_name]) => ({
  table_schema,
  table_name,
  column_name,
})) as Column[];
const marks = (sql: string) =>
  semanticTokens(sql, scanSync(sql).tokens, meta).map(
    (t) => sql.slice(t.start, t.start + t.length) + ":" + t.kind,
  );
test("realce semântico usa o catálogo, aliases e posições com acento", () => {
  expect(
    marks("SELECT 'ação 🙂', c.nome, data FROM clientes AS c WHERE c.id = 1"),
  ).toEqual([
    "c:alias",
    "nome:column",
    "data:column",
    "clientes:table",
    "c:alias",
    "c:alias",
    "id:column",
  ]);
  expect(marks('SELECT p."Função" FROM rh."Pessoa" p')).toEqual([
    "p:alias",
    '"Função":column',
    '"Pessoa":table',
    "p:alias",
  ]);
  expect(marks("INSERT INTO clientes (id, nome) VALUES (1, 'nome')")).toEqual([
    "clientes:table",
    "id:column",
    "nome:column",
  ]);
  expect(marks("-- clientes\nUPDATE clientes SET nome = 'x'")).toEqual([
    "clientes:table",
    "nome:column",
  ]);
  expect(marks("SELECT desconhecida FROM outra")).toEqual([]);
  expect(marks("SELECT left('ab', 1) FROM x LEFT JOIN y ON a IN (1)")).toEqual([
    "LEFT:keyword",
    "JOIN:keyword",
    "IN:keyword",
  ]);
});
test("somente consultas sem efeitos são tratadas como leitura", () => {
  const check = (sql: string, own: string[] = []) =>
    readOnly(parseSync(sql).stmts ?? [], new Set(own));
  for (const sql of [
    "SELECT 1",
    "SELECT a.n, sum(1) OVER () FROM generate_series(1,3) a(n); SELECT 2",
    "WITH x AS (SELECT 1) SELECT * FROM x UNION SELECT 2",
    "SELECT pg_sleep(1)",
  ])
    expect(check(sql), sql).toBe(true);
  expect(readOnly([], new Set())).toBe(false);
  for (const sql of [
    "INSERT INTO t VALUES (1)",
    "SELECT 1; DROP TABLE t",
    "SELECT * INTO nova FROM t",
    "WITH x AS (DELETE FROM t RETURNING *) SELECT * FROM x",
    "SELECT * FROM t FOR UPDATE",
    "SELECT nextval('s')",
    "SELECT pg_catalog.set_config('a','b',false)",
    "SELECT pg_advisory_lock(1)",
    "EXPLAIN ANALYZE DELETE FROM t",
    "BEGIN",
    "CREATE TABLE t(a int)",
  ])
    expect(check(sql), sql).toBe(false);
  expect(check("SELECT gravar()", ["gravar"])).toBe(false);
});
test("boas práticas partem da estrutura do comando", () => {
  const titles = (sql: string) =>
    advise(parseSync(sql).stmts).map((a) => a.title);
  expect(titles("SELECT * FROM t LIMIT 5")).toEqual([
    "SELECT *",
    "LIMIT sem ORDER BY",
  ]);
  expect(titles("SELECT a FROM t WHERE b = NULL")).toEqual([
    "Comparação com NULL",
  ]);
  expect(titles("SELECT a FROM t WHERE a NOT IN (SELECT b FROM u)")).toEqual([
    "NOT IN com subconsulta",
  ]);
  expect(titles("SELECT a FROM t, u")).toEqual(["Tabelas sem condição"]);
  expect(titles("SELECT a FROM t WHERE a LIKE '%x'")).toEqual([
    "Padrão iniciado por %",
  ]);
  expect(titles("DELETE FROM t; UPDATE t SET a = 1")).toEqual([
    "DELETE sem WHERE",
    "UPDATE sem WHERE",
  ]);
  expect(titles("INSERT INTO t VALUES (1)")).toEqual([
    "INSERT sem lista de colunas",
  ]);
  // Text inside strings and EXISTS (SELECT *) must not raise advice.
  expect(
    titles(
      "SELECT 'SELECT * FROM t' FROM t WHERE EXISTS (SELECT * FROM u WHERE u.a = t.a)",
    ),
  ).toEqual([]);
});
test("chamada em edição ignora textos, comentários e parênteses fechados", () => {
  expect(enclosingCall("SELECT sum(")).toEqual({ name: "sum", argument: 0 });
  expect(enclosingCall("SELECT replace(nome, 'a,(', ")).toEqual({
    name: "replace",
    argument: 2,
  });
  expect(enclosingCall("SELECT round(avg(total), ")).toEqual({
    name: "round",
    argument: 1,
  });
  expect(enclosingCall("SELECT lower(nome), ")).toBeUndefined();
  expect(enclosingCall("SELECT f(1; SELECT ")).toBeUndefined();
  expect(splitArguments("a integer, b numeric(10,2), c text")).toEqual([
    "a integer",
    "b numeric(10,2)",
    "c text",
  ]);
  expect(splitArguments("")).toEqual([]);
});
test("diagnósticos cobrem os códigos exigidos e não inventam outros", () => {
  expect(diagnose("42P01")?.kind).toBe("Tabela inexistente");
  expect(diagnose("23503")?.kind).toBe("Violação de chave estrangeira");
  expect(diagnose("23P01")).toMatchObject({
    kind: "Violação de restrição",
    causes: [],
  });
  expect(diagnose("ZZ999")).toBeUndefined();
  expect(diagnose(undefined)).toBeUndefined();
});
test("posição do erro de sintaxe conta caracteres, inclusive acentos", () => {
  const sql = "SELECT 'ação' FROM FROM x";
  try {
    parseSync(sql);
    expect.unreachable();
  } catch (e) {
    if (!hasSqlDetails(e)) throw e;
    expect(Array.from(sql).slice(e.sqlDetails!.cursorPosition).join("")).toBe(
      "FROM x",
    );
  }
});
