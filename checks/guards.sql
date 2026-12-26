-- Counters can't be faked and suspended accounts can't act (migration 0013). Run after
-- scenario.sql. Any line that isn't "ok" stops the check with an error.
\set ON_ERROR_STOP 1
\set QUIET 1
\pset tuples_only on
-- Runs a statement as the current user; it must fail, and with the expected message.
create function pg_temp.refused(what text, stmt text, expected text) returns text language plpgsql as $$
begin
  begin execute stmt;
  exception when others then
    if sqlerrm not ilike '%' || expected || '%' then raise exception '%: failed for another reason: %', what, sqlerrm; end if;
    return 'ok  ' || what;
  end;
  raise exception '%: was allowed', what;
end $$;
create function pg_temp.is_true(what text, v boolean) returns text language plpgsql as $$
begin if v is not true then raise exception '%: wrong result', what; end if; return 'ok  ' || what; end $$;

\set alice '\'11111111-1111-1111-1111-111111111111\''
\set bob '\'22222222-2222-2222-2222-222222222222\''
\set clip '\'aaaaaaaa-0000-0000-0000-000000000001\''

set role authenticated;
do $$ begin perform set_config('request.jwt.claim.sub', '11111111-1111-1111-1111-111111111111', false); end $$;
select pg_temp.refused('creator sets own likes', 'update clips set like_count = 999999 where id = ' || quote_literal(:clip), 'can''t be edited');
select pg_temp.refused('creator sets own views', 'update clips set view_count = 999999 where id = ' || quote_literal(:clip), 'can''t be edited');
update clips set caption = 'New caption #surf' where id = :clip;
select pg_temp.is_true('creator can still edit the caption', caption = 'New caption #surf') from clips where id = :clip;
insert into clips (id, creator_id, video_path, duration_seconds, like_count, view_count, created_at)
  values ('aaaaaaaa-0000-0000-0000-000000000002', :alice, 'a/b.mp4', 5, 50000, 50000, now() + interval '1 year');
select pg_temp.is_true('new clips start at zero, dated now', like_count = 0 and view_count = 0 and created_at <= now()) from clips where id = 'aaaaaaaa-0000-0000-0000-000000000002';
insert into comments (id, clip_id, user_id, body, like_count) values ('cccccccc-0000-0000-0000-000000000001', :clip, :alice, 'mine', 500);
select pg_temp.is_true('new comments start at zero', like_count = 0) from comments where id = 'cccccccc-0000-0000-0000-000000000001';

do $$ begin perform set_config('request.jwt.claim.sub', '22222222-2222-2222-2222-222222222222', false); end $$;
insert into likes values (:bob, 'aaaaaaaa-0000-0000-0000-000000000002');
insert into comment_likes (user_id, comment_id) values (:bob, 'cccccccc-0000-0000-0000-000000000001');
select pg_temp.is_true('real likes still count', like_count = 1) from clips where id = 'aaaaaaaa-0000-0000-0000-000000000002';
select pg_temp.is_true('real comment likes still count', like_count = 1) from comments where id = 'cccccccc-0000-0000-0000-000000000001';
set role anon;
do $$ begin perform set_config('request.jwt.claim.sub', '', false); end $$;
insert into views (clip_id, watched_seconds) values ('aaaaaaaa-0000-0000-0000-000000000002', 3);
reset role;
select pg_temp.is_true('signed-out views still count', view_count = 1) from clips where id = 'aaaaaaaa-0000-0000-0000-000000000002';

-- Alice opens a duel, then bob is suspended.
set role authenticated;
do $$ begin perform set_config('request.jwt.claim.sub', '11111111-1111-1111-1111-111111111111', false); end $$;
insert into duels (code, host_id) values ('SUSPND', :alice);
do $$ begin perform set_config('request.jwt.claim.sub', '22222222-2222-2222-2222-222222222222', false); end $$;
insert into live_streams (id, host_id, title) values ('dddddddd-0000-0000-0000-000000000001', :bob, 'before');
reset role;
do $$ begin perform set_config('request.jwt.claim.sub', '', false); end $$;
update profiles set is_suspended = true where id = :bob;

set role authenticated;
do $$ begin perform set_config('request.jwt.claim.sub', '22222222-2222-2222-2222-222222222222', false); end $$;
select pg_temp.refused('suspended: post', format('insert into clips (creator_id, video_path, duration_seconds) values (%L, %L, 5)', :bob, 'x'), 'row-level security');
select pg_temp.refused('suspended: comment', format('insert into comments (clip_id, user_id, body) values (%L, %L, %L)', :clip, :bob, 'hi'), 'row-level security');
select pg_temp.refused('suspended: like', format('insert into likes values (%L, %L)', :bob, '5eed0000-0000-4000-8000-000000000001'), 'row-level security');
select pg_temp.refused('suspended: go live', format('insert into live_streams (host_id, title) values (%L, %L)', :bob, 'x'), 'row-level security');
select pg_temp.refused('suspended: host a duel', format('insert into duels (code, host_id) values (%L, %L)', 'NOPE22', :bob), 'row-level security');
select pg_temp.refused('suspended: join a duel', 'select public.join_duel(''SUSPND'')', 'suspended');
select pg_temp.refused('suspended: upload', format('insert into storage.objects (bucket_id, name) values (%L, %L)', 'clips', '22222222-2222-2222-2222-222222222222/a.mp4'), 'row-level security');
update profiles set bio = 'changed' where id = :bob;
select pg_temp.is_true('suspended: edit profile does nothing', bio <> 'changed') from profiles where id = :bob;
update live_streams set title = 'changed' where id = 'dddddddd-0000-0000-0000-000000000001';
select pg_temp.is_true('suspended: live check-in does nothing', title = 'before') from live_streams where id = 'dddddddd-0000-0000-0000-000000000001';
insert into saves values (:bob, 'aaaaaaaa-0000-0000-0000-000000000002');
insert into reports (clip_id, reporter_id, reason) values ('aaaaaaaa-0000-0000-0000-000000000002', :bob, 'spam');
select pg_temp.is_true('suspended: can still save and report', count(*) = 1) from reports where clip_id = 'aaaaaaaa-0000-0000-0000-000000000002';
reset role;
do $$ begin perform set_config('request.jwt.claim.sub', '', false); end $$;
update profiles set is_suspended = false where id = :bob;
set role authenticated;
do $$ begin perform set_config('request.jwt.claim.sub', '22222222-2222-2222-2222-222222222222', false); end $$;
insert into comments (clip_id, user_id, body) values (:clip, :bob, 'back');
select pg_temp.is_true('after the suspension ends: can comment', true);
reset role;
