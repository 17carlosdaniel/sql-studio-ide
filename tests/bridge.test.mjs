import { test } from "node:test";
import assert from "node:assert/strict";
import { mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import http from "node:http";
import { startBridge } from "../server/index.mjs";
import { sqliteConnection } from "../server/connectors.mjs";
import { sqliteWorkerConnection } from "../server/sqlite-client.mjs";
import { zipSync } from "fflate";
test("SQLite interrompe consulta longa e libera o serviço", async () => {
  const client = sqliteWorkerConnection(":memory:", 1000);
  try {
    await assert.rejects(
      client.execute(
        "WITH RECURSIVE n(x) AS (VALUES(1) UNION ALL SELECT x+1 FROM n) SELECT SUM(x) FROM n",
      ),
      /Tempo máximo/,
    );
  } finally {
    await client.close();
  }
});
test("SQLite real, scripts nativos, nulos, duplicatas, transações e persistência", async () => {
  const root = await mkdtemp(join(tmpdir(), "sql-studio-"));
  const path = join(root, "test.sqlite");
  let db = sqliteConnection(path);
  try {
    await db.execute(
      "CREATE TABLE coisas(id INTEGER PRIMARY KEY, nome TEXT); INSERT INTO coisas VALUES(1,'a;b'); -- ;\nSELECT id AS x,nome AS x,NULL AS n FROM coisas;",
    );
    const r = await db.execute(
      "SELECT id AS x,nome AS x,NULL AS n FROM coisas;",
    );
    assert.deepEqual(
      r[0].fields.map((f) => f.name),
      ["x", "x", "n"],
    );
    assert.equal(r[0].rows[0][1], "a;b");
    assert.equal(r[0].rows[0][2], null);
    await db.execute("BEGIN;UPDATE coisas SET nome='teste';ROLLBACK;");
    assert.equal(
      (await db.execute("SELECT nome FROM coisas"))[0].rows[0][0],
      "a;b",
    );
    await db.execute(
      "CREATE TRIGGER copiar AFTER INSERT ON coisas BEGIN UPDATE coisas SET nome=upper(NEW.nome) WHERE id=NEW.id; END; INSERT INTO coisas VALUES(2,'sol'); SELECT nome FROM coisas WHERE id=2;",
    );
    db.close();
    db = sqliteConnection(path);
    assert.equal(
      (await db.execute("SELECT nome FROM coisas WHERE id=?", [2]))[0]
        .rows[0][0],
      "SOL",
    );
  } finally {
    db.close();
    await rm(root, { recursive: true, force: true });
  }
});
test("serviço exige token e origem, executa SQLite, rejeita conflito, IA sem provedor configurado", async () => {
  const root = await mkdtemp(join(tmpdir(), "studio-bridge-"));
  const service = await startBridge({ root, port: 0, token: "test-token" });
  const base = "http://127.0.0.1:" + service.port,
    headers = {
      Authorization: "Bearer test-token",
      Origin: "http://127.0.0.1:4173",
      "Content-Type": "application/json",
    };
  try {
    assert.equal((await fetch(base + "/profiles")).status, 401);
    assert.equal(
      (
        await fetch(base + "/profiles", {
          headers: { ...headers, Origin: "https://unknown.invalid" },
        })
      ).status,
      403,
    );
    assert.equal(
      (await (await fetch(base + "/profiles", { headers })).json())[0].engine,
      "SQLite",
    );
    const query = await fetch(base + "/query", {
      method: "POST",
      headers,
      body: JSON.stringify({
        profile: "sqlite-local",
        sql: "SELECT sqlite_version() AS version",
      }),
    });
    assert.equal(query.status, 200);
    assert.match((await query.json()).results[0].rows[0][0], /^3\./);
    const archive = zipSync({ "project.json": new TextEncoder().encode("{}") });
    let r = await fetch(base + "/sync/test", {
      method: "PUT",
      headers: { ...headers, "If-None-Match": "*" },
      body: archive,
    });
    assert.equal(r.status, 200);
    const tag = r.headers.get("etag");
    assert.equal(
      (
        await fetch(base + "/sync/test", {
          method: "PUT",
          headers: { ...headers, "If-None-Match": "*" },
          body: archive,
        })
      ).status,
      409,
    );
    assert.equal(
      (
        await fetch(base + "/sync/test", {
          method: "PUT",
          headers: { ...headers, "If-Match": tag },
          body: archive,
        })
      ).status,
      200,
    );
    assert.deepEqual(
      new Uint8Array(
        await (await fetch(base + "/sync/test", { headers })).arrayBuffer(),
      ),
      archive,
    );
    r = await fetch(base + "/ai", {
      method: "POST",
      headers,
      body: JSON.stringify({ consent: true, prompt: "Explique SELECT" }),
    });
    assert.equal(r.status, 400);
    assert.match((await r.json()).error, /Configure/);
  } finally {
    await service.close();
    await rm(root, { recursive: true, force: true });
  }
});
test("integração IA encaminha somente texto autorizado a endpoint compatível", async () => {
  const provider = http.createServer(async (req, res) => {
    const chunks = [];
    for await (const c of req) chunks.push(c);
    const body = JSON.parse(Buffer.concat(chunks));
    assert.equal(body.messages[1].content, "Explique SELECT");
    res.setHeader("Content-Type", "application/json");
    res.end(
      JSON.stringify({
        choices: [
          { message: { content: "Resposta controlada do provedor de teste" } },
        ],
      }),
    );
  });
  await new Promise((r) => provider.listen(0, "127.0.0.1", r));
  const root = await mkdtemp(join(tmpdir(), "studio-ai-"));
  const service = await startBridge({
    root,
    port: 0,
    token: "token",
    config: {
      ai: {
        url: "http://127.0.0.1:" + provider.address().port,
        model: "contract-test",
      },
    },
  });
  try {
    const url = "http://127.0.0.1:" + service.port + "/ai";
    const headers = {
      Authorization: "Bearer token",
      "Content-Type": "application/json",
    };
    assert.equal(
      (
        await fetch(url, {
          method: "POST",
          headers,
          body: JSON.stringify({ prompt: "Explique SELECT" }),
        })
      ).status,
      400,
    );
    const r = await fetch(url, {
      method: "POST",
      headers,
      body: JSON.stringify({ consent: true, prompt: "Explique SELECT" }),
    });
    assert.equal(
      (await r.json()).answer,
      "Resposta controlada do provedor de teste",
    );
  } finally {
    await service.close();
    provider.closeAllConnections();
    await new Promise((r) => provider.close(r));
    await rm(root, { recursive: true, force: true });
  }
});
