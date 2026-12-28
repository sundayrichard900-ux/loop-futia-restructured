import '@/global.css';
import { Platform } from 'react-native';

export const Colors = {
  light: {
    text: '#172033',
    background: '#F8FAFC',
    backgroundElement: '#FFFFFF',
    surfaceAlt: '#F1F5F9',
    backgroundSelected: '#FFF0E9',
    textSecondary: '#64748B',
    primary: '#F05A28',
    primaryPressed: '#D94B20',
    primaryTint: '#FFF0E9',
    border: '#E2E8F0',
    success: '#0F766E',
    warning: '#D97706',
    danger: '#C43D3D',
  },
  dark: {
    text: '#F8FAFC',
    background: '#0B1120',
    backgroundElement: '#111A2B',
    surfaceAlt: '#1E293B',
    backgroundSelected: '#342A2B',
    textSecondary: '#94A3B8',
    primary: '#F05A28',
    primaryPressed: '#FF784C',
    primaryTint: '#342A2B',
    border: '#1E293B',
    success: '#2CB6A5',
    warning: '#F0B45B',
    danger: '#F07878',
  },
} as const;

export type ThemeColor = keyof typeof Colors.light & keyof typeof Colors.dark;

export const Fonts = Platform.select({
  ios: {
    sans: 'system-ui',
    serif: 'ui-serif',
    rounded: 'ui-rounded',
    mono: 'ui-monospace',
  },
  default: {
    sans: 'normal',
    serif: 'serif',
    rounded: 'normal',
    mono: 'monospace',
  },
  web: {
    sans: 'var(--font-display)',
    serif: 'var(--font-serif)',
    rounded: 'var(--font-rounded)',
    mono: 'var(--font-mono)',
  },
});

export const Spacing = {
  half: 2,
  one: 4,
  two: 8,
  three: 16,
  four: 24,
  five: 32,
  six: 64,
} as const;

export const BottomTabInset = Platform.select({ ios: 50, android: 80 }) ?? 0;
export const MaxContentWidth = 800;
