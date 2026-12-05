import { expect, test } from "@playwright/test";

/** Model guides: drafts render for review but stay out of the index and the sitemap. */
test.describe("Guias dos modelos", () => {
  test("o guia mostra os fatos da taxonomia, os anúncios e o alerta", async ({ page }) => {
    await page.goto("/guia/xc60");
    await expect(
      page.getByRole("heading", { level: 1, name: "Guia do Volvo XC60 usado" }),
    ).toBeVisible();
    await expect(page.getByRole("note")).toContainText("Rascunho em revisão.");
    await expect(page.locator('meta[name="robots"]')).toHaveAttribute("content", /noindex/);
    await expect(page.locator('link[rel="canonical"]')).toHaveAttribute("href", /\/guia\/xc60$/);

    const ld = await page.locator('script[type="application/ld+json"]').allTextContents();
    const types = ld.map((text) => (JSON.parse(text) as { "@type": string })["@type"]);
    expect(types).toEqual(expect.arrayContaining(["Article", "BreadcrumbList"]));

    await expect(page.getByRole("heading", { name: "Gerações" })).toBeVisible();
    await expect(page.getByText("XC60 2ª geração", { exact: true })).toBeVisible();
    const engines = page.getByRole("region", { name: "Motores vendidos no Brasil" });
    await expect(engines.getByText("T8", { exact: true })).toBeVisible();
    await expect(engines.getByText("No Brasil, anos-modelo 2015 a 2020.")).toBeVisible();
    await expect(page.getByRole("heading", { name: "Lançadas desde 2023" })).toBeVisible();

    const market = page.getByRole("region", { name: /^XC60 à venda no / });
    await expect(market.getByText("Faixa de preços pedidos")).toBeVisible();
    await expect(market.getByRole("link", { name: "XC60 à venda" })).toHaveAttribute(
      "href",
      "/volvo/xc60",
    );
    const alert = page.getByRole("region", { name: "Receba os próximos por e-mail" });
    await expect(alert.getByText("Alerta: XC60")).toBeVisible();
    await expect(alert.locator('input[name="origem"]')).toHaveValue("guia");
  });

  test("XC40 e EX40 no mesmo guia, com a busca dos dois", async ({ page }) => {
    await page.goto("/guia/xc40");
    await expect(page.getByRole("heading", { level: 1 })).toHaveText(
      "Guia do Volvo XC40 e EX40 usado",
    );
    const engines = page.getByRole("region", { name: "Motores vendidos no Brasil" });
    await expect(engines.getByText("Só em: XC40.").first()).toBeVisible();
    await expect(page.getByRole("link", { name: "EX40 à venda" })).toHaveAttribute(
      "href",
      "/volvo/ex40",
    );
  });

  test("lista de guias, maiúsculas e guia inexistente", async ({ page, request }) => {
    await page.goto("/guia");
    await expect(
      page.getByRole("heading", { level: 1, name: "Guias de Volvo usado" }),
    ).toBeVisible();
    await expect(page.getByRole("link", { name: /^Guia do Volvo/ })).toHaveCount(4);

    const upper = await request.get("/guia/XC90", { maxRedirects: 0 });
    expect(upper.status()).toBe(308);
    expect(upper.headers().location).toMatch(/\/guia\/xc90$/);
    expect((await request.get("/guia/xc70")).status()).toBe(404);

    // Drafts are not in the sitemap nor linked from the model pages.
    const sitemap = await (await request.get("/sitemap.xml")).text();
    expect(sitemap).not.toContain("/guia");
    await page.goto("/volvo/xc60");
    await expect(page.getByRole("link", { name: /guia do Volvo XC60/i })).toHaveCount(0);
  });
});
