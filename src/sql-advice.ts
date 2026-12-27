export type Advice = { title: string; text: string };
type Node = Record<string, any>;
const catalog: Record<string, Advice> = {
  star: {
    title: "SELECT *",
    text: "Liste só as colunas necessárias. A consulta fica mais clara e não muda quando a tabela ganha colunas.",
  },
  update: {
    title: "UPDATE sem WHERE",
    text: "Este comando altera todas as linhas da tabela. Rode antes um SELECT com o mesmo filtro.",
  },
  delete: {
    title: "DELETE sem WHERE",
    text: "Este comando remove todas as linhas da tabela. Uma transação permite conferir antes de confirmar.",
  },
  limit: {
    title: "LIMIT sem ORDER BY",
    text: "Sem ordenação, o banco pode devolver linhas diferentes a cada execução.",
  },
  null: {
    title: "Comparação com NULL",
    text: "Comparar com = NULL ou <> NULL nunca é verdadeiro. Use IS NULL ou IS NOT NULL.",
  },
  notIn: {
    title: "NOT IN com subconsulta",
    text: "Se a subconsulta devolver NULL, o resultado fica vazio. NOT EXISTS evita o problema.",
  },
  cross: {
    title: "Tabelas sem condição",
    text: "Há mais de uma tabela no FROM e nenhum WHERE. Cada linha será combinada com todas as outras.",
  },
  like: {
    title: "Padrão iniciado por %",
    text: "Um LIKE que começa por % não aproveita um índice comum e lê a tabela inteira.",
  },
  insert: {
    title: "INSERT sem lista de colunas",
    text: "Informe as colunas. Assim o comando continua correto se a tabela mudar.",
  },
};
const nullConst = (n?: Node) => !!n?.A_Const?.isnull;
/** Rules applied to the parsed statement. Nothing is executed. */
export function advise(root: unknown): Advice[] {
  const found = new Set<string>();
  // EXISTS (SELECT * …) ignores the selected columns.
  function visit(value: unknown, inExists = false) {
    if (!value || typeof value !== "object") return;
    if (Array.isArray(value)) {
      value.forEach((v) => visit(v));
      return;
    }
    const node = value as Node,
      select = node.SelectStmt as Node | undefined;
    if (select) {
      if (
        !inExists &&
        select.fromClause &&
        select.targetList?.some((t: Node) =>
          t.ResTarget?.val?.ColumnRef?.fields?.some((f: Node) => f.A_Star),
        )
      )
        found.add("star");
      if (
        select.limitCount &&
        !nullConst(select.limitCount) &&
        !select.sortClause &&
        select.fromClause
      )
        found.add("limit");
      if (
        select.fromClause?.filter((f: Node) => f.RangeVar).length > 1 &&
        !select.whereClause
      )
        found.add("cross");
    }
    if (node.UpdateStmt && !node.UpdateStmt.whereClause) found.add("update");
    if (node.DeleteStmt && !node.DeleteStmt.whereClause) found.add("delete");
    if (
      node.InsertStmt &&
      !node.InsertStmt.cols &&
      node.InsertStmt.selectStmt?.SelectStmt
    )
      found.add("insert");
    const expression = node.A_Expr as Node | undefined;
    if (expression) {
      const operator = expression.name?.[0]?.String?.sval;
      if (
        expression.kind === "AEXPR_OP" &&
        ["=", "<>"].includes(operator) &&
        (nullConst(expression.lexpr) || nullConst(expression.rexpr))
      )
        found.add("null");
      if (
        ["AEXPR_LIKE", "AEXPR_ILIKE"].includes(expression.kind) &&
        expression.rexpr?.A_Const?.sval?.sval?.startsWith("%")
      )
        found.add("like");
    }
    if (
      node.BoolExpr?.boolop === "NOT_EXPR" &&
      node.BoolExpr.args?.[0]?.SubLink?.subLinkType === "ANY_SUBLINK"
    )
      found.add("notIn");
    if (node.SubLink?.subLinkType === "EXISTS_SUBLINK") {
      visit(node.SubLink.subselect, true);
      return;
    }
    Object.values(node).forEach((v) => visit(v));
  }
  visit(root);
  return [...found].map((k) => catalog[k]);
}
