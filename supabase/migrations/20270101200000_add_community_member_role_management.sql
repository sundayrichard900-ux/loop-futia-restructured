-- Community ownership controls moderator appointments; moderators cannot change roles.
create table if not exists public.community_role_changes (
  id uuid primary key default gen_random_uuid(),
  community_id uuid not null references public.communities(id) on delete cascade,
  actor_id uuid not null references public.profiles(id) on delete cascade,
  target_user_id uuid not null references public.profiles(id) on delete cascade,
  previous_role text not null check (previous_role in ('owner','moderator','member')),
  new_role text not null check (new_role in ('moderator','member')),
  created_at timestamptz not null default now()
);
create index if not exists community_role_changes_community_created_idx
on public.community_role_changes(community_id,created_at desc);

alter table public.community_role_changes enable row level security;
create policy "Community moderators read role-change audit"
on public.community_role_changes
for select to authenticated
using (private.is_community_moderator(community_id));

revoke all on public.community_role_changes from public,anon,authenticated;
grant select on public.community_role_changes to authenticated;

-- All membership status and role changes are performed by trusted RPCs.
revoke update on public.community_members from public,anon,authenticated;

create or replace function public.get_community_member_directory(
  p_community_id uuid,
  p_limit integer default 100
)
returns table (
  user_id uuid,
  display_name text,
  username text,
  avatar_url text,
  member_role text,
  joined_at timestamptz
)
language plpgsql
stable
security definer
set search_path = pg_catalog, public, auth, private
as $function$
declare
  v_limit integer := least(greatest(coalesce(p_limit,100),1),100);
begin
  if not private.is_community_moderator(p_community_id) then
    raise exception 'Community moderator access required';
  end if;

  return query
  select cm.user_id,p.display_name,p.username,p.avatar_url,cm.role,cm.created_at
  from public.community_members cm
  join public.profiles p on p.id=cm.user_id
  where cm.community_id=p_community_id
    and cm.status='active'
  order by
    case cm.role when 'owner' then 0 when 'moderator' then 1 else 2 end,
    cm.created_at asc
  limit v_limit;
end;
$function$;

create or replace function public.set_community_member_role(
  p_community_id uuid,
  p_user_id uuid,
  p_role text
)
returns text
language plpgsql
security definer
set search_path = pg_catalog, public, auth, private
as $function$
declare
  v_actor uuid := auth.uid();
  v_previous_role text;
  v_status text;
begin
  if v_actor is null then raise exception 'Authentication required'; end if;
  if p_role is null or p_role not in ('member','moderator') then
    raise exception 'Only member and moderator roles can be assigned';
  end if;
  if p_user_id=v_actor then
    raise exception 'You cannot change your own community role';
  end if;
  if not exists (
    select 1 from public.community_members cm
    where cm.community_id=p_community_id
      and cm.user_id=v_actor
      and cm.status='active'
      and cm.role='owner'
  ) then
    raise exception 'Community owner access required';
  end if;

  select cm.role,cm.status into v_previous_role,v_status
  from public.community_members cm
  where cm.community_id=p_community_id and cm.user_id=p_user_id
  for update;

  if not found or v_status<>'active' then
    raise exception 'Active community member not found';
  end if;
  if v_previous_role='owner' then
    raise exception 'Community ownership cannot be changed here';
  end if;
  if v_previous_role=p_role then return p_role; end if;

  update public.community_members
  set role=p_role
  where community_id=p_community_id and user_id=p_user_id and status='active';

  insert into public.community_role_changes(
    community_id,actor_id,target_user_id,previous_role,new_role
  ) values (
    p_community_id,v_actor,p_user_id,v_previous_role,p_role
  );

  return p_role;
end;
$function$;

revoke all on function public.get_community_member_directory(uuid,integer) from public,anon;
revoke all on function public.set_community_member_role(uuid,uuid,text) from public,anon;
grant execute on function public.get_community_member_directory(uuid,integer) to authenticated;
grant execute on function public.set_community_member_role(uuid,uuid,text) to authenticated;
