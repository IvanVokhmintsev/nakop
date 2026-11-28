-- One-level nesting: composite control items with a linear sub-formula.
-- Deadlines and personal states stay on leaf rows; parents derive score in the Grade Engine.

alter table public.assessments
  add column if not exists parent_id uuid references public.assessments (id) on delete cascade;

create index if not exists assessments_parent_idx on public.assessments (parent_id);

comment on column public.assessments.parent_id is
  'Null for course-formula terms. Set for subtasks of a top-level composite (one level only).';

-- Insert already grants all columns; extend column-level UPDATE for editors.
grant update (title, weight_bps, due_date, is_required, blocking_min_score,
  default_effort_minutes, source_note, source_url, parent_id) on public.assessments to authenticated;

create or replace function private.assessments_enforce_parent_rules()
returns trigger
language plpgsql
set search_path = ''
as $$
declare
  parent_course uuid;
  parent_parent uuid;
begin
  if new.parent_id is null then
    return new;
  end if;

  if new.parent_id = new.id then
    raise exception 'Проверьте введённые данные' using errcode = '22023';
  end if;

  select course_id, parent_id into parent_course, parent_parent
  from public.assessments
  where id = new.parent_id;

  if parent_course is null then
    raise exception 'Проверьте введённые данные' using errcode = '22023';
  end if;

  if parent_course is distinct from new.course_id then
    raise exception 'Проверьте введённые данные' using errcode = '22023';
  end if;

  -- Only one nesting level: parent must itself be top-level.
  if parent_parent is not null then
    raise exception 'Проверьте введённые данные' using errcode = '22023';
  end if;

  return new;
end;
$$;

drop trigger if exists assessments_parent_rules on public.assessments;
create trigger assessments_parent_rules
  before insert or update of parent_id, course_id on public.assessments
  for each row execute function private.assessments_enforce_parent_rules();
