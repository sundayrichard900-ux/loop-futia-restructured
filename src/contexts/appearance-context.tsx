import React, { createContext, useCallback, useContext, useEffect, useMemo, useState, type ReactNode } from 'react';
import { useColorScheme } from 'react-native';
import { AccentThemes, Colors, type AccentTheme } from '@/constants/theme';
import { supabase } from '../../lib/supabase';

export type AppearanceMode = 'light' | 'dark' | 'system';
type ResolvedMode = 'light' | 'dark';
type Palette = typeof Colors.light & { primary: string; primaryAction: string; primaryPressed: string; primaryTint: string; sky: string; skyTint: string };

type AppearanceContextValue = {
  appearanceMode: AppearanceMode;
  mode: ResolvedMode;
  accentTheme: AccentTheme;
  colors: Palette;
  setAppearanceMode: (value: AppearanceMode) => Promise<void>;
  setAccentTheme: (value: AccentTheme) => Promise<void>;
};

const AppearanceContext = createContext<AppearanceContextValue | null>(null);

export function AppearanceProvider({ userId, children }: { userId: string | null; children: ReactNode }) {
  const systemColorScheme = useColorScheme();
  const [appearanceMode, setAppearanceModeState] = useState<AppearanceMode>('system');
  const [accentTheme, setAccentThemeState] = useState<AccentTheme>('blue');

  useEffect(() => {
    let active = true;
    const loadPreference = async () => {
      if (!userId) {
        setAppearanceModeState('system');
        setAccentThemeState('blue');
        return;
      }
      const { data, error } = await supabase
        .from('user_appearance_preferences')
        .select('appearance_mode, accent_theme')
        .eq('user_id', userId)
        .maybeSingle();
      if (!active) return;
      if (error) {
        console.warn('Appearance preference could not be loaded:', error.message);
        return;
      }
      const mode = data?.appearance_mode;
      const accent = data?.accent_theme;
      setAppearanceModeState(mode === 'light' || mode === 'dark' || mode === 'system' ? mode : 'system');
      setAccentThemeState(accent && accent in AccentThemes ? accent as AccentTheme : 'blue');
    };
    void loadPreference();
    return () => { active = false; };
  }, [userId]);

  const persistPreference = useCallback(async (patch: { appearance_mode?: AppearanceMode; accent_theme?: AccentTheme }) => {
    if (!userId) return;
    const { error } = await supabase.from('user_appearance_preferences').upsert({
      user_id: userId,
      ...patch,
      updated_at: new Date().toISOString(),
    }, { onConflict: 'user_id' });
    if (error) throw error;
  }, [userId]);

  const setAppearanceMode = useCallback(async (value: AppearanceMode) => {
    setAppearanceModeState(value);
    try { await persistPreference({ appearance_mode: value }); }
    catch (error) { throw error; }
  }, [persistPreference]);

  const setAccentTheme = useCallback(async (value: AccentTheme) => {
    if (!(value in AccentThemes)) throw new Error('Choose an available LOOP colour theme.');
    setAccentThemeState(value);
    try { await persistPreference({ accent_theme: value }); }
    catch (error) { throw error; }
  }, [persistPreference]);

  const mode: ResolvedMode = appearanceMode === 'system'
    ? (systemColorScheme === 'dark' ? 'dark' : 'light')
    : appearanceMode;
  const base = Colors[mode];
  const accent = AccentThemes[accentTheme][mode];
  const colors: Palette = {
    ...base,
    primary: accent.primary,
    primaryAction: accent.action,
    primaryPressed: accent.pressed,
    primaryTint: accent.tint,
    sky: accent.sky,
    skyTint: accent.skyTint,
  };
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
