-- LOOP production social, messaging, community and safety foundation.
-- Additive only: existing accounts, posts, comments, likes and follows are retained.

create schema if not exists private;
revoke all on schema private from public;
grant usage on schema private to authenticated;

-- Profile and post extensions.
alter table public.profiles
  add column if not exists bio text not null default '',
  add column if not exists role_label text not null default '';

alter table public.profiles
  drop constraint if exists profiles_bio_length_check;
alter table public.profiles
  add constraint profiles_bio_length_check check (char_length(bio) <= 280);
alter table public.profiles
  drop constraint if exists profiles_role_label_length_check;
alter table public.profiles
  add constraint profiles_role_label_length_check check (char_length(role_label) <= 60);

create table if not exists public.communities (
  id uuid primary key default gen_random_uuid(),
  slug text not null unique,
  name text not null check (char_length(name) between 2 and 70),
  description text not null default '' check (char_length(description) <= 500),
  category text not null default 'General' check (char_length(category) between 1 and 40),
  privacy text not null default 'open' check (privacy in ('open','private')),
  created_by uuid not null references public.profiles(id) on delete cascade,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table if not exists public.community_members (
  community_id uuid not null references public.communities(id) on delete cascade,
  user_id uuid not null references public.profiles(id) on delete cascade,
  role text not null default 'member' check (role in ('owner','moderator','member')),
  status text not null default 'active' check (status in ('pending','active','declined','banned')),
  joined_at timestamptz,
  created_at timestamptz not null default now(),
  primary key (community_id,user_id)
);
create index if not exists community_members_user_status_idx on public.community_members(user_id,status,created_at desc);
create index if not exists community_members_community_status_idx on public.community_members(community_id,status,created_at desc);

alter table public.posts
  add column if not exists community_id uuid references public.communities(id) on delete set null,
  add column if not exists media jsonb not null default '[]'::jsonb,
  add column if not exists audience text not null default 'everyone'
    check (audience in ('everyone','followers','community'));
create index if not exists posts_community_created_idx on public.posts(community_id,created_at desc,id desc);
create index if not exists posts_user_created_idx on public.posts(user_id,created_at desc,id desc);

create table if not exists public.conversations (
  id uuid primary key default gen_random_uuid(),
  kind text not null check (kind in ('direct','group')),
  title text check (title is null or char_length(title) between 1 and 80),
  direct_key text unique,
  created_by uuid not null references public.profiles(id) on delete cascade,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  last_message_at timestamptz not null default now(),
  constraint conversations_direct_key_kind_check check (
    (kind = 'direct' and direct_key is not null and title is null)
    or (kind = 'group' and direct_key is null)
  )
);
create index if not exists conversations_last_message_idx on public.conversations(last_message_at desc);

create table if not exists public.conversation_members (
  conversation_id uuid not null references public.conversations(id) on delete cascade,
  user_id uuid not null references public.profiles(id) on delete cascade,
  role text not null default 'member' check (role in ('owner','admin','member')),
  joined_at timestamptz not null default now(),
  last_read_at timestamptz,
  muted_until timestamptz,
  archived_at timestamptz,
  primary key (conversation_id,user_id)
);
create index if not exists conversation_members_user_idx on public.conversation_members(user_id,archived_at);

create table if not exists public.messages (
  id uuid primary key default gen_random_uuid(),
  conversation_id uuid not null references public.conversations(id) on delete cascade,
  sender_id uuid not null references public.profiles(id) on delete cascade,
  client_message_id uuid not null,
  body text not null default '' check (char_length(body) <= 5000),
  message_type text not null default 'text' check (message_type in ('text','image','audio','file','system')),
  media jsonb not null default '[]'::jsonb,
  reply_to_id uuid references public.messages(id) on delete set null,
  created_at timestamptz not null default now(),
  edited_at timestamptz,
  deleted_at timestamptz,
  unique(sender_id,client_message_id),
  constraint messages_nonempty_payload_check check (
    message_type = 'system' or char_length(btrim(body)) > 0 or jsonb_array_length(media) > 0
  )
);
create index if not exists messages_conversation_created_idx on public.messages(conversation_id,created_at desc,id desc);
create index if not exists messages_sender_created_idx on public.messages(sender_id,created_at desc);

create table if not exists public.message_receipts (
  message_id uuid not null references public.messages(id) on delete cascade,
  user_id uuid not null references public.profiles(id) on delete cascade,
  delivered_at timestamptz,
  read_at timestamptz,
  primary key(message_id,user_id)
);
create index if not exists message_receipts_user_unread_idx on public.message_receipts(user_id,read_at) where read_at is null;

create table if not exists public.typing_states (
  conversation_id uuid not null references public.conversations(id) on delete cascade,
  user_id uuid not null references public.profiles(id) on delete cascade,
  expires_at timestamptz not null,
  primary key(conversation_id,user_id)
);

create table if not exists public.post_bookmarks (
  post_id uuid not null references public.posts(id) on delete cascade,
  user_id uuid not null references public.profiles(id) on delete cascade,
  created_at timestamptz not null default now(),
  primary key(post_id,user_id)
);
create index if not exists post_bookmarks_user_created_idx on public.post_bookmarks(user_id,created_at desc);

create table if not exists public.post_reposts (
  id uuid primary key default gen_random_uuid(),
  post_id uuid not null references public.posts(id) on delete cascade,
  user_id uuid not null references public.profiles(id) on delete cascade,
  quote text not null default '' check (char_length(quote) <= 1000),
  created_at timestamptz not null default now(),
  unique(post_id,user_id)
);
create index if not exists post_reposts_user_created_idx on public.post_reposts(user_id,created_at desc);

create table if not exists public.user_blocks (
  blocker_id uuid not null references public.profiles(id) on delete cascade,
  blocked_id uuid not null references public.profiles(id) on delete cascade,
  created_at timestamptz not null default now(),
  primary key(blocker_id,blocked_id),
  check(blocker_id <> blocked_id)
);
create table if not exists public.user_mutes (
  muter_id uuid not null references public.profiles(id) on delete cascade,
  muted_id uuid not null references public.profiles(id) on delete cascade,
  created_at timestamptz not null default now(),
  primary key(muter_id,muted_id),
  check(muter_id <> muted_id)
);

create table if not exists public.content_reports (
  id uuid primary key default gen_random_uuid(),
  reporter_id uuid not null references public.profiles(id) on delete cascade,
  target_type text not null check (target_type in ('post','comment','profile','message','community')),
  target_id uuid not null,
  reason text not null check (reason in ('spam','harassment','hate','violence','sexual_content','misinformation','impersonation','other')),
  details text not null default '' check (char_length(details) <= 1000),
  status text not null default 'open' check (status in ('open','reviewing','resolved','dismissed')),
  created_at timestamptz not null default now(),
  unique(reporter_id,target_type,target_id)
);
create index if not exists content_reports_status_created_idx on public.content_reports(status,created_at);

create table if not exists public.notifications (
  id uuid primary key default gen_random_uuid(),
  recipient_id uuid not null references public.profiles(id) on delete cascade,
  actor_id uuid references public.profiles(id) on delete set null,
  kind text not null check (kind in ('like','comment','reply','follow','mention','repost','community_request','community_join','message','system')),
  entity_type text,
  entity_id uuid,
  payload jsonb not null default '{}'::jsonb,
  read_at timestamptz,
  created_at timestamptz not null default now()
);
create index if not exists notifications_recipient_created_idx on public.notifications(recipient_id,created_at desc);
create index if not exists notifications_unread_idx on public.notifications(recipient_id,created_at desc) where read_at is null;

create table if not exists public.push_tokens (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.profiles(id) on delete cascade,
  token text not null unique,
  platform text not null check (platform in ('ios','android','web')),
  device_name text,
  updated_at timestamptz not null default now()
);
create index if not exists push_tokens_user_idx on public.push_tokens(user_id);

create table if not exists public.user_interests (
  user_id uuid not null references public.profiles(id) on delete cascade,
  interest text not null check (char_length(interest) between 1 and 40),
  created_at timestamptz not null default now(),
  primary key(user_id,interest)
);

create table if not exists public.stories (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.profiles(id) on delete cascade,
  media jsonb not null,
  caption text not null default '' check (char_length(caption) <= 240),
  created_at timestamptz not null default now(),
  expires_at timestamptz not null default (now() + interval '24 hours'),
  check (expires_at > created_at)
);
create index if not exists stories_user_expiry_idx on public.stories(user_id,expires_at desc);
create index if not exists stories_expiry_idx on public.stories(expires_at);

create table if not exists public.story_views (
  story_id uuid not null references public.stories(id) on delete cascade,
  viewer_id uuid not null references public.profiles(id) on delete cascade,
  viewed_at timestamptz not null default now(),
  primary key(story_id,viewer_id)
);

create table if not exists public.post_polls (
  post_id uuid primary key references public.posts(id) on delete cascade,
  question text not null check (char_length(question) between 1 and 180),
  ends_at timestamptz,
  created_at timestamptz not null default now()
);
create table if not exists public.poll_options (
  id uuid primary key default gen_random_uuid(),
  post_id uuid not null references public.post_polls(post_id) on delete cascade,
  label text not null check (char_length(label) between 1 and 80),
  position smallint not null check (position between 0 and 7),
  unique(post_id,position)
);
create table if not exists public.poll_votes (
  post_id uuid not null references public.post_polls(post_id) on delete cascade,
  option_id uuid not null references public.poll_options(id) on delete cascade,
  user_id uuid not null references public.profiles(id) on delete cascade,
  created_at timestamptz not null default now(),
  primary key(post_id,user_id)
);

create table if not exists public.community_invites (
  id uuid primary key default gen_random_uuid(),
  community_id uuid not null references public.communities(id) on delete cascade,
  created_by uuid not null references public.profiles(id) on delete cascade,
  token_hash text not null unique,
  max_uses integer check (max_uses is null or max_uses between 1 and 1000),
  uses integer not null default 0 check (uses >= 0),
  expires_at timestamptz,
  created_at timestamptz not null default now()
);

-- Safe membership predicates used by RLS. They are not exposed through the Data API.
create or replace function private.is_conversation_member(p_conversation_id uuid)
returns boolean language sql stable security definer
set search_path = pg_catalog, public, auth
as $$
  select exists (
    select 1 from public.conversation_members cm
    where cm.conversation_id = p_conversation_id
      and cm.user_id = (select auth.uid())
  );
$$;

create or replace function private.is_community_member(p_community_id uuid)
returns boolean language sql stable security definer
set search_path = pg_catalog, public, auth
as $$
  select exists (
    select 1 from public.community_members cm
    where cm.community_id = p_community_id
      and cm.user_id = (select auth.uid())
      and cm.status = 'active'
  );
$$;

create or replace function private.is_community_moderator(p_community_id uuid)
returns boolean language sql stable security definer
set search_path = pg_catalog, public, auth
as $$
  select exists (
    select 1 from public.community_members cm
    where cm.community_id = p_community_id
      and cm.user_id = (select auth.uid())
      and cm.status = 'active'
      and cm.role in ('owner','moderator')
  );
$$;

create or replace function private.is_blocked(p_other_user_id uuid)
returns boolean language sql stable security definer
set search_path = pg_catalog, public, auth
as $$
  select exists (
    select 1 from public.user_blocks b
    where (b.blocker_id = (select auth.uid()) and b.blocked_id = p_other_user_id)
       or (b.blocker_id = p_other_user_id and b.blocked_id = (select auth.uid()))
  );
$$;

grant execute on all functions in schema private to authenticated;

-- Conversations are created atomically with membership; direct chats are unique per pair.
create or replace function public.create_conversation(
  p_kind text,
  p_participant_ids uuid[],
  p_title text default null
)
returns uuid
language plpgsql
security definer
set search_path = pg_catalog, public, auth, private
as $$
declare
  v_user uuid := auth.uid();
  v_participants uuid[];
  v_other uuid;
  v_key text;
  v_id uuid;
begin
  if v_user is null then raise exception 'Authentication required'; end if;
  if p_kind not in ('direct','group') then raise exception 'Invalid conversation type'; end if;
  select array_agg(distinct participant_id order by participant_id) into v_participants
  from unnest(coalesce(p_participant_ids, '{}'::uuid[]) || array[v_user]) as p(participant_id);
  if cardinality(v_participants) < 2 or cardinality(v_participants) > 50 then
    raise exception 'A conversation must have between 2 and 50 participants';
  end if;
  if p_kind = 'direct' then
    if cardinality(v_participants) <> 2 then raise exception 'Direct conversations require exactly two people'; end if;
    v_other := v_participants[1];
    if v_other = v_user then v_other := v_participants[2]; end if;
    v_key := least(v_user::text,v_other::text) || ':' || greatest(v_user::text,v_other::text);
    select id into v_id from public.conversations where direct_key = v_key;
    if v_id is not null then return v_id; end if;
  else
    if nullif(btrim(p_title),'') is null then raise exception 'Group title is required'; end if;
  end if;
  insert into public.conversations(kind,title,direct_key,created_by)
  values(p_kind,case when p_kind='group' then left(btrim(p_title),80) else null end,v_key,v_user)
  on conflict (direct_key) do nothing
  returning id into v_id;
  if v_id is null and p_kind='direct' then
    select id into v_id from public.conversations where direct_key=v_key;
  end if;
  if v_id is null then raise exception 'Could not create conversation'; end if;
  insert into public.conversation_members(conversation_id,user_id,role)
  select v_id, participant_id, case when participant_id=v_user then 'owner' else 'member' end
  from unnest(v_participants) as p(participant_id)
  on conflict do nothing;
  return v_id;
end;
$$;
revoke all on function public.create_conversation(text,uuid[],text) from public, anon;
grant execute on function public.create_conversation(text,uuid[],text) to authenticated;

-- Idempotent sends: a client-generated UUID is reused for every retry.
create or replace function public.send_message(
  p_conversation_id uuid,
  p_client_message_id uuid,
  p_body text default '',
  p_message_type text default 'text',
  p_media jsonb default '[]'::jsonb,
  p_reply_to_id uuid default null
)
returns public.messages
language plpgsql
security definer
set search_path = pg_catalog, public, auth, private
as $$
declare
  v_user uuid := auth.uid();
  v_message public.messages;
begin
  if v_user is null then raise exception 'Authentication required'; end if;
  if not private.is_conversation_member(p_conversation_id) then raise exception 'Not a conversation member'; end if;
  if exists (
    select 1 from public.conversation_members cm
    join public.user_blocks b on
      (b.blocker_id=v_user and b.blocked_id=cm.user_id)
      or (b.blocker_id=cm.user_id and b.blocked_id=v_user)
    where cm.conversation_id=p_conversation_id and cm.user_id<>v_user
  ) then raise exception 'Messaging is unavailable because of a block relationship'; end if;
  if p_message_type not in ('text','image','audio','file') then raise exception 'Invalid message type'; end if;
  if char_length(coalesce(p_body,'')) > 5000 then raise exception 'Message is too long'; end if;
  if p_message_type='text' and char_length(btrim(coalesce(p_body,'')))=0 then raise exception 'Message cannot be empty'; end if;
  if p_reply_to_id is not null and not exists (
    select 1 from public.messages m where m.id=p_reply_to_id and m.conversation_id=p_conversation_id
  ) then raise exception 'Reply target is not in this conversation'; end if;

  insert into public.messages(conversation_id,sender_id,client_message_id,body,message_type,media,reply_to_id)
  values(p_conversation_id,v_user,p_client_message_id,left(coalesce(p_body,''),5000),p_message_type,coalesce(p_media,'[]'::jsonb),p_reply_to_id)
  on conflict(sender_id,client_message_id) do nothing
  returning * into v_message;

  if v_message.id is null then
    select * into v_message from public.messages
    where sender_id=v_user and client_message_id=p_client_message_id;
  end if;

  update public.conversations
  set last_message_at=greatest(last_message_at,v_message.created_at),updated_at=now()
  where id=p_conversation_id;
  insert into public.message_receipts(message_id,user_id)
  select v_message.id, cm.user_id
  from public.conversation_members cm
  where cm.conversation_id=p_conversation_id and cm.user_id <> v_user
  on conflict do nothing;
  return v_message;
end;
$$;
revoke all on function public.send_message(uuid,uuid,text,text,jsonb,uuid) from public, anon;
grant execute on function public.send_message(uuid,uuid,text,text,jsonb,uuid) to authenticated;

create or replace function public.create_community(
  p_name text,p_description text,p_category text,p_privacy text
)
returns uuid language plpgsql security definer
set search_path = pg_catalog, public, auth
as $
declare v_user uuid := auth.uid(); v_id uuid;
begin
  if v_user is null then raise exception 'Authentication required'; end if;
  if char_length(btrim(coalesce(p_name,''))) not between 2 and 70 then raise exception 'Community name must be 2–70 characters'; end if;
  if p_privacy not in ('open','private') then raise exception 'Invalid privacy setting'; end if;
  insert into public.communities(slug,name,description,category,privacy,created_by)
  values(
    regexp_replace(trim(both '-' from regexp_replace(lower(btrim(p_name)),'[^a-z0-9]+','-','g')),'-
returns text language plpgsql security definer
set search_path = pg_catalog, public, auth
as $$
declare v_user uuid := auth.uid(); v_privacy text;
begin
  if v_user is null then raise exception 'Authentication required'; end if;
  select privacy into v_privacy from public.communities where id=p_community_id;
  if v_privacy is null then raise exception 'Community not found'; end if;
  if v_privacy <> 'open' then raise exception 'This community requires a membership request'; end if;
  insert into public.community_members(community_id,user_id,role,status,joined_at)
  values(p_community_id,v_user,'member','active',now())
  on conflict(community_id,user_id) do update set status='active',joined_at=coalesce(public.community_members.joined_at,now());
  return 'joined';
end;
$$;
revoke all on function public.join_open_community(uuid) from public, anon;
grant execute on function public.join_open_community(uuid) to authenticated;

create or replace function public.request_community_membership(p_community_id uuid)
returns text language plpgsql security definer
set search_path = pg_catalog, public, auth
as $$
declare v_user uuid := auth.uid(); v_privacy text;
begin
  if v_user is null then raise exception 'Authentication required'; end if;
  select privacy into v_privacy from public.communities where id=p_community_id;
  if v_privacy is null then raise exception 'Community not found'; end if;
  if v_privacy <> 'private' then raise exception 'Open communities can be joined directly'; end if;
  insert into public.community_members(community_id,user_id,role,status)
  values(p_community_id,v_user,'member','pending')
  on conflict(community_id,user_id) do update set status='pending'
  where public.community_members.status in ('declined');
  return 'pending';
end;
$$;
revoke all on function public.request_community_membership(uuid) from public, anon;
grant execute on function public.request_community_membership(uuid) to authenticated;

create or replace function public.review_community_membership(
  p_community_id uuid,p_user_id uuid,p_decision text
)
returns text language plpgsql security definer
set search_path = pg_catalog, public, auth, private
as $$
begin
  if auth.uid() is null then raise exception 'Authentication required'; end if;
  if not private.is_community_moderator(p_community_id) then raise exception 'Moderator permission required'; end if;
  if p_decision not in ('active','declined','banned') then raise exception 'Invalid membership decision'; end if;
  update public.community_members
  set status=p_decision,joined_at=case when p_decision='active' then now() else joined_at end
  where community_id=p_community_id and user_id=p_user_id and status in ('pending','active');
  if not found then raise exception 'Pending membership request not found'; end if;
  return p_decision;
end;
$$;
revoke all on function public.review_community_membership(uuid,uuid,text) from public, anon;
grant execute on function public.review_community_membership(uuid,uuid,text) to authenticated;

-- RLS for all new user-facing tables.
alter table public.communities enable row level security;
alter table public.community_members enable row level security;
alter table public.conversations enable row level security;
alter table public.conversation_members enable row level security;
alter table public.messages enable row level security;
alter table public.message_receipts enable row level security;
alter table public.typing_states enable row level security;
alter table public.post_bookmarks enable row level security;
alter table public.post_reposts enable row level security;
alter table public.user_blocks enable row level security;
alter table public.user_mutes enable row level security;
alter table public.content_reports enable row level security;
alter table public.notifications enable row level security;
alter table public.push_tokens enable row level security;
alter table public.user_interests enable row level security;
alter table public.stories enable row level security;
alter table public.story_views enable row level security;
alter table public.post_polls enable row level security;
alter table public.poll_options enable row level security;
alter table public.poll_votes enable row level security;
alter table public.community_invites enable row level security;

create policy "Communities visible according to privacy" on public.communities
for select to authenticated using (privacy='open' or private.is_community_member(id) or private.is_community_moderator(id));
drop policy if exists "Authenticated users can create communities" on public.communities;
create policy "Community moderators can update communities" on public.communities
for update to authenticated using (private.is_community_moderator(id)) with check (private.is_community_moderator(id));

create policy "Community membership visible to self or members" on public.community_members
for select to authenticated using (
  user_id=(select auth.uid()) or private.is_community_member(community_id) or private.is_community_moderator(community_id)
);
create policy "Community owners can update memberships" on public.community_members
for update to authenticated using (private.is_community_moderator(community_id)) with check (private.is_community_moderator(community_id));

create policy "Members can read conversations" on public.conversations
for select to authenticated using (private.is_conversation_member(id));
create policy "Members can read conversation membership" on public.conversation_members
for select to authenticated using (private.is_conversation_member(conversation_id));
create policy "Members can update own conversation settings" on public.conversation_members
for update to authenticated using (user_id=(select auth.uid())) with check (user_id=(select auth.uid()));
create policy "Members can read messages" on public.messages
for select to authenticated using (private.is_conversation_member(conversation_id));
create policy "Send own messages in joined conversations" on public.messages
for insert to authenticated with check (
  sender_id=(select auth.uid()) and private.is_conversation_member(conversation_id)
);
create policy "Authors can edit own messages" on public.messages
for update to authenticated using (sender_id=(select auth.uid())) with check (sender_id=(select auth.uid()) and private.is_conversation_member(conversation_id));
create policy "Conversation members can read receipts" on public.message_receipts
for select to authenticated using (
  user_id=(select auth.uid()) or exists (
    select 1 from public.messages m where m.id=message_id and m.sender_id=(select auth.uid())
  )
);
create policy "Recipients update their receipts" on public.message_receipts
for update to authenticated using (user_id=(select auth.uid())) with check (user_id=(select auth.uid()));
create policy "Users manage own typing state" on public.typing_states
for all to authenticated using (user_id=(select auth.uid()) and private.is_conversation_member(conversation_id))
with check (user_id=(select auth.uid()) and private.is_conversation_member(conversation_id));

create policy "Users manage own bookmarks" on public.post_bookmarks
for all to authenticated using (user_id=(select auth.uid())) with check (user_id=(select auth.uid()));
create policy "Reposts visible to authenticated" on public.post_reposts
for select to authenticated using (not private.is_blocked(user_id));
create policy "Users create own reposts" on public.post_reposts
for insert to authenticated with check (user_id=(select auth.uid()));
create policy "Users delete own reposts" on public.post_reposts
for delete to authenticated using (user_id=(select auth.uid()));

create policy "Users manage own blocks" on public.user_blocks
for all to authenticated using (blocker_id=(select auth.uid())) with check (blocker_id=(select auth.uid()));
create policy "Users manage own mutes" on public.user_mutes
for all to authenticated using (muter_id=(select auth.uid())) with check (muter_id=(select auth.uid()));
create policy "Users submit reports" on public.content_reports
for insert to authenticated with check (reporter_id=(select auth.uid()));
create policy "Users read own reports" on public.content_reports
for select to authenticated using (reporter_id=(select auth.uid()));

create policy "Users read own notifications" on public.notifications
for select to authenticated using (recipient_id=(select auth.uid()));
create policy "Users update own notifications" on public.notifications
for update to authenticated using (recipient_id=(select auth.uid())) with check (recipient_id=(select auth.uid()));
create policy "Users manage own push tokens" on public.push_tokens
for all to authenticated using (user_id=(select auth.uid())) with check (user_id=(select auth.uid()));
create policy "Users manage own interests" on public.user_interests
for all to authenticated using (user_id=(select auth.uid())) with check (user_id=(select auth.uid()));

create policy "Stories visible to author or followed viewers" on public.stories
for select to authenticated using (
  expires_at > now() and (
    user_id=(select auth.uid()) or exists (
      select 1 from public.follows f where f.follower_id=(select auth.uid()) and f.following_id=user_id
    )
  ) and not private.is_blocked(user_id)
);
create policy "Users create own stories" on public.stories
for insert to authenticated with check (user_id=(select auth.uid()));
create policy "Users delete own stories" on public.stories
for delete to authenticated using (user_id=(select auth.uid()));
create policy "Story viewers can see own views" on public.story_views
for select to authenticated using (viewer_id=(select auth.uid()) or exists (
  select 1 from public.stories s where s.id=story_id and s.user_id=(select auth.uid())
));
create policy "Users record eligible story views" on public.story_views
for insert to authenticated with check (viewer_id=(select auth.uid()) and exists (
  select 1 from public.stories s where s.id=story_id and s.expires_at>now()
    and not private.is_blocked(s.user_id)
    and (s.user_id=(select auth.uid()) or exists(select 1 from public.follows f where f.follower_id=(select auth.uid()) and f.following_id=s.user_id))
));

create policy "Polls visible with parent post" on public.post_polls
for select to authenticated using (exists(select 1 from public.posts p where p.id=post_id));
create policy "Post owners create polls" on public.post_polls
for insert to authenticated with check (exists(select 1 from public.posts p where p.id=post_id and p.user_id=(select auth.uid())));
create policy "Poll options visible with poll" on public.poll_options
for select to authenticated using (exists(select 1 from public.post_polls pp where pp.post_id=post_id));
create policy "Post owners manage poll options" on public.poll_options
for all to authenticated using (exists(select 1 from public.posts p where p.id=post_id and p.user_id=(select auth.uid())))
with check (exists(select 1 from public.posts p where p.id=post_id and p.user_id=(select auth.uid())));
create policy "Poll votes visible to authenticated" on public.poll_votes
for select to authenticated using (true);
create policy "Users vote once as themselves" on public.poll_votes
for insert to authenticated with check (
  user_id=(select auth.uid()) and exists (
    select 1 from public.poll_options o join public.post_polls pp on pp.post_id=o.post_id
    where o.id=option_id and pp.post_id=post_id and (pp.ends_at is null or pp.ends_at>now())
  )
);
create policy "Users remove own poll vote" on public.poll_votes
for delete to authenticated using (user_id=(select auth.uid()));

create policy "Community moderators manage invites" on public.community_invites
for all to authenticated using (private.is_community_moderator(community_id))
with check (created_by=(select auth.uid()) and private.is_community_moderator(community_id));

-- Posts respect community privacy and block relationships.
drop policy if exists "Authenticated users can view posts" on public.posts;
create policy "Authenticated users can view allowed posts" on public.posts
for select to authenticated using (
  not private.is_blocked(user_id)
  and (
    community_id is null
    or exists(select 1 from public.communities c where c.id=community_id and (
      c.privacy='open' or private.is_community_member(c.id) or private.is_community_moderator(c.id)
    ))
  )
  and (
    audience='everyone'
    or user_id=(select auth.uid())
    or (audience='followers' and exists(
      select 1 from public.follows f where f.follower_id=(select auth.uid()) and f.following_id=user_id
    ))
    or (audience='community' and community_id is not null and private.is_community_member(community_id))
  )
);

-- Explicit grants complement RLS and keep anonymous access disabled.
grant select,insert,update,delete on
  public.communities,public.community_members,public.conversations,public.conversation_members,
  public.messages,public.message_receipts,public.typing_states,public.post_bookmarks,public.post_reposts,
  public.user_blocks,public.user_mutes,public.content_reports,public.notifications,public.push_tokens,
  public.user_interests,public.stories,public.story_views,public.post_polls,public.poll_options,
  public.poll_votes,public.community_invites to authenticated;
revoke insert on public.messages from authenticated;
revoke all on
  public.communities,public.community_members,public.conversations,public.conversation_members,
  public.messages,public.message_receipts,public.typing_states,public.post_bookmarks,public.post_reposts,
  public.user_blocks,public.user_mutes,public.content_reports,public.notifications,public.push_tokens,
  public.user_interests,public.stories,public.story_views,public.post_polls,public.poll_options,
  public.poll_votes,public.community_invites from anon;

-- Private audio and public post media have separate access models.
insert into storage.buckets(id,name,public,file_size_limit,allowed_mime_types)
values
  ('loop-post-media','loop-post-media',true,15728640,array['image/jpeg','image/png','image/webp']),
  ('loop-voice','loop-voice',false,26214400,array['audio/m4a','audio/mp4','audio/aac','audio/mpeg','audio/wav'])
on conflict(id) do nothing;

create policy "Users upload own post media" on storage.objects
for insert to authenticated with check (
  bucket_id='loop-post-media' and (storage.foldername(name))[1]=(select auth.uid())::text
);
create policy "Users update own post media" on storage.objects
for update to authenticated using (
  bucket_id='loop-post-media' and (storage.foldername(name))[1]=(select auth.uid())::text
) with check (
  bucket_id='loop-post-media' and (storage.foldername(name))[1]=(select auth.uid())::text
);
create policy "Users delete own post media" on storage.objects
for delete to authenticated using (
  bucket_id='loop-post-media' and (storage.foldername(name))[1]=(select auth.uid())::text
);
create policy "Users upload own voice messages" on storage.objects
for insert to authenticated with check (
  bucket_id='loop-voice' and (storage.foldername(name))[1]=(select auth.uid())::text
  and private.is_conversation_member(((storage.foldername(name))[2])::uuid)
);
create policy "Conversation members read voice messages" on storage.objects
for select to authenticated using (
  bucket_id='loop-voice' and private.is_conversation_member(((storage.foldername(name))[2])::uuid)
);
create policy "Owners delete own voice messages" on storage.objects
for delete to authenticated using (
  bucket_id='loop-voice' and (storage.foldername(name))[1]=(select auth.uid())::text
);

-- Enable Postgres Changes for inbox/message/notification subscriptions when publication exists.
do $$
begin
  if exists(select 1 from pg_publication where pubname='supabase_realtime') then
    if not exists(select 1 from pg_publication_tables where pubname='supabase_realtime' and schemaname='public' and tablename='messages') then
      alter publication supabase_realtime add table public.messages;
    end if;
    if not exists(select 1 from pg_publication_tables where pubname='supabase_realtime' and schemaname='public' and tablename='notifications') then
      alter publication supabase_realtime add table public.notifications;
    end if;
    if not exists(select 1 from pg_publication_tables where pubname='supabase_realtime' and schemaname='public' and tablename='conversation_members') then
      alter publication supabase_realtime add table public.conversation_members;
    end if;
  end if;
end $$;
,'','g') || '-' || substr(gen_random_uuid()::text,1,8),
    btrim(p_name),left(coalesce(p_description,''),500),left(coalesce(nullif(btrim(p_category),''),'General'),40),p_privacy,v_user
  ) returning id into v_id;
  insert into public.community_members(community_id,user_id,role,status,joined_at)
  values(v_id,v_user,'owner','active',now());
  return v_id;
end;
$;
revoke all on function public.create_community(text,text,text,text) from public, anon;
grant execute on function public.create_community(text,text,text,text) to authenticated;

create or replace function public.leave_community(p_community_id uuid)
returns void language plpgsql security definer
set search_path = pg_catalog, public, auth
as $
begin
  if auth.uid() is null then raise exception 'Authentication required'; end if;
  delete from public.community_members
  where community_id=p_community_id and user_id=auth.uid() and role<>'owner';
  if not found then raise exception 'Membership not found or owner cannot leave before transferring ownership'; end if;
end;
$;
revoke all on function public.leave_community(uuid) from public, anon;
grant execute on function public.leave_community(uuid) to authenticated;

create or replace function public.join_open_community(p_community_id uuid)
returns text language plpgsql security definer
set search_path = pg_catalog, public, auth
as $$
declare v_user uuid := auth.uid(); v_privacy text;
begin
  if v_user is null then raise exception 'Authentication required'; end if;
  select privacy into v_privacy from public.communities where id=p_community_id;
  if v_privacy is null then raise exception 'Community not found'; end if;
  if v_privacy <> 'open' then raise exception 'This community requires a membership request'; end if;
  insert into public.community_members(community_id,user_id,role,status,joined_at)
  values(p_community_id,v_user,'member','active',now())
  on conflict(community_id,user_id) do update set status='active',joined_at=coalesce(public.community_members.joined_at,now());
  return 'joined';
end;
$$;
revoke all on function public.join_open_community(uuid) from public, anon;
grant execute on function public.join_open_community(uuid) to authenticated;

create or replace function public.request_community_membership(p_community_id uuid)
returns text language plpgsql security definer
set search_path = pg_catalog, public, auth
as $$
declare v_user uuid := auth.uid(); v_privacy text;
begin
  if v_user is null then raise exception 'Authentication required'; end if;
  select privacy into v_privacy from public.communities where id=p_community_id;
  if v_privacy is null then raise exception 'Community not found'; end if;
  if v_privacy <> 'private' then raise exception 'Open communities can be joined directly'; end if;
  insert into public.community_members(community_id,user_id,role,status)
  values(p_community_id,v_user,'member','pending')
  on conflict(community_id,user_id) do update set status='pending'
  where public.community_members.status in ('declined');
  return 'pending';
end;
$$;
revoke all on function public.request_community_membership(uuid) from public, anon;
grant execute on function public.request_community_membership(uuid) to authenticated;

create or replace function public.review_community_membership(
  p_community_id uuid,p_user_id uuid,p_decision text
)
returns text language plpgsql security definer
set search_path = pg_catalog, public, auth, private
as $$
begin
  if auth.uid() is null then raise exception 'Authentication required'; end if;
  if not private.is_community_moderator(p_community_id) then raise exception 'Moderator permission required'; end if;
  if p_decision not in ('active','declined','banned') then raise exception 'Invalid membership decision'; end if;
  update public.community_members
  set status=p_decision,joined_at=case when p_decision='active' then now() else joined_at end
  where community_id=p_community_id and user_id=p_user_id and status in ('pending','active');
  if not found then raise exception 'Pending membership request not found'; end if;
  return p_decision;
end;
$$;
revoke all on function public.review_community_membership(uuid,uuid,text) from public, anon;
grant execute on function public.review_community_membership(uuid,uuid,text) to authenticated;

-- RLS for all new user-facing tables.
alter table public.communities enable row level security;
alter table public.community_members enable row level security;
alter table public.conversations enable row level security;
alter table public.conversation_members enable row level security;
alter table public.messages enable row level security;
alter table public.message_receipts enable row level security;
alter table public.typing_states enable row level security;
alter table public.post_bookmarks enable row level security;
alter table public.post_reposts enable row level security;
alter table public.user_blocks enable row level security;
alter table public.user_mutes enable row level security;
alter table public.content_reports enable row level security;
alter table public.notifications enable row level security;
alter table public.push_tokens enable row level security;
alter table public.user_interests enable row level security;
alter table public.stories enable row level security;
alter table public.story_views enable row level security;
alter table public.post_polls enable row level security;
alter table public.poll_options enable row level security;
alter table public.poll_votes enable row level security;
alter table public.community_invites enable row level security;

create policy "Communities visible according to privacy" on public.communities
for select to authenticated using (privacy='open' or private.is_community_member(id) or private.is_community_moderator(id));
create policy "Authenticated users can create communities" on public.communities
for insert to authenticated with check (created_by=(select auth.uid()));
create policy "Community moderators can update communities" on public.communities
for update to authenticated using (private.is_community_moderator(id)) with check (private.is_community_moderator(id));

create policy "Community membership visible to self or members" on public.community_members
for select to authenticated using (
  user_id=(select auth.uid()) or private.is_community_member(community_id) or private.is_community_moderator(community_id)
);
create policy "Community owners can update memberships" on public.community_members
for update to authenticated using (private.is_community_moderator(community_id)) with check (private.is_community_moderator(community_id));

create policy "Members can read conversations" on public.conversations
for select to authenticated using (private.is_conversation_member(id));
create policy "Members can read conversation membership" on public.conversation_members
for select to authenticated using (private.is_conversation_member(conversation_id));
create policy "Members can update own conversation settings" on public.conversation_members
for update to authenticated using (user_id=(select auth.uid())) with check (user_id=(select auth.uid()));
create policy "Members can read messages" on public.messages
for select to authenticated using (private.is_conversation_member(conversation_id));
create policy "Send own messages in joined conversations" on public.messages
for insert to authenticated with check (
  sender_id=(select auth.uid()) and private.is_conversation_member(conversation_id)
);
create policy "Authors can edit own messages" on public.messages
for update to authenticated using (sender_id=(select auth.uid())) with check (sender_id=(select auth.uid()) and private.is_conversation_member(conversation_id));
create policy "Conversation members can read receipts" on public.message_receipts
for select to authenticated using (
  user_id=(select auth.uid()) or exists (
    select 1 from public.messages m where m.id=message_id and m.sender_id=(select auth.uid())
  )
);
create policy "Recipients update their receipts" on public.message_receipts
for update to authenticated using (user_id=(select auth.uid())) with check (user_id=(select auth.uid()));
create policy "Users manage own typing state" on public.typing_states
for all to authenticated using (user_id=(select auth.uid()) and private.is_conversation_member(conversation_id))
with check (user_id=(select auth.uid()) and private.is_conversation_member(conversation_id));

create policy "Users manage own bookmarks" on public.post_bookmarks
for all to authenticated using (user_id=(select auth.uid())) with check (user_id=(select auth.uid()));
create policy "Reposts visible to authenticated" on public.post_reposts
for select to authenticated using (not private.is_blocked(user_id));
create policy "Users create own reposts" on public.post_reposts
for insert to authenticated with check (user_id=(select auth.uid()));
create policy "Users delete own reposts" on public.post_reposts
for delete to authenticated using (user_id=(select auth.uid()));

create policy "Users manage own blocks" on public.user_blocks
for all to authenticated using (blocker_id=(select auth.uid())) with check (blocker_id=(select auth.uid()));
create policy "Users manage own mutes" on public.user_mutes
for all to authenticated using (muter_id=(select auth.uid())) with check (muter_id=(select auth.uid()));
create policy "Users submit reports" on public.content_reports
for insert to authenticated with check (reporter_id=(select auth.uid()));
create policy "Users read own reports" on public.content_reports
for select to authenticated using (reporter_id=(select auth.uid()));

create policy "Users read own notifications" on public.notifications
for select to authenticated using (recipient_id=(select auth.uid()));
create policy "Users update own notifications" on public.notifications
for update to authenticated using (recipient_id=(select auth.uid())) with check (recipient_id=(select auth.uid()));
create policy "Users manage own push tokens" on public.push_tokens
for all to authenticated using (user_id=(select auth.uid())) with check (user_id=(select auth.uid()));
create policy "Users manage own interests" on public.user_interests
for all to authenticated using (user_id=(select auth.uid())) with check (user_id=(select auth.uid()));

create policy "Stories visible to author or followed viewers" on public.stories
for select to authenticated using (
  expires_at > now() and (
    user_id=(select auth.uid()) or exists (
      select 1 from public.follows f where f.follower_id=(select auth.uid()) and f.following_id=user_id
    )
  ) and not private.is_blocked(user_id)
);
create policy "Users create own stories" on public.stories
for insert to authenticated with check (user_id=(select auth.uid()));
create policy "Users delete own stories" on public.stories
for delete to authenticated using (user_id=(select auth.uid()));
create policy "Story viewers can see own views" on public.story_views
for select to authenticated using (viewer_id=(select auth.uid()) or exists (
  select 1 from public.stories s where s.id=story_id and s.user_id=(select auth.uid())
));
create policy "Users record own story views" on public.story_views
for insert to authenticated with check (viewer_id=(select auth.uid()) and exists (
  select 1 from public.stories s where s.id=story_id and s.expires_at>now()
));

create policy "Polls visible with parent post" on public.post_polls
for select to authenticated using (exists(select 1 from public.posts p where p.id=post_id));
create policy "Post owners create polls" on public.post_polls
for insert to authenticated with check (exists(select 1 from public.posts p where p.id=post_id and p.user_id=(select auth.uid())));
create policy "Poll options visible with poll" on public.poll_options
for select to authenticated using (exists(select 1 from public.post_polls pp where pp.post_id=post_id));
create policy "Post owners manage poll options" on public.poll_options
for all to authenticated using (exists(select 1 from public.posts p where p.id=post_id and p.user_id=(select auth.uid())))
with check (exists(select 1 from public.posts p where p.id=post_id and p.user_id=(select auth.uid())));
create policy "Poll votes visible to authenticated" on public.poll_votes
for select to authenticated using (true);
create policy "Users vote once as themselves" on public.poll_votes
for insert to authenticated with check (
  user_id=(select auth.uid()) and exists (
    select 1 from public.poll_options o join public.post_polls pp on pp.post_id=o.post_id
    where o.id=option_id and pp.post_id=post_id and (pp.ends_at is null or pp.ends_at>now())
  )
);
create policy "Users remove own poll vote" on public.poll_votes
for delete to authenticated using (user_id=(select auth.uid()));

create policy "Community moderators manage invites" on public.community_invites
for all to authenticated using (private.is_community_moderator(community_id))
with check (created_by=(select auth.uid()) and private.is_community_moderator(community_id));

-- Posts respect community privacy and block relationships.
drop policy if exists "Authenticated users can view posts" on public.posts;
create policy "Authenticated users can view allowed posts" on public.posts
for select to authenticated using (
  not private.is_blocked(user_id)
  and (
    community_id is null
    or exists(select 1 from public.communities c where c.id=community_id and (
      c.privacy='open' or private.is_community_member(c.id) or private.is_community_moderator(c.id)
    ))
  )
  and (
    audience='everyone'
    or user_id=(select auth.uid())
    or (audience='followers' and exists(
      select 1 from public.follows f where f.follower_id=(select auth.uid()) and f.following_id=user_id
    ))
    or (audience='community' and community_id is not null and private.is_community_member(community_id))
  )
);

-- Explicit grants complement RLS and keep anonymous access disabled.
grant select,insert,update,delete on
  public.communities,public.community_members,public.conversations,public.conversation_members,
  public.messages,public.message_receipts,public.typing_states,public.post_bookmarks,public.post_reposts,
  public.user_blocks,public.user_mutes,public.content_reports,public.notifications,public.push_tokens,
  public.user_interests,public.stories,public.story_views,public.post_polls,public.poll_options,
  public.poll_votes,public.community_invites to authenticated;
revoke all on
  public.communities,public.community_members,public.conversations,public.conversation_members,
  public.messages,public.message_receipts,public.typing_states,public.post_bookmarks,public.post_reposts,
  public.user_blocks,public.user_mutes,public.content_reports,public.notifications,public.push_tokens,
  public.user_interests,public.stories,public.story_views,public.post_polls,public.poll_options,
  public.poll_votes,public.community_invites from anon;

-- Private audio and public post media have separate access models.
insert into storage.buckets(id,name,public,file_size_limit,allowed_mime_types)
values
  ('loop-post-media','loop-post-media',true,15728640,array['image/jpeg','image/png','image/webp']),
  ('loop-voice','loop-voice',false,26214400,array['audio/m4a','audio/mp4','audio/aac','audio/mpeg','audio/wav'])
on conflict(id) do nothing;

create policy "Users upload own post media" on storage.objects
for insert to authenticated with check (
  bucket_id='loop-post-media' and (storage.foldername(name))[1]=(select auth.uid())::text
);
create policy "Users update own post media" on storage.objects
for update to authenticated using (
  bucket_id='loop-post-media' and (storage.foldername(name))[1]=(select auth.uid())::text
) with check (
  bucket_id='loop-post-media' and (storage.foldername(name))[1]=(select auth.uid())::text
);
create policy "Users delete own post media" on storage.objects
for delete to authenticated using (
  bucket_id='loop-post-media' and (storage.foldername(name))[1]=(select auth.uid())::text
);
create policy "Users upload own voice messages" on storage.objects
for insert to authenticated with check (
  bucket_id='loop-voice' and (storage.foldername(name))[1]=(select auth.uid())::text
  and private.is_conversation_member(((storage.foldername(name))[2])::uuid)
);
create policy "Conversation members read voice messages" on storage.objects
for select to authenticated using (
  bucket_id='loop-voice' and private.is_conversation_member(((storage.foldername(name))[2])::uuid)
);
create policy "Owners delete own voice messages" on storage.objects
for delete to authenticated using (
  bucket_id='loop-voice' and (storage.foldername(name))[1]=(select auth.uid())::text
);

-- Enable Postgres Changes for inbox/message/notification subscriptions when publication exists.
do $$
begin
  if exists(select 1 from pg_publication where pubname='supabase_realtime') then
    if not exists(select 1 from pg_publication_tables where pubname='supabase_realtime' and schemaname='public' and tablename='messages') then
      alter publication supabase_realtime add table public.messages;
    end if;
    if not exists(select 1 from pg_publication_tables where pubname='supabase_realtime' and schemaname='public' and tablename='notifications') then
      alter publication supabase_realtime add table public.notifications;
    end if;
    if not exists(select 1 from pg_publication_tables where pubname='supabase_realtime' and schemaname='public' and tablename='conversation_members') then
      alter publication supabase_realtime add table public.conversation_members;
    end if;
  end if;
end $$;
