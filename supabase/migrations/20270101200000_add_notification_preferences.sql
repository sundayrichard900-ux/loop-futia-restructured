-- Per-account push notification preferences. In-app notification history remains available.
create table public.user_notification_preferences (
  user_id uuid primary key references auth.users(id) on delete cascade,
  push_enabled boolean not null default true,
  social_enabled boolean not null default true,
  messaging_enabled boolean not null default true,
  community_enabled boolean not null default true,
  updated_at timestamptz not null default now()
);

alter table public.user_notification_preferences enable row level security;
revoke all on public.user_notification_preferences from public, anon, authenticated;
grant select on public.user_notification_preferences to authenticated;

create policy "Users read their own notification preferences"
on public.user_notification_preferences
for select to authenticated
using (user_id = (select auth.uid()));

create or replace function public.save_my_notification_preferences(
  p_push_enabled boolean,
  p_social_enabled boolean,
  p_messaging_enabled boolean,
  p_community_enabled boolean
)
returns void
language plpgsql
security definer
set search_path = pg_catalog, public, auth
as $function$
declare
  v_user_id uuid := auth.uid();
begin
  if v_user_id is null then
    raise exception 'Authentication required';
  end if;

  insert into public.user_notification_preferences (
    user_id, push_enabled, social_enabled, messaging_enabled, community_enabled, updated_at
  ) values (
    v_user_id, coalesce(p_push_enabled, true), coalesce(p_social_enabled, true),
    coalesce(p_messaging_enabled, true), coalesce(p_community_enabled, true), now()
  )
  on conflict (user_id) do update set
    push_enabled = excluded.push_enabled,
    social_enabled = excluded.social_enabled,
    messaging_enabled = excluded.messaging_enabled,
    community_enabled = excluded.community_enabled,
    updated_at = now();
end;
$function$;

revoke all on function public.save_my_notification_preferences(boolean,boolean,boolean,boolean) from public, anon;
grant execute on function public.save_my_notification_preferences(boolean,boolean,boolean,boolean) to authenticated;
