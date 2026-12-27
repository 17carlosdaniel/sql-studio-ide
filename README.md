# SQL Studio IDE

IDE local de estudo e desenvolvimento SQL em português. PostgreSQL real executado pelo PGlite em um Web Worker, diretamente no navegador.

![Tela da tabela pedidos, com o explorador à esquerda e a grade editável](docs/tela.jpg)

## Executar

Requisitos: [Node.js](https://nodejs.org/) 22 ou 24.

Baixe o projeto em **Code > Download ZIP** e extraia, ou clone o repositório. Dentro da pasta do projeto:

```powershell
npm ci
npm run build
npm run preview -- --port 4173
```

Acesse http://127.0.0.1:4173/. Para desenvolvimento use `npm run dev`. O [guia de estudo](ESTUDOS.md) explica as aulas, os exercícios e a planilha.

## Funcionalidades

- Editor SQL com Monaco: abas, autocompletar baseado no catálogo, aliases, sugestões JOIN, snippets editáveis e formatação. As funções sugeridas e seus parâmetros vêm do `pg_proc` do banco ativo.
- Sintaxe verificada ao digitar, sem executar o script. Tabelas, colunas e aliases reconhecidos no catálogo recebem cores próprias.
- Diagnóstico de erros com a mensagem original, SQLSTATE, linha e coluna, explicação em português, causas, correções e nomes parecidos existentes no banco.
- Referência SQL em painel lateral: sintaxe, parâmetros, exemplos executáveis em banco isolado, erros comuns e diferenças entre dialetos.
- Explorador de tabelas, colunas, views, índices, sequências, funções, triggers, procedures e tipos. O botão direito em uma tabela gera SQL, renomeia, exporta e exclui.
- Edição visual de registros em tabelas com chave primária usando parâmetros SQL.
- Planilha de dados: células editáveis, colagem TSV, alterações pendentes, ações em várias linhas, busca, ordenação, paginação, estrutura da tabela e CSV.
- Criação e alteração visual de tabelas com prévia de SQL.
- ERD interativo com React Flow: disposição automática por dependência, cardinalidade obtida das restrições (incluindo N:N), exportação PNG e SQL da estrutura completa.
- Query Builder para tabelas, projeções, filtros, JOINs, agrupamentos, ordenação e limites.
- Grade de resultados com ordenação, filtros, paginação, seleção, cópia, visualização de registros e gráfico de barras.
- EXPLAIN e EXPLAIN ANALYZE com árvore de operações, custos, linhas estimadas e reais.
- 43 aulas em português nos três níveis com exemplos executáveis em banco isolado.
- 50 exercícios com dicas graduais, soluções comentadas e correção pelo mecanismo real.
- Sete modelos de banco: Loja virtual, Escola, Empresa, Biblioteca, Hospital, Vazio e Vendas em escala.
- Importação SQL, CSV, TSV e JSON. Exportação de dados e scripts.
- Transações reais, modo seguro opcional, backup e restauração de bancos.
- Projetos independentes com renomeação, duplicação e exportação ZIP.
- Quatro temas, zoom, fonte, atalhos configuráveis e limite de apresentação.
- PWA instalável com recursos offline.
- Histórico com busca, favoritos, coleções e reexecução.

## Serviço opcional

O serviço local (`npm run bridge`) permite conexões a bancos reais (PostgreSQL, MySQL, MariaDB, SQL Server), SQLite local persistente e integração de IA por provedor configurável. Acessível em **Banco > Conexões e IA**.

O SQLite local não exige configuração. Para os outros bancos, copie `server/config.example.json` para `server/config.local.json`, preencha as conexões e inicie o serviço apontando para o arquivo:

```powershell
$env:SQL_STUDIO_CONFIG = "server/config.local.json"
npm run bridge
```

O token exibido no terminal autoriza a sessão. Depois de conectar, **Usar no explorador e no editor** coloca a IDE na conexão escolhida, que também passa a aparecer no seletor de banco:

- Explorador com tabelas, colunas, chaves, índices, rotinas e triggers lidos do servidor, e diagrama de relacionamentos.
- Execução, instrução no cursor, formatação, autocompletar e geração de SQL no dialeto do banco.
- Todo comando que não seja reconhecido como consulta pede confirmação com o nome da conexão. Não há ponto seguro para restaurar.
- Transações com confirmar e desfazer em SQLite, PostgreSQL, MySQL e MariaDB. No SQL Server, escreva a transação inteira no mesmo script.
- Consultas são limitadas a 30 segundos e podem ser interrompidas.

Planilha editável, importação, backup e análise de desempenho continuam exclusivos dos bancos do projeto. Criação e alteração visual de tabelas e verificação de sintaxe ao digitar também funcionam em PostgreSQL externo.

SQLite e o driver de PostgreSQL são cobertos por testes automáticos, este último contra o PGlite. MySQL, MariaDB e SQL Server ainda não foram validados em servidores reais: `node --test tests/external.test.mjs` verifica as conexões do arquivo indicado em `SQL_STUDIO_CONFIG`.

As dependências de banco (`pg`, `mysql2`, `mssql`) são opcionais e só necessárias para o serviço.

## Desktop

A compilação desktop usa Tauri. Os scripts estão em `scripts/desktop-build.ps1`.

## Atalhos padrão

| Atalho | Ação |
|---|---|
| Ctrl/Cmd + Enter | Executar seleção ou instrução no cursor |
| Ctrl/Cmd + Shift + Enter | Executar script inteiro |
| Ctrl/Cmd + S | Exportar script |
| Ctrl/Cmd + Espaço | Autocompletar |
| Ctrl/Cmd + F / H | Buscar / substituir |
| Alt + Shift + F | Formatar SQL |
| F1 ou Ctrl/Cmd + Shift + P | Paleta de comandos |
| Shift + F1 | Consultar a palavra do cursor na referência |

## Arquitetura

React 19 e TypeScript 5.8 compõem a interface. Monaco mantém modelos por aba. O adaptador envia mensagens ao worker, que serializa as operações. Antes de cada execução que pode alterar dados, o app guarda um ponto seguro usado pela interrupção; consultas somente de leitura dispensam essa cópia. PGlite usa exec para scripts e query para consultas parametrizadas. Um parser PostgreSQL local (`libpg-query`) identifica instruções pela posição em bytes. React Flow representa os relacionamentos do catálogo.

Bancos usam IndexedDB. Preferências, scripts, histórico e posições do editor usam IndexedDB com cache imediato em localStorage. Web Locks evita alterações simultâneas do mesmo banco por múltiplas janelas.

## Verificação

```powershell
npm test
npm run test:bridge
npm run lint
npm run build
```

Com Chrome instalado: `npx playwright test` após o build.

## Limites

PGlite oferece uma conexão por instância e um subconjunto das extensões de um servidor PostgreSQL completo. As abas compartilham uma transação. Resultados são materializados em memória. O mecanismo não cancela uma consulta em andamento: a interrupção reinicia o worker e reabre o banco. O SQL da estrutura cobre schemas, tipos, tabelas e índices, sem views, funções e triggers. A edição visual exige tabela com chave primária. Limpar os dados do site remove o ambiente local.

## Privacidade

Todos os dados permanecem no navegador (IndexedDB e localStorage). Nenhum dado é enviado a serviços externos sem ação explícita do usuário. Consulte o [mapa de dados](.lgpd/data-map.md).

## Licença

Distribuído sob a [licença MIT](LICENSE).
