-- Third account: Сергей may read everything and edit ONLY the branch of Анна Митрофановна (@I600008@) and her descendants.
-- Run once in Supabase: SQL Editor -> New query -> paste -> Run. Create the user first:
-- Authentication -> Users -> Add user: sergey@rodoslovnaya.example + a password, "Auto Confirm" on.
-- Nothing here changes what admin and family can do.

-- 1) Reading, notes, photos: like the family.
create policy "branch reads tree" on rodoslovnaya_state for select to authenticated
  using ((auth.jwt() ->> 'email') = 'sergey@rodoslovnaya.example');
create policy "branch reads history" on rodoslovnaya_history for select to authenticated
  using ((auth.jwt() ->> 'email') = 'sergey@rodoslovnaya.example');
create policy "branch writes history" on rodoslovnaya_history for insert to authenticated
  with check ((auth.jwt() ->> 'email') = 'sergey@rodoslovnaya.example' and reverted = false);
create policy "branch reads notes" on rodoslovnaya_notes for select to authenticated
  using ((auth.jwt() ->> 'email') = 'sergey@rodoslovnaya.example');
create policy "branch adds notes" on rodoslovnaya_notes for insert to authenticated
  with check ((auth.jwt() ->> 'email') = 'sergey@rodoslovnaya.example' and hidden = false);
create policy "branch reads photos" on rodoslovnaya_photos for select to authenticated
  using ((auth.jwt() ->> 'email') = 'sergey@rodoslovnaya.example');
create policy "branch adds photos" on rodoslovnaya_photos for insert to authenticated
  with check ((auth.jwt() ->> 'email') = 'sergey@rodoslovnaya.example' and hidden = false);
create policy "branch reads photo files" on storage.objects for select to authenticated
  using (bucket_id = 'photos' and (auth.jwt() ->> 'email') = 'sergey@rodoslovnaya.example');
create policy "branch uploads photo files" on storage.objects for insert to authenticated
  with check (bucket_id = 'photos' and (auth.jwt() ->> 'email') = 'sergey@rodoslovnaya.example');

-- 2) Writing the tree: allowed, but a trigger rejects any save that touches people or marriages outside the branch.
create policy "branch updates tree" on rodoslovnaya_state for update to authenticated
  using ((auth.jwt() ->> 'email') = 'sergey@rodoslovnaya.example')
  with check ((auth.jwt() ->> 'email') = 'sergey@rodoslovnaya.example');

create or replace function rodoslovnaya_branch_guard() returns trigger language plpgsql as $$
declare
  root constant text := '@I600008@';
  bad text;
begin
  -- Only Сергей is restricted; every other account passes straight through.
  if (auth.jwt() ->> 'email') is distinct from 'sergey@rodoslovnaya.example' then
    return new;
  end if;

  if (new.value - 'persons' - 'families' - 'updatedAt') is distinct from (old.value - 'persons' - 'families' - 'updatedAt') then
    raise exception 'branch_forbidden: only people and families may change';
  end if;

  with recursive
  down(id) as (
    select root
    union
    select c.id
    from down d
    join lateral (
      select f.value as fv from jsonb_each(old.value -> 'families') f
      where f.value ->> 'husbandId' = d.id or f.value ->> 'wifeId' = d.id
    ) fam on true
    cross join lateral jsonb_array_elements_text(coalesce(fam.fv -> 'childIds', '[]'::jsonb)) as c(id)
  ),
  fams(id) as (
    select f.key from jsonb_each(old.value -> 'families') f
    where f.value ->> 'husbandId' in (select id from down) or f.value ->> 'wifeId' in (select id from down)
  ),
  people(id) as (
    select id from down
    union select f.value ->> 'husbandId' from jsonb_each(old.value -> 'families') f where f.key in (select id from fams)
    union select f.value ->> 'wifeId' from jsonb_each(old.value -> 'families') f where f.key in (select id from fams)
  ),
  new_people(id) as (
    select k from jsonb_object_keys(new.value -> 'persons') k
    where not (old.value -> 'persons') ? k
  ),
  -- an existing person changed or removed, who is not in the branch
  bad_person as (
    select k as id from (
      select jsonb_object_keys(old.value -> 'persons') k
      union select jsonb_object_keys(new.value -> 'persons')
    ) u
    where (old.value -> 'persons') ? k
      and (old.value -> 'persons' -> k) is distinct from (new.value -> 'persons' -> k)
      and k not in (select id from people where id is not null)
  ),
  -- a marriage changed that is not in the branch, or one whose members are not all in the branch / new
  bad_family as (
    select k as id from (
      select jsonb_object_keys(old.value -> 'families') k
      union select jsonb_object_keys(new.value -> 'families')
    ) u
    where (old.value -> 'families' -> k) is distinct from (new.value -> 'families' -> k)
      and (
        ((old.value -> 'families') ? k and k not in (select id from fams))
        or exists (
          select 1
          from (
            select new.value -> 'families' -> k ->> 'husbandId' as m
            union all select new.value -> 'families' -> k ->> 'wifeId'
            union all select jsonb_array_elements_text(coalesce(new.value -> 'families' -> k -> 'childIds', '[]'::jsonb))
          ) members
          where m is not null
            and m not in (select id from people where id is not null)
            and m not in (select id from new_people)
        )
      )
  )
  select coalesce((select id from bad_person limit 1), (select id from bad_family limit 1)) into bad;

  if bad is not null then
    raise exception 'branch_forbidden: % is outside the branch of Анна Митрофановна', bad;
  end if;
  return new;
end;
$$;

drop trigger if exists rodoslovnaya_branch_guard on rodoslovnaya_state;
create trigger rodoslovnaya_branch_guard before update on rodoslovnaya_state
  for each row execute function rodoslovnaya_branch_guard();
