import { expect, type Page, test } from "@playwright/test";

/** Contacts EE-FUP001/002 on d63 come from global-setup.ts (5 and 6 days ago). */
const TITLE = "Volvo XC90 T8 Inscription 2020";

async function signIn(page: Page) {
  await page.goto("/admin/entrar");
  await page.getByRole("button", { name: "Entrar como admin de teste" }).click();
  await expect(page.getByRole("heading", { name: "Início" })).toBeVisible();
}

test.describe("Admin: acompanhamento", () => {
  test("pergunta ao vendedor e registra a venda pelo site", async ({ page }, info) => {
    test.skip(info.project.name !== "desktop", "Writes run once, on desktop.");
    await signIn(page);
    await expect(
      page.getByRole("link", { name: /vendedor\(es\) para perguntar se a venda saiu/ }),
    ).toBeVisible();

    await page.goto("/admin/acompanhamento", { waitUntil: "networkidle" });
    await expect(page.getByRole("link", { name: /^Para perguntar \(\d+\)$/ })).toHaveAttribute(
      "aria-current",
      "page",
    );
    const card = page.getByRole("article").filter({ hasText: "EE-FUP001" });
    await expect(card.getByRole("link", { name: TITLE })).toBeVisible();
    // No @ on the demo listing: the seller is named by the WhatsApp of the listing.
    await expect(card.getByRole("heading", { name: "(20) 91000-0063" })).toBeVisible();
    await expect(card.getByText("WhatsApp do anúncio")).toBeVisible();

    // The message names the listing and both codes (oldest first).
    const message = card.getByLabel("Mensagem para o vendedor");
    await expect(message).toHaveValue(
      new RegExp(
        `2 compradores clicaram no seu anúncio do ${TITLE} \\(ref\\. EE-FUP002, EE-FUP001\\)`,
      ),
    );
    await message.fill("Olá! Conseguiu vender o XC90? (ref. EE-FUP002, EE-FUP001)");
    await expect(card.getByRole("link", { name: "Abrir o WhatsApp" })).toHaveAttribute(
      "href",
      `https://wa.me/5520910000063?text=${encodeURIComponent("Olá! Conseguiu vender o XC90? (ref. EE-FUP002, EE-FUP001)")}`,
    );

    // Tests never open WhatsApp: "Já perguntei" records the question too.
    await card.getByRole("button", { name: "Já perguntei" }).click();
    await expect(card.getByText(/^Perguntado em/)).toBeVisible();
    const form = card.getByRole("form", { name: "Resposta do vendedor" });
    await form.getByLabel("Vendeu para quem veio do site").check();
    await form.getByRole("button", { name: "Salvar resposta" }).click();
    await expect(form.getByText("Diga qual contato comprou o carro.")).toBeVisible();
    await form.getByLabel(/Qual contato comprou/).selectOption({ label: "EE-FUP001" });
    await form.getByLabel("Observação (opcional)").fill("Fechou no fim de semana");
    await form.getByRole("button", { name: "Salvar resposta" }).click();
    await expect(page.getByRole("article").filter({ hasText: "EE-FUP001" })).toHaveCount(0);

    await page.getByRole("link", { name: "Respondidos" }).click();
    const done = page.getByRole("article").filter({ hasText: "EE-FUP001" });
    await expect(done.getByText("Vendeu para quem veio do site")).toBeVisible();
    await expect(done.getByText("(EE-FUP001)")).toBeVisible();
    await expect(done.getByText("Fechou no fim de semana")).toBeVisible();
    await expect(done.getByText("Vendido", { exact: true })).toBeVisible();

    // The listing history shows the question and the answer (the audit log
    // keeps the entries of earlier runs too: the newest comes first).
    await done.getByRole("link", { name: TITLE }).click();
    await expect(page.getByText("Registrou a resposta do vendedor").first()).toBeVisible();
    await expect(page.getByText("Resposta: Vendeu para quem veio do site").first()).toBeVisible();
  });
});
