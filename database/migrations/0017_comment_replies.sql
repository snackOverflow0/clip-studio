-- 0017 — Replies to comments
--
-- comments.parent_id and the "reply" notification have been here since 0003 and 0005, but the
-- app never used them. Now that it does:
-- 1. A reply has to be on the same clip as the comment it answers. Without this, someone could
--    send a stranger notifications from a clip that person never saw.
-- 2. Replying to the clip's creator sends one notification, not two.

begin;

create or replace function public.check_reply()
returns trigger language plpgsql security definer set search_path = '' as $$
begin
  if new.parent_id is not null
     and not exists (select 1 from public.comments c where c.id = new.parent_id and c.clip_id = new.clip_id) then
    raise exception 'That comment is no longer here' using errcode = 'foreign_key_violation';
  end if;
  return new;
end;
$$;
drop trigger if exists comments_reply on public.comments;
create trigger comments_reply before insert or update of parent_id, clip_id on public.comments
  for each row execute function public.check_reply();

create or replace function public.on_comment_notify()
returns trigger language plpgsql security definer set search_path = public as $$
declare
  answered uuid := (select user_id from public.comments where id = new.parent_id);
  creator uuid := (select creator_id from public.clips where id = new.clip_id);
begin
  if answered is not null then
    perform public.notify(answered, new.user_id, 'reply', new.clip_id, left(new.body, 140));
  end if;
  if creator is distinct from answered then
    perform public.notify(creator, new.user_id, 'comment', new.clip_id, left(new.body, 140));
  end if;
  return null;
end;
$$;

revoke execute on function public.check_reply(), public.on_comment_notify() from public, anon, authenticated;

commit;
