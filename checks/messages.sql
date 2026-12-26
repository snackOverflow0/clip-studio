-- Direct messages (migration 0018). Runs after replies.sql.
\set ON_ERROR_STOP on
create or replace function pg_temp.is_true(what text, ok boolean) returns void language plpgsql as $$
begin
  if ok is not true then raise exception 'FAILED: %', what; end if;
  raise notice 'ok: %', what;
end; $$;
create or replace function pg_temp.refused(what text, sql text, expected text) returns void language plpgsql as $$
begin
  begin execute sql;
  exception when others then
    if sqlerrm not like '%' || expected || '%' then raise exception 'FAILED: %: wrong error: %', what, sqlerrm; end if;
    raise notice 'ok: %', what; return;
  end;
  raise exception 'FAILED: % was allowed', what;
end; $$;
create or replace function pg_temp.me(who int) returns void language plpgsql as $$
begin perform set_config('request.jwt.claim.sub', case when who = 0 then '' else (repeat(who::text, 8) || '-' || repeat(who::text, 4) || '-' || repeat(who::text, 4) || '-' || repeat(who::text, 4) || '-' || repeat(who::text, 12)) end, false); end; $$;
create or replace function pg_temp.say(sender int, recipient int, body text) returns text language sql as $$
  select format('insert into messages (sender_id, recipient_id, body) values (%L, %L, %L)',
    translate('nnnnnnnn-nnnn-nnnn-nnnn-nnnnnnnnnnnn', 'n', sender::text), translate('nnnnnnnn-nnnn-nnnn-nnnn-nnnnnnnnnnnn', 'n', recipient::text), body); $$;
insert into auth.users (id, email, raw_user_meta_data)
  select translate('nnnnnnnn-nnnn-nnnn-nnnn-nnnnnnnnnnnn', 'n', n::text)::uuid, 'dm' || n || '@x.com', jsonb_build_object('username', 'dm' || n)
    from generate_series(6, 8) n on conflict do nothing;
insert into auth.users (id, email, raw_user_meta_data)
  select ('99999999-0000-0000-0000-' || lpad(n::text, 12, '0'))::uuid, 'many' || n || '@x.com', jsonb_build_object('username', 'many' || n)
    from generate_series(1, 25) n;

set role authenticated;
select pg_temp.me(6);
select pg_temp.refused('write as someone else', pg_temp.say(7, 6, 'x'), 'as yourself');
select pg_temp.refused('write to yourself', pg_temp.say(6, 6, 'x'), 'messages_check');
select pg_temp.refused('empty message', pg_temp.say(6, 7, E' \n '), 'body_check');
select pg_temp.refused('mark your own message read', 'insert into messages (sender_id, recipient_id, body, read_at) values (''66666666-6666-6666-6666-666666666666'', ''77777777-7777-7777-7777-777777777777'', ''x'', now())', 'row-level security');
do $$ begin for i in 1..3 loop execute pg_temp.say(6, 7, 'hello ' || i); end loop; end $$;
select pg_temp.refused('a fourth message before a reply', pg_temp.say(6, 7, 'hello?'), 'once they reply');
-- guards.sql grants every table right, so this also shows that the policies alone are enough.
update messages set body = 'changed';
select pg_temp.is_true('messages can''t be changed', count(*) = 0) from messages where body = 'changed';
select pg_temp.me(8);
select pg_temp.is_true('others can''t read it', count(*) = 0) from messages;
select pg_temp.is_true('others have no conversations', count(*) = 0) from my_conversations();
select mark_messages_read('66666666-6666-6666-6666-666666666666');
select pg_temp.me(7);
select pg_temp.is_true('unread count and latest message', unread = 3 and not from_me) from my_conversations();
select mark_messages_read('66666666-6666-6666-6666-666666666666');
select pg_temp.is_true('marked as read', unread = 0) from my_conversations();
delete from messages;
select pg_temp.is_true('the receiver can''t delete it', count(*) = 3) from messages;
do $$ begin execute pg_temp.say(7, 6, 'hi!'); end $$;
select pg_temp.me(6);
do $$ begin for i in 4..20 loop execute pg_temp.say(6, 7, 'hello ' || i); end loop; end $$;
select pg_temp.refused('21st message in a minute', pg_temp.say(6, 7, 'again'), 'too fast');
reset role;
select pg_temp.is_true('after a reply, more than 3 are fine', count(*) = 20) from messages where sender_id = '66666666-6666-6666-6666-666666666666';
update messages set created_at = now() - interval '2 minutes';

set role authenticated;
select pg_temp.me(7);
insert into blocks (blocker_id, blocked_id) values ('77777777-7777-7777-7777-777777777777', '66666666-6666-6666-6666-666666666666');
select pg_temp.refused('write to someone you blocked', pg_temp.say(7, 6, 'x'), 'can''t send');
select pg_temp.is_true('a blocked person''s conversation is hidden', count(*) = 0) from my_conversations();
select pg_temp.me(6);
select pg_temp.refused('write after being blocked', pg_temp.say(6, 7, 'x'), 'can''t send');
select pg_temp.is_true('can''t see being blocked', count(*) = 0) from blocks;
delete from blocks;
select pg_temp.refused('block for someone else', 'insert into blocks values (''77777777-7777-7777-7777-777777777777'', ''88888888-8888-8888-8888-888888888888'')', 'row-level security');
select pg_temp.refused('still blocked', pg_temp.say(6, 7, 'x'), 'can''t send');

select pg_temp.me(8);
insert into messages (sender_id, recipient_id, body)
  select '88888888-8888-8888-8888-888888888888', ('99999999-0000-0000-0000-' || lpad(n::text, 12, '0'))::uuid, 'buy this' from generate_series(1, 19) n;
reset role; update messages set created_at = now() - interval '2 hours' where sender_id = '88888888-8888-8888-8888-888888888888'; set role authenticated;
insert into messages (sender_id, recipient_id, body) values ('88888888-8888-8888-8888-888888888888', '99999999-0000-0000-0000-000000000020', 'buy this');
select pg_temp.refused('a 21st new person in a day', 'insert into messages (sender_id, recipient_id, body) values (''88888888-8888-8888-8888-888888888888'', ''99999999-0000-0000-0000-000000000021'', ''buy this'')', 'many new people');
reset role;
select pg_temp.me(0);
insert into follows (follower_id, following_id) values ('99999999-0000-0000-0000-000000000021', '88888888-8888-8888-8888-888888888888');
set role authenticated;
select pg_temp.me(8);
do $$ begin for i in 1..5 loop insert into messages (sender_id, recipient_id, body) values ('88888888-8888-8888-8888-888888888888', '99999999-0000-0000-0000-000000000021', 'hi'); end loop; end $$;
select pg_temp.is_true('followers can be written to freely', true);
reset role;
select pg_temp.me(0);
update profiles set is_suspended = true where id = '77777777-7777-7777-7777-777777777777';
set role authenticated;
select pg_temp.me(7);
select pg_temp.refused('suspended: write', pg_temp.say(7, 8, 'x'), 'row-level security');
reset role;
select pg_temp.me(0);
set role anon;
select pg_temp.is_true('signed out: nothing to read', count(*) = 0) from messages;
select pg_temp.is_true('signed out: no conversations', count(*) = 0) from my_conversations();
reset role;
