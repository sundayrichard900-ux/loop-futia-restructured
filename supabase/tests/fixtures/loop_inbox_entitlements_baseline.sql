do $$
begin
  if not exists (select 1 from pg_roles where rolname = 'anon') then create role anon nologin; end if;
  if not exists (select 1 from pg_roles where rolname = 'authenticated') then create role authenticated nologin; end if;
  if not exists (select 1 from pg_roles where rolname = 'service_role') then create role service_role nologin bypassrls; end if;
end;
$$;

create schema if not exists auth;
create schema if not exists private;
create table if not exists auth.users (id uuid primary key);

create or replace function auth.uid()
returns uuid
language sql
stable
as $$
  select nullif(current_setting('request.jwt.claim.sub', true), '')::uuid;
$$;

create table public.profiles (id uuid primary key);
create table public.conversations (
  id uuid primary key,
  kind text not null,
  created_at timestamptz not null,
  last_message_at timestamptz not null
);
create table public.conversation_members (
  conversation_id uuid not null,
  user_id uuid not null,
  last_read_at timestamptz,
  archived_at timestamptz,
  primary key (conversation_id,user_id)
);
create table public.messages (
  id uuid primary key,
  conversation_id uuid not null,
  sender_id uuid not null,
  body text not null default '',
  message_type text not null default 'text',
  created_at timestamptz not null,
  deleted_at timestamptz
);
create table public.message_receipts (
  message_id uuid not null,
  user_id uuid not null,
  delivered_at timestamptz,
  read_at timestamptz,
  primary key (message_id,user_id)
);
create table public.user_blocks (
  blocker_id uuid not null,
  blocked_id uuid not null,
  primary key (blocker_id,blocked_id)
);
create table public.user_mutes (
  muter_id uuid not null,
  muted_id uuid not null,
  primary key (muter_id,muted_id)
);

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

create or replace function private.is_muted(p_other_user_id uuid)
returns boolean language sql stable security definer
set search_path = pg_catalog, public, auth
as $$
  select exists (
    select 1 from public.user_mutes m
    where m.muter_id = (select auth.uid()) and m.muted_id = p_other_user_id
  );
$$;

grant usage on schema public, auth, private to authenticated, service_role;
grant execute on function private.is_blocked(uuid), private.is_muted(uuid) to authenticated;

insert into auth.users(id) values
('00000000-0000-0000-0000-000000000001'),
('00000000-0000-0000-0000-000000000002'),
('00000000-0000-0000-0000-000000000003'),
('00000000-0000-0000-0000-000000000004');
insert into public.profiles(id) select id from auth.users;

insert into public.conversations(id,kind,created_at,last_message_at) values
('10000000-0000-0000-0000-000000000001','group',now()-interval '7 days',now()-interval '1 hour'),
('10000000-0000-0000-0000-000000000002','group',now()-interval '1 day',now()-interval '10 minutes'),
('10000000-0000-0000-0000-000000000003','direct',now()-interval '2 days',now()-interval '2 days');

insert into public.conversation_members(conversation_id,user_id,last_read_at) values
('10000000-0000-0000-0000-000000000001','00000000-0000-0000-0000-000000000001',now()-interval '3 hours 30 minutes'),
('10000000-0000-0000-0000-000000000001','00000000-0000-0000-0000-000000000002',null),
('10000000-0000-0000-0000-000000000001','00000000-0000-0000-0000-000000000003',null),
('10000000-0000-0000-0000-000000000001','00000000-0000-0000-0000-000000000004',null),
('10000000-0000-0000-0000-000000000002','00000000-0000-0000-0000-000000000001',now()-interval '1 hour'),
('10000000-0000-0000-0000-000000000002','00000000-0000-0000-0000-000000000003',null),
('10000000-0000-0000-0000-000000000003','00000000-0000-0000-0000-000000000002',null);

insert into public.user_blocks(blocker_id,blocked_id)
values ('00000000-0000-0000-0000-000000000001','00000000-0000-0000-0000-000000000004');
insert into public.user_mutes(muter_id,muted_id)
values ('00000000-0000-0000-0000-000000000001','00000000-0000-0000-0000-000000000003');

insert into public.messages(id,conversation_id,sender_id,body,message_type,created_at,deleted_at) values
('20000000-0000-0000-0000-000000000001','10000000-0000-0000-0000-000000000001','00000000-0000-0000-0000-000000000002','visible old','text',now()-interval '6 hours',null),
('20000000-0000-0000-0000-000000000002','10000000-0000-0000-0000-000000000001','00000000-0000-0000-0000-000000000003','muted hidden','text',now()-interval '3 hours',null),
('20000000-0000-0000-0000-000000000003','10000000-0000-0000-0000-000000000001','00000000-0000-0000-0000-000000000004','blocked hidden','text',now()-interval '2 hours 30 minutes',null),
('20000000-0000-0000-0000-000000000004','10000000-0000-0000-0000-000000000001','00000000-0000-0000-0000-000000000002','deleted hidden','text',now()-interval '2 hours 15 minutes',now()),
('20000000-0000-0000-0000-000000000005','10000000-0000-0000-0000-000000000001','00000000-0000-0000-0000-000000000002','visible unread','text',now()-interval '2 hours',null),
('20000000-0000-0000-0000-000000000006','10000000-0000-0000-0000-000000000001','00000000-0000-0000-0000-000000000001','own latest','text',now()-interval '1 hour',null),
('20000000-0000-0000-0000-000000000007','10000000-0000-0000-0000-000000000002','00000000-0000-0000-0000-000000000003','muted only','text',now()-interval '10 minutes',null);
