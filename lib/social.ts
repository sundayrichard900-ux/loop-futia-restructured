import { dispatchPushForEvent } from './notifications';
import { supabase } from './supabase';

const RELATED_PAGE_SIZE = 500;

export const FEED_PAGE_SIZE = 20;

export type Profile = {
  id: string;
  username: string;
  display_name: string;
  avatar_url: string | null;
  bio?: string;
  role_label?: string;
};

type PostRow = {
  id: string | number;
  user_id: string;
  content: string;
  tag: string | null;
  created_at: string;
  media?: Array<{ path?: string; url?: string; mimeType?: string; kind?: string; aspectRatio?: number }>;
  audience?: string;
  community_id?: string | null;
};

type LikeRow = {
  post_id: string | number;
  user_id: string;
};

type CommentRow = {
  id: string | number;
  post_id: string | number;
  user_id: string;
  parent_comment_id: string | number | null;
  content: string;
  created_at: string;
};

export type SocialPost = {
  id: string | number;
  userId: string;
  author: string;
  handle: string;
  createdAt: string;
  time: string;
  content: string;
  tag: string;
  likes: number;
  liked: boolean;
  commentCount: number;
  profile: Profile | null;
  media: Array<{ path?: string; url?: string; mimeType?: string; kind?: string; aspectRatio?: number }>;
  communityId?: string | null;
  feedId?: string; isRepost?: boolean; repostQuote?: string; repostedAt?: string; isPinned?: boolean;
};

export type SocialComment = {
  id: string | number;
  author: string;
  authorId: string;
  content: string;
  time: string;
  replies: SocialComment[];
  likes: number;
  liked: boolean;
};

export type FeedCursor = {
  createdAt: string;
  id: string | number;
};

export type FeedPage = {
  posts: SocialPost[];
  nextCursor: FeedCursor | null;
  hasMore: boolean;
};

export type ProfileStats = {
  posts: number;
  followers: number;
  following: number;
  isFollowing: boolean;
};

function relativeTime(value: string) {
  const elapsed = Math.max(0, Date.now() - new Date(value).getTime());
  const minutes = Math.floor(elapsed / 60_000);
  if (minutes < 1) return 'now';
  if (minutes < 60) return `${minutes}m`;
  const hours = Math.floor(minutes / 60);
  if (hours < 24) return `${hours}h`;
  const days = Math.floor(hours / 24);
  return `${days}d`;
}

async function loadProfiles(userIds: string[]) {
  const ids = [...new Set(userIds)];
  if (ids.length === 0) return new Map<string, Profile>();

  const { data, error } = await supabase
    .from('profiles')
    .select('id, username, display_name, avatar_url, bio, role_label')
    .in('id', ids);

  if (error) throw error;
  return new Map((data ?? []).map(profile => [profile.id, profile as Profile]));
}

async function loadPostLikes(postIds: Array<string | number>) {
  const likes: LikeRow[] = [];
  for (let offset = 0; ; offset += RELATED_PAGE_SIZE) {
    const { data, error } = await supabase
      .from('post_likes')
      .select('post_id, user_id')
      .in('post_id', postIds)
      .order('post_id')
      .order('user_id')
      .range(offset, offset + RELATED_PAGE_SIZE - 1);

    if (error) throw error;
    const page = (data ?? []) as LikeRow[];
    likes.push(...page);
    if (page.length < RELATED_PAGE_SIZE) break;
  }
  return likes;
}

async function loadPostCommentCounts(postIds: Array<string | number>) {
  const counts: Array<{ post_id: string | number; id: string | number }> = [];
  for (let offset = 0; ; offset += RELATED_PAGE_SIZE) {
    const { data, error } = await supabase
      .from('comments')
      .select('post_id, id')
      .in('post_id', postIds)
      .order('post_id')
      .order('id')
      .range(offset, offset + RELATED_PAGE_SIZE - 1);

    if (error) throw error;
    const page = (data ?? []) as Array<{ post_id: string | number; id: string | number }>;
    counts.push(...page);
    if (page.length < RELATED_PAGE_SIZE) break;
  }
  return counts;
}

async function enrichPosts(rows: PostRow[], viewerId: string): Promise<SocialPost[]> {
  if (rows.length === 0) return [];
  const ids = rows.map(post => post.id);
  const [profiles, likes, comments] = await Promise.all([
    loadProfiles(rows.map(post => post.user_id)),
    loadPostLikes(ids),
    loadPostCommentCounts(ids),
  ]);

  const likeCounts = new Map<string | number, number>();
  const likedByViewer = new Set<string | number>();
  for (const like of likes) {
    likeCounts.set(like.post_id, (likeCounts.get(like.post_id) ?? 0) + 1);
    if (like.user_id === viewerId) likedByViewer.add(like.post_id);
  }

  const commentCounts = new Map<string | number, number>();
  for (const comment of comments) {
    commentCounts.set(comment.post_id, (commentCounts.get(comment.post_id) ?? 0) + 1);
  }

  return rows.map(post => {
    const profile = profiles.get(post.user_id) ?? null;
    return {
      id: post.id,
      userId: post.user_id,
      author: profile?.display_name ?? 'LOOP member',
      handle: profile?.username ? `@${profile.username}` : '@member',
      createdAt: post.created_at,
      time: relativeTime(post.created_at),
      content: post.content,
      tag: post.tag?.toUpperCase() || 'POST',
      likes: likeCounts.get(post.id) ?? 0,
      liked: likedByViewer.has(post.id),
      commentCount: commentCounts.get(post.id) ?? 0,
      profile,
      communityId: post.community_id ?? null,
      media: (Array.isArray(post.media) ? post.media : []).map(item => {
        const kind = item.kind ?? (item.mimeType?.startsWith('image/') ? 'image' : item.mimeType?.startsWith('audio/') ? 'audio' : undefined);
        const url = item.url || (item.path && kind === 'image'
          ? supabase.storage.from('loop-post-media').getPublicUrl(item.path).data.publicUrl
          : '');
        return { ...item, ...(kind ? { kind } : {}), ...(url ? { url } : {}) };
      }),
    };
  });
}

async function loadFollowingIds(userId: string) {
  const ids: string[] = [];
  for (let offset = 0; ; offset += RELATED_PAGE_SIZE) {
    const { data, error } = await supabase
      .from('follows')
      .select('following_id')
      .eq('follower_id', userId)
      .order('following_id')
      .range(offset, offset + RELATED_PAGE_SIZE - 1);

    if (error) throw error;
    const page = (data ?? []) as Array<{ following_id: string }>;
    ids.push(...page.map(row => row.following_id));
    if (page.length < RELATED_PAGE_SIZE) break;
  }
  return ids;
}

async function queryPostPage(
  followedIds: string[] | null,
  cursor: FeedCursor | null,
  pageSize: number,
  category?: string | null
) {
  let query = supabase
    .from('posts')
    .select('id, user_id, content, tag, created_at, media, audience, community_id')
    .order('created_at', { ascending: false })
    .order('id', { ascending: false });

  if (followedIds) query = query.in('user_id', followedIds);
  if (category) query = query.eq('tag', category);
  if (cursor) {
    query = query.or(
      `created_at.lt.${cursor.createdAt},and(created_at.eq.${cursor.createdAt},id.lt.${cursor.id})`
    );
  }

  const { data, error } = await query.limit(pageSize + 1);
  if (error) throw error;
  return (data ?? []) as PostRow[];
}

export async function setRecommendationFeedback(
  postId: string,
  userId: string,
  feedback: 'not_interested' | 'show_less' | 'show_more'
) {
  if (!userId) throw new Error('Sign in to update your recommendations.');
  const { error } = await supabase.from('post_recommendation_feedback').upsert(
    { post_id: postId, user_id: userId, feedback },
    { onConflict: 'post_id,user_id' }
  );
  if (error) throw error;
}

function diversifyRankedPosts(items: Array<{ post: SocialPost; score: number }>) {
  const remaining = [...items];
  const result: SocialPost[] = [];
  const authorCounts = new Map<string, number>();
  const tagCounts = new Map<string, number>();
  while (remaining.length) {
    const recentAuthors = new Set(result.slice(-2).map(post => post.userId));
    let nextIndex = remaining.findIndex(({ post }) =>
      !recentAuthors.has(post.userId) && (authorCounts.get(post.userId) ?? 0) < 3
      && (tagCounts.get(post.tag) ?? 0) < Math.max(2, Math.ceil(items.length * 0.5))
    );
    if (nextIndex < 0) nextIndex = remaining.findIndex(({ post }) => !recentAuthors.has(post.userId));
    if (nextIndex < 0) nextIndex = 0;
    const [next] = remaining.splice(nextIndex, 1);
    result.push(next.post);
    authorCounts.set(next.post.userId, (authorCounts.get(next.post.userId) ?? 0) + 1);
    tagCounts.set(next.post.tag, (tagCounts.get(next.post.tag) ?? 0) + 1);
  }
  return result;
}

export async function loadFeedPage(
  viewerId: string,
  followingOnly: boolean,
  cursor: FeedCursor | null,
  pageSize = FEED_PAGE_SIZE,
  category?: string | null,
  rankByInterests = false,
  rankByTrending = false
): Promise<FeedPage> {
  const followedIds = followingOnly ? await loadFollowingIds(viewerId) : null;
  if (followedIds && followedIds.length === 0) {
    return { posts: [], nextCursor: null, hasMore: false };
  }

  let rows: PostRow[];
  if (!followedIds) {
    rows = await queryPostPage(null, cursor, pageSize, category);
  } else {
    const authorBatches: string[][] = [];
    for (let offset = 0; offset < followedIds.length; offset += 100) {
      authorBatches.push(followedIds.slice(offset, offset + 100));
    }
    rows = [];
    for (let offset = 0; offset < authorBatches.length; offset += 8) {
      const batchRows = await Promise.all(
        authorBatches.slice(offset, offset + 8)
          .map(ids => queryPostPage(ids, cursor, pageSize, category))
      );
      rows.push(...batchRows.flat());
    }
    rows.sort((a, b) => {
      const timeDifference = new Date(b.created_at).getTime() - new Date(a.created_at).getTime();
      if (timeDifference !== 0) return timeDifference;
      return String(b.id).localeCompare(String(a.id));
    });
  }

  const hasMore = rows.length > pageSize;
  const pageRows = rows.slice(0, pageSize);
  const [mutedResult, feedbackResult] = await Promise.all([
    supabase.from('user_mutes').select('muted_id').eq('muter_id', viewerId),
    supabase.from('post_recommendation_feedback').select('post_id,feedback').eq('user_id', viewerId),
  ]);
  if (mutedResult.error) throw mutedResult.error;
  if (feedbackResult.error) throw feedbackResult.error;
  const mutedIds = new Set((mutedResult.data ?? []).map(row => row.muted_id));
  const feedbackByPost = new Map<string, string>(
    (feedbackResult.data ?? []).map(row => [String(row.post_id), row.feedback])
  );
  const visibleRows = pageRows.filter(post =>
    !mutedIds.has(post.user_id) && feedbackByPost.get(String(post.id)) !== 'not_interested'
  );
  let posts = await enrichPosts(visibleRows, viewerId);

  if (rankByTrending) {
    const ranked = posts.map(post => {
      const ageHours = Math.max(0, (Date.now() - new Date(post.createdAt).getTime()) / 3_600_000);
      const engagement = Math.log1p(post.likes + post.commentCount * 2) * 5;
      const freshness = 15 * Math.exp(-ageHours / 72);
      return { post, score: engagement + freshness };
    }).sort((a, b) => b.score - a.score || new Date(b.post.createdAt).getTime() - new Date(a.post.createdAt).getTime());
    posts = diversifyRankedPosts(ranked);
  } else if (rankByInterests) {
    const { data: privacyPreferences, error: privacyError } = await supabase
      .from('user_privacy_preferences')
      .select('personalization_enabled')
      .eq('user_id', viewerId)
      .maybeSingle();
    if (privacyError) throw privacyError;

    const personalized = !!privacyPreferences?.personalization_enabled;
    const feedbackIds = [...feedbackByPost.keys()].filter(id => feedbackByPost.get(id) !== 'not_interested');
    const [interestResult, following, communityResult, likedResult, savedResult] = personalized
      ? await Promise.all([
          supabase.from('user_interests').select('interest').eq('user_id', viewerId),
          loadFollowingIds(viewerId),
          supabase.from('community_members').select('community_id').eq('user_id', viewerId).eq('status', 'active'),
          supabase.from('post_likes').select('post_id').eq('user_id', viewerId).order('created_at', { ascending: false }).limit(100),
          supabase.from('post_bookmarks').select('post_id').eq('user_id', viewerId).order('created_at', { ascending: false }).limit(100),
        ])
      : [
          { data: [], error: null },
          [],
          { data: [], error: null },
          { data: [], error: null },
          { data: [], error: null },
        ];
    if (interestResult.error) throw interestResult.error;
    if (communityResult.error) throw communityResult.error;
    if (likedResult.error) throw likedResult.error;
    if (savedResult.error) throw savedResult.error;

    const historyIds = [...new Set([
      ...feedbackIds,
      ...(likedResult.data ?? []).map(row => row.post_id),
      ...(savedResult.data ?? []).map(row => row.post_id),
    ])].slice(0, 150);
    let historyPosts: Array<{ id: string; content: string; tag: string | null }> = [];
    if (historyIds.length) {
      const { data, error } = await supabase
        .from('posts').select('id,content,tag').in('id', historyIds);
      if (error) throw error;
      historyPosts = (data ?? []) as Array<{ id: string; content: string; tag: string | null }>;
    }
    const termsFor = (post: { content: string; tag: string | null }) => [
      ...(post.tag ? [post.tag.toLowerCase()] : []),
      ...(post.content.match(/#[\p{L}\p{N}_]{2,30}/gu) ?? []).map((tag: string) => tag.toLowerCase()),
    ].filter(term => term.length > 1);
    const positiveTerms = historyPosts
      .filter(post => feedbackByPost.get(String(post.id)) === 'show_more')
      .flatMap(termsFor);
    const negativeTerms = historyPosts
      .filter(post => feedbackByPost.get(String(post.id)) === 'show_less')
      .flatMap(termsFor);
    const historyTerms = historyPosts
      .filter(post => feedbackByPost.get(String(post.id)) !== 'show_less' && feedbackByPost.get(String(post.id)) !== 'show_more')
      .flatMap(termsFor);

    const interests = (interestResult.data ?? []).map(row => row.interest.toLowerCase());
    const followedSet = new Set(following);
    const communitySet = new Set((communityResult.data ?? []).map(row => row.community_id));
    const ranked = posts.map(post => {
      const content = post.content.toLowerCase();
      const tag = post.tag.toLowerCase();
      const matches = (terms: string[]) => terms.some(term => content.includes(term) || tag.includes(term));
      const interestHits = interests.filter(interest => content.includes(interest) || tag.includes(interest)).length;
      const interestScore = personalized ? Math.min(30, interestHits * 10) : 0;
      const relationshipScore = personalized && followedSet.has(post.userId) ? 20 : 0;
      const communityScore = personalized && post.communityId && communitySet.has(post.communityId) ? 10 : 0;
      const engagementScore = Math.min(20, Math.log1p(post.likes + post.commentCount * 2) * 5);
      const ageHours = Math.max(0, (Date.now() - new Date(post.createdAt).getTime()) / 3_600_000);
      const freshnessScore = 15 * Math.exp(-ageHours / 96);
      const historyScore = personalized && matches(historyTerms) ? 10 : 0;
      const discoveryScore = personalized && !followedSet.has(post.userId) ? 5 : 0;
      const feedback = feedbackByPost.get(String(post.id));
      const feedbackAdjustment = (feedback === 'show_more' ? 12 : feedback === 'show_less' ? -25 : 0)
        + (matches(positiveTerms) ? 12 : 0)
        - (matches(negativeTerms) ? 18 : 0);
      return { post, score: interestScore + relationshipScore + communityScore + engagementScore + freshnessScore + historyScore + discoveryScore + feedbackAdjustment };
    }).sort((a, b) => b.score - a.score || new Date(b.post.createdAt).getTime() - new Date(a.post.createdAt).getTime());
    posts = diversifyRankedPosts(ranked);
  }

  const last = pageRows.at(-1);
  return {
    posts,
    hasMore,
    nextCursor: hasMore && last ? { createdAt: last.created_at, id: last.id } : null,
  };
}

export async function searchPosts(query: string, viewerId: string, limit = 12): Promise<SocialPost[]> {
  const term = query.trim().replace(/[^\p{L}\p{N}\s]/gu, ' ').replace(/\s+/g, ' ').slice(0, 50);
  if (term.length < 2) return [];
  const { data, error } = await supabase.from('posts')
    .select('id,user_id,content,tag,created_at,media,audience')
    .ilike('content', '%' + term + '%')
    .order('created_at', { ascending: false })
    .limit(Math.max(1, Math.min(limit, 30)));
  if (error) throw error;
  return enrichPosts((data ?? []) as PostRow[], viewerId);
}

export async function createTextPost(
  content: string,
  tag: string,
  authorProfile: Profile | null,
  options?: {
    media?: Array<{ path?: string; url?: string; mimeType?: string; kind?: string; aspectRatio?: number }>;
    audience?: 'everyone' | 'followers';
    poll?: { question: string; options: string[] } | null;
  }
) {
  const { data: postId, error: createError } = await supabase.rpc('create_post_with_poll', {
    p_content: content,
    p_tag: tag,
    p_media: options?.media ?? [],
    p_audience: options?.audience ?? 'everyone',
    p_poll_question: options?.poll?.question ?? null,
    p_poll_options: options?.poll?.options ?? null,
  });
  if (createError) throw createError;
  const { data, error } = await supabase
    .from('posts')
    .select('id,user_id,content,tag,created_at,media,audience')
    .eq('id', postId)
    .single();
  if (error) throw error;
  const post = data as PostRow;
  return {
    id: post.id,
    userId: post.user_id,
    author: authorProfile?.display_name ?? 'LOOP member',
    handle: authorProfile?.username ? `@${authorProfile.username}` : '@member',
    createdAt: post.created_at,
    time: relativeTime(post.created_at),
    content: post.content,
    tag: post.tag?.toUpperCase() || 'POST',
    likes: 0,
    liked: false,
    commentCount: 0,
    profile: authorProfile,
    media: (Array.isArray(post.media) ? post.media : []).map(item => {
      const kind = item.kind ?? (item.mimeType?.startsWith('image/') ? 'image' : item.mimeType?.startsWith('audio/') ? 'audio' : undefined);
      const url = item.url || (item.path && kind === 'image'
        ? supabase.storage.from('loop-post-media').getPublicUrl(item.path).data.publicUrl
        : '');
      return { ...item, ...(kind ? { kind } : {}), ...(url ? { url } : {}) };
    }),
  } satisfies SocialPost;
}


/** Delete a post owned by the signed-in user and clean up its uploaded media. */
export async function updatePost(postId: string | number, userId: string, content: string, tag: string) {
  if (!userId) throw new Error('Sign in to edit this post.');
  const cleanContent = content.trim();
  if (!cleanContent) throw new Error('A post cannot be empty.');
  const { data, error } = await supabase
    .from('posts')
    .update({ content: cleanContent, tag })
    .eq('id', postId)
    .eq('user_id', userId)
    .select('id,content,tag')
    .maybeSingle();
  if (error) throw error;
  if (!data) throw new Error('Post not found or you do not have permission to edit it.');
  return data;
}

export async function deletePost(postId: string | number, userId: string) {
  if (!userId) throw new Error('Sign in to delete this post.');
  const { data, error } = await supabase
    .from('posts')
    .delete()
    .eq('id', postId)
    .eq('user_id', userId)
    .select('id, media')
    .maybeSingle();
  if (error) throw error;
  if (!data) throw new Error('Post not found or you do not have permission to delete it.');

  const media = Array.isArray(data.media) ? data.media : [];
  const imagePaths = media
    .filter((item: { kind?: string; mimeType?: string }) => item.kind === 'image' || item.mimeType?.startsWith('image/'))
    .map((item: { path?: string }) => item.path)
    .filter((path: unknown): path is string => typeof path === 'string' && path.startsWith(userId + '/'));
  const audioPaths = media
    .filter((item: { kind?: string; mimeType?: string }) => item.kind === 'audio' || item.mimeType?.startsWith('audio/'))
    .map((item: { path?: string }) => item.path)
    .filter((path: unknown): path is string => typeof path === 'string' && path.startsWith(userId + '/'));
  const cleanup = await Promise.all([
    imagePaths.length ? supabase.storage.from('loop-post-media').remove(imagePaths) : Promise.resolve({ error: null }),
    audioPaths.length ? supabase.storage.from('loop-post-audio').remove(audioPaths) : Promise.resolve({ error: null }),
  ]);
  for (const result of cleanup) {
    if (result.error) console.warn('Post deleted, but some media files could not be cleaned up:', result.error.message);
  }
}

export async function setPostLiked(
  postId: string | number,
  userId: string,
  liked: boolean
) {
  const query = supabase
    .from('post_likes')
    .delete()
    .eq('post_id', postId)
    .eq('user_id', userId);

  const result = liked
    ? await supabase.from('post_likes').insert({ post_id: postId, user_id: userId })
    : await query;

  if (result.error) throw result.error;
  if (liked) void dispatchPushForEvent('like','post',String(postId));
}

export async function loadComments(postId: string | number, viewerId: string): Promise<SocialComment[]> {
  const rows: CommentRow[] = [];
  for (let offset = 0; ; offset += RELATED_PAGE_SIZE) {
    const { data, error } = await supabase
      .from('comments')
      .select('id, post_id, user_id, parent_comment_id, content, created_at')
      .eq('post_id', postId)
      .order('created_at')
      .order('id')
      .range(offset, offset + RELATED_PAGE_SIZE - 1);

    if (error) throw error;
    const page = (data ?? []) as CommentRow[];
    rows.push(...page);
    if (page.length < RELATED_PAGE_SIZE) break;
  }

  const [profiles, likesResult] = await Promise.all([
    loadProfiles(rows.map(comment => comment.user_id)),
    rows.length ? supabase.from('comment_likes').select('comment_id,user_id').in('comment_id', rows.map(comment => comment.id)) : Promise.resolve({ data: [], error: null }),
  ]);
  if (likesResult.error) throw likesResult.error;
  const likeCounts = new Map<string | number, number>();
  const likedIds = new Set<string | number>();
  for (const like of likesResult.data ?? []) {
    likeCounts.set(like.comment_id, (likeCounts.get(like.comment_id) ?? 0) + 1);
    if (like.user_id === viewerId) likedIds.add(like.comment_id);
  }
  const nodes = new Map<string | number, SocialComment>();
  for (const row of rows) {
    const author = profiles.get(row.user_id);
    nodes.set(row.id, {
      id: row.id,
      author: author?.display_name ?? 'LOOP member',
      authorId: row.user_id,
      content: row.content,
      time: relativeTime(row.created_at),
      replies: [],
      likes: likeCounts.get(row.id) ?? 0,
      liked: likedIds.has(row.id),
    });
  }

  const roots: SocialComment[] = [];
  for (const row of rows) {
    const node = nodes.get(row.id);
    if (!node) continue;
    const parent = row.parent_comment_id === null ? undefined : nodes.get(row.parent_comment_id);
    if (parent) parent.replies.push(node);
    else roots.push(node);
  }
  return roots;
}

export async function createComment(
  postId: string | number,
  userId: string,
  content: string,
  parentCommentId: string | number | null,
  authorProfile: Profile | null
): Promise<SocialComment> {
  const { data, error } = await supabase
    .from('comments')
    .insert({
      post_id: postId,
      user_id: userId,
      parent_comment_id: parentCommentId,
      content,
    })
    .select('id, post_id, user_id, parent_comment_id, content, created_at')
    .single();

  if (error) throw error;

  const row = data as CommentRow;
  void dispatchPushForEvent(parentCommentId ? 'reply' : 'comment','post',String(postId));
  if (parentCommentId) void dispatchPushForEvent('comment','post',String(postId));
  return {
    id: row.id,
    author: authorProfile?.display_name ?? 'LOOP member',
    authorId: userId,
    content: row.content,
    time: relativeTime(row.created_at),
    replies: [],
    likes: 0,
    liked: false,
  };
}

export async function setCommentLiked(commentId: string | number, userId: string, liked: boolean) {
  const result = liked
    ? await supabase.from('comment_likes').insert({ comment_id: commentId, user_id: userId })
    : await supabase.from('comment_likes').delete().eq('comment_id', commentId).eq('user_id', userId);
  if (result.error) throw result.error;
}

export async function loadProfileStats(
  profileId: string,
  viewerId: string
): Promise<ProfileStats> {
  const [posts, followers, following, relationship] = await Promise.all([
    supabase.from('posts').select('id', { count: 'exact', head: true }).eq('user_id', profileId),
    supabase.from('follows').select('follower_id', { count: 'exact', head: true }).eq('following_id', profileId),
    supabase.from('follows').select('following_id', { count: 'exact', head: true }).eq('follower_id', profileId),
    supabase.from('follows').select('follower_id').eq('follower_id', viewerId).eq('following_id', profileId).maybeSingle(),
  ]);

  const error = posts.error ?? followers.error ?? following.error ?? relationship.error;
  if (error) throw error;
  return {
    posts: posts.count ?? 0,
    followers: followers.count ?? 0,
    following: following.count ?? 0,
    isFollowing: !!relationship.data,
  };
}

export async function setFollowing(
  viewerId: string,
  profileId: string,
  following: boolean
) {
  const result = following
    ? await supabase.from('follows').insert({
      follower_id: viewerId,
      following_id: profileId,
    })
    : await supabase
      .from('follows')
      .delete()
      .eq('follower_id', viewerId)
      .eq('following_id', profileId);

  if (result.error) throw result.error;
  if (following) void dispatchPushForEvent('follow','profile',profileId);
}

export async function loadProfilePosts(profileId: string, viewerId: string, mediaOnly = false): Promise<SocialPost[]> {
  let query = supabase.from('posts')
    .select('id,user_id,content,tag,created_at,media,audience')
    .eq('user_id', profileId)
    .order('created_at', { ascending: false })
    .limit(60);
  if (mediaOnly) query = query.not('media','eq','[]');
  const { data, error } = await query;
  if (error) throw error;
  const ownPosts = await enrichPosts((data ?? []) as PostRow[], viewerId);
  if (mediaOnly) return ownPosts;
  const { data: repostRows, error: repostError } = await supabase.from('post_reposts')
    .select('post_id,quote,created_at').eq('user_id',profileId).order('created_at',{ascending:false}).limit(60);
  if (repostError) throw repostError;
  const repostIds = (repostRows ?? []).map(row => row.post_id);
  if (!repostIds.length) return ownPosts;
  const { data: repostedPosts, error: postError } = await supabase.from('posts')
    .select('id,user_id,content,tag,created_at,media,audience').in('id',repostIds);
  if (postError) throw postError;
  const enrichedReposts = await enrichPosts((repostedPosts ?? []) as PostRow[],viewerId);
  const byId = new Map(enrichedReposts.map(post => [String(post.id),post]));
  const reposts: SocialPost[] = [];
  for (const row of repostRows ?? []) {
    const original = byId.get(String(row.post_id));
    if (!original) continue;
    reposts.push({
      ...original, feedId: 'repost:' + profileId + ':' + row.post_id,
      isRepost: true, repostQuote: row.quote ?? '', repostedAt: row.created_at,
      createdAt: row.created_at, time: relativeTime(row.created_at),
    });
  }
  return [...ownPosts,...reposts].sort((a,b) => new Date(b.createdAt).getTime()-new Date(a.createdAt).getTime()).slice(0,60);
}

export async function loadSavedPosts(viewerId: string): Promise<SocialPost[]> {
  const { data: savedRows, error: savedError } = await supabase.from('post_bookmarks')
    .select('post_id,created_at').eq('user_id',viewerId).order('created_at',{ascending:false}).limit(60);
  if (savedError) throw savedError;
  const ids = (savedRows ?? []).map(row => row.post_id);
  if (!ids.length) return [];
  const { data, error } = await supabase.from('posts')
    .select('id,user_id,content,tag,created_at,media,audience').in('id',ids);
  if (error) throw error;
  const posts = await enrichPosts((data ?? []) as PostRow[],viewerId);
  const byId = new Map(posts.map(post => [String(post.id),post]));
  return ids.map(id => byId.get(id)).filter((post): post is SocialPost => !!post);
}


export async function loadCommunityFeed(communityId: string, viewerId: string): Promise<SocialPost[]> {
  const [postsResult, pinnedResult] = await Promise.all([
    supabase.from('posts')
      .select('id,user_id,content,tag,created_at,media,audience')
      .eq('community_id', communityId)
      .order('created_at', { ascending: false })
      .order('id', { ascending: false })
      .limit(40),
    supabase.from('community_pinned_posts')
      .select('post_id')
      .eq('community_id', communityId),
  ]);
  if (postsResult.error) throw postsResult.error;
  if (pinnedResult.error) throw pinnedResult.error;
  const pinnedIds = new Set((pinnedResult.data ?? []).map(row => String(row.post_id)));
  const posts = await enrichPosts((postsResult.data ?? []) as PostRow[], viewerId);
  return posts.map(post => ({ ...post, isPinned: pinnedIds.has(String(post.id)) }))
    .sort((a, b) => Number(!!b.isPinned) - Number(!!a.isPinned)
      || new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime());
}

export async function createCommunityPollPost(
  communityId: string,
  content: string,
  question: string,
  options: string[],
  viewerId: string,
  authorProfile: Profile | null
): Promise<SocialPost> {
  const { data: postId, error: createError } = await supabase.rpc('create_community_poll_post', {
    p_community_id: communityId,
    p_content: content.trim(),
    p_question: question.trim(),
    p_options: options.map(option => option.trim()),
    p_ends_at: null,
  });
  if (createError) throw createError;
  const { data, error } = await supabase.from('posts')
    .select('id,user_id,content,tag,created_at,media,audience')
    .eq('id', postId)
    .single();
  if (error) throw error;
  const rows = await enrichPosts([data as PostRow], viewerId);
  return { ...rows[0], profile: authorProfile, isPinned: false };
}

export async function setCommunityPostPinned(postId: string | number, pinned: boolean) {
  const { error } = await supabase.rpc('set_community_post_pinned', {
    p_post_id: String(postId),
    p_pinned: pinned,
  });
  if (error) throw error;
}

export async function createCommunityPost(
  communityId: string,
  content: string,
  viewerId: string,
  authorProfile: Profile | null
): Promise<SocialPost> {
  const { data: postId, error: createError } = await supabase.rpc('create_community_post', {
    p_community_id: communityId,
    p_content: content.trim(),
    p_tag: 'Community',
  });
  if (createError) throw createError;
  const { data, error } = await supabase.from('posts')
    .select('id,user_id,content,tag,created_at,media,audience')
    .eq('id', postId)
    .single();
  if (error) throw error;
  const rows = await enrichPosts([data as PostRow], viewerId);
  const post = rows[0];
  return { ...post, profile: authorProfile, isPinned: false };
}
