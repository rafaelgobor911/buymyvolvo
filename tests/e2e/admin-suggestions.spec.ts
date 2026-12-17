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
  // The second test adds a suggestion: it runs after the counts of the first.
  test.describe.configure({ mode: "serial" });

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
    await expect(aurora.getByText(/^1 post de hashtag/)).toBeVisible();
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

  test("anúncios sem conta: o @ digitado vira sugestão, e Pular tira da lista", async ({
    page,
  }, info) => {
    test.skip(info.project.name !== "desktop", "Writes run once, on desktop.");
    await signIn(page);
    await page.goto("/admin/fontes", { waitUntil: "networkidle" });
    await page.getByRole("link", { name: "Anúncios sem conta" }).click();
    await expect(page.getByRole("link", { name: "Anúncios sem conta (2)" })).toHaveAttribute(
      "aria-current",
      "page",
    );

    const v70 = page.getByRole("article").filter({ hasText: "Volvo V70" });
    await expect(v70.getByRole("link", { name: "Abrir o post no Instagram" })).toHaveAttribute(
      "href",
      "https://www.instagram.com/p/E2ETAG52/",
    );
    await expect(v70.getByText(/em #e2esemconta_demo/)).toBeVisible();
    // The link of the post is not an account.
    await v70.getByLabel("Conta que postou").fill("https://www.instagram.com/p/E2ETAG52/");
    await v70.getByRole("button", { name: "Sugerir conta" }).click();
    await expect(v70.getByRole("alert")).toHaveText(/link do post/);
    await v70.getByLabel("Conta que postou").fill("@Garagem.Sul.Demo");
    await v70.getByRole("button", { name: "Sugerir conta" }).click();
    await expect(v70).toHaveCount(0);

    const old = page.getByRole("article").filter({ hasText: "Volvo 240" });
    await old.getByRole("button", { name: "Pular" }).click();
    await expect(old).toHaveCount(0);
    await expect(page.getByText("Nenhum anúncio de hashtag sem conta agora.")).toBeVisible();

    await page.getByRole("link", { name: /^Para conferir/ }).click();
    const typed = page.getByRole("article").filter({ hasText: "@garagem.sul.demo" });
    await expect(typed.getByText(/^1 post de hashtag/)).toBeVisible();
    await expect(typed.getByRole("link", { name: /^Volvo V70/ })).toBeVisible();

    // On the listing page: the account linked to the post, and the history.
    await typed.getByRole("link", { name: /^Volvo V70/ }).click();
    await expect(page.getByText("Conta ligada ao post: @garagem.sul.demo")).toBeVisible();
    // The audit log is append-only: earlier runs leave their own entries.
    await expect(page.getByText("Informou a conta do post").first()).toBeVisible();
  });
});
