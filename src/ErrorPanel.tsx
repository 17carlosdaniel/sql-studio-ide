import { diagnose, similarNames } from "./diagnostics";
export type Failure = {
  text: string;
  message: string;
  code?: string;
  detail?: string;
  hint?: string;
  line?: number;
  column?: number;
};
export function ErrorPanel({
  error,
  failure,
  names,
  locate,
}: {
  error: string;
  failure?: Failure | null;
  names: { tables: string[]; columns: string[] };
  locate: (line: number, column: number) => void;
}) {
  // Workspace errors have no engine diagnosis attached.
  const f = failure?.text === error ? failure : undefined,
    info = diagnose(f?.code),
    similar = f ? similarNames(f.code, f.message, names) : [];
  return (
    <div className="diagnosis">
      <pre className="error" role="alert">
        {error}
      </pre>
      {f && (
        <div className="diagnosis-body">
          {info && (
            <>
              <h3>{info.kind}</h3>
              {info.text && <p>{info.text}</p>}
            </>
          )}
          {f.detail && (
            <p>
              <b>Detalhe do PostgreSQL:</b> {f.detail}
            </p>
          )}
          {f.hint && (
            <p>
              <b>Dica do PostgreSQL:</b> {f.hint}
            </p>
          )}
          {similar.length > 0 && (
            <p>
              <b>Nomes parecidos neste banco:</b> {similar.join(", ")}
            </p>
          )}
          {!!info?.causes.length && (
            <div className="diagnosis-columns">
              <section>
                <h4>Possíveis causas</h4>
                <ul>
                  {info.causes.map((x) => (
                    <li key={x}>{x}</li>
                  ))}
                </ul>
              </section>
              <section>
                <h4>Como corrigir</h4>
                <ul>
                  {info.fixes.map((x) => (
                    <li key={x}>{x}</li>
                  ))}
                </ul>
              </section>
            </div>
          )}
          <div className="inline">
            {f.line !== undefined && (
              <button onClick={() => locate(f.line!, f.column ?? 1)}>
                Ir para a linha {f.line}
              </button>
            )}
            {info && (
              <a
                href={
                  "https://www.postgresql.org/docs/current/" +
                  info.doc +
                  ".html"
                }
                target="_blank"
                rel="noreferrer"
              >
                Documentação PostgreSQL
              </a>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
