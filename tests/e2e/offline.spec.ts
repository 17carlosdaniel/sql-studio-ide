import { test, expect } from "@playwright/test";
test("PWA restaura editor e executa PostgreSQL completamente offline", async ({
  page,
  context,
}) => {
  await page.goto("/");
  await expect(page.getByText("5 registros")).toBeVisible({ timeout: 30000 });
  await expect(page.getByText("Pronto para uso offline")).toBeVisible({
    timeout: 60000,
  });
  await page.evaluate(() => navigator.serviceWorker.ready);
  await context.setOffline(true);
  await page.reload();
  await expect(
    page.getByRole("button", { name: "Executar", exact: true }),
  ).toBeEnabled({ timeout: 30000 });
  await page.getByRole("button", { name: "Executar", exact: true }).click();
  await expect(page.getByText("5 registros")).toBeVisible({ timeout: 15000 });
  await page.getByRole("button", { name: "Estudo", exact: true }).click();
  await page
    .getByRole("button", { name: "Testar exemplo", exact: true })
    .click();
  await expect(
    page.getByRole("dialog").getByRole("cell", { name: "5", exact: true }),
  ).toBeVisible({ timeout: 15000 });
});
