import { test, expect } from "@playwright/test";
test("consulta real, scripts, erro, persistência, exportação e novo banco", async ({
  page,
}) => {
  await page.goto("/");
  await expect(page.getByText("5 registros")).toBeVisible({ timeout: 30000 });
  await expect(
    page.locator("td").getByText("Aurora", { exact: true }).first(),
  ).toBeVisible();
  const load = async (sql: string, name: string) => {
    await page
      .locator("input[type=file]")
      .first()
      .setInputFiles({
        name,
        mimeType: "text/plain",
        buffer: Buffer.from(sql),
      });
    await expect(page.getByRole("button", { name, exact: true })).toBeVisible();
    await page.getByRole("button", { name: "Executar", exact: true }).click();
  };
  await load(
    "CREATE TABLE caixa(id integer primary key); INSERT INTO caixa VALUES(81); SELECT * FROM caixa;",
    "caixa.sql",
  );
  await page.getByLabel("Resultado da instrução").selectOption("2");
  await expect(
    page.getByRole("cell", { name: "81", exact: true }),
  ).toBeVisible();
  await page.reload();
  await expect(page.getByRole("button", { name: "caixa.sql" })).toBeVisible();
  await load("SELECT id FROM caixa", "leitura.sql");
  await expect(
    page.getByRole("cell", { name: "81", exact: true }),
  ).toBeVisible();
  const dl = page.waitForEvent("download");
  await page.getByRole("button", { name: "CSV ↓" }).click();
  expect((await dl).suggestedFilename()).toBe("resultado.csv");
  await load("SELECT * FROM tabela_ausente", "erro.sql");
  await expect(page.locator("pre[role=alert]")).toContainText("42P01");
  await page.getByLabel("Novo banco", { exact: true }).click();
  await page.getByLabel("Nome", { exact: true }).fill("Treino");
  await page.getByRole("button", { name: "Criar banco" }).click();
  await expect(page.getByLabel("Banco ativo")).toContainText("Treino");
  await load("SELECT 17 AS total", "numero.sql");
  await expect(
    page.getByRole("cell", { name: "17", exact: true }),
  ).toBeVisible();
});
