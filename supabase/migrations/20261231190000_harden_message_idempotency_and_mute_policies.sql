create or replace function private.is_muted(p_other_user_id uuid)
returns boolean language sql stable security definer
set search_path = pg_catalog, public, auth
as $$
  select exists(
    select 1 from public.user_mutes m
    where m.muter_id=(select auth.uid()) and m.muted_id=p_other_user_id
  );
$$;
grant execute on function private.is_muted(uuid) to authenticated;

drop policy if exists "Members can read allowed messages" on public.messages;
create policy "Members can read allowed messages" on public.messages
for select to authenticated using (
  private.is_conversation_member(conversation_id)
  and not private.is_blocked(sender_id)
  and not private.is_muted(sender_id)
);

create or replace function public.send_message(
  p_conversation_id uuid,
  p_client_message_id uuid,
  p_body text default '',
  p_message_type text default 'text',
  p_media jsonb default '[]'::jsonb,
  p_reply_to_id uuid default null
)
returns public.messages
language plpgsql
security definer
set search_path = pg_catalog, public, auth, private
as $$
declare
  v_user uuid := auth.uid();
  v_message public.messages;
begin
  if v_user is null then raise exception 'Authentication required'; end if;
  if not private.is_conversation_member(p_conversation_id) then raise exception 'Not a conversation member'; end if;
  if exists (
    select 1 from public.conversation_members cm
    join public.user_blocks b on
      (b.blocker_id=v_user and b.blocked_id=cm.user_id)
      or (b.blocker_id=cm.user_id and b.blocked_id=v_user)
    where cm.conversation_id=p_conversation_id and cm.user_id<>v_user
  ) then raise exception 'Messaging is unavailable because of a block relationship'; end if;
  if p_message_type not in ('text','image','audio','file') then raise exception 'Invalid message type'; end if;
  if char_length(coalesce(p_body,'')) > 5000 then raise exception 'Message is too long'; end if;
  if jsonb_typeof(coalesce(p_media,'[]'::jsonb)) <> 'array' or jsonb_array_length(coalesce(p_media,'[]'::jsonb)) > 10 then
    raise exception 'Invalid message attachments';
  end if;
  if p_message_type='text' and char_length(btrim(coalesce(p_body,'')))=0 then raise exception 'Message cannot be empty'; end if;
  if char_length(btrim(coalesce(p_body,'')))=0 and jsonb_array_length(coalesce(p_media,'[]'::jsonb))=0 then
    raise exception 'Message cannot be empty';
  end if;
  if p_reply_to_id is not null and not exists (
    select 1 from public.messages m where m.id=p_reply_to_id and m.conversation_id=p_conversation_id
  ) then raise exception 'Reply target is not in this conversation'; end if;

  select * into v_message from public.messages
  where sender_id=v_user and client_message_id=p_client_message_id;
  if found then
    if v_message.conversation_id<>p_conversation_id then raise exception 'Client message identifier has already been used'; end if;
    return v_message;
  end if;

  insert into public.messages(conversation_id,sender_id,client_message_id,body,message_type,media,reply_to_id)
  values(p_conversation_id,v_user,p_client_message_id,left(coalesce(p_body,''),5000),p_message_type,coalesce(p_media,'[]'::jsonb),p_reply_to_id)
  on conflict(sender_id,client_message_id) do nothing
  returning * into v_message;

  if v_message.id is null then
    select * into v_message from public.messages
    where sender_id=v_user and client_message_id=p_client_message_id;
    if v_message.conversation_id<>p_conversation_id then raise exception 'Client message identifier has already been used'; end if;
  end if;

  update public.conversations
  set last_message_at=greatest(last_message_at,v_message.created_at),updated_at=now()
  where id=p_conversation_id;
  insert into public.message_receipts(message_id,user_id)
  select v_message.id,cm.user_id from public.conversation_members cm
  where cm.conversation_id=p_conversation_id and cm.user_id<>v_user
  on conflict do nothing;
  return v_message;
end;
$$;
revoke all on function public.send_message(uuid,uuid,text,text,jsonb,uuid) from public,anon;
grant execute on function public.send_message(uuid,uuid,text,text,jsonb,uuid) to authenticated;

drop policy if exists "Users read allowed notifications" on public.notifications;
create policy "Users read allowed notifications" on public.notifications
for select to authenticated using (
  recipient_id=(select auth.uid())
  and (actor_id is null or (not private.is_blocked(actor_id) and not private.is_muted(actor_id)))
);
