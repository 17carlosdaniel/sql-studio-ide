import { test, expect } from "vitest";
import { PGlite } from "@electric-sql/pglite";
import { lessons, types } from "../src/lessons";
import { seeds } from "../src/database/seeds";
import { catalogSQL, relationSQL, objectsSQL } from "../src/database/catalog";
test("todos os modelos, aulas e tipos executam em PostgreSQL", async () => {
  const db = await PGlite.create();
  try {
    for (const [name, sql] of Object.entries(seeds).filter(
      ([name]) => name !== "Vendas em escala",
    )) {
      await db.exec("BEGIN;" + sql);
      const cols = await db.query<{ table_name: string }>(catalogSQL);
      expect(new Set(cols.rows.map((c) => c.table_name)).size, name).toBe(
        (
          {
            Escola: 7,
            Empresa: 5,
            Biblioteca: 6,
            Hospital: 5,
            "Loja virtual": 8,
            Vazio: 0,
          } as Record<string, number>
        )[name],
      );
      await db.query(objectsSQL);
      await db.query(relationSQL);
      await db.exec("ROLLBACK");
    }
    await db.exec(seeds["Loja virtual"]);
    for (const lesson of lessons) {
      try {
        if (lesson.title === "Transações") await db.exec(lesson.example);
        else await db.exec("BEGIN;" + lesson.example + " ROLLBACK;");
      } catch (e) {
        throw Error(lesson.title + ": " + String(e));
      }
    }
    for (const [type, , value] of types)
      await db.query("SELECT '" + value.replaceAll("'", "''") + "'::" + type);
    expect(lessons.length).toBe(43);
  } finally {
    await db.close();
  }
}, 45000);
