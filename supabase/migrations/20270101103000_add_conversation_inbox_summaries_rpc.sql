-- Fetch each active inbox row's latest visible message and unread count together.
-- The lateral lookup uses the existing (conversation_id, created_at DESC, id DESC) index.
create or replace function public.get_conversation_inbox_summaries()
returns table (
  conversation_id uuid,
  unread_count bigint,
  latest_message_body text,
  latest_message_type text,
  latest_message_at timestamptz
)
language sql
stable
security definer
set search_path = pg_catalog, public, auth, private
as $$
  select
    cm.conversation_id,
    count(unread.id)::bigint as unread_count,
    latest.body as latest_message_body,
    latest.message_type as latest_message_type,
    latest.created_at as latest_message_at
  from public.conversation_members cm
  left join public.messages unread
    on unread.conversation_id = cm.conversation_id
   and unread.sender_id <> (select auth.uid())
   and unread.deleted_at is null
   and (cm.last_read_at is null or unread.created_at > cm.last_read_at)
   and not private.is_blocked(unread.sender_id)
   and not private.is_muted(unread.sender_id)
  left join lateral (
    select m.body, m.message_type, m.created_at
    from public.messages m
    where m.conversation_id = cm.conversation_id
      and m.deleted_at is null
      and not private.is_blocked(m.sender_id)
      and not private.is_muted(m.sender_id)
    order by m.created_at desc, m.id desc
    limit 1
  ) latest on true
  where cm.user_id = (select auth.uid())
    and cm.archived_at is null
  group by cm.conversation_id, latest.body, latest.message_type, latest.created_at;
$$;

revoke all on function public.get_conversation_inbox_summaries() from public, anon;
grant execute on function public.get_conversation_inbox_summaries() to authenticated;
