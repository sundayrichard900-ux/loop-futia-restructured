import '@/global.css';
import { Platform } from 'react-native';

export const Colors = {
  light: {
    text: '#10233F',
    background: '#F4F8FD',
    backgroundElement: '#FFFFFF',
    surfaceAlt: '#EAF2FB',
    backgroundSelected: '#E2EFFF',
    textSecondary: '#526781',
    primary: '#1D5FCC',
    primaryAction: '#1D5FCC',
    primaryPressed: '#194FAE',
    primaryTint: '#E8F1FF',
    sky: '#69B7F5',
    skyTint: '#E4F4FF',
    ice: '#EAF4FC',
    chatBubble: '#E6F2FC',
    border: '#D5E2F0',
    success: '#167A70',
    warning: '#A96512',
    danger: '#B93848',
  },
  dark: {
    text: '#ECF4FF',
    background: '#081629',
    backgroundElement: '#10233B',
    surfaceAlt: '#172D49',
    backgroundSelected: '#193A5D',
    textSecondary: '#A8BDD5',
    primary: '#8AB8FF',
    primaryAction: '#245DB5',
    primaryPressed: '#A7CBFF',
    primaryTint: '#17365A',
    sky: '#83C9FF',
    skyTint: '#173A58',
    ice: '#183550',
    chatBubble: '#183550',
    border: '#29435F',
    success: '#62C9B5',
    warning: '#F1BE72',
    danger: '#FF8995',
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
