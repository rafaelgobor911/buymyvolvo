import { ExternalLink } from "lucide-react";
import type { Metadata } from "next";
import Link from "next/link";
import { connection } from "next/server";
import { Suspense } from "react";

import { AdminSkeleton, formatDateTime, PageTitle, StatusBadge } from "@/components/admin/bits";
import { PostAuthorForm, SuggestionActions } from "@/components/admin/suggestion-actions";
import { requireAdmin } from "@/lib/admin/auth";
import type { AdminStatus } from "@/lib/admin/listings";
import {
  CHECK_POSTS,
  countPostsWithoutAccount,
  isSuggestionStatus,
  listPostsWithoutAccount,
  listSuggestions,
  type PostWithoutAccount,
  SUGGESTION_STATUSES,
  SUGGESTION_TAB_LABELS,
  type SuggestionRow,
  type SuggestionStatus,
  suggestionCounts,
} from "@/lib/admin/suggestions";
import { db } from "@/lib/db/client";
import { brazilMarket } from "@/lib/extraction/market";
import { formatPlace, formatPrice } from "@/lib/listings/format";
import { cn } from "@/lib/utils";

export const metadata: Metadata = { title: "Contas sugeridas" };

export default function SuggestionsPage(props: PageProps<"/admin/fontes/sugeridas">) {
  return (
    <Suspense fallback={<AdminSkeleton />}>
      <SuggestionsView searchParams={props.searchParams} />
    </Suspense>
  );
}

const EMPTY: Record<SuggestionStatus, string> = {
  pending: "Nenhuma conta para conferir agora.",
  personal: "Nenhuma conta que a API não lê.",
  added: "Nenhuma conta sugerida foi acompanhada ainda.",
  dismissed: "Nenhuma conta dispensada.",
};

async function SuggestionsView({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  await connection();
  await requireAdmin();
  const aba = (await searchParams).aba;
  const tab: SuggestionStatus | typeof WITHOUT_ACCOUNT =
    aba === WITHOUT_ACCOUNT ? aba : isSuggestionStatus(aba) ? aba : "pending";
  const sql = db();
  const [rows, posts, counts, withoutAccount] = await Promise.all([
    tab === WITHOUT_ACCOUNT ? [] : listSuggestions(sql, tab),
    tab === WITHOUT_ACCOUNT ? listPostsWithoutAccount(sql, WITHOUT_ACCOUNT_LIMIT) : [],
    suggestionCounts(sql),
    countPostsWithoutAccount(sql),
  ]);
  const tabs = [
    ...SUGGESTION_STATUSES.map((s) => ({ key: s, label: SUGGESTION_TAB_LABELS[s], n: counts[s] })),
    { key: WITHOUT_ACCOUNT, label: "Anúncios sem conta", n: withoutAccount },
  ];

  return (
    <div className="flex flex-col gap-6">
      <PageTitle title="Contas sugeridas">
        <Link href="/admin/fontes" className="text-sm text-muted-foreground hover:text-foreground">
          Voltar para Fontes
        </Link>
      </PageTitle>
      <p className="max-w-3xl text-sm text-pretty text-muted-foreground">
        Contas citadas (@) nas legendas dos anúncios de hashtag do Brasil, quase sempre a loja ou o
        vendedor, e as que você informou em “Anúncios sem conta”.{" "}
        <strong className="font-medium text-foreground">Conferir</strong> lê o perfil e os{" "}
        {CHECK_POSTS} posts mais recentes pela API oficial (só contas profissionais respondem);
        depois, <strong className="font-medium text-foreground">Acompanhar</strong> põe a conta em
        Fontes, lida a cada 3 horas, e os anúncios dela passam a mostrar o @ e a sair do ar quando o
        post diz vendido ou some. A lista é atualizada a cada hora, sem gastar chamadas da API.
      </p>

      <nav aria-label="Situação" className="-mx-1 flex gap-1 overflow-x-auto px-1 text-sm">
        {tabs.map((t) => (
          <Link
            key={t.key}
            href={`/admin/fontes/sugeridas?aba=${t.key}`}
            aria-current={t.key === tab ? "page" : undefined}
            className={cn(
              "rounded-lg px-3 py-1.5 whitespace-nowrap text-muted-foreground hover:bg-muted",
              t.key === tab && "bg-secondary text-foreground",
            )}
          >
            {t.label} <span className="tabular-nums">({t.n})</span>
          </Link>
        ))}
      </nav>

      {tab === WITHOUT_ACCOUNT ? (
        <WithoutAccount posts={posts} total={withoutAccount} />
      ) : rows.length === 0 ? (
        <p className="text-muted-foreground">{EMPTY[tab]}</p>
      ) : (
        <ol className="flex flex-col gap-4">
          {rows.map((row) => (
            <li key={row.id}>
              <SuggestionCard row={row} />
            </li>
          ))}
        </ol>
      )}
    </div>
  );
}

const WITHOUT_ACCOUNT = "sem-conta";
const WITHOUT_ACCOUNT_LIMIT = 50;

/**
 * Hashtag listings nobody knows the account of (Phase 16.4): the API does not
 * say who posted, so the admin opens the post, reads the @ and types it.
 */
function WithoutAccount({ posts, total }: { posts: PostWithoutAccount[]; total: number }) {
  return (
    <div className="flex flex-col gap-4">
      <p className="max-w-3xl text-sm text-pretty text-muted-foreground">
        Anúncios de hashtag sem a conta de quem postou: a API de hashtags não informa. Abra o post,
        veja o @ no alto e digite aqui. A conta vai para{" "}
        <strong className="font-medium text-foreground">Para conferir</strong>, com o post como
        prova. <strong className="font-medium text-foreground">Pular</strong> tira o anúncio da
        lista; uma repostagem do carro traz de volta.
        {total > posts.length && (
          <>
            {" "}
            Mostrando os {posts.length} posts mais novos de {total}.
          </>
        )}
      </p>
      {posts.length === 0 ? (
        <p className="text-muted-foreground">Nenhum anúncio de hashtag sem conta agora.</p>
      ) : (
        <ol className="flex flex-col gap-4">
          {posts.map((post) => (
            <li key={post.listingId}>
              <PostCard post={post} />
            </li>
          ))}
        </ol>
      )}
    </div>
  );
}

function PostCard({ post }: { post: PostWithoutAccount }) {
  const headingId = `sem-conta-${post.listingId}`;
  const details = [
    post.priceCents !== null && formatPrice(post.priceCents),
    formatPlace(post.city, post.uf),
    post.postedAt && `post de ${formatDateTime(post.postedAt)} em #${post.hashtag}`,
    post.posts > 1 && `${post.posts} posts do mesmo carro`,
  ].filter(Boolean);
  return (
    <article
      aria-labelledby={headingId}
      className="flex flex-col gap-3 rounded-xl border border-border bg-card p-4"
    >
      <header className="flex flex-wrap items-baseline justify-between gap-x-4 gap-y-1">
        <div className="flex flex-wrap items-center gap-2">
          <h2 id={headingId} className="font-semibold">
            <Link href={`/admin/anuncios/${post.listingId}`} className="hover:text-primary">
              {post.title}
            </Link>
          </h2>
          <StatusBadge status={post.status as AdminStatus} />
        </div>
        <a
          href={post.permalink}
          target="_blank"
          rel="noopener noreferrer nofollow"
          className="inline-flex items-center gap-1 text-sm font-medium text-primary hover:underline"
        >
          Abrir o post no Instagram <ExternalLink className="size-3.5" aria-hidden />
        </a>
      </header>
      <p className="text-xs text-muted-foreground">{details.join(" · ")}</p>
      <PostAuthorForm listingId={post.listingId} postId={post.postId} withSkip />
    </article>
  );
}

/** What the bio says about Brazil (a hint for the admin, not a rule). */
function bioHint(bio: string | null): string | null {
  if (!bio) return null;
  const check = brazilMarket(bio, { origin: "hashtag" });
  if (check.foreign.length) return `A bio parece de fora do Brasil (${check.foreign[0]}).`;
  if (check.evidence.length) return `A bio indica Brasil (${check.evidence.join(", ")}).`;
  return null;
}

function SuggestionCard({ row }: { row: SuggestionRow }) {
  const headingId = `conta-${row.id}`;
  const hint = bioHint(row.igBiography);
  return (
    <article
      aria-labelledby={headingId}
      className="flex flex-col gap-3 rounded-xl border border-border bg-card p-4"
    >
      <header className="flex flex-wrap items-baseline justify-between gap-x-4 gap-y-1">
        <div className="flex flex-col gap-0.5">
          <h2 id={headingId} className="font-semibold">
            <a
              href={`https://www.instagram.com/${row.handle}/`}
              target="_blank"
              rel="noopener noreferrer"
              className="hover:text-primary hover:underline"
            >
              @{row.handle}
            </a>
          </h2>
          {row.igName && <p className="text-sm text-muted-foreground">{row.igName}</p>}
        </div>
        <p className="text-xs text-muted-foreground">
          {row.posts} {row.posts === 1 ? "post" : "posts"} de hashtag · última vez em{" "}
          {formatDateTime(row.lastSeenAt)}
        </p>
      </header>

      {row.listings.length > 0 && (
        <ul className="flex flex-col gap-1 text-sm">
          {row.listings.map((listing) => (
            <li key={listing.id} className="flex flex-wrap items-center gap-2">
              <Link href={`/admin/anuncios/${listing.id}`} className="hover:text-primary">
                {listing.title}
              </Link>
              <StatusBadge status={listing.status as AdminStatus} />
            </li>
          ))}
        </ul>
      )}

      {row.checkedAt && row.status !== "personal" && row.recentPosts !== null && (
        <div className="flex flex-col gap-1 rounded-lg bg-muted/50 p-3 text-sm">
          <p>
            <span className="font-medium tabular-nums">
              {row.recentListingPosts} de {row.recentPosts}
            </span>{" "}
            posts recentes parecem anúncios de Volvo no Brasil
            {row.lastPostAt && <> · último post em {formatDateTime(row.lastPostAt)}</>}
            {row.igMediaCount !== null && <> · {row.igMediaCount} posts no perfil</>}
          </p>
          {row.igBiography && (
            <p className="text-pretty whitespace-pre-line text-muted-foreground">
              {row.igBiography}
            </p>
          )}
          {hint && <p className="text-xs text-muted-foreground">{hint}</p>}
          {row.igWebsite && (
            <p className="text-xs break-all text-muted-foreground">Site: {row.igWebsite}</p>
          )}
          <p className="text-xs text-muted-foreground">
            Conferida em {formatDateTime(row.checkedAt)}
          </p>
        </div>
      )}
      {row.status === "personal" && (
        <p className="text-sm text-muted-foreground">
          A API não lê esta conta: é pessoal, tem restrição de idade ou não existe mais. Uma conta
          pessoal não pode ser acompanhada pela API oficial.
        </p>
      )}
      {row.checkError && <p className="text-sm text-destructive">{row.checkError}</p>}
      {row.status === "added" && (
        <p className="text-sm text-muted-foreground">
          Acompanhada desde {row.decidedAt ? formatDateTime(row.decidedAt) : "—"}:{" "}
          <Link href="/admin/fontes" className="underline hover:text-foreground">
            ver em Fontes
          </Link>
          .
        </p>
      )}
      {row.status === "dismissed" && row.decidedAt && (
        <p className="text-sm text-muted-foreground">
          Dispensada em {formatDateTime(row.decidedAt)}
          {row.decidedBy?.startsWith("system:") && " (conta na blocklist)"}.
        </p>
      )}

      <SuggestionActions
        id={row.id}
        handle={row.handle}
        status={row.status}
        checked={row.checkedAt !== null && row.recentPosts !== null}
      />
    </article>
  );
}
