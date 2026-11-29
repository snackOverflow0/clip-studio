-- 0002 — AR effects, clips and hashtags

-- AR effect catalog, managed by administrators.
create table if not exists public.ar_effects (
  id               uuid primary key default gen_random_uuid(),
  slug             text unique not null check (slug ~ '^[a-z0-9-]{2,40}$'),
  name             text not null,
  description      text not null default '',
  kind             text not null check (kind in ('face_filter', 'overlay', 'color_grade')),
  web_supported    boolean not null default true,   -- 2D version on the web
  mobile_supported boolean not null default true,   -- live AR on the mobile camera
  fallback_kind    text not null default 'color_grade'
                   check (fallback_kind in ('overlay', 'color_grade', 'none')), -- used when a device can't run AR
  asset_url        text,
  config           jsonb not null default '{}'::jsonb,
  is_active        boolean not null default true,
  sort_order       int not null default 0,
  created_at       timestamptz not null default now(),
  updated_at       timestamptz not null default now()
);

drop trigger if exists ar_effects_touch on public.ar_effects;
create trigger ar_effects_touch before update on public.ar_effects
  for each row execute function public.touch_updated_at();

-- Clips: max 30 seconds. status 'removed' hides a clip after a moderation decision.
create table if not exists public.clips (
  id               uuid primary key default gen_random_uuid(),
  creator_id       uuid not null references public.profiles (id) on delete cascade,
  video_path       text not null,              -- path in the "clips" storage bucket
  thumbnail_path   text,                       -- path in the "thumbnails" storage bucket
  caption          text not null default '' check (char_length(caption) <= 300),
  duration_seconds numeric(5, 2) not null check (duration_seconds > 0 and duration_seconds <= 30),
  trim_start       numeric(5, 2) not null default 0,
  effect_id        uuid references public.ar_effects (id) on delete set null,
  location_name    text,                       -- optional location tag
  location_lat     double precision,
  location_lng     double precision,
  allow_comments   boolean not null default true,
  status           text not null default 'published' check (status in ('published', 'removed')),
  view_count       int not null default 0,
  like_count       int not null default 0,
  comment_count    int not null default 0,
  share_count      int not null default 0,
  save_count       int not null default 0,
  created_at       timestamptz not null default now(),
  updated_at       timestamptz not null default now()
);

create index if not exists clips_feed_idx on public.clips (status, created_at desc);
create index if not exists clips_creator_idx on public.clips (creator_id, created_at desc);

drop trigger if exists clips_touch on public.clips;
create trigger clips_touch before update on public.clips
  for each row execute function public.touch_updated_at();

-- Only moderators may change a clip's status (remove / restore). Server-side requests are allowed.
create or replace function public.guard_clip_status()
returns trigger language plpgsql security definer set search_path = public as $$
begin
  if new.status is distinct from old.status and auth.uid() is not null and not public.is_moderator() then
    raise exception 'Only moderators can change a clip''s status';
  end if;
  return new;
end;
$$;

drop trigger if exists clips_guard_status on public.clips;
create trigger clips_guard_status before update on public.clips
  for each row execute function public.guard_clip_status();

-- Hashtags, linked to clips many-to-many.
create table if not exists public.hashtags (
  id         uuid primary key default gen_random_uuid(),
  tag        citext unique not null check (tag ~ '^[a-z0-9_]{1,50}$'),
  created_at timestamptz not null default now()
);

create table if not exists public.clip_hashtags (
  clip_id    uuid not null references public.clips (id) on delete cascade,
  hashtag_id uuid not null references public.hashtags (id) on delete cascade,
  primary key (clip_id, hashtag_id)
);

create index if not exists clip_hashtags_tag_idx on public.clip_hashtags (hashtag_id);

-- Pull #hashtags out of a caption and link them to the clip.
create or replace function public.sync_clip_hashtags()
returns trigger language plpgsql security definer set search_path = public as $$
declare
  t text;
  h uuid;
begin
  delete from public.clip_hashtags where clip_id = new.id;
  for t in
    select distinct lower(m[1]) from regexp_matches(new.caption, '#([A-Za-z0-9_]{1,50})', 'g') as m
  loop
    insert into public.hashtags (tag) values (t)
      on conflict (tag) do update set tag = excluded.tag
      returning id into h;
    insert into public.clip_hashtags (clip_id, hashtag_id) values (new.id, h) on conflict do nothing;
  end loop;
  return new;
end;
$$;

drop trigger if exists clips_sync_hashtags on public.clips;
create trigger clips_sync_hashtags after insert or update of caption on public.clips
  for each row execute function public.sync_clip_hashtags();

-- Row-level security
alter table public.ar_effects enable row level security;
alter table public.clips enable row level security;
alter table public.hashtags enable row level security;
alter table public.clip_hashtags enable row level security;

drop policy if exists "Active effects are public" on public.ar_effects;
create policy "Active effects are public" on public.ar_effects
  for select using (is_active or public.is_admin());

drop policy if exists "Admins manage effects" on public.ar_effects;
create policy "Admins manage effects" on public.ar_effects
  for all using (public.is_admin()) with check (public.is_admin());

-- Published clips are public; creators always see their own; moderators see everything.
drop policy if exists "Read clips" on public.clips;
create policy "Read clips" on public.clips
  for select using (status = 'published' or creator_id = auth.uid() or public.is_moderator());

drop policy if exists "Creators publish clips" on public.clips;
create policy "Creators publish clips" on public.clips
  for insert with check (
    creator_id = auth.uid()
    and not coalesce((select is_suspended from public.profiles where id = auth.uid()), false)
  );

drop policy if exists "Creators edit clips, moderators moderate" on public.clips;
create policy "Creators edit clips, moderators moderate" on public.clips
  for update using (creator_id = auth.uid() or public.is_moderator())
  with check (creator_id = auth.uid() or public.is_moderator());

drop policy if exists "Creators delete their clips" on public.clips;
create policy "Creators delete their clips" on public.clips
  for delete using (creator_id = auth.uid() or public.is_admin());

drop policy if exists "Hashtags are public" on public.hashtags;
create policy "Hashtags are public" on public.hashtags for select using (true);

drop policy if exists "Clip hashtags are public" on public.clip_hashtags;
create policy "Clip hashtags are public" on public.clip_hashtags for select using (true);
