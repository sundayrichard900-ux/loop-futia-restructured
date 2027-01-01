export type RecommendationPost = {
  id: string | number;
  userId: string;
  content: string;
  tag: string;
  createdAt: string;
  likes: number;
  commentCount: number;
  communityId?: string | null;
};

export type RecommendationSignals = {
  interests: string[];
  followedIds: Set<string>;
  communityIds: Set<string>;
  historyTerms: string[];
  positiveTerms: string[];
  negativeTerms: string[];
  feedbackByPost: Map<string, string>;
  now?: number;
};

function normalized(value: string) {
  return value.normalize('NFKC').toLocaleLowerCase().replace(/[^\p{L}\p{N}#]+/gu, ' ').trim();
}

function matchesAny(text: string, terms: string[]) {
  return terms.some(term => {
    const needle = normalized(term);
    return needle.length > 1 && text.includes(needle);
  });
}

export function rankForYou<T extends RecommendationPost>(
  posts: T[],
  signals: RecommendationSignals
): T[] {
  const now = signals.now ?? Date.now();
  const ranked = posts.map(post => {
    const text = normalized(post.content + ' ' + post.tag);
    const interestHits = signals.interests.filter(interest => {
      const needle = normalized(interest);
      return needle.length > 1 && text.includes(needle);
    }).length;
    const interestScore = Math.min(30, interestHits * 10);
    const relationshipScore = signals.followedIds.has(post.userId) ? 20 : 0;
    const communityScore = post.communityId && signals.communityIds.has(post.communityId) ? 10 : 0;
    const meaningfulEngagement = Math.max(0, post.likes) + Math.max(0, post.commentCount) * 2;
    const engagementScore = Math.min(20, Math.log1p(meaningfulEngagement) * 5);
    const ageHours = Math.max(0, (now - new Date(post.createdAt).getTime()) / 3_600_000);
    const freshnessScore = 15 * Math.exp(-ageHours / 96);
    const historyScore = matchesAny(text, signals.historyTerms) ? 10 : 0;
    const discoveryScore = signals.followedIds.has(post.userId) ? 0 : 5;
    const feedback = signals.feedbackByPost.get(String(post.id));
    const feedbackAdjustment = (feedback === 'show_more' ? 12 : feedback === 'show_less' ? -25 : 0)
      + (matchesAny(text, signals.positiveTerms) ? 12 : 0)
      - (matchesAny(text, signals.negativeTerms) ? 18 : 0);
    return {
      post,
      score: interestScore + relationshipScore + communityScore + engagementScore
        + freshnessScore + historyScore + discoveryScore + feedbackAdjustment,
    };
  }).sort((a, b) => b.score - a.score
    || new Date(b.post.createdAt).getTime() - new Date(a.post.createdAt).getTime());

  return diversifyRankedPosts(ranked);
}

export function rankTrending<T extends RecommendationPost>(posts: T[], now = Date.now()): T[] {
  const ranked = posts.map(post => {
    const ageHours = Math.max(0, (now - new Date(post.createdAt).getTime()) / 3_600_000);
    const meaningfulEngagement = Math.max(0, post.likes) + Math.max(0, post.commentCount) * 2;
    const momentum = Math.log1p(meaningfulEngagement) * 5;
    const freshness = 15 * Math.exp(-ageHours / 72);
    return { post, score: momentum + freshness };
  }).sort((a, b) => b.score - a.score
    || new Date(b.post.createdAt).getTime() - new Date(a.post.createdAt).getTime());
  return diversifyRankedPosts(ranked);
}

function diversifyRankedPosts<T extends RecommendationPost>(items: Array<{ post: T; score: number }>): T[] {
  const remaining = [...items];
  const result: T[] = [];
  const authorCounts = new Map<string, number>();
  const tagCounts = new Map<string, number>();
  while (remaining.length) {
    const recentAuthors = new Set(result.slice(-2).map(post => post.userId));
    const nextIndex = remaining.findIndex(({ post }) =>
      !recentAuthors.has(post.userId)
      && (authorCounts.get(post.userId) ?? 0) < 3
      && (tagCounts.get(post.tag) ?? 0) < Math.max(2, Math.ceil(items.length * 0.5))
    );
    const fallbackIndex = nextIndex >= 0
      ? nextIndex
      : remaining.findIndex(({ post }) => !recentAuthors.has(post.userId));
    const [next] = remaining.splice(fallbackIndex >= 0 ? fallbackIndex : 0, 1);
    result.push(next.post);
    authorCounts.set(next.post.userId, (authorCounts.get(next.post.userId) ?? 0) + 1);
    tagCounts.set(next.post.tag, (tagCounts.get(next.post.tag) ?? 0) + 1);
  }
  return result;
}
