import { ColumnIcon } from "./ColumnIcon";
import { ddl, type Column } from "./database/catalog";
export function Structure({ cols }: { cols: Column[] }) {
  const comments = cols.some((c) => c.comment);
  return (
    <div className="structure">
      <table>
        <thead>
          <tr>
            <th>#</th>
            <th>Coluna</th>
            <th>Tipo</th>
            <th>Aceita NULL</th>
            <th>Valor padrão</th>
            {comments && <th>Comentário</th>}
          </tr>
        </thead>
        <tbody>
          {cols.map((c, i) => (
            <tr key={c.column_name}>
              <td>{i + 1}</td>
              <td>
                <ColumnIcon column={c} />
                {c.column_name}
              </td>
              <td>
                <code>{c.data_type}</code>
              </td>
              <td>{c.required ? "Não" : "Sim"}</td>
              <td>
                {c.generated ? (
                  <code>gerada: {c.default_value}</code>
                ) : c.identity_mode ? (
                  "Automático"
                ) : c.default_value ? (
                  <code>{c.default_value}</code>
                ) : (
                  <span className="none">nenhum</span>
                )}
              </td>
              {comments && <td>{c.comment}</td>}
            </tr>
          ))}
        </tbody>
      </table>
      {!!cols[0].rules?.length && (
        <>
          <h3>Restrições</h3>
          <ul>
            {cols[0].rules.map((rule) => (
              <li key={rule}>
                <code>{rule}</code>
              </li>
            ))}
          </ul>
        </>
      )}
      {cols[0].kind === "r" && (
        <>
          <h3>SQL de criação</h3>
          <pre>{ddl(cols)}</pre>
        </>
      )}
    </div>
  );
}
