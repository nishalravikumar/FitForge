/**
 * Shared motion for the whole app, so everything moves the same way: things slide gently into place, buttons give a
 * little under your finger, bars and rings fill up instead of popping in.
 *
 * Built on React Native's own Animated (no extra library). Movement runs on the native UI thread where it can
 * (opacity, scale, slide), so it stays smooth even while JavaScript is busy. If the phone's "Remove animations"
 * accessibility setting is on, everything simply appears in its final place.
 */
import React, { useEffect, useRef } from 'react';
import { AccessibilityInfo, Animated, Easing, LayoutAnimation, Platform, Pressable, PressableProps, StyleProp, UIManager, ViewStyle } from 'react-native';

let reduce = false;
AccessibilityInfo.isReduceMotionEnabled?.().then((v) => { reduce = v; }).catch(() => {});
AccessibilityInfo.addEventListener?.('reduceMotionChanged', (v: boolean) => { reduce = v; });
if (Platform.OS === 'android') UIManager.setLayoutAnimationEnabledExperimental?.(true);

/** true when the phone asks apps not to animate */
export const motionOff = () => reduce;

/** animate the next layout change: rows appearing or going, cards opening and closing */
export function animateLayout(ms = 220) {
  if (reduce || Platform.OS === 'web') return;
  LayoutAnimation.configureNext({
    duration: ms,
    create: { type: 'easeInEaseOut', property: 'opacity' },
    update: { type: 'easeInEaseOut' },
    delete: { type: 'easeInEaseOut', property: 'opacity' },
  });
}

/** fades in and rises a little into place when it first appears; `index` staggers a list (each a moment after the last) */
export function FadeIn({ children, style, index = 0, delay = 0, rise = 12 }: {
  children: React.ReactNode; style?: StyleProp<ViewStyle>; index?: number; delay?: number; rise?: number;
}) {
  const v = useRef(new Animated.Value(reduce ? 1 : 0)).current;
  useEffect(() => {
    if (reduce) return;
    Animated.timing(v, {
      toValue: 1, duration: 360, delay: delay + Math.min(index, 6) * 55, easing: Easing.out(Easing.cubic), useNativeDriver: true,
    }).start();
  }, [v]);
  return (
    <Animated.View style={[style, { opacity: v, transform: [{ translateY: v.interpolate({ inputRange: [0, 1], outputRange: [rise, 0] }) }] }]}>
      {children}
    </Animated.View>
  );
}

/**
 * Each child (fragments opened up) fades in a moment after the one above it, the first time it appears: put it
 * round a screen's sections. Children that appear later (data arriving, a section opening) fade in when they do.
 */
export function Stagger({ children, delay = 0 }: { children: React.ReactNode; delay?: number }) {
  const out: React.ReactElement[] = [];
  const walk = (nodes: React.ReactNode, prefix: string) => {
    React.Children.toArray(nodes).forEach((c) => {
      if (React.isValidElement(c) && c.type === React.Fragment) walk((c.props as { children?: React.ReactNode }).children, prefix + String(c.key) + '/');
      else if (React.isValidElement(c)) out.push(<FadeIn key={prefix + String(c.key)} index={out.length} delay={delay}>{c}</FadeIn>);
      else if (c != null && c !== '') out.push(<React.Fragment key={prefix + out.length}>{c}</React.Fragment>);
    });
  };
  walk(children, '');
  return <>{out}</>;
}

/** a gentle press-down: scale and a touch of fade while the finger is on it, springing back on release */
export function usePress(to = 0.965) {
  const s = useRef(new Animated.Value(1)).current;
  return {
    scale: s,
    opacity: s.interpolate({ inputRange: [to, 1], outputRange: [0.88, 1], extrapolate: 'clamp' }),
    onPressIn: () => { if (!reduce) Animated.spring(s, { toValue: to, useNativeDriver: true, speed: 60, bounciness: 0 }).start(); },
    onPressOut: () => { Animated.spring(s, { toValue: 1, useNativeDriver: true, speed: 24, bounciness: 7 }).start(); },
  };
}

const APressable = Animated.createAnimatedComponent(Pressable);

/** a Pressable that gives under the finger (the style must be a plain style, not a function) */
export function PressableScale({ style, scaleTo, disabled, children, ...rest }: Omit<PressableProps, 'style' | 'children'> & {
  style?: StyleProp<ViewStyle>; scaleTo?: number; children?: React.ReactNode;
}) {
  const p = usePress(scaleTo);
  return (
    <APressable
      {...rest}
      disabled={disabled}
      onPressIn={(e) => { if (!disabled) p.onPressIn(); rest.onPressIn?.(e); }}
      onPressOut={(e) => { p.onPressOut(); rest.onPressOut?.(e); }}
      style={[style, { transform: [{ scale: p.scale }], opacity: p.opacity }]}
    >
      {children}
    </APressable>
  );
}

/** a number that eases toward its target whenever the target changes (first value: from `from`) */
export function useEased(target: number, { ms = 650, from = 0, delay = 0 }: { ms?: number; from?: number; delay?: number } = {}) {
  const v = useRef(new Animated.Value(reduce ? target : from)).current;
  useEffect(() => {
    if (reduce) { v.setValue(target); return; }
    const a = Animated.timing(v, { toValue: target, duration: ms, delay, easing: Easing.out(Easing.cubic), useNativeDriver: false });
    a.start();
    return () => a.stop();
  }, [target, v, ms, delay]);
  return v;
}

/** a progress bar that fills up to pct (0..100) and slides when it changes */
export function Bar({ pct, height = 6, color, track, radius, style, delay = 0, ms }: {
  pct: number; height?: number; color: string; track?: string; radius?: number; style?: StyleProp<ViewStyle>; delay?: number; ms?: number;
}) {
  const v = useEased(Math.max(0, Math.min(100, pct || 0)), { delay, ms });
  const r = radius ?? height / 2;
  return (
    <Animated.View style={[{ height, borderRadius: r, overflow: 'hidden', backgroundColor: track ?? 'transparent' }, style]}>
      <Animated.View style={{ height, borderRadius: r, backgroundColor: color, width: v.interpolate({ inputRange: [0, 100], outputRange: ['0%', '100%'] }) }} />
    </Animated.View>
  );
}

/** a small "pop" when `on` turns true (e.g. a ticked box); returns the scale to put on a transform */
export function usePop(on: boolean) {
  const s = useRef(new Animated.Value(1)).current;
  const first = useRef(true);
  useEffect(() => {
    if (first.current) { first.current = false; return; }
    if (!on || reduce) return;
    s.setValue(0.7);
    Animated.spring(s, { toValue: 1, useNativeDriver: true, speed: 18, bounciness: 14 }).start();
  }, [on, s]);
  return s;
}

/** slides up from below and fades in when it mounts (sheets, the rest timer) */
export function SlideUp({ children, style }: { children: React.ReactNode; style?: StyleProp<ViewStyle> }) {
  const v = useRef(new Animated.Value(reduce ? 1 : 0)).current;
  useEffect(() => {
    if (!reduce) Animated.spring(v, { toValue: 1, useNativeDriver: true, speed: 14, bounciness: 5 }).start();
  }, [v]);
  return (
    <Animated.View style={[style, { opacity: v, transform: [{ translateY: v.interpolate({ inputRange: [0, 1], outputRange: [60, 0] }) }] }]}>
      {children}
    </Animated.View>
  );
}
