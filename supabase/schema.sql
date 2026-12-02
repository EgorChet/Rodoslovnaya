-- Run once in Supabase: SQL Editor -> New query -> paste -> Run.
-- 1) Table with the whole tree as one JSON document.
create table if not exists app_state (
  key text primary key,
  value jsonb not null,
  updated_at timestamptz not null default now()
);
alter table app_state enable row level security;

-- 2) Everyone who is signed in (admin or family) can read.
create policy "signed in can read" on app_state
  for select to authenticated using (true);

-- 3) Only the admin account can write. Replace the email with your admin email (same as VITE_ADMIN_EMAIL).
create policy "admin can insert" on app_state
  for insert to authenticated with check ((auth.jwt() ->> 'email') = 'admin@rodoslovnaya.example');
create policy "admin can update" on app_state
  for update to authenticated
  using ((auth.jwt() ->> 'email') = 'admin@rodoslovnaya.example')
  with check ((auth.jwt() ->> 'email') = 'admin@rodoslovnaya.example');
