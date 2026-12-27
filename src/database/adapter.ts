import { read } from "../Workspace";
import { saveLocal, flushStorage } from "../storage";
type Project = { id: string; seed?: string; restore?: Blob };
export class DatabaseAdapter {
  private worker!: Worker;
  private seq = 0;
  private closed = false;
  private project?: Project;
  private requests = new Map<
    number,
    { resolve: (v: any) => void; reject: (e: Error) => void }
  >();
  constructor() {
    this.spawn();
  }
  private spawn() {
    this.closed = false;
    this.worker = new Worker(new URL("./worker.ts", import.meta.url), {
      type: "module",
    });
    this.worker.onmessage = ({ data }) => {
      const request = this.requests.get(data.seq);
      this.requests.delete(data.seq);
      if (data.error)
        request?.reject(
          Object.assign(new Error(data.error.message), data.error),
        );
      else request?.resolve(data.value);
    };
    this.worker.onerror = (e) => {
      this.closed = true;
      for (const request of this.requests.values())
        request.reject(new Error(e.message || "Falha no worker"));
      this.requests.clear();
    };
  }
  private send<T>(action: string, data?: unknown): Promise<T> {
    if (this.closed)
      return Promise.reject(new Error("Banco encerrado. Reabra o projeto."));
    const seq = ++this.seq;
    return new Promise((resolve, reject) => {
      this.requests.set(seq, { resolve, reject });
      try {
        this.worker.postMessage({ seq, action, data });
      } catch (e) {
        this.requests.delete(seq);
        reject(e);
      }
    });
  }
  call<T = any>(action: string, data?: unknown): Promise<T> {
    if (action === "open") {
      const project = data as Project;
      this.project = project;
      return this.send(action, {
        ...project,
        lockId: project.id,
        id: read<string>("studio." + project.id + ".physical", project.id),
      });
    }
    return this.send(action, data);
  }
  private restart() {
    this.worker.terminate();
    for (const request of this.requests.values())
      request.reject(
        Object.assign(
          new Error("Execução interrompida para recuperar o banco."),
          { code: "57014" },
        ),
      );
    this.requests.clear();
    this.spawn();
  }
  /** Stops a read-only query. The persisted database is opened again as is. */
  async reopen() {
    if (!this.project) throw Error("Banco sem projeto persistente.");
    this.restart();
    await this.call("open", this.project);
  }
  async restoreCheckpoint(backup: Blob) {
    if (!this.project) throw Error("Banco sem projeto persistente.");
    this.restart();
    const physical = this.project.id + "-recovery-" + crypto.randomUUID();
    try {
      await this.send("open", {
        ...this.project,
        lockId: this.project.id,
        id: physical,
        restore: backup,
      });
      saveLocal(
        "studio." + this.project.id + ".physical",
        JSON.stringify(physical),
      );
      await flushStorage();
    } catch (e) {
      this.worker.terminate();
      this.closed = true;
      throw e;
    }
  }
  abort() {
    this.closed = true;
    this.worker.terminate();
    for (const request of this.requests.values())
      request.reject(
        Object.assign(
          new Error("Tentativa interrompida. O banco isolado foi descartado."),
          { code: "57014" },
        ),
      );
    this.requests.clear();
  }
  async close() {
    try {
      if (!this.closed) await this.send("close");
    } finally {
      this.closed = true;
      this.worker.terminate();
      for (const request of this.requests.values())
        request.reject(new Error("Banco encerrado."));
      this.requests.clear();
    }
  }
}
