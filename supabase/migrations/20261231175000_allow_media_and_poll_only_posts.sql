create or replace function public.create_post_with_poll(
  p_content text,
  p_tag text default 'General',
  p_media jsonb default '[]'::jsonb,
  p_audience text default 'everyone',
  p_poll_question text default null,
  p_poll_options text[] default null
)
returns uuid
language plpgsql
security definer
set search_path = pg_catalog, public, auth
as $$
declare
  v_user uuid := auth.uid();
  v_post_id uuid;
  v_option text;
  v_position smallint := 0;
begin
  if v_user is null then raise exception 'Authentication required'; end if;
  if char_length(coalesce(p_content,'')) > 3000 then raise exception 'Post text is too long'; end if;
  if char_length(btrim(coalesce(p_content,'')))=0
    and jsonb_array_length(coalesce(p_media,'[]'::jsonb))=0
    and nullif(btrim(coalesce(p_poll_question,'')),'') is null
  then raise exception 'Add text, media or a poll'; end if;
  if p_audience not in ('everyone','followers') then raise exception 'Invalid post audience'; end if;
  if jsonb_typeof(coalesce(p_media,'[]'::jsonb)) <> 'array' or jsonb_array_length(coalesce(p_media,'[]'::jsonb)) > 5 then
    raise exception 'Invalid post media';
  end if;
  if p_poll_question is not null then
    if char_length(btrim(p_poll_question)) not between 1 and 180 then raise exception 'Poll question is required'; end if;
    if coalesce(array_length(p_poll_options,1),0) not between 2 and 8 then raise exception 'A poll needs between 2 and 8 options'; end if;
  elsif p_poll_options is not null then
    raise exception 'Poll options require a question';
  end if;

  insert into public.posts(user_id,content,tag,media,audience)
  values(v_user,coalesce(p_content,''),left(coalesce(p_tag,'General'),40),coalesce(p_media,'[]'::jsonb),p_audience)
  returning id into v_post_id;

  if p_poll_question is not null then
    insert into public.post_polls(post_id,question) values(v_post_id,btrim(p_poll_question));
    foreach v_option in array p_poll_options loop
      v_option := btrim(v_option);
      if v_option <> '' then
        v_position := v_position + 1;
        if v_position > 8 or char_length(v_option) > 80 then raise exception 'Invalid poll option'; end if;
        insert into public.poll_options(post_id,label,position) values(v_post_id,v_option,v_position);
      end if;
    end loop;
    if v_position < 2 then raise exception 'A poll needs at least two non-empty options'; end if;
  end if;
  return v_post_id;
end;
$$;
revoke all on function public.create_post_with_poll(text,text,jsonb,text,text,text[]) from public,anon;
grant execute on function public.create_post_with_poll(text,text,jsonb,text,text,text[]) to authenticated;
