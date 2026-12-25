import { test, expect } from "@playwright/test";
test("editor contextual, diagrama, exercício isolado e backup restaurável", async ({
  page,
}, info) => {
  await page.goto("/");
  await expect(page.getByText("5 registros")).toBeVisible({ timeout: 30000 });
  await page
    .getByRole("button", { name: "Relações", exact: true })
    .last()
    .click();
  await expect(page.locator(".react-flow__node")).toHaveCount(8);
  await expect(page.locator(".react-flow__edge")).toHaveCount(7);
  await page.getByRole("button", { name: "Ajuda", exact: true }).click();
  await page.getByRole("button", { name: "Exercícios", exact: true }).click();
  await page
    .getByLabel("Solução SQL")
    .fill("SELECT id FROM pedidos WHERE total > 100 ORDER BY 1");
  await page.getByRole("button", { name: "Verificar solução" }).click();
  await expect(
    page.getByRole("status").filter({ hasText: "Correto." }),
  ).toBeVisible({ timeout: 20000 });
  await page.getByLabel("Fechar", { exact: true }).click();
  const file = page.locator("input[type=file]").first();
  await file.setInputFiles({
    name: "multi.sql",
    mimeType: "text/plain",
    buffer: Buffer.from("SELECT 'um;dois' AS valor;\nSELECT 89 AS outro;"),
  });
  await page.getByRole("button", { name: "Consulta", exact: true }).click();
  await page.getByRole("button", { name: "Executar instrução atual" }).click();
  await expect(page.getByRole("cell", { name: "um;dois" })).toBeVisible();
  await expect(page.getByLabel("Resultado da instrução")).toHaveCount(0);
  await page.getByRole("button", { name: "Arquivo", exact: true }).click();
  const dl = page.waitForEvent("download");
  await page
    .getByRole("button", { name: "Backup do banco", exact: true })
    .click();
  const path = info.outputPath("loja.tar.gz");
  await (await dl).saveAs(path);
  await page.locator("input[type=file]").last().setInputFiles(path);
  await page.getByLabel("Nome", { exact: true }).fill("Cópia");
  await page.getByRole("button", { name: "Criar banco" }).click();
  await expect(
    page.getByLabel("Banco ativo").locator("option:checked"),
  ).toHaveText("Cópia", { timeout: 20000 });
  await expect(page.locator("summary", { hasText: "pedidos" })).toBeVisible();
  await page.getByRole("button", { name: "Banco", exact: true }).click();
  await page.getByRole("button", { name: "Construtor de consulta" }).click();
  await page.getByRole("button", { name: "Abrir SQL no editor" }).click();
  await page.getByRole("button", { name: "Executar", exact: true }).click();
  await expect(page.getByText("2 registros")).toBeVisible();
});
