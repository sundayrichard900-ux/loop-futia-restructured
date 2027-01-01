-- Return unread counts for the authenticated user's active inbox in one query.
-- This replaces one count request per conversation in the client.
create or replace function public.get_conversation_unread_counts()
returns table (conversation_id uuid, unread_count bigint)
language sql
stable
security definer
set search_path = pg_catalog, public, auth, private
as $$
  select
    cm.conversation_id,
    count(m.id)::bigint as unread_count
  from public.conversation_members cm
  join public.messages m
    on m.conversation_id = cm.conversation_id
  where cm.user_id = (select auth.uid())
    and cm.archived_at is null
    and m.sender_id <> (select auth.uid())
    and m.deleted_at is null
    and (cm.last_read_at is null or m.created_at > cm.last_read_at)
    and not private.is_blocked(m.sender_id)
    and not private.is_muted(m.sender_id)
  group by cm.conversation_id;
$$;

revoke all on function public.get_conversation_unread_counts() from public, anon;
grant execute on function public.get_conversation_unread_counts() to authenticated;
