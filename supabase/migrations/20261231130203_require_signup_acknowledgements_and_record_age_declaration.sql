create table public.user_age_attestations (
  user_id uuid primary key references auth.users(id) on delete cascade,
  minimum_age integer not null check (minimum_age = 16),
  policy_version text not null check (char_length(policy_version) between 1 and 40),
  confirmed_at timestamptz not null default now()
);

alter table public.user_age_attestations enable row level security;
revoke all on public.user_age_attestations from public, anon, authenticated;
grant select on public.user_age_attestations to authenticated;

create policy "Users can read their own age declaration"
  on public.user_age_attestations
  for select to authenticated
  using ((select auth.uid()) = user_id);

create or replace function private.capture_signup_consents()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  metadata jsonb := coalesce(new.raw_user_meta_data, '{}'::jsonb);
begin
  if metadata ->> 'minimum_age_confirmed' is distinct from 'true'
     or nullif(metadata ->> 'minimum_age_policy_version', '') is null then
    raise exception 'LOOP minimum-age declaration is required';
  end if;

  if metadata ->> 'terms_accepted' is distinct from 'true'
     or nullif(metadata ->> 'terms_version', '') is null then
    raise exception 'LOOP Terms acceptance is required';
  end if;

  if metadata ->> 'privacy_notice_acknowledged' is distinct from 'true'
     or nullif(metadata ->> 'privacy_version', '') is null then
    raise exception 'LOOP Privacy Policy acknowledgement is required';
  end if;

  insert into public.user_age_attestations (user_id, minimum_age, policy_version)
  values (new.id, 16, metadata ->> 'minimum_age_policy_version');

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

  insert into public.user_consent_events (user_id, consent_type, policy_version, action, source)
  values (new.id, 'terms', metadata ->> 'terms_version', 'accepted', 'app');

  insert into public.user_consent_events (user_id, consent_type, policy_version, action, source)
  values (new.id, 'privacy_notice', metadata ->> 'privacy_version', 'accepted', 'app');

  if metadata ->> 'analytics_enabled' = 'true' then
    insert into public.user_consent_events (user_id, consent_type, policy_version, action, source)
    values (new.id, 'analytics', metadata ->> 'privacy_version', 'accepted', 'app');
  end if;

  if metadata ->> 'personalization_enabled' = 'true' then
    insert into public.user_consent_events (user_id, consent_type, policy_version, action, source)
    values (new.id, 'personalization', metadata ->> 'privacy_version', 'accepted', 'app');
  end if;

  if metadata ->> 'marketing_enabled' = 'true' then
    insert into public.user_consent_events (user_id, consent_type, policy_version, action, source)
    values (new.id, 'marketing', metadata ->> 'privacy_version', 'accepted', 'app');
  end if;

  return new;
end;
$$;
