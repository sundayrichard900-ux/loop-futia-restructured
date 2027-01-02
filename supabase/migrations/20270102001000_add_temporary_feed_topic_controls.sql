create table if not exists public.user_feed_topics (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  term text not null check (char_length(btrim(term)) between 2 and 50),
  direction text not null check (direction in ('more', 'less')),
  expires_at timestamptz not null,
  created_at timestamptz not null default now(),
  constraint user_feed_topics_unique unique (user_id, term, direction)
);
create index if not exists user_feed_topics_active_idx
  on public.user_feed_topics (user_id, expires_at);
alter table public.user_feed_topics enable row level security;
revoke all on table public.user_feed_topics from anon;
grant select, insert, update, delete on table public.user_feed_topics to authenticated;
create policy "Users can read their own feed topics"
  on public.user_feed_topics for select to authenticated
  using ((select auth.uid()) = user_id);
create policy "Users can create their own feed topics"
  on public.user_feed_topics for insert to authenticated
  with check ((select auth.uid()) = user_id);
create policy "Users can update their own feed topics"
  on public.user_feed_topics for update to authenticated
  using ((select auth.uid()) = user_id)
  with check ((select auth.uid()) = user_id);
create policy "Users can delete their own feed topics"
  on public.user_feed_topics for delete to authenticated
  using ((select auth.uid()) = user_id);