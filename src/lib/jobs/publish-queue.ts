/**
 * One-off move to direct contact (Phase 14, owner decision of 11/12/2026:
 * "pode postar os que estão na fila"): publishes the moderation queue without
 * waiting for authorizations or confidence, but with every check that still
 * needs a person:
 *
 * - the minimum fields (model, model year, and price or a contact);
 * - the market check on the post (`brazilMarket`: nothing foreign, some sign
 *   of Brazil) for Instagram listings; pasted (admin) and form (direct)
 *   listings were chosen by the admin or typed by a Brazilian seller;
 * - the blocking problems, checked on the data as it is now: contact data or
 *   copied text in the summary, a repasse/ágio asking for a deposit, a model
 *   never sold in Brazil;
 * - the blocklist (phone, @ and posts), and sellers who said no to the
 *   invitation of the intermediated model.
 *
 * What stays gets a note for the moderator (`review_note`) when it may not
 * be from Brazil. Dry run: counts only (the transaction is rolled back).
 */
import { brazilMarket, marketNote } from "@/lib/extraction/market";
import { summaryBlockers } from "@/lib/extraction/normalize";
import { prefilterOrigin } from "@/lib/extraction/pipeline";
import { getModel } from "@/lib/taxonomy";

import type { JobContext, JobResult } from "./runner";

interface QueueRow {
  id: string;
  short_id: string;
  origin: string;
  model_id: string | null;
  year_model: number | null;
  price_cents: string | null;
  contact_phone_e164: string | null;
  contact_ig_username: string | null;
  summary_ptbr: string | null;
  red_flags: string[];
  review_note: string | null;
  caption: string | null;
  source_type: string | null;
  declined: boolean;
  blocked: boolean;
}

export type HoldReason =
  | "minimum_fields"
  | "not_brazil"
  | "summary_contact"
  | "summary_copied"
  | "repasse_com_sinal"
  | "model_not_in_brazil"
  | "blocklisted"
  | "seller_declined";

/** Why a queued listing cannot go on the site by itself (empty = it can). */
export function holdReasons(row: QueueRow): { reasons: HoldReason[]; note: string } {
  const reasons: HoldReason[] = [];
  let note = "";
  if (
    !row.model_id ||
    row.year_model === null ||
    (row.price_cents === null && !row.contact_phone_e164 && !row.contact_ig_username)
  ) {
    reasons.push("minimum_fields");
  }
  if (row.blocked) reasons.push("blocklisted");
  if (row.declined) reasons.push("seller_declined");
  if (row.origin === "instagram") {
    const market = brazilMarket(row.caption, { origin: prefilterOrigin(row.source_type) });
    if (!market.brazil) {
      reasons.push("not_brazil");
      note = marketNote(market);
    }
  }
  for (const code of summaryBlockers(row.summary_ptbr, row.caption)) {
    reasons.push(code as HoldReason);
  }
  const flags = new Set(row.red_flags);
  if ((flags.has("repasse") || flags.has("agio")) && flags.has("pedido_de_sinal")) {
    reasons.push("repasse_com_sinal");
  }
  if (row.model_id && getModel(row.model_id)?.brazil === false) {
    reasons.push("model_not_in_brazil");
  }
  return { reasons, note };
}

export async function publishQueue(ctx: JobContext): Promise<JobResult> {
  const result = await ctx.write(async (tx) => {
    const rows = await tx<QueueRow[]>`
      select l.id, l.short_id, l.origin, l.model_id, l.year_model, l.price_cents,
        l.contact_phone_e164, l.contact_ig_username, l.summary_ptbr, l.red_flags, l.review_note,
        coalesce(rp.caption, ms.text) as caption, s.type as source_type,
        exists (select 1 from public.listing_outreach o
          where o.listing_id = l.id and o.status = 'declined') as declined,
        exists (select 1 from public.blocklist b where
          (b.kind = 'phone' and b.value = l.contact_phone_e164)
          or (b.kind = 'ig_username' and b.value = l.contact_ig_username)
          or (b.kind = 'ig_media_id' and b.value in (
            select rp2.ig_media_id from public.listing_sources ls2
            join public.raw_posts rp2 on rp2.id = ls2.raw_post_id
            where ls2.listing_id = l.id))) as blocked
      from public.listings l
      left join lateral (
        select rp.caption, rp.source_id from public.listing_sources ls
        join public.raw_posts rp on rp.id = ls.raw_post_id
        where ls.listing_id = l.id
        order by ls.is_primary desc, ls.created_at limit 1
      ) rp on true
      left join public.sources s on s.id = rp.source_id
      left join public.manual_sources ms on ms.listing_id = l.id
      where l.status = 'pending_review'
      order by l.created_at
      for update of l`;

    const held: Record<HoldReason, number> = {
      minimum_fields: 0,
      not_brazil: 0,
      summary_contact: 0,
      summary_copied: 0,
      repasse_com_sinal: 0,
      model_not_in_brazil: 0,
      blocklisted: 0,
      seller_declined: 0,
    };
    const publish: string[] = [];
    const notBrazil: string[] = [];
    for (const row of rows) {
      const { reasons, note } = holdReasons(row);
      if (reasons.length === 0) {
        publish.push(row.id);
        continue;
      }
      for (const reason of new Set(reasons)) held[reason]++;
      if (reasons.includes("not_brazil")) {
        notBrazil.push(row.short_id);
        if (note && !row.review_note) {
          await tx`update public.listings set review_note = ${note} where id = ${row.id}`;
        }
      }
    }

    if (publish.length) {
      await tx`
        update public.listings set status = 'active', rejected_at = null
        where id = any(${publish}) and status = 'pending_review'`;
      await tx`
        insert into public.audit_log (actor, action, entity, entity_id, changes, note)
        select 'system:publish-queue', 'listing.publish', 'listing', id,
          ${tx.json({ status: { from: "pending_review", to: "active" } })},
          'Fila publicada na volta ao contato direto (Fase 14)'
        from unnest(${publish}::uuid[]) as id`;
    }
    return { queued: rows.length, published: publish.length, held, notBrazil };
  });

  const heldTotal = result.queued - result.published;
  return {
    status: result.queued ? "succeeded" : "skipped",
    alerts: result.notBrazil.length
      ? [
          `${result.notBrazil.length} anúncio(s) ficaram na moderação por talvez não serem do Brasil: ${result.notBrazil.slice(0, 30).join(", ")}${result.notBrazil.length > 30 ? "…" : ""}`,
        ]
      : [],
    stats: {
      queued: result.queued,
      published: result.published,
      held: heldTotal,
      ...Object.fromEntries(
        Object.entries(result.held)
          .filter(([, n]) => n > 0)
          .map(([reason, n]) => [`held_${reason}`, n]),
      ),
    },
  };
}
