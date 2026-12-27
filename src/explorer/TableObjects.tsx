import { ChevronRight } from "lucide-react";
import type { Column, DbObject } from "../database/catalog";
/** Constraints, indexes and triggers that belong to one table. */
export function TableObjects({
  columns,
  objects,
  open,
}: {
  columns: Column[];
  objects: DbObject[];
  open: (sql: string) => void;
}) {
  const { table_schema: schema, table_name: table, rules } = columns[0];
  const own = (kind: string) =>
    objects.filter(
      (o) => o.kind === kind && o.schema === schema && o.parent === table,
    );
  const lists: [string, { text: string; sql?: string }[]][] = [
    ["Restrições", (rules ?? []).map((text) => ({ text }))],
    ...["Índices", "Triggers"].map(
      (kind): [string, { text: string; sql?: string }[]] => [
        kind,
        own(kind).map((o) => ({ text: o.name, sql: o.definition })),
      ],
    ),
  ];
  return lists.map(
    ([label, items]) =>
      items.length > 0 && (
        <details key={label} className="tree-objects">
          <summary data-count={items.length}>
            <ChevronRight size={13} className="twist" />
            <span>{label}</span>
          </summary>
          <ul>
            {items.map(({ text, sql }) => (
              <li key={text} title={sql ?? text}>
                {sql ? (
                  <button onClick={() => open(sql + ";")}>{text}</button>
                ) : (
                  text
                )}
              </li>
            ))}
          </ul>
        </details>
      ),
  );
}
