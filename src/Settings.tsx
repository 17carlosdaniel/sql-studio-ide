export const defaults = {
  tab: 2,
  spacing: 25,
  minimap: false,
  zoom: 100,
  limit: 1000,
  timeout: 30,
  keyword: "#b5a2ff",
  string: "#99daaf",
  comment: "#83998f",
  number: "#f8b875",
  fn: "#ffd584",
  type: "#69d8d3",
  operator: "#d0d2d8",
  identifier: "#b9dfff",
  table: "#7cc7ff",
  column: "#d6e4f5",
  run: "Enter",
  save: "s",
  format: "f",
};
export type Prefs = typeof defaults;
export function Settings({
  prefs,
  change,
}: {
  prefs: Prefs;
  change: (p: Prefs) => void;
}) {
  return (
    <>
      <div className="inline">
        {(
          [
            ["tab", "Tabulação", 1, 8],
            ["spacing", "Altura da linha", 16, 44],
            ["zoom", "Zoom (%)", 75, 160],
            ["limit", "Linhas exibidas", 1, 50000],
            ["timeout", "Tempo máximo (s)", 1, 300],
          ] as const
        ).map(([k, label, min, max]) => (
          <label key={k}>
            {label}
            <input
              type="number"
              min={min}
              max={max}
              value={prefs[k]}
              onChange={(e) =>
                change({
                  ...prefs,
                  [k]: Math.max(min, Math.min(max, +e.target.value)),
                })
              }
            />
          </label>
        ))}
        <label>
          Minimapa
          <input
            type="checkbox"
            checked={prefs.minimap}
            onChange={(e) => change({ ...prefs, minimap: e.target.checked })}
          />
        </label>
      </div>
      <details>
        <summary>Cores do tema profissional</summary>
        <div className="inline">
          {(
            [
              "keyword",
              "string",
              "comment",
              "number",
              "fn",
              "type",
              "operator",
              "identifier",
              "table",
              "column",
            ] as const
          ).map((k, i) => (
            <label key={k}>
              {
                [
                  "Comando",
                  "Texto",
                  "Comentário",
                  "Número",
                  "Função",
                  "Tipo",
                  "Operador",
                  "Identificador",
                  "Tabela",
                  "Coluna",
                ][i]
              }
              <input
                type="color"
                value={prefs[k]}
                onChange={(e) => change({ ...prefs, [k]: e.target.value })}
              />
            </label>
          ))}
        </div>
      </details>
      <details>
        <summary>Atalhos</summary>
        {(["run", "save", "format"] as const).map((k, i) => (
          <label key={k}>
            {
              ["Executar · Ctrl/⌘", "Salvar · Ctrl/⌘", "Formatar · Alt+Shift"][
                i
              ]
            }
            <select
              value={prefs[k]}
              onChange={(e) => change({ ...prefs, [k]: e.target.value })}
            >
              {[defaults[k], "F5", "F6", "F8", "F9"].map((v) => (
                <option
                  key={v}
                  disabled={
                    k === "run"
                      ? prefs.save === v
                      : k === "save"
                        ? prefs.run === v
                        : false
                  }
                >
                  {v}
                </option>
              ))}
            </select>
          </label>
        ))}
        <p>
          Ctrl/⌘ + Shift + tecla de execução roda o script inteiro. Ctrl/⌘ +
          Espaço sugere completamentos. Use F1 para a paleta de comandos.
        </p>
      </details>
      <button onClick={() => change(defaults)}>Restaurar preferências</button>
    </>
  );
}
