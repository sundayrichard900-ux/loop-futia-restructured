import { supabase } from './supabase';
export const LOOP_INTERESTS = [
  'Technology','Design','Gaming','Sports','Music','Film & TV','Entrepreneurship',
  'Science','Books & Learning','Health & Fitness','Travel','Art & Culture',
  'Photography','Writing','Food','Personal Finance','Community Building','Career Growth',
] as const;
export async function loadUserInterests(userId: string): Promise<string[]> {
  const { data, error } = await supabase.from('user_interests').select('interest').eq('user_id', userId);
  if (error) throw error;
  return (data ?? []).map(row => row.interest);
}
export async function saveUserInterests(userId: string, interests: string[]) {
  const unique = [...new Set(interests)].filter(value => (LOOP_INTERESTS as readonly string[]).includes(value));
  if (unique.length < 3) throw new Error('Choose at least three interests.');
  const { error: deleteError } = await supabase.from('user_interests').delete().eq('user_id', userId);
  if (deleteError) throw deleteError;
  const { error } = await supabase.from('user_interests').insert(unique.map(interest => ({ user_id: userId, interest })));
  if (error) throw error;
}
