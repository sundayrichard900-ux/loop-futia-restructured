drop policy if exists "Members can read messages" on public.messages;
create policy "Members can read allowed messages" on public.messages
for select to authenticated using (
  private.is_conversation_member(conversation_id)
  and not private.is_blocked(sender_id)
);
drop policy if exists "Users read own notifications" on public.notifications;
create policy "Users read allowed notifications" on public.notifications
for select to authenticated using (
  recipient_id=(select auth.uid())
  and (actor_id is null or not private.is_blocked(actor_id))
);
