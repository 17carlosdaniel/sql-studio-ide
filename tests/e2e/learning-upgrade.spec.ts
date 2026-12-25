import { test, expect, type Page } from "@playwright/test";
const button = (p: Page, name: string) =>
  p.getByRole("button", { name, exact: true });
async function load(page: Page, sql: string, name: string) {
  await page
    .locator("input[type=file]")
    .first()
    .setInputFiles({ name, mimeType: "text/plain", buffer: Buffer.from(sql) });
  await expect(button(page, name)).toBeVisible();
  await button(page, "Executar").click();
}
test.beforeEach(async ({ page }, info) => {
  if (info.title.includes("grade contínua"))
    await page.addInitScript(() => {
      const send = Worker.prototype.postMessage;
      Worker.prototype.postMessage = function (
        ...args: Parameters<Worker["postMessage"]>
      ) {
        if (args[0]?.action === "catalog")
          setTimeout(() => Reflect.apply(send, this, args), 1000);
        else Reflect.apply(send, this, args);
      };
    });
  await page.goto("/");
  await expect(page.getByText("5 registros")).toBeVisible({ timeout: 30000 });
});
test("exercícios com feedback, solução comentada e níveis", async ({
  page: p,
}) => {
  await button(p, "Ajuda").click();
  await button(p, "Exercícios").click();
  await expect(p.getByText(/0\/50 concluídos/)).toBeVisible();
  await p
    .getByLabel("Solução SQL")
    .fill("SELECT id AS errado FROM pedidos WHERE total>100 ORDER BY id");
  await button(p, "Verificar solução").click();
  await expect(
    p.getByRole("status").filter({ hasText: "deve se chamar id" }),
  ).toBeVisible({ timeout: 15000 });
  await p
    .getByLabel("Solução SQL")
    .fill("SELECT id FROM pedidos WHERE total>100 ORDER BY id");
  await button(p, "Verificar solução").click();
  await expect(
    p.getByRole("heading", { name: /Solução comentada/ }),
  ).toBeVisible({ timeout: 15000 });
  await expect(p.getByText("Correto.", { exact: false })).toBeVisible();
  await p.getByLabel("Nível do exercício").selectOption("Avançado");
  await expect(p.getByLabel("Exercício", { exact: true })).toContainText(
    "Ponto de salvamento",
  );
});
test("grade contínua limita DOM e ordena bigint com precisão", async ({
  page: p,
}) => {
  await load(p, "SELECT n FROM generate_series(1,100000) n", "grande.sql");
  await expect(p.getByText("100000 registros")).toBeVisible({ timeout: 15000 });
  await p.getByRole("button", { name: /Exibindo 1000/ }).click();
  await p.getByLabel("Visualização").selectOption("Grade contínua");
  await expect(
    p.getByRole("table", { name: "Resultado virtualizado" }),
  ).toHaveAttribute("aria-rowcount", "100001");
  expect(await p.locator(".virtual-row").count()).toBeLessThanOrEqual(35);
  await expect(button(p, "Executar")).toBeEnabled();
  await expect(p.getByLabel("Visualização")).toHaveValue("Grade contínua");
  await p
    .locator(".virtual-results")
    .evaluate((el) => (el.scrollTop = el.scrollHeight));
  await expect(
    p.getByRole("cell", { name: "100000", exact: true }).first(),
  ).toBeVisible();
  await load(
    p,
    "SELECT * FROM (VALUES (9007199254740993::bigint),(9007199254740992::bigint)) v(valor)",
    "precisao.sql",
  );
  await p.getByRole("button", { name: "valor bigint", exact: true }).click();
  await expect(p.locator(".result tbody tr").first()).toContainText(
    "9007199254740992",
  );
});
test("interromper consulta restaura checkpoint e reabre o banco correto", async ({
  page: p,
}) => {
  await load(
    p,
    "INSERT INTO clientes VALUES(800,'Não persistir','Recife'); SELECT pg_sleep(25);",
    "interromper.sql",
  );
  await expect(button(p, "Interromper e recuperar")).toBeEnabled({
    timeout: 15000,
  });
  p.once("dialog", (d) => d.accept());
  await button(p, "Interromper e recuperar").click();
  await expect(p.locator("pre[role=alert]")).toContainText("Banco restaurado", {
    timeout: 25000,
  });
  await load(p, "SELECT count(*)::int AS quantidade FROM clientes", "apos.sql");
  await expect(p.getByRole("cell", { name: "4", exact: true })).toBeVisible();
  await p.reload();
  await expect(button(p, "Executar")).toBeEnabled({ timeout: 20000 });
  await button(p, "Executar").click();
  await expect(p.getByRole("cell", { name: "4", exact: true })).toBeVisible();
});
test("autocompletar CTE sugere nome projetado", async ({ page: p }) => {
  await p
    .locator("input[type=file]")
    .first()
    .setInputFiles({
      name: "cte.sql",
      mimeType: "text/plain",
      buffer: Buffer.from(
        "WITH base AS (SELECT nome AS cliente FROM clientes) SELECT b. FROM base b;",
      ),
    });
  await expect(button(p, "cte.sql")).toBeVisible();
  const area = p.locator(".monaco-editor textarea.inputarea");
  await area.focus();
  await p.keyboard.press("Control+End");
  for (let i = 0; i < " FROM base b;".length; i++)
    await p.keyboard.press("ArrowLeft");
  await p.keyboard.press("Control+Space");
  await expect(p.locator(".suggest-widget.visible")).toContainText("cliente", {
    timeout: 15000,
  });
});
test("tentativa isolada pode ser interrompida sem contar erro", async ({
  page: p,
}) => {
  await button(p, "Ajuda").click();
  await button(p, "Exercícios").click();
  await p.getByLabel("Solução SQL").fill("SELECT pg_sleep(20);");
  await button(p, "Executar tentativa").click();
  await button(p, "Interromper tentativa").click();
  await expect(p.locator("pre[role=alert]")).toContainText("interrompida", {
    timeout: 15000,
  });
  await expect(p.getByText(/em 0 tentativas/)).toBeVisible();
  await expect(button(p, "Executar tentativa")).toBeEnabled();
});
