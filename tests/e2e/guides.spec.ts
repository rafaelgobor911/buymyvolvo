import { expect, test } from "@playwright/test";

/** Model guides, reviewed by the owner: indexed, in the sitemap and linked from the site. */
test.describe("Guias dos modelos", () => {
  test("o guia mostra os fatos da taxonomia, os anúncios e o alerta", async ({ page }) => {
    await page.goto("/guia/xc60");
    await expect(
      page.getByRole("heading", { level: 1, name: "Guia do Volvo XC60 usado" }),
    ).toBeVisible();
    await expect(page.getByText("Rascunho em revisão.")).toHaveCount(0);
    await expect(page.locator('meta[name="robots"][content*="noindex"]')).toHaveCount(0);
    await expect(page.locator('link[rel="canonical"]')).toHaveAttribute("href", /\/guia\/xc60$/);

    const ld = await page.locator('script[type="application/ld+json"]').allTextContents();
    const types = ld.map((text) => (JSON.parse(text) as { "@type": string })["@type"]);
    expect(types).toEqual(expect.arrayContaining(["Article", "BreadcrumbList"]));

    await expect(page.getByRole("heading", { name: "Gerações" })).toBeVisible();
    await expect(page.getByText("XC60 2ª geração", { exact: true })).toBeVisible();
    const engines = page.getByRole("region", { name: "Motores vendidos no Brasil" });
    await expect(engines.getByRole("heading", { name: /^XC60 1ª geração/ })).toBeVisible();
    await expect(engines.getByText("T8", { exact: true })).toBeVisible();
    await expect(engines.getByText("No Brasil, anos-modelo 2015 a 2017.")).toBeVisible();
    await expect(engines.getByText(/câmbio Powershift de dupla embreagem/)).toBeVisible();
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
    await expect(
      engines.getByText("Nos anúncios do XC40 elétrico, também aparece como P8."),
    ).toBeVisible();
    await expect(engines.getByText("No Brasil, anos-modelo desde 2022.")).toBeVisible();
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

    // Reviewed guides: in the sitemap, in the footer and linked from the model pages.
    const sitemap = await (await request.get("/sitemap.xml")).text();
    expect(sitemap).toContain("/guia/xc60</loc>");
    expect(sitemap).toContain("/guia</loc>");
    await page.goto("/volvo/xc60");
    await expect(page.getByRole("link", { name: /guia do Volvo XC60/i })).toHaveAttribute(
      "href",
      "/guia/xc60",
    );
    await expect(
      page.getByRole("contentinfo").getByRole("link", { name: "Guias", exact: true }),
    ).toHaveAttribute("href", "/guia");
  });

  test("recalls por geração, com o link para a consulta pelo chassi", async ({ page }) => {
    await page.goto("/guia/xc90");
    const recalls = page.getByRole("region", { name: "Recalls" });
    await expect(recalls.getByRole("heading", { name: /^XC90 2ª geração/ })).toBeVisible();
    const belts = recalls.getByRole("listitem").filter({ hasText: "Cintos da 2ª fileira" });
    await expect(belts.getByText("Anos-modelo 2015 a 2024")).toBeVisible();
    await expect(belts.getByText("Comunicado nº 00025")).toBeVisible();
    await expect(
      recalls.getByText(/^Outras duas campanhas atingiram um único carro desta geração/),
    ).toBeVisible();
    await expect(
      recalls.getByText(/Nenhum comunicado desde 2016 inclui o XC90 1ª geração/),
    ).toBeVisible();
    const official = recalls.getByRole("link", { name: "página de recalls da Volvo" });
    await expect(official).toHaveAttribute(
      "href",
      "https://www.volvocars.com/br/l/proprietario/recalls/",
    );
    await expect(official).toHaveAttribute("target", "_blank");
    // The checklist points to the section.
    await page.getByRole("link", { name: "recalls do XC90" }).click();
    await expect(page).toHaveURL(/#recalls$/);

    await page.goto("/guia/xc40");
    const plugin = page
      .getByRole("region", { name: "Recalls" })
      .getByRole("listitem")
      .filter({ hasText: "Comunicado nº 00036" });
    await expect(
      plugin.getByText("Anos-modelo 2020 a 2022, só híbridos plug-in (T5)"),
    ).toBeVisible();
    await expect(plugin.getByText(/Até o reparo:/)).toBeVisible();
  });

  test("a 1ª geração do XC90 e a perua V40 mostram os motores fora da taxonomia", async ({
    page,
  }) => {
    await page.goto("/guia/xc90");
    const engines = page.getByRole("region", { name: "Motores vendidos no Brasil" });
    await expect(engines.getByText("V8", { exact: true })).toBeVisible();
    await expect(engines.getByText(/não teve o motor T5/)).toBeVisible();
    await expect(page.getByText(/ainda não estão nesta lista/)).toHaveCount(0);

    await page.goto("/guia/v40");
    await expect(page.getByText("2.0 Turbo", { exact: true })).toBeVisible();
    await expect(page.getByText("O Cross Country não teve o T3 no Brasil.")).toBeVisible();
    await expect(page.getByText(/Holanda/)).toHaveCount(0);
  });
});
