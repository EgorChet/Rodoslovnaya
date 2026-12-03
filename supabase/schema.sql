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

-- ---------- Photos: private bucket (JPEG only, <= 2 MB each; the app shrinks photos on the phone) + captions/albums ----------
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('photos', 'photos', false, 2097152, array['image/jpeg'])
on conflict (id) do update set file_size_limit = 2097152, allowed_mime_types = array['image/jpeg'], public = false;
create policy "family reads photos" on storage.objects for select to authenticated
  using (bucket_id = 'photos' and (auth.jwt() ->> 'email') in ('admin@rodoslovnaya.example', 'family@rodoslovnaya.example'));
create policy "family uploads photos" on storage.objects for insert to authenticated
  with check (bucket_id = 'photos' and (auth.jwt() ->> 'email') in ('admin@rodoslovnaya.example', 'family@rodoslovnaya.example'));
create policy "admin deletes photos" on storage.objects for delete to authenticated
  using (bucket_id = 'photos' and (auth.jwt() ->> 'email') = 'admin@rodoslovnaya.example');

create table if not exists rodoslovnaya_photos (
  id uuid primary key default gen_random_uuid(),
  person_id text,                                   -- null = a general photo
  album text not null default '' check (char_length(album) <= 60),
  path text not null,
  thumb_path text not null,
  caption text not null default '' check (char_length(caption) <= 300),
  year text not null default '' check (char_length(year) <= 20),
  author text not null check (char_length(author) between 1 and 80),
  created_at timestamptz not null default now(),
  hidden boolean not null default false
);
alter table rodoslovnaya_photos enable row level security;
create policy "both read photos" on rodoslovnaya_photos for select to authenticated
  using ((auth.jwt() ->> 'email') in ('admin@rodoslovnaya.example', 'family@rodoslovnaya.example'));
create policy "both add photos" on rodoslovnaya_photos for insert to authenticated
  with check ((auth.jwt() ->> 'email') in ('admin@rodoslovnaya.example', 'family@rodoslovnaya.example') and hidden = false);
create policy "admin moderates photos" on rodoslovnaya_photos for update to authenticated
  using ((auth.jwt() ->> 'email') = 'admin@rodoslovnaya.example') with check ((auth.jwt() ->> 'email') = 'admin@rodoslovnaya.example');
-- Family members may delete (hide) photos too; the app offers this only for one'"'"'s own photos. The admin can undo it in the table.
create policy "family hides photos" on rodoslovnaya_photos for update to authenticated
  using ((auth.jwt() ->> 'email') = 'family@rodoslovnaya.example') with check ((auth.jwt() ->> 'email') = 'family@rodoslovnaya.example');
grant select, insert, update on rodoslovnaya_photos to authenticated;
revoke all on rodoslovnaya_photos from anon;

-- Photos can show several people: the list of everyone on the photo (person_id stays as the first one).
alter table rodoslovnaya_photos add column if not exists person_ids text[] not null default '{}';
update rodoslovnaya_photos set person_ids = array[person_id] where person_id is not null and person_ids = '{}';
alter table rodoslovnaya_photos add column if not exists place text not null default '';
