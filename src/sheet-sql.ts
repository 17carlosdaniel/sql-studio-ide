import { quote, qualified, type Column } from "./database/catalog";
import type { PGlite } from "@electric-sql/pglite";
export type SheetValue = string | null | undefined;
export type SheetRow = SheetValue[];
export type Statement = { sql: string; params: (string | null)[] };
export async function applySheetChanges(
  db: Pick<PGlite, "transaction">,
  statements: Statement[],
) {
  return db.transaction(async (tx) => {
    for (const statement of statements) {
      const result = await tx.query(statement.sql, statement.params);
      if (result.affectedRows !== 1)
        throw Error(
          "O registro foi alterado ou removido desde a leitura. Nenhuma alteração foi salva. Descarte e atualize a planilha.",
        );
    }
  });
}
export function changesForSheet(
  cols: Column[],
  original: SheetRow[],
  draft: Record<number, SheetRow>,
  removed: number[],
  added: SheetRow[],
): Statement[] {
  if (!cols.length || !cols.some((c) => c.pk) || cols[0].kind !== "r")
    throw Error("A edição exige uma tabela comum com chave primária.");
  const table = qualified(cols[0]),
    statements: Statement[] = [];
  const writable = (c: Column) => !c.generated && c.identity_mode !== "a";
  function existing(index: number, action: "UPDATE" | "DELETE") {
    const before = original[index];
    if (!before) throw Error("Linha original ausente.");
    const params: (string | null)[] = [],
      bind = (value: SheetValue, type = "text") => {
        params.push(value ?? null);
        return "$" + params.length + "::text::" + type;
      };
    const changed = cols.flatMap((c, i) =>
      writable(c) && draft[index]?.[i] !== before[i] ? [i] : [],
    );
    if (action === "UPDATE" && !changed.length) return;
    const start =
      action === "DELETE"
        ? "DELETE FROM " + table
        : "UPDATE " +
          table +
          " SET " +
          changed
            .map(
              (i) =>
                quote(cols[i].column_name) +
                " = " +
                bind(draft[index][i], cols[i].data_type),
            )
            .join(", ");
    const where = cols
      .map(
        (c, i) =>
          quote(c.column_name) +
          "::text IS NOT DISTINCT FROM " +
          bind(before[i]),
      )
      .join(" AND ");
    statements.push({ sql: start + " WHERE " + where, params });
  }
  for (const i of removed) existing(i, "DELETE");
  for (const key of Object.keys(draft)) {
    const i = Number(key);
    if (!removed.includes(i)) existing(i, "UPDATE");
  }
  for (const row of added) {
    const fields = cols.flatMap((c, i) =>
      writable(c) && row[i] !== undefined ? [i] : [],
    );
    const params: (string | null)[] = [];
    statements.push({
      sql:
        "INSERT INTO " +
        table +
        (fields.length
          ? " (" +
            fields.map((i) => quote(cols[i].column_name)).join(", ") +
            ") VALUES (" +
            fields
              .map((i) => {
                params.push(row[i] ?? null);
                return "$" + params.length + "::text::" + cols[i].data_type;
              })
              .join(", ") +
            ")"
          : " DEFAULT VALUES"),
      params,
    });
  }
  return statements;
}
export function excelColumn(index: number) {
  let n = index + 1,
    result = "";
  while (n) {
    n--;
    result = String.fromCharCode(65 + (n % 26)) + result;
    n = Math.floor(n / 26);
  }
  return result;
}
