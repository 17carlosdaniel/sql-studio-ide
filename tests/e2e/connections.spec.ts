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
