-- Connectly: Web Push subscriptions for call notifications.
-- Run this after 20261215000000_connectly_init.sql. It is safe to run again.

create table if not exists public.push_subscriptions (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.profiles(id) on delete cascade,
  endpoint text not null unique check (char_length(endpoint) between 10 and 2048),
  p256dh text not null check (char_length(p256dh) between 10 and 255),
  auth_key text not null check (char_length(auth_key) between 10 and 255),
  user_agent text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists push_subscriptions_user_idx
  on public.push_subscriptions (user_id);

drop trigger if exists set_push_subscriptions_updated_at on public.push_subscriptions;
create trigger set_push_subscriptions_updated_at
  before update on public.push_subscriptions
  for each row execute function public.set_updated_at();

alter table public.push_subscriptions enable row level security;

-- No direct table access. Only the SECURITY DEFINER RPCs below touch this table.
revoke all on public.push_subscriptions from public, anon, authenticated;

-- Save or move this browser's push subscription to the signed-in user.
create or replace function public.save_push_subscription(
  p_endpoint text,
  p_p256dh text,
  p_auth_key text,
  p_user_agent text default null
)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_uid uuid := auth.uid();
  v_endpoint text := btrim(coalesce(p_endpoint, ''));
  v_p256dh text := btrim(coalesce(p_p256dh, ''));
  v_auth_key text := btrim(coalesce(p_auth_key, ''));
begin
  if v_uid is null then
    raise exception 'Not authenticated' using errcode = '28000';
  end if;

  if char_length(v_endpoint) < 10 or char_length(v_endpoint) > 2048 then
    raise exception 'Invalid subscription endpoint' using errcode = '22023';
  end if;

  if char_length(v_p256dh) < 10 or char_length(v_p256dh) > 255
     or char_length(v_auth_key) < 10 or char_length(v_auth_key) > 255 then
    raise exception 'Invalid subscription keys' using errcode = '22023';
  end if;

  insert into public.push_subscriptions (user_id, endpoint, p256dh, auth_key, user_agent)
  values (v_uid, v_endpoint, v_p256dh, v_auth_key, left(coalesce(p_user_agent, ''), 300))
  on conflict (endpoint) do update
    set user_id = excluded.user_id,
        p256dh = excluded.p256dh,
        auth_key = excluded.auth_key,
        user_agent = excluded.user_agent,
        updated_at = now();
end;
$$;

-- Remove this user's subscription for one browser endpoint.
create or replace function public.delete_push_subscription(p_endpoint text)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_uid uuid := auth.uid();
begin
  if v_uid is null then
    raise exception 'Not authenticated' using errcode = '28000';
  end if;

  delete from public.push_subscriptions
  where endpoint = btrim(coalesce(p_endpoint, ''))
    and user_id = v_uid;
end;
$$;

-- Push targets for a callee. Only works when the caller shares a direct chat
-- with the callee, so nobody can push random accounts.
create or replace function public.get_call_push_targets(p_callee_id uuid)
returns table (endpoint text, p256dh text, auth_key text)
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_uid uuid := auth.uid();
begin
  if v_uid is null then
    raise exception 'Not authenticated' using errcode = '28000';
  end if;

  if p_callee_id is null or p_callee_id = v_uid then
    return;
  end if;

  if not exists (
    select 1
    from public.conversation_members mine
    join public.conversation_members theirs
      on theirs.conversation_id = mine.conversation_id
    join public.conversations c
      on c.id = mine.conversation_id
    where mine.user_id = v_uid
      and theirs.user_id = p_callee_id
      and c.kind = 'direct'
  ) then
    return;
  end if;

  return query
    select s.endpoint, s.p256dh, s.auth_key
    from public.push_subscriptions s
    where s.user_id = p_callee_id;
end;
$$;

revoke all on function public.save_push_subscription(text, text, text, text) from public;
revoke all on function public.delete_push_subscription(text) from public;
revoke all on function public.get_call_push_targets(uuid) from public;

grant execute on function public.save_push_subscription(text, text, text, text) to authenticated;
grant execute on function public.delete_push_subscription(text) to authenticated;
grant execute on function public.get_call_push_targets(uuid) to authenticated;
