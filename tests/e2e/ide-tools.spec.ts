import { test, expect, type Page } from "@playwright/test";
const button = (p: Page, name: string) =>
  p.getByRole("button", { name, exact: true });
async function script(page: Page, sql: string, name: string) {
  await page
    .locator("input[type=file]")
    .first()
    .setInputFiles({ name, mimeType: "text/plain", buffer: Buffer.from(sql) });
  await expect(button(page, name)).toBeVisible();
}
async function type(page: Page, text: string) {
  await page.locator(".monaco-editor textarea.inputarea").focus();
  await page.keyboard.press("Control+End");
  await page.keyboard.insertText(text);
}
const table = (p: Page, name: string) =>
  p.locator(".tree-table > summary", { hasText: name });
test.beforeEach(async ({ page }) => {
  await page.goto("/");
  await expect(page.getByText("5 registros")).toBeVisible({ timeout: 30000 });
});
test("diagnóstico explica o erro, sugere nomes reais e leva à linha", async ({
  page: p,
}) => {
  await script(p, "SELECT 1;\n\nSELECT * FROM clientess;", "erro.sql");
  await button(p, "Executar").click();
  const panel = p.locator(".diagnosis");
  await expect(panel.locator("pre[role=alert]")).toContainText(
    "42P01 · Linha 3, coluna 15",
  );
  await expect(
    panel.getByRole("heading", { name: "Tabela inexistente" }),
  ).toBeVisible();
  await expect(
    panel.getByText("Nomes parecidos neste banco: clientes"),
  ).toBeVisible();
  await panel.getByRole("button", { name: "Ir para a linha 3" }).click();
  await expect(p.locator(".monaco-editor textarea.inputarea")).toBeFocused();
  // Engine details are shown for constraint violations.
  await script(p, "INSERT INTO clientes VALUES (1,'X',NULL)", "chave.sql");
  await button(p, "Executar").click();
  await expect(panel).toContainText("Violação de chave única");
  await expect(panel).toContainText("Key (id)=(1) already exists");
});
test("sintaxe é marcada ao digitar sem executar o script", async ({
  page: p,
}) => {
  await script(p, "DELETE FROM pagamentos WHERE", "digitando.sql");
  await expect(p.locator(".squiggly-error")).toHaveCount(1, {
    timeout: 10000,
  });
  await type(p, " id = 1;");
  await expect(p.locator(".squiggly-error")).toHaveCount(0);
  await script(p, "SELECT count(*)::int AS n FROM pagamentos", "conta.sql");
  await button(p, "Executar").click();
  await expect(p.getByRole("cell", { name: "5", exact: true })).toBeVisible();
});
test("referência pesquisa, testa em banco isolado e abre no editor", async ({
  page: p,
}) => {
  await button(p, "Ajuda").click();
  await button(p, "Referência SQL").click();
  const docs = p.getByRole("complementary", { name: "Documentação" });
  await docs.getByLabel("Pesquisar na referência").fill("trunc");
  await docs.getByRole("button", { name: "TRUNCATE", exact: true }).click();
  await docs.getByRole("button", { name: "Testar" }).first().click();
  await expect(
    docs.getByRole("cell", { name: "0", exact: true }),
  ).toBeVisible({ timeout: 20000 });
  // The project database keeps its rows.
  await script(p, "SELECT count(*)::int AS n FROM pagamentos", "conta.sql");
  await button(p, "Executar").click();
  await expect(
    p.locator(".result").getByRole("cell", { name: "5", exact: true }),
  ).toBeVisible();
  await docs.getByRole("button", { name: "Abrir no editor" }).first().click();
  await expect(p.locator(".view-lines")).toContainText("TRUNCATE");
  await p.reload();
  await expect(docs).toBeVisible();
  await docs.getByLabel("Fechar documentação").click();
  await expect(docs).toHaveCount(0);
});
test("menu de contexto gera, renomeia e exclui com o banco real", async ({
  page: p,
}) => {
  await table(p, "pagamentos").click({ button: "right" });
  const menu = p.getByRole("menu");
  await expect(menu.getByRole("menuitem").first()).toBeFocused();
  await p.keyboard.press("Escape");
  await expect(menu).toHaveCount(0);
  await table(p, "pagamentos").click({ button: "right" });
  await menu.getByRole("menuitem", { name: "Gerar INSERT" }).click();
  await expect(button(p, "insert_pagamentos.sql")).toBeVisible();
  await expect(p.locator(".view-lines")).toContainText("INSERT INTO");
  await table(p, "pagamentos").click({ button: "right" });
  p.once("dialog", (d) => d.accept("recebimentos"));
  await menu.getByRole("menuitem", { name: "Renomear" }).click();
  await expect(table(p, "recebimentos")).toBeVisible();
  await expect(table(p, "pagamentos")).toHaveCount(0);
  await table(p, "recebimentos").click({ button: "right" });
  p.once("dialog", (d) => d.dismiss());
  await menu.getByRole("menuitem", { name: "Excluir" }).click();
  await expect(table(p, "recebimentos")).toBeVisible();
  await table(p, "recebimentos").click({ button: "right" });
  p.once("dialog", (d) => d.accept());
  await menu.getByRole("menuitem", { name: "Excluir" }).click();
  await expect(table(p, "recebimentos")).toHaveCount(0);
});
test("explorador mostra restrições e índices da própria tabela", async ({
  page: p,
}) => {
  await script(
    p,
    "CREATE INDEX pedidos_status ON pedidos(status);",
    "indice.sql",
  );
  await button(p, "Executar").click();
  await expect(p.getByText(/Comando concluído/)).toBeVisible();
  const node = p.locator(".tree-table").filter({
    has: p.locator("summary", { hasText: /^pedidos$/ }),
  });
  await node.locator("summary .twist").first().click();
  await node.locator("summary", { hasText: "Índices" }).click();
  await expect(node.getByText("pedidos_status")).toBeVisible();
  await node.locator("summary", { hasText: "Restrições" }).click();
  await expect(node.getByText(/FOREIGN KEY \(cliente_id\)/)).toBeVisible();
});
test("autocompletar conhece funções e mostra parâmetros e cores reais", async ({
  page: p,
}) => {
  await script(p, "SELECT c.nome FROM clientes c;\n", "funcoes.sql");
  // Semantic tokens give the real table a color different from the keyword.
  const color = (text: string) =>
    p
      .locator(".view-line span span", { hasText: text })
      .first()
      .evaluate((el) => getComputedStyle(el).color);
  await expect
    .poll(async () => color("clientes"), { timeout: 10000 })
    .toBe("rgb(124, 199, 255)");
  await p.locator(".monaco-editor textarea.inputarea").focus();
  await p.keyboard.press("Control+End");
  await p.keyboard.type("SELECT date_tr");
  const suggest = p.locator(".suggest-widget.visible");
  await expect(suggest).toContainText("date_trunc", { timeout: 15000 });
  await p.keyboard.press("Enter");
  await expect(p.locator(".parameter-hints-widget.visible")).toContainText(
    "date_trunc(text, timestamp",
    { timeout: 10000 },
  );
  await p.keyboard.type("'day', now()) FROM ped");
  await expect(suggest).toContainText("pedidos", { timeout: 15000 });
});
test("autocompletar escreve a coluna de numeração automática", async ({
  page: p,
}) => {
  await script(p, "CREATE TABLE numerada (\n  id INT ", "identidade.sql");
  const suggest = p.locator(".suggest-widget.visible"),
    option = (name: string) =>
      suggest.getByRole("option", { name, exact: true });
  await type(p, "");
  for (const word of ["ALWAYS", "IDENTITY", "GENERATED"]) {
    await p.keyboard.type(word.slice(0, 5).toLowerCase(), { delay: 40 });
    await expect(option(word)).toBeVisible({ timeout: 15000 });
    if (word === "GENERATED") break;
    await p.keyboard.press("Escape");
    for (let i = 0; i < 5; i++) await p.keyboard.press("Backspace");
  }
  await option("GENERATED ALWAYS AS IDENTITY").click();
  // Column rules come before functions and query words with the same letters.
  await type(p, " ");
  await p.keyboard.type("uni", { delay: 40 });
  await expect(suggest.getByRole("option").first()).toHaveAccessibleName(
    "UNIQUE",
    { timeout: 15000 },
  );
  await p.keyboard.press("Enter");
  await type(p, " PRIMARY KEY, nome TEXT NOT NULL);");
  await expect(p.locator(".squiggly-error")).toHaveCount(0);
  await button(p, "Executar").click();
  await expect(table(p, "numerada")).toBeVisible({ timeout: 15000 });
});
test("consulta de leitura é interrompida sem gerar ponto seguro", async ({
  page: p,
}) => {
  await script(p, "INSERT INTO clientes VALUES (70,'Gravado','Olinda')", "a.sql");
  await button(p, "Executar").click();
  await expect(p.getByText(/1 linhas afetadas/)).toBeVisible();
  await script(p, "SELECT pg_sleep(25)", "espera.sql");
  await button(p, "Executar").click();
  await expect(button(p, "Interromper e recuperar")).toBeEnabled({
    timeout: 15000,
  });
  p.once("dialog", (d) => d.accept());
  await button(p, "Interromper e recuperar").click();
  await expect(p.locator("pre[role=alert]")).toContainText("Banco reaberto", {
    timeout: 20000,
  });
  await script(p, "SELECT nome FROM clientes WHERE id = 70", "b.sql");
  await button(p, "Executar").click();
  await expect(p.getByRole("cell", { name: "Gravado" })).toBeVisible();
});
test("diagrama indica N:N e gera o SQL da estrutura", async ({ page: p }) => {
  await button(p, "Relações").last().click();
  await expect(p.locator(".react-flow__node .bridge")).toHaveText([
    /N:N · (pedidos ↔ produtos|produtos ↔ pedidos)/,
  ]);
  await button(p, "SQL da estrutura").click();
  await expect(p.locator(".view-lines")).toContainText("CREATE TABLE");
  await button(p, "Ajuda").click();
  await button(p, "Atalhos de teclado").click();
  await expect(p.getByRole("dialog")).toContainText("Script inteiro");
  await button(p, "Fechar").click();
  await button(p, "Banco").click();
  await button(p, "Propriedades do banco").click();
  await expect(p.getByRole("dialog")).toContainText(/PostgreSQL \d+/);
});
