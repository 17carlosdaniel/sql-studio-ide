export type Diagnosis = {
  kind: string;
  text: string;
  causes: string[];
  fixes: string[];
  doc: string;
};
const known: Record<string, Diagnosis> = {
  "42P01": {
    kind: "Tabela inexistente",
    text: "O comando acessa uma tabela ou view que não existe nos schemas pesquisados.",
    causes: [
      "O nome foi digitado de outra forma.",
      "A tabela está em outro schema.",
      "A tabela ainda não foi criada ou foi criada em outro banco.",
    ],
    fixes: [
      "Confira o schema e o nome da tabela no explorador.",
      "Escreva o nome completo: schema.tabela.",
      'Se o nome tem maiúsculas, use aspas duplas: "Clientes".',
    ],
    doc: "ddl-schemas",
  },
  "42703": {
    kind: "Coluna inexistente",
    text: "Nenhuma tabela da consulta possui a coluna indicada.",
    causes: [
      "O nome da coluna está incorreto.",
      "O alias aponta para outra tabela.",
      "Um texto foi escrito com aspas duplas, que servem para nomes.",
    ],
    fixes: [
      "Confira o nome da coluna e o alias da tabela.",
      "Use aspas simples para valores de texto: 'Recife'.",
      "Um alias criado no SELECT não pode ser usado no WHERE.",
    ],
    doc: "sql-expressions",
  },
  "42601": {
    kind: "Erro de sintaxe",
    text: "O PostgreSQL não conseguiu interpretar o comando.",
    causes: [
      "Vírgula sobrando ou faltando.",
      "Parêntese ou aspas sem fechamento.",
      "Cláusulas fora de ordem.",
      "Comando de outro dialeto, como TOP ou AUTO_INCREMENT.",
    ],
    fixes: [
      "Revise a sintaxe perto da posição indicada, incluindo a palavra anterior.",
      "Siga a ordem SELECT, FROM, WHERE, GROUP BY, HAVING, ORDER BY, LIMIT.",
    ],
    doc: "sql-syntax",
  },
  "42702": {
    kind: "Coluna ambígua",
    text: "Mais de uma tabela da consulta possui uma coluna com esse nome.",
    causes: ["O JOIN reúne tabelas com colunas de mesmo nome."],
    fixes: ["Escreva o alias antes da coluna, como p.id ou c.id."],
    doc: "sql-expressions",
  },
  "42803": {
    kind: "Agrupamento inválido",
    text: "Uma coluna aparece no resultado sem estar agrupada nem agregada.",
    causes: ["Falta uma coluna no GROUP BY."],
    fixes: [
      "Inclua a coluna no GROUP BY.",
      "Use uma agregação, como max(coluna).",
      "Filtre agregações com HAVING, e não com WHERE.",
    ],
    doc: "tutorial-agg",
  },
  "42883": {
    kind: "Função ou operador inexistente",
    text: "Não existe função ou operador com esse nome para os tipos informados.",
    causes: [
      "Os tipos dos argumentos não combinam.",
      "A função pertence a outro dialeto, como GETDATE ou IFNULL.",
    ],
    fixes: [
      "Converta o argumento, por exemplo valor::integer.",
      "Confira o nome e os parâmetros da função na referência.",
    ],
    doc: "functions",
  },
  "42804": {
    kind: "Tipos incompatíveis",
    text: "O tipo da expressão difere do tipo esperado.",
    causes: ["Um valor de um tipo foi gravado ou comparado com outro."],
    fixes: ["Converta o valor com CAST(valor AS tipo) ou valor::tipo."],
    doc: "typeconv",
  },
  "42P07": {
    kind: "Objeto já existe",
    text: "Já existe uma tabela, view ou índice com esse nome no schema.",
    causes: ["O script de criação foi executado mais de uma vez."],
    fixes: ["Escolha outro nome ou use CREATE TABLE IF NOT EXISTS."],
    doc: "sql-createtable",
  },
  "2BP01": {
    kind: "Objeto em uso",
    text: "Outros objetos dependem do que você tentou excluir.",
    causes: ["Uma chave estrangeira ou view usa este objeto."],
    fixes: [
      "Exclua antes os objetos dependentes.",
      "CASCADE também remove os dependentes. Leia os detalhes antes de usar.",
    ],
    doc: "ddl-depend",
  },
  "23505": {
    kind: "Violação de chave única",
    text: "O valor já existe em uma chave primária ou única.",
    causes: ["O registro já foi inserido.", "O identificador foi repetido."],
    fixes: [
      "Use outro valor ou atualize o registro existente.",
      "INSERT … ON CONFLICT define o que fazer quando a chave já existe.",
    ],
    doc: "sql-insert",
  },
  "23503": {
    kind: "Violação de chave estrangeira",
    text: "A referência entre as tabelas ficaria sem correspondência.",
    causes: [
      "O registro referenciado não existe.",
      "O registro excluído ainda é usado por outra tabela.",
    ],
    fixes: [
      "Insira primeiro a linha referenciada pela chave estrangeira.",
      "Para excluir, trate antes os registros dependentes.",
    ],
    doc: "ddl-constraints",
  },
  "23502": {
    kind: "Valor obrigatório ausente",
    text: "Uma coluna NOT NULL recebeu NULL.",
    causes: ["A coluna foi omitida no INSERT e não possui valor padrão."],
    fixes: ["Informe um valor para a coluna obrigatória."],
    doc: "ddl-constraints",
  },
  "23514": {
    kind: "Violação de CHECK",
    text: "O valor não atende à regra definida na tabela.",
    causes: ["O valor está fora do intervalo ou da lista permitida."],
    fixes: ["Consulte as restrições na estrutura da tabela."],
    doc: "ddl-constraints",
  },
  "22P02": {
    kind: "Conversão inválida",
    text: "O valor não pode ser convertido para o tipo solicitado.",
    causes: ["Um texto não numérico foi usado como número, por exemplo."],
    fixes: ["Confira o valor e o tipo da coluna."],
    doc: "datatype",
  },
  "22012": {
    kind: "Divisão por zero",
    text: "O divisor da expressão é zero em pelo menos uma linha.",
    causes: ["Há registros com zero na coluna usada como divisor."],
    fixes: ["Use valor / NULLIF(divisor, 0) para obter NULL nesses casos."],
    doc: "functions-conditional",
  },
  "22001": {
    kind: "Texto longo demais",
    text: "O texto ultrapassa o tamanho máximo da coluna.",
    causes: ["A coluna usa VARCHAR(n) ou CHAR(n) com limite menor."],
    fixes: ["Reduza o texto ou aumente o limite com ALTER TABLE."],
    doc: "datatype-character",
  },
  "22003": {
    kind: "Número fora do intervalo",
    text: "O número não cabe no tipo de destino.",
    causes: ["O tipo da coluna é pequeno para o valor."],
    fixes: ["Use um tipo maior, como BIGINT ou NUMERIC com mais dígitos."],
    doc: "datatype-numeric",
  },
  "25P02": {
    kind: "Transação com erro",
    text: "Um comando anterior falhou e a transação não aceita novos comandos.",
    causes: ["Houve um erro depois do BEGIN."],
    fixes: [
      "Use ROLLBACK para sair da transação com erro.",
      "SAVEPOINT permite voltar a um ponto intermediário.",
    ],
    doc: "tutorial-transactions",
  },
  "21000": {
    kind: "Subconsulta com várias linhas",
    text: "A subconsulta devolveu mais de uma linha onde só cabe um valor.",
    causes: ["O operador = foi usado com uma subconsulta de várias linhas."],
    fixes: ["Troque = por IN ou restrinja a subconsulta a uma linha."],
    doc: "functions-subquery",
  },
  "57014": {
    kind: "Execução cancelada",
    text: "A execução foi interrompida ou passou do tempo máximo.",
    causes: ["A consulta processou muitas linhas."],
    fixes: ["Filtre os dados ou aumente o tempo máximo em Preferências."],
    doc: "runtime-config-client",
  },
};
const families: Record<string, string> = {
  "0A": "Recurso não suportado",
  "22": "Valor inválido",
  "23": "Violação de restrição",
  "25": "Estado de transação inválido",
  "40": "Transação desfeita",
  "42": "Erro de sintaxe ou de nome",
  "53": "Recursos insuficientes",
  "54": "Limite do mecanismo excedido",
  P0: "Erro gerado por PL/pgSQL",
  XX: "Erro interno do mecanismo",
};
export const hint: Record<string, string> = Object.fromEntries(
  Object.entries(known).map(([code, item]) => [code, item.fixes[0]]),
);
export function diagnose(code?: string): Diagnosis | undefined {
  if (!code) return;
  if (Object.hasOwn(known, code)) return known[code];
  const kind = families[code.slice(0, 2)];
  return kind
    ? { kind, text: "", causes: [], fixes: [], doc: "errcodes-appendix" }
    : undefined;
}
function distance(a: string, b: string) {
  let row = Array.from({ length: b.length + 1 }, (_, i) => i);
  for (let i = 1; i <= a.length; i++) {
    const next = [i];
    for (let j = 1; j <= b.length; j++)
      next[j] = Math.min(
        next[j - 1] + 1,
        row[j] + 1,
        row[j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1),
      );
    row = next;
  }
  return row[b.length];
}
/** Real catalog names close to the missing one reported by the engine. */
export function similarNames(
  code: string | undefined,
  message: string,
  names: { tables: string[]; columns: string[] },
) {
  if (code !== "42P01" && code !== "42703") return [];
  const missing =
    message.match(/"([^"]+)"/)?.[1] ??
    message.match(/column ([^\s]+) does not exist/)?.[1];
  const wanted = missing?.split(".").pop()?.toLowerCase();
  if (!wanted) return [];
  const limit = Math.max(1, Math.floor(wanted.length / 3));
  return [...new Set(code === "42P01" ? names.tables : names.columns)]
    .map((name) => ({ name, score: distance(wanted, name.toLowerCase()) }))
    .filter((item) => item.score <= limit)
    .sort((a, b) => a.score - b.score)
    .slice(0, 3)
    .map((item) => item.name);
}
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
// Built-in functions that write or run SQL received as text.
const writers =
  /^(nextval|setval|set_config|lo_.*|query_to_xml.*|cursor_to_xml.*|table_to_xml.*|schema_to_xml.*|database_to_xml.*|pg_(?!sleep|typeof|size|get_|total_relation_size|relation_size|table_size|database_size).*)$/;
/** True only when every statement is known not to change the database. */
export function readOnly(
  stmts: unknown[],
  userFunctions: ReadonlySet<string>,
): boolean {
  function safe(node: unknown): boolean {
    if (!node || typeof node !== "object") return true;
    if (Array.isArray(node)) return node.every(safe);
    const o = node as Record<string, any>;
    if (
      ["InsertStmt", "UpdateStmt", "DeleteStmt", "MergeStmt"].some(
        (k) => k in o,
      ) ||
      "intoClause" in o ||
      "lockingClause" in o
    )
      return false;
    if (o.FuncCall) {
      const name = o.FuncCall.funcname?.at(-1)?.String?.sval ?? "";
      if (userFunctions.has(name) || writers.test(name)) return false;
    }
    return Object.values(o).every(safe);
  }
  return (
    stmts.length > 0 &&
    stmts.every((item) => {
      const stmt = (item as { stmt?: object }).stmt ?? {};
      return "SelectStmt" in stmt && safe(stmt);
    })
  );
}
