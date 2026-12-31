-- LOOP production hardening: indexes, notification events and transactional polls.
create index if not exists comments_parent_post_idx on public.comments(parent_comment_id,post_id);
create index if not exists comments_user_idx on public.comments(user_id);
create index if not exists communities_created_by_idx on public.communities(created_by);
create index if not exists community_invites_community_idx on public.community_invites(community_id);
create index if not exists community_invites_created_by_idx on public.community_invites(created_by);
create index if not exists conversations_created_by_idx on public.conversations(created_by);
create index if not exists messages_reply_to_idx on public.messages(reply_to_id);
create index if not exists notifications_actor_idx on public.notifications(actor_id);
create index if not exists poll_votes_option_idx on public.poll_votes(option_id);
create index if not exists poll_votes_user_idx on public.poll_votes(user_id);
create index if not exists story_views_viewer_idx on public.story_views(viewer_id);
create index if not exists typing_states_user_idx on public.typing_states(user_id);
create index if not exists user_blocks_blocked_idx on public.user_blocks(blocked_id);
create index if not exists user_mutes_muted_idx on public.user_mutes(muted_id);

drop policy if exists "Post owners manage poll options" on public.poll_options;
create policy "Post owners create poll options" on public.poll_options
for insert to authenticated with check (
  exists(select 1 from public.posts p where p.id=post_id and p.user_id=(select auth.uid()))
);
drop policy if exists "Users vote once as themselves" on public.poll_votes;
revoke insert,update,delete on public.post_polls,public.poll_options,public.poll_votes from authenticated;
grant select on public.post_polls,public.poll_options,public.poll_votes to authenticated;

create or replace function public.create_post_poll(
  p_post_id uuid,p_question text,p_options text[],p_ends_at timestamptz default null
)
returns uuid language plpgsql security definer
set search_path = pg_catalog, public, auth
as $$
declare v_user uuid := auth.uid(); v_option text;
begin
  if v_user is null then raise exception 'Authentication required'; end if;
  if not exists(select 1 from public.posts p where p.id=p_post_id and p.user_id=v_user) then
    raise exception 'Only the post author can add a poll';
  end if;
  if char_length(btrim(coalesce(p_question,''))) not between 1 and 180 then raise exception 'Poll question must be 1–180 characters'; end if;
  if cardinality(p_options) not between 2 and 8 then raise exception 'A poll needs 2–8 options'; end if;
  if p_ends_at is not null and p_ends_at <= now() then raise exception 'Poll end time must be in the future'; end if;
  insert into public.post_polls(post_id,question,ends_at) values(p_post_id,btrim(p_question),p_ends_at);
  for v_option in select distinct btrim(x) from unnest(p_options) x loop
    if char_length(v_option) not between 1 and 80 then raise exception 'Poll options must be 1–80 characters'; end if;
    insert into public.poll_options(post_id,label,position)
    values(p_post_id,v_option,(select count(*)::smallint from public.poll_options where post_id=p_post_id));
  end loop;
  if (select count(*) from public.poll_options where post_id=p_post_id) < 2 then raise exception 'A poll needs at least two unique options'; end if;
  return p_post_id;
end;
$$;
revoke all on function public.create_post_poll(uuid,text,text[],timestamptz) from public,anon;
grant execute on function public.create_post_poll(uuid,text,text[],timestamptz) to authenticated;

create or replace function public.vote_on_poll(p_post_id uuid,p_option_id uuid)
returns void language plpgsql security definer
set search_path = pg_catalog, public, auth
as $$
declare v_user uuid := auth.uid();
begin
  if v_user is null then raise exception 'Authentication required'; end if;
  if not exists(
    select 1 from public.post_polls pp join public.poll_options po on po.post_id=pp.post_id
    where pp.post_id=p_post_id and po.id=p_option_id and (pp.ends_at is null or pp.ends_at>now())
  ) then raise exception 'This poll is closed or the option is invalid'; end if;
  insert into public.poll_votes(post_id,option_id,user_id)
  values(p_post_id,p_option_id,v_user)
  on conflict(post_id,user_id) do update set option_id=excluded.option_id,created_at=now();
end;
$$;
revoke all on function public.vote_on_poll(uuid,uuid) from public,anon;
grant execute on function public.vote_on_poll(uuid,uuid) to authenticated;

create or replace function private.notify_post_like()
returns trigger language plpgsql security definer
set search_path = pg_catalog, public
as $$
declare v_recipient uuid;
begin
  select user_id into v_recipient from public.posts where id=new.post_id;
  if v_recipient is not null and v_recipient<>new.user_id then
    insert into public.notifications(recipient_id,actor_id,kind,entity_type,entity_id)
    values(v_recipient,new.user_id,'like','post',new.post_id);
  end if;
  return new;
end;
$$;
create or replace function private.notify_comment()
returns trigger language plpgsql security definer
set search_path = pg_catalog, public
as $$
declare v_post_owner uuid; v_parent_owner uuid;
begin
  select user_id into v_post_owner from public.posts where id=new.post_id;
  if new.parent_comment_id is not null then
    select user_id into v_parent_owner from public.comments where id=new.parent_comment_id;
  end if;
  insert into public.notifications(recipient_id,actor_id,kind,entity_type,entity_id)
  select distinct recipient,new.user_id,case when recipient=v_parent_owner then 'reply' else 'comment' end,'post',new.post_id
  from unnest(array[v_post_owner,v_parent_owner]) recipient
  where recipient is not null and recipient<>new.user_id;
  return new;
end;
$$;
create or replace function private.notify_follow()
returns trigger language plpgsql security definer
set search_path = pg_catalog, public
as $$
begin
  if new.follower_id<>new.following_id then
    insert into public.notifications(recipient_id,actor_id,kind,entity_type,entity_id)
    values(new.following_id,new.follower_id,'follow','profile',new.follower_id);
  end if;
  return new;
end;
$$;
create or replace function private.notify_message()
returns trigger language plpgsql security definer
set search_path = pg_catalog, public
as $$
begin
  insert into public.notifications(recipient_id,actor_id,kind,entity_type,entity_id,payload)
  select cm.user_id,new.sender_id,'message','conversation',new.conversation_id,
    jsonb_build_object('message_id',new.id,'preview',left(new.body,120),'message_type',new.message_type)
  from public.conversation_members cm
  where cm.conversation_id=new.conversation_id and cm.user_id<>new.sender_id;
  return new;
end;
$$;
create or replace function private.notify_community_request()
returns trigger language plpgsql security definer
set search_path = pg_catalog, public
as $$
begin
  if new.status='pending' then
    insert into public.notifications(recipient_id,actor_id,kind,entity_type,entity_id,payload)
    select cm.user_id,new.user_id,'community_request','community',new.community_id,
      jsonb_build_object('community_id',new.community_id)
    from public.community_members cm
    where cm.community_id=new.community_id and cm.status='active' and cm.role in ('owner','moderator');
  elsif new.status='active' and old.status='pending' then
    insert into public.notifications(recipient_id,actor_id,kind,entity_type,entity_id)
    values(new.user_id,auth.uid(),'community_join','community',new.community_id);
  end if;
  return new;
end;
$$;

drop trigger if exists loop_notify_post_like on public.post_likes;
create trigger loop_notify_post_like after insert on public.post_likes
for each row execute function private.notify_post_like();
drop trigger if exists loop_notify_comment on public.comments;
create trigger loop_notify_comment after insert on public.comments
for each row execute function private.notify_comment();
drop trigger if exists loop_notify_follow on public.follows;
create trigger loop_notify_follow after insert on public.follows
for each row execute function private.notify_follow();
drop trigger if exists loop_notify_message on public.messages;
create trigger loop_notify_message after insert on public.messages
for each row execute function private.notify_message();
drop trigger if exists loop_notify_community_request on public.community_members;
create trigger loop_notify_community_request after insert or update of status on public.community_members
for each row execute function private.notify_community_request();

create or replace function public.request_community_membership(p_community_id uuid)
returns text language plpgsql security definer
set search_path = pg_catalog, public, auth
as $$
declare v_user uuid := auth.uid(); v_privacy text; v_status text;
begin
  if v_user is null then raise exception 'Authentication required'; end if;
  select privacy into v_privacy from public.communities where id=p_community_id;
  if v_privacy is null then raise exception 'Community not found'; end if;
  if v_privacy <> 'private' then raise exception 'Open communities can be joined directly'; end if;
  insert into public.community_members(community_id,user_id,role,status)
  values(p_community_id,v_user,'member','pending')
  on conflict(community_id,user_id) do update set status='pending'
  where public.community_members.status='declined';
  select status into v_status from public.community_members where community_id=p_community_id and user_id=v_user;
  if v_status='banned' then raise exception 'You cannot request access to this community'; end if;
  return v_status;
end;
$$;
revoke all on function public.request_community_membership(uuid) from public,anon;
grant execute on function public.request_community_membership(uuid) to authenticated;

create or replace function public.create_conversation(
  p_kind text,p_participant_ids uuid[],p_title text default null
)
returns uuid language plpgsql security definer
set search_path = pg_catalog, public, auth, private
as $$
declare
  v_user uuid := auth.uid(); v_participants uuid[]; v_other uuid; v_key text; v_id uuid;
begin
  if v_user is null then raise exception 'Authentication required'; end if;
  if p_kind not in ('direct','group') then raise exception 'Invalid conversation type'; end if;
  select array_agg(distinct participant_id order by participant_id) into v_participants
  from unnest(coalesce(p_participant_ids,'{}'::uuid[]) || array[v_user]) as p(participant_id);
  if cardinality(v_participants)<2 or cardinality(v_participants)>50 then raise exception 'A conversation must have between 2 and 50 participants'; end if;
  if exists(select 1 from public.user_blocks b where
    ((b.blocker_id=v_user and b.blocked_id=any(v_participants)) or (b.blocked_id=v_user and b.blocker_id=any(v_participants)))) then
    raise exception 'A conversation cannot be created with a blocked account';
  end if;
  if p_kind='direct' then
    if cardinality(v_participants)<>2 then raise exception 'Direct conversations require exactly two people'; end if;
    v_other := v_participants[1];
    if v_other=v_user then v_other:=v_participants[2]; end if;
    v_key := least(v_user::text,v_other::text) || ':' || greatest(v_user::text,v_other::text);
    select id into v_id from public.conversations where direct_key=v_key;
    if v_id is not null then return v_id; end if;
  else
    if nullif(btrim(p_title),'') is null then raise exception 'Group title is required'; end if;
  end if;
  insert into public.conversations(kind,title,direct_key,created_by)
  values(p_kind,case when p_kind='group' then left(btrim(p_title),80) else null end,v_key,v_user)
  on conflict(direct_key) do nothing returning id into v_id;
  if v_id is null and p_kind='direct' then select id into v_id from public.conversations where direct_key=v_key; end if;
  if v_id is null then raise exception 'Could not create conversation'; end if;
  insert into public.conversation_members(conversation_id,user_id,role)
  select v_id,participant_id,case when participant_id=v_user then 'owner' else 'member' end
  from unnest(v_participants) as p(participant_id) on conflict do nothing;
  return v_id;
end;
$$;
revoke all on function public.create_conversation(text,uuid[],text) from public,anon;
grant execute on function public.create_conversation(text,uuid[],text) to authenticated;

do $$
begin
  if exists(select 1 from pg_publication where pubname='supabase_realtime') then
    if not exists(select 1 from pg_publication_tables where pubname='supabase_realtime' and schemaname='public' and tablename='typing_states') then
      alter publication supabase_realtime add table public.typing_states;
    end if;
  end if;
end $$;
