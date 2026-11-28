-- Groups belong to a cohort («курс»): specialty + admission year.
-- Subjects remain in public.courses under study_groups (English Course ≠ Russian «курс»).

create table public.specialties (
  id uuid primary key default gen_random_uuid(),
  name text not null check (char_length(btrim(name)) between 1 and 120),
  code text check (code is null or char_length(btrim(code)) between 1 and 40),
  created_at timestamptz not null default now(),
  constraint specialties_name_unique unique (name),
  constraint specialties_code_unique unique (code)
);

create table public.program_cohorts (
  id uuid primary key default gen_random_uuid(),
  specialty_id uuid not null references public.specialties on delete restrict,
  admission_year integer not null check (admission_year between 1990 and 2100),
  created_at timestamptz not null default now(),
  constraint program_cohorts_specialty_year_unique unique (specialty_id, admission_year)
);

create index specialties_name_idx on public.specialties (name);
create index program_cohorts_specialty_idx on public.program_cohorts (specialty_id);
create index program_cohorts_admission_year_idx on public.program_cohorts (admission_year);

-- Backfill: demo specialty + one cohort per legacy academic-year start.
insert into public.specialties (id, name, code)
values ('00000000-0000-4000-8000-000000000010', 'Менеджмент (демо)', 'DEMO-MGT')
on conflict (id) do nothing;

insert into public.program_cohorts (id, specialty_id, admission_year)
values ('00000000-0000-4000-8000-000000000011', '00000000-0000-4000-8000-000000000010', 2024)
on conflict (id) do nothing;

insert into public.program_cohorts (specialty_id, admission_year)
select distinct '00000000-0000-4000-8000-000000000010'::uuid, substring(g.academic_year from 1 for 4)::integer
from public.study_groups g
where g.academic_year ~ '^\d{4}/\d{4}$'
on conflict (specialty_id, admission_year) do nothing;

alter table public.study_groups
  add column if not exists cohort_id uuid references public.program_cohorts on delete restrict;

update public.study_groups g
set cohort_id = c.id
from public.program_cohorts c
where g.cohort_id is null
  and g.academic_year ~ '^\d{4}/\d{4}$'
  and c.specialty_id = '00000000-0000-4000-8000-000000000010'
  and c.admission_year = substring(g.academic_year from 1 for 4)::integer;

update public.study_groups
set cohort_id = '00000000-0000-4000-8000-000000000011'
where cohort_id is null;

alter table public.study_groups
  alter column cohort_id set not null;

create index study_groups_cohort_idx on public.study_groups (cohort_id);

alter table public.study_groups drop column if exists academic_year;

alter table public.specialties enable row level security;
alter table public.program_cohorts enable row level security;

revoke all on public.specialties, public.program_cohorts from public, anon, authenticated;
grant select on public.specialties, public.program_cohorts to authenticated;

create policy specialties_select on public.specialties for select to authenticated using (true);
create policy cohorts_select on public.program_cohorts for select to authenticated using (true);

create or replace function private.ensure_cohort(p_specialty_id uuid, p_specialty_name text, p_admission_year integer)
returns uuid language plpgsql security definer set search_path = ''
as $$
declare
  specialty_id uuid;
  cohort_id uuid;
  specialty_name text;
begin
  if p_admission_year is null or p_admission_year < 1990 or p_admission_year > 2100 then
    raise exception using errcode = '22023', message = 'Выберите год поступления';
  end if;

  if p_specialty_id is not null then
    select s.id into specialty_id from public.specialties s where s.id = p_specialty_id;
    if specialty_id is null then
      raise exception using errcode = '22023', message = 'Специальность не найдена';
    end if;
  else
    specialty_name := btrim(coalesce(p_specialty_name, ''));
    if specialty_name = '' or char_length(specialty_name) > 120 then
      raise exception using errcode = '22023', message = 'Укажите специальность';
    end if;
    select s.id into specialty_id from public.specialties s where s.name = specialty_name;
    if specialty_id is null then
      insert into public.specialties (name) values (specialty_name) returning id into specialty_id;
    end if;
  end if;

  select c.id into cohort_id
  from public.program_cohorts c
  where c.specialty_id = specialty_id and c.admission_year = p_admission_year;
  if cohort_id is null then
    insert into public.program_cohorts (specialty_id, admission_year)
      values (specialty_id, p_admission_year)
      returning id into cohort_id;
  end if;
  return cohort_id;
end;
$$;
revoke all on function private.ensure_cohort(uuid, text, integer) from public, anon, authenticated;

drop function if exists public.create_group(text, text);
drop function if exists public.update_group(uuid, text, text);

create function public.create_group(
  p_name text,
  p_admission_year integer,
  p_specialty_id uuid default null,
  p_specialty_name text default null
)
returns jsonb language plpgsql security definer set search_path = ''
as $$
declare
  actor uuid := auth.uid();
  created_group public.study_groups;
  cohort uuid;
  specialty public.specialties;
begin
  if actor is null then
    raise exception using errcode = '42501', message = 'Войдите в аккаунт';
  end if;
  if p_name is null or btrim(p_name) = '' or char_length(btrim(p_name)) > 120 then
    raise exception using errcode = '22023', message = 'Проверьте введённые данные';
  end if;
  cohort := private.ensure_cohort(p_specialty_id, p_specialty_name, p_admission_year);
  insert into public.study_groups (name, cohort_id, owner_id)
    values (btrim(p_name), cohort, actor) returning * into created_group;
  insert into public.group_members (group_id, user_id, role)
    values (created_group.id, actor, 'owner');
  select s.* into strict specialty
  from public.specialties s
  join public.program_cohorts c on c.specialty_id = s.id
  where c.id = cohort;
  return jsonb_build_object(
    'group', to_jsonb(created_group)
      || jsonb_build_object(
        'specialty_id', specialty.id,
        'specialty_name', specialty.name,
        'admission_year', (select admission_year from public.program_cohorts where id = cohort)
      )
  );
end;
$$;

create function public.update_group(
  p_group_id uuid,
  p_name text,
  p_admission_year integer,
  p_specialty_id uuid default null,
  p_specialty_name text default null
)
returns jsonb language plpgsql security definer set search_path = ''
as $$
declare
  actor uuid := auth.uid();
  updated_group public.study_groups;
  cohort uuid;
  specialty public.specialties;
begin
  if actor is null then
    raise exception using errcode = '42501', message = 'Войдите в аккаунт';
  end if;
  if not private.is_group_member(p_group_id, true) then
    raise exception using errcode = '42501', message = 'Изменять группу может только владелец или редактор';
  end if;
  if p_name is null or btrim(p_name) = '' or char_length(btrim(p_name)) > 120 then
    raise exception using errcode = '22023', message = 'Проверьте введённые данные';
  end if;
  cohort := private.ensure_cohort(p_specialty_id, p_specialty_name, p_admission_year);
  update public.study_groups
    set name = btrim(p_name), cohort_id = cohort
    where id = p_group_id
    returning * into updated_group;
  if not found then
    raise exception using errcode = '22023', message = 'Группа не найдена';
  end if;
  select s.* into strict specialty
  from public.specialties s
  join public.program_cohorts c on c.specialty_id = s.id
  where c.id = cohort;
  return jsonb_build_object(
    'group', to_jsonb(updated_group)
      || jsonb_build_object(
        'specialty_id', specialty.id,
        'specialty_name', specialty.name,
        'admission_year', (select admission_year from public.program_cohorts where id = cohort)
      )
  );
end;
$$;

create or replace function public.join_group(p_group_id uuid)
returns jsonb language plpgsql security definer set search_path = ''
as $$
declare
  actor uuid := auth.uid();
  joined_group public.study_groups;
  membership public.group_members;
  specialty public.specialties;
  admission integer;
begin
  if actor is null then
    raise exception using errcode = '42501', message = 'Войдите в аккаунт';
  end if;
  if p_group_id is null then
    raise exception using errcode = '22023', message = 'Группа не найдена';
  end if;
  select * into joined_group from public.study_groups where id = p_group_id for share;
  if not found then
    raise exception using errcode = '22023', message = 'Группа не найдена';
  end if;
  insert into public.group_members (group_id, user_id, role)
    values (p_group_id, actor, 'student') on conflict (group_id, user_id) do nothing;
  select * into strict membership from public.group_members where group_id = p_group_id and user_id = actor;
  select s.* into strict specialty
  from public.specialties s
  join public.program_cohorts c on c.specialty_id = s.id
  where c.id = joined_group.cohort_id;
  select c.admission_year into strict admission
  from public.program_cohorts c
  where c.id = joined_group.cohort_id;
  return jsonb_build_object(
    'group', to_jsonb(joined_group)
      || jsonb_build_object(
        'specialty_id', specialty.id,
        'specialty_name', specialty.name,
        'admission_year', admission
      ),
    'membership', to_jsonb(membership)
  );
end;
$$;

revoke all on function public.create_group(text, integer, uuid, text),
  public.update_group(uuid, text, integer, uuid, text),
  public.join_group(uuid) from public, anon;
grant execute on function public.create_group(text, integer, uuid, text),
  public.update_group(uuid, text, integer, uuid, text),
  public.join_group(uuid) to authenticated;
