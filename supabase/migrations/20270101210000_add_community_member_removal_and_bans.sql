-- Remove or ban members without allowing moderators to alter community roles.
create or replace function public.manage_community_member(
  p_community_id uuid,
  p_user_id uuid,
  p_action text
)
returns text
language plpgsql
security definer
set search_path = pg_catalog, public, auth, private
as $function$
declare
  v_actor uuid := auth.uid();
  v_actor_role text;
  v_target_role text;
  v_target_status text;
begin
  if v_actor is null then raise exception 'Authentication required'; end if;
  if p_user_id = v_actor then raise exception 'You cannot apply this action to yourself'; end if;
  if p_action not in ('remove','ban') then raise exception 'Invalid member action'; end if;

  select role into v_actor_role
  from public.community_members
  where community_id=p_community_id and user_id=v_actor and status='active'
  for update;
  if v_actor_role is null or v_actor_role not in ('owner','moderator') then
    raise exception 'Moderator permission required';
  end if;

  select role,status into v_target_role,v_target_status
  from public.community_members
  where community_id=p_community_id and user_id=p_user_id
  for update;
  if v_target_role is null or v_target_status <> 'active' then
    raise exception 'Active community member not found';
  end if;
  if v_target_role='owner' then raise exception 'Community owners cannot be removed'; end if;
  if v_actor_role='moderator' and v_target_role<>'member' then
    raise exception 'Moderators can only remove or ban ordinary members';
  end if;

  if p_action='remove' then
    delete from public.community_members
    where community_id=p_community_id and user_id=p_user_id;
  else
    update public.community_members set status='banned'
    where community_id=p_community_id and user_id=p_user_id;
  end if;
  return p_action;
end;
$function$;

revoke all on function public.manage_community_member(uuid,uuid,text) from public,anon;
grant execute on function public.manage_community_member(uuid,uuid,text) to authenticated;
