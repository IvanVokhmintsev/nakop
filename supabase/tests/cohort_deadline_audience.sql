-- Run after migrations with psql -v ON_ERROR_STOP=1 on a local database.
begin;
insert into auth.users (id) values
  ('50000000-0000-4000-8000-000000000001'),
  ('50000000-0000-4000-8000-000000000002'),
  ('50000000-0000-4000-8000-000000000003');

insert into public.calendar_feed_tokens (user_id, token_hash)
select user_id, extensions.digest(token, 'sha256')
from (values
  ('50000000-0000-4000-8000-000000000001'::uuid, repeat('d', 64)),
  ('50000000-0000-4000-8000-000000000002'::uuid, repeat('e', 64)),
  ('50000000-0000-4000-8000-000000000003'::uuid, repeat('f', 64))
) as fixture(user_id, token);

set local role authenticated;
set local request.jwt.claim.sub = '50000000-0000-4000-8000-000000000001';
do $$
declare
  source_group uuid;
  original_cohort uuid;
  other_cohort uuid;
  source_course uuid := '50000000-0000-4000-8000-000000000010';
begin
  original_cohort := public.join_cohort(2024, null, 'Демо дедлайны потоков');
  other_cohort := public.join_cohort(2025, null, 'Демо дедлайны потоков');
  source_group := (public.create_group('Демо группа рассылки', 2024, null, 'Демо дедлайны потоков')->'group'->>'id')::uuid;
  insert into public.courses (id, group_id, title, term, passing_score, grading_supported)
  values (source_course, source_group, 'Демо предмет', 'Демо', 4, true);
  insert into public.deadlines (course_id, title, due_date, audience, audience_cohort_id, source_note)
  values (source_course, 'Демо общий срок потока', '2026-12-01', 'cohort', other_cohort, 'Подробности дедлайна');

  if not exists (
    select 1 from public.deadlines where course_id = source_course and audience_cohort_id = original_cohort
  ) or not exists (
    select 1 from public.list_cohort_deadlines() where course_id = source_course and can_open_course
  ) then
    raise exception 'Publishing did not pin the course cohort or lost the owner course link';
  end if;

  -- The cohort stays immutable when the group is transferred.
  perform public.update_group(source_group, 'Демо перенесённая группа', 2025, null, 'Демо дедлайны потоков');
end;
$$;

set local request.jwt.claim.sub = '50000000-0000-4000-8000-000000000002';
select public.join_cohort(2024, null, 'Демо дедлайны потоков');
select public.create_group('Демо соседняя группа', 2024, null, 'Демо дедлайны потоков');
do $$
declare
  source_course uuid := '50000000-0000-4000-8000-000000000010';
begin
  if exists (select 1 from public.courses where id = source_course)
    or not exists (
      select 1 from public.list_cohort_deadlines()
      where course_id = source_course and not can_open_course and source_note = 'Подробности дедлайна'
    ) then
    raise exception 'Cohort event was missing or exposed the course';
  end if;
  update public.deadlines set title = 'Изменение другого редактора' where course_id = source_course;
  if found then raise exception 'Another group can edit the cohort deadline'; end if;
  begin
    insert into public.deadlines (course_id, title, due_date, audience)
      values (source_course, 'Демо чужая публикация', '2026-12-01', 'cohort');
    raise exception 'Another group can publish from a hidden course';
  exception when insufficient_privilege then null;
  end;
end;
$$;

set local request.jwt.claim.sub = '50000000-0000-4000-8000-000000000003';
select public.join_cohort(2025, null, 'Демо дедлайны потоков');
do $$
begin
  if exists (select 1 from public.list_cohort_deadlines())
    or exists (select 1 from public.deadlines where course_id = '50000000-0000-4000-8000-000000000010') then
    raise exception 'Another cohort saw the deadline after group transfer';
  end if;
end;
$$;

set local role service_role;
do $$
begin
  if (select count(*) from public.calendar_feed_deadlines(repeat('d', 64))) <> 1
    or (select count(*) from public.calendar_feed_deadlines(repeat('e', 64))) <> 1
    or exists (select 1 from public.calendar_feed_deadlines(repeat('f', 64))) then
    raise exception 'Calendar subscription did not honor cohort enrollment';
  end if;
end;
$$;

rollback;
