import { plateText } from "@/lib/listings/plate";
import { landingHeading, resolveLanding } from "@/lib/seo/landing";
import { shareImage } from "@/lib/seo/share-image";

/** Share image of a landing page (/volvo/...): taxonomy only, no database. */
export async function GET(_request: Request, context: RouteContext<"/og/volvo/[...rota]">) {
  const { rota } = await context.params;
  const resolved = resolveLanding(rota);
  if (resolved.kind !== "page") return new Response("Não encontrado", { status: 404 });
  const { landing } = resolved;
  const plate = plateText(landing.model.id, landing.model.name, null);
  return shareImage(
    {
      plate: plate.name,
      plateDetails: plate.details,
      title: landingHeading(landing),
      lines: ["Anúncios de lojas e particulares", "Preços pedidos e o que checar antes de comprar"],
    },
    { maxAgeSeconds: 7 * 86400 },
  );
}
