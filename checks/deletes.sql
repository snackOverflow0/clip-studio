-- Who can delete clips and comments. Runs after views.sql, which adds the clips used here.
\set ON_ERROR_STOP on
create or replace function pg_temp.is_true(what text, ok boolean) returns void language plpgsql as $$
begin
  if ok is not true then raise exception 'FAILED: %', what; end if;
  raise notice 'ok: %', what;
end; $$;
-- Tries a delete as someone and returns how many rows went.
create or replace function pg_temp.delete_as(who uuid, tbl text, row_id uuid) returns int language plpgsql as $$
declare n int;
begin
  perform set_config('request.jwt.claim.sub', who::text, true);
  set local role authenticated;
  execute format('delete from public.%I where id = $1', tbl) using row_id;
  get diagnostics n = row_count;
  reset role;
  return n;
end; $$;
\set alice '''11111111-1111-1111-1111-111111111111'''
\set bob '''22222222-2222-2222-2222-222222222222'''
\set carol '''dddddddd-0000-0000-0000-0000000000d9'''
\set clip '''eeeeeeee-0000-0000-0000-0000000000d1'''
insert into auth.users (id, email, raw_user_meta_data) values (:carol, 'carol@example.com', '{"username": "carol_deletes"}');
update profiles set role = 'user', is_suspended = false where id in (:alice, :bob, :carol);

insert into clips (id, creator_id, video_path, caption, duration_seconds) values (:clip, :alice, 'x/d.mp4', 'to delete #gone', 5);
insert into comments (id, clip_id, user_id, body) values
  ('ffffffff-0000-0000-0000-0000000000d1', :clip, :bob, 'first'),
  ('ffffffff-0000-0000-0000-0000000000d2', :clip, :bob, 'second');
insert into comments (id, clip_id, user_id, parent_id, body) values
  ('ffffffff-0000-0000-0000-0000000000d3', :clip, :alice, 'ffffffff-0000-0000-0000-0000000000d1', 'an answer');
insert into likes (clip_id, user_id) values (:clip, :bob);

select pg_temp.is_true('a stranger can''t delete a comment', pg_temp.delete_as(:carol, 'comments', 'ffffffff-0000-0000-0000-0000000000d1') = 0);
select pg_temp.is_true('you can delete your own comment', pg_temp.delete_as(:bob, 'comments', 'ffffffff-0000-0000-0000-0000000000d1') = 1);
select pg_temp.is_true('its replies go too, and the count follows', comment_count = 1) from clips where id = :clip;
select pg_temp.is_true('a creator can delete comments on their clip', pg_temp.delete_as(:alice, 'comments', 'ffffffff-0000-0000-0000-0000000000d2') = 1);
select pg_temp.is_true('the count is back to zero', comment_count = 0) from clips where id = :clip;

select pg_temp.is_true('you can''t delete someone else''s clip', pg_temp.delete_as(:bob, 'clips', :clip) = 0);
select pg_temp.is_true('you can delete your own clip', pg_temp.delete_as(:alice, 'clips', :clip) = 1);
select pg_temp.is_true('its likes go with it', count(*) = 0) from likes where clip_id = :clip;
