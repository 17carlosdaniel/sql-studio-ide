import { test, expect, type Page } from "@playwright/test";
const button = (p: Page, name: string) =>
  p.getByRole("button", { name, exact: true });
test.beforeEach(async ({ page }) => {
  await page.goto("/");
  await expect(page.getByText("5 registros")).toBeVisible({ timeout: 30000 });
});
test("preferências, recuperação do workspace e exportação do diagrama", async ({
  page: p,
}) => {
  await button(p, "Preferências").click();
  await p.getByLabel("Tema", { exact: true }).selectOption("profissional");
  await button(p, "Fechar").click();
  await expect(p.locator("main")).toHaveAttribute("data-theme", "profissional");
  await button(p, "Novo script").click();
  await expect(button(p, "consulta_02.sql")).toBeVisible();
  await expect
    .poll(async () =>
      p.evaluate(async () => {
        const db = await new Promise<IDBDatabase>((resolve, reject) => {
          const request = indexedDB.open("sql-studio-workspace", 1);
          request.onsuccess = () => resolve(request.result);
          request.onerror = () => reject(request.error);
        });
        const value = await new Promise<string>((resolve, reject) => {
          const request = db
            .transaction("preferences")
            .objectStore("preferences")
            .get("studio.loja.tabs");
          request.onsuccess = () => resolve(request.result);
          request.onerror = () => reject(request.error);
        });
        db.close();
        return JSON.parse(value ?? "[]").length;
      }),
    )
    .toBe(2);
  await p.evaluate(() => localStorage.removeItem("studio.loja.tabs"));
  await p.reload();
  await expect(button(p, "consulta_02.sql")).toBeVisible();
  await expect(p.locator("main")).toHaveAttribute("data-theme", "profissional");
  await button(p, "Relações").last().click();
  await expect(p.locator(".react-flow__node")).toHaveCount(8);
  const download = p.waitForEvent("download");
  await button(p, "PNG ↓").click();
  expect((await download).suggestedFilename()).toBe("diagrama.png");
});
test("editar por PK, duplicar, excluir e desfazer uma transação", async ({
  page: p,
}) => {
  await p.locator("summary", { hasText: "clientes" }).click();
  await button(p, "Dados e estrutura").click();
  const modal = p.getByRole("dialog");
  await modal
    .getByRole("button", { name: "Editar", exact: true })
    .first()
    .click();
  await p.getByLabel("Campo nome").fill("D'Água");
  await button(p, "Salvar alterações").click();
  await expect(modal.getByText("D'Água", { exact: true })).toBeVisible();
  await modal.getByRole("button", { name: "Duplicar" }).first().click();
  await p.getByLabel("Campo id").fill("19");
  await button(p, "Salvar alterações").click();
  await expect(
    modal.getByRole("cell", { name: "19", exact: true }),
  ).toBeVisible();
  p.once("dialog", (d) => d.accept());
  await modal
    .getByRole("row")
    .filter({ hasText: "19" })
    .getByRole("button", { name: "Excluir" })
    .click();
  await button(p, "Salvar alterações").click();
  await expect(modal.getByRole("button", { name: "Duplicar" })).toHaveCount(4);
  await button(p, "Fechar").click();
  await button(p, "BEGIN").click();
  await expect(p.getByText("Transação aberta")).toBeVisible();
  await p
    .locator("input[type=file]")
    .first()
    .setInputFiles({
      name: "teste.sql",
      mimeType: "text/plain",
      buffer: Buffer.from(
        "UPDATE clientes SET nome='outro' WHERE id=1 RETURNING nome;",
      ),
    });
  await button(p, "Executar").click();
  await expect(p.getByRole("cell", { name: "outro" })).toBeVisible();
  await button(p, "Desfazer transação").click();
  await button(p, "consulta_01.sql").click();
  await button(p, "Executar").click();
  await expect(p.getByRole("cell", { name: "D'Água" }).first()).toBeVisible();
});
test("gráfico, plano, aula e exercício de estado final", async ({
  page: p,
}) => {
  await p.getByLabel("Visualização").selectOption("Gráfico");
  await expect(p.locator(".chart")).toHaveCount(5);
  await button(p, "Consulta").click();
  await button(p, "Analisar desempenho").click();
  await button(p, "Estimar plano").click();
  await expect(p.locator(".branch").first()).toBeVisible();
  p.once("dialog", (d) => d.accept());
  await button(p, "EXPLAIN ANALYZE").click();
  await expect(p.getByText(/Execução ·/)).toBeVisible();
  await button(p, "Fechar").click();
  await button(p, "Estudo").click();
  await button(p, "Testar exemplo").click();
  await expect(
    p.getByRole("dialog").getByRole("cell", { name: "5", exact: true }),
  ).toBeVisible({ timeout: 15000 });
  await button(p, "Exercícios").click();
  await p.getByLabel("Exercício", { exact: true }).selectOption("7");
  await p
    .getByLabel("Solução SQL")
    .fill("UPDATE clientes SET cidade='Manaus' WHERE id=2");
  await button(p, "Verificar solução").click();
  await expect(p.getByText(/Correto\./)).toBeVisible({ timeout: 15000 });
});
test("salvar snippet, restaurar projeto e conferir configuração", async ({
  page: p,
}, info) => {
  await button(p, "Snippets").click();
  await p.getByLabel("Nome ou pasta/nome").fill("util/teste");
  await p.getByLabel("Código do snippet").fill("SELECT 301 AS salvo;");
  await button(p, "Salvar modelo").click();
  await button(p, "Fechar").click();
  await button(p, "Arquivo").click();
  await button(p, "Gerenciar projeto").click();
  const dl = p.waitForEvent("download");
  await button(p, "Exportar projeto").click();
  const path = info.outputPath("studio.zip");
  await (await dl).saveAs(path);
  await p.getByLabel("Importar projeto ZIP").setInputFiles(path);
  await expect(
    p.getByLabel("Banco ativo").locator("option:checked"),
  ).toHaveText("Loja virtual · cópia", { timeout: 20000 });
  await expect(p.locator("summary", { hasText: "clientes" })).toBeVisible({
    timeout: 15000,
  });
  await button(p, "Snippets").click();
  await expect(button(p, "util/teste")).toBeVisible();
});
test("snippet com campos, criação visual, booleano e plano de JOIN", async ({
  page: p,
}) => {
  await button(p, "Novo script").click();
  const area = p.locator(".monaco-editor textarea.inputarea");
  await area.focus();
  await p.keyboard.press("Control+a");
  await button(p, "Snippets").click();
  await button(p, "SELECT").click();
  await button(p, "Inserir no editor").click();
  await expect(p.locator(".view-lines")).toContainText("tabela");
  await area.focus();
  await p.keyboard.insertText("nome");
  await p.keyboard.press("Tab");
  await p.keyboard.insertText("clientes");
  await p.keyboard.press("Control+Shift+Enter");
  await expect(p.getByText("4 registros")).toBeVisible();
  await button(p, "Banco").click();
  await button(p, "Criar tabela").click();
  await p.getByLabel("Nome da tabela").fill("checks");
  await button(p, "Adicionar coluna").click();
  await p.getByLabel("Nome da coluna").last().fill("ativo");
  await p.getByLabel("Tipo", { exact: true }).last().selectOption("boolean");
  await button(p, "Abrir SQL no editor").click();
  await button(p, "Executar").click();
  await p.locator("summary", { hasText: "checks" }).click();
  await button(p, "Dados e estrutura").click();
  await button(p, "Adicionar registro").click();
  await p.getByLabel("Campo id").fill("5");
  await p.getByLabel("Campo ativo").fill("true");
  await button(p, "Salvar alterações").click();
  await expect(
    p.getByRole("dialog").getByRole("cell", { name: "true", exact: true }),
  ).toBeVisible();
  await button(p, "Fechar").click();
  await button(p, "Banco").click();
  await button(p, "Construtor de consulta").click();
  await p
    .getByLabel("Tabela", { exact: true })
    .selectOption('"public"."clientes"');
  await p.getByLabel("Sem JOIN").selectOption({ index: 1 });
  await p.getByLabel("Agregação").selectOption("COUNT");
  await button(p, "Abrir SQL no editor").click();
  await button(p, "Executar").click();
  await expect(p.getByRole("cell", { name: "5", exact: true })).toBeVisible();
});
