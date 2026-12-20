-- 0011 — Likes on comments
-- The heart next to each comment now stores a real like. like_count on the comment is kept
-- up to date by a trigger, the same way the clip counters work.

alter table public.comments add column if not exists like_count int not null default 0 check (like_count >= 0);

create table if not exists public.comment_likes (
  user_id uuid not null references public.profiles (id) on delete cascade,
  comment_id uuid not null references public.comments (id) on delete cascade,
  created_at timestamptz not null default now(),
  primary key (user_id, comment_id)
);
create index if not exists comment_likes_comment_idx on public.comment_likes (comment_id);

create or replace function public.bump_comment_likes()
returns trigger language plpgsql security definer set search_path = public as $$
begin
  update public.comments
     set like_count = greatest(like_count + case when tg_op = 'INSERT' then 1 else -1 end, 0)
   where id = coalesce(new.comment_id, old.comment_id);
  return null;
end;
$$;
revoke execute on function public.bump_comment_likes() from public, anon, authenticated;

drop trigger if exists comment_likes_count on public.comment_likes;
create trigger comment_likes_count after insert or delete on public.comment_likes
  for each row execute function public.bump_comment_likes();

alter table public.comment_likes enable row level security;
drop policy if exists "Comment likes are public" on public.comment_likes;
create policy "Comment likes are public" on public.comment_likes for select using (true);
drop policy if exists "Like comments as yourself" on public.comment_likes;
create policy "Like comments as yourself" on public.comment_likes for insert to authenticated
  with check (user_id = (select auth.uid()));
drop policy if exists "Unlike your own comment likes" on public.comment_likes;
create policy "Unlike your own comment likes" on public.comment_likes for delete to authenticated
  using (user_id = (select auth.uid()));
