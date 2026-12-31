import React, { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { useColorScheme } from 'react-native';
import { AccentThemes, Colors, type AccentTheme } from '@/constants/theme';
import { supabase } from '../../lib/supabase';

export type AppearanceMode = 'light' | 'dark' | 'system';
type ResolvedMode = 'light' | 'dark';
type Palette = Record<keyof typeof Colors.light, string>;

type AppearanceContextValue = {
  appearanceMode: AppearanceMode;
  mode: ResolvedMode;
  accentTheme: AccentTheme;
  colors: Palette;
  setAppearanceMode: (value: AppearanceMode) => Promise<void>;
  setAccentTheme: (value: AccentTheme) => Promise<void>;
};

type StoredPreferences = {
  userId: string | null;
  appearanceMode: AppearanceMode;
  accentTheme: AccentTheme;
};

const AppearanceContext = createContext<AppearanceContextValue | null>(null);

export function AppearanceProvider({ userId, children }: { userId: string | null; children: ReactNode }) {
  const systemColorScheme = useColorScheme();
  const [storedPreferences, setStoredPreferences] = useState<StoredPreferences>({
    userId: null,
    appearanceMode: 'system',
    accentTheme: 'blue',
  });
  const appearanceMode = storedPreferences.userId === userId ? storedPreferences.appearanceMode : 'system';
  const accentTheme = storedPreferences.userId === userId ? storedPreferences.accentTheme : 'blue';
  const preferenceLoadVersion = useRef(0);
  const appearanceWriteVersion = useRef(0);
  const accentWriteVersion = useRef(0);
  const confirmedAppearanceMode = useRef<AppearanceMode>('system');
  const confirmedAccentTheme = useRef<AccentTheme>('blue');
  const persistenceQueue = useRef<Promise<void>>(Promise.resolve());

  useEffect(() => {
    let active = true;
    const loadVersion = preferenceLoadVersion.current;

    confirmedAppearanceMode.current = 'system';
    confirmedAccentTheme.current = 'blue';

    const loadPreference = async () => {
      if (!userId) return;
      const { data, error } = await supabase
        .from('user_appearance_preferences')
        .select('appearance_mode, accent_theme')
        .eq('user_id', userId)
        .maybeSingle();
      if (!active || loadVersion !== preferenceLoadVersion.current) return;
      if (error) {
        console.warn('Appearance preference could not be loaded:', error.message);
        return;
      }
      const mode = data?.appearance_mode;
      const accent = data?.accent_theme;
      const nextMode = mode === 'light' || mode === 'dark' || mode === 'system' ? mode : 'system';
      const nextAccent = accent && accent in AccentThemes ? accent as AccentTheme : 'blue';
      confirmedAppearanceMode.current = nextMode;
      confirmedAccentTheme.current = nextAccent;
      setStoredPreferences({ userId, appearanceMode: nextMode, accentTheme: nextAccent });
    };
    void loadPreference();
    return () => { active = false; };
  }, [userId]);

  const persistPreference = useCallback((patch: { appearance_mode?: AppearanceMode; accent_theme?: AccentTheme }) => {
    if (!userId) return Promise.resolve();
    const operation = persistenceQueue.current.then(async () => {
      const { error } = await supabase.from('user_appearance_preferences').upsert({
        user_id: userId,
        ...patch,
        updated_at: new Date().toISOString(),
      }, { onConflict: 'user_id' });
      if (error) throw error;
    });
    // Keep the queue usable after a failed write while still returning the
    // original rejection to the setting handler.
    persistenceQueue.current = operation.catch(() => undefined);
    return operation;
  }, [userId]);

  const setAppearanceMode = useCallback(async (value: AppearanceMode) => {
    preferenceLoadVersion.current += 1;
    const requestVersion = ++appearanceWriteVersion.current;
    if (!userId) {
      confirmedAppearanceMode.current = value;
      setStoredPreferences(current => ({
        userId: null,
        appearanceMode: value,
        accentTheme: current.userId === null ? current.accentTheme : 'blue',
      }));
      return;
    }
    setStoredPreferences(current => ({
      userId,
      appearanceMode: value,
      accentTheme: current.userId === userId ? current.accentTheme : 'blue',
    }));
    try {
      await persistPreference({ appearance_mode: value });
      confirmedAppearanceMode.current = value;
    } catch (error) {
      if (requestVersion === appearanceWriteVersion.current) {
        setStoredPreferences(current => current.userId === userId
          ? { ...current, appearanceMode: confirmedAppearanceMode.current }
          : current);
      }
      throw error;
    }
  }, [persistPreference, userId]);

  const setAccentTheme = useCallback(async (value: AccentTheme) => {
    if (!(value in AccentThemes)) throw new Error('Choose an available LOOP colour theme.');
    preferenceLoadVersion.current += 1;
    const requestVersion = ++accentWriteVersion.current;
    if (!userId) {
      confirmedAccentTheme.current = value;
      setStoredPreferences(current => ({
        userId: null,
        appearanceMode: current.userId === null ? current.appearanceMode : 'system',
        accentTheme: value,
      }));
      return;
    }
    setStoredPreferences(current => ({
      userId,
      appearanceMode: current.userId === userId ? current.appearanceMode : 'system',
      accentTheme: value,
    }));
    try {
      await persistPreference({ accent_theme: value });
      confirmedAccentTheme.current = value;
    } catch (error) {
      if (requestVersion === accentWriteVersion.current) {
        setStoredPreferences(current => current.userId === userId
          ? { ...current, accentTheme: confirmedAccentTheme.current }
          : current);
      }
      throw error;
    }
  }, [persistPreference, userId]);

  const mode: ResolvedMode = appearanceMode === 'system'
    ? (systemColorScheme === 'dark' ? 'dark' : 'light')
    : appearanceMode;
  const colors: Palette = useMemo(() => {
    const base = Colors[mode];
    const accent = AccentThemes[accentTheme][mode];
    return {
      ...base,
      primary: accent.primary,
      primaryAction: accent.action,
      primaryPressed: accent.pressed,
      primaryTint: accent.tint,
      sky: accent.sky,
      skyTint: accent.skyTint,
    };
  }, [mode, accentTheme]);
  const value = useMemo(() => ({
    appearanceMode, mode, accentTheme, colors, setAppearanceMode, setAccentTheme,
  }), [appearanceMode, mode, accentTheme, colors, setAppearanceMode, setAccentTheme]);

  return <AppearanceContext.Provider value={value}>{children}</AppearanceContext.Provider>;
}

export function useAppearance() {
  const context = useContext(AppearanceContext);
  if (!context) throw new Error('useAppearance must be used within AppearanceProvider');
  return context;
}
