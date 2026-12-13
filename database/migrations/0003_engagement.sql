-- 0003 — Engagement: likes, saves, follows, comments, shares, views

create table if not exists public.likes (
  user_id    uuid not null references public.profiles (id) on delete cascade,
  clip_id    uuid not null references public.clips (id) on delete cascade,
  created_at timestamptz not null default now(),
  primary key (user_id, clip_id)
);

create table if not exists public.saves (
  user_id    uuid not null references public.profiles (id) on delete cascade,
  clip_id    uuid not null references public.clips (id) on delete cascade,
  created_at timestamptz not null default now(),
  primary key (user_id, clip_id)
);

create table if not exists public.follows (
  follower_id  uuid not null references public.profiles (id) on delete cascade,
  following_id uuid not null references public.profiles (id) on delete cascade,
  created_at   timestamptz not null default now(),
  primary key (follower_id, following_id),
  check (follower_id <> following_id)
);
create index if not exists follows_following_idx on public.follows (following_id);

create table if not exists public.comments (
  id         uuid primary key default gen_random_uuid(),
  clip_id    uuid not null references public.clips (id) on delete cascade,
  user_id    uuid not null references public.profiles (id) on delete cascade,
  parent_id  uuid references public.comments (id) on delete cascade, -- replies
  body       text not null check (char_length(body) between 1 and 500),
  created_at timestamptz not null default now()
);
create index if not exists comments_clip_idx on public.comments (clip_id, created_at);

create table if not exists public.shares (
  id         uuid primary key default gen_random_uuid(),
  clip_id    uuid not null references public.clips (id) on delete cascade,
  user_id    uuid references public.profiles (id) on delete set null,
  channel    text not null default 'link' check (channel in ('link', 'native', 'other')),
  created_at timestamptz not null default now()
);
create index if not exists shares_clip_idx on public.shares (clip_id, created_at);

-- One row per viewing session; used for analytics (views over time, watch-through rate).
create table if not exists public.views (
  id              uuid primary key default gen_random_uuid(),
  clip_id         uuid not null references public.clips (id) on delete cascade,
  viewer_id       uuid references public.profiles (id) on delete set null,
  watched_seconds numeric(5, 2) not null default 0 check (watched_seconds >= 0 and watched_seconds <= 60),
  completed       boolean not null default false,
  platform        text not null default 'web' check (platform in ('web', 'ios', 'android')),
  created_at      timestamptz not null default now()
);
create index if not exists views_clip_idx on public.views (clip_id, created_at);

-- Keep the counters on clips in sync.
create or replace function public.bump_clip_counter()
returns trigger language plpgsql security definer set search_path = public as $$
declare
  col text := tg_argv[0];
  target uuid := coalesce(new.clip_id, old.clip_id);
  delta int := case when tg_op = 'INSERT' then 1 else -1 end;
begin
  execute format('update public.clips set %I = greatest(%I + $1, 0) where id = $2', col, col)
    using delta, target;
  return null;
end;
$$;

drop trigger if exists likes_count on public.likes;
create trigger likes_count after insert or delete on public.likes
  for each row execute function public.bump_clip_counter('like_count');
drop trigger if exists saves_count on public.saves;
create trigger saves_count after insert or delete on public.saves
  for each row execute function public.bump_clip_counter('save_count');
drop trigger if exists comments_count on public.comments;
create trigger comments_count after insert or delete on public.comments
  for each row execute function public.bump_clip_counter('comment_count');
drop trigger if exists shares_count on public.shares;
create trigger shares_count after insert on public.shares
  for each row execute function public.bump_clip_counter('share_count');
drop trigger if exists views_count on public.views;
create trigger views_count after insert on public.views
  for each row execute function public.bump_clip_counter('view_count');

-- Row-level security
alter table public.likes enable row level security;
alter table public.saves enable row level security;
alter table public.follows enable row level security;
alter table public.comments enable row level security;
alter table public.shares enable row level security;
alter table public.views enable row level security;

-- Likes, follows and comments are public; saves are private.
drop policy if exists "Likes are public" on public.likes;
create policy "Likes are public" on public.likes for select using (true);
drop policy if exists "Like as yourself" on public.likes;
create policy "Like as yourself" on public.likes for insert with check (user_id = auth.uid());
drop policy if exists "Unlike your own" on public.likes;
create policy "Unlike your own" on public.likes for delete using (user_id = auth.uid());

drop policy if exists "Saves are private" on public.saves;
create policy "Saves are private" on public.saves for select using (user_id = auth.uid());
drop policy if exists "Save as yourself" on public.saves;
create policy "Save as yourself" on public.saves for insert with check (user_id = auth.uid());
drop policy if exists "Unsave your own" on public.saves;
create policy "Unsave your own" on public.saves for delete using (user_id = auth.uid());

drop policy if exists "Follows are public" on public.follows;
create policy "Follows are public" on public.follows for select using (true);
drop policy if exists "Follow as yourself" on public.follows;
create policy "Follow as yourself" on public.follows for insert with check (follower_id = auth.uid());
drop policy if exists "Unfollow your own" on public.follows;
create policy "Unfollow your own" on public.follows for delete using (follower_id = auth.uid());

drop policy if exists "Comments are public" on public.comments;
create policy "Comments are public" on public.comments for select using (true);
drop policy if exists "Comment as yourself" on public.comments;
create policy "Comment as yourself" on public.comments for insert with check (
  user_id = auth.uid()
  and exists (select 1 from public.clips c where c.id = clip_id and c.allow_comments and c.status = 'published')
);
drop policy if exists "Delete your comment or moderate" on public.comments;
create policy "Delete your comment or moderate" on public.comments for delete using (
  user_id = auth.uid()
  or public.is_moderator()
  or exists (select 1 from public.clips c where c.id = clip_id and c.creator_id = auth.uid())
);

-- Shares and views can be recorded by anyone (signed in or not); creators read their own for analytics.
drop policy if exists "Record a share" on public.shares;
create policy "Record a share" on public.shares for insert with check (user_id is null or user_id = auth.uid());
drop policy if exists "Creators read shares of their clips" on public.shares;
create policy "Creators read shares of their clips" on public.shares for select using (
  exists (select 1 from public.clips c where c.id = clip_id and c.creator_id = auth.uid()) or public.is_admin()
);

drop policy if exists "Record a view" on public.views;
create policy "Record a view" on public.views for insert with check (viewer_id is null or viewer_id = auth.uid());
drop policy if exists "Creators read views of their clips" on public.views;
create policy "Creators read views of their clips" on public.views for select using (
  exists (select 1 from public.clips c where c.id = clip_id and c.creator_id = auth.uid()) or public.is_admin()
);
