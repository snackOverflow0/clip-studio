-- 0010 — Laser Tag duels
--
-- Two signed-in players, each with their own phone camera. The game itself (shots, hits,
-- the countdown) travels over a Supabase Realtime broadcast channel named after the duel id;
-- this table keeps the room and the result:
--   waiting  -> the host made the room and shares its 6-letter code
--   live     -> a guest joined with the code (join_duel)
--   finished -> a player sent the final score (finish_duel), the winner is stored
-- Players report the hits they landed; finish_duel takes the larger of what each side reported.

create table if not exists public.duels (
  id uuid primary key default gen_random_uuid(),
  code text not null unique,
  host_id uuid not null references public.profiles (id) on delete cascade,
  guest_id uuid references public.profiles (id) on delete set null,
  status text not null default 'waiting' check (status in ('waiting', 'live', 'finished', 'cancelled')),
  seconds int not null default 60 check (seconds between 30 and 180),
  host_hits int not null default 0 check (host_hits >= 0),
  guest_hits int not null default 0 check (guest_hits >= 0),
  winner_id uuid references public.profiles (id) on delete set null,
  created_at timestamptz not null default now(),
  started_at timestamptz,
  ended_at timestamptz,
  constraint different_players check (guest_id is null or guest_id <> host_id)
);

create index if not exists duels_host_idx on public.duels (host_id, created_at desc);
create index if not exists duels_guest_idx on public.duels (guest_id, created_at desc);

alter table public.duels enable row level security;

-- Finished duels are public (leaderboards, profile badges); open rooms only to their players.
drop policy if exists "Read your duels and finished ones" on public.duels;
create policy "Read your duels and finished ones" on public.duels for select
  using (status = 'finished' or (select auth.uid()) in (host_id, guest_id));

drop policy if exists "Host a duel as yourself" on public.duels;
create policy "Host a duel as yourself" on public.duels for insert to authenticated
  with check (host_id = (select auth.uid()) and status = 'waiting' and guest_id is null);

-- The host can cancel a room nobody joined. Everything else goes through the functions below.
drop policy if exists "Host cancels a waiting duel" on public.duels;
create policy "Host cancels a waiting duel" on public.duels for update to authenticated
  using (host_id = (select auth.uid()) and status = 'waiting')
  with check (host_id = (select auth.uid()) and status in ('waiting', 'cancelled') and guest_id is null);

-- Join an open room by its code. Returns the duel id.
create or replace function public.join_duel(p_code text)
returns uuid
language plpgsql
security definer
set search_path = public
as $$
declare
  me uuid := auth.uid();
  d public.duels;
begin
  if me is null then raise exception 'Log in to join a duel'; end if;
  select * into d from public.duels where code = upper(trim(p_code)) for update;
  if not found then raise exception 'No duel with that code'; end if;
  if d.host_id = me or d.guest_id = me then return d.id; end if;   -- rejoining your own room
  if d.status <> 'waiting' then raise exception 'That duel already started'; end if;
  update public.duels set guest_id = me, status = 'live', started_at = now() where id = d.id;
  return d.id;
end;
$$;

-- Record the result. Each side sends the hits it landed and the hits it took; the stored
-- score for each player is the larger of the two reports, so one dropped message can't
-- erase a hit. The first call after the timer finishes the duel; later calls only raise scores.
create or replace function public.finish_duel(p_duel uuid, p_my_hits int, p_their_hits int)
returns public.duels
language plpgsql
security definer
set search_path = public
as $$
declare
  me uuid := auth.uid();
  d public.duels;
begin
  select * into d from public.duels where id = p_duel for update;
  if not found or me is null or me not in (d.host_id, d.guest_id) then
    raise exception 'Not your duel';
  end if;
  if d.status not in ('live', 'finished') then raise exception 'This duel is not running'; end if;
  if p_my_hits < 0 or p_their_hits < 0 or p_my_hits > 500 or p_their_hits > 500 then
    raise exception 'Score out of range';
  end if;

  if me = d.host_id then
    d.host_hits := greatest(d.host_hits, p_my_hits);
    d.guest_hits := greatest(d.guest_hits, p_their_hits);
  else
    d.guest_hits := greatest(d.guest_hits, p_my_hits);
    d.host_hits := greatest(d.host_hits, p_their_hits);
  end if;

  update public.duels set
    host_hits = d.host_hits,
    guest_hits = d.guest_hits,
    status = 'finished',
    ended_at = coalesce(ended_at, now()),
    winner_id = case when d.host_hits > d.guest_hits then d.host_id
                     when d.guest_hits > d.host_hits then d.guest_id end
  where id = d.id
  returning * into d;
  return d;
end;
$$;

revoke execute on function public.join_duel(text) from public, anon;
revoke execute on function public.finish_duel(uuid, int, int) from public, anon;
grant execute on function public.join_duel(text) to authenticated;
grant execute on function public.finish_duel(uuid, int, int) to authenticated;
