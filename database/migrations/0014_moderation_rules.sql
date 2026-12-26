-- 0014 — Moderation rules the database enforces
--
-- 1. Reports and appeals always start open: nobody can file one that is already decided.
-- 2. One appeal per removal, and the answer is final. Only the current removal of a clip that is
--    still removed can be appealed. A clip restored and later removed again gets a new appeal.
-- 3. moderate_clip() refuses decisions that no longer make sense, so two moderators working at
--    the same time can't decide the same thing twice.

drop policy if exists "Report as yourself" on public.reports;
create policy "Report as yourself" on public.reports for insert with check (
  reporter_id = auth.uid() and status = 'open' and resolved_at is null and created_at = now()
);

-- The removal or restore that decides a clip's current status.
create or replace function public.current_decision(p_clip_id uuid)
returns public.moderation_actions language sql stable set search_path = public as $$
  select * from public.moderation_actions
  where clip_id = p_clip_id and action in ('remove', 'restore')
  order by created_at desc limit 1;
$$;
revoke execute on function public.current_decision(uuid) from public, anon;
grant execute on function public.current_decision(uuid) to authenticated;

drop policy if exists "Creators appeal their own clips" on public.appeals;
create policy "Creators appeal their own clips" on public.appeals for insert to authenticated with check (
  creator_id = auth.uid()
  and status = 'pending' and decided_by is null and decided_at is null and decision_note = '' and created_at = now()
  and exists (select 1 from public.clips c where c.id = clip_id and c.creator_id = auth.uid() and c.status = 'removed')
  and exists (select 1 from public.current_decision(clip_id) d
              where d.id = action_id and d.action = 'remove' and d.appeal_id is null)
);

create or replace function public.moderate_clip(
  p_clip_id uuid,
  p_action text,
  p_note text default '',
  p_report_id uuid default null,
  p_appeal_id uuid default null
) returns uuid language plpgsql security definer set search_path = public as $$
declare
  action_id uuid;
  clip_status text;
begin
  if not public.is_moderator() or public.is_suspended() then
    raise exception 'Only moderators can moderate clips';
  end if;
  if p_action not in ('remove', 'restore', 'dismiss') then
    raise exception 'Unknown action %', p_action;
  end if;

  -- Locks the clip, so a second decision waits for the first and then sees its result.
  select status into clip_status from public.clips where id = p_clip_id for update;
  if not found then raise exception 'That clip no longer exists'; end if;

  if p_appeal_id is not null then
    if p_action = 'dismiss' then raise exception 'Approve or deny the appeal'; end if;
    if not exists (select 1 from public.appeals where id = p_appeal_id and clip_id = p_clip_id and status = 'pending') then
      raise exception 'That appeal was already decided';
    end if;
  elsif p_action = 'remove' and clip_status = 'removed' then
    raise exception 'That clip is already removed';
  elsif p_action = 'restore' and clip_status = 'published' then
    raise exception 'That clip is already live';
  elsif p_action = 'dismiss' and not exists (select 1 from public.reports where clip_id = p_clip_id and status = 'open') then
    raise exception 'Those reports were already decided';
  end if;

  insert into public.moderation_actions (clip_id, report_id, appeal_id, moderator_id, action, note)
  values (p_clip_id, p_report_id, p_appeal_id, auth.uid(), p_action, coalesce(p_note, ''))
  returning id into action_id;

  if p_action = 'remove' then
    update public.clips set status = 'removed' where id = p_clip_id;
    update public.reports set status = 'actioned', resolved_at = now()
      where clip_id = p_clip_id and status = 'open';
  elsif p_action = 'restore' then
    update public.clips set status = 'published' where id = p_clip_id;
    -- Restored without an appeal decision: a waiting appeal got what it asked for.
    if p_appeal_id is null then
      update public.appeals
        set status = 'approved', decided_by = auth.uid(), decided_at = now(), decision_note = coalesce(p_note, '')
        where clip_id = p_clip_id and status = 'pending';
    end if;
  elsif p_action = 'dismiss' then
    update public.reports set status = 'dismissed', resolved_at = now()
      where clip_id = p_clip_id and status = 'open' and (p_report_id is null or id = p_report_id);
  end if;

  if p_appeal_id is not null then
    update public.appeals
      set status = case when p_action = 'restore' then 'approved' else 'denied' end,
          decided_by = auth.uid(), decided_at = now(), decision_note = coalesce(p_note, '')
      where id = p_appeal_id;
  end if;

  return action_id;
end;
$$;
revoke execute on function public.moderate_clip(uuid, text, text, uuid, uuid) from public, anon;
grant execute on function public.moderate_clip(uuid, text, text, uuid, uuid) to authenticated;
