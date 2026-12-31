-- Restrict client updates to fields used by the application.
revoke update on public.conversation_members from authenticated;
grant update(last_read_at,pinned_at) on public.conversation_members to authenticated;

revoke update on public.notifications from authenticated;
grant update(read_at) on public.notifications to authenticated;

drop policy if exists "Community owners can update memberships" on public.community_members;
revoke update on public.community_members from authenticated;
