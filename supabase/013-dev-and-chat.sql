-- 013 (v6.23.0): the developer is everyone's contact + chat between friends.
-- Run once in the Supabase SQL Editor (after 012). Safe to run again.

-- ---------- 1) The developer ----------
-- Every player has the developer as a fixed contact: profile, chat, gifts and
-- trades work like with a friend, but it is not a friendship row (it cannot be
-- removed and does not count as a friend).
create or replace function public.ttp_dev_id() returns uuid
language sql immutable as $$ select '4daa314f-4c5a-4868-9543-7f1011e3d88c'::uuid $$;
grant execute on function public.ttp_dev_id() to authenticated;

create or replace function public.is_friend(a uuid, b uuid) returns boolean
language sql stable security definer set search_path = public as $$
  select a is not null and b is not null and a <> b and (
    a = public.ttp_dev_id() or b = public.ttp_dev_id()
    or exists (
      select 1 from public.friendships f
      where f.status = 'accepted'
        and ((f.requester = a and f.addressee = b) or (f.requester = b and f.addressee = a))
    )
  );
$$;
revoke all on function public.is_friend(uuid, uuid) from public, anon;
grant execute on function public.is_friend(uuid, uuid) to authenticated;

-- ---------- 2) Chat ----------
create table if not exists public.chat_messages (
  id bigint generated always as identity primary key,
  sender uuid not null default auth.uid() references auth.users(id) on delete cascade,
  recipient uuid not null references auth.users(id) on delete cascade,
  body text not null,
  created_at timestamptz not null default now(),
  read_at timestamptz,
  constraint chat_not_self check (sender <> recipient),
  constraint chat_body_len check (char_length(btrim(body)) between 1 and 500),
  -- no control characters except line breaks
  constraint chat_body_clean check (body !~ '[\x01-\x09\x0b-\x1f\x7f]')
);
create index if not exists chat_messages_recipient on public.chat_messages (recipient, created_at desc);
create index if not exists chat_messages_pair on public.chat_messages (least(sender, recipient), greatest(sender, recipient), id desc);
create index if not exists chat_messages_sender on public.chat_messages (sender, created_at desc);

alter table public.chat_messages enable row level security;
drop policy if exists "chat: read own" on public.chat_messages;
drop policy if exists "chat: send to friends" on public.chat_messages;
create policy "chat: read own" on public.chat_messages
  for select to authenticated using (auth.uid() in (sender, recipient));
create policy "chat: send to friends" on public.chat_messages
  for insert to authenticated with check (sender = auth.uid() and public.is_friend(sender, recipient));
-- no update/delete policies: messages cannot be changed; "read" goes through mark_chat_read()
revoke update, delete, truncate on public.chat_messages from anon, authenticated;
revoke all on public.chat_messages from anon;

-- the client cannot backdate or pre-read a message
create or replace function public.ttp_chat_defaults() returns trigger
language plpgsql security invoker set search_path = public as $$
begin
  new.created_at := now();
  new.read_at := null;
  return new;
end $$;
drop trigger if exists chat_defaults on public.chat_messages;
create trigger chat_defaults before insert on public.chat_messages
  for each row execute function public.ttp_chat_defaults();

-- Limits: the existing rate-limit trigger, now with chat (rest unchanged from 010)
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
  elsif tg_table_name = 'chat_messages' then
    if (select count(*) from public.chat_messages where sender = new.sender and created_at > now() - interval '1 minute') >= 15 then
      raise exception 'TTP_CHAT_LIMIT: Slow down a little - wait a moment before sending more.';
    end if;
    if (select count(*) from public.chat_messages where sender = new.sender and created_at > now() - interval '1 day') >= 500 then
      raise exception 'TTP_CHAT_LIMIT: You sent a lot of messages today - try again tomorrow.';
    end if;
  end if;
  return new;
end $$;
revoke all on function public.ttp_rate_limits() from public, anon, authenticated;
drop trigger if exists rate_limit on public.chat_messages;
create trigger rate_limit before insert on public.chat_messages
  for each row execute function public.ttp_rate_limits();

-- Mark everything from one person as read (only messages sent TO me)
create or replace function public.mark_chat_read(other uuid) returns integer
language sql volatile security definer set search_path = public as $$
  with u as (
    update public.chat_messages set read_at = now()
     where recipient = auth.uid() and sender = other and read_at is null
    returning 1
  ) select count(*)::integer from u
$$;
revoke all on function public.mark_chat_read(uuid) from public, anon;
grant execute on function public.mark_chat_read(uuid) to authenticated;

-- Unread messages per sender (for the badges)
create or replace function public.chat_unread() returns table (sender uuid, unread integer, last_at timestamptz)
language sql stable security definer set search_path = public as $$
  select m.sender, count(*)::integer, max(m.created_at)
    from public.chat_messages m
   where m.recipient = auth.uid() and m.read_at is null
   group by m.sender
$$;
revoke all on function public.chat_unread() from public, anon;
grant execute on function public.chat_unread() to authenticated;

-- Everyone I have a conversation with (the developer needs this: players who
-- write to him are not in his friend list)
create or replace function public.chat_partners() returns table (partner uuid, last_at timestamptz)
language sql stable security definer set search_path = public as $$
  select case when m.sender = auth.uid() then m.recipient else m.sender end, max(m.created_at)
    from public.chat_messages m
   where auth.uid() in (m.sender, m.recipient)
   group by 1
   order by 2 desc
   limit 100
$$;
revoke all on function public.chat_partners() from public, anon;
grant execute on function public.chat_partners() to authenticated;

-- Live updates (Realtime respects the read policy above)
do $$ begin
  alter publication supabase_realtime add table public.chat_messages;
exception when duplicate_object then null; end $$;
