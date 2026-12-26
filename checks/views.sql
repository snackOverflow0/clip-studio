-- Views and shares from the app are limited (migration 0016). Runs after moderation.sql.
\set ON_ERROR_STOP on
create or replace function pg_temp.is_true(what text, ok boolean) returns void language plpgsql as $$
begin
  if ok is not true then raise exception 'FAILED: %', what; end if;
  raise notice 'ok: %', what;
end; $$;
create or replace function pg_temp.from_ip(ip text, forwarded text default '') returns void language plpgsql as $$
begin perform set_config('request.headers', json_build_object('cf-connecting-ip', ip, 'x-forwarded-for', forwarded)::text, false); end; $$;

insert into public.clips (id, creator_id, video_path, duration_seconds, status)
  select ('eeeeeeee-0000-0000-0000-' || lpad(n::text, 12, '0'))::uuid, '11111111-1111-1111-1111-111111111111', 'a/v.mp4', 5, 'published'
    from generate_series(1, 40) n;
\set clip '''eeeeeeee-0000-0000-0000-000000000001'''
\set bob '''22222222-2222-2222-2222-222222222222'''

select set_config('request.jwt.claim.sub', '', false) \g /dev/null
set role anon;
select pg_temp.from_ip('203.0.113.7');
do $$ begin for i in 1..50 loop
  insert into views (clip_id, watched_seconds) values ('eeeeeeee-0000-0000-0000-000000000001', 1);
  insert into shares (clip_id) values ('eeeeeeee-0000-0000-0000-000000000001');
end loop; end $$;
reset role;
select pg_temp.is_true('one network: 50 views count as 10', view_count = 10 and share_count = 10) from clips where id = :clip;

set role anon;
do $$ begin for i in 1..5 loop
  perform pg_temp.from_ip('203.0.113.7', '198.51.100.' || i);
  insert into views (clip_id) values ('eeeeeeee-0000-0000-0000-000000000001');
end loop; end $$;
reset role;
select pg_temp.is_true('a made-up x-forwarded-for changes nothing', view_count = 10) from clips where id = :clip;

set role anon;
do $$ begin for i in 1..20 loop
  perform pg_temp.from_ip('2001:db8:1:2::' || i);
  insert into views (clip_id) values ('eeeeeeee-0000-0000-0000-000000000001');
end loop; end $$;
reset role;
select pg_temp.is_true('another network still counts, one IPv6 /64 is one network', view_count = 20) from clips where id = :clip;

set role anon;
select pg_temp.from_ip('203.0.113.9');
insert into views (clip_id) select ('eeeeeeee-0000-0000-0000-' || lpad((2 + n % 38)::text, 12, '0'))::uuid from generate_series(1, 400) n;
reset role;
select pg_temp.is_true('one network: 300 views in total an hour', sum(view_count) = 320) from clips where id::text like 'eeeeeeee%';

update private.visitor_actions set created_at = now() - interval '2 hours';
set role anon;
select pg_temp.from_ip('203.0.113.7');
insert into views (clip_id, created_at) values (:clip, now() - interval '1 year');
reset role;
select pg_temp.is_true('counts again after an hour', view_count = 21) from clips where id = :clip;
select pg_temp.is_true('the app can''t date a view', not exists (select 1 from views where clip_id = :clip and created_at < now() - interval '1 day'));
select pg_temp.is_true('no network address is stored', not exists (select 1 from private.visitor_actions where visitor !~ '^[0-9a-f]{64}$'));

set role authenticated;
do $$ begin perform set_config('request.jwt.claim.sub', '22222222-2222-2222-2222-222222222222', false); end $$;
insert into views (clip_id, viewer_id, watched_seconds) values (:clip, :bob, 2);
insert into views (clip_id, viewer_id, watched_seconds, completed) values (:clip, null, 5, true);
insert into views (clip_id, viewer_id, watched_seconds) values (:clip, :bob, 1);
do $$ begin for i in 1..15 loop insert into shares (clip_id, user_id) values ('eeeeeeee-0000-0000-0000-000000000001', '22222222-2222-2222-2222-222222222222'); end loop; end $$;
reset role;
select pg_temp.is_true('signed in: three plays are one view with the longest watch',
  count(*) = 1 and max(watched_seconds) = 5 and bool_or(completed)) from views where clip_id = :clip and viewer_id = :bob;
select pg_temp.is_true('signed in: 15 shares count as 10', count(*) = 10) from shares where clip_id = :clip and user_id = :bob;
update views set created_at = now() - interval '31 minutes' where clip_id = :clip and viewer_id = :bob;
set role authenticated;
insert into views (clip_id, viewer_id, watched_seconds) values (:clip, :bob, 1);
reset role;
select pg_temp.is_true('signed in: counts again after 30 minutes', count(*) = 2) from views where clip_id = :clip and viewer_id = :bob;

set role anon;
do $$ begin
  begin perform private.visitor(); raise exception 'FAILED: visitors can reach the private functions';
  exception when insufficient_privilege then raise notice 'ok: private functions are out of reach'; end;
  begin perform 1 from private.visitor_actions; raise exception 'FAILED: visitors can read the private table';
  exception when insufficient_privilege then raise notice 'ok: private table is out of reach'; end;
end $$;
reset role;
select set_config('request.jwt.claim.sub', '', false), set_config('request.headers', '', false) \g /dev/null
