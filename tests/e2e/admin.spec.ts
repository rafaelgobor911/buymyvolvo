import { expect, type Page, test } from "@playwright/test";

// Fictitious seed listings waiting in moderation (scripts/db/fixtures.ts).
const seedId = (n: number) => `00000000-0000-4000-8000-${String(n).padStart(12, "0")}`;
const XC60_POLESTAR = seedId(60);
const XC40_TWIN = seedId(64);
const REPASSE_WITH_DEPOSIT = seedId(65);

async function signIn(page: Page) {
  await page.goto("/admin/entrar");
  await page.getByRole("button", { name: "Entrar como admin de teste" }).click();
  await expect(page.getByRole("heading", { name: "Início" })).toBeVisible();
}

test.describe("Admin", () => {
  test("sem login, o admin leva à tela de entrada", async ({ page }) => {
    await page.goto("/admin/moderacao");
    await expect(page).toHaveURL(/\/admin\/entrar$/);
    await expect(page.getByRole("heading", { name: "Entrar no admin" })).toBeVisible();
    // No Supabase project in tests: Google and the e-mail link are shown but disabled.
    await expect(page.getByRole("button", { name: "Entrar com Google" })).toBeDisabled();
    await expect(page.getByRole("button", { name: "Receber link de acesso" })).toBeDisabled();
  });

  test("início mostra a fila e os alertas; a navegação leva à moderação", async ({ page }) => {
    await signIn(page);
    await expect(page.getByText(/anúncio\(s\) em moderação/)).toBeVisible();
    await page.getByRole("link", { name: "Moderação", exact: true }).click();
    await expect(page.getByRole("heading", { name: /^Moderação \(\d+\)$/ })).toBeVisible();
    await expect(page.getByRole("link", { name: /^Autorizados \(\d+\)$/ })).toBeVisible();
  });

  test("a fila filtra por modelo e a navegação do anúncio continua no filtro", async ({ page }) => {
    await signIn(page);
    await page.goto("/admin/moderacao");
    const form = page.getByRole("form", { name: "Filtrar a fila" });
    await form.getByLabel("Modelo").selectOption("xc60");
    await form.getByRole("button", { name: "Filtrar" }).click();
    await expect(page).toHaveURL(/\/admin\/moderacao\?modelo=xc60$/);
    await expect(form.getByLabel("Modelo")).toHaveValue("xc60");
    // Other tests write to the queue at the same time: check the shape, not the counts.
    const items = page.getByRole("main").locator("ol > li");
    await expect(items.first()).toBeVisible();
    for (const text of await items.allInnerTexts()) expect(text).toMatch(/^Volvo XC60/);
    await expect(page.getByRole("link", { name: /^A contatar \(\d+\)$/ })).toHaveAttribute(
      "href",
      "/admin/moderacao?etapa=contatar&modelo=xc60",
    );

    // The listing page keeps the filter in previous/next and in the way back to the queue.
    await page.goto(`/admin/moderacao/${XC60_POLESTAR}?modelo=xc60`);
    const back = page.getByRole("link", { name: /^Fila \(XC60: \d+\)$/ });
    await expect(back).toHaveAttribute("href", /^\/admin\/moderacao\?modelo=xc60/);
    const nav = page.getByRole("navigation", { name: "Navegar na fila" });
    await expect(nav.getByText(/^\d+ de \d+$/)).toBeVisible();
    for (const href of await nav
      .getByRole("link")
      .evaluateAll((links) => links.map((a) => a.getAttribute("href")))) {
      expect(href).toMatch(/\?modelo=xc60$/);
    }

    // A listing outside the filter says so.
    await page.goto(`/admin/moderacao/${XC60_POLESTAR}?modelo=xc40`);
    await expect(page.getByText(/não está no filtro da fila \(XC40\)/)).toBeVisible();
  });

  test("moderação mostra o post e o motivo; rejeitar pede o motivo", async ({ page }, info) => {
    test.skip(info.project.name !== "desktop", "Writes run once, on desktop.");
    await signIn(page);
    await page.goto(`/admin/moderacao/${REPASSE_WITH_DEPOSIT}`, { waitUntil: "networkidle" });
    await expect(page.getByText(/Repasse ou ágio com pedido de sinal/).first()).toBeVisible();
    await expect(page.getByText(/Somente pix de sinal pra reservar/)).toBeVisible();

    await page.keyboard.press("r");
    const reason = page.getByLabel("Motivo da rejeição");
    await expect(reason).toBeFocused();
    await reason.selectOption("Suspeita de golpe");
    await page.getByRole("button", { name: "Rejeitar" }).click();
    await expect(page.getByRole("status").filter({ hasText: /rejeitado/ })).toBeVisible();

    // Rejected listings are not public.
    const short = await page.request.get("/a/d65", { maxRedirects: 0 });
    expect(short.headers()["location"]).toBe("/busca");
  });

  test("aprovar pelo atalho publica o anúncio corrigido e registra o histórico", async ({
    page,
  }, info) => {
    test.skip(info.project.name !== "desktop", "Writes run once, on desktop.");
    await signIn(page);
    // Opened from the queue filtered by model: the next listing stays in the filter.
    await page.goto(`/admin/moderacao/${XC40_TWIN}?modelo=xc40`, { waitUntil: "networkidle" });
    const price = page.getByLabel("Preço (R$)");
    await price.fill("172.000");
    await price.press("Control+Enter");
    await expect(page).toHaveURL(/\?modelo=xc40&ok=aprovado$/);

    const short = await page.request.get("/a/d64", { maxRedirects: 0 });
    const location = short.headers()["location"]!;
    expect(location).toBe("/anuncio/volvo-xc40-twin-motor-2022-porto-alegre-rs-d64");
    await page.goto(location);
    await expect(page.getByText("R$ 172.000").first()).toBeVisible();

    await page.goto(`/admin/anuncios/${XC40_TWIN}`);
    // The audit trail is append-only, so earlier runs may have left entries too.
    await expect(page.getByText("Aprovou").first()).toBeVisible();
    await expect(page.getByText("Preço: R$ 175.000 → R$ 172.000").first()).toBeVisible();
  });

  test("configurações validam a mensagem e mostram a prévia", async ({ page }) => {
    await signIn(page);
    await page.goto("/admin/configuracoes", { waitUntil: "networkidle" });
    const template = page.getByLabel("Mensagem do comprador no WhatsApp");
    await expect(
      page.getByText(/Olá! Tenho interesse no Volvo XC60 T8 Polestar Engineered 2024/),
    ).toBeVisible();
    await template.fill("Oi {nome}, vi seu {modelo}");
    await expect(page.getByText("Oi {nome}, vi seu XC60")).toBeVisible();
    await page.getByRole("button", { name: "Salvar configurações" }).click();
    await expect(
      page.getByRole("alert").filter({ hasText: /Corrija os campos marcados/ }),
    ).toBeVisible();
    await expect(page.getByText(/Inclua \{ref\}/)).toBeVisible();
  });

  test("no celular, a moderação mostra a autorização, o post e o formulário", async ({
    page,
  }, info) => {
    test.skip(info.project.name !== "mobile", "Mobile layout check.");
    await signIn(page);
    await page.goto(`/admin/moderacao/${XC60_POLESTAR}`);
    await expect(page.getByRole("heading", { name: "Autorização do vendedor" })).toBeVisible();
    await expect(page.getByTestId("invite-message")).toContainText("/autorizar/d60.");
    await expect(page.getByRole("heading", { name: "Post original" })).toBeVisible();
    // Invited, not authorized yet: nothing to approve.
    await expect(page.getByRole("button", { name: /Aprovar e publicar/ })).toHaveCount(0);
    await expect(
      page.getByText("Aprovar fica disponível depois da autorização do vendedor."),
    ).toBeVisible();
    await expect(page.getByLabel("Modelo", { exact: true })).toHaveValue("xc60");
  });
});
