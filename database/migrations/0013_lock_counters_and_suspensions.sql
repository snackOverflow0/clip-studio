-- 0013 — Counters nobody can fake, and suspensions that work
--
-- 1. Creators may edit their own clips, but the edit could include like_count, view_count and
--    the other totals. Only the counting triggers may change those now. New clips and comments
--    start at zero, dated now, whatever the request says.
-- 2. Suspending an account only stopped new clips. A suspended account can still look around,
--    save clips, report, appeal and delete its own things, but it can't post, comment, like,
--    follow, upload, go live, play duels or edit its clips and profile.

-- ---------------------------------------------------------------- counters

-- These run with the caller's rights on purpose (no security definer): current_user is then
-- 'anon' or 'authenticated' for a request from the app, and the owner for the counting triggers.
create or replace function public.guard_clip_counters()
returns trigger language plpgsql set search_path = public as $$
begin
  if current_user not in ('anon', 'authenticated') then return new; end if;
  if tg_op = 'INSERT' then
    new.view_count := 0; new.like_count := 0; new.comment_count := 0; new.share_count := 0; new.save_count := 0;
    new.created_at := now();
  elsif (new.view_count, new.like_count, new.comment_count, new.share_count, new.save_count, new.created_at)
     is distinct from (old.view_count, old.like_count, old.comment_count, old.share_count, old.save_count, old.created_at) then
    raise exception 'Clip totals and dates can''t be edited';
  end if;
  return new;
end;
$$;

drop trigger if exists clips_guard_counters on public.clips;
create trigger clips_guard_counters before insert or update on public.clips
  for each row execute function public.guard_clip_counters();

create or replace function public.guard_new_comment()
returns trigger language plpgsql set search_path = public as $$
begin
  if current_user in ('anon', 'authenticated') then
    new.like_count := 0;
    new.created_at := now();
  end if;
  return new;
end;
$$;

drop trigger if exists comments_guard on public.comments;
create trigger comments_guard before insert on public.comments
  for each row execute function public.guard_new_comment();

revoke execute on function public.guard_clip_counters(), public.guard_new_comment() from public, anon, authenticated;

-- ---------------------------------------------------------------- suspensions

create or replace function public.is_suspended()
returns boolean language sql stable security definer set search_path = public as $$
  select coalesce((select is_suspended from public.profiles where id = auth.uid()), false);
$$;

-- Restrictive policies are added on top of the existing ones: both must allow the request.
do $$
declare t text;
begin
  foreach t in array array['clips', 'comments', 'likes', 'comment_likes', 'follows', 'live_streams', 'duels'] loop
    execute format('drop policy if exists "Not while suspended (add)" on public.%I', t);
    execute format('create policy "Not while suspended (add)" on public.%I as restrictive for insert to authenticated
                    with check (not (select public.is_suspended()))', t);
  end loop;
  -- A live stream that can't check in drops off the LIVE page after 30 seconds.
  foreach t in array array['clips', 'profiles', 'live_streams'] loop
    execute format('drop policy if exists "Not while suspended (edit)" on public.%I', t);
    execute format('create policy "Not while suspended (edit)" on public.%I as restrictive for update to authenticated
                    using (not (select public.is_suspended()))', t);
  end loop;
end $$;

drop policy if exists "Not while suspended (upload)" on storage.objects;
create policy "Not while suspended (upload)" on storage.objects as restrictive for insert to authenticated
  with check (bucket_id not in ('clips', 'thumbnails', 'avatars') or not (select public.is_suspended()));
drop policy if exists "Not while suspended (replace)" on storage.objects;
create policy "Not while suspended (replace)" on storage.objects as restrictive for update to authenticated
  using (bucket_id not in ('clips', 'thumbnails', 'avatars') or not (select public.is_suspended()));

-- join_duel() skips row-level security, so it needs its own check. Otherwise as in 0010.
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
  if public.is_suspended() then raise exception 'Your account is suspended'; end if;
  select * into d from public.duels where code = upper(trim(p_code)) for update;
  if not found then raise exception 'No duel with that code'; end if;
  if d.host_id = me or d.guest_id = me then return d.id; end if;   -- rejoining your own room
  if d.status <> 'waiting' then raise exception 'That duel already started'; end if;
  update public.duels set guest_id = me, status = 'live', started_at = now() where id = d.id;
  return d.id;
end;
$$;
revoke execute on function public.join_duel(text) from public, anon;
grant execute on function public.join_duel(text) to authenticated;
