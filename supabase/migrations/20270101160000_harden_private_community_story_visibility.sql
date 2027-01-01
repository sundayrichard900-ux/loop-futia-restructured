-- A follow relationship must never override a private community boundary.
alter table public.stories enable row level security;
alter table public.story_views enable row level security;
alter table storage.objects enable row level security;

create policy "Private community stories require community access"
on public.stories as restrictive
for select to authenticated
using (
  user_id = (select auth.uid())
  or community_id is null
  or exists (
    select 1 from public.communities c
    where c.id = stories.community_id
      and (
        c.privacy = 'open'
        or private.is_community_member(c.id)
        or private.is_community_moderator(c.id)
      )
  )
);

create policy "Story views inherit story visibility"
on public.story_views as restrictive
for select to authenticated
using (exists (
  select 1 from public.stories s where s.id = story_views.story_id
));

create policy "Story view inserts require visible story"
on public.story_views as restrictive
for insert to authenticated
with check (
  viewer_id = (select auth.uid())
  and exists (
    select 1 from public.stories s
    where s.id = story_views.story_id
      and s.expires_at > now()
  )
);

create policy "Private community story media requires community access"
on storage.objects as restrictive
for select to authenticated
using (
  bucket_id <> 'loop-stories'
  or exists (
    select 1 from public.stories s
    where s.media @> jsonb_build_array(jsonb_build_object('path', storage.objects.name))
      and s.expires_at > now()
      and (
        s.user_id = (select auth.uid())
        or s.community_id is null
        or exists (
          select 1 from public.communities c
          where c.id = s.community_id
            and (
              c.privacy = 'open'
              or private.is_community_member(c.id)
              or private.is_community_moderator(c.id)
            )
        )
      )
  )
);
