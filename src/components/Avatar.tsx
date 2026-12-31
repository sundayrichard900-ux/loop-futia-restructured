import React from 'react';
import { Image, Text, View } from 'react-native';
import { useAppearance } from '@/contexts/appearance-context';

type AvatarProps = {
  name: string;
  imageUrl?: string | null;
  size?: number;
  radius?: number;
};

const lightPalette = ['#DCEBFF', '#DDEFEF', '#E4E8FF', '#E8F0F8', '#D9EAF7', '#E2F1E8'];
const darkPalette = ['#27466B', '#244C55', '#3A426F', '#33465A', '#294D70', '#315344'];

export function getAvatarInitials(name: string) {
  const parts = name.trim().split(/\s+/).filter(Boolean);
  if (!parts.length) return '?';
  return (parts.length > 1 ? parts[0][0] + parts[parts.length - 1][0] : parts[0].slice(0, 2)).toUpperCase();
}

function stableHash(value: string) {
  let hash = 0;
  for (let index = 0; index < value.length; index += 1) {
    hash = (hash * 31 + value.charCodeAt(index)) | 0;
  }
  return Math.abs(hash);
}

export function Avatar({ name, imageUrl, size = 42, radius }: AvatarProps) {
  const { mode, fontFamily } = useAppearance();
  const palette = mode === 'dark' ? darkPalette : lightPalette;
  const backgroundColor = palette[stableHash(name.toLowerCase()) % palette.length];
  const foregroundColor = mode === 'dark' ? '#F2F7FF' : '#173B63';

  return (
    <View
      accessibilityRole="image"
      accessibilityLabel={name ? `${name} avatar` : 'User avatar'}
      style={{
        width: size,
        height: size,
        borderRadius: radius ?? size / 2,
        backgroundColor,
        alignItems: 'center',
        justifyContent: 'center',
        overflow: 'hidden',
      }}
    >
      {imageUrl ? (
        <Image source={{ uri: imageUrl }} style={{ width: size, height: size }} resizeMode="cover" />
      ) : (
        <Text style={{ color: foregroundColor, fontFamily, fontSize: Math.max(11, size * 0.34), fontWeight: '800' }}>
          {getAvatarInitials(name)}
        </Text>
      )}
    </View>
  );
}
