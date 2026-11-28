-- Deadlines are separate from graded control items (assessments).
-- Often 1:1 via assessment_deadlines.role = 'primary', but N:M is allowed.

create table public.deadlines (
  id uuid primary key default gen_random_uuid(),
  course_id uuid not null references public.courses on delete restrict,
  title text not null check (btrim(title) <> ''),
  due_date date not null,
  source_note text,
  source_url text check (
    source_url is null
    or source_url ~ '^https?://[^[:space:]/?#]+[^[:space:]]*$'
  ),
  updated_by uuid references auth.users on delete set null,
  updated_at timestamptz not null default now(),
  -- temporary backfill key; dropped below
  migrate_assessment_id uuid
);

create table public.assessment_deadlines (
  assessment_id uuid not null references public.assessments (id) on delete cascade,
  deadline_id uuid not null references public.deadlines (id) on delete cascade,
  role text not null check (role in ('primary', 'soft', 'info')),
  primary key (assessment_id, deadline_id)
);

create unique index assessment_deadlines_one_primary_idx
  on public.assessment_deadlines (assessment_id)
  where role = 'primary';

create index deadlines_course_idx on public.deadlines (course_id);
create index deadlines_due_date_idx on public.deadlines (due_date);
create index assessment_deadlines_deadline_idx on public.assessment_deadlines (deadline_id);

comment on table public.deadlines is
  'Calendar deadlines for a course offering; not the same entity as graded assessments.';
comment on table public.assessment_deadlines is
  'N:M link: one assessment may have several deadlines; one deadline may cover several assessments.';

-- Backfill 1:1 primary links from legacy assessments.due_date
insert into public.deadlines (
  course_id, title, due_date, source_note, source_url, updated_by, updated_at, migrate_assessment_id
)
select
  a.course_id,
  a.title,
  a.due_date,
  a.source_note,
  a.source_url,
  a.updated_by,
  a.updated_at,
  a.id
from public.assessments a
where a.due_date is not null;

insert into public.assessment_deadlines (assessment_id, deadline_id, role)
select d.migrate_assessment_id, d.id, 'primary'
from public.deadlines d
where d.migrate_assessment_id is not null;

alter table public.deadlines drop column migrate_assessment_id;

alter table public.assessments drop column if exists due_date;

create or replace function private.assessment_deadlines_same_course()
returns trigger
language plpgsql
set search_path = ''
as $$
declare
  assessment_course uuid;
  deadline_course uuid;
begin
  select course_id into assessment_course from public.assessments where id = new.assessment_id;
  select course_id into deadline_course from public.deadlines where id = new.deadline_id;
  if assessment_course is null or deadline_course is null or assessment_course <> deadline_course then
    raise exception 'assessment and deadline must belong to the same course';
  end if;
  return new;
end;
$$;

drop trigger if exists assessment_deadlines_same_course on public.assessment_deadlines;
create trigger assessment_deadlines_same_course
  before insert or update on public.assessment_deadlines
  for each row execute function private.assessment_deadlines_same_course();

create trigger deadlines_stamp
  before insert or update on public.deadlines
  for each row execute function private.stamp_structure();

alter table public.deadlines enable row level security;
alter table public.assessment_deadlines enable row level security;

revoke all on public.deadlines, public.assessment_deadlines from public, anon, authenticated;

grant select, insert on public.deadlines to authenticated;
grant update (title, due_date, source_note, source_url) on public.deadlines to authenticated;
grant delete on public.deadlines to authenticated;

grant select, insert, delete on public.assessment_deadlines to authenticated;
-- role changes via delete+insert; no UPDATE grant needed

revoke update on public.assessments from authenticated;
grant update (
  title, weight_bps, is_required, blocking_min_score,
  default_effort_minutes, source_note, source_url, module, parent_id
) on public.assessments to authenticated;

create policy deadlines_select on public.deadlines for select to authenticated
  using (exists (select 1 from public.courses c where c.id = course_id));
create policy deadlines_insert on public.deadlines for insert to authenticated
  with check (
    exists (
      select 1 from public.courses c
      where c.id = course_id and private.is_group_member(c.group_id, true)
    )
  );
create policy deadlines_update on public.deadlines for update to authenticated
  using (
    exists (
      select 1 from public.courses c
      where c.id = course_id and private.is_group_member(c.group_id, true)
    )
  )
  with check (
    exists (
      select 1 from public.courses c
      where c.id = course_id and private.is_group_member(c.group_id, true)
    )
  );
create policy deadlines_delete on public.deadlines for delete to authenticated
  using (
    exists (
      select 1 from public.courses c
      where c.id = course_id and private.is_group_member(c.group_id, true)
    )
  );

create policy assessment_deadlines_select on public.assessment_deadlines for select to authenticated
  using (exists (select 1 from public.assessments a where a.id = assessment_id));
create policy assessment_deadlines_insert on public.assessment_deadlines for insert to authenticated
  with check (
    exists (
      select 1
      from public.assessments a
      join public.courses c on c.id = a.course_id
      where a.id = assessment_id and private.is_group_member(c.group_id, true)
    )
  );
create policy assessment_deadlines_delete on public.assessment_deadlines for delete to authenticated
  using (
    exists (
      select 1
      from public.assessments a
      join public.courses c on c.id = a.course_id
      where a.id = assessment_id and private.is_group_member(c.group_id, true)
    )
  );
