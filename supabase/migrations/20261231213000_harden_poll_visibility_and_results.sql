drop policy if exists "Poll options visible with poll" on public.poll_options;
create policy "Poll options visible with poll" on public.poll_options
for select to authenticated using (
  exists(select 1 from public.post_polls pp where pp.post_id=poll_options.post_id)
);

drop policy if exists "Poll votes visible to authenticated" on public.poll_votes;
revoke select,insert,update,delete on public.poll_votes from authenticated;

create or replace function public.get_poll_results(p_post_ids uuid[])
returns table(
  post_id uuid, question text, ends_at timestamptz,
  option_id uuid, option_label text, option_position smallint,
  vote_count bigint, viewer_option_id uuid
)
language sql stable security definer
set search_path = pg_catalog, public, auth, private
as $$
  select p.id,pp.question,pp.ends_at,po.id,po.label,po.position,
    count(v.user_id),mine.option_id
  from public.posts p
  join public.post_polls pp on pp.post_id=p.id
  join public.poll_options po on po.post_id=p.id
  left join public.poll_votes v on v.option_id=po.id
  left join public.poll_votes mine on mine.post_id=p.id and mine.user_id=(select auth.uid())
  where p.id=any(coalesce(p_post_ids,'{}'::uuid[]))
    and not private.is_blocked(p.user_id)
    and (
      p.audience='everyone'
      or p.user_id=(select auth.uid())
      or (p.audience='followers' and exists(select 1 from public.follows f where f.follower_id=(select auth.uid()) and f.following_id=p.user_id))
      or (p.audience='community' and p.community_id is not null and private.is_community_member(p.community_id))
    )
    and (
      p.community_id is null
      or exists(select 1 from public.communities c where c.id=p.community_id and
        (c.privacy='open' or private.is_community_member(c.id) or private.is_community_moderator(c.id)))
    )
  group by p.id,pp.question,pp.ends_at,po.id,po.label,po.position,mine.option_id;
$$;
revoke all on function public.get_poll_results(uuid[]) from public,anon;
grant execute on function public.get_poll_results(uuid[]) to authenticated;

create or replace function public.vote_on_poll(p_post_id uuid,p_option_id uuid)
returns void language plpgsql security definer
set search_path = pg_catalog, public, auth, private
as $$
declare v_user uuid := auth.uid();
begin
  if v_user is null then raise exception 'Authentication required'; end if;
  if not exists(
    select 1 from public.posts p join public.post_polls pp on pp.post_id=p.id
    join public.poll_options po on po.post_id=p.id
    where p.id=p_post_id and po.id=p_option_id
      and (pp.ends_at is null or pp.ends_at>now())
      and not private.is_blocked(p.user_id)
      and (
        p.audience='everyone' or p.user_id=v_user
        or (p.audience='followers' and exists(select 1 from public.follows f where f.follower_id=v_user and f.following_id=p.user_id))
        or (p.audience='community' and p.community_id is not null and private.is_community_member(p.community_id))
      )
      and (p.community_id is null or exists(select 1 from public.communities c where c.id=p.community_id and
        (c.privacy='open' or private.is_community_member(c.id) or private.is_community_moderator(c.id))))
  ) then raise exception 'This poll is unavailable or closed'; end if;
  insert into public.poll_votes(post_id,option_id,user_id)
  values(p_post_id,p_option_id,v_user)
  on conflict(post_id,user_id) do update set option_id=excluded.option_id,created_at=now();
end;
$$;
revoke all on function public.vote_on_poll(uuid,uuid) from public,anon;
grant execute on function public.vote_on_poll(uuid,uuid) to authenticated;
