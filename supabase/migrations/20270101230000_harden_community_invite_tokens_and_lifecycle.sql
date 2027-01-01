-- Store only a SHA-256 digest of invite tokens; plaintext tokens are returned once.
create schema if not exists extensions;
create extension if not exists pgcrypto with schema extensions;

alter table public.community_invites rename column token to token_hash;

create or replace function private.hash_community_invite_token(p_token text)
returns text
language plpgsql
immutable
security definer
set search_path = pg_catalog
as $function$
declare
  v_schema text;
  v_hash text;
begin
  select n.nspname into v_schema
  from pg_extension e
  join pg_namespace n on n.oid=e.extnamespace
  where e.extname='pgcrypto';
  if v_schema is null then raise exception 'Invite token hashing is unavailable'; end if;
  execute format(
    'select encode(%I.digest(convert_to($1, ''UTF8''), ''sha256''), ''hex'')',
    v_schema
  ) into v_hash using p_token;
  return v_hash;
end;
$function$;
revoke all on function private.hash_community_invite_token(text) from public,anon,authenticated;

-- Invite writes must use these checked RPCs rather than direct table mutations.
revoke insert,update,delete on public.community_invites from public,anon,authenticated;
grant select on public.community_invites to authenticated;

create or replace function public.create_community_invite(
  p_community_id uuid,
  p_max_uses integer default null,
  p_expires_at timestamptz default null
)
returns text
language plpgsql
security definer
set search_path = pg_catalog, public, auth, private
as $function$
declare
  v_token text;
begin
  if auth.uid() is null then raise exception 'Authentication required'; end if;
  if not private.is_community_moderator(p_community_id) then
    raise exception 'Moderator permission required';
  end if;
  if p_max_uses is not null and p_max_uses not between 1 and 1000 then
    raise exception 'Invalid invite usage limit';
  end if;
  if p_expires_at is not null and p_expires_at <= now() then
    raise exception 'Invite expiry must be in the future';
  end if;

  v_token := replace(gen_random_uuid()::text,'-','') || replace(gen_random_uuid()::text,'-','');
  insert into public.community_invites(community_id,created_by,token_hash,max_uses,expires_at)
  values(p_community_id,auth.uid(),private.hash_community_invite_token(v_token),p_max_uses,p_expires_at);
  return v_token;
end;
$function$;
revoke all on function public.create_community_invite(uuid,integer,timestamptz) from public,anon;
grant execute on function public.create_community_invite(uuid,integer,timestamptz) to authenticated;

create or replace function public.redeem_community_invite(p_token text)
returns uuid
language plpgsql
security definer
set search_path = pg_catalog, public, auth, private
as $function$
declare
  v_invite public.community_invites;
  v_user uuid := auth.uid();
begin
  if v_user is null then raise exception 'Authentication required'; end if;
  if p_token is null or length(p_token) <> 64 then raise exception 'Invite link is invalid'; end if;
  select * into v_invite from public.community_invites
  where token_hash=private.hash_community_invite_token(p_token)
  for update;
  if v_invite.id is null then raise exception 'Invite link is invalid'; end if;
  if v_invite.expires_at is not null and v_invite.expires_at <= now() then
    raise exception 'Invite link has expired';
  end if;
  if v_invite.max_uses is not null and v_invite.uses >= v_invite.max_uses then
    raise exception 'Invite link has reached its usage limit';
  end if;
  if exists(
    select 1 from public.community_members
    where community_id=v_invite.community_id and user_id=v_user and status='banned'
  ) then raise exception 'You cannot join this community'; end if;
  if exists(
    select 1 from public.community_members
    where community_id=v_invite.community_id and user_id=v_user and status='active'
  ) then raise exception 'You are already a member'; end if;

  insert into public.community_members(community_id,user_id,role,status,joined_at)
  values(v_invite.community_id,v_user,'member','active',now())
  on conflict(community_id,user_id) do update
  set status='active',joined_at=now()
  where public.community_members.status in ('pending','declined');

  update public.community_invites set uses=uses+1 where id=v_invite.id;
  return v_invite.community_id;
end;
$function$;
revoke all on function public.redeem_community_invite(text) from public,anon;
grant execute on function public.redeem_community_invite(text) to authenticated;

create or replace function public.revoke_community_invite(p_invite_id uuid)
returns void
language plpgsql
security definer
set search_path = pg_catalog, public, auth, private
as $function$
declare
  v_community_id uuid;
begin
  if auth.uid() is null then raise exception 'Authentication required'; end if;
  select community_id into v_community_id
  from public.community_invites where id=p_invite_id for update;
  if v_community_id is null then raise exception 'Invite not found'; end if;
  if not private.is_community_moderator(v_community_id) then
    raise exception 'Moderator permission required';
  end if;
  delete from public.community_invites where id=p_invite_id;
end;
$function$;
revoke all on function public.revoke_community_invite(uuid) from public,anon;
grant execute on function public.revoke_community_invite(uuid) to authenticated;
