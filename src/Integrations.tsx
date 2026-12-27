import { useState } from "react";
import { bridgeJSON, setBridgeToken } from "./bridge";
import { Results } from "./Results";
import type { Output } from "./database/catalog";
import type { Profile } from "./database/remote";
export function Integrations({
  sql,
  open,
  profiles,
  found: P,
  activate,
}: {
  sql: string;
  open: (s: string) => void;
  profiles: Profile[];
  found: (list: Profile[]) => void;
  activate: (profile: Profile) => void;
}) {
  const [token, T] = useState(""),
    [id, I] = useState("sqlite-local"),
    [query, Q] = useState("SELECT sqlite_version() AS version;"),
    [results, R] = useState<Output[]>([]),
    [engine, D] = useState(""),
    [ms, M] = useState(0),
    [error, E] = useState(""),
    [busy, B] = useState(false),
    [prompt, S] = useState("Explique esta consulta e sugira um exercício."),
    [consent, C] = useState(false),
    [answer, A] = useState("");
  async function run(task: () => Promise<void>) {
    B(true);
    E("");
    try {
      await task();
    } catch (e) {
      E(String(e));
    } finally {
      B(false);
    }
  }
  return (
    <>
      <p>
        Inicie o serviço com <code>npm run bridge</code>. O token temporário
        autoriza esta sessão. As credenciais dos bancos e do provedor de IA
        ficam na configuração do serviço.
      </p>
      <label>
        Token da sessão
        <input
          type="password"
          autoComplete="off"
          value={token}
          onChange={(e) => T(e.target.value)}
        />
      </label>
      <button
        disabled={busy || !token}
        onClick={() =>
          run(async () => {
            setBridgeToken(token);
            P(await bridgeJSON("/profiles"));
          })
        }
      >
        Conectar ao serviço
      </button>
      {error && <p role="alert">{error}</p>}
      {!!profiles.length && (
        <>
          <h3>Console de bancos</h3>
          <label>
            Conexão
            <select
              aria-label="Conexão"
              value={id}
              onChange={(e) => {
                I(e.target.value);
                R([]);
                D("");
              }}
            >
              {profiles.map((p) => (
                <option key={p.id} value={p.id}>
                  {p.name} · {p.engine}
                </option>
              ))}
            </select>
          </label>
          <button
            className="primary"
            disabled={busy}
            onClick={() => {
              const profile = profiles.find((p) => p.id === id);
              if (profile) activate(profile);
            }}
          >
            Usar no explorador e no editor
          </button>
          <p>
            Ou execute aqui um comando avulso, na sintaxe do mecanismo
            selecionado. Ele é enviado à conexão escolhida.
          </p>
          <textarea
            aria-label="SQL da conexão"
            value={query}
            onChange={(e) => Q(e.target.value)}
          />
          <button onClick={() => Q(sql)}>Copiar script ativo</button>
          <button
            disabled={busy || !query.trim()}
            onClick={() => {
              if (
                !confirm(
                  "Executar o script na conexão selecionada? Ele pode alterar dados.",
                )
              )
                return;
              void run(async () => {
                const result = await bridgeJSON("/query", {
                  profile: id,
                  sql: query,
                });
                R(result.results);
                D(result.engine);
                M(result.ms);
              });
            }}
          >
            Executar na conexão
          </button>
          {engine && (
            <>
              <b>Resultado real · {engine}</b>
              <Results outputs={results} ms={ms} error="" />
            </>
          )}
          <h3>Assistente de IA</h3>
          <p>
            O serviço usa um endpoint compatível com chat completions. Configure
            modelo, URL e chave no arquivo local do serviço. O conteúdo abaixo é
            o único texto enviado.
          </p>
          <textarea
            aria-label="Pergunta para IA"
            value={prompt}
            onChange={(e) => {
              S(e.target.value);
              C(false);
            }}
          />
          <button
            onClick={() => {
              S(prompt + "\n\n" + sql);
              C(false);
            }}
          >
            Incluir script ativo
          </button>
          <label>
            <input
              type="checkbox"
              checked={consent}
              onChange={(e) => C(e.target.checked)}
            />
            Autorizar envio desta pergunta ao provedor configurado
          </label>
          <button
            disabled={busy || !consent || !prompt.trim()}
            onClick={() =>
              run(async () => {
                const result = await bridgeJSON("/ai", { prompt, consent });
                A(result.answer);
              })
            }
          >
            Consultar IA
          </button>
          {answer && (
            <>
              <pre role="status">{answer}</pre>
              <button onClick={() => open(answer)}>
                Abrir resposta em uma aba
              </button>
            </>
          )}
        </>
      )}
    </>
  );
}
