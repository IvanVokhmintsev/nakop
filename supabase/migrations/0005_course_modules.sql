-- HSE modules (1..4) on course offerings; optional module on assessments.
-- Session after a module is selective — due dates stay nullable.
-- Element uniqueness of modules[] is enforced in the app (requireHseModules).

alter table public.courses
  add column if not exists modules smallint[] not null default '{}'::smallint[];

alter table public.courses
  drop constraint if exists courses_modules_valid;

alter table public.courses
  add constraint courses_modules_valid check (
    modules <@ array[1, 2, 3, 4]::smallint[]
  );

alter table public.assessments
  add column if not exists module smallint;

alter table public.assessments
  drop constraint if exists assessments_module_valid;

alter table public.assessments
  add constraint assessments_module_valid check (
    module is null or module between 1 and 4
  );

revoke update on public.courses, public.assessments from authenticated;

grant update (title, course_key, term, teacher_name, passing_score, grading_supported,
  grading_note, source_note, source_url, modules) on public.courses to authenticated;
grant update (title, weight_bps, due_date, is_required, blocking_min_score,
  default_effort_minutes, source_note, source_url, module) on public.assessments to authenticated;
