-- 0016 — Limit fake views and shares
--
-- Anyone may record a view or a share, signed in or not, so a small script could give a clip
-- thousands of them. Now:
-- 1. Signed in: watching the same clip again within 30 minutes improves the view already
--    counted (longest watch wins) instead of adding another. Ten shares per clip per hour count.
-- 2. Signed out: at most 10 views and 10 shares per clip, and 300 of each in total, count per
--    hour from one network. A home, class or phone network shares one address, so this can't be
--    one per person.
-- 3. The database fills in who is watching and when; the app can't choose either.
-- Extras are ignored without an error: the app sends views while the page is closing, and
-- nobody should be told which ones counted.
--
-- Network addresses are never stored, only a salted fingerprint, deleted after about an hour.

begin;

create schema if not exists private;
revoke all on schema private from public, anon, authenticated;

create table if not exists private.visitor_salt (
  only_one boolean primary key default true check (only_one),
  salt     text not null default gen_random_uuid()::text || gen_random_uuid()::text
);
insert into private.visitor_salt default values on conflict do nothing;

create table if not exists private.visitor_actions (
  id         bigint generated always as identity primary key,
  visitor    text not null,
  kind       text not null,
  clip_id    uuid not null,
  created_at timestamptz not null default now()
);
create index if not exists visitor_actions_recent_idx on private.visitor_actions (visitor, kind, created_at);
create index if not exists visitor_actions_old_idx on private.visitor_actions (created_at);
alter table private.visitor_salt enable row level security;
alter table private.visitor_actions enable row level security;
revoke all on private.visitor_salt, private.visitor_actions from public, anon, authenticated;

create index if not exists views_viewer_idx on public.views (viewer_id, clip_id, created_at);

-- A fingerprint of the network this request came from. Cloudflare sets cf-connecting-ip itself,
-- so a script can't choose it the way it can add to x-forwarded-for. One IPv6 customer owns
-- a whole /64 of addresses, so those count as one.
create or replace function private.visitor()
returns text language plpgsql stable security definer set search_path = '' as $$
declare
  headers jsonb := nullif(current_setting('request.headers', true), '')::jsonb;
  address text := trim(coalesce(headers ->> 'cf-connecting-ip', split_part(headers ->> 'x-forwarded-for', ',', 1), ''));
begin
  begin
    if family(address::inet) = 6 then address := network(set_masklen(address::inet, 64))::text; end if;
  exception when invalid_text_representation then address := 'unknown';
  end;
  return encode(sha256(convert_to((select salt from private.visitor_salt) || address, 'UTF8')), 'hex');
end;
$$;

-- Notes the action and says whether it's still within the hourly limits.
create or replace function private.visitor_may(p_kind text, p_clip uuid)
returns boolean language plpgsql security definer set search_path = '' as $$
declare
  who text := private.visitor();
  on_clip int;
  in_all int;
begin
  -- One at a time per network, or a burst sent at once would all see the same count.
  perform pg_advisory_xact_lock(hashtextextended(p_kind || who, 0));
  delete from private.visitor_actions where id in (
    select a.id from private.visitor_actions a where a.created_at < now() - interval '1 hour' limit 200 for update skip locked);
  select count(*) filter (where clip_id = p_clip), count(*) into on_clip, in_all
    from private.visitor_actions
   where visitor = who and kind = p_kind and created_at > now() - interval '1 hour';
  if on_clip >= 10 or in_all >= 300 then return false; end if;
  insert into private.visitor_actions (visitor, kind, clip_id) values (who, p_kind, p_clip);
  return true;
end;
$$;

create or replace function public.limit_views()
returns trigger language plpgsql security definer set search_path = '' as $$
declare
  me uuid := auth.uid();
  counted uuid;
begin
  -- Only requests from the app; the SQL editor and seed data are left alone.
  if coalesce(current_setting('role', true), '') not in ('anon', 'authenticated') then return new; end if;
  new.viewer_id := me;
  new.created_at := now();
  if me is null then
    return case when private.visitor_may('view', new.clip_id) then new end;
  end if;

  perform pg_advisory_xact_lock(hashtextextended('view' || me || new.clip_id, 0));
  select v.id into counted from public.views v
   where v.viewer_id = me and v.clip_id = new.clip_id and v.created_at > now() - interval '30 minutes'
   order by v.created_at desc limit 1;
  if counted is null then return new; end if;
  update public.views v
     set watched_seconds = greatest(v.watched_seconds, new.watched_seconds), completed = v.completed or new.completed
   where v.id = counted;
  return null;
end;
$$;

create or replace function public.limit_shares()
returns trigger language plpgsql security definer set search_path = '' as $$
declare
  me uuid := auth.uid();
begin
  if coalesce(current_setting('role', true), '') not in ('anon', 'authenticated') then return new; end if;
  new.user_id := me;
  new.created_at := now();
  if me is null then
    return case when private.visitor_may('share', new.clip_id) then new end;
  end if;
  perform pg_advisory_xact_lock(hashtextextended('share' || me || new.clip_id, 0));
  if (select count(*) from public.shares s
       where s.user_id = me and s.clip_id = new.clip_id and s.created_at > now() - interval '1 hour') >= 10 then
    return null;
  end if;
  return new;
end;
$$;

revoke execute on function private.visitor(), private.visitor_may(text, uuid), public.limit_views(), public.limit_shares()
  from public, anon, authenticated;

drop trigger if exists views_limit on public.views;
create trigger views_limit before insert on public.views for each row execute function public.limit_views();
drop trigger if exists shares_limit on public.shares;
create trigger shares_limit before insert on public.shares for each row execute function public.limit_shares();

commit;
