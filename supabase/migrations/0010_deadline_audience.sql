-- Existing deadlines remain group deadlines. Cohort access stays closed until
-- the cohort-membership contract is available.
alter table public.deadlines
  add column audience text not null default 'group',
  add column audience_user_id uuid references auth.users (id) on delete cascade,
  add constraint deadlines_audience_check check (
    (audience = 'user' and audience_user_id is not null)
    or (audience in ('group', 'cohort') and audience_user_id is null)
  );

create index deadlines_audience_user_idx on public.deadlines (audience_user_id)
  where audience_user_id is not null;

-- UPDATE grants still cover content only, so a personal deadline cannot be
-- republished by changing its audience or moved to another user.
alter policy deadlines_select on public.deadlines
  using (
    exists (select 1 from public.courses c where c.id = course_id)
    and (audience = 'group' or (audience = 'user' and audience_user_id = (select auth.uid())))
  );

alter policy deadlines_insert on public.deadlines
  with check (
    exists (
      select 1 from public.courses c
      where c.id = course_id and (
        (audience = 'group' and private.is_group_member(c.group_id, true))
        or (audience = 'user' and audience_user_id = (select auth.uid()))
      )
    )
  );

alter policy deadlines_update on public.deadlines
  using (
    exists (
      select 1 from public.courses c
      where c.id = course_id and (
        (audience = 'group' and private.is_group_member(c.group_id, true))
        or (audience = 'user' and audience_user_id = (select auth.uid()))
      )
    )
  )
  with check (
    exists (
      select 1 from public.courses c
      where c.id = course_id and (
        (audience = 'group' and private.is_group_member(c.group_id, true))
        or (audience = 'user' and audience_user_id = (select auth.uid()))
      )
    )
  );

alter policy deadlines_delete on public.deadlines
  using (
    exists (
      select 1 from public.courses c
      where c.id = course_id and (
        (audience = 'group' and private.is_group_member(c.group_id, true))
        or (audience = 'user' and audience_user_id = (select auth.uid()))
      )
    )
  );

alter policy assessment_deadlines_select on public.assessment_deadlines
  using (
    exists (select 1 from public.assessments a where a.id = assessment_id)
    and exists (
      select 1 from public.deadlines d where d.id = deadline_id and d.audience = 'group'
    )
  );

alter policy assessment_deadlines_insert on public.assessment_deadlines
  with check (
    exists (
      select 1
      from public.assessments a
      join public.courses c on c.id = a.course_id
      join public.deadlines d on d.course_id = a.course_id
      where a.id = assessment_id and d.id = deadline_id and d.audience = 'group'
        and private.is_group_member(c.group_id, true)
    )
  );

-- Save the link in one transaction. Replacing a primary link must keep the
-- previous link if the new write fails. Parents are locked per assessment.
create function public.set_assessment_deadline_link(p_assessment uuid, p_deadline uuid, p_role text)
returns public.assessment_deadlines
language plpgsql
security definer
set search_path = ''
as $$
declare
  target_course uuid;
  saved public.assessment_deadlines;
begin
  select a.course_id into target_course
    from public.assessments a
    join public.courses c on c.id = a.course_id
    where a.id = p_assessment and private.is_group_member(c.group_id, true)
    for update of a;

  if target_course is null or not exists (
    select 1 from public.deadlines d
    where d.id = p_deadline and d.course_id = target_course and d.audience = 'group'
  ) then
    raise exception using errcode = '42501', message = 'Работа или общий дедлайн недоступны';
  end if;

  if p_role = 'primary' then
    delete from public.assessment_deadlines
    where assessment_id = p_assessment and deadline_id <> p_deadline and role = 'primary';
  end if;

  insert into public.assessment_deadlines (assessment_id, deadline_id, role)
  values (p_assessment, p_deadline, p_role)
  on conflict (assessment_id, deadline_id) do update set role = excluded.role
  returning * into saved;
  return saved;
end;
$$;
revoke all on function public.set_assessment_deadline_link(uuid, uuid, text) from public, anon;
grant execute on function public.set_assessment_deadline_link(uuid, uuid, text) to authenticated;

-- The feed bypasses RLS, so its scope comes from the verified token owner.
create or replace function public.calendar_feed_deadlines(p_token text)
returns table (
  assessment_id uuid,
  title text,
  due_date date,
  course_id uuid,
  course_title text,
  group_id uuid,
  group_name text
)
language plpgsql
security definer
set search_path = ''
as $$
declare
  feed_user uuid;
  normalized text := lower(btrim(coalesce(p_token, '')));
begin
  if normalized !~ '^[0-9a-f]{64}$' then
    raise exception using errcode = '42501', message = 'Недействительная ссылка календаря';
  end if;

  select t.user_id into feed_user from public.calendar_feed_tokens t
    where t.token_hash = extensions.digest(normalized, 'sha256');

  if feed_user is null then
    raise exception using errcode = '42501', message = 'Недействительная ссылка календаря';
  end if;

  return query
  with offerings as (
    select c.id, c.title, g.id as group_id, g.name as group_name
    from public.group_members gm
    join public.study_groups g on g.id = gm.group_id
    join public.courses c on c.group_id = g.id
    where gm.user_id = feed_user
  ), events as (
    select a.id, a.title, linked.due_date, o.id as course_id, o.title as course_title, o.group_id, o.group_name
    from offerings o
    join public.assessments a on a.course_id = o.id and a.parent_id is null
    join lateral (
      select d.due_date from public.assessment_deadlines ad
      join public.deadlines d on d.id = ad.deadline_id
      where ad.assessment_id = a.id and d.audience = 'group'
      order by (ad.role = 'primary') desc, d.due_date, d.id
      limit 1
    ) linked on true
    union all
    select d.id, d.title, d.due_date, o.id, o.title, o.group_id, o.group_name
    from offerings o
    join public.deadlines d on d.course_id = o.id
    where d.audience = 'user' and d.audience_user_id = feed_user
  )
  select e.id, e.title, e.due_date, e.course_id, e.course_title, e.group_id, e.group_name
  from events e
  order by e.due_date, e.title, e.id;
end;
$$;
