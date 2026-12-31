alter table public.stories
  add column if not exists community_id uuid references public.communities(id) on delete cascade;
create index if not exists stories_community_expiry_idx on public.stories(community_id,expires_at desc)
where community_id is not null;

drop policy if exists "Stories visible to author or followed viewers" on public.stories;
create policy "Stories visible to author followers or community members" on public.stories
for select to authenticated using (
  expires_at>now()
  and (
    user_id=(select auth.uid())
    or exists(select 1 from public.follows f where f.follower_id=(select auth.uid()) and f.following_id=stories.user_id)
    or (community_id is not null and private.is_community_member(community_id))
  )
  and not private.is_blocked(user_id)
);
drop policy if exists "Users create own stories" on public.stories;
create policy "Users create own stories for followers or communities" on public.stories
for insert to authenticated with check (
  user_id=(select auth.uid())
  and (community_id is null or private.is_community_member(community_id))
);

drop policy if exists "Users record own story views" on public.story_views;
create policy "Users record permitted story views" on public.story_views
for insert to authenticated with check (
  viewer_id=(select auth.uid())
  and exists(
    select 1 from public.stories s
    where s.id=story_views.story_id and s.expires_at>now()
      and not private.is_blocked(s.user_id)
      and (
        s.user_id=(select auth.uid())
        or exists(select 1 from public.follows f where f.follower_id=(select auth.uid()) and f.following_id=s.user_id)
        or (s.community_id is not null and private.is_community_member(s.community_id))
      )
  )
);
