-- Permit an owner to transfer ownership to one active community member.
alter table public.community_moderation_events
  drop constraint if exists community_moderation_events_action_check;
alter table public.community_moderation_events
  add constraint community_moderation_events_action_check
  check (action in ('remove','ban','promote_moderator','demote_moderator','transfer_ownership'));

create or replace function public.transfer_community_ownership(
  p_community_id uuid,
  p_new_owner_id uuid
)
returns void
language plpgsql
security definer
set search_path = pg_catalog, public, auth, private
as $function$
declare
  v_actor uuid := auth.uid();
  v_actor_role text;
  v_target_role text;
  v_target_status text;
  v_owner_count integer;
begin
  if v_actor is null then raise exception 'Authentication required'; end if;
  if p_new_owner_id is null or p_new_owner_id = v_actor then
    raise exception 'Choose another active community member';
  end if;

  -- Serialize ownership changes for this community.
  perform 1 from public.communities where id=p_community_id for update;
  if not found then raise exception 'Community not found'; end if;

  select role into v_actor_role
  from public.community_members
  where community_id=p_community_id and user_id=v_actor and status='active'
  for update;
  if v_actor_role <> 'owner' or v_actor_role is null then
    raise exception 'Only the active community owner can transfer ownership';
  end if;

  select role,status into v_target_role,v_target_status
  from public.community_members
  where community_id=p_community_id and user_id=p_new_owner_id
  for update;
  if v_target_role is null or v_target_status <> 'active' then
    raise exception 'New owner must be an active community member';
  end if;
  if v_target_role = 'owner' then raise exception 'Target is already an owner'; end if;

  select count(*) into v_owner_count
  from public.community_members
  where community_id=p_community_id and role='owner' and status='active';
  if v_owner_count <> 1 then
    raise exception 'Ownership transfer requires exactly one active owner';
  end if;

  update public.community_members
  set role='moderator'
  where community_id=p_community_id and user_id=v_actor;
  update public.community_members
  set role='owner'
  where community_id=p_community_id and user_id=p_new_owner_id;

  insert into public.community_moderation_events(community_id,actor_id,target_user_id,action)
  values(p_community_id,v_actor,p_new_owner_id,'transfer_ownership');
end;
$function$;

revoke all on function public.transfer_community_ownership(uuid,uuid) from public,anon;
grant execute on function public.transfer_community_ownership(uuid,uuid) to authenticated;
