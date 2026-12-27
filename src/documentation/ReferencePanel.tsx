import { useState } from "react";
import { X } from "lucide-react";
import { DatabaseAdapter } from "../database/adapter";
import type { Output } from "../database/catalog";
import { Results } from "../Results";
import { searchReferences, type Reference } from "./reference";
export function ReferencePanel({
  item,
  select,
  open,
  close,
}: {
  item?: Reference;
  select: (r?: Reference) => void;
  open: (sql: string) => void;
  close: () => void;
}) {
  const [filter, setFilter] = useState("");
  const found = searchReferences(filter);
  return (
    <aside className="docs" aria-label="Documentação">
      <div className="eyebrow">
        REFERÊNCIA SQL
        <button aria-label="Fechar documentação" onClick={close}>
          <X size={15} />
        </button>
      </div>
      <input
        aria-label="Pesquisar na referência"
        placeholder="Comando, função ou assunto"
        value={filter}
        onChange={(e) => {
          setFilter(e.target.value);
          select(undefined);
        }}
      />
      {item ? (
        <Article
          key={item.name}
          item={item}
          open={open}
          back={() => select(undefined)}
        />
      ) : (
        <div className="docs-scroll">
          {!found.length && <p>Nenhum item com “{filter}”.</p>}
          {[...new Set(found.map((r) => r.group))].map((group) => (
            <section key={group}>
              <h4>{group}</h4>
              {found
                .filter((r) => r.group === group)
                .map((r) => (
                  <button
                    key={r.name}
                    className="docs-item"
                    title={r.text}
                    onClick={() => select(r)}
                  >
                    {r.name}
                  </button>
                ))}
            </section>
          ))}
        </div>
      )}
    </aside>
  );
}
function Article({
  item,
  open,
  back,
}: {
  item: Reference;
  open: (sql: string) => void;
  back: () => void;
}) {
  const [out, setOut] = useState<{ outputs: Output[]; ms: number }>(),
    [error, setError] = useState(""),
    [busy, setBusy] = useState(false);
  async function test(sql: string) {
    setBusy(true);
    setError("");
    setOut(undefined);
    const db = new DatabaseAdapter();
    try {
      await db.call("practice");
      const start = performance.now();
      const { results } = await db.call("run", sql);
      setOut({ outputs: results, ms: performance.now() - start });
    } catch (e) {
      setError(String(e));
    } finally {
      await db.close();
      setBusy(false);
    }
  }
  const example = (label: string, sql: string) => (
    <>
      <h4>{label}</h4>
      <pre>{sql}</pre>
      <div className="inline">
        <button disabled={busy} onClick={() => void test(sql)}>
          {busy ? "Executando…" : "Testar"}
        </button>
        <button onClick={() => open(sql)}>Abrir no editor</button>
      </div>
    </>
  );
  return (
    <div className="docs-scroll">
      <button className="docs-back" onClick={back}>
        ← Todos os comandos
      </button>
      <h3>{item.name}</h3>
      <p>{item.text}</p>
      <h4>Sintaxe</h4>
      <pre>{item.syntax}</pre>
      {item.params.length > 0 && (
        <ul>
          {item.params.map((p) => (
            <li key={p}>{p}</li>
          ))}
        </ul>
      )}
      {example("Exemplo básico", item.basic)}
      <p>
        <b>Resultado esperado:</b> {item.result}
      </p>
      {example("Exemplo avançado", item.advanced)}
      {error && <p role="alert">{error}</p>}
      {out && (
        <div className="docs-output">
          <small>Banco de prática isolado · Loja virtual</small>
          <Results outputs={out.outputs.slice(-1)} ms={out.ms} error="" />
        </div>
      )}
      <h4>Erros comuns</h4>
      <p>{item.mistakes}</p>
      <h4>Outros dialetos</h4>
      <p>{item.compat}</p>
      <a
        href={
          "https://www.postgresql.org/docs/current/" + item.doc + ".html"
        }
        target="_blank"
        rel="noreferrer"
      >
        Documentação PostgreSQL
      </a>
    </div>
  );
}
