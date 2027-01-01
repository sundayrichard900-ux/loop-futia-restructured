import { supabase } from './supabase';
import { uploadStoryImage } from './media';
export type StoryItem = { id: string; mediaUrl: string; path: string; caption: string; createdAt: string; viewed: boolean };
export type StoryGroup = { userId: string; name: string; username: string; avatarUrl: string | null; own: boolean; items: StoryItem[]; hasUnseen: boolean };
export async function loadStories(userId: string): Promise<StoryGroup[]> {
  const { data, error } = await supabase.from('stories')
    .select('id,user_id,media,caption,created_at')
    .gt('expires_at', new Date().toISOString())
    .order('created_at', { ascending: false }).limit(300);
  if (error) throw error;
  const rows = data ?? [];
  if (!rows.length) return [];
  const ids = [...new Set(rows.map(row => row.user_id))];
  const [profiles, views] = await Promise.all([
    supabase.from('profiles').select('id,display_name,username,avatar_url').in('id', ids),
    supabase.from('story_views').select('story_id').eq('viewer_id', userId).in('story_id', rows.map(row => row.id)),
  ]);
  if (profiles.error) throw profiles.error;
  if (views.error) throw views.error;
  const profileMap = new Map((profiles.data ?? []).map(profile => [profile.id, profile]));
  const viewed = new Set((views.data ?? []).map(view => view.story_id));
  const storyPaths = rows.map(row => {
    const media = Array.isArray(row.media) ? row.media[0] : row.media;
    return { storyId: row.id, path: media?.path ?? '' };
  }).filter(item => item.path);
  const signedUrls = new Map<string,string>();
  if (storyPaths.length) {
    const { data: signedResults, error: signedError } = await supabase.storage
      .from('loop-stories')
      .createSignedUrls(storyPaths.map(item => item.path), 300);
    if (signedError) throw signedError;
    for (let index = 0; index < storyPaths.length; index += 1) {
      const signed = signedResults?.[index];
      if (signed?.signedUrl) signedUrls.set(storyPaths[index].storyId, signed.signedUrl);
    }
  }
  const groups = new Map<string, StoryGroup>();
  for (const row of rows) {
    const profile = profileMap.get(row.user_id);
    if (!profile) continue;
    const media = Array.isArray(row.media) ? row.media[0] : row.media;
    const group: StoryGroup = groups.get(row.user_id) ?? {
      userId: row.user_id, name: profile.display_name ?? 'LOOP member',
      username: profile.username ?? '', avatarUrl: profile.avatar_url,
      own: row.user_id === userId, items: [], hasUnseen: false,
    };
    const isViewed = viewed.has(row.id);
    group.items.push({
      id: row.id, mediaUrl: signedUrls.get(row.id) ?? '', path: media?.path ?? '',
      caption: row.caption ?? '', createdAt: row.created_at, viewed: isViewed,
    });
    if (!isViewed && row.user_id !== userId) group.hasUnseen = true;
    groups.set(row.user_id, group);
  }
  const result = [...groups.values()];
  for (const group of result) {
    group.items.sort((a, b) => new Date(a.createdAt).getTime() - new Date(b.createdAt).getTime());
  }
  return result.sort((a,b) => Number(b.own)-Number(a.own) || Number(b.hasUnseen)-Number(a.hasUnseen));
}
export async function createStory(uri: string, caption = '', communityId: string | null = null) {
  const uploaded = await uploadStoryImage(uri);
  const user = (await supabase.auth.getUser()).data.user;
  if (!user) throw new Error('Sign in to post a status.');
  const { error } = await supabase.from('stories').insert({
    user_id: user.id, caption: caption.slice(0,240),
    media: [{ path: uploaded.path, mimeType: uploaded.mimeType }],
    community_id: communityId,
  });
  if (error) throw error;
}
export async function markStoryViewed(storyId: string, userId: string) {
  const { error } = await supabase.from('story_views').insert({ story_id: storyId, viewer_id: userId });
  if (error && error.code !== '23505') throw error;
}
