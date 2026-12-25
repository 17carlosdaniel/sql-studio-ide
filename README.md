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

- Editor SQL com Monaco: abas, autocompletar baseado no catálogo, aliases, sugestões JOIN, snippets editáveis, formatação e diagnósticos SQLSTATE.
- Explorador de tabelas, colunas, views, índices, sequências, funções, triggers, procedures e tipos.
- Edição visual de registros em tabelas com chave primária usando parâmetros SQL.
- Planilha de dados: células editáveis, colagem TSV, alterações pendentes, ações em várias linhas, busca, ordenação, paginação, estrutura da tabela e CSV.
- Criação e alteração visual de tabelas com prévia de SQL.
- ERD interativo com React Flow: movimentação, zoom, cardinalidade, exportação PNG.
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

O serviço local (`npm run bridge`) permite conexões a bancos reais (PostgreSQL, MySQL, MariaDB, SQL Server), SQLite local persistente e integração de IA por provedor configurável. Acessível em **Banco > Conexões e IA**. Requer configuração em `server/config.local.json` (veja `server/config.example.json`).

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

## Arquitetura

React 19 e TypeScript 5.8 compõem a interface. Monaco mantém modelos por aba. O adaptador envia mensagens ao worker, que serializa as operações. PGlite usa exec para scripts e query para consultas parametrizadas. Um parser PostgreSQL local (`libpg-query`) identifica instruções pela posição em bytes. React Flow representa os relacionamentos do catálogo.

Bancos usam IndexedDB. Preferências, scripts, histórico e posições do editor usam IndexedDB com cache imediato em localStorage. Web Locks evita alterações simultâneas do mesmo banco por múltiplas janelas.

## Verificação

```powershell
npm test
npm run lint
npm run build
```

Com Chrome instalado: `npx playwright test` após o build.

## Limites

PGlite oferece uma conexão por instância e um subconjunto das extensões de um servidor PostgreSQL completo. As abas compartilham uma transação. Resultados são materializados em memória. A edição visual exige tabela com chave primária. Limpar os dados do site remove o ambiente local.

## Privacidade

Todos os dados permanecem no navegador (IndexedDB e localStorage). Nenhum dado é enviado a serviços externos sem ação explícita do usuário. Consulte o [mapa de dados](.lgpd/data-map.md).

## Licença

Nenhuma licença foi definida ainda. O código está publicado para consulta e estudo.
