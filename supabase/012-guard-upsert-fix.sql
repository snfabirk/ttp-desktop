-- 012: fix the plausibility guard for upserts (v6.22.1)
-- The app saves with an upsert (INSERT ... ON CONFLICT DO UPDATE). Postgres runs
-- the BEFORE INSERT trigger first - the guard treated that as a brand-new account
-- (everything counted as growth) and used up budget. Now the INSERT pass is skipped
-- when the row already exists; the BEFORE UPDATE pass that follows does the check.
-- Run once in the Supabase SQL Editor.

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
  -- upsert on an existing row: the following BEFORE UPDATE pass does the check
  if tg_op = 'INSERT' and exists (select 1 from public.progression p where p.user_id = new.user_id) then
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

-- budgets were drained by the bug: start everyone fresh (full catch-up)
delete from public.progression_guard;
