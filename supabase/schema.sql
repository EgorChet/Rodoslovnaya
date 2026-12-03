-- Run once in Supabase: SQL Editor -> New query -> paste -> Run.
-- The anon key is public, so anyone could try to sign up. Access is therefore tied to the two
-- fixed accounts (admin + family), not to "any signed-in user". Also turn OFF sign-ups:
-- Authentication -> Sign In / Providers -> "Allow new users to sign up" = off.

create table if not exists rodoslovnaya_state (
  key text primary key,
  value jsonb not null,
  updated_at timestamptz not null default now()
);
alter table rodoslovnaya_state enable row level security;

create policy "admin and family can read" on rodoslovnaya_state
  for select to authenticated
  using ((auth.jwt() ->> 'email') in ('admin@rodoslovnaya.example', 'family@rodoslovnaya.example'));

create policy "admin can insert" on rodoslovnaya_state
  for insert to authenticated with check ((auth.jwt() ->> 'email') = 'admin@rodoslovnaya.example');

create policy "admin can update" on rodoslovnaya_state
  for update to authenticated
  using ((auth.jwt() ->> 'email') = 'admin@rodoslovnaya.example')
  with check ((auth.jwt() ->> 'email') = 'admin@rodoslovnaya.example');

-- This project does not auto-grant API access to new tables, so grant it explicitly (RLS above still decides who can do what).
grant select, insert, update on rodoslovnaya_state to authenticated;

-- ---------- Open editing: the family writes the tree, every change is logged and can be undone ----------
create policy "family can update tree" on rodoslovnaya_state
  for update to authenticated
  using ((auth.jwt() ->> 'email') in ('admin@rodoslovnaya.example', 'family@rodoslovnaya.example'))
  with check ((auth.jwt() ->> 'email') in ('admin@rodoslovnaya.example', 'family@rodoslovnaya.example'));

create table if not exists rodoslovnaya_history (
  id bigserial primary key,
  actor text not null check (char_length(actor) between 1 and 80),
  summary text not null check (char_length(summary) <= 500),
  person_id text,
  before jsonb,
  after jsonb,
  created_at timestamptz not null default now(),
  reverted boolean not null default false
);
alter table rodoslovnaya_history enable row level security;
create policy "both read history" on rodoslovnaya_history for select to authenticated
  using ((auth.jwt() ->> 'email') in ('admin@rodoslovnaya.example', 'family@rodoslovnaya.example'));
create policy "both write history" on rodoslovnaya_history for insert to authenticated
  with check ((auth.jwt() ->> 'email') in ('admin@rodoslovnaya.example', 'family@rodoslovnaya.example') and reverted = false);
create policy "admin marks reverted" on rodoslovnaya_history for update to authenticated
  using ((auth.jwt() ->> 'email') = 'admin@rodoslovnaya.example') with check ((auth.jwt() ->> 'email') = 'admin@rodoslovnaya.example');
grant select, insert, update on rodoslovnaya_history to authenticated;
grant usage, select on sequence rodoslovnaya_history_id_seq to authenticated;
revoke all on rodoslovnaya_history from anon;

create table if not exists rodoslovnaya_notes (
  id uuid primary key default gen_random_uuid(),
  person_id text not null,
  author text not null check (char_length(author) between 1 and 80),
  body text not null check (char_length(body) between 1 and 4000),
  created_at timestamptz not null default now(),
  hidden boolean not null default false
);
alter table rodoslovnaya_notes enable row level security;
create policy "both read notes" on rodoslovnaya_notes for select to authenticated
  using ((auth.jwt() ->> 'email') in ('admin@rodoslovnaya.example', 'family@rodoslovnaya.example'));
create policy "both add notes" on rodoslovnaya_notes for insert to authenticated
  with check ((auth.jwt() ->> 'email') in ('admin@rodoslovnaya.example', 'family@rodoslovnaya.example') and hidden = false);
create policy "admin moderates notes" on rodoslovnaya_notes for update to authenticated
  using ((auth.jwt() ->> 'email') = 'admin@rodoslovnaya.example') with check ((auth.jwt() ->> 'email') = 'admin@rodoslovnaya.example');
grant select, insert, update on rodoslovnaya_notes to authenticated;
revoke all on rodoslovnaya_notes from anon;
