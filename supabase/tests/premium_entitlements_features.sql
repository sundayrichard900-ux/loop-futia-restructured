-- Verify server-managed entitlements and caller-only snapshots.
set role authenticated;
select set_config('request.jwt.claim.sub','00000000-0000-0000-0000-000000000003',false);
do $empty$
declare v record;
begin
  select * into v from public.get_my_entitlements();
  if v.plan<>'free' or v.status<>'inactive' or cardinality(v.entitlements)<>0 then
    raise exception 'Missing entitlement row must resolve to free/inactive';
  end if;
end $empty$;

do $no_direct_access$
declare v_denied boolean:=false;
begin
  begin execute 'select * from public.user_entitlements'; exception when insufficient_privilege then v_denied:=true; end;
  if not v_denied then raise exception 'Authenticated users must not read entitlement table directly'; end if;
  v_denied:=false;
  begin
    insert into public.user_entitlements(user_id,plan,status)
    values(auth.uid(),'premium','active');
  exception when insufficient_privilege then v_denied:=true;
  end;
  if not v_denied then raise exception 'Authenticated users must not write entitlement rows directly'; end if;
end $no_direct_access$;
reset role;

set role service_role;
insert into public.user_entitlements(user_id,plan,status,entitlements,expires_at) values
('00000000-0000-0000-0000-000000000001','premium','active',array['custom_profile','premium_badge'],null),
('00000000-0000-0000-0000-000000000002','premium','active',array['custom_profile'],now()-interval '1 day');
reset role;

set role authenticated;
select set_config('request.jwt.claim.sub','00000000-0000-0000-0000-000000000001',false);
do $active$
declare v record;
begin
  select * into v from public.get_my_entitlements();
  if v.plan<>'premium' or v.status<>'active' then raise exception 'Active entitlement must resolve to Premium'; end if;
  if not ('custom_profile'=any(v.entitlements)) then raise exception 'Active feature keys must be returned'; end if;
end $active$;

select set_config('request.jwt.claim.sub','00000000-0000-0000-0000-000000000002',false);
do $expired$
declare v record;
begin
  select * into v from public.get_my_entitlements();
  if v.plan<>'free' or v.status<>'expired' or cardinality(v.entitlements)<>0 then
    raise exception 'Expired entitlement must fail closed to free with no feature keys';
  end if;
end $expired$;
reset role;
