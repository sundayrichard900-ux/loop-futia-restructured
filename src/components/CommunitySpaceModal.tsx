import React, { useCallback, useEffect, useState } from 'react';
import {
  ActivityIndicator, Image, Modal, Pressable, ScrollView, Text, TextInput, View,
} from 'react-native';
import { ArrowLeft, Heart, MessageCircle, Send, Settings, Link2, CalendarDays, BookOpen } from 'lucide-react-native';
import { createComment, createCommunityPollPost, createCommunityPost, loadComments, loadCommunityFeed, setCommunityPostPinned, setPostLiked, type Profile, type SocialComment, type SocialPost } from '../../lib/social';
import { loadPolls, voteOnCommunityPoll, type PostPoll } from '../../lib/polls';
import { submitContentReport, type ContentReportReason } from '../../lib/reports';
import { CommunityModerationPanel } from './CommunityModerationPanel';
import { CommunityMembersPanel } from './CommunityMembersPanel';
import { CommunitySettingsModal } from './CommunitySettingsModal';
import { CommunityInvitesModal } from './CommunityInvitesModal';
import { CommunityEventsPanel } from './CommunityEventsPanel';
import { CommunityInsightsPanel } from './CommunityInsightsPanel';
import { CommunityResourcesPanel } from './CommunityResourcesPanel';
import { getCommunityConversation } from '../../lib/community-chat';
import type { Community } from '../../lib/communities';

type CommunityColors = {
  background: string; surface: string; text: string; muted: string;
  border: string; primaryAction: string;
};

const REPORT_REASONS: Array<{ value: ContentReportReason; label: string }> = [
  { value: 'spam', label: 'Spam' },
  { value: 'harassment', label: 'Harassment' },
  { value: 'hate', label: 'Hate or abuse' },
  { value: 'violence', label: 'Violence' },
  { value: 'sexual_content', label: 'Sexual content' },
  { value: 'misinformation', label: 'Misinformation' },
  { value: 'impersonation', label: 'Impersonation' },
  { value: 'other', label: 'Other' },
];

type Props = {
  visible: boolean;
  community: Community | null;
  userId: string;
  profile: Profile | null;
  colors: CommunityColors;
  onClose: () => void;
  onCommunityUpdated?: () => void;
  onOpenChat?: (conversationId: string) => void;
};

export function CommunitySpaceModal({ visible, community, userId, profile, colors, onClose, onCommunityUpdated, onOpenChat }: Props) {
  const [posts, setPosts] = useState<SocialPost[]>([]);
  const [loading, setLoading] = useState(false);
  const [publishing, setPublishing] = useState(false);
  const [draft, setDraft] = useState('');
  const [pollEnabled, setPollEnabled] = useState(false);
  const [pollQuestion, setPollQuestion] = useState('');
  const [pollOptions, setPollOptions] = useState(['', '']);
  const [polls, setPolls] = useState<Record<string, PostPoll>>({});
  const [pollBusyPostId, setPollBusyPostId] = useState<string | null>(null);
  const [error, setError] = useState('');
  const [expandedPost, setExpandedPost] = useState<string | number | null>(null);
  const [comments, setComments] = useState<Record<string, SocialComment[]>>({});
  const [commentDrafts, setCommentDrafts] = useState<Record<string, string>>({});
  const [commentBusy, setCommentBusy] = useState<string | null>(null);
  const [replyDrafts, setReplyDrafts] = useState<Record<string, string>>({});
  const [replyingTo, setReplyingTo] = useState<string | number | null>(null);
  const [replyBusy, setReplyBusy] = useState<string | null>(null);
  const [reportingPostId, setReportingPostId] = useState<string | null>(null);
  const [reportReason, setReportReason] = useState<ContentReportReason>('spam');
  const [reportDetails, setReportDetails] = useState('');
  const [reportBusy, setReportBusy] = useState(false);
  const [notice, setNotice] = useState('');
  const [reportingCommentId, setReportingCommentId] = useState<string | null>(null);
  const [commentReportReason, setCommentReportReason] = useState<ContentReportReason>('spam');
  const [commentReportDetails, setCommentReportDetails] = useState('');
  const [commentReportBusy, setCommentReportBusy] = useState(false);
  const [pinBusyPostId, setPinBusyPostId] = useState<string | null>(null);
  const [showModeration, setShowModeration] = useState(false);
  const [showMembers, setShowMembers] = useState(false);
  const [showSettings, setShowSettings] = useState(false);
  const [showInvites, setShowInvites] = useState(false);
  const [showEvents, setShowEvents] = useState(false);
  const [openingChat, setOpeningChat] = useState(false);
  const [showInsights, setShowInsights] = useState(false);
  const [showResources, setShowResources] = useState(false);
  const communityId = community?.id;
  const canParticipate = community?.membership === 'active';
  const canModerate = community?.membership === 'active' && (community.role === 'owner' || community.role === 'moderator');

  const openCommunityChat = async () => {
    if (!communityId || !canParticipate || !onOpenChat || openingChat) return;
    setOpeningChat(true);
    setError('');
    try {
      const conversationId = await getCommunityConversation(communityId);
      onOpenChat(conversationId);
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : 'Community chat could not be opened.');
    } finally {
      setOpeningChat(false);
    }
  };

  const refresh = useCallback(async () => {
    if (!communityId || !userId) return;
    setLoading(true);
    setError('');
    try {
      const feed = await loadCommunityFeed(communityId, userId);
      setPosts(feed);
      setPolls(await loadPolls(feed.map(post => String(post.id))));
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : 'Community discussions could not be loaded.');
    } finally {
      setLoading(false);
    }
  }, [communityId, userId]);

  useEffect(() => {
    if (!visible) return;
    const frame = requestAnimationFrame(() => { void refresh(); });
    return () => cancelAnimationFrame(frame);
  }, [visible, refresh]);

  const publish = async () => {
    const content = draft.trim();
    const cleanOptions = pollOptions.map(option => option.trim());
    if (!community || !content || publishing) return;
    if (pollEnabled && (!pollQuestion.trim() || cleanOptions.length < 2 || cleanOptions.some(option => !option))) {
      setError('Add a question and at least two poll options.');
      return;
    }
    setPublishing(true);
    setError('');
    try {
      const post = pollEnabled
        ? await createCommunityPollPost(community.id, content, pollQuestion, cleanOptions, userId, profile)
        : await createCommunityPost(community.id, content, userId, profile);
      setPosts(current => [post, ...current].sort((a, b) =>
        Number(!!b.isPinned) - Number(!!a.isPinned)
        || new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime()));
      if (pollEnabled) {
        try {
          const loadedPolls = await loadPolls([String(post.id)]);
          setPolls(current => ({ ...current, ...loadedPolls }));
        } catch {
          setError('The poll was published, but its results could not be loaded yet.');
        }
      }
      setDraft('');
      setPollEnabled(false);
      setPollQuestion('');
      setPollOptions(['', '']);
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : 'Your discussion could not be published.');
    } finally {
      setPublishing(false);
    }
  };

  const toggleLike = async (post: SocialPost) => {
    const liked = !post.liked;
    setPosts(current => current.map(item => item.id === post.id
      ? { ...item, liked, likes: Math.max(0, item.likes + (liked ? 1 : -1)) } : item));
    try {
      await setPostLiked(post.id, userId, liked);
    } catch (cause) {
      setPosts(current => current.map(item => item.id === post.id
        ? { ...item, liked: post.liked, likes: post.likes } : item));
      setError(cause instanceof Error ? cause.message : 'Like could not be saved.');
    }
  };

  const voteInPoll = async (post: SocialPost, optionId: string) => {
    const key = String(post.id);
    if (!canParticipate || pollBusyPostId) return;
    setPollBusyPostId(key);
    setError('');
    try {
      await voteOnCommunityPoll(key, optionId);
      const loadedPolls = await loadPolls([key]);
      setPolls(current => ({ ...current, ...loadedPolls }));
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : 'Your vote could not be saved.');
    } finally {
      setPollBusyPostId(null);
    }
  };

  const togglePinned = async (post: SocialPost) => {
    const key = String(post.id);
    if (!canModerate || pinBusyPostId) return;
    setPinBusyPostId(key);
    setError('');
    try {
      await setCommunityPostPinned(post.id, !post.isPinned);
      setPosts(current => current.map(item => item.id === post.id
        ? { ...item, isPinned: !post.isPinned } : item)
        .sort((a, b) => Number(!!b.isPinned) - Number(!!a.isPinned)
          || new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime()));
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : 'Pin status could not be changed.');
    } finally {
      setPinBusyPostId(null);
    }
  };

  const toggleComments = async (post: SocialPost) => {
    if (expandedPost === post.id) {
      setExpandedPost(null);
      return;
    }
    setExpandedPost(post.id);
    if (comments[String(post.id)]) return;
    try {
      const rows = await loadComments(post.id);
      setComments(current => ({ ...current, [String(post.id)]: rows }));
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : 'Comments could not be loaded.');
    }
  };

  const sendComment = async (post: SocialPost) => {
    const key = String(post.id);
    const content = (commentDrafts[key] ?? '').trim();
    if (!content || commentBusy || !userId) return;
    setCommentBusy(key);
    try {
      await createComment(post.id, userId, content, null, profile);
      const rows = await loadComments(post.id);
      setComments(current => ({ ...current, [key]: rows }));
      setPosts(current => current.map(item => item.id === post.id
        ? { ...item, commentCount: item.commentCount + 1 } : item));
      setCommentDrafts(current => ({ ...current, [key]: '' }));
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : 'Comment could not be sent.');
    } finally {
      setCommentBusy(null);
    }
  };

  const sendReport = async (post: SocialPost) => {
    if (!userId || reportBusy) return;
    setReportBusy(true);
    setError('');
    setNotice('');
    try {
      await submitContentReport(userId, 'post', String(post.id), reportReason, reportDetails);
      setReportingPostId(null);
      setReportDetails('');
      setNotice('Report submitted for moderation review.');
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : 'Your report could not be submitted.');
    } finally {
      setReportBusy(false);
    }
  };

  const sendCommentReport = async (comment: SocialComment) => {
    if (!userId || commentReportBusy) return;
    setCommentReportBusy(true);
    setError('');
    setNotice('');
    try {
      await submitContentReport(userId, 'comment', String(comment.id), commentReportReason, commentReportDetails);
      setReportingCommentId(null);
      setCommentReportDetails('');
      setNotice('Comment report submitted for moderation review.');
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : 'The comment report could not be submitted.');
    } finally {
      setCommentReportBusy(false);
    }
  };

  const sendReply = async (post: SocialPost, parent: SocialComment) => {
    const parentKey = String(parent.id);
    const postKey = String(post.id);
    const content = (replyDrafts[parentKey] ?? '').trim();
    if (!content || replyBusy || !userId || !canParticipate) return;
    setReplyBusy(parentKey);
    try {
      await createComment(post.id, userId, content, parent.id, profile);
      const rows = await loadComments(post.id);
      setComments(current => ({ ...current, [postKey]: rows }));
      setPosts(current => current.map(item => item.id === post.id
        ? { ...item, commentCount: item.commentCount + 1 } : item));
      setReplyDrafts(current => ({ ...current, [parentKey]: '' }));
      setReplyingTo(null);
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : 'Reply could not be sent.');
    } finally {
      setReplyBusy(null);
    }
  };

  const renderComment = (post: SocialPost, comment: SocialComment, depth = 0): React.ReactNode => {
    const commentKey = String(comment.id);
    return (
      <View key={commentKey} style={{ paddingVertical: 7, marginLeft: Math.min(depth, 4) * 12 }}>
        <Text style={{ color: colors.text, fontSize: 12, fontWeight: '800' }}>{comment.author} <Text style={{ color: colors.muted, fontWeight: '400' }}>· {comment.time}</Text></Text>
        <Text style={{ color: colors.text, fontSize: 13, lineHeight: 19, marginTop: 3 }}>{comment.content}</Text>
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 12 }}>
          {canParticipate ? (
            <Pressable onPress={() => setReplyingTo(current => current === comment.id ? null : comment.id)}
              style={{ alignSelf: 'flex-start', paddingVertical: 5 }}>
              <Text style={{ color: colors.primaryAction, fontSize: 11, fontWeight: '700' }}>Reply</Text>
            </Pressable>
          ) : null}
          {comment.authorId !== userId ? (
            <Pressable onPress={() => {
              setReportingCommentId(current => current === commentKey ? null : commentKey);
              setCommentReportReason('spam');
              setCommentReportDetails('');
              setError('');
            }} style={{ alignSelf: 'flex-start', paddingVertical: 5 }}>
              <Text style={{ color: colors.muted, fontSize: 10, fontWeight: '700' }}>Report</Text>
            </Pressable>
          ) : null}
        </View>
        {reportingCommentId === commentKey ? (
          <View style={{ marginTop: 6, padding: 9, borderRadius: 9, backgroundColor: colors.background, borderWidth: 1, borderColor: colors.border }}>
            <Text style={{ color: colors.text, fontSize: 11, fontWeight: '800', marginBottom: 7 }}>Report this comment</Text>
            <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 5 }}>
              {REPORT_REASONS.map(reason => (
                <Pressable key={reason.value} onPress={() => setCommentReportReason(reason.value)}
                  style={{ paddingHorizontal: 8, paddingVertical: 6, borderRadius: 7, backgroundColor: commentReportReason === reason.value ? colors.primaryAction : colors.surface, borderWidth: 1, borderColor: commentReportReason === reason.value ? colors.primaryAction : colors.border }}>
                  <Text style={{ color: commentReportReason === reason.value ? '#FFFFFF' : colors.text, fontSize: 9, fontWeight: '700' }}>{reason.label}</Text>
                </Pressable>
              ))}
            </View>
            <TextInput value={commentReportDetails} onChangeText={setCommentReportDetails} multiline maxLength={1000}
              placeholder="Additional details (optional)" placeholderTextColor={colors.muted}
              style={{ minHeight: 42, marginTop: 7, color: colors.text, fontSize: 11, textAlignVertical: 'top' }} />
            <View style={{ flexDirection: 'row', justifyContent: 'flex-end', gap: 12, marginTop: 5 }}>
              <Pressable onPress={() => setReportingCommentId(null)} disabled={commentReportBusy}>
                <Text style={{ color: colors.muted, fontSize: 10, fontWeight: '700' }}>Cancel</Text>
              </Pressable>
              <Pressable onPress={() => void sendCommentReport(comment)} disabled={commentReportBusy}>
                {commentReportBusy ? <ActivityIndicator size="small" color={colors.primaryAction} /> : <Text style={{ color: colors.primaryAction, fontSize: 10, fontWeight: '800' }}>Submit report</Text>}
              </Pressable>
            </View>
          </View>
        ) : null}
        {canParticipate && replyingTo === comment.id ? (
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8, marginTop: 4 }}>
            <TextInput value={replyDrafts[commentKey] ?? ''}
              onChangeText={value => setReplyDrafts(current => ({ ...current, [commentKey]: value }))}
              placeholder="Write a reply" placeholderTextColor={colors.muted}
              style={{ flex: 1, minHeight: 38, color: colors.text, backgroundColor: colors.background, borderRadius: 9, paddingHorizontal: 10, fontSize: 12 }} />
            <Pressable onPress={() => void sendReply(post, comment)}
              disabled={!replyDrafts[commentKey]?.trim() || replyBusy === commentKey}>
              {replyBusy === commentKey ? <ActivityIndicator size="small" color={colors.primaryAction} /> : <Send size={16} color={colors.primaryAction} />}
            </Pressable>
          </View>
        ) : null}
        {comment.replies.map(reply => renderComment(post, reply, depth + 1))}
      </View>
    );
  };

  if (!community) return null;
  return (
    <>
    <Modal visible={visible} transparent animationType="slide" onRequestClose={onClose}>
      <View style={{ flex: 1, justifyContent: 'flex-end', backgroundColor: '#0008' }}>
        <View style={{ height: '94%', backgroundColor: colors.background, borderTopLeftRadius: 22, borderTopRightRadius: 22, overflow: 'hidden' }}>
          <View style={{ paddingHorizontal: 18, paddingVertical: 15, backgroundColor: colors.surface, borderBottomWidth: 1, borderColor: colors.border, flexDirection: 'row', alignItems: 'center', gap: 12 }}>
            <Pressable onPress={onClose} accessibilityRole="button" accessibilityLabel="Close community">
              <ArrowLeft size={21} color={colors.text} />
            </Pressable>
            <View style={{ flex: 1 }}>
              <Text style={{ color: colors.text, fontSize: 17, fontWeight: '800' }}>{community.name}</Text>
              <Text style={{ color: colors.muted, fontSize: 11, marginTop: 3 }}>Community discussion</Text>
            </View>
            <Pressable onPress={() => { setShowEvents(true); setShowMembers(false); setShowModeration(false); }} accessibilityRole="button" accessibilityLabel="Community events" style={{ paddingVertical: 6, paddingHorizontal: 8 }}>
              <CalendarDays size={17} color={colors.primaryAction} />
            </Pressable>
            <Pressable onPress={() => setShowResources(true)} accessibilityRole="button" accessibilityLabel="Community resources" style={{ paddingVertical: 6, paddingHorizontal: 8 }}>
              <BookOpen size={17} color={colors.primaryAction} />
            </Pressable>
            {canParticipate ? (
              <Pressable onPress={() => void openCommunityChat()} disabled={openingChat} accessibilityRole="button" accessibilityLabel="Open community chat" style={{ paddingVertical: 6, paddingHorizontal: 8, opacity: openingChat ? 0.5 : 1 }}>
                {openingChat ? <ActivityIndicator size="small" color={colors.primaryAction} /> : <MessageCircle size={17} color={colors.primaryAction} />}
              </Pressable>
            ) : null}
            <Text style={{ color: colors.muted, fontSize: 11 }}>{community.memberCount} members</Text>
            {canModerate ? (
              <>
                <Pressable onPress={() => { setShowMembers(true); setShowModeration(false); }} style={{ paddingVertical: 6, paddingHorizontal: 8 }}>
                  <Text style={{ color: colors.primaryAction, fontSize: 11, fontWeight: '800' }}>Members</Text>
                </Pressable>
                <Pressable onPress={() => setShowInsights(true)} style={{ paddingVertical: 6, paddingHorizontal: 8 }}>
                  <Text style={{ color: colors.primaryAction, fontSize: 11, fontWeight: '800' }}>Insights</Text>
                </Pressable>
                <Pressable onPress={() => { setShowModeration(true); setShowMembers(false); }} style={{ paddingVertical: 6, paddingHorizontal: 8 }}>
                  <Text style={{ color: colors.primaryAction, fontSize: 11, fontWeight: '800' }}>Moderation</Text>
                </Pressable>
                <Pressable onPress={() => setShowInvites(true)} accessibilityRole="button" accessibilityLabel="Manage invite links" style={{ paddingVertical: 6, paddingHorizontal: 8 }}>
                  <Link2 size={17} color={colors.primaryAction} />
                </Pressable>
                {community.role === 'owner' ? (
                  <Pressable onPress={() => setShowSettings(true)} accessibilityRole="button" accessibilityLabel="Community settings" style={{ paddingVertical: 6, paddingHorizontal: 8 }}>
                    <Settings size={17} color={colors.primaryAction} />
                  </Pressable>
                ) : null}
              </>
            ) : null}
          </View>
          <ScrollView keyboardShouldPersistTaps="handled" contentContainerStyle={{ padding: 16, paddingBottom: 36 }}>
            {showResources ? (
              <CommunityResourcesPanel
                communityId={community.id}
                canParticipate={canParticipate}
                canManage={canModerate}
                colors={colors}
                onClose={() => setShowResources(false)}
              />
            ) : showInsights ? (
              <CommunityInsightsPanel
                communityId={community.id}
                communityName={community.name}
                colors={colors}
                onClose={() => setShowInsights(false)}
              />
            ) : showEvents ? (
              <CommunityEventsPanel
                communityId={community.id}
                canParticipate={canParticipate}
                canManage={canModerate}
                colors={colors}
                onClose={() => setShowEvents(false)}
              />
            ) : showModeration ? (
              <CommunityModerationPanel communityId={community.id} colors={colors} onClose={() => setShowModeration(false)} />
            ) : showMembers ? (
              <CommunityMembersPanel
                communityId={community.id}
                currentUserId={userId}
                role={community.role === 'owner' ? 'owner' : 'moderator'}
                colors={colors}
                onClose={() => setShowMembers(false)}
              />
            ) : (
              <>
            {community.membership === 'active' ? (
              <View style={{ padding: 13, borderRadius: 13, backgroundColor: colors.surface, borderWidth: 1, borderColor: colors.border }}>
                <Text style={{ color: colors.text, fontSize: 13, fontWeight: '700', marginBottom: 9 }}>Start a discussion</Text>
                <TextInput value={draft} onChangeText={setDraft} multiline maxLength={3000}
                  placeholder="Share something with this community..." placeholderTextColor={colors.muted}
                  style={{ minHeight: 76, maxHeight: 150, color: colors.text, fontSize: 14, textAlignVertical: 'top' }} />
                <Pressable onPress={() => setPollEnabled(value => !value)} style={{ alignSelf: 'flex-start', paddingVertical: 7 }}>
                  <Text style={{ color: colors.primaryAction, fontSize: 12, fontWeight: '800' }}>{pollEnabled ? 'Remove poll' : 'Add a poll'}</Text>
                </Pressable>
                {pollEnabled ? (
                  <View style={{ marginTop: 5, padding: 11, borderRadius: 10, backgroundColor: colors.background, borderWidth: 1, borderColor: colors.border }}>
                    <TextInput value={pollQuestion} onChangeText={setPollQuestion} maxLength={180}
                      placeholder="Ask a poll question" placeholderTextColor={colors.muted}
                      style={{ color: colors.text, fontSize: 13, fontWeight: '700', paddingVertical: 7 }} />
                    {pollOptions.map((option, index) => (
                      <View key={index} style={{ flexDirection: 'row', alignItems: 'center', gap: 8, marginTop: 6 }}>
                        <TextInput value={option} onChangeText={value => setPollOptions(current => current.map((item, i) => i === index ? value : item))}
                          maxLength={80} placeholder={`Option ${index + 1}`} placeholderTextColor={colors.muted}
                          style={{ flex: 1, minHeight: 38, color: colors.text, backgroundColor: colors.surface, borderRadius: 8, paddingHorizontal: 10, fontSize: 12 }} />
                        {pollOptions.length > 2 ? (
                          <Pressable onPress={() => setPollOptions(current => current.filter((_, i) => i !== index))}>
                            <Text style={{ color: colors.muted, fontSize: 11 }}>Remove</Text>
                          </Pressable>
                        ) : null}
                      </View>
                    ))}
                    {pollOptions.length < 8 ? (
                      <Pressable onPress={() => setPollOptions(current => [...current, ''])} style={{ alignSelf: 'flex-start', paddingVertical: 8 }}>
                        <Text style={{ color: colors.primaryAction, fontSize: 11, fontWeight: '800' }}>+ Add option</Text>
                      </Pressable>
                    ) : null}
                  </View>
                ) : null}
                <View style={{ flexDirection: 'row', justifyContent: 'flex-end', marginTop: 8 }}>
                  <Pressable onPress={() => void publish()} disabled={!draft.trim() || (pollEnabled && (!pollQuestion.trim() || pollOptions.length < 2 || pollOptions.some(option => !option.trim()))) || publishing}
                    style={{ backgroundColor: colors.primaryAction, borderRadius: 9, paddingHorizontal: 15, paddingVertical: 10, flexDirection: 'row', alignItems: 'center', gap: 7, opacity: !draft.trim() || (pollEnabled && (!pollQuestion.trim() || pollOptions.some(option => !option.trim()))) || publishing ? 0.55 : 1 }}>
                    {publishing ? <ActivityIndicator size="small" color="#FFFFFF" /> : <Send size={14} color="#FFFFFF" />}
                    <Text style={{ color: '#FFFFFF', fontSize: 12, fontWeight: '800' }}>Post</Text>
                  </Pressable>
                </View>
              </View>
            ) : (
              <View style={{ padding: 13, borderRadius: 13, backgroundColor: colors.surface, borderWidth: 1, borderColor: colors.border }}>
                <Text style={{ color: colors.text, fontSize: 13, fontWeight: '700' }}>Join to participate</Text>
                <Text style={{ color: colors.muted, fontSize: 12, marginTop: 5 }}>You can read this open community. Join it to publish, like and comment.</Text>
              </View>
            )}
            {error ? <Text accessibilityRole="alert" style={{ color: '#D94848', fontSize: 12, marginTop: 12 }}>{error}</Text> : null}
            {notice ? <Text accessibilityRole="status" style={{ color: colors.primaryAction, fontSize: 12, marginTop: 12 }}>{notice}</Text> : null}
            {loading ? <ActivityIndicator color={colors.primaryAction} style={{ marginTop: 28 }} /> : null}
            {!loading && posts.length === 0 ? (
              <View style={{ paddingVertical: 38, alignItems: 'center' }}>
                <Text style={{ color: colors.text, fontSize: 14, fontWeight: '700' }}>No discussions yet</Text>
                <Text style={{ color: colors.muted, fontSize: 12, marginTop: 6 }}>Start the first conversation in this community.</Text>
              </View>
            ) : null}
            {posts.map(post => {
              const key = String(post.id);
              return (
                <View key={key} style={{ marginTop: 13, padding: 14, borderRadius: 13, backgroundColor: colors.surface, borderWidth: 1, borderColor: colors.border }}>
                  <Text style={{ color: colors.text, fontSize: 13, fontWeight: '800' }}>{post.author} <Text style={{ color: colors.muted, fontWeight: '500' }}>{post.handle} · {post.time}{post.isPinned ? ' · Pinned' : ''}</Text></Text>
                  {post.content ? <Text style={{ color: colors.text, fontSize: 14, lineHeight: 21, marginTop: 9 }}>{post.content}</Text> : null}
                  {post.media.filter(item => item.kind === 'image' && item.url).map((item, index) => (
                    <Image key={item.path ?? String(index)} source={{ uri: item.url }} resizeMode="cover"
                      style={{ width: '100%', aspectRatio: Math.max(0.7, Math.min(2, item.aspectRatio ?? 1.4)), borderRadius: 10, marginTop: 10 }} />
                  ))}
                  {polls[key] ? (
                    <View style={{ marginTop: 12, padding: 12, borderRadius: 11, backgroundColor: colors.background, borderWidth: 1, borderColor: colors.border }}>
                      <Text style={{ color: colors.text, fontSize: 13, fontWeight: '800', marginBottom: 9 }}>{polls[key].question}</Text>
                      {polls[key].options.map(option => {
                        const percentage = polls[key].totalVotes ? Math.round(option.votes / polls[key].totalVotes * 100) : 0;
                        const optionContent = (
                          <View>
                            <View style={{ flexDirection: 'row', justifyContent: 'space-between', gap: 8 }}>
                              <Text style={{ color: colors.text, fontSize: 12, fontWeight: option.selected ? '800' : '500' }}>{option.label}{option.selected ? ' · Your vote' : ''}</Text>
                              <Text style={{ color: colors.muted, fontSize: 11 }}>{option.votes} · {percentage}%</Text>
                            </View>
                            <View style={{ height: 5, backgroundColor: colors.surface, borderRadius: 5, overflow: 'hidden', marginTop: 6 }}>
                              <View style={{ width: `${percentage}%`, height: 5, backgroundColor: colors.primaryAction, borderRadius: 5 }} />
                            </View>
                          </View>
                        );
                        return canParticipate && !polls[key].closed ? (
                          <Pressable key={option.id} onPress={() => void voteInPoll(post, option.id)}
                            disabled={pollBusyPostId === key}
                            style={{ paddingVertical: 8, opacity: pollBusyPostId === key ? 0.55 : 1 }}>
                            {optionContent}
                          </Pressable>
                        ) : (
                          <View key={option.id} style={{ paddingVertical: 8 }}>{optionContent}</View>
                        );
                      })}
                      <Text style={{ color: colors.muted, fontSize: 10, marginTop: 7 }}>
                        {polls[key].totalVotes} votes · {polls[key].closed ? 'Poll closed' : canParticipate ? 'Select an option to vote or change your vote' : 'Join this community to vote'}
                      </Text>
                      {pollBusyPostId === key ? <ActivityIndicator size="small" color={colors.primaryAction} style={{ marginTop: 5 }} /> : null}
                    </View>
                  ) : null}

                  <View style={{ flexDirection: 'row', alignItems: 'center', gap: 20, marginTop: 13 }}>
                    {canParticipate ? (
                      <Pressable onPress={() => void toggleLike(post)} style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
                        <Heart size={17} color={post.liked ? '#E34F67' : colors.muted} fill={post.liked ? '#E34F67' : 'transparent'} />
                        <Text style={{ color: colors.muted, fontSize: 12 }}>{post.likes}</Text>
                      </Pressable>
                    ) : (
                      <Text style={{ color: colors.muted, fontSize: 12 }}>{post.likes} likes</Text>
                    )}
                    <Pressable onPress={() => void toggleComments(post)} style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
                      <MessageCircle size={17} color={colors.muted} />
                      <Text style={{ color: colors.muted, fontSize: 12 }}>{post.commentCount}</Text>
                    </Pressable>
                    {canModerate ? (
                      <Pressable onPress={() => void togglePinned(post)} disabled={pinBusyPostId === key}
                        style={{ flexDirection: 'row', alignItems: 'center', gap: 5, opacity: pinBusyPostId === key ? 0.55 : 1 }}>
                        {pinBusyPostId === key ? <ActivityIndicator size="small" color={colors.primaryAction} /> : null}
                        <Text style={{ color: colors.primaryAction, fontSize: 11, fontWeight: '800' }}>{post.isPinned ? 'Unpin' : 'Pin'}</Text>
                      </Pressable>
                    ) : null}
                  </View>
                  {post.userId !== userId ? (
                    <Pressable onPress={() => {
                      setReportingPostId(current => current === key ? null : key);
                      setReportReason('spam');
                      setReportDetails('');
                      setError('');
                    }} style={{ alignSelf: 'flex-start', paddingVertical: 7 }}>
                      <Text style={{ color: colors.muted, fontSize: 11, fontWeight: '700' }}>Report</Text>
                    </Pressable>
                  ) : null}
                  {reportingPostId === key ? (
                    <View style={{ marginTop: 7, padding: 11, borderRadius: 10, backgroundColor: colors.background, borderWidth: 1, borderColor: colors.border }}>
                      <Text style={{ color: colors.text, fontSize: 12, fontWeight: '800', marginBottom: 8 }}>Why are you reporting this discussion?</Text>
                      <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 6 }}>
                        {REPORT_REASONS.map(reason => (
                          <Pressable key={reason.value} onPress={() => setReportReason(reason.value)}
                            style={{ paddingHorizontal: 9, paddingVertical: 7, borderRadius: 8, backgroundColor: reportReason === reason.value ? colors.primaryAction : colors.surface, borderWidth: 1, borderColor: reportReason === reason.value ? colors.primaryAction : colors.border }}>
                            <Text style={{ color: reportReason === reason.value ? '#FFFFFF' : colors.text, fontSize: 10, fontWeight: '700' }}>{reason.label}</Text>
                          </Pressable>
                        ))}
                      </View>
                      <TextInput value={reportDetails} onChangeText={setReportDetails} multiline maxLength={1000}
                        placeholder="Additional details (optional)" placeholderTextColor={colors.muted}
                        style={{ minHeight: 54, marginTop: 9, color: colors.text, fontSize: 12, textAlignVertical: 'top' }} />
                      <View style={{ flexDirection: 'row', justifyContent: 'flex-end', gap: 14, marginTop: 7 }}>
                        <Pressable onPress={() => setReportingPostId(null)} disabled={reportBusy}>
                          <Text style={{ color: colors.muted, fontSize: 11, fontWeight: '700' }}>Cancel</Text>
                        </Pressable>
                        <Pressable onPress={() => void sendReport(post)} disabled={reportBusy}>
                          {reportBusy ? <ActivityIndicator size="small" color={colors.primaryAction} /> : <Text style={{ color: colors.primaryAction, fontSize: 11, fontWeight: '800' }}>Submit report</Text>}
                        </Pressable>
                      </View>
                    </View>
                  ) : null}
                  {expandedPost === post.id ? (
                    <View style={{ marginTop: 12, borderTopWidth: 1, borderColor: colors.border, paddingTop: 10 }}>
                      {(comments[key] ?? []).map(comment => renderComment(post, comment))}
                      {canParticipate ? (
                        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8, marginTop: 8 }}>
                          <TextInput value={commentDrafts[key] ?? ''} onChangeText={value => setCommentDrafts(current => ({ ...current, [key]: value }))}
                            placeholder="Write a comment" placeholderTextColor={colors.muted}
                            style={{ flex: 1, minHeight: 40, color: colors.text, backgroundColor: colors.background, borderRadius: 9, paddingHorizontal: 11, fontSize: 12 }} />
                          <Pressable onPress={() => void sendComment(post)} disabled={!commentDrafts[key]?.trim() || commentBusy === key}>
                            {commentBusy === key ? <ActivityIndicator size="small" color={colors.primaryAction} /> : <Send size={17} color={colors.primaryAction} />}
                          </Pressable>
                        </View>
                      ) : (
                        <Text style={{ color: colors.muted, fontSize: 11, marginTop: 8 }}>Join this community to comment.</Text>
                      )}
                    </View>
                  ) : null}
                </View>
              );
            })}
              </>
            )}
          </ScrollView>
        </View>
      </View>
    </Modal>
    {canModerate ? (
      <CommunityInvitesModal
        visible={showInvites}
        communityId={community.id}
        communityName={community.name}
        colors={colors}
        onClose={() => setShowInvites(false)}
      />
    ) : null}
    {community.role === 'owner' ? (
      <CommunitySettingsModal
        visible={showSettings}
        community={community}
        colors={colors}
        onClose={() => setShowSettings(false)}
        onSaved={() => {
          setShowSettings(false);
          onCommunityUpdated?.();
        }}
      />
    ) : null}
    </>
  );
}
