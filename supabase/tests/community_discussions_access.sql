-- Access and publishing assertions for create_community_post.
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
  select count(*) into v_count from public.posts
  where community_id='10000000-0000-0000-0000-000000000001';
  if v_count <> 1 then raise exception 'Open community posts should be visible to non-members'; end if;

  select count(*) into v_count from public.posts
  where community_id='20000000-0000-0000-0000-000000000002';
  if v_count <> 0 then raise exception 'Private community posts leaked to a non-member'; end if;

  begin
    insert into public.posts(user_id,content,community_id,audience)
    values(auth.uid(),'Direct insert attempt','20000000-0000-0000-0000-000000000002','everyone');
  exception when insufficient_privilege then
    v_denied := true;
  end;
  if not v_denied then raise exception 'Direct insert into a private community must be denied'; end if;

  v_denied := false;
  begin
    insert into public.posts(user_id,content,community_id,audience)
    values(auth.uid(),'Open community direct insert attempt','10000000-0000-0000-0000-000000000001','everyone');
  exception when insufficient_privilege then
    v_denied := true;
  end;
  if not v_denied then raise exception 'Direct insert into an open community must require membership'; end if;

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

select set_config('request.jwt.claim.sub','00000000-0000-0000-0000-000000000001',false);
do $$
declare v_post_id uuid; v_count integer;
begin
  v_post_id := public.create_community_post(
    '20000000-0000-0000-0000-000000000002',
    'Member-only private discussion',
    'General'
  );
  if not exists(select 1 from public.posts where id=v_post_id and user_id=auth.uid()) then
    raise exception 'Active member publishing did not persist the post';
  end if;
  select count(*) into v_count from public.posts
  where community_id='20000000-0000-0000-0000-000000000002';
  if v_count <> 2 then raise exception 'Active private member should see both private posts'; end if;

  v_post_id := public.create_community_post(
    '10000000-0000-0000-0000-000000000001',
    'Member discussion in open community',
    'General'
  );
  if not exists(select 1 from public.posts where id=v_post_id) then
    raise exception 'Active member could not publish in open community';
  end if;
end $$;

select set_config('request.jwt.claim.sub','00000000-0000-0000-0000-000000000003',false);
do $$
declare v_denied boolean := false;
begin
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
select 'Community discussion access tests passed' as result;
