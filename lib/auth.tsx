import React, { createContext, useContext, useEffect, useState } from 'react';
import type {
  Session,
  User,
  SignInWithPasswordCredentials,
  SignUpWithPasswordCredentials,
} from '@supabase/supabase-js';
import { supabase } from './supabase';

type AuthContextType = {
  session: Session | null;
  loading: boolean;
  signIn: (credentials: SignInWithPasswordCredentials) => Promise<void>;
  signUp: (credentials: SignUpWithPasswordCredentials) => Promise<{ needsEmailConfirmation: boolean }>;
  signOut: () => Promise<void>;
  requestPasswordReset: (email: string, redirectTo: string) => Promise<void>;
  updatePassword: (password: string) => Promise<void>;
};

const AuthContext = createContext<AuthContextType | null>(null);

export async function ensureProfileFromUser(user: User): Promise<boolean> {
  const { data: existing, error: lookupError } = await supabase
    .from('profiles')
    .select('id')
    .eq('id', user.id)
    .maybeSingle();

  if (lookupError) throw lookupError;
  if (existing) return true;

  const displayName = String(
    user.user_metadata?.display_name ??
    user.email?.split('@')[0] ??
    'LOOP Member'
  ).trim().slice(0, 60) || 'LOOP Member';

  const uuidPart = user.id.replace(/-/g, '').slice(0, 12);
  const metadataUsername = String(user.user_metadata?.username ?? '')
    .trim()
    .toLowerCase();

  const username = /^[a-z0-9_]{3,24}$/.test(metadataUsername)
    ? metadataUsername
    : `loop_${uuidPart}`;

  const { error: insertError } = await supabase.from('profiles').insert({
    id: user.id,
    display_name: displayName,
    username,
  });

  if (!insertError) return true;

  if (insertError.code === '23505') {
    const { data: racedProfile, error: retryLookupError } = await supabase
      .from('profiles')
      .select('id')
      .eq('id', user.id)
      .maybeSingle();

    if (retryLookupError) throw retryLookupError;
    if (racedProfile) return true;

    const { error: fallbackError } = await supabase.from('profiles').insert({
      id: user.id,
      display_name: displayName,
      username: `loop_${uuidPart}`,
    });

    if (!fallbackError) return true;
    throw fallbackError;
  }

  throw insertError;
}

export function AuthProvider({ children }: { children: React.ReactNode }) {
  const [session, setSession] = useState<Session | null>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    let active = true;
    let authEventReceived = false;

    const { data: { subscription } } = supabase.auth.onAuthStateChange(
      (_event, nextSession) => {
        authEventReceived = true;
        if (active) {
          setSession(nextSession);
          setLoading(false);
        }
      }
    );

    supabase.auth.getSession()
      .then(({ data, error }) => {
        if (!active) return;
        if (error) console.warn('Session check failed:', error.message);
        if (!authEventReceived) setSession(data.session);
        setLoading(false);
      })
      .catch((error: unknown) => {
        if (!active) return;
        console.warn('Session initialization failed:', error);
        setLoading(false);
      });

    return () => {
      active = false;
      subscription.unsubscribe();
    };
  }, []);

  const signIn = async (credentials: SignInWithPasswordCredentials) => {
    const { data, error } = await supabase.auth.signInWithPassword(credentials);
    if (error) throw error;
    if (data.user) await ensureProfileFromUser(data.user);
  };

  const signUp = async (credentials: SignUpWithPasswordCredentials) => {
    const { data, error } = await supabase.auth.signUp(credentials);
    if (error) throw error;

    // Email-confirmation signups have no session; the confirmation callback
    // creates the profile after exchanging the link for an authenticated session.
    if (data.session && data.user) {
      await ensureProfileFromUser(data.user);
    }

    return { needsEmailConfirmation: !data.session };
  };

  const signOut = async () => {
    const { error } = await supabase.auth.signOut();
    if (error) throw error;
  };

  const requestPasswordReset = async (email: string, redirectTo: string) => {
    const { error } = await supabase.auth.resetPasswordForEmail(email, { redirectTo });
    if (error) throw error;
  };

  const updatePassword = async (password: string) => {
    const { error } = await supabase.auth.updateUser({ password });
    if (error) throw error;
  };

  return (
    <AuthContext.Provider
      value={{
        session,
        loading,
        signIn,
        signUp,
        signOut,
        requestPasswordReset,
        updatePassword,
      }}
    >
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth() {
  const context = useContext(AuthContext);
  if (!context) throw new Error('useAuth must be used inside AuthProvider.');
  return context;
}
