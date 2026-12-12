import { expect, test } from "@playwright/test";

test.describe("Home", () => {
  test("renders the search, safety tips and mandatory disclaimers", async ({ page }) => {
    await page.goto("/");

    await expect(page).toHaveTitle("Volvo usados e seminovos à venda | Buy My Volvo");
    await expect(page.getByRole("heading", { level: 1 })).toHaveText(
      "Encontre seu próximo Volvo usado.",
    );

    const search = page.getByRole("searchbox", { name: "Buscar anúncios" });
    await expect(search).toBeVisible();

    await expect(page.getByRole("heading", { name: "Compre com segurança" })).toBeVisible();
    await expect(page.getByText("Não afiliado à Volvo Car Corporation.")).toBeVisible();
    await expect(page.getByText(/reúne anúncios de Volvo seminovos e usados/)).toBeVisible();
  });

  test("submits the search as a GET to /busca", async ({ page }) => {
    await page.goto("/");
    await page.getByRole("searchbox", { name: "Buscar anúncios" }).fill("s60 t5");
    await page.getByRole("button", { name: "Buscar" }).click();
    await expect(page).toHaveURL(/\/busca\?q=s60\+t5$/);
  });

  test("o carrossel mostra os posts mais recentes e leva ao anúncio", async ({ page }) => {
    await page.goto("/");
    const carousel = page.getByRole("region", { name: "Anúncios recentes do Instagram" });
    await expect(carousel.getByText("1 de 6")).toBeVisible();
    // Preview mode: a plate in place of the post, never a frame from Instagram.
    await expect(
      carousel.getByText("Prévia: num anúncio real, aqui aparece o post do Instagram.").first(),
    ).toBeVisible();
    await expect(page.locator("iframe")).toHaveCount(0);

    const first = carousel.getByRole("link", { name: "Volvo XC60 T8 Polestar Engineered" });
    await expect(first).toBeVisible();
    await carousel.getByRole("button", { name: "Próximo anúncio" }).click();
    await expect(carousel.getByText("2 de 6")).toBeVisible();
    await expect(first).toBeHidden();
    await carousel.getByRole("button", { name: "Anúncio anterior" }).click();
    await expect(carousel.getByText("1 de 6")).toBeVisible();

    const pause = carousel.getByRole("button", { name: "Pausar o carrossel" });
    await pause.click();
    await expect(
      carousel.getByRole("button", { name: "Passar os anúncios sozinho" }),
    ).toBeVisible();

    // The cars in the carousel are not repeated under "Anúncios recentes".
    const recent = page.locator("section", {
      has: page.getByRole("heading", { name: "Anúncios recentes", exact: true }),
    });
    await expect(recent.getByRole("listitem")).toHaveCount(6);
    await expect(recent.locator('a[href$="-d12"]')).toHaveCount(0);

    await first.click();
    await expect(page).toHaveURL(
      /\/anuncio\/volvo-xc60-t8-polestar-engineered-2020-sao-paulo-sp-d12$/,
    );
  });

  test("com o pedido de menos movimento, o carrossel não passa sozinho", async ({ page }) => {
    await page.emulateMedia({ reducedMotion: "reduce" });
    await page.goto("/");
    const carousel = page.getByRole("region", { name: "Anúncios recentes do Instagram" });
    await expect(
      carousel.getByRole("button", { name: "Passar os anúncios sozinho" }),
    ).toBeVisible();
  });

  test("toggles between light and dark themes", async ({ page }) => {
    await page.emulateMedia({ colorScheme: "light" });
    await page.goto("/");
    const html = page.locator("html");
    await expect(html).not.toHaveClass(/dark/);

    await page.getByRole("button", { name: "Ativar tema escuro" }).click();
    await expect(html).toHaveClass(/dark/);
  });
});
