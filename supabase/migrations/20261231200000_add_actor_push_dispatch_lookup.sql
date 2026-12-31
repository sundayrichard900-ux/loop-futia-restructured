create or replace function public.get_actor_notification_ids(
  p_kind text,p_entity_type text,p_entity_id uuid
)
returns setof uuid language sql stable security definer
set search_path = pg_catalog, public, auth
as $$
  select n.id from public.notifications n
  where n.actor_id=(select auth.uid())
    and n.kind=p_kind
    and n.entity_type=p_entity_type
    and n.entity_id=p_entity_id
    and n.created_at > now() - interval '2 minutes'
  order by n.created_at desc;
$$;
revoke all on function public.get_actor_notification_ids(text,text,uuid) from public,anon;
grant execute on function public.get_actor_notification_ids(text,text,uuid) to authenticated;
