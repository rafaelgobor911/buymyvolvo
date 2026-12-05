/**
 * One-click unsubscribe for mail clients (RFC 8058): the `List-Unsubscribe`
 * header of every alert e-mail points here, and clients POST
 * `List-Unsubscribe=One-Click`. Only POST cancels; a GET (someone opening the
 * address) goes to the manage page, where cancelling takes a button, so link
 * scanners never cancel an alert.
 */
import { deleteAlert } from "@/lib/alerts/data";
import { alertKey } from "@/lib/alerts/server";
import { alertIdFromCode } from "@/lib/alerts/token";
import { db } from "@/lib/db/client";

export async function POST(_request: Request, ctx: RouteContext<"/api/alertas/[codigo]/cancelar">) {
  const { codigo } = await ctx.params;
  const id = alertIdFromCode(alertKey(), codigo);
  if (!id) return new Response("Link inválido.", { status: 404 });
  await deleteAlert(db(), id);
  return new Response("Alerta cancelado.", { status: 200 });
}

export async function GET(request: Request, ctx: RouteContext<"/api/alertas/[codigo]/cancelar">) {
  const { codigo } = await ctx.params;
  return Response.redirect(
    new URL(`/alertas/${encodeURIComponent(codigo)}?cancelar=1`, request.url),
    303,
  );
}
