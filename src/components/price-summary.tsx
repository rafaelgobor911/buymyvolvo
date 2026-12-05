import { formatInteger, formatPrice } from "@/lib/listings/format";
import type { SearchStats } from "@/lib/listings/queries";

/** Asking-price range from our own active listings (not a market reference). */
export function PriceSummary({ stats }: { stats: SearchStats }) {
  if (stats.priced === 0 || stats.priceMinCents === null || stats.priceMaxCents === null) {
    return null;
  }
  const single = stats.priceMinCents === stats.priceMaxCents;
  return (
    <section
      aria-labelledby="precos"
      className="flex flex-col gap-3 rounded-2xl border border-border p-5 sm:p-6"
    >
      <h2 id="precos" className="text-sm font-medium text-muted-foreground">
        {single ? "Preço pedido" : "Faixa de preços pedidos"}
      </h2>
      <p className="text-2xl font-semibold tracking-tight sm:text-3xl">
        {single
          ? formatPrice(stats.priceMinCents)
          : `${formatPrice(stats.priceMinCents)} a ${formatPrice(stats.priceMaxCents)}`}
      </p>
      {stats.priced >= 3 && stats.priceMedianCents !== null && (
        <p className="text-muted-foreground">
          Metade dos anúncios pede até {formatPrice(stats.priceMedianCents)}.
        </p>
      )}
      <p className="text-xs text-muted-foreground">
        Calculado com {formatInteger(stats.priced)}{" "}
        {stats.priced === 1 ? "anúncio ativo" : "anúncios ativos"} com preço neste site, sem
        repasses. É o preço que os vendedores pedem, não uma tabela de referência (como a FIPE).
      </p>
    </section>
  );
}
