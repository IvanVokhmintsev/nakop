-- SHOULD UC-05: structured course/assessment effort & difficulty reviews (in-group only).

create table public.course_reviews (
  id uuid primary key default gen_random_uuid(),
  author_id uuid not null references auth.users (id) on delete cascade,
  course_id uuid not null references public.courses (id) on delete cascade,
  assessment_id uuid references public.assessments (id) on delete cascade,
  effort_minutes integer check (effort_minutes is null or effort_minutes >= 0),
  difficulty smallint check (difficulty is null or difficulty between 1 and 5),
  comment text check (comment is null or char_length(btrim(comment)) between 1 and 2000),
  created_at timestamptz not null default now(),
  check (effort_minutes is not null or difficulty is not null or comment is not null)
);

-- One course-level review per author (assessment_id is null).
create unique index course_reviews_author_course_idx
  on public.course_reviews (author_id, course_id)
  where assessment_id is null;

-- One assessment-level review per author.
create unique index course_reviews_author_assessment_idx
  on public.course_reviews (author_id, assessment_id)
  where assessment_id is not null;

create index course_reviews_course_idx on public.course_reviews (course_id);
create index course_reviews_assessment_idx on public.course_reviews (assessment_id)
  where assessment_id is not null;

comment on table public.course_reviews is
  'In-group student reviews of course/assessment effort and difficulty; does not affect grades.';

create or replace function private.course_reviews_same_course()
returns trigger
language plpgsql
set search_path = ''
as $$
declare
  assessment_course uuid;
begin
  if new.assessment_id is null then
    return new;
  end if;
  select course_id into assessment_course
  from public.assessments
  where id = new.assessment_id;
  if assessment_course is null or assessment_course <> new.course_id then
    raise exception 'assessment must belong to the same course as the review';
  end if;
  return new;
end;
$$;

revoke all on function private.course_reviews_same_course() from public, anon, authenticated;

create trigger course_reviews_same_course
  before insert or update on public.course_reviews
  for each row execute function private.course_reviews_same_course();

alter table public.course_reviews enable row level security;

revoke all on public.course_reviews from public, anon, authenticated;
grant select, insert, update, delete on public.course_reviews to authenticated;

-- SELECT: any member of the course's group (deny by default elsewhere).
create policy course_reviews_select on public.course_reviews
  for select to authenticated
  using (
    exists (
      select 1
      from public.courses c
      where c.id = course_id
        and private.is_group_member(c.group_id)
    )
  );

-- INSERT: own row, must be a group member; assessment (if set) already checked by trigger.
create policy course_reviews_insert on public.course_reviews
  for insert to authenticated
  with check (
    author_id = (select auth.uid())
    and exists (
      select 1
      from public.courses c
      where c.id = course_id
        and private.is_group_member(c.group_id)
    )
  );

create policy course_reviews_update on public.course_reviews
  for update to authenticated
  using (author_id = (select auth.uid()))
  with check (
    author_id = (select auth.uid())
    and exists (
      select 1
      from public.courses c
      where c.id = course_id
        and private.is_group_member(c.group_id)
    )
  );

create policy course_reviews_delete on public.course_reviews
  for delete to authenticated
  using (author_id = (select auth.uid()));
