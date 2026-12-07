-- 2026-12-07 (v6.21.0): security hardening before going public.
-- Run once in the Supabase SQL Editor. Safe to run again.
--
-- 1) login_email: a NULL password revealed any user's e-mail (NULL comparison
--    is not "false"); also no limit on password guesses -> lockout after 10
--    wrong passwords per username for 15 minutes.
-- 2) Columns that say WHO owns a row can no longer be changed by an UPDATE
--    (e.g. the addressee of a friend request could rewrite "requester" and make
--    anyone their friend without asking; riot_accounts/challenge_runs puuid).
-- 3) A challenge run can only be created for a summoner linked to your profile.
-- 4) Limits against spam / oversized rows (gifts, trades, friend requests, JSON size).
-- 5) Helper is_friend() is no longer callable without signing in.

-- ---------- 1) Login: no e-mail leak, limited password guesses ----------
create table if not exists public.login_failures (
  uname text not null,
  at timestamptz not null default now()
);
create index if not exists login_failures_uname_at on public.login_failures (uname, at);
alter table public.login_failures enable row level security; -- no policies: only the function below touches it
revoke all on public.login_failures from anon, authenticated;

create or replace function public.login_email(name text, pass text) returns text
language plpgsql volatile security definer set search_path = public, extensions as $$
declare e text; h text; n text := lower(coalesce(name, ''));
begin
  if (select count(*) from public.login_failures f where f.uname = n and f.at > now() - interval '15 minutes') >= 10 then
    raise exception 'Too many wrong passwords - please wait 15 minutes and try again.';
  end if;
  select u.email, u.encrypted_password into e, h
    from auth.users u join public.profiles p on p.id = u.id
   where lower(p.username) = n;
  if e is null or h is null or pass is null or pass = ''
     or extensions.crypt(pass, h) is distinct from h then
    -- only real usernames are counted (nobody can fill the table with made-up names)
    if e is not null then
      insert into public.login_failures (uname) values (n);
      delete from public.login_failures where at < now() - interval '1 day';
    end if;
    return null;
  end if;
  delete from public.login_failures f where f.uname = n;
  return e;
end $$;
revoke all on function public.login_email(text, text) from public;
grant execute on function public.login_email(text, text) to anon, authenticated;

-- ---------- 2) Ownership columns are fixed after insert ----------
-- Only for requests from the app (roles anon/authenticated); the dashboard and
-- the SECURITY DEFINER functions (trades, gifts) are not affected.
create or replace function public.ttp_keep_owner_columns() returns trigger
language plpgsql set search_path = public as $$
begin
  if current_user not in ('anon', 'authenticated') then return new; end if;
  if tg_table_name = 'friendships' then
    if new.requester is distinct from old.requester or new.addressee is distinct from old.addressee
       or new.created_at is distinct from old.created_at then
      raise exception 'Not allowed';
    end if;
  elsif tg_table_name = 'riot_accounts' then
    if new.user_id is distinct from old.user_id or new.puuid is distinct from old.puuid
       or new.verified_at is distinct from old.verified_at or new.created_at is distinct from old.created_at then
      raise exception 'Not allowed';
    end if;
  elsif tg_table_name = 'challenge_runs' then
    if new.user_id is distinct from old.user_id or new.puuid is distinct from old.puuid then
      raise exception 'Not allowed';
    end if;
  elsif tg_table_name = 'profiles' then
    if new.id is distinct from old.id or new.created_at is distinct from old.created_at then
      raise exception 'Not allowed';
    end if;
  end if;
  return new;
end $$;

drop trigger if exists keep_owner_columns on public.friendships;
create trigger keep_owner_columns before update on public.friendships
  for each row execute function public.ttp_keep_owner_columns();
drop trigger if exists keep_owner_columns on public.riot_accounts;
create trigger keep_owner_columns before update on public.riot_accounts
  for each row execute function public.ttp_keep_owner_columns();
drop trigger if exists keep_owner_columns on public.challenge_runs;
create trigger keep_owner_columns before update on public.challenge_runs
  for each row execute function public.ttp_keep_owner_columns();
drop trigger if exists keep_owner_columns on public.profiles;
create trigger keep_owner_columns before update on public.profiles
  for each row execute function public.ttp_keep_owner_columns();

-- ---------- 3) Challenge runs only for your own linked summoners ----------
-- Key = puuid (Ranked) or "puuid:mode" (see server/lib/challengeRuns.js runKey)
drop policy if exists "runs: insert own" on public.challenge_runs;
create policy "runs: insert own" on public.challenge_runs
  for insert to authenticated with check (
    user_id = auth.uid() and exists (
      select 1 from public.riot_accounts r
       where r.user_id = auth.uid()
         and (challenge_runs.puuid = r.puuid or left(challenge_runs.puuid, length(r.puuid) + 1) = r.puuid || ':')
    )
  );

-- ---------- 4) Limits ----------
create or replace function public.ttp_rate_limits() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  if tg_table_name = 'booster_gifts' then
    if (select count(*) from public.booster_gifts where sender = new.sender and created_at > now() - interval '1 day') >= 30 then
      raise exception 'You sent a lot of gifts today - try again tomorrow.';
    end if;
  elsif tg_table_name = 'sticker_trades' then
    if (select count(*) from public.sticker_trades where proposer = new.proposer and status = 'open') >= 20 then
      raise exception 'You have too many open trade offers - wait for answers or cancel some.';
    end if;
    if (select count(*) from public.sticker_trades where proposer = new.proposer and created_at > now() - interval '1 day') >= 60 then
      raise exception 'You sent a lot of trade offers today - try again tomorrow.';
    end if;
  elsif tg_table_name = 'friendships' then
    if (select count(*) from public.friendships where requester = new.requester and status = 'pending') >= 30 then
      raise exception 'You have too many open friend requests.';
    end if;
  end if;
  return new;
end $$;

drop trigger if exists rate_limit on public.booster_gifts;
create trigger rate_limit before insert on public.booster_gifts
  for each row execute function public.ttp_rate_limits();
drop trigger if exists rate_limit on public.sticker_trades;
create trigger rate_limit before insert on public.sticker_trades
  for each row execute function public.ttp_rate_limits();
drop trigger if exists rate_limit on public.friendships;
create trigger rate_limit before insert on public.friendships
  for each row execute function public.ttp_rate_limits();

-- Size limits ("not valid" = existing rows are not re-checked, every new write is)
alter table public.progression drop constraint if exists progression_size;
alter table public.progression add constraint progression_size check (octet_length(data::text) < 4000000) not valid;
alter table public.public_profiles drop constraint if exists public_profiles_size;
alter table public.public_profiles add constraint public_profiles_size check (octet_length(data::text) < 1000000) not valid;
alter table public.challenge_runs drop constraint if exists challenge_runs_size;
alter table public.challenge_runs add constraint challenge_runs_size check (data is null or octet_length(data::text) < 1000000) not valid;
alter table public.profiles drop constraint if exists profiles_avatar_format;
alter table public.profiles add constraint profiles_avatar_format check (avatar is null or avatar ~ '^[A-Za-z0-9_-]{1,64}$') not valid;
alter table public.riot_accounts drop constraint if exists riot_accounts_name_len;
alter table public.riot_accounts add constraint riot_accounts_name_len check (char_length(game_name) <= 32 and char_length(tag_line) <= 10 and char_length(puuid) <= 100) not valid;

-- ---------- 5) Helpers ----------
revoke all on function public.is_friend(uuid, uuid) from public, anon;
grant execute on function public.is_friend(uuid, uuid) to authenticated;
revoke all on function public.ttp_keep_owner_columns() from public, anon, authenticated;
revoke all on function public.ttp_rate_limits() from public, anon, authenticated;
