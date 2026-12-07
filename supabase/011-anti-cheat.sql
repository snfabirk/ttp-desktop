-- 2026-12-07 (v6.22.0): anti-cheat. Run once in the Supabase SQL Editor AFTER
-- the Edge Function "riot-link" is deployed (otherwise nobody can link a
-- summoner until it is). Safe to run again.
--
-- 1) Riot accounts can only be linked by the Edge Function (server checks the
--    profile icon with Riot) - the app can no longer insert them itself.
-- 2) Plausibility guard on progression uploads: XP, pass XP, coins, stickers,
--    boosters, cosmetics and promos may only grow at a realistic speed
--    (daily budget, unused budget piles up for up to 14 days of catch-up).
--    Calibrated on real data: best day so far ~16,300 XP -> 40,000/day budget.
-- 3) Gifts and trades: the server checks that the boosters/stickers are really
--    in the online inventory (minus what was already given away since).

-- ---------- 1) Riot accounts: link only via Edge Function ----------
create table if not exists public.riot_verifications (
  user_id uuid not null references auth.users(id) on delete cascade,
  puuid text not null,
  game_name text not null,
  tag_line text not null,
  platform text not null,
  target_icon int not null,
  created_at timestamptz not null default now(),
  expires_at timestamptz not null,
  primary key (user_id, puuid)
);
alter table public.riot_verifications enable row level security; -- no policies: Edge Function only
revoke all on public.riot_verifications from anon, authenticated;
drop policy if exists "riot: insert own" on public.riot_accounts;

-- ---------- helpers: read numbers out of the progression JSON safely ----------
create or replace function public.ttp_num(j jsonb) returns numeric
language sql immutable as $$
  select case when jsonb_typeof(j) = 'number' then (j #>> '{}')::numeric else 0 end
$$;
-- { a: 1, b: 2 } -> 3
create or replace function public.ttp_sum1(j jsonb) returns numeric
language sql immutable as $$
  select coalesce(sum(public.ttp_num(v)), 0)
    from jsonb_each(case when jsonb_typeof(j) = 'object' then j else '{}'::jsonb end) e(k, v)
$$;
-- { set: { n: count } } -> total count
create or replace function public.ttp_sum2(j jsonb) returns numeric
language sql immutable as $$
  select coalesce(sum(public.ttp_sum1(v)), 0)
    from jsonb_each(case when jsonb_typeof(j) = 'object' then j else '{}'::jsonb end) e(k, v)
$$;
create or replace function public.ttp_metrics(d jsonb) returns jsonb
language sql immutable as $$
  select jsonb_build_object(
    'xp', public.ttp_num(d -> 'totalXp'),
    'pass', (select coalesce(sum(public.ttp_num(v -> 'xp')), 0)
               from jsonb_each(case when jsonb_typeof(d -> 'passes') = 'object' then d -> 'passes' else '{}'::jsonb end) p(k, v)),
    'coins', public.ttp_num(d -> 'coins'),
    'stickers', public.ttp_sum2(d -> 'stickers') + public.ttp_sum2(d -> 'fullArts'),
    'boosters', public.ttp_sum1(d -> 'boosters') + public.ttp_num(d -> 'boosterVouchers') + public.ttp_num(d -> 'specialVouchers'),
    'items', case when jsonb_typeof(d -> 'inventory') = 'array' then jsonb_array_length(d -> 'inventory') else 0 end,
    'promos', (select count(*) from jsonb_object_keys(case when jsonb_typeof(d #> '{promos,owned}') = 'object' then d #> '{promos,owned}' else '{}'::jsonb end))
              + case when jsonb_typeof(d #> '{promos,packs}') = 'array' then jsonb_array_length(d #> '{promos,packs}') else 0 end
  )
$$;
-- Daily budget per metric
create or replace function public.ttp_daily_caps() returns jsonb
language sql immutable as $$
  select '{"xp": 40000, "pass": 40000, "coins": 30000, "stickers": 400, "boosters": 60, "items": 20, "promos": 10}'::jsonb
$$;
-- How many days of unused budget can pile up: games played while the app was
-- closed are credited later (XP, pass, coins); stickers/boosters/cosmetics only
-- come from actions inside the running app, so they need little catch-up.
create or replace function public.ttp_max_days() returns jsonb
language sql immutable as $$
  select '{"xp": 14, "pass": 14, "coins": 14, "stickers": 3, "boosters": 3, "items": 3, "promos": 3}'::jsonb
$$;

-- ---------- 2) Plausibility guard ----------
create table if not exists public.progression_guard (
  user_id uuid primary key references auth.users(id) on delete cascade,
  tokens jsonb not null,
  refilled_at timestamptz not null default now()
);
alter table public.progression_guard enable row level security; -- no policies: trigger only
revoke all on public.progression_guard from anon, authenticated;

create or replace function public.ttp_guard_progression() returns trigger
language plpgsql security definer set search_path = public as $$
declare
  caps jsonb := public.ttp_daily_caps();
  maxd jsonb := public.ttp_max_days();
  newm jsonb; oldm jsonb; tok jsonb; g record; k text;
  since timestamptz; days numeric; inc numeric; allow numeric; have numeric; out_tokens jsonb := '{}'::jsonb;
begin
  -- the app (anon/authenticated) is checked; dashboard / service role / sign-up trigger is not.
  -- (SECURITY DEFINER: current_user is the owner here, so read the role from the request JWT)
  if coalesce(nullif(current_setting('request.jwt.claims', true), '')::jsonb ->> 'role', '') not in ('anon', 'authenticated') then
    return new;
  end if;
  new.updated_at := now(); -- server time, the client cannot move it

  if jsonb_typeof(new.data) <> 'object' then raise exception 'TTP_IMPLAUSIBLE: data'; end if;
  if (new.data ? 'coins' and jsonb_typeof(new.data -> 'coins') <> 'number')
     or (new.data ? 'totalXp' and jsonb_typeof(new.data -> 'totalXp') <> 'number') then
    raise exception 'TTP_IMPLAUSIBLE: types';
  end if;
  newm := public.ttp_metrics(new.data);
  if (newm ->> 'coins')::numeric < 0 or (newm ->> 'coins')::numeric > 5000000
     or (newm ->> 'xp')::numeric < 0 or (newm ->> 'xp')::numeric > 50000000 then
    raise exception 'TTP_IMPLAUSIBLE: range';
  end if;

  if tg_op = 'UPDATE' then
    oldm := public.ttp_metrics(old.data); since := old.updated_at;
  else
    oldm := '{"xp":0,"pass":0,"coins":0,"stickers":0,"boosters":0,"items":0,"promos":0}'::jsonb; since := now();
  end if;

  select * into g from public.progression_guard where user_id = new.user_id for update;
  if not found then
    -- brand-new accounts start with one day of budget, existing ones with the full catch-up
    select case when u.created_at > now() - interval '2 days' then 1 else 0 end into days
      from auth.users u where u.id = new.user_id;
    tok := (select jsonb_object_agg(key, (value #>> '{}')::numeric
                     * (case when coalesce(days, 1) = 1 then 1 else (maxd ->> key)::numeric end))
              from jsonb_each(caps));
  else
    days := extract(epoch from (now() - g.refilled_at)) / 86400.0;
    tok := (select jsonb_object_agg(key, least((value #>> '{}')::numeric * (maxd ->> key)::numeric,
                                               coalesce((g.tokens ->> key)::numeric, 0) + (value #>> '{}')::numeric * days))
              from jsonb_each(caps));
  end if;

  for k in select jsonb_object_keys(caps) loop
    inc := greatest(0, (newm ->> k)::numeric - (oldm ->> k)::numeric);
    allow := 0;
    -- things friends legitimately sent since the last upload do not use budget
    if k = 'boosters' then
      select coalesce(sum(qty), 0) into allow from public.booster_gifts
       where recipient = new.user_id and claimed_at > since - interval '1 day';
    elsif k = 'stickers' then
      select coalesce(sum(public.ttp_sum_items(t.give) + public.ttp_sum_items(t.want)), 0) into allow
        from public.sticker_trades t
       where (t.partner = new.user_id or t.proposer = new.user_id) and t.status <> 'open'
         and t.decided_at > since - interval '1 day';
    end if;
    inc := greatest(0, inc - allow);
    have := (tok ->> k)::numeric;
    if inc > have then
      raise exception 'TTP_IMPLAUSIBLE: % grew by % (budget %)', k, inc, floor(have);
    end if;
    out_tokens := out_tokens || jsonb_build_object(k, have - inc);
  end loop;

  insert into public.progression_guard (user_id, tokens, refilled_at) values (new.user_id, out_tokens, now())
  on conflict (user_id) do update set tokens = excluded.tokens, refilled_at = excluded.refilled_at;
  return new;
end $$;

-- sum of "qty" in a trade item list [{ set, n, qty, fa }]
create or replace function public.ttp_sum_items(items jsonb) returns numeric
language sql immutable as $$
  select coalesce(sum(greatest(1, public.ttp_num(i -> 'qty'))), 0)
    from jsonb_array_elements(case when jsonb_typeof(items) = 'array' then items else '[]'::jsonb end) i
$$;

drop trigger if exists guard_progression on public.progression;
create trigger guard_progression before insert or update on public.progression
  for each row execute function public.ttp_guard_progression();

-- ---------- 3) Gifts and trades: only what you really own ----------
-- How many of one sticker a user still has: online inventory minus what left
-- since the last upload (own offers + accepted trades where they gave it).
create or replace function public.ttp_sticker_available(uid uuid, set_id text, n text, fa boolean) returns numeric
language plpgsql stable security definer set search_path = public as $$
declare d jsonb; u timestamptz; have numeric; gone numeric;
begin
  select data, updated_at into d, u from public.progression where user_id = uid;
  if d is null then return 0; end if;
  have := public.ttp_num(d -> (case when fa then 'fullArts' else 'stickers' end) -> set_id -> n);
  select coalesce(sum(greatest(1, public.ttp_num(i -> 'qty'))), 0) into gone
    from (
      select t.give as items from public.sticker_trades t where t.proposer = uid and t.created_at > u
      union all
      select t.want from public.sticker_trades t where t.partner = uid and t.status = 'accepted' and t.decided_at > u
    ) x, jsonb_array_elements(case when jsonb_typeof(x.items) = 'array' then x.items else '[]'::jsonb end) i
   where i ->> 'set' = set_id and i ->> 'n' = n and coalesce((i ->> 'fa')::boolean, false) = fa;
  return have - gone;
end $$;

create or replace function public.ttp_check_items(uid uuid, items jsonb) returns void
language plpgsql stable security definer set search_path = public as $$
declare r record;
begin
  -- the same sticker may appear in several lines: check the SUM per sticker
  for r in
    select i ->> 'set' as set_id, i ->> 'n' as n, coalesce((i ->> 'fa')::boolean, false) as fa,
           sum(greatest(1, public.ttp_num(i -> 'qty'))) as qty
      from jsonb_array_elements(case when jsonb_typeof(items) = 'array' then items else '[]'::jsonb end) i
     group by 1, 2, 3
  loop
    if r.set_id is null or r.n is null or public.ttp_sticker_available(uid, r.set_id, r.n, r.fa) < r.qty then
      raise exception 'Some of these stickers are not in the online collection (anymore).';
    end if;
  end loop;
end $$;

create or replace function public.ttp_check_gift() returns trigger
language plpgsql security definer set search_path = public as $$
declare d jsonb; u timestamptz; have numeric; sent numeric;
begin
  new.created_at := now(); new.claimed_at := null;
  select data, updated_at into d, u from public.progression where user_id = new.sender;
  have := public.ttp_num(d -> 'boosters' -> new.set_id);
  select coalesce(sum(qty), 0) into sent from public.booster_gifts where sender = new.sender and created_at > u;
  if have - sent < new.qty then
    raise exception 'These boosters are not in your online inventory (anymore).';
  end if;
  return new;
end $$;
drop trigger if exists check_gift on public.booster_gifts;
create trigger check_gift before insert on public.booster_gifts
  for each row execute function public.ttp_check_gift();

create or replace function public.ttp_check_trade() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  new.created_at := now(); new.status := 'open'; new.decided_at := null; new.proposer_settled := false;
  perform public.ttp_check_items(new.proposer, new.give);
  return new;
end $$;
drop trigger if exists check_trade on public.sticker_trades;
create trigger check_trade before insert on public.sticker_trades
  for each row execute function public.ttp_check_trade();

-- Accepting: the partner must really own what is asked for
create or replace function public.decide_sticker_trade(trade_id uuid, decision text)
returns setof public.sticker_trades
language plpgsql volatile security definer set search_path = public as $$
declare t public.sticker_trades;
begin
  select * into t from public.sticker_trades where id = trade_id and status = 'open' for update;
  if not found then return; end if;
  if not ((decision in ('accepted', 'declined') and t.partner = auth.uid())
          or (decision = 'cancelled' and t.proposer = auth.uid())) then
    return;
  end if;
  if decision = 'accepted' then perform public.ttp_check_items(t.partner, t.want); end if;
  return query update public.sticker_trades
     set status = decision, decided_at = now()
   where id = trade_id and status = 'open'
  returning *;
end $$;
revoke all on function public.decide_sticker_trade(uuid, text) from public;
grant execute on function public.decide_sticker_trade(uuid, text) to authenticated;

-- internal helpers are not callable from the app
revoke all on function public.ttp_guard_progression() from public, anon, authenticated;
revoke all on function public.ttp_check_gift() from public, anon, authenticated;
revoke all on function public.ttp_check_trade() from public, anon, authenticated;
revoke all on function public.ttp_sticker_available(uuid, text, text, boolean) from public, anon, authenticated;
revoke all on function public.ttp_check_items(uuid, jsonb) from public, anon, authenticated;
