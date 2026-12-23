-- Phase 18: confirmed contacts. On 19/12/2026 a program changing its IP on every
-- request created 154 contacts in a day (129 in one hour), and another opened the
-- contact link directly 51 times; both got the seller's phone. From now on the
-- button's link is signed (listing, network, time) and the browser must say the
-- click came from our page: bounced clicks are only counted by day and reason.

-- What the browser said at the click (booleans and the Sec-Fetch-Site value; nothing
-- about the person), and the signals that the message really went out: the
-- messaging app built the link preview, or the link was opened on another network.
alter table public.leads
  add column confirmed boolean not null default false,
  add column fetch_site text check (fetch_site in ('same-origin', 'same-site', 'cross-site', 'none')),
  add column fetch_user boolean,
  add column from_listing_page boolean,
  add column message_preview_at timestamptz,
  add column message_preview_app text check (message_preview_app in ('whatsapp', 'meta', 'telegram')),
  add column link_opened_at timestamptz;

comment on column public.leads.confirmed is
  'Clique confirmado: o navegador disse que veio da página do anúncio (Sec-Fetch-Site) ou, nos navegadores antigos, a origem é a página. Contatos anteriores à Fase 18: origem na página e fora de horas com 15+ contatos.';
comment on column public.leads.message_preview_at is
  'Primeira vez que um aplicativo de mensagens montou a prévia do link /a/<código> da mensagem.';
comment on column public.leads.link_opened_at is
  'Primeira vez que o link /a/<código> da mensagem foi aberto de outra rede (provavelmente o vendedor). Só a data.';

-- Contacts before Phase 18: confirmed when they came from the listing's own page
-- and outside an hour with 15 or more contacts on the whole site (19/12: 129 at 13h).
with hours as (
  select date_trunc('hour', created_at) as hour, count(*) as n
  from public.leads where routed_to is null group by 1
)
update public.leads ld set
  from_listing_page = coalesce(ld.referrer ~ ('^/anuncio/[a-z0-9-]+-' || l.short_id || '$'), false),
  confirmed = coalesce(ld.referrer ~ ('^/anuncio/[a-z0-9-]+-' || l.short_id || '$'), false)
    and coalesce(h.n, 0) < 15
from public.listings l, hours h
where l.id = ld.listing_id and h.hour = date_trunc('hour', ld.created_at);
-- Phase 8a contacts (routed to the Buy My Volvo number) stay out of the hour counts.
update public.leads ld set
  from_listing_page = coalesce(ld.referrer ~ ('^/anuncio/[a-z0-9-]+-' || l.short_id || '$'), false),
  confirmed = coalesce(ld.referrer ~ ('^/anuncio/[a-z0-9-]+-' || l.short_id || '$'), false)
from public.listings l
where l.id = ld.listing_id and ld.routed_to is not null;

create index leads_confirmed_created_idx on public.leads (created_at desc) where confirmed;

-- The click signals are part of the audit trail: written once, like the origin.
create or replace function public.leads_guard()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  if tg_op = 'DELETE' then
    if coalesce(current_setting('buymyvolvo.allow_lead_delete', true), '') = 'on' then
      return old;
    end if;
    raise exception 'Leads are an audit trail and cannot be deleted (lead %).', old.ref_code;
  end if;
  if (new.id, new.listing_id, new.ref_code, new.channel, new.created_at, new.ip_hash, new.ua_hash,
      new.referrer, new.utm_source, new.utm_medium, new.utm_campaign, new.confirmed,
      new.fetch_site, new.fetch_user, new.from_listing_page)
     is distinct from
     (old.id, old.listing_id, old.ref_code, old.channel, old.created_at, old.ip_hash, old.ua_hash,
      old.referrer, old.utm_source, old.utm_medium, old.utm_campaign, old.confirmed,
      old.fetch_site, old.fetch_user, old.from_listing_page) then
    raise exception 'Only seller_id, outcome, click counters and message signals of a lead can change (lead %).', old.ref_code;
  end if;
  return new;
end;
$$;

-- Bounced clicks: a counter per day and reason, nothing about the visitor.
create table public.contact_bounces_daily (
  day date not null,
  reason text not null check (reason in ('bot', 'no_token', 'expired', 'other_network', 'not_from_site')),
  count integer not null default 0 check (count >= 0),
  primary key (day, reason)
);
alter table public.contact_bounces_daily enable row level security;
revoke all on public.contact_bounces_daily from anon, authenticated;

-- Phase 18.4: the seller does not recognize the code (no message with it arrived).
alter table public.lead_followups drop constraint lead_followups_result_check;
alter table public.lead_followups add constraint lead_followups_result_check
  check (result in ('sold_via_site', 'sold_other', 'available', 'no_answer', 'not_received', 'dismissed'));
