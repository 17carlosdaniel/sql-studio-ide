import { test, expect } from "@playwright/test";
import { mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { startBridge } from "../../server/index.mjs";
test("console executa SQLite real e não fabrica resposta IA", async ({
  page,
}) => {
  const root = await mkdtemp(join(tmpdir(), "studio-ui-"));
  const service = await startBridge({
    root,
    port: 4180,
    token: "integration-token",
  });
  try {
    await page.goto("/");
    await expect(page.getByText("5 registros")).toBeVisible({ timeout: 30000 });
    await page.getByRole("button", { name: "Banco", exact: true }).click();
    await page
      .getByRole("button", { name: "Conexões e IA", exact: true })
      .click();
    await page.getByLabel("Token da sessão").fill(service.token);
    await page.getByRole("button", { name: "Conectar ao serviço" }).click();
    await expect(page.getByLabel("Conexão", { exact: true })).toContainText(
      "SQLite local persistente",
    );
    await page
      .getByLabel("SQL da conexão")
      .fill(
        "CREATE TABLE notas(id INTEGER PRIMARY KEY, texto TEXT); INSERT INTO notas VALUES(1,'ação; teste'); SELECT texto FROM notas;",
      );
    page.once("dialog", (d) => d.accept());
    await page.getByRole("button", { name: "Executar na conexão" }).click();
    await page.getByLabel("Resultado da instrução").selectOption("2");
    await expect(page.getByRole("cell", { name: "ação; teste" })).toBeVisible();
    await page
      .getByLabel("Autorizar envio desta pergunta ao provedor configurado")
      .check();
    await page
      .getByRole("button", { name: "Consultar IA", exact: true })
      .click();
    await expect(
      page.getByRole("alert").filter({ hasText: "Configure" }),
    ).toBeVisible();
    await page.getByRole("button", { name: "Fechar", exact: true }).click();
    await page.getByRole("button", { name: "Arquivo", exact: true }).click();
    await page
      .getByRole("button", { name: "Gerenciar projeto", exact: true })
      .click();
    await page.getByText("Sincronização opcional", { exact: true }).click();
    await page.getByLabel("Token do serviço").fill(service.token);
    await page.getByRole("button", { name: "Enviar cópia atual" }).click();
    await expect(page.getByText(/Cópia sincronizada/)).toBeVisible({
      timeout: 20000,
    });
    const downloaded = page.waitForEvent("download");
    await page.getByRole("button", { name: "Baixar versão atual" }).click();
    expect((await downloaded).suggestedFilename()).toBe("meu-projeto.zip");
    await page.getByRole("button", { name: "Restaurar versão atual" }).click();
    await expect(
      page.getByLabel("Banco ativo").locator("option:checked"),
    ).toHaveText("Loja virtual · cópia", { timeout: 20000 });
    await expect(
      page.locator("summary", { hasText: "clientes" }),
    ).toBeVisible();
  } finally {
    await service.close();
    await rm(root, { recursive: true, force: true });
  }
});
test("explorador, editor e resultados trabalham na conexão externa", async ({
  page,
}) => {
  const root = await mkdtemp(join(tmpdir(), "studio-ui-"));
  const service = await startBridge({ root, port: 4180, token: "ide-token" });
  const messages: string[] = [];
  page.on("dialog", (d) => {
    messages.push(d.message());
    void d.accept();
  });
  const load = async (name: string, sql: string) => {
    await page
      .locator('input[type=file][accept=".sql,.txt"]')
      .setInputFiles({ name, mimeType: "text/plain", buffer: Buffer.from(sql) });
    await expect(page.getByRole("button", { name, exact: true })).toBeVisible();
  };
  const run = () =>
    page.getByRole("button", { name: "Executar", exact: true }).click();
  const table = (name: string) =>
    page.locator(".tree-table > summary", { hasText: name });
  try {
    await page.goto("/");
    await expect(page.getByText("5 registros")).toBeVisible({ timeout: 30000 });
    await page.getByRole("button", { name: "Banco", exact: true }).click();
    await page
      .getByRole("button", { name: "Conexões e IA", exact: true })
      .click();
    await page.getByLabel("Token da sessão").fill(service.token);
    await page.getByRole("button", { name: "Conectar ao serviço" }).click();
    await page
      .getByRole("button", { name: "Usar no explorador e no editor" })
      .click();
    const active = page.getByLabel("Banco ativo");
    await expect(active.locator("option:checked")).toHaveText(
      "SQLite local persistente",
    );
    await expect(table("clientes")).toHaveCount(0);
    await load(
      "criar.sql",
      "CREATE TABLE autores(id INTEGER PRIMARY KEY, nome TEXT);\nCREATE TABLE livros(id INTEGER PRIMARY KEY, titulo TEXT, autor INT REFERENCES autores(id));\nINSERT INTO autores VALUES(1,'Lia'),(2,'Rui');",
    );
    await run();
    await expect(table("livros")).toBeVisible();
    expect(messages).toHaveLength(1);
    expect(messages[0]).toContain("SQLite local persistente");
    // Reading needs no confirmation.
    await table("autores").click();
    await expect(page.getByRole("cell", { name: "Rui" })).toBeVisible();
    await load("dialeto.sql", "SELECT sqlite_version() || '!' AS [versão];");
    await run();
    await expect(page.getByRole("cell", { name: /^3\..*!$/ })).toBeVisible();
    await load("erro.sql", "SELECT * FROM autoress;");
    await run();
    await expect(page.locator("pre.error")).toContainText(
      "no such table: autoress",
    );
    expect(messages).toHaveLength(1);
    await page.getByRole("button", { name: "Relações", exact: true }).last().click();
    await expect(page.locator(".react-flow__node")).toHaveCount(2);
    await expect(page.getByRole("button", { name: "Gerar vínculo" })).toHaveCount(0);
    await page.getByRole("button", { name: "Banco", exact: true }).click();
    await expect(
      page.getByRole("button", { name: "Criar tabela", exact: true }),
    ).toHaveCount(0);
    await page.keyboard.press("Escape");
    await page.getByRole("button", { name: "Banco", exact: true }).click();
    // An open transaction keeps the connection until the user decides.
    await page.getByRole("button", { name: "BEGIN", exact: true }).click();
    await expect(page.getByText("Transação aberta")).toBeVisible();
    await active.selectOption("loja");
    await expect(page.locator("pre.error")).toContainText("transação aberta");
    await expect(active).toHaveValue("ext:sqlite-local");
    await page.getByRole("button", { name: "Desfazer transação" }).click();
    await expect(page.getByText("Transação aberta")).toHaveCount(0);
    await table("autores").click({ button: "right" });
    await page.getByRole("menuitem", { name: "Excluir" }).click();
    await expect(table("autores")).toHaveCount(0);
    expect(messages).toHaveLength(2);
    await active.selectOption("loja");
    await expect(table("clientes")).toBeVisible();
    await expect(table("livros")).toHaveCount(0);
    await load("volta.sql", "SELECT count(*) AS n FROM clientes;");
    await run();
    await expect(page.getByText("1 registros")).toBeVisible();
  } finally {
    await service.close();
    await rm(root, { recursive: true, force: true });
  }
});
