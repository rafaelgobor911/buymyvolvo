import AxeBuilder from "@axe-core/playwright";
import { expect, test } from "@playwright/test";

/**
 * Automated accessibility check (axe, WCAG 2.1 A/AA) on the public pages, in
 * light and dark themes. It does not replace a manual review (keyboard,
 * screen reader), but catches contrast, names, labels and landmarks.
 */
const PAGES = [
  "/",
  "/busca?q=xc60",
  "/busca?q=nada+encontrado+aqui",
  "/volvo",
  "/volvo/xc60",
  "/volvo/xc60/t8/sp",
  "/guia",
  "/guia/xc40",
  "/alertas/link-invalido",
  "/anuncio/volvo-xc90-t8-inscription-2020-sao-paulo-sp-d36",
  "/anuncio/volvo-xc90-t8-inscription-2020-sao-paulo-sp-d36/remover",
  "/termos",
  "/privacidade",
  "/vendedor/entrar",
  "/admin/entrar",
];

for (const theme of ["light", "dark"] as const) {
  test.describe(`Acessibilidade (${theme === "light" ? "claro" : "escuro"})`, () => {
    // Reduced motion: the home carousel stays put, so the scan never lands in
    // the middle of a cross-fade (half-transparent text fails the contrast rule).
    test.use({ colorScheme: theme, reducedMotion: "reduce" });

    for (const path of PAGES) {
      test(path, async ({ page }) => {
        await page.goto(path, { waitUntil: "networkidle" });
        const results = await new AxeBuilder({ page })
          .withTags(["wcag2a", "wcag2aa", "wcag21a", "wcag21aa"])
          .analyze();
        const summary = results.violations.map((v) => ({
          rule: v.id,
          impact: v.impact,
          targets: v.nodes.slice(0, 5).map((n) => n.target.join(" ")),
        }));
        expect(summary).toEqual([]);
      });
    }
  });
}

const violations = async (page: import("@playwright/test").Page) =>
  (
    await new AxeBuilder({ page }).withTags(["wcag2a", "wcag2aa", "wcag21a", "wcag21aa"]).analyze()
  ).violations.map((v) => ({
    rule: v.id,
    targets: v.nodes.slice(0, 5).map((n) => n.target.join(" ")),
  }));

test.describe("Acessibilidade: banner e áreas logadas", () => {
  test.describe("banner de cookies aberto", () => {
    test.use({ storageState: { cookies: [], origins: [] } });
    test("home com o banner", async ({ page }) => {
      await page.route("https://www.googletagmanager.com/**", (r) => r.abort());
      await page.goto("/", { waitUntil: "networkidle" });
      await page.getByRole("button", { name: "Personalizar" }).click();
      expect(await violations(page)).toEqual([]);
    });
  });

  test("admin (login de teste)", async ({ page }, info) => {
    test.skip(info.project.name !== "desktop", "The admin is used on desktop.");
    await page.goto("/admin/entrar");
    await page.getByRole("button", { name: "Entrar como admin de teste" }).click();
    for (const path of [
      "/admin",
      "/admin/moderacao",
      "/admin/anuncios",
      "/admin/leads",
      "/admin/acompanhamento",
      "/admin/acompanhamento?aba=respondidos",
      "/admin/fontes",
      "/admin/fontes/sugeridas",
      "/admin/fontes/sugeridas?aba=sem-conta",
      // A hashtag listing: the field for the account of the post (Phase 16.4).
      "/admin/anuncios/00000000-0000-4000-8000-000000000056",
      "/admin/configuracoes",
      "/admin/anuncios/novo",
      // A listing whose seller was invited (authorization panel with the message).
      "/admin/moderacao/00000000-0000-4000-8000-000000000060",
    ]) {
      await page.goto(path, { waitUntil: "networkidle" });
      expect({ path, violations: await violations(page) }).toEqual({ path, violations: [] });
    }
  });

  test("formulário Anuncie seu Volvo e convite antigo", async ({ page }, info) => {
    test.skip(info.project.name !== "desktop", "Static pages: desktop is enough.");
    test.slow(); // first compile of several pages in dev
    await page.goto("/autorizar/d60.AAAAAAAAAAAAAAAAAAAAAA", { waitUntil: "networkidle" });
    await expect(page.getByRole("heading", { name: "Este convite não vale mais" })).toBeVisible();
    expect(await violations(page)).toEqual([]);
    // The public form, free since Phase 14 (no commission to set).
    await page.goto("/anunciar", { waitUntil: "networkidle" });
    await expect(page.getByRole("button", { name: "Enviar anúncio" })).toBeVisible();
    expect(await violations(page)).toEqual([]);
  });
});
