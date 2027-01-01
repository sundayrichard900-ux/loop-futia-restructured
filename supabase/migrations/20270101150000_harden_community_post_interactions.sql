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

create or replace function private.can_view_post(p_post_id uuid)
returns boolean
language sql
stable
security definer
set search_path = pg_catalog, public, auth, private
set row_security = off
as $function$
  select exists (
    select 1
    from public.posts p
    where p.id = p_post_id
      and not private.is_blocked(p.user_id)
      and not private.is_muted(p.user_id)
      and (
        p.community_id is null
        or exists (
          select 1 from public.communities c
          where c.id = p.community_id
            and (
              c.privacy = 'open'
              or private.is_community_member(c.id)
              or private.is_community_moderator(c.id)
            )
        )
      )
      and (
        p.audience = 'everyone'
        or p.user_id = (select auth.uid())
        or (
          p.audience = 'followers'
          and exists (
            select 1 from public.follows f
            where f.follower_id = (select auth.uid())
              and f.following_id = p.user_id
          )
        )
        or (
          p.audience = 'community'
          and p.community_id is not null
          and private.is_community_member(p.community_id)
        )
      )
  );
$function$;
revoke all on function private.can_view_post(uuid) from public,anon,authenticated;

create or replace function public.submit_content_report(
  p_target_type text,
  p_target_id uuid,
  p_reason text,
  p_details text default ''
)
returns uuid
language plpgsql
security definer
set search_path = pg_catalog, public, auth, private
as $function$
declare
  v_user uuid := auth.uid();
  v_post_id uuid;
  v_report_id uuid;
  v_details text := left(btrim(coalesce(p_details,'')),1000);
begin
  if v_user is null then raise exception 'Authentication required'; end if;
  if p_target_id is null then raise exception 'Reported content is unavailable'; end if;

  if p_target_type = 'post' then
    v_post_id := p_target_id;
  elsif p_target_type = 'comment' then
    select c.post_id into v_post_id
    from public.comments c
    where c.id = p_target_id;
  else
    raise exception 'Unsupported report target';
  end if;

  if v_post_id is null or not private.can_view_post(v_post_id) then
    raise exception 'Reported content is unavailable';
  end if;
  if p_reason not in ('spam','harassment','hate','violence','sexual_content','misinformation','impersonation','other') then
    raise exception 'Invalid report reason';
  end if;

  insert into public.content_reports(reporter_id,target_type,target_id,reason,details)
  values(v_user,p_target_type,p_target_id,p_reason,v_details)
  returning id into v_report_id;

  return v_report_id;
end;
$function$;

revoke all on function public.submit_content_report(text,uuid,text,text) from public,anon;
grant execute on function public.submit_content_report(text,uuid,text,text) to authenticated;

revoke insert,update,delete on public.content_reports from public,anon,authenticated;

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

