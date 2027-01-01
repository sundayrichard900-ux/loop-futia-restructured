-- Community poll publishing and voting must require active membership.
create or replace function public.create_community_poll_post(
  p_community_id uuid,
  p_content text,
  p_question text,
  p_options text[],
  p_ends_at timestamptz default null
)
returns uuid
language plpgsql
security definer
set search_path = pg_catalog, public, auth, private
as $function$
declare
  v_user uuid := auth.uid();
  v_post_id uuid;
  v_option text;
  v_position smallint := 0;
  v_unique_count integer;
begin
  if v_user is null then raise exception 'Authentication required'; end if;
  if not exists(select 1 from public.communities c where c.id=p_community_id) then
    raise exception 'Community not found';
  end if;
  if not private.is_community_member(p_community_id) then
    raise exception 'Join this community before posting';
  end if;
  if char_length(btrim(coalesce(p_content,''))) not between 1 and 3000 then
    raise exception 'Discussion text must be 1–3000 characters';
  end if;
  if char_length(btrim(coalesce(p_question,''))) not between 1 and 180 then
    raise exception 'Poll question must be 1–180 characters';
  end if;
  if cardinality(coalesce(p_options,'{}'::text[])) not between 2 and 8 then
    raise exception 'A poll needs 2–8 options';
  end if;
  select count(distinct lower(btrim(option_text)))
  into v_unique_count
  from unnest(p_options) as option_row(option_text);
  if v_unique_count <> cardinality(p_options) then
    raise exception 'Poll options must be unique';
  end if;
  if exists (
    select 1 from unnest(p_options) as option_row(option_text)
    where char_length(btrim(coalesce(option_text,''))) not between 1 and 80
  ) then
    raise exception 'Poll options must be 1–80 characters';
  end if;
  if p_ends_at is not null and p_ends_at <= now() then
    raise exception 'Poll end time must be in the future';
  end if;

  insert into public.posts(user_id,content,tag,community_id,audience)
  values(v_user,btrim(p_content),'Community',p_community_id,'everyone')
  returning id into v_post_id;

  insert into public.post_polls(post_id,question,ends_at)
  values(v_post_id,btrim(p_question),p_ends_at);

  foreach v_option in array p_options loop
    insert into public.poll_options(post_id,label,position)
    values(v_post_id,btrim(v_option),v_position);
    v_position := v_position + 1;
  end loop;

  return v_post_id;
end;
$function$;

revoke all on function public.create_community_poll_post(uuid,text,text,text[],timestamptz) from public, anon;
grant execute on function public.create_community_poll_post(uuid,text,text,text[],timestamptz) to authenticated;

create or replace function public.vote_on_community_poll(
  p_post_id uuid,
  p_option_id uuid
)
returns void
language plpgsql
security definer
set search_path = pg_catalog, public, auth, private
as $function$
declare
  v_user uuid := auth.uid();
  v_community_id uuid;
  v_ends_at timestamptz;
begin
  if v_user is null then raise exception 'Authentication required'; end if;

  select p.community_id, pp.ends_at
  into v_community_id, v_ends_at
  from public.posts p
  join public.post_polls pp on pp.post_id = p.id
  join public.poll_options po on po.post_id = p.id
  where p.id = p_post_id
    and po.id = p_option_id
    and not private.is_blocked(p.user_id)
    and p.audience = 'everyone';

  if not found or v_community_id is null then
    raise exception 'This community poll is unavailable';
  end if;
  if not private.is_community_member(v_community_id) then
    raise exception 'Join this community before voting';
  end if;
  if v_ends_at is not null and v_ends_at <= now() then
    raise exception 'This poll is closed';
  end if;

  insert into public.poll_votes(post_id,option_id,user_id)
  values(p_post_id,p_option_id,v_user)
  on conflict(post_id,user_id)
  do update set option_id=excluded.option_id,created_at=now();
end;
$function$;

revoke all on function public.vote_on_community_poll(uuid,uuid) from public, anon;
grant execute on function public.vote_on_community_poll(uuid,uuid) to authenticated;
