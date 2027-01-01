-- Disposable PostgreSQL fixture for private community story privacy.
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
create schema if not exists storage;
grant usage on schema private, storage to authenticated;

create table public.communities (
  id uuid primary key,
  privacy text not null check (privacy in ('open','private'))
);
create table public.community_members (
  community_id uuid not null references public.communities(id),
  user_id uuid not null,
  status text not null,
  role text not null default 'member',
  primary key (community_id,user_id)
);
create table public.follows (follower_id uuid, following_id uuid);
create table public.stories (
  id uuid primary key,
  user_id uuid not null,
  community_id uuid references public.communities(id),
  media jsonb not null default '[]'::jsonb,
  caption text not null default '',
  expires_at timestamptz not null
);
create table public.story_views (
  story_id uuid not null references public.stories(id),
  viewer_id uuid not null,
  primary key(story_id,viewer_id)
);
create table storage.objects (
  id uuid primary key default gen_random_uuid(),
  bucket_id text not null,
  name text not null
);

create or replace function private.is_community_member(p_community_id uuid)
returns boolean language sql stable security definer
set search_path=pg_catalog,public,auth
as $$ select exists (
  select 1 from public.community_members cm
  where cm.community_id=p_community_id and cm.user_id=(select auth.uid()) and cm.status='active'
) $$;
create or replace function private.is_community_moderator(p_community_id uuid)
returns boolean language sql stable security definer
set search_path=pg_catalog,public,auth
as $$ select exists (
  select 1 from public.community_members cm
  where cm.community_id=p_community_id and cm.user_id=(select auth.uid())
    and cm.status='active' and cm.role in ('owner','moderator')
) $$;
create or replace function private.is_blocked(p_user_id uuid)
returns boolean language sql stable security definer
as $$ select false $$;
create or replace function private.is_muted(p_user_id uuid)
returns boolean language sql stable security definer
as $$ select false $$;
grant execute on all functions in schema private to authenticated;

alter table public.stories enable row level security;
alter table public.story_views enable row level security;
alter table storage.objects enable row level security;

create policy "Stories visible to author followers or community members" on public.stories
for select to authenticated using (
  expires_at>now() and (
    user_id=(select auth.uid())
    or exists(select 1 from public.follows f where f.follower_id=(select auth.uid()) and f.following_id=stories.user_id)
    or (community_id is not null and private.is_community_member(community_id))
  ) and not private.is_blocked(user_id)
);
create policy "Story viewers can see own views" on public.story_views
for select to authenticated using (
  viewer_id=(select auth.uid())
  or exists(select 1 from public.stories s where s.id=story_id and s.user_id=(select auth.uid()))
);
create policy "Users record permitted story views" on public.story_views
for insert to authenticated with check (
  viewer_id=(select auth.uid())
  and exists(select 1 from public.stories s where s.id=story_id and s.expires_at>now())
);
create policy "Users read permitted story media" on storage.objects
for select to authenticated using (
  bucket_id='loop-stories' and exists(
    select 1 from public.stories s
    where s.media @> jsonb_build_array(jsonb_build_object('path',storage.objects.name))
      and s.expires_at>now()
      and (
        s.user_id=(select auth.uid())
        or exists(select 1 from public.follows f where f.follower_id=(select auth.uid()) and f.following_id=s.user_id)
        or (s.community_id is not null and private.is_community_member(s.community_id))
      )
  )
);
grant select on public.communities,public.follows,public.stories,public.story_views,storage.objects to authenticated;
grant insert on public.story_views to authenticated;

insert into public.communities(id,privacy) values
('10000000-0000-0000-0000-000000000001','open'),
('20000000-0000-0000-0000-000000000002','private');
insert into public.community_members(community_id,user_id,status,role) values
('20000000-0000-0000-0000-000000000002','00000000-0000-0000-0000-000000000003','active','member'),
('20000000-0000-0000-0000-000000000002','00000000-0000-0000-0000-000000000004','pending','member');
insert into public.follows(follower_id,following_id) values
('00000000-0000-0000-0000-000000000002','00000000-0000-0000-0000-000000000001');
insert into public.stories(id,user_id,community_id,media,expires_at) values
('30000000-0000-0000-0000-000000000001','00000000-0000-0000-0000-000000000001',null,'[{"path":"owner/ordinary.jpg"}]',now()+interval '1 day'),
('30000000-0000-0000-0000-000000000002','00000000-0000-0000-0000-000000000001','20000000-0000-0000-0000-000000000002','[{"path":"owner/private.jpg"}]',now()+interval '1 day'),
('30000000-0000-0000-0000-000000000003','00000000-0000-0000-0000-000000000001','10000000-0000-0000-0000-000000000001','[{"path":"owner/open-community.jpg"}]',now()+interval '1 day');
insert into storage.objects(bucket_id,name) values
('loop-stories','owner/ordinary.jpg'),
('loop-stories','owner/private.jpg'),
('loop-stories','owner/open-community.jpg');
