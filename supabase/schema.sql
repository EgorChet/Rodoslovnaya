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
