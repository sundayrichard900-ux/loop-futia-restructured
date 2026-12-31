drop policy if exists "Reposts visible to authenticated" on public.post_reposts;
create policy "Reposts visible to allowed viewers" on public.post_reposts
for select to authenticated using (
  not private.is_blocked(user_id) and not private.is_muted(user_id)
);
revoke insert,update on public.post_reposts from authenticated;

create or replace function public.repost_post(p_post_id uuid,p_quote text default '')
returns void language plpgsql security definer
set search_path = pg_catalog, public, auth, private
as $$
declare v_user uuid := auth.uid(); v_author uuid; v_community uuid;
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
  on conflict(post_id,user_id) do update set quote=excluded.quote,created_at=now();
end;
$$;
revoke all on function public.repost_post(uuid,text) from public,anon;
grant execute on function public.repost_post(uuid,text) to authenticated;

create or replace function private.notify_post_repost()
returns trigger language plpgsql security definer
set search_path = pg_catalog, public, auth
as $$
declare v_author uuid;
begin
  select user_id into v_author from public.posts where id=new.post_id;
  if v_author is not null and v_author<>new.user_id then
    insert into public.notifications(recipient_id,actor_id,kind,entity_type,entity_id,payload)
    values(v_author,new.user_id,'repost','post',new.post_id,jsonb_build_object('repost_id',new.id));
  end if;
  return new;
end;
$$;
drop trigger if exists post_reposts_notify on public.post_reposts;
create trigger post_reposts_notify after insert on public.post_reposts
for each row execute function private.notify_post_repost();
