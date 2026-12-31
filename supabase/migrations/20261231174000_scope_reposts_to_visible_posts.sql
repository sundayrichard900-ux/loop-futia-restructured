drop policy if exists "Reposts visible to allowed viewers" on public.post_reposts;
create policy "Reposts visible to allowed viewers" on public.post_reposts
for select to authenticated using (
  not private.is_blocked(user_id)
  and not private.is_muted(user_id)
  and exists(select 1 from public.posts p where p.id=post_reposts.post_id)
);
