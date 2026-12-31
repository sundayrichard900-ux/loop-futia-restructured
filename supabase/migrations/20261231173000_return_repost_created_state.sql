drop function if exists public.repost_post(uuid,text);
create or replace function public.repost_post(p_post_id uuid,p_quote text default '')
returns boolean language plpgsql security definer
set search_path = pg_catalog, public, auth, private
as $$
declare v_user uuid := auth.uid(); v_author uuid; v_community uuid; v_inserted uuid;
begin
  if v_user is null then raise exception 'Authentication required'; end if;
  select user_id,community_id into v_author,v_community from public.posts p
  where p.id=p_post_id
    and not private.is_blocked(p.user_id)
    and (
      p.audience='everyone'
      or p.user_id=v_user
      or (p.audience='followers' and exists(select 1 from public.follows f where f.follower_id=v_user and f.following_id=p.user_id))
      or (p.audience='community' and p.community_id is not null and private.is_community_member(p.community_id))
    )
    and (p.community_id is null or exists(select 1 from public.communities c where c.id=p.community_id and
      (c.privacy='open' or private.is_community_member(c.id) or private.is_community_moderator(c.id))));
  if v_author is null then raise exception 'This post cannot be reposted'; end if;
  insert into public.post_reposts(post_id,user_id,quote)
  values(p_post_id,v_user,left(coalesce(p_quote,''),1000))
  on conflict(post_id,user_id) do nothing
  returning id into v_inserted;
  if v_inserted is not null then return true; end if;
  update public.post_reposts set quote=left(coalesce(p_quote,''),1000),created_at=now()
  where post_id=p_post_id and user_id=v_user;
  return false;
end;
$$;
revoke all on function public.repost_post(uuid,text) from public,anon;
grant execute on function public.repost_post(uuid,text) to authenticated;
