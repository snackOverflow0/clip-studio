-- 0018 — Direct messages between two people
--
-- Only the two people can read a conversation. Moderators can't.
-- Because anyone can write to anyone, the database limits it:
--   * someone who hasn't answered and doesn't follow you gets at most 3 messages from you
--   * at most 20 messages a minute, and 20 new people a day
--   * after a block, neither person can write to the other
-- Rows are only added, marked as read through mark_messages_read(), or deleted by the sender.

begin;

create table if not exists public.messages (
  id           uuid primary key default gen_random_uuid(),
  sender_id    uuid not null references public.profiles (id) on delete cascade,
  recipient_id uuid not null references public.profiles (id) on delete cascade,
  body         text not null check (char_length(body) <= 1000 and body ~ '\S'),
  created_at   timestamptz not null default now(),
  read_at      timestamptz,
  check (sender_id <> recipient_id)
);
create index if not exists messages_pair_idx on public.messages
  (least(sender_id, recipient_id), greatest(sender_id, recipient_id), created_at desc);
create index if not exists messages_sender_idx on public.messages (sender_id, created_at desc);
create index if not exists messages_recipient_idx on public.messages (recipient_id, created_at desc);

create table if not exists public.blocks (
  blocker_id uuid not null references public.profiles (id) on delete cascade,
  blocked_id uuid not null references public.profiles (id) on delete cascade,
  created_at timestamptz not null default now(),
  primary key (blocker_id, blocked_id),
  check (blocker_id <> blocked_id)
);
create index if not exists blocks_blocked_idx on public.blocks (blocked_id);

alter table public.messages enable row level security;
alter table public.blocks enable row level security;
revoke all on public.messages, public.blocks from anon, authenticated;
grant select, insert, delete on public.messages, public.blocks to authenticated;

drop policy if exists "Read your own conversations" on public.messages;
create policy "Read your own conversations" on public.messages for select to authenticated
  using ((select auth.uid()) in (sender_id, recipient_id));
drop policy if exists "Send as yourself" on public.messages;
create policy "Send as yourself" on public.messages for insert to authenticated
  with check (sender_id = (select auth.uid()) and read_at is null);
drop policy if exists "Not while suspended (add)" on public.messages;
create policy "Not while suspended (add)" on public.messages as restrictive for insert to authenticated
  with check (not (select public.is_suspended()));
drop policy if exists "Delete what you sent" on public.messages;
create policy "Delete what you sent" on public.messages for delete to authenticated
  using (sender_id = (select auth.uid()));

-- Only you can see who you blocked.
drop policy if exists "See who you blocked" on public.blocks;
create policy "See who you blocked" on public.blocks for select to authenticated using (blocker_id = (select auth.uid()));
drop policy if exists "Block as yourself" on public.blocks;
create policy "Block as yourself" on public.blocks for insert to authenticated with check (blocker_id = (select auth.uid()));
drop policy if exists "Unblock" on public.blocks;
create policy "Unblock" on public.blocks for delete to authenticated using (blocker_id = (select auth.uid()));

-- Checks a new message. It runs with the owner's rights to see blocks made by the other person.
create or replace function public.check_message()
returns trigger language plpgsql security definer set search_path = '' as $$
declare
  knows_me boolean;
begin
  new.created_at := now();
  -- Row-level security checks this too, but only after this function has run.
  if new.sender_id is distinct from auth.uid() then
    raise exception 'You can only send messages as yourself' using errcode = 'insufficient_privilege';
  end if;
  -- One at a time per sender, so a burst sent at once can't slip past the limits.
  perform pg_advisory_xact_lock(hashtextextended('message' || new.sender_id, 0));

  if exists (select 1 from public.blocks b
              where (b.blocker_id = new.sender_id and b.blocked_id = new.recipient_id)
                 or (b.blocker_id = new.recipient_id and b.blocked_id = new.sender_id)) then
    raise exception 'You can''t send messages to this account' using errcode = 'P0001';
  end if;
  if (select count(*) from public.messages m
       where m.sender_id = new.sender_id and m.created_at > now() - interval '1 minute') >= 20 then
    raise exception 'You''re sending messages too fast. Wait a minute' using errcode = 'P0001';
  end if;

  knows_me := exists (select 1 from public.messages m where m.sender_id = new.recipient_id and m.recipient_id = new.sender_id)
           or exists (select 1 from public.follows f where f.follower_id = new.recipient_id and f.following_id = new.sender_id);
  if not knows_me then
    if (select count(*) from public.messages m where m.sender_id = new.sender_id and m.recipient_id = new.recipient_id) >= 3 then
      raise exception 'You can send more once they reply or follow you' using errcode = 'P0001';
    end if;
    if not exists (select 1 from public.messages m where m.sender_id = new.sender_id and m.recipient_id = new.recipient_id)
       and (select count(*) from (
              select m.recipient_id from public.messages m where m.sender_id = new.sender_id
               group by m.recipient_id having min(m.created_at) > now() - interval '1 day') started) >= 20 then
      raise exception 'You''ve written to many new people today. Try again tomorrow' using errcode = 'P0001';
    end if;
  end if;
  return new;
end;
$$;
drop trigger if exists messages_check on public.messages;
create trigger messages_check before insert on public.messages for each row execute function public.check_message();

-- The latest message with each person, newest first. Runs with the caller's rights.
create or replace function public.my_conversations()
returns table (other_id uuid, body text, from_me boolean, created_at timestamptz, unread bigint)
language sql stable security invoker set search_path = '' as $$
  with mine as (
    select case when m.sender_id = auth.uid() then m.recipient_id else m.sender_id end as other,
           m.body, m.sender_id = auth.uid() as from_me, m.created_at,
           m.recipient_id = auth.uid() and m.read_at is null as unread
      from public.messages m
     where auth.uid() in (m.sender_id, m.recipient_id)
       and not exists (select 1 from public.blocks b where b.blocker_id = auth.uid()
                        and b.blocked_id in (m.sender_id, m.recipient_id))
  )
  select distinct on (mine.other) mine.other, mine.body, mine.from_me, mine.created_at,
         count(*) filter (where mine.unread) over (partition by mine.other)
    from mine order by mine.other, mine.created_at desc;
$$;

create or replace function public.mark_messages_read(p_from uuid)
returns void language sql security definer set search_path = '' as $$
  update public.messages set read_at = now()
   where recipient_id = auth.uid() and sender_id = p_from and read_at is null;
$$;

revoke execute on function public.check_message() from public, anon, authenticated;
revoke execute on function public.my_conversations(), public.mark_messages_read(uuid) from public, anon;
grant execute on function public.my_conversations(), public.mark_messages_read(uuid) to authenticated;

-- New messages reach an open conversation right away. Realtime applies the read rule above.
do $$
begin
  if not exists (select 1 from pg_publication_tables
                  where pubname = 'supabase_realtime' and schemaname = 'public' and tablename = 'messages') then
    alter publication supabase_realtime add table public.messages;
  end if;
exception when undefined_object then
  null; -- a plain Postgres without the realtime publication
end;
$$;

commit;
