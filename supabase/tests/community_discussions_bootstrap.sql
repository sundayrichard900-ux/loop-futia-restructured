-- Minimal disposable PostgreSQL fixture for community discussions and interactions.
do $$
begin
  if not exists (select 1 from pg_roles where rolname='anon') then create role anon nologin; end if;
  if not exists (select 1 from pg_roles where rolname='authenticated') then create role authenticated nologin; end if;
end $$;

create schema if not exists auth;
create or replace function auth.uid()
returns uuid language sql stable
as $$ select nullif(current_setting('request.jwt.claim.sub', true), '')::uuid $$;
grant usage on schema auth to anon, authenticated;
grant execute on function auth.uid() to anon, authenticated;

create schema if not exists private;
grant usage on schema private to authenticated;

create table public.profiles (
  id uuid primary key,
  display_name text,
  username text,
  avatar_url text
);
create table public.communities (
  id uuid primary key,
  name text not null default 'Community',
  description text not null default '',
  category text not null default 'General',
  created_by uuid references public.profiles(id),
  privacy text not null check (privacy in ('open','private'))
);
create table public.community_members (
  community_id uuid not null references public.communities(id),
  user_id uuid not null,
  status text not null check (status in ('pending','active','declined','banned')),
  role text not null default 'member',
  joined_at timestamptz,
  created_at timestamptz not null default now(),
  primary key (community_id,user_id)
);
create table public.conversations (
  id uuid primary key default gen_random_uuid(),
  kind text not null check (kind in ('direct','group')),
  title text,
  created_by uuid not null references public.profiles(id),
  created_at timestamptz not null default now()
);
create table public.conversation_members (
  conversation_id uuid not null references public.conversations(id) on delete cascade,
  user_id uuid not null references public.profiles(id) on delete cascade,
  role text not null default 'member' check (role in ('owner','admin','member')),
  joined_at timestamptz not null default now(),
  primary key(conversation_id,user_id)
);
create table public.messages (
  id uuid primary key default gen_random_uuid(),
  conversation_id uuid not null references public.conversations(id) on delete cascade,
  sender_id uuid not null references public.profiles(id),
  body text not null default '',
  created_at timestamptz not null default now()
);
create table public.community_invites (
  id uuid primary key default gen_random_uuid(),
  community_id uuid not null references public.communities(id) on delete cascade,
  created_by uuid not null references public.profiles(id),
  token text not null unique,
  max_uses integer,
  uses integer not null default 0,
  expires_at timestamptz,
  created_at timestamptz not null default now()
);
create table public.follows (follower_id uuid, following_id uuid);
create table public.posts (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null,
  content text not null,
  tag text not null default 'General',
  community_id uuid references public.communities(id),
  audience text not null default 'everyone',
  created_at timestamptz not null default now()
);
create table public.comments (
  id uuid primary key default gen_random_uuid(),
  post_id uuid not null references public.posts(id),
  user_id uuid not null,
  parent_comment_id uuid references public.comments(id),
  content text not null,
  created_at timestamptz not null default now()
);
create table public.post_likes (
  post_id uuid not null references public.posts(id),
  user_id uuid not null,
  created_at timestamptz not null default now(),
  primary key (post_id,user_id)
);
create table public.post_polls (
  post_id uuid primary key references public.posts(id) on delete cascade,
  question text not null,
  ends_at timestamptz,
  created_at timestamptz not null default now()
);
create table public.poll_options (
  id uuid primary key default gen_random_uuid(),
  post_id uuid not null references public.post_polls(post_id) on delete cascade,
  label text not null,
  position smallint not null,
  unique(post_id,position)
);
create table public.poll_votes (
  post_id uuid not null references public.post_polls(post_id) on delete cascade,
  option_id uuid not null references public.poll_options(id) on delete cascade,
  user_id uuid not null references public.profiles(id),
  created_at timestamptz not null default now(),
  primary key(post_id,user_id)
);

create table public.content_reports (
  id uuid primary key default gen_random_uuid(),
  reporter_id uuid not null,
  target_type text not null check (target_type in ('post','comment','profile','message','community')),
  target_id uuid not null,
  reason text not null check (reason in ('spam','harassment','hate','violence','sexual_content','misinformation','impersonation','other')),
  details text not null default '' check (char_length(details) <= 1000),
  status text not null default 'open',
  created_at timestamptz not null default now(),
  unique(reporter_id,target_type,target_id)
);

create or replace function private.is_conversation_member(p_conversation_id uuid)
returns boolean language sql stable security definer
set search_path = pg_catalog, public, auth
as $conversation_member$
  select exists(
    select 1 from public.conversation_members cm
    where cm.conversation_id=p_conversation_id and cm.user_id=(select auth.uid())
  );
$conversation_member$;

create or replace function private.is_community_member(p_community_id uuid)
returns boolean language sql stable security definer
set search_path = pg_catalog, public, auth
as $$
  select exists (
    select 1 from public.community_members cm
    where cm.community_id=p_community_id
      and cm.user_id=(select auth.uid())
      and cm.status='active'
  );
$$;
create or replace function private.is_community_moderator(p_community_id uuid)
returns boolean language sql stable security definer
set search_path = pg_catalog, public, auth
as $$
  select exists (
    select 1 from public.community_members cm
    where cm.community_id=p_community_id
      and cm.user_id=(select auth.uid())
      and cm.status='active'
      and cm.role in ('owner','moderator')
  );
$$;
create or replace function private.is_blocked(p_other_user_id uuid)
returns boolean language sql stable security definer
set search_path = pg_catalog, public, auth
as $helper$ select false $helper$;
create or replace function private.is_muted(p_other_user_id uuid)
returns boolean language sql stable security definer
set search_path = pg_catalog, public, auth
as $helper$ select false $helper$;

grant execute on all functions in schema private to authenticated;

create or replace function public.join_open_community(p_community_id uuid)
returns text language plpgsql security definer
set search_path=pg_catalog,public,auth
as $join_open$
begin
  if auth.uid() is null then raise exception 'Authentication required'; end if;
  if not exists(select 1 from public.communities where id=p_community_id and privacy='open') then
    raise exception 'Open community required';
  end if;
  insert into public.community_members(community_id,user_id,status,role)
  values(p_community_id,auth.uid(),'active','member')
  on conflict(community_id,user_id) do update set status='active';
  return 'joined';
end;
$join_open$;

create or replace function public.review_community_membership(
  p_community_id uuid,p_user_id uuid,p_decision text
)
returns text language plpgsql security definer
set search_path=pg_catalog,public,auth,private
as $review_membership$
begin
  if auth.uid() is null or not private.is_community_moderator(p_community_id) then
    raise exception 'Moderator permission required';
  end if;
  if p_decision not in ('active','declined','banned') then raise exception 'Invalid membership decision'; end if;
  update public.community_members set status=p_decision
  where community_id=p_community_id and user_id=p_user_id;
  if not found then raise exception 'Membership not found'; end if;
  return p_decision;
end;
$review_membership$;

create or replace function public.leave_community(p_community_id uuid)
returns void language plpgsql security definer
set search_path=pg_catalog,public,auth
as $leave_community$
begin
  if auth.uid() is null then raise exception 'Authentication required'; end if;
  delete from public.community_members
  where community_id=p_community_id and user_id=auth.uid();
  if not found then raise exception 'You are not an active member'; end if;
end;
$leave_community$;
grant execute on function public.join_open_community(uuid) to authenticated;
grant execute on function public.review_community_membership(uuid,uuid,text) to authenticated;
grant execute on function public.leave_community(uuid) to authenticated;



alter table public.conversations enable row level security;
alter table public.conversation_members enable row level security;
alter table public.messages enable row level security;
create policy "Fixture conversation members read conversations" on public.conversations
for select to authenticated using (private.is_conversation_member(id));
create policy "Fixture conversation members read memberships" on public.conversation_members
for select to authenticated using (private.is_conversation_member(conversation_id));
create policy "Fixture conversation members read messages" on public.messages
for select to authenticated using (private.is_conversation_member(conversation_id));
create policy "Fixture conversation members send messages" on public.messages
for insert to authenticated with check (sender_id=(select auth.uid()) and private.is_conversation_member(conversation_id));
grant select on public.conversations,public.conversation_members,public.messages to authenticated;
grant insert on public.messages to authenticated;

alter table public.community_invites enable row level security;
create policy "Fixture moderators manage invites" on public.community_invites
for all to authenticated
using (private.is_community_moderator(community_id))
with check (created_by=(select auth.uid()) and private.is_community_moderator(community_id));
grant select,insert,update,delete on public.community_invites to authenticated;

alter table public.posts enable row level security;
create policy "Users create own posts" on public.posts
for insert to authenticated with check (user_id=(select auth.uid()));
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
grant select on public.communities, public.follows to authenticated;
grant select on public.community_members to authenticated;
grant select,insert on public.posts to authenticated;

-- Simulate the existing broad permissive policies; the migration's restrictive
-- policies must narrow them using the parent post's RLS visibility.
alter table public.comments enable row level security;
alter table public.post_likes enable row level security;
alter table public.content_reports enable row level security;
alter table public.post_polls enable row level security;
alter table public.poll_options enable row level security;
alter table public.poll_votes enable row level security;
create policy "Fixture poll visible with parent post" on public.post_polls
for select to authenticated using (exists(select 1 from public.posts p where p.id=post_polls.post_id));
create policy "Fixture poll options visible with poll" on public.poll_options
for select to authenticated using (exists(select 1 from public.post_polls pp where pp.post_id=poll_options.post_id));
grant select on public.post_polls,public.poll_options to authenticated;
revoke all on public.poll_votes from anon,authenticated;
create policy "Fixture baseline reports access" on public.content_reports
for all to authenticated using (reporter_id=(select auth.uid())) with check (reporter_id=(select auth.uid()));
grant select,insert on public.content_reports to authenticated;
create policy "Fixture baseline comments access" on public.comments
for all to authenticated using (true) with check (true);
create policy "Fixture baseline likes access" on public.post_likes
for all to authenticated using (true) with check (true);
grant select,insert,update,delete on public.comments,public.post_likes to authenticated;

insert into public.profiles(id,display_name,username) values
('00000000-0000-0000-0000-000000000001','Owner One','ownerone'),
('00000000-0000-0000-0000-000000000002','Visitor Two','visitortwo'),
('00000000-0000-0000-0000-000000000003','Pending Three','pendingthree'),
('00000000-0000-0000-0000-000000000004','Member Four','memberfour'),
('00000000-0000-0000-0000-000000000005','Member Five','memberfive'),
('00000000-0000-0000-0000-000000000006','Moderator Six','moderatorsix'),
('00000000-0000-0000-0000-000000000007','Moderator Seven','moderatorseven');

insert into public.communities(id,name,description,category,created_by,privacy) values
('10000000-0000-0000-0000-000000000001','Open Community','An open community','General','00000000-0000-0000-0000-000000000001','open'),
('20000000-0000-0000-0000-000000000002','Private Community','A private community','Technology','00000000-0000-0000-0000-000000000001','private');
insert into public.community_members(community_id,user_id,status,role) values
('10000000-0000-0000-0000-000000000001','00000000-0000-0000-0000-000000000001','active','owner'),
('20000000-0000-0000-0000-000000000002','00000000-0000-0000-0000-000000000001','active','owner'),
('10000000-0000-0000-0000-000000000001','00000000-0000-0000-0000-000000000004','active','member'),
('10000000-0000-0000-0000-000000000001','00000000-0000-0000-0000-000000000005','active','member'),
('20000000-0000-0000-0000-000000000002','00000000-0000-0000-0000-000000000004','active','member'),
('20000000-0000-0000-0000-000000000002','00000000-0000-0000-0000-000000000003','pending','member'),
('10000000-0000-0000-0000-000000000001','00000000-0000-0000-0000-000000000006','active','moderator'),
('20000000-0000-0000-0000-000000000002','00000000-0000-0000-0000-000000000006','active','moderator'),
('10000000-0000-0000-0000-000000000001','00000000-0000-0000-0000-000000000007','active','moderator');
insert into public.posts(id,user_id,content,community_id,audience) values
('30000000-0000-0000-0000-000000000001','00000000-0000-0000-0000-000000000001','Open discussion seed','10000000-0000-0000-0000-000000000001','everyone'),
('30000000-0000-0000-0000-000000000002','00000000-0000-0000-0000-000000000001','Private discussion seed','20000000-0000-0000-0000-000000000002','everyone');
insert into public.comments(id,post_id,user_id,content) values
('40000000-0000-0000-0000-000000000001','30000000-0000-0000-0000-000000000001','00000000-0000-0000-0000-000000000001','Open comment seed'),
('40000000-0000-0000-0000-000000000002','30000000-0000-0000-0000-000000000002','00000000-0000-0000-0000-000000000001','Private comment seed');
insert into public.post_likes(post_id,user_id) values
('30000000-0000-0000-0000-000000000001','00000000-0000-0000-0000-000000000001'),
('30000000-0000-0000-0000-000000000002','00000000-0000-0000-0000-000000000001');
