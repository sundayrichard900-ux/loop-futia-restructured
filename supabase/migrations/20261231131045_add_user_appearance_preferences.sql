create table public.user_appearance_preferences (
  user_id uuid primary key references auth.users(id) on delete cascade,
  appearance_mode text not null default 'system'
    check (appearance_mode in ('light', 'dark', 'system')),
  updated_at timestamptz not null default now()
);

alter table public.user_appearance_preferences enable row level security;

revoke all on public.user_appearance_preferences from public, anon;
grant select, insert, update on public.user_appearance_preferences to authenticated;

create policy "Users can read their own appearance preference"
  on public.user_appearance_preferences
  for select to authenticated
  using ((select auth.uid()) = user_id);

create policy "Users can create their own appearance preference"
  on public.user_appearance_preferences
  for insert to authenticated
  with check ((select auth.uid()) = user_id);

create policy "Users can update their own appearance preference"
  on public.user_appearance_preferences
  for update to authenticated
  using ((select auth.uid()) = user_id)
  with check ((select auth.uid()) = user_id);
