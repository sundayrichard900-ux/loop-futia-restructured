import React, { createContext, useCallback, useContext, useEffect, useMemo, useState, type ReactNode } from 'react';
import { useColorScheme } from 'react-native';
import { Colors } from '@/constants/theme';
import { supabase } from '../../lib/supabase';

export type AppearanceMode = 'light' | 'dark' | 'system';
type ResolvedMode = 'light' | 'dark';
type Palette = typeof Colors.light | typeof Colors.dark;

type AppearanceContextValue = {
  appearanceMode: AppearanceMode;
  mode: ResolvedMode;
  colors: Palette;
  setAppearanceMode: (value: AppearanceMode) => Promise<void>;
};

const AppearanceContext = createContext<AppearanceContextValue | null>(null);

export function AppearanceProvider({ userId, children }: { userId: string | null; children: ReactNode }) {
  const systemColorScheme = useColorScheme();
  const [appearanceMode, setAppearanceModeState] = useState<AppearanceMode>('system');

  useEffect(() => {
    let active = true;
    const loadPreference = async () => {
      if (!userId) {
        setAppearanceModeState('system');
        return;
      }
      const { data, error } = await supabase
        .from('user_appearance_preferences')
        .select('appearance_mode')
        .eq('user_id', userId)
        .maybeSingle();
      if (!active) return;
      if (error) {
        console.warn('Appearance preference could not be loaded:', error.message);
        return;
      }
      const value = data?.appearance_mode;
      setAppearanceModeState(value === 'light' || value === 'dark' || value === 'system' ? value : 'system');
    };
    void loadPreference();
    return () => { active = false; };
  }, [userId]);

  const setAppearanceMode = useCallback(async (value: AppearanceMode) => {
    setAppearanceModeState(value);
    if (!userId) return;
    const { error } = await supabase.from('user_appearance_preferences').upsert({
      user_id: userId,
      appearance_mode: value,
      updated_at: new Date().toISOString(),
    }, { onConflict: 'user_id' });
    if (error) throw error;
  }, [userId]);

  const mode: ResolvedMode = appearanceMode === 'system'
    ? (systemColorScheme === 'dark' ? 'dark' : 'light')
    : appearanceMode;
  const colors = Colors[mode];
  const value = useMemo(() => ({ appearanceMode, mode, colors, setAppearanceMode }), [appearanceMode, mode, colors, setAppearanceMode]);

  return <AppearanceContext.Provider value={value}>{children}</AppearanceContext.Provider>;
}

export function useAppearance() {
  const context = useContext(AppearanceContext);
  if (!context) throw new Error('useAppearance must be used within AppearanceProvider');
  return context;
}
