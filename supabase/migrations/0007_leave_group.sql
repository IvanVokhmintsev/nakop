-- Allow a member to leave a study group. If the sole owner leaves and others
-- remain, ownership transfers to the earliest remaining member.

create function public.leave_group(p_group_id uuid)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  actor uuid := auth.uid();
  membership public.group_members;
  successor public.group_members;
begin
  if actor is null then
    raise exception using errcode = '42501', message = 'Войдите в аккаунт';
  end if;
  if p_group_id is null then
    raise exception using errcode = '22023', message = 'Группа не найдена';
  end if;

  select * into membership
  from public.group_members
  where group_id = p_group_id and user_id = actor
  for update;
  if not found then
    raise exception using errcode = '42501', message = 'Вы не состоите в этой группе';
  end if;

  delete from public.group_members
  where group_id = p_group_id and user_id = actor;

  if membership.role = 'owner'
     and not exists (
       select 1 from public.group_members
       where group_id = p_group_id and role = 'owner'
     )
     and exists (
       select 1 from public.group_members where group_id = p_group_id
     )
  then
    select * into successor
    from public.group_members
    where group_id = p_group_id
    order by joined_at asc, user_id asc
    limit 1
    for update;
    update public.group_members
      set role = 'owner'
      where group_id = successor.group_id and user_id = successor.user_id;
    update public.study_groups
      set owner_id = successor.user_id
      where id = p_group_id;
  end if;
end;
$$;

revoke all on function public.leave_group(uuid) from public, anon;
grant execute on function public.leave_group(uuid) to authenticated;
