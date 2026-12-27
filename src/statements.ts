import { hasSqlDetails, parseSync, loadModule, scanSync } from "libpg-query";
import url from "libpg-query/wasm/libpg-query.wasm?url";
let init: Promise<void> | undefined;
function load() {
  return (init ??= fetch(url)
    .then((r) => r.arrayBuffer())
    .then((wasm) => loadModule({ wasm })));
}
export async function statements(sql: string) {
  await load();
  return parseSync(sql).stmts ?? [];
}
export async function tokens(sql: string) {
  await load();
  return scanSync(sql).tokens ?? [];
}
/** Parses without executing. Returns the offset in code points, from zero. */
export async function syntaxError(sql: string) {
  if (!sql.trim()) return;
  await load();
  try {
    parseSync(sql);
  } catch (e) {
    return {
      message: e instanceof Error ? e.message : String(e),
      position: hasSqlDetails(e) ? (e.sqlDetails?.cursorPosition ?? 0) : 0,
    };
  }
}
export async function currentStatement(sql: string, offset: number) {
  const raw = await statements(sql),
    bytes = new TextEncoder().encode(sql),
    pos = new TextEncoder().encode(sql.slice(0, offset)).length;
  const stmt =
    raw.find(
      (s) => pos <= (s.stmt_location || 0) + (s.stmt_len || bytes.length),
    ) ?? raw.at(-1);
  return stmt
    ? new TextDecoder().decode(
        bytes.slice(
          stmt.stmt_location || 0,
          stmt.stmt_len ? (stmt.stmt_location || 0) + stmt.stmt_len : undefined,
        ),
      )
    : sql;
}
