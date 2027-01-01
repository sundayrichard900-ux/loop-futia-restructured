-- Disposable PostgreSQL integration checks for the LOOP AI quota migration.
-- The workflow applies the migration to a fresh PostgreSQL 17 database first.

do $$
declare
  v_result record;
  v_provider text;
  v_outcome text;
  v_input_tokens integer;
begin
  if not has_function_privilege(
    'service_role',
    'public.consume_loop_ai_quota(text,text,text,text,integer)',
    'EXECUTE'
  ) then
    raise exception 'service_role must be able to consume LOOP AI quota';
  end if;
  if has_function_privilege(
    'anon',
    'public.consume_loop_ai_quota(text,text,text,text,integer)',
    'EXECUTE'
  ) or has_function_privilege(
    'authenticated',
    'public.consume_loop_ai_quota(text,text,text,text,integer)',
    'EXECUTE'
  ) then
    raise exception 'client roles must not be able to consume LOOP AI quota';
  end if;

  update private.loop_ai_runtime_config
  set enabled = true,
      synthetic_only = true,
      approved_providers = array['groq']::text[],
      global_daily_request_limit = 5,
      global_monthly_request_limit = 10,
      task_daily_request_limit = 5
  where singleton = true;

  select * into v_result
  from public.consume_loop_ai_quota(
    'classify_public_content',
    'synthetic_test',
    'groq',
    'synthetic-model',
    120
  );

  if not v_result.allowed or v_result.usage_event_id is null then
    raise exception 'approved synthetic Groq request should consume quota';
  end if;

  if public.finish_loop_ai_usage(
    v_result.usage_event_id,
    'succeeded',
    25,
    0,
    0,
    'cloudflare-workers-ai',
    '@cf/test/model'
  ) then
    raise exception 'usage finalization must reject a provider outside the approved allowlist';
  end if;

  if not public.finish_loop_ai_usage(
    v_result.usage_event_id,
    'succeeded',
    25,
    19,
    37,
    'groq',
    'synthetic-model'
  ) then
    raise exception 'usage finalization should accept the approved provider';
  end if;

  select provider, outcome, input_tokens into v_provider, v_outcome, v_input_tokens
  from private.loop_ai_usage_events
  where id = v_result.usage_event_id;

  if v_provider <> 'groq' or v_outcome <> 'succeeded' or v_input_tokens <> 37 then
    raise exception 'usage event must retain the actual approved provider and final outcome';
  end if;

  select * into v_result
  from public.consume_loop_ai_quota(
    'classify_public_content',
    'synthetic_test',
    'cloudflare-workers-ai',
    '@cf/test/model',
    120
  );

  if v_result.allowed or v_result.reason <> 'provider_not_approved' then
    raise exception 'unapproved provider must be rejected before inference';
  end if;

  select * into v_result
  from public.consume_loop_ai_quota(
    'classify_public_content',
    'reported_public_post',
    'groq',
    'synthetic-model',
    120
  );

  if v_result.allowed or v_result.reason <> 'synthetic_only' then
    raise exception 'synthetic-only mode must reject real reported content';
  end if;

  update private.loop_ai_runtime_config set enabled = false where singleton = true;

  select * into v_result
  from public.consume_loop_ai_quota(
    'classify_public_content',
    'synthetic_test',
    'groq',
    'synthetic-model',
    120
  );

  if v_result.allowed or v_result.reason <> 'disabled' then
    raise exception 'global kill switch must reject inference';
  end if;
end;
$$;
