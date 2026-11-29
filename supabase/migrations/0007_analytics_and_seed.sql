-- 0007 — Creator analytics functions and starter AR effects

-- Daily views and completions for the signed-in creator's clips (chart: views over time).
create or replace function public.creator_daily_views(p_days int default 30)
returns table (day date, views bigint, completions bigint)
language sql stable security invoker set search_path = public as $$
  select d::date as day,
         count(v.id) as views,
         count(v.id) filter (where v.completed) as completions
  from generate_series(current_date - (p_days - 1), current_date, interval '1 day') as d
  left join public.views v
    on v.created_at::date = d::date
   and v.clip_id in (select id from public.clips where creator_id = auth.uid())
  group by d
  order by d;
$$;

-- Per-clip performance (charts: watch-through rate, top clips, engagement breakdown).
create or replace function public.creator_clip_stats()
returns table (
  clip_id uuid, caption text, created_at timestamptz, duration_seconds numeric,
  views bigint, avg_watch_seconds numeric, watch_through_rate numeric,
  likes int, comments int, shares int, saves int
)
language sql stable security invoker set search_path = public as $$
  select c.id, c.caption, c.created_at, c.duration_seconds,
         count(v.id) as views,
         coalesce(round(avg(v.watched_seconds), 2), 0) as avg_watch_seconds,
         coalesce(round(100.0 * count(v.id) filter (where v.completed) / nullif(count(v.id), 0), 1), 0)
           as watch_through_rate,
         c.like_count, c.comment_count, c.share_count, c.save_count
  from public.clips c
  left join public.views v on v.clip_id = c.id
  where c.creator_id = auth.uid()
  group by c.id
  order by c.created_at desc;
$$;

-- Views by hour of day (chart: when your audience watches).
create or replace function public.creator_views_by_hour(p_tz text default 'Asia/Manila')
returns table (hour int, views bigint)
language sql stable security invoker set search_path = public as $$
  select h as hour, count(v.id) as views
  from generate_series(0, 23) as h
  left join public.views v
    on extract(hour from v.created_at at time zone p_tz)::int = h
   and v.clip_id in (select id from public.clips where creator_id = auth.uid())
  group by h
  order by h;
$$;

-- Trending hashtags in the last 7 days (search page).
create or replace function public.trending_hashtags(p_limit int default 12)
returns table (tag citext, clips bigint)
language sql stable security invoker set search_path = public as $$
  select h.tag, count(*) as clips
  from public.clip_hashtags ch
  join public.hashtags h on h.id = ch.hashtag_id
  join public.clips c on c.id = ch.clip_id
  where c.status = 'published' and c.created_at > now() - interval '7 days'
  group by h.tag
  order by clips desc, h.tag
  limit p_limit;
$$;

-- Starter AR effects. config is read by the web (2D face tracking) and mobile (live AR) renderers.
insert into public.ar_effects (slug, name, description, kind, web_supported, mobile_supported, fallback_kind, config, sort_order)
values
  ('none', 'No effect', 'Record without an effect.', 'color_grade', true, true, 'none', '{}', 0),
  ('shades', 'Cool Shades', 'Sunglasses that follow your face.', 'face_filter', true, true, 'overlay',
    '{"anchor": "eyes", "sprite": "shades"}', 10),
  ('crown', 'Golden Crown', 'A crown that sits on your head.', 'face_filter', true, true, 'overlay',
    '{"anchor": "forehead", "sprite": "crown"}', 20),
  ('blush', 'Soft Blush', 'Rosy cheeks and a warm glow.', 'face_filter', true, true, 'color_grade',
    '{"anchor": "cheeks", "tint": "#ff8fab"}', 30),
  ('sparkles', 'Sparkles', 'Floating sparkles around you.', 'overlay', true, true, 'overlay',
    '{"particles": "sparkle", "count": 24}', 40),
  ('golden-hour', 'Golden Hour', 'Warm sunset color grade.', 'color_grade', true, true, 'color_grade',
    '{"filter": "sepia(0.25) saturate(1.4) hue-rotate(-10deg) brightness(1.05)"}', 50),
  ('noir', 'Noir', 'Classic black and white.', 'color_grade', true, true, 'color_grade',
    '{"filter": "grayscale(1) contrast(1.2)"}', 60),
  ('vhs', 'Retro VHS', 'Scanlines and soft color bleed.', 'overlay', true, true, 'color_grade',
    '{"overlay": "scanlines", "filter": "saturate(1.3) contrast(1.1)"}', 70)
on conflict (slug) do nothing;
