-- Each community gets one private group conversation; membership follows community access.
create table public.community_conversations (
  community_id uuid primary key references public.communities(id) on delete cascade,
  conversation_id uuid not null unique references public.conversations(id) on delete cascade,
  created_at timestamptz not null default now()
);
alter table public.community_conversations enable row level security;
revoke all on public.community_conversations from public,anon,authenticated;

create or replace function private.sync_community_conversation_member()
returns trigger
language plpgsql
security definer
set search_path = pg_catalog, public, auth, private
as $function$
declare
  v_community_id uuid;
  v_user_id uuid;
  v_status text;
  v_role text;
  v_conversation_id uuid;
begin
  if TG_OP='DELETE' then
    v_community_id := OLD.community_id;
    v_user_id := OLD.user_id;
    v_status := 'removed';
    v_role := null;
  else
    v_community_id := NEW.community_id;
    v_user_id := NEW.user_id;
    v_status := NEW.status;
    v_role := NEW.role;
  end if;

  select conversation_id into v_conversation_id
  from public.community_conversations
  where community_id=v_community_id;
  if v_conversation_id is null then
    if TG_OP='DELETE' then return OLD; else return NEW; end if;
  end if;

  if v_status<>'active' then
    delete from public.conversation_members
    where conversation_id=v_conversation_id and user_id=v_user_id;
  else
    insert into public.conversation_members(conversation_id,user_id,role)
    values(
      v_conversation_id,
      v_user_id,
      case v_role when 'owner' then 'owner' when 'moderator' then 'admin' else 'member' end
    )
    on conflict(conversation_id,user_id) do update
    set role=excluded.role;
  end if;

  if TG_OP='DELETE' then return OLD; else return NEW; end if;
end;
$function$;
revoke all on function private.sync_community_conversation_member() from public,anon,authenticated;

create trigger sync_community_conversation_membership
after insert or update of status,role or delete on public.community_members
for each row execute function private.sync_community_conversation_member();

create or replace function public.get_community_conversation(p_community_id uuid)
returns uuid
language plpgsql
security definer
set search_path = pg_catalog, public, auth, private
as $function$
declare
  v_conversation_id uuid;
  v_name text;
  v_created_by uuid;
begin
  if auth.uid() is null then raise exception 'Authentication required'; end if;
  if not private.is_community_member(p_community_id) then
    raise exception 'Join this community to access its chat';
  end if;

  select name,created_by into v_name,v_created_by
  from public.communities where id=p_community_id for update;
  if v_name is null then raise exception 'Community not found'; end if;

  select conversation_id into v_conversation_id
  from public.community_conversations
  where community_id=p_community_id
  for update;

  if v_conversation_id is null then
    insert into public.conversations(kind,title,created_by)
    values('group',left(v_name,80),v_created_by)
    returning id into v_conversation_id;

    insert into public.community_conversations(community_id,conversation_id)
    values(p_community_id,v_conversation_id);
  end if;

  -- Reconcile membership on first access and repair any missed trigger sync.
  insert into public.conversation_members(conversation_id,user_id,role)
  select
    v_conversation_id,
    cm.user_id,
    case cm.role when 'owner' then 'owner' when 'moderator' then 'admin' else 'member' end
  from public.community_members cm
  where cm.community_id=p_community_id and cm.status='active'
  on conflict(conversation_id,user_id) do update set role=excluded.role;

  return v_conversation_id;
end;
$function$;
revoke all on function public.get_community_conversation(uuid) from public,anon;
grant execute on function public.get_community_conversation(uuid) to authenticated;
