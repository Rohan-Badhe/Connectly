-- Connectly: call history in chat messages and push targets for message alerts.
-- Run this after 20261216000000_call_push.sql. It is safe to run again.

alter table public.messages
  add column if not exists kind text not null default 'text',
  add column if not exists call_video boolean,
  add column if not exists call_outcome text,
  add column if not exists call_duration_seconds integer;

do $$
begin
  if not exists (
    select 1 from pg_constraint where conname = 'messages_kind_check'
  ) then
    alter table public.messages
      add constraint messages_kind_check check (kind in ('text', 'call'));
  end if;

  if not exists (
    select 1 from pg_constraint where conname = 'messages_call_outcome_check'
  ) then
    alter table public.messages
      add constraint messages_call_outcome_check
      check (call_outcome is null or call_outcome in ('answered', 'missed', 'declined', 'canceled'));
  end if;

  if not exists (
    select 1 from pg_constraint where conname = 'messages_call_duration_check'
  ) then
    alter table public.messages
      add constraint messages_call_duration_check
      check (
        call_duration_seconds is null
        or (call_duration_seconds >= 0 and call_duration_seconds <= 86400)
      );
  end if;
end
$$;

-- Save one call log row in the conversation. The caller (sender) writes it when
-- the call ends, so both people see the same single entry in the chat history.
create or replace function public.log_call(
  p_conversation_id uuid,
  p_outcome text,
  p_video boolean default false,
  p_duration_seconds integer default 0
)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_uid uuid := auth.uid();
  v_outcome text := lower(btrim(coalesce(p_outcome, '')));
  v_video boolean := coalesce(p_video, false);
  v_duration integer := greatest(0, least(coalesce(p_duration_seconds, 0), 86400));
  v_label text := case when coalesce(p_video, false) then 'Video call' else 'Voice call' end;
  v_body text;
  v_id uuid := gen_random_uuid();
begin
  if v_uid is null then
    raise exception 'Not authenticated' using errcode = '28000';
  end if;

  if not public.is_conversation_member(p_conversation_id, v_uid) then
    raise exception 'You are not a member of this conversation' using errcode = '42501';
  end if;

  if v_outcome not in ('answered', 'missed', 'declined', 'canceled') then
    raise exception 'Invalid call outcome' using errcode = '22023';
  end if;

  if v_outcome = 'answered' then
    v_body := v_label || ' · ' || (v_duration / 60)::text || ':' || lpad((v_duration % 60)::text, 2, '0');
  elsif v_outcome = 'declined' then
    v_body := v_label || ' · Declined';
  elsif v_outcome = 'canceled' then
    v_body := v_label || ' · Canceled';
  else
    v_body := v_label || ' · No answer';
  end if;

  insert into public.messages (
    id,
    conversation_id,
    sender_id,
    body,
    client_id,
    kind,
    call_video,
    call_outcome,
    call_duration_seconds
  )
  values (
    v_id,
    p_conversation_id,
    v_uid,
    v_body,
    gen_random_uuid(),
    'call',
    v_video,
    v_outcome,
    case when v_outcome = 'answered' then v_duration else 0 end
  );

  return v_id;
end;
$$;

-- Call log rows are read-only. Keep edit_message and delete_message on text messages.
create or replace function public.edit_message(p_message_id uuid, p_body text)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_uid uuid := auth.uid();
  v_body text := btrim(coalesce(p_body, ''));
begin
  if v_uid is null then
    raise exception 'Not authenticated' using errcode = '28000';
  end if;

  if char_length(v_body) < 1 or char_length(v_body) > 4000 then
    raise exception 'Messages must be between 1 and 4000 characters' using errcode = '22023';
  end if;

  update public.messages
  set body = v_body, edited_at = now()
  where id = p_message_id
    and sender_id = v_uid
    and deleted_at is null
    and kind = 'text';

  if not found then
    raise exception 'Message not found or you cannot edit it' using errcode = '42501';
  end if;
end;
$$;

create or replace function public.delete_message(p_message_id uuid)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_uid uuid := auth.uid();
  v_sender uuid;
  v_kind text;
begin
  if v_uid is null then
    raise exception 'Not authenticated' using errcode = '28000';
  end if;

  select m.sender_id, m.kind into v_sender, v_kind
  from public.messages m
  where m.id = p_message_id
  for update;

  if not found then
    raise exception 'Message not found' using errcode = 'P0002';
  end if;

  if v_sender <> v_uid then
    raise exception 'You can only delete your own messages' using errcode = '42501';
  end if;

  if v_kind = 'call' then
    raise exception 'Call history cannot be deleted' using errcode = '42501';
  end if;

  update public.messages
  set body = '', deleted_at = now(), edited_at = null
  where id = p_message_id;

  delete from public.attachments where message_id = p_message_id;
end;
$$;

-- Push targets for new messages: every other member's saved devices.
create or replace function public.get_push_targets(p_conversation_id uuid)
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

  if not public.is_conversation_member(p_conversation_id, v_uid) then
    return;
  end if;

  return query
    select s.endpoint, s.p256dh, s.auth_key
    from public.conversation_members cm
    join public.push_subscriptions s on s.user_id = cm.user_id
    where cm.conversation_id = p_conversation_id
      and cm.user_id <> v_uid;
end;
$$;

-- The signed-in user's own devices. Used for the "Send test" button.
create or replace function public.get_my_push_targets()
returns table (endpoint text, p256dh text, auth_key text)
language sql
stable
security definer
set search_path = ''
as $$
  select s.endpoint, s.p256dh, s.auth_key
  from public.push_subscriptions s
  where s.user_id = auth.uid();
$$;

-- Remove one dead device subscription (the push service said it is gone).
-- Only the owner or someone who shares a conversation with the owner can prune it.
create or replace function public.prune_push_subscription(p_endpoint text)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_uid uuid := auth.uid();
  v_owner uuid;
  v_endpoint text := btrim(coalesce(p_endpoint, ''));
begin
  if v_uid is null then
    raise exception 'Not authenticated' using errcode = '28000';
  end if;

  select s.user_id into v_owner
  from public.push_subscriptions s
  where s.endpoint = v_endpoint;

  if v_owner is null then
    return;
  end if;

  if v_owner <> v_uid and not exists (
    select 1
    from public.conversation_members mine
    join public.conversation_members theirs
      on theirs.conversation_id = mine.conversation_id
    where mine.user_id = v_uid
      and theirs.user_id = v_owner
  ) then
    return;
  end if;

  delete from public.push_subscriptions where endpoint = v_endpoint;
end;
$$;

revoke all on function public.log_call(uuid, text, boolean, integer) from public;
revoke all on function public.get_push_targets(uuid) from public;
revoke all on function public.get_my_push_targets() from public;
revoke all on function public.prune_push_subscription(text) from public;

grant execute on function public.log_call(uuid, text, boolean, integer) to authenticated;
grant execute on function public.get_push_targets(uuid) to authenticated;
grant execute on function public.get_my_push_targets() to authenticated;
grant execute on function public.prune_push_subscription(text) to authenticated;

notify pgrst, 'reload schema';
