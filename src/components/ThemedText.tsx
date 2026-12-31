import React from 'react';
import { Text as NativeText, TextInput as NativeTextInput, type TextProps, type TextInputProps } from 'react-native';
import { useAppearance } from '../contexts/appearance-context';

export function ThemedText(props: TextProps) {
  const { fontFamily } = useAppearance();
  return <NativeText {...props} style={[{ fontFamily }, props.style]} />;
}

export function ThemedTextInput(props: TextInputProps) {
  const { fontFamily } = useAppearance();
  return <NativeTextInput {...props} style={[{ fontFamily }, props.style]} />;
}
