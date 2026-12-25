export const hint: Record<string, string> = {
  "42P01": "Confira o schema e o nome da tabela no explorador.",
  "42703": "Confira o nome da coluna e o alias da tabela.",
  "42601": "Revise a sintaxe perto da posição indicada.",
  "23505": "O valor já existe em uma chave única.",
  "23503": "Confira a linha referenciada pela chave estrangeira.",
  "23502": "Informe um valor para a coluna obrigatória.",
  "22P02": "O valor não pode ser convertido para o tipo solicitado.",
  "25P02": "Use ROLLBACK para sair da transação com erro.",
};
export function risky(root: unknown): boolean {
  if (!root || typeof root !== "object") return false;
  const o = root as Record<string, unknown>;
  if (
    "AlterTableCmd" in o &&
    (o.AlterTableCmd as { subtype: string }).subtype === "AT_DropColumn"
  )
    return true;
  if ("DropStmt" in o || "TruncateStmt" in o) return true;
  for (const key of ["DeleteStmt", "UpdateStmt"])
    if (
      o[key] &&
      typeof o[key] === "object" &&
      !("whereClause" in (o[key] as object))
    )
      return true;
  return Object.values(o).some(risky);
}
