import { expect, type Page, test } from "@playwright/test";

// Fictitious seed listing waiting in moderation (scripts/db/fixtures.ts), with a
// fictitious post and a DDD 20 phone.
const V60 = "00000000-0000-4000-8000-000000000066";
const CODE = "d66";

async function signIn(page: Page) {
  await page.goto("/admin/entrar");
  await page.getByRole("button", { name: "Entrar como admin de teste" }).click();
  await expect(page.getByRole("heading", { name: "Início" })).toBeVisible();
}

test.describe("Contato direto com o vendedor", () => {
  test("aprovar sem convite publica o anúncio com o crédito ao perfil e o WhatsApp do vendedor", async ({
    page,
  }, info) => {
    test.skip(info.project.name !== "desktop", "Writes run once, on desktop.");
    test.slow(); // several pages
    // Not public while in moderation.
    const hidden = await page.request.get(`/a/${CODE}`, { maxRedirects: 0 });
    expect(hidden.headers()["location"]).toBe("/busca");

    await signIn(page);
    await page.goto(`/admin/moderacao/${V60}`, { waitUntil: "networkidle" });
    // No invitation step any more (Phase 14).
    await expect(page.getByRole("heading", { name: "Autorização do vendedor" })).toHaveCount(0);
    await page.keyboard.press("a");
    await expect(page).toHaveURL(/ok=aprovado/);

    await page.goto(`/a/${CODE}`);
    await expect(page).toHaveURL(/\/anuncio\/volvo-v60-t5-momentum-2018-florianopolis-sc-d66$/);
    await expect(page.getByText(/Anúncio de terceiro, publicado no Instagram/)).toBeVisible();
    await expect(page.getByRole("link", { name: "@anuncios.ficticios" })).toHaveAttribute(
      "href",
      "https://www.instagram.com/anuncios.ficticios/",
    );
    // Demo data: the official embed is not loaded, only described.
    await expect(page.getByText(/aqui aparece o post original do Instagram/)).toBeVisible();
    await expect(page.locator("iframe")).toHaveCount(0);
    // The phone never reaches the HTML.
    expect(await page.content()).not.toContain("91000-0066");
    await page.getByRole("link", { name: "Falar com o vendedor no WhatsApp" }).click();
    await expect(page).toHaveURL(/\/r\/previa\/VX-[2-9A-Z]{5}$/);
    await expect(page.getByText(/abre o WhatsApp do vendedor/)).toBeVisible();
    await expect(page.getByText(/^Olá! Vi seu Volvo V60 T5 Momentum 2018/)).toBeVisible();
  });

  test("um link de convite antigo diz que o convite acabou", async ({ page }) => {
    await page.goto("/autorizar/d66.AAAAAAAAAAAAAAAAAAAAAA");
    await expect(page.getByRole("heading", { name: "Este convite não vale mais" })).toBeVisible();
    await expect(page.getByRole("link", { name: /formulário Anuncie seu Volvo/ })).toBeVisible();
    const robots = await page.locator('meta[name="robots"]').getAttribute("content");
    expect(robots).toContain("noindex");
  });
});
