import { test, expect } from "vitest";
import { PGlite } from "@electric-sql/pglite";
import { catalogSQL, type Column } from "../src/database/catalog";
import {
  changesForSheet,
  applySheetChanges,
  excelColumn,
  type SheetRow,
} from "../src/sheet-sql";

test("planilha grava tipos, NULL, padrões e geradas; reverte lote inválido e detecta conflito", async () => {
  const db = await PGlite.create();
  try {
    await db.exec(
      `CREATE TABLE alunos(id integer GENERATED ALWAYS AS IDENTITY PRIMARY KEY,nome varchar(100) NOT NULL,idade integer DEFAULT 18,ativo boolean DEFAULT true,dobro integer GENERATED ALWAYS AS (idade*2) STORED); INSERT INTO alunos(nome,idade) VALUES ('Ana',20),('Bia',22)`,
    );
    const cols = (await db.query<Column>(catalogSQL)).rows;
    const read = async () =>
      (
        await db.query(
          "SELECT id::text,nome::text,idade::text,ativo::text,dobro::text FROM alunos ORDER BY id",
          [],
          { rowMode: "array" },
        )
      ).rows as unknown as SheetRow[];
    let rows = await read();
    const sql = changesForSheet(
      cols,
      rows,
      { 0: ["999", "D'Água", null, "false", "111"] },
      [],
      [[undefined, "Carlos", undefined, undefined, undefined]],
    );
    expect(sql[0].sql).not.toContain("D'Água");
    await applySheetChanges(db, sql);
    expect(await read()).toEqual([
      ["1", "D'Água", null, "false", null],
      ["2", "Bia", "22", "true", "44"],
      ["3", "Carlos", "18", "true", "36"],
    ]);
    rows = await read();
    await expect(
      applySheetChanges(
        db,
        changesForSheet(
          cols,
          rows,
          { 0: [...rows[0].slice(0, 1), "Não salvar", null, "false", null] },
          [1],
          [[undefined, "Inválido", "abc", undefined, undefined]],
        ),
      ),
    ).rejects.toHaveProperty("code", "22P02");
    expect(await read()).toEqual(rows);
    await db.exec("UPDATE alunos SET nome='Outra janela' WHERE id=1");
    await expect(
      applySheetChanges(
        db,
        changesForSheet(
          cols,
          rows,
          {
            0: ["1", "Perdido", null, "false", null],
            1: ["2", "Também perdido", "22", "true", "44"],
          },
          [],
          [],
        ),
      ),
    ).rejects.toThrow("Nenhuma alteração");
    expect((await read()).map((r) => r[1])).toEqual([
      "Outra janela",
      "Bia",
      "Carlos",
    ]);
    await applySheetChanges(
      db,
      changesForSheet(cols, await read(), {}, [1], []),
    );
    expect((await read()).map((r) => r[0])).toEqual(["1", "3"]);
  } finally {
    await db.close();
  }
});
test("letras das colunas e tabelas sem PK", () => {
  expect([0, 25, 26, 51, 52, 701, 702].map(excelColumn)).toEqual([
    "A",
    "Z",
    "AA",
    "AZ",
    "BA",
    "ZZ",
    "AAA",
  ]);
  expect(() => changesForSheet([], [], {}, [], [])).toThrow("chave primária");
});
