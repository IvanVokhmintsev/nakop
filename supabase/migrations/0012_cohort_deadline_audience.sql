alter table public.deadlines
  add column audience_cohort_id uuid references public.program_cohorts (id) on delete restrict,
  add constraint deadlines_cohort_audience_check check (
    (audience = 'cohort') = (audience_cohort_id is not null)
  );
create index deadlines_cohort_audience_idx on public.deadlines (audience_cohort_id)
  where audience = 'cohort';

-- Bind a published deadline to the authoring group's cohort at creation time.
-- Moving the course's group later must not publish it to another audience.
create function private.pin_deadline_cohort()
returns trigger language plpgsql security definer set search_path = ''
as $$
begin
  if new.audience = 'cohort' then
    select g.cohort_id into new.audience_cohort_id
    from public.courses c
    join public.study_groups g on g.id = c.group_id
    where c.id = new.course_id and private.is_group_member(g.id, true)
    for share of g;
    if not found then
      raise exception using errcode = '42501', message = 'Публиковать срок для потока может только редактор группы';
    end if;
  end if;
  return new;
end;
$$;
revoke all on function private.pin_deadline_cohort() from public, anon, authenticated;
create trigger deadlines_pin_cohort
  before insert on public.deadlines for each row execute function private.pin_deadline_cohort();

alter policy deadlines_select on public.deadlines
  using (
    (audience in ('group', 'user') and (
      audience = 'group' or audience_user_id = (select auth.uid())
    ) and exists (select 1 from public.courses c where c.id = course_id))
    or (audience = 'cohort' and exists (
      select 1 from public.cohort_members m
      where m.cohort_id = audience_cohort_id and m.user_id = (select auth.uid())
    ))
  );

create function private.may_write_deadline(
  p_course_id uuid, p_audience text, p_user_id uuid, p_cohort_id uuid
)
returns boolean language sql stable set search_path = ''
as $$
  select exists (
    select 1 from public.courses c
    where c.id = p_course_id and (
      (p_audience = 'user' and p_user_id = (select auth.uid()))
      or (
        private.is_group_member(c.group_id, true)
        and (
          p_audience = 'group'
          or (p_audience = 'cohort' and exists (
            select 1 from public.cohort_members m
            where m.cohort_id = p_cohort_id and m.user_id = (select auth.uid())
          ))
        )
      )
    )
  );
$$;
revoke all on function private.may_write_deadline(uuid, text, uuid, uuid) from public, anon;
grant execute on function private.may_write_deadline(uuid, text, uuid, uuid) to authenticated;

alter policy deadlines_insert on public.deadlines
  with check (private.may_write_deadline(course_id, audience, audience_user_id, audience_cohort_id));
alter policy deadlines_update on public.deadlines
  using (private.may_write_deadline(course_id, audience, audience_user_id, audience_cohort_id))
  with check (private.may_write_deadline(course_id, audience, audience_user_id, audience_cohort_id));
alter policy deadlines_delete on public.deadlines
  using (private.may_write_deadline(course_id, audience, audience_user_id, audience_cohort_id));

-- Course rows stay protected by course RLS. Return only the context needed
-- for an authorized cohort calendar event, with a separate course-link flag.
create function private.cohort_deadline_events(p_user_id uuid)
returns table (
  deadline_id uuid, title text, due_date date, source_note text, source_url text,
  course_id uuid, course_title text, group_id uuid, group_name text, can_open_course boolean
)
language sql stable set search_path = ''
as $$
  select d.id, d.title, d.due_date, d.source_note, d.source_url, c.id, c.title, g.id, g.name,
    exists (select 1 from public.group_members gm where gm.group_id = g.id and gm.user_id = p_user_id)
  from public.cohort_members m
  join public.deadlines d on d.audience_cohort_id = m.cohort_id and d.audience = 'cohort'
  join public.courses c on c.id = d.course_id
  join public.study_groups g on g.id = c.group_id
  where m.user_id = p_user_id;
$$;
revoke all on function private.cohort_deadline_events(uuid) from public, anon, authenticated;

create function public.list_cohort_deadlines()
returns table (
  deadline_id uuid, title text, due_date date, source_note text, source_url text,
  course_id uuid, course_title text, group_id uuid, group_name text, can_open_course boolean
)
language sql stable security definer set search_path = ''
as $$
  select * from private.cohort_deadline_events(auth.uid());
$$;
revoke all on function public.list_cohort_deadlines() from public, anon;
grant execute on function public.list_cohort_deadlines() to authenticated;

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
    union all
    select d.deadline_id, d.title, d.due_date, d.course_id, d.course_title, d.group_id, d.group_name
    from private.cohort_deadline_events(feed_user) d
  )
  select e.id, e.title, e.due_date, e.course_id, e.course_title, e.group_id, e.group_name
  from events e
  order by e.due_date, e.title, e.id;
end;
$$;
