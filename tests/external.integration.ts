import { afterAll, beforeAll, expect, test } from "vitest";
import { mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { PGlite } from "@electric-sql/pglite";
// @ts-expect-error The service is plain JavaScript.
import { startBridge } from "../server/index.mjs";
import { servePostgres } from "./pg-socket";
import { seeds } from "../src/database/seeds";
import {
  catalogSQL,
  relationSQL,
  qualified,
  type Column,
} from "../src/database/catalog";
import { RemoteDatabase } from "../src/database/remote";
import { associative } from "../src/diagram-model";
import {
  externalDrop,
  externalRename,
  externalTemplate,
} from "../src/explorer/sql-templates";
let root: string,
  service: any,
  engine: PGlite,
  socket: Awaited<ReturnType<typeof servePostgres>>;
async function request(path: string, body: unknown) {
  const response = await fetch("http://127.0.0.1:" + service.port + path, {
    method: "POST",
    headers: {
      Authorization: "Bearer t",
      "Content-Type": "application/json",
    },
    body: JSON.stringify(body),
  });
  const data = await response.json();
  if (!response.ok) throw Object.assign(new Error(data.error), data);
  return data;
}
const open = (id: string, name: string) =>
  new RemoteDatabase({ id, name, engine: name }, request);
beforeAll(async () => {
  root = await mkdtemp(join(tmpdir(), "studio-external-"));
  engine = await PGlite.create();
  await engine.exec(seeds["Loja virtual"]);
  socket = await servePostgres(engine);
  service = await startBridge({
    root,
    port: 0,
    token: "t",
    config: {
      connections: {
        pg: {
          engine: "postgresql",
          options: {
            host: "127.0.0.1",
            port: socket.port,
            user: "postgres",
            database: "postgres",
            ssl: false,
          },
        },
      },
    },
  });
}, 40000);
afterAll(async () => {
  await service?.close();
  await socket?.close();
  await engine?.close();
  await rm(root, { recursive: true, force: true });
});
test("SQLite: catálogo, modelos de SQL, definição e transação", async () => {
  const db = open("sqlite-local", "SQLite");
  await db.run(`CREATE TABLE alunos(id INTEGER PRIMARY KEY, nome TEXT NOT NULL UNIQUE, ficha BLOB, dobro INT GENERATED ALWAYS AS (id*2));
CREATE TABLE cursos(codigo TEXT PRIMARY KEY, preco REAL DEFAULT 10);
CREATE TABLE "matrícula nova"(aluno INT REFERENCES Alunos, curso TEXT REFERENCES cursos(codigo) ON DELETE CASCADE, dia DATE, PRIMARY KEY(aluno,curso));
CREATE INDEX por_dia ON "matrícula nova"(dia);
CREATE VIEW nomes AS SELECT nome FROM alunos;
CREATE TRIGGER g AFTER INSERT ON cursos BEGIN SELECT 1; END;
INSERT INTO alunos(id,nome,ficha) VALUES(9007199254740993,'Ana; Bia',x'00ff');`);
  const catalog = await db.catalog(),
    cols = (name: string) => catalog.columns.filter((c) => c.table_name === name);
  expect(catalog.warning).toBeUndefined();
  expect(cols("alunos").map((c) => [c.column_name, c.pk, c.generated])).toEqual([
    ["id", true, ""],
    ["nome", false, ""],
    ["ficha", false, ""],
    ["dobro", false, "s"],
  ]);
  expect(cols("nomes")[0].kind).toBe("v");
  // The omitted column and the different spelling come from the catalog.
  expect(
    catalog.relations.find((r) => r.destino === "alunos"),
  ).toMatchObject({ dst: ["id"], single: false });
  expect([...associative(catalog.columns, catalog.relations).keys()]).toEqual([
    '"main"."matrícula nova"',
  ]);
  expect(catalog.objects.map((o) => [o.name, o.parent])).toEqual([
    ["por_dia", "matrícula nova"],
    ["g", "cursos"],
  ]);
  expect(catalog.functions.map((f) => f.name)).toContain("substr");
  const stored = await db.run("SELECT id, ficha FROM alunos");
  expect(stored.results[0].rows).toEqual([["9007199254740993", "0x00ff"]]);
  for (const id of new Set(catalog.columns.map(qualified))) {
    const own = catalog.columns.filter((c) => qualified(c) === id);
    await db.run(externalTemplate("SELECT", own, "sqlite"));
    if (own[0].kind === "r")
      for (const kind of ["INSERT", "UPDATE", "DELETE"] as const)
        await db.run("EXPLAIN " + externalTemplate(kind, own, "sqlite"));
  }
  const text = await db.definition(cols("matrícula nova"));
  expect(text).toMatch(/^CREATE TABLE "matrícula nova"/);
  await db.run(externalRename(cols("matrícula nova"), "m 2", "sqlite")!);
  const renamed = (await db.catalog()).columns.filter(
    (c) => c.table_name === "m 2",
  );
  expect(renamed).toHaveLength(3);
  expect((await db.run("BEGIN; DELETE FROM alunos")).transaction).toBe(true);
  expect(await db.state()).toBe(true);
  expect((await db.run("ROLLBACK")).transaction).toBe(false);
  await db.run(externalDrop(renamed, "sqlite"));
  // One broken view must not hide the tables.
  await db.run(
    "CREATE TABLE x(a); CREATE VIEW quebrada AS SELECT a FROM x; DROP TABLE x;",
  );
  const partial = await db.catalog();
  expect(partial.warning).toContain("x");
  expect(partial.columns.some((c) => c.table_name === "alunos")).toBe(true);
  await db.run("DROP VIEW quebrada");
}, 30000);
test("SQLite: interrompe a consulta e reabre a conexão", async () => {
  const db = open("sqlite-local", "SQLite");
  await db.run("CREATE TABLE fica(a); INSERT INTO fica VALUES(1)");
  await db.run("BEGIN; INSERT INTO fica VALUES(2)");
  const started = performance.now(),
    slow = db.run(
      "WITH RECURSIVE n(x) AS (VALUES(1) UNION ALL SELECT x+1 FROM n) SELECT sum(x) FROM n",
    );
  const outcome = expect(slow).rejects.toThrow(/interrompida/);
  await new Promise((r) => setTimeout(r, 400));
  await db.cancel();
  await outcome;
  expect(performance.now() - started).toBeLessThan(10000);
  expect(await db.state()).toBe(false);
  expect((await db.run("SELECT a FROM fica")).results[0].rows).toEqual([["1"]]);
  await expect(open("nada", "SQLite").cancel()).rejects.toThrow(/Perfil/);
}, 30000);
test("PostgreSQL pelo driver pg: catálogo, erros, datas e transação", async () => {
  const db = open("pg", "postgresql"),
    catalog = await db.catalog();
  expect(catalog.columns).toEqual(
    (await engine.query<Column>(catalogSQL)).rows,
  );
  expect(catalog.relations).toEqual((await engine.query(relationSQL)).rows);
  expect(catalog.functions.map((f) => f.name)).toContain("date_trunc");
  const days = await db.run(
    "SELECT date '2026-02-01', timestamp '2026-02-01 03:04:05', 9007199254740993::bigint; SELECT 2",
  );
  expect(days.results[0].rows[0]).toEqual([
    "2026-02-01",
    "2026-02-01 03:04:05",
    "9007199254740993",
  ]);
  expect(days.results).toHaveLength(2);
  const error = await db.run("SELECT * FROM clientess").catch((e) => e);
  expect(error).toMatchObject({ code: "42P01", position: "15" });
  expect((await db.run("BEGIN")).transaction).toBe(true);
  await db.run("SELECT erro").catch(() => undefined);
  // A failed transaction is still open until ROLLBACK.
  expect(await db.state()).toBe(true);
  expect((await db.run("ROLLBACK")).transaction).toBe(false);
  expect(
    await db.definition(
      catalog.columns.filter((c) => c.table_name === "pedidos"),
    ),
  ).toContain('CREATE TABLE "public"."pedidos"');
}, 30000);
