-- Run after migrations with psql -v ON_ERROR_STOP=1 on a local database.
begin;
insert into auth.users (id) values
  ('20000000-0000-4000-8000-000000000001'),
  ('20000000-0000-4000-8000-000000000002');

set local role authenticated;
set local request.jwt.claim.sub = '20000000-0000-4000-8000-000000000001';
do $$
declare
  cohort_key uuid;
  created jsonb;
begin
  begin
    perform public.create_group('Демо недоступно', 2024, null, 'Демо потоки RLS');
    raise exception 'Group creation was possible before cohort enrollment';
  exception when insufficient_privilege then null;
  end;

  cohort_key := public.join_cohort(2024, null, 'Демо потоки RLS');
  if public.join_cohort(2024, null, 'Демо потоки RLS') <> cohort_key then
    raise exception 'Enrollment is not idempotent';
  end if;
  created := public.create_group('Демо группы 2024', 2024, null, 'Демо потоки RLS');
  perform set_config('adss.test_cohort', cohort_key::text, true);
  perform set_config('adss.test_group', created->'group'->>'id', true);
  perform public.join_cohort(2023, null, 'Демо потоки RLS');
  perform public.create_group('Демо группы 2023', 2023, null, 'Демо потоки RLS');
end;
$$;

set local request.jwt.claim.sub = '20000000-0000-4000-8000-000000000002';
do $$
declare
  cohort_key uuid := current_setting('adss.test_cohort')::uuid;
  group_key uuid := current_setting('adss.test_group')::uuid;
begin
  if exists (select 1 from public.study_groups where id = group_key)
    or exists (select 1 from public.cohort_members where cohort_id = cohort_key) then
    raise exception 'Outsider can see groups or memberships';
  end if;
  begin
    perform public.join_group(group_key);
    raise exception 'Joining by guessed group ID bypassed cohort enrollment';
  exception when insufficient_privilege then null;
  end;
  begin
    insert into public.cohort_members (user_id, cohort_id) values (auth.uid(), cohort_key);
    raise exception 'Direct membership insert was allowed';
  exception when insufficient_privilege then null;
  end;

  if public.join_cohort(2024, null, 'Демо потоки RLS') <> cohort_key then
    raise exception 'Enrollment resolved a different cohort';
  end if;
  if not exists (select 1 from public.study_groups where id = group_key)
    or exists (select 1 from public.study_groups where name = 'Демо группы 2023')
    or (select count(*) from public.cohort_members where cohort_id = cohort_key) <> 1 then
    raise exception 'The cohort catalog or private member list is incorrect';
  end if;

  perform public.join_group(group_key);
  begin
    perform public.leave_cohort(cohort_key);
    raise exception 'Cohort exit invalidated an existing group membership';
  exception when insufficient_privilege then null;
  end;
  perform public.leave_group(group_key);
  perform public.leave_cohort(cohort_key);
  if exists (select 1 from public.study_groups where id = group_key) then
    raise exception 'Group is still visible after leaving the cohort';
  end if;
end;
$$;

rollback;
