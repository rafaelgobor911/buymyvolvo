import { expect, test } from "@playwright/test";

const GOOGLEBOT = "Mozilla/5.0 (compatible; Googlebot/2.1; +http://www.google.com/bot.html)";
const LISTING = "/anuncio/volvo-xc90-t8-inscription-2020-sao-paulo-sp-d36";

/** The <head> a crawler gets in the first HTML (metadata is blocking for bots). */
async function crawlerHead(request: import("@playwright/test").APIRequestContext, path: string) {
  const response = await request.get(path, { headers: { "User-Agent": GOOGLEBOT } });
  const html = await response.text();
  return { status: response.status(), head: html.slice(0, html.indexOf("</head>")), html };
}

test.describe("SEO", () => {
  test("página de modelo: dados, faixa de preço e links internos", async ({ page }) => {
    await page.goto("/volvo/xc60");
    await expect(
      page.getByRole("heading", { level: 1, name: "Volvo XC60 usados e seminovos à venda" }),
    ).toBeVisible();
    await expect(page).toHaveTitle("Volvo XC60 usados e seminovos à venda | Buy My Volvo");
    await expect(page.getByRole("heading", { name: "Faixa de preços pedidos" })).toBeVisible();
    await expect(page.getByText(/não uma tabela de referência \(como a FIPE\)/)).toBeVisible();
    await page.getByRole("link", { name: /^T8 \d+$/ }).click();
    await expect(page).toHaveURL(/\/volvo\/xc60\/t8$/);
    await expect(
      page.getByRole("heading", { level: 1, name: "Volvo XC60 T8 usados e seminovos à venda" }),
    ).toBeVisible();
    await expect(page.getByRole("navigation", { name: "Navegação estrutural" })).toContainText(
      "Volvo usados/XC60/T8",
    );
  });

  test("caminhos inválidos dão 404 e maiúsculas, 308", async ({ request }) => {
    expect((await request.get("/volvo/xc60/zz")).status()).toBe(404);
    expect((await request.get("/volvo/xc61")).status()).toBe(404);
    const redirect = await request.get("/volvo/XC60/T8", { maxRedirects: 0 });
    expect(redirect.status()).toBe(308);
    expect(redirect.headers().location).toMatch(/\/volvo\/xc60\/t8$/);
  });

  test("robôs recebem canonical, descrição e noindex no <head>", async ({ request }) => {
    const model = await crawlerHead(request, "/volvo/xc60/t8/sp?utm_source=x");
    expect(model.head).toMatch(/<link rel="canonical" href="[^"]+\/volvo\/xc60\/t8\/sp"/);
    expect(model.head).toMatch(/<meta name="description" content="\d+ anúncios de Volvo XC60 T8/);
    expect(model.head).not.toContain('name="robots"');
    const listing = await crawlerHead(request, LISTING);
    expect(listing.head).toMatch(
      /<title>Volvo XC90 T8 Inscription [\d/]+ usado em São Paulo, SP \| Buy My Volvo<\/title>/,
    );
    // Never sold here, no listings: rendered, but out of the index.
    const empty = await crawlerHead(request, "/volvo/v90");
    expect(empty.status).toBe(200);
    expect(empty.head).toContain('<meta name="robots" content="noindex, follow"/>');
    const search = await crawlerHead(request, "/busca?q=xc60");
    expect(search.head).toContain('<meta name="robots" content="noindex, follow"/>');
  });

  test("robôs de IA também recebem título e descrição no <head>", async ({ request }) => {
    for (const userAgent of [
      "Mozilla/5.0 AppleWebKit/537.36 (KHTML, like Gecko); compatible; OAI-SearchBot/1.3; +https://openai.com/searchbot",
      "Mozilla/5.0 (compatible; PerplexityBot/1.0; +https://perplexity.ai/perplexitybot)",
      "Mozilla/5.0 AppleWebKit/537.36 (KHTML, like Gecko; compatible; ClaudeBot/1.0; +claudebot@anthropic.com)",
    ]) {
      const html = await (
        await request.get("/volvo/xc60", { headers: { "User-Agent": userAgent } })
      ).text();
      const head = html.slice(0, html.indexOf("</head>"));
      expect(head, userAgent).toMatch(
        /<meta name="description" content="\d+ anúncios de Volvo XC60/,
      );
      expect(head, userAgent).toMatch(/<link rel="canonical" href="[^"]+\/volvo\/xc60"/);
    }
  });

  test("anúncio ativo tem Car + Offer em JSON-LD", async ({ request }) => {
    const { html } = await crawlerHead(request, LISTING);
    const blocks = [...html.matchAll(/<script type="application\/ld\+json">(.*?)<\/script>/g)].map(
      (m) => JSON.parse(m[1]!) as unknown,
    );
    const car = blocks.flat().find((b) => (b as { "@type"?: string })["@type"] === "Car");
    expect(car).toMatchObject({
      brand: { name: "Volvo" },
      model: "XC90",
      offers: { "@type": "Offer", priceCurrency: "BRL" },
    });
  });

  test("imagem de compartilhamento gerada para modelo, guia e anúncio sem foto", async ({
    request,
  }) => {
    for (const [path, image] of [
      ["/volvo/xc60/t8", "/og/volvo/xc60/t8"],
      ["/guia/xc60", "/og/guia/xc60"],
      [LISTING, `/og${LISTING}`],
    ] as const) {
      const { head } = await crawlerHead(request, path);
      expect(head, path).toContain(`<meta property="og:image" content="`);
      expect(head, path).toContain(`${image}"/>`);
      const response = await request.get(image);
      expect(response.status(), image).toBe(200);
      expect(response.headers()["content-type"]).toBe("image/png");
    }
    expect((await request.get("/og/volvo/zz")).status()).toBe(404);
  });

  test("sitemap e robots.txt", async ({ request }) => {
    const sitemap = await (await request.get("/sitemap.xml")).text();
    expect(sitemap).toContain("/volvo/xc60</loc>");
    // Model pages carry the date of their newest listing.
    expect(sitemap).toMatch(/\/volvo\/xc60<\/loc>\s*<lastmod>\d{4}-\d{2}-\d{2}T/);
    expect(sitemap).toContain(`${LISTING}</loc>`);
    expect(sitemap).not.toContain("/busca");
    expect(sitemap).not.toContain("/volvo/v90<");
    const robots = await (await request.get("/robots.txt")).text();
    expect(robots).toMatch(/Sitemap: .*\/sitemap\.xml/);
    expect(robots).toContain("Disallow: /r/");
  });

  test("anúncio leva às páginas do modelo, do motor e do estado", async ({ page }) => {
    await page.goto(LISTING);
    const links = page.getByRole("list", { name: "Mais XC90 à venda" });
    await expect(links.getByRole("link", { name: /^Todos os XC90 \d+$/ })).toHaveAttribute(
      "href",
      "/volvo/xc90",
    );
    await expect(links.getByRole("link", { name: /^XC90 T8 em São Paulo \d+$/ })).toHaveAttribute(
      "href",
      "/volvo/xc90/t8/sp",
    );
  });

  test("arquivo da chave do IndexNow", async ({ request }) => {
    const response = await request.get("/indexnow-key.txt");
    expect(response.status()).toBe(200);
    expect(response.headers()["content-type"]).toMatch(/^text\/plain/);
    expect(await response.text()).toMatch(/^[0-9a-f]{32}$/);
  });
});
