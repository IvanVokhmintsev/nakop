create schema if not exists extensions;
create extension if not exists pgcrypto with schema extensions;
create schema if not exists private;
revoke all on schema private from public;
grant usage on schema private to authenticated;

create table public.profiles (
  id uuid primary key references auth.users on delete cascade,
  display_name text not null check (char_length(btrim(display_name)) between 1 and 120),
  created_at timestamptz not null default now()
);

create table public.study_groups (
  id uuid primary key default gen_random_uuid(),
  name text not null check (char_length(btrim(name)) between 1 and 120),
  academic_year text not null check (char_length(btrim(academic_year)) between 1 and 40),
  owner_id uuid not null references auth.users on delete restrict,
  created_at timestamptz not null default now()
);

create table public.group_members (
  group_id uuid not null references public.study_groups on delete cascade,
  user_id uuid not null references auth.users on delete cascade,
  role text not null check (role in ('owner', 'editor', 'student')),
  joined_at timestamptz not null default now(),
  primary key (group_id, user_id)
);

create table public.group_invites (
  id uuid primary key default gen_random_uuid(),
  group_id uuid not null references public.study_groups on delete cascade,
  token_hash bytea not null unique check (octet_length(token_hash) = 32),
  expires_at timestamptz not null,
  revoked_at timestamptz
);

create table public.courses (
  id uuid primary key default gen_random_uuid(),
  group_id uuid not null references public.study_groups on delete restrict,
  title text not null check (btrim(title) <> ''),
  course_key text,
  term text not null check (btrim(term) <> ''),
  teacher_name text,
  passing_score numeric not null check (passing_score between 0 and 10),
  grading_supported boolean not null,
  grading_note text,
  source_note text,
  source_url text check (source_url ~ '^https?://[^[:space:]/?#]+[^[:space:]]*$'),
  updated_by uuid references auth.users on delete set null,
  updated_at timestamptz not null default now()
);

create table public.assessments (
  id uuid primary key default gen_random_uuid(),
  course_id uuid not null references public.courses on delete restrict,
  title text not null check (btrim(title) <> ''),
  weight_bps integer not null check (weight_bps between 0 and 10000),
  due_date date,
  is_required boolean not null,
  blocking_min_score numeric check (blocking_min_score between 0 and 10),
  default_effort_minutes integer check (default_effort_minutes >= 0),
  source_note text,
  source_url text check (source_url ~ '^https?://[^[:space:]/?#]+[^[:space:]]*$'),
  updated_by uuid references auth.users on delete set null,
  updated_at timestamptz not null default now()
);

create table public.user_course_goals (
  user_id uuid not null references auth.users on delete cascade,
  course_id uuid not null references public.courses on delete restrict,
  target_score numeric not null check (target_score between 0 and 10),
  primary key (user_id, course_id)
);

create table public.user_assessment_state (
  user_id uuid not null references auth.users on delete cascade,
  assessment_id uuid not null references public.assessments on delete restrict,
  status text not null check (status in ('pending', 'in_progress', 'submitted', 'graded', 'missed')),
  actual_score numeric check (actual_score between 0 and 10),
  expected_score numeric check (expected_score between 0 and 10),
  effort_minutes_override integer check (effort_minutes_override >= 0),
  remaining_minutes integer check (remaining_minutes >= 0),
  updated_at timestamptz not null default now(),
  primary key (user_id, assessment_id),
  check (case status
    when 'graded' then actual_score is not null
    when 'missed' then actual_score is not distinct from 0
    else actual_score is null
  end)
);

create table public.study_capacity (
  user_id uuid not null references auth.users on delete cascade,
  date date not null,
  available_minutes integer not null check (available_minutes between 0 and 1440),
  primary key (user_id, date)
);

create index study_groups_owner_idx on public.study_groups (owner_id);
create index group_members_user_idx on public.group_members (user_id);
create unique index group_invites_active_idx on public.group_invites (group_id) where revoked_at is null;
create index group_invites_group_idx on public.group_invites (group_id);
create index courses_group_idx on public.courses (group_id);
create index courses_updated_by_idx on public.courses (updated_by);
create index assessments_course_idx on public.assessments (course_id);
create index assessments_updated_by_idx on public.assessments (updated_by);
create index user_course_goals_course_idx on public.user_course_goals (course_id);
create index user_assessment_state_assessment_idx on public.user_assessment_state (assessment_id);

alter table public.profiles enable row level security;
alter table public.study_groups enable row level security;
alter table public.group_members enable row level security;
alter table public.group_invites enable row level security;
alter table public.courses enable row level security;
alter table public.assessments enable row level security;
alter table public.user_course_goals enable row level security;
alter table public.user_assessment_state enable row level security;
alter table public.study_capacity enable row level security;

revoke all on public.profiles, public.study_groups, public.group_members, public.group_invites,
  public.courses, public.assessments, public.user_course_goals, public.user_assessment_state,
  public.study_capacity from public, anon, authenticated;

grant select, insert on public.profiles to authenticated;
grant update (id, display_name) on public.profiles to authenticated;
grant select on public.study_groups, public.group_members to authenticated;
grant select, insert on public.courses, public.assessments to authenticated;
grant update (title, course_key, term, teacher_name, passing_score, grading_supported,
  grading_note, source_note, source_url) on public.courses to authenticated;
grant update (title, weight_bps, due_date, is_required, blocking_min_score,
  default_effort_minutes, source_note, source_url) on public.assessments to authenticated;
grant select, insert, update, delete on public.user_course_goals, public.user_assessment_state,
  public.study_capacity to authenticated;

create function private.is_group_member(p_group_id uuid, p_edit boolean default false)
returns boolean language sql stable security definer set search_path = ''
as $$
  select exists (
    select 1 from public.group_members m
    where m.group_id = p_group_id and m.user_id = (select auth.uid())
      and (not p_edit or m.role in ('owner', 'editor'))
  );
$$;
revoke all on function private.is_group_member(uuid, boolean) from public, anon;
grant execute on function private.is_group_member(uuid, boolean) to authenticated;

create policy profiles_select on public.profiles for select to authenticated using (id = (select auth.uid()));
create policy profiles_insert on public.profiles for insert to authenticated with check (id = (select auth.uid()));
create policy profiles_update on public.profiles for update to authenticated
  using (id = (select auth.uid())) with check (id = (select auth.uid()));

create policy groups_select on public.study_groups for select to authenticated using (private.is_group_member(id));
create policy members_select on public.group_members for select to authenticated using (private.is_group_member(group_id));

create policy courses_select on public.courses for select to authenticated using (private.is_group_member(group_id));
create policy courses_insert on public.courses for insert to authenticated with check (private.is_group_member(group_id, true));
create policy courses_update on public.courses for update to authenticated
  using (private.is_group_member(group_id, true)) with check (private.is_group_member(group_id, true));

create policy assessments_select on public.assessments for select to authenticated
  using (exists (select 1 from public.courses c where c.id = course_id));
create policy assessments_insert on public.assessments for insert to authenticated
  with check (exists (select 1 from public.courses c where c.id = course_id and private.is_group_member(c.group_id, true)));
create policy assessments_update on public.assessments for update to authenticated
  using (exists (select 1 from public.courses c where c.id = course_id and private.is_group_member(c.group_id, true)))
  with check (exists (select 1 from public.courses c where c.id = course_id and private.is_group_member(c.group_id, true)));

create policy goals_select on public.user_course_goals for select to authenticated
  using (user_id = (select auth.uid()) and exists (select 1 from public.courses c where c.id = course_id));
create policy goals_insert on public.user_course_goals for insert to authenticated
  with check (user_id = (select auth.uid()) and exists (select 1 from public.courses c where c.id = course_id));
create policy goals_update on public.user_course_goals for update to authenticated
  using (user_id = (select auth.uid()) and exists (select 1 from public.courses c where c.id = course_id))
  with check (user_id = (select auth.uid()) and exists (select 1 from public.courses c where c.id = course_id));
create policy goals_delete on public.user_course_goals for delete to authenticated
  using (user_id = (select auth.uid()) and exists (select 1 from public.courses c where c.id = course_id));

create policy states_select on public.user_assessment_state for select to authenticated
  using (user_id = (select auth.uid()) and exists (select 1 from public.assessments a where a.id = assessment_id));
create policy states_insert on public.user_assessment_state for insert to authenticated
  with check (user_id = (select auth.uid()) and exists (select 1 from public.assessments a where a.id = assessment_id));
create policy states_update on public.user_assessment_state for update to authenticated
  using (user_id = (select auth.uid()) and exists (select 1 from public.assessments a where a.id = assessment_id))
  with check (user_id = (select auth.uid()) and exists (select 1 from public.assessments a where a.id = assessment_id));
create policy states_delete on public.user_assessment_state for delete to authenticated
  using (user_id = (select auth.uid()) and exists (select 1 from public.assessments a where a.id = assessment_id));

create policy capacity_select on public.study_capacity for select to authenticated using (user_id = (select auth.uid()));
create policy capacity_insert on public.study_capacity for insert to authenticated with check (user_id = (select auth.uid()));
create policy capacity_update on public.study_capacity for update to authenticated
  using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()));
create policy capacity_delete on public.study_capacity for delete to authenticated using (user_id = (select auth.uid()));

create function private.stamp_structure()
returns trigger language plpgsql set search_path = ''
as $$
begin
  if auth.uid() is not null then
    new.updated_by := auth.uid();
    new.updated_at := now();
  end if;
  return new;
end;
$$;
revoke all on function private.stamp_structure() from public, anon, authenticated;
create trigger courses_stamp before insert or update on public.courses
  for each row execute function private.stamp_structure();
create trigger assessments_stamp before insert or update on public.assessments
  for each row execute function private.stamp_structure();

create function private.issue_invite(p_group_id uuid)
returns text language plpgsql set search_path = ''
as $$
declare
  token text := encode(extensions.gen_random_bytes(32), 'hex');
begin
  update public.group_invites set revoked_at = now()
    where group_id = p_group_id and revoked_at is null;
  insert into public.group_invites (group_id, token_hash, expires_at)
    values (p_group_id, extensions.digest(token, 'sha256'), now() + interval '7 days');
  return token;
end;
$$;
revoke all on function private.issue_invite(uuid) from public, anon, authenticated;

create function public.create_group(p_name text, p_academic_year text)
returns jsonb language plpgsql security definer set search_path = ''
as $$
declare
  actor uuid := auth.uid();
  created_group public.study_groups;
begin
  if actor is null then
    raise exception using errcode = '42501', message = 'Войдите в аккаунт';
  end if;
  insert into public.study_groups (name, academic_year, owner_id)
    values (btrim(p_name), btrim(p_academic_year), actor) returning * into created_group;
  insert into public.group_members (group_id, user_id, role)
    values (created_group.id, actor, 'owner');
  return jsonb_build_object('group', to_jsonb(created_group), 'invite_token', private.issue_invite(created_group.id));
end;
$$;

create function public.join_group(p_invite_token text)
returns jsonb language plpgsql security definer set search_path = ''
as $$
declare
  actor uuid := auth.uid();
  invite_group_id uuid;
  joined_group public.study_groups;
  membership public.group_members;
begin
  if actor is null then
    raise exception using errcode = '42501', message = 'Войдите в аккаунт';
  end if;
  if p_invite_token is null or btrim(p_invite_token) !~ '^[0-9a-f]{64}$' then
    raise exception using errcode = '22023', message = 'Приглашение недействительно или истекло';
  end if;
  select i.group_id into invite_group_id from public.group_invites i
    where i.token_hash = extensions.digest(btrim(p_invite_token), 'sha256')
      and i.revoked_at is null and i.expires_at > clock_timestamp()
    for share;
  if not found then
    raise exception using errcode = '22023', message = 'Приглашение недействительно или истекло';
  end if;
  insert into public.group_members (group_id, user_id, role)
    values (invite_group_id, actor, 'student') on conflict (group_id, user_id) do nothing;
  select * into strict joined_group from public.study_groups where id = invite_group_id;
  select * into strict membership from public.group_members where group_id = invite_group_id and user_id = actor;
  return jsonb_build_object('group', to_jsonb(joined_group), 'membership', to_jsonb(membership));
end;
$$;

create function public.rotate_invite(p_group_id uuid)
returns text language plpgsql security definer set search_path = ''
as $$
begin
  perform 1 from public.study_groups g where g.id = p_group_id and g.owner_id = auth.uid() for no key update;
  if not found then
    raise exception using errcode = '42501', message = 'Приглашение может обновить только владелец группы';
  end if;
  return private.issue_invite(p_group_id);
end;
$$;

revoke all on function public.create_group(text, text), public.join_group(text),
  public.rotate_invite(uuid) from public, anon;
grant execute on function public.create_group(text, text), public.join_group(text),
  public.rotate_invite(uuid) to authenticated;
