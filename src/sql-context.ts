import type { Column } from "./database/catalog";
type Source = { schema?: string; name: string; columns: string[] };
type Scope = Map<string, Source>;
type Node = Record<string, any>;
function fieldName(field: Node) {
  return field.String?.sval;
}
function projection(select: Node, scope: Scope): string[] {
  return (select.targetList ?? []).flatMap((item: Node) => {
    const target = item.ResTarget;
    if (!target) return [];
    if (target.name) return [target.name];
    const fields = target.val?.ColumnRef?.fields;
    if (fields) {
      if (fields.at(-1)?.A_Star) {
        const prefix = fields.length > 1 ? fieldName(fields[0]) : undefined;
        return prefix
          ? (scope.get(prefix)?.columns ?? [])
          : [...scope.values()].flatMap((s) => s.columns);
      }
      return [fieldName(fields.at(-1))].filter(Boolean);
    }
    const fn = target.val?.FuncCall;
    if (fn) return [fieldName(fn.funcname.at(-1))];
    return [];
  });
}
function bindFrom(
  from: Node,
  scope: Scope,
  ctes: Scope,
  metadata: Column[],
  outer: Scope,
) {
  if (from.JoinExpr) {
    bindFrom(from.JoinExpr.larg, scope, ctes, metadata, outer);
    bindFrom(from.JoinExpr.rarg, scope, ctes, metadata, outer);
    return;
  }
  if (from.RangeVar) {
    const r = from.RangeVar,
      cte = !r.schemaname ? ctes.get(r.relname) : undefined,
      source = cte ?? {
        name: r.relname,
        schema: r.schemaname,
        columns: metadata
          .filter(
            (c) =>
              c.table_name === r.relname &&
              (!r.schemaname || c.table_schema === r.schemaname),
          )
          .map((c) => c.column_name),
      };
    scope.set(r.alias?.aliasname ?? r.relname, {
      ...source,
      columns: r.alias?.colnames?.map(fieldName) ?? source.columns,
    });
    return;
  }
  if (from.RangeSubselect) {
    const r = from.RangeSubselect;
    if (!r.alias) return;
    const inner = r.subquery?.SelectStmt;
    if (!inner) return;
    const innerScope = scopeFor(
      inner,
      metadata,
      ctes,
      r.lateral ? scope : new Map(),
    );
    scope.set(r.alias.aliasname, {
      name: r.alias.aliasname,
      columns:
        r.alias.colnames?.map(fieldName) ?? projection(inner, innerScope.scope),
    });
  }
}
function scopeFor(
  select: Node,
  metadata: Column[],
  inheritedCTEs: Scope,
  outer: Scope,
) {
  const ctes = new Map(inheritedCTEs),
    scope = new Map(outer);
  for (const item of select.withClause?.ctes ?? []) {
    const cte = item.CommonTableExpr;
    if (!cte) continue;
    if (cte.aliascolnames?.length) {
      ctes.set(cte.ctename, {
        name: cte.ctename,
        columns: cte.aliascolnames.map(fieldName),
      });
      continue;
    }
    const inner = cte.ctequery?.SelectStmt;
    if (inner) {
      const nested = scopeFor(inner, metadata, ctes, new Map());
      ctes.set(cte.ctename, {
        name: cte.ctename,
        columns: projection(inner, nested.scope),
      });
    }
  }
  for (const from of select.fromClause ?? [])
    bindFrom(from, scope, ctes, metadata, outer);
  return { scope, ctes };
}
export function namesFromAST(
  ast: unknown,
  metadata: Column[],
): string[] | undefined {
  let result: string[] | undefined;
  function visit(node: any, scope: Scope, ctes: Scope) {
    if (!node || typeof node !== "object") return;
    if (Array.isArray(node)) {
      node.forEach((n) => visit(n, scope, ctes));
      return;
    }
    if (node.SelectStmt) {
      const nested = scopeFor(node.SelectStmt, metadata, ctes, scope);
      visit(node.SelectStmt, nested.scope, nested.ctes);
      return;
    }
    if (node.ColumnRef) {
      const fields = node.ColumnRef.fields ?? [];
      if (fieldName(fields.at(-1)) === "__studio_completion__") {
        const prefix = fields.length > 1 ? fieldName(fields.at(-2)) : undefined;
        result = prefix
          ? (scope.get(prefix)?.columns ??
            metadata
              .filter((c) => c.table_name === prefix)
              .map((c) => c.column_name))
          : [...scope.values()].flatMap((s) => s.columns);
      }
    }
    for (const value of Object.values(node)) visit(value, scope, ctes);
  }
  visit(ast, new Map(), new Map());
  return result && [...new Set(result)];
}
const cache = new WeakMap<
  Column[],
  Map<string, Promise<string[] | undefined>>
>();
export async function contextColumns(
  sql: string,
  offset: number,
  metadata: Column[],
  parse: (s: string) => Promise<unknown>,
) {
  const before = sql.slice(0, offset),
    word = before.match(/[\p{L}\p{N}_$]*$/u)?.[0] ?? "";
  const completed =
    before.slice(0, before.length - word.length) +
    "__studio_completion__" +
    sql.slice(offset).replace(/^[\p{L}\p{N}_$]+/u, "");
  let entries = cache.get(metadata);
  if (!entries) {
    entries = new Map();
    cache.set(metadata, entries);
  }
  if (entries.has(completed)) return entries.get(completed);
  if (entries.size >= 20) entries.delete(entries.keys().next().value!);
  const result = Promise.resolve().then(async () => {
    try {
      return namesFromAST(await parse(completed), metadata);
    } catch {
      return undefined;
    }
  });
  entries.set(completed, result);
  return result;
}

/** Innermost unfinished function call before the cursor. */
export function enclosingCall(before: string) {
  const text = before
    .replace(/--[^\n]*/g, (s) => " ".repeat(s.length))
    .replace(/'(?:[^']|'')*'/g, (s) => " ".repeat(s.length));
  let depth = 0,
    argument = 0;
  for (let i = text.length - 1; i >= 0; i--) {
    const c = text[i];
    if (c === ";") return;
    if (c === ")" || c === "]") depth++;
    else if (c === "[") depth--;
    else if (c === "," && depth === 0) argument++;
    else if (c === "(") {
      if (depth > 0) {
        depth--;
        continue;
      }
      const name = text.slice(0, i).match(/([\p{L}_][\p{L}\p{N}_$]*)$/u)?.[1];
      return name ? { name: name.toLowerCase(), argument } : undefined;
    }
  }
}
/** Splits "a integer, b numeric(10,2)" at top-level commas. */
export function splitArguments(args: string) {
  const list: string[] = [];
  let depth = 0,
    start = 0;
  for (let i = 0; i < args.length; i++) {
    if (args[i] === "(") depth++;
    else if (args[i] === ")") depth--;
    else if (args[i] === "," && !depth) {
      list.push(args.slice(start, i).trim());
      start = i + 1;
    }
  }
  const last = args.slice(start).trim();
  return last ? [...list, last] : list;
}
