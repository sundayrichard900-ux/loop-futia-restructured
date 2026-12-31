import * as ImagePicker from 'expo-image-picker';
import { supabase } from './supabase';
export type UploadedMedia = { path: string; url: string; mimeType: string; size?: number };
function extensionFor(mimeType: string) {
  if (mimeType.includes('png')) return 'png';
  if (mimeType.includes('webp')) return 'webp';
  if (mimeType.startsWith('audio/')) return 'm4a';
  return 'jpg';
}
async function uploadUri(uri: string, bucket: 'loop-post-media' | 'loop-voice' | 'loop-post-audio', mimeType: string): Promise<UploadedMedia> {
  const user = (await supabase.auth.getUser()).data.user;
  if (!user) throw new Error('Sign in before uploading media.');
  const response = await fetch(uri);
  if (!response.ok) throw new Error('Could not read the selected media.');
  const blob = await response.blob();
  const path = user.id + '/' + Date.now() + '-' + Math.random().toString(36).slice(2, 10) + '.' + extensionFor(mimeType);
  const { data: signed, error: signedError } = await supabase.storage.from(bucket).createSignedUploadUrl(path);
  if (signedError) throw signedError;
  const { error: uploadError } = await supabase.storage.from(bucket).uploadToSignedUrl(signed.path, signed.token, blob, { contentType: mimeType, upsert: false });
  if (uploadError) throw uploadError;
  if (bucket === 'loop-post-media') {
    const { data } = supabase.storage.from(bucket).getPublicUrl(path);
    return { path, url: data.publicUrl, mimeType, size: blob.size };
  }
  return { path, url: '', mimeType, size: blob.size };
}
export async function pickAndUploadImages(maxSelection = 4): Promise<UploadedMedia[]> {
  const permission = await ImagePicker.requestMediaLibraryPermissionsAsync();
  if (!permission.granted) throw new Error('Photo library permission is required to select images.');
  const result = await ImagePicker.launchImageLibraryAsync({
    mediaTypes: ['images'], allowsMultipleSelection: true, selectionLimit: maxSelection,
    quality: 0.78, orderedSelection: true,
  });
  if (result.canceled) return [];
  const uploads: UploadedMedia[] = [];
  for (const asset of result.assets.slice(0, maxSelection)) {
    uploads.push(await uploadUri(asset.uri, 'loop-post-media', asset.mimeType ?? 'image/jpeg'));
  }
  return uploads;
}
export async function uploadVoiceNote(uri: string, mimeType = 'audio/m4a') {
  return uploadUri(uri, 'loop-voice', mimeType);
}

export async function uploadPostImage(uri: string) {
  return uploadUri(uri, 'loop-post-media', 'image/jpeg');
}
export async function uploadPostAudio(uri: string, mimeType = 'audio/m4a') {
  return uploadUri(uri, 'loop-post-audio', mimeType);
}
export async function uploadProfileAvatar(uri: string) {
  return uploadUri(uri, 'loop-post-media', 'image/jpeg');
}
