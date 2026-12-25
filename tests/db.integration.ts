import { test, expect } from "vitest";
import { PGlite } from "@electric-sql/pglite";
import { seeds, demo } from "../src/database/seeds";
import { catalogSQL, relationSQL } from "../src/database/catalog";
test("execução PostgreSQL, catálogo e restauração", async () => {
  const db = await PGlite.create();
  await db.exec(seeds["Loja virtual"]);
  expect((await db.query(demo)).rows.length).toBe(5);
  expect((await db.query(relationSQL)).rows.length).toBe(7);
  await db.exec(
    "CREATE TABLE teste(i int primary key, valor text); INSERT INTO teste VALUES (1,'a;b');",
  );
  expect((await db.query(catalogSQL)).rows).toContainEqual(
    expect.objectContaining({ table_name: "teste" }),
  );
  await expect(
    db.query("insert into teste values(1,null)"),
  ).rejects.toHaveProperty("code", "23505");
  await db.exec(
    "begin; update teste set valor=null; delete from teste; rollback;",
  );
  expect((await db.query("select valor from teste")).rows).toEqual([
    { valor: "a;b" },
  ]);
  const result = await db.exec(
    "CREATE FUNCTION nota() RETURNS text LANGUAGE sql AS $$SELECT 'x;y'::text;$$; -- ;\nSELECT nota() as x, NULL as x;",
    { rowMode: "array" },
  );
  expect(result[1].rows).toEqual([["x;y", null]]);
  expect(result[1].fields.map((f) => f.name)).toEqual(["x", "x"]);
  expect((await db.query("select * from teste where false")).rows).toEqual([]);
  const blob = await db.dumpDataDir("gzip");
  await db.close();
  const copy = await PGlite.create({ loadDataDir: blob });
  expect((await copy.query("select valor from teste")).rows).toEqual([
    { valor: "a;b" },
  ]);
  await copy.close();
});
