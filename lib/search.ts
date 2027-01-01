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
  topics: Array<{ tag: string; count: number }>;
};

function cleanSearchTerm(value: string) {
  return value.trim().replace(/[^\p{L}\p{N}\s]/gu, ' ').replace(/\s+/g, ' ').slice(0, 50);
}

export async function searchLoop(query: string, viewerId: string): Promise<LoopSearchResults> {
  const term = cleanSearchTerm(query);
  if (term.length < 2) return { people: [], posts: [], communities: [], topics: [] };
  const pattern = '%' + term + '%';

  const [peopleResult, posts, communityResult] = await Promise.all([
    supabase.from('profiles')
      .select('id,username,display_name,avatar_url')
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
  const topicCounts = new Map<string, number>();
  for (const post of posts) {
    const tags = post.content.match(/#[\\p{L}\\p{N}_]{2,30}/gu) ?? [];
    for (const tag of tags) {
      const normalized = tag.toLowerCase();
      topicCounts.set(normalized, (topicCounts.get(normalized) ?? 0) + 1);
    }
  }

  return {
    people: (peopleResult.data ?? []) as Profile[],
    posts,
    communities: (communityResult.data ?? []) as SearchCommunity[],
    topics: [...topicCounts.entries()]
      .map(([tag, count]) => ({ tag, count }))
      .sort((a, b) => b.count - a.count || a.tag.localeCompare(b.tag))
      .slice(0, 8),
  };
}
