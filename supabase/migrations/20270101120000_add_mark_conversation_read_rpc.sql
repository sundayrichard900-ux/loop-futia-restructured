-- Mark the caller's conversation read without returning every message ID to the client.
create or replace function public.mark_conversation_read(p_conversation_id uuid)
returns void
language plpgsql
security definer
set search_path = pg_catalog, public, auth, private
as $$
declare
  v_user_id uuid := auth.uid();
  v_now timestamptz := now();
  v_previous_read_at timestamptz;
begin
  if v_user_id is null then
    raise exception 'Authentication required';
  end if;

  select cm.last_read_at
    into v_previous_read_at
  from public.conversation_members cm
  where cm.conversation_id = p_conversation_id
    and cm.user_id = v_user_id
  for update;

  if not found then
    raise exception 'Conversation membership required';
  end if;

  update public.conversation_members
  set last_read_at = v_now
  where conversation_id = p_conversation_id
    and user_id = v_user_id;

  insert into public.message_receipts (message_id, user_id, delivered_at, read_at)
  select m.id, v_user_id, v_now, v_now
  from public.messages m
  where m.conversation_id = p_conversation_id
    and m.sender_id <> v_user_id
    and m.deleted_at is null
    and (v_previous_read_at is null or m.created_at > v_previous_read_at)
    and not private.is_blocked(m.sender_id)
    and not private.is_muted(m.sender_id)
  on conflict (message_id, user_id) do update
  set delivered_at = coalesce(public.message_receipts.delivered_at, excluded.delivered_at),
      read_at = coalesce(public.message_receipts.read_at, excluded.read_at);
end;
$$;

revoke all on function public.mark_conversation_read(uuid) from public, anon;
grant execute on function public.mark_conversation_read(uuid) to authenticated;
