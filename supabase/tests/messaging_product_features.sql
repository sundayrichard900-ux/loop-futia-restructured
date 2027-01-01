-- Validate inbox summary and server-side read receipts against a disposable PostgreSQL schema.
set role authenticated;
create temporary table messaging_test_ids(conversation_id uuid,message_id uuid);

select set_config('request.jwt.claim.sub','00000000-0000-0000-0000-000000000004',false);
do $create_chat$
declare v_conversation uuid;
begin
  insert into public.conversations(kind,title,created_by)
  values('group','Messaging test',auth.uid()) returning id into v_conversation;
  insert into public.conversation_members(conversation_id,user_id,role) values
    (v_conversation,auth.uid(),'member'),
    (v_conversation,'00000000-0000-0000-0000-000000000001','owner');
  insert into messaging_test_ids(conversation_id) values(v_conversation);
end $create_chat$;

select set_config('request.jwt.claim.sub','00000000-0000-0000-0000-000000000001',false);
do $create_message$
declare v_conversation uuid; v_message uuid;
begin
  select conversation_id into v_conversation from messaging_test_ids;
  insert into public.messages(conversation_id,sender_id,body,message_type)
  values(v_conversation,auth.uid(),'Unread message for member','text')
  returning id into v_message;
  update messaging_test_ids set message_id=v_message;
end $create_message$;

select set_config('request.jwt.claim.sub','00000000-0000-0000-0000-000000000004',false);
do $inbox_summary$
declare v_conversation uuid; v_unread bigint; v_preview text; v_latest timestamptz;
begin
  select conversation_id into v_conversation from messaging_test_ids;
  select unread_count,latest_message_body,latest_message_at
  into v_unread,v_preview,v_latest
  from public.get_conversation_inbox_summaries()
  where conversation_id=v_conversation;
  if v_unread<>1 then raise exception 'Inbox summary should count one unread message'; end if;
  if v_preview<>'Unread message for member' then raise exception 'Inbox summary should return latest message preview'; end if;
  if v_latest is null then raise exception 'Inbox summary should return latest message timestamp'; end if;
end $inbox_summary$;

do $mark_read$
declare v_conversation uuid; v_unread bigint; v_receipts integer;
begin
  select conversation_id into v_conversation from messaging_test_ids;
  perform public.mark_conversation_read(v_conversation);
  select unread_count into v_unread
  from public.get_conversation_inbox_summaries()
  where conversation_id=v_conversation;
  if v_unread<>0 then raise exception 'Marking a conversation read should clear unread count'; end if;
  select count(*) into v_receipts from public.message_receipts
  where message_id=(select message_id from messaging_test_ids)
    and user_id=auth.uid() and read_at is not null and delivered_at is not null;
  if v_receipts<>1 then raise exception 'Marking a conversation read should upsert read receipts'; end if;
end $mark_read$;

select set_config('request.jwt.claim.sub','00000000-0000-0000-0000-000000000002',false);
do $membership_guard$
declare v_conversation uuid; v_denied boolean:=false;
begin
  select conversation_id into v_conversation from messaging_test_ids;
  begin
    perform public.mark_conversation_read(v_conversation);
  exception when raise_exception then v_denied:=true;
  end;
  if not v_denied then raise exception 'Non-members must not mark a conversation read'; end if;
end $membership_guard$;
reset role;
