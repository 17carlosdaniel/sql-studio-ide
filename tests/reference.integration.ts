import { afterAll, beforeAll, expect, test } from "vitest";
import { PGlite } from "@electric-sql/pglite";
import { practiceSQL } from "../src/database/seeds";
import {
  findReference,
  references,
  searchReferences,
} from "../src/documentation/reference";
let db: PGlite;
beforeAll(async () => {
  db = await PGlite.create();
  await db.exec(practiceSQL);
}, 40000);
afterAll(() => db.close());
test("cada exemplo da referência executa e devolve a quantidade descrita", async () => {
  const failures: string[] = [];
  for (const item of references)
    for (const kind of ["basic", "advanced"] as const) {
      // Entries that open their own transaction leave the data unchanged.
      const own = item[kind].startsWith("BEGIN");
      try {
        if (!own) await db.exec("BEGIN");
        const results = await db.exec(item[kind], { rowMode: "array" });
        const rows = results.at(-1)!.rows.length;
        if (kind === "basic" && rows !== item.rows)
          failures.push(item.name + ": " + rows + " linhas");
      } catch (e) {
        failures.push(item.name + " (" + kind + "): " + String(e));
      } finally {
        if (!own || db.isInTransaction()) await db.exec("ROLLBACK");
      }
    }
  expect(failures).toEqual([]);
}, 40000);
test("valores citados nos resultados esperados conferem com o banco", async () => {
  const value = async (name: string) =>
    (
      await db.query<unknown[]>(
        references.find((r) => r.name === name)!.basic,
        [],
        { rowMode: "array" }, // Repeated column names must be kept.
      )
    ).rows[0].map(String);
  expect(await value("SUM")).toEqual(["704.80"]);
  expect(await value("COUNT")).toEqual(["6", "5"]);
  expect(await value("MIN e MAX")).toEqual(["19.50", "249.50"]);
  const total = await db.query<{ n: number }>(
    "SELECT sum(quantidade)::int AS n FROM estoque",
  );
  expect(total.rows[0].n).toBe(106);
});
test("busca ignora acentos e localiza pela palavra-chave", () => {
  expect(findReference("having")?.name).toBe("HAVING");
  expect(findReference("references")?.name).toBe("FOREIGN KEY");
  expect(findReference("inexistente")).toBeUndefined();
  expect(searchReferences("transacao").map((r) => r.name)).toContain(
    "BEGIN, COMMIT e ROLLBACK",
  );
  expect(searchReferences("join")[0].keywords).toContain("JOIN");
  expect(new Set(references.map((r) => r.name)).size).toBe(references.length);
});
