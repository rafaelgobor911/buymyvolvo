import Link from "next/link";

import { CookiePreferencesButton } from "@/components/analytics/analytics";
import { MADE_BY_SWEDEN_URL } from "@/content/checklists";
import { analyticsEnabled } from "@/lib/analytics/config";
import { GUIDE_ROOT, reviewedGuides } from "@/lib/guides/guide";
import { site } from "@/lib/site";

const LINKS = [
  { href: "/volvo", label: "Modelos" },
  // The guides appear once the owner reviewed at least one.
  ...(reviewedGuides().length ? [{ href: GUIDE_ROOT, label: "Guias" }] : []),
  { href: "/anunciar", label: "Anuncie seu Volvo" },
  { href: "/termos", label: "Termos de Uso" },
  { href: "/privacidade", label: "Privacidade" },
  { href: "/termos-do-anunciante", label: "Termos do Anunciante" },
];

/** 44px tall on phones (touch), plain text links from 640px. */
const linkClass =
  "inline-flex min-h-11 items-center rounded-sm underline-offset-4 hover:text-foreground hover:underline focus-visible:ring-3 focus-visible:ring-ring/50 focus-visible:outline-none sm:min-h-0";

export function SiteFooter() {
  return (
    <footer className="border-t border-border/70 text-sm text-muted-foreground">
      <div className="mx-auto flex w-full max-w-6xl flex-col gap-6 px-4 py-8 sm:px-6">
        <nav aria-label="Rodapé">
          <ul className="flex flex-wrap gap-x-5 sm:gap-y-2">
            {LINKS.map((link) => (
              <li key={link.href}>
                <Link href={link.href} className={linkClass}>
                  {link.label}
                </Link>
              </li>
            ))}
            <li>
              <a href={MADE_BY_SWEDEN_URL} target="_blank" rel="noopener" className={linkClass}>
                Comunidade Made by Sweden
              </a>
            </li>
            {analyticsEnabled && (
              <li>
                <CookiePreferencesButton className={linkClass} />
              </li>
            )}
          </ul>
        </nav>
        <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
          <p>
            {site.name} reúne anúncios de Volvo seminovos e usados de lojas e particulares. Quem
            vende é o vendedor: o {site.name} não recebe pagamento pelos carros.
          </p>
          <p>{site.brandDisclaimer}</p>
        </div>
      </div>
    </footer>
  );
}
