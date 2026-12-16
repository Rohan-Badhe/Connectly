-- ============================================================================
-- Connectly - initial database schema
-- Run this file once in the Supabase SQL Editor, or apply it with the Supabase CLI.
--
-- Security model:
--   * Every table in public has Row Level Security enabled.
--   * Conversation membership, message writes, edits, deletes and read state go
--     through SECURITY DEFINER functions that check auth.uid() themselves.
--   * Clients can read their own conversations, insert/delete their own
--     reactions and update their own profile. They cannot write messages or
--     membership rows directly.
-- ============================================================================

create extension if not exists pgcrypto;

-- ----------------------------------------------------------------------------
-- Types
-- ----------------------------------------------------------------------------
do $$
begin
  create type public.conversation_kind as enum ('direct', 'group');
exception
  when duplicate_object then null;
end
$$;

do $$
begin
  create type public.conversation_summary as (
    id uuid,
    kind public.conversation_kind,
    title text,
    created_by uuid,
    updated_at timestamptz,
    last_read_at timestamptz,
    last_message_id uuid,
    last_message_body text,
    last_message_sender_id uuid,
    last_message_at timestamptz,
    last_message_deleted_at timestamptz,
    last_message_sender_name text,
    last_message_attachment_count bigint,
    unread_count bigint
  );
exception
  when duplicate_object then null;
end
$$;

-- ----------------------------------------------------------------------------
-- Tables
-- ----------------------------------------------------------------------------
create table if not exists public.profiles (
  id uuid primary key references auth.users (id) on delete cascade,
  username text not null,
  display_name text not null,
  avatar_url text,
  bio text not null default '',
  last_seen_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint profiles_username_format check (username ~ '^[a-z0-9_]{3,24}$'),
  constraint profiles_display_name_length check (char_length(display_name) between 1 and 60),
  constraint profiles_bio_length check (char_length(bio) <= 160)
);

create unique index if not exists profiles_username_lower_idx
  on public.profiles (lower(username));

create table if not exists public.conversations (
  id uuid primary key default gen_random_uuid(),
  kind public.conversation_kind not null,
  title text,
  direct_key text unique,
  created_by uuid not null references public.profiles (id) on delete cascade,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint conversations_title_length check (title is null or char_length(title) between 1 and 80),
  constraint conversations_direct_key check (
    (kind = 'direct' and direct_key is not null)
    or (kind = 'group' and direct_key is null)
  )
);

create table if not exists public.conversation_members (
  conversation_id uuid not null references public.conversations (id) on delete cascade,
  user_id uuid not null references public.profiles (id) on delete cascade,
  role text not null default 'member' check (role in ('owner', 'admin', 'member')),
  joined_at timestamptz not null default now(),
  last_read_at timestamptz not null default now(),
  primary key (conversation_id, user_id)
);

create index if not exists conversation_members_user_idx
  on public.conversation_members (user_id);

create table if not exists public.messages (
  id uuid primary key default gen_random_uuid(),
  conversation_id uuid not null references public.conversations (id) on delete cascade,
  sender_id uuid not null references public.profiles (id) on delete cascade,
  body text not null default '',
  reply_to_id uuid references public.messages (id) on delete set null,
  client_id uuid not null default gen_random_uuid(),
  created_at timestamptz not null default now(),
  edited_at timestamptz,
  deleted_at timestamptz,
  constraint messages_body_length check (char_length(body) <= 4000),
  constraint messages_sender_client_unique unique (sender_id, client_id)
);

create index if not exists messages_conversation_created_idx
  on public.messages (conversation_id, created_at desc);

create index if not exists messages_reply_idx
  on public.messages (reply_to_id);

create table if not exists public.attachments (
  id uuid primary key default gen_random_uuid(),
  message_id uuid not null references public.messages (id) on delete cascade,
  uploader_id uuid not null references public.profiles (id) on delete cascade,
  storage_path text not null unique,
  file_name text not null,
  mime_type text not null,
  size_bytes bigint not null check (size_bytes > 0 and size_bytes <= 10485760),
  created_at timestamptz not null default now()
);

create index if not exists attachments_message_idx
  on public.attachments (message_id);

create table if not exists public.message_reactions (
  message_id uuid not null references public.messages (id) on delete cascade,
  user_id uuid not null references public.profiles (id) on delete cascade,
  emoji text not null check (char_length(emoji) between 1 and 8),
  created_at timestamptz not null default now(),
  primary key (message_id, user_id, emoji)
);

-- ----------------------------------------------------------------------------
-- Helper functions
-- ----------------------------------------------------------------------------
create or replace function public.is_conversation_member(p_conversation_id uuid, p_user_id uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1
    from public.conversation_members cm
    where cm.conversation_id = p_conversation_id
      and cm.user_id = p_user_id
  );
$$;

create or replace function public.is_conversation_admin(p_conversation_id uuid, p_user_id uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1
    from public.conversation_members cm
    where cm.conversation_id = p_conversation_id
      and cm.user_id = p_user_id
      and cm.role in ('owner', 'admin')
  );
$$;

create or replace function public.can_access_message(p_message_id uuid, p_user_id uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1
    from public.messages m
    join public.conversation_members cm on cm.conversation_id = m.conversation_id
    where m.id = p_message_id
      and cm.user_id = p_user_id
  );
$$;

-- Storage object names are "<conversation_id>/<message_id>/<file>". Compare the
-- first folder as text so a malformed object name cannot cause a cast error.
create or replace function public.can_access_conversation_path(p_name text, p_user_id uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1
    from public.conversation_members cm
    where split_part(p_name, '/', 1) = cm.conversation_id::text
      and cm.user_id = p_user_id
  );
$$;

-- ----------------------------------------------------------------------------
-- Triggers
-- ----------------------------------------------------------------------------
create or replace function public.set_updated_at()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  new.updated_at = now();
  return new;
end;
$$;

drop trigger if exists profiles_set_updated_at on public.profiles;
create trigger profiles_set_updated_at
  before update on public.profiles
  for each row execute function public.set_updated_at();

drop trigger if exists conversations_set_updated_at on public.conversations;
create trigger conversations_set_updated_at
  before update on public.conversations
  for each row execute function public.set_updated_at();

create or replace function public.touch_conversation_on_message()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  update public.conversations
  set updated_at = now()
  where id = new.conversation_id;
  return new;
end;
$$;

drop trigger if exists messages_touch_conversation on public.messages;
create trigger messages_touch_conversation
  after insert on public.messages
  for each row execute function public.touch_conversation_on_message();

create or replace function public.validate_message_reply()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if new.reply_to_id is not null and not exists (
    select 1
    from public.messages m
    where m.id = new.reply_to_id
      and m.conversation_id = new.conversation_id
  ) then
    raise exception 'Reply target not found in this conversation' using errcode = '22023';
  end if;
  return new;
end;
$$;

drop trigger if exists messages_validate_reply on public.messages;
create trigger messages_validate_reply
  before insert or update of reply_to_id, conversation_id on public.messages
  for each row execute function public.validate_message_reply();

-- Create a profile for each new auth user. The signup form passes display_name
-- and username in raw_user_meta_data. A fallback keeps the trigger safe for
-- other signup paths too.
create or replace function public.handle_new_user()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_base text;
  v_candidate text;
  v_display text;
  v_suffix integer := 0;
begin
  v_display := btrim(coalesce(new.raw_user_meta_data ->> 'display_name', ''));
  if char_length(v_display) < 1 then
    v_display := 'New member';
  end if;
  v_display := left(v_display, 60);

  v_base := lower(coalesce(nullif(btrim(new.raw_user_meta_data ->> 'username'), ''), split_part(coalesce(new.email, 'user'), '@', 1)));
  v_base := regexp_replace(v_base, '[^a-z0-9_]', '_', 'g');
  v_base := btrim(v_base, '_');
  if char_length(v_base) < 3 then
    v_base := 'user_' || substr(replace(new.id::text, '-', ''), 1, 8);
  end if;
  v_base := left(v_base, 24);
  v_candidate := v_base;

  loop
    begin
      insert into public.profiles (id, username, display_name, avatar_url)
      values (
        new.id,
        v_candidate,
        v_display,
        nullif(new.raw_user_meta_data ->> 'avatar_url', '')
      );
      exit;
    exception
      when unique_violation then
        v_suffix := v_suffix + 1;
        if v_suffix > 20 then
          raise;
        end if;
        v_candidate := left(v_base, 14) || '_' || substr(replace(new.id::text, '-', ''), 1, 4) || v_suffix::text;
    end;
  end loop;

  return new;
end;
$$;

drop trigger if exists on_auth_user_created on auth.users;
create trigger on_auth_user_created
  after insert on auth.users
  for each row execute function public.handle_new_user();

-- ----------------------------------------------------------------------------
-- RPC: send, edit and delete messages
-- ----------------------------------------------------------------------------
create or replace function public.send_message(
  p_id uuid,
  p_conversation_id uuid,
  p_client_id uuid,
  p_body text default '',
  p_reply_to_id uuid default null,
  p_attachments jsonb default '[]'::jsonb
)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_uid uuid := auth.uid();
  v_body text := coalesce(p_body, '');
  v_att jsonb;
  v_message_id uuid;
  v_path text;
  v_size bigint;
begin
  if v_uid is null then
    raise exception 'Not authenticated' using errcode = '28000';
  end if;

  if not public.is_conversation_member(p_conversation_id, v_uid) then
    raise exception 'You are not a member of this conversation' using errcode = '42501';
  end if;

  if char_length(v_body) > 4000 then
    raise exception 'Messages can be at most 4000 characters' using errcode = '22023';
  end if;

  if jsonb_typeof(coalesce(p_attachments, '[]'::jsonb)) <> 'array' then
    raise exception 'Attachments must be an array' using errcode = '22023';
  end if;

  if btrim(v_body) = '' and jsonb_array_length(coalesce(p_attachments, '[]'::jsonb)) = 0 then
    raise exception 'Write a message or attach a file' using errcode = '22023';
  end if;

  if jsonb_array_length(coalesce(p_attachments, '[]'::jsonb)) > 4 then
    raise exception 'A message can have at most 4 attachments' using errcode = '22023';
  end if;

  if p_reply_to_id is not null and not exists (
    select 1
    from public.messages m
    where m.id = p_reply_to_id
      and m.conversation_id = p_conversation_id
  ) then
    raise exception 'Reply target not found in this conversation' using errcode = '22023';
  end if;

  insert into public.messages (id, conversation_id, sender_id, body, reply_to_id, client_id)
  values (p_id, p_conversation_id, v_uid, v_body, p_reply_to_id, p_client_id)
  on conflict (sender_id, client_id) do nothing;

  if not found then
    select m.id into v_message_id
    from public.messages m
    where m.sender_id = v_uid
      and m.client_id = p_client_id;
    return v_message_id;
  end if;

  for v_att in
    select value from jsonb_array_elements(coalesce(p_attachments, '[]'::jsonb))
  loop
    v_path := coalesce(v_att ->> 'storage_path', '');
    if left(v_path, char_length(p_conversation_id::text) + 1) <> p_conversation_id::text || '/' then
      raise exception 'Invalid attachment path' using errcode = '22023';
    end if;

    v_size := coalesce((v_att ->> 'size_bytes')::bigint, 0);
    if v_size <= 0 or v_size > 10485760 then
      raise exception 'Invalid attachment size' using errcode = '22023';
    end if;

    insert into public.attachments (message_id, uploader_id, storage_path, file_name, mime_type, size_bytes)
    values (
      p_id,
      v_uid,
      v_path,
      left(coalesce(nullif(btrim(v_att ->> 'file_name'), ''), 'file'), 255),
      left(coalesce(nullif(btrim(v_att ->> 'mime_type'), ''), 'application/octet-stream'), 127),
      v_size
    );
  end loop;

  return p_id;
end;
$$;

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
    and deleted_at is null;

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
begin
  if v_uid is null then
    raise exception 'Not authenticated' using errcode = '28000';
  end if;

  select m.sender_id into v_sender
  from public.messages m
  where m.id = p_message_id
  for update;

  if not found then
    raise exception 'Message not found' using errcode = 'P0002';
  end if;

  if v_sender <> v_uid then
    raise exception 'You can only delete your own messages' using errcode = '42501';
  end if;

  update public.messages
  set body = '', deleted_at = now(), edited_at = null
  where id = p_message_id;

  delete from public.attachments where message_id = p_message_id;
end;
$$;

-- ----------------------------------------------------------------------------
-- RPC: conversations and membership
-- ----------------------------------------------------------------------------
create or replace function public.create_direct_conversation(p_user_id uuid)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_uid uuid := auth.uid();
  v_key text;
  v_id uuid;
begin
  if v_uid is null then
    raise exception 'Not authenticated' using errcode = '28000';
  end if;

  if p_user_id is null or p_user_id = v_uid then
    raise exception 'Choose another person' using errcode = '22023';
  end if;

  if not exists (select 1 from public.profiles p where p.id = p_user_id) then
    raise exception 'That person no longer exists' using errcode = 'P0002';
  end if;

  v_key := least(v_uid::text, p_user_id::text) || ':' || greatest(v_uid::text, p_user_id::text);

  select c.id into v_id from public.conversations c where c.direct_key = v_key;

  if v_id is null then
    insert into public.conversations (kind, title, direct_key, created_by)
    values ('direct', null, v_key, v_uid)
    on conflict (direct_key) do update set direct_key = excluded.direct_key
    returning id into v_id;
  end if;

  insert into public.conversation_members (conversation_id, user_id, role)
  values (v_id, v_uid, 'member'), (v_id, p_user_id, 'member')
  on conflict (conversation_id, user_id) do nothing;

  return v_id;
end;
$$;

create or replace function public.create_group_conversation(
  p_title text,
  p_member_ids uuid[] default '{}'::uuid[]
)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_uid uuid := auth.uid();
  v_title text := btrim(coalesce(p_title, ''));
  v_id uuid;
  v_member uuid;
  v_count integer := 1;
begin
  if v_uid is null then
    raise exception 'Not authenticated' using errcode = '28000';
  end if;

  if char_length(v_title) < 1 or char_length(v_title) > 80 then
    raise exception 'Group names must be between 1 and 80 characters' using errcode = '22023';
  end if;

  insert into public.conversations (kind, title, created_by)
  values ('group', v_title, v_uid)
  returning id into v_id;

  insert into public.conversation_members (conversation_id, user_id, role)
  values (v_id, v_uid, 'owner');

  for v_member in
    select distinct x
    from unnest(coalesce(p_member_ids, '{}'::uuid[])) as x
    where x <> v_uid
  loop
    if exists (select 1 from public.profiles p where p.id = v_member) then
      insert into public.conversation_members (conversation_id, user_id, role)
      values (v_id, v_member, 'member')
      on conflict (conversation_id, user_id) do nothing;
      v_count := v_count + 1;
    end if;
  end loop;

  if v_count < 2 then
    raise exception 'Add at least one other person to the group' using errcode = '22023';
  end if;

  return v_id;
end;
$$;

create or replace function public.add_conversation_members(
  p_conversation_id uuid,
  p_user_ids uuid[]
)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_uid uuid := auth.uid();
  v_kind public.conversation_kind;
  v_member uuid;
begin
  if v_uid is null then
    raise exception 'Not authenticated' using errcode = '28000';
  end if;

  select c.kind into v_kind
  from public.conversations c
  where c.id = p_conversation_id;

  if not found then
    raise exception 'Conversation not found' using errcode = 'P0002';
  end if;

  if v_kind <> 'group' then
    raise exception 'People can only be added to group conversations' using errcode = '22023';
  end if;

  if not public.is_conversation_admin(p_conversation_id, v_uid) then
    raise exception 'Only group hosts can add people' using errcode = '42501';
  end if;

  for v_member in
    select distinct x
    from unnest(coalesce(p_user_ids, '{}'::uuid[])) as x
  loop
    if exists (select 1 from public.profiles p where p.id = v_member) then
      insert into public.conversation_members (conversation_id, user_id, role)
      values (p_conversation_id, v_member, 'member')
      on conflict (conversation_id, user_id) do nothing;
    end if;
  end loop;
end;
$$;

create or replace function public.leave_conversation(p_conversation_id uuid)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_uid uuid := auth.uid();
  v_role text;
  v_next_owner uuid;
begin
  if v_uid is null then
    raise exception 'Not authenticated' using errcode = '28000';
  end if;

  select cm.role into v_role
  from public.conversation_members cm
  where cm.conversation_id = p_conversation_id
    and cm.user_id = v_uid
  for update;

  if not found then
    raise exception 'You are not a member of this conversation' using errcode = '42501';
  end if;

  delete from public.conversation_members cm
  where cm.conversation_id = p_conversation_id
    and cm.user_id = v_uid;

  if not exists (
    select 1 from public.conversation_members cm
    where cm.conversation_id = p_conversation_id
  ) then
    delete from public.conversations c where c.id = p_conversation_id;
    return;
  end if;

  if v_role = 'owner' then
    select cm.user_id into v_next_owner
    from public.conversation_members cm
    where cm.conversation_id = p_conversation_id
    order by cm.joined_at asc, cm.user_id asc
    limit 1;

    update public.conversation_members cm
    set role = 'owner'
    where cm.conversation_id = p_conversation_id
      and cm.user_id = v_next_owner;
  end if;
end;
$$;

create or replace function public.mark_conversation_read(p_conversation_id uuid)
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

  update public.conversation_members cm
  set last_read_at = now()
  where cm.conversation_id = p_conversation_id
    and cm.user_id = v_uid
    and exists (
      select 1
      from public.messages m
      where m.conversation_id = p_conversation_id
        and m.sender_id <> v_uid
        and m.created_at > cm.last_read_at
        and m.deleted_at is null
    );
end;
$$;

create or replace function public.get_my_conversations()
returns setof public.conversation_summary
language sql
stable
security definer
set search_path = ''
as $$
  select
    c.id,
    c.kind,
    c.title,
    c.created_by,
    c.updated_at,
    cm.last_read_at,
    lm.id as last_message_id,
    lm.body as last_message_body,
    lm.sender_id as last_message_sender_id,
    lm.created_at as last_message_at,
    lm.deleted_at as last_message_deleted_at,
    sp.display_name as last_message_sender_name,
    coalesce((
      select count(*)
      from public.attachments a
      where a.message_id = lm.id
    ), 0)::bigint as last_message_attachment_count,
    coalesce((
      select count(*)
      from public.messages m2
      where m2.conversation_id = c.id
        and m2.sender_id <> auth.uid()
        and m2.created_at > cm.last_read_at
        and m2.deleted_at is null
    ), 0)::bigint as unread_count
  from public.conversation_members cm
  join public.conversations c on c.id = cm.conversation_id
  left join lateral (
    select m.id, m.body, m.sender_id, m.created_at, m.deleted_at
    from public.messages m
    where m.conversation_id = c.id
    order by m.created_at desc
    limit 1
  ) lm on true
  left join public.profiles sp on sp.id = lm.sender_id
  where cm.user_id = auth.uid()
  order by coalesce(lm.created_at, c.created_at) desc;
$$;

-- ----------------------------------------------------------------------------
-- Row Level Security
-- ----------------------------------------------------------------------------
alter table public.profiles enable row level security;
alter table public.conversations enable row level security;
alter table public.conversation_members enable row level security;
alter table public.messages enable row level security;
alter table public.attachments enable row level security;
alter table public.message_reactions enable row level security;

-- Profiles: signed-in users can discover people; only the owner can edit.
drop policy if exists "Profiles are readable by signed-in users" on public.profiles;
create policy "Profiles are readable by signed-in users"
  on public.profiles for select
  to authenticated
  using (true);

drop policy if exists "Users can update their own profile" on public.profiles;
create policy "Users can update their own profile"
  on public.profiles for update
  to authenticated
  using (auth.uid() = id)
  with check (auth.uid() = id);

-- Conversations: members can read. All writes go through RPCs.
drop policy if exists "Members can read conversations" on public.conversations;
create policy "Members can read conversations"
  on public.conversations for select
  to authenticated
  using (public.is_conversation_member(id, auth.uid()));

-- Membership: members can see who is in their conversations. All writes go through RPCs.
drop policy if exists "Members can read conversation membership" on public.conversation_members;
create policy "Members can read conversation membership"
  on public.conversation_members for select
  to authenticated
  using (public.is_conversation_member(conversation_id, auth.uid()));

-- Messages: members can read. All writes go through send/edit/delete RPCs.
drop policy if exists "Members can read messages" on public.messages;
create policy "Members can read messages"
  on public.messages for select
  to authenticated
  using (public.is_conversation_member(conversation_id, auth.uid()));

-- Attachments: metadata is readable by conversation members. Writes happen in send_message.
drop policy if exists "Members can read attachments" on public.attachments;
create policy "Members can read attachments"
  on public.attachments for select
  to authenticated
  using (public.can_access_message(message_id, auth.uid()));

-- Reactions: members can add and remove their own reactions.
drop policy if exists "Members can read reactions" on public.message_reactions;
create policy "Members can read reactions"
  on public.message_reactions for select
  to authenticated
  using (public.can_access_message(message_id, auth.uid()));

drop policy if exists "Members can add their own reactions" on public.message_reactions;
create policy "Members can add their own reactions"
  on public.message_reactions for insert
  to authenticated
  with check (
    user_id = auth.uid()
    and public.can_access_message(message_id, auth.uid())
  );

drop policy if exists "Users can remove their own reactions" on public.message_reactions;
create policy "Users can remove their own reactions"
  on public.message_reactions for delete
  to authenticated
  using (
    user_id = auth.uid()
    and public.can_access_message(message_id, auth.uid())
  );

-- ----------------------------------------------------------------------------
-- Function permissions
-- ----------------------------------------------------------------------------
revoke all on function public.is_conversation_member(uuid, uuid) from public;
revoke all on function public.is_conversation_admin(uuid, uuid) from public;
revoke all on function public.can_access_message(uuid, uuid) from public;
revoke all on function public.can_access_conversation_path(text, uuid) from public;

grant execute on function public.is_conversation_member(uuid, uuid) to authenticated;
grant execute on function public.is_conversation_admin(uuid, uuid) to authenticated;
grant execute on function public.can_access_message(uuid, uuid) to authenticated;
grant execute on function public.can_access_conversation_path(text, uuid) to authenticated;

revoke all on function public.send_message(uuid, uuid, uuid, text, uuid, jsonb) from public;
revoke all on function public.edit_message(uuid, text) from public;
revoke all on function public.delete_message(uuid) from public;
revoke all on function public.create_direct_conversation(uuid) from public;
revoke all on function public.create_group_conversation(text, uuid[]) from public;
revoke all on function public.add_conversation_members(uuid, uuid[]) from public;
revoke all on function public.leave_conversation(uuid) from public;
revoke all on function public.mark_conversation_read(uuid) from public;
revoke all on function public.get_my_conversations() from public;

grant execute on function public.send_message(uuid, uuid, uuid, text, uuid, jsonb) to authenticated;
grant execute on function public.edit_message(uuid, text) to authenticated;
grant execute on function public.delete_message(uuid) to authenticated;
grant execute on function public.create_direct_conversation(uuid) to authenticated;
grant execute on function public.create_group_conversation(text, uuid[]) to authenticated;
grant execute on function public.add_conversation_members(uuid, uuid[]) to authenticated;
grant execute on function public.leave_conversation(uuid) to authenticated;
grant execute on function public.mark_conversation_read(uuid) to authenticated;
grant execute on function public.get_my_conversations() to authenticated;

-- Trigger functions are not called directly by clients.
revoke all on function public.set_updated_at() from public;
revoke all on function public.touch_conversation_on_message() from public;
revoke all on function public.validate_message_reply() from public;
revoke all on function public.handle_new_user() from public;

-- Table privileges: keep writes narrow even if a policy is added later by mistake.
revoke insert, update, delete on public.conversations from anon, authenticated;
revoke insert, update, delete on public.conversation_members from anon, authenticated;
revoke insert, update, delete on public.messages from anon, authenticated;
revoke insert, update, delete on public.attachments from anon, authenticated;
revoke all on public.profiles from anon;
revoke insert, delete on public.profiles from authenticated;
revoke update on public.message_reactions from anon, authenticated;
revoke all on public.message_reactions from anon;

grant select, update on public.profiles to authenticated;
grant select on public.conversations, public.conversation_members, public.messages, public.attachments, public.message_reactions to authenticated;
grant insert, delete on public.message_reactions to authenticated;

-- ----------------------------------------------------------------------------
-- Storage buckets and policies
-- ----------------------------------------------------------------------------
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values
  (
    'avatars',
    'avatars',
    true,
    2097152,
    array['image/jpeg', 'image/png', 'image/webp', 'image/gif']
  ),
  (
    'chat-attachments',
    'chat-attachments',
    false,
    10485760,
    array[
      'image/jpeg',
      'image/png',
      'image/webp',
      'image/gif',
      'application/pdf',
      'text/plain',
      'application/zip',
      'application/msword',
      'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
      'application/vnd.ms-excel',
      'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet'
    ]
  )
on conflict (id) do update
set
  public = excluded.public,
  file_size_limit = excluded.file_size_limit,
  allowed_mime_types = excluded.allowed_mime_types;

drop policy if exists "Anyone can view avatars" on storage.objects;
create policy "Anyone can view avatars"
  on storage.objects for select
  to public
  using (bucket_id = 'avatars');

drop policy if exists "Users can upload their own avatar" on storage.objects;
create policy "Users can upload their own avatar"
  on storage.objects for insert
  to authenticated
  with check (
    bucket_id = 'avatars'
    and (storage.foldername(name))[1] = auth.uid()::text
  );

drop policy if exists "Users can update their own avatar" on storage.objects;
create policy "Users can update their own avatar"
  on storage.objects for update
  to authenticated
  using (
    bucket_id = 'avatars'
    and (storage.foldername(name))[1] = auth.uid()::text
  )
  with check (
    bucket_id = 'avatars'
    and (storage.foldername(name))[1] = auth.uid()::text
  );

drop policy if exists "Users can delete their own avatar" on storage.objects;
create policy "Users can delete their own avatar"
  on storage.objects for delete
  to authenticated
  using (
    bucket_id = 'avatars'
    and (storage.foldername(name))[1] = auth.uid()::text
  );

drop policy if exists "Members can read chat attachments" on storage.objects;
create policy "Members can read chat attachments"
  on storage.objects for select
  to authenticated
  using (
    bucket_id = 'chat-attachments'
    and public.can_access_conversation_path(name, auth.uid())
  );

drop policy if exists "Members can upload chat attachments" on storage.objects;
create policy "Members can upload chat attachments"
  on storage.objects for insert
  to authenticated
  with check (
    bucket_id = 'chat-attachments'
    and public.can_access_conversation_path(name, auth.uid())
  );

drop policy if exists "Uploaders can delete chat attachments" on storage.objects;
create policy "Uploaders can delete chat attachments"
  on storage.objects for delete
  to authenticated
  using (
    bucket_id = 'chat-attachments'
    and exists (
      select 1
      from public.attachments a
      where a.storage_path = name
        and a.uploader_id = auth.uid()
    )
  );

-- If an upload succeeds but the send RPC never creates the attachment row, the
-- uploader (or another member of that conversation) can still remove the orphan.
-- Objects referenced by an attachment row are not affected by this policy.
drop policy if exists "Members can clean up unattached chat uploads" on storage.objects;
create policy "Members can clean up unattached chat uploads"
  on storage.objects for delete
  to authenticated
  using (
    bucket_id = 'chat-attachments'
    and public.can_access_conversation_path(name, auth.uid())
    and not exists (
      select 1
      from public.attachments a
      where a.storage_path = name
    )
  );

-- ----------------------------------------------------------------------------
-- Realtime
-- ----------------------------------------------------------------------------
alter table public.conversations replica identity full;
alter table public.conversation_members replica identity full;
alter table public.messages replica identity full;
alter table public.message_reactions replica identity full;

do $$
begin
  if not exists (
    select 1 from pg_publication_tables
    where pubname = 'supabase_realtime' and schemaname = 'public' and tablename = 'messages'
  ) then
    execute 'alter publication supabase_realtime add table public.messages';
  end if;

  if not exists (
    select 1 from pg_publication_tables
    where pubname = 'supabase_realtime' and schemaname = 'public' and tablename = 'message_reactions'
  ) then
    execute 'alter publication supabase_realtime add table public.message_reactions';
  end if;

  if not exists (
    select 1 from pg_publication_tables
    where pubname = 'supabase_realtime' and schemaname = 'public' and tablename = 'conversation_members'
  ) then
    execute 'alter publication supabase_realtime add table public.conversation_members';
  end if;

  if not exists (
    select 1 from pg_publication_tables
    where pubname = 'supabase_realtime' and schemaname = 'public' and tablename = 'conversations'
  ) then
    execute 'alter publication supabase_realtime add table public.conversations';
  end if;
end
$$;

-- Ask PostgREST to pick up the new schema and functions immediately.
notify pgrst, 'reload schema';
