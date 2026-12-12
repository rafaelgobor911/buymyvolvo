import "server-only";

import { formatDateTime } from "@/components/admin/bits";
import type { AdminListing } from "@/lib/admin/listings";
import type { QueueContext } from "@/lib/admin/queue";
import { commissionCents, getOutreach } from "@/lib/authorization/data";
import { formatCommission } from "@/lib/authorization/messages";
import { db } from "@/lib/db/client";
import { formatCnpj, formatCpf } from "@/lib/identity/document";

import { AuthorizationPanel } from "./authorization-panel";

/**
 * The seller authorization panel of a listing (moderation and Anúncios): only
 * when a seller authorized (listing form, 8a invitation) or declined.
 */
export async function AuthorizationSection({
  listing,
  from,
  queue,
}: {
  listing: AdminListing;
  from: "moderacao" | "anuncios";
  queue?: QueueContext;
}) {
  const sql = db();
  const [outreach, commission] = await Promise.all([
    getOutreach(sql, listing.id),
    commissionCents(sql),
  ]);

  // Direct contact (Phase 14): no more invitations. What stays is what the
  // seller told us (listing form, or an invitation of the intermediated model).
  if (outreach.status !== "authorized" && outreach.status !== "declined") return null;

  return (
    <AuthorizationPanel
      listingId={listing.id}
      from={from}
      queue={queue}
      status={outreach.status}
      inModeration={listing.status === "pending_review"}
      commission={formatCommission(commission)}
      invite={null}
      authorized={
        outreach.status === "authorized" && outreach.respondedAt
          ? {
              at: formatDateTime(outreach.respondedAt),
              seller: outreach.seller
                ? {
                    name: outreach.seller.name,
                    type: outreach.seller.type,
                    phone: outreach.seller.phone,
                    email: outreach.seller.email,
                    cpf: outreach.seller.cpf ? formatCpf(outreach.seller.cpf) : null,
                    cnpj: outreach.seller.cnpj ? formatCnpj(outreach.seller.cnpj) : null,
                  }
                : null,
              commission: formatCommission(outreach.commissionCents),
            }
          : null
      }
      declined={
        outreach.status === "declined" && outreach.respondedAt
          ? { at: formatDateTime(outreach.respondedAt), reason: outreach.declineReason }
          : null
      }
    />
  );
}
