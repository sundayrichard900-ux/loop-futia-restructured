-- Admin-only, metadata-only snapshot for LOOP AI operations.
-- The Edge Function performs moderator authorization before invoking this RPC.
create or replace function public.get_loop_ai_admin_telemetry()
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_now timestamptz := pg_catalog.now();
  v_day text := pg_catalog.to_char(pg_catalog.timezone('utc', pg_catalog.now()), 'YYYY-MM-DD');
  v_month text := pg_catalog.to_char(pg_catalog.timezone('utc', pg_catalog.now()), 'YYYY-MM');
begin
  return pg_catalog.jsonb_build_object(
    'generatedAt', v_now,
    'runtime', (
      select pg_catalog.to_jsonb(c) - 'singleton'
      from private.loop_ai_runtime_config c
      where c.singleton = true
    ),
    'providerBudgets', coalesce((
      select pg_catalog.jsonb_agg(pg_catalog.jsonb_build_object(
        'provider', b.provider,
        'daily_token_limit', b.daily_token_limit,
        'monthly_token_limit', b.monthly_token_limit,
        'updated_at', b.updated_at
      ) order by b.provider)
      from private.loop_ai_provider_token_budgets b
    ), '[]'::jsonb),
    'quotaBuckets', coalesce((
      select pg_catalog.jsonb_agg(pg_catalog.jsonb_build_object(
        'bucket_period', q.bucket_period,
        'bucket_key', q.bucket_key,
        'task_key', q.task_key,
        'request_count', q.request_count,
        'token_count', q.token_count,
        'updated_at', q.updated_at
      ) order by q.bucket_period, q.task_key)
      from private.loop_ai_quota_buckets q
      where q.bucket_key in (v_day, v_month)
    ), '[]'::jsonb),
    'recentUsage', coalesce((
      select pg_catalog.jsonb_agg(pg_catalog.jsonb_build_object(
        'id', e.id,
        'task', e.task,
        'provider', e.provider,
        'model', e.model,
        'input_chars', e.input_chars,
        'input_tokens', e.input_tokens,
        'output_tokens', e.output_tokens,
        'reserved_tokens', e.reserved_tokens,
        'usage_confirmed', e.usage_confirmed,
        'latency_ms', e.latency_ms,
        'outcome', e.outcome,
        'created_at', e.created_at
      ) order by e.created_at desc)
      from (
        select *
        from private.loop_ai_usage_events
        where created_at >= v_now - interval '30 days'
        order by created_at desc
        limit 50
      ) e
    ), '[]'::jsonb),
    'windowDays', 30
  );
end;
$$;

revoke all on function public.get_loop_ai_admin_telemetry() from public, anon, authenticated;
grant execute on function public.get_loop_ai_admin_telemetry() to service_role;
