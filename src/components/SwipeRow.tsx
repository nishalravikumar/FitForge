import React, { useMemo, useRef } from 'react';
import { Animated, PanResponder, Pressable, View, ViewStyle } from 'react-native';
import { Text } from '../i18n/Text';
import { Ionicons } from '@expo/vector-icons';
import { colors, radius } from '../theme';

const REVEAL = 84;

/**
 * Swipe a row to the left to reveal a red Delete button; swipe far enough and it deletes straight away.
 * Works with touch on the phone and with the mouse in the browser.
 */
export function SwipeRow({
  children, onDelete, enabled = true, style, label = 'Delete set',
}: { children: React.ReactNode; onDelete: () => void; enabled?: boolean; style?: ViewStyle; label?: string }) {
  const x = useRef(new Animated.Value(0)).current;
  const offset = useRef(0);

  const close = () => {
    offset.current = 0;
    Animated.spring(x, { toValue: 0, useNativeDriver: false, bounciness: 4 }).start();
  };

  const pan = useMemo(
    () =>
      PanResponder.create({
        onMoveShouldSetPanResponder: (_e, g) => enabled && Math.abs(g.dx) > 10 && Math.abs(g.dx) > Math.abs(g.dy) * 1.5,
        onMoveShouldSetPanResponderCapture: (_e, g) => enabled && Math.abs(g.dx) > 14 && Math.abs(g.dx) > Math.abs(g.dy) * 2,
        onPanResponderMove: (_e, g) => {
          x.setValue(Math.min(0, Math.max(-220, offset.current + g.dx)));
        },
        onPanResponderRelease: (_e, g) => {
          const pos = offset.current + g.dx;
          if (pos < -170) {
            Animated.timing(x, { toValue: -400, duration: 160, useNativeDriver: false }).start(() => {
              x.setValue(0);
              offset.current = 0;
              onDelete();
            });
          } else if (pos < -REVEAL / 2) {
            offset.current = -REVEAL;
            Animated.spring(x, { toValue: -REVEAL, useNativeDriver: false, bounciness: 4 }).start();
          } else close();
        },
        onPanResponderTerminate: close,
      }),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [enabled, onDelete],
  );

  return (
    <View style={[{ overflow: 'hidden', borderRadius: radius.sm }, style]}>
      {enabled && (
        // hidden until the row is swiped, so no red edge peeks out at rest
        <Animated.View style={{ position: 'absolute', right: 0, top: 0, bottom: 0, width: REVEAL, opacity: x.interpolate({ inputRange: [-24, -2], outputRange: [1, 0], extrapolate: 'clamp' }) }}>
          <Pressable
            onPress={() => { close(); onDelete(); }}
            accessibilityRole="button"
            accessibilityLabel={label}
            style={{ flex: 1, backgroundColor: colors.danger, alignItems: 'center', justifyContent: 'center' }}
          >
            <Ionicons name="trash" size={18} color="#fff" />
            <Text style={{ color: '#fff', fontWeight: '800', fontSize: 12 }}>Delete</Text>
          </Pressable>
        </Animated.View>
      )}
      <Animated.View style={{ transform: [{ translateX: x }], backgroundColor: colors.card }} {...pan.panHandlers}>
        {children}
      </Animated.View>
    </View>
  );
}
