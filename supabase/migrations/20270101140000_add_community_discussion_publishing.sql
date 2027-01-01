-- Community discussion publishing is membership-gated and uses the existing posts RLS
-- policy for subsequent reads, likes and comments.
create or replace function public.create_community_post(
  p_community_id uuid,
  p_content text,
  p_tag text default 'General'
)
returns uuid
language plpgsql
security definer
set search_path = pg_catalog, public, auth, private
as $$
declare
  v_user uuid := auth.uid();
  v_post_id uuid;
begin
  if v_user is null then raise exception 'Authentication required'; end if;
  if char_length(btrim(coalesce(p_content,''))) not between 1 and 3000 then
    raise exception 'Post text must be 1–3000 characters';
  end if;
  if char_length(coalesce(p_tag,'General')) not between 1 and 40 then
    raise exception 'Invalid post category';
  end if;
  if not private.is_community_member(p_community_id) then
    raise exception 'Join this community before posting';
  end if;

  insert into public.posts(user_id,content,tag,community_id,audience)
  values(v_user,btrim(p_content),coalesce(nullif(btrim(p_tag),''),'General'),p_community_id,'everyone')
  returning id into v_post_id;

  return v_post_id;
end;
$$;
revoke all on function public.create_community_post(uuid,text,text) from public,anon;
grant execute on function public.create_community_post(uuid,text,text) to authenticated;

-- Prevent bypassing the membership check by inserting community posts directly
-- through the table API instead of calling create_community_post().
create policy "Community post inserts require active membership"
on public.posts as restrictive
for insert to authenticated
with check (community_id is null or private.is_community_member(community_id));
