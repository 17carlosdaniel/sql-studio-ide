import http from "node:http";
import { randomBytes, createHash, timingSafeEqual } from "node:crypto";
import { mkdir, readFile, writeFile, rename } from "node:fs/promises";
import { resolve, join } from "node:path";
import { pathToFileURL } from "node:url";
import { connect } from "./connectors.mjs";
import { sqliteWorkerConnection } from "./sqlite-client.mjs";
const redact = (s) =>
  s?.replace(/(password|pwd)\s*=\s*[^;\s]+/gi, "$1=[redigido]");
/** Binary cells become hexadecimal text instead of a list of bytes. */
const readable = (results) =>
  results.map((r) => ({
    ...r,
    rows: r.rows.map((row) =>
      row.map((v) =>
        v instanceof Uint8Array ? "0x" + Buffer.from(v).toString("hex") : v,
      ),
    ),
  }));
const json = (v) =>
  JSON.stringify(v, (_k, value) =>
    typeof value === "bigint" ? String(value) : value,
  );
async function body(req, max = 1024 * 1024) {
  const chunks = [];
  let size = 0;
  for await (const c of req) {
    size += c.length;
    if (size > max) throw Error("Conteúdo excede o limite.");
    chunks.push(c);
  }
  return Buffer.concat(chunks);
}
export async function startBridge({
  port = 4180,
  root = resolve("bridge-data"),
  config = {},
  token = randomBytes(32).toString("hex"),
  origins = [
    "http://127.0.0.1:4173",
    "http://localhost:4173",
    "http://127.0.0.1:5173",
    "tauri://localhost",
    "http://tauri.localhost",
    "https://tauri.localhost",
  ],
} = {}) {
  await mkdir(root, { recursive: true });
  const connections = new Map();
  let queue = Promise.resolve();
  const openSqlite = () =>
    sqliteWorkerConnection(join(root, "training.sqlite"));
  connections.set("sqlite-local", openSqlite());
  const profiles = config.connections ?? {};
  function known(id) {
    if (id !== "sqlite-local" && !Object.hasOwn(profiles, id))
      throw Error("Perfil desconhecido.");
    return id;
  }
  /** Reuses the open connection and replaces one that was dropped. */
  async function clientFor(id) {
    const current = connections.get(known(id));
    if (current && !current.closed) return current;
    connections.delete(id);
    const client =
      id === "sqlite-local" ? openSqlite() : await connect(profiles[id]);
    connections.set(id, client);
    return client;
  }
  const handle = async (req, res) => {
    const origin = req.headers.origin;
    if (origin && !origins.includes(origin)) {
      res.writeHead(403).end();
      return;
    }
    if (origin) res.setHeader("Access-Control-Allow-Origin", origin);
    res.setHeader("Vary", "Origin");
    res.setHeader("Cache-Control", "no-store");
    res.setHeader("Access-Control-Allow-Private-Network", "true");
    res.setHeader(
      "Access-Control-Allow-Headers",
      "Authorization,Content-Type,If-Match,If-None-Match",
    );
    res.setHeader("Access-Control-Allow-Methods", "GET,POST,PUT,OPTIONS");
    res.setHeader("Access-Control-Expose-Headers", "ETag");
    if (req.method === "OPTIONS") {
      res.writeHead(204).end();
      return;
    }
    const auth = Buffer.from(req.headers.authorization ?? ""),
      expected = Buffer.from("Bearer " + token);
    if (auth.length !== expected.length || !timingSafeEqual(auth, expected)) {
      res.writeHead(401).end();
      return;
    }
    function send(code, value) {
      res.writeHead(code, { "Content-Type": "application/json;charset=utf-8" });
      res.end(json(value));
    }
    try {
      const path = new URL(req.url, "http://localhost").pathname;
      if (path === "/profiles" && req.method === "GET") {
        send(200, [
          {
            id: "sqlite-local",
            name: "SQLite local persistente",
            engine: "SQLite",
          },
          ...Object.entries(profiles).map(([id, p]) => ({
            id,
            name: p.name ?? id,
            engine: p.engine,
          })),
        ]);
        return;
      }
      if (path === "/query" && req.method === "POST") {
        const data = JSON.parse((await body(req)).toString());
        if (
          typeof data.sql !== "string" ||
          !data.sql.trim() ||
          data.sql.length > 200000
        )
          throw Error("SQL inválido.");
        if (!Array.isArray(data.params ?? []))
          throw Error("Parâmetros inválidos.");
        const client = await clientFor(data.profile),
          start = performance.now(),
          results = readable(await client.execute(data.sql, data.params)),
          ms = performance.now() - start;
        send(200, {
          engine: client.engine,
          results,
          ms,
          transaction: await client.transaction(),
        });
        return;
      }
      if (path === "/state" && req.method === "POST") {
        const data = JSON.parse((await body(req)).toString());
        const client = await clientFor(data.profile);
        send(200, { transaction: await client.transaction() });
        return;
      }
      if (path === "/cancel" && req.method === "POST") {
        const data = JSON.parse((await body(req)).toString());
        await connections.get(known(data.profile))?.cancel();
        send(200, { requested: true });
        return;
      }
      if (path === "/ai" && req.method === "POST") {
        if (!config.ai)
          throw Error("Configure o provedor de IA no serviço local.");
        const data = JSON.parse((await body(req)).toString());
        if (
          data.consent !== true ||
          typeof data.prompt !== "string" ||
          data.prompt.length > 100000
        )
          throw Error("Confirme o envio do conteúdo ao provedor.");
        const endpoint = new URL(config.ai.url);
        if (
          endpoint.protocol !== "https:" &&
          !(
            endpoint.protocol === "http:" &&
            ["127.0.0.1", "localhost", "[::1]"].includes(endpoint.hostname)
          )
        )
          throw Error("IA exige HTTPS ou um serviço local.");
        const response = await fetch(endpoint, {
          method: "POST",
          redirect: "error",
          signal: AbortSignal.timeout(90000),
          headers: {
            "Content-Type": "application/json",
            ...(config.ai.apiKey
              ? { Authorization: "Bearer " + config.ai.apiKey }
              : {}),
          },
          body: json({
            model: config.ai.model,
            messages: [
              {
                role: "system",
                content:
                  "Ensine SQL em português. Explique o raciocínio e riscos de mudanças. Não afirme ter executado comandos.",
              },
              { role: "user", content: data.prompt },
            ],
            stream: false,
          }),
        });
        if (!response.ok)
          throw Error("O provedor de IA retornou HTTP " + response.status);
        const answer = await response.json();
        const content = answer.choices?.[0]?.message?.content;
        if (typeof content !== "string")
          throw Error("Resposta incompatível com chat completions.");
        send(200, { answer: content });
        return;
      }
      const match = path.match(/^\/sync\/([a-zA-Z0-9_-]{1,80})$/);
      if (match) {
        const path = join(root, "sync-" + match[1] + ".zip");
        let previous;
        try {
          previous = await readFile(path);
        } catch (e) {
          if (e.code !== "ENOENT") throw e;
        }
        const etag = previous
          ? '"' + createHash("sha256").update(previous).digest("hex") + '"'
          : null;
        if (req.method === "GET") {
          if (!previous) {
            send(404, { error: "Nenhuma versão sincronizada." });
            return;
          }
          res.writeHead(200, { "Content-Type": "application/zip", ETag: etag });
          res.end(previous);
          return;
        }
        if (req.method === "PUT") {
          if (
            (previous && req.headers["if-match"] !== etag) ||
            (!previous && req.headers["if-none-match"] !== "*")
          ) {
            send(409, {
              error: "Versão alterada. Baixe a versão atual antes de enviar.",
            });
            return;
          }
          const zip = await body(req, 64 * 1024 * 1024);
          if (zip.length < 4 || zip.readUInt32LE(0) !== 0x04034b50)
            throw Error("Envie um projeto ZIP válido.");
          const tmp = path + ".tmp";
          await writeFile(tmp, zip);
          await rename(tmp, path);
          res.setHeader(
            "ETag",
            '"' + createHash("sha256").update(zip).digest("hex") + '"',
          );
          send(200, { saved: true });
          return;
        }
      }
      send(404, { error: "Rota desconhecida." });
    } catch (e) {
      send(400, {
        error: redact(e.message) || e.code || "Falha no serviço",
        code: typeof e.code === "string" ? e.code : undefined,
        position: e.position,
        detail: redact(e.detail),
        hint: redact(e.hint),
      });
    }
  };
  const server = http.createServer((req, res) => {
    // Requests run one at a time. A cancel must not wait for its own query.
    if (new URL(req.url, "http://localhost").pathname === "/cancel") {
      void handle(req, res).catch(() => {
        if (!res.writableEnded) res.writeHead(500).end();
      });
      return;
    }
    queue = queue
      .then(() => handle(req, res))
      .catch(() => {
        if (!res.writableEnded) res.writeHead(500).end();
      });
  });
  server.requestTimeout = 120000;
  await new Promise((resolve, reject) => {
    server.once("error", reject);
    server.listen(port, "127.0.0.1", resolve);
  });
  return {
    port: server.address().port,
    token,
    close: async () => {
      server.closeAllConnections();
      await new Promise((r) => server.close(r));
      await queue;
      for (const c of connections.values()) await c.close();
    },
  };
}
if (
  process.argv[1] &&
  import.meta.url === pathToFileURL(resolve(process.argv[1])).href
) {
  const config = process.env.SQL_STUDIO_CONFIG
    ? JSON.parse(await readFile(process.env.SQL_STUDIO_CONFIG, "utf8"))
    : {};
  const bridge = await startBridge({
    config,
    port: Number(process.env.SQL_STUDIO_PORT ?? 4180),
    root: process.env.SQL_STUDIO_DATA ?? resolve("bridge-data"),
  });
  console.log("Serviço local SQL Studio · http://127.0.0.1:" + bridge.port);
  console.log("Token temporário da sessão · " + bridge.token);
  console.log(
    "Configure credenciais no arquivo SQL_STUDIO_CONFIG. O token muda a cada inicialização.",
  );
}
