-- Reports, removals and appeals (migration 0014). Run after guards.sql. Any line that isn't "ok"
-- stops the check with an error.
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

create function pg_temp.sign_in(who text) returns void language sql as $$ select set_config('request.jwt.claim.sub', who, false) $$;

\set alice '\'11111111-1111-1111-1111-111111111111\''
\set bob '\'22222222-2222-2222-2222-222222222222\''
\set mod '\'33333333-3333-3333-3333-333333333333\''
\set clip '\'aaaaaaaa-0000-0000-0000-000000000003\''

set role authenticated;
select pg_temp.sign_in(:alice);
insert into clips (id, creator_id, video_path, duration_seconds) values (:clip, :alice, 'a/c.mp4', 5);

select pg_temp.sign_in(:bob);
select pg_temp.refused('file a report that is already closed', format('insert into reports (clip_id, reporter_id, reason, status) values (%L, %L, %L, %L)', :clip, :bob, 'spam', 'dismissed'), 'row-level security');
insert into reports (clip_id, reporter_id, reason) values (:clip, :bob, 'spam');
select pg_temp.refused('users decide on clips', format('select moderate_clip(%L, %L)', :clip, 'remove'), 'Only moderators');

select pg_temp.sign_in(:mod);
select pg_temp.is_true('moderators see the report', count(*) = 1) from reports where clip_id = :clip and status = 'open';
select pg_temp.refused('restore a live clip', format('select moderate_clip(%L, %L)', :clip, 'restore'), 'already live');
select pg_temp.is_true('dismissing closes the report', moderate_clip(:clip, 'dismiss', 'Fine') is not null);
select pg_temp.is_true('dismissed clip stays live', c.status = 'published' and r.status = 'dismissed') from clips c join reports r on r.clip_id = c.id where c.id = :clip;
select pg_temp.refused('dismiss twice', format('select moderate_clip(%L, %L)', :clip, 'dismiss'), 'already decided');
select moderate_clip(:clip, 'remove', 'Spam') as removal \gset
select pg_temp.refused('remove twice', format('select moderate_clip(%L, %L)', :clip, 'remove'), 'already removed');

select pg_temp.sign_in(:bob);
select pg_temp.is_true('others can''t see removed clips or decisions', (select count(*) from clips where id = :clip) = 0 and (select count(*) from moderation_actions where clip_id = :clip) = 0);
select pg_temp.refused('appeal for someone else', format('insert into appeals (clip_id, creator_id, action_id, message) values (%L, %L, %L, %L)', :clip, :bob, :'removal', 'Please restore it.'), 'row-level security');

select pg_temp.sign_in(:alice);
select pg_temp.refused('approve your own appeal', format('insert into appeals (clip_id, creator_id, action_id, message, status) values (%L, %L, %L, %L, %L)', :clip, :alice, :'removal', 'Please restore it.', 'approved'), 'row-level security');
insert into appeals (clip_id, creator_id, action_id, message) values (:clip, :alice, :'removal', 'Please restore it.') returning id as appeal \gset
select pg_temp.refused('appeal the same removal twice', format('insert into appeals (clip_id, creator_id, action_id, message) values (%L, %L, %L, %L)', :clip, :alice, :'removal', 'Please, again.'), 'duplicate');

select pg_temp.sign_in(:mod);
select pg_temp.refused('decide an appeal on another clip', format('select moderate_clip(%L, %L, %L, null, %L)', 'aaaaaaaa-0000-0000-0000-000000000002', 'restore', '', :'appeal'), 'already decided');
select moderate_clip(:clip, 'remove', 'Still spam', null, :'appeal') as denial \gset
select pg_temp.is_true('denied appeal keeps the clip removed', c.status = 'removed' and a.status = 'denied' and a.decision_note = 'Still spam') from clips c join appeals a on a.clip_id = c.id where c.id = :clip;
select pg_temp.refused('decide an appeal twice', format('select moderate_clip(%L, %L, %L, null, %L)', :clip, 'restore', '', :'appeal'), 'already decided');

select pg_temp.sign_in(:alice);
select pg_temp.refused('appeal a denied appeal', format('insert into appeals (clip_id, creator_id, action_id, message) values (%L, %L, %L, %L)', :clip, :alice, :'denial', 'Please, once more.'), 'row-level security');
select pg_temp.is_true('creator is told about both decisions', count(*) = 2) from notifications where clip_id = :clip and type in ('clip_removed', 'appeal_decided');

select pg_temp.sign_in(:mod);
select moderate_clip(:clip, 'restore', 'Second look') as restored \gset
select moderate_clip(:clip, 'remove', 'New problem') as again \gset
select pg_temp.sign_in(:alice);
select pg_temp.refused('appeal an old removal', format('insert into appeals (clip_id, creator_id, action_id, message) values (%L, %L, %L, %L)', :clip, :alice, :'removal', 'Please restore it.'), 'row-level security');
insert into appeals (clip_id, creator_id, action_id, message) values (:clip, :alice, :'again', 'This one is new.');
select pg_temp.is_true('a new removal can be appealed', true);
select pg_temp.sign_in(:mod);
select moderate_clip(:clip, 'restore', 'Our mistake') as done \gset
select pg_temp.is_true('restoring a clip approves its waiting appeal', status = 'approved') from appeals where action_id = :'again';

reset role;
select pg_temp.sign_in('');
update profiles set is_suspended = true where id = :mod;
set role authenticated;
select pg_temp.sign_in(:mod);
select pg_temp.refused('suspended moderators decide on clips', format('select moderate_clip(%L, %L)', :clip, 'remove'), 'Only moderators');
reset role;
select pg_temp.sign_in('');
update profiles set is_suspended = false where id = :mod;
