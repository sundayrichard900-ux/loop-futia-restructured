import React, { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { useColorScheme } from 'react-native';
import { AccentThemes, Colors, FontFamilies, FontThemes, type AccentTheme, type FontTheme } from '@/constants/theme';
import { cacheValue, readCachedValue } from '../../lib/offline-cache';
import { supabase } from '../../lib/supabase';

export type AppearanceMode = 'light' | 'dark' | 'system';
type ResolvedMode = 'light' | 'dark';
type Palette = Record<keyof typeof Colors.light, string>;
type PreferenceValues = {
  appearanceMode: AppearanceMode;
  accentTheme: AccentTheme;
  fontTheme: FontTheme;
};
type AppearanceContextValue = PreferenceValues & {
  mode: ResolvedMode;
  fontFamily: string;
  fontWeight?: '200' | '300' | '400' | '500' | '700' | '900';
  colors: Palette;
  setAppearanceMode: (value: AppearanceMode) => Promise<void>;
  setAccentTheme: (value: AccentTheme) => Promise<void>;
  setFontTheme: (value: FontTheme) => Promise<void>;
};
type StoredPreferences = PreferenceValues & { userId: string | null; updatedAt?: string };

const defaults: PreferenceValues = { appearanceMode: 'system', accentTheme: 'blue', fontTheme: 'system' };
const AppearanceContext = createContext<AppearanceContextValue | null>(null);
const preferenceKey = (userId: string | null) => 'appearance-preferences:' + (userId ?? 'device');
const legacyFontMap: Record<string, FontTheme> = {
  thin: 'interLight', light: 'interLight', regular: 'inter', medium: 'interSemiBold',
  bold: 'interSemiBold', black: 'interBlack', condensed: 'oswald', serif: 'playfair',
  display: 'playfair', casual: 'poppins', script: 'dancingScript', mono: 'spaceMono',
};
const normalizeFontTheme = (value: unknown): FontTheme =>
  typeof value === 'string' && value in FontThemes
    ? value as FontTheme
    : typeof value === 'string' ? legacyFontMap[value] ?? 'system' : 'system';


export function AppearanceProvider({ userId, children }: { userId: string | null; children: ReactNode }) {
  const systemColorScheme = useColorScheme();
  const [storedPreferences, setStoredPreferences] = useState<StoredPreferences>({ userId: null, ...defaults });
  const preferenceLoadVersion = useRef(0);
  const persistenceQueue = useRef<Promise<void>>(Promise.resolve());

  const appearanceMode = storedPreferences.userId === userId ? storedPreferences.appearanceMode : defaults.appearanceMode;
  const accentTheme = storedPreferences.userId === userId ? storedPreferences.accentTheme : defaults.accentTheme;
  const fontTheme = storedPreferences.userId === userId ? storedPreferences.fontTheme : defaults.fontTheme;

  useEffect(() => {
    let active = true;
    const version = ++preferenceLoadVersion.current;
    const loadPreferences = async () => {
      let cached: StoredPreferences | null = null;
      try { cached = await readCachedValue<StoredPreferences>(preferenceKey(userId)); }
      catch (error) { console.warn('Local appearance settings could not be read:', error); }
      if (!active || version !== preferenceLoadVersion.current) return;
      if (cached) setStoredPreferences({ ...defaults, ...cached, fontTheme: normalizeFontTheme(cached.fontTheme), userId });
      if (!userId) return;

      const { data, error } = await supabase
        .from('user_appearance_preferences')
        .select('appearance_mode, accent_theme, font_theme, updated_at')
        .eq('user_id', userId)
        .maybeSingle();
      if (!active || version !== preferenceLoadVersion.current) return;
      if (error) {
        console.warn('Cloud appearance preferences unavailable; using this device’s saved settings:', error.message);
        return;
      }
      const remote: PreferenceValues = {
        appearanceMode: data?.appearance_mode === 'light' || data?.appearance_mode === 'dark' || data?.appearance_mode === 'system' ? data.appearance_mode : cached?.appearanceMode ?? defaults.appearanceMode,
        accentTheme: data?.accent_theme && data.accent_theme in AccentThemes ? data.accent_theme as AccentTheme : cached?.accentTheme ?? defaults.accentTheme,
        fontTheme: normalizeFontTheme(data?.font_theme ?? cached?.fontTheme),
      };
      // A newer local choice must survive a failed cloud write (for example,
      // while the database font constraint migration is still unapplied).
      const localIsNewer = !!cached?.updatedAt && (!data?.updated_at || cached.updatedAt > data.updated_at);
      const next: StoredPreferences = {
        userId,
        ...(localIsNewer && cached ? { ...cached, fontTheme: normalizeFontTheme(cached.fontTheme) } : remote),
        updatedAt: localIsNewer ? cached?.updatedAt : data?.updated_at ?? new Date().toISOString(),
      };
      setStoredPreferences(next);
      await cacheValue(preferenceKey(userId), next);
    };
    void loadPreferences().catch(error => console.warn('Appearance settings could not be loaded:', error));
    return () => { active = false; };
  }, [userId]);

  const persistPreference = useCallback((patch: Partial<PreferenceValues>) => {
    const operation = persistenceQueue.current.then(async () => {
      const key = preferenceKey(userId);
      let cached: StoredPreferences | null = null;
      try { cached = await readCachedValue<StoredPreferences>(key); } catch (error) {
        console.warn('Local appearance settings could not be read:', error);
      }
      const next: StoredPreferences = { ...defaults, ...(cached ?? {}), ...patch, fontTheme: normalizeFontTheme(patch.fontTheme ?? cached?.fontTheme), userId, updatedAt: new Date().toISOString() };
      try { await cacheValue(key, next); } catch (error) {
        console.warn('Local appearance settings could not be saved:', error);
      }
      if (!userId) return;
      const payload: Record<string, string> = { user_id: userId, updated_at: new Date().toISOString() };
      if (patch.appearanceMode) payload.appearance_mode = patch.appearanceMode;
      if (patch.accentTheme) payload.accent_theme = patch.accentTheme;
      if (patch.fontTheme) payload.font_theme = patch.fontTheme;
      const { error } = await supabase.from('user_appearance_preferences').upsert(payload, { onConflict: 'user_id' });
      if (error) console.warn('Cloud appearance sync unavailable; the device preference remains saved:', error.message);
    });
    persistenceQueue.current = operation.catch(() => undefined);
    return operation.catch(error => { console.warn('Appearance preference save failed:', error); });
  }, [userId]);

  const setAppearanceMode = useCallback(async (value: AppearanceMode) => {
    preferenceLoadVersion.current += 1;
    setStoredPreferences(current => ({ userId, ...(current.userId === userId ? current : defaults), appearanceMode: value }));
    await persistPreference({ appearanceMode: value });
  }, [persistPreference, userId]);

  const setAccentTheme = useCallback(async (value: AccentTheme) => {
    if (!(value in AccentThemes)) throw new Error('Choose an available LOOP colour theme.');
    preferenceLoadVersion.current += 1;
    setStoredPreferences(current => ({ userId, ...(current.userId === userId ? current : defaults), accentTheme: value }));
    await persistPreference({ accentTheme: value });
  }, [persistPreference, userId]);

  const setFontTheme = useCallback(async (value: FontTheme) => {
    if (!(value in FontThemes)) throw new Error('Choose an available LOOP font theme.');
    preferenceLoadVersion.current += 1;
    setStoredPreferences(current => ({ userId, ...(current.userId === userId ? current : defaults), fontTheme: value }));
    await persistPreference({ fontTheme: value });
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
  const fontFamily = FontFamilies[fontTheme];
  const fontWeight: undefined = undefined; // Bundled font files already encode their selected weight.
  const value = useMemo(() => ({
    appearanceMode, mode, accentTheme, fontTheme, fontFamily, fontWeight, colors,
    setAppearanceMode, setAccentTheme, setFontTheme,
  }), [appearanceMode, mode, accentTheme, fontTheme, fontFamily, fontWeight, colors, setAppearanceMode, setAccentTheme, setFontTheme]);

  return <AppearanceContext.Provider value={value}>{children}</AppearanceContext.Provider>;
}

export function useAppearance() {
  const context = useContext(AppearanceContext);
  if (!context) throw new Error('useAppearance must be used within AppearanceProvider');
  return context;
}
