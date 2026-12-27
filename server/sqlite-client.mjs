import { fork } from "node:child_process";
export function sqliteWorkerConnection(path, timeout = 30000) {
  const worker = fork(new URL("./sqlite-worker.mjs", import.meta.url), [path], {
    windowsHide: true,
    stdio: ["ignore", "ignore", "ignore", "ipc"],
    serialization: "advanced",
  });
  let sequence = 0,
    closed = false;
  const pending = new Map();
  function fail(error) {
    closed = true;
    for (const item of pending.values()) {
      clearTimeout(item.timer);
      item.reject(error);
    }
    pending.clear();
  }
  worker.on("error", fail);
  worker.on("exit", (code) =>
    fail(
      new Error(
        "SQLite encerrou. A próxima consulta reabre a conexão. Código " +
          code,
      ),
    ),
  );
  worker.on("message", (message) => {
    const item = pending.get(message.id);
    if (!item) return;
    pending.delete(message.id);
    clearTimeout(item.timer);
    if (message.error) item.reject(new Error(message.error));
    else item.resolve(message.value);
  });
  function stop() {
    return new Promise((resolve) => {
      if (worker.exitCode !== null || worker.signalCode !== null) {
        resolve();
        return;
      }
      worker.once("exit", resolve);
      worker.kill("SIGKILL");
    });
  }
  function request(data) {
    if (closed)
      return Promise.reject(
        new Error("SQLite indisponível. Tente novamente."),
      );
    const id = ++sequence;
    return new Promise((resolve, reject) => {
      const timer = setTimeout(() => {
        fail(
          new Error(
            "Tempo máximo SQLite excedido. A conexão foi encerrada para liberar o serviço.",
          ),
        );
        void stop();
      }, timeout);
      pending.set(id, { resolve, reject, timer });
      worker.send({ id, ...data }, (error) => {
        if (error) fail(error);
      });
    });
  }
  return {
    engine: "SQLite",
    get closed() {
      return closed;
    },
    transaction: () => request({ transaction: true }),
    /** SQLite has no remote cancel: ending the process rolls the file back. */
    cancel: async () => {
      if (!pending.size) return;
      fail(
        new Error(
          "Consulta interrompida. A transação aberta foi desfeita e a conexão será reaberta.",
        ),
      );
      await stop();
    },
    execute: (sql, params = []) => request({ sql, params }),
    close: async () => {
      try {
        if (!closed) await request({ close: true });
      } finally {
        await stop();
      }
    },
  };
}
