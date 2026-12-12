-- Phase 14: back to direct contact. Listings go public without the seller's
-- authorization again (third-party listings, with Remover | Reivindicar on
-- every page), and the contact button takes the buyer to the seller's own
-- WhatsApp or Instagram with a message saying the car was seen on Buy My Volvo.
--
-- Kept for later (charging per listing or per sale): authorized_at, the
-- listing_outreach table and the invite settings. They are no longer required.

alter table public.listings drop constraint listings_active_requires_authorization;

comment on column public.listings.authorized_at is
  'When the seller accepted the Termos do Anunciante (listing form, or an invite of the 2026-11 intermediated model). Not required to be public since Phase 14.';

-- Public pages see every listing that is or was on sale.
drop policy "visible listings are public" on public.listings;
create policy "visible listings are public" on public.listings
  for select to anon, authenticated
  using (status in ('active', 'sold', 'expired'));

-- Listings sent through the public form still record the accepted Termos do
-- Anunciante, but there is no commission any more.
do $$
declare
  name text;
begin
  select conname into name from pg_constraint
  where conrelid = 'public.listing_outreach'::regclass and contype = 'c'
    and pg_get_constraintdef(oid) like '%commission_cents IS NOT NULL%';
  if name is not null then
    execute format('alter table public.listing_outreach drop constraint %I', name);
  end if;
end $$;
alter table public.listing_outreach add constraint listing_outreach_authorized_terms
  check (status <> 'authorized' or terms_version is not null);

-- Buyers write to the seller again: the default message of the intermediated
-- model goes back to "Vi seu Volvo..." (a customized message is kept).
update public.app_settings
set value = to_jsonb('Olá! Vi seu Volvo {modelo} {versao} {ano} anunciado no {site} ({url}). Ainda está disponível? (ref. {ref})'::text)
where key = 'whatsapp_message_template'
  and value = to_jsonb('Olá! Tenho interesse no Volvo {modelo} {versao} {ano} anunciado no {site} ({url}). Ainda está disponível? (ref. {ref})'::text);
