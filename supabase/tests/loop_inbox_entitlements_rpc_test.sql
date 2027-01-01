select set_config('request.jwt.claim.sub','00000000-0000-0000-0000-000000000001',false);

do $$
declare
  v_count bigint;
  v_body text;
  v_at timestamptz;
  v_receipts integer;
  v_plan text;
  v_status text;
  v_features text[];
begin
  select unread_count, latest_message_body, latest_message_at
    into v_count, v_body, v_at
  from public.get_conversation_inbox_summaries()
  where conversation_id='10000000-0000-0000-0000-000000000001';

  if v_count <> 1 then raise exception 'Expected one visible unread message, got %', v_count; end if;
  if v_body <> 'own latest' then raise exception 'Latest visible preview was incorrect: %', v_body; end if;
  if v_at is null then raise exception 'Latest visible message timestamp was missing'; end if;

  select unread_count, latest_message_body
    into v_count, v_body
  from public.get_conversation_inbox_summaries()
  where conversation_id='10000000-0000-0000-0000-000000000002';

  if v_count <> 0 then raise exception 'Muted-only conversation should have zero visible unread messages'; end if;
  if v_body is not null then raise exception 'Muted-only conversation should not expose a latest preview'; end if;

  if exists (
    select 1 from public.get_conversation_inbox_summaries()
    where conversation_id='10000000-0000-0000-0000-000000000003'
  ) then raise exception 'RPC exposed a conversation the caller does not belong to'; end if;

  perform public.mark_conversation_read('10000000-0000-0000-0000-000000000001');

  select count(*) into v_receipts
  from public.message_receipts
  where user_id='00000000-0000-0000-0000-000000000001' and read_at is not null;

  if v_receipts <> 1 then raise exception 'Expected exactly one visible unread receipt to be marked, got %', v_receipts; end if;
  if not exists (
    select 1 from public.message_receipts
    where message_id='20000000-0000-0000-0000-000000000005'
      and user_id='00000000-0000-0000-0000-000000000001'
      and read_at is not null
  ) then raise exception 'Visible unread message receipt was not marked read'; end if;
  if exists (
    select 1 from public.message_receipts
    where message_id in ('20000000-0000-0000-0000-000000000002','20000000-0000-0000-0000-000000000003')
      and user_id='00000000-0000-0000-0000-000000000001'
  ) then raise exception 'Muted or blocked messages received read receipts'; end if;
  if not exists (
    select 1 from public.conversation_members
    where conversation_id='10000000-0000-0000-0000-000000000001'
      and user_id='00000000-0000-0000-0000-000000000001'
      and last_read_at > now()-interval '1 minute'
  ) then raise exception 'Conversation last_read_at was not advanced'; end if;

  select plan, status, entitlements into v_plan, v_status, v_features
  from public.get_my_entitlements();
  if v_plan <> 'free' or v_status <> 'inactive' or cardinality(v_features) <> 0 then
    raise exception 'Missing entitlement should resolve to free/inactive with no features';
  end if;

  if has_table_privilege('authenticated','public.user_entitlements','SELECT')
     or has_table_privilege('authenticated','public.user_entitlements','INSERT')
     or has_table_privilege('authenticated','public.user_entitlements','UPDATE') then
    raise exception 'Authenticated clients have direct entitlement table access';
  end if;
  if not has_table_privilege('service_role','public.user_entitlements','INSERT') then
    raise exception 'Service role cannot manage entitlement records';
  end if;
  if not has_function_privilege('authenticated','public.get_my_entitlements()','EXECUTE') then
    raise exception 'Authenticated users cannot call their entitlement RPC';
  end if;

  insert into public.user_entitlements(user_id,plan,status,entitlements,expires_at)
  values ('00000000-0000-0000-0000-000000000001','premium','active',array['custom_profile'],now()+interval '1 day');

  select plan, status, entitlements into v_plan, v_status, v_features
  from public.get_my_entitlements();
  if v_plan <> 'premium' or v_status <> 'active' or not ('custom_profile'=any(v_features)) then
    raise exception 'Active Premium entitlement was not returned correctly';
  end if;

  update public.user_entitlements set expires_at=now()-interval '1 second'
  where user_id='00000000-0000-0000-0000-000000000001';

  select plan, status, entitlements into v_plan, v_status, v_features
  from public.get_my_entitlements();
  if v_plan <> 'free' or v_status <> 'expired' or cardinality(v_features) <> 0 then
    raise exception 'Expired Premium entitlement did not fail closed';
  end if;

  perform set_config('request.jwt.claim.sub','00000000-0000-0000-0000-000000000002',false);
  select plan, status into v_plan, v_status from public.get_my_entitlements();
  if v_plan <> 'free' or v_status <> 'inactive' then
    raise exception 'Entitlement RPC exposed another account entitlement';
  end if;

  begin
    perform public.mark_conversation_read('10000000-0000-0000-0000-000000000002');
    raise exception 'Non-member unexpectedly marked a conversation read';
  exception when others then
    if sqlerrm <> 'Conversation membership required' then raise; end if;
  end;
end;
$$;

select 'LOOP inbox and entitlement RPC tests passed' as result;
