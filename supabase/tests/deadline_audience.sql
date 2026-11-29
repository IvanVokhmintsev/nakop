-- Run on a local database after migrations with psql -v ON_ERROR_STOP=1.
begin;

insert into auth.users (id) values
  ('10000000-0000-4000-8000-000000000001'),
  ('10000000-0000-4000-8000-000000000002'),
  ('10000000-0000-4000-8000-000000000003');
insert into public.study_groups (id, name, cohort_id, owner_id) values (
  '10000000-0000-4000-8000-000000000010', 'Демо RLS',
  '00000000-0000-4000-8000-000000000011', '10000000-0000-4000-8000-000000000001'
);
insert into public.cohort_members (user_id, cohort_id) values
  ('10000000-0000-4000-8000-000000000001', '00000000-0000-4000-8000-000000000011'),
  ('10000000-0000-4000-8000-000000000002', '00000000-0000-4000-8000-000000000011');
insert into public.group_members (group_id, user_id, role) values
  ('10000000-0000-4000-8000-000000000010', '10000000-0000-4000-8000-000000000001', 'owner'),
  ('10000000-0000-4000-8000-000000000010', '10000000-0000-4000-8000-000000000002', 'student');
insert into public.courses (id, group_id, title, term, passing_score, grading_supported) values (
  '10000000-0000-4000-8000-000000000020', '10000000-0000-4000-8000-000000000010', 'Демо', 'Демо', 4, true
);
insert into public.assessments (id, course_id, title, weight_bps, is_required) values (
  '10000000-0000-4000-8000-000000000030', '10000000-0000-4000-8000-000000000020', 'Работа группы', 10000, true
);
insert into public.calendar_feed_tokens (user_id, token_hash)
select user_id, extensions.digest(token, 'sha256')
from (values
  ('10000000-0000-4000-8000-000000000001'::uuid, repeat('a', 64)),
  ('10000000-0000-4000-8000-000000000002'::uuid, repeat('b', 64)),
  ('10000000-0000-4000-8000-000000000003'::uuid, repeat('c', 64))
) as fixture(user_id, token);

set local role authenticated;
set local request.jwt.claim.sub = '10000000-0000-4000-8000-000000000001';
insert into public.deadlines (id, course_id, title, due_date) values (
  '10000000-0000-4000-8000-000000000040', '10000000-0000-4000-8000-000000000020', 'Общий срок', '2026-12-03'
);
select public.set_assessment_deadline_link(
  '10000000-0000-4000-8000-000000000030', '10000000-0000-4000-8000-000000000040', 'primary'
);
select public.set_assessment_deadline_link(
  '10000000-0000-4000-8000-000000000030', '10000000-0000-4000-8000-000000000040', 'soft'
);

set local request.jwt.claim.sub = '10000000-0000-4000-8000-000000000002';
insert into public.deadlines (id, course_id, title, due_date, audience, audience_user_id) values (
  '10000000-0000-4000-8000-000000000041', '10000000-0000-4000-8000-000000000020', 'Личный срок', '2026-12-01',
  'user', '10000000-0000-4000-8000-000000000002'
);
update public.deadlines set title = 'Мой срок' where id = '10000000-0000-4000-8000-000000000041';
do $$
begin
  if not exists (select 1 from public.deadlines where title = 'Мой срок')
    or not exists (select 1 from public.deadlines where title = 'Общий срок') then
    raise exception 'A student should read their personal and group deadlines';
  end if;
  begin
    insert into public.deadlines (course_id, title, due_date, audience, audience_user_id) values (
      '10000000-0000-4000-8000-000000000020', 'Чужой срок', '2026-12-01',
      'user', '10000000-0000-4000-8000-000000000001'
    );
    raise exception 'A student assigned a deadline to another user';
  exception when insufficient_privilege then null;
  end;
  begin
    update public.deadlines set audience = 'group' where title = 'Мой срок';
    raise exception 'A personal deadline was made public';
  exception when insufficient_privilege then null;
  end;
end;
$$;

set local request.jwt.claim.sub = '10000000-0000-4000-8000-000000000001';
do $$
begin
  if exists (select 1 from public.deadlines where title = 'Мой срок') then
    raise exception 'The editor can read a student deadline';
  end if;
  delete from public.deadlines where id = '10000000-0000-4000-8000-000000000041';
  if found then raise exception 'The editor deleted a student deadline'; end if;
  begin
    perform public.set_assessment_deadline_link(
      '10000000-0000-4000-8000-000000000030', '10000000-0000-4000-8000-000000000041', 'primary'
    );
    raise exception 'A personal deadline changed the shared plan';
  exception when insufficient_privilege then null;
  end;
  begin
    insert into public.deadlines (course_id, title, due_date, audience) values (
      '10000000-0000-4000-8000-000000000020', 'Поток', '2026-12-01', 'cohort'
    );
    raise exception 'Cohort publishing was enabled before enrollment';
  exception when insufficient_privilege then null;
  end;
end;
$$;

set local request.jwt.claim.sub = '10000000-0000-4000-8000-000000000003';
do $$
begin
  if exists (select 1 from public.deadlines where course_id = '10000000-0000-4000-8000-000000000020')
    or exists (select 1 from public.assessment_deadlines where assessment_id = '10000000-0000-4000-8000-000000000030') then
    raise exception 'An outsider saw deadlines or links';
  end if;
end;
$$;

set local role service_role;
do $$
begin
  if (select count(*) from public.calendar_feed_deadlines(repeat('a', 64))) <> 1
    or not exists (select 1 from public.calendar_feed_deadlines(repeat('a', 64)) where title = 'Работа группы')
    or (select count(*) from public.calendar_feed_deadlines(repeat('b', 64))) <> 2
    or not exists (select 1 from public.calendar_feed_deadlines(repeat('b', 64)) where title = 'Мой срок')
    or exists (select 1 from public.calendar_feed_deadlines(repeat('c', 64))) then
    raise exception 'The calendar feed used the wrong audience';
  end if;
end;
$$;

rollback;
