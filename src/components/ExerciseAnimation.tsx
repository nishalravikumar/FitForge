import React, { useEffect, useRef } from 'react';
import { Animated, Easing, Image, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { useAvatarLook } from './avatarStore';
import { DEMO_BG, DEMO_HINT, TtfDemo } from './ttf/TtfDemo';
import { hasTtf, TTF_EXERCISES } from './ttf/files';
import { THUMBS } from './ttf/thumbs';
import { EXERCISES } from '../local/catalog/exercises';

/**
 * The demo of an exercise on the body the user picked as their avatar (male or female):
 *  - small spots (lists): a still picture of the exercise's 3D clip
 *  - large views: the 3D clip itself, with the working muscles coloured and the common mistakes
 *  - an exercise with a licensed picture or video (mediaUrl) and no clip shows that
 *  - the few moves with no clip (breathing) get a calm breathing animation
 */
function ExerciseAnimationImpl({ variant, size = 240, playing = true, mediaUrl }: {
  /** the exercise's id (number) or slug, or `move:<slug>` for a warm-up move */
  variant?: string | number;
  size?: number;
  playing?: boolean;
  mediaUrl?: string | null;
}) {
  const slug = typeof variant === 'number' ? EXERCISES[variant - 1]?.slug : variant;
  const sex = useAvatarLook().sex === 'FEMALE' ? 'female' : 'male';
  const radius = Math.min(16, size / 4);

  if (hasTtf(slug)) {
    if (size >= 150) return <TtfDemo slug={slug!} sex={sex} size={size} playing={playing} />;
    const pic = THUMBS[`${TTF_EXERCISES[slug!].clip}-${sex}`];
    if (pic != null) {
      return (
        <View style={{ width: size, height: size, borderRadius: radius, overflow: 'hidden', backgroundColor: DEMO_BG }}>
          <Image source={pic} style={{ width: size, height: size }} accessibilityIgnoresInvertColors />
        </View>
      );
    }
  }
  if (mediaUrl) {
    return (
      <View style={{ width: size, height: size, borderRadius: radius, overflow: 'hidden', backgroundColor: DEMO_BG }}>
        <Image source={{ uri: mediaUrl }} style={{ width: size, height: size }} resizeMode="contain" />
      </View>
    );
  }
  return <Breathe size={size} playing={playing} radius={radius} />;
}

/** a ring that slowly grows and shrinks: in for four seconds, out for four */
function Breathe({ size, playing, radius }: { size: number; playing: boolean; radius: number }) {
  const k = useRef(new Animated.Value(0)).current;
  useEffect(() => {
    if (!playing) return;
    const half = { duration: 4000, easing: Easing.inOut(Easing.sin), useNativeDriver: true };
    const loop = Animated.loop(Animated.sequence([Animated.timing(k, { ...half, toValue: 1 }), Animated.timing(k, { ...half, toValue: 0 })]));
    loop.start();
    return () => loop.stop();
  }, [playing, k]);
  const ring = size * 0.56;
  return (
    <View style={{ width: size, height: size, borderRadius: radius, backgroundColor: DEMO_BG, alignItems: 'center', justifyContent: 'center' }}>
      <Animated.View
        style={{
          position: 'absolute', width: ring, height: ring, borderRadius: ring / 2, borderWidth: Math.max(2, size / 40), borderColor: '#22d3ee',
          opacity: k.interpolate({ inputRange: [0, 1], outputRange: [0.35, 0.9] }),
          transform: [{ scale: k.interpolate({ inputRange: [0, 1], outputRange: [0.7, 1.15] }) }],
        }}
      />
      <Ionicons name="leaf-outline" size={size * 0.24} color={DEMO_HINT} />
    </View>
  );
}

/** memoised: screens with a ticking clock (the workout) re-render often */
export const ExerciseAnimation = React.memo(ExerciseAnimationImpl);
