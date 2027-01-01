-- Keep comments and likes inside the visibility boundary of their parent post.
-- The parent posts SELECT policy remains the single source of truth for
-- open/private community visibility, audience rules and blocked authors.
create or replace function private.comment_belongs_to_post(
  p_comment_id text,
  p_post_id text
)
returns boolean
language sql
stable
security definer
set search_path = pg_catalog, public
set row_security = off
as $function$
  select exists (
    select 1 from public.comments c
    where c.id::text = p_comment_id and c.post_id::text = p_post_id
  );
$function$;
revoke all on function private.comment_belongs_to_post(text,text) from public, anon;
grant execute on function private.comment_belongs_to_post(text,text) to authenticated;

alter table public.comments enable row level security;
alter table public.post_likes enable row level security;

create policy "Comments inherit parent post visibility"
on public.comments as restrictive
for select to authenticated
using (exists (
  select 1 from public.posts p where p.id = comments.post_id
));

create policy "Comments can only be added to visible posts"
on public.comments as restrictive
for insert to authenticated
with check (
  user_id = (select auth.uid())
  and exists (select 1 from public.posts p where p.id = comments.post_id and (p.community_id is null or private.is_community_member(p.community_id)))
  and (comments.parent_comment_id is null or private.comment_belongs_to_post(comments.parent_comment_id::text, comments.post_id::text))
);

create policy "Comment owners can update visible-post comments"
on public.comments as restrictive
for update to authenticated
using (
  user_id = (select auth.uid())
  and exists (select 1 from public.posts p where p.id = comments.post_id and (p.community_id is null or private.is_community_member(p.community_id)))
)
with check (
  user_id = (select auth.uid())
  and exists (select 1 from public.posts p where p.id = comments.post_id and (p.community_id is null or private.is_community_member(p.community_id)))
  and (comments.parent_comment_id is null or exists (
    select 1 from public.comments parent
    where parent.id = comments.parent_comment_id and parent.post_id = comments.post_id
  ))
);

create policy "Comment owners can delete visible-post comments"
on public.comments as restrictive
for delete to authenticated
using (
  user_id = (select auth.uid())
  and exists (select 1 from public.posts p where p.id = comments.post_id and (p.community_id is null or private.is_community_member(p.community_id)))
);

create policy "Post likes inherit parent post visibility"
on public.post_likes as restrictive
for select to authenticated
using (exists (
  select 1 from public.posts p where p.id = post_likes.post_id
));

create policy "Users can like visible posts as themselves"
on public.post_likes as restrictive
for insert to authenticated
with check (
  user_id = (select auth.uid())
  and exists (select 1 from public.posts p where p.id = post_likes.post_id and (p.community_id is null or private.is_community_member(p.community_id)))
);

create policy "Users can remove own likes on visible posts"
on public.post_likes as restrictive
for delete to authenticated
using (
  user_id = (select auth.uid())
  and exists (select 1 from public.posts p where p.id = post_likes.post_id and (p.community_id is null or private.is_community_member(p.community_id)))
);

create policy "Reports must target content visible to reporter"
on public.content_reports as restrictive
for insert to authenticated
with check (
  target_type not in ('post','comment')
  or (
    target_type = 'post'
    and exists (select 1 from public.posts p where p.id = content_reports.target_id)
  )
  or (
    target_type = 'comment'
    and exists (select 1 from public.comments c where c.id = content_reports.target_id)
  )
);

