-- Minimal disposable PostgreSQL fixture for the community discussion migration.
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

create table public.communities (
  id uuid primary key,
  privacy text not null check (privacy in ('open','private'))
);
create table public.community_members (
  community_id uuid not null references public.communities(id),
  user_id uuid not null,
  status text not null check (status in ('pending','active','declined','banned')),
  role text not null default 'member',
  primary key (community_id,user_id)
);
create table public.follows (follower_id uuid, following_id uuid);
create table public.posts (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null,
  content text not null,
  tag text not null default 'General',
  community_id uuid references public.communities(id),
  audience text not null default 'everyone'
);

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
as $$ select false $$;

grant execute on all functions in schema private to authenticated;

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
grant select,insert on public.posts to authenticated;

insert into public.communities(id,privacy) values
('10000000-0000-0000-0000-000000000001','open'),
('20000000-0000-0000-0000-000000000002','private');
insert into public.community_members(community_id,user_id,status,role) values
('10000000-0000-0000-0000-000000000001','00000000-0000-0000-0000-000000000001','active','member'),
('20000000-0000-0000-0000-000000000002','00000000-0000-0000-0000-000000000001','active','member'),
('20000000-0000-0000-0000-000000000002','00000000-0000-0000-0000-000000000003','pending','member');
insert into public.posts(user_id,content,community_id,audience) values
('00000000-0000-0000-0000-000000000001','Open discussion seed','10000000-0000-0000-0000-000000000001','everyone'),
('00000000-0000-0000-0000-000000000001','Private discussion seed','20000000-0000-0000-0000-000000000002','everyone');
