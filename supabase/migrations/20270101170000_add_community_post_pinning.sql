-- Community moderators can pin a small, curated set of discussions.
create table if not exists public.community_pinned_posts (
  community_id uuid not null references public.communities(id) on delete cascade,
  post_id uuid not null references public.posts(id) on delete cascade,
  pinned_by uuid not null references public.profiles(id) on delete cascade,
  created_at timestamptz not null default now(),
  primary key (community_id, post_id),
  unique (post_id)
);

create index if not exists community_pinned_posts_order_idx
on public.community_pinned_posts(community_id, created_at desc);

alter table public.community_pinned_posts enable row level security;

create policy "Pinned posts follow community post visibility"
on public.community_pinned_posts
for select to authenticated
using (
  exists (
    select 1 from public.posts p
    where p.id = community_pinned_posts.post_id
      and p.community_id = community_pinned_posts.community_id
  )
);

revoke all on public.community_pinned_posts from public, anon, authenticated;
grant select on public.community_pinned_posts to authenticated;

create or replace function public.set_community_post_pinned(
  p_post_id uuid,
  p_pinned boolean
)
returns void
language plpgsql
security definer
set search_path = pg_catalog, public, auth, private
as $function$
declare
  v_user uuid := auth.uid();
  v_community_id uuid;
  v_count integer;
begin
  if v_user is null then raise exception 'Authentication required'; end if;

  select p.community_id into v_community_id
  from public.posts p
  where p.id = p_post_id;

  if v_community_id is null then
    raise exception 'Community discussion not found';
  end if;

  if not private.is_community_moderator(v_community_id) then
    raise exception 'Only community owners and moderators can pin discussions';
  end if;

  perform 1 from public.communities c
  where c.id = v_community_id
  for update;

  if p_pinned then
    select count(*) into v_count
    from public.community_pinned_posts cpp
    where cpp.community_id = v_community_id;

    if not exists (
      select 1 from public.community_pinned_posts cpp
      where cpp.community_id = v_community_id and cpp.post_id = p_post_id
    ) and v_count >= 3 then
      raise exception 'A community can have at most three pinned discussions';
    end if;

    insert into public.community_pinned_posts(community_id,post_id,pinned_by)
    values(v_community_id,p_post_id,v_user)
    on conflict (community_id,post_id)
    do update set pinned_by = excluded.pinned_by, created_at = now();
  else
    delete from public.community_pinned_posts cpp
    where cpp.community_id = v_community_id and cpp.post_id = p_post_id;
  end if;
end;
$function$;

revoke all on function public.set_community_post_pinned(uuid,boolean) from public, anon;
grant execute on function public.set_community_post_pinned(uuid,boolean) to authenticated;
