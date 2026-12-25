import { useState, useRef, useEffect } from "react";
import { DatabaseAdapter } from "./database/adapter";
import { Results } from "./Results";
import { read } from "./Workspace";
import { saveLocal } from "./storage";
import { challenges, feedback } from "./challenges";
import type { Output, Column } from "./database/catalog";
export { challenges, matches } from "./challenges";
export function Practice({ prefix }: { prefix: string }) {
  const running = useRef<DatabaseAdapter[]>([]);
  useEffect(
    () => () => {
      running.current.forEach((db) => db.abort());
    },
    [],
  );
  const [index, I] = useState(0),
    [sql, S] = useState("SELECT "),
    [level, L] = useState("Todos"),
    [search, F] = useState(""),
    [hints, H] = useState(0),
    [solution, V] = useState(false),
    [busy, B] = useState(false),
    [note, N] = useState(""),
    [error, E] = useState(""),
    [results, R] = useState<Output[]>([]),
    [ms, M] = useState(0),
    [cols, C] = useState<Column[]>([]),
    [stats, U] = useState(() =>
      read(prefix + "progress", {
        wins: 0,
        attempts: 0,
        solved:
          prefix === "studio.loja."
            ? [0, 1, 2].filter(
                (i) => localStorage.getItem("studio.solved." + i) === "1",
              )
            : ([] as number[]),
      }),
    );
  const q = challenges[index],
    visible = challenges
      .map((q, id) => ({ q, id }))
      .filter(
        ({ q }) =>
          (level === "Todos" || level === q.level) &&
          (q.title + " " + q.task).toLowerCase().includes(search.toLowerCase()),
      );
  function reset(id: number) {
    I(id);
    S(challenges[id].verify ? "" : "SELECT ");
    H(0);
    V(false);
    N("");
    E("");
    R([]);
  }
  async function execute(mode: string) {
    B(true);
    N("");
    E("");
    R([]);
    const actualDB = new DatabaseAdapter(),
      expectedDB = new DatabaseAdapter();
    running.current = [actualDB, expectedDB];
    let correct = false,
      canceled = false;
    try {
      await actualDB.call("practice");
      C(await actualDB.call("catalog"));
      const start = performance.now();
      let expected: Output | undefined;
      if (mode !== "run") {
        await expectedDB.call("practice");
        if (q.verify) {
          await expectedDB.call("exec", q.answer);
          expected = await expectedDB.call("query", {
            sql: q.verify,
            params: [],
          });
        } else
          expected = await expectedDB.call("query", {
            sql: q.answer,
            params: [],
          });
      }
      if (mode === "expected") {
        R([expected!]);
        M(performance.now() - start);
        N(
          q.verify
            ? "Estado final esperado no banco."
            : "Resultado esperado da consulta.",
        );
        return;
      }
      const out = await actualDB.call<Output[]>("exec", sql);
      const actual =
        q.verify && mode === "check"
          ? await actualDB.call<Output>("query", { sql: q.verify, params: [] })
          : out.at(-1);
      R(actual ? [actual] : out);
      M(performance.now() - start);
      if (mode === "check" && expected) {
        const difference = actual
          ? feedback(actual, expected, q.unordered)
          : "A consulta não retornou um resultado. Execute um SELECT ou confira o estado final solicitado.";
        correct = !difference;
        N(correct ? "Correto. " + q.hint : difference);
        if (correct) V(true);
      }
    } catch (e: any) {
      canceled = e.code === "57014";
      E(String(e));
    } finally {
      await Promise.allSettled([actualDB.close(), expectedDB.close()]);
      B(false);
      running.current = [];
      if (mode === "check" && !canceled) {
        const next = {
          attempts: stats.attempts + 1,
          wins: stats.wins + Number(correct),
          solved: correct
            ? [...new Set([...stats.solved, index])]
            : stats.solved,
        };
        U(next);
        saveLocal(prefix + "progress", JSON.stringify(next));
      }
    }
  }
  return (
    <>
      <div className="inline">
        {busy && (
          <button onClick={() => running.current.forEach((db) => db.abort())}>
            Interromper tentativa
          </button>
        )}
        <small>
          {stats.solved.length}/{challenges.length} concluídos ·{" "}
          {stats.attempts ? Math.round((100 * stats.wins) / stats.attempts) : 0}
          % de acertos em {stats.attempts} tentativas
        </small>
        <select
          aria-label="Nível do exercício"
          value={level}
          disabled={busy}
          onChange={(e) => {
            L(e.target.value);
            const id = challenges.findIndex((q) => q.level === e.target.value);
            if (id >= 0) reset(id);
          }}
        >
          {["Todos", "Iniciante", "Intermediário", "Avançado"].map((s) => (
            <option key={s}>{s}</option>
          ))}
        </select>
        <input
          aria-label="Pesquisar exercícios"
          value={search}
          onChange={(e) => F(e.target.value)}
          placeholder="Pesquisar exercícios…"
        />
      </div>
      <label>
        Exercício
        <select
          aria-label="Exercício"
          value={index}
          disabled={busy}
          onChange={(e) => reset(+e.target.value)}
        >
          {!visible.some((x) => x.id === index) && (
            <option value={index}>{q.title}</option>
          )}
          {visible.map(({ q, id }) => (
            <option key={id} value={id}>
              {stats.solved.includes(id) ? "✓ " : ""}
              {q.title}
            </option>
          ))}
        </select>
      </label>
      <p>
        {q.level} · {q.task}
      </p>
      <small>
        Loja virtual isolada · Os dados são restaurados a cada execução.
      </small>
      <details>
        <summary>Tabelas e dados iniciais</summary>
        <p>
          Use Executar tentativa para explorar os dados sem registrar uma
          tentativa de correção.
        </p>
        {[
          "clientes",
          "pedidos",
          "produtos",
          "estoque",
          "categorias",
          "itens_pedido",
          "pagamentos",
          "fornecedores",
        ].map((t) => (
          <button
            key={t}
            disabled={busy}
            onClick={() => S("SELECT * FROM " + t + " ORDER BY 1;")}
          >
            {t}
          </button>
        ))}
        {cols.length > 0 && (
          <pre>
            {cols
              .map(
                (c) => c.table_name + "." + c.column_name + " · " + c.data_type,
              )
              .join("\n")}
          </pre>
        )}
      </details>
      <textarea
        aria-label="Solução SQL"
        disabled={busy}
        value={sql}
        onChange={(e) => S(e.target.value)}
      />
      <div className="inline">
        <button
          className="primary"
          disabled={busy || !sql.trim()}
          onClick={() => execute("check")}
        >
          Verificar solução
        </button>
        <button disabled={busy || !sql.trim()} onClick={() => execute("run")}>
          Executar tentativa
        </button>
        <button disabled={busy} onClick={() => execute("expected")}>
          Resultado esperado
        </button>
        <button onClick={() => H(Math.min(q.steps.length + 1, hints + 1))}>
          Dica {hints ? Math.min(hints, q.steps.length + 1) : ""}
        </button>
        <button disabled={busy} onClick={() => reset(index)}>
          Reiniciar
        </button>
        <button onClick={() => V(!solution)}>
          {solution ? "Ocultar solução" : "Ver solução comentada"}
        </button>
      </div>
      {hints > 0 && (
        <aside className="branch">
          <p>{q.hint}</p>
          {q.steps.slice(0, hints - 1).map((step, i) => (
            <p key={i}>
              {i + 1}. {step}
            </p>
          ))}
        </aside>
      )}
      <p role="status">{busy ? "Executando…" : note}</p>
      {(results.length > 0 || error) && (
        <Results outputs={results} ms={ms} error={error} />
      )}
      {solution && (
        <section className="branch">
          <h3>Solução comentada · {q.title}</h3>
          <pre>{q.answer}</pre>
          <ol>
            {q.steps.map((step, i) => (
              <li key={i}>{step}</li>
            ))}
          </ol>
          <p>
            {q.verify
              ? "A avaliação confere o estado final do banco depois de executar o script."
              : "A avaliação aceita SQL diferente quando as colunas, os tipos e as linhas correspondem ao objetivo."}{" "}
            {q.unordered
              ? "A ordem das linhas é livre e duplicatas continuam sendo conferidas."
              : "A ordem exigida no enunciado faz parte da correção."}
          </p>
          <button onClick={() => S(q.answer)}>
            Abrir solução no editor de exercício
          </button>
          {index + 1 < challenges.length && (
            <button onClick={() => reset(index + 1)}>Próximo exercício</button>
          )}
        </section>
      )}
    </>
  );
}
