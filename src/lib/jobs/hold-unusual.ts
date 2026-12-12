/**
 * One-off sweep (Phase 15a, owner decision of 12/12/2026): listings already on
 * the site with a price or km out of the ordinary (`unusualValues`) go back to
 * moderation, with the reason in `review_note`. New posts and edited captions
 * get the same check in the pipeline; this covers what went on the site
 * before it.
 *
 * Only listings no person has vouched for: from Instagram, not claimed by the
 * seller, never approved or edited in the admin. The price reference of each
 * listing is its model's other active listings without repasses.
 * Dry run: the alert lists the codes and the reasons; nothing changes.
 */
import { joinNotes, unusualValues } from "@/lib/extraction/unusual";
import { getModel } from "@/lib/taxonomy";

import type { JobContext, JobResult } from "./runner";

interface ActiveRow {
  id: string;
  short_id: string;
  model_id: string;
  year_model: number | null;
  km: number | null;
  price_cents: string | null;
  repasse: boolean;
  review_note: string | null;
  /** From Instagram, not claimed, never approved or edited in the admin. */
  candidate: boolean;
}

export interface HeldListing {
  id: string;
  shortId: string;
  note: string;
  reviewNote: string | null;
}

/** The listings the sweep takes off the site (pure, for the tests). */
export function unusualActiveListings(rows: readonly ActiveRow[], now: Date): HeldListing[] {
  const prices = new Map<string, { id: string; price: number }[]>();
  for (const row of rows) {
    if (row.price_cents === null || row.repasse) continue;
    const list = prices.get(row.model_id) ?? [];
    list.push({ id: row.id, price: Number(row.price_cents) });
    prices.set(row.model_id, list);
  }
  const held: HeldListing[] = [];
  for (const row of rows) {
    if (!row.candidate) continue;
    const reference = (prices.get(row.model_id) ?? [])
      .filter((p) => p.id !== row.id)
      .map((p) => p.price);
    const { reasons, note } = unusualValues(
      {
        priceCents: row.price_cents === null ? null : Number(row.price_cents),
        km: row.km,
        yearModel: row.year_model,
        modelName: getModel(row.model_id)?.name ?? row.model_id,
      },
      reference,
      now,
    );
    if (reasons.length) {
      held.push({ id: row.id, shortId: row.short_id, note, reviewNote: row.review_note });
    }
  }
  return held;
}

export async function holdUnusualValues(ctx: JobContext): Promise<JobResult> {
  const result = await ctx.write(async (tx) => {
    const rows = await tx<ActiveRow[]>`
      select l.id, l.short_id, l.model_id, l.year_model, l.km, l.price_cents, l.review_note,
        l.red_flags @> array['repasse'] as repasse,
        (l.origin = 'instagram' and not l.is_claimed and not exists (
          select 1 from public.audit_log a
          where a.entity = 'listing' and a.entity_id = l.id::text and a.actor like 'admin:%'
            and a.action in ('listing.approve', 'listing.update', 'listing.status')
        )) as candidate
      from public.listings l
      where l.status = 'active' and l.model_id is not null
      order by l.created_at
      for update of l`;
    const held = unusualActiveListings(rows, ctx.now);
    for (const listing of held) {
      await tx`
        update public.listings set status = 'pending_review',
          review_note = ${joinNotes(listing.note, listing.reviewNote)}
        where id = ${listing.id} and status = 'active'`;
      await tx`
        insert into public.audit_log (actor, action, entity, entity_id, changes, note)
        values ('system:hold-unusual-values', 'listing.hold', 'listing', ${listing.id},
          ${tx.json({ status: { from: "active", to: "pending_review" } })}, ${listing.note})`;
    }
    return { checked: rows.filter((r) => r.candidate).length, held };
  });

  const { held } = result;
  return {
    status: "succeeded",
    alerts: held.length
      ? [
          `${held.length} anúncio(s) ${ctx.dryRun ? "voltariam" : "voltaram"} para a moderação por preço ou km fora do comum: ${held
            .slice(0, 20)
            .map((h) => `${h.shortId} (${h.note})`)
            .join(" | ")}${held.length > 20 ? " | …" : ""}`,
        ]
      : [],
    stats: { checked: result.checked, held: held.length },
  };
}
