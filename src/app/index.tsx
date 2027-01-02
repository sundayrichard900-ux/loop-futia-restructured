import { router, useLocalSearchParams } from 'expo-router';
import React, { useState, useRef, useEffect, useCallback, useMemo } from 'react';
import * as ImagePicker from 'expo-image-picker';
import * as ExpoLinking from 'expo-linking';
import {
  useAudioRecorder,
  useAudioRecorderState,
  RecordingPresets,
  requestRecordingPermissionsAsync,
  setAudioModeAsync,
} from 'expo-audio';
import {
  View, Text as NativeText, Image, ScrollView, Pressable, TextInput as NativeTextInput, Share, Modal, Alert, ActivityIndicator, AppState,
  StyleSheet, StatusBar, KeyboardAvoidingView, Platform, type TextProps, type TextInputProps,
} from 'react-native';
import ViewShot from 'react-native-view-shot';
import * as Sharing from 'expo-sharing';
import {
  Search, Bell, Users, MessageCircle, UserRound, Plus,
  Send, Settings, Sun, Moon, ArrowLeft,
  ChevronRight, ChevronDown, ImagePlus, Mic, X, Heart,
  Share2, House, LogOut, Bookmark, Repeat2, MoreHorizontal, Pin,
} from 'lucide-react-native';
import { AccentThemes, Colors, FontFamilies, FontThemes, type AccentTheme, type FontTheme } from '@/constants/theme';
import { PRIVACY_POLICY_VERSION } from '@/constants/legalDocuments';
import { useAppearance } from '@/contexts/appearance-context';
import { Avatar } from '@/components/Avatar';
import { NewChatModal } from '@/components/NewChatModal';
import { CommunityCreateModal } from '@/components/CommunityCreateModal';
import { CommunityRequestsModal } from '@/components/CommunityRequestsModal';
import { CommunitySpaceModal } from '@/components/CommunitySpaceModal';
import { CommunityEventsPanel } from '@/components/CommunityEventsPanel';
import { CommunityInsightsPanel } from '@/components/CommunityInsightsPanel';
import { CommunityResourcesPanel } from '@/components/CommunityResourcesPanel';
import { getCommunityConversation } from '../../lib/community-chat';
import { InterestOnboardingModal } from '@/components/InterestOnboardingModal';
import { FeedTuningModal } from '@/components/FeedTuningModal';
import { StoriesStrip } from '@/components/StoriesStrip';
import { createClientMessageId, loadConversations, loadMessages, editMessage, deleteMessage, markConversationRead, sendMessage as sendChatMessageApi, subscribeToConversation, subscribeToInbox, setTypingState, setConversationPinned, type ChatMessage, type ConversationSummary } from '../../lib/messaging';
import { loadCommunities, joinCommunity, leaveCommunity, createCommunityInvite, redeemCommunityInvite, isPlatformAdmin, setCommunityDirectoryApproval, type Community } from '../../lib/communities';
import { cacheValue, readCachedValue, queueMessage, removeQueuedMessage, updateQueuedMessageFailure, listQueuedMessages, clearExpiredCache } from '../../lib/offline-cache';
import { loadNotifications, loadNotificationPreferences, saveNotificationPreferences, markAllNotificationsRead, markNotificationRead, subscribeToNotifications, type LoopNotification, type NotificationPreferences } from '../../lib/notifications';
import { searchLoop, type LoopSearchResults } from '../../lib/search';
import { registerPushToken, subscribeToPushInteractions, getLastPushInteraction } from '../../lib/push-notifications';
import { uploadProfileAvatar, uploadPostImage, uploadPostAudio, uploadVoiceNote } from '../../lib/media';
import { isOnboardingCompleted } from '../../lib/onboarding';
import { VoiceMessagePlayer } from '@/components/VoiceMessagePlayer';
import { loadPolls, voteOnPoll, type PostPoll } from '../../lib/polls';
import { loadSavedPostIds, savePost, repostPost, reportContent, setBlocked, setMuted } from '../../lib/safety';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useAuth } from '../../lib/auth';
import { supabase } from '../../lib/supabase';
import {
  createComment,
  createTextPost,
  deletePost,
  updatePost,
  FEED_PAGE_SIZE,
  loadComments,
  loadFeedPage,
  loadProfileStats,
  loadCreatorAnalytics,
  type CreatorAnalytics,
  loadProfilePosts,
  loadSavedPosts,
  setFollowing,
  setPostLiked,
  setCommentLiked,
  setRecommendationFeedback,
  type FeedCursor,
  type FeedPage,
  type Profile,
  type ProfileStats,
  type SocialComment,
  type SocialPost,
} from '../../lib/social';

function Text(props: TextProps) {
  const { fontFamily, fontWeight } = useAppearance();
  return <NativeText {...props} style={[props.style, { fontFamily, ...(fontWeight ? { fontWeight } : {}) }]} />;
}

function TextInput(props: TextInputProps) {
  const { fontFamily, fontWeight } = useAppearance();
  return <NativeTextInput {...props} style={[props.style, { fontFamily, ...(fontWeight ? { fontWeight } : {}) }]} />;
}

type ProfileRecord = Profile;

type ProfileStatus = 'loading' | 'empty' | 'error' | 'offline' | 'populated';

type Comment = SocialComment;
type Post = SocialPost;

function pluralizeCount(count: number | null | undefined, singular: string, plural = `${singular}s`) {
  if (count === null || count === undefined) return '—';
  return `${count} ${count === 1 ? singular : plural}`;
}

const themes = {
  light: {
    bg: Colors.light.background,
    surface: Colors.light.backgroundElement,
    surfaceAlt: Colors.light.surfaceAlt,
    text: Colors.light.text,
    muted: Colors.light.textSecondary,
    border: Colors.light.border,
    primary: Colors.light.primary,
    primaryAction: Colors.light.primaryAction,
    nav: Colors.light.backgroundElement,
    tag: Colors.light.skyTint,
    primaryTint: Colors.light.primaryTint,
    input: Colors.light.text,
    success: Colors.light.success,
    sky: Colors.light.sky,
    chatBubble: Colors.light.chatBubble,
  },
  dark: {
    bg: Colors.dark.background,
    surface: Colors.dark.backgroundElement,
    surfaceAlt: Colors.dark.surfaceAlt,
    text: Colors.dark.text,
    muted: Colors.dark.textSecondary,
    border: Colors.dark.border,
    primary: Colors.dark.primary,
    primaryAction: Colors.dark.primaryAction,
    nav: Colors.dark.backgroundElement,
    tag: Colors.dark.skyTint,
    primaryTint: Colors.dark.primaryTint,
    input: Colors.dark.text,
    success: Colors.dark.success,
    sky: Colors.dark.sky,
    chatBubble: Colors.dark.chatBubble,
  },
};

export default function HomeScreen() {
  const insets = useSafeAreaInsets();
  const { appearanceMode, mode, accentTheme, fontTheme, fontFamily, colors, setAppearanceMode, setAccentTheme, setFontTheme } = useAppearance();
  const [posts, setPosts] = useState<Post[]>([]);
  const [savedPostIds, setSavedPostIds] = useState<Set<string>>(new Set());
  const [polls, setPolls] = useState<Record<string, PostPoll>>({});
  const [pollVoting, setPollVoting] = useState<Record<string, boolean>>({});
  const [savingPostIds, setSavingPostIds] = useState<Record<string, boolean>>({});
  const [feedLoading, setFeedLoading] = useState(true);
  const [feedError, setFeedError] = useState('');
  const [feedHasMore, setFeedHasMore] = useState(false);
  const [feedLoadingMore, setFeedLoadingMore] = useState(false);
  const [feedCursor, setFeedCursor] = useState<FeedCursor | null>(null);
  const [feedReloadKey, setFeedReloadKey] = useState(0);
  const feedRequestId = useRef(0);
  const feedMoreBusy = useRef(false);
  const commentsRequestId = useRef(0);
  const busyLikeIds = useRef(new Set<string | number>());
  const [likeBusyIds, setLikeBusyIds] = useState<Record<string, boolean>>({});
  const busyCommentActions = useRef(false);
  const busyFollowing = useRef(false);
  const posting = useRef(false);
  const [activeFilter, setActiveFilter] = useState('For you');
  const [activeTab, setActiveTab] = useState('Home');
  const [chatReloadKey, setChatReloadKey] = useState(0);
  const [fontPickerExpanded, setFontPickerExpanded] = useState(false);
  const [showSearch, setShowSearch] = useState(false);
  const [searchQuery, setSearchQuery] = useState('');
  const [searchResults, setSearchResults] = useState<LoopSearchResults | null>(null);
  const [searchLoading, setSearchLoading] = useState(false);
  const [searchError, setSearchError] = useState('');
  const [draft, setDraft] = useState('');
  const draftRef = useRef('');
  const [draftSaved, setDraftSaved] = useState(false);
  const draftHydrated = useRef(false);
  const [comments, setComments] = useState<Record<string, Comment[]>>({});
  const [commentsLoading, setCommentsLoading] = useState(false);
  const [commentsError, setCommentsError] = useState('');
  const [commentsReloadKey, setCommentsReloadKey] = useState(0);
  const [commentBusy, setCommentBusy] = useState(false);
  const [likeErrors, setLikeErrors] = useState<Record<string, string>>({});
  const [commentDraft, setCommentDraft] = useState('');
  const [selectedPostId, setSelectedPostId] = useState<string | number | null>(null);
  const [replyingTo, setReplyingTo] = useState<string | number | null>(null);
  const [replyDraft, setReplyDraft] = useState('');
  const [sharePost, setSharePost] = useState<Post | null>(null);
  const [quotePost, setQuotePost] = useState<Post | null>(null);
  const [quoteDraft, setQuoteDraft] = useState('');
  const [quoteBusy, setQuoteBusy] = useState(false);
  const [editingPost, setEditingPost] = useState<Post | null>(null);
  const [editPostContent, setEditPostContent] = useState('');
  const [editPostTag, setEditPostTag] = useState('Gist');
  const [editPostBusy, setEditPostBusy] = useState(false);
  const shareCardRef = useRef<any>(null);
  const [communityQuery, setCommunityQuery] = useState('');
  const [communityScope, setCommunityScope] = useState<'Discover' | 'Joined' | 'Requests' | 'Admin review'>('Discover');
  const [communityIsAdmin, setCommunityIsAdmin] = useState(false);
  const [communityItems, setCommunityItems] = useState<Community[]>([]);
  const [communityLoading, setCommunityLoading] = useState(false);
  const [communityError, setCommunityError] = useState('');
  const [communityBusyIds, setCommunityBusyIds] = useState<Record<string, boolean>>({});
  const [communityCreateOpen, setCommunityCreateOpen] = useState(false);
  const [activeCommunity, setActiveCommunity] = useState<Community | null>(null);
  const [eventsCommunity, setEventsCommunity] = useState<Community | null>(null);
  const [insightsCommunity, setInsightsCommunity] = useState<Community | null>(null);
  const [resourcesCommunity, setResourcesCommunity] = useState<Community | null>(null);

  const [composerReturnTab, setComposerReturnTab] = useState('Home');
  const [audience, setAudience] = useState('Everyone');
  const [audienceOpen, setAudienceOpen] = useState(false);
  const [postCategory, setPostCategory] = useState('Gist');
  const [photoUri, setPhotoUri] = useState<string | null>(null);
  const [photoMimeType, setPhotoMimeType] = useState('image/jpeg');
  const [photoAspectRatio, setPhotoAspectRatio] = useState(1.5);
  const [additionalPhotoAssets, setAdditionalPhotoAssets] = useState<Array<{ uri: string; mimeType: string; aspectRatio: number }>>([]);
  const [voiceUri, setVoiceUri] = useState<string | null>(null);
  const [pollOpen, setPollOpen] = useState(false);
  const [pollQuestion, setPollQuestion] = useState('');
  const [pollOptions, setPollOptions] = useState(['', '']);
  const [toast, setToast] = useState('');
  const recorder = useAudioRecorder({ ...RecordingPresets.HIGH_QUALITY, isMeteringEnabled: true });
  const recorderState = useAudioRecorderState(recorder);

  const [selectedChat, setSelectedChat] = useState<string | null>(null);
  const [chatQuery, setChatQuery] = useState('');
  const [chatDraft, setChatDraft] = useState('');
  const [chatMessages, setChatMessages] = useState<Record<string, ChatMessage[]>>({});
  const [chatItems, setChatItems] = useState<ConversationSummary[]>([]);
  const [chatLoading, setChatLoading] = useState(false);
  const [chatHasMore, setChatHasMore] = useState(false);
  const [chatLoadingOlder, setChatLoadingOlder] = useState(false);
  const [chatError, setChatError] = useState('');
  const [chatSending, setChatSending] = useState(false);
  const [chatRecording, setChatRecording] = useState(false);
  const [chatWaveform, setChatWaveform] = useState<number[]>([]);
  const [chatReplyTo, setChatReplyTo] = useState<ChatMessage | null>(null);
  const [editingChatMessage, setEditingChatMessage] = useState<ChatMessage | null>(null);
  const [chatTypingIds, setChatTypingIds] = useState<string[]>([]);
  const [newChatOpen, setNewChatOpen] = useState(false);
  const [notifications, setNotifications] = useState<LoopNotification[]>([]);
  const [notificationsLoading, setNotificationsLoading] = useState(false);
  const [notificationsError, setNotificationsError] = useState('');
  const [notificationPreferencesOpen, setNotificationPreferencesOpen] = useState(false);
  const [notificationPreferencesLoading, setNotificationPreferencesLoading] = useState(false);
  const [notificationPreferencesSaving, setNotificationPreferencesSaving] = useState(false);
  const [notificationPreferencesError, setNotificationPreferencesError] = useState('');
  const [notificationPreferencesSaved, setNotificationPreferencesSaved] = useState(false);
  const [notificationPreferences, setNotificationPreferences] = useState<NotificationPreferences>({
    push_enabled: true,
    social_enabled: true,
    messaging_enabled: true,
    community_enabled: true,
  });
  const [interestOnboardingOpen, setInterestOnboardingOpen] = useState(false);
  const typingTimeout = useRef<ReturnType<typeof setTimeout> | null>(null);
  const lastTypingUpdate = useRef(0);
  const [profileTab, setProfileTab] = useState('Posts');
  const [showSettings, setShowSettings] = useState(false);
  const [feedTuningOpen, setFeedTuningOpen] = useState(false);
  const [dataSaver, setDataSaver] = useState(false);
  const [signingOut, setSigningOut] = useState(false);
  const [signOutError, setSignOutError] = useState('');
  const signOutInProgress = useRef(false);
  const [deleteAccountOpen, setDeleteAccountOpen] = useState(false);
  const [deleteAccountConfirmation, setDeleteAccountConfirmation] = useState('');
  const [deleteAccountPassword, setDeleteAccountPassword] = useState('');
  const [deletingAccount, setDeletingAccount] = useState(false);
  const [deleteAccountError, setDeleteAccountError] = useState('');
  const [privacyPreferencesOpen, setPrivacyPreferencesOpen] = useState(false);
  const [privacyPreferencesLoading, setPrivacyPreferencesLoading] = useState(false);
  const [privacyPreferencesSaving, setPrivacyPreferencesSaving] = useState(false);
  const [privacyPreferencesError, setPrivacyPreferencesError] = useState('');
  const [privacyPreferencesSaved, setPrivacyPreferencesSaved] = useState(false);
  const [privacyPreferences, setPrivacyPreferences] = useState({
    analytics_enabled: false,
    personalization_enabled: false,
    marketing_enabled: false,
  });

  const { session, loading: authLoading, signOut } = useAuth();

  useEffect(() => {
    const userId = session?.user.id;
    const query = searchQuery.trim();
    if (!showSearch || !userId || query.length < 2) {
      setSearchResults(null);
      setSearchLoading(false);
      setSearchError('');
      return;
    }
    let active = true;
    setSearchLoading(true);
    setSearchError('');
    const timeout = setTimeout(() => {
      void searchLoop(query, userId)
        .then(results => { if (active) setSearchResults(results); })
        .catch(error => { if (active) setSearchError(error instanceof Error ? error.message : 'Search could not be completed.'); })
        .finally(() => { if (active) setSearchLoading(false); });
    }, 300);
    return () => {
      active = false;
      clearTimeout(timeout);
    };
  }, [showSearch, searchQuery, session?.user.id]);

  const routeParams = useLocalSearchParams<{ communityInvite?: string; communityId?: string; conversationId?: string; postId?: string; profileId?: string }>();
  const [requestsCommunity, setRequestsCommunity] = useState<Community | null>(null);
  const [inviteBusyIds, setInviteBusyIds] = useState<Record<string, boolean>>({});

  useEffect(() => {
    if (!session?.user.id) return;
    const invite = typeof routeParams.communityInvite === 'string' ? routeParams.communityInvite : '';
    const communityId = typeof routeParams.communityId === 'string' ? routeParams.communityId : '';
    const conversationId = typeof routeParams.conversationId === 'string' ? routeParams.conversationId : '';
    const postId = typeof routeParams.postId === 'string' ? routeParams.postId : '';
    const profileId = typeof routeParams.profileId === 'string' ? routeParams.profileId : '';
    if (conversationId) { setSelectedChat(conversationId); setActiveTab('Chats'); }
    if (postId) { setSelectedPostId(postId); setActiveTab('Home'); }
    if (profileId) { supabase.from('profiles').select('id,username,display_name,avatar_url,bio,role_label').eq('id',profileId).maybeSingle().then(({data}) => { if (data) { setViewProfile(data as Profile); setActiveTab('Profile'); } }); }
    if (invite) {
      redeemCommunityInvite(invite).then(async () => {
        setActiveTab('Communities'); setCommunityScope('Joined');
        setCommunityItems(await loadCommunities(session.user.id, '', 'Joined'));
        Alert.alert('Community joined', 'You now have access to the invited community.');
        router.replace('/');
      }).catch(error => Alert.alert('Invite unavailable', error instanceof Error ? error.message : 'This invite link cannot be used.'));
    } else if (communityId) {
      loadCommunities(session.user.id, communityId, 'Joined').then(items => {
        const community = items.find(item => item.id === communityId);
        if (!community) {
          Alert.alert('Community unavailable', 'This community link is invalid or the community is no longer available.');
          return;
        }
        setCommunityItems(items);
        setCommunityQuery(community.name);
        setCommunityScope('Discover');
        setActiveTab('Communities');
      }).catch(error => Alert.alert('Community unavailable', error instanceof Error ? error.message : 'Could not open this community.'));
    }
  }, [session?.user.id, routeParams.communityInvite, routeParams.communityId, routeParams.conversationId, routeParams.postId, routeParams.profileId]);

  useEffect(() => {
    const userId = session?.user.id;
    if (!userId || activeTab !== 'Create') return;
    let active = true;
    draftHydrated.current = false;
    readCachedValue<{
      content: string; category: string; audience: string; pollOpen: boolean;
      pollQuestion: string; pollOptions: string[];
    }>('post-draft:' + userId).then(saved => {
      if (!active) return;
      if (saved && !draftRef.current.trim()) {
        draftRef.current = saved.content ?? '';
        setDraft(saved.content ?? '');
        setPostCategory(saved.category ?? 'General');
        setAudience(saved.audience ?? 'Everyone');
        setPollOpen(!!saved.pollOpen);
        setPollQuestion(saved.pollQuestion ?? '');
        setPollOptions(saved.pollOptions ?? ['', '']);
      }
      setDraftSaved(!!saved);
      draftHydrated.current = true;
    }).catch(() => { draftHydrated.current = true; });
    return () => { active = false; };
  }, [session?.user.id, activeTab]);

  useEffect(() => {
    const userId = session?.user.id;
    if (!userId || activeTab !== 'Create' || !draftHydrated.current) return;
    const hasContent = !!(draft.trim() || pollQuestion.trim() || photoUri || voiceUri);
    const timer = setTimeout(() => {
      if (!hasContent) {
        void cacheValue('post-draft:' + userId, null).then(() => setDraftSaved(false)).catch(() => undefined);
        return;
      }
      void cacheValue('post-draft:' + userId, {
        content: draft, category: postCategory, audience, pollOpen,
        pollQuestion, pollOptions, savedAt: new Date().toISOString(),
      }).then(() => setDraftSaved(true)).catch(() => setDraftSaved(false));
    }, 650);
    return () => clearTimeout(timer);
  }, [session?.user.id, activeTab, draft, postCategory, audience, pollOpen, pollQuestion, pollOptions, photoUri, voiceUri]);

  useEffect(() => {
    const userId = session?.user.id;
    if (!userId || (activeTab !== 'Chats' && activeTab !== 'Home')) return;
    let active = true;
    setChatLoading(true);
    setChatError('');
    const refresh = async () => {
      try {
        const items = await loadConversations(userId);
        if (active) setChatItems(items);
        void cacheValue('inbox:' + userId, items).catch(() => undefined);
      } catch (error) {
        const cached = await readCachedValue<ConversationSummary[]>('inbox:' + userId).catch(() => null);
        if (active && cached) setChatItems(cached);
        if (active) setChatError(cached ? 'Showing saved conversations. Reconnect to sync.' : error instanceof Error ? error.message : 'Chats could not be loaded.');
      } finally {
        if (active) setChatLoading(false);
      }
    };
    void refresh();
    const unsubscribe = subscribeToInbox(() => { void refresh(); });
    return () => { active = false; unsubscribe(); };
  }, [session?.user.id, activeTab, chatReloadKey]);

  useEffect(() => {
    const userId = session?.user.id;
    if (!userId || activeTab !== 'Communities') return;
    let active = true;
    setCommunityLoading(true);
    setCommunityError('');
    isPlatformAdmin().then(value => { if (active) setCommunityIsAdmin(value); }).catch(error => console.warn('Platform admin status unavailable:', error));
    loadCommunities(userId, communityQuery, communityScope)
      .then(items => { if (active) setCommunityItems(items); })
      .catch(error => { if (active) setCommunityError(error instanceof Error ? error.message : 'Communities could not be loaded.'); })
      .finally(() => { if (active) setCommunityLoading(false); });
    return () => { active = false; };
  }, [session?.user.id, activeTab, communityQuery, communityScope]);

  useEffect(() => {
    const userId = session?.user.id;
    if (!userId || !selectedChat || activeTab !== 'Chats') return;
    let active = true;
    setChatHasMore(false);
    setChatTypingIds([]);
    loadMessages(selectedChat)
      .then(async messages => {
        const queued = await listQueuedMessages(session.user.id, selectedChat);
        const pending: ChatMessage[] = queued.map(item => {
          const payload = JSON.parse(item.payload) as { body?: string; type?: ChatMessage['type']; media?: ChatMessage['media']; replyToId?: string | null };
          return {
            id: 'local-' + item.client_message_id, conversationId: selectedChat,
            clientMessageId: item.client_message_id, senderId: userId, senderName: 'You',
            senderAvatar: null, body: payload.body ?? '', type: payload.type ?? 'text',
            media: payload.media ?? [], replyToId: payload.replyToId ?? null,
            createdAt: new Date().toISOString(), editedAt: null, deletedAt: null,
            status: 'failed', readAt: null,
          };
        });
        const merged = [...messages, ...pending.filter(item => !messages.some(message => message.clientMessageId === item.clientMessageId))];
        if (active) {
          setChatMessages(current => ({ ...current, [selectedChat]: merged }));
          setChatHasMore(messages.length === 50);
        }
        void cacheValue('messages:' + session.user.id + ':' + selectedChat, merged).catch(() => undefined);
      })
      .catch(async error => {
        const cached = await readCachedValue<ChatMessage[]>('messages:' + session.user.id + ':' + selectedChat).catch(() => null);
        if (active && cached) {
          setChatMessages(current => ({ ...current, [selectedChat]: cached }));
          setChatHasMore(cached.length >= 50);
        }
        if (active) setChatError(cached ? 'Showing saved messages. Reconnect to sync.' : error instanceof Error ? error.message : 'Messages could not be loaded.');
      });
    void markConversationRead(selectedChat).then(() => loadConversations(userId).then(setChatItems)).catch(error => console.warn('Read receipt update failed:', error));
    const unsubscribe = subscribeToConversation(selectedChat, message => {
      if (!active) return;
      setChatMessages(current => {
        const existing = current[selectedChat] ?? [];
        const matchIndex = existing.findIndex(item => item.id === message.id || item.clientMessageId === message.clientMessageId);
        const updated = [...existing];
        if (matchIndex >= 0) updated[matchIndex] = message;
        else updated.push(message);
        void cacheValue('messages:' + userId + ':' + selectedChat, updated).catch(() => undefined);
        return { ...current, [selectedChat]: updated };
      });
      void markConversationRead(selectedChat).catch(() => undefined);
    }, ids => { if (active) setChatTypingIds(ids.filter(id => id !== userId)); });
    return () => {
      active = false; unsubscribe();
      if (typingTimeout.current) clearTimeout(typingTimeout.current);
      lastTypingUpdate.current = 0;
      void setTypingState(selectedChat, userId, false).catch(() => undefined);
    };
  }, [session?.user.id, selectedChat, activeTab]);

  useEffect(() => {
    if (!recorderState.isRecording || typeof recorderState.metering !== 'number') return;
    const normalized = Math.max(4, Math.min(22, Math.round(((recorderState.metering + 60) / 60) * 22)));
    setChatWaveform(current => [...current.slice(-35), normalized]);
  }, [recorderState.isRecording, recorderState.metering]);



  useEffect(() => {
    if (!session?.user.id) return;
    void registerPushToken().catch(error => console.warn('Push registration unavailable:', error));
    const handlePushData = (data: Record<string, unknown>) => {
      const conversationId = typeof data.conversationId === 'string' ? data.conversationId : '';
      const postId = typeof data.postId === 'string' ? data.postId : '';
      const communityId = typeof data.communityId === 'string' ? data.communityId : '';
      const profileId = typeof data.profileId === 'string' ? data.profileId : '';
      const kind = typeof data.kind === 'string' ? data.kind : '';
      if (conversationId) {
        setSelectedChat(conversationId);
        setActiveTab('Chats');
      } else if (postId) {
        setSelectedPostId(postId);
        setActiveTab('Home');
      } else if (communityId) {
        setCommunityScope('Joined');
        setActiveTab('Communities');
        if (kind === 'community_request' && session?.user.id) {
          void loadCommunities(session.user.id).then(items => {
            setCommunityItems(items);
            const community = items.find(item => item.id === communityId);
            if (community) setRequestsCommunity(community);
          }).catch(error => console.warn('Community request deep link failed:',error));
        }
      } else if (profileId) {
        void supabase.from('profiles').select('id,username,display_name,avatar_url,bio,role_label').eq('id',profileId).maybeSingle()
          .then(({data}) => { if (data) { setViewProfile(data as Profile); setActiveTab('Profile'); } });
      }
    };
    const subscription = subscribeToPushInteractions(handlePushData);
    void getLastPushInteraction().then(data => { if (data) handlePushData(data); })
      .catch(error => console.warn('Could not read launch notification:', error));
    return () => subscription.remove();
  }, [session?.user.id]);

  useEffect(() => {
    const userId = session?.user.id;
    if (!userId) return;
    let active = true;
    const refresh = async () => {
      try {
        const items = await loadNotifications();
        if (active) setNotifications(items);
        if (active) setNotificationsError('');
      } catch (error) {
        if (active) setNotificationsError(error instanceof Error ? error.message : 'Notifications could not be loaded.');
      }
    };
    if (activeTab === 'Home' || activeTab === 'Notifications') {
      setNotificationsLoading(true);
      void refresh().finally(() => { if (active) setNotificationsLoading(false); });
    }
    const unsubscribe = subscribeToNotifications(userId, () => { void refresh(); });
    return () => { active = false; unsubscribe(); };
  }, [session?.user.id, activeTab]);

  useEffect(() => {
    if (!session?.user.id) { setSavedPostIds(new Set()); return; }
    let active = true;
    loadSavedPostIds().then(ids => { if (active) setSavedPostIds(ids); }).catch(error => console.warn('Saved posts could not be loaded:', error));
    return () => { active = false; };
  }, [session?.user.id]);

  const toggleSavePost = async (post: Post) => {
    if (!session?.user.id || savingPostIds[String(post.id)]) return;
    const key = String(post.id);
    const wasSaved = savedPostIds.has(key);
    setSavedPostIds(current => { const next = new Set(current); if (wasSaved) next.delete(key); else next.add(key); return next; });
    setSavingPostIds(current => ({ ...current, [key]: true }));
    try { await savePost(key, !wasSaved); }
    catch (error) {
      setSavedPostIds(current => { const next = new Set(current); if (wasSaved) next.add(key); else next.delete(key); return next; });
      Alert.alert('Could not save post', error instanceof Error ? error.message : 'Please try again.');
    } finally { setSavingPostIds(current => ({ ...current, [key]: false })); }
  };

  const reportPost = (post: Post) => {
    Alert.alert('Report post', 'Choose the reason that best describes this post.', [
      { text: 'Spam', onPress: () => void reportContent({ targetType: 'post', targetId: String(post.id), reason: 'spam' }).then(() => Alert.alert('Report received', 'Thank you. The report has been submitted.')).catch(error => Alert.alert('Report failed', error.message)) },
      { text: 'Harassment', onPress: () => void reportContent({ targetType: 'post', targetId: String(post.id), reason: 'harassment' }).then(() => Alert.alert('Report received', 'Thank you. The report has been submitted.')).catch(error => Alert.alert('Report failed', error.message)) },
      { text: 'Hate or violence', onPress: () => void reportContent({ targetType: 'post', targetId: String(post.id), reason: 'hate' }).then(() => Alert.alert('Report received', 'Thank you. The report has been submitted.')).catch(error => Alert.alert('Report failed', error.message)) },
      { text: 'Cancel', style: 'cancel' },
    ]);
  };

  const removeOwnPost = async (post: Post) => {
    if (!session?.user.id || post.userId !== session.user.id) return;
    try {
      await deletePost(post.id, session.user.id);
      setPosts(current => current.filter(item => String(item.id) !== String(post.id)));
      setProfilePosts(current => current.filter(item => String(item.id) !== String(post.id)));
      setProfileStats(current => current ? { ...current, posts: Math.max(0, current.posts - 1) } : current);
      setPolls(current => { const next = { ...current }; delete next[String(post.id)]; return next; });
      setSelectedPostId(current => String(current) === String(post.id) ? null : current);
      Alert.alert('Post deleted', 'Your post has been removed.');
    } catch (error) {
      Alert.alert('Could not delete post', error instanceof Error ? error.message : 'Please try again.');
    }
  };

  const openPostEditor = (post: Post) => {
    setEditingPost(post);
    setEditPostContent(post.content);
    setEditPostTag(post.tag || 'Gist');
  };

  const savePostEdit = async () => {
    if (!editingPost || !session?.user.id || editPostBusy) return;
    setEditPostBusy(true);
    try {
      const updated = await updatePost(editingPost.id, session.user.id, editPostContent, editPostTag);
      const applyUpdate = (items: Post[]) => items.map(item =>
        String(item.id) === String(editingPost.id)
          ? { ...item, content: updated.content, tag: updated.tag || item.tag }
          : item
      );
      setPosts(applyUpdate);
      setProfilePosts(applyUpdate);
      setEditingPost(null);
      Alert.alert('Post updated', 'Your changes have been saved.');
    } catch (error) {
      Alert.alert('Could not update post', error instanceof Error ? error.message : 'Please try again.');
    } finally {
      setEditPostBusy(false);
    }
  };

  const applyRecommendationFeedback = async (post: Post, feedback: 'not_interested' | 'show_less' | 'show_more') => {
    if (!session?.user.id) return;
    try {
      await setRecommendationFeedback(String(post.id), session.user.id, feedback);
      if (feedback === 'not_interested') {
        setPosts(current => current.filter(item => String(item.id) !== String(post.id)));
        Alert.alert('Recommendation updated', 'This post will no longer appear in your recommendations.');
      } else {
        Alert.alert('Recommendation updated', feedback === 'show_more'
          ? 'LOOP will look for more posts like this.'
          : 'LOOP will reduce similar recommendations.');
      }
    } catch (error) {
      Alert.alert('Could not update recommendations', error instanceof Error ? error.message : 'Please try again.');
    }
  };

  const showPostOptions = (post: Post) => {
    const ownPost = !!session?.user.id && post.userId === session.user.id;
    Alert.alert('Post options', 'Choose an action.', [
      ...(ownPost ? [{ text: 'Edit post', onPress: () => openPostEditor(post) }] : []),
      ...(!ownPost ? [{ text: 'Show more like this', onPress: () => void applyRecommendationFeedback(post, 'show_more') }] : []),
      ...(!ownPost ? [{ text: 'Show less like this', onPress: () => void applyRecommendationFeedback(post, 'show_less') }] : []),
      ...(!ownPost ? [{ text: 'Not interested', onPress: () => void applyRecommendationFeedback(post, 'not_interested') }] : []),
      ...(ownPost ? [{ text: 'Delete post', style: 'destructive' as const, onPress: () => Alert.alert('Delete this post?', 'This permanently removes the post and its attached media.', [
        { text: 'Cancel', style: 'cancel' as const },
        { text: 'Delete', style: 'destructive' as const, onPress: () => void removeOwnPost(post) },
      ]) }] : []),
      { text: 'Report post', onPress: () => reportPost(post) },
      ...(!ownPost ? [{ text: 'Mute author', onPress: () => Alert.alert('Mute this account?', 'Their posts will be hidden from your feed.', [
        { text: 'Cancel', style: 'cancel' as const },
        { text: 'Mute', style: 'destructive' as const, onPress: () => void setMuted(post.userId, true).then(() => setPosts(current => current.filter(item => item.userId !== post.userId))).catch(error => Alert.alert('Mute failed', error.message)) },
      ]) }] : []),
      ...(!ownPost ? [{ text: 'Block author', style: 'destructive' as const, onPress: () => Alert.alert('Block this account?', 'They will no longer be able to interact with you or appear in your feed.', [
        { text: 'Cancel', style: 'cancel' as const },
        { text: 'Block', style: 'destructive' as const, onPress: () => void setBlocked(post.userId, true).then(() => setPosts(current => current.filter(item => item.userId !== post.userId))).catch(error => Alert.alert('Block failed', error.message)) },
      ]) }] : []),
      { text: 'Cancel', style: 'cancel' },
    ]);
  };

  const showUserOptions = (userProfile: Profile) => {
    Alert.alert('Account options', 'Choose how to manage this account.', [
      { text: 'Report account', onPress: () => Alert.alert('Report account', 'Choose a reason.', [
        { text: 'Impersonation', onPress: () => void reportContent({ targetType: 'profile', targetId: userProfile.id, reason: 'impersonation' }).then(() => Alert.alert('Report received', 'Thank you.')).catch(error => Alert.alert('Report failed', error.message)) },
        { text: 'Harassment', onPress: () => void reportContent({ targetType: 'profile', targetId: userProfile.id, reason: 'harassment' }).then(() => Alert.alert('Report received', 'Thank you.')).catch(error => Alert.alert('Report failed', error.message)) },
        { text: 'Cancel', style: 'cancel' },
      ]) },
      { text: 'Mute account', onPress: () => void setMuted(userProfile.id, true).then(() => { setViewProfile(null); setActiveTab('Home'); setPosts(current => current.filter(post => post.userId !== userProfile.id)); }).catch(error => Alert.alert('Mute failed', error.message)) },
      { text: 'Block account', style: 'destructive', onPress: () => Alert.alert('Block account?', 'This account will no longer appear in your feed or be able to interact with you.', [
        { text: 'Cancel', style: 'cancel' },
        { text: 'Block', style: 'destructive', onPress: () => void setBlocked(userProfile.id, true).then(() => { setViewProfile(null); setActiveTab('Home'); setPosts(current => current.filter(post => post.userId !== userProfile.id)); }).catch(error => Alert.alert('Block failed', error.message)) },
      ]) },
      { text: 'Cancel', style: 'cancel' },
    ]);
  };

  const shareRepost = (post: Post) => {
    setQuotePost(post);
    setQuoteDraft('');
  };

  const publishRepost = async () => {
    if (!quotePost || quoteBusy) return;
    setQuoteBusy(true);
    try {
      await repostPost(String(quotePost.id), quoteDraft);
      setQuotePost(null);
      setQuoteDraft('');
      Alert.alert(quoteDraft.trim() ? 'Quote posted' : 'Reposted', 'This post has been added to your profile.');
    } catch (error) { Alert.alert('Repost failed', error instanceof Error ? error.message : 'Please try again.'); }
    finally { setQuoteBusy(false); }
  };

  const pollPostIds = useMemo(() => posts.map(post => String(post.id)),[posts]);
  useEffect(() => {
    if (!pollPostIds.length) { setPolls({}); return; }
    let active = true;
    loadPolls(pollPostIds).then(result => { if (active) setPolls(result); }).catch(error => console.warn('Polls could not be loaded:', error));
    return () => { active = false; };
  }, [pollPostIds]);

  const voteInPoll = async (postId: string, optionId: string) => {
    if (pollVoting[postId]) return;
    const previous = polls[postId];
    if (!previous || previous.closed) return;
    setPollVoting(current => ({ ...current, [postId]: true }));
    setPolls(current => {
      const poll = current[postId];
      if (!poll) return current;
      const options = poll.options.map(option => ({
        ...option,
        votes: option.votes + (option.id === optionId ? 1 : 0) - (option.selected ? 1 : 0),
        selected: option.id === optionId,
      }));
      return { ...current, [postId]: { ...poll, options, totalVotes: poll.totalVotes + (poll.votedOptionId ? 0 : 1), votedOptionId: optionId } };
    });
    try {
      await voteOnPoll(postId, optionId);
      const fresh = await loadPolls([postId]);
      setPolls(current => ({ ...current, ...fresh }));
    } catch (error) {
      setPolls(current => ({ ...current, [postId]: previous }));
      Alert.alert('Vote not saved', error instanceof Error ? error.message : 'Please try again.');
    } finally { setPollVoting(current => ({ ...current, [postId]: false })); }
  };

  const chooseAccentTheme = async (value: AccentTheme) => {
    try {
      await setAccentTheme(value);
    } catch (error) {
      console.warn('Accent theme could not be saved:', error);
      Alert.alert('Theme not saved', 'The colour changed on this screen, but your account preference could not be saved. Please try again.');
    }
  };

  const chooseFontTheme = async (value: FontTheme) => {
    try {
      await setFontTheme(value);
    } catch (error) {
      console.warn('Font preference could not be saved:', error);
      Alert.alert('Font not saved', 'The font changed on this screen, but your account preference could not be saved. Please try again.');
    }
  };

  const chooseAppearance = async (value: 'light' | 'dark' | 'system') => {
    try {
      await setAppearanceMode(value);
    } catch (error) {
      console.warn('Appearance preference could not be saved:', error);
      Alert.alert('Theme not saved', 'Your appearance changed on this device, but the account preference could not be saved. Please try again.');
    }
  };

  const [profile, setProfile] = useState<ProfileRecord | null>(null);
  const [profileStatus, setProfileStatus] = useState<ProfileStatus>('loading');
  const [profileReloadKey, setProfileReloadKey] = useState(0);
  const [viewProfile, setViewProfile] = useState<Profile | null>(null);
  const [profileStats, setProfileStats] = useState<ProfileStats | null>(null);
  const [creatorAnalytics, setCreatorAnalytics] = useState<CreatorAnalytics | null>(null);
  const [creatorAnalyticsLoading, setCreatorAnalyticsLoading] = useState(false);
  const [creatorAnalyticsError, setCreatorAnalyticsError] = useState('');
  const [profileStatsLoading, setProfileStatsLoading] = useState(false);
  const [profilePosts, setProfilePosts] = useState<Post[]>([]);
  const [profileContentLoading, setProfileContentLoading] = useState(false);
  const [profileContentError, setProfileContentError] = useState('');
  const [profileStatsError, setProfileStatsError] = useState('');
  const [profileStatsReloadKey, setProfileStatsReloadKey] = useState(0);
  const [followBusy, setFollowBusy] = useState(false);
  const [editProfileOpen, setEditProfileOpen] = useState(false);
  const [editDisplayName, setEditDisplayName] = useState('');
  const [editUsername, setEditUsername] = useState('');
  const [editBio, setEditBio] = useState('');
  const [editRoleLabel, setEditRoleLabel] = useState('');
  const [editAvatarUri, setEditAvatarUri] = useState<string | null>(null);
  const [profileSaving, setProfileSaving] = useState(false);
  const [postBusy, setPostBusy] = useState(false);

  const displayedProfile = viewProfile ?? profile;
  const followingFeed = activeFilter === 'Following';

  useEffect(() => {
    const userId = session?.user.id;
    if (!userId || profileStatus !== 'populated') return;
    let active = true;
    isOnboardingCompleted(userId).then(completed => {
      if (active && !completed) setInterestOnboardingOpen(true);
    }).catch(error => console.warn('Interest onboarding check failed:', error));
    return () => { active = false; };
  }, [session?.user.id, profileStatus]);


  const performSignOut = async () => {
    if (signOutInProgress.current) return;
    signOutInProgress.current = true;
    setSigningOut(true);
    setSignOutError('');
    try {
      await signOut();
      setShowSettings(false);
    } catch (error) {
      setSignOutError(error instanceof Error ? error.message : 'Please try again.');
    } finally {
      signOutInProgress.current = false;
      setSigningOut(false);
    }
  };

  const confirmSignOut = () => {
    setSignOutError('');
    if (Platform.OS === 'web') {
      if (globalThis.confirm('Are you sure you want to sign out?')) {
        void performSignOut();
      }
      return;
    }

    Alert.alert('Sign out?', 'Are you sure you want to sign out of LOOP?', [
      { text: 'Cancel', style: 'cancel' },
      { text: 'Sign out', style: 'destructive', onPress: () => void performSignOut() },
    ]);
  };

  const deleteAccount = async () => {
    if (deleteAccountConfirmation.trim() !== 'DELETE') {
      setDeleteAccountError('Type DELETE exactly to confirm account deletion.');
      return;
    }
    if (!session?.user?.id || !session.user.email || !deleteAccountPassword || deletingAccount) {
      setDeleteAccountError('Enter your current password to verify your identity.');
      return;
    }

    setDeletingAccount(true);
    setDeleteAccountError('');
    try {
      const { error: reauthenticationError } = await supabase.auth.signInWithPassword({
        email: session.user.email,
        password: deleteAccountPassword,
      });
      if (reauthenticationError) throw new Error('Password confirmation failed. Check your password and try again.');

      const { error } = await supabase.functions.invoke('delete-account', {
        body: { confirmation: 'DELETE' },
      });
      if (error) throw error;

      setDeleteAccountOpen(false);
      setDeleteAccountPassword('');
      await supabase.auth.signOut({ scope: 'local' }).catch(() => undefined);
      router.replace('/(auth)/sign-in');
    } catch (error) {
      setDeleteAccountError(error instanceof Error ? error.message : 'Account deletion failed. Please contact privacy support.');
    } finally {
      setDeletingAccount(false);
    }
  };

  const openPrivacyPreferences = async () => {
    setPrivacyPreferencesOpen(true);
    setPrivacyPreferencesLoading(true);
    setPrivacyPreferencesError('');
    setPrivacyPreferencesSaved(false);

    try {
      if (!session?.user?.id) throw new Error('Sign in again to manage your privacy preferences.');
      const { data, error } = await supabase
        .from('user_privacy_preferences')
        .select('analytics_enabled, personalization_enabled, marketing_enabled')
        .eq('user_id', session.user.id)
        .maybeSingle();

      if (error) throw error;
      setPrivacyPreferences(data ?? {
        analytics_enabled: false,
        personalization_enabled: false,
        marketing_enabled: false,
      });
    } catch (error) {
      setPrivacyPreferencesError(error instanceof Error ? error.message : 'Privacy preferences could not be loaded.');
    } finally {
      setPrivacyPreferencesLoading(false);
    }
  };

  const savePrivacyPreferences = async () => {
    if (!session?.user?.id || privacyPreferencesSaving) return;
    setPrivacyPreferencesSaving(true);
    setPrivacyPreferencesError('');
    setPrivacyPreferencesSaved(false);

    try {
      const { error } = await supabase.rpc('save_my_privacy_preferences', {
        p_analytics_enabled: privacyPreferences.analytics_enabled,
        p_personalization_enabled: privacyPreferences.personalization_enabled,
        p_marketing_enabled: privacyPreferences.marketing_enabled,
        p_policy_version: PRIVACY_POLICY_VERSION,
      });
      if (error) throw error;
      setPrivacyPreferencesSaved(true);
      setFeedReloadKey(current => current + 1);
    } catch (error) {
      setPrivacyPreferencesError(error instanceof Error ? error.message : 'Privacy preferences could not be saved.');
    } finally {
      setPrivacyPreferencesSaving(false);
    }
  };

  const openNotificationPreferences = async () => {
    setNotificationPreferencesOpen(true);
    setNotificationPreferencesLoading(true);
    setNotificationPreferencesError('');
    setNotificationPreferencesSaved(false);
    try {
      setNotificationPreferences(await loadNotificationPreferences());
    } catch (error) {
      setNotificationPreferencesError(error instanceof Error ? error.message : 'Notification preferences could not be loaded.');
    } finally {
      setNotificationPreferencesLoading(false);
    }
  };

  const saveMyNotificationPreferences = async () => {
    if (notificationPreferencesSaving) return;
    setNotificationPreferencesSaving(true);
    setNotificationPreferencesError('');
    setNotificationPreferencesSaved(false);
    try {
      await saveNotificationPreferences(notificationPreferences);
      setNotificationPreferencesSaved(true);
    } catch (error) {
      setNotificationPreferencesError(error instanceof Error ? error.message : 'Notification preferences could not be saved.');
    } finally {
      setNotificationPreferencesSaving(false);
    }
  };

  const loadMorePosts = async () => {
    if (!session?.user.id || !feedCursor || feedMoreBusy.current) return;
    feedMoreBusy.current = true;
    const requestId = feedRequestId.current;
    setFeedLoadingMore(true);
    setFeedError('');
    try {
      const page = await loadFeedPage(
        session.user.id,
        activeFilter === 'Following',
        feedCursor,
        FEED_PAGE_SIZE,
        activeFilter === 'Gist' ? 'Gist' : null,
        activeFilter === 'For you',
        activeFilter === 'Trending'
      );
      if (requestId !== feedRequestId.current) return;
      setPosts(current => {
        const existing = new Set(current.map(post => post.id));
        return [...current, ...page.posts.filter(post => !existing.has(post.id))];
      });
      setFeedCursor(page.nextCursor);
      setFeedHasMore(page.hasMore);
    } catch (error) {
      if (requestId !== feedRequestId.current) return;
      console.warn('Loading more feed posts failed:', error);
      setFeedError(error instanceof Error ? error.message : 'More posts could not be loaded.');
    } finally {
      feedMoreBusy.current = false;
      if (requestId === feedRequestId.current) setFeedLoadingMore(false);
    }
  };

  useEffect(() => {
    if (authLoading || !session?.user.id) return;

    const requestId = ++feedRequestId.current;
    setFeedLoading(true);
    setFeedError('');
    setFeedHasMore(false);
    setFeedCursor(null);
    setFeedLoadingMore(false);
    feedMoreBusy.current = false;
    setPosts([]);

    const cacheKey = 'feed:' + session.user.id + ':' + activeFilter.toLowerCase().replace(/\s+/g, '-');
    void readCachedValue<FeedPage>(cacheKey).then(cached => {
      if (requestId !== feedRequestId.current || !cached) return;
      setPosts(cached.posts);
      setFeedCursor(cached.nextCursor);
      setFeedHasMore(cached.hasMore);
      setFeedLoading(false);
    }).catch(() => undefined);

    loadFeedPage(session.user.id, followingFeed, null, FEED_PAGE_SIZE, activeFilter === 'Gist' ? 'Gist' : null, activeFilter === 'For you', activeFilter === 'Trending')
      .then(page => {
        if (requestId !== feedRequestId.current) return;
        setPosts(page.posts);
        setFeedCursor(page.nextCursor);
        setFeedHasMore(page.hasMore);
        void cacheValue(cacheKey, page).catch(() => undefined);
      })
      .catch(async error => {
        if (requestId !== feedRequestId.current) return;
        const cached = await readCachedValue<FeedPage>(cacheKey).catch(() => null);
        if (cached) {
          setPosts(cached.posts);
          setFeedCursor(cached.nextCursor);
          setFeedHasMore(cached.hasMore);
          setFeedError('Showing saved posts. Reconnect to refresh your feed.');
        } else {
          console.warn('Feed loading failed:', error);
          setFeedError(error instanceof Error ? error.message : 'The feed could not be loaded.');
        }
      })
      .finally(() => {
        if (requestId === feedRequestId.current) setFeedLoading(false);
      });

    return () => {
      feedRequestId.current += 1;
    };
  }, [session?.user.id, authLoading, followingFeed, activeFilter, feedReloadKey]);

  useEffect(() => {
    if (activeTab !== 'Profile' || !session?.user.id || !displayedProfile?.id) return;
    let active = true;
    setProfileStatsLoading(true);
    setProfileStatsError('');
    setProfileStats(null);
    loadProfileStats(displayedProfile.id, session.user.id)
      .then(stats => {
        if (active) setProfileStats(stats);
      })
      .catch(error => {
        if (!active) return;
        console.warn('Profile social stats loading failed:', error);
        setProfileStatsError(error instanceof Error ? error.message : 'Profile counts could not be loaded.');
      })
      .finally(() => {
        if (active) setProfileStatsLoading(false);
      });
    return () => {
      active = false;
    };
  }, [activeTab, displayedProfile?.id, session?.user.id, profileStatsReloadKey]);

  useEffect(() => {
    const userId = session?.user.id;
    if (activeTab !== 'Profile' || !userId || displayedProfile?.id !== userId) {
      setCreatorAnalytics(null);
      return;
    }
    let active = true;
    setCreatorAnalyticsLoading(true);
    setCreatorAnalyticsError('');
    loadCreatorAnalytics(userId)
      .then(result => { if (active) setCreatorAnalytics(result); })
      .catch(error => {
        if (!active) return;
        console.warn('Creator analytics loading failed:', error);
        setCreatorAnalyticsError(error instanceof Error ? error.message : 'Analytics could not be loaded.');
      })
      .finally(() => { if (active) setCreatorAnalyticsLoading(false); });
    return () => { active = false; };
  }, [activeTab, displayedProfile?.id, session?.user.id, profileStatsReloadKey]);

  useEffect(() => {
    if (activeTab !== 'Profile' || !session?.user.id || !displayedProfile?.id) return;
    let active = true;
    setProfileContentLoading(true);
    setProfileContentError('');
    const load = async () => {
      try {
        if (profileTab === 'Saved' && displayedProfile.id === session.user.id) {
          const items = await loadSavedPosts(session.user.id);
          if (active) setProfilePosts(items);
        } else {
          const items = await loadProfilePosts(displayedProfile.id, session.user.id, profileTab === 'Media');
          if (active) setProfilePosts(items);
        }
      } catch (error) {
        if (active) setProfileContentError(error instanceof Error ? error.message : 'Profile content could not be loaded.');
      } finally { if (active) setProfileContentLoading(false); }
    };
    void load();
    return () => { active = false; };
  }, [activeTab, displayedProfile?.id, session?.user.id, profileTab]);

  useEffect(() => {
    if (selectedPostId === null || !session?.user.id) return;
    const requestId = ++commentsRequestId.current;
    const key = String(selectedPostId);
    setCommentsLoading(true);
    setCommentsError('');
    loadComments(selectedPostId, session.user.id)
      .then(thread => {
        if (requestId !== commentsRequestId.current) return;
        setComments(current => ({ ...current, [key]: thread }));
      })
      .catch(error => {
        if (requestId !== commentsRequestId.current) return;
        console.warn('Comment loading failed:', error);
        setCommentsError(error instanceof Error ? error.message : 'Comments could not be loaded.');
      })
      .finally(() => {
        if (requestId === commentsRequestId.current) setCommentsLoading(false);
      });
    return () => {
      commentsRequestId.current += 1;
    };
  }, [selectedPostId, commentsReloadKey]);

  useEffect(() => {
    let active = true;

    const loadProfile = async () => {
      if (authLoading) return;

      if (!session?.user?.id) {
        if (active) {
          setProfile(null);
          setProfileStatus('empty');
        }
        return;
      }

      if (active) setProfileStatus('loading');

      try {
        const profileResult = await supabase
          .from('profiles')
          .select('id, username, display_name, avatar_url, bio, role_label')
          .eq('id', session.user.id)
          .maybeSingle();

        if (!active) return;

        if (profileResult.error) throw profileResult.error;

        setProfile(profileResult.data as ProfileRecord | null);
        setProfileStatus(profileResult.data ? 'populated' : 'empty');
      } catch (error) {
        if (!active) return;
        console.warn('Profile loading failed:', error);
        setProfileStatus('offline');
      }
    };

    loadProfile();
    return () => { active = false; };
  }, [session?.user?.id, authLoading, profileReloadKey]);

  const openProfileEditor = () => {
    setEditDisplayName(profile?.display_name ?? '');
    setEditUsername(profile?.username ?? '');
    setEditBio(profile?.bio ?? '');
    setEditRoleLabel(profile?.role_label ?? '');
    setEditAvatarUri(null);
    setEditProfileOpen(true);
  };

  const shareProfile = async (target: Profile | null | undefined) => {
    if (!target?.id) return;
    const profileUrl = ExpoLinking.createURL('/', { queryParams: { profileId: target.id } });
    try {
      await Share.share({
        message: `View ${target.display_name || target.username}'s profile on LOOP: ${profileUrl}`,
        url: profileUrl,
      });
    } catch (error) {
      Alert.alert('Profile sharing unavailable', error instanceof Error ? error.message : 'The profile link could not be shared.');
    }
  };

  const saveProfile = async () => {
    if (!session?.user?.id) {
      Alert.alert('Sign in required', 'Sign in to create or edit your profile.');
      return;
    }

    const displayName = editDisplayName.trim();
    const username = editUsername.trim().toLowerCase();
    const bio = editBio.trim();
    const roleLabel = editRoleLabel.trim();
    if (bio.length > 280 || roleLabel.length > 60) {
      Alert.alert('Profile text too long', 'Bio is limited to 280 characters and role to 60 characters.');
      return;
    }

    if (displayName.length < 1 || displayName.length > 60) {
      Alert.alert('Invalid name', 'Your display name must be between 1 and 60 characters.');
      return;
    }

    if (!/^[a-z0-9_]{3,24}$/.test(username)) {
      Alert.alert('Invalid username', 'Use 3–24 characters: lowercase letters, numbers, and underscores.');
      return;
    }

    setProfileSaving(true);
    try {
      const uploadedAvatar = editAvatarUri ? await uploadProfileAvatar(editAvatarUri) : null;
      const values = {
        id: session.user.id,
        display_name: displayName,
        username,
        bio,
        role_label: roleLabel,
        ...(uploadedAvatar ? { avatar_url: uploadedAvatar.url } : {}),
      };
      const updateValues = {
        display_name: displayName,
        username,
        bio,
        role_label: roleLabel,
        ...(uploadedAvatar ? { avatar_url: uploadedAvatar.url } : {}),
      };

      const result = profile
        ? await supabase.from('profiles').update(updateValues).eq('id', session.user.id)
        : await supabase.from('profiles').insert(values);

      if (result.error) {
        if (result.error.code === '23505') {
          throw new Error('That username is already taken. Choose another one.');
        }
        throw result.error;
      }

      const refreshed = await supabase
        .from('profiles')
        .select('id, username, display_name, avatar_url, bio, role_label')
        .eq('id', session.user.id)
        .single();

      if (refreshed.error) throw refreshed.error;

      setProfile(refreshed.data as ProfileRecord);
      setProfileStatus('populated');
      setEditProfileOpen(false);
      Alert.alert('Profile updated', 'Your profile changes have been saved.');
    } catch (error: any) {
      Alert.alert('Could not save profile', error?.message ?? 'Please try again.');
    } finally {
      setProfileSaving(false);
    }
  };

  const c = {
    ...themes[mode],
    primary: colors.primary,
    primaryAction: colors.primaryAction,
    tag: colors.skyTint,
    primaryTint: colors.primaryTint,
    tagText: colors.primary,
    sky: colors.sky,
    danger: colors.danger,
  };

  const shareAsText = async () => {
    if (!sharePost) return;
    await Share.share({
      message: `${sharePost.content}\n\n— ${sharePost.author}\n\nLOOP — Stay in the loop.`,
      title: 'Share from LOOP',
    });
    setSharePost(null);
  };

  const shareAsImage = async () => {
    try {
      const uri = await shareCardRef.current?.capture?.();
      if (uri) {
        await Sharing.shareAsync(uri, {
          mimeType: 'image/png',
          dialogTitle: 'Share from LOOP',
        });
        setSharePost(null);
      }
    } catch (error) {
      console.warn('Could not share image:', error);
    }
  };

  const addComment = async (postId: string | number) => {
    if (!session?.user.id || busyCommentActions.current) return;
    const content = commentDraft.trim();
    if (!content) return;

    busyCommentActions.current = true;
    setCommentBusy(true);
    setCommentsError('');
    try {
      await createComment(postId, session.user.id, content, null, profile);
      setPosts(current => current.map(post => post.id === postId
        ? { ...post, commentCount: post.commentCount + 1 }
        : post));
      setCommentsReloadKey(value => value + 1);
      setCommentDraft('');
    } catch (error) {
      console.warn('Comment publishing failed:', error);
      setCommentsError(error instanceof Error ? error.message : 'The comment could not be sent.');
    } finally {
      busyCommentActions.current = false;
      setCommentBusy(false);
    }
  };

  const addReply = async (postId: string | number, commentId: string | number) => {
    if (!session?.user.id || busyCommentActions.current) return;
    const content = replyDraft.trim();
    if (!content) return;

    busyCommentActions.current = true;
    setCommentBusy(true);
    setCommentsError('');
    try {
      await createComment(postId, session.user.id, content, commentId, profile);
      setPosts(current => current.map(post => post.id === postId
        ? { ...post, commentCount: post.commentCount + 1 }
        : post));
      setCommentsReloadKey(value => value + 1);
      setReplyDraft('');
      setReplyingTo(null);
    } catch (error) {
      console.warn('Reply publishing failed:', error);
      setCommentsError(error instanceof Error ? error.message : 'The reply could not be sent.');
    } finally {
      busyCommentActions.current = false;
      setCommentBusy(false);
    }
  };

  const openComposer = () => {
    setComposerReturnTab(activeTab);
    setAudience('Everyone');
    setActiveTab('Create');
  };

  const closeComposer = () => {
    setActiveTab(composerReturnTab);
    setAudienceOpen(false);
  };

  const choosePhoto = async () => {
    try {
      const permission = await ImagePicker.requestMediaLibraryPermissionsAsync();
      if (!permission.granted) {
        Alert.alert('Permission needed', 'Allow photo access to attach images.');
        return;
      }
      const result = await ImagePicker.launchImageLibraryAsync({
        mediaTypes: ['images'],
        allowsMultipleSelection: true,
        selectionLimit: 10,
        allowsEditing: false,
        quality: 0.8,
      });
      const selected = !result.canceled ? (result.assets ?? []).filter(asset => !!asset.uri).slice(0, 10) : [];
      if (selected.length) {
        const first = selected[0];
        setPhotoUri(first.uri);
        setPhotoMimeType(first.mimeType ?? 'image/jpeg');
        setPhotoAspectRatio(first.width && first.height ? first.width / first.height : 1.5);
        setAdditionalPhotoAssets(selected.slice(1).map(asset => ({
          uri: asset.uri,
          mimeType: asset.mimeType ?? 'image/jpeg',
          aspectRatio: asset.width && asset.height ? asset.width / asset.height : 1.5,
        })));
      }
    } catch {
      Alert.alert('Photo unavailable', 'The photo picker could not be opened.');
    }
  };

  const removeComposerPhoto = (index: number) => {
    if (index === 0) {
      const [next, ...rest] = additionalPhotoAssets;
      if (next) {
        setPhotoUri(next.uri);
        setPhotoMimeType(next.mimeType);
        setPhotoAspectRatio(next.aspectRatio);
        setAdditionalPhotoAssets(rest);
      } else {
        setPhotoUri(null);
        setPhotoMimeType('image/jpeg');
        setPhotoAspectRatio(1.5);
      }
      return;
    }
    setAdditionalPhotoAssets(current => current.filter((_, itemIndex) => itemIndex !== index - 1));
  };

  const startVoice = async () => {
    try {
      const permission = await requestRecordingPermissionsAsync();
      if (!permission.granted) {
        Alert.alert('Permission needed', 'Allow microphone access to record a voice note.');
        return;
      }
      await setAudioModeAsync({
        allowsRecording: true,
        playsInSilentMode: true,
      });
      await recorder.prepareToRecordAsync();
      recorder.record();
    } catch {
      Alert.alert('Recording unavailable', 'The voice recorder could not start.');
    }
  };

  const stopVoice = async () => {
    try {
      await recorder.stop();
      setVoiceUri(recorder.uri ?? null);
      await setAudioModeAsync({ allowsRecording: false });
    } catch {
      Alert.alert('Recording error', 'The voice note could not be saved.');
    }
  };

  const publishPost = async () => {
    if (posting.current) return;
    if (!session) {
      Alert.alert(
        'Sign in required',
        'Sign in to publish to the LOOP community.'
      );
      return;
    }

    const content = draft.trim();
    const hasPoll = pollOpen && pollQuestion.trim().length > 0 && pollOptions.filter(option => option.trim()).length >= 2;
    if (content.length > 3000) {
      Alert.alert('Post length', 'Posts can contain up to 3000 characters.');
      return;
    }
    if (!content && !photoUri && !voiceUri && !hasPoll) {
      Alert.alert('Nothing to publish', 'Add text, an image, a voice note or a poll.');
      return;
    }
    if (pollOpen && !hasPoll) {
      Alert.alert('Poll incomplete', 'Add a question and at least two options.');
      return;
    }

    posting.current = true;
    setPostBusy(true);
    try {
      const media: { path: string; url: string; mimeType: string; kind: string; aspectRatio?: number }[] = [];
      if (photoUri) {
        const images = [
          { uri: photoUri, aspectRatio: photoAspectRatio, mimeType: photoMimeType },
          ...additionalPhotoAssets,
        ];
        const uploadedImages = await Promise.all(images.map(item => uploadPostImage(item.uri, item.aspectRatio, item.mimeType)));
        media.push(...uploadedImages.map(uploaded => ({ ...uploaded, kind: 'image' })));
      }
      if (voiceUri) {
        const uploaded = await uploadPostAudio(voiceUri);
        media.push({ ...uploaded, kind: 'audio' });
      }
      const poll = pollOpen ? { question: pollQuestion.trim(), options: pollOptions.map(option => option.trim()).filter(Boolean) } : null;
      const newPost = await createTextPost(content, postCategory, profile, { media, poll, audience: audience === 'Followers' ? 'followers' : 'everyone' });
      if (hasPoll) {
        const createdPolls = await loadPolls([String(newPost.id)]);
        setPolls(current => ({ ...current, ...createdPolls }));
      }
      if (activeFilter === 'For you') {
        setPosts(current => [newPost, ...current.filter(post => post.id !== newPost.id)]);
      } else {
        setActiveFilter('For you');
      }
      setProfileStats(current => current && newPost.userId === session.user.id
        ? { ...current, posts: current.posts + 1 }
        : current);
      setDraft('');
      draftRef.current = '';
      draftHydrated.current = true;
      setDraftSaved(false);
      void cacheValue('post-draft:' + session.user.id, null).catch(() => undefined);
      setPhotoUri(null);
      setPhotoMimeType('image/jpeg');
      setAdditionalPhotoAssets([]);
      setPhotoAspectRatio(1.5);
      setVoiceUri(null);
      setPollOpen(false);
      setPollQuestion('');
      setPollOptions(['', '']);
      setAudience('Everyone');
      setActiveTab('Home');
      setToast('Posted!');
      setTimeout(() => setToast(''), 2200);
    } catch (error) {
      console.warn('Post publishing failed:', error);
      Alert.alert('Post not published', error instanceof Error ? error.message : 'The post could not be saved. Your draft is still here.');
    } finally {
      posting.current = false;
      setPostBusy(false);
    }
  };


  const toggleLike = async (id: string | number) => {
    if (!session?.user.id || busyLikeIds.current.has(id)) return;
    const existing = posts.find(post => post.id === id);
    if (!existing) return;
    const nextLiked = !existing.liked;
    busyLikeIds.current.add(id);
    setLikeBusyIds(current => ({ ...current, [String(id)]: true }));
    setLikeErrors(current => ({ ...current, [String(id)]: '' }));
    setPosts(current => current.map(post => post.id === id
      ? { ...post, liked: nextLiked, likes: Math.max(0, post.likes + (nextLiked ? 1 : -1)) }
      : post));

    try {
      await setPostLiked(id, session.user.id, nextLiked);
    } catch (error) {
      console.warn('Post like update failed:', error);
      setPosts(current => current.map(post => post.id === id
        ? { ...post, liked: existing.liked, likes: existing.likes }
        : post));
      setLikeErrors(current => ({
        ...current,
        [String(id)]: error instanceof Error ? error.message : 'Like could not be updated.',
      }));
    } finally {
      busyLikeIds.current.delete(id);
      setLikeBusyIds(current => ({ ...current, [String(id)]: false }));
    }
  };

  const openProfile = (userProfile: Profile | null, userId: string) => {
    setProfileTab('Posts');
    if (userId === session?.user.id) {
      setViewProfile(null);
    } else if (userProfile) {
      setViewProfile(userProfile);
    } else {
      return;
    }
    setActiveTab('Profile');
  };

  const toggleFollow = async () => {
    if (!session?.user.id || !displayedProfile || displayedProfile.id === session.user.id || !profileStats || busyFollowing.current) return;
    const oldStats = profileStats;
    const nextFollowing = !oldStats.isFollowing;
    busyFollowing.current = true;
    setFollowBusy(true);
    setProfileStats({
      ...oldStats,
      isFollowing: nextFollowing,
      followers: Math.max(0, oldStats.followers + (nextFollowing ? 1 : -1)),
    });
    try {
      await setFollowing(session.user.id, displayedProfile.id, nextFollowing);
      if (activeFilter === 'Following') setFeedReloadKey(value => value + 1);
    } catch (error) {
      console.warn('Follow update failed:', error);
      setProfileStats(oldStats);
      Alert.alert('Follow not updated', error instanceof Error ? error.message : 'The relationship could not be changed.');
    } finally {
      busyFollowing.current = false;
      setFollowBusy(false);
    }
  };

  const filteredPosts = activeFilter === 'Latest'
    ? posts
    : activeFilter === 'Gist'
      ? posts.filter(post => post.tag === 'GIST')
      : posts;

  const visiblePosts = filteredPosts.filter(post =>
    !searchQuery.trim() || `${post.author} ${post.handle} ${post.content}`
      .toLowerCase().includes(searchQuery.trim().toLowerCase())
  );

  const home = (
    <>
      <View style={{ paddingTop: 13 }}>
        <View style={{ paddingHorizontal: 18, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' }}>
          <Text style={{ color: c.text, fontSize: 17, fontWeight: '800' }}>Your circle</Text>
          <Text style={{ color: c.muted, fontSize: 11 }}>24h status</Text>
        </View>
        {session?.user.id ? <StoriesStrip
          userId={session.user.id}
          colors={{ background: c.bg, surface: c.surface, text: c.text, muted: c.muted, border: c.border, primaryAction: c.primaryAction, primaryTint: c.primaryTint }}
        /> : null}
      </View>

      <Pressable
        onPress={openComposer}
        style={{
          marginHorizontal: 18,
          marginTop: 2,
          marginBottom: 18,
          minHeight: 49,
          borderRadius: 25,
          backgroundColor: c.surfaceAlt,
          flexDirection: 'row',
          alignItems: 'center',
          paddingHorizontal: 15,
          gap: 11,
        }}
      >
        <View style={{
          width: 29, height: 29, borderRadius: 15,
          backgroundColor: c.primaryAction,
          alignItems: 'center', justifyContent: 'center',
        }}>
          <Plus size={17} color="#FFFFFF" />
        </View>
        <Text style={{ color: c.muted, fontSize: 13, flex: 1 }}>
          What&apos;s happening on LOOP?
        </Text>
        <ImagePlus size={19} color={c.muted} />
      </Pressable>

      <View style={{
        flexDirection: 'row',
        paddingHorizontal: 18,
        borderBottomWidth: 1,
        borderColor: c.border,
        marginBottom: 2,
      }}>
        {['For you', 'Latest', 'Trending', 'Gist', 'Following'].map(filter => (
          <Pressable
            key={filter}
            onPress={() => setActiveFilter(filter)}
            style={{
              flex: 1,
              alignItems: 'center',
              paddingVertical: 13,
              borderBottomWidth: activeFilter === filter ? 2 : 0,
              borderBottomColor: c.primary,
            }}
          >
            <Text style={{
              color: activeFilter === filter ? c.text : c.muted,
              fontSize: 12,
              fontWeight: activeFilter === filter ? '800' : '600',
            }}>{filter}</Text>
          </Pressable>
        ))}
      </View>

      {feedLoading && posts.length === 0 ? (
        <View accessibilityRole="progressbar" style={{ paddingTop: 18, gap: 22 }}>
          {[0,1,2].map(index => <View key={index} style={{ paddingBottom: 17, borderBottomWidth: 1, borderColor: c.border }}>
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10 }}>
              <View style={{ width: 38, height: 38, borderRadius: 19, backgroundColor: c.surfaceAlt }} />
              <View style={{ flex: 1, gap: 6 }}>
                <View style={{ width: '42%', height: 10, borderRadius: 5, backgroundColor: c.surfaceAlt }} />
                <View style={{ width: '25%', height: 8, borderRadius: 4, backgroundColor: c.surfaceAlt }} />
              </View>
            </View>
            <View style={{ width: '94%', height: 12, borderRadius: 6, backgroundColor: c.surfaceAlt, marginTop: 16 }} />
            <View style={{ width: '72%', height: 12, borderRadius: 6, backgroundColor: c.surfaceAlt, marginTop: 8 }} />
            <View style={{ width: '100%', height: 150, borderRadius: 12, backgroundColor: c.surfaceAlt, marginTop: 13 }} />
          </View>)}
        </View>
      ) : feedError && posts.length === 0 ? (
        <View style={{ padding: 24 }}>
          <Text accessibilityRole="alert" style={{ color: c.text, fontSize: 14 }}>
            {feedError}
          </Text>
          <Pressable onPress={() => setFeedReloadKey(current => current + 1)} style={{ marginTop: 12 }}>
            <Text style={{ color: c.primary, fontWeight: '700' }}>Retry</Text>
          </Pressable>
        </View>
      ) : visiblePosts.length === 0 ? (
        <View style={{ padding: 24 }}>
          <Text style={{ color: c.text, fontSize: 15, fontWeight: '700' }}>
            {activeFilter === 'Following'
              ? 'No posts from people you follow yet.'
              : 'No posts in this feed yet.'}
          </Text>
          <Text style={{ color: c.muted, fontSize: 12, marginTop: 7, lineHeight: 19 }}>
            Start a conversation or explore another feed.
          </Text>
        </View>
      ) : visiblePosts.map(post => (
        <View
          key={post.id}
          style={{
            paddingHorizontal: 18,
            paddingTop: 17,
            paddingBottom: 12,
            borderBottomWidth: 1,
            borderColor: c.border,
            backgroundColor: 'transparent',
          }}
        >
          <View style={s.postHeader}>
            <Avatar name={post.author} imageUrl={post.profile?.avatar_url} size={42} />

            <View style={s.authorInfo}>
              <Pressable accessibilityRole="button" onPress={() => openProfile(post.profile, post.userId)}>
              <Text style={[s.author, { color: c.text }]}>
                {post.author}
              </Text>
              </Pressable>
              <Text style={[s.postMeta, { color: c.muted }]}>
                {post.handle} · {post.time}
              </Text>
            </View>

            {true && (
              <View style={{
                paddingHorizontal: 8,
                paddingVertical: 4,
                borderRadius: 5,
                backgroundColor: c.surfaceAlt,
              }}>
                <Text style={{
                  color: c.primary,
                  fontSize: 9,
                  fontWeight: '800',
                  letterSpacing: 0.5,
                }}>{post.tag}</Text>
              </View>
            )}
          </View>

          <Text style={{
            color: c.text,
            fontSize: 14,
            lineHeight: 22,
            marginTop: 12,
            marginBottom: 13,
          }}>{post.content}</Text>
          {post.media?.filter(item => item.kind === 'image' && item.url).length ? (
            <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 7, marginTop: 9 }}>
              {post.media.filter(item => item.kind === 'image' && item.url).map((item,index) => {
                const imageCount = post.media.filter(value => value.kind === 'image' && value.url).length;
                const ratio = item.aspectRatio && Number.isFinite(item.aspectRatio) ? Math.max(0.35, Math.min(3.2, item.aspectRatio)) : 1.35;
                const imageWidth = imageCount === 1 ? '100%' : '48%';
                return (
                  <View key={item.path ?? index} style={{ width: imageWidth, overflow: 'hidden', borderRadius: 11 }}>
                    <Image
                      source={{ uri: item.url }}
                      style={{ width: '100%', aspectRatio: ratio }}
                      resizeMode="cover"
                      onError={event => console.warn('Feed image failed to render:', item.path, event.nativeEvent.error)}
                    />
                  </View>
                );
              })}
            </View>
          ) : null}
          {post.media?.some(item => item.kind === 'audio') ? (
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: 9, padding: 12, marginTop: 9, backgroundColor: c.surfaceAlt, borderRadius: 10 }}>
              <Mic size={18} color={c.primary} />
              <Text style={{ color: c.text, fontSize: 12, fontWeight: '700' }}>Audio attachment</Text>
            </View>
          ) : null}
          {polls[String(post.id)] ? (
            <View style={{ marginTop: 12, borderWidth: 1, borderColor: c.border, borderRadius: 12, padding: 13, gap: 9 }}>
              <Text style={{ color: c.text, fontWeight: '800', fontSize: 13 }}>{polls[String(post.id)].question}</Text>
              {polls[String(post.id)].options.map(option => {
                const poll = polls[String(post.id)];
                const percentage = poll.totalVotes ? Math.round(option.votes / poll.totalVotes * 100) : 0;
                return <Pressable key={option.id} onPress={() => void voteInPoll(String(post.id), option.id)} disabled={poll.closed || !!pollVoting[String(post.id)]}
                  style={{ borderWidth: 1, borderColor: option.selected ? c.primary : c.border, borderRadius: 8, overflow: 'hidden', minHeight: 39, justifyContent: 'center', paddingHorizontal: 10 }}>
                  <View style={{ position: 'absolute', left: 0, top: 0, bottom: 0, width: percentage + '%', backgroundColor: c.primaryTint }} />
                  <View style={{ flexDirection: 'row', justifyContent: 'space-between', gap: 8 }}>
                    <Text style={{ color: c.text, fontSize: 11, fontWeight: option.selected ? '800' : '600' }}>{option.label}</Text>
                    <Text style={{ color: c.muted, fontSize: 10 }}>{poll.totalVotes ? percentage + '%' : 'Vote'}</Text>
                  </View>
                </Pressable>;
              })}
              <Text style={{ color: c.muted, fontSize: 10 }}>{polls[String(post.id)].totalVotes} votes · {polls[String(post.id)].closed ? 'Poll closed' : polls[String(post.id)].votedOptionId ? 'Your vote is recorded' : 'Select an option'}</Text>
            </View>
          ) : null}

          <View style={{
            flexDirection: 'row',
            alignItems: 'center',
            justifyContent: 'space-between',
            paddingTop: 5,
          }}>
            <Pressable
              accessibilityLabel="Like post"
              onPress={() => toggleLike(post.id)}
              disabled={!session || !!likeBusyIds[String(post.id)]}
              style={{ minHeight: 42, flexDirection: 'row', alignItems: 'center', gap: 6 }}
            >
              <Heart
                size={19}
                color={post.liked ? c.primary : c.muted}
                fill={post.liked ? c.primary : 'transparent'}
              />
              <Text style={{ color: c.muted, fontSize: 11 }}>
                {post.likes}
              </Text>
            </Pressable>
            {!!likeErrors[String(post.id)] && (
              <Text accessibilityRole="alert" style={{ color: c.primary, fontSize: 10, flex: 1 }}>
                {likeErrors[String(post.id)]}
              </Text>
            )}

            <Pressable
              accessibilityLabel="Comment on post"
              onPress={() => {
                setSelectedPostId(post.id);
                setCommentDraft('');
                setReplyDraft('');
                setReplyingTo(null);
              }}
              style={{ minHeight: 42, flexDirection: 'row', alignItems: 'center', gap: 6 }}
            >
              <MessageCircle size={19} color={c.muted} />
              <Text style={{ color: c.muted, fontSize: 11 }}>
                {post.commentCount}
              </Text>
            </Pressable>

            <Pressable
              accessibilityLabel={savedPostIds.has(String(post.id)) ? 'Remove saved post' : 'Save post'}
              onPress={() => void toggleSavePost(post)}
              disabled={!!savingPostIds[String(post.id)]}
              style={{ minHeight: 42, flexDirection: 'row', alignItems: 'center', gap: 5 }}
            >
              <Bookmark size={17} color={savedPostIds.has(String(post.id)) ? c.primary : c.muted} fill={savedPostIds.has(String(post.id)) ? c.primary : 'transparent'} />
              <Text style={{ color: savedPostIds.has(String(post.id)) ? c.primary : c.muted, fontSize: 10 }}>Save</Text>
            </Pressable>
            <Pressable accessibilityLabel="Repost" onPress={() => void shareRepost(post)} style={{ minHeight: 42, flexDirection: 'row', alignItems: 'center', gap: 5 }}>
              <Repeat2 size={17} color={c.muted} />
              <Text style={{ color: c.muted, fontSize: 10 }}>Repost</Text>
            </Pressable>
            <Pressable accessibilityLabel="More post options" onPress={() => showPostOptions(post)} style={{ minHeight: 42, width: 30, alignItems: 'center', justifyContent: 'center' }}>
              <MoreHorizontal size={19} color={c.muted} />
            </Pressable>
            <Pressable
              accessibilityLabel="Share post"
              onPress={() => setSharePost(post)}
              style={{ minHeight: 42, flexDirection: 'row', alignItems: 'center', gap: 6 }}
            >
              <Share2 size={18} color={c.muted} />
              <Text style={{ color: c.muted, fontSize: 11 }}>Share</Text>
            </Pressable>
          </View>
        </View>
      ))}

      {!!feedError && posts.length > 0 && (
        <View style={{ padding: 18 }}>
          <Text accessibilityRole="alert" style={{ color: c.muted }}>{feedError}</Text>
          <Pressable onPress={loadMorePosts} style={{ marginTop: 8 }}>
            <Text style={{ color: c.primary, fontWeight: '700' }}>Retry</Text>
          </Pressable>
        </View>
      )}
      {feedHasMore && (
        <Pressable
          accessibilityRole="button"
          disabled={feedLoadingMore}
          onPress={loadMorePosts}
          style={{ paddingVertical: 16, alignItems: 'center' }}
        >
          <Text style={{ color: c.primary, fontWeight: '700' }}>
            {feedLoadingMore ? 'Loading…' : 'Load more posts'}
          </Text>
        </Pressable>
      )}
    </>
  );

  const toggleCommentLike = async (postId: string | number, comment: Comment) => {
    if (!session?.user.id || busyCommentActions.current) return;
    busyCommentActions.current = true;
    const nextLiked = !comment.liked;
    const updateTree = (items: Comment[]): Comment[] => items.map(item => String(item.id) === String(comment.id)
      ? { ...item, liked: nextLiked, likes: Math.max(0, item.likes + (nextLiked ? 1 : -1)) }
      : { ...item, replies: updateTree(item.replies) });
    setComments(current => ({ ...current, [String(postId)]: updateTree(current[String(postId)] ?? []) }));
    try {
      await setCommentLiked(comment.id, session.user.id, nextLiked);
    } catch (error) {
      setComments(current => ({ ...current, [String(postId)]: updateTree(current[String(postId)] ?? []) }));
      Alert.alert('Could not update reaction', error instanceof Error ? error.message : 'Please try again.');
    } finally {
      busyCommentActions.current = false;
    }
  };

  const renderComment = (comment: Comment, postId: string | number, parentAuthor?: string): React.ReactNode => (
    <React.Fragment key={comment.id}>
      <View style={s.threadComment}>
        <Avatar name={comment.author} size={32} radius={11} />

        <View style={s.commentBody}>
          <View style={s.commentMeta}>
            <Text style={[s.commentAuthor, { color: c.text }]}>{comment.author}</Text>
            <Text style={[s.commentTime, { color: c.muted }]}>{comment.time}</Text>
          </View>

          {parentAuthor && (
            <Text style={[s.replyingTo, { color: c.muted }]}>
              Replying to {parentAuthor}
            </Text>
          )}

          <Text style={[s.commentContent, { color: c.text }]}>{comment.content}</Text>

          <View style={s.commentActions}>
            <Pressable style={s.commentActionButton} onPress={() => void toggleCommentLike(postId, comment)}>
              <Text style={[s.commentActionText, { color: comment.liked ? c.primary : c.muted }]}>{comment.liked ? '♥' : '♡'} {comment.likes}</Text>
            </Pressable>
            <Pressable style={s.commentActionButton} onPress={() => {
              setReplyingTo(replyingTo === comment.id ? null : comment.id);
              setReplyDraft('');
            }}>
              <Text style={[s.commentActionText, { color: c.muted }]}>Reply</Text>
            </Pressable>
          </View>

          {replyingTo === comment.id && (
            <View style={s.replyComposer}>
              <TextInput
                style={[s.replyInput, {
                  backgroundColor: c.surfaceAlt,
                  color: c.text,
                  borderColor: c.border,
                }]}
                placeholder={`Reply to ${comment.author}...`}
                placeholderTextColor={c.muted}
                value={replyDraft}
                onChangeText={setReplyDraft}
                maxLength={500}
              />
              <Pressable
                onPress={() => void addReply(postId, comment.id)}
                disabled={!replyDraft.trim() || commentBusy}
                style={[s.commentSend, { backgroundColor: c.primaryAction },
                  !replyDraft.trim() && { opacity: 0.4 }]}
              >
                <Text style={s.commentSendText}>Send</Text>
              </Pressable>
            </View>
          )}
        </View>
      </View>

      {comment.replies.map(reply => renderComment(reply, postId, comment.author))}
    </React.Fragment>
  );

  const selectedPost = posts.find(post => post.id === selectedPostId);

  const discussion = selectedPost ? (
    <View>
      <View style={s.discussionHeader}>
        <Pressable style={s.backButton} onPress={() => {
          setSelectedPostId(null);
          setReplyingTo(null);
        }}>
          <Text style={[s.discussionBack, { color: c.primary }]}>‹  Back to feed</Text>
        </Pressable>
        <Text style={[s.discussionTitle, { color: c.text }]}>Discussion</Text>
      </View>

      <View style={[s.post, { backgroundColor: c.surface, borderColor: c.border }]}>
        <View style={s.postHeader}>
          <Avatar name={selectedPost.author} imageUrl={selectedPost.profile?.avatar_url} size={39} radius={14} />
          <View style={s.authorInfo}>
            <Text style={[s.author, { color: c.text }]}>{selectedPost.author}</Text>
            <Text style={[s.postMeta, { color: c.muted }]}>{selectedPost.time}</Text>
          </View>
          <View style={[s.tag, { backgroundColor: c.tag }]}>
            <Text style={[s.postTag, { color: c.tagText }]}>{selectedPost.tag}</Text>
          </View>
        </View>
        <Text style={[s.postContent, { color: c.text }]}>{selectedPost.content}</Text>
        <View style={[s.postActions, { borderColor: c.border }]}>
          <Pressable onPress={() => void toggleLike(selectedPost.id)} disabled={!!likeBusyIds[String(selectedPost.id)]}>
            <Text style={[s.actionText, { color: selectedPost.liked ? c.primary : c.muted }]}>
              {selectedPost.liked ? '♥' : '♡'}  {selectedPost.likes} Likes
            </Text>
          </Pressable>
          <Text style={[s.actionText, { color: c.muted }]}>
            {selectedPost.commentCount} Comments
          </Text>
        </View>
      </View>

      <Text style={[s.discussionCount, { color: c.text }]}>
        Replies ({selectedPost.commentCount})
      </Text>

      {commentsLoading && (comments[String(selectedPost.id)] || []).length === 0 ? (
        <Text style={[s.emptyDescription, { color: c.muted }]}>Loading comments…</Text>
      ) : commentsError ? (
        <View style={{ paddingVertical: 12 }}>
          <Text accessibilityRole="alert" style={[s.emptyDescription, { color: c.muted }]}>{commentsError}</Text>
          <Pressable onPress={() => setCommentsReloadKey(value => value + 1)}>
            <Text style={{ color: c.primary, fontWeight: '700' }}>Retry</Text>
          </Pressable>
        </View>
      ) : (comments[String(selectedPost.id)] || []).length === 0 ? (
        <Text style={[s.emptyDescription, { color: c.muted }]}>
          No comments yet. Start the conversation.
        </Text>
      ) : (
        (comments[String(selectedPost.id)] || []).map(comment =>
          renderComment(comment, selectedPost.id)
        )
      )}

      <View style={[s.discussionComposer, { backgroundColor: c.surface, borderColor: c.border }]}>
        <TextInput
          style={[s.commentInput, {
            backgroundColor: c.surfaceAlt,
            color: c.text,
            borderColor: c.border,
          }]}
          placeholder="Write a comment..."
          placeholderTextColor={c.muted}
          value={commentDraft}
          onChangeText={setCommentDraft}
          maxLength={500}
          multiline
        />
        <Pressable
          onPress={() => void addComment(selectedPost.id)}
          disabled={!commentDraft.trim() || commentBusy}
          style={[s.commentSend, { backgroundColor: c.primaryAction },
            !commentDraft.trim() && { opacity: 0.4 }]}
        >
          <Text style={s.commentSendText}>{commentBusy ? 'Sending…' : 'Send'}</Text>
        </Pressable>
      </View>
    </View>
  ) : null;


  const toggleConversationPin = async (item: ConversationSummary) => {
    const nextPinned = !item.pinned;
    setChatItems(current => current.map(chat => chat.id === item.id ? { ...chat, pinned: nextPinned } : chat));
    try { await setConversationPinned(item.id,nextPinned); }
    catch (error) {
      setChatItems(current => current.map(chat => chat.id === item.id ? { ...chat, pinned: item.pinned } : chat));
      Alert.alert('Could not update pin',error instanceof Error?error.message:'Please try again.');
    }
  };

  const syncQueuedMessages = useCallback(async () => {
    if (!session?.user.id) return;
    const queued = await listQueuedMessages(session.user.id);
    for (const item of queued) {
      if (item.attempts >= 10) continue;
      try {
        const payload = JSON.parse(item.payload) as {
          body?: string; type?: ChatMessage['type']; media?: ChatMessage['media']; replyToId?: string | null;
        };
        const sent = await sendChatMessageApi({
          conversationId: item.conversation_id,
          clientMessageId: item.client_message_id,
          body: payload.body ?? '',
          type: payload.type === 'image' || payload.type === 'audio' || payload.type === 'file' ? payload.type : 'text',
          media: payload.media ?? [],
          replyToId: payload.replyToId ?? null,
        });
        await removeQueuedMessage(item.client_message_id);
        setChatMessages(current => {
          const existing = current[item.conversation_id] ?? [];
          const found = existing.some(message => message.clientMessageId === item.client_message_id);
          const nextMessages = found
            ? existing.map(message => message.clientMessageId === item.client_message_id ? sent : message)
            : [...existing,sent];
          void cacheValue('messages:' + session.user.id + ':' + item.conversation_id,nextMessages).catch(() => undefined);
          return { ...current, [item.conversation_id]: nextMessages };
        });
      } catch (error) {
        await updateQueuedMessageFailure(item.client_message_id,error instanceof Error ? error.message : 'Retry failed');
        break;
      }
    }
    setChatItems(await loadConversations(session.user.id));
  }, [session?.user.id]);

  useEffect(() => {
    if (!session?.user.id) return;
    void clearExpiredCache().catch(() => undefined);
    void syncQueuedMessages().catch(error => console.warn('Queued message sync paused:',error));
    const subscription = AppState.addEventListener('change', state => {
      if (state === 'active') void syncQueuedMessages().catch(error => console.warn('Queued message sync paused:',error));
    });
    return () => subscription.remove();
  }, [syncQueuedMessages]);

  const loadOlderChatMessages = async () => {
    if (!selectedChat || !session?.user.id || chatLoadingOlder || !chatHasMore) return;
    const currentMessages = chatMessages[selectedChat] ?? [];
    const oldest = currentMessages[0];
    if (!oldest) {
      setChatHasMore(false);
      return;
    }
    setChatLoadingOlder(true);
    setChatError('');
    try {
      const older = await loadMessages(selectedChat, { createdAt: oldest.createdAt, id: oldest.id }, 50);
      setChatMessages(current => {
        const existing = current[selectedChat] ?? [];
        const existingIds = new Set(existing.map(message => message.id));
        const uniqueOlder = older.filter(message => !existingIds.has(message.id));
        const next = [...uniqueOlder, ...existing];
        void cacheValue('messages:' + session.user.id + ':' + selectedChat, next).catch(() => undefined);
        return { ...current, [selectedChat]: next };
      });
      setChatHasMore(older.length === 50);
    } catch (error) {
      setChatError(error instanceof Error ? error.message : 'Earlier messages could not be loaded.');
    } finally {
      setChatLoadingOlder(false);
    }
  };

  const handleChatDraftChange = (value: string) => {
    setChatDraft(value);
    if (!selectedChat || !session?.user.id) return;
    if (typingTimeout.current) clearTimeout(typingTimeout.current);
    if (!value.trim()) {
      lastTypingUpdate.current = 0;
      void setTypingState(selectedChat, session.user.id, false).catch(() => undefined);
      return;
    }
    if (Date.now() - lastTypingUpdate.current > 2500) {
      lastTypingUpdate.current = Date.now();
      void setTypingState(selectedChat, session.user.id, true).catch(() => undefined);
    }
    typingTimeout.current = setTimeout(() => {
      lastTypingUpdate.current = 0;
      void setTypingState(selectedChat, session.user.id, false).catch(() => undefined);
    }, 5000);
  };

  const sendChatAttachment = async (type: 'image' | 'audio', media: ChatMessage['media']) => {
    if (!selectedChat || !session?.user.id) return;
    const clientMessageId = createClientMessageId();
    const optimistic: ChatMessage = {
      id: 'local-' + clientMessageId, conversationId: selectedChat, clientMessageId,
      senderId: session.user.id, senderName: profile?.display_name ?? 'You',
      senderAvatar: profile?.avatar_url ?? null, body: '', type, media,
      replyToId: null, createdAt: new Date().toISOString(), editedAt: null,
      deletedAt: null, status: 'sending', readAt: null,
    };
    setChatMessages(current => ({ ...current, [selectedChat]: [...(current[selectedChat] ?? []), optimistic] }));
    try {
      const sent = await sendChatMessageApi({ conversationId: selectedChat, body: '', type, media, clientMessageId });
      setChatMessages(current => {
        const next = { ...current, [selectedChat]: (current[selectedChat] ?? []).map(message => message.clientMessageId === clientMessageId ? sent : message) };
        void cacheValue('messages:' + session.user.id + ':' + selectedChat, next[selectedChat]).catch(() => undefined);
        return next;
      });
      setChatItems(await loadConversations(session.user.id));
    } catch (error) {
      await queueMessage({ clientMessageId, userId: session.user.id, conversationId: selectedChat, payload: { body: '', type, media, replyToId: null } });
      await updateQueuedMessageFailure(clientMessageId, error instanceof Error ? error.message : 'Attachment send failed');
      setChatMessages(current => {
        const next = { ...current, [selectedChat]: (current[selectedChat] ?? []).map(message => message.clientMessageId === clientMessageId ? { ...message, status: 'failed' as const } : message) };
        void cacheValue('messages:' + session.user.id + ':' + selectedChat, next[selectedChat]).catch(() => undefined);
        return next;
      });
      setChatError('Attachment not sent. It is saved on this device; tap Retry when online.');
    }
  };

  const startChatVoiceRecording = async () => {
    if (!selectedChat || !session?.user.id || chatSending) return;
    try {
      const permission = await requestRecordingPermissionsAsync();
      if (!permission.granted) throw new Error('Microphone permission is required.');
      await setAudioModeAsync({ allowsRecording: true, playsInSilentMode: true });
      setChatWaveform([]);
      await recorder.prepareToRecordAsync();
      recorder.record();
      setChatRecording(true);
    } catch (error) {
      Alert.alert('Recording unavailable', error instanceof Error ? error.message : 'Could not start recording.');
    }
  };

  const stopAndSendChatVoice = async () => {
    if (!selectedChat || !session?.user.id || chatSending) return;
    setChatSending(true);
    try {
      const durationMs = recorderState.durationMillis;
      await recorder.stop();
      setChatRecording(false);
      await setAudioModeAsync({ allowsRecording: false });
      const uri = recorder.uri;
      if (!uri) throw new Error('The voice note file was not created.');
      const uploaded = await uploadVoiceNote(uri, selectedChat);
      await sendChatAttachment('audio', [{ path: uploaded.path, mimeType: uploaded.mimeType, durationMs, waveform: chatWaveform }]);
      setChatWaveform([]);
    } catch (error) {
      Alert.alert('Voice note not sent', error instanceof Error ? error.message : 'Please try again.');
    } finally { setChatSending(false); }
  };

  const sendChatImage = async () => {
    if (!selectedChat || !session?.user.id || chatSending) return;
    setChatSending(true);
    try {
      const permission = await ImagePicker.requestMediaLibraryPermissionsAsync();
      if (!permission.granted) throw new Error('Photo library permission is required.');
      const result = await ImagePicker.launchImageLibraryAsync({ mediaTypes: ['images'], allowsEditing: true, quality: 0.78 });
      if (result.canceled || !result.assets[0]) return;
      const ratio = result.assets[0].width && result.assets[0].height ? result.assets[0].width / result.assets[0].height : undefined;
      const uploaded = await uploadPostImage(result.assets[0].uri, ratio);
      await sendChatAttachment('image', [{ path: uploaded.path, url: uploaded.url, mimeType: uploaded.mimeType, aspectRatio: uploaded.aspectRatio }]);
    } catch (error) {
      Alert.alert('Photo not sent', error instanceof Error ? error.message : 'Please try again.');
    } finally { setChatSending(false); }
  };

  const saveEditedChatMessage = async () => {
    if (!editingChatMessage || !selectedChat || !chatDraft.trim()) return;
    try {
      await editMessage(editingChatMessage.id, chatDraft);
      const updatedAt = new Date().toISOString();
      setChatMessages(current => {
        const next = { ...current, [selectedChat]: (current[selectedChat] ?? []).map(message =>
          message.id === editingChatMessage.id ? { ...message, body: chatDraft.trim(), editedAt: updatedAt } : message
        ) };
        if (session?.user.id) void cacheValue('messages:' + session.user.id + ':' + selectedChat, next[selectedChat]).catch(() => undefined);
        return next;
      });
      setEditingChatMessage(null);
      setChatDraft('');
      setChatError('');
    } catch (error) {
      setChatError(error instanceof Error ? error.message : 'Message could not be edited.');
    }
  };

  const showChatMessageActions = (message: ChatMessage) => {
    if (message.senderId !== session?.user.id || message.status !== 'sent' || message.deletedAt) {
      setChatReplyTo(message);
      return;
    }
    const actions: Array<{ text: string; style?: 'destructive' | 'cancel'; onPress?: () => void }> = [];
    if (message.type === 'text' && message.body.trim()) actions.push({
      text: 'Edit message',
      onPress: () => { setEditingChatMessage(message); setChatDraft(message.body); },
    });
    actions.push({
      text: 'Delete message', style: 'destructive',
      onPress: () => Alert.alert('Delete message?', 'This removes the message for everyone in this conversation.', [
        { text: 'Cancel', style: 'cancel' },
        { text: 'Delete', style: 'destructive', onPress: async () => {
          try {
            await deleteMessage(message.id);
            setChatMessages(current => {
              const next = { ...current, [message.conversationId]: (current[message.conversationId] ?? []).map(item =>
                item.id === message.id ? { ...item, body: '', media: [], deletedAt: new Date().toISOString() } : item
              ) };
              if (session?.user.id) void cacheValue('messages:' + session.user.id + ':' + message.conversationId, next[message.conversationId]).catch(() => undefined);
              return next;
            });
          } catch (error) { setChatError(error instanceof Error ? error.message : 'Message could not be deleted.'); }
        } },
      ]),
    });
    actions.push({ text: 'Cancel', style: 'cancel' });
    Alert.alert('Message options', undefined, actions);
  };

  const sendChatMessage = async (retryMessage?: ChatMessage) => {
    const content = retryMessage?.body ?? chatDraft.trim();
    if ((!content && !(retryMessage?.media.length)) || !selectedChat || !session?.user.id || chatSending) return;
    const clientMessageId = retryMessage?.clientMessageId ?? createClientMessageId();
    const optimistic: ChatMessage = retryMessage ?? {
      id: 'local-' + clientMessageId, conversationId: selectedChat, clientMessageId,
      senderId: session.user.id, senderName: profile?.display_name ?? 'You',
      senderAvatar: profile?.avatar_url ?? null, body: content, type: 'text', media: [],
      replyToId: chatReplyTo?.id ?? null, createdAt: new Date().toISOString(),
      editedAt: null, deletedAt: null, status: 'sending', readAt: null,
    };
    setChatMessages(current => {
      const existing = current[selectedChat] ?? [];
      if (existing.some(message => message.clientMessageId === clientMessageId)) {
        return { ...current, [selectedChat]: existing.map(message => message.clientMessageId === clientMessageId ? { ...optimistic, status: 'sending' } : message) };
      }
      return { ...current, [selectedChat]: [...existing, optimistic] };
    });
    if (!retryMessage) { setChatDraft(''); setChatReplyTo(null); lastTypingUpdate.current = 0; if (typingTimeout.current) clearTimeout(typingTimeout.current); void setTypingState(selectedChat, session.user.id, false).catch(() => undefined); }
    setChatSending(true);
    try {
      const sent = await sendChatMessageApi({
        conversationId: selectedChat, body: content, type: optimistic.type === 'system' ? 'text' : optimistic.type,
        media: optimistic.media, replyToId: optimistic.replyToId, clientMessageId,
      });
      setChatMessages(current => {
        const next = { ...current, [selectedChat]: (current[selectedChat] ?? []).map(message => message.clientMessageId === clientMessageId ? sent : message) };
        void cacheValue('messages:' + session.user.id + ':' + selectedChat, next[selectedChat]).catch(() => undefined);
        return next;
      });
      setChatError('');
      await removeQueuedMessage(clientMessageId);
      const refreshed = await loadConversations(session.user.id);
      setChatItems(refreshed);
      void setTypingState(selectedChat, session.user.id, false).catch(() => undefined);
    } catch (error) {
      await queueMessage({ clientMessageId, userId: session.user.id, conversationId: selectedChat, payload: { body: content, type: optimistic.type, media: optimistic.media, replyToId: optimistic.replyToId } });
      await updateQueuedMessageFailure(clientMessageId, error instanceof Error ? error.message : 'Send failed');
      setChatMessages(current => {
        const next = { ...current, [selectedChat]: (current[selectedChat] ?? []).map(message => message.clientMessageId === clientMessageId ? { ...message, status: 'failed' as const } : message) };
        void cacheValue('messages:' + session.user.id + ':' + selectedChat, next[selectedChat]).catch(() => undefined);
        return next;
      });
      setChatError('Message not sent. It is saved on this device; tap Retry when you are online.');
    } finally { setChatSending(false); }
  };

  const navigateTab = (tab: string) => {
    setShowSearch(false);
    setSearchQuery('');
    setSelectedPostId(null);
    if (tab === 'Chats') {
      setSelectedChat(null);
      setChatReplyTo(null);
      setEditingChatMessage(null);
      setChatDraft('');
      setChatReloadKey(value => value + 1);
    }
    setActiveTab(tab);
  };

  const otherTab = () => {
    if (activeTab === 'Communities') {
      const filtered = communityItems.filter(item => {
        if (communityScope === 'Joined' && item.membership !== 'active') return false;
        if (communityScope === 'Requests' && item.membership !== 'pending') return false;
        if (communityScope === 'Discover' && (item.membership === 'active' || item.membership === 'pending')) return false;
        if (communityScope === 'Admin review' && (item.directoryApproved || !communityIsAdmin)) return false;
        return true;
      });
      const confirmLeaveCommunity = (item: Community) => {
    Alert.alert('Leave community?', 'You will lose access to member-only posts and conversations.', [
      { text: 'Cancel', style: 'cancel' },
      { text: 'Leave', style: 'destructive', onPress: async () => {
        setCommunityBusyIds(current => ({ ...current, [item.id]: true }));
        setCommunityItems(current => current.filter(community => community.id !== item.id));
        try {
          await leaveCommunity(item.id);
          if (session?.user.id) setCommunityItems(await loadCommunities(session.user.id,communityQuery,communityScope));
        } catch (error) {
          if (session?.user.id) setCommunityItems(await loadCommunities(session.user.id,communityQuery).catch(() => []));
          Alert.alert('Could not leave community',error instanceof Error?error.message:'Please try again.');
        } finally { setCommunityBusyIds(current => ({ ...current, [item.id]: false })); }
      } },
    ]);
  };

  const performMembershipAction = async (item: Community) => {
        if (communityBusyIds[item.id] || !session?.user.id) return;
        setCommunityBusyIds(current => ({ ...current, [item.id]: true }));
        setCommunityError('');
        const previous = item.membership;
        const predicted = item.privacy === 'open' ? 'active' : 'pending';
        setCommunityItems(current => current.map(community => community.id === item.id
          ? { ...community, membership: predicted, memberCount: predicted === 'active' ? community.memberCount + 1 : community.memberCount }
          : community));
        try {
          const result = await joinCommunity(item.id, item.privacy);
          setCommunityItems(current => current.map(community => community.id === item.id
            ? { ...community, membership: result === 'joined' ? 'active' : 'pending' }
            : community));
        } catch (error) {
          setCommunityItems(current => current.map(community => community.id === item.id
            ? { ...community, membership: previous, memberCount: predicted === 'active' ? Math.max(0, community.memberCount - 1) : community.memberCount }
            : community));
          setCommunityError(error instanceof Error ? error.message : 'Membership could not be updated.');
        } finally { setCommunityBusyIds(current => ({ ...current, [item.id]: false })); }
      };
      return (
        <View style={{ paddingTop: 16 }}>
          <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginBottom: 16, gap: 10 }}>
            <View>
              <Text style={[s.eyebrow, { color: c.primary }]}>FIND YOUR PEOPLE</Text>
              <Text style={{ color: c.text, fontSize: 25, fontWeight: '800', marginTop: 5 }}>Communities</Text>
            </View>
            <Pressable onPress={() => setCommunityCreateOpen(true)} style={{ backgroundColor: c.primaryAction, paddingHorizontal: 13, paddingVertical: 11, borderRadius: 9, flexDirection: 'row', alignItems: 'center', gap: 6 }}>
              <Plus size={16} color="#FFFFFF" />
              <Text style={{ color: '#FFFFFF', fontWeight: '700', fontSize: 12 }}>Create</Text>
            </Pressable>
          </View>
          <View style={{ height: 44, marginBottom: 12, flexDirection: 'row', alignItems: 'center', backgroundColor: c.surfaceAlt, borderRadius: 10, paddingHorizontal: 14 }}>
            <Search size={17} color={c.muted} />
            <TextInput value={communityQuery} onChangeText={setCommunityQuery} placeholder="Search communities" placeholderTextColor={c.muted} style={{ flex: 1, height: 44, paddingHorizontal: 10, color: c.text, fontSize: 14 }} />
          </View>
          <ScrollView horizontal showsHorizontalScrollIndicator={false} style={{ marginHorizontal: -16, maxHeight: 44 }} contentContainerStyle={{ paddingHorizontal: 16, gap: 8 }}>
            {(['Discover','Joined','Requests',...(communityIsAdmin ? ['Admin review' as const] : [])] as const).map(item => (
              <Pressable key={item} onPress={() => setCommunityScope(item)} style={{ paddingHorizontal: 15, paddingVertical: 10, borderRadius: 22, backgroundColor: communityScope === item ? c.primaryAction : c.surfaceAlt }}>
                <Text style={{ color: communityScope === item ? '#FFFFFF' : c.muted, fontWeight: '700', fontSize: 12 }}>{item}</Text>
              </Pressable>
            ))}
          </ScrollView>
          {communityLoading && <ActivityIndicator color={c.primary} style={{ marginTop: 24 }} />}
          {communityError ? <Text style={{ color: '#D94848', fontSize: 12, marginTop: 12 }}>{communityError}</Text> : null}
          {filtered.map(item => {
            const memberLabel = item.memberCount + (item.memberCount === 1 ? ' member' : ' members');
            const membershipLabel = item.membership === 'active' ? 'Joined' : item.membership === 'pending' ? 'Pending' : null;
            return (
              <View key={item.id} style={{ paddingVertical: 15, paddingHorizontal: 16, marginHorizontal: -16, borderBottomWidth: 1, borderColor: c.border, flexDirection: 'row', alignItems: 'center', gap: 12 }}>
                <View style={{ width: 44, height: 44, flexShrink: 0, borderRadius: 12, backgroundColor: c.surfaceAlt, alignItems: 'center', justifyContent: 'center' }}>
                  <Users size={21} color={c.primary} />
                </View>
                <View style={{ flex: 1, flexShrink: 1, minWidth: 0 }}>
                  <Text style={{ color: c.text, fontSize: 14, fontWeight: '800', flexShrink: 1 }}>{item.name}</Text>
                  <Text style={{ color: c.muted, fontSize: 11, marginTop: 3 }}>{item.category} · {memberLabel} · {item.privacy === 'open' ? 'Open' : 'Private'}</Text>
                  {item.description ? <Text style={{ color: c.muted, fontSize: 12, marginTop: 5, lineHeight: 17 }}>{item.description}</Text> : null}
                  <Pressable onPress={() => Share.share({ message: 'Open ' + item.name + ' on LOOP: loop:///?communityId=' + item.id })} style={{ alignSelf: 'flex-start', marginTop: 6 }}>
                    <Text style={{ color: c.primary, fontSize: 10, fontWeight: '700' }}>Share community link</Text>
                  </Pressable>
                  {(item.privacy === 'open' || item.membership === 'active') ? (
                    <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 7, marginTop: 8 }}>
                      <Pressable onPress={() => setActiveCommunity(item)} style={{ paddingHorizontal: 10, paddingVertical: 7, borderRadius: 8, backgroundColor: c.surfaceAlt, borderWidth: 1, borderColor: c.border }}>
                        <Text style={{ color: c.primary, fontSize: 11, fontWeight: '800' }}>Discussions</Text>
                      </Pressable>
                      <Pressable onPress={() => setEventsCommunity(item)} style={{ paddingHorizontal: 10, paddingVertical: 7, borderRadius: 8, backgroundColor: c.surfaceAlt, borderWidth: 1, borderColor: c.border }}>
                        <Text style={{ color: c.primary, fontSize: 11, fontWeight: '800' }}>Events</Text>
                      </Pressable>
                      <Pressable onPress={() => setResourcesCommunity(item)} style={{ paddingHorizontal: 10, paddingVertical: 7, borderRadius: 8, backgroundColor: c.surfaceAlt, borderWidth: 1, borderColor: c.border }}>
                        <Text style={{ color: c.primary, fontSize: 11, fontWeight: '800' }}>Resources</Text>
                      </Pressable>
                      {item.membership === 'active' && (item.role === 'owner' || item.role === 'moderator') ? (
                        <Pressable onPress={() => setInsightsCommunity(item)} style={{ paddingHorizontal: 10, paddingVertical: 7, borderRadius: 8, backgroundColor: c.surfaceAlt, borderWidth: 1, borderColor: c.border }}>
                          <Text style={{ color: c.primary, fontSize: 11, fontWeight: '800' }}>Insights</Text>
                        </Pressable>
                      ) : null}
                      {item.membership === 'active' ? (
                        <Pressable onPress={() => { void (async () => {
                          try {
                            const conversationId = await getCommunityConversation(item.id);
                            setSelectedChat(conversationId);
                            setActiveTab('Chats');
                          } catch (error) {
                            Alert.alert('Community chat unavailable', error instanceof Error ? error.message : 'Could not open this community chat.');
                          }
                        })(); }} style={{ paddingHorizontal: 10, paddingVertical: 7, borderRadius: 8, backgroundColor: c.surfaceAlt, borderWidth: 1, borderColor: c.border }}>
                          <Text style={{ color: c.primary, fontSize: 11, fontWeight: '800' }}>Group chat</Text>
                        </Pressable>
                      ) : null}
                    </View>
                  ) : null}
                </View>
                {communityScope === 'Admin review' && communityIsAdmin ? (
                  <Pressable disabled={!!communityBusyIds[item.id]} onPress={async () => {
                    setCommunityBusyIds(current => ({ ...current, [item.id]: true }));
                    try {
                      await setCommunityDirectoryApproval(item.id, true);
                      setCommunityItems(current => current.filter(value => value.id !== item.id));
                    } catch (error) {
                      setCommunityError(error instanceof Error ? error.message : 'Community approval failed.');
                    } finally { setCommunityBusyIds(current => ({ ...current, [item.id]: false })); }
                  }} style={{ borderRadius: 8, paddingHorizontal: 11, paddingVertical: 8, backgroundColor: c.primaryAction, opacity: communityBusyIds[item.id] ? 0.55 : 1 }}>
                    <Text style={{ color: '#FFFFFF', fontSize: 11, fontWeight: '800' }}>{communityBusyIds[item.id] ? '...' : 'Approve'}</Text>
                  </Pressable>
                ) : membershipLabel ? (
                  <View style={{ alignItems: 'flex-end', gap: 6 }}>
                    <View style={{ borderWidth: 1, borderColor: c.border, paddingHorizontal: 10, paddingVertical: 7, borderRadius: 8 }}>
                      <Text style={{ color: c.muted, fontSize: 10, fontWeight: '700' }}>{membershipLabel}</Text>
                    </View>
                    {item.role === 'owner' || item.role === 'moderator' ? (
                      <View style={{ flexDirection: 'row', gap: 8 }}>
                        <Pressable onPress={() => setRequestsCommunity(item)}><Text style={{ color: c.primary, fontSize: 9, fontWeight: '800' }}>Requests</Text></Pressable>
                        <Pressable disabled={!!inviteBusyIds[item.id]} onPress={async () => {
                          setInviteBusyIds(current => ({ ...current, [item.id]: true }));
                          try {
                            const token = await createCommunityInvite(item.id);
                            await Share.share({ message: 'Join ' + item.name + ' on LOOP: loop:///?communityInvite=' + token });
                          } catch (error) { Alert.alert('Invite unavailable', error instanceof Error ? error.message : 'Could not create an invite.'); }
                          finally { setInviteBusyIds(current => ({ ...current, [item.id]: false })); }
                        }}><Text style={{ color: c.primary, fontSize: 9, fontWeight: '800' }}>{inviteBusyIds[item.id] ? '...' : 'Invite'}</Text></Pressable>
                        {item.role === 'moderator' ? <Pressable onPress={() => confirmLeaveCommunity(item)}><Text style={{ color: c.muted, fontSize: 9, fontWeight: '800' }}>Leave</Text></Pressable> : null}
                      </View>
                    ) : (
                      <Pressable onPress={() => confirmLeaveCommunity(item)}><Text style={{ color: c.muted, fontSize: 9, fontWeight: '800' }}>Leave</Text></Pressable>
                    )}
                  </View>
                ) : (
                  <Pressable onPress={() => void performMembershipAction(item)} disabled={!!communityBusyIds[item.id]} style={{ flexShrink: 0, borderWidth: 1, borderColor: c.primary, backgroundColor: item.privacy === 'open' ? c.primaryAction : 'transparent', paddingHorizontal: 11, paddingVertical: 8, borderRadius: 8, opacity: communityBusyIds[item.id] ? 0.55 : 1 }}>
                    <Text style={{ color: item.privacy === 'open' ? '#FFFFFF' : c.primary, fontSize: 11, fontWeight: '800' }}>{communityBusyIds[item.id] ? '...' : item.privacy === 'open' ? 'Join' : 'Request'}</Text>
                  </Pressable>
                )}
              </View>
            );
          })}
          {!communityLoading && filtered.length === 0 && (
            <View style={{ paddingVertical: 38, paddingHorizontal: 18, alignItems: 'center' }}>
              <Users size={28} color={c.muted} />
              <Text style={{ color: c.text, fontSize: 15, fontWeight: '700', marginTop: 12 }}>
                {communityScope === 'Joined' ? 'No joined communities yet' : communityScope === 'Requests' ? 'No pending requests' : 'No communities found'}
              </Text>
              <Text style={{ color: c.muted, fontSize: 12, textAlign: 'center', marginTop: 6, lineHeight: 18 }}>
                {communityScope === 'Discover' ? 'Search to find other communities, including those not listed by default.' : communityScope === 'Admin review' ? 'New communities awaiting directory approval will appear here.' : 'Your community memberships will appear here.'}
              </Text>
            </View>
          )}
        </View>
      );
    }

    if (activeTab === 'Chats') {
      if (selectedChat) {
        const chat = chatItems.find(item => item.id === selectedChat);
        const messages = chatMessages[selectedChat] || [];
        const retryMessage = (message: ChatMessage) => { void sendChatMessage(message); };
        return (
          <View style={{ paddingTop: 12, minHeight: 480 }}>
            <Pressable accessibilityRole="button" accessibilityLabel="Back to all chats" onPress={() => { setSelectedChat(null); setChatReplyTo(null); setEditingChatMessage(null); setChatDraft(''); }} hitSlop={6} style={{ minHeight: 44, flexDirection: 'row', alignItems: 'center', gap: 8, paddingVertical: 8, paddingHorizontal: 4 }}>
              <ArrowLeft size={19} color={c.text} />
              <Text style={{ color: c.text, fontWeight: '700' }}>All chats</Text>
            </Pressable>
            <View style={{ paddingVertical: 13, borderBottomWidth: 1, borderColor: c.border, flexDirection: 'row', alignItems: 'center', gap: 11 }}>
              <Avatar name={chat?.title ?? 'LOOP member'} imageUrl={chat?.avatarUrl} size={42} />
              <View style={{ flex: 1 }}>
                <Text style={{ color: c.text, fontSize: 15, fontWeight: '800' }}>{chat?.title || 'Conversation'}</Text>
                <Text style={{ color: c.muted, fontSize: 11, marginTop: 3 }}>{chat?.subtitle || 'LOOP conversation'}</Text>
              </View>
            </View>
            {chatError ? <Text style={{ color: '#D94848', fontSize: 11, paddingTop: 8 }}>{chatError}</Text> : null}
            {chatLoading && messages.length === 0 ? <ActivityIndicator color={c.primary} style={{ marginTop: 30 }} /> : null}
            <ScrollView maintainVisibleContentPosition={{ minIndexForVisible: 1 }} style={{ maxHeight: 390, minHeight: 210 }} contentContainerStyle={{ paddingVertical: 16, gap: 10 }}>
              {chatHasMore ? (
                <Pressable disabled={chatLoadingOlder} onPress={() => void loadOlderChatMessages()} style={{ alignSelf: 'center', paddingHorizontal: 14, paddingVertical: 9, borderRadius: 18, backgroundColor: c.surfaceAlt }}>
                  <Text style={{ color: c.primary, fontSize: 11, fontWeight: '800' }}>{chatLoadingOlder ? 'Loading earlier messages…' : 'Load earlier messages'}</Text>
                </Pressable>
              ) : null}
              {messages.length === 0 && !chatLoading ? <Text style={{ color: c.muted, textAlign: 'center', marginTop: 30 }}>This conversation is empty. Send a message to begin.</Text> : messages.map(message => {
                const mine = message.senderId === session?.user.id;
                const reply = message.replyToId ? messages.find(item => item.id === message.replyToId) : null;
                return (
                  <Pressable key={message.clientMessageId} onLongPress={() => showChatMessageActions(message)} style={{ alignSelf: mine ? 'flex-end' : 'flex-start', maxWidth: '86%', backgroundColor: mine ? c.primaryAction : c.chatBubble, padding: 12, borderRadius: 13, borderWidth: message.status === 'failed' ? 1 : 0, borderColor: '#D94848' }}>
                    {reply ? <View style={{ borderLeftWidth: 2, borderLeftColor: mine ? '#FFFFFF99' : c.primary, paddingLeft: 8, marginBottom: 7 }}><Text numberOfLines={1} style={{ color: mine ? '#FFFFFFBB' : c.muted, fontSize: 10 }}>{reply.senderName}: {reply.body}</Text></View> : null}
                    {message.type === 'image' && message.media[0]?.url ? <Image source={{ uri: message.media[0].url }} style={{ width: 210, height: Math.max(100, Math.min(230, 210 / (message.media[0]?.aspectRatio ?? 1.25))), borderRadius: 9, marginBottom: 7 }} resizeMode="contain" /> : null}
                    {message.type === 'audio' && message.media[0]?.path ? (
                      <VoiceMessagePlayer path={message.media[0].path} waveform={message.media[0].waveform} mine={mine} />
                    ) : null}
                    {message.deletedAt ? <Text style={{ color: mine ? '#FFFFFFBB' : c.muted, fontSize: 13, fontStyle: 'italic' }}>This message was deleted</Text> : message.body ? <Text style={{ color: mine ? '#FFFFFF' : c.text, fontSize: 14, lineHeight: 20 }}>{message.body}</Text> : null}
                    <View style={{ flexDirection: 'row', justifyContent: 'flex-end', alignItems: 'center', gap: 7, marginTop: 5 }}>
                      <Text style={{ color: mine ? '#FFFFFFBB' : c.muted, fontSize: 9 }}>{new Date(message.createdAt).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}{message.editedAt && !message.deletedAt ? ' · Edited' : ''}</Text>
                      {mine && message.readAt ? <Text style={{ color: '#BCE6FF', fontSize: 9 }}>Seen</Text> : null}
                      {message.status === 'sending' ? <Text style={{ color: mine ? '#FFFFFFBB' : c.muted, fontSize: 9 }}>Sending</Text> : null}
                      {message.status === 'failed' ? <Pressable onPress={() => retryMessage(message)}><Text style={{ color: '#FFB7B7', fontSize: 10, fontWeight: '800' }}>Retry</Text></Pressable> : null}
                    </View>
                    <Pressable onPress={() => setChatReplyTo(message)} style={{ marginTop: 6, alignSelf: 'flex-end' }}><Text style={{ color: mine ? '#FFFFFFBB' : c.primary, fontSize: 9, fontWeight: '700' }}>Reply</Text></Pressable>
                  </Pressable>
                );
              })}
              {chatTypingIds.length > 0 ? <Text style={{ color: c.muted, fontSize: 11 }}>Someone is typing…</Text> : null}
            </ScrollView>
            {editingChatMessage ? <View style={{ flexDirection: 'row', alignItems: 'center', paddingHorizontal: 12, paddingVertical: 7, backgroundColor: c.surfaceAlt, borderRadius: 9, marginBottom: 8, borderWidth: 1, borderColor: c.border }}><Text style={{ color: c.primary, flex: 1, fontSize: 11, fontWeight: '800' }}>Editing message</Text><Pressable accessibilityRole="button" accessibilityLabel="Cancel message edit" onPress={() => { setEditingChatMessage(null); setChatDraft(''); }} hitSlop={6} style={{ minWidth: 44, minHeight: 40, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 4 }}><X size={17} color={c.text} /><Text style={{ color: c.text, fontSize: 11, fontWeight: '700' }}>Cancel</Text></Pressable></View> : null}
            {chatReplyTo ? <View style={{ flexDirection: 'row', alignItems: 'center', padding: 9, backgroundColor: c.surfaceAlt, borderRadius: 9, marginBottom: 8 }}>
              <View style={{ flex: 1 }}><Text style={{ color: c.primary, fontSize: 10, fontWeight: '800' }}>Replying to {chatReplyTo.senderName}</Text><Text numberOfLines={1} style={{ color: c.muted, fontSize: 11 }}>{chatReplyTo.body || 'Attachment'}</Text></View>
              <Pressable accessibilityRole="button" accessibilityLabel="Cancel reply" onPress={() => setChatReplyTo(null)} hitSlop={6} style={{ minWidth: 44, minHeight: 40, alignItems: 'center', justifyContent: 'center' }}><X size={17} color={c.text} /></Pressable>
            </View> : null}
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: 7, borderTopWidth: 1, borderColor: c.border, paddingTop: 10 }}>
              <Pressable accessibilityLabel="Attach photo" onPress={() => void sendChatImage()} disabled={chatSending} style={{ width: 38, height: 44, alignItems: 'center', justifyContent: 'center' }}>
                <ImagePlus size={19} color={c.primary} />
              </Pressable>
              <Pressable accessibilityLabel={chatRecording ? 'Stop and send voice note' : 'Record voice note'}
                onPress={() => chatRecording ? void stopAndSendChatVoice() : void startChatVoiceRecording()}
                disabled={chatSending} style={{ width: 38, height: 44, alignItems: 'center', justifyContent: 'center' }}>
                {chatRecording ? <View style={{ width: 13, height: 13, borderRadius: 3, backgroundColor: '#D94848' }} /> : <Mic size={19} color={c.primary} />}
              </Pressable>
              <TextInput value={chatDraft} onChangeText={handleChatDraftChange} placeholder={editingChatMessage ? 'Edit your message…' : chatRecording ? 'Recording voice note…' : 'Write a message...'} editable={!chatRecording} placeholderTextColor={c.muted} multiline style={{ flex: 1, minHeight: 44, maxHeight: 100, color: c.text, backgroundColor: c.surfaceAlt, borderRadius: 12, paddingHorizontal: 13, paddingVertical: 10 }} />
              <Pressable onPress={() => editingChatMessage ? void saveEditedChatMessage() : void sendChatMessage()} disabled={!chatDraft.trim() || chatSending || chatRecording} style={{ width: 44, height: 44, borderRadius: 12, alignItems: 'center', justifyContent: 'center', backgroundColor: c.primaryAction, opacity: chatDraft.trim() && !chatSending && !chatRecording ? 1 : 0.45 }}>
                {chatSending ? <ActivityIndicator color="#FFFFFF" size="small" /> : editingChatMessage ? <Text style={{ color: '#FFFFFF', fontSize: 11, fontWeight: '800' }}>Save</Text> : <Send size={18} color="#FFFFFF" />}
              </Pressable>
            </View>
          </View>
        );
      }
      const visibleChats = chatItems.filter(item => (item.title + ' ' + item.subtitle + ' ' + item.lastMessage).toLowerCase().includes(chatQuery.toLowerCase()));
      return (
        <View style={{ paddingTop: 14 }}>
          <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' }}>
            <View>
              <Text style={[s.eyebrow, { color: c.primary }]}>YOUR INBOX</Text>
              <Text style={{ color: c.text, fontSize: 25, fontWeight: '800', marginTop: 5 }}>Chats</Text>
            </View>
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
              <Pressable accessibilityRole="button" accessibilityLabel="Close chats" onPress={() => navigateTab('Home')} style={{ width: 42, height: 42, borderRadius: 12, borderWidth: 1, borderColor: c.border, alignItems: 'center', justifyContent: 'center' }}>
                <ArrowLeft size={19} color={c.text} />
              </Pressable>
              <Pressable accessibilityRole="button" accessibilityLabel="Start a new chat" onPress={() => setNewChatOpen(true)} style={{ backgroundColor: c.primaryAction, width: 42, height: 42, borderRadius: 12, alignItems: 'center', justifyContent: 'center' }}>
                <Plus size={20} color="#FFFFFF" />
              </Pressable>
            </View>
          </View>
          <View style={{ marginTop: 13, flexDirection: 'row', alignItems: 'center', backgroundColor: c.surfaceAlt, borderRadius: 10, paddingHorizontal: 12 }}>
            <Search size={17} color={c.muted} />
            <TextInput value={chatQuery} onChangeText={setChatQuery} placeholder="Search conversations" placeholderTextColor={c.muted} style={{ flex: 1, padding: 13, color: c.text }} />
          </View>
          {chatError ? <Text style={{ color: '#D94848', fontSize: 11, marginTop: 10 }}>{chatError}</Text> : null}
          {chatLoading && chatItems.length === 0 ? (
            <View accessibilityRole="progressbar" style={{ marginTop: 20, gap: 17 }}>
              {[0,1,2].map(index => <View key={index} style={{ flexDirection: 'row', alignItems: 'center', gap: 12 }}>
                <View style={{ width: 47, height: 47, borderRadius: 24, backgroundColor: c.surfaceAlt }} />
                <View style={{ flex: 1, gap: 7 }}>
                  <View style={{ width: '48%', height: 11, borderRadius: 5, backgroundColor: c.surfaceAlt }} />
                  <View style={{ width: '76%', height: 9, borderRadius: 5, backgroundColor: c.surfaceAlt }} />
                </View>
              </View>)}
            </View>
          ) : null}
          {!chatLoading && visibleChats.length === 0 && (
            <View style={{ paddingVertical: 34, paddingHorizontal: 18, alignItems: 'center' }}>
              <MessageCircle size={30} color={c.muted} />
              <Text style={{ color: c.text, fontSize: 15, fontWeight: '700', marginTop: 12 }}>No conversations yet</Text>
              <Text style={{ color: c.muted, fontSize: 12, textAlign: 'center', marginTop: 6, lineHeight: 18 }}>Start a direct chat or create a group with people on LOOP.</Text>
              <Pressable onPress={() => setNewChatOpen(true)} style={{ backgroundColor: c.primaryAction, paddingHorizontal: 17, paddingVertical: 11, borderRadius: 10, marginTop: 15 }}><Text style={{ color: '#FFFFFF', fontWeight: '800', fontSize: 12 }}>Start a chat</Text></Pressable>
            </View>
          )}
          {visibleChats.map(item => (
            <Pressable key={item.id} onPress={() => { setChatError(''); setSelectedChat(item.id); }} onLongPress={() => void toggleConversationPin(item)} style={{ flexDirection: 'row', alignItems: 'center', gap: 12, paddingVertical: 14, borderBottomWidth: 1, borderColor: c.border }}>
              <Avatar name={item.title} imageUrl={item.avatarUrl} size={47} />
              <View style={{ flex: 1 }}>
                <View style={{ flexDirection: 'row', alignItems: 'center', gap: 5 }}><Text style={{ color: c.text, fontWeight: '800', fontSize: 14 }}>{item.title}</Text>{item.pinned ? <Pin size={11} color={c.primary} /> : null}</View>
                <Text style={{ color: c.muted, fontSize: 11, marginTop: 3 }}>{item.subtitle}</Text>
                <Text numberOfLines={1} style={{ color: c.muted, fontSize: 12, marginTop: 5 }}>{item.lastMessage}</Text>
              </View>
              <View style={{ alignItems: 'flex-end', gap: 7 }}>
                <Text style={{ color: c.muted, fontSize: 10 }}>{new Date(item.lastMessageAt).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}</Text>
                {item.unreadCount > 0 ? <View style={{ minWidth: 20, height: 20, borderRadius: 10, backgroundColor: c.primaryAction, alignItems: 'center', justifyContent: 'center', paddingHorizontal: 5 }}><Text style={{ color: '#FFFFFF', fontSize: 10, fontWeight: '800' }}>{item.unreadCount > 99 ? '99+' : item.unreadCount}</Text></View> : null}
              </View>
              <ChevronRight size={16} color={c.muted} />
            </Pressable>
          ))}
        </View>
      );
    }

    if (activeTab === 'Notifications') {
      const unreadCount = notifications.filter(item => !item.readAt).length;
      const openNotification = async (item: LoopNotification) => {
        if (!item.readAt) {
          try {
            await markNotificationRead(item.id);
            setNotifications(current => current.map(value => value.id === item.id
              ? { ...value, readAt: new Date().toISOString() }
              : value));
            setNotificationsError('');
          } catch (error) {
            setNotificationsError(error instanceof Error ? error.message : 'Could not update notification.');
          }
        }
        if (item.entityType === 'conversation' && item.entityId) {
          setSelectedChat(item.entityId);
          setActiveTab('Chats');
        } else if (item.entityType === 'post' && item.entityId) {
          setSelectedPostId(item.entityId);
          setActiveTab('Home');
        } else if (item.entityType === 'community' && item.entityId) {
          setCommunityScope('Joined');
          setActiveTab('Communities');
          if (item.kind === 'community_request' && session?.user.id) {
            try {
              const items = await loadCommunities(session.user.id);
              setCommunityItems(items);
              const community = items.find(value => value.id === item.entityId);
              if (community) setRequestsCommunity(community);
            } catch (error) { setCommunityError(error instanceof Error ? error.message : 'Community requests could not be opened.'); }
          }
        } else if (item.entityType === 'profile' && item.entityId) {
          const { data } = await supabase.from('profiles').select('id,username,display_name,avatar_url,bio,role_label').eq('id',item.entityId).maybeSingle();
          if (data) { setViewProfile(data as Profile); setActiveTab('Profile'); }
        }
      };
      return (
        <View style={{ paddingTop: 18 }}>
          <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginBottom: 15 }}>
            <View>
              <Text style={[s.eyebrow, { color: c.primary }]}>YOUR UPDATES</Text>
              <Text style={{ color: c.text, fontSize: 25, fontWeight: '800', marginTop: 5 }}>Notifications</Text>
            </View>
            {unreadCount > 0 ? <Pressable onPress={async () => {
              try { await markAllNotificationsRead(); setNotifications(current => current.map(item => ({ ...item, readAt: item.readAt ?? new Date().toISOString() }))); }
              catch (error) { setNotificationsError(error instanceof Error ? error.message : 'Could not mark notifications read.'); }
            }}><Text style={{ color: c.primary, fontSize: 11, fontWeight: '800' }}>Mark all read</Text></Pressable> : null}
          </View>
          {notificationsError ? <Text style={{ color: '#D94848', fontSize: 12, marginBottom: 10 }}>{notificationsError}</Text> : null}
          {notificationsLoading && notifications.length === 0 ? <ActivityIndicator color={c.primary} style={{ marginTop: 30 }} /> : null}
          {notifications.map(item => (
            <Pressable key={item.id} onPress={() => void openNotification(item)} style={{ flexDirection: 'row', alignItems: 'center', gap: 11, paddingVertical: 14, borderBottomWidth: 1, borderColor: c.border, backgroundColor: item.readAt ? 'transparent' : c.primaryTint, paddingHorizontal: 8, borderRadius: 9 }}>
              <Avatar name={item.actorName} imageUrl={item.actorAvatar} size={42} />
              <View style={{ flex: 1 }}>
                <Text style={{ color: c.text, fontSize: 13, fontWeight: item.readAt ? '500' : '800' }}>{item.actorName} {item.kind === 'like' ? 'liked your post' : item.kind === 'comment' ? 'commented on your post' : item.kind === 'reply' ? 'replied to your comment' : item.kind === 'follow' ? 'started following you' : item.kind === 'message' ? 'sent you a message' : item.kind === 'community_request' ? 'requested to join your community' : item.kind === 'community_join' ? 'approved your community request' : 'sent you an update'}</Text>
                <Text style={{ color: c.muted, fontSize: 10, marginTop: 5 }}>{new Date(item.createdAt).toLocaleString()}</Text>
              </View>
              {!item.readAt ? <View style={{ width: 7, height: 7, borderRadius: 4, backgroundColor: c.primaryAction }} /> : null}
            </Pressable>
          ))}
          {!notificationsLoading && notifications.length === 0 ? <View style={{ alignItems: 'center', paddingVertical: 42 }}><Bell size={28} color={c.muted} /><Text style={{ color: c.text, fontSize: 15, fontWeight: '800', marginTop: 12 }}>You are all caught up</Text><Text style={{ color: c.muted, fontSize: 12, marginTop: 5 }}>New activity will appear here.</Text></View> : null}
        </View>
      );
    }

    if (activeTab === 'Profile') {
      const viewingOwnProfile = !viewProfile || viewProfile.id === session?.user.id;

      return (
        <View style={{ paddingTop: 22, paddingBottom: 24 }}>
          {viewingOwnProfile && profileStatus === 'loading' ? (
            <View accessibilityRole="progressbar" style={{ paddingVertical: 45, alignItems: 'center' }}>
              <Text style={{ color: c.muted }}>Loading your profile…</Text>
            </View>
          ) : viewingOwnProfile && profileStatus === 'offline' ? (
            <View style={{ paddingVertical: 35, alignItems: 'center' }}>
              <Text style={{ color: c.text, fontSize: 17, fontWeight: '800' }}>Profile unavailable</Text>
              <Text style={{ color: c.muted, marginTop: 8, textAlign: 'center' }}>
                Check your connection and try again.
              </Text>
              <Pressable
                accessibilityRole="button"
                onPress={() => setProfileReloadKey(current => current + 1)}
                style={{ marginTop: 16, padding: 12, backgroundColor: c.primaryAction, borderRadius: 9 }}
              >
                <Text style={{ color: '#FFFFFF', fontWeight: '700' }}>Retry</Text>
              </Pressable>
            </View>
          ) : !session ? (
            <View style={{ paddingVertical: 35, alignItems: 'center' }}>
              <UserRound size={38} color={c.muted} />
              <Text style={{ color: c.text, fontSize: 19, fontWeight: '800', marginTop: 13 }}>
                Sign in to create your profile
              </Text>
              <Text style={{ color: c.muted, textAlign: 'center', marginTop: 7 }}>
                Your profile details will appear here after you sign in.
              </Text>
              <Pressable
                accessibilityRole="button"
                onPress={() => router.push('/(auth)/sign-in')}
                style={{ marginTop: 18, minHeight: 46, paddingHorizontal: 22, borderRadius: 9, backgroundColor: c.primaryAction, alignItems: 'center', justifyContent: 'center' }}
              >
                <Text style={{ color: '#FFFFFF', fontWeight: '800' }}>Sign in</Text>
              </Pressable>
              <Pressable
                accessibilityRole="button"
                onPress={() => router.push('/(auth)/sign-up')}
                style={{ marginTop: 10, minHeight: 44, paddingHorizontal: 22, borderRadius: 9, borderWidth: 1, borderColor: c.border, alignItems: 'center', justifyContent: 'center' }}
              >
                <Text style={{ color: c.text, fontWeight: '700' }}>Create an account</Text>
              </Pressable>
            </View>
          ) : (
            <>
              <View style={{ alignItems: 'center', paddingBottom: 22 }}>
                <Avatar name={displayedProfile?.display_name ?? displayedProfile?.username ?? 'LOOP member'} imageUrl={displayedProfile?.avatar_url} size={84} />

                <Text style={{ color: c.text, fontSize: 21, fontWeight: '800', marginTop: 13 }}>
                  {displayedProfile?.display_name ?? 'Complete your profile'}
                </Text>
                {!!displayedProfile?.username && (
                  <Text style={{ color: c.muted, fontSize: 12, marginTop: 5 }}>
                    @{displayedProfile.username}
                  </Text>
                )}
                {!!displayedProfile?.role_label && <Text style={{ color: c.primary, fontSize: 12, fontWeight: '700', marginTop: 7 }}>{displayedProfile.role_label}</Text>}
                {!!displayedProfile?.bio && <Text style={{ color: c.muted, fontSize: 13, lineHeight: 20, textAlign: 'center', marginTop: 9, maxWidth: 300 }}>{displayedProfile.bio}</Text>}
                {viewingOwnProfile ? (
                  <>
                    <View style={{ flexDirection: 'row', gap: 8, marginTop: 17 }}>
                      <Pressable
                        accessibilityRole="button"
                        onPress={openProfileEditor}
                        style={{ minHeight: 44, paddingHorizontal: 20, justifyContent: 'center', borderRadius: 9, borderWidth: 1, borderColor: c.border }}
                      >
                        <Text style={{ color: c.text, fontWeight: '700', fontSize: 13 }}>Edit profile</Text>
                      </Pressable>
                      <Pressable
                        accessibilityRole="button"
                        accessibilityLabel="Share profile"
                        onPress={() => void shareProfile(displayedProfile)}
                        style={{ minHeight: 44, paddingHorizontal: 16, justifyContent: 'center', borderRadius: 9, backgroundColor: c.primaryAction }}
                      >
                        <Text style={{ color: '#FFFFFF', fontWeight: '700', fontSize: 13 }}>Share profile</Text>
                      </Pressable>
                    </View>
                  </>
                ) : (
                  <View style={{ flexDirection: 'row', alignItems: 'center', gap: 9, marginTop: 17 }}>
                    <Pressable
                      accessibilityRole="button"
                      accessibilityState={{ disabled: followBusy || profileStatsLoading }}
                      disabled={followBusy || profileStatsLoading || !!profileStatsError}
                      onPress={toggleFollow}
                      style={{
                        minHeight: 44, paddingHorizontal: 24, justifyContent: 'center', borderRadius: 9,
                        backgroundColor: profileStats?.isFollowing ? c.surfaceAlt : c.primaryAction,
                        borderWidth: profileStats?.isFollowing ? 1 : 0, borderColor: c.border,
                      }}
                    >
                      <Text style={{ color: profileStats?.isFollowing ? c.text : '#FFFFFF', fontWeight: '700', fontSize: 13 }}>
                        {followBusy ? 'Updating…' : profileStats?.isFollowing ? 'Following' : 'Follow'}
                      </Text>
                    </Pressable>
                    {displayedProfile ? <Pressable accessibilityRole="button" accessibilityLabel="Share profile" onPress={() => void shareProfile(displayedProfile)} style={{ width: 44, height: 44, borderRadius: 9, borderWidth: 1, borderColor: c.border, alignItems: 'center', justifyContent: 'center' }}><Share2 size={18} color={c.text} /></Pressable> : null}
                    {displayedProfile ? <Pressable accessibilityLabel="Account options" onPress={() => showUserOptions(displayedProfile)} style={{ width: 44, height: 44, borderRadius: 9, borderWidth: 1, borderColor: c.border, alignItems: 'center', justifyContent: 'center' }}><MoreHorizontal size={20} color={c.text} /></Pressable> : null}
                  </View>
                )}
              </View>

              {profileStatsError ? (
                <View style={{ paddingVertical: 10, alignItems: 'center' }}>
                  <Text accessibilityRole="alert" style={{ color: c.muted, textAlign: 'center' }}>{profileStatsError}</Text>
                  <Pressable onPress={() => setProfileStatsReloadKey(value => value + 1)} style={{ padding: 10 }}>
                    <Text style={{ color: c.primary, fontWeight: '700' }}>Retry</Text>
                  </Pressable>
                </View>
              ) : null}

              <View style={{
                flexDirection: 'row', borderTopWidth: 1, borderBottomWidth: 1,
                borderColor: c.border, paddingVertical: 17,
              }}>
                {[
                  ['Posts', profileStats?.posts],
                  ['Followers', profileStats?.followers],
                  ['Following', profileStats?.following],
                ].map(([label, value]) => (
                  <View key={label} style={{ flex: 1, alignItems: 'center' }}>
                    <Text style={{ color: c.text, fontSize: 18, fontWeight: '800' }}>
                      {profileStatsLoading ? '…' : value ?? '—'}
                    </Text>
                    <Text style={{ color: c.muted, fontSize: 11, marginTop: 4 }}>{label}</Text>
                  </View>
                ))}
              </View>

              {viewingOwnProfile ? (
                <View style={{ marginTop: 16, padding: 15, borderRadius: 12, borderWidth: 1, borderColor: c.border, backgroundColor: c.surface }}>
                  <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginBottom: 12 }}>
                    <View>
                      <Text style={{ color: c.text, fontSize: 14, fontWeight: '800' }}>Creator overview</Text>
                      <Text style={{ color: c.muted, fontSize: 10, marginTop: 3 }}>Your activity over the last 30 days</Text>
                    </View>
                    {creatorAnalyticsLoading ? <ActivityIndicator size="small" color={c.primary} /> : null}
                  </View>
                  {creatorAnalyticsError ? (
                    <View>
                      <Text accessibilityRole="alert" style={{ color: c.muted, fontSize: 11 }}>{creatorAnalyticsError}</Text>
                      <Pressable onPress={() => setProfileStatsReloadKey(value => value + 1)} style={{ alignSelf: 'flex-start', paddingTop: 8 }}>
                        <Text style={{ color: c.primary, fontSize: 11, fontWeight: '700' }}>Retry analytics</Text>
                      </Pressable>
                    </View>
                  ) : creatorAnalytics ? (
                    <>
                      <View style={{ flexDirection: 'row', gap: 7 }}>
                        {[
                          ['Posts', creatorAnalytics.posts],
                          ['Likes', creatorAnalytics.likes],
                          ['Comments', creatorAnalytics.comments],
                        ].map(([label, value]) => (
                          <View key={String(label)} style={{ flex: 1, paddingVertical: 11, paddingHorizontal: 8, borderRadius: 9, backgroundColor: c.surfaceAlt }}>
                            <Text style={{ color: c.text, fontSize: 17, fontWeight: '800' }}>{value}</Text>
                            <Text style={{ color: c.muted, fontSize: 10, marginTop: 3 }}>{label}</Text>
                          </View>
                        ))}
                      </View>
                      {creatorAnalytics.topPost ? (
                        <View style={{ marginTop: 12, paddingTop: 11, borderTopWidth: 1, borderColor: c.border }}>
                          <Text style={{ color: c.primary, fontSize: 10, fontWeight: '800' }}>TOP POST · {creatorAnalytics.topPost.engagements} ENGAGEMENTS</Text>
                          <Text numberOfLines={2} style={{ color: c.text, fontSize: 11, lineHeight: 16, marginTop: 5 }}>{creatorAnalytics.topPost.content || 'Media post'}</Text>
                        </View>
                      ) : (
                        <Text style={{ color: c.muted, fontSize: 11, marginTop: 12 }}>Publish a post to start seeing your creator activity here.</Text>
                      )}
                    </>
                  ) : (
                    <Text style={{ color: c.muted, fontSize: 11 }}>{creatorAnalyticsLoading ? 'Calculating your activity…' : 'Analytics are not available yet.'}</Text>
                  )}
                </View>
              ) : null}

              <View style={{ flexDirection: 'row', marginTop: 18, borderBottomWidth: 1, borderColor: c.border }}>
                {['Posts', 'Media', ...(viewingOwnProfile ? ['Saved'] : [])].map(item => (
                  <Pressable
                    key={item}
                    accessibilityRole="tab"
                    accessibilityState={{ selected: profileTab === item }}
                    onPress={() => setProfileTab(item)}
                    style={{
                      flex: 1, minHeight: 48, alignItems: 'center', justifyContent: 'center',
                      borderBottomWidth: profileTab === item ? 2 : 0,
                      borderColor: c.primary,
                    }}
                  >
                    <Text style={{
                      color: profileTab === item ? c.primary : c.muted,
                      fontWeight: '700', fontSize: 12,
                    }}>{item}</Text>
                  </Pressable>
                ))}
              </View>

              {profileContentError ? <Text style={{ color: '#D94848', paddingVertical: 12 }}>{profileContentError}</Text> : null}
              {profileContentLoading ? <ActivityIndicator color={c.primary} style={{ marginTop: 22 }} /> : null}
              {profileTab === 'Posts' || profileTab === 'Media' || profileTab === 'Saved' ? (
                <View style={{ paddingTop: 10 }}>
                  {profilePosts.map(post => (
                    <Pressable key={post.feedId ?? String(post.id)} onPress={() => setSelectedPostId(post.id)} style={{ paddingVertical: 15, borderBottomWidth: 1, borderColor: c.border }}>
                      {post.isRepost ? <Text style={{ color: c.muted, fontSize: 10, fontWeight: '700', marginBottom: 8 }}>{viewingOwnProfile ? 'You reposted' : (displayedProfile?.display_name ?? 'This user') + ' reposted'}</Text> : null}
                      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 9 }}>
                        <Avatar name={post.author} imageUrl={post.profile?.avatar_url} size={34} />
                        <View style={{ flex: 1 }}><Text style={{ color: c.text, fontSize: 12, fontWeight: '800' }}>{post.author}</Text><Text style={{ color: c.muted, fontSize: 10, marginTop: 2 }}>{post.time} · {post.tag}</Text></View>
                        {viewingOwnProfile && post.userId === session?.user.id && !post.isRepost ? (
                          <Pressable accessibilityRole="button" accessibilityLabel="Post options" onPress={event => { event.stopPropagation(); showPostOptions(post); }} hitSlop={8} style={{ width: 38, height: 38, alignItems: 'center', justifyContent: 'center' }}>
                            <MoreHorizontal size={19} color={c.muted} />
                          </Pressable>
                        ) : null}
                      </View>
                      {post.repostQuote ? <Text style={{ color: c.text, fontSize: 13, lineHeight: 19, marginTop: 9, marginBottom: 4 }}>{post.repostQuote}</Text> : null}
                      <Text numberOfLines={5} style={{ color: c.text, fontSize: 13, lineHeight: 20, marginTop: 10 }}>{post.content}</Text>
                      {post.media?.filter(item => item.kind === 'image' && item.url).length ? <ScrollView horizontal showsHorizontalScrollIndicator={false} style={{ marginTop: 9 }}>
                        {post.media.filter(item => item.kind === 'image' && item.url).map((item,index) => <Image key={item.path ?? index} source={{ uri: item.url }} style={{ width: 145, height: Math.max(90, Math.min(190, 145 / (item.aspectRatio ?? 1.3))), borderRadius: 9, marginRight: 7 }} resizeMode="contain" />)}
                      </ScrollView> : null}
                      <Text style={{ color: c.muted, fontSize: 10, marginTop: 9 }}>{post.likes} likes · {post.commentCount} comments</Text>
                    </Pressable>
                  ))}
                  {!profileContentLoading && profilePosts.length === 0 ? <View style={{ paddingVertical: 28 }}>
                    <Text style={{ color: c.muted, textAlign: 'center' }}>{profileTab === 'Media' ? 'No media posts yet.' : profileTab === 'Saved' ? 'No saved posts yet.' : 'No posts yet.'}</Text>
                    {viewingOwnProfile ? <Pressable onPress={() => setActiveTab('Create')} style={{ alignSelf: 'center', marginTop: 14, padding: 12, backgroundColor: c.primaryAction, borderRadius: 9 }}><Text style={{ color: '#FFFFFF', fontWeight: '700' }}>Create a post</Text></Pressable> : null}
                  </View> : null}
                </View>
              ) : null}
            </>
          )}

          {viewingOwnProfile && <Pressable
            accessibilityRole="button"
            onPress={() => setShowSettings(true)}
            style={{
              minHeight: 54, flexDirection: 'row', alignItems: 'center',
              justifyContent: 'space-between', paddingVertical: 12,
              borderTopWidth: 1, borderColor: c.border, marginTop: 18,
            }}
          >
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10 }}>
              <Settings size={18} color={c.text} />
              <Text style={{ color: c.text, fontWeight: '700' }}>Settings and preferences</Text>
            </View>
            <ChevronRight size={17} color={c.muted} />
          </Pressable>}

          {viewingOwnProfile && <Modal
              visible={editProfileOpen}
              transparent
              animationType="slide"
              onRequestClose={() => setEditProfileOpen(false)}
            >
            <KeyboardAvoidingView
              behavior={Platform.OS === 'ios' ? 'padding' : undefined}
              style={{ flex: 1, justifyContent: 'flex-end', backgroundColor: '#0009' }}
            >
              <View style={{
                backgroundColor: c.surface, padding: 22,
                borderTopLeftRadius: 22, borderTopRightRadius: 22,
              }}>
                <View style={{
                  flexDirection: 'row', justifyContent: 'space-between',
                  alignItems: 'center', marginBottom: 18,
                }}>
                  <Text style={{ color: c.text, fontSize: 18, fontWeight: '800' }}>
                    Edit profile
                  </Text>
                  <Pressable
                    accessibilityRole="button"
                    accessibilityLabel="Close profile editor"
                    hitSlop={10}
                    onPress={() => setEditProfileOpen(false)}
                    style={{ minWidth: 44, minHeight: 44, alignItems: 'center', justifyContent: 'center' }}
                  >
                    <X size={20} color={c.text} />
                  </Pressable>
                </View>

                <Text style={{ color: c.muted, fontSize: 12, marginBottom: 7 }}>Display name</Text>
                <TextInput
                  value={editDisplayName}
                  onChangeText={setEditDisplayName}
                  maxLength={60}
                  placeholder="Your name"
                  placeholderTextColor={c.muted}
                  accessibilityLabel="Display name"
                  style={{
                    minHeight: 48, paddingHorizontal: 13, color: c.text,
                    backgroundColor: c.surfaceAlt, borderRadius: 9, marginBottom: 15,
                  }}
                />
                <Text style={{ color: c.muted, fontSize: 11, marginTop: 8, lineHeight: 17 }}>
                  Your bio, role and profile photo are visible on your public profile. Keep personal contact details private.
                </Text>

                <Text style={{ color: c.muted, fontSize: 12, marginBottom: 7 }}>Username</Text>
                <TextInput
                  value={editUsername}
                  onChangeText={value => setEditUsername(value.toLowerCase().replace(/[^a-z0-9_]/g, ''))}
                  maxLength={24}
                  autoCapitalize="none"
                  placeholder="username"
                  placeholderTextColor={c.muted}
                  accessibilityLabel="Username"
                  style={{
                    minHeight: 48, paddingHorizontal: 13, color: c.text,
                    backgroundColor: c.surfaceAlt, borderRadius: 9,
                  }}
                />

                <Text style={{ color: c.text, fontSize: 12, fontWeight: '700', marginTop: 14, marginBottom: 6 }}>Bio</Text>
                <TextInput value={editBio} onChangeText={setEditBio} maxLength={280} multiline placeholder="A little about you" placeholderTextColor={c.muted}
                  style={{ minHeight: 78, padding: 12, color: c.text, backgroundColor: c.surfaceAlt, borderRadius: 9, textAlignVertical: 'top' }} />
                <Text style={{ color: c.muted, fontSize: 10, textAlign: 'right', marginTop: 4 }}>{editBio.length}/280</Text>
                <Text style={{ color: c.text, fontSize: 12, fontWeight: '700', marginTop: 12, marginBottom: 6 }}>Role or headline</Text>
                <TextInput value={editRoleLabel} onChangeText={setEditRoleLabel} maxLength={60} placeholder="e.g. Designer, student, founder" placeholderTextColor={c.muted}
                  style={{ minHeight: 48, paddingHorizontal: 13, color: c.text, backgroundColor: c.surfaceAlt, borderRadius: 9 }} />
                <Pressable onPress={async () => {
                  try {
                    const permission = await ImagePicker.requestMediaLibraryPermissionsAsync();
                    if (!permission.granted) throw new Error('Photo library permission is required.');
                    const result = await ImagePicker.launchImageLibraryAsync({ mediaTypes: ['images'], allowsEditing: true, aspect: [1,1], quality: 0.78 });
                    if (!result.canceled && result.assets[0]) setEditAvatarUri(result.assets[0].uri);
                  } catch (error) { Alert.alert('Photo unavailable', error instanceof Error ? error.message : 'Could not select a profile photo.'); }
                }} style={{ minHeight: 44, justifyContent: 'center', borderWidth: 1, borderColor: c.border, borderRadius: 9, marginTop: 14, paddingHorizontal: 13 }}>
                  <Text style={{ color: c.primary, fontSize: 12, fontWeight: '800' }}>{editAvatarUri ? 'Change selected photo' : 'Choose profile photo'}</Text>
                </Pressable>

                <Pressable
                  accessibilityRole="button"
                  disabled={profileSaving}
                  onPress={saveProfile}
                  style={{
                    minHeight: 48, alignItems: 'center', justifyContent: 'center',
                    backgroundColor: c.primaryAction, borderRadius: 9, marginTop: 20,
                    opacity: profileSaving ? 0.6 : 1,
                  }}
                >
                  <Text style={{ color: '#FFFFFF', fontWeight: '800' }}>
                    {profileSaving ? 'Saving…' : 'Save changes'}
                  </Text>
                </Pressable>
              </View>
            </KeyboardAvoidingView>
          </Modal>}

          <InterestOnboardingModal
            visible={interestOnboardingOpen}
            userId={session?.user.id ?? ''}
            colors={{ background: c.bg, surface: c.surface, text: c.text, muted: c.muted, border: c.border, primaryAction: c.primaryAction, primaryTint: c.primaryTint }}
            onComplete={() => setInterestOnboardingOpen(false)}
          />


          <FeedTuningModal
            visible={feedTuningOpen}
            userId={session?.user.id ?? ''}
            colors={{ bg: c.bg, surface: c.surface, surfaceAlt: c.surfaceAlt, text: c.text, muted: c.muted, border: c.border, primary: c.primary, primaryAction: c.primaryAction, primaryTint: c.primaryTint }}
            onClose={() => setFeedTuningOpen(false)}
            onSaved={() => setFeedReloadKey(value => value + 1)}
          />
          <NewChatModal
            visible={newChatOpen}
            userId={session?.user.id ?? ''}
            colors={{ background: c.bg, surface: c.surface, text: c.text, muted: c.muted, border: c.border, primary: c.primary, primaryAction: c.primaryAction }}
            onClose={() => setNewChatOpen(false)}
            onCreated={async conversationId => {
              setNewChatOpen(false);
              setSelectedChat(conversationId);
              if (session?.user.id) {
                try { setChatItems(await loadConversations(session.user.id)); }
                catch (error) { setChatError(error instanceof Error ? error.message : 'Inbox refresh failed.'); }
              }
            }}
          />
          <Modal visible={!!eventsCommunity} animationType="slide" onRequestClose={() => setEventsCommunity(null)}>
            <View style={{ flex: 1, backgroundColor: c.bg, paddingTop: Platform.OS === 'ios' ? 54 : 28, paddingHorizontal: 16, paddingBottom: 16 }}>
              {eventsCommunity ? <CommunityEventsPanel communityId={eventsCommunity.id} canParticipate={eventsCommunity.membership === 'active'} canManage={eventsCommunity.role === 'owner' || eventsCommunity.role === 'moderator'} colors={{ background: c.bg, surface: c.surface, text: c.text, muted: c.muted, border: c.border, primaryAction: c.primaryAction }} onClose={() => setEventsCommunity(null)} /> : null}
            </View>
          </Modal>
          <Modal visible={!!resourcesCommunity} animationType="slide" onRequestClose={() => setResourcesCommunity(null)}>
            <View style={{ flex: 1, backgroundColor: c.bg, paddingTop: Platform.OS === 'ios' ? 54 : 28, paddingHorizontal: 16, paddingBottom: 16 }}>
              {resourcesCommunity ? <CommunityResourcesPanel communityId={resourcesCommunity.id} canParticipate={resourcesCommunity.membership === 'active'} canManage={resourcesCommunity.role === 'owner' || resourcesCommunity.role === 'moderator'} colors={{ background: c.bg, surface: c.surface, text: c.text, muted: c.muted, border: c.border, primaryAction: c.primaryAction }} onClose={() => setResourcesCommunity(null)} /> : null}
            </View>
          </Modal>
          <Modal visible={!!insightsCommunity} animationType="slide" onRequestClose={() => setInsightsCommunity(null)}>
            <View style={{ flex: 1, backgroundColor: c.bg, paddingTop: Platform.OS === 'ios' ? 54 : 28, paddingHorizontal: 16, paddingBottom: 16 }}>
              {insightsCommunity ? <CommunityInsightsPanel communityId={insightsCommunity.id} communityName={insightsCommunity.name} colors={{ background: c.bg, surface: c.surface, text: c.text, muted: c.muted, border: c.border, primaryAction: c.primaryAction }} onClose={() => setInsightsCommunity(null)} /> : null}
            </View>
          </Modal>
          <CommunitySpaceModal
            visible={!!activeCommunity}
            community={activeCommunity}
            userId={session?.user.id ?? ''}
            profile={profile}
            colors={{ background: c.bg, surface: c.surface, text: c.text, muted: c.muted, border: c.border, primaryAction: c.primaryAction }}
            onClose={() => setActiveCommunity(null)}
          />
          <CommunityRequestsModal
            visible={!!requestsCommunity}
            communityId={requestsCommunity?.id ?? null}
            communityName={requestsCommunity?.name ?? 'Community'}
            colors={{ background: c.bg, surface: c.surface, text: c.text, muted: c.muted, border: c.border, primaryAction: c.primaryAction }}
            onClose={() => setRequestsCommunity(null)}
            onUpdated={async () => {
              if (session?.user.id) {
                try { setCommunityItems(await loadCommunities(session.user.id, communityQuery)); }
                catch (error) { setCommunityError(error instanceof Error ? error.message : 'Community refresh failed.'); }
              }
            }}
          />

          <Modal visible={showSettings} transparent animationType="slide" onRequestClose={() => setShowSettings(false)}>
            <View style={{ flex: 1, justifyContent: 'flex-end', backgroundColor: '#0008' }}>
              <ScrollView showsVerticalScrollIndicator={false} style={{ backgroundColor: c.surface, maxHeight: '90%', borderTopLeftRadius: 22, borderTopRightRadius: 22 }} contentContainerStyle={{ padding: 22 }}>
                <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginBottom: 16 }}>
                  <Text style={{ color: c.text, fontSize: 18, fontWeight: '800' }}>Settings</Text>
                  <Pressable
                    accessibilityRole="button"
                    accessibilityLabel="Close settings"
                    hitSlop={10}
                    onPress={() => setShowSettings(false)}
                    style={{ minWidth: 44, minHeight: 44, alignItems: 'center', justifyContent: 'center' }}
                  >
                    <X size={20} color={c.text} />
                  </Pressable>
                </View>
                <View style={{ paddingVertical: 14, borderBottomWidth: 1, borderColor: c.border }}>
                  <View style={{ flexDirection: 'row', alignItems: 'center', gap: 9, marginBottom: 12 }}>
                    {mode === 'light' ? <Sun size={18} color={c.primary} /> : <Moon size={18} color={c.primary} />}
                    <View style={{ flex: 1 }}>
                      <Text style={{ color: c.text, fontWeight: '700' }}>Appearance</Text>
                      <Text style={{ color: c.muted, fontSize: 11, marginTop: 3 }}>Choose how LOOP looks on this device</Text>
                    </View>
                  </View>
                  <View style={{ flexDirection: 'row', gap: 8 }}>
                    {(['light', 'dark', 'system'] as const).map(option => {
                      const selected = appearanceMode === option;
                      return (
                        <Pressable
                          key={option}
                          accessibilityRole="radio"
                          accessibilityState={{ selected }}
                          onPress={() => { void chooseAppearance(option); }}
                          style={{ flex: 1, minHeight: 40, borderRadius: 10, borderWidth: 1, borderColor: selected ? c.primary : c.border, backgroundColor: selected ? c.primaryTint : c.surfaceAlt, alignItems: 'center', justifyContent: 'center' }}
                        >
                          <Text style={{ color: selected ? c.primary : c.muted, fontSize: 12, fontWeight: selected ? '800' : '600', textTransform: 'capitalize' }}>{option}</Text>
                        </Pressable>
                      );
                    })}
                  </View>
                </View>
                <View style={{ paddingVertical: 15, borderBottomWidth: 1, borderColor: c.border }}>
                  <Text style={{ color: c.text, fontWeight: '700' }}>Font style</Text>
                  <Text style={{ color: c.muted, fontSize: 11, lineHeight: 17, marginTop: 4, marginBottom: 12 }}>
                    Choose from distinct bundled typefaces. Your selection changes the app typography and is saved on this device.
                  </Text>
                  <Pressable
                    accessibilityRole="button"
                    accessibilityState={{ expanded: fontPickerExpanded }}
                    onPress={() => setFontPickerExpanded(value => !value)}
                    style={{ minHeight: 54, borderRadius: 12, borderWidth: 1, borderColor: c.primary, backgroundColor: c.primaryTint, paddingHorizontal: 14, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' }}
                  >
                    <View style={{ flex: 1 }}>
                      <NativeText style={{ color: c.primary, fontFamily: FontFamilies[fontTheme], fontSize: 16 }}>{FontThemes[fontTheme].label}</NativeText>
                      <NativeText style={{ color: c.muted, fontSize: 11, marginTop: 3 }}>The quick brown fox · 123</NativeText>
                    </View>
                    <ChevronDown size={19} color={c.primary} />
                  </Pressable>
                  {fontPickerExpanded ? (
                    <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8, marginTop: 10 }}>
                      {Object.entries(FontThemes).map(([key, preset]) => {
                        const selected = fontTheme === key;
                        const sampleFont = FontFamilies[key as FontTheme];
                        return (
                          <Pressable
                            key={key}
                            accessibilityRole="radio"
                            accessibilityLabel={preset.label + ' font'}
                            accessibilityState={{ selected }}
                            onPress={() => { void chooseFontTheme(key as FontTheme); setFontPickerExpanded(false); }}
                            style={{ width: '48%', minHeight: 66, flexGrow: 1, borderRadius: 10, borderWidth: selected ? 2 : 1, borderColor: selected ? c.primary : c.border, backgroundColor: selected ? c.primaryTint : c.surfaceAlt, paddingHorizontal: 11, paddingVertical: 9, justifyContent: 'center' }}
                          >
                            <NativeText numberOfLines={1} style={{ color: selected ? c.primary : c.text, fontFamily: sampleFont, fontSize: 14 }}>{preset.label}</NativeText>
                            <NativeText numberOfLines={1} style={{ color: c.muted, fontFamily: sampleFont, fontSize: 11, marginTop: 4 }}>Aa Bb 123</NativeText>
                          </Pressable>
                        );
                      })}
                    </View>
                  ) : null}
                </View>
                <View style={{ paddingVertical: 15, borderBottomWidth: 1, borderColor: c.border }}>
                  <Text style={{ color: c.text, fontWeight: '700' }}>Colour theme</Text>
                  <Text style={{ color: c.muted, fontSize: 11, lineHeight: 17, marginTop: 4, marginBottom: 12 }}>
                    Choose an accent colour. LOOP&apos;s navy structure and readable surfaces stay consistent in both appearance modes.
                  </Text>
                  <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 10 }}>
                    {Object.entries(AccentThemes).map(([key, preset]) => {
                      const selected = accentTheme === key;
                      const swatch = preset[mode].primary;
                      return (
                        <Pressable
                          key={key}
                          accessibilityRole="radio"
                          accessibilityLabel={preset.label + ' colour theme'}
                          accessibilityState={{ selected }}
                          onPress={() => { void chooseAccentTheme(key as AccentTheme); }}
                          style={{ width: '30%', minHeight: 58, borderRadius: 10, borderWidth: selected ? 2 : 1, borderColor: selected ? swatch : c.border, backgroundColor: c.surfaceAlt, padding: 8, flexDirection: 'row', alignItems: 'center', gap: 7 }}
                        >
                          <View style={{ width: 19, height: 19, borderRadius: 10, backgroundColor: swatch, borderWidth: 1, borderColor: c.border }} />
                          <Text numberOfLines={1} style={{ color: c.text, fontSize: 11, fontWeight: selected ? '800' : '600', flexShrink: 1 }}>
                            {preset.label}
                          </Text>
                          {selected ? <Text style={{ color: swatch, fontWeight: '900' }}>✓</Text> : null}
                        </Pressable>
                      );
                    })}
                  </View>
                </View>
                <Pressable
                  accessibilityRole="button"
                  onPress={() => setInterestOnboardingOpen(true)}
                  style={{ minHeight: 48, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', borderTopWidth: 1, borderColor: c.border, marginTop: 8 }}
                >
                  <View><Text style={{ color: c.text, fontWeight: '700' }}>Manage interests</Text><Text style={{ color: c.muted, fontSize: 11, marginTop: 3 }}>Choose what shapes your For You feed</Text></View>
                  <ChevronRight size={17} color={c.muted} />
                </Pressable>
                <Pressable
                  accessibilityRole="button"
                  onPress={() => setFeedTuningOpen(true)}
                  style={{ minHeight: 48, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', borderTopWidth: 1, borderColor: c.border, marginTop: 8 }}
                >
                  <View><Text style={{ color: c.text, fontWeight: '700' }}>Tune feed topics</Text><Text style={{ color: c.muted, fontSize: 11, marginTop: 3 }}>Temporarily show more or less of topics</Text></View>
                  <ChevronRight size={17} color={c.muted} />
                </Pressable>
                <Pressable
                  accessibilityRole="button"
                  onPress={() => { void openNotificationPreferences(); }}
                  style={{ minHeight: 52, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', borderTopWidth: 1, borderColor: c.border, marginTop: 8 }}
                >
                  <View>
                    <Text style={{ color: c.text, fontWeight: '700' }}>Notification preferences</Text>
                    <Text style={{ color: c.muted, fontSize: 11, marginTop: 3 }}>Control which push alerts LOOP sends</Text>
                  </View>
                  <ChevronRight size={17} color={c.muted} />
                </Pressable>
                <Pressable
                  onPress={() => setDataSaver(value => !value)}
                  style={{ minHeight: 52, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' }}
                >
                  <View>
                    <Text style={{ color: c.text, fontWeight: '600' }}>Data saver / Lite mode</Text>
                    <Text style={{ color: c.muted, fontSize: 11, marginTop: 4 }}>Reduce media use when supported</Text>
                  </View>
                  <Text style={{ color: dataSaver ? c.primary : c.muted, fontWeight: '700', fontSize: 12 }}>
                    {dataSaver ? 'ON' : 'OFF'}
                  </Text>
                </Pressable>
                <Text style={{ color: c.muted, fontSize: 10, lineHeight: 16, marginTop: 8 }}>
                  Personalisation uses your selected interests when enabled. Optional in-app analytics and promotional messages are not currently used.
                </Text>
                <Pressable
                  accessibilityRole="button"
                  onPress={() => router.push('/privacy-policy')}
                  style={{ minHeight: 46, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', borderTopWidth: 1, borderColor: c.border, marginTop: 8 }}
                >
                  <Text style={{ color: c.text, fontWeight: '600' }}>Privacy Policy (draft)</Text>
                  <ChevronRight size={17} color={c.muted} />
                </Pressable>
                <Pressable
                  accessibilityRole="button"
                  onPress={() => router.push('/terms-of-service')}
                  style={{ minHeight: 46, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', borderTopWidth: 1, borderColor: c.border }}
                >
                  <Text style={{ color: c.text, fontWeight: '600' }}>Terms of Service (draft)</Text>
                  <ChevronRight size={17} color={c.muted} />
                </Pressable>
                <Pressable
                  accessibilityRole="button"
                  onPress={() => { void openPrivacyPreferences(); }}
                  style={{ minHeight: 52, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', borderTopWidth: 1, borderColor: c.border, marginTop: 8 }}
                >
                  <View>
                    <Text style={{ color: c.text, fontWeight: '700' }}>Privacy & consent preferences</Text>
                    <Text style={{ color: c.muted, fontSize: 11, marginTop: 3 }}>Manage optional data use</Text>
                  </View>
                  <ChevronRight size={17} color={c.muted} />
                </Pressable>
                <Pressable
                  accessibilityRole="button"
                  onPress={() => {
                    setDeleteAccountConfirmation('');
                    setDeleteAccountError('');
                    setDeleteAccountOpen(true);
                  }}
                  style={{ minHeight: 50, alignItems: 'center', justifyContent: 'center', borderTopWidth: 1, borderColor: c.border, marginTop: 12 }}
                >
                  <Text style={{ color: c.danger, fontWeight: '700' }}>Delete account</Text>
                </Pressable>
                {signOutError ? (
                  <Text accessibilityRole="alert" style={{ color: c.danger, fontSize: 12, lineHeight: 18, marginTop: 12 }}>
                    Could not sign out: {signOutError}
                  </Text>
                ) : null}
                <Pressable
                  accessibilityRole="button"
                  onPress={confirmSignOut}
                  disabled={signingOut}
                  style={{ minHeight: 52, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 9, borderTopWidth: 1, borderColor: c.border, marginTop: 14, opacity: signingOut ? 0.65 : 1 }}
                >
                  {signingOut ? (
                    <ActivityIndicator color={c.danger} />
                  ) : (
                    <LogOut size={18} color={c.danger} />
                  )}
                  <Text style={{ color: c.danger, fontWeight: '700' }}>
                    {signingOut ? 'Signing out…' : 'Sign out'}
                  </Text>
                </Pressable>
              </ScrollView>
            </View>
          </Modal>

          <Modal
            visible={notificationPreferencesOpen}
            transparent
            animationType="slide"
            onRequestClose={() => setNotificationPreferencesOpen(false)}
          >
            <View style={{ flex: 1, justifyContent: 'flex-end', backgroundColor: '#0008' }}>
              <ScrollView
                style={{ backgroundColor: c.surface, maxHeight: '82%', borderTopLeftRadius: 22, borderTopRightRadius: 22 }}
                contentContainerStyle={{ padding: 22 }}
                keyboardShouldPersistTaps="handled"
              >
                <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginBottom: 10 }}>
                  <View>
                    <Text style={{ color: c.text, fontSize: 19, fontWeight: '800' }}>Notification preferences</Text>
                    <Text style={{ color: c.muted, fontSize: 11, marginTop: 3 }}>Choose which push alerts you receive.</Text>
                  </View>
                  <Pressable
                    accessibilityRole="button"
                    accessibilityLabel="Close notification preferences"
                    onPress={() => setNotificationPreferencesOpen(false)}
                    style={{ minWidth: 44, minHeight: 44, alignItems: 'center', justifyContent: 'center' }}
                  >
                    <X size={20} color={c.text} />
                  </Pressable>
                </View>
                {notificationPreferencesLoading ? (
                  <View style={{ paddingVertical: 30, alignItems: 'center' }}>
                    <ActivityIndicator color={c.primary} />
                    <Text style={{ color: c.muted, fontSize: 12, marginTop: 10 }}>Loading preferences…</Text>
                  </View>
                ) : (
                  <>
                    {([
                      ['push_enabled', 'Push notifications', 'Master switch for all LOOP push alerts.'],
                      ['social_enabled', 'Social activity', 'Likes, comments, replies, follows and reposts.'],
                      ['messaging_enabled', 'Messages', 'New direct and group messages.'],
                      ['community_enabled', 'Communities', 'Membership requests and community approvals.'],
                    ] as const).map(([key, label, description]) => {
                      const enabled = notificationPreferences[key];
                      return (
                        <Pressable
                          key={key}
                          accessibilityRole="switch"
                          accessibilityLabel={label}
                          accessibilityState={{ checked: enabled, disabled: notificationPreferencesSaving }}
                          disabled={notificationPreferencesSaving}
                          onPress={() => {
                            setNotificationPreferences(current => ({ ...current, [key]: !current[key] }));
                            setNotificationPreferencesSaved(false);
                            setNotificationPreferencesError('');
                          }}
                          style={{ minHeight: 68, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 14, borderBottomWidth: 1, borderColor: c.border, paddingVertical: 10 }}
                        >
                          <View style={{ flex: 1 }}>
                            <Text style={{ color: c.text, fontWeight: '700' }}>{label}</Text>
                            <Text style={{ color: c.muted, fontSize: 11, lineHeight: 16, marginTop: 3 }}>{description}</Text>
                          </View>
                          <View style={{ width: 46, height: 27, borderRadius: 14, padding: 3, backgroundColor: enabled ? c.primary : c.border, justifyContent: 'center' }}>
                            <View style={{ width: 21, height: 21, borderRadius: 11, backgroundColor: '#FFFFFF', alignSelf: enabled ? 'flex-end' : 'flex-start' }} />
                          </View>
                        </Pressable>
                      );
                    })}
                    <Text style={{ color: c.muted, fontSize: 11, lineHeight: 17, marginTop: 12 }}>
                      These settings control remote push delivery. Your in-app notification history remains available. Device-level notification permissions also apply.
                    </Text>
                    {!!notificationPreferencesError && (
                      <Text accessibilityRole="alert" style={{ color: c.danger, fontSize: 12, marginTop: 12 }}>{notificationPreferencesError}</Text>
                    )}
                    {notificationPreferencesSaved && (
                      <Text accessibilityRole="text" style={{ color: c.success, fontSize: 12, marginTop: 12 }}>Notification preferences saved.</Text>
                    )}
                    <Pressable
                      accessibilityRole="button"
                      disabled={notificationPreferencesSaving}
                      onPress={() => { void saveMyNotificationPreferences(); }}
                      style={{ minHeight: 50, backgroundColor: c.primaryAction, borderRadius: 10, alignItems: 'center', justifyContent: 'center', marginTop: 18, opacity: notificationPreferencesSaving ? 0.65 : 1 }}
                    >
                      {notificationPreferencesSaving ? <ActivityIndicator color="#FFFFFF" /> : <Text style={{ color: '#FFFFFF', fontWeight: '800' }}>Save preferences</Text>}
                    </Pressable>
                  </>
                )}
              </ScrollView>
            </View>
          </Modal>

          <Modal
            visible={privacyPreferencesOpen}
            transparent
            animationType="slide"
            onRequestClose={() => setPrivacyPreferencesOpen(false)}
          >
            <View style={{ flex: 1, justifyContent: 'flex-end', backgroundColor: '#0008' }}>
              <View style={{ backgroundColor: c.surface, maxHeight: '88%', borderTopLeftRadius: 22, borderTopRightRadius: 22, padding: 22 }}>
                <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginBottom: 12 }}>
                  <Text style={{ color: c.text, fontSize: 19, fontWeight: '800' }}>Privacy preferences</Text>
                  <Pressable
                    accessibilityRole="button"
                    accessibilityLabel="Close privacy preferences"
                    onPress={() => setPrivacyPreferencesOpen(false)}
                    style={{ minWidth: 44, minHeight: 44, alignItems: 'center', justifyContent: 'center' }}
                  >
                    <X size={20} color={c.text} />
                  </Pressable>
                </View>
                <ScrollView showsVerticalScrollIndicator={false} contentContainerStyle={{ paddingBottom: 16 }}>
                  <Text style={{ color: c.muted, fontSize: 12, lineHeight: 19, marginBottom: 12 }}>
                    Optional choices are off by default. You can change them at any time. Essential account, security and service processing is not controlled by these switches.
                  </Text>
                  {privacyPreferencesLoading ? (
                    <View accessibilityRole="progressbar" style={{ paddingVertical: 28, alignItems: 'center' }}>
                      <ActivityIndicator color={c.primary} />
                      <Text style={{ color: c.muted, fontSize: 12, marginTop: 10 }}>Loading your preferences…</Text>
                    </View>
                  ) : (
                    <>
                      {([
                        ['analytics_enabled', 'Product analytics', 'Allow optional usage analytics to help improve LOOP. LOOP does not currently collect optional in-app analytics.'],
                        ['personalization_enabled', 'Personalised recommendations', 'When enabled, your selected interests and your LOOP activity, such as follows, likes, saves and community participation, can influence the order of posts in your For You feed.'],
                        ['marketing_enabled', 'Product updates and offers', 'Allow optional product announcements and promotional messages. LOOP does not currently send promotional messages.'],
                      ] as const).map(([key, label, description]) => (
                        <Pressable
                          key={key}
                          accessibilityRole="switch"
                          accessibilityLabel={label}
                          accessibilityState={{ checked: privacyPreferences[key] }}
                          onPress={() => {
                            setPrivacyPreferences(current => ({ ...current, [key]: !current[key] }));
                            setPrivacyPreferencesSaved(false);
                            setPrivacyPreferencesError('');
                          }}
                          style={{ minHeight: 76, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 14, borderBottomWidth: 1, borderColor: c.border, paddingVertical: 12 }}
                        >
                          <View style={{ flex: 1 }}>
                            <Text style={{ color: c.text, fontSize: 13, fontWeight: '700' }}>{label}</Text>
                            <Text style={{ color: c.muted, fontSize: 11, lineHeight: 16, marginTop: 4 }}>{description}</Text>
                          </View>
                          <View style={{ width: 46, height: 27, borderRadius: 14, padding: 3, backgroundColor: privacyPreferences[key] ? c.primary : c.border, justifyContent: 'center' }}>
                            <View style={{ width: 21, height: 21, borderRadius: 11, backgroundColor: '#FFFFFF', alignSelf: privacyPreferences[key] ? 'flex-end' : 'flex-start' }} />
                          </View>
                        </Pressable>
                      ))}
                    </>
                  )}
                  {!!privacyPreferencesError && (
                    <Text accessibilityRole="alert" style={{ color: c.danger, fontSize: 12, lineHeight: 18, marginTop: 12 }}>
                      {privacyPreferencesError}
                    </Text>
                  )}
                  {privacyPreferencesSaved && (
                    <Text accessibilityRole="alert" style={{ color: c.success, fontSize: 12, fontWeight: '700', marginTop: 12 }}>
                      Your preferences have been saved.
                    </Text>
                  )}
                  <Pressable
                    accessibilityRole="button"
                    disabled={privacyPreferencesLoading || privacyPreferencesSaving}
                    onPress={savePrivacyPreferences}
                    style={{ minHeight: 50, backgroundColor: c.primaryAction, borderRadius: 10, alignItems: 'center', justifyContent: 'center', marginTop: 18, opacity: privacyPreferencesLoading || privacyPreferencesSaving ? 0.6 : 1 }}
                  >
                    {privacyPreferencesSaving ? <ActivityIndicator color="#FFFFFF" /> : <Text style={{ color: '#FFFFFF', fontWeight: '800' }}>Save preferences</Text>}
                  </Pressable>
                </ScrollView>
              </View>
            </View>
          </Modal>

          <Modal
            visible={deleteAccountOpen}
            transparent
            animationType="fade"
            onRequestClose={() => {
              if (!deletingAccount) {
                setDeleteAccountOpen(false);
                setDeleteAccountConfirmation('');
                setDeleteAccountPassword('');
                setDeleteAccountError('');
              }
            }}
          >
            <View style={{ flex: 1, justifyContent: 'center', backgroundColor: '#0009', padding: 20 }}>
              <View style={{ backgroundColor: c.surface, borderRadius: 18, padding: 22 }}>
                <Text style={{ color: c.text, fontSize: 19, fontWeight: '800' }}>Delete your account?</Text>
                <Text style={{ color: c.muted, fontSize: 13, lineHeight: 20, marginTop: 10 }}>
                  This permanently deletes your LOOP account and its current account-linked records, including your profile, posts, comments, likes, follows, age declaration, privacy preferences and consent history. For security, you must confirm your current password as well as type DELETE. This cannot be undone.
                </Text>
                <Text style={{ color: c.text, fontSize: 12, fontWeight: '700', marginTop: 18, marginBottom: 7 }}>
                  Current password
                </Text>
                <TextInput
                  value={deleteAccountPassword}
                  onChangeText={setDeleteAccountPassword}
                  secureTextEntry
                  autoCapitalize="none"
                  autoCorrect={false}
                  editable={!deletingAccount}
                  placeholder="Current password"
                  placeholderTextColor={c.muted}
                  accessibilityLabel="Current password for account deletion"
                  style={{ minHeight: 48, borderWidth: 1, borderColor: c.border, borderRadius: 9, paddingHorizontal: 13, color: c.text, marginBottom: 14 }}
                />
                <Text style={{ color: c.text, fontSize: 12, fontWeight: '700', marginTop: 4, marginBottom: 7 }}>
                  Type DELETE to confirm
                </Text>
                <TextInput
                  value={deleteAccountConfirmation}
                  onChangeText={value => {
                    setDeleteAccountConfirmation(value);
                    setDeleteAccountError('');
                  }}
                  autoCapitalize="characters"
                  autoCorrect={false}
                  editable={!deletingAccount}
                  placeholder="DELETE"
                  placeholderTextColor={c.muted}
                  accessibilityLabel="Type DELETE to confirm account deletion"
                  style={{ minHeight: 48, borderWidth: 1, borderColor: c.border, borderRadius: 9, paddingHorizontal: 13, color: c.text }}
                />
                {!!deleteAccountError && (
                  <Text accessibilityRole="alert" style={{ color: c.danger, fontSize: 12, lineHeight: 18, marginTop: 10 }}>
                    {deleteAccountError}
                  </Text>
                )}
                <View style={{ flexDirection: 'row', gap: 10, marginTop: 18 }}>
                  <Pressable
                    accessibilityRole="button"
                    disabled={deletingAccount}
                    onPress={() => {
                      setDeleteAccountOpen(false);
                      setDeleteAccountConfirmation('');
                      setDeleteAccountPassword('');
                      setDeleteAccountError('');
                    }}
                    style={{ flex: 1, minHeight: 48, borderWidth: 1, borderColor: c.border, borderRadius: 9, alignItems: 'center', justifyContent: 'center' }}
                  >
                    <Text style={{ color: c.text, fontWeight: '700' }}>Cancel</Text>
                  </Pressable>
                  <Pressable
                    accessibilityRole="button"
                    disabled={deletingAccount || deleteAccountConfirmation.trim() !== 'DELETE' || !deleteAccountPassword}
                    onPress={deleteAccount}
                    style={{ flex: 1, minHeight: 48, backgroundColor: c.danger, borderRadius: 9, alignItems: 'center', justifyContent: 'center', opacity: deletingAccount || deleteAccountConfirmation.trim() !== 'DELETE' || !deleteAccountPassword ? 0.55 : 1 }}
                  >
                    {deletingAccount ? <ActivityIndicator color="#FFFFFF" /> : <Text style={{ color: '#FFFFFF', fontWeight: '800' }}>Delete account</Text>}
                  </Pressable>
                </View>
              </View>
            </View>
          </Modal>
        </View>
      );
    }

    if (activeTab === 'Create') {
      const canPost = !!(
        draft.trim() || photoUri || voiceUri ||
        (pollOpen && pollQuestion.trim() && pollOptions.filter(option => option.trim()).length >= 2)
      );

      const audienceOptions = ['Everyone', 'Followers'];

      const seconds = Math.floor(recorderState.durationMillis / 1000);
      const timer = `${String(Math.floor(seconds / 60)).padStart(2, '0')}:${String(seconds % 60).padStart(2, '0')}`;

      return (
        <View style={{
          flex: 1,
          minHeight: 0,
          backgroundColor: c.bg,
          marginHorizontal: -16,
          marginTop: -8,
          paddingTop: Math.max(insets.top, 12),
          paddingHorizontal: 16,
        }}>
          <View style={{
            height: 48,
            flexDirection: 'row',
            alignItems: 'center',
            justifyContent: 'space-between',
          }}>
            <Pressable onPress={closeComposer} hitSlop={12} style={{ width: 65 }}>
              <X size={23} color={c.text} />
            </Pressable>
            <View style={{ alignItems: 'center' }}>
              <Text style={{ color: c.text, fontSize: 16, fontWeight: '700' }}>New Post</Text>
              {draftSaved ? <Text style={{ color: c.muted, fontSize: 9, marginTop: 2 }}>Draft saved on this device</Text> : null}
            </View>
            <Pressable
              onPress={publishPost}
              disabled={!canPost || postBusy}
              style={{
                backgroundColor: canPost && !postBusy ? c.primaryAction : c.border,
                paddingHorizontal: 17,
                paddingVertical: 9,
                borderRadius: 22,
                opacity: canPost && !postBusy ? 1 : 0.65,
              }}
            >
              <Text style={{ color: canPost && !postBusy ? '#FFFFFF' : c.muted, fontWeight: '700', fontSize: 13 }}>
                {postBusy ? 'Posting…' : 'Post'}
              </Text>
            </Pressable>
          </View>

          <ScrollView
            keyboardShouldPersistTaps="handled"
            showsVerticalScrollIndicator={false}
            contentContainerStyle={{ paddingBottom: 35 }}
          >
            <View style={{ flexDirection: 'row', alignItems: 'center', marginTop: 18, marginBottom: 20 }}>
              <Avatar name={profile?.display_name ?? 'You'} imageUrl={profile?.avatar_url} size={40} />
              <View style={{ marginLeft: 11, flex: 1 }}>
                <Text style={{ color: c.text, fontSize: 14, fontWeight: '700' }}>You</Text>
                <Pressable
                  onPress={() => setAudienceOpen(value => !value)}
                  style={{
                    flexDirection: 'row', alignItems: 'center',
                    alignSelf: 'flex-start', marginTop: 4,
                    backgroundColor: c.surfaceAlt, borderRadius: 15,
                    paddingHorizontal: 9, paddingVertical: 5,
                  }}
                >
                  <Text style={{ color: c.muted, fontSize: 11 }}>
                    Posting to: {audience}  ▾
                  </Text>
                </Pressable>
              </View>
            </View>

            {audienceOpen && (
              <View style={{
                backgroundColor: c.surfaceAlt, borderRadius: 12,
                padding: 7, marginBottom: 14,
                borderWidth: 1, borderColor: c.border,
              }}>
                {audienceOptions.map(option => (
                  <Pressable
                    key={option}
                    onPress={() => {
                      setAudience(option);
                      setAudienceOpen(false);
                    }}
                    style={{
                      paddingVertical: 11, paddingHorizontal: 10,
                      borderRadius: 8,
                      backgroundColor: audience === option ? c.primaryTint : 'transparent',
                    }}
                  >
                    <Text style={{ color: c.text, fontSize: 13 }}>
                      {option}
                      {audience === option ? '  ✓' : ''}
                    </Text>
                  </Pressable>
                ))}
                <Text style={{ color: c.muted, fontSize: 11, padding: 9 }}>
                  Followers-only posts are visible to people who follow your account.
                </Text>
              </View>
            )}

            <TextInput
              value={draft}
              onChangeText={value => { draftRef.current = value; setDraft(value); }}
              placeholder="What's happening on LOOP?"
              placeholderTextColor={c.muted}
              multiline
              autoFocus
              maxLength={3000}
              textAlignVertical="top"
              style={{
                color: c.text,
                fontSize: 19,
                lineHeight: 28,
                minHeight: 190,
                padding: 0,
                marginTop: 3,
              }}
            />

            {photoUri && (
              <View style={{ marginTop: 12 }}>
                <Text style={{ color: c.muted, fontSize: 11, marginBottom: 7 }}>{1 + additionalPhotoAssets.length} of 10 photos selected</Text>
                <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 9 }}>
                  {[{ uri: photoUri, aspectRatio: photoAspectRatio }, ...additionalPhotoAssets].map((item, index) => (
                    <View key={item.uri} style={{ width: 132, height: 150, borderRadius: 11, overflow: 'hidden', backgroundColor: c.surfaceAlt }}>
                      <Image source={{ uri: item.uri }} style={{ width: '100%', height: '100%' }} resizeMode="cover" />
                      <Pressable accessibilityRole="button" accessibilityLabel={'Remove photo ' + (index + 1)} onPress={() => removeComposerPhoto(index)} hitSlop={5} style={{ position: 'absolute', right: 6, top: 6, width: 32, height: 32, borderRadius: 16, backgroundColor: '#101820CC', alignItems: 'center', justifyContent: 'center' }}>
                        <X size={16} color="#FFFFFF" />
                      </Pressable>
                    </View>
                  ))}
                </ScrollView>
              </View>
            )}

            {recorderState.isRecording && (
              <View style={{
                marginTop: 15, padding: 14, borderRadius: 12,
                backgroundColor: c.surfaceAlt,
                flexDirection: 'row', alignItems: 'center',
              }}>
                <View style={{ flexDirection: 'row', alignItems: 'center', gap: 3, flex: 1 }}>
                  {[10, 19, 14, 24, 12, 20, 15, 25, 11, 18].map((height, index) => (
                    <View key={index} style={{
                      width: 3, height, borderRadius: 3, backgroundColor: c.primaryAction,
                    }} />
                  ))}
                  <Text style={{ color: c.text, fontSize: 12, marginLeft: 9 }}>
                    {timer}
                  </Text>
                </View>
                <Pressable onPress={stopVoice} style={{
                  backgroundColor: c.primaryAction, borderRadius: 18,
                  paddingHorizontal: 13, paddingVertical: 8,
                }}>
                  <Text style={{ color: '#FFFFFF', fontSize: 12, fontWeight: '700' }}>Stop</Text>
                </Pressable>
              </View>
            )}

            {voiceUri && !recorderState.isRecording && (
              <View style={{
                marginTop: 12, backgroundColor: c.surfaceAlt,
                borderRadius: 11, padding: 12,
                flexDirection: 'row', alignItems: 'center',
              }}>
                <Mic size={18} color={c.primary} />
                <Text style={{ color: c.text, marginLeft: 9, flex: 1, fontSize: 12 }}>
                  Voice note attached
                </Text>
                <Pressable onPress={() => setVoiceUri(null)}>
                  <X size={18} color={c.muted} />
                </Pressable>
              </View>
            )}

            {pollOpen && (
              <View style={{
                marginTop: 16, padding: 13, borderRadius: 12,
                backgroundColor: c.surfaceAlt,
                borderWidth: 1, borderColor: c.border,
              }}>
                <View style={{ flexDirection: 'row', justifyContent: 'space-between', marginBottom: 10 }}>
                  <Text style={{ color: c.text, fontWeight: '700', fontSize: 13 }}>Create a poll</Text>
                  <Pressable onPress={() => setPollOpen(false)}>
                    <X size={18} color={c.muted} />
                  </Pressable>
                </View>
                <TextInput value={pollQuestion} onChangeText={setPollQuestion} maxLength={180}
                  placeholder="Ask a question..." placeholderTextColor={c.muted}
                  style={{ color: c.text, backgroundColor: c.surface, borderRadius: 8, paddingHorizontal: 11, paddingVertical: 10, marginTop: 7, fontSize: 13 }} />
                {pollOptions.map((value,index) => (
                  <View key={index} style={{ flexDirection: 'row', alignItems: 'center', gap: 7, marginTop: 7 }}>
                    <TextInput value={value} onChangeText={nextValue => setPollOptions(current => current.map((option,i) => i===index ? nextValue : option))}
                      maxLength={80} placeholder={'Option ' + (index+1)} placeholderTextColor={c.muted}
                      style={{ flex: 1, color: c.text, backgroundColor: c.surface, borderRadius: 8, paddingHorizontal: 11, paddingVertical: 10, fontSize: 13 }} />
                    {pollOptions.length>2 ? <Pressable onPress={() => setPollOptions(current => current.filter((_,i) => i!==index))}><X size={17} color={c.muted} /></Pressable> : null}
                  </View>
                ))}
                {pollOptions.length<8 ? <Pressable onPress={() => setPollOptions(current => [...current,''])} style={{ alignSelf:'flex-start', marginTop:10, paddingVertical:6 }}>
                  <Text style={{ color:c.primary, fontSize:11, fontWeight:'800' }}>+ Add option</Text>
                </Pressable> : null}
              </View>
            )}

            <View style={{
              flexDirection: 'row', flexWrap: 'wrap',
              gap: 8, marginTop: 22,
            }}>
              {['Gist', 'Question', 'Event', 'Help', 'Tech', 'Sports'].map(category => (
                <Pressable
                  key={category}
                  onPress={() => setPostCategory(category)}
                  style={{
                    paddingHorizontal: 13, paddingVertical: 8,
                    borderRadius: 18,
                    backgroundColor: postCategory === category ? c.primaryTint : c.surfaceAlt,
                    borderWidth: 1,
                    borderColor: postCategory === category ? c.primary : c.border,
                  }}
                >
                  <Text style={{
                    color: postCategory === category ? c.primary : c.muted,
                    fontSize: 12, fontWeight: '600',
                  }}>
                    {category}
                  </Text>
                </Pressable>
              ))}
            </View>

            <View style={{
              height: 1, backgroundColor: c.border,
              marginTop: 22, marginBottom: 13,
            }} />

            <View style={{ flexDirection: 'row', alignItems: 'center', gap: 25 }}>
              <Pressable onPress={choosePhoto} style={{ flexDirection: 'row', alignItems: 'center', gap: 7 }}>
                <ImagePlus size={19} color={c.primary} />
                <Text style={{ color: c.muted, fontSize: 12 }}>Photo</Text>
              </Pressable>
              <Pressable
                onPress={recorderState.isRecording ? stopVoice : startVoice}
                style={{ flexDirection: 'row', alignItems: 'center', gap: 7 }}
              >
                <Mic size={19} color={c.primary} />
                <Text style={{ color: c.muted, fontSize: 12 }}>Voice</Text>
              </Pressable>
              <Pressable
                onPress={() => setPollOpen(value => !value)}
                style={{ flexDirection: 'row', alignItems: 'center', gap: 7 }}
              >
                <Users size={19} color={c.primary} />
                <Text style={{ color: c.muted, fontSize: 12 }}>Poll</Text>
              </Pressable>
              <View style={{ flex: 1 }} />
              {draft.length >= 2700 ? <Text style={{ color: draft.length >= 2950 ? c.primary : c.muted, fontSize: 11 }}>{draft.length}/3000</Text> : null}
            </View>
          </ScrollView>
        </View>
      );
    }

    return null;
  };


  return (
    <KeyboardAvoidingView
      style={[s.container, { backgroundColor: c.bg }]}
      behavior={Platform.OS === 'ios' ? 'padding' : undefined}
    >
      <StatusBar barStyle={mode === 'dark' ? 'light-content' : 'dark-content'} />

      {!!toast && (
        <View style={{
          position: 'absolute',
          top: Math.max(insets.top, 12) + 62,
          alignSelf: 'center',
          zIndex: 20,
          backgroundColor: c.surfaceAlt,
          borderRadius: 22,
          paddingHorizontal: 20,
          paddingVertical: 11,
        }}>
          <Text style={{ color: '#FFFFFF', fontSize: 13, fontWeight: '700' }}>
            {toast}
          </Text>
        </View>
      )}


{activeTab !== 'Create' && (
      <View style={{
        minHeight: 56 + Math.max(insets.top, 12),
        paddingTop: Math.max(insets.top, 12),
        paddingHorizontal: 16,
        paddingBottom: 7,
        flexDirection: 'row',
        justifyContent: 'space-between',
        alignItems: 'center',
        borderBottomWidth: 1,
        borderColor: c.border,
      }}>
        <Text style={[s.logo, { color: c.text }]}>
          loop<Text style={{ color: c.primary }}>.</Text>
        </Text>

        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 18 }}>
          <Pressable
            accessibilityLabel="Search posts"
            onPress={() => setShowSearch(value => !value)}
            style={{ width: 44, height: 44, alignItems: 'center', justifyContent: 'center' }}
          >
            <Search size={21} color={c.text} />
          </Pressable>

          <Pressable
            accessibilityLabel="Notifications"
            onPress={() => setActiveTab('Notifications')}
            style={{ width: 44, height: 44, alignItems: 'center', justifyContent: 'center' }}
          >
            <Bell size={21} color={c.text} />
            {notifications.some(item => !item.readAt) ? <View style={{
              position: 'absolute', right: 4, top: 3, minWidth: 16, height: 16,
              borderRadius: 8, backgroundColor: c.primaryAction, alignItems: 'center',
              justifyContent: 'center', paddingHorizontal: 3,
            }}><Text style={{ color: '#FFFFFF', fontSize: 9, fontWeight: '800' }}>{notifications.filter(item => !item.readAt).length > 9 ? '9+' : notifications.filter(item => !item.readAt).length}</Text></View> : null}
          </Pressable>

        </View>
      </View>
      )}

      {showSearch && (
        <View style={[s.searchBar, { borderColor: c.border, backgroundColor: c.surfaceAlt }]}>
          <TextInput
            autoFocus
            value={searchQuery}
            onChangeText={setSearchQuery}
            placeholder="Search people, posts and communities"
            placeholderTextColor={c.muted}
            style={[s.searchInput, { color: c.text }]}
            returnKeyType="search"
          />
          <Pressable onPress={() => { setSearchQuery(''); setShowSearch(false); }} style={s.searchClose}>
            <Text style={{ color: c.muted, fontSize: 17 }}>×</Text>
          </Pressable>
        </View>
      )}

      <ScrollView
        showsVerticalScrollIndicator={false}
        keyboardShouldPersistTaps="handled"
        contentContainerStyle={[
          s.scrollContent,
          { paddingHorizontal: activeTab === 'Home' && selectedPostId === null ? 0 : 16, paddingBottom: 110 },
        ]}
      >
        {showSearch ? (
          <View style={{ paddingTop: 18, paddingHorizontal: 16, gap: 18 }}>
            {searchQuery.trim().length < 2 ? (
              <Text style={{ color: c.muted, fontSize: 13 }}>Enter at least 2 characters to search LOOP.</Text>
            ) : searchLoading ? (
              <ActivityIndicator color={c.primary} style={{ marginTop: 20 }} />
            ) : searchError ? (
              <Text style={{ color: '#D94848', fontSize: 13 }}>{searchError}</Text>
            ) : searchResults ? (
              <>
                {searchResults.topics.length > 0 ? (
                  <View style={{ gap: 10 }}>
                    <Text style={{ color: c.text, fontSize: 15, fontWeight: '800' }}>Topics in these posts</Text>
                    <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
                      {searchResults.topics.map(topic => (
                        <Pressable key={topic.tag} onPress={() => setSearchQuery(topic.tag)} style={{ paddingHorizontal: 12, paddingVertical: 8, borderRadius: 18, backgroundColor: c.primaryTint, borderWidth: 1, borderColor: c.border }}>
                          <Text style={{ color: c.primary, fontSize: 12, fontWeight: '700' }}>{topic.tag}</Text>
                          <Text style={{ color: c.muted, fontSize: 10, marginTop: 2 }}>{topic.count} {topic.count === 1 ? 'post' : 'posts'}</Text>
                        </Pressable>
                      ))}
                    </View>
                  </View>
                ) : null}
                {searchResults.people.length > 0 ? (
                  <View style={{ gap: 9 }}>
                    <Text style={{ color: c.text, fontSize: 15, fontWeight: '800' }}>People</Text>
                    {searchResults.people.map(person => (
                      <Pressable key={person.id} onPress={() => {
                        setViewProfile(person);
                        setProfileTab('Posts');
                        setActiveTab('Profile');
                        setShowSearch(false);
                        setSearchQuery('');
                      }} style={{ paddingVertical: 10, borderBottomWidth: 1, borderColor: c.border }}>
                        <Text style={{ color: c.text, fontWeight: '700', fontSize: 14 }}>{person.display_name || person.username}</Text>
                        <Text style={{ color: c.muted, fontSize: 12, marginTop: 3 }}>@{person.username}</Text>
                      </Pressable>
                    ))}
                  </View>
                ) : null}
                {searchResults.posts.length > 0 ? (
                  <View style={{ gap: 9 }}>
                    <Text style={{ color: c.text, fontSize: 15, fontWeight: '800' }}>Posts</Text>
                    {searchResults.posts.map(post => (
                      <Pressable key={String(post.id)} onPress={() => {
                        setPosts(current => [post, ...current.filter(value => value.id !== post.id)]);
                        setSelectedPostId(post.id);
                        setActiveTab('Home');
                        setShowSearch(false);
                        setSearchQuery('');
                      }} style={{ paddingVertical: 10, borderBottomWidth: 1, borderColor: c.border, gap: 4 }}>
                        <Text style={{ color: c.text, fontWeight: '700', fontSize: 13 }}>{post.author} <Text style={{ color: c.muted, fontWeight: '400' }}>{post.handle}</Text></Text>
                        <Text numberOfLines={3} style={{ color: c.text, fontSize: 13, lineHeight: 19 }}>{post.content || 'Shared media'}</Text>
                      </Pressable>
                    ))}
                  </View>
                ) : null}
                {searchResults.communities.length > 0 ? (
                  <View style={{ gap: 9 }}>
                    <Text style={{ color: c.text, fontSize: 15, fontWeight: '800' }}>Communities</Text>
                    {searchResults.communities.map(community => (
                      <Pressable key={community.id} onPress={() => {
                        setCommunityQuery(community.name);
                        setCommunityScope('Discover');
                        setActiveTab('Communities');
                        setShowSearch(false);
                        setSearchQuery('');
                      }} style={{ paddingVertical: 10, borderBottomWidth: 1, borderColor: c.border, gap: 3 }}>
                        <Text style={{ color: c.text, fontWeight: '700', fontSize: 14 }}>{community.name}</Text>
                        <Text style={{ color: c.muted, fontSize: 12 }}>{community.category} · {community.privacy === 'private' ? 'Private' : 'Open'}</Text>
                        {community.description ? <Text numberOfLines={2} style={{ color: c.muted, fontSize: 12 }}>{community.description}</Text> : null}
                      </Pressable>
                    ))}
                  </View>
                ) : null}
                {searchResults.people.length + searchResults.posts.length + searchResults.communities.length + searchResults.topics.length === 0 ? (
                  <Text style={{ color: c.muted, fontSize: 13 }}>No people, posts or communities matched this search.</Text>
                ) : null}
              </>
            ) : null}
          </View>
        ) : selectedPostId !== null ? discussion : activeTab === 'Home' ? home : activeTab === 'Chats' ? null : otherTab()}
      </ScrollView>

      <Modal visible={activeTab === 'Chats'} animationType="slide" onRequestClose={() => navigateTab('Home')}>
        <View style={{ flex: 1, backgroundColor: c.bg, paddingTop: Platform.OS === 'ios' ? 54 : 28, paddingHorizontal: 16, paddingBottom: Math.max(insets.bottom, 12) }}>
          <ScrollView keyboardShouldPersistTaps="handled" contentContainerStyle={{ flexGrow: 1, paddingBottom: 24 }}>
            {activeTab === 'Chats' ? otherTab() : null}
          </ScrollView>
        </View>
      </Modal>

          <Modal visible={!!quotePost} transparent animationType="slide" onRequestClose={() => setQuotePost(null)}>
            <View style={{ flex: 1, justifyContent: 'flex-end', backgroundColor: '#0009' }}>
              <View style={{ backgroundColor: c.surface, padding: 20, borderTopLeftRadius: 20, borderTopRightRadius: 20 }}>
                <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' }}>
                  <Text style={{ color: c.text, fontSize: 18, fontWeight: '800' }}>Repost or quote</Text>
                  <Pressable accessibilityRole="button" accessibilityLabel="Close repost or quote" hitSlop={8} onPress={() => setQuotePost(null)} style={{ minWidth: 44, minHeight: 44, alignItems: 'center', justifyContent: 'center' }}><X size={20} color={c.text} /></Pressable>
                </View>
                {quotePost ? <View style={{ padding: 12, borderWidth: 1, borderColor: c.border, borderRadius: 10, marginTop: 14 }}>
                  <Text style={{ color: c.text, fontSize: 12, fontWeight: '800' }}>{quotePost.author}</Text>
                  <Text numberOfLines={3} style={{ color: c.muted, fontSize: 12, lineHeight: 18, marginTop: 5 }}>{quotePost.content}</Text>
                </View> : null}
                <TextInput value={quoteDraft} onChangeText={setQuoteDraft} maxLength={1000} multiline placeholder="Add your thoughts (optional)" placeholderTextColor={c.muted}
                  style={{ minHeight: 90, maxHeight: 160, textAlignVertical: 'top', color: c.text, backgroundColor: c.surfaceAlt, borderRadius: 10, padding: 13, marginTop: 12 }} />
                <Pressable onPress={() => void publishRepost()} disabled={quoteBusy} style={{ backgroundColor: c.primaryAction, opacity: quoteBusy ? 0.55 : 1, borderRadius: 10, padding: 14, alignItems: 'center', marginTop: 14 }}>
                  {quoteBusy ? <ActivityIndicator color="#FFFFFF" /> : <Text style={{ color: '#FFFFFF', fontWeight: '800' }}>{quoteDraft.trim() ? 'Quote post' : 'Repost'}</Text>}
                </Pressable>
              </View>
            </View>
          </Modal>
          <Modal visible={!!editingPost} transparent animationType="slide" onRequestClose={() => { if (!editPostBusy) setEditingPost(null); }}>
            <KeyboardAvoidingView behavior={Platform.OS === 'ios' ? 'padding' : undefined} style={{ flex: 1, justifyContent: 'flex-end', backgroundColor: '#0009' }}>
              <View style={{ backgroundColor: c.surface, padding: 20, borderTopLeftRadius: 20, borderTopRightRadius: 20, gap: 12 }}>
                <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' }}>
                  <Text style={{ color: c.text, fontSize: 18, fontWeight: '800' }}>Edit post</Text>
                  <Pressable accessibilityRole="button" accessibilityLabel="Close post editor" hitSlop={10} onPress={() => { if (!editPostBusy) setEditingPost(null); }} disabled={editPostBusy} style={{ minWidth: 44, minHeight: 44, alignItems: 'center', justifyContent: 'center' }}>
                    <X size={20} color={c.text} />
                  </Pressable>
                </View>
                <TextInput value={editPostContent} onChangeText={setEditPostContent} maxLength={3000} multiline placeholder="Update your post..." placeholderTextColor={c.muted} textAlignVertical="top" style={{ minHeight: 130, maxHeight: 240, color: c.text, backgroundColor: c.surfaceAlt, borderRadius: 10, padding: 13 }} />
                <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 7 }}>
                  {['Gist', 'Question', 'Event', 'Help', 'Tech', 'Sports'].map(tag => (
                    <Pressable key={tag} onPress={() => setEditPostTag(tag)} style={{ paddingHorizontal: 12, paddingVertical: 8, borderRadius: 18, backgroundColor: editPostTag === tag ? c.primaryTint : c.surfaceAlt, borderWidth: 1, borderColor: editPostTag === tag ? c.primary : c.border }}>
                      <Text style={{ color: editPostTag === tag ? c.primary : c.text, fontSize: 11, fontWeight: '700' }}>{tag}</Text>
                    </Pressable>
                  ))}
                </View>
                <View style={{ flexDirection: 'row', gap: 10 }}>
                  <Pressable accessibilityRole="button" onPress={() => setEditingPost(null)} disabled={editPostBusy} style={{ minHeight: 48, flex: 1, alignItems: 'center', justifyContent: 'center', borderRadius: 10, borderWidth: 1, borderColor: c.border, opacity: editPostBusy ? 0.5 : 1 }}>
                    <Text style={{ color: c.text, fontWeight: '700' }}>Cancel</Text>
                  </Pressable>
                  <Pressable accessibilityRole="button" onPress={() => void savePostEdit()} disabled={editPostBusy || !editPostContent.trim()} style={{ minHeight: 48, flex: 1, alignItems: 'center', justifyContent: 'center', borderRadius: 10, backgroundColor: c.primaryAction, opacity: editPostBusy || !editPostContent.trim() ? 0.55 : 1 }}>
                    {editPostBusy ? <ActivityIndicator color="#FFFFFF" /> : <Text style={{ color: '#FFFFFF', fontWeight: '800' }}>Save changes</Text>}
                  </Pressable>
                </View>
              </View>
            </KeyboardAvoidingView>
          </Modal>
          <CommunityCreateModal
            visible={communityCreateOpen}
            colors={{ background: c.bg, surface: c.surface, text: c.text, muted: c.muted, border: c.border, primaryAction: c.primaryAction }}
            onClose={() => setCommunityCreateOpen(false)}
            onCreated={async () => {
              setCommunityCreateOpen(false);
              if (session?.user.id) {
                try { setCommunityItems(await loadCommunities(session.user.id, '', 'Joined')); }
                catch (error) { setCommunityError(error instanceof Error ? error.message : 'Community refresh failed.'); }
              }
              setCommunityScope('Joined');
            }}
          />
      {selectedPostId === null && activeTab !== 'Create' && <View style={[s.bottomNav, { backgroundColor: c.nav, borderColor: c.border, paddingTop: 10, paddingBottom: Math.max(insets.bottom, 10) }]}>
        {['Home', 'Communities', 'Create', 'Chats', 'Profile'].map(tab => {
          const active = activeTab === tab;
          const iconColor = active ? c.primary : c.muted;
          return (
            <Pressable
              key={tab}
              onPress={() => navigateTab(tab)}
              style={{ flex: 1, minWidth: 0, alignItems: 'center', justifyContent: 'flex-start', height: 66, minHeight: 66, paddingBottom: 0 }}
            >
              <View style={{ width: '100%', height: 39, alignItems: 'center', justifyContent: 'center', marginBottom: 0 }}>
                {tab === 'Create' ? (
                  <View style={{
                    position: 'absolute', bottom: 5,
                    width: 43, height: 43, borderRadius: 15,
                    backgroundColor: c.primaryAction,
                    alignItems: 'center', justifyContent: 'center',
                  }}>
                    <Plus size={25} color="#FFFFFF" />
                  </View>
                ) : tab === 'Home' ? (
                  <House size={21} color={iconColor} />
                ) : tab === 'Communities' ? (
                  <Users size={21} color={iconColor} />
                ) : tab === 'Chats' ? (
                  <View>
                    <MessageCircle size={21} color={iconColor} />
                    {chatItems.reduce((total,item) => total + item.unreadCount,0) > 0 ? <View style={{ position:'absolute',right:-8,top:-7,minWidth:15,height:15,borderRadius:8,backgroundColor:c.primaryAction,alignItems:'center',justifyContent:'center',paddingHorizontal:3 }}>
                      <Text style={{ color:'#FFFFFF',fontSize:8,fontWeight:'800' }}>{chatItems.reduce((total,item) => total + item.unreadCount,0)>9?'9+':chatItems.reduce((total,item) => total + item.unreadCount,0)}</Text>
                    </View> : null}
                  </View>
                ) : (
                  <UserRound size={21} color={iconColor} />
                )}
              </View>
              <NativeText numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.72} allowFontScaling={false} style={{ width: '100%', height: 20, lineHeight: 18, color: active ? c.primary : c.muted, fontFamily: Platform.OS === 'android' ? 'sans-serif-medium' : 'System', fontSize: 9, textAlign: 'center', textAlignVertical: 'center', includeFontPadding: false, flexShrink: 1, paddingHorizontal: 0 }}>{tab}</NativeText>
            </Pressable>
          );
        })}
      </View>}

      <Modal
        visible={sharePost !== null}
        transparent
        animationType="fade"
        onRequestClose={() => setSharePost(null)}
      >
        <View style={s.shareOverlay}>
          <View style={[s.shareSheet, { backgroundColor: c.surface }]}>
            <View style={s.shareSheetHeader}>
              <Text style={[s.shareSheetTitle, { color: c.text }]}>Share this post</Text>
              <Pressable accessibilityRole="button" accessibilityLabel="Close share post" hitSlop={8} style={[s.shareCloseButton, { minWidth: 44, minHeight: 44, alignItems: 'center', justifyContent: 'center' }]} onPress={() => setSharePost(null)}>
                <Text style={[s.shareClose, { color: c.muted }]}>✕</Text>
              </Pressable>
            </View>

            {sharePost && (
              <>
                <ViewShot
                  ref={shareCardRef}
                  options={{ format: 'png', quality: 1 }}
                  style={s.shareCardCapture}
                >
                  <View style={s.shareCard}>
                    <View style={s.shareCardTop}>
                      <Text style={s.shareCardLogo}>
                        loop<Text style={{ color: c.primary }}>.</Text>
                      </Text>
                      <Text style={s.shareCardAudience}>LOOP</Text>
                    </View>

                    <Text style={s.shareCardContent}>
                      {sharePost.content}
                    </Text>

                    <View style={[s.shareCardDivider, { backgroundColor: c.primary }]} />

                    <Text style={s.shareCardAuthor}>{sharePost.author}</Text>

                    <View style={s.shareCardFooter}>
                      <Text style={s.shareCardTagline}>STAY IN THE LOOP.</Text>
                      <Text style={s.shareCardBrand}>LOOP · GLOBAL COMMUNITY</Text>
                    </View>
                  </View>
                </ViewShot>

                <View style={s.shareButtons}>
                  <Pressable
                    onPress={shareAsImage}
                    style={[s.shareOption, { backgroundColor: c.primary }]}
                  >
                    <Text style={s.shareOptionPrimary}>Share as image</Text>
                  </Pressable>

                  <Pressable
                    onPress={shareAsText}
                    style={[s.shareOption, { backgroundColor: c.surfaceAlt }]}
                  >
                    <Text style={[s.shareOptionSecondary, { color: c.text }]}>
                      Share as text
                    </Text>
                  </Pressable>
                </View>
              </>
            )}
          </View>
        </View>
      </Modal>
    </KeyboardAvoidingView>
  );
}

const s = StyleSheet.create({
  shareOverlay: {
    flex: 1, backgroundColor: 'rgba(0,0,0,0.65)',
    justifyContent: 'center', alignItems: 'center', padding: 18,
  },
  shareSheet: {
    width: '100%', maxWidth: 420, borderRadius: 22,
    padding: 17,
  },
  shareSheetHeader: {
    flexDirection: 'row', justifyContent: 'space-between',
    alignItems: 'center', marginBottom: 15,
  },
  shareSheetTitle: { fontSize: 17, fontWeight: '900' },
  shareClose: { fontSize: 19 },
  shareCloseButton: { minWidth: 44, minHeight: 44, alignItems: 'center', justifyContent: 'center' },
  shareCardCapture: { width: '100%' },
  shareCard: {
    backgroundColor: '#EAF2FB', borderRadius: 15,
    padding: 23, minHeight: 275, justifyContent: 'space-between',
  },
  shareCardTop: {
    flexDirection: 'row', justifyContent: 'space-between',
    alignItems: 'center',
  },
  shareCardLogo: {
    color: '#1B2A4A', fontSize: 29, fontWeight: '900',
    letterSpacing: -1.5,
  },
  shareCardAudience: {
    color: '#1B2A4A', fontSize: 10, fontWeight: '900',
    letterSpacing: 1.5, backgroundColor: '#ECE9E2',
    paddingHorizontal: 11, paddingVertical: 7, borderRadius: 20,
  },
  shareCardContent: {
    color: '#1B2A4A', fontSize: 21, lineHeight: 30,
    fontWeight: '700', marginTop: 27, marginBottom: 25,
  },
  shareCardDivider: {
    height: 2, width: 38, backgroundColor: 'c.primary',
    marginBottom: 14,
  },
  shareCardAuthor: {
    color: '#1B2A4A', fontSize: 13, fontWeight: '900',
  },
  shareCardFooter: {
    borderTopWidth: 1, borderTopColor: '#E0E8E2',
    marginTop: 23, paddingTop: 13,
    flexDirection: 'row', justifyContent: 'space-between',
  },
  shareCardTagline: {
    color: '#1B2A4A', fontSize: 9, fontWeight: '900',
    letterSpacing: 1.2,
  },
  shareCardBrand: {
    color: '#94A3B8', fontSize: 9, fontWeight: '800',
  },
  shareButtons: { gap: 9, marginTop: 15 },
  shareOption: {
    paddingVertical: 14, borderRadius: 13,
    alignItems: 'center',
  },
  shareOptionPrimary: {
    color: '#FFFFFF', fontSize: 13, fontWeight: '900',
  },
  shareOptionSecondary: { fontSize: 13, fontWeight: '800' },
  container: { flex: 1 },
  header: {
    paddingTop: 10, paddingBottom: 13, paddingHorizontal: 21,
    flexDirection: 'row', justifyContent: 'space-between',
    alignItems: 'center', borderBottomWidth: 1,
  },
  logo: { fontSize: 31, fontWeight: '900', letterSpacing: -1.8 },
  tagline: { fontSize: 9, letterSpacing: 2, marginTop: -2 },
  headerRight: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  headerAction: { width: 39, height: 39, borderRadius: 20, alignItems: 'center', justifyContent: 'center' },
  headerActionText: { fontSize: 23, lineHeight: 26 },
  headerAvatar: { width: 39, height: 39, borderRadius: 20, alignItems: 'center', justifyContent: 'center' },
  headerAvatarText: { fontSize: 14, fontWeight: '900' },
  searchBar: { marginHorizontal: 20, marginTop: 11, marginBottom: 3, minHeight: 45, borderWidth: 1, borderRadius: 12, flexDirection: 'row', alignItems: 'center', paddingHorizontal: 12 },
  searchInput: { flex: 1, minHeight: 43, fontSize: 13 },
  searchClose: { width: 30, height: 36, alignItems: 'center', justifyContent: 'center' },
  onlineDot: { width: 7, height: 7, borderRadius: 5 },
  themeButton: { width: 44, height: 44, borderRadius: 22, alignItems: 'center', justifyContent: 'center' },
  themeButtonText: { fontSize: 19 },
  scrollContent: { paddingHorizontal: 0, paddingBottom: 110 },
  welcome: { marginTop: 24, marginBottom: 18 },
  statusSection: { marginBottom: 24 },
  statusHeading: { flexDirection: 'row', alignItems: 'baseline', justifyContent: 'space-between', marginBottom: 13 },
  statusList: { gap: 15, paddingRight: 8 },
  statusItem: { width: 63, alignItems: 'center', gap: 6 },
  statusRing: { width: 57, height: 57, borderRadius: 29, borderWidth: 1.5, padding: 3, alignItems: 'center', justifyContent: 'center' },
  statusAvatar: { width: 47, height: 47, borderRadius: 24, alignItems: 'center', justifyContent: 'center' },
  statusInitial: { fontSize: 16, fontWeight: '800' },
  statusName: { fontSize: 10, maxWidth: 63 },
  emptyState: { borderTopWidth: 1, borderBottomWidth: 1, paddingVertical: 24, marginTop: 8 },
  emptyStateMark: { fontSize: 25, marginBottom: 12 },
  emptyStateTitle: { fontSize: 17, fontWeight: '800' },
  profilePreview: { borderTopWidth: 1, paddingTop: 23, marginTop: 8 },
  profileAvatar: { width: 76, height: 76, borderRadius: 38, alignItems: 'center', justifyContent: 'center', marginBottom: 15 },
  profileAvatarText: { fontSize: 27, fontWeight: '800' },
  profileName: { fontSize: 20, fontWeight: '800' },
  profileLinks: { flexDirection: 'row', gap: 8, marginTop: 5 },
  profileLink: { borderBottomWidth: 1, paddingVertical: 12, paddingHorizontal: 5, flex: 1, alignItems: 'center' },
  profileLinkText: { fontSize: 12, fontWeight: '700' },
  appearanceRow: { borderTopWidth: 1, marginTop: 20, paddingVertical: 16, flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  appearanceValue: { fontSize: 11, fontWeight: '600' },
  eyebrow: { fontSize: 10, fontWeight: '800', letterSpacing: 2 },
  welcomeTitle: { fontSize: 27, fontWeight: '900', marginTop: 9, letterSpacing: -0.8 },
  welcomeSub: { fontSize: 13, marginTop: 7 },
  composer: { borderWidth: 0, borderBottomWidth: 1, borderRadius: 0, paddingHorizontal: 0, paddingTop: 12, paddingBottom: 18, marginBottom: 25 },
  composerTop: { flexDirection: 'row', alignItems: 'center', gap: 11 },
  avatar: { width: 39, height: 39, borderRadius: 14, alignItems: 'center', justifyContent: 'center' },
  avatarText: { fontSize: 16, fontWeight: '900' },
  composerTitle: { fontSize: 13, fontWeight: '700' },
  input: { fontSize: 14, minHeight: 65, paddingTop: 16, textAlignVertical: 'top' },
  composerBottom: { borderTopWidth: 1, paddingTop: 12, flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  charCount: { fontSize: 11 },
  postButton: { minHeight: 44, minWidth: 64, paddingHorizontal: 23, paddingVertical: 10, borderRadius: 22, alignItems: 'center', justifyContent: 'center' },
  postButtonText: { color: '#FFFFFF', fontSize: 12, fontWeight: '900' },
  feedHeader: { flexDirection: 'column', alignItems: 'flex-start', gap: 5 },
  sectionTitle: { fontSize: 21, fontWeight: '800', letterSpacing: -0.4 },
  liveLabel: { fontSize: 10, letterSpacing: 0.5, fontWeight: '700' },
  filters: { flexDirection: 'row', gap: 9, marginTop: 16, marginBottom: 17 },
  filter: { minHeight: 44, paddingVertical: 10, paddingHorizontal: 16, borderRadius: 22, justifyContent: 'center' },
  filterText: { fontSize: 11, fontWeight: '700' },
  post: { borderWidth: 0, borderBottomWidth: 1, borderRadius: 0, paddingHorizontal: 0, paddingVertical: 18, marginBottom: 0 },
  postHeader: { flexDirection: 'row', alignItems: 'center' },
  authorInfo: { flex: 1, marginLeft: 10 },
  author: { fontSize: 13, fontWeight: '800' },
  postMeta: { fontSize: 12, marginTop: 3 },
  tag: { paddingHorizontal: 8, paddingVertical: 5, borderRadius: 5 },
  postTag: { fontSize: 10, letterSpacing: 0.6, fontWeight: '800' },
  postContent: { fontSize: 14, lineHeight: 23, marginTop: 15, marginBottom: 16 },
  postActions: { flexDirection: 'row', borderTopWidth: 1, paddingTop: 13, justifyContent: 'space-between' },
  actionText: { fontSize: 12, fontWeight: '700' },
  actionButton: { minHeight: 44, minWidth: 64, justifyContent: 'center', paddingHorizontal: 4 },
  discussionHeader: { marginBottom: 16 },
  discussionBack: { fontSize: 14, fontWeight: '800' },
  backButton: { minHeight: 44, justifyContent: 'center', alignSelf: 'flex-start', marginBottom: 8 },
  discussionTitle: { fontSize: 25, fontWeight: '900' },
  discussionCount: { fontSize: 16, fontWeight: '900', marginTop: 12, marginBottom: 17 },
  discussionComposer: { flexDirection: 'row', alignItems: 'center', gap: 8, borderWidth: 1, borderRadius: 16, padding: 10, marginTop: 18, marginBottom: 20 },
  threadComment: { flexDirection: 'row', marginBottom: 17, paddingLeft: 0 },
  replyingTo: { fontSize: 10, marginTop: 5, fontWeight: '600' },
  commentItem: { flexDirection: 'row', marginBottom: 13 },
  commentAvatar: { width: 30, height: 30, borderRadius: 11, alignItems: 'center', justifyContent: 'center' },
  commentAvatarText: { fontSize: 12, fontWeight: '900' },
  commentBody: { flex: 1, marginLeft: 9 },
  commentMeta: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  commentAuthor: { fontSize: 11, fontWeight: '800' },
  commentTime: { fontSize: 11 },
  commentContent: { fontSize: 14, lineHeight: 21, marginTop: 5 },
  commentActions: { flexDirection: 'row', gap: 12, marginTop: 6 },
  commentActionButton: { minHeight: 44, minWidth: 52, justifyContent: 'center' },
  commentActionText: { fontSize: 10, fontWeight: '700' },
  replyComposer: { flexDirection: 'row', alignItems: 'center', gap: 7, marginTop: 10 },
  replyInput: { flex: 1, minHeight: 44, borderWidth: 1, borderRadius: 12, paddingHorizontal: 12, fontSize: 14 },
  replyItem: { flexDirection: 'row', marginTop: 13, marginLeft: 5, paddingLeft: 10, borderLeftWidth: 2, borderLeftColor: '#E0E8E2' },
  replyAvatar: { width: 25, height: 25, borderRadius: 9, alignItems: 'center', justifyContent: 'center' },
  commentComposer: { flexDirection: 'row', alignItems: 'center', gap: 8, marginTop: 5 },
  commentInput: { flex: 1, minHeight: 44, maxHeight: 100, borderWidth: 1, borderRadius: 13, paddingHorizontal: 12, paddingVertical: 9, fontSize: 14 },
  commentSend: { minHeight: 44, minWidth: 58, paddingHorizontal: 15, paddingVertical: 10, borderRadius: 13, alignItems: 'center', justifyContent: 'center' },
  commentSendText: { color: '#FFFFFF', fontSize: 13, fontWeight: '800' },
  emptyFeed: { borderWidth: 1, borderRadius: 14, padding: 20, marginBottom: 16 },
  emptyFeedTitle: { fontSize: 16, fontWeight: '800' },
  emptyFeedText: { fontSize: 13, lineHeight: 20, marginTop: 7 },
  endText: { fontSize: 11, textAlign: 'center', letterSpacing: 1.2, marginTop: 15 },
  bottomNav: {
    position: 'absolute', bottom: 0, left: 0, right: 0,
    borderTopWidth: 1, flexDirection: 'row', justifyContent: 'space-around',
    paddingTop: 11, paddingBottom: 12,
  },
  navItem: { alignItems: 'center', justifyContent: 'center', minWidth: 52, minHeight: 56, paddingHorizontal: 4, gap: 5 },
  navMark: { width: 5, height: 5, borderRadius: 5 },
  activeNavMark: { width: 17, height: 5, borderRadius: 4 },
  navText: { fontSize: 10, fontWeight: '700' },
  createIcon: { width: 42, height: 42, borderRadius: 13, alignItems: 'center', justifyContent: 'center' },
  createPlus: { color: '#FFFFFF', fontSize: 22, lineHeight: 25, fontWeight: '500' },
  emptyPage: { paddingTop: 45 },
  emptyTitle: { fontSize: 34, fontWeight: '900', marginTop: 12 },
  emptyDescription: { fontSize: 14, lineHeight: 23, marginTop: 12, marginBottom: 25 },
  comingSoon: { fontSize: 10, fontWeight: '800', letterSpacing: 2, marginTop: 25 },
});
