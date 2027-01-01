-- Validate community discussion publishing, pinning and polls without trust/moderation expansion.
set role authenticated;
create temporary table discussion_test_posts(slot integer primary key,post_id uuid);

select set_config('request.jwt.claim.sub','00000000-0000-0000-0000-000000000004',false);
do $publish$
declare v_post uuid; v_denied boolean:=false;
begin
  v_post:=public.create_community_post(
    '10000000-0000-0000-0000-000000000001','Member discussion','Community');
  insert into discussion_test_posts values(1,v_post);
  perform set_config('request.jwt.claim.sub','00000000-0000-0000-0000-000000000002',false);
  begin
    perform public.create_community_post(
      '20000000-0000-0000-0000-000000000002','Private discussion','Community');
  exception when raise_exception then v_denied:=true;
  end;
  if not v_denied then raise exception 'Non-member must not publish into private community'; end if;
  v_denied:=false;
  begin
    insert into public.posts(user_id,content,community_id,audience)
    values(auth.uid(),'Direct insert bypass','10000000-0000-0000-0000-000000000001','everyone');
  exception when insufficient_privilege then v_denied:=true;
  end;
  if not v_denied then raise exception 'Direct community post inserts must be membership-gated'; end if;
  perform set_config('request.jwt.claim.sub','00000000-0000-0000-0000-000000000004',false);
  insert into discussion_test_posts values
    (2,public.create_community_post('10000000-0000-0000-0000-000000000001','Second discussion','Community')),
    (3,public.create_community_post('10000000-0000-0000-0000-000000000001','Third discussion','Community')),
    (4,public.create_community_post('10000000-0000-0000-0000-000000000001','Fourth discussion','Community'));
end $publish$;

select set_config('request.jwt.claim.sub','00000000-0000-0000-0000-000000000006',false);
do $pin$
declare v_denied boolean:=false; v_count integer;
begin
  perform public.set_community_post_pinned((select post_id from discussion_test_posts where slot=1),true);
  perform public.set_community_post_pinned((select post_id from discussion_test_posts where slot=2),true);
  perform public.set_community_post_pinned((select post_id from discussion_test_posts where slot=3),true);
  select count(*) into v_count from public.community_pinned_posts
  where community_id='10000000-0000-0000-0000-000000000001';
  if v_count<>3 then raise exception 'Moderator pins should be stored'; end if;
  begin
    perform public.set_community_post_pinned((select post_id from discussion_test_posts where slot=4),true);
  exception when raise_exception then v_denied:=true;
  end;
  if not v_denied then raise exception 'Community pin limit must be enforced'; end if;
end $pin$;

select set_config('request.jwt.claim.sub','00000000-0000-0000-0000-000000000004',false);
do $poll$
declare v_post uuid; v_option uuid; v_count integer;
begin
  v_post:=public.create_community_poll_post(
    '10000000-0000-0000-0000-000000000001',
    'Choose a community activity','Which activity should we host?',
    array['Workshop','Meetup','Hackathon']);
  select count(*) into v_count from public.poll_options where post_id=v_post;
  if v_count<>3 then raise exception 'Community poll should create all options'; end if;
  select id into v_option from public.poll_options where post_id=v_post order by position limit 1;
  perform public.vote_on_community_poll(v_post,v_option);
  select count(*) into v_count from public.poll_votes where post_id=v_post and user_id=auth.uid();
  if v_count<>1 then raise exception 'Community member vote should be saved'; end if;
  insert into discussion_test_posts values(5,v_post);
end $poll$;

select set_config('request.jwt.claim.sub','00000000-0000-0000-0000-000000000002',false);
do $poll_access$
declare v_post uuid; v_option uuid; v_denied boolean:=false;
begin
  select post_id into v_post from discussion_test_posts where slot=5;
  select id into v_option from public.poll_options where post_id=v_post limit 1;
  begin
    perform public.vote_on_community_poll(v_post,v_option);
  exception when raise_exception then v_denied:=true;
  end;
  if not v_denied then raise exception 'Non-members must not vote in community polls'; end if;
end $poll_access$;
reset role;
