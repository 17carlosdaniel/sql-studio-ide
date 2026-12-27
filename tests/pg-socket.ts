import net from "node:net";
import type { PGlite } from "@electric-sql/pglite";
/**
 * Serves one PGlite instance over the PostgreSQL wire protocol, so tests can
 * use the real "pg" driver without an installed server.
 */
export async function servePostgres(db: PGlite) {
  let chain = Promise.resolve();
  const server = net.createServer((socket) => {
    let pending = Buffer.alloc(0),
      started = false;
    socket.on("error", () => undefined);
    socket.on("data", (chunk) => {
      pending = Buffer.concat([pending, chunk]);
      for (;;) {
        // Every message but the first has a type byte before its length.
        const head = started ? 1 : 0;
        if (pending.length < head + 4) return;
        const size = head + pending.readInt32BE(head);
        if (pending.length < size) return;
        const message = pending.subarray(0, size);
        pending = pending.subarray(size);
        started = true;
        if (head && message[0] === 0x58) {
          socket.end();
          return;
        }
        chain = chain.then(async () => {
          const answer = await db.execProtocolRaw(new Uint8Array(message));
          if (!socket.destroyed) socket.write(answer);
        });
      }
    });
  });
  await new Promise<void>((r) => server.listen(0, "127.0.0.1", r));
  return {
    port: (server.address() as net.AddressInfo).port,
    close: () => new Promise((r) => server.close(r)),
  };
}
