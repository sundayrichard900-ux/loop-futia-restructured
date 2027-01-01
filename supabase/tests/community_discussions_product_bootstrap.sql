-- Minimal isolated schema for community product feature migration tests.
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
  display_name text not null,
  username text not null unique
);
create table public.communities (
  id uuid primary key,
  name text not null,
  privacy text not null check (privacy in ('open','private')),
  created_by uuid not null references public.profiles(id)
);
create table public.community_members (
  community_id uuid not null references public.communities(id) on delete cascade,
  user_id uuid not null references public.profiles(id) on delete cascade,
  status text not null check (status in ('pending','active','declined','banned')),
  role text not null default 'member' check (role in ('owner','moderator','member')),
  joined_at timestamptz,
  created_at timestamptz not null default now(),
  primary key(community_id,user_id)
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
create table public.posts (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.profiles(id),
  community_id uuid references public.communities(id),
  content text not null,
  tag text,
  media jsonb not null default '[]'::jsonb,
  audience text not null default 'everyone',
  created_at timestamptz not null default now()
);
create table public.comments (
  id uuid primary key default gen_random_uuid(),
  post_id uuid not null references public.posts(id) on delete cascade,
  user_id uuid not null references public.profiles(id),
  content text not null,
  created_at timestamptz not null default now()
);
create table public.post_likes (
  post_id uuid not null references public.posts(id) on delete cascade,
  user_id uuid not null references public.profiles(id),
  created_at timestamptz not null default now(),
  primary key(post_id,user_id)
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

create or replace function private.is_community_member(p_community_id uuid)
returns boolean language sql stable security definer
set search_path=pg_catalog,public,auth
as $$
  select exists(select 1 from public.community_members cm
    where cm.community_id=p_community_id and cm.user_id=(select auth.uid()) and cm.status='active');
$$;
create or replace function private.is_blocked(p_other_user_id uuid)
returns boolean language sql stable security definer
set search_path=pg_catalog,public,auth
as $helper$ select false $helper$;
create or replace function private.is_muted(p_other_user_id uuid)
returns boolean language sql stable security definer
set search_path=pg_catalog,public,auth
as $helper$ select false $helper$;
create or replace function private.is_community_moderator(p_community_id uuid)
returns boolean language sql stable security definer
set search_path=pg_catalog,public,auth
as $$
  select exists(select 1 from public.community_members cm
    where cm.community_id=p_community_id and cm.user_id=(select auth.uid())
      and cm.status='active' and cm.role in ('owner','moderator'));
$$;
grant execute on all functions in schema private to authenticated;

grant select,insert,update,delete on public.community_members to authenticated;
grant select,insert,update,delete on public.conversations,public.conversation_members,public.messages to authenticated;
grant select,insert,update,delete on public.profiles,public.communities,public.posts,public.comments,public.post_likes to authenticated;

insert into public.profiles(id,display_name,username) values
('00000000-0000-0000-0000-000000000001','Owner','owner'),
('00000000-0000-0000-0000-000000000002','Visitor','visitor'),
('00000000-0000-0000-0000-000000000003','Pending','pending'),
('00000000-0000-0000-0000-000000000004','Member A','membera'),
('00000000-0000-0000-0000-000000000005','Member B','memberb'),
('00000000-0000-0000-0000-000000000006','Moderator','moderator');

insert into public.communities(id,name,privacy,created_by) values
('10000000-0000-0000-0000-000000000001','Open community','open','00000000-0000-0000-0000-000000000001'),
('20000000-0000-0000-0000-000000000002','Private community','private','00000000-0000-0000-0000-000000000001');

insert into public.community_members(community_id,user_id,status,role,joined_at) values
('10000000-0000-0000-0000-000000000001','00000000-0000-0000-0000-000000000001','active','owner',now()),
('10000000-0000-0000-0000-000000000001','00000000-0000-0000-0000-000000000004','active','member',now()),
('10000000-0000-0000-0000-000000000001','00000000-0000-0000-0000-000000000005','active','member',now()),
('10000000-0000-0000-0000-000000000001','00000000-0000-0000-0000-000000000006','active','moderator',now()),
('20000000-0000-0000-0000-000000000002','00000000-0000-0000-0000-000000000001','active','owner',now()),
('20000000-0000-0000-0000-000000000002','00000000-0000-0000-0000-000000000004','active','member',now());

insert into public.posts(user_id,community_id,content) values
('00000000-0000-0000-0000-000000000001','10000000-0000-0000-0000-000000000001','Seed community post');
insert into public.comments(post_id,user_id,content)
select id,'00000000-0000-0000-0000-000000000004','Seed comment' from public.posts;
insert into public.post_likes(post_id,user_id)
select id,'00000000-0000-0000-0000-000000000004' from public.posts;

-- Existing baseline post visibility and own-post insert policies for the isolated test.
alter table public.posts enable row level security;
create policy "Fixture visible community posts" on public.posts
for select to authenticated
using (
  community_id is null
  or exists(select 1 from public.communities c where c.id=posts.community_id and c.privacy='open')
  or private.is_community_member(community_id)
);
create policy "Fixture users insert own posts" on public.posts
for insert to authenticated
with check (user_id=(select auth.uid()));
grant select,insert on public.posts to authenticated;

alter table public.post_polls enable row level security;
alter table public.poll_options enable row level security;
alter table public.poll_votes enable row level security;
create policy "Fixture polls visible with parent post" on public.post_polls
for select to authenticated using (exists(select 1 from public.posts p where p.id=post_polls.post_id));
create policy "Fixture poll options visible with parent post" on public.poll_options
for select to authenticated using (exists(select 1 from public.posts p where p.id=poll_options.post_id));
create policy "Fixture poll votes visible with parent post" on public.poll_votes
for select to authenticated using (exists(select 1 from public.posts p where p.id=poll_votes.post_id));
grant select on public.post_polls,public.poll_options,public.poll_votes to authenticated;
