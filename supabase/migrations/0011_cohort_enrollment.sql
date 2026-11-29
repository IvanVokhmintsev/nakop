create table public.cohort_members (
  user_id uuid not null references auth.users (id) on delete cascade,
  cohort_id uuid not null references public.program_cohorts (id) on delete restrict,
  joined_at timestamptz not null default now(),
  primary key (user_id, cohort_id)
);
create index cohort_members_cohort_idx on public.cohort_members (cohort_id);

alter table public.cohort_members enable row level security;
revoke all on public.cohort_members from public, anon, authenticated;
grant select on public.cohort_members to authenticated;
create policy cohort_members_select on public.cohort_members for select to authenticated
  using (user_id = (select auth.uid()));

insert into public.cohort_members (user_id, cohort_id, joined_at)
select m.user_id, g.cohort_id, min(m.joined_at)
from public.group_members m
join public.study_groups g on g.id = m.group_id
group by m.user_id, g.cohort_id;

-- Keep a single relationship to study_groups for the Data API. The composite
-- keys make cohort exit and group transfers safe under concurrent joins.
alter table public.study_groups add constraint study_groups_id_cohort_unique unique (id, cohort_id);
alter table public.group_members add column cohort_id uuid;
update public.group_members m set cohort_id = g.cohort_id
from public.study_groups g where g.id = m.group_id;
alter table public.group_members
  alter column cohort_id set not null,
  drop constraint group_members_group_id_fkey,
  add constraint group_members_group_cohort_fkey
    foreign key (group_id, cohort_id) references public.study_groups (id, cohort_id)
    on update cascade on delete cascade,
  add constraint group_members_enrollment_fkey
    foreign key (user_id, cohort_id) references public.cohort_members (user_id, cohort_id);
create index group_members_enrollment_idx on public.group_members (user_id, cohort_id);

create function private.set_group_member_cohort()
returns trigger language plpgsql set search_path = ''
as $$
begin
  select g.cohort_id into new.cohort_id from public.study_groups g where g.id = new.group_id;
  if not exists (
    select 1 from public.cohort_members m where m.cohort_id = new.cohort_id and m.user_id = new.user_id
  ) then
    raise exception using errcode = '42501', message = 'Сначала вступите в поток этой группы';
  end if;
  return new;
end;
$$;
revoke all on function private.set_group_member_cohort() from public, anon, authenticated;
create trigger group_members_set_cohort
  before insert on public.group_members for each row execute function private.set_group_member_cohort();

alter policy groups_select on public.study_groups
  using (exists (select 1 from public.cohort_members m where m.cohort_id = study_groups.cohort_id
    and m.user_id = (select auth.uid())));

-- Reuse the existing catalog resolver. Concurrent enrollment in a new
-- specialty/year must converge on the same cohort.
create or replace function private.ensure_cohort(p_specialty_id uuid, p_specialty_name text, p_admission_year integer)
returns uuid language plpgsql security definer set search_path = ''
as $$
declare
  specialty_key uuid;
  cohort_key uuid;
  normalized_name text;
begin
  if p_admission_year is null or p_admission_year < 1990 or p_admission_year > 2100 then
    raise exception using errcode = '22023', message = 'Выберите год поступления';
  end if;

  if p_specialty_id is not null then
    select s.id into specialty_key from public.specialties s where s.id = p_specialty_id;
    if specialty_key is null then
      raise exception using errcode = '22023', message = 'Специальность не найдена';
    end if;
  else
    normalized_name := btrim(coalesce(p_specialty_name, ''));
    if normalized_name = '' or char_length(normalized_name) > 120 then
      raise exception using errcode = '22023', message = 'Укажите специальность';
    end if;
    insert into public.specialties (name) values (normalized_name) on conflict (name) do nothing;
    select s.id into strict specialty_key from public.specialties s where s.name = normalized_name;
  end if;

  insert into public.program_cohorts (specialty_id, admission_year)
    values (specialty_key, p_admission_year) on conflict (specialty_id, admission_year) do nothing;
  select c.id into strict cohort_key from public.program_cohorts c
    where c.specialty_id = specialty_key and c.admission_year = p_admission_year;
  return cohort_key;
end;
$$;

create function public.join_cohort(
  p_admission_year integer, p_specialty_id uuid default null, p_specialty_name text default null
)
returns uuid language plpgsql security definer set search_path = ''
as $$
declare
  actor uuid := auth.uid();
  cohort_key uuid;
begin
  if actor is null then
    raise exception using errcode = '42501', message = 'Войдите в аккаунт';
  end if;
  cohort_key := private.ensure_cohort(p_specialty_id, p_specialty_name, p_admission_year);
  insert into public.cohort_members (user_id, cohort_id)
    values (actor, cohort_key) on conflict (user_id, cohort_id) do nothing;
  return cohort_key;
end;
$$;

create function public.leave_cohort(p_cohort_id uuid)
returns void language plpgsql security definer set search_path = ''
as $$
begin
  if auth.uid() is null then
    raise exception using errcode = '42501', message = 'Войдите в аккаунт';
  end if;
  delete from public.cohort_members where user_id = auth.uid() and cohort_id = p_cohort_id;
exception when foreign_key_violation then
  raise exception using errcode = '42501', message = 'Сначала выйдите из групп этого потока';
end;
$$;

revoke all on function public.join_cohort(integer, uuid, text), public.leave_cohort(uuid) from public, anon;
grant execute on function public.join_cohort(integer, uuid, text), public.leave_cohort(uuid) to authenticated;
