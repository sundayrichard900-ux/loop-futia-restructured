-- Follow relationships must not expose private-community stories or media.
\set ON_ERROR_STOP on
set role authenticated;

select set_config('request.jwt.claim.sub','00000000-0000-0000-0000-000000000002',false);
do $$
declare v_count integer; v_denied boolean := false;
begin
  select count(*) into v_count from public.stories;
  if v_count <> 2 then raise exception 'Follower should see ordinary and open-community stories, not private story'; end if;
  select count(*) into v_count from storage.objects where bucket_id='loop-stories';
  if v_count <> 2 then raise exception 'Follower should not read private-community story media'; end if;

  begin
    insert into public.story_views(story_id,viewer_id)
    values('30000000-0000-0000-0000-000000000002',auth.uid());
  exception when insufficient_privilege then v_denied := true;
  end;
  if not v_denied then raise exception 'Follower must not record a view of private-community story'; end if;

  insert into public.story_views(story_id,viewer_id)
  values('30000000-0000-0000-0000-000000000001',auth.uid());
end $$;

select set_config('request.jwt.claim.sub','00000000-0000-0000-0000-000000000003',false);
do $$
declare v_count integer;
begin
  select count(*) into v_count from public.stories;
  if v_count <> 1 then raise exception 'Active private-community member should see private story only'; end if;
  select count(*) into v_count from storage.objects where bucket_id='loop-stories';
  if v_count <> 1 then raise exception 'Active member should read private-community story media'; end if;
  insert into public.story_views(story_id,viewer_id)
  values('30000000-0000-0000-0000-000000000002',auth.uid());
end $$;

select set_config('request.jwt.claim.sub','00000000-0000-0000-0000-000000000004',false);
do $$
declare v_count integer;
begin
  select count(*) into v_count from public.stories;
  if v_count <> 0 then raise exception 'Pending member must not see private-community story'; end if;
  select count(*) into v_count from storage.objects where bucket_id='loop-stories';
  if v_count <> 0 then raise exception 'Pending member must not read private-community story media'; end if;
end $$;

select set_config('request.jwt.claim.sub','00000000-0000-0000-0000-000000000001',false);
do $$
declare v_count integer;
begin
  select count(*) into v_count from public.stories;
  if v_count <> 3 then raise exception 'Story author should retain access to own stories'; end if;
  select count(*) into v_count from storage.objects where bucket_id='loop-stories';
  if v_count <> 3 then raise exception 'Story author should retain access to own story media'; end if;
end $$;

reset role;
select 'Private community story visibility tests passed' as result;
