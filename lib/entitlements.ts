import { supabase } from './supabase';

export type LoopPlan = 'free' | 'premium';
export type EntitlementStatus = 'active' | 'inactive' | 'grace_period' | 'expired' | 'revoked';

export type EntitlementSnapshot = {
  plan: LoopPlan;
  status: EntitlementStatus;
  entitlements: string[];
  expiresAt: string | null;
};

export async function loadMyEntitlements(): Promise<EntitlementSnapshot> {
  const { data: userResult, error: userError } = await supabase.auth.getUser();
  if (userError) throw userError;
  if (!userResult.user) throw new Error('Sign in to load account entitlements.');

  const { data, error } = await supabase.rpc('get_my_entitlements');
  if (error) throw error;
  const row = Array.isArray(data) ? data[0] : data;
  if (!row) {
    return { plan: 'free', status: 'inactive', entitlements: [], expiresAt: null };
  }

  return {
    plan: row.plan === 'premium' ? 'premium' : 'free',
    status: row.status as EntitlementStatus,
    entitlements: Array.isArray(row.entitlements) ? row.entitlements : [],
    expiresAt: row.expires_at ?? null,
  };
}

export function hasEntitlement(snapshot: EntitlementSnapshot, key: string): boolean {
  if (snapshot.status !== 'active' || snapshot.plan !== 'premium') return false;
  if (snapshot.expiresAt && new Date(snapshot.expiresAt).getTime() <= Date.now()) return false;
  return snapshot.entitlements.includes(key);
}
