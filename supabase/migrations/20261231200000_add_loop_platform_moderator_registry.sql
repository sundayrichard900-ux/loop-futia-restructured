-- LOOP platform moderator registry.
-- The registry is empty by design. No user receives moderator access automatically.

create table public.loop_moderators (
  user_id uuid primary key references auth.users(id) on delete cascade,
  role text not null check (role in ('moderator', 'admin')),
  active boolean not null default true,
  changed_by uuid not null references auth.users(id),
  change_reason text not null check (char_length(change_reason) between 8 and 500),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table public.loop_moderator_audit (
  id bigint generated always as identity primary key,
  target_user_id uuid not null,
  action text not null check (action in ('assigned', 'updated', 'revoked')),
  role text not null check (role in ('moderator', 'admin')),
  active boolean not null,
  actor_user_id uuid not null,
  reason text not null check (char_length(reason) between 8 and 500),
  created_at timestamptz not null default now()
);

create index loop_moderator_audit_target_created_idx
  on public.loop_moderator_audit(target_user_id, created_at desc);

alter table public.loop_moderators enable row level security;
alter table public.loop_moderator_audit enable row level security;

revoke all on public.loop_moderators, public.loop_moderator_audit
  from public, anon, authenticated;

grant select, insert, update on public.loop_moderators to service_role;
grant select, insert on public.loop_moderator_audit to service_role;
grant usage, select on sequence public.loop_moderator_audit_id_seq to service_role;

create or replace function public.audit_loop_moderator_change()
returns trigger
language plpgsql
set search_path = ''
as $$
declare
  v_action text;
begin
  if tg_op = 'INSERT' then
    v_action := 'assigned';
  elsif old.active and not new.active then
    v_action := 'revoked';
  else
    v_action := 'updated';
  end if;

  new.updated_at := pg_catalog.now();

  insert into public.loop_moderator_audit
    (target_user_id, action, role, active, actor_user_id, reason)
  values
    (new.user_id, v_action, new.role, new.active, new.changed_by, new.change_reason);

  return new;
end;
$$;

create trigger loop_moderators_audit_change
before insert or update on public.loop_moderators
for each row execute function public.audit_loop_moderator_change();

revoke all on function public.audit_loop_moderator_change() from public, anon, authenticated;


-- Bootstrap the initial platform owner only when exactly one account exists.
-- This migration intentionally fails closed if the project has multiple accounts.
do $$
declare
  v_user_id uuid;
  v_user_count bigint;
begin
  select count(*) into v_user_count from auth.users;
  if v_user_count <> 1 then
    raise exception 'Expected exactly one initial LOOP account; found %', v_user_count;
  end if;

  select id into strict v_user_id from auth.users;

  insert into public.loop_moderators
    (user_id, role, active, changed_by, change_reason)
  values
    (v_user_id, 'admin', true, v_user_id,
     'Initial platform owner bootstrap: sole existing LOOP account.');
end;
$$;
