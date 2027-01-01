create table if not exists public.post_recommendation_feedback (
  post_id uuid not null references public.posts(id) on delete cascade,
  user_id uuid not null references auth.users(id) on delete cascade,
  feedback text not null check (feedback in ('not_interested', 'show_less', 'show_more')),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  primary key (post_id, user_id)
);

create index if not exists post_recommendation_feedback_user_idx
  on public.post_recommendation_feedback (user_id, feedback);

alter table public.post_recommendation_feedback enable row level security;
revoke all on public.post_recommendation_feedback from public, anon, authenticated;
grant select, insert, update, delete on public.post_recommendation_feedback to authenticated;

drop policy if exists "Users can read their recommendation feedback" on public.post_recommendation_feedback;
create policy "Users can read their recommendation feedback"
  on public.post_recommendation_feedback for select to authenticated
  using ((select auth.uid()) = user_id);

drop policy if exists "Users can create their recommendation feedback" on public.post_recommendation_feedback;
create policy "Users can create their recommendation feedback"
  on public.post_recommendation_feedback for insert to authenticated
  with check ((select auth.uid()) = user_id);

drop policy if exists "Users can update their recommendation feedback" on public.post_recommendation_feedback;
create policy "Users can update their recommendation feedback"
  on public.post_recommendation_feedback for update to authenticated
  using ((select auth.uid()) = user_id)
  with check ((select auth.uid()) = user_id);

drop policy if exists "Users can remove their recommendation feedback" on public.post_recommendation_feedback;
create policy "Users can remove their recommendation feedback"
  on public.post_recommendation_feedback for delete to authenticated
  using ((select auth.uid()) = user_id);
