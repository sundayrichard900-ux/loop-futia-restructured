alter table public.community_invites rename column token_hash to token;

create or replace function public.create_community_invite(
  p_community_id uuid,p_max_uses integer default null,p_expires_at timestamptz default null
)
returns text language plpgsql security definer
set search_path = pg_catalog, public, auth, private
as $$
declare v_token text;
begin
  if auth.uid() is null then raise exception 'Authentication required'; end if;
  if not private.is_community_moderator(p_community_id) then raise exception 'Moderator permission required'; end if;
  if p_max_uses is not null and p_max_uses not between 1 and 1000 then raise exception 'Invalid invite usage limit'; end if;
  if p_expires_at is not null and p_expires_at <= now() then raise exception 'Invite expiry must be in the future'; end if;
  v_token := replace(gen_random_uuid()::text,'-','') || replace(gen_random_uuid()::text,'-','');
  insert into public.community_invites(community_id,created_by,token,max_uses,expires_at)
  values(p_community_id,auth.uid(),v_token,p_max_uses,p_expires_at);
  return v_token;
end;
$$;
revoke all on function public.create_community_invite(uuid,integer,timestamptz) from public,anon;
grant execute on function public.create_community_invite(uuid,integer,timestamptz) to authenticated;

create or replace function public.redeem_community_invite(p_token text)
returns uuid language plpgsql security definer
set search_path = pg_catalog, public, auth
as $$
declare v_invite public.community_invites; v_user uuid := auth.uid();
begin
  if v_user is null then raise exception 'Authentication required'; end if;
  select * into v_invite from public.community_invites
  where token=p_token for update;
  if v_invite.id is null then raise exception 'Invite link is invalid'; end if;
  if v_invite.expires_at is not null and v_invite.expires_at <= now() then raise exception 'Invite link has expired'; end if;
  if v_invite.max_uses is not null and v_invite.uses >= v_invite.max_uses then raise exception 'Invite link has reached its usage limit'; end if;
  if exists(select 1 from public.community_members where community_id=v_invite.community_id and user_id=v_user and status='banned') then
    raise exception 'You cannot join this community';
  end if;
  insert into public.community_members(community_id,user_id,role,status,joined_at)
  values(v_invite.community_id,v_user,'member','active',now())
  on conflict(community_id,user_id) do update set status='active',joined_at=now()
  where public.community_members.status in ('pending','declined');
  update public.community_invites set uses=uses+1 where id=v_invite.id;
  return v_invite.community_id;
end;
$$;
revoke all on function public.redeem_community_invite(text) from public,anon;
grant execute on function public.redeem_community_invite(text) to authenticated;
