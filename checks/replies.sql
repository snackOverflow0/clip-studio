-- Replies to comments (migration 0017). Runs after views.sql, which adds the clips used here.
\set ON_ERROR_STOP on
create or replace function pg_temp.is_true(what text, ok boolean) returns void language plpgsql as $$
begin
  if ok is not true then raise exception 'FAILED: %', what; end if;
  raise notice 'ok: %', what;
end; $$;
\set alice '''11111111-1111-1111-1111-111111111111'''
\set bob '''22222222-2222-2222-2222-222222222222'''
delete from notifications;

set role authenticated;
do $$ begin perform set_config('request.jwt.claim.sub', '22222222-2222-2222-2222-222222222222', false); end $$;
insert into comments (id, clip_id, user_id, body) values
  ('ffffffff-0000-0000-0000-000000000001', 'eeeeeeee-0000-0000-0000-000000000001', :bob, 'where is this?');
do $$ begin perform set_config('request.jwt.claim.sub', '11111111-1111-1111-1111-111111111111', false); end $$;
insert into comments (id, clip_id, user_id, parent_id, body) values
  ('ffffffff-0000-0000-0000-000000000002', 'eeeeeeee-0000-0000-0000-000000000001', :alice, 'ffffffff-0000-0000-0000-000000000001', 'La Union!');
do $$ begin perform set_config('request.jwt.claim.sub', '22222222-2222-2222-2222-222222222222', false); end $$;
insert into comments (clip_id, user_id, parent_id, body) values
  ('eeeeeeee-0000-0000-0000-000000000001', :bob, 'ffffffff-0000-0000-0000-000000000002', 'thanks');
do $$ begin
  insert into comments (clip_id, user_id, parent_id, body) values
    ('eeeeeeee-0000-0000-0000-000000000002', '22222222-2222-2222-2222-222222222222', 'ffffffff-0000-0000-0000-000000000002', 'spam');
  raise exception 'FAILED: replied from another clip';
exception when foreign_key_violation then raise notice 'ok: a reply must be on the same clip'; end $$;
reset role;
do $$ begin perform set_config('request.jwt.claim.sub', '', false); end $$;
select pg_temp.is_true('a reply notifies the person answered', count(*) = 1) from notifications where user_id = :bob and type = 'reply';
select pg_temp.is_true('the clip''s creator gets one notification per comment',
  count(*) = 2 and count(*) filter (where type = 'reply') = 1) from notifications where user_id = :alice;
select pg_temp.is_true('replies count as comments', comment_count = 3) from clips where id = 'eeeeeeee-0000-0000-0000-000000000001';
delete from comments where id = 'ffffffff-0000-0000-0000-000000000001';
select pg_temp.is_true('deleting a comment removes its replies from the count', comment_count = 0) from clips where id = 'eeeeeeee-0000-0000-0000-000000000001';
