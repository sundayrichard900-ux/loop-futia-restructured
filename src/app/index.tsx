import { router } from 'expo-router';
import React, { useState, useRef, useEffect } from 'react';
import * as ImagePicker from 'expo-image-picker';
import {
  useAudioRecorder,
  useAudioRecorderState,
  RecordingPresets,
  requestRecordingPermissionsAsync,
  setAudioModeAsync,
} from 'expo-audio';
import {
  View, Text, Image, ScrollView, Pressable, TextInput, Share, Modal, Alert,
  StyleSheet, StatusBar, KeyboardAvoidingView, Platform,
} from 'react-native';
import ViewShot from 'react-native-view-shot';
import * as Sharing from 'expo-sharing';
import {
  Search, Bell, Users, MessageCircle, UserRound, Plus,
  Send, Settings, Sun, Moon, ShieldCheck, ArrowLeft,
  ChevronRight, ImagePlus, Mic, X, Camera, Heart,
  Repeat2, Share2, House,
} from 'lucide-react-native';
import { Colors } from '@/constants/theme';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useAuth } from '../../lib/auth';
import { supabase } from '../../lib/supabase';

type ProfileRecord = {
  id: string;
  username: string;
  display_name: string;
  department: string | null;
  avatar_url: string | null;
};

type ProfileStatus = 'loading' | 'empty' | 'error' | 'offline' | 'populated';

type Comment = {
  id: number;
  author: string;
  content: string;
  time: string;
  likes: number;
  liked: boolean;
  replies: Comment[];
};

type Post = {
  id: number;
  author: string;
  handle: string;
  department: string;
  time: string;
  content: string;
  likes: number;
  liked: boolean;
  tag: string;
  commentCount: number;
  reposts: number;
  imageUri?: string;
  audioUri?: string;
  audience?: string;
  communityId?: string;
  poll?: { question: string; options: string[] };
};

const initialPosts: Post[] = [
  {
    id: 1,
    author: 'Adaeze Okafor',
    handle: '@ada_cs',
    department: '200L CS',
    time: '14m',
    content: 'Abeg who has a working extension box around the main library right now? Life is hard 😭',
    likes: 42,
    liked: false,
    tag: 'HELP',
    commentCount: 11,
    reposts: 3,
  },
  {
    id: 2,
    author: 'Tobi Adeyemi',
    handle: '@tobi_ee',
    department: '300L Elect/Elect',
    time: '1h',
    content: "Small tech meetup & pitch feedback behind engineering block by 4pm today. Pull up if you're free!",
    likes: 28,
    liked: false,
    tag: 'EVENT',
    commentCount: 7,
    reposts: 5,
  },
  {
    id: 3,
    author: 'Chidi Nwosu',
    handle: '@chidi_j',
    department: '200L',
    time: '3h',
    content: "Chelsea vs Arsenal watch-along tonight — where's the best spot on campus?",
    likes: 36,
    liked: false,
    tag: 'GIST',
    commentCount: 14,
    reposts: 2,
  },
];

const themes = {
  light: {
    bg: Colors.light.background,
    surface: Colors.light.backgroundElement,
    surfaceAlt: Colors.light.surfaceAlt,
    text: Colors.light.text,
    muted: Colors.light.textSecondary,
    border: Colors.light.border,
    primary: Colors.light.primary,
    nav: Colors.light.backgroundElement,
    tag: Colors.light.primaryTint,
    primaryTint: Colors.light.primaryTint,
    tagText: '#0F766E',
    input: Colors.light.text,
    success: Colors.light.success,
  },
  dark: {
    bg: Colors.dark.background,
    surface: Colors.dark.backgroundElement,
    surfaceAlt: Colors.dark.surfaceAlt,
    text: Colors.dark.text,
    muted: Colors.dark.textSecondary,
    border: Colors.dark.border,
    primary: Colors.dark.primary,
    nav: Colors.dark.backgroundElement,
    tag: Colors.dark.primaryTint,
    primaryTint: Colors.dark.primaryTint,
    tagText: '#5CC8B8',
    input: Colors.dark.text,
    success: Colors.dark.success,
  },
};

export default function HomeScreen() {
  const insets = useSafeAreaInsets();
  const [mode, setMode] = useState<'light' | 'dark'>('dark');
  const [posts, setPosts] = useState(initialPosts);
  const [activeFilter, setActiveFilter] = useState('For you');
  const [activeTab, setActiveTab] = useState('Home');
  const [showSearch, setShowSearch] = useState(false);
  const [searchQuery, setSearchQuery] = useState('');
  const [draft, setDraft] = useState('');
  const [comments, setComments] = useState<Record<number, Comment[]>>({});
  const [commentDraft, setCommentDraft] = useState('');
  const [selectedPostId, setSelectedPostId] = useState<number | null>(null);
  const [replyingTo, setReplyingTo] = useState<number | null>(null);
  const [replyDraft, setReplyDraft] = useState('');
  const [sharePost, setSharePost] = useState<Post | null>(null);
  const shareCardRef = useRef<any>(null);
  const [communityQuery, setCommunityQuery] = useState('');
  const [communityFilter, setCommunityFilter] = useState('All');
  const [joinedCommunities, setJoinedCommunities] = useState<Record<string, boolean>>({});

  const [composerReturnTab, setComposerReturnTab] = useState('Home');
  const [audience, setAudience] = useState('Campus');
  const [audienceOpen, setAudienceOpen] = useState(false);
  const [postCategory, setPostCategory] = useState('Gist');
  const [photoUri, setPhotoUri] = useState<string | null>(null);
  const [voiceUri, setVoiceUri] = useState<string | null>(null);
  const [pollOpen, setPollOpen] = useState(false);
  const [pollQuestion, setPollQuestion] = useState('');
  const [pollOptionOne, setPollOptionOne] = useState('');
  const [pollOptionTwo, setPollOptionTwo] = useState('');
  const [toast, setToast] = useState('');
  const recorder = useAudioRecorder(RecordingPresets.HIGH_QUALITY);
  const recorderState = useAudioRecorderState(recorder);

  const [selectedChat, setSelectedChat] = useState<string | null>(null);
  const [chatQuery, setChatQuery] = useState('');
  const [chatDraft, setChatDraft] = useState('');
  const [chatMessages, setChatMessages] = useState<Record<string, { id: number; text: string; mine: boolean; time: string }[]>>({});
  const [profileTab, setProfileTab] = useState('Posts');
  const [showSettings, setShowSettings] = useState(false);
  const [dataSaver, setDataSaver] = useState(false);

  const { session, loading: authLoading } = useAuth();
  const [profile, setProfile] = useState<ProfileRecord | null>(null);
  const [profileStatus, setProfileStatus] = useState<ProfileStatus>('loading');
  const [profileReloadKey, setProfileReloadKey] = useState(0);
  const [serverPostCount, setServerPostCount] = useState<number | null>(null);
  const [editProfileOpen, setEditProfileOpen] = useState(false);
  const [editDisplayName, setEditDisplayName] = useState('');
  const [editUsername, setEditUsername] = useState('');
  const [profileSaving, setProfileSaving] = useState(false);

  // Verification is intentionally unavailable until a real server flow exists.
  const isStudentVerified = false;

  useEffect(() => {
    let active = true;

    const loadProfile = async () => {
      if (authLoading) return;

      if (!session?.user?.id) {
        if (active) {
          setProfile(null);
          setServerPostCount(null);
          setProfileStatus('empty');
        }
        return;
      }

      if (active) setProfileStatus('loading');

      try {
        const [profileResult, postsResult] = await Promise.all([
          supabase
            .from('profiles')
            .select('id, username, display_name, department, avatar_url')
            .eq('id', session.user.id)
            .maybeSingle(),
          supabase
            .from('posts')
            .select('id', { count: 'exact', head: true })
            .eq('user_id', session.user.id),
        ]);

        if (!active) return;

        if (profileResult.error) throw profileResult.error;

        setProfile(profileResult.data as ProfileRecord | null);
        setServerPostCount(postsResult.error ? null : postsResult.count ?? 0);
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
    setEditProfileOpen(true);
  };

  const saveProfile = async () => {
    if (!session?.user?.id) {
      Alert.alert('Sign in required', 'Sign in to create or edit your profile.');
      return;
    }

    const displayName = editDisplayName.trim();
    const username = editUsername.trim().toLowerCase();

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
      const values = {
        id: session.user.id,
        display_name: displayName,
        username,
      };

      const result = profile
        ? await supabase.from('profiles').update(values).eq('id', session.user.id)
        : await supabase.from('profiles').insert(values);

      if (result.error) {
        if (result.error.code === '23505') {
          throw new Error('That username is already taken. Choose another one.');
        }
        throw result.error;
      }

      const refreshed = await supabase
        .from('profiles')
        .select('id, username, display_name, department, avatar_url')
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

  const showVerificationUnavailable = () => {
    Alert.alert(
      'Verification unavailable',
      'FUTIA student email and OTP verification have not been connected yet. Your account remains unverified.'
    );
  };

  const c = themes[mode];

  const shareAsText = async () => {
    if (!sharePost) return;
    await Share.share({
      message: `${sharePost.content}\n\n— ${sharePost.author} · ${sharePost.department}\n\nLOOP — Stay in the loop.\nJoin the student community for FUTIA.`,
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

  const addComment = (postId: number) => {
    const content = commentDraft.trim();
    if (!content) return;

    const newComment: Comment = {
      id: Date.now(),
      author: 'You',
      content,
      time: 'Just now',
      likes: 0,
      liked: false,
      replies: [],
    };

    setComments(current => ({
      ...current,
      [postId]: [...(current[postId] || []), newComment],
    }));
    setCommentDraft('');
  };

  const updateCommentTree = (
    items: Comment[],
    commentId: number,
    update: (comment: Comment) => Comment
  ): Comment[] => items.map(comment => {
    if (comment.id === commentId) return update(comment);
    return {
      ...comment,
      replies: updateCommentTree(comment.replies, commentId, update),
    };
  });

  const toggleCommentLike = (postId: number, commentId: number) => {
    setComments(current => ({
      ...current,
      [postId]: updateCommentTree(current[postId] || [], commentId, comment => ({
        ...comment,
        liked: !comment.liked,
        likes: comment.likes + (comment.liked ? -1 : 1),
      })),
    }));
  };

  const addReply = (postId: number, commentId: number) => {
    const content = replyDraft.trim();
    if (!content) return;

    const reply: Comment = {
      id: Date.now(),
      author: 'You',
      content,
      time: 'Just now',
      likes: 0,
      liked: false,
      replies: [],
    };

    setComments(current => ({
      ...current,
      [postId]: updateCommentTree(current[postId] || [], commentId, comment => ({
        ...comment,
        replies: [...comment.replies, reply],
      })),
    }));

    setReplyDraft('');
    setReplyingTo(null);
  };

  const countComments = (items: Comment[]): number =>
    items.reduce((total, item) => total + 1 + countComments(item.replies), 0);

  const openComposer = () => {
    setComposerReturnTab(activeTab);
    setAudience('Campus');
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
        Alert.alert('Permission needed', 'Allow photo access to attach an image.');
        return;
      }
      const result = await ImagePicker.launchImageLibraryAsync({
        mediaTypes: ['images'],
        allowsEditing: true,
        quality: 0.8,
      });
      if (!result.canceled && result.assets?.[0]?.uri) {
        setPhotoUri(result.assets[0].uri);
      }
    } catch {
      Alert.alert('Photo unavailable', 'The photo picker could not be opened.');
    }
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

  const publishPost = () => {
    if (!isStudentVerified) {
      Alert.alert(
        'Student verification required',
        'You can browse and edit your profile, but publishing is restricted until FUTIA student verification is available and complete.'
      );
      return;
    }

    const content = draft.trim();
    const validPoll = pollOpen && pollQuestion.trim() &&
      pollOptionOne.trim() && pollOptionTwo.trim();

    if (!content && !photoUri && !voiceUri && !validPoll) return;

    const selectedCommunity = communityItems.find(item => item.name === audience);
    const newPost: Post = {
      id: Date.now(),
      author: 'You',
      handle: '@you',
      department: 'FUTIA student',
      time: 'Just now',
      content,
      likes: 0,
      liked: false,
      tag: postCategory.toUpperCase(),
      commentCount: 0,
      reposts: 0,
      imageUri: photoUri ?? undefined,
      audioUri: voiceUri ?? undefined,
      audience,
      communityId: selectedCommunity?.id,
      poll: validPoll ? {
        question: pollQuestion.trim(),
        options: [pollOptionOne.trim(), pollOptionTwo.trim()],
      } : undefined,
    };

    setPosts(current => [newPost, ...current]);
    setDraft('');
    setPhotoUri(null);
    setVoiceUri(null);
    setPollOpen(false);
    setPollQuestion('');
    setPollOptionOne('');
    setPollOptionTwo('');
    setAudience('Campus');
    setActiveTab('Home');
    setToast('Posted!');
    setTimeout(() => setToast(''), 2200);
  };


  const toggleLike = (id: number) => {
    setPosts(current => current.map(post =>
      post.id === id ? {
        ...post,
        liked: !post.liked,
        likes: post.likes + (post.liked ? -1 : 1),
      } : post
    ));
  };

  const composer = (
    <View style={[s.composer, { backgroundColor: c.surface, borderColor: c.border }]}>
      <View style={s.composerTop}>
        <View style={[s.avatar, { backgroundColor: c.tag }]}>
          <Text style={[s.avatarText, { color: c.primary }]}>Y</Text>
        </View>
        <Text style={[s.composerTitle, { color: c.text }]}>What’s on your mind?</Text>
      </View>
      <TextInput
        style={[s.input, { color: c.input }]}
        placeholder="Ask a question, share an idea or start a discussion..."
        placeholderTextColor={c.muted}
        multiline
        value={draft}
        onChangeText={setDraft}
        maxLength={1000}
      />
      <View style={[s.composerBottom, { borderColor: c.border }]}>
        <Text style={[s.charCount, { color: c.muted }]}>{draft.length}/1000</Text>
        <Pressable
          onPress={publishPost}
          disabled={!draft.trim()}
          style={[s.postButton, { backgroundColor: '#E05A2B' }, !draft.trim() && { opacity: 0.4 }]}
        >
          <Text style={s.postButtonText}>Post</Text>
        </Pressable>
      </View>
    </View>
  );

  const filteredPosts = activeFilter === 'For you'
    ? posts
    : activeFilter === 'Campus'
      ? posts.filter(post => post.tag !== 'GIST')
      : activeFilter === 'Gist'
        ? posts.filter(post => post.tag === 'GIST')
        : [];

  const visiblePosts = filteredPosts.filter(post =>
    !searchQuery.trim() || `${post.author} ${post.handle} ${post.department} ${post.content}`
      .toLowerCase().includes(searchQuery.trim().toLowerCase())
  );

  const home = (
    <>
      <View style={{ paddingTop: 13, paddingHorizontal: 18 }}>
        <View style={s.statusHeading}>
          <Text style={{ color: c.text, fontSize: 17, fontWeight: '800' }}>
            Your circle
          </Text>
          <Text style={{ color: c.muted, fontSize: 11 }}>24h</Text>
        </View>

        <ScrollView
          horizontal
          showsHorizontalScrollIndicator={false}
          contentContainerStyle={{ gap: 15, paddingBottom: 15 }}
        >
          {[
            { name: 'Your Story', initials: '+', own: true },
            { name: 'Ada', initials: 'A' },
            { name: 'Daniel', initials: 'D' },
            { name: 'Mira', initials: 'M' },
            { name: 'Tobi', initials: 'T' },
            { name: 'Chidi', initials: 'C' },
            { name: 'SUG Live', initials: 'S' },
          ].map((item, index) => (
            <Pressable
              key={item.name}
              style={{ width: 61, alignItems: 'center', gap: 6 }}
              onPress={() => item.own ? openComposer() : undefined}
            >
              <View style={{
                width: 57,
                height: 57,
                borderRadius: 29,
                borderWidth: 2,
                borderColor: item.own ? c.border : ['#F05A28', '#F59E0B', '#E8795C'][index % 3],
                padding: 3,
                alignItems: 'center',
                justifyContent: 'center',
              }}>
                <View style={{
                  width: 47,
                  height: 47,
                  borderRadius: 24,
                  backgroundColor: item.own ? c.surfaceAlt : '#263348',
                  alignItems: 'center',
                  justifyContent: 'center',
                }}>
                  <Text style={{
                    color: item.own ? c.muted : '#F4B49C',
                    fontSize: 17,
                    fontWeight: '800',
                  }}>{item.initials}</Text>
                </View>
              </View>
              <Text numberOfLines={1} style={{ color: c.muted, fontSize: 10 }}>
                {item.name}
              </Text>
            </Pressable>
          ))}
        </ScrollView>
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
          backgroundColor: '#F05A28',
          alignItems: 'center', justifyContent: 'center',
        }}>
          <Plus size={17} color="#FFFFFF" />
        </View>
        <Text style={{ color: c.muted, fontSize: 13, flex: 1 }}>
          What's happening at FUTIA?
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
        {['For you', 'Campus', 'Gist', 'Following'].map(filter => (
          <Pressable
            key={filter}
            onPress={() => setActiveFilter(filter)}
            style={{
              flex: 1,
              alignItems: 'center',
              paddingVertical: 13,
              borderBottomWidth: activeFilter === filter ? 2 : 0,
              borderBottomColor: '#F05A28',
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

      {visiblePosts.length === 0 ? (
        <View style={{ padding: 24 }}>
          <Text style={{ color: c.text, fontSize: 15, fontWeight: '700' }}>
            {activeFilter === 'Following'
              ? 'Your followed conversations will appear here.'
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
            borderColor: '#1E293B',
            backgroundColor: 'transparent',
          }}
        >
          <View style={s.postHeader}>
            <View style={{
              width: 42, height: 42, borderRadius: 21,
              backgroundColor: '#263348',
              alignItems: 'center', justifyContent: 'center',
            }}>
              <Text style={{ color: '#F4B49C', fontSize: 16, fontWeight: '800' }}>
                {post.author.charAt(0)}
              </Text>
            </View>

            <View style={s.authorInfo}>
              <Text style={[s.author, { color: c.text }]}>
                {post.author}
              </Text>
              <Text style={[s.postMeta, { color: c.muted }]}>
                {post.handle} · {post.department} · {post.time}
              </Text>
            </View>

            {post.tag !== 'CAMPUS' && (
              <View style={{
                paddingHorizontal: 8,
                paddingVertical: 4,
                borderRadius: 5,
                backgroundColor: '#263348',
              }}>
                <Text style={{
                  color: '#D5A28D',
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

          {post.imageUri && (
            <Image
              source={{ uri: post.imageUri }}
              style={{
                width: '100%',
                height: 230,
                borderRadius: 16,
                marginBottom: 13,
                backgroundColor: '#1E293B',
              }}
              resizeMode="cover"
            />
          )}

          {post.audioUri && (
            <View style={{
              flexDirection: 'row',
              alignItems: 'center',
              gap: 10,
              padding: 13,
              borderRadius: 14,
              backgroundColor: '#172033',
              marginBottom: 13,
            }}>
              <Mic size={19} color="#F05A28" />
              <View style={{ flex: 1 }}>
                <Text style={{ color: '#F8FAFC', fontSize: 12, fontWeight: '700' }}>
                  Voice note
                </Text>
                <Text style={{ color: '#94A3B8', fontSize: 10, marginTop: 3 }}>
                  Audio attachment
                </Text>
              </View>
            </View>
          )}

          {post.poll && (
            <View style={{
              padding: 14,
              borderRadius: 14,
              borderWidth: 1,
              borderColor: '#334155',
              marginBottom: 13,
              gap: 9,
            }}>
              <Text style={{ color: '#F8FAFC', fontSize: 14, fontWeight: '700' }}>
                {post.poll.question}
              </Text>
              {post.poll.options.map((option, index) => (
                <View
                  key={`${post.id}-poll-${index}`}
                  style={{
                    padding: 12,
                    borderRadius: 10,
                    borderWidth: 1,
                    borderColor: '#475569',
                    backgroundColor: '#172033',
                  }}
                >
                  <Text style={{ color: '#E2E8F0', fontSize: 12 }}>
                    {option}
                  </Text>
                </View>
              ))}
              <Text style={{ color: '#94A3B8', fontSize: 10 }}>
                Poll · Voting will be available when posts are connected to the server.
              </Text>
            </View>
          )}

          <View style={{
            flexDirection: 'row',
            alignItems: 'center',
            justifyContent: 'space-between',
            paddingTop: 5,
          }}>
            <Pressable
              accessibilityLabel="Like post"
              onPress={() => toggleLike(post.id)}
              style={{ minHeight: 42, flexDirection: 'row', alignItems: 'center', gap: 6 }}
            >
              <Heart
                size={19}
                color={post.liked ? '#F05A28' : c.muted}
                fill={post.liked ? '#F05A28' : 'transparent'}
              />
              <Text style={{ color: c.muted, fontSize: 11 }}>
                {post.likes}
              </Text>
            </Pressable>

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
                {post.commentCount + countComments(comments[post.id] || [])}
              </Text>
            </Pressable>

            <Pressable
              accessibilityLabel="Repost"
              onPress={() => setPosts(current => current.map(item =>
                item.id === post.id ? { ...item, reposts: item.reposts + 1 } : item
              ))}
              style={{ minHeight: 42, flexDirection: 'row', alignItems: 'center', gap: 6 }}
            >
              <Repeat2 size={19} color={c.muted} />
              <Text style={{ color: c.muted, fontSize: 11 }}>{post.reposts}</Text>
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

      <Text style={{
        color: c.muted,
        fontSize: 10,
        textAlign: 'center',
        lineHeight: 16,
        paddingHorizontal: 20,
        paddingVertical: 18,
      }}>
        Illustrative sample posts and engagement · Not actual student accounts or live activity.
      </Text>
    </>
  );

  const renderComment = (comment: Comment, postId: number, parentAuthor?: string): React.ReactNode => (
    <React.Fragment key={comment.id}>
      <View style={s.threadComment}>
        <View style={[s.commentAvatar, { backgroundColor: c.tag }]}>
          <Text style={[s.commentAvatarText, { color: c.primary }]}>
            {comment.author.charAt(0).toUpperCase()}
          </Text>
        </View>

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
            <Pressable style={s.commentActionButton} onPress={() => toggleCommentLike(postId, comment.id)}>
              <Text style={[s.commentActionText, { color: comment.liked ? c.primary : c.muted }]}>
                {comment.liked ? '♥' : '♡'} {comment.likes}
              </Text>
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
                onPress={() => addReply(postId, comment.id)}
                disabled={!replyDraft.trim()}
                style={[s.commentSend, { backgroundColor: c.primary },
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
          <View style={[s.avatar, { backgroundColor: c.tag }]}>
            <Text style={[s.avatarText, { color: c.primary }]}>{selectedPost.author.charAt(0)}</Text>
          </View>
          <View style={s.authorInfo}>
            <Text style={[s.author, { color: c.text }]}>{selectedPost.author}</Text>
            <Text style={[s.postMeta, { color: c.muted }]}>{selectedPost.department} · {selectedPost.time}</Text>
          </View>
          <View style={[s.tag, { backgroundColor: c.tag }]}>
            <Text style={[s.postTag, { color: c.tagText }]}>{selectedPost.tag}</Text>
          </View>
        </View>
        <Text style={[s.postContent, { color: c.text }]}>{selectedPost.content}</Text>
        <View style={[s.postActions, { borderColor: c.border }]}>
          <Pressable onPress={() => toggleLike(selectedPost.id)}>
            <Text style={[s.actionText, { color: selectedPost.liked ? c.primary : c.muted }]}>
              {selectedPost.liked ? '♥' : '♡'}  {selectedPost.likes} Likes
            </Text>
          </Pressable>
          <Text style={[s.actionText, { color: c.muted }]}>
            {countComments(comments[selectedPost.id] || [])} Comments
          </Text>
        </View>
      </View>

      <Text style={[s.discussionCount, { color: c.text }]}>
        Replies ({countComments(comments[selectedPost.id] || [])})
      </Text>

      {(comments[selectedPost.id] || []).length === 0 ? (
        <Text style={[s.emptyDescription, { color: c.muted }]}>
          No comments yet. Start the conversation.
        </Text>
      ) : (
        (comments[selectedPost.id] || []).map(comment =>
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
          onPress={() => addComment(selectedPost.id)}
          disabled={!commentDraft.trim()}
          style={[s.commentSend, { backgroundColor: c.primary },
            !commentDraft.trim() && { opacity: 0.4 }]}
        >
          <Text style={s.commentSendText}>Send</Text>
        </Pressable>
      </View>
    </View>
  ) : null;


  const communityItems = [
    { id: 'cyber', name: 'Cyber Security', type: 'Department', members: '300L · FUTIA', description: 'Course discussions, lab updates and security projects.' },
    { id: 'software', name: 'Software Engineering', type: 'Department', members: 'Department community', description: 'Build projects, share resources and find teammates.' },
    { id: 'sug', name: 'FUTIA Student Union', type: 'Campus', members: 'Campus community', description: 'Student announcements, representation and campus issues.' },
    { id: 'tech', name: 'FUTIA Developers', type: 'Interest', members: 'Student group', description: 'Programming, product ideas and peer learning.' },
    { id: 'football', name: 'Campus Football', type: 'Interest', members: 'Student group', description: 'Fixtures, teams and campus sports conversations.' },
    { id: 'business', name: 'Student Entrepreneurs', type: 'Interest', members: 'Student group', description: 'Ideas, opportunities and student-led businesses.' },
  ];

  const chatItems = [
    { id: 'ada', name: 'Ada Eze', detail: 'Cyber Security · 300L', preview: 'Are you joining the study group?', time: '2m' },
    { id: 'daniel', name: 'Daniel', detail: 'Software Engineering', preview: 'I shared the project notes.', time: '18m' },
    { id: 'devs', name: 'FUTIA Devs Squad', detail: 'Group · 8 members', preview: 'Mira: Anyone free to review this?', time: '1h' },
  ];

  const sendChatMessage = () => {
    const content = chatDraft.trim();
    if (!content || !selectedChat) return;
    setChatMessages(current => ({
      ...current,
      [selectedChat]: [
        ...(current[selectedChat] || []),
        { id: Date.now(), text: content, mine: true, time: 'Now' },
      ],
    }));
    setChatDraft('');
  };

  const otherTab = () => {
    if (activeTab === 'Communities') {
      const filtered = communityItems.filter(item =>
        (communityFilter === 'All' || item.type === communityFilter) &&
        `${item.name} ${item.description}`.toLowerCase().includes(communityQuery.toLowerCase())
      );

      return (
        <View style={{ paddingTop: 16 }}>
          <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginBottom: 16, gap: 10 }}>
            <View>
              <Text style={[s.eyebrow, { color: '#F05A28' }]}>FUTIA NETWORK</Text>
              <Text style={{ color: c.text, fontSize: 25, fontWeight: '800', marginTop: 5 }}>Communities</Text>
            </View>
            <Pressable onPress={() => setCommunityFilter('Interest')} style={{ backgroundColor: '#F05A28', paddingHorizontal: 13, paddingVertical: 11, borderRadius: 9, flexDirection: 'row', alignItems: 'center', gap: 6 }}>
              <Plus size={16} color="#FFFFFF" />
              <Text style={{ color: '#FFFFFF', fontWeight: '700', fontSize: 12 }}>Start group</Text>
            </Pressable>
          </View>

          <View style={{ height: 44, marginBottom: 12, flexDirection: 'row', alignItems: 'center', backgroundColor: c.surfaceAlt, borderRadius: 10, paddingHorizontal: 14 }}>
            <Search size={17} color={c.muted} />
            <TextInput value={communityQuery} onChangeText={setCommunityQuery} placeholder="Search communities" placeholderTextColor={c.muted} style={{ flex: 1, height: 44, paddingHorizontal: 10, color: c.text, fontSize: 14 }} />
          </View>

          <ScrollView
            horizontal
            showsHorizontalScrollIndicator={false}
            style={{ marginHorizontal: -16, maxHeight: 44, marginBottom: 0 }}
            contentContainerStyle={{ paddingHorizontal: 16, gap: 8 }}
          >
            {['All', 'Department', 'Campus', 'Interest'].map(item => (
              <Pressable key={item} onPress={() => setCommunityFilter(item)} style={{ paddingHorizontal: 15, paddingVertical: 10, borderRadius: 22, backgroundColor: communityFilter === item ? '#F05A28' : c.surfaceAlt }}>
                <Text style={{ color: communityFilter === item ? '#FFFFFF' : c.muted, fontWeight: '700', fontSize: 12 }}>{item}</Text>
              </Pressable>
            ))}
          </ScrollView>

          <Text style={{ color: c.muted, fontSize: 11, fontWeight: '700', letterSpacing: 1, marginTop: 20, marginBottom: 8 }}>DISCOVER GROUPS</Text>
          {filtered.map(item => (
            <View key={item.id} style={{ paddingVertical: 14, paddingHorizontal: 16, marginHorizontal: -16, borderBottomWidth: 1, borderColor: c.border, flexDirection: 'row', alignItems: 'center', gap: 12 }}>
              <View style={{ width: 44, height: 44, flexShrink: 0, borderRadius: 12, backgroundColor: c.surfaceAlt, alignItems: 'center', justifyContent: 'center' }}>
                <Users size={21} color="#F05A28" />
              </View>
              <View style={{ flex: 1, flexShrink: 1, minWidth: 0 }}>
                <Text style={{ color: c.text, fontSize: 14, fontWeight: '800', flexShrink: 1 }}>{item.name}</Text>
                <Text style={{ color: c.muted, fontSize: 11, marginTop: 3 }}>{item.type} · {item.members}</Text>
                <Text style={{ color: c.muted, fontSize: 12, marginTop: 5, lineHeight: 17 }}>{item.description}</Text>
              </View>
              <Pressable onPress={() => {
                  if (!isStudentVerified) {
                    Alert.alert(
                      'Student verification required',
                      'Joining communities is restricted until FUTIA student verification is complete.'
                    );
                    return;
                  }
                  setJoinedCommunities(current => ({ ...current, [item.id]: !current[item.id] }));
                }} style={{ flexShrink: 0, borderWidth: 1, borderColor: joinedCommunities[item.id] ? '#F05A28' : c.border, paddingHorizontal: 11, paddingVertical: 8, borderRadius: 8 }}>
                <Text style={{ color: joinedCommunities[item.id] ? '#F05A28' : c.text, fontSize: 11, fontWeight: '700' }}>{joinedCommunities[item.id] ? 'Joined' : 'Join'}</Text>
              </Pressable>
            </View>
          ))}
          {filtered.length === 0 && <Text style={{ color: c.muted, paddingVertical: 25 }}>No matching communities.</Text>}
          <Text style={{ color: c.muted, fontSize: 10, marginTop: 20, lineHeight: 16 }}>Preview communities and memberships are stored locally on this device. Group creation and membership sync are not connected to the server yet.</Text>
        </View>
      );
    }

    if (activeTab === 'Chats') {
      if (selectedChat) {
        const chat = chatItems.find(item => item.id === selectedChat);
        const messages = chatMessages[selectedChat] || [];
        return (
          <View style={{ paddingTop: 15, minHeight: 480 }}>
            <Pressable onPress={() => setSelectedChat(null)} style={{ flexDirection: 'row', alignItems: 'center', gap: 8, paddingVertical: 12 }}>
              <ArrowLeft size={19} color={c.text} />
              <Text style={{ color: c.text, fontWeight: '700' }}>All chats</Text>
            </Pressable>
            <View style={{ paddingVertical: 14, borderBottomWidth: 1, borderColor: c.border, flexDirection: 'row', alignItems: 'center', gap: 11 }}>
              <View style={{ width: 42, height: 42, borderRadius: 21, backgroundColor: c.surfaceAlt, alignItems: 'center', justifyContent: 'center' }}>
                <UserRound size={20} color="#F05A28" />
              </View>
              <View>
                <Text style={{ color: c.text, fontSize: 15, fontWeight: '800' }}>{chat?.name || 'Conversation'}</Text>
                <Text style={{ color: c.muted, fontSize: 11, marginTop: 3 }}>{chat?.detail || 'LOOP conversation'}</Text>
              </View>
            </View>
            <View style={{ flex: 1, paddingVertical: 18, gap: 10 }}>
              <Text style={{ color: c.muted, textAlign: 'center', fontSize: 10, marginBottom: 12 }}>DEMO CONVERSATION · NOT SENT TO A SERVER</Text>
              {messages.length === 0 ? <Text style={{ color: c.muted, textAlign: 'center', marginTop: 30 }}>This conversation is empty. Send a message to begin.</Text> : messages.map(message => (
                <View key={message.id} style={{ alignSelf: message.mine ? 'flex-end' : 'flex-start', maxWidth: '84%', backgroundColor: message.mine ? '#F05A28' : c.surfaceAlt, padding: 12, borderRadius: 13 }}>
                  <Text style={{ color: message.mine ? '#FFFFFF' : c.text, fontSize: 14, lineHeight: 20 }}>{message.text}</Text>
                  <Text style={{ color: message.mine ? '#FFFFFFBB' : c.muted, fontSize: 9, marginTop: 5, textAlign: 'right' }}>{message.time}</Text>
                </View>
              ))}
            </View>
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: 9, borderTopWidth: 1, borderColor: c.border, paddingTop: 12 }}>
              <TextInput value={chatDraft} onChangeText={setChatDraft} placeholder="Write a message..." placeholderTextColor={c.muted} multiline style={{ flex: 1, minHeight: 44, maxHeight: 100, color: c.text, backgroundColor: c.surfaceAlt, borderRadius: 12, paddingHorizontal: 13, paddingVertical: 10 }} />
              <Pressable onPress={sendChatMessage} disabled={!chatDraft.trim()} style={{ width: 44, height: 44, borderRadius: 12, alignItems: 'center', justifyContent: 'center', backgroundColor: '#F05A28', opacity: chatDraft.trim() ? 1 : 0.45 }}>
                <Send size={18} color="#FFFFFF" />
              </Pressable>
            </View>
          </View>
        );
      }

      const visibleChats = chatItems.filter(item => `${item.name} ${item.detail} ${item.preview}`.toLowerCase().includes(chatQuery.toLowerCase()));
      return (
        <View style={{ paddingTop: 22 }}>
          <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' }}>
            <View>
              <Text style={[s.eyebrow, { color: '#F05A28' }]}>YOUR INBOX</Text>
              <Text style={{ color: c.text, fontSize: 25, fontWeight: '800', marginTop: 5 }}>Chats</Text>
            </View>
            <Pressable onPress={() => setSelectedChat('ada')} style={{ backgroundColor: '#F05A28', width: 42, height: 42, borderRadius: 12, alignItems: 'center', justifyContent: 'center' }}>
              <Plus size={20} color="#FFFFFF" />
            </Pressable>
          </View>
          <View style={{ marginTop: 18, flexDirection: 'row', alignItems: 'center', backgroundColor: c.surfaceAlt, borderRadius: 10, paddingHorizontal: 12 }}>
            <Search size={17} color={c.muted} />
            <TextInput value={chatQuery} onChangeText={setChatQuery} placeholder="Search conversations" placeholderTextColor={c.muted} style={{ flex: 1, padding: 13, color: c.text }} />
          </View>
          {visibleChats.map(item => (
            <Pressable key={item.id} onPress={() => setSelectedChat(item.id)} style={{ flexDirection: 'row', alignItems: 'center', gap: 12, paddingVertical: 17, borderBottomWidth: 1, borderColor: c.border }}>
              <View style={{ width: 47, height: 47, borderRadius: 24, backgroundColor: c.surfaceAlt, alignItems: 'center', justifyContent: 'center' }}>
                {item.id === 'devs' ? <Users size={20} color="#F05A28" /> : <UserRound size={21} color="#F05A28" />}
              </View>
              <View style={{ flex: 1 }}>
                <Text style={{ color: c.text, fontWeight: '800', fontSize: 14 }}>{item.name}</Text>
                <Text style={{ color: c.muted, fontSize: 11, marginTop: 3 }}>{item.detail}</Text>
                <Text numberOfLines={1} style={{ color: c.muted, fontSize: 12, marginTop: 5 }}>{item.preview}</Text>
              </View>
              <Text style={{ color: c.muted, fontSize: 10 }}>{item.time}</Text>
              <ChevronRight size={16} color={c.muted} />
            </Pressable>
          ))}
          <Text style={{ color: c.muted, fontSize: 10, marginTop: 20, lineHeight: 16 }}>Sample conversations are for interface testing. Messages are local only and are not delivered to other students.</Text>
        </View>
      );
    }

    if (activeTab === 'Profile') {
      const unavailable = 'Unavailable until verified';

      return (
        <View style={{ paddingTop: 22, paddingBottom: 24 }}>
          {profileStatus === 'loading' ? (
            <View accessibilityRole="progressbar" style={{ paddingVertical: 45, alignItems: 'center' }}>
              <Text style={{ color: c.muted }}>Loading your profile…</Text>
            </View>
          ) : profileStatus === 'offline' ? (
            <View style={{ paddingVertical: 35, alignItems: 'center' }}>
              <Text style={{ color: c.text, fontSize: 17, fontWeight: '800' }}>Profile unavailable</Text>
              <Text style={{ color: c.muted, marginTop: 8, textAlign: 'center' }}>
                Check your connection and try again.
              </Text>
              <Pressable
                accessibilityRole="button"
                onPress={() => setProfileReloadKey(current => current + 1)}
                style={{ marginTop: 16, padding: 12, backgroundColor: '#F05A28', borderRadius: 9 }}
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
                style={{ marginTop: 18, minHeight: 46, paddingHorizontal: 22, borderRadius: 9, backgroundColor: '#F05A28', alignItems: 'center', justifyContent: 'center' }}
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
                <View style={{
                  width: 84, height: 84, borderRadius: 42,
                  backgroundColor: c.surfaceAlt, alignItems: 'center', justifyContent: 'center',
                  overflow: 'hidden',
                }}>
                  {profile?.avatar_url ? (
                    <Image source={{ uri: profile.avatar_url }} style={{ width: 84, height: 84 }} />
                  ) : (
                    <UserRound size={35} color="#F05A28" />
                  )}
                </View>

                <Text style={{ color: c.text, fontSize: 21, fontWeight: '800', marginTop: 13 }}>
                  {profile?.display_name ?? 'Complete your profile'}
                </Text>
                {!!profile?.username && (
                  <Text style={{ color: c.muted, fontSize: 12, marginTop: 5 }}>
                    @{profile.username}
                  </Text>
                )}
                {!!profile?.department && (
                  <Text style={{ color: c.muted, fontSize: 12, marginTop: 4 }}>
                    {profile.department}
                  </Text>
                )}

                <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6, marginTop: 12 }}>
                  <ShieldCheck size={15} color="#F05A28" />
                  <Text style={{ color: c.muted, fontSize: 11 }}>
                    {isStudentVerified ? 'Verified FUTIA student' : 'Not yet student-verified'}
                  </Text>
                </View>

                <Pressable
                  accessibilityRole="button"
                  onPress={openProfileEditor}
                  style={{
                    marginTop: 17, minHeight: 44, paddingHorizontal: 20,
                    justifyContent: 'center', borderRadius: 9,
                    borderWidth: 1, borderColor: c.border,
                  }}
                >
                  <Text style={{ color: c.text, fontWeight: '700', fontSize: 13 }}>
                    Edit profile
                  </Text>
                </Pressable>

                <Pressable
                  accessibilityRole="button"
                  onPress={showVerificationUnavailable}
                  style={{
                    marginTop: 10, minHeight: 44, paddingHorizontal: 20,
                    justifyContent: 'center', borderRadius: 9,
                    backgroundColor: '#F05A28',
                  }}
                >
                  <Text style={{ color: '#FFFFFF', fontWeight: '700', fontSize: 13 }}>
                    Verify FUTIA student status
                  </Text>
                </Pressable>
              </View>

              <View style={{
                flexDirection: 'row', borderTopWidth: 1, borderBottomWidth: 1,
                borderColor: c.border, paddingVertical: 17,
              }}>
                {[
                  ['Posts', serverPostCount === null ? '—' : String(serverPostCount)],
                  ['Communities', '—'],
                  ['Connections', '—'],
                ].map(([label, value]) => (
                  <View key={label} style={{ flex: 1, alignItems: 'center' }}>
                    <Text
                      accessibilityLabel={value === '—' ? unavailable : undefined}
                      style={{ color: c.text, fontSize: 18, fontWeight: '800' }}
                    >
                      {value}
                    </Text>
                    <Text style={{ color: c.muted, fontSize: 11, marginTop: 4 }}>{label}</Text>
                  </View>
                ))}
              </View>

              <View style={{ flexDirection: 'row', marginTop: 18, borderBottomWidth: 1, borderColor: c.border }}>
                {['Posts', 'Media', 'Communities'].map(item => (
                  <Pressable
                    key={item}
                    accessibilityRole="tab"
                    accessibilityState={{ selected: profileTab === item }}
                    onPress={() => setProfileTab(item)}
                    style={{
                      flex: 1, minHeight: 48, alignItems: 'center', justifyContent: 'center',
                      borderBottomWidth: profileTab === item ? 2 : 0,
                      borderColor: '#F05A28',
                    }}
                  >
                    <Text style={{
                      color: profileTab === item ? '#F05A28' : c.muted,
                      fontWeight: '700', fontSize: 12,
                    }}>{item}</Text>
                  </Pressable>
                ))}
              </View>

              {profileTab === 'Posts' ? (
                <View style={{ paddingVertical: 22 }}>
                  <Text style={{ color: c.muted, textAlign: 'center', lineHeight: 20 }}>
                    {serverPostCount === 0
                      ? 'You have not published any posts yet.'
                      : 'Your server posts will appear here. The current home feed is a local preview.'}
                  </Text>
                  <Pressable
                    accessibilityRole="button"
                    onPress={() => setActiveTab('Create')}
                    style={{
                      alignSelf: 'center', marginTop: 15, minHeight: 44,
                      justifyContent: 'center', paddingHorizontal: 18,
                      borderRadius: 9, backgroundColor: '#F05A28',
                    }}
                  >
                    <Text style={{ color: '#FFFFFF', fontWeight: '700' }}>Create a post</Text>
                  </Pressable>
                </View>
              ) : (
                <Text style={{ color: c.muted, paddingVertical: 22, textAlign: 'center' }}>
                  {profileTab === 'Media'
                    ? 'Media uploads and profile media are not connected yet.'
                    : 'Community membership data is not connected yet.'}
                </Text>
              )}
            </>
          )}

          <Pressable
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
          </Pressable>

          <Modal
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

                <Text style={{ color: c.muted, fontSize: 11, marginTop: 8, lineHeight: 17 }}>
                  Bio and avatar uploads are not available until their backend storage is configured.
                </Text>

                <Pressable
                  accessibilityRole="button"
                  disabled={profileSaving}
                  onPress={saveProfile}
                  style={{
                    minHeight: 48, alignItems: 'center', justifyContent: 'center',
                    backgroundColor: '#F05A28', borderRadius: 9, marginTop: 20,
                    opacity: profileSaving ? 0.6 : 1,
                  }}
                >
                  <Text style={{ color: '#FFFFFF', fontWeight: '800' }}>
                    {profileSaving ? 'Saving…' : 'Save changes'}
                  </Text>
                </Pressable>
              </View>
            </KeyboardAvoidingView>
          </Modal>

          <Modal visible={showSettings} transparent animationType="slide" onRequestClose={() => setShowSettings(false)}>
            <View style={{ flex: 1, justifyContent: 'flex-end', backgroundColor: '#0008' }}>
              <View style={{ backgroundColor: c.surface, padding: 22, borderTopLeftRadius: 22, borderTopRightRadius: 22 }}>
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
                <Pressable
                  onPress={() => setMode(mode === 'light' ? 'dark' : 'light')}
                  style={{ minHeight: 52, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', borderBottomWidth: 1, borderColor: c.border }}
                >
                  <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10 }}>
                    {mode === 'light' ? <Moon size={18} color={c.text} /> : <Sun size={18} color={c.text} />}
                    <Text style={{ color: c.text, fontWeight: '600' }}>Appearance</Text>
                  </View>
                  <Text style={{ color: c.muted, fontSize: 12 }}>{mode === 'light' ? 'Light' : 'Dark'}</Text>
                </Pressable>
                <Pressable
                  onPress={() => setDataSaver(value => !value)}
                  style={{ minHeight: 52, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' }}
                >
                  <View>
                    <Text style={{ color: c.text, fontWeight: '600' }}>Data saver / Lite mode</Text>
                    <Text style={{ color: c.muted, fontSize: 11, marginTop: 4 }}>Reduce media use when supported</Text>
                  </View>
                  <Text style={{ color: dataSaver ? '#F05A28' : c.muted, fontWeight: '700', fontSize: 12 }}>
                    {dataSaver ? 'ON' : 'OFF'}
                  </Text>
                </Pressable>
                <Text style={{ color: c.muted, fontSize: 10, lineHeight: 16, marginTop: 8 }}>
                  Account verification, privacy and notification settings require backend integration.
                </Text>
              </View>
            </View>
          </Modal>
        </View>
      );
    }

    if (activeTab === 'Create') {
      const canPost = !!(
        draft.trim() || photoUri || voiceUri ||
        (pollOpen && pollQuestion.trim() &&
          pollOptionOne.trim() && pollOptionTwo.trim())
      );

      const audienceOptions = [
        'Campus',
        ...communityItems
          .filter(item => joinedCommunities[item.id])
          .map(item => item.name),
      ];

      const seconds = Math.floor(recorderState.durationMillis / 1000);
      const timer = `${String(Math.floor(seconds / 60)).padStart(2, '0')}:${String(seconds % 60).padStart(2, '0')}`;

      return (
        <View style={{
          flex: 1,
          minHeight: 620,
          backgroundColor: '#0B1120',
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
              <X size={23} color="#F8FAFC" />
            </Pressable>
            <Text style={{ color: '#F8FAFC', fontSize: 16, fontWeight: '700' }}>
              New Post
            </Text>
            <Pressable
              onPress={publishPost}
              disabled={!canPost}
              style={{
                backgroundColor: canPost ? '#F05A28' : '#263247',
                paddingHorizontal: 17,
                paddingVertical: 9,
                borderRadius: 22,
                opacity: canPost ? 1 : 0.65,
              }}
            >
              <Text style={{ color: canPost ? '#FFFFFF' : '#94A3B8', fontWeight: '700', fontSize: 13 }}>
                Post
              </Text>
            </Pressable>
          </View>

          <ScrollView
            keyboardShouldPersistTaps="handled"
            showsVerticalScrollIndicator={false}
            contentContainerStyle={{ paddingBottom: 35 }}
          >
            <View style={{ flexDirection: 'row', alignItems: 'center', marginTop: 18, marginBottom: 20 }}>
              <View style={{
                width: 40, height: 40, borderRadius: 20,
                backgroundColor: '#F05A28',
                alignItems: 'center', justifyContent: 'center',
              }}>
                <Text style={{ color: '#FFFFFF', fontWeight: '800', fontSize: 16 }}>Y</Text>
              </View>
              <View style={{ marginLeft: 11, flex: 1 }}>
                <Text style={{ color: '#F8FAFC', fontSize: 14, fontWeight: '700' }}>You</Text>
                <Pressable
                  onPress={() => setAudienceOpen(value => !value)}
                  style={{
                    flexDirection: 'row', alignItems: 'center',
                    alignSelf: 'flex-start', marginTop: 4,
                    backgroundColor: '#1B2638', borderRadius: 15,
                    paddingHorizontal: 9, paddingVertical: 5,
                  }}
                >
                  <Text style={{ color: '#CBD5E1', fontSize: 11 }}>
                    Posting to: {audience}  ▾
                  </Text>
                </Pressable>
              </View>
            </View>

            {audienceOpen && (
              <View style={{
                backgroundColor: '#172235', borderRadius: 12,
                padding: 7, marginBottom: 14,
                borderWidth: 1, borderColor: '#334155',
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
                      backgroundColor: audience === option ? '#29364A' : 'transparent',
                    }}
                  >
                    <Text style={{ color: '#F8FAFC', fontSize: 13 }}>
                      {option === 'Campus' ? 'General Campus' : option}
                      {audience === option ? '  ✓' : ''}
                    </Text>
                  </Pressable>
                ))}
                {audienceOptions.length === 1 && (
                  <Text style={{ color: '#94A3B8', fontSize: 11, padding: 9 }}>
                    Join a community first to post directly to it.
                  </Text>
                )}
              </View>
            )}

            <TextInput
              value={draft}
              onChangeText={setDraft}
              placeholder="What's happening at FUTIA?"
              placeholderTextColor="#64748B"
              multiline
              autoFocus
              maxLength={1000}
              textAlignVertical="top"
              style={{
                color: '#F8FAFC',
                fontSize: 19,
                lineHeight: 28,
                minHeight: 190,
                padding: 0,
                marginTop: 3,
              }}
            />

            {photoUri && (
              <View style={{ marginTop: 12, alignSelf: 'flex-start' }}>
                <Image
                  source={{ uri: photoUri }}
                  style={{ width: 150, height: 150, borderRadius: 12 }}
                />
                <Pressable
                  onPress={() => setPhotoUri(null)}
                  style={{
                    position: 'absolute', right: 7, top: 7,
                    backgroundColor: '#0B1120', borderRadius: 14, padding: 5,
                  }}
                >
                  <X size={15} color="#FFFFFF" />
                </Pressable>
              </View>
            )}

            {recorderState.isRecording && (
              <View style={{
                marginTop: 15, padding: 14, borderRadius: 12,
                backgroundColor: '#172235',
                flexDirection: 'row', alignItems: 'center',
              }}>
                <View style={{ flexDirection: 'row', alignItems: 'center', gap: 3, flex: 1 }}>
                  {[10, 19, 14, 24, 12, 20, 15, 25, 11, 18].map((height, index) => (
                    <View key={index} style={{
                      width: 3, height, borderRadius: 3, backgroundColor: '#F05A28',
                    }} />
                  ))}
                  <Text style={{ color: '#F8FAFC', fontSize: 12, marginLeft: 9 }}>
                    {timer}
                  </Text>
                </View>
                <Pressable onPress={stopVoice} style={{
                  backgroundColor: '#F05A28', borderRadius: 18,
                  paddingHorizontal: 13, paddingVertical: 8,
                }}>
                  <Text style={{ color: '#FFFFFF', fontSize: 12, fontWeight: '700' }}>Stop</Text>
                </Pressable>
              </View>
            )}

            {voiceUri && !recorderState.isRecording && (
              <View style={{
                marginTop: 12, backgroundColor: '#172235',
                borderRadius: 11, padding: 12,
                flexDirection: 'row', alignItems: 'center',
              }}>
                <Mic size={18} color="#F05A28" />
                <Text style={{ color: '#F8FAFC', marginLeft: 9, flex: 1, fontSize: 12 }}>
                  Voice note attached
                </Text>
                <Pressable onPress={() => setVoiceUri(null)}>
                  <X size={18} color="#94A3B8" />
                </Pressable>
              </View>
            )}

            {pollOpen && (
              <View style={{
                marginTop: 16, padding: 13, borderRadius: 12,
                backgroundColor: '#172235',
                borderWidth: 1, borderColor: '#334155',
              }}>
                <View style={{ flexDirection: 'row', justifyContent: 'space-between', marginBottom: 10 }}>
                  <Text style={{ color: '#F8FAFC', fontWeight: '700', fontSize: 13 }}>Create a poll</Text>
                  <Pressable onPress={() => setPollOpen(false)}>
                    <X size={18} color="#94A3B8" />
                  </Pressable>
                </View>
                {[pollQuestion, pollOptionOne, pollOptionTwo].map((value, index) => (
                  <TextInput
                    key={index}
                    value={value}
                    onChangeText={[setPollQuestion, setPollOptionOne, setPollOptionTwo][index]}
                    placeholder={['Ask a question...', 'Option 1', 'Option 2'][index]}
                    placeholderTextColor="#64748B"
                    style={{
                      color: '#F8FAFC', backgroundColor: '#0B1120',
                      borderRadius: 8, paddingHorizontal: 11,
                      paddingVertical: 10, marginTop: 7, fontSize: 13,
                    }}
                  />
                ))}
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
                    backgroundColor: postCategory === category ? '#48291F' : '#172235',
                    borderWidth: 1,
                    borderColor: postCategory === category ? '#A94A2C' : '#263449',
                  }}
                >
                  <Text style={{
                    color: postCategory === category ? '#FF9A75' : '#CBD5E1',
                    fontSize: 12, fontWeight: '600',
                  }}>
                    {category}
                  </Text>
                </Pressable>
              ))}
            </View>

            <View style={{
              height: 1, backgroundColor: '#263449',
              marginTop: 22, marginBottom: 13,
            }} />

            <View style={{ flexDirection: 'row', alignItems: 'center', gap: 25 }}>
              <Pressable onPress={choosePhoto} style={{ flexDirection: 'row', alignItems: 'center', gap: 7 }}>
                <ImagePlus size={19} color="#F05A28" />
                <Text style={{ color: '#CBD5E1', fontSize: 12 }}>Photo</Text>
              </Pressable>
              <Pressable
                onPress={recorderState.isRecording ? stopVoice : startVoice}
                style={{ flexDirection: 'row', alignItems: 'center', gap: 7 }}
              >
                <Mic size={19} color="#F05A28" />
                <Text style={{ color: '#CBD5E1', fontSize: 12 }}>Voice</Text>
              </Pressable>
              <Pressable
                onPress={() => setPollOpen(value => !value)}
                style={{ flexDirection: 'row', alignItems: 'center', gap: 7 }}
              >
                <Users size={19} color="#F05A28" />
                <Text style={{ color: '#CBD5E1', fontSize: 12 }}>Poll</Text>
              </Pressable>
              <View style={{ flex: 1 }} />
              <Text style={{ color: draft.length >= 1000 ? '#F05A28' : '#64748B', fontSize: 11 }}>
                {draft.length}/1000
              </Text>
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
          backgroundColor: '#1E293B',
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
            onPress={() => Alert.alert(
              'Notifications',
              'Notifications are not connected yet. This area will show campus updates when the service is available.'
            )}
            style={{ width: 44, height: 44, alignItems: 'center', justifyContent: 'center' }}
          >
            <Bell size={21} color={c.text} />
            <View style={{
              position: 'absolute',
              right: 5,
              top: 4,
              width: 7,
              height: 7,
              borderRadius: 4,
              backgroundColor: '#F05A28',
            }} />
          </Pressable>

          <Pressable
            accessibilityLabel="Open profile"
            onPress={() => setActiveTab('Profile')}
            style={{
              width: 34,
              height: 34,
              borderRadius: 17,
              backgroundColor: '#263348',
              alignItems: 'center',
              justifyContent: 'center',
            }}
          >
            <UserRound size={18} color="#F4B49C" />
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
            placeholder="Search campus conversations"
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
        {selectedPostId !== null
          ? discussion
          : activeTab === 'Home' ? home : otherTab()}
      </ScrollView>

      {selectedPostId === null && activeTab !== 'Create' && <View style={[s.bottomNav, { backgroundColor: c.nav, borderColor: c.border, paddingTop: 10, paddingBottom: Math.max(insets.bottom, 10) }]}>
        {['Home', 'Communities', 'Create', 'Chats', 'Profile'].map(tab => {
          const active = activeTab === tab;
          const iconColor = active ? '#F05A28' : c.muted;
          return (
            <Pressable
              key={tab}
              onPress={() => setActiveTab(tab)}
              style={{ alignItems: 'center', justifyContent: 'center', minWidth: 55, minHeight: 53, gap: 4 }}
            >
              {tab === 'Create' ? (
                <View style={{
                  width: 43, height: 43, borderRadius: 15,
                  backgroundColor: '#F05A28',
                  alignItems: 'center', justifyContent: 'center',
                  marginTop: -15,
                }}>
                  <Plus size={25} color="#FFFFFF" />
                </View>
              ) : tab === 'Home' ? (
                <House size={21} color={iconColor} />
              ) : tab === 'Communities' ? (
                <Users size={21} color={iconColor} />
              ) : tab === 'Chats' ? (
                <MessageCircle size={21} color={iconColor} />
              ) : (
                <UserRound size={21} color={iconColor} />
              )}
              <Text style={{
                color: active ? '#F05A28' : c.muted,
                fontSize: 10,
                fontWeight: active ? '800' : '600',
              }}>{tab}</Text>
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
              <Pressable style={s.shareCloseButton} onPress={() => setSharePost(null)}>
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
                        loop<Text style={{ color: '#E05A2B' }}>.</Text>
                      </Text>
                      <Text style={s.shareCardCampus}>FUTIA</Text>
                    </View>

                    <Text style={s.shareCardContent}>
                      {sharePost.content}
                    </Text>

                    <View style={s.shareCardDivider} />

                    <Text style={s.shareCardAuthor}>{sharePost.author}</Text>
                    <Text style={s.shareCardDepartment}>
                      {sharePost.department}
                    </Text>

                    <View style={s.shareCardFooter}>
                      <Text style={s.shareCardTagline}>STAY IN THE LOOP.</Text>
                      <Text style={s.shareCardBrand}>LOOP · FUTIA</Text>
                    </View>
                  </View>
                </ViewShot>

                <View style={s.shareButtons}>
                  <Pressable
                    onPress={shareAsImage}
                    style={[s.shareOption, { backgroundColor: '#E05A2B' }]}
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
    backgroundColor: '#F7F5F0', borderRadius: 15,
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
  shareCardCampus: {
    color: '#1B2A4A', fontSize: 10, fontWeight: '900',
    letterSpacing: 1.5, backgroundColor: '#ECE9E2',
    paddingHorizontal: 11, paddingVertical: 7, borderRadius: 20,
  },
  shareCardContent: {
    color: '#1B2A4A', fontSize: 21, lineHeight: 30,
    fontWeight: '700', marginTop: 27, marginBottom: 25,
  },
  shareCardDivider: {
    height: 2, width: 38, backgroundColor: '#E05A2B',
    marginBottom: 14,
  },
  shareCardAuthor: {
    color: '#1B2A4A', fontSize: 13, fontWeight: '900',
  },
  shareCardDepartment: {
    color: '#64748B', fontSize: 11, marginTop: 4,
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
    color: '#64748B', fontSize: 9, fontWeight: '800',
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
  campusBadge: { flexDirection: 'row', alignItems: 'center', gap: 7, paddingHorizontal: 12, paddingVertical: 9, borderRadius: 25 },
  onlineDot: { width: 7, height: 7, borderRadius: 5 },
  campusText: { fontSize: 11, fontWeight: '800', letterSpacing: 1 },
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
