import { test, expect } from "@playwright/test";
test("importação CSV com aspas, catálogo, sugestões e bloqueio entre janelas", async ({
  page,
  context,
}) => {
  await page.goto("/");
  await expect(page.getByText("5 registros")).toBeVisible({ timeout: 30000 });
  await page.getByRole("button", { name: "Arquivo", exact: true }).click();
  await page
    .getByRole("button", { name: "Importar dados", exact: true })
    .click();
  await page.getByLabel("Arquivo", { exact: true }).setInputFiles({
    name: "nomes.csv",
    mimeType: "text/csv",
    buffer: Buffer.from('nome,cidade\n"Sol, Mar",Belém\n'),
  });
  await page.getByRole("button", { name: "Pré-visualizar" }).click();
  await expect(page.getByText("1 registros")).toBeVisible();
  await page.getByRole("button", { name: "Importar registros" }).click();
  await page.locator("summary", { hasText: "importacao" }).click();
  await page
    .locator("details[open]")
    .getByRole("button", { name: "Abrir SELECT" })
    .click();
  await page.getByRole("button", { name: "Executar", exact: true }).click();
  await expect(page.getByRole("cell", { name: "Sol, Mar" })).toBeVisible();
  await page.getByRole("button", { name: "Novo script", exact: true }).click();
  const area = page.locator(".monaco-editor textarea.inputarea");
  await area.focus();
  await page.keyboard.press("Control+End");
  await page.keyboard.insertText("* FROM imp");
  await page.keyboard.press("Control+Space");
  await expect(page.locator(".suggest-widget.visible")).toContainText(
    "importacao",
  );
  const other = await context.newPage();
  await other.goto("/");
  await expect(other.locator("pre[role=alert]")).toContainText(
    "aberto em outra janela",
    { timeout: 15000 },
  );
  await other.close();
});
