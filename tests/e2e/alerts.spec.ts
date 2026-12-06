import { readdir, readFile } from "node:fs/promises";
import path from "node:path";

import { expect, type Page, test } from "@playwright/test";

import { type EmailMessage, OUTBOX_DIR } from "../../src/lib/alerts/mailer";

/**
 * Search alerts with the local outbox (demo mode writes each e-mail as JSON in
 * .data/emails). Addresses use the e2e domain that global-setup cleans up.
 */
const E2E_ALERT_DOMAIN = "alertas-e2e.example.com";

/**
 * E-mails in the outbox, newest last. Kept here, not in the mailer: reading a
 * folder by dynamic names makes the build trace the whole project.
 */
async function readOutbox(): Promise<EmailMessage[]> {
  const files = (await readdir(OUTBOX_DIR).catch(() => [] as string[])).filter((f) =>
    f.endsWith(".json"),
  );
  files.sort();
  return Promise.all(
    files.map(
      async (f) => JSON.parse(await readFile(path.join(OUTBOX_DIR, f), "utf8")) as EmailMessage,
    ),
  );
}

async function emailTo(address: string): Promise<EmailMessage> {
  let found: EmailMessage | undefined;
  await expect
    .poll(
      async () => {
        found = (await readOutbox()).findLast((m) => m.to === address);
        return found?.subject ?? "";
      },
      { timeout: 10_000 },
    )
    .toMatch(/^Confirme seu alerta: /);
  return found!;
}

/** The path of the first link after `label:` in the plain-text e-mail. */
function linkPath(message: EmailMessage, label: string) {
  const match = new RegExp(`${label}: (\\S+)`).exec(message.text);
  expect(match, `link "${label}" no e-mail`).not.toBeNull();
  const url = new URL(match![1]!);
  return `${url.pathname}${url.search}`;
}

async function subscribe(page: Page, address: string) {
  await page.goto("/busca?modelo=xc60");
  const form = page.getByRole("region", { name: "Receba os próximos por e-mail" });
  await expect(form.getByText("Alerta: XC60")).toBeVisible();
  await form.getByRole("textbox", { name: "Seu e-mail" }).fill(address);
  await form.getByRole("checkbox", { name: /Quero receber por e-mail/ }).check();
  await form.getByRole("button", { name: "Criar alerta" }).click();
  await expect(form.getByRole("status")).toContainText(
    `Quase lá: enviamos um link para ${address}.`,
  );
  return emailTo(address);
}

async function confirm(page: Page, managePath: string) {
  await page.goto(managePath);
  await expect(page.getByRole("heading", { name: "Falta confirmar o alerta" })).toBeVisible();
  await page.getByRole("button", { name: "Confirmar alerta" }).click();
  await expect(page.getByRole("status")).toContainText("Alerta confirmado.");
  await expect(page.getByText(/^Ativo até \d{2}\/\d{2}\/\d{4}$/)).toBeVisible();
}

test.describe("Alertas de busca", () => {
  test("assinar, confirmar pelo e-mail e cancelar", async ({ page }, testInfo) => {
    const address = `busca-${testInfo.project.name}-${Date.now()}@${E2E_ALERT_DOMAIN}`;
    const message = await subscribe(page, address);
    expect(message.subject).toBe("Confirme seu alerta: XC60");
    expect(message.html).toContain("Confirmar alerta");
    expect(message.text).toContain("Se você não pediu este alerta, ignore este e-mail");

    const managePath = linkPath(message, "Confirmar alerta");
    expect(managePath).toMatch(/^\/alertas\/[0-9a-f-]{36}\.[A-Za-z0-9_-]{22}$/);
    await confirm(page, managePath);

    // The link works as a credential: no indexing, no referrer, the address masked.
    await expect(page.locator('meta[name="referrer"]')).toHaveAttribute("content", "no-referrer");
    await expect(page.locator('meta[name="robots"]')).toHaveAttribute("content", /noindex/);
    await expect(
      page.getByRole("heading", { name: /^Alertas de b•+@alertas-e2e\.example\.com$/ }),
    ).toBeVisible();
    expect(await page.content()).not.toContain(address);

    await page.goto(`${managePath}?cancelar=1`);
    await expect(page.getByRole("heading", { name: "Cancelar este alerta?" })).toBeVisible();
    await page.getByRole("button", { name: "Cancelar alerta" }).click();
    await expect(page.getByRole("status")).toContainText("Alerta cancelado.");

    await page.goto(managePath);
    await expect(page.getByText(/^Este link não vale mais/)).toBeVisible();
  });

  test("cancelamento em um clique pelo programa de e-mail (RFC 8058)", async ({
    page,
    request,
  }, testInfo) => {
    const address = `um-clique-${testInfo.project.name}-${Date.now()}@${E2E_ALERT_DOMAIN}`;
    const managePath = linkPath(await subscribe(page, address), "Confirmar alerta");
    await confirm(page, managePath);
    const code = managePath.split("/").pop()!;

    // Opening the address (or a link scanner) only leads to the page with the button.
    const opened = await request.get(`/api/alertas/${code}/cancelar`, { maxRedirects: 0 });
    expect(opened.status()).toBe(303);
    expect(opened.headers().location).toMatch(new RegExp(`/alertas/${code}\\?cancelar=1$`));
    await page.goto(managePath);
    await expect(page.getByText(/^Ativo até/)).toBeVisible();

    // Change the last character of the signature (to one it is not already).
    const badCode = code.slice(0, -1) + (code.endsWith("A") ? "B" : "A");
    const bad = await request.post(`/api/alertas/${badCode}/cancelar`, {
      form: { "List-Unsubscribe": "One-Click" },
    });
    expect(bad.status()).toBe(404);

    const oneClick = await request.post(`/api/alertas/${code}/cancelar`, {
      form: { "List-Unsubscribe": "One-Click" },
    });
    expect(oneClick.status()).toBe(200);
    await page.goto(managePath);
    await expect(page.getByText(/^Este link não vale mais/)).toBeVisible();
  });

  test("link inválido e alerta no anúncio que já foi vendido", async ({ page }) => {
    await page.goto("/alertas/qualquer-coisa");
    await expect(page.getByText(/^Este link não vale mais/)).toBeVisible();
    await expect(page.getByRole("link", { name: "Criar um alerta na busca" })).toBeVisible();

    await page.goto("/volvo/xc60");
    await expect(
      page.getByRole("region", { name: "Receba os próximos Volvo XC60 por e-mail" }),
    ).toBeVisible();

    await page.goto("/anuncio/volvo-v40-t4-r-design-2017-sao-paulo-sp-d62");
    const similar = page.getByRole("region", { name: "Avise-me quando entrar um parecido" });
    await expect(
      similar.getByText("Alerta: V40 (inclui Cross Country) · A partir de 2015 · Até 2019"),
    ).toBeVisible();
  });
});
