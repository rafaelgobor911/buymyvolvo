import { expect, type Page, test } from "@playwright/test";

/**
 * Suggested accounts (Phase 16). The two suggestions come from global-setup.ts;
 * "Conferir" on ".demo" handles reads the fictitious Instagram, never the real API.
 */
async function signIn(page: Page) {
  await page.goto("/admin/entrar");
  await page.getByRole("button", { name: "Entrar como admin de teste" }).click();
  await expect(page.getByRole("heading", { name: "Início" })).toBeVisible();
}

test.describe("Admin: contas sugeridas", () => {
  test("confere, acompanha e separa a conta pessoal", async ({ page }, info) => {
    test.skip(info.project.name !== "desktop", "Writes run once, on desktop.");
    await signIn(page);
    await expect(
      page.getByRole("link", { name: /conta\(s\) sugerida\(s\) para conferir/ }),
    ).toBeVisible();

    await page.goto("/admin/fontes", { waitUntil: "networkidle" });
    await expect(
      page.getByRole("heading", { name: "Contas sugeridas: 2 para conferir" }),
    ).toBeVisible();
    await page.getByRole("link", { name: "Ver contas sugeridas" }).click();
    await expect(page.getByRole("link", { name: "Para conferir (2)" })).toHaveAttribute(
      "aria-current",
      "page",
    );

    const aurora = page.getByRole("article").filter({ hasText: "@aurora.multimarcas.demo" });
    await expect(aurora.getByText("Citada em 1 post de hashtag")).toBeVisible();
    await expect(aurora.getByRole("link", { name: /^Volvo XC40/ })).toBeVisible();
    // Follow only after checking what the account posts.
    await expect(aurora.getByRole("button", { name: /^Acompanhar/ })).toHaveCount(0);
    await aurora
      .getByRole("button", { name: "Conferir @aurora.multimarcas.demo no Instagram" })
      .click();
    await expect(
      aurora.getByText(/3 de 4 posts recentes parecem anúncios de Volvo no Brasil\.$/),
    ).toBeVisible();
    await expect(aurora.getByText("Aurora Multimarcas (demo)")).toBeVisible();
    await expect(aurora.getByText(/A bio indica Brasil/)).toBeVisible();

    await aurora.getByRole("button", { name: "Acompanhar @aurora.multimarcas.demo" }).click();
    await expect(aurora).toHaveCount(0);

    const joana = page.getByRole("article").filter({ hasText: "@joana.particular.demo" });
    await joana
      .getByRole("button", { name: "Conferir @joana.particular.demo no Instagram" })
      .click();
    await expect(joana).toHaveCount(0);

    await page.getByRole("link", { name: /^Não lidas pela API/ }).click();
    const personal = page.getByRole("article").filter({ hasText: "@joana.particular.demo" });
    await expect(personal.getByText(/A API não lê esta conta/)).toBeVisible();
    await personal.getByRole("button", { name: "Dispensar @joana.particular.demo" }).click();
    await expect(personal).toHaveCount(0);

    await page.getByRole("link", { name: /^Acompanhadas/ }).click();
    const followed = page.getByRole("article").filter({ hasText: "@aurora.multimarcas.demo" });
    await expect(followed.getByText(/Acompanhada desde/)).toBeVisible();

    await page.goto("/admin/fontes", { waitUntil: "networkidle" });
    // In Fontes, with the name read by "Conferir".
    await expect(
      page.getByRole("cell", { name: "@aurora.multimarcas.demo Aurora Multimarcas (demo)" }),
    ).toBeVisible();
  });
});
