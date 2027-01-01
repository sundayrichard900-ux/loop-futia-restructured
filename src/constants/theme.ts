import '@/global.css';
import { Platform } from 'react-native';

export const Colors = {
  light: {
    text: '#10233F', background: '#F4F8FD', backgroundElement: '#FFFFFF',
    surfaceAlt: '#EAF2FB', backgroundSelected: '#E2EFFF', textSecondary: '#526781',
    primary: '#1D5FCC', primaryAction: '#1D5FCC', primaryPressed: '#194FAE',
    primaryTint: '#E8F1FF', sky: '#69B7F5', skyTint: '#E4F4FF', ice: '#EAF4FC',
    chatBubble: '#E6F2FC', border: '#D5E2F0', success: '#167A70',
    warning: '#A96512', danger: '#B93848',
  },
  dark: {
    text: '#ECF4FF', background: '#081629', backgroundElement: '#10233B',
    surfaceAlt: '#172D49', backgroundSelected: '#193A5D', textSecondary: '#A8BDD5',
    primary: '#8AB8FF', primaryAction: '#245DB5', primaryPressed: '#A7CBFF',
    primaryTint: '#17365A', sky: '#83C9FF', skyTint: '#173A58', ice: '#183550',
    chatBubble: '#183550', border: '#29435F', success: '#62C9B5',
    warning: '#F1BE72', danger: '#FF8995',
  },
} as const;

// Accent presets alter interactive and highlight colours while preserving
// LOOP's navy structure, neutral surfaces and readable text colours.
export const AccentThemes = {
  blue:   { label: 'Blue',   light: { primary: '#1D5FCC', action: '#1D5FCC', pressed: '#194FAE', tint: '#E8F1FF', sky: '#69B7F5', skyTint: '#E4F4FF' }, dark: { primary: '#8AB8FF', action: '#245DB5', pressed: '#A7CBFF', tint: '#17365A', sky: '#83C9FF', skyTint: '#173A58' } },
  red:    { label: 'Red',    light: { primary: '#B4233A', action: '#B4233A', pressed: '#8F1D2F', tint: '#FCE8EC', sky: '#E8798B', skyTint: '#FCE8EC' }, dark: { primary: '#FF9AAA', action: '#8F263B', pressed: '#FFC0CA', tint: '#421D2A', sky: '#FF9AAA', skyTint: '#421D2A' } },
  green:  { label: 'Green',  light: { primary: '#16734A', action: '#16734A', pressed: '#105638', tint: '#E4F4EB', sky: '#62B98C', skyTint: '#E4F4EB' }, dark: { primary: '#82D6A8', action: '#205D40', pressed: '#A5E8C2', tint: '#193B2D', sky: '#82D6A8', skyTint: '#193B2D' } },
  purple: { label: 'Purple', light: { primary: '#7041B8', action: '#7041B8', pressed: '#55318D', tint: '#F0E9FC', sky: '#A58AE0', skyTint: '#F0E9FC' }, dark: { primary: '#C3A6FF', action: '#52358A', pressed: '#D6C4FF', tint: '#302344', sky: '#C3A6FF', skyTint: '#302344' } },
  orange: { label: 'Orange', light: { primary: '#B45309', action: '#B45309', pressed: '#8F4107', tint: '#FFF0E1', sky: '#E9A15D', skyTint: '#FFF0E1' }, dark: { primary: '#FFC18A', action: '#81400F', pressed: '#FFD2AC', tint: '#432B1C', sky: '#FFC18A', skyTint: '#432B1C' } },
  teal:   { label: 'Teal',   light: { primary: '#087E83', action: '#087E83', pressed: '#066267', tint: '#E1F5F4', sky: '#65C4C1', skyTint: '#E1F5F4' }, dark: { primary: '#83DAD6', action: '#155E61', pressed: '#A8EAE7', tint: '#193D40', sky: '#83DAD6', skyTint: '#193D40' } },
  pink:   { label: 'Pink',   light: { primary: '#B83280', action: '#B83280', pressed: '#922564', tint: '#FCE8F3', sky: '#E58DBD', skyTint: '#FCE8F3' }, dark: { primary: '#FFA6D4', action: '#762653', pressed: '#FFC3E2', tint: '#44243A', sky: '#FFA6D4', skyTint: '#44243A' } },
  indigo: { label: 'Indigo', light: { primary: '#414FB5', action: '#414FB5', pressed: '#303C8D', tint: '#EAECFC', sky: '#8997E5', skyTint: '#EAECFC' }, dark: { primary: '#A7B2FF', action: '#343F89', pressed: '#C1C9FF', tint: '#242B50', sky: '#A7B2FF', skyTint: '#242B50' } },
  amber:  { label: 'Amber',  light: { primary: '#946200', action: '#946200', pressed: '#704A00', tint: '#FFF5D9', sky: '#D6AD50', skyTint: '#FFF5D9' }, dark: { primary: '#F4D17A', action: '#70500D', pressed: '#FFE4A2', tint: '#403719', sky: '#F4D17A', skyTint: '#403719' } },
  cyan:   { label: 'Cyan',   light: { primary: '#0879A8', action: '#0879A8', pressed: '#065B80', tint: '#E2F5FC', sky: '#66BFE0', skyTint: '#E2F5FC' }, dark: { primary: '#8BDCF5', action: '#155B78', pressed: '#B0EAFB', tint: '#193C4C', sky: '#8BDCF5', skyTint: '#193C4C' } },
} as const;

export type AccentTheme = keyof typeof AccentThemes;

// Android and iOS system families with visibly distinct weights and styles.
// The app applies these through its shared Text/TextInput primitives.
export const FontThemes = {
  system: { label: 'System', ios: 'System', android: 'sans-serif', web: 'system-ui', default: 'normal' },
  thin: { label: 'Thin', ios: 'HelveticaNeue-Thin', android: 'sans-serif-thin', web: 'Arial, sans-serif', default: 'sans-serif-thin' },
  light: { label: 'Light', ios: 'HelveticaNeue-Light', android: 'sans-serif-light', web: 'Helvetica Neue, sans-serif', default: 'sans-serif-light' },
  regular: { label: 'Regular', ios: 'Helvetica Neue', android: 'sans-serif', web: 'Arial, sans-serif', default: 'sans-serif' },
  medium: { label: 'Medium', ios: 'HelveticaNeue-Medium', android: 'sans-serif-medium', web: 'Arial, sans-serif', default: 'sans-serif-medium' },
  bold: { label: 'Bold', ios: 'HelveticaNeue-Bold', android: 'sans-serif', web: 'Arial, sans-serif', default: 'sans-serif' },
  black: { label: 'Black', ios: 'HelveticaNeue-CondensedBlack', android: 'sans-serif-black', web: 'Arial Black, sans-serif', default: 'sans-serif-black' },
  condensed: { label: 'Condensed', ios: 'AvenirNextCondensed-Medium', android: 'sans-serif-condensed', web: 'Arial Narrow, sans-serif', default: 'sans-serif-condensed' },
  serif: { label: 'Serif', ios: 'Georgia', android: 'serif', web: 'Georgia, serif', default: 'serif' },
  display: { label: 'Display', ios: 'Didot', android: 'serif', web: 'Palatino Linotype, serif', default: 'serif' },
  casual: { label: 'Casual', ios: 'Chalkboard SE', android: 'casual', web: 'Comic Sans MS, cursive', default: 'casual' },
  script: { label: 'Script', ios: 'Snell Roundhand', android: 'cursive', web: 'Brush Script MT, cursive', default: 'cursive' },
  mono: { label: 'Monospace', ios: 'Menlo', android: 'monospace', web: 'monospace', default: 'monospace' },
} as const;

export type FontTheme = keyof typeof FontThemes;
export const FontFamilies = Object.fromEntries(
  Object.entries(FontThemes).map(([key, preset]) => [
    key,
    Platform.select({
      ios: preset.ios,
      android: preset.android,
      web: preset.web,
      default: preset.default,
    }) ?? 'sans-serif',
  ]),
) as Record<FontTheme, string>;

export type ThemeColor = keyof typeof Colors.light & keyof typeof Colors.dark;

export const Fonts = Platform.select({
  ios: { sans: 'system-ui', serif: 'ui-serif', rounded: 'ui-rounded', mono: 'ui-monospace' },
  default: { sans: 'normal', serif: 'serif', rounded: 'normal', mono: 'monospace' },
  web: { sans: 'var(--font-display)', serif: 'var(--font-serif)', rounded: 'var(--font-rounded)', mono: 'var(--font-mono)' },
});

export const Spacing = { half: 2, one: 4, two: 8, three: 16, four: 24, five: 32, six: 64 } as const;
export const BottomTabInset = Platform.select({ ios: 50, android: 80 }) ?? 0;
export const MaxContentWidth = 800;
