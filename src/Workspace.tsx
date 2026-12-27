import { saveLocal, removeLocal } from "./storage";
import { useState } from "react";
import { Sync } from "./Sync";
import { zipSync, unzipSync, strToU8, strFromU8 } from "fflate";
import { DatabaseAdapter } from "./database/adapter";
import { download } from "./Results";
import { seeds } from "./database/seeds";
export type Project = { id: string; seed: string; name: string };
export type Tab = { id: string; sql: string; name: string };
export type Entry = {
  sql: string;
  time: string;
  ms: number;
  status: string;
  message?: string;
  count?: number;
  folder?: string;
  star?: boolean;
  /** Name of the external connection. Absent for the project database. */
  origin?: string;
};
export function read<T>(k: string, def: T): T {
  try {
    return JSON.parse(localStorage.getItem(k) ?? "null") ?? def;
  } catch {
    return def;
  }
}
export function saveAll(tabs: Tab[]) {
  download(
    "scripts.zip",
    new Blob([
      new Uint8Array(
        zipSync(
          Object.fromEntries(
            tabs.map((t, i) => [
              i + 1 + "-" + t.name.replace(/[^\p{L}0-9_.-]/gu, "_"),
              strToU8(t.sql),
            ]),
          ),
        ),
      ),
    ]),
  );
}
export function Workspace({
  db,
  project,
  projects,
  prefix,
  switchTo,
}: {
  db: DatabaseAdapter;
  project: Project;
  projects: Project[];
  prefix: string;
  switchTo: (id: string) => void;
}) {
  const [name, set] = useState(project.name),
    [err, E] = useState(""),
    [busy, B] = useState(false);
  function store(list: Project[]) {
    saveLocal("studio.projects", JSON.stringify(list));
  }
  const keys = [
    "tabs",
    "active",
    "history",
    "snippets",
    "layout",
    "lessons",
    "prefs",
    "progress",
    "theme",
    "font",
    "safe",
    "docs",
  ];
  function snapshot() {
    const viewKeys = Object.keys(localStorage)
      .filter((k) => k.startsWith(prefix + "view."))
      .map((k) => k.slice(prefix.length));
    return {
      version: 1,
      name: project.name,
      seed: project.seed,
      settings: Object.fromEntries(
        [...keys, ...viewKeys].map((k) => [k, read(prefix + k, null)]),
      ),
    };
  }
  async function perform(fn: () => Promise<void>) {
    E("");
    B(true);
    try {
      if (await db.call("state")) throw Error("Finalize a transação primeiro.");
      await fn();
    } catch (e) {
      E(String(e));
    } finally {
      B(false);
    }
  }
  async function copy(
    data: ReturnType<typeof snapshot>,
    blob?: Blob,
    reset = false,
  ) {
    const settings = data.settings as Record<string, any>;
    if (
      data.version !== 1 ||
      typeof data.name !== "string" ||
      !settings ||
      !Array.isArray(settings.tabs) ||
      !settings.tabs.length ||
      settings.tabs.some(
        (t: any) =>
          !t || ["name", "id", "sql"].some((k) => typeof t[k] !== "string"),
      ) ||
      new Set(settings.tabs.map((t: any) => t.id)).size !== settings.tabs.length
    )
      throw Error("Projeto inválido.");
    if (!reset && blob === undefined) throw Error("Backup ausente.");
    const p = {
      id: crypto.randomUUID(),
      name: data.name + (reset ? " · inicial" : " · cópia"),
      seed: Object.hasOwn(seeds, data.seed) ? data.seed : "",
    };
    const d = new DatabaseAdapter();
    try {
      await d.call("open", { ...p, restore: blob });
    } finally {
      await d.close();
    }
    const base = "studio." + p.id + ".";
    if (!reset)
      for (const k of [
        ...keys,
        ...settings.tabs.map((t: Tab) => "view." + t.id),
      ])
        if (settings[k] != null)
          saveLocal(base + k, JSON.stringify(settings[k]));
    store([...projects, p]);
    switchTo(p.id);
  }
  async function pack() {
    if (await db.call("state"))
      throw Error("Finalize a transação antes de sincronizar.");
    const blob: Blob = await db.call("backup");
    return new Blob([
      new Uint8Array(
        zipSync(
          {
            "project.json": strToU8(JSON.stringify(snapshot())),
            "database.tar.gz": new Uint8Array(await blob.arrayBuffer()),
          },
          { level: 0 },
        ),
      ),
    ]);
  }
  async function restoreArchive(blob: Blob) {
    if (await db.call("state"))
      throw Error("Finalize a transação antes de restaurar.");
    const archive = unzipSync(new Uint8Array(await blob.arrayBuffer()), {
      filter: (f) =>
        ["project.json", "database.tar.gz"].includes(f.name) &&
        f.originalSize < 512 * 1024 * 1024,
    });
    if (!archive["project.json"] || !archive["database.tar.gz"])
      throw Error("Projeto ZIP incompleto.");
    await copy(
      JSON.parse(strFromU8(archive["project.json"])),
      new Blob([new Uint8Array(archive["database.tar.gz"])]),
    );
  }
  return (
    <>
      <Sync pack={pack} restore={restoreArchive} />
      <label>
        Nome do projeto
        <input value={name} onChange={(e) => set(e.target.value)} />
      </label>
      <div className="inline">
        <button
          disabled={busy || !name.trim()}
          onClick={() =>
            void perform(async () => {
              store(
                projects.map((p) =>
                  p.id === project.id ? { ...p, name: name.trim() } : p,
                ),
              );
              switchTo(project.id);
            })
          }
        >
          Renomear
        </button>
        <button
          disabled={busy}
          onClick={() =>
            void perform(async () => copy(snapshot(), await db.call("backup")))
          }
        >
          Duplicar
        </button>
        {project.seed && (
          <button
            disabled={busy}
            onClick={() =>
              void perform(() => copy(snapshot(), undefined, true))
            }
          >
            Restaurar modelo em nova cópia
          </button>
        )}
        <button
          disabled={busy}
          onClick={() =>
            void perform(async () => {
              const backup: Blob = await db.call("backup");
              const archive = zipSync(
                {
                  "project.json": strToU8(JSON.stringify(snapshot())),
                  "database.tar.gz": new Uint8Array(await backup.arrayBuffer()),
                },
                { level: 0 },
              );
              download(
                project.name + ".zip",
                new Blob([new Uint8Array(archive)]),
              );
            })
          }
        >
          Exportar projeto
        </button>
      </div>
      <label>
        Importar projeto ZIP
        <input
          disabled={busy}
          type="file"
          accept=".zip"
          onChange={(e) => {
            const f = e.target.files?.[0];
            if (f)
              void perform(async () => {
                const archive = unzipSync(
                  new Uint8Array(await f.arrayBuffer()),
                  {
                    filter: (f) =>
                      ["project.json", "database.tar.gz"].includes(f.name) &&
                      f.originalSize < 512 * 1024 * 1024,
                  },
                );
                if (!archive["database.tar.gz"] || !archive["project.json"])
                  throw Error("Arquivo incompleto.");
                await copy(
                  JSON.parse(strFromU8(archive["project.json"])),
                  new Blob([new Uint8Array(archive["database.tar.gz"])]),
                );
              });
          }}
        />
      </label>
      <p>
        O ZIP inclui banco, scripts, histórico, preferências e progresso. A
        importação cria outro projeto.
      </p>
      <button
        disabled={busy || projects.length < 2}
        onClick={() => {
          if (
            confirm(
              "Excluir definitivamente o projeto " +
                project.name +
                " com seus dados e scripts?",
            )
          )
            void perform(async () => {
              const rest = projects.filter((p) => p.id !== project.id);
              await db.close();
              const original = "/pglite/studio-" + project.id;
              const databases = await indexedDB.databases();
              for (const entry of databases) {
                if (
                  entry.name === original ||
                  entry.name?.startsWith(original + "-recovery-")
                ) {
                  await new Promise<void>((resolve, reject) => {
                    const request = indexedDB.deleteDatabase(entry.name!);
                    request.onsuccess = () => resolve();
                    request.onerror = () => reject(request.error);
                    request.onblocked = () =>
                      reject(
                        new Error(
                          "Feche outras janelas deste projeto para excluir todos os dados.",
                        ),
                      );
                  });
                }
              }
              store(rest);
              for (const k of Object.keys(localStorage))
                if (k.startsWith(prefix)) removeLocal(k);
              switchTo(rest[0].id);
            });
        }}
      >
        Excluir projeto
      </button>
      {projects.length === 1 && (
        <small>Crie outro projeto antes de excluir o último.</small>
      )}
      {busy && <p role="status">Processando projeto…</p>}
      {err && <p role="alert">{err}</p>}
    </>
  );
}
export function Log({
  entries,
  change,
  open,
  run,
}: {
  entries: Entry[];
  change: (a: Entry[]) => void;
  open: (s: string) => void;
  run: (s: string) => void;
}) {
  const [text, F] = useState(""),
    [star, S] = useState(false);
  const filtered = entries.filter(
    (h) =>
      (!star || h.star) &&
      [h.sql, h.status, h.folder, h.message, h.origin]
        .join(" ")
        .toLowerCase()
        .includes(text.toLowerCase()),
  );
  return (
    <div className="scroll">
      <div className="inline">
        <input
          placeholder="SQL, erro ou coleção"
          value={text}
          onChange={(e) => F(e.target.value)}
        />
        <label>
          <input
            type="checkbox"
            checked={star}
            onChange={(e) => S(e.target.checked)}
          />{" "}
          Favoritos
        </label>
        <button
          onClick={() =>
            download("historico.json", JSON.stringify(filtered, null, 2))
          }
        >
          Exportar
        </button>
        <button
          onClick={() => {
            if (confirm("Limpar todo o histórico deste projeto?")) change([]);
          }}
        >
          Limpar histórico
        </button>
      </div>
      {!filtered.length && <p>Nenhuma consulta encontrada.</p>}
      {filtered.map((h, i) => {
        function update(patch: Partial<Entry>) {
          change(entries.map((e) => (e === h ? { ...h, ...patch } : e)));
        }
        return (
          <div key={i} className="logrow">
            <button className="history" onClick={() => open(h.sql)}>
              <code>{h.sql}</code>
            </button>
            <small>
              {h.time} · {h.ms.toFixed(0)} ms · {h.message || h.status} ·{" "}
              {h.count ?? "–"} linhas
              {h.origin && " · " + h.origin}
            </small>
            <button
              aria-label="Favoritar"
              onClick={() => update({ star: !h.star })}
            >
              {h.star ? "★" : "☆"}
            </button>
            <button
              onClick={() => {
                const folder = prompt("Coleção", h.folder);
                if (folder !== null) update({ folder });
              }}
            >
              {h.folder || "Coleção"}
            </button>
            <button onClick={() => run(h.sql)}>Executar novamente</button>
            <button onClick={() => change(entries.filter((e) => e !== h))}>
              Excluir
            </button>
          </div>
        );
      })}
    </div>
  );
}
