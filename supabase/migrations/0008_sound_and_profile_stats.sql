-- 0008 — Sound name on clips, and follower / following / like totals for profile pages

alter table public.clips add column if not exists sound_name text check (char_length(sound_name) <= 120);

-- Public totals for each profile (follows and likes are public already).
create or replace view public.profile_stats as
select
  p.id,
  (select count(*) from public.follows f where f.following_id = p.id)::int as followers,
  (select count(*) from public.follows f where f.follower_id = p.id)::int as following,
  coalesce((select sum(c.like_count) from public.clips c where c.creator_id = p.id and c.status = 'published'), 0)::int as likes
from public.profiles p;

grant select on public.profile_stats to anon, authenticated;
