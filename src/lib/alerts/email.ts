/**
 * The search-alert e-mails (confirmation, new listings, renewal), as HTML and
 * plain text. Pure. Light, table-based HTML with inline styles and hex colors
 * (e-mail clients ignore stylesheets and oklch): Snow background, Paper card,
 * Fjord blue buttons. Every e-mail says why it arrived and how to stop it.
 */
export interface EmailSite {
  name: string;
  url: string;
  disclaimer: string;
}

export interface AlertEmailListing {
  url: string;
  title: string;
  years: string;
  price: string;
  km: string;
  place: string;
  photoUrl: string | null;
}

export interface RenderedEmail {
  subject: string;
  html: string;
  text: string;
}

const C = {
  snow: "#f4f7fa",
  paper: "#ffffff",
  graphite: "#15191e",
  stone: "#595e64",
  fjord: "#2e597c",
  onFjord: "#f9fafb",
  ice: "#e0edf8",
  hairline: "#d8dde1",
};
const FONT = "-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,Helvetica,Arial,sans-serif";

const esc = (s: string) =>
  s
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");

const dateBr = (d: Date) =>
  new Intl.DateTimeFormat("pt-BR", { timeZone: "America/Sao_Paulo" }).format(d);

function button(href: string, label: string) {
  return `<table role="presentation" cellpadding="0" cellspacing="0" style="margin:24px 0"><tr><td style="background:${C.fjord};border-radius:12px"><a href="${esc(href)}" style="display:inline-block;padding:14px 24px;color:${C.onFjord};font-weight:600;font-size:16px;text-decoration:none;font-family:${FONT}">${esc(label)}</a></td></tr></table>`;
}

function layout(site: EmailSite, body: string, footer: string, preheader: string) {
  return `<!doctype html>
<html lang="pt-BR"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><meta name="color-scheme" content="light"><title>${esc(site.name)}</title></head>
<body style="margin:0;padding:0;background:${C.snow};color:${C.graphite};font-family:${FONT}">
<div style="display:none;max-height:0;overflow:hidden">${esc(preheader)}</div>
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="background:${C.snow}"><tr><td align="center" style="padding:24px 16px">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="max-width:560px">
<tr><td style="padding:0 4px 16px;font-size:18px;font-weight:700;letter-spacing:-0.02em;color:${C.graphite}"><a href="${esc(site.url)}" style="color:${C.graphite};text-decoration:none">${esc(site.name)}</a></td></tr>
<tr><td style="background:${C.paper};border:1px solid ${C.hairline};border-radius:16px;padding:28px 24px;font-size:16px;line-height:1.5">${body}</td></tr>
<tr><td style="padding:16px 4px;font-size:13px;line-height:1.5;color:${C.stone}">${footer}<br>${esc(site.disclaimer)}</td></tr>
</table></td></tr></table></body></html>`;
}

function footerFor(
  site: EmailSite,
  links: { manageUrl: string; cancelUrl?: string },
): { html: string; text: string } {
  const why = `Você recebe este e-mail porque criou um alerta de busca no ${site.name}. Seu e-mail é usado só para os alertas.`;
  const html = `${esc(why)}<br><a href="${esc(links.manageUrl)}" style="color:${C.fjord}">Gerenciar meus alertas</a>${
    links.cancelUrl
      ? ` · <a href="${esc(links.cancelUrl)}" style="color:${C.fjord}">Cancelar este alerta</a>`
      : ""
  }`;
  const text = [
    why,
    `Gerenciar meus alertas: ${links.manageUrl}`,
    ...(links.cancelUrl ? [`Cancelar este alerta: ${links.cancelUrl}`] : []),
    site.disclaimer,
  ].join("\n");
  return { html, text };
}

/** Double opt-in: nothing is sent until the link is used. */
export function confirmationEmail(input: {
  site: EmailSite;
  label: string;
  manageUrl: string;
  alreadyActive: boolean;
  confirmHours: number;
}): RenderedEmail {
  const { site, label, manageUrl } = input;
  const footer = footerFor(site, { manageUrl });
  if (input.alreadyActive) {
    const subject = `Seu alerta já está ativo: ${label}`;
    const body = `<h1 style="margin:0 0 12px;font-size:22px;line-height:1.25">Seu alerta já está ativo</h1>
<p style="margin:0 0 8px">Alguém (provavelmente você) pediu de novo este alerta, que já estava valendo:</p>
<p style="margin:0;padding:12px 16px;background:${C.ice};border-radius:12px;font-weight:600">${esc(label)}</p>
<p style="margin:16px 0 0">Não precisa fazer nada. Para ver ou cancelar seus alertas:</p>${button(manageUrl, "Gerenciar meus alertas")}`;
    return {
      subject,
      html: layout(site, body, footer.html, `O alerta "${label}" já estava ativo.`),
      text: `Seu alerta já está ativo\n\n${label}\n\nNão precisa fazer nada. Para ver ou cancelar seus alertas: ${manageUrl}\n\n${footer.text}`,
    };
  }
  const subject = `Confirme seu alerta: ${label}`;
  const body = `<h1 style="margin:0 0 12px;font-size:22px;line-height:1.25">Confirme seu alerta de busca</h1>
<p style="margin:0 0 8px">Assim que entrar um Volvo que combine com esta busca, avisamos por e-mail:</p>
<p style="margin:0;padding:12px 16px;background:${C.ice};border-radius:12px;font-weight:600">${esc(label)}</p>
${button(manageUrl, "Confirmar alerta")}
<p style="margin:0;color:${C.stone};font-size:14px">O link vale por ${input.confirmHours} horas. Se você não pediu este alerta, ignore este e-mail: sem a confirmação, nada é enviado e o pedido é apagado.</p>`;
  return {
    subject,
    html: layout(site, body, footer.html, "Falta um clique para ativar o alerta."),
    text: `Confirme seu alerta de busca\n\n${label}\n\nConfirmar alerta: ${manageUrl}\n\nO link vale por ${input.confirmHours} horas. Se você não pediu este alerta, ignore este e-mail: sem a confirmação, nada é enviado e o pedido é apagado.\n\n${footer.text}`,
  };
}

/** New listings that match an alert. */
export function matchesEmail(input: {
  site: EmailSite;
  label: string;
  listings: AlertEmailListing[];
  total: number;
  searchUrl: string;
  manageUrl: string;
  cancelUrl: string;
}): RenderedEmail {
  const { site, label, listings, total } = input;
  const footer = footerFor(site, { manageUrl: input.manageUrl, cancelUrl: input.cancelUrl });
  const first = listings[0]!;
  const subject =
    total === 1
      ? `Novo anúncio para o seu alerta: ${first.title} ${first.years}`
      : `${total} novos anúncios para o seu alerta: ${label}`;
  const heading =
    total === 1
      ? "Entrou um Volvo para o seu alerta"
      : `Entraram ${total} Volvos para o seu alerta`;

  const items = listings
    .map((l) => {
      const photo = l.photoUrl
        ? `<a href="${esc(l.url)}"><img src="${esc(l.photoUrl)}" alt="" width="512" style="display:block;width:100%;max-width:512px;height:auto;border-radius:12px;margin:0 0 12px"></a>`
        : "";
      return `<tr><td style="padding:16px 0;border-top:1px solid ${C.hairline}">${photo}
<a href="${esc(l.url)}" style="color:${C.graphite};text-decoration:none;font-size:18px;font-weight:600">${esc(l.title)} ${esc(l.years)}</a>
<div style="margin-top:4px;font-size:20px;font-weight:700;color:${C.graphite}">${esc(l.price)}</div>
<div style="margin-top:2px;color:${C.stone};font-size:14px">${esc(l.km)} · ${esc(l.place)}</div>
<div style="margin-top:8px"><a href="${esc(l.url)}" style="color:${C.fjord};font-weight:600;font-size:15px">Ver anúncio</a></div></td></tr>`;
    })
    .join("");
  const more = total - listings.length;
  const body = `<h1 style="margin:0 0 8px;font-size:22px;line-height:1.25">${esc(heading)}</h1>
<p style="margin:0 0 16px;color:${C.stone}">Alerta: <strong style="color:${C.graphite}">${esc(label)}</strong></p>
<table role="presentation" width="100%" cellpadding="0" cellspacing="0">${items}</table>
${button(input.searchUrl, more > 0 ? `Ver todos os ${total}` : "Ver a busca no site")}
<p style="margin:0;color:${C.stone};font-size:14px">O contato é feito pelo WhatsApp do ${esc(site.name)}, que intermedeia o anúncio. Antes de fechar negócio, veja as dicas de segurança na página do anúncio.</p>`;
  const textItems = listings
    .map((l) => `- ${l.title} ${l.years}: ${l.price} · ${l.km} · ${l.place}\n  ${l.url}`)
    .join("\n");
  return {
    subject,
    html: layout(site, body, footer.html, `${first.title} ${first.years}, ${first.price}`),
    text: `${heading}\nAlerta: ${label}\n\n${textItems}\n\n${more > 0 ? `Ver todos os ${total}` : "Ver a busca no site"}: ${input.searchUrl}\n\n${footer.text}`,
  };
}

/** Sent before a confirmed alert ends: one click keeps it for another period. */
export function renewalEmail(input: {
  site: EmailSite;
  label: string;
  expiresAt: Date;
  months: number;
  manageUrl: string;
  cancelUrl: string;
}): RenderedEmail {
  const { site, label } = input;
  const footer = footerFor(site, { manageUrl: input.manageUrl, cancelUrl: input.cancelUrl });
  const until = dateBr(input.expiresAt);
  const subject = `Seu alerta vence em ${until}: quer manter?`;
  const body = `<h1 style="margin:0 0 12px;font-size:22px;line-height:1.25">Seu alerta vence em ${esc(until)}</h1>
<p style="margin:0;padding:12px 16px;background:${C.ice};border-radius:12px;font-weight:600">${esc(label)}</p>
<p style="margin:16px 0 0">Ainda procurando? Com um clique o alerta vale por mais ${input.months} meses. Sem resposta, ele é cancelado em ${esc(until)} e seu e-mail é apagado.</p>
${button(input.manageUrl, "Manter o alerta")}`;
  return {
    subject,
    html: layout(
      site,
      body,
      footer.html,
      `Um clique mantém o alerta por mais ${input.months} meses.`,
    ),
    text: `Seu alerta vence em ${until}\n\n${label}\n\nAinda procurando? Com um clique o alerta vale por mais ${input.months} meses. Sem resposta, ele é cancelado em ${until} e seu e-mail é apagado.\n\nManter o alerta: ${input.manageUrl}\n\n${footer.text}`,
  };
}
