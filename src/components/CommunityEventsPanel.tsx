import React, { useCallback, useEffect, useState } from 'react';
import { ActivityIndicator, Alert, Linking, Pressable, ScrollView, View } from 'react-native';
import { ThemedText as Text, ThemedTextInput as TextInput } from './ThemedText';
import { CalendarDays, MapPin, Video, Users, Plus, X, Pencil, Ban } from 'lucide-react-native';
import {
  cancelCommunityEvent,
  createCommunityEvent,
  loadCommunityEvents,
  setCommunityEventRsvp,
  updateCommunityEvent,
  type CommunityEvent,
  type CommunityEventInput,
  type CommunityEventResponse,
} from '../../lib/community-events';

type Colors = {
  background: string; surface: string; text: string; muted: string;
  border: string; primaryAction: string;
};

type Props = {
  communityId: string;
  canParticipate: boolean;
  canManage: boolean;
  colors: Colors;
  onClose: () => void;
};

const parseLocalDateTime = (value: string) => {
  const parsed = new Date(value.trim().replace(' ', 'T'));
  if (Number.isNaN(parsed.getTime())) throw new Error('Enter a valid date and time.');
  return parsed.toISOString();
};

export function CommunityEventsPanel({ communityId, canParticipate, canManage, colors, onClose }: Props) {
  const [events, setEvents] = useState<CommunityEvent[]>([]);
  const [loading, setLoading] = useState(false);
  const [formOpen, setFormOpen] = useState(false);
  const [editingEvent, setEditingEvent] = useState<CommunityEvent | null>(null);
  const [saving, setSaving] = useState(false);
  const [busyIds, setBusyIds] = useState<Record<string, boolean>>({});
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');
  const [title, setTitle] = useState('');
  const [description, setDescription] = useState('');
  const [startsAt, setStartsAt] = useState('');
  const [endsAt, setEndsAt] = useState('');
  const [location, setLocation] = useState('');
  const [onlineUrl, setOnlineUrl] = useState('');
  const [capacity, setCapacity] = useState('');

  const refresh = useCallback(async () => {
    setLoading(true);
    setError('');
    try { setEvents(await loadCommunityEvents(communityId)); }
    catch (cause) { setError(cause instanceof Error ? cause.message : 'Community events could not be loaded.'); }
    finally { setLoading(false); }
  }, [communityId]);

  useEffect(() => {
    const frame = requestAnimationFrame(() => { void refresh(); });
    return () => cancelAnimationFrame(frame);
  }, [refresh]);

  const resetForm = () => {
    setEditingEvent(null);
    setTitle('');
    setDescription('');
    setStartsAt('');
    setEndsAt('');
    setLocation('');
    setOnlineUrl('');
    setCapacity('');
    setFormOpen(false);
  };

  const beginEdit = (event: CommunityEvent) => {
    setEditingEvent(event);
    setTitle(event.title);
    setDescription(event.description);
    const localStart = new Date(event.startsAt);
    const localEnd = event.endsAt ? new Date(event.endsAt) : null;
    const localValue = (date: Date) => {
      const pad = (value: number) => String(value).padStart(2, '0');
      return date.getFullYear() + '-' + pad(date.getMonth()+1) + '-' + pad(date.getDate()) + ' ' + pad(date.getHours()) + ':' + pad(date.getMinutes());
    };
    setStartsAt(localValue(localStart));
    setEndsAt(localEnd ? localValue(localEnd) : '');
    setLocation(event.location);
    setOnlineUrl(event.onlineUrl);
    setCapacity(event.capacity === null ? '' : String(event.capacity));
    setFormOpen(true);
    setError('');
    setNotice('');
  };

  const saveEvent = async () => {
    if (saving) return;
    setSaving(true);
    setError('');
    setNotice('');
    try {
      const input: CommunityEventInput = {
        title,
        description,
        startsAt: parseLocalDateTime(startsAt),
        endsAt: endsAt.trim() ? parseLocalDateTime(endsAt) : null,
        location,
        onlineUrl,
        capacity: capacity.trim() ? Number(capacity) : null,
      };
      if (input.capacity !== null && (!Number.isInteger(input.capacity) || input.capacity < 1 || input.capacity > 10000)) {
        throw new Error('Capacity must be a whole number between 1 and 10,000.');
      }
      if (editingEvent) await updateCommunityEvent(editingEvent.id, input);
      else await createCommunityEvent(communityId, input);
      resetForm();
      setNotice(editingEvent ? 'Event updated.' : 'Event created.');
      await refresh();
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : 'Event could not be saved.');
    } finally {
      setSaving(false);
    }
  };

  const respond = async (event: CommunityEvent, response: CommunityEventResponse) => {
    if (!canParticipate || busyIds[event.id]) return;
    setBusyIds(current => ({ ...current, [event.id]: true }));
    setError('');
    setNotice('');
    try {
      await setCommunityEventRsvp(event.id, response);
      await refresh();
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : 'Your RSVP could not be saved.');
    } finally {
      setBusyIds(current => ({ ...current, [event.id]: false }));
    }
  };

  const cancel = (event: CommunityEvent) => {
    Alert.alert('Cancel this event?', 'Members will see that this event has been cancelled and can no longer RSVP.', [
      { text: 'Keep event', style: 'cancel' },
      { text: 'Cancel event', style: 'destructive', onPress: () => { void (async () => {
        setBusyIds(current => ({ ...current, [event.id]: true }));
        setError('');
        try {
          await cancelCommunityEvent(event.id);
          setNotice('Event cancelled.');
          await refresh();
        } catch (cause) {
          setError(cause instanceof Error ? cause.message : 'Event could not be cancelled.');
        } finally {
          setBusyIds(current => ({ ...current, [event.id]: false }));
        }
      })(); } },
    ]);
  };

  const field = { color: colors.text, backgroundColor: colors.surface, borderColor: colors.border, borderWidth: 1, borderRadius: 9, padding: 11, marginTop: 9 } as const;

  return (
    <View style={{ flex: 1, gap: 12 }}>
      <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' }}>
        <View>
          <Text style={{ color: colors.text, fontSize: 16, fontWeight: '800' }}>Community events</Text>
          <Text style={{ color: colors.muted, fontSize: 11, marginTop: 3 }}>Meetups, sessions and activities</Text>
        </View>
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
          {canManage ? (
            <Pressable onPress={() => { resetForm(); setFormOpen(true); }} style={{ flexDirection: 'row', alignItems: 'center', gap: 5, paddingVertical: 7, paddingHorizontal: 10, borderRadius: 8, backgroundColor: colors.primaryAction }}>
              <Plus size={14} color="#FFFFFF" />
              <Text style={{ color: '#FFFFFF', fontSize: 11, fontWeight: '800' }}>Create</Text>
            </Pressable>
          ) : null}
          <Pressable accessibilityRole="button" accessibilityLabel="Close community events" onPress={onClose} hitSlop={6} style={{ minWidth: 44, minHeight: 44, alignItems: 'center', justifyContent: 'center' }}><X size={19} color={colors.text} /></Pressable>
        </View>
      </View>

      {formOpen && canManage ? (
        <View style={{ padding: 13, borderRadius: 12, backgroundColor: colors.surface, borderWidth: 1, borderColor: colors.border }}>
          <Text style={{ color: colors.text, fontSize: 14, fontWeight: '800' }}>{editingEvent ? 'Edit event' : 'Create event'}</Text>
          <TextInput value={title} onChangeText={setTitle} maxLength={100} placeholder="Event title" placeholderTextColor={colors.muted} style={field} />
          <TextInput value={description} onChangeText={setDescription} multiline maxLength={2000} placeholder="Description" placeholderTextColor={colors.muted} style={[field,{ minHeight: 70, textAlignVertical: 'top' }]} />
          <TextInput value={startsAt} onChangeText={setStartsAt} placeholder="Start: YYYY-MM-DD HH:mm (local time)" placeholderTextColor={colors.muted} style={field} />
          <TextInput value={endsAt} onChangeText={setEndsAt} placeholder="End (optional): YYYY-MM-DD HH:mm" placeholderTextColor={colors.muted} style={field} />
          <TextInput value={location} onChangeText={setLocation} maxLength={200} placeholder="Location (optional)" placeholderTextColor={colors.muted} style={field} />
          <TextInput value={onlineUrl} onChangeText={setOnlineUrl} maxLength={500} autoCapitalize="none" placeholder="Online meeting URL (https://…)" placeholderTextColor={colors.muted} style={field} />
          <TextInput value={capacity} onChangeText={setCapacity} keyboardType="number-pad" placeholder="Capacity (optional)" placeholderTextColor={colors.muted} style={field} />
          <View style={{ flexDirection: 'row', justifyContent: 'flex-end', gap: 14, marginTop: 12 }}>
            <Pressable onPress={resetForm} disabled={saving}><Text style={{ color: colors.muted, fontSize: 11, fontWeight: '700' }}>Cancel</Text></Pressable>
            <Pressable onPress={() => void saveEvent()} disabled={saving || title.trim().length < 3 || !startsAt.trim()}>
              {saving ? <ActivityIndicator size="small" color={colors.primaryAction} /> : <Text style={{ color: colors.primaryAction, fontSize: 11, fontWeight: '800' }}>{editingEvent ? 'Save event' : 'Publish event'}</Text>}
            </Pressable>
          </View>
        </View>
      ) : null}

      {error ? <Text accessibilityRole="alert" style={{ color: '#D94848', fontSize: 12 }}>{error}</Text> : null}
      {notice ? <Text accessibilityRole="status" style={{ color: colors.primaryAction, fontSize: 12 }}>{notice}</Text> : null}
      {loading ? <ActivityIndicator color={colors.primaryAction} style={{ marginTop: 18 }} /> : null}

      <ScrollView contentContainerStyle={{ paddingBottom: 28 }}>
        {events.map(event => {
          const full = event.capacity !== null && event.goingCount >= event.capacity && event.viewerResponse !== 'going';
          return (
            <View key={event.id} style={{ padding: 13, borderRadius: 12, borderWidth: 1, borderColor: colors.border, backgroundColor: colors.surface, marginTop: 10, gap: 8 }}>
              <View style={{ flexDirection: 'row', alignItems: 'flex-start', justifyContent: 'space-between', gap: 8 }}>
                <View style={{ flex: 1 }}>
                  <Text style={{ color: colors.text, fontSize: 14, fontWeight: '800' }}>{event.title}</Text>
                  <Text style={{ color: event.status === 'cancelled' ? '#D94848' : colors.primaryAction, fontSize: 10, fontWeight: '800', marginTop: 4 }}>{event.status === 'cancelled' ? 'CANCELLED' : 'SCHEDULED'}</Text>
                </View>
                {canManage && event.status === 'scheduled' ? (
                  <View style={{ flexDirection: 'row', gap: 10 }}>
                    <Pressable onPress={() => beginEdit(event)} accessibilityLabel="Edit event"><Pencil size={15} color={colors.muted} /></Pressable>
                    <Pressable onPress={() => cancel(event)} accessibilityLabel="Cancel event"><Ban size={15} color="#D94848" /></Pressable>
                  </View>
                ) : null}
              </View>
              {event.description ? <Text style={{ color: colors.text, fontSize: 12, lineHeight: 18 }}>{event.description}</Text> : null}
              <View style={{ flexDirection: 'row', alignItems: 'center', gap: 7 }}>
                <CalendarDays size={14} color={colors.muted} />
                <Text style={{ color: colors.muted, fontSize: 11 }}>{new Date(event.startsAt).toLocaleString()}{event.endsAt ? ' – ' + new Date(event.endsAt).toLocaleTimeString() : ''}</Text>
              </View>
              {event.location ? <View style={{ flexDirection: 'row', alignItems: 'center', gap: 7 }}><MapPin size={14} color={colors.muted} /><Text style={{ color: colors.muted, fontSize: 11 }}>{event.location}</Text></View> : null}
              {event.onlineUrl ? <Pressable onPress={() => { void Linking.openURL(event.onlineUrl).catch(() => Alert.alert('Link unavailable','This event link could not be opened.')); }} accessibilityRole="link" style={{ flexDirection: 'row', alignItems: 'center', gap: 7 }}><Video size={14} color={colors.muted} /><Text style={{ color: colors.primaryAction, fontSize: 11, flex: 1 }}>{event.onlineUrl}</Text></Pressable> : null}
              <View style={{ flexDirection: 'row', alignItems: 'center', gap: 7 }}>
                <Users size={14} color={colors.muted} />
                <Text style={{ color: colors.muted, fontSize: 11 }}>{event.goingCount} going · {event.interestedCount} interested{event.capacity !== null ? ' · ' + event.capacity + ' capacity' : ''}</Text>
              </View>
              {event.status === 'scheduled' && canParticipate ? (
                <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 7, marginTop: 4 }}>
                  {(['going','interested','not_going'] as CommunityEventResponse[]).map(response => (
                    <Pressable key={response} onPress={() => void respond(event,response)}
                      disabled={!!busyIds[event.id] || (response === 'going' && full)}
                      style={{ paddingHorizontal: 10, paddingVertical: 8, borderRadius: 8, borderWidth: 1, borderColor: event.viewerResponse === response ? colors.primaryAction : colors.border, backgroundColor: event.viewerResponse === response ? colors.background : 'transparent', opacity: busyIds[event.id] || (response === 'going' && full) ? 0.5 : 1 }}>
                      <Text style={{ color: event.viewerResponse === response ? colors.primaryAction : colors.text, fontSize: 10, fontWeight: '700', textTransform: 'capitalize' }}>{response === 'not_going' ? 'Not going' : response}</Text>
                    </Pressable>
                  ))}
                  {busyIds[event.id] ? <ActivityIndicator size="small" color={colors.primaryAction} /> : null}
                </View>
              ) : event.status === 'scheduled' && !canParticipate ? (
                <Text style={{ color: colors.muted, fontSize: 11, marginTop: 4 }}>Join this community to RSVP.</Text>
              ) : null}
            </View>
          );
        })}
        {!loading && events.length === 0 ? (
          <View style={{ alignItems: 'center', paddingVertical: 36 }}>
            <CalendarDays size={27} color={colors.muted} />
            <Text style={{ color: colors.text, fontSize: 13, fontWeight: '700', marginTop: 10 }}>No events scheduled</Text>
            <Text style={{ color: colors.muted, fontSize: 11, marginTop: 5 }}>Upcoming community events will appear here.</Text>
          </View>
        ) : null}
      </ScrollView>
    </View>
  );
}
