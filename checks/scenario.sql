-- End-to-end scenario: sign-up, publishing, limits, engagement, moderation, appeal, analytics.
-- Run after supabase_stubs.sql and all migrations (see supabase/tests/README.md).
\set ON_ERROR_STOP 0
grant usage on schema public, auth, storage to authenticated, anon;
grant all on all tables in schema public to authenticated, anon;
grant all on all tables in schema storage to authenticated;
grant execute on all functions in schema public, auth, storage to authenticated, anon;
-- users
insert into auth.users (id, email, raw_user_meta_data) values
 ('11111111-1111-1111-1111-111111111111','alice@x.com','{"username":"Alice!"}'),
 ('22222222-2222-2222-2222-222222222222','bob@x.com','{}'),
 ('33333333-3333-3333-3333-333333333333','mod@x.com','{"username":"mod"}');
update public.profiles set role='moderator' where id='33333333-3333-3333-3333-333333333333';
select username, role from public.profiles order by username;
-- alice publishes a clip
set role authenticated; select set_config('request.jwt.claim.sub','11111111-1111-1111-1111-111111111111',false);
insert into public.clips (id, creator_id, video_path, caption, duration_seconds) values
 ('aaaaaaaa-0000-0000-0000-000000000001','11111111-1111-1111-1111-111111111111','1111/a.mp4','Sunset run #LaUnion #surf #surf',22);
\echo '-- expect error: 31s clip'
insert into public.clips (creator_id, video_path, duration_seconds) values ('11111111-1111-1111-1111-111111111111','x',31);
\echo '-- expect error: alice makes herself admin'
update public.profiles set role='admin' where id='11111111-1111-1111-1111-111111111111';
\echo '-- expect error: alice removes own clip status'
update public.clips set status='removed' where id='aaaaaaaa-0000-0000-0000-000000000001';
-- bob engages
select set_config('request.jwt.claim.sub','22222222-2222-2222-2222-222222222222',false);
insert into public.likes values ('22222222-2222-2222-2222-222222222222','aaaaaaaa-0000-0000-0000-000000000001');
insert into public.saves values ('22222222-2222-2222-2222-222222222222','aaaaaaaa-0000-0000-0000-000000000001');
insert into public.comments (clip_id,user_id,body) values ('aaaaaaaa-0000-0000-0000-000000000001','22222222-2222-2222-2222-222222222222','Nice!');
insert into public.follows values ('22222222-2222-2222-2222-222222222222','11111111-1111-1111-1111-111111111111');
insert into public.views (clip_id, viewer_id, watched_seconds, completed) values ('aaaaaaaa-0000-0000-0000-000000000001','22222222-2222-2222-2222-222222222222',22,true);
insert into public.shares (clip_id,user_id) values ('aaaaaaaa-0000-0000-0000-000000000001','22222222-2222-2222-2222-222222222222');
insert into public.reports (clip_id, reporter_id, reason) values ('aaaaaaaa-0000-0000-0000-000000000001','22222222-2222-2222-2222-222222222222','spam');
\echo '-- expect error: bob likes as alice'
insert into public.likes values ('11111111-1111-1111-1111-111111111111','aaaaaaaa-0000-0000-0000-000000000001');
\echo '-- expect error: bob calls moderate_clip'
select public.moderate_clip('aaaaaaaa-0000-0000-0000-000000000001','remove','x');
-- moderator removes
select set_config('request.jwt.claim.sub','33333333-3333-3333-3333-333333333333',false);
select count(*) as open_reports_seen_by_mod from public.reports;
select public.moderate_clip('aaaaaaaa-0000-0000-0000-000000000001','remove','Spam content') is not null as removed;
-- bob can no longer see it
select set_config('request.jwt.claim.sub','22222222-2222-2222-2222-222222222222',false);
select count(*) as bob_sees_removed_clip from public.clips;
-- alice appeals
select set_config('request.jwt.claim.sub','11111111-1111-1111-1111-111111111111',false);
select count(*) as alice_sees_own_removed from public.clips;
insert into public.appeals (clip_id, creator_id, action_id, message)
 select clip_id, '11111111-1111-1111-1111-111111111111', id, 'This is my own surf video, not spam.' from public.moderation_actions limit 1;
select type, body from public.notifications order by created_at;
select * from public.creator_clip_stats();
select views, completions from public.creator_daily_views(3) where day = current_date;
-- moderator approves appeal -> restore
select set_config('request.jwt.claim.sub','33333333-3333-3333-3333-333333333333',false);
select public.moderate_clip(a.clip_id,'restore','Appeal approved',null,a.id) is not null as restored from public.appeals a;
reset role;
select status, like_count, comment_count, view_count, share_count, save_count from public.clips;
select tag from public.hashtags order by tag;
select a.status as appeal, r.status as report from public.appeals a, public.reports r;
select action, note from public.moderation_actions order by created_at;
select user_id = '11111111-1111-1111-1111-111111111111' as to_alice, type from public.notifications order by created_at;
select * from public.trending_hashtags();

-- Laser Tag duel: alice hosts, bob joins by code, both report, the higher reports stand.
set role authenticated;
select set_config('request.jwt.claim.sub','11111111-1111-1111-1111-111111111111',false);
insert into public.duels (code, host_id) values ('ZAPZAP', '11111111-1111-1111-1111-111111111111');
select set_config('request.jwt.claim.sub','22222222-2222-2222-2222-222222222222',false);
select public.join_duel(' zapzap ') is not null as bob_joined;
select status from public.duels where code = 'ZAPZAP';
select (public.finish_duel(id, 7, 4)).status as bob_finished from public.duels where code = 'ZAPZAP';
select set_config('request.jwt.claim.sub','11111111-1111-1111-1111-111111111111',false);
select (public.finish_duel(id, 5, 6)).host_hits as alice_hits from public.duels where code = 'ZAPZAP';
select set_config('request.jwt.claim.sub','33333333-3333-3333-3333-333333333333',false);
do $$ begin perform public.finish_duel((select id from public.duels where code = 'ZAPZAP'), 99, 0);
  raise exception 'a stranger finished the duel';
exception when others then if sqlerrm <> 'Not your duel' then raise; end if; end $$;
reset role;
select host_hits, guest_hits, winner_id = '22222222-2222-2222-2222-222222222222' as bob_won from public.duels where code = 'ZAPZAP';

-- Comment likes: bob likes alice's comment, count goes 0 -> 1 -> 0.
set role authenticated;
select set_config('request.jwt.claim.sub','22222222-2222-2222-2222-222222222222',false);
insert into public.comment_likes (user_id, comment_id) select '22222222-2222-2222-2222-222222222222', id from public.comments limit 1;
reset role;
select like_count as after_like from public.comments where id = (select comment_id from public.comment_likes limit 1);
delete from public.comment_likes;
select max(like_count) as after_unlike from public.comments;
