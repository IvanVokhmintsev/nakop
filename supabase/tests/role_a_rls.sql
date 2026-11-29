-- Run with psql -v ON_ERROR_STOP=1 after applying migrations, using a local DB.
begin;
insert into auth.users (id) values
  ('00000000-0000-4000-8000-0000000000a1'),
  ('00000000-0000-4000-8000-0000000000a2'),
  ('00000000-0000-4000-8000-0000000000a3');

set local role authenticated;
select set_config('request.jwt.claim.sub', '00000000-0000-4000-8000-0000000000a1', true);
select public.join_cohort(2024, null, 'Менеджмент');
do $$
begin
  perform set_config(
    'adss.test_created',
    public.create_group('Тест RLS', 2024, null, 'Менеджмент')::text,
    true
  );
end;
$$;

do $$
declare
  created jsonb := current_setting('adss.test_created')::jsonb;
  owner_id uuid := auth.uid();
  test_group_id uuid := (created->'group'->>'id')::uuid;
  course_id uuid;
  assessment_id uuid;
begin
  if not exists (
    select 1 from public.group_members m where m.group_id = test_group_id and m.user_id = owner_id and m.role = 'owner'
  ) then
    raise exception 'Missing owner membership';
  end if;
  if created->'group'->>'specialty_name' is distinct from 'Менеджмент'
     or (created->'group'->>'admission_year')::integer is distinct from 2024 then
    raise exception 'Group is not linked to specialty + admission year';
  end if;
  insert into public.profiles(id, display_name) values (owner_id, 'Владелец');
  insert into public.courses(group_id, title, term, passing_score, grading_supported)
    values (test_group_id, 'RLS курс', '2026/2027', 4, true) returning id into course_id;
  insert into public.assessments(course_id, title, weight_bps, is_required)
    values (course_id, 'Задание', 10000, true) returning id into assessment_id;
  insert into public.user_course_goals(user_id, course_id, target_score) values (owner_id, course_id, 7);
  insert into public.user_assessment_state(user_id, assessment_id, status, actual_score)
    values (owner_id, assessment_id, 'graded', 0);
  insert into public.study_capacity(user_id, date, available_minutes) values (owner_id, '2026-11-28', 0);
  perform set_config('adss.test_course', course_id::text, true);
  perform set_config('adss.test_assessment', assessment_id::text, true);

  begin
    update public.courses set group_id = gen_random_uuid() where id = course_id;
    raise exception 'Client can change course group id';
  exception when insufficient_privilege then null;
  end;
end;
$$;

select set_config('request.jwt.claim.sub', '00000000-0000-4000-8000-0000000000a2', true);
select public.join_cohort(2024, null, 'Менеджмент');

do $$
declare
  created jsonb := current_setting('adss.test_created')::jsonb;
  course_id uuid := current_setting('adss.test_course')::uuid;
  assignment_id uuid := current_setting('adss.test_assessment')::uuid;
  joined jsonb;
  test_group_id uuid := (created->'group'->>'id')::uuid;
begin
  joined := public.join_group(test_group_id);
  if joined->'membership'->>'role' is distinct from 'student' or
     public.join_group(test_group_id) is distinct from joined then
    raise exception 'Membership role or idempotency failed';
  end if;
  if joined->'group'->>'specialty_name' is distinct from 'Менеджмент' then
    raise exception 'Join did not return cohort specialty';
  end if;
  if not exists (select 1 from public.courses where id = course_id) or
     not exists (select 1 from public.assessments where id = assignment_id) then
    raise exception 'Member cannot see shared structure';
  end if;
  if exists (select 1 from public.profiles) or exists (select 1 from public.user_course_goals) or
     exists (select 1 from public.user_assessment_state) or exists (select 1 from public.study_capacity) then
    raise exception 'Student sees another user''s personal data';
  end if;
  update public.courses set title = 'Forbidden' where id = course_id;
  if found then raise exception 'Student can edit a shared course'; end if;
  begin
    perform public.update_group(test_group_id, 'Forbidden', 2023, null, 'Менеджмент');
    raise exception 'Student can update group metadata';
  exception when insufficient_privilege then null;
  end;
  begin
    insert into public.group_members (group_id, user_id, role)
      values (test_group_id, auth.uid(), 'editor');
    raise exception 'Student can grant editor membership';
  exception when insufficient_privilege then null;
  end;
  begin
    insert into public.user_assessment_state(user_id, assessment_id, status)
      values (auth.uid(), assignment_id, 'missed');
    raise exception 'Unconfirmed absence accepted as missed';
  exception when check_violation then null;
  end;
  insert into public.user_assessment_state(user_id, assessment_id, status)
    values (auth.uid(), assignment_id, 'pending');
  if not exists (select 1 from public.user_assessment_state where actual_score is null) then
    raise exception 'Missing actual score was changed';
  end if;
end;
$$;

select set_config('request.jwt.claim.sub', '00000000-0000-4000-8000-0000000000a2', true);
select public.join_cohort(2023, null, 'Менеджмент');
select set_config('request.jwt.claim.sub', '00000000-0000-4000-8000-0000000000a1', true);

do $$
declare
  created jsonb := current_setting('adss.test_created')::jsonb;
  student_id uuid := '00000000-0000-4000-8000-0000000000a2';
  test_group_id uuid := (created->'group'->>'id')::uuid;
  updated jsonb;
begin
  if exists (select 1 from public.user_assessment_state where user_id = student_id) or
     not exists (select 1 from public.user_assessment_state where actual_score = 0) then
    raise exception 'Owner privacy or explicit zero failed';
  end if;
  perform public.join_cohort(2023, null, 'Менеджмент');
  updated := public.update_group(test_group_id, 'Тест RLS обновлён', 2023, null, 'Менеджмент');
  if updated->'group'->>'name' is distinct from 'Тест RLS обновлён' or
     (updated->'group'->>'admission_year')::integer is distinct from 2023 then
    raise exception 'Owner cannot update group metadata';
  end if;
end;
$$;

select set_config('request.jwt.claim.sub', '00000000-0000-4000-8000-0000000000a3', true);

do $$
declare
  created jsonb := current_setting('adss.test_created')::jsonb;
  course_id uuid := current_setting('adss.test_course')::uuid;
  test_group_id uuid := (created->'group'->>'id')::uuid;
begin
  if exists (select 1 from public.study_groups where id = test_group_id) then
    raise exception 'Catalog is open before enrollment';
  end if;
  perform public.join_cohort(2023, null, 'Менеджмент');
  if not exists (select 1 from public.study_groups where id = test_group_id) then
    raise exception 'Catalog is closed for cohort members';
  end if;
  if not exists (select 1 from public.specialties) or not exists (select 1 from public.program_cohorts) then
    raise exception 'Signed-in user cannot read specialty catalog';
  end if;
  if exists (select 1 from public.courses) or exists (select 1 from public.assessments) or
     exists (select 1 from public.group_members) then
    raise exception 'Non-member can see private group data';
  end if;
  begin
    insert into public.user_course_goals(user_id, course_id, target_score) values (auth.uid(), course_id, 8);
    raise exception 'Non-member can create a goal for a hidden course';
  exception when insufficient_privilege then null;
  end;
  if public.join_group(test_group_id)->'membership'->>'role' is distinct from 'student' then
    raise exception 'Open join by group id failed';
  end if;
end;
$$;

reset role;
set local role anon;
do $$
begin
  if has_table_privilege(current_user, 'public.courses', 'select') or
     has_table_privilege(current_user, 'public.specialties', 'select') or
     has_function_privilege(current_user, 'public.join_group(uuid)', 'execute') then
    raise exception 'Anonymous privileges are open';
  end if;
end;
$$;
rollback;
