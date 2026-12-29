import React from 'react';
import { Image, View } from 'react-native';
import { useAvatarLook } from './avatarStore';

/**
 * A still picture of your avatar (the TalktoFit male or female body that demonstrates every exercise), for the small
 * avatar spots on Today, Profile and the workout summary. Captured once from the 3D demo (assets/portraits).
 */
const PORTRAITS = {
  MALE: require('../../assets/portraits/ttf-male.png'),
  FEMALE: require('../../assets/portraits/ttf-female.png'),
};

export function AvatarPortrait({ size, sex }: { size: number; sex?: 'MALE' | 'FEMALE' }) {
  const look = useAvatarLook();
  const which = sex ?? (look.sex === 'FEMALE' ? 'FEMALE' : 'MALE');
  return (
    <View style={{ width: size, height: size, borderRadius: 12, overflow: 'hidden', backgroundColor: '#16181D' }}>
      <Image source={PORTRAITS[which]} style={{ width: size, height: size }} accessibilityLabel="Your avatar" />
    </View>
  );
}
