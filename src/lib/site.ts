import { publicEnv } from "@/lib/env/public";

export const site = {
  name: publicEnv.NEXT_PUBLIC_SITE_NAME,
  url: publicEnv.NEXT_PUBLIC_SITE_URL,
  description:
    "Volvo usados e seminovos à venda no Brasil: anúncios de lojas e particulares reunidos em um só lugar, com os preços pedidos e o que checar antes de comprar.",
  locale: "pt-BR",
  /** The project's Instagram (claim codes are sent to it by Direct). */
  instagramHandle: "buymyvolvo",
  /** Mandatory brand disclaimer (compliance rule 6). */
  brandDisclaimer: "Não afiliado à Volvo Car Corporation.",
} as const;

/** Absolute URL on this site (canonical links, sitemap, JSON-LD). */
export const absoluteUrl = (path: string) =>
  `${site.url}${path.startsWith("/") ? path : `/${path}`}`;
