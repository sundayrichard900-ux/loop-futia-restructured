import { supabase } from './supabase';
export type LoopNotification = {
  id: string; kind: string; actorId: string | null; actorName: string; actorAvatar: string | null;
  entityType: string | null; entityId: string | null; payload: Record<string, unknown>;
  readAt: string | null; createdAt: string;
};
export async function loadNotifications(limit = 50): Promise<LoopNotification[]> {
  const user = (await supabase.auth.getUser()).data.user;
  if (!user) return [];
  const { data, error } = await supabase.from('notifications')
    .select('id,kind,actor_id,entity_type,entity_id,payload,read_at,created_at,actor:profiles!notifications_actor_id_fkey(display_name,avatar_url)')
    .eq('recipient_id', user.id).order('created_at', { ascending: false }).limit(limit);
  if (error) throw error;
  return (data ?? []).map(row => {
    const actor = Array.isArray(row.actor) ? row.actor[0] : row.actor;
    return {
      id: row.id, kind: row.kind, actorId: row.actor_id,
      actorName: actor?.display_name ?? 'LOOP', actorAvatar: actor?.avatar_url ?? null,
      entityType: row.entity_type, entityId: row.entity_id,
      payload: (row.payload ?? {}) as Record<string, unknown>, readAt: row.read_at, createdAt: row.created_at,
    };
  });
}
export async function markNotificationRead(notificationId: string) {
  const { error } = await supabase.from('notifications').update({ read_at: new Date().toISOString() }).eq('id', notificationId);
  if (error) throw error;
}
export async function markAllNotificationsRead() {
  const user = (await supabase.auth.getUser()).data.user;
  if (!user) return;
  const { error } = await supabase.from('notifications').update({ read_at: new Date().toISOString() }).eq('recipient_id', user.id).is('read_at', null);
  if (error) throw error;
}
export function subscribeToNotifications(userId: string, onChange: () => void) {
  const channel = supabase.channel('loop-notifications-' + userId)
    .on('postgres_changes', { event: '*', schema: 'public', table: 'notifications', filter: 'recipient_id=eq.' + userId }, onChange)
    .subscribe();
  return () => { void supabase.removeChannel(channel); };
}

export async function dispatchPushForEvent(kind: string, entityType: string, entityId: string) {
  try {
    const { data, error } = await supabase.rpc('get_actor_notification_ids', {
      p_kind: kind, p_entity_type: entityType, p_entity_id: entityId,
    });
    if (error) throw error;
    await Promise.all((data ?? []).map(async (notificationId: string) => {
      const result = await supabase.functions.invoke('send-push', { body: { notification_id: notificationId } });
      if (result.error) console.warn('Push dispatch unavailable:', result.error.message);
    }));
  } catch (error) {
    // In-app notifications remain available if remote push has not been deployed/configured.
    console.warn('Remote push dispatch skipped:', error);
  }
}
