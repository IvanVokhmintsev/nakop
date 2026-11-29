-- Personal iCalendar feed token for Apple Calendar / Yandex / Google subscription.
-- Only the token hash is stored; plaintext is returned on create/rotate.

create table public.calendar_feed_tokens (
  user_id uuid primary key references auth.users (id) on delete cascade,
  token_hash bytea not null unique check (octet_length(token_hash) = 32),
  created_at timestamptz not null default now(),
  rotated_at timestamptz not null default now()
);

comment on table public.calendar_feed_tokens is
  'Owner-only calendar subscription secrets; store sha256 hashes only.';

alter table public.calendar_feed_tokens enable row level security;

revoke all on public.calendar_feed_tokens from public, anon, authenticated;

-- No direct table access for clients: manage only via SECURITY DEFINER RPCs.
-- Defense-in-depth policies still deny by default if grants are added later.
create policy calendar_feed_tokens_deny_all on public.calendar_feed_tokens
  for all to authenticated
  using (false)
  with check (false);

create function private.new_calendar_feed_token()
returns text
language plpgsql
set search_path = ''
as $$
begin
  return encode(extensions.gen_random_bytes(32), 'hex');
end;
$$;

revoke all on function private.new_calendar_feed_token() from public, anon, authenticated;

-- Create a feed token if missing; does not reveal an existing secret.
create function public.ensure_calendar_feed_token()
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  actor uuid := auth.uid();
  token text;
begin
  if actor is null then
    raise exception using errcode = '42501', message = 'Войдите в аккаунт';
  end if;

  if exists (
    select 1 from public.calendar_feed_tokens where user_id = actor
  ) then
    return jsonb_build_object('created', false, 'token', null);
  end if;

  token := private.new_calendar_feed_token();
  insert into public.calendar_feed_tokens (user_id, token_hash)
  values (actor, extensions.digest(token, 'sha256'));

  return jsonb_build_object('created', true, 'token', token);
end;
$$;

revoke all on function public.ensure_calendar_feed_token() from public, anon;
grant execute on function public.ensure_calendar_feed_token() to authenticated;

-- Always issue a new token (invalidates previous subscription URLs).
create function public.rotate_calendar_feed_token()
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  actor uuid := auth.uid();
  token text;
begin
  if actor is null then
    raise exception using errcode = '42501', message = 'Войдите в аккаунт';
  end if;

  token := private.new_calendar_feed_token();
  insert into public.calendar_feed_tokens (user_id, token_hash, created_at, rotated_at)
  values (actor, extensions.digest(token, 'sha256'), now(), now())
  on conflict (user_id) do update
    set token_hash = excluded.token_hash,
        rotated_at = now();

  return jsonb_build_object('created', true, 'token', token);
end;
$$;

revoke all on function public.rotate_calendar_feed_token() from public, anon;
grant execute on function public.rotate_calendar_feed_token() to authenticated;

-- Feed rows for Edge Function (service_role). Auth is the secret token, not JWT.
create function public.calendar_feed_deadlines(p_token text)
returns table (
  assessment_id uuid,
  title text,
  due_date date,
  course_id uuid,
  course_title text,
  group_id uuid,
  group_name text
)
language plpgsql
security definer
set search_path = ''
as $$
declare
  feed_user uuid;
  normalized text := lower(btrim(coalesce(p_token, '')));
begin
  if normalized !~ '^[0-9a-f]{64}$' then
    raise exception using errcode = '42501', message = 'Недействительная ссылка календаря';
  end if;

  select t.user_id into feed_user
  from public.calendar_feed_tokens t
  where t.token_hash = extensions.digest(normalized, 'sha256');

  if feed_user is null then
    raise exception using errcode = '42501', message = 'Недействительная ссылка календаря';
  end if;

  return query
  select
    a.id,
    a.title,
    d.due_date,
    c.id,
    c.title,
    g.id,
    g.name
  from public.group_members gm
  join public.study_groups g on g.id = gm.group_id
  join public.courses c on c.group_id = gm.group_id
  join public.assessments a on a.course_id = c.id and a.parent_id is null
  join public.assessment_deadlines ad
    on ad.assessment_id = a.id and ad.role = 'primary'
  join public.deadlines d on d.id = ad.deadline_id
  where gm.user_id = feed_user
  order by d.due_date asc, a.title asc, a.id asc;
end;
$$;

revoke all on function public.calendar_feed_deadlines(text) from public, anon, authenticated;
grant execute on function public.calendar_feed_deadlines(text) to service_role;
