import { guideBySlug } from "@/lib/guides/guide";
import { plateText } from "@/lib/listings/plate";
import { shareImage } from "@/lib/seo/share-image";
import { getModel } from "@/lib/taxonomy";

/** Share image of a model guide (/guia/...). */
export async function GET(_request: Request, context: RouteContext<"/og/guia/[modelo]">) {
  const { modelo } = await context.params;
  const guide = guideBySlug(modelo);
  const modelId = guide?.modelIds[0];
  const model = modelId ? getModel(modelId) : undefined;
  if (!guide || !model) return new Response("Não encontrado", { status: 404 });
  const plate = plateText(model.id, model.name, null);
  return shareImage(
    {
      plate: plate.name,
      plateDetails: plate.details,
      title: `Guia do Volvo ${guide.name} usado`,
      lines: ["Gerações, motores e versões no Brasil", "Recalls e o que checar antes de comprar"],
    },
    { maxAgeSeconds: 7 * 86400 },
  );
}
