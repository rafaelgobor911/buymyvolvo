import { expect, test } from "@playwright/test";

// A fictitious seed listing (DDD 20): the click shows the preview page instead
// of opening the seller's WhatsApp.
const SLUG = "volvo-xc60-t5-dynamic-2014-goiania-go-d17";
const CODE = "d17";

test.describe("Contato pelo WhatsApp", () => {
  test("o clique registra o contato e mostra a mensagem com o código", async ({ page }) => {
    await page.goto(`/anuncio/${SLUG}`);
    const html = await page.content();
    expect(html).not.toContain("+5520");
    expect(html).not.toContain("wa.me");

    const button = page.getByRole("link", { name: "Falar com o vendedor no WhatsApp" });
    // Signed for this page view and network (Phase 18).
    await expect(button).toHaveAttribute(
      "href",
      new RegExp(`^/r/${CODE}\\?t=[0-9a-z]+\\.[\\w-]{22}$`),
    );
    await expect(
      page.getByText(
        /Você fala direto com o vendedor; a mensagem diz que você viu o carro no .+\. Não guardamos dados seus neste clique\./,
      ),
    ).toBeVisible();
    await button.click();

    await expect(page).toHaveURL(/\/r\/previa\/VX-[2-9A-Z]{5}$/);
    const ref = page.url().split("/").pop()!;
    await expect(page.getByRole("heading", { name: "Prévia do contato" })).toBeVisible();
    await expect(page.getByRole("blockquote")).toHaveText(
      new RegExp(
        `^Olá! Vi seu Volvo XC60 T5 Dynamic 2014 anunciado no .+ \\(https?://[^)]+/a/${ref}\\)\\. Ainda está disponível\\? \\(ref\\. ${ref}\\)$`,
      ),
    );

    // The message's own link: the messaging app's preview leads to the listing page.
    const preview = await page.request.get(`/a/${ref}`, {
      maxRedirects: 0,
      headers: { "user-agent": "WhatsApp/2.24.1.1 A" },
    });
    expect(preview.headers()["location"]).toBe(`/anuncio/${SLUG}`);

    await page.getByRole("link", { name: "Voltar ao anúncio" }).click();
    await expect(page).toHaveURL(new RegExp(`/anuncio/${SLUG}$`));
  });

  test("sem a assinatura da página, o link de contato volta ao anúncio sem o telefone", async ({
    page,
    request,
  }) => {
    const IPHONE =
      "Mozilla/5.0 (iPhone; CPU iPhone OS 18_1 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.1 Mobile/15E148 Safari/604.1";
    // Opened directly (the 51 contacts of "navegador 01"): no signature.
    const direct = await request.get(`/r/${CODE}`, {
      maxRedirects: 0,
      headers: { "user-agent": IPHONE, "sec-fetch-site": "none" },
    });
    expect(direct.status()).toBe(302);
    expect(direct.headers()["location"]).toBe(`/anuncio/${SLUG}?contato=repetir`);

    // Signed for one network, clicked from another (the robot of 19/12 changed IP every time).
    const html = await (
      await request.get(`/anuncio/${SLUG}`, { headers: { "x-forwarded-for": "203.0.113.7" } })
    ).text();
    const href = html.match(new RegExp(`href="(/r/${CODE}\\?t=[^"]+)"`))?.[1];
    expect(href).toBeTruthy();
    const referer = `http://localhost/anuncio/${SLUG}`;
    const other = await request.get(href!, {
      maxRedirects: 0,
      headers: { "user-agent": IPHONE, "x-forwarded-for": "198.51.100.7", referer },
    });
    expect(other.headers()["location"]).toBe(`/anuncio/${SLUG}?contato=repetir`);
    // A program posing as Chrome 130 without the browser's Sec-Fetch headers.
    const fake = await request.get(href!, {
      maxRedirects: 0,
      headers: {
        "user-agent":
          "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/130.0.0.0 Safari/537.36",
        "x-forwarded-for": "203.0.113.7",
        referer,
      },
    });
    expect(fake.headers()["location"]).toBe(`/anuncio/${SLUG}?contato=repetir`);

    // An iPhone (no Sec-Fetch headers in older WebKit) on the same network, from the page: goes through.
    const same = await request.get(href!, {
      maxRedirects: 0,
      headers: { "user-agent": IPHONE, "x-forwarded-for": "203.0.113.9", referer },
    });
    expect(same.headers()["location"]).toMatch(/^\/r\/previa\/VX-[2-9A-Z]{5}$/);

    // The person lands on the page with a note and a fresh button.
    await page.goto(`/anuncio/${SLUG}?contato=repetir`);
    await expect(
      page.getByRole("status").filter({ hasText: "Toque no botão de novo" }),
    ).toBeVisible();
  });

  test("robôs, pré-carregamento e HEAD não registram contato nem veem o telefone", async ({
    request,
  }) => {
    const bot = await request.get(`/r/${CODE}`, {
      maxRedirects: 0,
      headers: { "user-agent": "facebookexternalhit/1.1" },
    });
    expect(bot.status()).toBe(302);
    expect(bot.headers()["location"]).toBe(`/anuncio/${SLUG}`);
    expect(bot.headers()["x-robots-tag"]).toContain("noindex");

    const prefetch = await request.get(`/r/${CODE}`, {
      maxRedirects: 0,
      headers: { "sec-purpose": "prefetch" },
    });
    expect(prefetch.status()).toBe(204);
    expect((await request.head(`/r/${CODE}`)).status()).toBe(204);

    const unknown = await request.get("/r/zz9999", { maxRedirects: 0 });
    expect(unknown.headers()["location"]).toBe("/busca");
  });

  test("o link curto da mensagem leva ao anúncio; robots.txt bloqueia /r/", async ({ request }) => {
    const short = await request.get(`/a/${CODE}`, { maxRedirects: 0 });
    expect(short.status()).toBe(302);
    expect(short.headers()["location"]).toBe(`/anuncio/${SLUG}`);

    const robots = await (await request.get("/robots.txt")).text();
    expect(robots).toContain("Disallow: /r/");
  });
});
