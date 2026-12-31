-- LOOP privacy preferences and consent audit trail.
-- All optional processing is opt-in and disabled by default.

create table public.user_privacy_preferences (
  user_id uuid primary key references auth.users(id) on delete cascade,
  analytics_enabled boolean not null default false,
  personalization_enabled boolean not null default false,
  marketing_enabled boolean not null default false,
  updated_at timestamptz not null default now()
);

alter table public.user_privacy_preferences enable row level security;

revoke all on public.user_privacy_preferences from public, anon, authenticated;
grant select, insert, update on public.user_privacy_preferences to authenticated;

create policy "Users can read their own privacy preferences"
  on public.user_privacy_preferences
  for select to authenticated
  using ((select auth.uid()) = user_id);

create policy "Users can create their own privacy preferences"
  on public.user_privacy_preferences
  for insert to authenticated
  with check ((select auth.uid()) = user_id);

create policy "Users can update their own privacy preferences"
  on public.user_privacy_preferences
  for update to authenticated
  using ((select auth.uid()) = user_id)
  with check ((select auth.uid()) = user_id);

create table public.user_consent_events (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  consent_type text not null check (
    consent_type in ('terms', 'privacy_notice', 'analytics', 'personalization', 'marketing')
  ),
  policy_version text not null check (char_length(policy_version) between 1 and 40),
  action text not null check (action in ('accepted', 'withdrawn')),
  source text not null default 'app' check (source in ('app', 'web')),
  recorded_at timestamptz not null default now()
);

create index user_consent_events_user_recorded_idx
  on public.user_consent_events (user_id, recorded_at desc);

alter table public.user_consent_events enable row level security;

revoke all on public.user_consent_events from public, anon, authenticated;
grant select, insert on public.user_consent_events to authenticated;

create policy "Users can read their own consent history"
  on public.user_consent_events
  for select to authenticated
  using ((select auth.uid()) = user_id);

create policy "Users can record their own consent choices"
  on public.user_consent_events
  for insert to authenticated
  with check ((select auth.uid()) = user_id);

-- Capture signup acknowledgements supplied by the app at account creation.
-- Missing optional flags remain false; no optional consent is inferred.
create schema if not exists private;
revoke all on schema private from public, anon, authenticated;

create or replace function private.capture_signup_consents()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  metadata jsonb := coalesce(new.raw_user_meta_data, '{}'::jsonb);
begin
  insert into public.user_privacy_preferences (
    user_id,
    analytics_enabled,
    personalization_enabled,
    marketing_enabled
  )
  values (
    new.id,
    coalesce(metadata ->> 'analytics_enabled' = 'true', false),
    coalesce(metadata ->> 'personalization_enabled' = 'true', false),
    coalesce(metadata ->> 'marketing_enabled' = 'true', false)
  )
  on conflict (user_id) do nothing;

  if metadata ->> 'terms_accepted' = 'true'
     and nullif(metadata ->> 'terms_version', '') is not null then
    insert into public.user_consent_events (user_id, consent_type, policy_version, action, source)
    values (new.id, 'terms', metadata ->> 'terms_version', 'accepted', 'app');
  end if;

  if metadata ->> 'privacy_notice_acknowledged' = 'true'
     and nullif(metadata ->> 'privacy_version', '') is not null then
    insert into public.user_consent_events (user_id, consent_type, policy_version, action, source)
    values (new.id, 'privacy_notice', metadata ->> 'privacy_version', 'accepted', 'app');
  end if;

  if metadata ->> 'analytics_enabled' = 'true' then
    insert into public.user_consent_events (user_id, consent_type, policy_version, action, source)
    values (new.id, 'analytics', coalesce(nullif(metadata ->> 'privacy_version', ''), 'unknown'), 'accepted', 'app');
  end if;

  if metadata ->> 'personalization_enabled' = 'true' then
    insert into public.user_consent_events (user_id, consent_type, policy_version, action, source)
    values (new.id, 'personalization', coalesce(nullif(metadata ->> 'privacy_version', ''), 'unknown'), 'accepted', 'app');
  end if;

  if metadata ->> 'marketing_enabled' = 'true' then
    insert into public.user_consent_events (user_id, consent_type, policy_version, action, source)
    values (new.id, 'marketing', coalesce(nullif(metadata ->> 'privacy_version', ''), 'unknown'), 'accepted', 'app');
  end if;

  return new;
end;
$$;

revoke all on function private.capture_signup_consents() from public, anon, authenticated;

drop trigger if exists capture_signup_consents on auth.users;
create trigger capture_signup_consents
  after insert on auth.users
  for each row execute function private.capture_signup_consents();
