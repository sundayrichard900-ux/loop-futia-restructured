-- Exercise the four independent community product features.
set role authenticated;
create temporary table feature_test_ids(event_id uuid,conversation_id uuid,resource_id uuid);

select set_config('request.jwt.claim.sub','00000000-0000-0000-0000-000000000001',false);
do $events_create$
declare v_event uuid; v_private uuid; v_denied boolean:=false;
begin
  v_event:=public.create_community_event(
    '10000000-0000-0000-0000-000000000001','Product test event','Test event',
    now()+interval '3 days',now()+interval '3 days 1 hour','Room 1','https://events.example.test/join',2);
  v_private:=public.create_community_event(
    '20000000-0000-0000-0000-000000000002','Private event','Private',
    now()+interval '4 days',null,'','',null);
  insert into feature_test_ids(event_id) values(v_event);
  begin
    perform public.create_community_event(
      '10000000-0000-0000-0000-000000000001','Bad URL event','',
      now()+interval '3 days',null,'','https://',null);
  exception when raise_exception then v_denied:=true;
  end;
  if not v_denied then raise exception 'Malformed event URLs must be rejected'; end if;
  v_denied:=false;
  begin
    perform public.submit_community_resource(
      '10000000-0000-0000-0000-000000000001','Bad URL resource','', 'https://','General');
  exception when raise_exception then v_denied:=true;
  end;
  if not v_denied then raise exception 'Malformed resource URLs must be rejected'; end if;
end $events_create$;

select set_config('request.jwt.claim.sub','00000000-0000-0000-0000-000000000004',false);
do $chat_and_rsvp$
declare v_chat uuid; v_event uuid; v_count integer; v_denied boolean:=false;
begin
  v_chat:=public.get_community_conversation('10000000-0000-0000-0000-000000000001');
  update feature_test_ids set conversation_id=v_chat;
  select count(*) into v_count from public.conversation_members where conversation_id=v_chat;
  if v_count<>4 then raise exception 'Community chat should include every active member'; end if;
  perform public.set_community_event_rsvp((select event_id from feature_test_ids),'going');
  v_event:=(select event_id from feature_test_ids);
  begin
    perform public.set_community_event_rsvp(v_event,'invalid');
  exception when raise_exception then v_denied:=true;
  end;
  if not v_denied then raise exception 'Invalid RSVP values must be rejected'; end if;
  update public.community_members set status='banned'
  where community_id='10000000-0000-0000-0000-000000000001' and user_id=auth.uid();
  select count(*) into v_count from public.conversation_members where conversation_id=v_chat and user_id=auth.uid();
  if v_count<>0 then raise exception 'Inactive community members must be removed from group chat'; end if;
  update public.community_members set status='active'
  where community_id='10000000-0000-0000-0000-000000000001' and user_id=auth.uid();
  select count(*) into v_count from public.conversation_members where conversation_id=v_chat and user_id=auth.uid();
  if v_count<>1 then raise exception 'Reactivated members must be restored to group chat'; end if;
end $chat_and_rsvp$;

select set_config('request.jwt.claim.sub','00000000-0000-0000-0000-000000000005',false);
do $capacity$
declare v_event uuid; v_denied boolean:=false; v_count integer;
begin
  v_event:=(select event_id from feature_test_ids);
  perform public.set_community_event_rsvp(v_event,'going');
  select going_count into v_count from public.get_community_events('10000000-0000-0000-0000-000000000001') where event_id=v_event;
  if v_count<>2 then raise exception 'Going RSVP count must be accurate'; end if;
  begin
    perform public.update_community_event(v_event,'Event','',now()+interval '3 days',null,'','',1);
  exception when raise_exception then v_denied:=true;
  end;
  if not v_denied then raise exception 'Event capacity must not be lowered below confirmed RSVPs'; end if;
end $capacity$;

select set_config('request.jwt.claim.sub','00000000-0000-0000-0000-000000000006',false);
do $resources_and_insights$
declare v_resource uuid; v_insights jsonb; v_denied boolean:=false;
begin
  v_resource:=public.submit_community_resource(
    '10000000-0000-0000-0000-000000000001','Useful resource','A test link',
    'https://resources.example.test/guide','Learning');
  update feature_test_ids set resource_id=v_resource;
  perform public.review_community_resource(v_resource,'approved');
  v_insights:=public.get_community_insights('10000000-0000-0000-0000-000000000001',7);
  if (v_insights->>'member_count')::integer<>4 then raise exception 'Insights member count is incorrect'; end if;
  if (v_insights->>'posts')::integer<1 then raise exception 'Insights post count is incorrect'; end if;
  if jsonb_array_length(v_insights->'daily_activity')<>7 then raise exception 'Insights must return all requested days'; end if;
  begin
    perform public.get_community_insights('10000000-0000-0000-0000-000000000001',2);
  exception when raise_exception then v_denied:=true;
  end;
  if not v_denied then raise exception 'Insights period must be bounded'; end if;
end $resources_and_insights$;

select set_config('request.jwt.claim.sub','00000000-0000-0000-0000-000000000002',false);
do $visibility$
declare v_count integer; v_denied boolean:=false;
begin
  select count(*) into v_count from public.get_community_events('10000000-0000-0000-0000-000000000001');
  if v_count<>1 then raise exception 'Open community events must be visible'; end if;
  select count(*) into v_count from public.get_community_resources('10000000-0000-0000-0000-000000000001');
  if v_count<>1 then raise exception 'Approved resources must be visible in open communities'; end if;
  begin
    perform * from public.get_community_events('20000000-0000-0000-0000-000000000002');
  exception when raise_exception then v_denied:=true;
  end;
  if not v_denied then raise exception 'Private community events must not be visible to non-members'; end if;
  v_denied:=false;
  begin
    perform public.get_community_conversation('10000000-0000-0000-0000-000000000001');
  exception when raise_exception then v_denied:=true;
  end;
  if not v_denied then raise exception 'Non-members must not open community group chat'; end if;
end $visibility$;
reset role;
