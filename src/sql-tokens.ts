import type { Column } from "./database/catalog";
export type ScanToken = {
  start: number;
  end: number;
  tokenName: string;
  keywordKind: number;
};
export type SemanticKind = "table" | "column" | "alias" | "keyword";
// The editor grammar classifies these reserved words as operators.
const words =
  /^(ALL|AND|ANY|BETWEEN|EXISTS|IN|LIKE|ILIKE|NOT|OR|SOME|EXCEPT|INTERSECT|UNION|CROSS|FULL|INNER|JOIN|LEFT|OUTER|RIGHT|IS|NULL)$/i;
export type SemanticToken = {
  start: number;
  length: number;
  kind: SemanticKind;
};
/** The PostgreSQL scanner reports UTF-8 offsets; editors use UTF-16. */
function offsets(sql: string) {
  if (/^[\x00-\x7f]*$/.test(sql)) return (n: number) => n;
  const map = new Map<number, number>();
  let bytes = 0,
    units = 0;
  for (const char of sql) {
    map.set(bytes, units);
    const point = char.codePointAt(0)!;
    bytes += point < 0x80 ? 1 : point < 0x800 ? 2 : point < 0x10000 ? 3 : 4;
    units += char.length;
  }
  map.set(bytes, units);
  return (n: number) => map.get(n) ?? units;
}
/** Marks identifiers that match the real catalog, plus aliases of tables. */
export function semanticTokens(
  sql: string,
  scanned: ScanToken[],
  metadata: Column[],
): SemanticToken[] {
  const at = offsets(sql),
    tables = new Set(metadata.map((c) => c.table_name)),
    columns = new Set(metadata.map((c) => c.column_name)),
    schemas = new Set(metadata.map((c) => c.table_schema));
  const items = scanned
    .filter((t) => !/COMMENT/.test(t.tokenName))
    .map((t) => {
      const start = at(t.start),
        raw = sql.slice(start, at(t.end)),
        quoted = raw.startsWith('"');
      return {
        start,
        raw,
        length: raw.length,
        keyword: t.keywordKind > 0 && words.test(raw),
        // Unreserved keywords such as "data" are valid column names.
        name:
          t.tokenName === "IDENT" || t.keywordKind === 1
            ? quoted
              ? raw.slice(1, -1).replaceAll('""', '"')
              : raw.toLowerCase()
            : undefined,
      };
    });
  const kinds: (SemanticKind | undefined)[] = [],
    aliases = new Set<string>();
  items.forEach((item, i) => {
    const previous = items[i - 1],
      before = previous?.raw.toUpperCase(),
      qualifier = before === "." ? items[i - 2]?.name : undefined;
    // left(…) and right(…) are also functions.
    if (
      item.keyword &&
      before !== "." &&
      !(/^(LEFT|RIGHT)$/i.test(item.raw) && items[i + 1]?.raw === "(")
    ) {
      kinds[i] = "keyword";
      return;
    }
    if (item.name === undefined || items[i + 1]?.raw === "(") {
      // INSERT INTO table (…) is the one place a table precedes "(".
      if (!(item.name && tables.has(item.name) && before === "INTO")) return;
    }
    if (before === "." && !(qualifier && schemas.has(qualifier))) {
      if (columns.has(item.name!)) kinds[i] = "column";
      return;
    }
    const afterTable =
      kinds[i - 1] === "table" ||
      (before === "AS" && kinds[i - 2] === "table");
    if (afterTable && !["SET", "VALUES", "USING"].includes(item.raw.toUpperCase())) {
      kinds[i] = "alias";
      aliases.add(item.name!);
    } else if (
      tables.has(item.name!) &&
      (!columns.has(item.name!) ||
        /^(FROM|JOIN|INTO|UPDATE|TABLE|ON|\.)$/.test(before ?? ""))
    )
      kinds[i] = "table";
    else if (columns.has(item.name!)) kinds[i] = "column";
  });
  // Aliases may be used before the FROM clause that declares them.
  items.forEach((item, i) => {
    if (items[i + 1]?.raw === "." && item.name && aliases.has(item.name))
      kinds[i] = "alias";
  });
  return items.flatMap((item, i) =>
    kinds[i] && !item.raw.includes("\n")
      ? [{ start: item.start, length: item.length, kind: kinds[i]! }]
      : [],
  );
}
