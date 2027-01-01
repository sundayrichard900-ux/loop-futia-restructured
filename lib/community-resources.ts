import { supabase } from './supabase';

export type CommunityResource = {
  id: string;
  title: string;
  description: string;
  url: string;
  category: string;
  status: 'pending' | 'approved' | 'rejected' | 'removed';
  createdAt: string;
  reviewedAt: string | null;
};

type CommunityResourceRow = {
  resource_id: string;
  title: string;
  description: string;
  url: string;
  category: string;
  resource_status: CommunityResource['status'];
  created_at: string;
  reviewed_at: string | null;
};

export async function loadCommunityResources(communityId: string): Promise<CommunityResource[]> {
  const { data, error } = await supabase.rpc('get_community_resources', { p_community_id: communityId });
  if (error) throw error;
  return ((data ?? []) as CommunityResourceRow[]).map(row => ({
    id: row.resource_id,
    title: row.title,
    description: row.description,
    url: row.url,
    category: row.category,
    status: row.resource_status,
    createdAt: row.created_at,
    reviewedAt: row.reviewed_at,
  }));
}

export async function submitCommunityResource(
  communityId: string,
  input: { title: string; description: string; url: string; category: string }
) {
  const { data, error } = await supabase.rpc('submit_community_resource', {
    p_community_id: communityId,
    p_title: input.title.trim(),
    p_description: input.description.trim(),
    p_url: input.url.trim(),
    p_category: input.category.trim(),
  });
  if (error) throw error;
  return data as string;
}

export async function reviewCommunityResource(resourceId: string, decision: 'approved' | 'rejected' | 'removed') {
  const { error } = await supabase.rpc('review_community_resource', {
    p_resource_id: resourceId,
    p_decision: decision,
  });
  if (error) throw error;
}

export async function deleteCommunityResource(resourceId: string) {
  const { error } = await supabase.rpc('delete_community_resource', { p_resource_id: resourceId });
  if (error) throw error;
}
