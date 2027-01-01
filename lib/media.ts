import * as ImagePicker from 'expo-image-picker';
import { supabase } from './supabase';
import * as FileSystem from 'expo-file-system/legacy';
export type UploadedMedia = { path: string; url: string; mimeType: string; size?: number };
function extensionFor(mimeType: string) {
  if (mimeType.includes('png')) return 'png';
  if (mimeType.includes('webp')) return 'webp';
  if (mimeType.includes('heic')) return 'heic';
  if (mimeType.includes('avif')) return 'avif';
  if (mimeType.includes('gif')) return 'gif';
  if (mimeType.startsWith('audio/')) return 'm4a';
  return 'jpg';
}
async function uploadUri(uri: string, bucket: 'loop-post-media' | 'loop-voice' | 'loop-post-audio' | 'loop-stories', mimeType: string, subfolder?: string): Promise<UploadedMedia> {
  const user = (await supabase.auth.getUser()).data.user;
  if (!user) throw new Error('Sign in before uploading media.');
  // React Native fetch() does not reliably read Android content:// and some
  // picker cache URIs. Read the picker-copied local file through Expo FS instead.
  let base64: string;
  let readableUri = uri;
  try {
    if (uri.startsWith('content://')) {
      if (!FileSystem.cacheDirectory) throw new Error('App cache directory is unavailable.');
      readableUri = FileSystem.cacheDirectory + 'loop-upload-' + Date.now() + '.' + extensionFor(mimeType);
      await FileSystem.copyAsync({ from: uri, to: readableUri });
    }
    base64 = await FileSystem.readAsStringAsync(readableUri, { encoding: FileSystem.EncodingType.Base64 });
  } catch (error) {
    console.warn('Local media read failed:', error);
    throw new Error('LOOP could not access this photo. Please select it again or choose a copy saved on your device.');
  }
  const alphabet = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+/';
  const clean = base64.replace(/[^A-Za-z0-9+/]/g, '');
  const bytes = new Uint8Array(Math.floor(clean.length * 3 / 4));
  let byteIndex = 0;
  for (let i = 0; i < clean.length; i += 4) {
    const a = alphabet.indexOf(clean[i]);
    const b = alphabet.indexOf(clean[i + 1]);
    const c = alphabet.indexOf(clean[i + 2]);
    const d = alphabet.indexOf(clean[i + 3]);
    if (a < 0 || b < 0) continue;
    bytes[byteIndex++] = (a << 2) | (b >> 4);
    if (c >= 0) bytes[byteIndex++] = ((b & 15) << 4) | (c >> 2);
    if (d >= 0) bytes[byteIndex++] = ((c & 3) << 6) | d;
  }
  const fileBytes = bytes.subarray(0, byteIndex);
  if (!fileBytes.length) throw new Error('The selected media file is empty or unreadable.');
  const blob = new Blob([fileBytes], { type: mimeType });
  const path = user.id + (subfolder ? '/' + subfolder : '') + '/' + Date.now() + '-' + Math.random().toString(36).slice(2, 10) + '.' + extensionFor(mimeType);
  const { data: signed, error: signedError } = await supabase.storage.from(bucket).createSignedUploadUrl(path);
  if (signedError) throw signedError;
  const { error: uploadError } = await supabase.storage.from(bucket).uploadToSignedUrl(signed.path, signed.token, blob, { contentType: mimeType, upsert: false });
  if (uploadError) throw uploadError;

  if (bucket === 'loop-post-media' || bucket === 'loop-post-audio') {
    const { data } = supabase.storage.from(bucket).getPublicUrl(path);
    return { path, url: data.publicUrl, mimeType, size: blob.size };
  }
  return { path, url: '', mimeType, size: fileBytes.byteLength };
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
export async function uploadVoiceNote(uri: string, conversationId: string, mimeType = 'audio/m4a') {
  return uploadUri(uri, 'loop-voice', mimeType, conversationId);
}
export async function createVoicePlaybackUrl(path: string) {
  const { data, error } = await supabase.storage.from('loop-voice').createSignedUrl(path, 60 * 60);
  if (error) throw error;
  return data.signedUrl;
}

export async function uploadPostImage(uri: string, aspectRatio?: number, mimeType = 'image/jpeg') {
  const uploaded = await uploadUri(uri, 'loop-post-media', mimeType);
  return { ...uploaded, ...(aspectRatio && Number.isFinite(aspectRatio) ? { aspectRatio } : {}) };
}
export async function uploadPostAudio(uri: string, mimeType = 'audio/m4a') {
  return uploadUri(uri, 'loop-post-audio', mimeType);
}
export async function uploadProfileAvatar(uri: string) {
  return uploadUri(uri, 'loop-post-media', 'image/jpeg');
}

export async function uploadStoryImage(uri: string) {
  return uploadUri(uri, 'loop-stories', 'image/jpeg');
}
