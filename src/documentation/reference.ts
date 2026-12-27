export type Reference = {
  name: string;
  group: string;
  keywords: string[];
  text: string;
  syntax: string;
  params: string[];
  basic: string;
  advanced: string;
  /** Rows returned by the basic example on the practice database. */
  rows: number;
  result: string;
  mistakes: string;
  compat: string;
  doc: string;
};
type Entry = Omit<Reference, "group" | "keywords"> & { keywords?: string[] };
const same = "Mesma escrita em MySQL, MariaDB, SQLite e SQL Server.";
const groups: Record<string, Entry[]> = {
  Consultas: [
    {
      name: "SELECT",
      text: "Lê linhas de tabelas, views ou expressões e define as colunas do resultado.",
      syntax: "SELECT expressão [AS nome], … FROM tabela;",
      params: [
        "expressão: coluna, cálculo ou função",
        "AS: nome da coluna no resultado",
        "*: todas as colunas da origem",
      ],
      basic: "SELECT nome, cidade FROM clientes;",
      advanced:
        "SELECT upper(nome) AS cliente, coalesce(cidade, 'não informada') AS cidade FROM clientes ORDER BY cliente;",
      rows: 6,
      result: "Uma linha por cliente, com nome e cidade.",
      mistakes:
        "Deixar uma vírgula depois da última coluna causa erro de sintaxe.",
      compat: same,
      doc: "sql-select",
    },
    {
      name: "WHERE",
      text: "Mantém somente as linhas em que a condição é verdadeira.",
      syntax: "SELECT … FROM tabela WHERE condição;",
      params: ["condição: expressão que resulta em verdadeiro ou falso"],
      basic: "SELECT id, total FROM pedidos WHERE total > 100;",
      advanced:
        "SELECT id, total FROM pedidos WHERE total > 100 AND (status = 'Entregue' OR status = 'Enviado');",
      rows: 3,
      result: "Os pedidos com total acima de 100.",
      mistakes:
        "Comparar com = NULL nunca encontra linhas. Use IS NULL. Agregações pertencem ao HAVING.",
      compat: same,
      doc: "queries-table-expressions",
    },
    {
      name: "ORDER BY",
      keywords: ["ORDER"],
      text: "Ordena o resultado por uma ou mais expressões.",
      syntax:
        "SELECT … ORDER BY expressão [ASC | DESC] [NULLS FIRST | NULLS LAST];",
      params: [
        "ASC: crescente, o padrão",
        "DESC: decrescente",
        "NULLS LAST: coloca os valores nulos no fim",
      ],
      basic: "SELECT id, total FROM pedidos ORDER BY total DESC;",
      advanced: "SELECT nome, cidade FROM clientes ORDER BY cidade NULLS FIRST, nome;",
      rows: 6,
      result: "Todos os pedidos, do maior para o menor total.",
      mistakes:
        "Sem ORDER BY o banco pode devolver as linhas em qualquer ordem.",
      compat: "NULLS FIRST e NULLS LAST não existem em MySQL e SQL Server.",
      doc: "queries-order",
    },
    {
      name: "DISTINCT",
      text: "Remove linhas repetidas do resultado.",
      syntax: "SELECT DISTINCT expressão, … FROM tabela;",
      params: [
        "DISTINCT ON (expressão): mantém a primeira linha de cada valor, conforme a ordenação",
      ],
      basic: "SELECT DISTINCT status FROM pedidos;",
      advanced:
        "SELECT DISTINCT ON (cliente_id) cliente_id, id, total FROM pedidos ORDER BY cliente_id, total DESC;",
      rows: 4,
      result: "Cada situação de pedido uma única vez.",
      mistakes: "DISTINCT considera todas as colunas, e não apenas a primeira.",
      compat: "DISTINCT ON existe apenas no PostgreSQL.",
      doc: "queries-select-lists",
    },
    {
      name: "LIMIT e OFFSET",
      keywords: ["LIMIT", "OFFSET"],
      text: "Limita a quantidade de linhas e salta as primeiras.",
      syntax: "SELECT … ORDER BY … LIMIT quantidade OFFSET salto;",
      params: ["quantidade: máximo de linhas", "salto: linhas ignoradas"],
      basic: "SELECT id FROM pedidos ORDER BY id LIMIT 3;",
      advanced: "SELECT id FROM pedidos ORDER BY id LIMIT 2 OFFSET 2;",
      rows: 3,
      result: "Os três primeiros pedidos pelo identificador.",
      mistakes: "Sem ORDER BY as páginas podem repetir ou omitir linhas.",
      compat: "SQL Server usa TOP ou OFFSET … FETCH.",
      doc: "queries-limit",
    },
    {
      name: "INNER JOIN",
      keywords: ["INNER", "JOIN"],
      text: "Combina linhas de duas tabelas que atendem à condição.",
      syntax: "SELECT … FROM a [INNER] JOIN b ON a.chave = b.chave;",
      params: ["ON: condição que relaciona as tabelas"],
      basic:
        "SELECT p.id, c.nome FROM pedidos p JOIN clientes c ON c.id = p.cliente_id;",
      advanced:
        "SELECT p.id, r.nome, i.quantidade * r.preco AS valor FROM pedidos p JOIN itens_pedido i ON i.pedido_id = p.id JOIN produtos r ON r.id = i.produto_id;",
      rows: 6,
      result: "Cada pedido ao lado do nome do cliente.",
      mistakes: "Uma condição incompleta multiplica as linhas do resultado.",
      compat: same,
      doc: "tutorial-join",
    },
    {
      name: "LEFT JOIN",
      keywords: ["LEFT", "RIGHT"],
      text: "Mantém todas as linhas da tabela à esquerda, com NULL onde não há correspondência.",
      syntax: "SELECT … FROM a LEFT JOIN b ON condição;",
      params: ["RIGHT JOIN: preserva as linhas da tabela à direita"],
      basic:
        "SELECT c.nome, p.id FROM clientes c LEFT JOIN pedidos p ON p.cliente_id = c.id;",
      advanced:
        "SELECT c.nome FROM clientes c LEFT JOIN pedidos p ON p.cliente_id = c.id WHERE p.id IS NULL;",
      rows: 7,
      result: "Clientes e pedidos, incluindo quem ainda não comprou.",
      mistakes:
        "Filtrar a tabela da direita no WHERE elimina as linhas sem correspondência. Coloque o filtro no ON.",
      compat: "RIGHT JOIN exige SQLite 3.39 ou posterior.",
      doc: "queries-table-expressions",
    },
    {
      name: "FULL JOIN",
      keywords: ["FULL"],
      text: "Mantém as linhas das duas tabelas, com ou sem correspondência.",
      syntax: "SELECT … FROM a FULL JOIN b ON condição;",
      params: ["ON: condição que relaciona as tabelas"],
      basic:
        "SELECT a.n, b.n AS outro FROM (VALUES (1),(2)) a(n) FULL JOIN (VALUES (2),(3)) b(n) ON a.n = b.n;",
      advanced:
        "SELECT coalesce(a.n, b.n) AS n FROM (VALUES (1),(2)) a(n) FULL JOIN (VALUES (2),(3)) b(n) ON a.n = b.n WHERE a.n IS NULL OR b.n IS NULL;",
      rows: 3,
      result: "Os valores 1, 2 e 3, com NULL no lado sem par.",
      mistakes: "As colunas dos dois lados podem ser NULL. Use COALESCE.",
      compat: "Não existe em MySQL e MariaDB.",
      doc: "queries-table-expressions",
    },
    {
      name: "CROSS JOIN",
      keywords: ["CROSS"],
      text: "Combina cada linha de uma tabela com todas as linhas da outra.",
      syntax: "SELECT … FROM a CROSS JOIN b;",
      params: [],
      basic:
        "SELECT c.nome, f.nome AS fornecedor FROM categorias c CROSS JOIN fornecedores f;",
      advanced:
        "SELECT dia::date, c.nome FROM generate_series('2025-01-01'::date, '2025-01-03', '1 day') dia CROSS JOIN categorias c;",
      rows: 4,
      result: "Duas categorias × dois fornecedores.",
      mistakes: "Com tabelas grandes o resultado cresce muito depressa.",
      compat: same,
      doc: "queries-table-expressions",
    },
    {
      name: "UNION",
      keywords: ["UNION", "INTERSECT", "EXCEPT"],
      text: "Reúne o resultado de consultas com colunas compatíveis.",
      syntax: "SELECT … UNION [ALL] SELECT …;",
      params: [
        "ALL: preserva repetições",
        "INTERSECT: linhas presentes nas duas consultas",
        "EXCEPT: linhas presentes só na primeira",
      ],
      basic: "SELECT nome FROM categorias UNION SELECT nome FROM fornecedores;",
      advanced:
        "SELECT id FROM clientes EXCEPT SELECT cliente_id FROM pedidos;",
      rows: 4,
      result: "Nomes de categorias e fornecedores em uma só lista.",
      mistakes:
        "As consultas precisam da mesma quantidade de colunas, com tipos compatíveis.",
      compat: "INTERSECT e EXCEPT exigem MySQL 8.0.31 ou posterior.",
      doc: "queries-union",
    },
    {
      name: "WITH (CTE)",
      keywords: ["WITH"],
      text: "Dá nome a uma consulta auxiliar usada pela consulta principal.",
      syntax: "WITH nome AS (consulta) SELECT … FROM nome;",
      params: ["nome: válido apenas dentro deste comando"],
      basic:
        "WITH maiores AS (SELECT * FROM pedidos WHERE total > 100) SELECT id FROM maiores;",
      advanced:
        "WITH gastos AS (SELECT cliente_id, sum(total) AS total FROM pedidos GROUP BY cliente_id) SELECT c.nome, g.total FROM gastos g JOIN clientes c ON c.id = g.cliente_id WHERE g.total > (SELECT avg(total) FROM gastos);",
      rows: 3,
      result: "Os pedidos selecionados pela consulta auxiliar.",
      mistakes: "A CTE deixa de existir quando o comando termina.",
      compat: "Exige MySQL 8 ou MariaDB 10.2 em diante.",
      doc: "queries-with",
    },
    {
      name: "WITH RECURSIVE",
      keywords: ["RECURSIVE"],
      text: "Repete uma consulta sobre o próprio resultado, útil para hierarquias e sequências.",
      syntax:
        "WITH RECURSIVE nome AS (inicial UNION ALL recursiva) SELECT … FROM nome;",
      params: [
        "inicial: primeira geração de linhas",
        "recursiva: usa o nome da CTE e precisa de uma condição de parada",
      ],
      basic:
        "WITH RECURSIVE n(i) AS (SELECT 1 UNION ALL SELECT i + 1 FROM n WHERE i < 5) SELECT i FROM n;",
      advanced:
        "WITH RECURSIVE area(id, nome, pai) AS (VALUES (1,'Loja',NULL::int),(2,'Casa',1),(3,'Vasos',2)), caminho AS (SELECT id, nome AS rota FROM area WHERE pai IS NULL UNION ALL SELECT a.id, c.rota || ' > ' || a.nome FROM area a JOIN caminho c ON c.id = a.pai) SELECT rota FROM caminho;",
      rows: 5,
      result: "Os números de 1 a 5.",
      mistakes: "Sem condição de parada a consulta não termina.",
      compat: "SQL Server usa apenas WITH, sem a palavra RECURSIVE.",
      doc: "queries-with",
    },
    {
      name: "EXPLAIN",
      keywords: ["EXPLAIN", "ANALYZE"],
      text: "Mostra o plano escolhido pelo banco para executar um comando.",
      syntax: "EXPLAIN [ANALYZE] comando;",
      params: [
        "ANALYZE: executa o comando de verdade e mede cada etapa",
        "FORMAT JSON: devolve o plano estruturado",
      ],
      basic: "EXPLAIN (COSTS OFF) SELECT * FROM categorias;",
      advanced:
        "EXPLAIN ANALYZE SELECT status, count(*) FROM pedidos GROUP BY status;",
      rows: 1,
      result: "A leitura sequencial da tabela categorias.",
      mistakes:
        "EXPLAIN ANALYZE com INSERT, UPDATE ou DELETE altera os dados.",
      compat: "Cada banco possui um formato de plano próprio.",
      doc: "sql-explain",
    },
  ],
  "Agregação e janelas": [
    {
      name: "GROUP BY",
      keywords: ["GROUP"],
      text: "Reúne linhas com os mesmos valores para calcular agregações.",
      syntax: "SELECT coluna, agregação FROM tabela GROUP BY coluna;",
      params: ["coluna: define os grupos"],
      basic: "SELECT status, count(*) FROM pedidos GROUP BY status;",
      advanced:
        "SELECT c.cidade, count(*) AS pedidos, sum(p.total) AS total FROM pedidos p JOIN clientes c ON c.id = p.cliente_id GROUP BY c.cidade ORDER BY total DESC;",
      rows: 4,
      result: "Uma linha por situação, com a quantidade de pedidos.",
      mistakes:
        "Toda coluna fora de uma agregação precisa estar no GROUP BY.",
      compat: same,
      doc: "tutorial-agg",
    },
    {
      name: "HAVING",
      text: "Filtra grupos depois do cálculo das agregações.",
      syntax: "SELECT … GROUP BY … HAVING condição;",
      params: ["condição: pode usar agregações"],
      basic:
        "SELECT status, count(*) FROM pedidos GROUP BY status HAVING count(*) > 1;",
      advanced:
        "SELECT cliente_id, avg(total) FROM pedidos WHERE status <> 'Novo' GROUP BY cliente_id HAVING avg(total) > 100;",
      rows: 2,
      result: "As situações com mais de um pedido.",
      mistakes: "Condições sobre linhas individuais pertencem ao WHERE.",
      compat: same,
      doc: "tutorial-agg",
    },
    {
      name: "COUNT",
      text: "Conta linhas ou valores não nulos.",
      syntax: "count(*) | count(expressão) | count(DISTINCT expressão)",
      params: [
        "*: conta todas as linhas",
        "expressão: ignora os valores nulos",
      ],
      basic: "SELECT count(*), count(cidade) FROM clientes;",
      advanced:
        "SELECT count(*) FILTER (WHERE status = 'Entregue') AS entregues, count(DISTINCT cliente_id) AS clientes FROM pedidos;",
      rows: 1,
      result: "6 clientes e 5 cidades informadas.",
      mistakes: "count(coluna) e count(*) diferem quando há NULL.",
      compat: "FILTER não existe em MySQL e SQL Server. Use CASE.",
      doc: "functions-aggregate",
    },
    {
      name: "SUM",
      text: "Soma os valores não nulos.",
      syntax: "sum(expressão)",
      params: ["expressão: valor numérico ou intervalo"],
      basic: "SELECT sum(total) FROM pedidos;",
      advanced:
        "SELECT coalesce(sum(total), 0) AS total FROM pedidos WHERE status = 'Cancelado';",
      rows: 1,
      result: "A soma de todos os pedidos: 704.80.",
      mistakes: "Sem linhas o resultado é NULL, e não zero.",
      compat: same,
      doc: "functions-aggregate",
    },
    {
      name: "AVG",
      text: "Calcula a média dos valores não nulos.",
      syntax: "avg(expressão)",
      params: ["expressão: valor numérico ou intervalo"],
      basic: "SELECT round(avg(total), 2) FROM pedidos;",
      advanced:
        "SELECT id, total FROM pedidos WHERE total > (SELECT avg(total) FROM pedidos);",
      rows: 1,
      result: "A média dos pedidos, com duas casas.",
      mistakes: "Valores nulos ficam fora da média.",
      compat: "Em SQL Server a média de inteiros é um inteiro.",
      doc: "functions-aggregate",
    },
    {
      name: "MIN e MAX",
      keywords: ["MIN", "MAX"],
      text: "Devolvem o menor e o maior valor.",
      syntax: "min(expressão), max(expressão)",
      params: ["expressão: qualquer tipo ordenável"],
      basic: "SELECT min(total), max(total) FROM pedidos;",
      advanced:
        "SELECT cliente_id, max(total) - min(total) AS variacao FROM pedidos GROUP BY cliente_id;",
      rows: 1,
      result: "19.50 e 249.50.",
      mistakes:
        "Para obter a linha inteira do maior valor, use ORDER BY com LIMIT 1.",
      compat: same,
      doc: "functions-aggregate",
    },
    {
      name: "OVER (janelas)",
      keywords: ["OVER", "PARTITION", "RANK", "ROW_NUMBER", "DENSE_RANK", "LAG", "LEAD"],
      text: "Calcula sobre um conjunto de linhas sem reuni-las em grupos.",
      syntax:
        "função(…) OVER (PARTITION BY coluna ORDER BY coluna)",
      params: [
        "PARTITION BY: reinicia o cálculo em cada grupo",
        "ORDER BY: ordem usada dentro da janela",
      ],
      basic:
        "SELECT id, rank() OVER (ORDER BY total DESC) AS posicao FROM pedidos;",
      advanced:
        "SELECT id, total, sum(total) OVER (ORDER BY id) AS acumulado, total - lag(total) OVER (ORDER BY id) AS diferenca FROM pedidos;",
      rows: 6,
      result: "Todos os pedidos, com a posição por total.",
      mistakes:
        "Não é possível filtrar a janela no WHERE. Use uma CTE ou subconsulta.",
      compat: "Exige MySQL 8 ou SQLite 3.25 em diante.",
      doc: "tutorial-window",
    },
  ],
  "Condições e valores": [
    {
      name: "CASE",
      keywords: ["CASE", "WHEN", "THEN", "ELSE", "END"],
      text: "Escolhe um valor conforme condições avaliadas em ordem.",
      syntax: "CASE WHEN condição THEN valor … ELSE valor END",
      params: ["ELSE: valor usado quando nenhuma condição é verdadeira"],
      basic:
        "SELECT id, CASE WHEN total >= 100 THEN 'alto' ELSE 'baixo' END AS faixa FROM pedidos;",
      advanced:
        "SELECT sum(CASE WHEN status = 'Entregue' THEN total ELSE 0 END) AS entregue FROM pedidos;",
      rows: 6,
      result: "Cada pedido com sua faixa de valor.",
      mistakes: "Sem ELSE o resultado é NULL quando nada combina.",
      compat: same,
      doc: "functions-conditional",
    },
    {
      name: "COALESCE e NULLIF",
      keywords: ["COALESCE", "NULLIF"],
      text: "COALESCE devolve o primeiro valor não nulo. NULLIF devolve NULL quando dois valores são iguais.",
      syntax: "coalesce(a, b, …)   nullif(a, b)",
      params: ["a, b: valores de tipos compatíveis"],
      basic: "SELECT nome, coalesce(cidade, '-') FROM clientes;",
      advanced:
        "SELECT p.nome, 100 / nullif(e.quantidade, 0) AS razao FROM produtos p JOIN estoque e ON e.produto_id = p.id;",
      rows: 6,
      result: "Os clientes, com - no lugar da cidade ausente.",
      mistakes: "Texto vazio não é NULL e não é substituído.",
      compat: same,
      doc: "functions-conditional",
    },
    {
      name: "NULL",
      keywords: ["NULL", "IS"],
      text: "Representa um valor desconhecido. Diferente de zero e de texto vazio.",
      syntax: "expressão IS [NOT] NULL",
      params: ["IS DISTINCT FROM: compara tratando NULL como valor comum"],
      basic: "SELECT nome FROM clientes WHERE cidade IS NULL;",
      advanced:
        "SELECT nome FROM clientes WHERE cidade IS DISTINCT FROM 'Recife';",
      rows: 1,
      result: "O cliente sem cidade informada.",
      mistakes: "NULL = NULL resulta em NULL, e não em verdadeiro.",
      compat: "MySQL usa <=> para a comparação que considera NULL.",
      doc: "functions-comparison",
    },
    {
      name: "IN",
      text: "Verifica se um valor pertence a uma lista ou subconsulta.",
      syntax: "expressão [NOT] IN (valor, … | subconsulta)",
      params: [],
      basic:
        "SELECT nome FROM clientes WHERE cidade IN ('Recife', 'Natal');",
      advanced:
        "SELECT nome FROM produtos WHERE id IN (SELECT produto_id FROM itens_pedido WHERE quantidade > 1);",
      rows: 3,
      result: "Clientes de Recife ou Natal.",
      mistakes:
        "NOT IN com uma subconsulta que contém NULL não devolve linhas. Prefira NOT EXISTS.",
      compat: same,
      doc: "functions-subquery",
    },
    {
      name: "EXISTS",
      text: "Verifica se uma subconsulta devolve pelo menos uma linha.",
      syntax: "[NOT] EXISTS (subconsulta)",
      params: ["subconsulta: geralmente usa colunas da consulta externa"],
      basic:
        "SELECT nome FROM clientes c WHERE EXISTS (SELECT 1 FROM pedidos p WHERE p.cliente_id = c.id);",
      advanced:
        "SELECT nome FROM clientes c WHERE NOT EXISTS (SELECT 1 FROM pedidos p WHERE p.cliente_id = c.id);",
      rows: 5,
      result: "Clientes que possuem pedidos.",
      mistakes: "Sem relacionar as consultas, o resultado vale para todas as linhas.",
      compat: same,
      doc: "functions-subquery",
    },
    {
      name: "BETWEEN",
      text: "Verifica se um valor está em um intervalo, incluindo os limites.",
      syntax: "expressão BETWEEN início AND fim",
      params: ["início, fim: limites incluídos"],
      basic: "SELECT id FROM pedidos WHERE total BETWEEN 50 AND 120;",
      advanced:
        "SELECT dia::date FROM generate_series('2025-01-01'::date, '2025-01-31', '1 day') dia WHERE dia BETWEEN '2025-01-10' AND '2025-01-12';",
      rows: 3,
      result: "Pedidos entre 50 e 120.",
      mistakes:
        "Com timestamp, o fim representa a meia-noite. Prefira >= início e < dia seguinte.",
      compat: same,
      doc: "functions-comparison",
    },
    {
      name: "LIKE",
      keywords: ["LIKE", "ILIKE"],
      text: "Compara texto com um padrão.",
      syntax: "texto [NOT] LIKE padrão",
      params: [
        "%: qualquer sequência de caracteres",
        "_: exatamente um caractere",
        "ILIKE: ignora maiúsculas e minúsculas",
      ],
      basic: "SELECT nome FROM clientes WHERE nome LIKE 'A%';",
      advanced: "SELECT nome FROM produtos WHERE nome ILIKE '%a_e%';",
      rows: 2,
      result: "Clientes com nome iniciado por A.",
      mistakes: "Um padrão iniciado por % não aproveita um índice comum.",
      compat:
        "ILIKE existe apenas no PostgreSQL. Em MySQL, LIKE costuma ignorar maiúsculas.",
      doc: "functions-matching",
    },
    {
      name: "AND, OR e NOT",
      keywords: ["AND", "OR", "NOT"],
      text: "Combinam condições lógicas.",
      syntax: "condição AND condição OR NOT condição",
      params: ["Precedência: NOT, depois AND, depois OR"],
      basic:
        "SELECT id FROM pedidos WHERE status = 'Enviado' AND total > 100;",
      advanced:
        "SELECT id FROM pedidos WHERE NOT (status = 'Entregue' OR total < 60);",
      rows: 1,
      result: "O pedido enviado acima de 100.",
      mistakes: "Misturar AND e OR sem parênteses muda o sentido do filtro.",
      compat: same,
      doc: "functions-logical",
    },
    {
      name: "CAST",
      text: "Converte um valor para outro tipo.",
      syntax: "CAST(expressão AS tipo)   expressão::tipo",
      params: ["tipo: tipo de destino"],
      basic: "SELECT CAST('42' AS integer) + 1 AS resultado;",
      advanced:
        "SELECT total::integer, to_char(total, 'FM999G990D00') FROM pedidos;",
      rows: 1,
      result: "O número 43.",
      mistakes: "Um texto que não representa o tipo gera o erro 22P02.",
      compat: "A forma :: existe apenas no PostgreSQL.",
      doc: "sql-expressions",
    },
  ],
  "Funções úteis": [
    {
      name: "Funções de texto",
      keywords: ["UPPER", "LOWER", "TRIM", "SUBSTRING", "REPLACE", "LENGTH", "CONCAT"],
      text: "Transformam e medem textos.",
      syntax:
        "upper(t)  lower(t)  trim(t)  length(t)  substring(t, início, tamanho)  replace(t, de, para)",
      params: ["||: une textos", "t: texto de entrada"],
      basic: "SELECT upper('ação') AS maiusculas, length('ação') AS tamanho;",
      advanced:
        "SELECT initcap(lower(nome)) || ' (' || coalesce(cidade, '?') || ')' AS rotulo FROM clientes;",
      rows: 1,
      result: "AÇÃO e 4.",
      mistakes: "Unir um texto a NULL com || resulta em NULL.",
      compat: "SQL Server usa LEN e +. MySQL usa CONCAT.",
      doc: "functions-string",
    },
    {
      name: "Datas",
      keywords: ["CURRENT_DATE", "CURRENT_TIMESTAMP", "NOW", "DATE_TRUNC", "EXTRACT", "AGE", "INTERVAL"],
      text: "Obtêm, recortam e calculam datas e horários.",
      syntax:
        "current_date  now()  date_trunc('month', d)  extract(year FROM d)  d + interval '1 day'",
      params: ["d: data ou timestamp"],
      basic:
        "SELECT extract(year FROM date '2025-03-10') AS ano, date '2025-03-10' + 7 AS uma_semana_depois;",
      advanced:
        "SELECT date_trunc('month', dia)::date AS mes, count(*) FROM generate_series('2025-01-01'::date, '2025-02-28', '1 day') dia GROUP BY mes ORDER BY mes;",
      rows: 1,
      result: "2025 e 2025-03-17.",
      mistakes: "Diferenças de fuso aparecem ao misturar timestamp e timestamptz.",
      compat: "SQL Server usa GETDATE e DATEADD. MySQL usa NOW e DATE_ADD.",
      doc: "functions-datetime",
    },
    {
      name: "JSONB",
      keywords: ["JSONB", "JSON"],
      text: "Armazena e consulta documentos JSON.",
      syntax: "documento -> 'chave'   documento ->> 'chave'   documento @> '{…}'",
      params: [
        "->: devolve JSON",
        "->>: devolve texto",
        "@>: verifica se contém",
      ],
      basic: `SELECT '{"nome":"Ana","idade":30}'::jsonb ->> 'nome' AS nome;`,
      advanced:
        "SELECT jsonb_agg(jsonb_build_object('id', id, 'total', total) ORDER BY id) FROM pedidos;",
      rows: 1,
      result: "O texto Ana.",
      mistakes: "Comparar -> com texto falha. Use ->>.",
      compat: "MySQL usa JSON_EXTRACT. SQL Server usa JSON_VALUE.",
      doc: "functions-json",
    },
    {
      name: "generate_series",
      keywords: ["GENERATE_SERIES"],
      text: "Gera uma sequência de números ou datas em linhas.",
      syntax: "generate_series(início, fim [, passo])",
      params: ["passo: número ou intervalo"],
      basic: "SELECT n FROM generate_series(1, 10) n;",
      advanced:
        "SELECT d::date FROM generate_series('2025-01-01'::date, '2025-01-31', '1 week') d;",
      rows: 10,
      result: "Os números de 1 a 10.",
      mistakes: "Um passo com sinal contrário não devolve linhas.",
      compat: "SQL Server 2022 possui a função. Em MySQL, use uma CTE recursiva.",
      doc: "functions-srf",
    },
  ],
  "Alteração de dados": [
    {
      name: "INSERT",
      keywords: ["INSERT", "INTO", "VALUES", "RETURNING"],
      text: "Adiciona linhas a uma tabela.",
      syntax:
        "INSERT INTO tabela (colunas) VALUES (valores) [RETURNING colunas];",
      params: [
        "RETURNING: devolve as linhas gravadas",
        "ON CONFLICT: trata chaves já existentes",
      ],
      basic:
        "INSERT INTO clientes (id, nome, cidade) VALUES (10, 'Brisa', 'Olinda') RETURNING id;",
      advanced:
        "INSERT INTO categorias (id, nome) VALUES (1, 'Casa e jardim') ON CONFLICT (id) DO UPDATE SET nome = excluded.nome RETURNING *;",
      rows: 1,
      result: "O identificador 10.",
      mistakes: "Omitir a lista de colunas faz o comando depender da ordem da tabela.",
      compat:
        "RETURNING não existe em MySQL. SQL Server usa OUTPUT. MySQL usa ON DUPLICATE KEY UPDATE.",
      doc: "sql-insert",
    },
    {
      name: "UPDATE",
      keywords: ["UPDATE", "SET"],
      text: "Altera valores de linhas existentes.",
      syntax: "UPDATE tabela SET coluna = valor WHERE condição;",
      params: ["FROM: permite usar dados de outra tabela"],
      basic:
        "UPDATE pedidos SET status = 'Entregue' WHERE id = 1004 RETURNING id, status;",
      advanced:
        "UPDATE estoque e SET quantidade = e.quantidade + 5 FROM produtos p WHERE p.id = e.produto_id AND p.categoria_id = 1 RETURNING e.*;",
      rows: 1,
      result: "O pedido 1004 com a nova situação.",
      mistakes: "Sem WHERE todas as linhas são alteradas.",
      compat: "A forma com outra tabela muda entre os bancos.",
      doc: "sql-update",
    },
    {
      name: "DELETE",
      text: "Remove linhas de uma tabela.",
      syntax: "DELETE FROM tabela WHERE condição;",
      params: ["USING: permite filtrar por outra tabela"],
      basic: "DELETE FROM pagamentos WHERE pedido_id = 1005 RETURNING id;",
      advanced:
        "DELETE FROM pagamentos g USING pedidos p WHERE p.id = g.pedido_id AND p.status = 'Enviado' RETURNING g.id;",
      rows: 1,
      result: "O pagamento removido.",
      mistakes: "Sem WHERE todas as linhas são removidas.",
      compat: "USING existe em PostgreSQL e MySQL, com escrita diferente.",
      doc: "sql-delete",
    },
    {
      name: "TRUNCATE",
      text: "Esvazia uma tabela inteira rapidamente.",
      syntax: "TRUNCATE tabela [RESTART IDENTITY] [CASCADE];",
      params: [
        "RESTART IDENTITY: reinicia as sequências",
        "CASCADE: esvazia também as tabelas que referenciam esta",
      ],
      basic: "TRUNCATE pagamentos; SELECT count(*) FROM pagamentos;",
      advanced:
        "TRUNCATE pedidos CASCADE; SELECT count(*) FROM itens_pedido;",
      rows: 1,
      result: "A contagem 0.",
      mistakes: "Falha em tabelas referenciadas por outras sem CASCADE.",
      compat: "Não existe em SQLite. Em MySQL não pode ser desfeito.",
      doc: "sql-truncate",
    },
  ],
  Estrutura: [
    {
      name: "CREATE TABLE",
      keywords: ["CREATE", "TABLE"],
      text: "Cria uma tabela com colunas, tipos e restrições.",
      syntax: "CREATE TABLE nome (coluna tipo [restrição], …);",
      params: [
        "IF NOT EXISTS: não falha quando a tabela já existe",
        "GENERATED ALWAYS AS IDENTITY: numeração automática",
      ],
      basic:
        "CREATE TABLE cupons (codigo text PRIMARY KEY, desconto numeric(5,2) NOT NULL);",
      advanced:
        "CREATE TABLE avaliacoes (id integer GENERATED ALWAYS AS IDENTITY PRIMARY KEY, produto_id integer NOT NULL REFERENCES produtos, nota smallint CHECK (nota BETWEEN 1 AND 5), criada_em timestamptz DEFAULT now());",
      rows: 0,
      result: "A tabela aparece no explorador. O comando não devolve linhas.",
      mistakes: "Nomes com maiúsculas entre aspas precisam sempre das aspas.",
      compat: "MySQL usa AUTO_INCREMENT. SQL Server usa IDENTITY(1,1).",
      doc: "sql-createtable",
    },
    {
      name: "ALTER TABLE",
      keywords: ["ALTER", "RENAME", "ADD"],
      text: "Modifica a estrutura de uma tabela existente.",
      syntax:
        "ALTER TABLE nome ADD COLUMN … | DROP COLUMN … | ALTER COLUMN … | RENAME …;",
      params: [
        "ADD CONSTRAINT: acrescenta uma restrição",
        "ALTER COLUMN … TYPE: muda o tipo",
      ],
      basic: "ALTER TABLE clientes ADD COLUMN email text;",
      advanced:
        "ALTER TABLE clientes ALTER COLUMN cidade SET DEFAULT 'Recife', ADD CONSTRAINT nome_preenchido CHECK (nome <> '');",
      rows: 0,
      result: "A nova coluna com NULL nas linhas existentes.",
      mistakes:
        "Adicionar NOT NULL sem valor padrão falha quando a tabela já tem linhas.",
      compat: "SQLite aceita apenas parte das alterações.",
      doc: "sql-altertable",
    },
    {
      name: "DROP",
      text: "Remove um objeto do banco.",
      syntax: "DROP TABLE | VIEW | INDEX | SCHEMA nome [CASCADE];",
      params: [
        "IF EXISTS: não falha quando o objeto não existe",
        "CASCADE: remove também os objetos dependentes",
      ],
      basic: "DROP TABLE pagamentos;",
      advanced: "DROP TABLE IF EXISTS cupons, pagamentos;",
      rows: 0,
      result: "A tabela deixa o explorador, com todos os seus dados.",
      mistakes: "Fora de uma transação a exclusão não pode ser desfeita.",
      compat: "Em MySQL a exclusão não pode ser desfeita com ROLLBACK.",
      doc: "sql-droptable",
    },
    {
      name: "PRIMARY KEY",
      keywords: ["PRIMARY", "KEY"],
      text: "Identifica cada linha. Combina unicidade e obrigatoriedade.",
      syntax: "coluna tipo PRIMARY KEY | PRIMARY KEY (coluna, …)",
      params: ["Uma tabela possui no máximo uma chave primária"],
      basic: "CREATE TABLE marcas (id integer PRIMARY KEY, nome text);",
      advanced:
        "CREATE TABLE favoritos (cliente_id integer, produto_id integer, PRIMARY KEY (cliente_id, produto_id));",
      rows: 0,
      result: "A tabela passa a aceitar a edição visual de registros.",
      mistakes: "Repetir um valor gera o erro 23505.",
      compat: same,
      doc: "ddl-constraints",
    },
    {
      name: "FOREIGN KEY",
      keywords: ["FOREIGN", "REFERENCES"],
      text: "Garante que o valor exista na tabela referenciada.",
      syntax:
        "coluna tipo REFERENCES tabela (coluna) [ON DELETE CASCADE | SET NULL | RESTRICT]",
      params: ["ON DELETE: define o efeito de excluir a linha referenciada"],
      basic:
        "CREATE TABLE enderecos (id integer PRIMARY KEY, cliente_id integer REFERENCES clientes);",
      advanced:
        "ALTER TABLE pagamentos ADD CONSTRAINT pagamento_do_pedido FOREIGN KEY (pedido_id) REFERENCES pedidos (id) ON DELETE CASCADE;",
      rows: 0,
      result: "Uma nova ligação no diagrama.",
      mistakes:
        "O PostgreSQL não cria índice para a coluna que referencia. Crie-o quando fizer JOINs frequentes.",
      compat: "SQLite exige PRAGMA foreign_keys = ON.",
      doc: "ddl-constraints",
    },
    {
      name: "UNIQUE e CHECK",
      keywords: ["UNIQUE", "CHECK", "CONSTRAINT", "DEFAULT"],
      text: "UNIQUE impede valores repetidos. CHECK exige que uma condição seja respeitada.",
      syntax: "UNIQUE (coluna, …)   CHECK (condição)",
      params: ["CONSTRAINT nome: identifica a regra nas mensagens de erro"],
      basic:
        "ALTER TABLE produtos ADD CONSTRAINT nome_unico UNIQUE (nome);",
      advanced:
        "CREATE TABLE promocoes (inicio date, fim date, CONSTRAINT periodo CHECK (fim > inicio));",
      rows: 0,
      result: "A regra listada na estrutura da tabela.",
      mistakes: "CHECK aceita NULL. Combine com NOT NULL quando necessário.",
      compat: "MySQL aplica CHECK a partir da versão 8.0.16.",
      doc: "ddl-constraints",
    },
    {
      name: "CREATE INDEX",
      keywords: ["INDEX"],
      text: "Cria uma estrutura que acelera buscas e ordenações.",
      syntax: "CREATE [UNIQUE] INDEX nome ON tabela (coluna) [WHERE condição];",
      params: ["WHERE: índice parcial", "USING gin: útil para JSONB"],
      basic: "CREATE INDEX pedidos_cliente ON pedidos (cliente_id);",
      advanced:
        "CREATE INDEX pedidos_abertos ON pedidos (cliente_id, total DESC) WHERE status <> 'Entregue';",
      rows: 0,
      result: "O índice listado na tabela pedidos.",
      mistakes:
        "Cada índice torna as gravações mais lentas. Tabelas pequenas são lidas inteiras mesmo com índice.",
      compat: "MySQL não possui índices parciais.",
      doc: "sql-createindex",
    },
    {
      name: "CREATE VIEW",
      keywords: ["VIEW"],
      text: "Guarda uma consulta com nome, usada como se fosse uma tabela.",
      syntax: "CREATE [OR REPLACE] VIEW nome AS consulta;",
      params: ["OR REPLACE: atualiza a definição"],
      basic:
        "CREATE VIEW entregues AS SELECT * FROM pedidos WHERE status = 'Entregue'; SELECT id FROM entregues;",
      advanced:
        "CREATE VIEW resumo AS SELECT c.nome, count(p.id) AS pedidos FROM clientes c LEFT JOIN pedidos p ON p.cliente_id = c.id GROUP BY c.id; SELECT * FROM resumo;",
      rows: 2,
      result: "Os dois pedidos entregues.",
      mistakes: "A view não guarda dados. A consulta roda a cada leitura.",
      compat: same,
      doc: "sql-createview",
    },
    {
      name: "MATERIALIZED VIEW",
      keywords: ["MATERIALIZED", "REFRESH"],
      text: "Guarda o resultado de uma consulta até a próxima atualização.",
      syntax:
        "CREATE MATERIALIZED VIEW nome AS consulta;  REFRESH MATERIALIZED VIEW nome;",
      params: ["REFRESH: recalcula o conteúdo"],
      basic:
        "CREATE MATERIALIZED VIEW vendas AS SELECT status, sum(total) AS total FROM pedidos GROUP BY status; SELECT * FROM vendas;",
      advanced:
        "CREATE MATERIALIZED VIEW qtd AS SELECT count(*) AS n FROM clientes; INSERT INTO clientes VALUES (77, 'Foz', NULL); REFRESH MATERIALIZED VIEW qtd; SELECT n FROM qtd;",
      rows: 4,
      result: "O total por situação.",
      mistakes: "Os dados ficam desatualizados até o REFRESH.",
      compat: "Não existe em MySQL e SQLite. SQL Server usa indexed views.",
      doc: "sql-creatematerializedview",
    },
    {
      name: "CREATE SCHEMA",
      keywords: ["SCHEMA"],
      text: "Cria um agrupamento de tabelas dentro do banco.",
      syntax: "CREATE SCHEMA nome;",
      params: ["search_path: ordem de busca dos schemas"],
      basic: "CREATE SCHEMA vendas;",
      advanced:
        "CREATE SCHEMA rh; CREATE TABLE rh.pessoas (id integer PRIMARY KEY); SELECT * FROM rh.pessoas;",
      rows: 0,
      result: "O schema recebe tabelas com o prefixo vendas.",
      mistakes: "Sem o prefixo, a busca começa pelo schema public.",
      compat: "Em MySQL, schema e banco são a mesma coisa. SQLite não possui.",
      doc: "ddl-schemas",
    },
    {
      name: "CREATE TYPE",
      keywords: ["TYPE", "ENUM", "DOMAIN"],
      text: "Cria um tipo próprio, como uma lista fechada de valores.",
      syntax: "CREATE TYPE nome AS ENUM ('a', 'b');",
      params: ["CREATE DOMAIN: tipo existente com restrições"],
      basic:
        "CREATE TYPE prioridade AS ENUM ('baixa', 'alta'); SELECT 'alta'::prioridade > 'baixa' AS maior;",
      advanced:
        "CREATE DOMAIN percentual AS numeric CHECK (VALUE BETWEEN 0 AND 100); SELECT 35::percentual;",
      rows: 1,
      result: "Verdadeiro. A ordem segue a declaração.",
      mistakes: "Remover um valor de um ENUM exige recriar o tipo.",
      compat: "MySQL declara ENUM na própria coluna. SQL Server usa CHECK.",
      doc: "sql-createtype",
    },
  ],
  "Transações e programação": [
    {
      name: "BEGIN, COMMIT e ROLLBACK",
      keywords: ["BEGIN", "COMMIT", "ROLLBACK", "TRANSACTION"],
      text: "Agrupam comandos em uma transação, confirmada ou desfeita por inteiro.",
      syntax: "BEGIN; comandos; COMMIT | ROLLBACK;",
      params: ["COMMIT: confirma", "ROLLBACK: desfaz"],
      basic:
        "BEGIN; UPDATE estoque SET quantidade = 0; ROLLBACK; SELECT sum(quantidade) FROM estoque;",
      advanced:
        "BEGIN ISOLATION LEVEL REPEATABLE READ; SELECT count(*) FROM pedidos; COMMIT;",
      rows: 1,
      result: "O estoque continua com 106 unidades.",
      mistakes:
        "Depois de um erro, a transação só aceita ROLLBACK. Abas do mesmo banco compartilham a transação.",
      compat: "SQL Server usa BEGIN TRANSACTION. MySQL usa START TRANSACTION.",
      doc: "tutorial-transactions",
    },
    {
      name: "SAVEPOINT",
      keywords: ["SAVEPOINT", "RELEASE"],
      text: "Marca um ponto da transação ao qual é possível voltar.",
      syntax:
        "SAVEPOINT nome;  ROLLBACK TO SAVEPOINT nome;  RELEASE SAVEPOINT nome;",
      params: ["RELEASE: descarta o ponto e mantém as alterações"],
      basic:
        "BEGIN; SAVEPOINT antes; DELETE FROM pagamentos; ROLLBACK TO SAVEPOINT antes; SELECT count(*) FROM pagamentos; COMMIT; SELECT count(*) FROM pagamentos;",
      advanced:
        "BEGIN; SAVEPOINT a; INSERT INTO categorias VALUES (9, 'Extra'); RELEASE SAVEPOINT a; ROLLBACK;",
      rows: 1,
      result: "Os 5 pagamentos permanecem.",
      mistakes: "Só funciona dentro de uma transação aberta.",
      compat: "SQL Server usa SAVE TRANSACTION.",
      doc: "sql-savepoint",
    },
    {
      name: "CREATE FUNCTION",
      keywords: ["FUNCTION", "RETURNS", "LANGUAGE"],
      text: "Cria uma função que pode ser usada em consultas.",
      syntax:
        "CREATE FUNCTION nome(parâmetros) RETURNS tipo LANGUAGE sql AS $$ … $$;",
      params: [
        "LANGUAGE: sql ou plpgsql",
        "IMMUTABLE: mesmo resultado para os mesmos argumentos",
      ],
      basic:
        "CREATE FUNCTION dobro(n integer) RETURNS integer LANGUAGE sql IMMUTABLE AS $$ SELECT n * 2 $$; SELECT dobro(21);",
      advanced:
        "CREATE FUNCTION pedidos_de(cliente integer) RETURNS SETOF pedidos LANGUAGE sql STABLE AS $$ SELECT * FROM pedidos WHERE cliente_id = cliente $$; SELECT id FROM pedidos_de(1);",
      rows: 1,
      result: "O número 42.",
      mistakes: "O corpo fica entre $$. Pontos e vírgulas internos não encerram o comando.",
      compat: "O corpo muda em cada banco. SQLite não possui CREATE FUNCTION.",
      doc: "sql-createfunction",
    },
    {
      name: "CREATE PROCEDURE",
      keywords: ["PROCEDURE", "CALL"],
      text: "Cria uma rotina executada com CALL.",
      syntax:
        "CREATE PROCEDURE nome(parâmetros) LANGUAGE sql AS $$ … $$;  CALL nome(…);",
      params: ["CALL: executa a procedure"],
      basic:
        "CREATE PROCEDURE repor(p integer) LANGUAGE sql AS $$ UPDATE estoque SET quantidade = quantidade + 10 WHERE produto_id = p $$; CALL repor(3); SELECT quantidade FROM estoque WHERE produto_id = 3;",
      advanced:
        "CREATE PROCEDURE avisar(nome text) LANGUAGE plpgsql AS $$ BEGIN RAISE NOTICE 'Olá, %', nome; END; $$; CALL avisar('Ana');",
      rows: 1,
      result: "O estoque do produto 3 passa a 10.",
      mistakes: "Uma procedure não pode ser usada dentro de um SELECT.",
      compat: "SQL Server usa EXEC. MySQL exige DELIMITER no cliente.",
      doc: "sql-createprocedure",
    },
    {
      name: "CREATE TRIGGER",
      keywords: ["TRIGGER"],
      text: "Executa uma função quando uma tabela é alterada.",
      syntax:
        "CREATE TRIGGER nome BEFORE | AFTER evento ON tabela FOR EACH ROW EXECUTE FUNCTION função();",
      params: [
        "NEW: linha nova",
        "OLD: linha anterior",
        "BEFORE: permite modificar a linha",
      ],
      basic:
        "CREATE FUNCTION limpar() RETURNS trigger LANGUAGE plpgsql AS $$ BEGIN NEW.nome := trim(NEW.nome); RETURN NEW; END; $$; CREATE TRIGGER limpar_nome BEFORE INSERT ON clientes FOR EACH ROW EXECUTE FUNCTION limpar(); INSERT INTO clientes VALUES (50, '  Rio  ', NULL) RETURNING nome;",
      advanced:
        "CREATE TABLE auditoria (tabela text, quando timestamptz DEFAULT now()); CREATE FUNCTION auditar() RETURNS trigger LANGUAGE plpgsql AS $$ BEGIN INSERT INTO auditoria (tabela) VALUES (TG_TABLE_NAME); RETURN NULL; END; $$; CREATE TRIGGER t AFTER UPDATE ON pedidos FOR EACH STATEMENT EXECUTE FUNCTION auditar(); UPDATE pedidos SET status = status; SELECT tabela FROM auditoria;",
      rows: 1,
      result: "O nome Rio, sem os espaços.",
      mistakes: "Uma função BEFORE que devolve NULL cancela a operação.",
      compat: "MySQL e SQLite escrevem o corpo no próprio trigger.",
      doc: "sql-createtrigger",
    },
  ],
};
export const references: Reference[] = Object.entries(groups).flatMap(
  ([group, items]) =>
    items.map((item) => ({
      ...item,
      group,
      keywords: item.keywords ?? [item.name],
    })),
);
const index = new Map<string, Reference>();
for (const item of references)
  for (const word of item.keywords)
    if (!index.has(word)) index.set(word, item);
export function findReference(word: string) {
  return index.get(word.toUpperCase());
}
const plain = (s: string) =>
  s
    .normalize("NFD")
    .replace(/\p{M}/gu, "")
    .toLowerCase();
export function searchReferences(query: string) {
  const text = plain(query.trim());
  if (!text) return references;
  const score = (r: Reference) =>
    r.keywords.some((k) => plain(k).startsWith(text)) ||
    plain(r.name).startsWith(text)
      ? 0
      : plain(r.name + r.text).includes(text)
        ? 1
        : 2;
  return references
    .filter((r) =>
      plain([r.name, r.text, r.syntax, ...r.keywords].join(" ")).includes(text),
    )
    .sort((a, b) => score(a) - score(b));
}
