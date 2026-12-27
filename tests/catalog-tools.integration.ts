import { afterAll, beforeAll, expect, test } from "vitest";
import { PGlite } from "@electric-sql/pglite";
import { seeds } from "../src/database/seeds";
import {
  catalogSQL,
  functionsSQL,
  objectsSQL,
  qualified,
  relationSQL,
  type Column,
  type DbFunction,
  type DbObject,
  type Relation,
} from "../src/database/catalog";
import {
  associative,
  layout,
  levels,
  structureScript,
} from "../src/diagram-model";
import {
  dropStatement,
  renameStatement,
  template,
} from "../src/explorer/sql-templates";
import { similarNames } from "../src/diagnostics";
let source: PGlite, copy: PGlite;
async function read(db: PGlite) {
  return {
    cols: (await db.query<Column>(catalogSQL)).rows,
    relations: (await db.query<Relation>(relationSQL)).rows,
    objects: (await db.query<DbObject>(objectsSQL)).rows,
  };
}
const shape = (data: Awaited<ReturnType<typeof read>>) => ({
  cols: data.cols.map((c) => ({ ...c, rules: [...(c.rules ?? [])].sort() })),
  relations: data.relations
    .map((r) => r.src_schema + "." + r.origem + " " + r.regra)
    .sort(),
  indexes: data.objects
    .filter((o) => o.kind === "Índices" && !o.implicit)
    .map((o) => o.definition)
    .sort(),
});
beforeAll(async () => {
  [source, copy] = await Promise.all([PGlite.create(), PGlite.create()]);
}, 40000);
afterAll(() => Promise.all([source.close(), copy.close()]));
test("SQL da estrutura recria cada modelo e estruturas com ciclos", async () => {
  const extra = `CREATE SCHEMA "Área";
CREATE TYPE humor AS ENUM ('bom','d''água');
CREATE DOMAIN nota AS numeric CHECK (VALUE <= 10);
CREATE TABLE "Área"."Pessoa"(id serial PRIMARY KEY,"Nome Completo" text NOT NULL,estado humor DEFAULT 'bom',n nota,equipe int);
CREATE TABLE equipe(id int GENERATED ALWAYS AS IDENTITY PRIMARY KEY,lider int REFERENCES "Área"."Pessoa",pai int REFERENCES equipe,dobro int GENERATED ALWAYS AS (pai*2) STORED);
ALTER TABLE "Área"."Pessoa" ADD FOREIGN KEY(equipe) REFERENCES equipe;
CREATE INDEX nomes ON "Área"."Pessoa"(lower("Nome Completo")) WHERE equipe IS NOT NULL;`;
  for (const [name, sql] of [
    ...Object.entries(seeds).filter(([n]) => n !== "Vendas em escala"),
    ["Ciclos", extra],
  ]) {
    await source.exec("BEGIN;" + sql);
    const before = await read(source);
    const script = structureScript(
      before.cols,
      before.relations,
      before.objects,
    );
    await copy.exec("BEGIN;" + script);
    expect(shape(await read(copy)), name).toEqual(shape(before));
    await source.exec("ROLLBACK");
    await copy.exec("ROLLBACK");
  }
}, 40000);
test("modelos de SQL são aceitos pelo PostgreSQL para cada tabela", async () => {
  await source.exec("BEGIN;" + seeds["Loja virtual"]);
  await source.exec(
    `CREATE TABLE tipos("Chave X" uuid PRIMARY KEY,j jsonb,l int[],d date,t timestamptz,b boolean,g int GENERATED ALWAYS AS IDENTITY);
CREATE TABLE sem_chave(a text); CREATE VIEW v AS SELECT 1 AS um; CREATE MATERIALIZED VIEW m AS SELECT 1 AS um;`,
  );
  const { cols } = await read(source);
  for (const id of new Set(cols.map(qualified))) {
    const own = cols.filter((c) => qualified(c) === id);
    await source.query("EXPLAIN " + template("SELECT", own).replace(";", ""));
    if (own[0].kind === "r")
      for (const kind of ["INSERT", "UPDATE", "DELETE"] as const)
        await source.query("EXPLAIN " + template(kind, own).replace(/;$/, ""));
  }
  // Without a key, generated changes must not touch any row.
  const plain = cols.filter((c) => c.table_name === "sem_chave");
  expect(template("DELETE", plain)).toContain("WHERE false");
  for (const name of ["v", "m", "sem_chave"]) {
    const own = cols.filter((c) => c.table_name === name);
    await source.exec(renameStatement(own, name + " novo"));
    await source.exec(
      dropStatement(own.map((c) => ({ ...c, table_name: name + " novo" }))),
    );
  }
  await source.exec("ROLLBACK");
}, 30000);
test("cardinalidade e posição seguem as restrições reais", async () => {
  await source.exec("BEGIN;" + seeds["Loja virtual"]);
  let data = await read(source);
  expect([...associative(data.cols, data.relations).keys()]).toEqual([
    '"public"."itens_pedido"',
  ]);
  const depth = levels([...new Set(data.cols.map(qualified))], data.relations);
  expect(depth.get('"public"."clientes"')).toBe(0);
  expect(depth.get('"public"."itens_pedido"')).toBe(2);
  const places = Object.values(layout(data.cols, data.relations));
  expect(new Set(places.map((p) => p.x + "," + p.y)).size).toBe(8);
  await source.exec("ROLLBACK");
  // The composite key is a UNIQUE constraint in this model.
  await source.exec("BEGIN;" + seeds.Escola);
  data = await read(source);
  expect([...associative(data.cols, data.relations).keys()]).toEqual([
    '"public"."matriculas"',
  ]);
  await source.exec("ROLLBACK");
});
test("índices, triggers e funções indicam sua origem", async () => {
  await source.exec(`BEGIN;CREATE TABLE a(id int PRIMARY KEY,n int);CREATE INDEX an ON a(n);
CREATE FUNCTION f() RETURNS trigger LANGUAGE plpgsql AS $$ BEGIN RETURN NEW; END $$;
CREATE FUNCTION soma(x int, y int DEFAULT 1) RETURNS int LANGUAGE sql AS $$ SELECT x+y $$;
CREATE TRIGGER g BEFORE INSERT ON a FOR EACH ROW EXECUTE FUNCTION f();`);
  const { objects } = await read(source);
  expect(objects.find((o) => o.name === "an")).toMatchObject({
    parent: "a",
    implicit: false,
  });
  expect(objects.find((o) => o.name === "a_pkey")?.implicit).toBe(true);
  expect(objects.find((o) => o.name === "g")?.parent).toBe("a");
  const functions = (await source.query<DbFunction>(functionsSQL)).rows,
    names = new Set(functions.map((f) => f.name));
  for (const name of ["sum", "upper", "date_trunc", "row_number", "soma"])
    expect(names, name).toContain(name);
  expect(names).not.toContain("int4in");
  expect(functions.find((f) => f.name === "soma")).toMatchObject({
    args: "x integer, y integer DEFAULT 1",
    result: "integer",
  });
  await source.exec("ROLLBACK");
});
test("nomes parecidos partem da mensagem real do mecanismo", async () => {
  await source.exec("BEGIN;" + seeds["Loja virtual"]);
  const { cols } = await read(source);
  const names = {
    tables: cols.map((c) => c.table_name),
    columns: cols.map((c) => c.column_name),
  };
  await source.exec("SAVEPOINT s");
  for (const [sql, expected] of [
    ["SELECT * FROM clientess", "clientes"],
    ["SELECT c.nomee FROM clientes c", "nome"],
    ["SELECT totall FROM pedidos", "total"],
  ]) {
    const e = await source.query(sql).catch((x) => x);
    await source.exec("ROLLBACK TO s");
    expect(similarNames(e.code, e.message, names)[0], sql).toBe(expected);
  }
  await source.exec("ROLLBACK");
});
