import { describe, expect, it } from "vitest";

import { confirmationEmail, matchesEmail, renewalEmail } from "./email";
import { resendMailer } from "./mailer";

const site = { name: "Buy My Volvo", url: "https://site.example", disclaimer: "Não afiliado." };
const listing = (n: number) => ({
  url: `https://site.example/anuncio/x-${n}?utm_source=alerta`,
  title: "XC60 T8 Inscription",
  years: "2021/2022",
  price: "R$ 250.000",
  km: "30.000 km",
  place: "Curitiba, PR",
  photoUrl: null,
});

describe("alert e-mails", () => {
  it("asks for confirmation and says what happens without it", () => {
    const email = confirmationEmail({
      site,
      label: "XC60 · Até R$ 250.000",
      manageUrl: "https://site.example/alertas/abc",
      alreadyActive: false,
      confirmHours: 48,
    });
    expect(email.subject).toBe("Confirme seu alerta: XC60 · Até R$ 250.000");
    expect(email.html).toContain('href="https://site.example/alertas/abc"');
    expect(email.text).toContain("48 horas");
    expect(email.text).toContain("Não afiliado.");
  });

  it("escapes what comes from the search", () => {
    const email = confirmationEmail({
      site,
      label: '“<script>alert("x")</script>”',
      manageUrl: "https://site.example/alertas/abc",
      alreadyActive: true,
      confirmHours: 48,
    });
    expect(email.html).not.toContain("<script>");
    expect(email.html).toContain("&lt;script&gt;");
  });

  it("lists the new listings, with a link to the rest", () => {
    const one = matchesEmail({
      site,
      label: "XC60",
      listings: [listing(1)],
      total: 1,
      searchUrl: "https://site.example/busca?modelo=xc60",
      manageUrl: "https://site.example/alertas/abc",
      cancelUrl: "https://site.example/alertas/abc?cancelar=1",
    });
    expect(one.subject).toBe("Novo anúncio para o seu alerta: XC60 T8 Inscription 2021/2022");
    expect(one.text).toContain("Cancelar este alerta: https://site.example/alertas/abc?cancelar=1");

    const many = matchesEmail({
      site,
      label: "XC60",
      listings: [listing(1), listing(2)],
      total: 12,
      searchUrl: "https://site.example/busca?modelo=xc60",
      manageUrl: "https://site.example/alertas/abc",
      cancelUrl: "https://site.example/alertas/abc?cancelar=1",
    });
    expect(many.subject).toBe("12 novos anúncios para o seu alerta: XC60");
    expect(many.text).toContain("Ver todos os 12");
  });

  it("offers to keep the alert before it ends", () => {
    const email = renewalEmail({
      site,
      label: "XC90",
      expiresAt: new Date("2027-06-10T12:00:00Z"),
      months: 6,
      manageUrl: "https://site.example/alertas/abc",
      cancelUrl: "https://site.example/alertas/abc?cancelar=1",
    });
    expect(email.subject).toBe("Seu alerta vence em 10/06/2027: quer manter?");
    expect(email.text).toContain("mais 6 meses");
  });
});

describe("Resend mailer", () => {
  it("posts the message with the key in the header and an idempotency key", async () => {
    const calls: Array<{ url: string; init: RequestInit }> = [];
    const mailer = resendMailer("re_test", "Buy My Volvo <alertas@site.example>", {
      fetch: (async (url: string, init: RequestInit) => {
        calls.push({ url, init });
        return new Response(JSON.stringify({ id: "1" }), { status: 200 });
      }) as typeof fetch,
      sleep: async () => {},
    });
    await mailer.send({
      to: "a@b.example",
      subject: "Oi",
      html: "<p>Oi</p>",
      text: "Oi",
      headers: { "List-Unsubscribe": "<https://site.example/x>" },
      idempotencyKey: "k1",
    });
    expect(calls[0]!.url).toBe("https://api.resend.com/emails");
    const headers = calls[0]!.init.headers as Record<string, string>;
    expect(headers.Authorization).toBe("Bearer re_test");
    expect(headers["Idempotency-Key"]).toBe("k1");
    expect(JSON.parse(String(calls[0]!.init.body))).toMatchObject({
      from: "Buy My Volvo <alertas@site.example>",
      to: ["a@b.example"],
      headers: { "List-Unsubscribe": "<https://site.example/x>" },
    });
  });

  it("fails with the service's message, never the key", async () => {
    const mailer = resendMailer("re_secret", "x@site.example", {
      fetch: (async () =>
        new Response(JSON.stringify({ message: "Domain not verified" }), {
          status: 403,
        })) as unknown as typeof fetch,
      sleep: async () => {},
    });
    const error = await mailer
      .send({ to: "a@b.example", subject: "s", html: "h", text: "t" })
      .catch((e: Error) => e);
    expect((error as Error).message).toBe("Resend 403: Domain not verified");
    expect((error as Error).message).not.toContain("re_secret");
  });
});
