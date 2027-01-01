import React from 'react';
import { Text as NativeText, TextInput as NativeTextInput, type TextProps, type TextInputProps } from 'react-native';
import { useAppearance } from '../contexts/appearance-context';

export function ThemedText(props: TextProps) {
  const { fontFamily, fontWeight } = useAppearance();
  return <NativeText {...props} style={[props.style, { fontFamily, ...(fontWeight ? { fontWeight } : {}) }]} />;
}

export function ThemedTextInput(props: TextInputProps) {
  const { fontFamily, fontWeight } = useAppearance();
  return <NativeTextInput {...props} style={[props.style, { fontFamily, ...(fontWeight ? { fontWeight } : {}) }]} />;
}
