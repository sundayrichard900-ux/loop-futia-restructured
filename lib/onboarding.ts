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
export async function isOnboardingCompleted(userId: string) {
  const { data, error } = await supabase.from('profiles').select('onboarding_completed').eq('id', userId).single();
  if (error) throw error;
  return !!data.onboarding_completed;
}
export async function saveUserInterests(userId: string, interests: string[]) {
  const unique = [...new Set(interests)].filter(value => (LOOP_INTERESTS as readonly string[]).includes(value));
  if (unique.length < 3) throw new Error('Choose at least three interests.');
  const { error } = await supabase.rpc('complete_onboarding', { p_interests: unique });
  if (error) throw error;
}
export async function skipInterestOnboarding() {
  const { error } = await supabase.rpc('complete_onboarding', { p_interests: [] });
  if (error) throw error;
}
