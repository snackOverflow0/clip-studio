-- 0005 — Notifications (in-app, web push, mobile push)

create table if not exists public.notifications (
  id         uuid primary key default gen_random_uuid(),
  user_id    uuid not null references public.profiles (id) on delete cascade,  -- who receives it
  actor_id   uuid references public.profiles (id) on delete cascade,           -- who caused it
  type       text not null check (type in (
               'like', 'comment', 'reply', 'follow', 'clip_removed', 'clip_restored', 'appeal_decided')),
  clip_id    uuid references public.clips (id) on delete cascade,
  body       text not null default '',
  read_at    timestamptz,
  created_at timestamptz not null default now()
);
create index if not exists notifications_inbox_idx on public.notifications (user_id, created_at desc);

-- Devices that receive push: web push subscriptions and Expo push tokens.
create table if not exists public.push_subscriptions (
  id         uuid primary key default gen_random_uuid(),
  user_id    uuid not null references public.profiles (id) on delete cascade,
  platform   text not null check (platform in ('web', 'ios', 'android')),
  endpoint   text not null,                -- web push endpoint URL, or the Expo push token
  keys       jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now(),
  unique (endpoint)
);

-- Create notifications from activity. Nobody is notified about their own actions.
create or replace function public.notify(p_user uuid, p_actor uuid, p_type text, p_clip uuid, p_body text)
returns void language plpgsql security definer set search_path = public as $$
begin
  if p_user is null or p_user = p_actor then return; end if;
  insert into public.notifications (user_id, actor_id, type, clip_id, body)
  values (p_user, p_actor, p_type, p_clip, coalesce(p_body, ''));
end;
$$;

create or replace function public.on_like_notify()
returns trigger language plpgsql security definer set search_path = public as $$
begin
  perform public.notify((select creator_id from public.clips where id = new.clip_id), new.user_id, 'like', new.clip_id, '');
  return null;
end;
$$;
drop trigger if exists likes_notify on public.likes;
create trigger likes_notify after insert on public.likes for each row execute function public.on_like_notify();

create or replace function public.on_comment_notify()
returns trigger language plpgsql security definer set search_path = public as $$
begin
  if new.parent_id is not null then
    perform public.notify((select user_id from public.comments where id = new.parent_id), new.user_id, 'reply', new.clip_id, left(new.body, 140));
  end if;
  perform public.notify((select creator_id from public.clips where id = new.clip_id), new.user_id, 'comment', new.clip_id, left(new.body, 140));
  return null;
end;
$$;
drop trigger if exists comments_notify on public.comments;
create trigger comments_notify after insert on public.comments for each row execute function public.on_comment_notify();

create or replace function public.on_follow_notify()
returns trigger language plpgsql security definer set search_path = public as $$
begin
  perform public.notify(new.following_id, new.follower_id, 'follow', null, '');
  return null;
end;
$$;
drop trigger if exists follows_notify on public.follows;
create trigger follows_notify after insert on public.follows for each row execute function public.on_follow_notify();

create or replace function public.on_moderation_notify()
returns trigger language plpgsql security definer set search_path = public as $$
declare
  creator uuid := (select creator_id from public.clips where id = new.clip_id);
begin
  if new.appeal_id is not null then
    perform public.notify(creator, null, 'appeal_decided', new.clip_id, new.note);
  elsif new.action = 'remove' then
    perform public.notify(creator, null, 'clip_removed', new.clip_id, new.note);
  elsif new.action = 'restore' then
    perform public.notify(creator, null, 'clip_restored', new.clip_id, new.note);
  end if;
  return null;
end;
$$;
drop trigger if exists moderation_notify on public.moderation_actions;
create trigger moderation_notify after insert on public.moderation_actions
  for each row execute function public.on_moderation_notify();

-- Row-level security
alter table public.notifications enable row level security;
alter table public.push_subscriptions enable row level security;

drop policy if exists "Read your notifications" on public.notifications;
create policy "Read your notifications" on public.notifications for select using (user_id = auth.uid());
drop policy if exists "Mark your notifications read" on public.notifications;
create policy "Mark your notifications read" on public.notifications for update
  using (user_id = auth.uid()) with check (user_id = auth.uid());
drop policy if exists "Clear your notifications" on public.notifications;
create policy "Clear your notifications" on public.notifications for delete using (user_id = auth.uid());

drop policy if exists "Manage your push devices" on public.push_subscriptions;
create policy "Manage your push devices" on public.push_subscriptions for all
  using (user_id = auth.uid()) with check (user_id = auth.uid());

-- Stream new notifications to the app in real time.
do $$
begin
  if not exists (
    select 1 from pg_publication_tables
    where pubname = 'supabase_realtime' and schemaname = 'public' and tablename = 'notifications'
  ) then
    alter publication supabase_realtime add table public.notifications;
  end if;
exception when undefined_object then
  null; -- the realtime publication doesn't exist (e.g. a plain Postgres); skip
end;
$$;
