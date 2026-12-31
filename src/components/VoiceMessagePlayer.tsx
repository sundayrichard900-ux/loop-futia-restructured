import React, { useEffect, useState } from 'react';
import { ActivityIndicator, Pressable, View } from 'react-native';
import { ThemedText as Text } from './ThemedText';
import { Pause, Play } from 'lucide-react-native';
import { useAudioPlayer, useAudioPlayerStatus } from 'expo-audio';
import { createVoicePlaybackUrl } from '../../lib/media';

type Props = { path: string; waveform?: number[]; mine?: boolean };
export function VoiceMessagePlayer({ path, waveform = [], mine = false }: Props) {
  const [url, setUrl] = useState<string | null>(null);
  const [error, setError] = useState('');
  const player = useAudioPlayer(url);
  const status = useAudioPlayerStatus(player);
  useEffect(() => {
    let active = true;
    createVoicePlaybackUrl(path).then(value => { if (active) setUrl(value); })
      .catch(reason => { if (active) setError(reason instanceof Error ? reason.message : 'Audio unavailable.'); });
    return () => { active = false; };
  }, [path]);
  const bars = waveform.length ? waveform : [5,8,13,7,16,10,6,14,18,8,5,12,15,7,11,17,9,6];
  const progress = status.duration > 0 ? Math.min(1, status.currentTime / status.duration) : 0;
  return (
    <View style={{ minWidth: 185, flexDirection: 'row', alignItems: 'center', gap: 9 }}>
      <Pressable accessibilityLabel={status.playing ? 'Pause voice note' : 'Play voice note'} disabled={!url || !!error}
        onPress={() => { if (status.playing) player.pause(); else player.play(); }}
        style={{ width: 34, height: 34, borderRadius: 17, backgroundColor: mine ? '#FFFFFF22' : '#2C72B7', alignItems: 'center', justifyContent: 'center' }}>
        {!url && !error ? <ActivityIndicator color="#FFFFFF" size="small" /> : status.playing ? <Pause size={15} color="#FFFFFF" /> : <Play size={15} color="#FFFFFF" />}
      </Pressable>
      <View style={{ flex: 1 }}>
        <View style={{ flexDirection: 'row', alignItems: 'center', height: 24, gap: 2 }}>
          {bars.slice(0, 36).map((height,index) => <View key={index} style={{ flex: 1, maxWidth: 4, height: Math.max(4,Math.min(22,height)), borderRadius: 2, backgroundColor: index / bars.length <= progress ? (mine ? '#FFFFFF' : '#2369A9') : (mine ? '#FFFFFF88' : '#7C9BB8') }} />)}
        </View>
        <Text style={{ color: mine ? '#FFFFFFBB' : '#6C7D90', fontSize: 9, marginTop: 2 }}>
          {error ? 'Audio unavailable' : status.duration > 0 ? Math.floor(status.currentTime) + 's / ' + Math.floor(status.duration) + 's' : 'Voice message'}
        </Text>
      </View>
    </View>
  );
}
