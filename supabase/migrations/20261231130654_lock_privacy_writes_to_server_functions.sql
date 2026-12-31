-- Keep the consent audit trail authoritative: clients read their own records,
-- while signup triggers and the authenticated preference RPC perform writes.

revoke insert, update, delete on public.user_privacy_preferences from authenticated;
grant select on public.user_privacy_preferences to authenticated;

drop policy if exists "Users can create their own privacy preferences"
  on public.user_privacy_preferences;
drop policy if exists "Users can update their own privacy preferences"
  on public.user_privacy_preferences;

revoke insert, update, delete on public.user_consent_events from authenticated;
grant select on public.user_consent_events to authenticated;

drop policy if exists "Users can record their own consent choices"
  on public.user_consent_events;
