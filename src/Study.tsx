import { saveLocal } from "./storage";
import { useState } from "react";
import { lessons, types } from "./lessons";
import { DatabaseAdapter } from "./database/adapter";
import { Results } from "./Results";
import { read } from "./Workspace";
import type { Output } from "./database/catalog";
export function Study({
  prefix,
  open,
  practice,
  error,
  sql,
}: {
  prefix: string;
  open: (s: string) => void;
  practice: () => void;
  error: string;
  sql: string;
}) {
  const [level, L] = useState("Iniciante"),
    [filter, F] = useState(""),
    [item, I] = useState(lessons[0]),
    [body, B] = useState(item.example),
    [out, R] = useState<Output[]>([]),
    [err, E] = useState(""),
    [ms, M] = useState(0),
    [busy, W] = useState(false),
    [done, D] = useState(() => read<string[]>(prefix + "lessons", []));
  async function test() {
    W(true);
    E("");
    R([]);
    const d = new DatabaseAdapter();
    try {
      await d.call("practice");
      const start = performance.now();
      const r = await d.call("run", body);
      M(performance.now() - start);
      R(r.results);
      if (r.notices.length) E(r.notices.join("\n"));
    } catch (e) {
      E(String(e));
    } finally {
      await d.close();
      W(false);
    }
  }
  return (
    <>
      <div className="inline">
        <select
          disabled={busy}
          aria-label="Nível"
          value={level}
          onChange={(e) => {
            const l = e.target.value;
            L(l);
            F("");
            const target = lessons.find((x) => x.level === l);
            if (target) {
              I(target);
              B(target.example);
              R([]);
              E("");
            }
          }}
        >
          {[
            "Iniciante",
            "Intermediário",
            "Avançado",
            "Tipos",
            "Dialetos",
            "Assistente",
          ].map((s) => (
            <option key={s}>{s}</option>
          ))}
        </select>
        <input
          placeholder="Pesquisar referência"
          value={filter}
          onChange={(e) => F(e.target.value)}
        />
        <small>
          {done.length} de {lessons.length} aulas
        </small>
        <button onClick={practice}>Exercícios</button>
      </div>
      {level === "Tipos" ? (
        types
          .filter((t) =>
            t.join(" ").toLowerCase().includes(filter.toLowerCase()),
          )
          .map(([t, d, v]) => (
            <button
              key={t}
              className="lesson"
              onClick={() => open("SELECT '" + v + "'::" + t + ";")}
            >
              <b>{t}</b>
              {d}
            </button>
          ))
      ) : level === "Dialetos" ? (
        <>
          <p>
            O editor executa PostgreSQL. Confira diferenças de escrita para
            consultas equivalentes.
          </p>
          <div className="gridscroll">
            <table>
              <thead>
                <tr>
                  <th>Dialeto</th>
                  <th>Limitar</th>
                  <th>Identidade</th>
                  <th>Agora</th>
                  <th>Comprimento</th>
                </tr>
              </thead>
              <tbody>
                {[
                  [
                    "PostgreSQL",
                    "LIMIT 5",
                    "GENERATED AS IDENTITY",
                    "CURRENT_TIMESTAMP",
                    "length",
                  ],
                  [
                    "MySQL / MariaDB",
                    "LIMIT 5",
                    "AUTO_INCREMENT",
                    "NOW()",
                    "char_length",
                  ],
                  [
                    "SQLite",
                    "LIMIT 5",
                    "INTEGER PRIMARY KEY",
                    "CURRENT_TIMESTAMP",
                    "length",
                  ],
                  ["SQL Server", "TOP (5)", "IDENTITY", "GETDATE()", "LEN"],
                ].map((row) => (
                  <tr key={row[0]}>
                    {row.map((t) => (
                      <td key={t}>{t}</td>
                    ))}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <p>
            PL/pgSQL usa corpos entre $$ e tipos como JSONB. T-SQL usa CREATE
            PROCEDURE … AS e tipos como NVARCHAR. SQLite não possui procedures
            nativas.
          </p>
        </>
      ) : level === "Assistente" ? (
        <>
          <h3>Orientação local</h3>
          <p>
            {error ||
              (/SELECT\s+\*/i.test(sql)
                ? "Experimente listar só as colunas necessárias."
                : "Compare o plano da consulta antes e depois de alterar os filtros.")}
          </p>
          {lessons
            .filter((l) => sql.toUpperCase().includes(l.title.toUpperCase()))
            .slice(0, 5)
            .map((l) => (
              <p key={l.title}>
                <b>{l.title}</b> · {l.why} {l.tip}
              </p>
            ))}
          <button onClick={practice}>Praticar com dados isolados</button>
        </>
      ) : (
        <div className="course">
          <div>
            {lessons
              .filter((l) =>
                filter
                  ? (l.title + l.example + l.why)
                      .toLowerCase()
                      .includes(filter.toLowerCase())
                  : l.level === level,
              )
              .map((l) => (
                <button
                  disabled={busy}
                  className={l === item ? "chosen" : ""}
                  key={l.title}
                  onClick={() => {
                    I(l);
                    B(l.example);
                    R([]);
                    E("");
                  }}
                >
                  {done.includes(l.title) ? "✓ " : ""}
                  {l.title}
                </button>
              ))}
          </div>
          <section>
            <h3>{item.title}</h3>
            <p>{item.why}</p>
            <small>Exemplo editável · Loja virtual isolada</small>
            <textarea
              disabled={busy}
              aria-label="Exemplo SQL"
              value={body}
              onChange={(e) => B(e.target.value)}
            />
            <div className="inline">
              <button className="primary" disabled={busy} onClick={test}>
                {busy ? "Executando…" : "Testar exemplo"}
              </button>
              <button onClick={() => open(body)}>Abrir na IDE</button>
              <button onClick={() => B(item.example)}>Repor exemplo</button>
            </div>
            {err && <p role="status">{err}</p>}
            {!!out.length && <Results outputs={out} ms={ms} error="" />}
            <p>
              <b>Pratique</b> · {item.task}
            </p>
            <p>{item.tip}</p>
            <a
              href={
                "https://www.postgresql.org/docs/current/" + item.doc + ".html"
              }
              target="_blank"
              rel="noreferrer"
            >
              Documentação PostgreSQL
            </a>
            <button
              onClick={() => {
                const next = done.includes(item.title)
                  ? done.filter((x) => x !== item.title)
                  : [...done, item.title];
                D(next);
                saveLocal(prefix + "lessons", JSON.stringify(next));
              }}
            >
              {done.includes(item.title) ? "Reabrir aula" : "Concluir aula"}
            </button>
          </section>
        </div>
      )}
    </>
  );
}
