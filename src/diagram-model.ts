import {
  ddl,
  qualified,
  quote,
  type Column,
  type DbObject,
  type Relation,
} from "./database/catalog";
export const childOf = (r: Relation) =>
  quote(r.src_schema) + "." + quote(r.origem);
export const parentOf = (r: Relation) =>
  quote(r.dst_schema) + "." + quote(r.destino);
/** Distance to the farthest referenced table. Cycles stop at the first visit. */
export function levels(tables: string[], relations: Relation[]) {
  const parents = new Map<string, Set<string>>();
  for (const r of relations)
    if (childOf(r) !== parentOf(r))
      parents.set(
        childOf(r),
        (parents.get(childOf(r)) ?? new Set()).add(parentOf(r)),
      );
  const done = new Map<string, number>();
  function level(id: string, path: Set<string>): number {
    const known = done.get(id);
    if (known !== undefined) return known;
    if (path.has(id)) return -1;
    path.add(id);
    let value = 0;
    for (const parent of parents.get(id) ?? [])
      value = Math.max(value, level(parent, path) + 1);
    path.delete(id);
    done.set(id, value);
    return value;
  }
  return new Map(tables.map((id) => [id, level(id, new Set())]));
}
/** Referencing tables on the left, referenced tables on the right. */
export function layout(cols: Column[], relations: Relation[]) {
  const tables = [...new Set(cols.map(qualified))],
    depth = levels(tables, relations),
    last = Math.max(0, ...depth.values()),
    bottoms = new Map<number, number>();
  return Object.fromEntries(
    tables.map((id) => {
      const column = last - depth.get(id)!,
        y = bottoms.get(column) ?? 0,
        size = cols.filter((c) => qualified(c) === id).length;
      bottoms.set(column, y + 80 + size * 19);
      return [id, { x: column * 330, y }];
    }),
  ) as Record<string, { x: number; y: number }>;
}
/** Tables whose unique key is made of two or more foreign keys (N:N). */
export function associative(cols: Column[], relations: Relation[]) {
  const result = new Map<string, string[]>();
  for (const id of new Set(cols.map(qualified))) {
    const own = cols.filter((c) => qualified(c) === id),
      links = relations.filter((r) => childOf(r) === id),
      keys = [
        own.filter((c) => c.pk).map((c) => c.column_name),
        ...(own[0].rules ?? []).flatMap((rule) => {
          const list = rule.match(/^UNIQUE \((.+)\)$/)?.[1];
          return list
            ? [
                list
                  .split(", ")
                  .map((s) =>
                    s.startsWith('"')
                      ? s.slice(1, -1).replaceAll('""', '"')
                      : s,
                  ),
              ]
            : [];
        }),
      ];
    for (const key of keys) {
      const used = links.filter((r) => r.src.every((c) => key.includes(c)));
      const covered = new Set(used.flatMap((r) => r.src));
      if (used.length >= 2 && key.every((c) => covered.has(c))) {
        result.set(
          id,
          used.map((r) => r.destino),
        );
        break;
      }
    }
  }
  return result;
}
/** Script that recreates types, tables and indexes in dependency order. */
export function structureScript(
  cols: Column[],
  relations: Relation[],
  objects: DbObject[],
) {
  const base = cols.filter((c) => c.kind === "r"),
    tables = [...new Set(base.map(qualified))],
    depth = levels(tables, relations),
    inside = new Map(
      tables.map((id) => [id, base.filter((c) => qualified(c) === id)]),
    ),
    schemas = [...new Set(base.map((c) => c.table_schema))].filter(
      (s) => s !== "public",
    );
  const order = [...tables].sort((a, b) => depth.get(a)! - depth.get(b)!),
    position = new Map(order.map((id, i) => [id, i]));
  // References to a table created later become ALTER TABLE at the end.
  const late: string[] = [];
  const creates = order.map((id) => {
    const own = inside.get(id)!;
    const rules = own[0].rules?.filter((rule) => {
      const forward = relations.some(
        (r) =>
          childOf(r) === id &&
          r.regra === rule &&
          position.get(parentOf(r))! > position.get(id)!,
      );
      if (forward) late.push("ALTER TABLE " + id + " ADD " + rule + ";");
      return !forward;
    });
    return ddl([{ ...own[0], rules: rules ?? null }, ...own.slice(1)]);
  });
  const sequences = base.flatMap((c) => {
    const name = c.default_value?.match(/^nextval\('(.+)'::regclass\)$/)?.[1];
    return name ? ["CREATE SEQUENCE " + name.replaceAll("''", "'") + ";"] : [];
  });
  const types = objects
    .filter((o) => o.kind === "Tipos" && o.definition?.startsWith("CREATE"))
    .map((o) => o.definition + ";");
  const indexes = objects
    .filter((o) => o.kind === "Índices" && !o.implicit && o.definition)
    .filter((o) =>
      inside.has(quote(o.schema) + "." + quote(o.parent ?? "")),
    )
    .map((o) => o.definition + ";");
  return [
    ...schemas.map((s) => "CREATE SCHEMA " + quote(s) + ";"),
    ...types,
    ...new Set(sequences),
    ...creates,
    ...late,
    ...indexes,
  ].join("\n\n");
}
