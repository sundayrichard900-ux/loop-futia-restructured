-- Verify caller isolation and server-only writes.
insert into public.user_notification_preferences(user_id)
values ('00000000-0000-0000-0000-000000000002');

set role authenticated;
select set_config('request.jwt.claim.sub', '00000000-0000-0000-0000-000000000001', false);

do $test$
declare
  v_count integer;
  v_row public.user_notification_preferences%rowtype;
  v_denied boolean := false;
begin
  select count(*) into v_count from public.user_notification_preferences;
  if v_count <> 0 then
    raise exception 'A user must not read another account notification preferences';
  end if;

  perform public.save_my_notification_preferences(false, true, false, true);
  select * into v_row from public.user_notification_preferences
  where user_id = '00000000-0000-0000-0000-000000000001';
  if not found or v_row.push_enabled or not v_row.social_enabled
    or v_row.messaging_enabled or not v_row.community_enabled then
    raise exception 'Preference RPC did not save the caller values';
  end if;

  begin
    update public.user_notification_preferences
    set push_enabled = true
    where user_id = '00000000-0000-0000-0000-000000000001';
  exception when insufficient_privilege then
    v_denied := true;
  end;
  if not v_denied then
    raise exception 'Direct authenticated updates must be denied';
  end if;
end
$test$;

reset role;
do $privileges$
begin
  if has_table_privilege('authenticated', 'public.user_notification_preferences', 'INSERT')
    or has_table_privilege('authenticated', 'public.user_notification_preferences', 'UPDATE')
    or has_table_privilege('authenticated', 'public.user_notification_preferences', 'DELETE') then
    raise exception 'Authenticated clients must not have direct write privileges';
  end if;
  if has_function_privilege('anon', 'public.save_my_notification_preferences(boolean,boolean,boolean,boolean)', 'EXECUTE') then
    raise exception 'Anonymous users must not execute the preference RPC';
  end if;
end
$privileges$;
