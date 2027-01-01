-- Access and publishing assertions for community posts and their interactions.
\set ON_ERROR_STOP on

do $$
begin
  if has_function_privilege('anon','public.create_community_post(uuid,text,text)','EXECUTE') then
    raise exception 'Anonymous users must not execute create_community_post';
  end if;
end $$;

set role authenticated;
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

select set_config('request.jwt.claim.sub','',false);
do $$
declare v_denied boolean := false;
begin
  begin
    perform public.create_community_post('10000000-0000-0000-0000-000000000001','Anonymous attempt','General');
  exception when raise_exception then
    if sqlerrm = 'Authentication required' then v_denied := true; else raise; end if;
  end;
  if not v_denied then raise exception 'Unauthenticated publishing must be denied'; end if;
end $$;

reset role;

-- Community member management: owner, moderator and member boundaries.
select set_config('request.jwt.claim.sub','00000000-0000-0000-0000-000000000001',false);
do $member_management$
declare v_denied boolean := false; v_role text; v_status text;
begin
  perform public.manage_community_member(
    '10000000-0000-0000-0000-000000000001',
    '00000000-0000-0000-0000-000000000004',
    'promote_moderator'
  );
  select role into v_role from public.community_members
  where community_id='10000000-0000-0000-0000-000000000001'
    and user_id='00000000-0000-0000-0000-000000000004';
  if v_role <> 'moderator' then raise exception 'Owner should be able to promote a member'; end if;
end
$member_management$;

select set_config('request.jwt.claim.sub','00000000-0000-0000-0000-000000000004',false);
do $moderator_limits$
declare v_denied boolean := false; v_role text;
begin
  begin
    perform public.manage_community_member(
      '10000000-0000-0000-0000-000000000001',
      '00000000-0000-0000-0000-000000000005',
      'promote_moderator'
    );
  exception when raise_exception then v_denied := true;
  end;
  if not v_denied then raise exception 'Moderator must not grant moderator roles'; end if;

  begin
    perform public.manage_community_member(
      '10000000-0000-0000-0000-000000000001',
      '00000000-0000-0000-0000-000000000001',
      'remove'
    );
  exception when raise_exception then v_denied := true;
  end;
  if not v_denied then raise exception 'Moderator must not remove the community owner'; end if;

  v_denied := false;
  perform public.manage_community_member(
    '10000000-0000-0000-0000-000000000001',
    '00000000-0000-0000-0000-000000000005',
    'ban'
  );
  select status into v_role from public.community_members
  where community_id='10000000-0000-0000-0000-000000000001'
    and user_id='00000000-0000-0000-0000-000000000005';
  if v_role <> 'banned' then raise exception 'Moderator should be able to ban an ordinary member'; end if;
end
$moderator_limits$;

select set_config('request.jwt.claim.sub','00000000-0000-0000-0000-000000000001',false);
do $owner_limits$
declare v_denied boolean := false; v_role text;
begin
  perform public.manage_community_member(
    '10000000-0000-0000-0000-000000000001',
    '00000000-0000-0000-0000-000000000004',
    'demote_moderator'
  );
  select role into v_role from public.community_members
  where community_id='10000000-0000-0000-0000-000000000001'
    and user_id='00000000-0000-0000-0000-000000000004';
  if v_role <> 'member' then raise exception 'Owner should be able to demote a moderator'; end if;

  v_denied := false;
  begin
    perform public.manage_community_member(
      '10000000-0000-0000-0000-000000000001',
      '00000000-0000-0000-0000-000000000001',
      'remove'
    );
  exception when raise_exception then v_denied := true;
  end;
  if not v_denied then raise exception 'Self-removal through management RPC must be denied'; end if;
end
$owner_limits$;

select set_config('request.jwt.claim.sub','00000000-0000-0000-0000-000000000003',false);
do $non_member_limits$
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
  if not v_denied then raise exception 'Non-moderator must not manage community members'; end if;
end
$non_member_limits$;

-- Ownership transfer is atomic and requires the sole active owner.
select set_config('request.jwt.claim.sub','00000000-0000-0000-0000-000000000001',false);
do $ownership_transfer$
declare v_actor_role text; v_target_role text; v_denied boolean := false;
begin
  perform public.transfer_community_ownership(
    '10000000-0000-0000-0000-000000000001',
    '00000000-0000-0000-0000-000000000004'
  );
  select role into v_actor_role from public.community_members
  where community_id='10000000-0000-0000-0000-000000000001'
    and user_id='00000000-0000-0000-0000-000000000001';
  select role into v_target_role from public.community_members
  where community_id='10000000-0000-0000-0000-000000000001'
    and user_id='00000000-0000-0000-0000-000000000004';
  if v_actor_role <> 'moderator' or v_target_role <> 'owner' then
    raise exception 'Ownership transfer must promote the target and demote the former owner';
  end if;

  begin
    perform public.transfer_community_ownership(
      '10000000-0000-0000-0000-000000000001',
      '00000000-0000-0000-0000-000000000005'
    );
  exception when raise_exception then v_denied := true;
  end;
  if not v_denied then raise exception 'Former owner must not transfer ownership again'; end if;
end
$ownership_transfer$;

set role authenticated;
select set_config('request.jwt.claim.sub','00000000-0000-0000-0000-000000000001',false);
do $audit_owner$
declare v_count integer; v_denied boolean := false;
begin
  select count(*) into v_count from public.community_moderation_events
  where community_id='10000000-0000-0000-0000-000000000001';
  if v_count <> 4 then raise exception 'Community moderator should see all successful moderation events including ownership transfer; found %',v_count; end if;
  begin
    insert into public.community_moderation_events(community_id,actor_id,target_user_id,action)
    values(
      '10000000-0000-0000-0000-000000000001',
      auth.uid(),
      '00000000-0000-0000-0000-000000000004',
      'ban'
    );
  exception when insufficient_privilege then v_denied := true;
  end;
  if not v_denied then raise exception 'Clients must not insert moderation audit events directly'; end if;
end
$audit_owner$;

select set_config('request.jwt.claim.sub','00000000-0000-0000-0000-000000000003',false);
do $audit_non_member$
declare v_count integer;
begin
  select count(*) into v_count from public.community_moderation_events
  where community_id='10000000-0000-0000-0000-000000000001';
  if v_count <> 0 then raise exception 'Non-members must not read community moderation history'; end if;
end
$audit_non_member$;

reset role;
select 'Community discussion, interaction and moderation audit tests passed' as result;
