import React, { forwardRef } from 'react';
import { Text as RNText, type TextProps } from 'react-native';
import { trChildren } from '.';

/** React Native's Text, showing fixed English words in the chosen language */
export const Text = forwardRef<RNText, TextProps>(function Text(props, ref) {
  return <RNText ref={ref} {...props}>{trChildren(props.children)}</RNText>;
});
