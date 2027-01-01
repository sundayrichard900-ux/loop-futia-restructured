import { supabase } from './supabase';

export type CommunityEventResponse = 'going' | 'interested' | 'not_going';
export type CommunityEvent = {
  id: string;
  communityId: string;
  createdBy: string;
  title: string;
  description: string;
  startsAt: string;
  endsAt: string | null;
  location: string;
  onlineUrl: string;
  capacity: number | null;
  status: 'scheduled' | 'cancelled';
  createdAt: string;
  goingCount: number;
  interestedCount: number;
  viewerResponse: CommunityEventResponse | null;
};

type CommunityEventRow = {
  event_id: string;
  community_id: string;
  created_by: string;
  title: string;
  description: string;
  starts_at: string;
  ends_at: string | null;
  location: string;
  online_url: string;
  capacity: number | null;
  event_status: 'scheduled' | 'cancelled';
  created_at: string;
  going_count: number;
  interested_count: number;
  viewer_response: CommunityEventResponse | null;
};

export async function loadCommunityEvents(communityId: string): Promise<CommunityEvent[]> {
  const { data, error } = await supabase.rpc('get_community_events', { p_community_id: communityId });
  if (error) throw error;
  return ((data ?? []) as CommunityEventRow[]).map(row => ({
    id: row.event_id,
    communityId: row.community_id,
    createdBy: row.created_by,
    title: row.title,
    description: row.description,
    startsAt: row.starts_at,
    endsAt: row.ends_at,
    location: row.location,
    onlineUrl: row.online_url,
    capacity: row.capacity,
    status: row.event_status,
    createdAt: row.created_at,
    goingCount: Number(row.going_count),
    interestedCount: Number(row.interested_count),
    viewerResponse: row.viewer_response,
  }));
}

export type CommunityEventInput = {
  title: string;
  description: string;
  startsAt: string;
  endsAt: string | null;
  location: string;
  onlineUrl: string;
  capacity: number | null;
};

export async function createCommunityEvent(communityId: string, input: CommunityEventInput) {
  const { data, error } = await supabase.rpc('create_community_event', {
    p_community_id: communityId,
    p_title: input.title.trim(),
    p_description: input.description.trim(),
    p_starts_at: input.startsAt,
    p_ends_at: input.endsAt,
    p_location: input.location.trim(),
    p_online_url: input.onlineUrl.trim(),
    p_capacity: input.capacity,
  });
  if (error) throw error;
  return data as string;
}

export async function updateCommunityEvent(eventId: string, input: CommunityEventInput) {
  const { error } = await supabase.rpc('update_community_event', {
    p_event_id: eventId,
    p_title: input.title.trim(),
    p_description: input.description.trim(),
    p_starts_at: input.startsAt,
    p_ends_at: input.endsAt,
    p_location: input.location.trim(),
    p_online_url: input.onlineUrl.trim(),
    p_capacity: input.capacity,
  });
  if (error) throw error;
}

export async function cancelCommunityEvent(eventId: string) {
  const { error } = await supabase.rpc('cancel_community_event', { p_event_id: eventId });
  if (error) throw error;
}

export async function setCommunityEventRsvp(eventId: string, response: CommunityEventResponse) {
  const { data, error } = await supabase.rpc('set_community_event_rsvp', {
    p_event_id: eventId,
    p_response: response,
  });
  if (error) throw error;
  return data as CommunityEventResponse;
}
