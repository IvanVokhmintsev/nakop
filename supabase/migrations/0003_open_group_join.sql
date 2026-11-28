-- Open group join without invite tokens; free metadata edits for owner/editor.
-- Additive migration: drop invite RPCs/table, replace create/join, add update_group.

drop function if exists public.rotate_invite(uuid);
drop function if exists public.join_group(text);
drop function if exists public.create_group(text, text);
drop function if exists private.issue_invite(uuid);

drop table if exists public.group_invites;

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
  if p_name is null or btrim(p_name) = '' or char_length(btrim(p_name)) > 120 then
    raise exception using errcode = '22023', message = 'Проверьте введённые данные';
  end if;
  if p_academic_year is null or btrim(p_academic_year) !~ '^\d{4}/\d{4}$' then
    raise exception using errcode = '22023', message = 'Выберите учебный год';
  end if;
  insert into public.study_groups (name, academic_year, owner_id)
    values (btrim(p_name), btrim(p_academic_year), actor) returning * into created_group;
  insert into public.group_members (group_id, user_id, role)
    values (created_group.id, actor, 'owner');
  return jsonb_build_object('group', to_jsonb(created_group));
end;
$$;

create function public.join_group(p_group_id uuid)
returns jsonb language plpgsql security definer set search_path = ''
as $$
declare
  actor uuid := auth.uid();
  joined_group public.study_groups;
  membership public.group_members;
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
  return jsonb_build_object('group', to_jsonb(joined_group), 'membership', to_jsonb(membership));
end;
$$;

create function public.update_group(p_group_id uuid, p_name text, p_academic_year text)
returns jsonb language plpgsql security definer set search_path = ''
as $$
declare
  actor uuid := auth.uid();
  updated_group public.study_groups;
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
  if p_academic_year is null or btrim(p_academic_year) !~ '^\d{4}/\d{4}$' then
    raise exception using errcode = '22023', message = 'Выберите учебный год';
  end if;
  update public.study_groups
    set name = btrim(p_name), academic_year = btrim(p_academic_year)
    where id = p_group_id
    returning * into updated_group;
  if not found then
    raise exception using errcode = '22023', message = 'Группа не найдена';
  end if;
  return jsonb_build_object('group', to_jsonb(updated_group));
end;
$$;

revoke all on function public.create_group(text, text), public.join_group(uuid),
  public.update_group(uuid, text, text) from public, anon;
grant execute on function public.create_group(text, text), public.join_group(uuid),
  public.update_group(uuid, text, text) to authenticated;

-- Catalog: any signed-in user can see groups to join them.
drop policy if exists groups_select on public.study_groups;
create policy groups_select on public.study_groups for select to authenticated using (true);
