import { parseSync, loadModule } from "libpg-query";
import url from "libpg-query/wasm/libpg-query.wasm?url";
let init: Promise<void> | undefined;
export async function statements(sql: string) {
  await (init ??= fetch(url)
    .then((r) => r.arrayBuffer())
    .then((wasm) => loadModule({ wasm })));
  return parseSync(sql).stmts ?? [];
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
