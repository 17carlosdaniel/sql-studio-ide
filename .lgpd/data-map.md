# Dados locais da IDE
| Origem | Para que serve | Onde fica | Retenção |
|---|---|---|---|
| Scripts digitados ou importados, snippets e posição do cursor | Edição e recuperação | IndexedDB com cache localStorage por projeto | Até excluir o script ou apagar os dados do site |
| Tabelas e linhas criadas ou importadas | Execução PostgreSQL | IndexedDB da origem | Até remoção via SQL ou limpeza do site |
| Histórico | Reabrir consultas | IndexedDB com cache localStorage por projeto | Até 100 entradas recentes e favoritos até exclusão ou limpeza pelo usuário |
| Respostas de exercícios | Verificar o resultado | Banco em memória de um worker dedicado | Até terminar a verificação |
| Progresso, preferências e layout | Lembrar conclusões, tema e posições | IndexedDB com cache localStorage | Até exclusão do projeto ou limpeza do site |
| Resultado e backup exportados | Recuperação e compartilhamento por iniciativa do usuário | Arquivo de download | Até exclusão pelo usuário |
| Rascunho da planilha | Revisar edições antes de gravar | Memória da interface, sem envio a serviços externos | Até salvar, descartar ou fechar a tela; registros confirmados seguem o armazenamento do banco do projeto |
| Banco SQLite opcional | Consultas no serviço local | training.sqlite no diretório SQL_STUDIO_DATA | Até exclusão pelo usuário |
| Perfis e credenciais de conexão | Acesso aos bancos escolhidos | Arquivo de configuração do serviço, fora do frontend | Até remoção ou troca pelo usuário |
| Estrutura e resultados de bancos externos | Explorador, autocompletar e resultados | Memória da interface, recebidos pelo serviço local. O histórico guarda o comando e o nome da conexão | Até trocar de banco ou fechar a tela |
| Pergunta enviada à IA | Explicação e apoio educacional | Provedor configurado, após autorização explícita | Conforme configuração do provedor |
| Projeto sincronizado | Transferência e recuperação em outro dispositivo | ZIP no diretório do serviço | Até exclusão pelo usuário |
| Ponto seguro e diretórios de recuperação | Interrupção de consulta e restauração | Snapshot em memória e diretórios IndexedDB do projeto | Snapshot até próxima execução ou fechamento, diretórios até exclusão do projeto |

Os exemplos usam dados fictícios. O código da aplicação carrega editor, ícones, fontes e WebAssembly da própria origem. A mesma origem e o perfil do navegador delimitam o armazenamento. O serviço opcional pode enviar scripts aos bancos configurados e perguntas ao provedor de IA após ação explícita. Credenciais permanecem no serviço. O token temporário permanece na memória da interface. Perguntas de IA não são incluídas automaticamente nos backups. O histórico omite comandos que mencionam alguns termos de credenciais, mas scripts livres podem conter dados sensíveis. Backups e cópias sincronizadas não são criptografados pela IDE.

