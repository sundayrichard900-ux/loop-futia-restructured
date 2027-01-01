-- Private LOOP AI control plane and quota accounting.
-- Disabled by default; no model traffic is enabled by this migration.

create schema if not exists private;
revoke all on schema private from public, anon;
-- Existing RLS policies call private membership helpers for authenticated users.
grant usage on schema private to authenticated, service_role;

create table private.loop_ai_runtime_config (
  singleton boolean primary key default true check (singleton),
  enabled boolean not null default false,
  synthetic_only boolean not null default true,
  approved_providers text[] not null default array['groq']::text[],
  global_daily_request_limit integer not null default 50 check (global_daily_request_limit between 1 and 100000),
  global_monthly_request_limit integer not null default 1000 check (global_monthly_request_limit between 1 and 1000000),
  task_daily_request_limit integer not null default 50 check (task_daily_request_limit between 1 and 100000),
  updated_at timestamptz not null default now()
);

insert into private.loop_ai_runtime_config (singleton)
values (true)
on conflict (singleton) do nothing;

create table private.loop_ai_provider_token_budgets (
 provider text primary key check (provider in ('groq','cloudflare-workers-ai')),
 daily_token_limit bigint not null check (daily_token_limit between 1 and 1000000000),
 monthly_token_limit bigint not null check (monthly_token_limit between 1 and 10000000000),
 updated_at timestamptz not null default now()
);
insert into private.loop_ai_provider_token_budgets(provider,daily_token_limit,monthly_token_limit)
values ('groq',250000,5000000) on conflict(provider) do nothing;

create table private.loop_ai_quota_buckets (
  bucket_period text not null check (bucket_period in ('day', 'month')),
  bucket_key text not null,
  task_key text not null,
  request_count integer not null default 0 check (request_count >= 0),
 token_count bigint not null default 0 check (token_count >= 0),
  updated_at timestamptz not null default now(),
  primary key (bucket_period, bucket_key, task_key)
);

create table private.loop_ai_usage_events (
  id uuid primary key default gen_random_uuid(),
  task text not null check (task in ('classify_public_content')),
  provider text not null check (provider in ('groq', 'cloudflare-workers-ai')),
  model text not null check (char_length(model) between 1 and 100),
  input_chars integer not null check (input_chars between 1 and 3000),
  input_tokens integer not null default 0 check (input_tokens >= 0),
  output_tokens integer not null default 0 check (output_tokens >= 0),
 reserved_tokens integer not null check (reserved_tokens between 1 and 50000),
 usage_confirmed boolean not null default false,
  latency_ms integer check (latency_ms is null or latency_ms between 0 and 120000),
  outcome text not null default 'started'
    check (outcome in ('started', 'succeeded', 'rate_limited', 'quota_exhausted', 'failed')),
  created_at timestamptz not null default now()
);

alter table private.loop_ai_runtime_config enable row level security;
alter table private.loop_ai_provider_token_budgets enable row level security;
alter table private.loop_ai_quota_buckets enable row level security;
alter table private.loop_ai_usage_events enable row level security;

revoke all on private.loop_ai_runtime_config,
  private.loop_ai_provider_token_budgets,
  private.loop_ai_quota_buckets,
  private.loop_ai_usage_events
from public, anon, authenticated;

grant select, insert, update on private.loop_ai_runtime_config to service_role;
grant select, insert, update on private.loop_ai_provider_token_budgets to service_role;
grant select, insert, update on private.loop_ai_quota_buckets to service_role;
grant select, insert, update on private.loop_ai_usage_events to service_role;

create or replace function public.consume_loop_ai_quota(
  p_task text,
  p_source text,
  p_provider text,
  p_model text,
  p_input_chars integer,
  p_reserved_tokens integer
)
returns table (allowed boolean, reason text, usage_event_id uuid)
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_config private.loop_ai_runtime_config%rowtype;
  v_day text := pg_catalog.to_char(pg_catalog.timezone('utc', pg_catalog.now()), 'YYYY-MM-DD');
  v_month text := pg_catalog.to_char(pg_catalog.timezone('utc', pg_catalog.now()), 'YYYY-MM');
  v_global_day integer;
  v_global_month integer;
  v_task_day integer;
  v_budget private.loop_ai_provider_token_budgets%rowtype;
  v_day_tokens bigint;
  v_month_tokens bigint;
  v_event_id uuid;
begin
  if p_task is distinct from 'classify_public_content'
     or p_source is null
     or p_source not in ('synthetic_test', 'reported_public_post')
     or p_provider is null
     or p_model is null
     or pg_catalog.char_length(p_model) not between 1 and 100
     or p_input_chars is null
     or p_input_chars not between 1 and 3000
     or p_reserved_tokens is null or p_reserved_tokens not between 1 and 50000 then
    return query select false, 'invalid_request'::text, null::uuid;
    return;
  end if;

  select * into v_config
  from private.loop_ai_runtime_config
  where singleton = true
  for update;

  if not found or not v_config.enabled then
    return query select false, 'disabled'::text, null::uuid;
    return;
  end if;

  if v_config.synthetic_only and p_source <> 'synthetic_test' then
    return query select false, 'synthetic_only'::text, null::uuid;
    return;
  end if;

  if not v_config.synthetic_only and p_source <> 'reported_public_post' then
    return query select false, 'reported_content_required'::text, null::uuid;
    return;
  end if;

  if not (p_provider = any(v_config.approved_providers)) then
    return query select false, 'provider_not_approved'::text, null::uuid;
    return;
  end if;

  select * into v_budget from private.loop_ai_provider_token_budgets
  where provider = p_provider for update;
  if not found then
    return query select false, 'provider_budget_missing'::text, null::uuid; return;
  end if;
  select coalesce((select token_count from private.loop_ai_quota_buckets
    where bucket_period='day' and bucket_key=v_day and task_key=p_provider),0) into v_day_tokens;
  select coalesce((select token_count from private.loop_ai_quota_buckets
    where bucket_period='month' and bucket_key=v_month and task_key=p_provider),0) into v_month_tokens;
  if v_day_tokens + p_reserved_tokens > v_budget.daily_token_limit then
    return query select false, 'provider_daily_token_budget_exhausted'::text, null::uuid; return;
  end if;
  if v_month_tokens + p_reserved_tokens > v_budget.monthly_token_limit then
    return query select false, 'provider_monthly_token_budget_exhausted'::text, null::uuid; return;
  end if;

  select coalesce((
    select request_count from private.loop_ai_quota_buckets
    where bucket_period = 'day' and bucket_key = v_day and task_key = '*'
  ), 0) into v_global_day;

  select coalesce((
    select request_count from private.loop_ai_quota_buckets
    where bucket_period = 'month' and bucket_key = v_month and task_key = '*'
  ), 0) into v_global_month;

  select coalesce((
    select request_count from private.loop_ai_quota_buckets
    where bucket_period = 'day' and bucket_key = v_day and task_key = p_task
  ), 0) into v_task_day;

  if v_global_day >= v_config.global_daily_request_limit
     or v_task_day >= v_config.task_daily_request_limit then
    return query select false, 'daily_quota_exhausted'::text, null::uuid;
    return;
  end if;

  if v_global_month >= v_config.global_monthly_request_limit then
    return query select false, 'monthly_quota_exhausted'::text, null::uuid;
    return;
  end if;

  insert into private.loop_ai_quota_buckets as current_bucket
    (bucket_period, bucket_key, task_key, request_count)
  values
    ('day', v_day, '*', 1),
    ('month', v_month, '*', 1),
    ('day', v_day, p_task, 1)
  on conflict (bucket_period, bucket_key, task_key)
  do update set
    request_count = current_bucket.request_count + 1,
    updated_at = pg_catalog.now();

  insert into private.loop_ai_quota_buckets(bucket_period,bucket_key,task_key,token_count)
  values ('day',v_day,p_provider,p_reserved_tokens),('month',v_month,p_provider,p_reserved_tokens)
  on conflict(bucket_period,bucket_key,task_key) do update
    set token_count=private.loop_ai_quota_buckets.token_count+excluded.token_count,
        updated_at=pg_catalog.now();

  insert into private.loop_ai_usage_events
    (task, provider, model, input_chars, reserved_tokens, outcome)
  values
    (p_task, p_provider, p_model, p_input_chars, p_reserved_tokens, 'started')
  returning id into v_event_id;

  return query select true, 'allowed'::text, v_event_id;
end;
$$;

create or replace function public.finish_loop_ai_usage(
  p_usage_event_id uuid,
  p_outcome text,
  p_latency_ms integer,
  p_output_tokens integer,
  p_input_tokens integer,
  p_actual_tokens integer,
  p_provider text,
  p_model text
)
returns boolean
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_approved_providers text[];
  v_event private.loop_ai_usage_events%rowtype;
  v_day text;
  v_month text;
begin
  if p_usage_event_id is null
     or p_provider is null
     or p_provider not in ('groq', 'cloudflare-workers-ai')
     or p_model is null
     or pg_catalog.char_length(p_model) not between 1 and 100
     or p_outcome is null
     or p_outcome not in ('succeeded', 'rate_limited', 'quota_exhausted', 'failed')
     or p_latency_ms is null
     or p_latency_ms not between 0 and 120000
     or p_output_tokens is null
     or p_output_tokens < 0
     or p_input_tokens is null
     or p_input_tokens < 0
     or (p_actual_tokens is not null and p_actual_tokens not between 0 and 1000000) then
    return false;
  end if;

  select approved_providers into v_approved_providers
  from private.loop_ai_runtime_config
  where singleton = true;

  if not coalesce(p_provider = any(v_approved_providers), false) then
    return false;
  end if;

  select * into v_event from private.loop_ai_usage_events
  where id=p_usage_event_id and outcome='started' for update;
  if not found or v_event.provider <> p_provider then return false; end if;
  v_day := pg_catalog.to_char(pg_catalog.timezone('utc',v_event.created_at),'YYYY-MM-DD');
  v_month := pg_catalog.to_char(pg_catalog.timezone('utc',v_event.created_at),'YYYY-MM');
  -- Use the same provider-budget lock as reservation so concurrent finalization
  -- cannot race a new reservation's budget check.
  perform 1 from private.loop_ai_provider_token_budgets
  where provider = p_provider for update;
  if not found then return false; end if;

  -- Missing provider usage metadata keeps the full reservation charged.
  if p_actual_tokens is not null then
    update private.loop_ai_quota_buckets
    set token_count=pg_catalog.greatest(0,token_count-v_event.reserved_tokens+p_actual_tokens),
        updated_at=pg_catalog.now()
    where (bucket_period='day' and bucket_key=v_day and task_key=p_provider)
       or (bucket_period='month' and bucket_key=v_month and task_key=p_provider);
  end if;
  update private.loop_ai_usage_events
  set model=p_model,outcome=p_outcome,latency_ms=p_latency_ms,
      input_tokens=p_input_tokens,output_tokens=p_output_tokens,
      usage_confirmed=(p_actual_tokens is not null)
  where id=p_usage_event_id and outcome='started';
  return found;
end;
$$;

revoke all on function public.consume_loop_ai_quota(text, text, text, text, integer, integer)
  from public, anon, authenticated;
revoke all on function public.finish_loop_ai_usage(uuid, text, integer, integer, integer, integer, text, text)
  from public, anon, authenticated;

grant execute on function public.consume_loop_ai_quota(text, text, text, text, integer, integer)
  to service_role;
grant execute on function public.finish_loop_ai_usage(uuid, text, integer, integer, integer, integer, text, text)
  to service_role;
