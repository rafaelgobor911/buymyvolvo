-- Phase 16: suggested accounts. Hashtag posts come without the author's
-- username (the API does not give it), but captions often mention the shop or
-- the seller ("@loja"). The suggest-sources job collects the accounts mentioned
-- in Brazilian hashtag listings; the admin checks each one with Business
-- Discovery and decides to follow it (a source) or dismiss it. Never automatic.

create table public.source_suggestions (
  id uuid primary key default gen_random_uuid(),
  handle text not null unique check (handle ~ '^[a-z0-9._]{1,30}$'),
  -- pending: waiting for the admin; added: followed (a source); personal: the
  -- API cannot read it (personal, age-gated or gone); dismissed: not a seller.
  status text not null default 'pending'
    check (status in ('pending', 'added', 'personal', 'dismissed')),
  first_seen_at timestamptz not null default now(),
  last_seen_at timestamptz not null default now(),
  -- "Conferir" (Business Discovery): the profile, as stored for followed
  -- sources, and counts over its latest posts (never their content).
  checked_at timestamptz,
  check_error text,
  ig_user_id text,
  ig_name text,
  ig_biography text,
  ig_website text,
  ig_media_count integer,
  recent_posts integer check (recent_posts >= 0),
  recent_listing_posts integer check (recent_listing_posts >= 0),
  last_post_at timestamptz,
  source_id uuid references public.sources (id) on delete set null,
  decided_by text,
  decided_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index source_suggestions_status_idx on public.source_suggestions (status, last_seen_at desc);
create trigger source_suggestions_set_updated_at before update on public.source_suggestions
  for each row execute function public.set_updated_at();

-- The hashtag posts that mention each account (the listings come through
-- listing_sources). Deleting a post (purge) drops its evidence.
create table public.source_suggestion_posts (
  suggestion_id uuid not null references public.source_suggestions (id) on delete cascade,
  raw_post_id uuid not null references public.raw_posts (id) on delete cascade,
  created_at timestamptz not null default now(),
  primary key (suggestion_id, raw_post_id)
);
create index source_suggestion_posts_post_idx on public.source_suggestion_posts (raw_post_id);

alter table public.source_suggestions enable row level security;
revoke all on public.source_suggestions from anon, authenticated;
alter table public.source_suggestion_posts enable row level security;
revoke all on public.source_suggestion_posts from anon, authenticated;
