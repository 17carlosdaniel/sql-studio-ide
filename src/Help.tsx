import { useEffect, useState } from "react";
import type { DatabaseAdapter } from "./database/adapter";
import type { Column, DbObject, Output } from "./database/catalog";
import type { Prefs } from "./Settings";
export function Shortcuts({ prefs, edit }: { prefs: Prefs; edit: () => void }) {
  const mac = /Mac|iPhone|iPad/.test(navigator.userAgent),
    ctrl = mac ? "⌘" : "Ctrl",
    alt = mac ? "⌥" : "Alt",
    key = (s: string) => (s.length === 1 ? s.toUpperCase() : s);
  const groups: Record<string, [string, string][]> = {
    Executar: [
      [ctrl + " + " + key(prefs.run), "Instrução no cursor ou seleção"],
      [ctrl + " + Shift + " + key(prefs.run), "Script inteiro"],
    ],
    Editar: [
      [ctrl + " + Espaço", "Autocompletar"],
      [alt + " + Shift + " + key(prefs.format), "Formatar SQL"],
      [ctrl + " + /", "Comentar ou descomentar"],
      [ctrl + " + Z", "Desfazer"],
      [ctrl + " + Shift + Z", "Refazer"],
      [alt + " + ↑ ou ↓", "Mover a linha"],
      ["Shift + " + alt + " + ↑ ou ↓", "Duplicar a linha"],
      [ctrl + " + D", "Selecionar a próxima ocorrência"],
      [alt + " + clique", "Adicionar um cursor"],
    ],
    Navegar: [
      [ctrl + " + F", "Buscar"],
      [mac ? "⌥ + ⌘ + F" : "Ctrl + H", "Substituir"],
      [mac ? "⌃ + G" : "Ctrl + G", "Ir para a linha"],
      ["F8", "Próximo problema no editor"],
      ["F1 ou " + ctrl + " + Shift + P", "Paleta de comandos"],
      [ctrl + " + " + key(prefs.save), "Exportar o script"],
    ],
    Explorador: [
      ["Shift + F10", "Menu de ações da tabela em foco"],
      ["Esc", "Fechar menus e diálogos"],
    ],
  };
  return (
    <>
      {Object.entries(groups).map(([name, items]) => (
        <section key={name} className="keys">
          <h3>{name}</h3>
          <dl>
            {items.map(([keys, action]) => (
              <div key={action}>
                <dt>
                  <kbd>{keys}</kbd>
                </dt>
                <dd>{action}</dd>
              </div>
            ))}
          </dl>
        </section>
      ))}
      <p>
        Alguns navegadores reservam Ctrl + Shift + P. Nesse caso, use F1. As
        teclas de execução, salvamento e formatação podem ser trocadas.
      </p>
      <button onClick={edit}>Alterar atalhos</button>
    </>
  );
}
export function Properties({
  db,
  name,
  cols,
  objects,
}: {
  db: DatabaseAdapter;
  name: string;
  cols: Column[];
  objects: DbObject[];
}) {
  const [info, setInfo] = useState<unknown[]>(),
    [error, setError] = useState("");
  useEffect(() => {
    let live = true;
    db.call<Output>("query", {
      sql: "SELECT current_setting('server_version'), pg_size_pretty(pg_database_size(current_database())), current_schema(), current_setting('TimeZone'), current_setting('server_encoding')",
      params: [],
    })
      .then((r) => live && setInfo(r.rows[0]))
      .catch((e) => live && setError(String(e)));
    return () => {
      live = false;
    };
  }, [db]);
  const count = (...kinds: string[]) =>
    new Set(
      cols
        .filter((c) => kinds.includes(c.kind))
        .map((c) => JSON.stringify([c.table_schema, c.table_name])),
    ).size;
  const rows: [string, unknown][] = [
    ["Projeto", name],
    ["Mecanismo", "PostgreSQL " + (info?.[0] ?? "…") + " · PGlite"],
    ["Tamanho", info?.[1] ?? "…"],
    ["Schema atual", info?.[2] ?? "…"],
    ["Fuso horário", info?.[3] ?? "…"],
    ["Codificação", info?.[4] ?? "…"],
    ["Tabelas", count("r", "p")],
    ["Views", count("v", "m")],
    ...["Índices", "Funções", "Procedures", "Triggers", "Sequências"].map(
      (kind): [string, number] => [
        kind,
        objects.filter((o) => o.kind === kind).length,
      ],
    ),
  ];
  return (
    <>
      <dl className="properties">
        {rows.map(([k, v]) => (
          <div key={k}>
            <dt>{k}</dt>
            <dd>{String(v)}</dd>
          </div>
        ))}
      </dl>
      {error && <p role="alert">{error}</p>}
    </>
  );
}
export function About() {
  return (
    <>
      <p>
        IDE local para estudar e desenvolver SQL. As consultas são executadas
        por um PostgreSQL real, o PGlite, dentro do navegador.
      </p>
      <p>
        Os bancos dos projetos usam PostgreSQL. Com o serviço local ligado,
        Banco → Conexões e IA abre no explorador e no editor bancos SQLite,
        PostgreSQL, MySQL, MariaDB e SQL Server configurados por você.
      </p>
      <p>
        Bancos, scripts e histórico ficam neste navegador. Limpar os dados do
        site remove tudo. Guarde cópias em Arquivo → Backup do banco.
      </p>
      <p>Distribuído sob a licença MIT.</p>
    </>
  );
}
