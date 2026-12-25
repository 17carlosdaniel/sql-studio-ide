import { useState } from "react";
import { bridge, setBridgeToken } from "./bridge";
import { download } from "./Results";
export function Sync({
  pack,
  restore,
}: {
  pack: () => Promise<Blob>;
  restore: (blob: Blob) => Promise<void>;
}) {
  const [token, T] = useState(""),
    [name, N] = useState("meu-projeto"),
    [version, V] = useState<string | null>(null),
    [loaded, L] = useState(false),
    [busy, B] = useState(false),
    [message, M] = useState("");
  async function run(fn: () => Promise<void>) {
    B(true);
    M("");
    try {
      setBridgeToken(token);
      await fn();
    } catch (e) {
      M(String(e));
    } finally {
      B(false);
    }
  }
  const path = "/sync/" + encodeURIComponent(name);
  return (
    <details>
      <summary>Sincronização opcional</summary>
      <p>
        O serviço guarda uma cópia ZIP versionada no diretório SQL_STUDIO_DATA.
        Use uma pasta sincronizada entre dispositivos para compartilhar as
        cópias. Baixar restaura em outro projeto. Conflitos exigem uma nova
        leitura da versão atual.
      </p>
      <label>
        Token do serviço
        <input
          type="password"
          autoComplete="off"
          value={token}
          onChange={(e) => T(e.target.value)}
        />
      </label>
      <label>
        Nome da cópia
        <input
          pattern="[a-zA-Z0-9_-]{1,80}"
          value={name}
          onChange={(e) => {
            N(e.target.value);
            V(null);
            L(false);
          }}
        />
      </label>
      <div className="inline">
        <button
          disabled={busy || !token || !/^[a-zA-Z0-9_-]{1,80}$/.test(name)}
          onClick={() =>
            run(async () => {
              const r = await bridge(path);
              V(r.headers.get("ETag"));
              L(true);
              download(name + ".zip", await r.blob());
              M("Versão atual baixada. Você pode enviar as alterações.");
            })
          }
        >
          Baixar versão atual
        </button>
        <button
          disabled={busy || !token}
          onClick={() =>
            run(async () => {
              const r = await bridge(path);
              const blob = await r.blob();
              await restore(blob);
            })
          }
        >
          Restaurar versão atual
        </button>
        <button
          disabled={busy || !token || !/^[a-zA-Z0-9_-]{1,80}$/.test(name)}
          onClick={() =>
            run(async () => {
              const blob = await pack();
              const r = await bridge(path, {
                method: "PUT",
                headers: {
                  "Content-Type": "application/zip",
                  ...(loaded && version
                    ? { "If-Match": version }
                    : { "If-None-Match": "*" }),
                },
                body: blob,
              });
              V(r.headers.get("ETag"));
              L(true);
              M(
                "Cópia sincronizada. O serviço verificará esta versão antes do próximo envio.",
              );
            })
          }
        >
          Enviar cópia atual
        </button>
      </div>
      {busy && <p>Sincronizando…</p>}
      {message && <p role="status">{message}</p>}
    </details>
  );
}
