import { ExternalLink, FileText } from "lucide-react";
import Link from "next/link";

import type { AdminListing } from "@/lib/admin/listings";
import { publishable } from "@/lib/admin/listing-form";
import { MANUAL_CHANNEL_LABELS } from "@/lib/admin/manual-channels";
import { isSuggestionStatus, SUGGESTION_TAB_LABELS } from "@/lib/admin/suggestions";
import { RED_FLAG_LABELS, type RedFlag } from "@/lib/extraction/schema";

import { formatDateTime } from "./bits";
import { PostAuthorForm } from "./suggestion-actions";

/** Why a listing is waiting for a moderator, in plain words. */
export function moderationReasons(listing: AdminListing, threshold: number): string[] {
  const reasons = (listing.post?.issues ?? listing.manual?.issues ?? []).map((i) => i.message);
  // Set by the pipeline when the post may not be from Brazil (Phase 14).
  if (listing.status === "pending_review" && listing.reviewNote)
    reasons.unshift(listing.reviewNote);
  if (listing.confidence !== null && listing.confidence < threshold) {
    reasons.push(
      `Confiança da extração ${listing.confidence.toFixed(2).replace(".", ",")}, abaixo do limiar ${threshold.toFixed(2).replace(".", ",")}.`,
    );
  }
  if (!publishable(listing)) reasons.push("Faltam o ano-modelo ou o preço e um contato.");
  const flags = listing.redFlags.filter((f) => f !== "sem_contato");
  if (flags.length) {
    reasons.push(
      `O post declara: ${flags.map((f) => RED_FLAG_LABELS[f as RedFlag].toLowerCase()).join("; ")}.`,
    );
  }
  return reasons;
}

/** The source post as collected (caption is internal: only the admin sees it). */
export function PostPanel({ listing }: { listing: AdminListing }) {
  const post = listing.post;
  if (!post && listing.manual) return <ManualPanel manual={listing.manual} />;
  if (!post) {
    return (
      <div className="flex flex-col gap-3 rounded-xl border border-dashed border-border p-4 text-sm">
        <p className="text-muted-foreground">
          {listing.origin === "direct"
            ? "Enviado pelo vendedor no formulário do site (Anuncie seu Volvo). O WhatsApp informado não foi confirmado: fale com o vendedor antes de aprovar."
            : "Sem post de origem (anúncio de exemplo)."}
        </p>
        {listing.sellerDescription && (
          <div className="flex flex-col gap-1">
            <p className="text-xs font-medium text-muted-foreground">
              Descrição do vendedor (pública, no lugar do resumo)
            </p>
            <p className="whitespace-pre-wrap">{listing.sellerDescription}</p>
          </div>
        )}
      </div>
    );
  }
  const source =
    post.sourceType === "ig_hashtag"
      ? `#${post.source}`
      : post.username
        ? `@${post.username}`
        : null;
  return (
    <section
      aria-labelledby="post-original"
      className="flex flex-col gap-3 rounded-xl border border-border bg-card p-4"
    >
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h2 id="post-original" className="flex items-center gap-2 font-semibold">
          <FileText className="size-4" aria-hidden />
          Post original
        </h2>
        <a
          href={post.permalink}
          target="_blank"
          rel="noopener noreferrer nofollow"
          className="inline-flex items-center gap-1 text-sm font-medium text-primary hover:underline"
        >
          Abrir no Instagram <ExternalLink className="size-3.5" aria-hidden />
        </a>
      </div>
      <p className="text-xs text-muted-foreground">
        {[source, post.postedAt && formatDateTime(post.postedAt)].filter(Boolean).join(" · ")}
      </p>
      <p className="max-h-96 overflow-y-auto text-sm whitespace-pre-wrap">
        {post.caption ?? "(post sem legenda)"}
      </p>
      {post.sourceType === "ig_hashtag" && !listing.igUsername && (
        <PostAuthor listingId={listing.id} post={post} />
      )}
    </section>
  );
}

/**
 * Hashtag posts come without the account (Phase 16.4): the accounts already
 * linked to the post, and the field to type the @ read on it.
 */
function PostAuthor({
  listingId,
  post,
}: {
  listingId: string;
  post: NonNullable<AdminListing["post"]>;
}) {
  return (
    <div className="flex flex-col gap-3 border-t border-border pt-3">
      {post.accounts.length > 0 ? (
        <ul className="flex flex-col gap-1 text-sm">
          {post.accounts.map((a) => (
            <li key={a.handle}>
              Conta ligada ao post: <span className="font-medium">@{a.handle}</span> (
              <Link
                href={`/admin/fontes/sugeridas?aba=${a.status}`}
                className="underline hover:text-foreground"
              >
                {isSuggestionStatus(a.status) ? SUGGESTION_TAB_LABELS[a.status] : a.status}
              </Link>
              )
            </li>
          ))}
        </ul>
      ) : (
        <p className="text-sm text-pretty text-muted-foreground">
          A API de hashtags não diz quem postou. Abra o post no Instagram e digite o @ que aparece
          no alto: a conta vai para Contas sugeridas.
        </p>
      )}
      <PostAuthorForm listingId={listingId} postId={post.id} />
    </div>
  );
}

/** The ad text the admin pasted (Phase 9a): internal, like a caption. */
function ManualPanel({ manual }: { manual: NonNullable<AdminListing["manual"]> }) {
  return (
    <section
      aria-labelledby="texto-colado"
      className="flex flex-col gap-3 rounded-xl border border-border bg-card p-4"
    >
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h2 id="texto-colado" className="flex items-center gap-2 font-semibold">
          <FileText className="size-4" aria-hidden />
          Texto colado
        </h2>
        {manual.sourceUrl && (
          <a
            href={manual.sourceUrl}
            target="_blank"
            rel="noopener noreferrer nofollow"
            className="inline-flex items-center gap-1 text-sm font-medium text-primary hover:underline"
          >
            Abrir o anúncio original <ExternalLink className="size-3.5" aria-hidden />
          </a>
        )}
      </div>
      <p className="text-xs text-muted-foreground">
        {MANUAL_CHANNEL_LABELS[manual.channel]} · colado por{" "}
        {manual.createdBy.replace(/^admin:/, "")} em {formatDateTime(manual.createdAt)}
      </p>
      <p className="max-h-96 overflow-y-auto text-sm whitespace-pre-wrap">{manual.text}</p>
    </section>
  );
}
