insert into storage.buckets(id,name,public,file_size_limit,allowed_mime_types)
values('loop-stories','loop-stories',false,10485760,array['image/jpeg','image/png','image/webp'])
on conflict(id) do update set public=false,file_size_limit=excluded.file_size_limit,allowed_mime_types=excluded.allowed_mime_types;

drop policy if exists "Users upload own story media" on storage.objects;
create policy "Users upload own story media" on storage.objects
for insert to authenticated with check (
  bucket_id='loop-stories'
  and (storage.foldername(name))[1]=(select auth.uid())::text
);

drop policy if exists "Users read permitted story media" on storage.objects;
create policy "Users read permitted story media" on storage.objects
for select to authenticated using (
  bucket_id='loop-stories'
  and exists(
    select 1 from public.stories s
    where s.media @> jsonb_build_array(jsonb_build_object('path',storage.objects.name))
      and s.expires_at>now()
      and not private.is_blocked(s.user_id)
      and not private.is_muted(s.user_id)
      and (
        s.user_id=(select auth.uid())
        or exists(select 1 from public.follows f where f.follower_id=(select auth.uid()) and f.following_id=s.user_id)
        or (s.community_id is not null and private.is_community_member(s.community_id))
      )
  )
);

drop policy if exists "Users delete own story media" on storage.objects;
create policy "Users delete own story media" on storage.objects
for delete to authenticated using (
  bucket_id='loop-stories'
  and (storage.foldername(name))[1]=(select auth.uid())::text
);
