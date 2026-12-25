import { useState } from "react";
import type { DatabaseAdapter } from "./database/adapter";
import type { Tab } from "./Workspace";
import { statements } from "./statements";
const descriptions: Record<string, string> = {
  "Seq Scan": "Lê a tabela e aplica os filtros.",
  "Index Scan": "Localiza linhas pelo índice e consulta a tabela.",
  "Index Only Scan": "Busca os dados no índice quando a visibilidade permite.",
  "Hash Join": "Constrói uma tabela hash para combinar chaves.",
  "Merge Join": "Percorre entradas ordenadas pela chave.",
  "Nested Loop": "Repete o plano interno para cada linha externa.",
  Sort: "Ordena as linhas pelas chaves indicadas.",
  Aggregate: "Combina várias linhas em medidas.",
  Limit: "Limita a saída.",
};
function Branch({ node }: { node: any }) {
  const name = node["Node Type"];
  return (
    <div className="branch">
      <b>
        {name} {node["Relation Name"]} {node["Index Name"]}
      </b>
      <p>{descriptions[name]}</p>
      <small>
        Custo {node["Total Cost"]} · {node["Plan Rows"]} linhas estimadas{" "}
        {node["Actual Rows"] !== undefined &&
          " · " +
            node["Actual Rows"] +
            " reais por ciclo · " +
            node["Actual Total Time"] +
            " ms"}
      </small>
      {node.Plans?.map((child: any, i: number) => (
        <Branch key={i} node={child} />
      ))}
    </div>
  );
}
export function Performance({
  db,
  tabs,
  active,
  refresh,
}: {
  db: DatabaseAdapter;
  tabs: Tab[];
  active: Tab;
  refresh: () => Promise<void>;
}) {
  const [id, I] = useState(active.id),
    [plans, P] = useState<{ name: string; data: any; sql: string }[]>([]),
    [error, E] = useState(""),
    [busy, W] = useState(false);
  async function run(analyze: boolean) {
    const t = tabs.find((t) => t.id === id)!;
    W(true);
    E("");
    try {
      if ((await statements(t.sql)).length !== 1)
        throw Error("Abra uma única consulta por aba.");
      if (await db.call("state"))
        throw Error("Finalize a transação antes de comparar planos.");
      if (
        analyze &&
        !confirm(
          "EXPLAIN ANALYZE executará a instrução de verdade e poderá alterar dados. Continuar?",
        )
      )
        return;
      const r = await db.call("query", {
        sql:
          "EXPLAIN (" + (analyze ? "ANALYZE, " : "") + "FORMAT JSON) " + t.sql,
        params: [],
      });
      P([
        ...plans.slice(-1),
        { name: t.name, sql: t.sql, data: r.rows[0][0][0] },
      ]);
      if (analyze) await refresh();
    } catch (e) {
      E(String(e));
    } finally {
      W(false);
    }
  }
  return (
    <>
      <div className="inline">
        <select
          aria-label="Script"
          value={id}
          onChange={(e) => I(e.target.value)}
        >
          {tabs.map((t) => (
            <option key={t.id} value={t.id}>
              {t.name}
            </option>
          ))}
        </select>
        <button disabled={busy} onClick={() => run(false)}>
          Estimar plano
        </button>
        <button disabled={busy} onClick={() => run(true)}>
          EXPLAIN ANALYZE
        </button>
      </div>
      <p>
        Compare os dois últimos planos. O custo é relativo e o tempo medido
        aparece em milissegundos.
      </p>
      {error && <p role="alert">{error}</p>}
      <div className="compare">
        {plans.map(({ name, sql, data }, i) => (
          <section key={i}>
            <h3>{name}</h3>
            <pre>{sql}</pre>
            {data["Execution Time"] != null && (
              <p>Execução · {data["Execution Time"]} ms</p>
            )}
            <Branch node={data.Plan} />
            <details>
              <summary>Plano completo</summary>
              <pre>{JSON.stringify(data, null, 2)}</pre>
            </details>
          </section>
        ))}
      </div>
    </>
  );
}
