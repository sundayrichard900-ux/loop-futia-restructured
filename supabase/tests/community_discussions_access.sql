-- Access and publishing assertions for community posts and their interactions.
\set ON_ERROR_STOP on

do $$
begin
  if has_function_privilege('anon','public.create_community_post(uuid,text,text)','EXECUTE') then
    raise exception 'Anonymous users must not execute create_community_post';
  end if;
end $$;

set role authenticated;
create temporary table community_event_test_ids (open_event uuid, private_event uuid);
create temporary table community_chat_test_ids (open_conversation uuid, private_conversation uuid);
create temporary table community_resource_test_ids (open_pending uuid, private_pending uuid, open_approved uuid);
select set_config('request.jwt.claim.sub','00000000-0000-0000-0000-000000000002',false);

do $$
declare v_count integer; v_denied boolean := false;
begin
  select count(*) into v_count from public.posts where community_id='10000000-0000-0000-0000-000000000001';
  if v_count <> 1 then raise exception 'Open community posts should be visible to non-members'; end if;
  select count(*) into v_count from public.posts where community_id='20000000-0000-0000-0000-000000000002';
  if v_count <> 0 then raise exception 'Private community posts leaked to a non-member'; end if;

  select count(*) into v_count from public.comments where post_id='30000000-0000-0000-0000-000000000001';
  if v_count <> 1 then raise exception 'Comments on open posts should be visible'; end if;
  select count(*) into v_count from public.comments where post_id='30000000-0000-0000-0000-000000000002';
  if v_count <> 0 then raise exception 'Private community comments leaked to a non-member'; end if;
  select count(*) into v_count from public.post_likes where post_id='30000000-0000-0000-0000-000000000001';
  if v_count <> 1 then raise exception 'Likes on open posts should be visible'; end if;
  select count(*) into v_count from public.post_likes where post_id='30000000-0000-0000-0000-000000000002';
  if v_count <> 0 then raise exception 'Private community likes leaked to a non-member'; end if;

  v_denied := false;
  begin
    perform public.submit_content_report('post','30000000-0000-0000-0000-000000000002','spam','');
  exception when raise_exception then
    if sqlerrm = 'Reported content is unavailable' then v_denied := true; else raise; end if;
  end;
  if not v_denied then raise exception 'Non-member must not report inaccessible private post by guessed ID'; end if;

  perform public.submit_content_report('post','30000000-0000-0000-0000-000000000001','spam','Visible open-community post');
  select count(*) into v_count from public.content_reports where reporter_id=auth.uid();
  if v_count <> 1 then raise exception 'User should be able to report visible open-community content'; end if;

  v_denied := false;
  begin
    perform public.submit_content_report('post','30000000-0000-0000-0000-000000000001','spam','');
  exception when unique_violation then v_denied := true;
  end;
  if not v_denied then raise exception 'Duplicate reports by the same user should be rejected'; end if;

  v_denied := false;
  begin
    insert into public.content_reports(reporter_id,target_type,target_id,reason)
    values(auth.uid(),'post','30000000-0000-0000-0000-000000000001','spam');
  exception when insufficient_privilege then v_denied := true;
  end;
  if not v_denied then raise exception 'Direct report table inserts must be denied'; end if;

  begin
    insert into public.comments(post_id,user_id,content)
    values('30000000-0000-0000-0000-000000000002',auth.uid(),'Private comment attack');
  exception when insufficient_privilege then v_denied := true;
  end;
  if not v_denied then raise exception 'Non-member comment on private post must be denied'; end if;

  v_denied := false;
  begin
    insert into public.post_likes(post_id,user_id)
    values('30000000-0000-0000-0000-000000000002',auth.uid());
  exception when insufficient_privilege then v_denied := true;
  end;
  if not v_denied then raise exception 'Non-member like on private post must be denied'; end if;

  v_denied := false;
  begin
    insert into public.comments(post_id,user_id,content)
    values('30000000-0000-0000-0000-000000000001',auth.uid(),'Open community outsider comment');
  exception when insufficient_privilege then v_denied := true;
  end;
  if not v_denied then raise exception 'Open community non-member comments must require membership'; end if;

  v_denied := false;
  begin
    insert into public.post_likes(post_id,user_id)
    values('30000000-0000-0000-0000-000000000001',auth.uid());
  exception when insufficient_privilege then v_denied := true;
  end;
  if not v_denied then raise exception 'Open community non-member likes must require membership'; end if;

  v_denied := false;
  begin
    insert into public.posts(user_id,content,community_id,audience)
    values(auth.uid(),'Direct insert attempt','20000000-0000-0000-0000-000000000002','everyone');
  exception when insufficient_privilege then v_denied := true;
  end;
  if not v_denied then raise exception 'Direct insert into a private community must be denied'; end if;

  v_denied := false;
  begin
    insert into public.posts(user_id,content,community_id,audience)
    values(auth.uid(),'Open community direct insert attempt','10000000-0000-0000-0000-000000000001','everyone');
  exception when insufficient_privilege then v_denied := true;
  end;
  if not v_denied then raise exception 'Open community direct insert must require membership'; end if;

  v_denied := false;
  begin
    perform public.create_community_post('20000000-0000-0000-0000-000000000002','RPC outsider attempt','General');
  exception when raise_exception then
    if sqlerrm = 'Join this community before posting' then v_denied := true; else raise; end if;
  end;
  if not v_denied then raise exception 'Non-member RPC publishing must be denied'; end if;
  v_denied := false;
  begin
    perform public.create_community_post('10000000-0000-0000-0000-000000000001','Open community outsider attempt','General');
  exception when raise_exception then
    if sqlerrm = 'Join this community before posting' then v_denied := true; else raise; end if;
  end;
  if not v_denied then raise exception 'Open community publishing must still require membership'; end if;
end $$;

select set_config('request.jwt.claim.sub','00000000-0000-0000-0000-000000000004',false);
do $$
declare v_post_id uuid; v_count integer;
begin
  v_post_id := public.create_community_post('20000000-0000-0000-0000-000000000002','Member-only private discussion','General');
  if not exists(select 1 from public.posts where id=v_post_id and user_id=auth.uid()) then
    raise exception 'Active member publishing did not persist the post';
  end if;
  select count(*) into v_count from public.posts where community_id='20000000-0000-0000-0000-000000000002';
  if v_count <> 2 then raise exception 'Active private member should see both private posts'; end if;
  select count(*) into v_count from public.content_reports;
  if v_count <> 0 then raise exception 'Users must not read another reporter private report'; end if;

  perform public.submit_content_report('post','30000000-0000-0000-0000-000000000002','harassment','Private community post report');
  perform public.submit_content_report('comment','40000000-0000-0000-0000-000000000002','spam','Private community comment report');

  insert into public.comments(post_id,user_id,content)
  values('30000000-0000-0000-0000-000000000002',auth.uid(),'Member private comment');
  insert into public.post_likes(post_id,user_id)
  values('30000000-0000-0000-0000-000000000002',auth.uid());
  select count(*) into v_count from public.comments where post_id='30000000-0000-0000-0000-000000000002';
  if v_count <> 2 then raise exception 'Active private member should see private comments'; end if;
  select count(*) into v_count from public.post_likes where post_id='30000000-0000-0000-0000-000000000002';
  if v_count <> 2 then raise exception 'Active private member should see private likes'; end if;

  v_post_id := public.create_community_post('10000000-0000-0000-0000-000000000001','Member discussion in open community','General');
  if not exists(select 1 from public.posts where id=v_post_id) then
    raise exception 'Active member could not publish in open community';
  end if;
  insert into public.comments(post_id,user_id,content)
  values('30000000-0000-0000-0000-000000000001',auth.uid(),'Open community member comment');
  insert into public.post_likes(post_id,user_id)
  values('30000000-0000-0000-0000-000000000001',auth.uid());
  select count(*) into v_count from public.comments where post_id='30000000-0000-0000-0000-000000000001';
  if v_count <> 2 then raise exception 'Active member should be able to comment in open community'; end if;
  select count(*) into v_count from public.post_likes where post_id='30000000-0000-0000-0000-000000000001';
  if v_count <> 2 then raise exception 'Active member should be able to like in open community'; end if;
end $$;

select set_config('request.jwt.claim.sub','00000000-0000-0000-0000-000000000005',false);
do $reply$
declare v_denied boolean := false; v_count integer;
begin
  insert into public.comments(post_id,user_id,parent_comment_id,content)
  values(
    '30000000-0000-0000-0000-000000000001',
    auth.uid(),
    '40000000-0000-0000-0000-000000000001',
    'Valid reply to visible open-post comment'
  );
  select count(*) into v_count from public.comments
  where post_id='30000000-0000-0000-0000-000000000001' and user_id=auth.uid();
  if v_count <> 1 then raise exception 'Reply to a comment on the same visible post should succeed'; end if;

  begin
    insert into public.comments(post_id,user_id,parent_comment_id,content)
    values(
      '30000000-0000-0000-0000-000000000001',
      auth.uid(),
      '40000000-0000-0000-0000-000000000002',
      'Cross-post private parent attack'
    );
  exception when insufficient_privilege then v_denied := true;
  end;
  if not v_denied then raise exception 'Cross-post reply to inaccessible private comment must be denied'; end if;
end $reply$;

-- Community polls can be created and voted on only by active members.
select set_config('request.jwt.claim.sub','00000000-0000-0000-0000-000000000004',false);
do $community_polls$
declare
  v_open_post uuid;
  v_private_post uuid;
  v_open_option uuid;
  v_private_option uuid;
  v_denied boolean := false;
  v_count integer;
begin
  v_open_post := public.create_community_poll_post(
    '10000000-0000-0000-0000-000000000001',
    'Choose a preferred community event',
    'Which event should we host?',
    array['Workshop','Meetup','Hackathon']
  );
  v_private_post := public.create_community_poll_post(
    '20000000-0000-0000-0000-000000000002',
    'Choose a private community activity',
    'Which activity should members plan?',
    array['Study group','Project night']
  );
  select id into v_open_option from public.poll_options where post_id=v_open_post order by position limit 1;
  select id into v_private_option from public.poll_options where post_id=v_private_post order by position limit 1;

  select count(*) into v_count from public.poll_options where post_id=v_open_post;
  if v_count <> 3 then raise exception 'Community poll should create all unique options'; end if;

  v_denied := false;
  begin
    perform public.create_community_poll_post(
      '10000000-0000-0000-0000-000000000001',
      'Duplicate options',
      'Duplicate?',
      array['Same','same']
    );
  exception when raise_exception then
    if sqlerrm = 'Poll options must be unique' then v_denied := true; else raise; end if;
  end;
  if not v_denied then raise exception 'Duplicate poll options must be rejected'; end if;

  perform set_config('request.jwt.claim.sub','00000000-0000-0000-0000-000000000002',false);
  select count(*) into v_count from public.poll_options where post_id=v_open_post;
  if v_count <> 3 then raise exception 'Open community poll options should be readable to non-members'; end if;
  select count(*) into v_count from public.poll_options where post_id=v_private_post;
  if v_count <> 0 then raise exception 'Private community poll options leaked to non-members'; end if;

  v_denied := false;
  begin
    perform public.vote_on_community_poll(v_open_post,v_open_option);
  exception when raise_exception then
    if sqlerrm = 'Join this community before voting' then v_denied := true; else raise; end if;
  end;
  if not v_denied then raise exception 'Non-member must not vote in an open community poll'; end if;

  v_denied := false;
  begin
    perform public.vote_on_community_poll(v_private_post,v_private_option);
  exception when raise_exception then
    if sqlerrm = 'Join this community before voting' then v_denied := true; else raise; end if;
  end;
  if not v_denied then raise exception 'Non-member must not vote in a private community poll'; end if;

  perform set_config('request.jwt.claim.sub','00000000-0000-0000-0000-000000000004',false);
  perform public.vote_on_community_poll(v_open_post,v_open_option);
  perform public.vote_on_community_poll(v_private_post,v_private_option);

  v_denied := false;
  begin
    insert into public.poll_votes(post_id,option_id,user_id)
    values(v_open_post,v_open_option,auth.uid());
  exception when insufficient_privilege then v_denied := true;
  end;
  if not v_denied then raise exception 'Direct poll vote inserts must be denied'; end if;
end $community_polls$;

-- Only community moderators can read and act on reports for their own community.
select set_config('request.jwt.claim.sub','00000000-0000-0000-0000-000000000004',false);
do $community_report_member$
declare v_denied boolean := false;
begin
  begin
    perform * from public.get_community_report_queue('20000000-0000-0000-0000-000000000002',30,null);
  exception when raise_exception then
    if sqlerrm = 'Community moderator access required' then v_denied := true; else raise; end if;
  end;
  if not v_denied then raise exception 'Ordinary community member must not access moderation queue'; end if;
end $community_report_member$;

select set_config('request.jwt.claim.sub','00000000-0000-0000-0000-000000000007',false);
do $community_report_scope$
declare
  v_report_id uuid;
  v_denied boolean := false;
begin
  select report_id into v_report_id
  from public.get_community_report_queue('10000000-0000-0000-0000-000000000001',30,null)
  limit 1;
  if v_report_id is null then raise exception 'Open-community moderator should see reports for their own community'; end if;
  begin
    perform public.review_community_content_report(
      '20000000-0000-0000-0000-000000000002',v_report_id,'resolved','Cross-community action attempt'
    );
  exception when raise_exception then
    if sqlerrm = 'Community moderator access required' then v_denied := true; else raise; end if;
  end;
  if not v_denied then raise exception 'Moderator must not review reports from another community'; end if;
end $community_report_scope$;

select set_config('request.jwt.claim.sub','00000000-0000-0000-0000-000000000006',false);
do $community_report_moderator$
declare
  v_open_report uuid;
  v_private_post_report uuid;
  v_private_comment_report uuid;
  v_count integer;
  v_status text;
begin
  select count(*) into v_count
  from public.get_community_report_queue('10000000-0000-0000-0000-000000000001',30,null);
  if v_count <> 1 then raise exception 'Moderator should see only reports for the open community'; end if;

  select count(*) into v_count
  from public.get_community_report_queue('20000000-0000-0000-0000-000000000002',30,null);
  if v_count <> 2 then raise exception 'Moderator should see private post and comment reports'; end if;

  select report_id into v_open_report
  from public.get_community_report_queue('10000000-0000-0000-0000-000000000001',30,null)
  limit 1;
  select report_id into v_private_post_report
  from public.get_community_report_queue('20000000-0000-0000-0000-000000000002',30,null)
  where target_type='post' limit 1;
  select report_id into v_private_comment_report
  from public.get_community_report_queue('20000000-0000-0000-0000-000000000002',30,null)
  where target_type='comment' limit 1;

  if v_open_report is null or v_private_post_report is null or v_private_comment_report is null then
    raise exception 'Moderator queue should include report metadata without reporter identity';
  end if;

  begin
    update public.content_reports set status='resolved' where id=v_private_post_report;
    raise exception 'Direct report status updates must be denied';
  exception when insufficient_privilege then
    null;
  end;

  perform public.review_community_content_report(
    '20000000-0000-0000-0000-000000000002',v_private_post_report,'reviewing','Review started'
  );
  perform public.review_community_content_report(
    '20000000-0000-0000-0000-000000000002',v_private_post_report,'resolved','Handled by community moderators'
  );
  perform public.review_community_content_report(
    '20000000-0000-0000-0000-000000000002',v_private_comment_report,'dismissed','No policy breach found'
  );
  perform public.review_community_content_report(
    '10000000-0000-0000-0000-000000000001',v_open_report,'resolved','Handled by moderators'
  );

  select status into v_status from public.content_reports where id=v_private_post_report;
  if v_status <> 'resolved' then raise exception 'Resolved report status was not persisted'; end if;
  select count(*) into v_count from public.community_moderation_actions;
  if v_count <> 4 then raise exception 'Every moderation decision should be recorded in the audit log'; end if;
end $community_report_moderator$;

select set_config('request.jwt.claim.sub','00000000-0000-0000-0000-000000000002',false);
do $community_reporter_privacy$
declare v_count integer;
begin
  select count(*) into v_count from public.content_reports;
  if v_count <> 1 then raise exception 'Reporters should see only their own report after moderation'; end if;
end $community_reporter_privacy$;

-- Community members and roles are visible to moderators; only owners can appoint moderators.
select set_config('request.jwt.claim.sub','00000000-0000-0000-0000-000000000004',false);
do $member_directory_member$
declare v_denied boolean := false;
begin
  begin
    perform * from public.get_community_member_directory('10000000-0000-0000-0000-000000000001',100);
  exception when raise_exception then
    if sqlerrm = 'Community moderator access required' then v_denied := true; else raise; end if;
  end;
  if not v_denied then raise exception 'Ordinary members must not access the moderator member directory'; end if;
end $member_directory_member$;

select set_config('request.jwt.claim.sub','00000000-0000-0000-0000-000000000006',false);
do $member_moderator$
declare v_count integer; v_denied boolean := false;
begin
  select count(*) into v_count
  from public.get_community_member_directory('10000000-0000-0000-0000-000000000001',100);
  if v_count <> 5 then raise exception 'Moderator should see active members only'; end if;

  begin
    perform public.set_community_member_role(
      '10000000-0000-0000-0000-000000000001',
      '00000000-0000-0000-0000-000000000004',
      'moderator'
    );
  exception when raise_exception then
    if sqlerrm = 'Community owner access required' then v_denied := true; else raise; end if;
  end;
  if not v_denied then raise exception 'Moderators must not appoint other moderators'; end if;
end $member_moderator$;

select set_config('request.jwt.claim.sub','00000000-0000-0000-0000-000000000001',false);
do $member_owner$
declare
  v_count integer;
  v_denied boolean := false;
begin
  select count(*) into v_count
  from public.get_community_member_directory('10000000-0000-0000-0000-000000000001',100);
  if v_count <> 5 then raise exception 'Owner should see the active community member directory'; end if;

  perform public.set_community_member_role(
    '10000000-0000-0000-0000-000000000001',
    '00000000-0000-0000-0000-000000000004',
    'moderator'
  );
  perform public.set_community_member_role(
    '10000000-0000-0000-0000-000000000001',
    '00000000-0000-0000-0000-000000000004',
    'member'
  );

  v_denied := false;
  begin
    perform public.set_community_member_role(
      '10000000-0000-0000-0000-000000000001',
      '00000000-0000-0000-0000-000000000001',
      'member'
    );
  exception when raise_exception then
    if sqlerrm = 'You cannot change your own community role' then v_denied := true; else raise; end if;
  end;
  if not v_denied then raise exception 'Owner must not demote their own owner role'; end if;

  v_denied := false;
  begin
    perform public.set_community_member_role(
      '10000000-0000-0000-0000-000000000001',
      '00000000-0000-0000-0000-000000000004',
      'owner'
    );
  exception when raise_exception then
    if sqlerrm = 'Only member and moderator roles can be assigned' then v_denied := true; else raise; end if;
  end;
  if not v_denied then raise exception 'Owner role must not be assignable through moderator management'; end if;

  begin
    update public.community_members set role='moderator'
    where community_id='10000000-0000-0000-0000-000000000001'
      and user_id='00000000-0000-0000-0000-000000000004';
    raise exception 'Direct community role updates must be denied';
  exception when insufficient_privilege then
    null;
  end;

  select count(*) into v_count from public.community_role_changes
  where community_id='10000000-0000-0000-0000-000000000001';
  if v_count <> 2 then raise exception 'Role changes should be audited'; end if;
end $member_owner$;

select set_config('request.jwt.claim.sub','00000000-0000-0000-0000-000000000002',false);
do $member_audit_privacy$
declare v_count integer;
begin
  select count(*) into v_count from public.community_role_changes;
  if v_count <> 0 then raise exception 'Non-members must not read community role-change audit'; end if;
end $member_audit_privacy$;

select set_config('request.jwt.claim.sub','00000000-0000-0000-0000-000000000003',false);
do $$
declare v_denied boolean := false; v_count integer;
begin
  select count(*) into v_count from public.comments where post_id='30000000-0000-0000-0000-000000000002';
  if v_count <> 0 then raise exception 'Pending member can see private comments'; end if;
  select count(*) into v_count from public.post_likes where post_id='30000000-0000-0000-0000-000000000002';
  if v_count <> 0 then raise exception 'Pending member can see private likes'; end if;
  begin
    perform public.create_community_post('20000000-0000-0000-0000-000000000002','Pending member attempt','General');
  exception when raise_exception then
    if sqlerrm = 'Join this community before posting' then v_denied := true; else raise; end if;
  end;
  if not v_denied then raise exception 'Pending membership must not permit publishing'; end if;
end $$;

-- Members cannot pin; only community owners and moderators can.
select set_config('request.jwt.claim.sub','00000000-0000-0000-0000-000000000002',false);
do $pin_nonmember$
declare v_denied boolean := false;
begin
  begin
    perform public.set_community_post_pinned('30000000-0000-0000-0000-000000000001',true);
  exception when raise_exception then
    if sqlerrm = 'Only community owners and moderators can pin discussions' then v_denied := true; else raise; end if;
  end;
  if not v_denied then raise exception 'Non-member must not pin an open community post'; end if;
end $pin_nonmember$;

select set_config('request.jwt.claim.sub','00000000-0000-0000-0000-000000000004',false);
do $pin_member$
declare v_denied boolean := false;
begin
  begin
    perform public.set_community_post_pinned('30000000-0000-0000-0000-000000000001',true);
  exception when raise_exception then
    if sqlerrm = 'Only community owners and moderators can pin discussions' then v_denied := true; else raise; end if;
  end;
  if not v_denied then raise exception 'Ordinary member must not pin a community post'; end if;
end $pin_member$;

select set_config('request.jwt.claim.sub','00000000-0000-0000-0000-000000000006',false);
do $pin_moderator$
declare
  v_post_three uuid;
  v_post_four uuid;
  v_post_five uuid;
  v_denied boolean := false;
  v_count integer;
begin
  perform public.set_community_post_pinned('30000000-0000-0000-0000-000000000001',true);
  perform public.set_community_post_pinned('30000000-0000-0000-0000-000000000002',true);
  v_post_three := public.create_community_post('20000000-0000-0000-0000-000000000002','Third private pinned discussion','General');
  v_post_four := public.create_community_post('20000000-0000-0000-0000-000000000002','Fourth private pinned discussion','General');
  v_post_five := public.create_community_post('20000000-0000-0000-0000-000000000002','Fifth private pinned discussion','General');

  v_denied := false;
  begin
    insert into public.community_pinned_posts(community_id,post_id,pinned_by)
    values('20000000-0000-0000-0000-000000000002',v_post_three,auth.uid());
  exception when insufficient_privilege then v_denied := true;
  end;
  if not v_denied then raise exception 'Direct pin-table writes must be denied even for moderators'; end if;

  perform public.set_community_post_pinned(v_post_three,true);
  perform public.set_community_post_pinned(v_post_four,true);
  begin
    perform public.set_community_post_pinned(v_post_five,true);
  exception when raise_exception then
    if sqlerrm = 'A community can have at most three pinned discussions' then v_denied := true; else raise; end if;
  end;
  if not v_denied then raise exception 'Pin limit must be three per community'; end if;

  perform public.set_community_post_pinned(v_post_three,false);
  perform public.set_community_post_pinned(v_post_five,true);
  select count(*) into v_count from public.community_pinned_posts;
  if v_count <> 4 then raise exception 'Moderator should retain one open and three private pinned discussions'; end if;
end $pin_moderator$;

select set_config('request.jwt.claim.sub','00000000-0000-0000-0000-000000000002',false);
do $pin_visibility$
declare v_count integer;
begin
  select count(*) into v_count from public.community_pinned_posts;
  if v_count <> 1 then raise exception 'Open pinned post should be visible but private pinned posts must remain hidden'; end if;
end $pin_visibility$;

-- Community moderators may remove/ban ordinary members but cannot alter privileged roles.
select set_config('request.jwt.claim.sub','00000000-0000-0000-0000-000000000006',false);
do $community_member_moderator_actions$
declare v_denied boolean := false; v_status text;
begin
  begin
    perform public.manage_community_member(
      '10000000-0000-0000-0000-000000000001',
      '00000000-0000-0000-0000-000000000007',
      'ban'
    );
  exception when raise_exception then v_denied := true;
  end;
  if not v_denied then raise exception 'Moderator must not ban another moderator'; end if;

  v_denied := false;
  begin
    perform public.manage_community_member(
      '10000000-0000-0000-0000-000000000001',
      '00000000-0000-0000-0000-000000000001',
      'remove'
    );
  exception when raise_exception then v_denied := true;
  end;
  if not v_denied then raise exception 'Moderator must not remove community owner'; end if;

  perform public.manage_community_member(
    '10000000-0000-0000-0000-000000000001',
    '00000000-0000-0000-0000-000000000005',
    'ban'
  );
  select status into v_status from public.community_members
  where community_id='10000000-0000-0000-0000-000000000001'
    and user_id='00000000-0000-0000-0000-000000000005';
  if v_status <> 'banned' then raise exception 'Moderator should be able to ban an ordinary member'; end if;
end $community_member_moderator_actions$;

select set_config('request.jwt.claim.sub','00000000-0000-0000-0000-000000000001',false);
do $community_member_owner_actions$
declare v_denied boolean := false;
begin
  perform public.manage_community_member(
    '10000000-0000-0000-0000-000000000001',
    '00000000-0000-0000-0000-000000000007',
    'remove'
  );
  if exists(select 1 from public.community_members
    where community_id='10000000-0000-0000-0000-000000000001'
      and user_id='00000000-0000-0000-0000-000000000007') then
    raise exception 'Owner should be able to remove a moderator';
  end if;

  v_denied := false;
  begin
    perform public.manage_community_member(
      '10000000-0000-0000-0000-000000000001',
      '00000000-0000-0000-0000-000000000001',
      'remove'
    );
  exception when raise_exception then v_denied := true;
  end;
  if not v_denied then raise exception 'Owner must not remove themselves through member management'; end if;
end $community_member_owner_actions$;

select set_config('request.jwt.claim.sub','00000000-0000-0000-0000-000000000002',false);
do $community_member_nonmember$
declare v_denied boolean := false;
begin
  begin
    perform public.manage_community_member(
      '10000000-0000-0000-0000-000000000001',
      '00000000-0000-0000-0000-000000000004',
      'remove'
    );
  exception when raise_exception then v_denied := true;
  end;
  if not v_denied then raise exception 'Non-member must not manage community members'; end if;
end $community_member_nonmember$;

-- Community descriptive settings are owner-managed and audited; privacy cannot be altered here.
select set_config('request.jwt.claim.sub','00000000-0000-0000-0000-000000000001',false);
do $community_settings_owner$
declare v_name text; v_description text; v_category text; v_privacy text; v_count integer;
begin
  perform public.update_community_details(
    '10000000-0000-0000-0000-000000000001',
    'Updated Community Name',
    'Updated community description',
    'Technology'
  );
  select name,description,category,privacy
  into v_name,v_description,v_category,v_privacy
  from public.communities where id='10000000-0000-0000-0000-000000000001';
  if v_name <> 'Updated Community Name' or v_description <> 'Updated community description'
    or v_category <> 'Technology' or v_privacy <> 'open' then
    raise exception 'Owner update must save details without changing community privacy';
  end if;

  perform public.update_community_details(
    '10000000-0000-0000-0000-000000000001',
    'Updated Community Name',
    'Updated community description',
    'Technology'
  );
  select count(*) into v_count from public.community_settings_audit
  where community_id='10000000-0000-0000-0000-000000000001';
  if v_count <> 1 then raise exception 'Only actual community detail changes should be audited'; end if;

  begin
    update public.communities set privacy='private'
    where id='10000000-0000-0000-0000-000000000001';
    raise exception 'Direct community metadata updates must be denied';
  exception when insufficient_privilege then
    null;
  end;
end $community_settings_owner$;

select set_config('request.jwt.claim.sub','00000000-0000-0000-0000-000000000006',false);
do $community_settings_moderator$
declare v_denied boolean := false;
begin
  begin
    perform public.update_community_details(
      '10000000-0000-0000-0000-000000000001',
      'Moderator attempt',
      'Should not be saved',
      'General'
    );
  exception when raise_exception then v_denied := true;
  end;
  if not v_denied then raise exception 'Moderator must not edit community details'; end if;
end $community_settings_moderator$;

select set_config('request.jwt.claim.sub','00000000-0000-0000-0000-000000000002',false);
do $community_settings_nonmember$
declare v_denied boolean := false;
begin
  begin
    perform public.update_community_details(
      '10000000-0000-0000-0000-000000000001',
      'Visitor attempt',
      'Should not be saved',
      'General'
    );
  exception when raise_exception then v_denied := true;
  end;
  if not v_denied then raise exception 'Non-member must not edit community details'; end if;
end $community_settings_nonmember$;

-- Invite tokens are hashed at rest and invite lifecycle writes use trusted RPCs.
select set_config('request.jwt.claim.sub','00000000-0000-0000-0000-000000000004',false);
do $invite_non_moderator$
declare v_denied boolean := false;
begin
  begin
    perform public.create_community_invite(
      '10000000-0000-0000-0000-000000000001',10,now()+interval '7 days'
    );
  exception when raise_exception then
    if sqlerrm='Moderator permission required' then v_denied := true; else raise; end if;
  end;
  if not v_denied then raise exception 'Ordinary members must not create community invites'; end if;
end $invite_non_moderator$;

select set_config('request.jwt.claim.sub','00000000-0000-0000-0000-000000000006',false);
do $invite_moderator$
declare
  v_token text;
  v_token_to_revoke text;
  v_invite_id uuid;
  v_stored_hash text;
  v_uses integer;
  v_denied boolean := false;
begin
  v_token := public.create_community_invite(
    '20000000-0000-0000-0000-000000000002',1,now()+interval '7 days'
  );
  if length(v_token) <> 64 then raise exception 'Invite token should be high entropy and fixed length'; end if;
  select id,token_hash into v_invite_id,v_stored_hash
  from public.community_invites
  where community_id='20000000-0000-0000-0000-000000000002'
  order by created_at desc limit 1;
  if v_stored_hash=v_token or length(v_stored_hash) <> 64 then
    raise exception 'Invite token must be stored as a SHA-256 digest, never plaintext';
  end if;

  begin
    insert into public.community_invites(community_id,created_by,token_hash)
    values('20000000-0000-0000-0000-000000000002',auth.uid(),repeat('a',64));
    raise exception 'Direct invite inserts must be denied';
  exception when insufficient_privilege then
    null;
  end;

  begin
    update public.community_invites set uses=99 where id=v_invite_id;
    raise exception 'Direct invite updates must be denied';
  exception when insufficient_privilege then
    null;
  end;

  begin
    delete from public.community_invites where id=v_invite_id;
    raise exception 'Direct invite deletes must be denied';
  exception when insufficient_privilege then
    null;
  end;

  v_denied := false;
  begin
    perform public.create_community_invite(
      '20000000-0000-0000-0000-000000000002',1,now()-interval '1 minute'
    );
  exception when raise_exception then
    if sqlerrm='Invite expiry must be in the future' then v_denied := true; else raise; end if;
  end;
  if not v_denied then raise exception 'Expired invite creation must be rejected'; end if;

  v_token_to_revoke := public.create_community_invite(
    '20000000-0000-0000-0000-000000000002',null,null
  );
  select id into v_invite_id from public.community_invites
  where token_hash <> v_stored_hash
  order by created_at desc limit 1;

  v_denied := false;
  begin
    perform public.redeem_community_invite(v_token_to_revoke);
  exception when raise_exception then
    if sqlerrm='You are already a member' then v_denied := true; else raise; end if;
  end;
  if not v_denied then raise exception 'Existing members must not consume invite uses'; end if;
  if (select uses from public.community_invites where id=v_invite_id) <> 0 then
    raise exception 'Already-member redemption must not increment invite usage';
  end if;

  perform public.revoke_community_invite(v_invite_id);
  perform set_config('request.jwt.claim.sub','00000000-0000-0000-0000-000000000002',false);
  v_denied := false;
  begin
    perform public.redeem_community_invite(v_token_to_revoke);
  exception when raise_exception then
    if sqlerrm='Invite link is invalid' then v_denied := true; else raise; end if;
  end;
  if not v_denied then raise exception 'Revoked invite must not be redeemable'; end if;

  perform public.redeem_community_invite(v_token);
  v_denied := false;
  begin
    perform public.redeem_community_invite(v_token);
  exception when raise_exception then
    if sqlerrm='Invite link has reached its usage limit' then v_denied := true; else raise; end if;
  end;
  if not v_denied then raise exception 'One-use invite must reject a second redemption'; end if;

  perform set_config('request.jwt.claim.sub','00000000-0000-0000-0000-000000000006',false);
  select uses into v_uses from public.community_invites where id=(
    select id from public.community_invites where token_hash=v_stored_hash
  );
  if v_uses <> 1 then raise exception 'Invite redemption count must be incremented atomically'; end if;
end $invite_moderator$;

-- Community event visibility, creation, RSVP limits and cancellation.
select set_config('request.jwt.claim.sub','00000000-0000-0000-0000-000000000006',false);
do $community_events_create$
declare v_open uuid; v_private uuid; v_denied boolean := false;
begin
  v_open := public.create_community_event(
    '10000000-0000-0000-0000-000000000001',
    'Open community meetup',
    'A scheduled meetup for open community members.',
    now()+interval '3 days',
    now()+interval '3 days 2 hours',
    'Main hall',
    '',
    2
  );
  v_private := public.create_community_event(
    '20000000-0000-0000-0000-000000000002',
    'Private planning session',
    'A private community event.',
    now()+interval '5 days',
    now()+interval '5 days 2 hours',
    '',
    'https://events.example.test/private',
    20
  );
  insert into community_event_test_ids(open_event,private_event) values(v_open,v_private);

  v_denied := false;
  begin
    perform public.create_community_event(
      '10000000-0000-0000-0000-000000000001',
      'Bad link event',
      '',
      now()+interval '3 days',
      null,
      '',
      'javascript:alert(1)',
      null
    );
  exception when raise_exception then
    if sqlerrm='Online event link must use http or https' then v_denied := true; else raise; end if;
  end;
  if not v_denied then raise exception 'Unsafe event URLs must be rejected'; end if;
end $community_events_create$;

select set_config('request.jwt.claim.sub','00000000-0000-0000-0000-000000000002',false);
do $community_events_open_visibility$
declare v_count integer; v_denied boolean := false; v_open uuid;
begin
  select open_event into v_open from community_event_test_ids;
  select count(*) into v_count from public.get_community_events('10000000-0000-0000-0000-000000000001');
  if v_count <> 1 then raise exception 'Open community events should be visible to non-members'; end if;

  begin
    perform public.set_community_event_rsvp(v_open,'going');
  exception when raise_exception then
    if sqlerrm='Join this community before responding' then v_denied := true; else raise; end if;
  end;
  if not v_denied then raise exception 'Open community non-members must not RSVP'; end if;
end $community_events_open_visibility$;

select set_config('request.jwt.claim.sub','00000000-0000-0000-0000-000000000005',false);
do $community_events_private_visibility$
declare v_denied boolean := false;
begin
  begin
    perform * from public.get_community_events('20000000-0000-0000-0000-000000000002');
  exception when raise_exception then
    if sqlerrm='Community access required' then v_denied := true; else raise; end if;
  end;
  if not v_denied then raise exception 'Private community events must not leak to non-members'; end if;
end $community_events_private_visibility$;

select set_config('request.jwt.claim.sub','00000000-0000-0000-0000-000000000004',false);
do $community_events_rsvp$
declare v_open uuid; v_private uuid; v_denied boolean := false; v_count integer; v_response text;
begin
  select open_event,private_event into v_open,v_private from community_event_test_ids;
  perform public.set_community_event_rsvp(v_open,'going');
  perform public.set_community_event_rsvp(v_private,'interested');

  select viewer_response into v_response
  from public.get_community_events('10000000-0000-0000-0000-000000000001')
  where event_id=v_open;
  if v_response <> 'going' then raise exception 'Viewer RSVP state must be returned'; end if;

  select going_count into v_count
  from public.get_community_events('10000000-0000-0000-0000-000000000001')
  where event_id=v_open;
  if v_count <> 1 then raise exception 'Going RSVP count must be accurate'; end if;

  begin
    insert into public.community_event_rsvps(event_id,user_id,response)
    values(v_open,auth.uid(),'going');
    raise exception 'Direct RSVP writes must be denied';
  exception when insufficient_privilege then
    null;
  end;
end $community_events_rsvp$;

select set_config('request.jwt.claim.sub','00000000-0000-0000-0000-000000000001',false);
do $community_events_capacity$
declare v_open uuid; v_denied boolean := false; v_count integer;
begin
  select open_event into v_open from community_event_test_ids;
  perform public.set_community_event_rsvp(v_open,'going');
  select going_count into v_count
  from public.get_community_events('10000000-0000-0000-0000-000000000001')
  where event_id=v_open;
  if v_count <> 2 then raise exception 'Event should have two confirmed RSVPs'; end if;

  v_denied := false;
  begin
    perform public.update_community_event(
      v_open,'Open community meetup','Lower capacity test',
      now()+interval '3 days',now()+interval '3 days 2 hours','Main hall','',1
    );
  exception when raise_exception then
    if sqlerrm='Capacity cannot be lower than current confirmed RSVPs' then v_denied := true; else raise; end if;
  end;
  if not v_denied then raise exception 'Capacity cannot be lowered below confirmed RSVPs'; end if;
end $community_events_capacity$;

select set_config('request.jwt.claim.sub','00000000-0000-0000-0000-000000000006',false);
do $community_events_full$
declare v_open uuid; v_denied boolean := false; v_response text;
begin
  select open_event into v_open from community_event_test_ids;
  begin
    perform public.set_community_event_rsvp(v_open,'going');
  exception when raise_exception then
    if sqlerrm='This event is full' then v_denied := true; else raise; end if;
  end;
  if not v_denied then raise exception 'Event capacity must be enforced'; end if;

  v_response := public.set_community_event_rsvp(v_open,'interested');
  if v_response <> 'interested' then raise exception 'Interested RSVP should not consume capacity'; end if;

  perform public.cancel_community_event(v_open);
  v_denied := false;
  begin
    perform public.set_community_event_rsvp(v_open,'not_going');
  exception when raise_exception then
    if sqlerrm='This event is cancelled' then v_denied := true; else raise; end if;
  end;
  if not v_denied then raise exception 'Cancelled events must reject RSVP changes'; end if;
end $community_events_full$;

select set_config('request.jwt.claim.sub','00000000-0000-0000-0000-000000000004',false);
do $community_events_member_permissions$
declare v_denied boolean := false; v_open uuid; v_count integer;
begin
  select open_event into v_open from community_event_test_ids;
  begin
    perform public.create_community_event(
      '10000000-0000-0000-0000-000000000001',
      'Member-created event','',now()+interval '4 days',null,'','',null
    );
  exception when raise_exception then
    if sqlerrm='Community moderator permission required' then v_denied := true; else raise; end if;
  end;
  if not v_denied then raise exception 'Ordinary members must not create community events'; end if;

  begin
    select count(*) into v_count from public.community_events;
    raise exception 'Direct event table reads must be denied';
  exception when insufficient_privilege then
    null;
  end;
end $community_events_member_permissions$;

-- Community resources require active membership to suggest and moderator approval to publish.
select set_config('request.jwt.claim.sub','00000000-0000-0000-0000-000000000004',false);
do $community_resources_submit$
declare v_open uuid; v_private uuid; v_denied boolean := false;
begin
  v_open := public.submit_community_resource(
    '10000000-0000-0000-0000-000000000001',
    'Open study guide','A useful reference guide.','https://example.com/study-guide','Learning'
  );
  v_private := public.submit_community_resource(
    '20000000-0000-0000-0000-000000000002',
    'Private planning document','Internal community reference.','https://example.com/private-doc','Planning'
  );
  insert into community_resource_test_ids(open_pending,private_pending) values(v_open,v_private);

  v_denied := false;
  begin
    perform public.submit_community_resource(
      '10000000-0000-0000-0000-000000000001',
      'Unsafe resource','Bad URL','javascript:alert(1)','General'
    );
  exception when raise_exception then
    if sqlerrm='Resource link must be a valid HTTP or HTTPS URL' then v_denied := true; else raise; end if;
  end;
  if not v_denied then raise exception 'Unsafe resource URLs must be rejected'; end if;
end $community_resources_submit$;

select set_config('request.jwt.claim.sub','00000000-0000-0000-0000-000000000005',false);
do $community_resources_private_read$
declare v_denied boolean := false;
begin
  begin
    perform * from public.get_community_resources('20000000-0000-0000-0000-000000000002');
  exception when raise_exception then
    if sqlerrm='Community access required' then v_denied := true; else raise; end if;
  end;
  if not v_denied then raise exception 'Private community resources must not leak to non-members'; end if;
end $community_resources_private_read$;

select set_config('request.jwt.claim.sub','00000000-0000-0000-0000-000000000002',false);
do $community_resources_open_read$
declare v_count integer; v_denied boolean := false;
begin
  select count(*) into v_count from public.get_community_resources('10000000-0000-0000-0000-000000000001');
  if v_count <> 0 then raise exception 'Pending resources must not be public'; end if;

  v_denied := false;
  begin
    perform public.submit_community_resource(
      '10000000-0000-0000-0000-000000000001',
      'Visitor suggestion','','https://example.com/visitor','General'
    );
  exception when raise_exception then
    if sqlerrm='Join this community before suggesting resources' then v_denied := true; else raise; end if;
  end;
  if not v_denied then raise exception 'Non-members must not submit community resources'; end if;
end $community_resources_open_read$;

select set_config('request.jwt.claim.sub','00000000-0000-0000-0000-000000000006',false);
do $community_resources_review$
declare v_open uuid; v_private uuid; v_denied boolean := false; v_count integer;
begin
  select open_pending,private_pending into v_open,v_private from community_resource_test_ids;
  select count(*) into v_count from public.get_community_resources('10000000-0000-0000-0000-000000000001');
  if v_count <> 1 then raise exception 'Moderators should see pending resources'; end if;

  perform public.review_community_resource(v_open,'approved');
  perform public.review_community_resource(v_private,'rejected');
  update community_resource_test_ids set open_approved=v_open;

  v_denied := false;
  begin
    perform public.review_community_resource(v_private,'approved');
  exception when raise_exception then
    if sqlerrm='Only pending resources can be reviewed' then v_denied := true; else raise; end if;
  end;
  if not v_denied then raise exception 'Rejected resources must not be re-reviewed as pending'; end if;
end $community_resources_review$;

select set_config('request.jwt.claim.sub','00000000-0000-0000-0000-000000000002',false);
do $community_resources_publication$
declare v_count integer;
begin
  select count(*) into v_count from public.get_community_resources('10000000-0000-0000-0000-000000000001');
  if v_count <> 1 then raise exception 'Approved resources should be visible in open communities'; end if;
end $community_resources_publication$;

select set_config('request.jwt.claim.sub','00000000-0000-0000-0000-000000000006',false);
do $community_resources_remove$
declare v_open uuid;
begin
  select open_approved into v_open from community_resource_test_ids;
  perform public.review_community_resource(v_open,'removed');
end $community_resources_remove$;

select set_config('request.jwt.claim.sub','00000000-0000-0000-0000-000000000002',false);
do $community_resources_removed_public$
declare v_count integer;
begin
  select count(*) into v_count from public.get_community_resources('10000000-0000-0000-0000-000000000001');
  if v_count <> 0 then raise exception 'Removed resources must disappear from public community view'; end if;
end $community_resources_removed_public$;

select set_config('request.jwt.claim.sub','00000000-0000-0000-0000-000000000004',false);
do $community_resources_private_author$
declare v_count integer;
begin
  select count(*) into v_count from public.get_community_resources('20000000-0000-0000-0000-000000000002');
  if v_count <> 1 then raise exception 'Resource author should retain visibility of own rejected submission'; end if;
  begin
    select count(*) into v_count from public.community_resources;
    raise exception 'Direct resource table reads must be denied';
  exception when insufficient_privilege then
    null;
  end;
end $community_resources_private_author$;

-- Community group chats mirror active membership and preserve message isolation.
select set_config('request.jwt.claim.sub','00000000-0000-0000-0000-000000000004',false);
do $community_chat_create$
declare v_open uuid; v_count integer; v_role text;
begin
  v_open := public.get_community_conversation('10000000-0000-0000-0000-000000000001');
  insert into community_chat_test_ids(open_conversation) values(v_open);

  select count(*) into v_count from public.conversation_members where conversation_id=v_open;
  if v_count <> 3 then raise exception 'Community chat should include only active community members'; end if;

  select role into v_role from public.conversation_members
  where conversation_id=v_open and user_id='00000000-0000-0000-0000-000000000001';
  if v_role <> 'owner' then raise exception 'Community owner role should map to chat owner'; end if;
  select role into v_role from public.conversation_members
  where conversation_id=v_open and user_id='00000000-0000-0000-0000-000000000006';
  if v_role <> 'admin' then raise exception 'Community moderator role should map to chat admin'; end if;

  insert into public.messages(conversation_id,sender_id,body)
  values(v_open,auth.uid(),'Community chat message from active member');
end $community_chat_create$;

select set_config('request.jwt.claim.sub','00000000-0000-0000-0000-000000000002',false);
do $community_chat_nonmember$
declare v_open uuid; v_count integer; v_denied boolean := false;
begin
  select open_conversation into v_open from community_chat_test_ids;
  select count(*) into v_count from public.messages where conversation_id=v_open;
  if v_count <> 0 then raise exception 'Non-member must not read community chat history'; end if;

  begin
    perform public.get_community_conversation('10000000-0000-0000-0000-000000000001');
  exception when raise_exception then
    if sqlerrm='Join this community to access its chat' then v_denied := true; else raise; end if;
  end;
  if not v_denied then raise exception 'Non-member must not open community chat'; end if;
end $community_chat_nonmember$;

select set_config('request.jwt.claim.sub','00000000-0000-0000-0000-000000000002',false);
select public.join_open_community('10000000-0000-0000-0000-000000000001');
do $community_chat_join$
declare v_open uuid; v_count integer; v_same uuid;
begin
  select open_conversation into v_open from community_chat_test_ids;
  select count(*) into v_count from public.conversation_members
  where conversation_id=v_open and user_id=auth.uid();
  if v_count <> 1 then raise exception 'Joining a community should add the user to its chat'; end if;
  v_same := public.get_community_conversation('10000000-0000-0000-0000-000000000001');
  if v_same <> v_open then raise exception 'Community chat should be unique and reused'; end if;
  insert into public.messages(conversation_id,sender_id,body)
  values(v_open,auth.uid(),'Message after joining community chat');
end $community_chat_join$;

select set_config('request.jwt.claim.sub','00000000-0000-0000-0000-000000000006',false);
select public.review_community_membership(
  '10000000-0000-0000-0000-000000000001',
  '00000000-0000-0000-0000-000000000002',
  'banned'
);
do $community_chat_ban_sync$
declare v_open uuid; v_count integer;
begin
  select open_conversation into v_open from community_chat_test_ids;
  select count(*) into v_count from public.conversation_members
  where conversation_id=v_open and user_id='00000000-0000-0000-0000-000000000002';
  if v_count <> 0 then raise exception 'Banned members must be removed from community chat'; end if;
end $community_chat_ban_sync$;

select set_config('request.jwt.claim.sub','00000000-0000-0000-0000-000000000004',false);
select public.leave_community('10000000-0000-0000-0000-000000000001');
do $community_chat_leave_sync$
declare v_open uuid; v_count integer;
begin
  select open_conversation into v_open from community_chat_test_ids;
  select count(*) into v_count from public.conversation_members
  where conversation_id=v_open and user_id=auth.uid();
  if v_count <> 0 then raise exception 'Leaving a community must remove chat access'; end if;
  select count(*) into v_count from public.messages where conversation_id=v_open;
  if v_count <> 0 then raise exception 'Former members must lose access to chat history'; end if;
end $community_chat_leave_sync$;

select set_config('request.jwt.claim.sub','00000000-0000-0000-0000-000000000004',false);
do $community_private_chat$
declare v_private uuid; v_denied boolean := false; v_count integer;
begin
  v_private := public.get_community_conversation('20000000-0000-0000-0000-000000000002');
  update community_chat_test_ids set private_conversation=v_private;
  insert into public.messages(conversation_id,sender_id,body)
  values(v_private,auth.uid(),'Private community chat message');

  perform set_config('request.jwt.claim.sub','00000000-0000-0000-0000-000000000005',false);
  select count(*) into v_count from public.messages where conversation_id=v_private;
  if v_count <> 0 then raise exception 'Non-member must not read private community chat'; end if;
  begin
    perform public.get_community_conversation('20000000-0000-0000-0000-000000000002');
  exception when raise_exception then
    if sqlerrm='Join this community to access its chat' then v_denied := true; else raise; end if;
  end;
  if not v_denied then raise exception 'Non-member must not open private community chat'; end if;
end $community_private_chat$;

-- Community insights are aggregate-only and moderator-restricted.
select set_config('request.jwt.claim.sub','00000000-0000-0000-0000-000000000006',false);
do $community_insights_moderator$
declare v_insights jsonb; v_denied boolean := false;
begin
  v_insights := public.get_community_insights(
    '10000000-0000-0000-0000-000000000001',7
  );
  if (v_insights->>'period_days')::integer <> 7 then raise exception 'Analytics period should be returned'; end if;
  if (v_insights->>'member_count')::integer <> 2 then raise exception 'Analytics should count only active members'; end if;
  if (v_insights->>'posts')::integer < 1 then raise exception 'Community post count should include community posts'; end if;
  if jsonb_array_length(v_insights->'daily_activity') <> 7 then
    raise exception 'Daily activity should include every day in the requested period';
  end if;
  if v_insights ? 'user_ids' or v_insights ? 'member_names' then
    raise exception 'Community insights must not expose member identities';
  end if;

  v_denied := false;
  begin
    perform public.get_community_insights(
      '10000000-0000-0000-0000-000000000001',2
    );
  exception when raise_exception then
    if sqlerrm='Analytics period must be between 7 and 90 days' then v_denied := true; else raise; end if;
  end;
  if not v_denied then raise exception 'Analytics period must be bounded'; end if;
end $community_insights_moderator$;

select set_config('request.jwt.claim.sub','00000000-0000-0000-0000-000000000004',false);
do $community_insights_member$
declare v_denied boolean := false;
begin
  begin
    perform public.get_community_insights(
      '10000000-0000-0000-0000-000000000001',30
    );
  exception when raise_exception then
    if sqlerrm='Community moderator permission required' then v_denied := true; else raise; end if;
  end;
  if not v_denied then raise exception 'Ordinary or former members must not access moderator insights'; end if;
end $community_insights_member$;

select set_config('request.jwt.claim.sub','',false);
do $anonymous$
declare v_denied boolean := false;
begin
  begin
    perform public.create_community_post('10000000-0000-0000-0000-000000000001','Anonymous attempt','General');
  exception when raise_exception then
    if sqlerrm = 'Authentication required' then v_denied := true; else raise; end if;
  end;
  if not v_denied then raise exception 'Unauthenticated publishing must be denied'; end if;
end $anonymous$;

reset role;
select 'Community discussion and interaction access tests passed' as result;
