-- Phase 14b: a few days after a contact, the admin asks the seller (WhatsApp or
-- the Instagram Direct of @buymyvolvo) whether the car was sold, and records the
-- answer. One row per lead, written by the admin only; leads.outcome follows the
-- answer where the answer decides the lead (sold to this buyer or not).

create table public.lead_followups (
  -- Leads are never deleted in production (leads_guard); the cascade only
  -- matters for the disposable test databases that clean up their leads.
  lead_id uuid primary key references public.leads (id) on delete cascade,
  asked_at timestamptz,
  asked_by text,
  asked_channel text check (asked_channel in ('whatsapp', 'instagram')),
  result text check (result in ('sold_via_site', 'sold_other', 'available', 'no_answer', 'dismissed')),
  answered_at timestamptz,
  answered_by text,
  note text check (char_length(note) <= 500),
  created_at timestamptz not null default now(),
  constraint lead_followups_answer_complete check ((result is null) = (answered_at is null))
);
create index lead_followups_waiting_idx on public.lead_followups (asked_at) where result is null;
create index lead_followups_answered_idx on public.lead_followups (answered_at desc) where result is not null;

alter table public.lead_followups enable row level security;
revoke all on public.lead_followups from anon, authenticated;

insert into public.app_settings (key, value, description) values
  ('lead_followup_after_days', '3',
   'Dias depois do contato para perguntar ao vendedor se a venda saiu (Acompanhamento)')
on conflict (key) do nothing;
