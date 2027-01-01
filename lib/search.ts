import { supabase } from './supabase';
import { searchPosts, type Profile, type SocialPost } from './social';

export type SearchCommunity = {
  id: string;
  name: string;
  slug: string;
  description: string;
  category: string;
  privacy: 'open' | 'private';
};

export type LoopSearchResults = {
  people: Profile[];
  posts: SocialPost[];
  communities: SearchCommunity[];
};

function cleanSearchTerm(value: string) {
  return value.trim().replace(/[^\p{L}\p{N}\s]/gu, ' ').replace(/\s+/g, ' ').slice(0, 50);
}

export async function searchLoop(query: string, viewerId: string): Promise<LoopSearchResults> {
  const term = cleanSearchTerm(query);
  if (term.length < 2) return { people: [], posts: [], communities: [] };
  const pattern = '%' + term + '%';

  const [peopleResult, posts, communityResult] = await Promise.all([
    supabase.from('profiles')
      .select('id,username,display_name,avatar_url,bio,role_label')
      .or('username.ilike.' + pattern + ',display_name.ilike.' + pattern)
      .order('display_name').limit(12),
    searchPosts(term, viewerId, 12),
    supabase.from('communities')
      .select('id,name,slug,description,category,privacy')
      .or('name.ilike.' + pattern + ',description.ilike.' + pattern + ',category.ilike.' + pattern)
      .order('created_at', { ascending: false }).limit(12),
  ]);

  if (peopleResult.error) throw peopleResult.error;
  if (communityResult.error) throw communityResult.error;
  return {
    people: (peopleResult.data ?? []) as Profile[],
    posts,
    communities: (communityResult.data ?? []) as SearchCommunity[],
  };
}
