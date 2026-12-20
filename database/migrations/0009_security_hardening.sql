-- 0009 — Security hardening (fixes from the Supabase security advisor)
--
-- 1. profile_stats ran with its owner's rights. Everything it counts (follows, published
--    clips) is public anyway, so it now runs with the caller's rights like any query.
-- 2. Trigger functions and the internal notify() helper were callable over the REST API
--    (/rest/v1/rpc/...). notify() in particular let anyone send a notification to anyone.
--    Triggers fire no matter who may EXECUTE them, so callers lose that right; nothing
--    in the app calls them directly.
-- 3. moderate_clip() checks is_moderator() itself; signed-out visitors can't reach it at all.
-- 4. touch_updated_at() gets a fixed search_path.
-- is_admin(), is_moderator() and current_role_name() stay callable: row-level policies
-- use them, and policies run with the caller's rights.

alter view public.profile_stats set (security_invoker = true);

alter function public.touch_updated_at() set search_path = public;

revoke execute on function
  public.bump_clip_counter(),
  public.guard_clip_status(),
  public.guard_profile_privileges(),
  public.handle_new_user(),
  public.notify(uuid, uuid, text, uuid, text),
  public.on_comment_notify(),
  public.on_follow_notify(),
  public.on_like_notify(),
  public.on_moderation_notify(),
  public.sync_clip_hashtags()
from public, anon, authenticated;

revoke execute on function public.moderate_clip(uuid, text, text, uuid, uuid) from public, anon;
grant execute on function public.moderate_clip(uuid, text, text, uuid, uuid) to authenticated;
