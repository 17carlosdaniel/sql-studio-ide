# Estudo de SQL no SQL Studio IDE

## Aula e prática

Use **Estudo** para ler as 43 aulas em português e testar os exemplos. O botão **Testar exemplo** usa uma cópia descartável da loja virtual. **Abrir na IDE** coloca o SQL no seu projeto atual.

Em **Ajuda → Exercícios**, escolha o nível e pesquise pelo assunto. Há 50 exercícios entre filtros, ordenação, agrupamentos, JOINs, subconsultas, CTEs, funções de janela, JSON, escrita de dados, funções e transações.

## Ciclo recomendado

1. Leia o enunciado e confira o nome e a ordem das colunas solicitadas.
2. Use os botões em **Tabelas e dados iniciais** para explorar o banco com **Executar tentativa**.
3. Escreva uma solução e use **Verificar solução**.
4. O feedback aponta quantidade de linhas, nomes de colunas, tipos ou valores que diferem do resultado esperado.
5. Peça dicas graduais. Use **Ver solução comentada** para acompanhar o SQL e seus passos.
6. Experimente outra solução. A correção compara resultados reais e aceita caminhos diferentes.
7. Avance para o próximo exercício e acompanhe sua taxa de acerto.

A verificação usa um banco de referência independente do banco da sua tentativa. Exercícios de INSERT, UPDATE, DELETE, CREATE FUNCTION e CREATE TABLE conferem também o estado final solicitado. A ordenação é conferida quando exigida. Duplicatas, NULL e texto vazio têm significados distintos.

Cada execução começa com os dados iniciais. O banco de prática possui também uma cidade nula e um pedido sem pagamento para explorar ausência de valores e relacionamentos. Nenhuma tentativa altera seus projetos pessoais.

## Editar dados como planilha

Clique no nome da tabela no explorador para abrir a grade. Edite as células e use **Salvar alterações** ou **Ctrl+S**. As células alteradas ficam destacadas até salvar. **Nova linha** insere um registro; os ícones de cada linha permitem duplicar ou marcar para exclusão. A exclusão exige confirmação ao salvar.

É possível colar um bloco copiado do Excel com colunas separadas por Tab, até 500 linhas por colagem. Enter avança na mesma coluna, Tab muda de coluna e Esc desfaz a célula. A barra acima da grade mostra o endereço da célula e seu valor. **NULL** grava ausência de valor; texto vazio é diferente. Em linhas novas, **Padrão** deixa o banco preencher o campo conforme sua definição.

O lote é salvo numa transação: se qualquer valor violar um tipo ou uma restrição, nenhuma alteração do lote é aplicada e o rascunho continua disponível para correção. Se o registro tiver mudado desde a leitura, a gravação é recusada para preservar a alteração anterior. Descarte e atualize a grade antes de tentar novamente.

Tabelas sem chave primária e views permitem leitura. Campos gerados e identidade ALWAYS são preenchidos pelo banco. A grade carrega 100 registros por página, e você pode escolher de 25 a 500. Pesquisa e ordenação consultam o banco, e **Exportar CSV** exporta a tabela inteira. Marque várias linhas para copiar, duplicar ou excluir de uma vez. **Editor SQL** retorna ao script, a aba **Estrutura** mostra colunas e restrições, e **Formulário** abre a edição por registro. Ao sair de um rascunho, confirme se deseja descartá-lo.

## Treinar desempenho

Crie um banco com o modelo **Vendas em escala**. Ele inclui 10 mil clientes, 2 mil produtos, 100 mil pedidos, 200 mil itens e pagamentos com chaves estrangeiras.

A criação desse banco leva mais tempo e ocupa mais armazenamento. A tela mostra o estado de inicialização até concluir. Projetos já existentes preservam seus dados.

Experimente executar:

```sql
SELECT cliente_id, COUNT(*) AS quantidade, SUM(total) AS total
FROM pedidos
GROUP BY cliente_id
ORDER BY total DESC, cliente_id
LIMIT 20;
```

Compare os planos antes e depois de criar um índice em pedidos(cliente_id). Use **Consulta → Analisar desempenho**. EXPLAIN estima o plano. EXPLAIN ANALYZE executa a consulta e mostra tempos reais quando disponíveis.

## Explorar muitos resultados

A visualização **Grade contínua** mantém apenas uma faixa de linhas no documento e permite rolar pelo resultado. **Grade** mantém paginação. O limite visual inicial é configurável. **Ver tudo** amplia a apresentação sem alterar o SQL.

A ordenação de bigint e numeric compara valores sem perder precisão por conversão para Number. NULL é exibido de forma distinta de texto vazio. O resultado completo continua sendo carregado na memória, então use filtros e limites SQL em consultas muito grandes.

## Consultas longas

Na IDE, **Interromper e recuperar** encerra o worker e restaura o banco a partir de um ponto seguro anterior à execução. Se houver uma transação aberta, o ponto seguro é anterior ao BEGIN. O diálogo pede confirmação porque as alterações dessa execução e da transação aberta serão descartadas.

Os scripts continuam no workspace. A recuperação cria outro diretório físico e mantém o anterior internamente, reduzindo o risco de sobrescrever dados durante a interrupção. As cópias físicas são removidas ao excluir o projeto.

Em exercícios, **Interromper tentativa** descarta apenas os bancos isolados usados pela tentativa e não conta como erro de correção.

## Autocompletar

O editor combina o catálogo real com a árvore sintática PostgreSQL para reconhecer aliases, projeções de subconsultas, CTEs, nomes citados e referências correlacionadas. As sugestões são atualizadas após alterações no catálogo.

Em SQL incompleto que ainda não pode ser analisado, o editor pode recorrer às sugestões do catálogo. O preenchimento auxilia a escrita e a execução real continua sendo responsável por validar o comando.
