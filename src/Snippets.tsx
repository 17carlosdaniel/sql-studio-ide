import { useState } from "react";
export const builtins: Record<string, string> = {
  SELECT: "SELECT ${1:*} FROM ${2:tabela} WHERE ${3:true};",
  INSERT: "INSERT INTO ${1:tabela} (${2:coluna}) VALUES (${3:valor});",
  UPDATE: "UPDATE ${1:tabela} SET ${2:coluna} = ${3:valor} WHERE ${4:id = 1};",
  DELETE: "DELETE FROM ${1:tabela} WHERE ${2:id = 1};",
  "CREATE TABLE":
    "CREATE TABLE ${1:tabela} (id integer PRIMARY KEY, ${2:nome} text);",
  "CREATE INDEX": "CREATE INDEX ON ${1:tabela} (${2:coluna});",
  "ALTER TABLE": "ALTER TABLE ${1:tabela} ADD COLUMN ${2:nome} ${3:text};",
  "CREATE VIEW": "CREATE VIEW ${1:resumo} AS SELECT * FROM ${2:tabela};",
  "CREATE FUNCTION":
    "CREATE FUNCTION ${1:dobro}(n int) RETURNS int LANGUAGE sql AS \\$\\$ SELECT n*2; \\$\\$;",
  "CREATE PROCEDURE":
    "CREATE PROCEDURE ${1:saudacao}() LANGUAGE plpgsql AS \\$\\$ BEGIN RAISE NOTICE 'Olá'; END; \\$\\$;",
  "INNER JOIN": "INNER JOIN ${1:tabela} b ON b.id = a.${2:chave}",
  "LEFT JOIN": "LEFT JOIN ${1:tabela} b ON b.id = a.${2:chave}",
  "GROUP BY":
    "SELECT ${1:campo}, count(*) FROM ${2:tabela} GROUP BY ${1:campo};",
  "CASE WHEN": "CASE WHEN ${1:condicao} THEN ${2:1} ELSE ${3:0} END",
  CTE: "WITH ${1:dados} AS (\n  ${2:SELECT 1}\n) SELECT * FROM ${1:dados};",
  Transação: "BEGIN;\n${1:SELECT 1;}\nROLLBACK;",
  Subconsulta: "SELECT * FROM (\n  ${1:SELECT 1}\n) AS dados;",
};
export function Snippets({
  custom,
  save,
  insert,
}: {
  custom: Record<string, string>;
  save: (v: Record<string, string>) => void;
  insert: (v: string) => void;
}) {
  const [filter, F] = useState(""),
    [name, N] = useState(""),
    [body, B] = useState("");
  return (
    <>
      <input
        placeholder="Pesquisar modelos"
        value={filter}
        onChange={(e) => F(e.target.value)}
      />
      <div className="inline">
        {Object.entries({ ...builtins, ...custom })
          .filter(([k, v]) =>
            (k + " " + v).toLowerCase().includes(filter.toLowerCase()),
          )
          .map(([k, v]) => (
            <button
              key={k}
              onClick={() => {
                N(k);
                B(v);
              }}
            >
              {k}
            </button>
          ))}
      </div>
      <label>
        Nome ou pasta/nome
        <input value={name} onChange={(e) => N(e.target.value)} />
      </label>
      <textarea
        aria-label="Código do snippet"
        value={body}
        onChange={(e) => B(e.target.value)}
      />
      <p>
        Use <code>{"${1:campo}"}</code> para marcar os campos e Tab para
        avançar.
      </p>
      <button className="primary" disabled={!body} onClick={() => insert(body)}>
        Inserir no editor
      </button>
      <button
        disabled={!name.trim() || !body || Object.hasOwn(builtins, name)}
        onClick={() => save({ ...custom, [name]: body })}
      >
        Salvar modelo
      </button>
      {Object.hasOwn(custom, name) && (
        <button
          onClick={() => {
            const next = { ...custom };
            delete next[name];
            save(next);
            N("");
            B("");
          }}
        >
          Excluir
        </button>
      )}
    </>
  );
}
