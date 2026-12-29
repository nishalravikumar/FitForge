import React from 'react';
import { Animated, StyleSheet, View } from 'react-native';
import { Text } from '../i18n/Text';
import Svg, { Circle } from 'react-native-svg';
import { colors } from '../theme';
import { Bar, useEased } from './motion';

const ACircle = Animated.createAnimatedComponent(Circle);

/** Circular progress ring with centred label. progress is 0..1 (values above 1 show a full ring). */
export function Ring({
  progress, size = 96, stroke = 10, color = colors.primary, label, sublabel, caption,
}: {
  progress: number; size?: number; stroke?: number; color?: string; label?: string; sublabel?: string; caption?: string;
}) {
  const r = (size - stroke) / 2;
  const c = 2 * Math.PI * r;
  const p = Math.max(0, Math.min(1, progress || 0));
  const eased = useEased(p, { ms: 900 });
  return (
    <View style={{ alignItems: 'center' }}>
      <View style={{ width: size, height: size }}>
        <Svg width={size} height={size}>
          <Circle cx={size / 2} cy={size / 2} r={r} stroke={colors.card2} strokeWidth={stroke} fill="none" />
          <ACircle
            cx={size / 2}
            cy={size / 2}
            r={r}
            stroke={progress > 1.1 ? colors.warning : color}
            strokeWidth={stroke}
            fill="none"
            strokeDasharray={`${c} ${c}`}
            // the ring sweeps round to its value, and glides when the value changes
            strokeDashoffset={eased.interpolate({ inputRange: [0, 1], outputRange: [c, 0] })}
            strokeLinecap="round"
            transform={`rotate(-90 ${size / 2} ${size / 2})`}
          />
        </Svg>
        <View style={[StyleSheet.absoluteFillObject, { alignItems: 'center', justifyContent: 'center' }]}>
          {label != null && <Text style={{ color: colors.text, fontWeight: '800', fontSize: size > 120 ? 26 : 17 }}>{label}</Text>}
          {sublabel != null && <Text style={{ color: colors.muted, fontSize: 11 }}>{sublabel}</Text>}
        </View>
      </View>
      {caption && <Text style={{ color: colors.muted, fontSize: 12, marginTop: 6, fontWeight: '600' }}>{caption}</Text>}
    </View>
  );
}

/** Horizontal macro progress bar */
export function MacroBar({ label, value, target, color, unit = 'g' }: { label: string; value: number; target: number; color: string; unit?: string }) {
  const p = target > 0 ? Math.min(1, value / target) : 0;
  const over = target > 0 && value > target * 1.1;
  return (
    <View style={{ marginBottom: 10 }}>
      <View style={{ flexDirection: 'row', justifyContent: 'space-between', marginBottom: 5 }}>
        <View style={{ flexDirection: 'row', alignItems: 'center' }}>
          <View style={{ width: 8, height: 8, borderRadius: 4, backgroundColor: color, marginRight: 6 }} />
          <Text style={{ color: colors.text, fontWeight: '600', fontSize: 13 }}>{label}</Text>
        </View>
        <Text style={{ color: over ? colors.warning : colors.muted, fontSize: 13 }}>
          {Math.round(value)} / {Math.round(target)} {unit}
        </Text>
      </View>
      <Bar pct={p * 100} height={8} color={color} track={colors.card2} />
    </View>
  );
}
