create or replace function public.leave_community(p_community_id uuid)
returns void language plpgsql security definer
set search_path = pg_catalog, public, auth
as $$
declare v_user uuid := auth.uid(); v_role text; v_owner_count integer;
begin
  if v_user is null then raise exception 'Authentication required'; end if;
  select role into v_role from public.community_members
  where community_id=p_community_id and user_id=v_user and status='active' for update;
  if v_role is null then raise exception 'You are not an active member'; end if;
  if v_role='owner' then
    select count(*) into v_owner_count from public.community_members
    where community_id=p_community_id and role='owner' and status='active';
    if v_owner_count <= 1 then raise exception 'Transfer community ownership before leaving'; end if;
  end if;
  delete from public.community_members where community_id=p_community_id and user_id=v_user;
end;
$$;
revoke all on function public.leave_community(uuid) from public,anon;
grant execute on function public.leave_community(uuid) to authenticated;
