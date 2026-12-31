import React, { useEffect, useState, useCallback } from 'react';
import { ActivityIndicator, Image, Modal, Pressable, ScrollView, View, Alert } from 'react-native';
import { ThemedText as Text } from './ThemedText';
import * as ImagePicker from 'expo-image-picker';
import { Plus, X } from 'lucide-react-native';
import { Avatar } from './Avatar';
import { createStory, loadStories, markStoryViewed, type StoryGroup } from '../../lib/stories';
import { loadProfileCommunities, type ProfileCommunity } from '../../lib/communities';

type Props = {
  userId: string;
  colors: { background: string; surface: string; text: string; muted: string; border: string; primaryAction: string; primaryTint: string };
};
export function StoriesStrip({ userId, colors }: Props) {
  const [groups,setGroups] = useState<StoryGroup[]>([]);
  const [loading,setLoading] = useState(false);
  const [active,setActive] = useState<StoryGroup | null>(null);
  const [index,setIndex] = useState(0);
  const [creating,setCreating] = useState(false);
  const [communities,setCommunities] = useState<ProfileCommunity[]>([]);
  const refresh = useCallback(async () => { setLoading(true); try { setGroups(await loadStories(userId)); } catch (error) { console.warn('Stories unavailable:',error); } finally { setLoading(false); } },[userId]);
  useEffect(() => {
    let active = true;
    const timer = setTimeout(() => { void refresh(); },0);
    loadProfileCommunities(userId).then(values => { if (active) setCommunities(values); }).catch(error => console.warn('Community status destinations unavailable:',error));
    return () => { active = false; clearTimeout(timer); };
  },[refresh,userId]);
  const addStory = async () => {
    try {
      const permission = await ImagePicker.requestMediaLibraryPermissionsAsync();
      if (!permission.granted) throw new Error('Photo library permission is required.');
      const result = await ImagePicker.launchImageLibraryAsync({ mediaTypes:['images'], allowsEditing:true, aspect:[9,16], quality:0.78 });
      if (result.canceled || !result.assets[0]) return;
      const uri = result.assets[0].uri;
      const publish = async (communityId: string | null) => {
        setCreating(true);
        try { await createStory(uri,'',communityId); await refresh(); }
        catch (error) { Alert.alert('Status not published',error instanceof Error?error.message:'Please try again.'); }
        finally { setCreating(false); }
      };
      if (communities.length) {
        Alert.alert('Share status','Who should be able to view this status?',[
          { text:'People who follow you', onPress:() => void publish(null) },
          ...communities.slice(0,3).map(community => ({ text:community.name, onPress:() => void publish(community.id) })),
          { text:'Cancel', style:'cancel' as const },
        ]);
      } else {
        await publish(null);
      }
    } catch (error) { Alert.alert('Status not published',error instanceof Error?error.message:'Please try again.'); }
  };
  const open = async (group: StoryGroup) => {
    const firstUnseen = group.items.findIndex(item => !item.viewed);
    setActive(group); setIndex(firstUnseen >= 0 ? firstUnseen : 0);
    if (group.items[firstUnseen >= 0 ? firstUnseen : 0]) {
      try { await markStoryViewed(group.items[firstUnseen >= 0 ? firstUnseen : 0].id,userId); } catch {}
    }
    await refresh();
  };
  const current = active?.items[index];
  const next = async (direction: number) => {
    if (!active) return;
    const nextIndex=index+direction;
    if (nextIndex<0) { setIndex(0); return; }
    if (nextIndex>=active.items.length) { setActive(null); await refresh(); return; }
    setIndex(nextIndex);
    try { await markStoryViewed(active.items[nextIndex].id,userId); } catch {}
  };
  return <>
    <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ paddingHorizontal:16, gap:14, paddingVertical:12 }}>
      <Pressable accessibilityLabel="Add a status" onPress={() => void addStory()} disabled={creating} style={{ alignItems:'center', width:60 }}>
        <View style={{ width:56,height:56,borderRadius:28,borderWidth:2,borderColor:colors.border,alignItems:'center',justifyContent:'center',backgroundColor:colors.surface }}>
          {creating ? <ActivityIndicator color={colors.primaryAction} /> : <View><Avatar name="You" size={48} /><View style={{ position:'absolute',right:-2,bottom:-2,width:21,height:21,borderRadius:11,backgroundColor:colors.primaryAction,alignItems:'center',justifyContent:'center',borderWidth:2,borderColor:colors.background }}><Plus size={13} color="#FFFFFF" /></View></View>}
        </View>
        <Text numberOfLines={1} style={{ color:colors.muted,fontSize:10,marginTop:6 }}>Your status</Text>
      </Pressable>
      {groups.filter(group => !group.own).map(group => (
        <Pressable key={group.userId} accessibilityLabel={'View status from '+group.name} onPress={() => void open(group)} style={{ alignItems:'center',width:60 }}>
          <View style={{ width:56,height:56,borderRadius:28,borderWidth:group.hasUnseen?2.5:1.5,borderColor:group.hasUnseen?colors.primaryAction:colors.border,alignItems:'center',justifyContent:'center' }}>
            <Avatar name={group.name} imageUrl={group.avatarUrl} size={48} />
          </View>
          <Text numberOfLines={1} style={{ color:colors.text,fontSize:10,marginTop:6 }}>{group.name.split(' ')[0]}</Text>
        </Pressable>
      ))}
      {loading && groups.length===0 ? <ActivityIndicator color={colors.primaryAction} /> : null}
    </ScrollView>
    <Modal visible={!!active} animationType="fade" onRequestClose={() => setActive(null)}>
      <View style={{ flex:1,backgroundColor:'#07111E',justifyContent:'center' }}>
        {current?.mediaUrl ? <Image source={{ uri:current.mediaUrl }} resizeMode="contain" style={{ width:'100%',height:'82%' }} /> : null}
        <View style={{ position:'absolute',top:55,left:16,right:16,flexDirection:'row',gap:3 }}>
          {active?.items.map((item,i) => <View key={item.id} style={{ flex:1,height:3,borderRadius:2,backgroundColor:i<=index?'#FFFFFF':'#FFFFFF55' }} />)}
        </View>
        <View style={{ position:'absolute',top:70,left:16,right:16,flexDirection:'row',alignItems:'center',gap:10 }}>
          <Avatar name={active?.name ?? 'LOOP member'} imageUrl={active?.avatarUrl} size={36} />
          <View style={{ flex:1 }}><Text style={{ color:'#FFFFFF',fontWeight:'800',fontSize:13 }}>{active?.name}</Text><Text style={{ color:'#FFFFFFAA',fontSize:10,marginTop:2 }}>{current ? new Date(current.createdAt).toLocaleTimeString([], {hour:'2-digit',minute:'2-digit'}) : ''}</Text></View>
          <Pressable onPress={() => setActive(null)}><X size={23} color="#FFFFFF" /></Pressable>
        </View>
        {current?.caption ? <Text style={{ position:'absolute',bottom:40,left:20,right:20,color:'#FFFFFF',fontSize:14,textAlign:'center' }}>{current.caption}</Text> : null}
        <View style={{ position:'absolute',top:130,bottom:80,left:0,right:0,flexDirection:'row' }}>
          <Pressable style={{ flex:1 }} onPress={() => void next(-1)} />
          <Pressable style={{ flex:1 }} onPress={() => void next(1)} />
        </View>
      </View>
    </Modal>
  </>;
}
