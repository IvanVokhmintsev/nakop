-- Run with psql -v ON_ERROR_STOP=1 after applying migrations, using a local DB.
begin;
insert into auth.users (id) values
  ('00000000-0000-4000-8000-0000000000a1'),
  ('00000000-0000-4000-8000-0000000000a2'),
  ('00000000-0000-4000-8000-0000000000a3');

set local role authenticated;
select set_config('request.jwt.claim.sub', '00000000-0000-4000-8000-0000000000a1', true);
do $$
begin
  perform set_config('adss.test_created', public.create_group('Тест RLS', '2026-2027')::text, true);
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
  insert into public.profiles(id, display_name) values (owner_id, 'Владелец');
  insert into public.courses(group_id, title, term, passing_score, grading_supported)
    values (test_group_id, 'RLS курс', '2026-2027', 4, true) returning id into course_id;
  insert into public.assessments(course_id, title, weight_bps, is_required)
    values (course_id, 'Задание', 10000, true) returning id into assessment_id;
  insert into public.user_course_goals(user_id, course_id, target_score) values (owner_id, course_id, 7);
  insert into public.user_assessment_state(user_id, assessment_id, status, actual_score)
    values (owner_id, assessment_id, 'graded', 0);
  insert into public.study_capacity(user_id, date, available_minutes) values (owner_id, '2026-11-28', 0);
  perform set_config('adss.test_course', course_id::text, true);
  perform set_config('adss.test_assessment', assessment_id::text, true);

  begin
    perform token_hash from public.group_invites;
    raise exception 'Client can read invite hashes';
  exception when insufficient_privilege then null;
  end;
  begin
    update public.courses set group_id = gen_random_uuid() where id = course_id;
    raise exception 'Client can change course group id';
  exception when insufficient_privilege then null;
  end;
end;
$$;

select set_config('request.jwt.claim.sub', '00000000-0000-4000-8000-0000000000a2', true);

do $$
declare
  created jsonb := current_setting('adss.test_created')::jsonb;
  course_id uuid := current_setting('adss.test_course')::uuid;
  assignment_id uuid := current_setting('adss.test_assessment')::uuid;
  joined jsonb;
begin
  joined := public.join_group(created->>'invite_token');
  if joined->'membership'->>'role' is distinct from 'student' or
     public.join_group(created->>'invite_token') is distinct from joined then
    raise exception 'Membership role or idempotency failed';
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
    perform public.rotate_invite((created->'group'->>'id')::uuid);
    raise exception 'Student can rotate an invitation';
  exception when insufficient_privilege then null;
  end;
  begin
    insert into public.group_members (group_id, user_id, role)
      values ((created->'group'->>'id')::uuid, auth.uid(), 'editor');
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

select set_config('request.jwt.claim.sub', '00000000-0000-4000-8000-0000000000a1', true);

do $$
declare
  created jsonb := current_setting('adss.test_created')::jsonb;
  student_id uuid := '00000000-0000-4000-8000-0000000000a2';
begin
  if exists (select 1 from public.user_assessment_state where user_id = student_id) or
     not exists (select 1 from public.user_assessment_state where actual_score = 0) then
    raise exception 'Owner privacy or explicit zero failed';
  end if;
  perform set_config('adss.test_rotated_invite', public.rotate_invite((created->'group'->>'id')::uuid), true);
end;
$$;

select set_config('request.jwt.claim.sub', '00000000-0000-4000-8000-0000000000a3', true);

do $$
declare
  created jsonb := current_setting('adss.test_created')::jsonb;
  course_id uuid := current_setting('adss.test_course')::uuid;
begin
  if exists (select 1 from public.study_groups) or exists (select 1 from public.courses) or
     exists (select 1 from public.assessments) or exists (select 1 from public.group_members) then
    raise exception 'Non-member can see group data';
  end if;
  begin
    insert into public.user_course_goals(user_id, course_id, target_score) values (auth.uid(), course_id, 8);
    raise exception 'Non-member can create a goal for a hidden course';
  exception when insufficient_privilege then null;
  end;
  begin
    perform public.join_group(created->>'invite_token');
    raise exception 'Revoked invitation still works';
  exception when invalid_parameter_value then null;
  end;
  if public.join_group(current_setting('adss.test_rotated_invite'))->'membership'->>'role' is distinct from 'student' then
    raise exception 'Rotated invitation failed';
  end if;
end;
$$;

reset role;
update public.group_invites set expires_at = now() - interval '1 second'
  where group_id = ((current_setting('adss.test_created')::jsonb)->'group'->>'id')::uuid and revoked_at is null;

set local role authenticated;
do $$
begin
  perform public.join_group(current_setting('adss.test_rotated_invite'));
  raise exception 'Expired invitation still works';
exception when invalid_parameter_value then null;
end;
$$;

reset role;
set local role anon;
do $$
begin
  if has_table_privilege(current_user, 'public.courses', 'select') or
     has_function_privilege(current_user, 'public.join_group(text)', 'execute') then
    raise exception 'Anonymous privileges are open';
  end if;
end;
$$;
rollback;
