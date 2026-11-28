-- Synthetic local seed «Демо ВШБ». The seeded user has no email or password.
-- Run this only with a local Supabase database (supabase db reset).
insert into auth.users (id)
values ('00000000-0000-4000-8000-000000000001')
on conflict (id) do nothing;

insert into public.profiles (id, display_name)
values ('00000000-0000-4000-8000-000000000001', 'Демо-студент')
on conflict (id) do nothing;

insert into public.specialties (id, name, code)
values ('00000000-0000-4000-8000-000000000010', 'Менеджмент (демо)', 'DEMO-MGT')
on conflict (id) do nothing;

insert into public.program_cohorts (id, specialty_id, admission_year)
values ('00000000-0000-4000-8000-000000000011', '00000000-0000-4000-8000-000000000010', 2024)
on conflict (id) do nothing;

insert into public.study_groups (id, name, cohort_id, owner_id)
values ('00000000-0000-4000-8000-000000000002', 'Демо ВШБ',
  '00000000-0000-4000-8000-000000000011', '00000000-0000-4000-8000-000000000001')
on conflict (id) do nothing;

insert into public.group_members (group_id, user_id, role)
values ('00000000-0000-4000-8000-000000000002', '00000000-0000-4000-8000-000000000001', 'owner')
on conflict (group_id, user_id) do nothing;

insert into public.courses (id, group_id, title, course_key, term, modules, passing_score, grading_supported, source_note)
values ('00000000-0000-4000-8000-000000000003', '00000000-0000-4000-8000-000000000002',
  'Демо: анализ данных', 'demo-data-analysis', '2026/2027', array[1, 2]::smallint[], 4, true, 'Синтетические демо-данные')
on conflict (id) do nothing;

insert into public.assessments (id, course_id, title, weight_bps, is_required, module,
  blocking_min_score, default_effort_minutes, source_note)
values
  ('00000000-0000-4000-8000-000000000004', '00000000-0000-4000-8000-000000000003',
    'Контрольная', 3000, true, 1, null, 60, 'Синтетические демо-данные'),
  ('00000000-0000-4000-8000-000000000005', '00000000-0000-4000-8000-000000000003',
    'Проект', 3000, true, 2, null, 180, 'Синтетические демо-данные'),
  ('00000000-0000-4000-8000-000000000006', '00000000-0000-4000-8000-000000000003',
    'Экзамен', 4000, true, 2, 4, 120, 'Синтетические демо-данные')
on conflict (id) do nothing;
