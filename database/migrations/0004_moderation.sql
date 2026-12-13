-- 0004 — Moderation: reports, decisions (audit log) and appeals
-- Every report, decision and appeal is kept, so each clip has a full, traceable history.

create table if not exists public.reports (
  id          uuid primary key default gen_random_uuid(),
  clip_id     uuid not null references public.clips (id) on delete cascade,
  reporter_id uuid not null references public.profiles (id) on delete cascade,
  reason      text not null check (reason in (
                'spam', 'harassment', 'hate', 'violence', 'nudity', 'misinformation', 'copyright', 'other')),
  details     text not null default '' check (char_length(details) <= 500),
  status      text not null default 'open' check (status in ('open', 'actioned', 'dismissed')),
  created_at  timestamptz not null default now(),
  resolved_at timestamptz,
  unique (clip_id, reporter_id)            -- one report per person per clip
);
create index if not exists reports_queue_idx on public.reports (status, created_at);

-- Append-only log of moderator decisions.
create table if not exists public.moderation_actions (
  id           uuid primary key default gen_random_uuid(),
  clip_id      uuid not null references public.clips (id) on delete cascade,
  report_id    uuid references public.reports (id) on delete set null,
  appeal_id    uuid,                        -- set when the action decides an appeal
  moderator_id uuid not null references public.profiles (id),
  action       text not null check (action in ('remove', 'restore', 'dismiss')),
  note         text not null default '' check (char_length(note) <= 1000),
  created_at   timestamptz not null default now()
);
create index if not exists moderation_actions_clip_idx on public.moderation_actions (clip_id, created_at);

create table if not exists public.appeals (
  id            uuid primary key default gen_random_uuid(),
  clip_id       uuid not null references public.clips (id) on delete cascade,
  creator_id    uuid not null references public.profiles (id) on delete cascade,
  action_id     uuid not null references public.moderation_actions (id) on delete cascade,
  message       text not null check (char_length(message) between 10 and 1000),
  status        text not null default 'pending' check (status in ('pending', 'approved', 'denied')),
  decided_by    uuid references public.profiles (id),
  decision_note text not null default '',
  decided_at    timestamptz,
  created_at    timestamptz not null default now(),
  unique (action_id)                       -- one appeal per decision
);

alter table public.moderation_actions
  drop constraint if exists moderation_actions_appeal_fk,
  add constraint moderation_actions_appeal_fk foreign key (appeal_id) references public.appeals (id) on delete set null;

-- Moderators decide through this function so the clip, the report(s), the appeal and the
-- audit log always change together.
create or replace function public.moderate_clip(
  p_clip_id uuid,
  p_action text,
  p_note text default '',
  p_report_id uuid default null,
  p_appeal_id uuid default null
) returns uuid language plpgsql security definer set search_path = public as $$
declare
  action_id uuid;
begin
  if not public.is_moderator() then
    raise exception 'Only moderators can moderate clips';
  end if;
  if p_action not in ('remove', 'restore', 'dismiss') then
    raise exception 'Unknown action %', p_action;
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
  elsif p_action = 'dismiss' then
    update public.reports set status = 'dismissed', resolved_at = now()
      where (p_report_id is not null and id = p_report_id)
         or (p_report_id is null and clip_id = p_clip_id and status = 'open');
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

-- Row-level security
alter table public.reports enable row level security;
alter table public.moderation_actions enable row level security;
alter table public.appeals enable row level security;

drop policy if exists "Report as yourself" on public.reports;
create policy "Report as yourself" on public.reports for insert with check (reporter_id = auth.uid());
drop policy if exists "See your reports, moderators see all" on public.reports;
create policy "See your reports, moderators see all" on public.reports for select using (
  reporter_id = auth.uid() or public.is_moderator()
);

-- The log is written only by moderate_clip(); creators can read decisions about their own clips.
drop policy if exists "Read moderation history" on public.moderation_actions;
create policy "Read moderation history" on public.moderation_actions for select using (
  public.is_moderator()
  or exists (select 1 from public.clips c where c.id = clip_id and c.creator_id = auth.uid())
);

drop policy if exists "Creators appeal their own clips" on public.appeals;
create policy "Creators appeal their own clips" on public.appeals for insert with check (
  creator_id = auth.uid()
  and exists (select 1 from public.clips c where c.id = clip_id and c.creator_id = auth.uid())
);
drop policy if exists "Read appeals" on public.appeals;
create policy "Read appeals" on public.appeals for select using (
  creator_id = auth.uid() or public.is_moderator()
);
