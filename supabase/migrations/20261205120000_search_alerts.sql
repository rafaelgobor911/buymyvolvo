-- Phase 13a: search alerts. A buyer leaves an e-mail and a search; when a
-- listing matching it goes live, the hourly job sends an e-mail.
--
-- Double opt-in: an alert only sends after the link in the confirmation
-- e-mail is used, and unconfirmed alerts are deleted after 48 hours. A
-- confirmed alert lasts 6 months and can be renewed with one click; cancelled
-- and expired alerts are deleted, e-mail included. The e-mail serves only the
-- alerts (privacy policy) and never leaves the server, except to the e-mail
-- service that delivers it.

-- When a listing first went live: an alert sends what was published since its last run.
alter table public.listings add column published_at timestamptz;

update public.listings set published_at = coalesce(authorized_at, first_seen_at)
where status in ('active', 'sold', 'expired') and authorized_at is not null;

create or replace function public.listings_set_published_at()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  if new.status = 'active' and new.published_at is null then
    new.published_at := now();
  end if;
  return new;
end;
$$;

create trigger listings_set_published_at
before insert or update of status on public.listings
for each row execute function public.listings_set_published_at();

create index listings_published_at_idx on public.listings (published_at)
where status = 'active';

grant select (published_at) on public.listings to anon, authenticated;

-- One row per alert. `filters` holds the search as explicit URL parameters
-- (modelo, ano_max, uf…), so its meaning does not change with the text parser.
-- `ip_hash` (salted) only limits alerts per device per day and is cleared
-- after 24 hours.
create table public.search_alerts (
  id uuid primary key default gen_random_uuid(),
  email text not null check (email = lower(email) and char_length(email) between 3 and 254),
  filters jsonb not null default '{}'::jsonb check (jsonb_typeof(filters) = 'object'),
  source text not null default 'busca' check (source in ('busca', 'modelo', 'anuncio', 'guia')),
  ip_hash text,
  created_at timestamptz not null default now(),
  confirmation_sent_at timestamptz,
  confirmed_at timestamptz,
  -- Listings published up to this moment were already considered.
  checked_until timestamptz,
  expires_at timestamptz,
  renewal_sent_at timestamptz,
  last_sent_at timestamptz,
  sent_count integer not null default 0,
  constraint search_alerts_confirmed_complete check (
    confirmed_at is null or (checked_until is not null and expires_at is not null)
  )
);

create unique index search_alerts_email_filters_key on public.search_alerts (email, filters);
create index search_alerts_ip_idx on public.search_alerts (ip_hash, created_at)
where ip_hash is not null;
create index search_alerts_active_idx on public.search_alerts (expires_at)
where confirmed_at is not null;

alter table public.search_alerts enable row level security;
revoke all on public.search_alerts from anon, authenticated;

insert into public.app_settings (key, value, description) values
  ('search_alerts_per_day', '5',
   'Alertas de busca criados por aparelho em 24 horas (contra abuso)')
on conflict (key) do nothing;
