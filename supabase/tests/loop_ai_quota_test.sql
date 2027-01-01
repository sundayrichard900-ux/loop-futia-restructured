-- Disposable PostgreSQL integration checks for the LOOP AI quota migration.
-- The workflow applies the migration to a fresh PostgreSQL 17 database first.

do $$
declare
  v_result record;
  v_provider text;
  v_outcome text;
  v_input_tokens integer;
  v_first_id uuid;
  v_second_id uuid;
  v_budget_tokens bigint;
  v_usage_confirmed boolean;
  v_telemetry jsonb;
begin
  if not has_function_privilege('service_role', 'public.get_loop_ai_admin_telemetry()', 'EXECUTE') then
    raise exception 'service_role must be able to read LOOP AI telemetry';
  end if;
  if has_function_privilege('anon', 'public.get_loop_ai_admin_telemetry()', 'EXECUTE')
     or has_function_privilege('authenticated', 'public.get_loop_ai_admin_telemetry()', 'EXECUTE') then
    raise exception 'client roles must not be able to read LOOP AI telemetry directly';
  end if;
  select public.get_loop_ai_admin_telemetry() into v_telemetry;
  if not (v_telemetry ? 'runtime' and v_telemetry ? 'providerBudgets'
      and v_telemetry ? 'quotaBuckets' and v_telemetry ? 'recentUsage') then
    raise exception 'admin telemetry snapshot must include operational sections';
  end if;
  if v_telemetry ? 'content' or v_telemetry ? 'prompt'
     or jsonb_path_exists(v_telemetry, '$.recentUsage[*].content')
     or jsonb_path_exists(v_telemetry, '$.recentUsage[*].prompt') then
    raise exception 'admin telemetry must not expose content or prompts';
  end if;

  if not has_function_privilege(
    'service_role',
    'public.consume_loop_ai_quota(text,text,text,text,integer,integer)',
    'EXECUTE'
  ) then
    raise exception 'service_role must be able to consume LOOP AI quota';
  end if;
  if has_function_privilege(
    'anon',
    'public.consume_loop_ai_quota(text,text,text,text,integer,integer)',
    'EXECUTE'
  ) or has_function_privilege(
    'authenticated',
    'public.consume_loop_ai_quota(text,text,text,text,integer,integer)',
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
  update private.loop_ai_provider_token_budgets set daily_token_limit=40000,monthly_token_limit=80000 where provider='groq';

  select * into v_result
  from public.consume_loop_ai_quota(
    'classify_public_content',
    'synthetic_test',
    'groq',
    'synthetic-model',
    120,
    16384
  );

  if not v_result.allowed or v_result.usage_event_id is null then raise exception 'approved synthetic Groq request should consume quota'; end if;
  v_first_id := v_result.usage_event_id;
  select * into v_result from public.consume_loop_ai_quota('classify_public_content','synthetic_test','groq','synthetic-model',120,16384);
  if not v_result.allowed then raise exception 'second reservation should fit'; end if;
  v_second_id := v_result.usage_event_id;
  select * into v_result from public.consume_loop_ai_quota('classify_public_content','synthetic_test','groq','synthetic-model',120,16384);
  if v_result.allowed or v_result.reason <> 'provider_daily_token_budget_exhausted' then raise exception 'token budget must block over-reservation'; end if;

  if public.finish_loop_ai_usage(
    v_first_id,
    'succeeded',
    25,
    0,
    0,
    0,
    'cloudflare-workers-ai',
    '@cf/test/model'
  ) then
    raise exception 'usage finalization must reject a provider outside the approved allowlist';
  end if;

  if not public.finish_loop_ai_usage(
    v_first_id,
    'succeeded',
    25,
    19,
    37,
    56,
    'groq',
    'synthetic-model'
  ) then
    raise exception 'usage finalization should accept the approved provider';
  end if;

  select provider, outcome, input_tokens, usage_confirmed into v_provider, v_outcome, v_input_tokens, v_usage_confirmed
  from private.loop_ai_usage_events
  where id = v_first_id;

  if v_provider <> 'groq' or v_outcome <> 'succeeded' or v_input_tokens <> 37 or not v_usage_confirmed then raise exception 'usage event must retain confirmed actual provider usage'; end if;
  select token_count into v_budget_tokens from private.loop_ai_quota_buckets
   where bucket_period='day' and bucket_key=to_char(timezone('utc',now()),'YYYY-MM-DD') and task_key='groq';
  if v_budget_tokens <> 16440 then raise exception 'confirmed usage must refund unused reservation'; end if;
  if not public.finish_loop_ai_usage(v_second_id,'failed',25,0,0,null,'groq','synthetic-model') then raise exception 'unconfirmed usage event should close'; end if;
  select usage_confirmed into v_usage_confirmed from private.loop_ai_usage_events where id=v_second_id;
  if v_usage_confirmed then raise exception 'missing usage must not be marked confirmed'; end if;
  select * into v_result from public.consume_loop_ai_quota('classify_public_content','synthetic_test','groq','synthetic-model',120,16384);
  if not v_result.allowed then raise exception 'reconciled usage should release budget'; end if;

  update private.loop_ai_provider_token_budgets
  set daily_token_limit=100000, monthly_token_limit=40000 where provider='groq';
  select * into v_result from public.consume_loop_ai_quota('classify_public_content','synthetic_test','groq','synthetic-model',120,16384);
  if v_result.allowed or v_result.reason <> 'provider_monthly_token_budget_exhausted' then
    raise exception 'provider monthly token budget must block an over-budget reservation';
  end if;

  select * into v_result
  from public.consume_loop_ai_quota(
    'classify_public_content',
    'synthetic_test',
    'cloudflare-workers-ai',
    '@cf/test/model',
    120,
    16384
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
    120,
    16384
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
    120,
    16384
  );

  if v_result.allowed or v_result.reason <> 'disabled' then
    raise exception 'global kill switch must reject inference';
  end if;
end;
$$;
