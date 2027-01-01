-- Private, append-only audit trail for community moderation actions.
create table if not exists public.community_moderation_events (
  id uuid primary key default gen_random_uuid(),
  community_id uuid not null references public.communities(id) on delete cascade,
  actor_id uuid references public.profiles(id) on delete set null,
  target_user_id uuid references public.profiles(id) on delete set null,
  action text not null check (action in ('remove','ban','promote_moderator','demote_moderator')),
  created_at timestamptz not null default now()
);
create index if not exists community_moderation_events_community_created_idx
  on public.community_moderation_events(community_id,created_at desc,id desc);

alter table public.community_moderation_events enable row level security;
revoke all on public.community_moderation_events from public,anon;
grant select on public.community_moderation_events to authenticated;
drop policy if exists "Community moderators read moderation history" on public.community_moderation_events;
create policy "Community moderators read moderation history"
on public.community_moderation_events
for select to authenticated
using (private.is_community_moderator(community_id));

-- No authenticated insert/update/delete policy: only trusted server-side RPCs can append events.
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
  if p_action not in ('remove','ban','promote_moderator','demote_moderator') then
    raise exception 'Invalid member action';
  end if;

  select role into v_actor_role
  from public.community_members
  where community_id=p_community_id and user_id=v_actor and status='active'
  for update;
  if v_actor_role not in ('owner','moderator') or v_actor_role is null then
    raise exception 'Moderator permission required';
  end if;

  select role,status into v_target_role,v_target_status
  from public.community_members
  where community_id=p_community_id and user_id=p_user_id
  for update;
  if v_target_role is null or v_target_status <> 'active' then
    raise exception 'Active community member not found';
  end if;
  if v_target_role='owner' then raise exception 'Community owners cannot be removed or demoted'; end if;

  if v_actor_role <> 'owner' then
    if v_target_role <> 'member' or p_action not in ('remove','ban') then
      raise exception 'Only the community owner can change moderator roles';
    end if;
  end if;

  if p_action='promote_moderator' then
    if v_target_role <> 'member' then raise exception 'Only members can be promoted'; end if;
    update public.community_members set role='moderator'
    where community_id=p_community_id and user_id=p_user_id;
  elsif p_action='demote_moderator' then
    if v_target_role <> 'moderator' then raise exception 'Target is not a moderator'; end if;
    update public.community_members set role='member'
    where community_id=p_community_id and user_id=p_user_id;
  elsif p_action='remove' then
    delete from public.community_members
    where community_id=p_community_id and user_id=p_user_id;
  elsif p_action='ban' then
    update public.community_members set status='banned'
    where community_id=p_community_id and user_id=p_user_id;
  end if;

  insert into public.community_moderation_events(community_id,actor_id,target_user_id,action)
  values(p_community_id,v_actor,p_user_id,p_action);

  return p_action;
end;
$function$;

revoke all on function public.manage_community_member(uuid,uuid,text) from public,anon;
grant execute on function public.manage_community_member(uuid,uuid,text) to authenticated;
