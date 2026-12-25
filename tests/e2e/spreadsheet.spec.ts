import { test, expect, type Page } from "@playwright/test";
const button = (p: Page, name: string) =>
  p.getByRole("button", { name, exact: true });
async function execute(p: Page, sql: string) {
  await p
    .locator("input[type=file]")
    .first()
    .setInputFiles({
      name: "planilha.sql",
      mimeType: "text/plain",
      buffer: Buffer.from(sql),
    });
  await button(p, "Executar").click();
  await expect(button(p, "Executar")).toBeEnabled();
}
test.beforeEach(async ({ page: p }) => {
  await p.goto("/");
  await expect(p.getByText("5 registros")).toBeVisible({ timeout: 30000 });
  await execute(
    p,
    "CREATE TABLE alunos(id int PRIMARY KEY,nome varchar(100) NOT NULL,idade int); INSERT INTO alunos VALUES(1,'Ana',20),(2,'Bia',22);",
  );
  await p.locator("summary", { hasText: /^alunos$/ }).click();
  await expect(p.getByLabel("Linha 1, nome", { exact: true })).toHaveValue(
    "Ana",
  );
});
test("editar, colar, incluir, excluir, persistir e proteger rascunho", async ({
  page: p,
}) => {
  const sheet = p.getByRole("region", { name: "Planilha alunos" });
  await p.getByLabel("Linha 1, nome", { exact: true }).fill("D'Água");
  await p.getByLabel("Linha 1, idade", { exact: true }).focus();
  await button(p, "NULL").click();
  await button(p, "SQL das alterações").click();
  await expect(p.locator(".sheet-sql")).toContainText("IS NOT DISTINCT FROM");
  await p.getByRole("button", { name: /Salvar alterações/ }).click();
  await expect(
    sheet.getByRole("status").filter({ hasText: "salvas no banco" }),
  ).toBeVisible();
  await button(p, "Nova linha").click();
  const next = p.getByLabel("Linha 3, id", { exact: true });
  await next.evaluate((el) => {
    const data = new DataTransfer();
    data.setData("text/plain", "3\tCarla\t30\n4\tDaniel\t25");
    el.dispatchEvent(
      new ClipboardEvent("paste", {
        clipboardData: data,
        bubbles: true,
        cancelable: true,
      }),
    );
  });
  await expect(p.getByLabel("Linha 4, nome", { exact: true })).toHaveValue(
    "Daniel",
  );
  await p.getByRole("button", { name: /Salvar alterações/ }).click();
  await expect(p.getByLabel("Linha 4, nome", { exact: true })).toHaveValue(
    "Daniel",
  );
  await p.getByLabel("Excluir linha 2", { exact: true }).click();
  p.once("dialog", (d) => d.accept());
  await p.getByRole("button", { name: /Salvar alterações/ }).click();
  await expect(p.getByLabel("Linha 2, nome", { exact: true })).toHaveValue(
    "Carla",
  );
  await p.getByLabel("Linha 1, nome", { exact: true }).fill("Rascunho");
  p.once("dialog", (d) => d.dismiss());
  await button(p, "Editor SQL").click();
  await expect(sheet).toBeVisible();
  p.once("dialog", (d) => d.dismiss());
  await p.locator("summary", { hasText: /^clientes$/ }).click();
  await expect(sheet).toBeVisible();
  p.once("dialog", (d) => d.accept());
  await button(p, "Descartar").click();
  await expect(p.getByLabel("Linha 1, nome", { exact: true })).toHaveValue(
    "D'Água",
  );
  await button(p, "Editor SQL").click();
  await expect(button(p, "Executar")).toBeVisible();
  await p.reload();
  await expect(button(p, "Executar")).toBeEnabled({ timeout: 30000 });
  await p.locator("summary", { hasText: /^alunos$/ }).click();
  await expect(p.getByLabel("Linha 1, nome", { exact: true })).toHaveValue(
    "D'Água",
  );
  await expect(p.getByLabel("Linha 1, idade", { exact: true })).toHaveAttribute(
    "placeholder",
    "NULL",
  );
  await p.screenshot({ path: "artifacts/planilha-alunos.png", fullPage: true });
});
test("erro reverte lote inteiro; teclado, busca, paginação e somente leitura", async ({
  page: p,
}) => {
  await p.getByLabel("Linha 1, nome", { exact: true }).fill("Novo");
  await p.getByLabel("Linha 2, idade", { exact: true }).fill("inválido");
  await p.getByRole("button", { name: /Salvar alterações/ }).click();
  await expect(p.locator(".sheet").getByRole("alert")).toContainText(
    "invalid input",
  );
  p.once("dialog", (d) => d.accept());
  await button(p, "Descartar").click();
  await button(p, "Atualizar").click();
  await expect(p.getByLabel("Linha 1, nome", { exact: true })).toHaveValue(
    "Ana",
  );
  const name = p.getByLabel("Linha 1, nome", { exact: true });
  await name.fill("Desfazer");
  await name.press("Escape");
  await expect(name).toHaveValue("Ana");
  await name.press("Tab");
  await expect(p.getByLabel("Linha 1, idade", { exact: true })).toBeFocused();
  await button(p, "Editor SQL").click();
  await execute(
    p,
    "INSERT INTO alunos SELECT n,'Aluno '||n,18 FROM generate_series(3,105)n; CREATE VIEW leitura AS SELECT nome FROM alunos;",
  );
  await p.locator("summary", { hasText: /^alunos$/ }).click();
  await button(p, "Próxima").click();
  await expect(p.getByText("Página 2", { exact: true })).toBeVisible();
  await expect(p.getByLabel("Linha 101, id", { exact: true })).toHaveValue(
    "101",
  );
  await p.getByLabel("Linha 101, nome", { exact: true }).fill("Alterado");
  await p.getByRole("button", { name: /Salvar alterações/ }).click();
  await expect(p.getByLabel("Linha 101, nome", { exact: true })).toHaveValue(
    "Alterado",
  );
  await expect(p.getByText("Página 2", { exact: true })).toBeVisible();
  await p.getByLabel("Pesquisar na planilha").fill("Alterado");
  await expect(p.getByLabel("Linha 1, nome", { exact: true })).toHaveValue(
    "Alterado",
  );
  await p.locator("summary", { hasText: /^leitura$/ }).click();
  await expect(p.getByLabel("Linha 1, nome", { exact: true })).toHaveAttribute(
    "readonly",
    "",
  );
  await expect(button(p, "Nova linha")).toBeDisabled();
});
