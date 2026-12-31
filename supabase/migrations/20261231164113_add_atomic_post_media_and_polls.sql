-- Atomic publishing for image/audio posts and polls.
create or replace function public.create_post_with_poll(
  p_content text,
  p_tag text default 'General',
  p_media jsonb default '[]'::jsonb,
  p_audience text default 'everyone',
  p_poll_question text default null,
  p_poll_options text[] default null
)
returns uuid language plpgsql security definer
set search_path = pg_catalog, public, auth
as $$
declare
  v_user uuid := auth.uid();
  v_post_id uuid;
  v_option text;
  v_position smallint := 0;
  v_unique_count integer;
begin
  if v_user is null then raise exception 'Authentication required'; end if;
  if char_length(btrim(coalesce(p_content,''))) not between 1 and 3000 then raise exception 'Post text must be 1–3000 characters'; end if;
  if char_length(coalesce(p_tag,'General')) not between 1 and 40 then raise exception 'Invalid post category'; end if;
  if p_audience not in ('everyone','followers') then raise exception 'Invalid post audience'; end if;
  if jsonb_typeof(coalesce(p_media,'[]'::jsonb)) <> 'array' or jsonb_array_length(coalesce(p_media,'[]'::jsonb)) > 5 then
    raise exception 'A post can contain up to five media attachments';
  end if;
  if p_poll_question is not null then
    if char_length(btrim(p_poll_question)) not between 1 and 180 then raise exception 'Poll question must be 1–180 characters'; end if;
    if cardinality(coalesce(p_poll_options,'{}'::text[])) not between 2 and 8 then raise exception 'A poll needs 2–8 options'; end if;
    select count(distinct lower(btrim(option_text))) into v_unique_count from unnest(p_poll_options) as o(option_text);
    if v_unique_count < 2 then raise exception 'Poll options must be unique'; end if;
  end if;

  insert into public.posts(user_id,content,tag,media,audience)
  values(v_user,btrim(p_content),coalesce(nullif(btrim(p_tag),''),'General'),coalesce(p_media,'[]'::jsonb),p_audience)
  returning id into v_post_id;

  if p_poll_question is not null then
    insert into public.post_polls(post_id,question) values(v_post_id,btrim(p_poll_question));
    foreach v_option in array p_poll_options loop
      v_option := btrim(v_option);
      if char_length(v_option) not between 1 and 80 then raise exception 'Poll options must be 1–80 characters'; end if;
      if not exists(select 1 from public.poll_options where post_id=v_post_id and lower(label)=lower(v_option)) then
        insert into public.poll_options(post_id,label,position) values(v_post_id,v_option,v_position);
        v_position := v_position + 1;
      end if;
    end loop;
  end if;
  return v_post_id;
end;
$$;
revoke all on function public.create_post_with_poll(text,text,jsonb,text,text,text[]) from public,anon;
grant execute on function public.create_post_with_poll(text,text,jsonb,text,text,text[]) to authenticated;

insert into storage.buckets(id,name,public,file_size_limit,allowed_mime_types)
values('loop-post-audio','loop-post-audio',true,26214400,array['audio/m4a','audio/mp4','audio/aac','audio/mpeg','audio/wav'])
on conflict(id) do nothing;

create policy "Users upload own post audio" on storage.objects
for insert to authenticated with check (
  bucket_id='loop-post-audio' and (storage.foldername(name))[1]=(select auth.uid())::text
);
create policy "Users update own post audio" on storage.objects
for update to authenticated using (
  bucket_id='loop-post-audio' and (storage.foldername(name))[1]=(select auth.uid())::text
) with check (
  bucket_id='loop-post-audio' and (storage.foldername(name))[1]=(select auth.uid())::text
);
create policy "Users delete own post audio" on storage.objects
for delete to authenticated using (
  bucket_id='loop-post-audio' and (storage.foldername(name))[1]=(select auth.uid())::text
);
