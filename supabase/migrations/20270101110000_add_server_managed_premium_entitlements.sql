-- Server-managed LOOP Premium entitlements.
-- Premium is account-level and independent of FUTIA student verification.
create table if not exists public.user_entitlements (
  user_id uuid primary key references auth.users(id) on delete cascade,
  plan text not null default 'free' check (plan in ('free','premium')),
  status text not null default 'inactive'
    check (status in ('active','inactive','grace_period','expired','revoked')),
  entitlements text[] not null default '{}'::text[],
  expires_at timestamptz,
  updated_at timestamptz not null default now(),
  created_at timestamptz not null default now()
);

alter table public.user_entitlements enable row level security;

-- No client role may write or directly read entitlement rows.
revoke all on table public.user_entitlements from public, anon, authenticated;
grant all on table public.user_entitlements to service_role;

create or replace function public.get_my_entitlements()
returns table (
  plan text,
  status text,
  entitlements text[],
  expires_at timestamptz
)
language plpgsql
stable
security definer
set search_path = pg_catalog, public, auth
as $$
declare
  v_user_id uuid := auth.uid();
begin
  if v_user_id is null then
    raise exception 'Authentication required';
  end if;

  return query
  select
    case
      when ue.status = 'active' and (ue.expires_at is null or ue.expires_at > now())
        then ue.plan
      else 'free'
    end,
    case
      when ue.status = 'active' and ue.expires_at is not null and ue.expires_at <= now()
        then 'expired'
      else coalesce(ue.status, 'inactive')
    end,
    case
      when ue.status = 'active' and (ue.expires_at is null or ue.expires_at > now())
        then ue.entitlements
      else '{}'::text[]
    end,
    ue.expires_at
  from (select v_user_id as id) actor
  left join public.user_entitlements ue on ue.user_id = actor.id;
end;
$$;

revoke all on function public.get_my_entitlements() from public, anon;
grant execute on function public.get_my_entitlements() to authenticated;
