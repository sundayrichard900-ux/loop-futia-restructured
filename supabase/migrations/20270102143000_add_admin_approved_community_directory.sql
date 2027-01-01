alter table public.communities
  add column if not exists directory_approved boolean not null default false;

create index if not exists communities_directory_approved_created_at_idx
  on public.communities (directory_approved, created_at desc);

do $$
declare
  v_account_count integer;
  v_admin_id uuid;
begin
  select count(*), (array_agg(id))[1]
    into v_account_count, v_admin_id
  from auth.users;

  if v_account_count <> 1 then
    raise exception 'LOOP admin bootstrap stopped: expected exactly one auth account, found %', v_account_count;
  end if;

  update auth.users
  set raw_app_meta_data = coalesce(raw_app_meta_data, '{}'::jsonb)
    || jsonb_build_object('platform_role', 'admin')
  where id = v_admin_id;
end
$$;

create or replace function private.is_platform_admin()
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1
    from auth.users u
    where u.id = (select auth.uid())
      and u.raw_app_meta_data ->> 'platform_role' = 'admin'
  );
$$;

revoke all on function private.is_platform_admin() from public;
grant execute on function private.is_platform_admin() to authenticated;

drop policy if exists "Communities visible according to privacy" on public.communities;
create policy "Authenticated users can discover community metadata"
  on public.communities
  for select
  to authenticated
  using (true);

create or replace function public.is_platform_admin()
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select private.is_platform_admin();
$$;

revoke all on function public.is_platform_admin() from public;
grant execute on function public.is_platform_admin() to authenticated;

create or replace function public.set_community_directory_approval(
  p_community_id uuid,
  p_approved boolean
)
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  if not private.is_platform_admin() then
    raise exception 'Only LOOP platform administrators can change community directory approval'
      using errcode = '42501';
  end if;

  update public.communities
  set directory_approved = p_approved,
      updated_at = now()
  where id = p_community_id;

  if not found then
    raise exception 'Community not found' using errcode = 'P0002';
  end if;
end;
$$;

revoke all on function public.set_community_directory_approval(uuid, boolean) from public;
grant execute on function public.set_community_directory_approval(uuid, boolean) to authenticated;
