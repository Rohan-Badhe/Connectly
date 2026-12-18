-- Connectly: private user directory.
-- Profiles are no longer readable by every signed-in user.
-- A user can read their own profile and the profiles of people in their chats.
-- To find someone new, a user searches by username with public.search_users().
-- Run this after 20261218000000_call_history_and_push.sql. It is safe to run again.

drop policy if exists "Profiles are readable by signed-in users" on public.profiles;
drop policy if exists "Users can read profiles in their chats" on public.profiles;

create policy "Users can read profiles in their chats"
  on public.profiles for select
  to authenticated
  using (
    id = auth.uid()
    or exists (
      select 1
      from public.conversation_members mine
      join public.conversation_members theirs
        on theirs.conversation_id = mine.conversation_id
      where mine.user_id = auth.uid()
        and theirs.user_id = profiles.id
    )
  );

-- Find people by username. The query must be at least 3 characters.
-- An empty or short query returns no rows, so nobody can list all users.
-- The match is a prefix on the username only, not the display name.
create or replace function public.search_users(p_query text)
returns table (
  id uuid,
  username text,
  display_name text,
  avatar_url text,
  bio text,
  last_seen_at timestamptz,
  created_at timestamptz,
  updated_at timestamptz
)
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  v_uid uuid := auth.uid();
  v_q text := left(ltrim(lower(btrim(coalesce(p_query, ''))), '@'), 24);
begin
  if v_uid is null then
    raise exception 'Not authenticated' using errcode = '28000';
  end if;

  if char_length(v_q) < 3 then
    return;
  end if;

  return query
    select p.id, p.username, p.display_name, p.avatar_url, p.bio,
           p.last_seen_at, p.created_at, p.updated_at
    from public.profiles p
    where p.id <> v_uid
      and left(lower(p.username), char_length(v_q)) = v_q
    order by (lower(p.username) = v_q) desc, p.username asc
    limit 8;
end;
$$;

revoke all on function public.search_users(text) from public;
grant execute on function public.search_users(text) to authenticated;

notify pgrst, 'reload schema';
