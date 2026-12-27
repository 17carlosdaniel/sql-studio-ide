import { test, expect } from "vitest";
import { PGlite } from "@electric-sql/pglite";
import { seeds } from "../src/database/seeds";
import { catalogSQL } from "../src/database/catalog";
test("base grande possui 100 mil pedidos e 200 mil itens consistentes", async () => {
  const db = await PGlite.create();
  try {
    await db.exec(seeds["Vendas em escala"]);
    expect(
      (await db.query<{ n: number }>("SELECT count(*)::int AS n FROM pedidos"))
        .rows[0].n,
    ).toBe(100000);
    expect(
      (
        await db.query<{ n: number }>(
          "SELECT count(*)::int AS n FROM itens_pedido",
        )
      ).rows[0].n,
    ).toBe(200000);
    expect(
      new Set(
        (await db.query<{ table_name: string }>(catalogSQL)).rows.map(
          (c) => c.table_name,
        ),
      ).size,
    ).toBe(8);
    expect(
      (await db.query("SELECT id FROM pedidos WHERE total<=0")).rows,
    ).toEqual([]);
  } finally {
    await db.close();
  }
}, 90000);
