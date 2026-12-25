import { extraChallenges } from "./exercises-extra";
const customers = "SELECT id,nome,cidade FROM clientes ORDER BY id";
import type { Output } from "./database/catalog";
import { bigintJSON } from "./database/catalog";
export type Level = "Iniciante" | "Intermediário" | "Avançado";
export type Challenge = {
  title: string;
  task: string;
  hint: string;
  answer: string;
  verify?: string;
  unordered?: boolean;
  level: Level;
  steps: string[];
  topics: string[];
};
const original = [
  {
    title: "Filtrar pedidos",
    task: "Liste o id dos pedidos com total maior que 100, em ordem crescente de id.",
    hint: "Combine WHERE com ORDER BY.",
    answer: "SELECT id FROM pedidos WHERE total>100 ORDER BY id",
  },
  {
    title: "Somar por cliente",
    task: "Retorne cliente_id e a soma dos pedidos como total, em ordem crescente de cliente_id.",
    hint: "Use SUM e agrupe por cliente_id.",
    answer:
      "SELECT cliente_id, sum(total) AS total FROM pedidos GROUP BY cliente_id ORDER BY cliente_id",
  },
  {
    title: "Classificar vendas",
    task: "Retorne id e a posição como pos de cada pedido no ranking de total decrescente. Ordene pela posição.",
    hint: "RANK() OVER (ORDER BY total DESC) calcula a posição.",
    answer:
      "SELECT id,rank() OVER (ORDER BY total DESC) AS pos FROM pedidos ORDER BY pos",
  },

  {
    title: "Projeção",
    task: "Liste todos os nomes de clientes na coluna nome, em qualquer ordem.",
    answer: "SELECT nome FROM clientes",
    unordered: true,
    hint: "Uma projeção escolhe as colunas do SELECT.",
  },
  {
    title: "Junção",
    task: "Mostre id do pedido e nome do cliente, na ordem dos pedidos.",
    answer:
      "SELECT p.id,c.nome FROM pedidos p JOIN clientes c ON c.id=p.cliente_id ORDER BY p.id",
    hint: "Use cliente_id como referência para clientes.id.",
  },
  {
    title: "Acima da média",
    task: "Liste os ids dos pedidos acima da média geral, em ordem crescente.",
    answer:
      "SELECT id FROM pedidos WHERE total>(SELECT avg(total) FROM pedidos) ORDER BY id",
    hint: "Calcule a média em uma subconsulta.",
  },
  {
    title: "Adicionar cliente",
    task: "Inclua Sol, id 5, da cidade Natal. Preserve os demais clientes.",
    answer: "INSERT INTO clientes VALUES(5,'Sol','Natal')",
    verify: customers,
    hint: "Use INSERT com as três colunas.",
  },
  {
    title: "Atualizar cadastro",
    task: "Mude a cidade do cliente 2 para Manaus. Preserve os demais valores.",
    answer: "UPDATE clientes SET cidade='Manaus' WHERE id=2",
    verify: customers,
    hint: "Restrinja o UPDATE pelo id.",
  },
  {
    title: "Limpar estoque",
    task: "Remova apenas os registros de estoque com quantidade zero.",
    answer: "DELETE FROM estoque WHERE quantidade=0",
    verify: "SELECT * FROM estoque ORDER BY produto_id",
    hint: "Use DELETE com uma condição.",
  },
  {
    title: "Definir uma tabela",
    task: "Crie a tabela pública marcas com apenas id integer como chave primária e nome text obrigatório, nessa ordem.",
    answer: "CREATE TABLE marcas(id integer PRIMARY KEY,nome text NOT NULL)",
    verify:
      "SELECT a.attname,format_type(a.atttypid,a.atttypmod),a.attnotnull,EXISTS(SELECT FROM pg_constraint k WHERE k.conrelid=a.attrelid AND k.contype='p' AND a.attnum=ANY(k.conkey)) AS pk FROM pg_attribute a WHERE a.attrelid='public.marcas'::regclass AND a.attnum>0 AND NOT a.attisdropped ORDER BY a.attnum",
    hint: "Use PRIMARY KEY e NOT NULL.",
  },
  {
    title: "Acumulado",
    task: "Exiba id e o total acumulado como saldo, em ordem de id.",
    answer:
      "SELECT id,sum(total) over(order by id) AS saldo FROM pedidos ORDER BY id",
    hint: "Uma janela ordenada pode somar todas as linhas anteriores.",
  },
];
const steps = [
  [
    "WHERE mantém apenas os pedidos acima do limite.",
    "ORDER BY id torna a ordem determinística.",
  ],
  [
    "GROUP BY reúne pedidos do mesmo cliente.",
    "SUM(total) calcula o total dentro de cada grupo.",
    "O alias total define o nome da saída.",
  ],
  [
    "RANK é uma função de janela e preserva cada pedido.",
    "OVER ordena os valores para calcular posições.",
    "ORDER BY pos organiza a saída depois do cálculo.",
  ],
  [
    "A lista do SELECT escolhe nome.",
    "A ordem não é exigida neste exercício, então as linhas são comparadas como multiconjunto.",
  ],
  [
    "ON liga cliente_id à chave primária de clientes.",
    "Aliases distinguem nomes das tabelas.",
    "ORDER BY p.id fixa a ordem dos pedidos.",
  ],
  [
    "A subconsulta calcula a média de todos os pedidos.",
    "WHERE compara cada total com esse valor escalar.",
  ],
  [
    "INSERT inclui uma linha identificada pelo id.",
    "A verificação consulta todos os clientes para detectar alterações indevidas.",
  ],
  [
    "SET define a nova cidade.",
    "WHERE id=2 restringe a alteração ao cliente correto.",
    "A comparação final verifica os demais valores.",
  ],
  [
    "O filtro seleciona somente quantidade zero.",
    "O estado final deve manter os demais estoques.",
  ],
  [
    "PRIMARY KEY torna o id único e obrigatório.",
    "NOT NULL exige nome.",
    "O teste inspeciona nomes, tipos, ordem das colunas e chave primária no catálogo.",
  ],
  [
    "OVER cria uma janela ordenada por id.",
    "SUM acumula as linhas até o pedido corrente.",
    "O SELECT externo mantém uma linha por pedido.",
  ],
];
export const challenges: Challenge[] = [
  ...original.map((c, i) => ({
    ...c,
    level: ([2, 10].includes(i)
      ? "Avançado"
      : [1, 4, 5].includes(i)
        ? "Intermediário"
        : "Iniciante") as Level,
    steps: steps[i],
    topics: [c.title],
  })),
  ...extraChallenges,
];
function encoded(rows: unknown[][], unordered: boolean) {
  const data = rows.map((row) => JSON.stringify(row, bigintJSON));
  return unordered ? data.sort() : data;
}
export function feedback(a: Output, b: Output, unordered = false): string {
  if (a.fields.length !== b.fields.length)
    return (
      "A consulta retornou " +
      a.fields.length +
      " colunas. São esperadas " +
      b.fields.length +
      "."
    );
  for (let i = 0; i < b.fields.length; i++) {
    if (a.fields[i].name !== b.fields[i].name)
      return (
        "A coluna " +
        (i + 1) +
        " deve se chamar " +
        b.fields[i].name +
        ". Confira o alias e a ordem das colunas."
      );
    if (a.fields[i].dataTypeID !== b.fields[i].dataTypeID)
      return (
        "O tipo da coluna " +
        b.fields[i].name +
        " difere do esperado. Confira casts e funções agregadas."
      );
  }
  if (a.rows.length !== b.rows.length)
    return (
      "A consulta retornou " +
      a.rows.length +
      " linhas. São esperadas " +
      b.rows.length +
      ". Confira filtros, JOINs e duplicatas."
    );
  const actual = encoded(a.rows, unordered),
    expected = encoded(b.rows, unordered);
  const index = actual.findIndex((row, i) => row !== expected[i]);
  if (index >= 0)
    return (
      (unordered
        ? "Há valores ou duplicatas diferentes dos esperados."
        : "A linha " +
          (index + 1) +
          " tem valores diferentes. Confira os valores e a ordenação.") +
      " NULL e texto vazio são comparados separadamente."
    );
  return "";
}
export function matches(a: Output, b: Output, unordered = false) {
  return feedback(a, b, unordered) === "";
}
