-- 0012 — The official @clipstudio account with the bundled funny clips, and real LIVE streams
--
-- 1. @clipstudio is a system account: it has no password, so nobody can log in as it. It owns
--    the 7 funny pet clips that ship with the site (public/samples/funny, free under the Pexels
--    license). They are ordinary clips: likes, comments, saves and views on them are real and
--    start at 0. video_path holds the site path instead of a Storage path (see lib/data.ts).
-- 2. live_streams: one row per broadcast. The video itself goes browser to browser (WebRTC);
--    Supabase Realtime carries the connection set-up, chat and hearts. The host keeps the row
--    fresh every few seconds (last_seen_at, viewers); a row not refreshed for 30 seconds is
--    treated as over, so a closed tab doesn't stay "live" forever.

insert into auth.users (id, email, raw_user_meta_data)
values ('00000000-0000-4000-8000-00000000c11b', 'official@clipstudio.invalid',
        '{"username": "clipstudio", "display_name": "Clip Studio"}'::jsonb)
on conflict (id) do nothing;

update public.profiles
   set bio = 'The official Clip Studio account. Funny clips via Pexels 🐶🐱'
 where id = '00000000-0000-4000-8000-00000000c11b';

insert into public.clips (id, creator_id, video_path, thumbnail_path, caption, sound_name, duration_seconds, status, created_at)
values
  ('5eed0000-0000-4000-8000-000000000001', '00000000-0000-4000-8000-00000000c11b', '/samples/funny/4838262.mp4', '/samples/funny/4838262.jpg',
   'Spa day? He did NOT agree to the shower cap 😂 #funny #dogs #pets #fyp', 'original sound - clipstudio', 20.75, 'published', now() - interval '1 hour'),
  ('5eed0000-0000-4000-8000-000000000002', '00000000-0000-4000-8000-00000000c11b', '/samples/funny/4838317.mp4', '/samples/funny/4838317.jpg',
   'Free kisses, no refunds 💋🐶 #frenchie #funny #pets', 'original sound - clipstudio', 15.83, 'published', now() - interval '2 hours'),
  ('5eed0000-0000-4000-8000-000000000003', '00000000-0000-4000-8000-00000000c11b', '/samples/funny/7515918.mp4', '/samples/funny/7515918.jpg',
   'Too cool for the beach 😎🌴 #dog #funny #vacation', 'original sound - clipstudio', 13.37, 'published', now() - interval '3 hours'),
  ('5eed0000-0000-4000-8000-000000000004', '00000000-0000-4000-8000-00000000c11b', '/samples/funny/15769301.mp4', '/samples/funny/15769301.jpg',
   'Peekaboo... I see you 👀 #cat #funny #cats', 'original sound - clipstudio', 5.21, 'published', now() - interval '4 hours'),
  ('5eed0000-0000-4000-8000-000000000005', '00000000-0000-4000-8000-00000000c11b', '/samples/funny/20493517.mp4', '/samples/funny/20493517.jpg',
   'Dressed for the interview. Didn''t get the job. 👔🐱 #cat #funny #fyp', 'original sound - clipstudio', 9.41, 'published', now() - interval '5 hours'),
  ('5eed0000-0000-4000-8000-000000000006', '00000000-0000-4000-8000-00000000c11b', '/samples/funny/19224529.mp4', '/samples/funny/19224529.jpg',
   'Hello? Is this the food delivery? 🐾 #cat #window #funny', 'original sound - clipstudio', 10.76, 'published', now() - interval '6 hours'),
  ('5eed0000-0000-4000-8000-000000000007', '00000000-0000-4000-8000-00000000c11b', '/samples/funny/10914655.mp4', '/samples/funny/10914655.jpg',
   'Before vs after the bath 🛁 he''s so offended #poodle #funny #pets', 'original sound - clipstudio', 14.57, 'published', now() - interval '7 hours')
on conflict (id) do nothing;

create table if not exists public.live_streams (
  id uuid primary key default gen_random_uuid(),
  host_id uuid not null references public.profiles (id) on delete cascade,
  title text not null default '' check (char_length(title) <= 80),
  status text not null default 'live' check (status in ('live', 'ended')),
  viewers int not null default 0 check (viewers >= 0),
  peak_viewers int not null default 0 check (peak_viewers >= 0),
  hearts int not null default 0 check (hearts >= 0),
  comments int not null default 0 check (comments >= 0),
  started_at timestamptz not null default now(),
  ended_at timestamptz,
  last_seen_at timestamptz not null default now()
);
create index if not exists live_streams_now_idx on public.live_streams (status, last_seen_at desc);
-- One broadcast at a time per person.
create unique index if not exists live_streams_one_per_host on public.live_streams (host_id) where status = 'live';

alter table public.live_streams enable row level security;
drop policy if exists "Live streams are public" on public.live_streams;
create policy "Live streams are public" on public.live_streams for select using (true);
drop policy if exists "Go live as yourself" on public.live_streams;
create policy "Go live as yourself" on public.live_streams for insert to authenticated
  with check (host_id = (select auth.uid()) and status = 'live');
drop policy if exists "Hosts update their own streams" on public.live_streams;
create policy "Hosts update their own streams" on public.live_streams for update to authenticated
  using (host_id = (select auth.uid())) with check (host_id = (select auth.uid()));
