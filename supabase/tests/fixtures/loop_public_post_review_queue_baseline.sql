-- Minimal, data-free PostgreSQL 17 baseline for the public-post review-queue
-- integration test. This is intentionally not a production schema dump.
-- It models only the real table contracts consumed by this migration and test.
-- The workflow runs this in an ephemeral Supabase Postgres image, never remotely.

create extension if not exists pgtap;

do $$
begin
  if not exists (select 1 from pg_roles where rolname = 'anon') then
    create role anon nologin;
  end if;
  if not exists (select 1 from pg_roles where rolname = 'authenticated') then
    create role authenticated nologin;
  end if;
  if not exists (select 1 from pg_roles where rolname = 'service_role') then
    create role service_role nologin bypassrls;
  end if;
end
$$;

create schema if not exists auth;
create table if not exists auth.users (
  id uuid primary key,
  aud text,
  role text,
  email text unique,
  email_confirmed_at timestamptz,
  raw_user_meta_data jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

-- The Supabase Postgres image ships its own protected Auth schema/table.
-- Align the one legacy column used by this fixture without replacing that table.
alter table auth.users
  add column if not exists email_confirmed_at timestamptz;

create table public.communities (
  id uuid primary key default gen_random_uuid(),
  slug text not null unique,
  name text not null check (char_length(name) between 2 and 70),
  description text not null default '' check (char_length(description) <= 500),
  category text not null default 'General' check (char_length(category) between 1 and 40),
  privacy text not null default 'open' check (privacy in ('open', 'private')),
  created_by uuid not null references auth.users(id),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table public.posts (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id),
  content text not null check (char_length(content) between 1 and 3000),
  tag text not null default 'General' check (char_length(tag) between 1 and 40),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  community_id uuid references public.communities(id),
  media jsonb not null default '[]'::jsonb,
  audience text not null default 'everyone'
    check (audience in ('everyone', 'followers', 'community'))
);

create table public.content_reports (
  id uuid primary key default gen_random_uuid(),
  reporter_id uuid not null references auth.users(id),
  target_type text not null
    check (target_type in ('post', 'comment', 'profile', 'message', 'community')),
  target_id uuid not null,
  reason text not null
    check (reason in ('spam', 'harassment', 'hate', 'violence', 'sexual_content',
                      'misinformation', 'impersonation', 'other')),
  details text not null default '' check (char_length(details) <= 1000),
  status text not null default 'open'
    check (status in ('open', 'reviewing', 'resolved', 'dismissed')),
  created_at timestamptz not null default now(),
  unique (reporter_id, target_type, target_id)
);

create table public.loop_moderators (
  user_id uuid primary key references auth.users(id),
  role text not null check (role in ('moderator', 'admin')),
  active boolean not null default true,
  changed_by uuid not null references auth.users(id),
  change_reason text not null
    check (char_length(change_reason) between 8 and 500),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

alter table public.communities enable row level security;
alter table public.posts enable row level security;
alter table public.content_reports enable row level security;
alter table public.loop_moderators enable row level security;

grant usage on schema auth to service_role;
grant usage on schema public to anon, authenticated, service_role;
grant all on auth.users to service_role;
grant all on public.communities, public.posts, public.content_reports,
  public.loop_moderators to service_role;
