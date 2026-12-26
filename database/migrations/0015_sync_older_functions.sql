-- 0015 — Bring three older functions on the live database up to date
--
-- Migrations 0001 and 0002 were improved after they had been run on the live database, so it kept
-- the first versions. These are the same functions as in those files; a new database already has them.
--
-- 1. Roles, suspensions and clip status: the old versions also refused the project owner in the
--    SQL Editor, so nobody could ever make the first admin. Requests with no signed-in user are
--    allowed here; row-level security still stops signed-out visitors from editing anything.
-- 2. New accounts: the old version dropped capital letters from usernames ("Alice" became "lice").

create or replace function public.guard_profile_privileges()
returns trigger language plpgsql security definer set search_path = public as $$
begin
  if (new.role is distinct from old.role or new.is_suspended is distinct from old.is_suspended)
     and auth.uid() is not null and not public.is_admin() then
    raise exception 'Only administrators can change roles or suspensions';
  end if;
  return new;
end;
$$;

create or replace function public.guard_clip_status()
returns trigger language plpgsql security definer set search_path = public as $$
begin
  if new.status is distinct from old.status and auth.uid() is not null and not public.is_moderator() then
    raise exception 'Only moderators can change a clip''s status';
  end if;
  return new;
end;
$$;

create or replace function public.handle_new_user()
returns trigger language plpgsql security definer set search_path = public as $$
declare
  base text;
  candidate text;
begin
  base := regexp_replace(
    lower(coalesce(new.raw_user_meta_data ->> 'username', split_part(new.email, '@', 1), 'user')),
    '[^a-z0-9_.]', '', 'g');
  if char_length(base) < 3 then base := base || 'user'; end if;
  base := left(base, 18);
  candidate := base;
  while exists (select 1 from public.profiles where username = candidate) loop
    candidate := base || substr(md5(random()::text), 1, 5);
  end loop;

  insert into public.profiles (id, username, display_name, avatar_url)
  values (
    new.id,
    candidate,
    coalesce(new.raw_user_meta_data ->> 'display_name', candidate),
    new.raw_user_meta_data ->> 'avatar_url'
  );
  return new;
end;
$$;
