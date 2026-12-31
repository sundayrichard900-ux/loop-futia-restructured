alter table public.conversation_members
  add column if not exists pinned_at timestamptz;

create index if not exists conversation_members_pinned_idx
  on public.conversation_members(user_id,pinned_at desc)
  where pinned_at is not null;
