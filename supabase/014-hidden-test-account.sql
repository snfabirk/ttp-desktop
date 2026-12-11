-- 014 (2026-12-11): hidden accounts - the developer's permanent test account
-- (ttp_chattest) is invisible to every other player: it can't be found in the
-- friend search, can't be added and can't add anyone. It only stays in the
-- developer's friend list. Run once in the Supabase SQL Editor (after 013).
-- Safe to run again.

-- ---------- 1) Which accounts are hidden ----------
-- Managed only here in the SQL Editor: RLS on, no policies -> players can
-- neither read nor change this table.
create table if not exists public.hidden_accounts (
  user_id uuid primary key references auth.users(id) on delete cascade,
  created_at timestamptz not null default now()
);
alter table public.hidden_accounts enable row level security;

create or replace function public.is_hidden(uid uuid) returns boolean
language sql stable security definer set search_path = public as $$
  select exists (select 1 from public.hidden_accounts h where h.user_id = uid);
$$;
revoke all on function public.is_hidden(uuid) from public, anon;
grant execute on function public.is_hidden(uuid) to authenticated;

-- ---------- 2) Profiles: a hidden account is only visible to itself, the developer and its friends ----------
drop policy if exists "profiles: signed-in users can read" on public.profiles;
create policy "profiles: signed-in users can read" on public.profiles
  for select to authenticated using (
    not public.is_hidden(id)
    or id = auth.uid()
    or auth.uid() = public.ttp_dev_id()
    or exists (
      select 1 from public.friendships f
      where f.status = 'accepted'
        and ((f.requester = auth.uid() and f.addressee = profiles.id) or (f.requester = profiles.id and f.addressee = auth.uid()))
    )
  );

-- ---------- 3) Friend requests: nobody can add a hidden account, it can't add anyone (except the developer) ----------
drop policy if exists "friends: send request" on public.friendships;
create policy "friends: send request" on public.friendships
  for insert to authenticated with check (
    requester = auth.uid() and status = 'pending'
    and (not public.is_hidden(addressee) or requester = public.ttp_dev_id())
    and (not public.is_hidden(requester) or addressee = public.ttp_dev_id())
  );

-- ---------- 4) The test account ----------
insert into public.hidden_accounts (user_id)
  select id from public.profiles where lower(username) = 'ttp_chattest'
  on conflict (user_id) do nothing;

-- only the developer stays: other friendships / open requests of hidden accounts go away
delete from public.friendships f
  where (public.is_hidden(f.requester) and f.addressee <> public.ttp_dev_id())
     or (public.is_hidden(f.addressee) and f.requester <> public.ttp_dev_id());

-- and it is (still) a real friend of the developer
update public.friendships f set status = 'accepted'
  where f.status = 'pending'
    and ((public.is_hidden(f.requester) and f.addressee = public.ttp_dev_id())
      or (public.is_hidden(f.addressee) and f.requester = public.ttp_dev_id()));
insert into public.friendships (requester, addressee, status)
  select public.ttp_dev_id(), h.user_id, 'accepted' from public.hidden_accounts h
  where not exists (
    select 1 from public.friendships f
    where (f.requester = public.ttp_dev_id() and f.addressee = h.user_id)
       or (f.requester = h.user_id and f.addressee = public.ttp_dev_id())
  );

-- check: should list ttp_chattest
select p.username, h.created_at from public.hidden_accounts h join public.profiles p on p.id = h.user_id;
