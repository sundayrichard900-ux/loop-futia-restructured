create or replace function public.save_my_privacy_preferences(
  p_analytics_enabled boolean,
  p_personalization_enabled boolean,
  p_marketing_enabled boolean,
  p_policy_version text
)
returns public.user_privacy_preferences
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_user_id uuid := auth.uid();
  v_current public.user_privacy_preferences%rowtype;
  v_result public.user_privacy_preferences%rowtype;
begin
  if v_user_id is null then
    raise exception 'Authentication required';
  end if;

  if p_analytics_enabled is null
     or p_personalization_enabled is null
     or p_marketing_enabled is null
     or p_policy_version is null
     or char_length(p_policy_version) < 1
     or char_length(p_policy_version) > 40 then
    raise exception 'Invalid privacy preference values';
  end if;

  select *
    into v_current
    from public.user_privacy_preferences
   where user_id = v_user_id;

  if not found then
    v_current.analytics_enabled := false;
    v_current.personalization_enabled := false;
    v_current.marketing_enabled := false;
  end if;

  if v_current.analytics_enabled is distinct from p_analytics_enabled then
    insert into public.user_consent_events (user_id, consent_type, policy_version, action, source)
    values (v_user_id, 'analytics', p_policy_version,
      case when p_analytics_enabled then 'accepted' else 'withdrawn' end, 'app');
  end if;

  if v_current.personalization_enabled is distinct from p_personalization_enabled then
    insert into public.user_consent_events (user_id, consent_type, policy_version, action, source)
    values (v_user_id, 'personalization', p_policy_version,
      case when p_personalization_enabled then 'accepted' else 'withdrawn' end, 'app');
  end if;

  if v_current.marketing_enabled is distinct from p_marketing_enabled then
    insert into public.user_consent_events (user_id, consent_type, policy_version, action, source)
    values (v_user_id, 'marketing', p_policy_version,
      case when p_marketing_enabled then 'accepted' else 'withdrawn' end, 'app');
  end if;

  insert into public.user_privacy_preferences (
    user_id, analytics_enabled, personalization_enabled, marketing_enabled, updated_at
  )
  values (
    v_user_id, p_analytics_enabled, p_personalization_enabled, p_marketing_enabled, now()
  )
  on conflict (user_id) do update
    set analytics_enabled = excluded.analytics_enabled,
        personalization_enabled = excluded.personalization_enabled,
        marketing_enabled = excluded.marketing_enabled,
        updated_at = now()
  returning * into v_result;

  return v_result;
end;
$$;

revoke all on function public.save_my_privacy_preferences(boolean, boolean, boolean, text) from public, anon;
grant execute on function public.save_my_privacy_preferences(boolean, boolean, boolean, text) to authenticated;
