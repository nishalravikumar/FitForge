import React from 'react';
import { View } from 'react-native';
import { Text } from '../i18n/Text';
import Svg, { Circle, Line, Polyline, Text as SvgText } from 'react-native-svg';
import { colors } from '../theme';

/** Simple vertical bar chart with an optional target line. */
export function BarChart({
  data, height = 120, color = colors.accent, target, formatValue, emptyText,
}: {
  data: { label: string; value: number; highlight?: boolean }[];
  height?: number; color?: string; target?: number; formatValue?: (v: number) => string;
  /** shown instead of the bars when every value is 0 */
  emptyText?: string;
}) {
  const max = Math.max(1, target ?? 0, ...data.map((d) => d.value)) * 1.1;
  if (emptyText && !data.some((d) => d.value > 0)) {
    return (
      <View style={{ height: Math.min(height, 90), borderRadius: 12, borderWidth: 1, borderStyle: 'dashed', borderColor: colors.border, alignItems: 'center', justifyContent: 'center', paddingHorizontal: 16 }}>
        <Text style={{ color: colors.muted, fontSize: 13, textAlign: 'center' }}>{emptyText}</Text>
      </View>
    );
  }
  return (
    <View>
      <View style={{ height, flexDirection: 'row', alignItems: 'flex-end', gap: 6 }}>
        {target != null && target > 0 && (
          <View
            style={{
              position: 'absolute', left: 0, right: 0, bottom: (target / max) * height,
              borderTopWidth: 1, borderStyle: 'dashed', borderColor: colors.muted,
            }}
          />
        )}
        {data.map((d, i) => (
          <View key={i} style={{ flex: 1, alignItems: 'center', justifyContent: 'flex-end', height }}>
            {d.value > 0 && formatValue && (
              <Text style={{ color: colors.muted, fontSize: 9, marginBottom: 2 }}>{formatValue(d.value)}</Text>
            )}
            <View
              style={{
                width: '70%', height: Math.max(d.value > 0 ? 3 : 0, (d.value / max) * height),
                backgroundColor: d.highlight ? colors.primary : color, borderRadius: 4,
                opacity: target && d.value >= target ? 1 : 0.85,
              }}
            />
          </View>
        ))}
      </View>
      <View style={{ flexDirection: 'row', gap: 6, marginTop: 6 }}>
        {data.map((d, i) => (
          <Text key={i} style={{ flex: 1, textAlign: 'center', color: colors.muted, fontSize: 10 }}>{d.label}</Text>
        ))}
      </View>
    </View>
  );
}

/** Minimal line chart (e.g. body weight). */
export function LineChart({
  points, width, height = 140, color = colors.primary, unit = '',
}: { points: { label: string; value: number }[]; width: number; height?: number; color?: string; unit?: string }) {
  if (points.length === 0) return null;
  const values = points.map((p) => p.value);
  const min = Math.min(...values);
  const max = Math.max(...values);
  const pad = Math.max(0.5, (max - min) * 0.2);
  const lo = min - pad;
  const hi = max + pad;
  const left = 34;
  const right = 8;
  const top = 10;
  const bottom = 20;
  const w = width - left - right;
  const h = height - top - bottom;
  const x = (i: number) => left + (points.length === 1 ? w / 2 : (i / (points.length - 1)) * w);
  const y = (v: number) => top + h - ((v - lo) / (hi - lo)) * h;
  const poly = points.map((p, i) => `${x(i)},${y(p.value)}`).join(' ');
  const ticks = [hi - pad, (hi + lo) / 2, lo + pad];
  return (
    <Svg width={width} height={height}>
      {ticks.map((t, i) => (
        <React.Fragment key={i}>
          <Line x1={left} x2={width - right} y1={y(t)} y2={y(t)} stroke={colors.border} strokeWidth={1} />
          <SvgText x={left - 4} y={y(t) + 3} fontSize={9} fill={colors.muted} textAnchor="end">
            {t.toFixed(1)}
          </SvgText>
        </React.Fragment>
      ))}
      <Polyline points={poly} fill="none" stroke={color} strokeWidth={2.5} strokeLinejoin="round" />
      {points.map((p, i) => (
        <Circle key={i} cx={x(i)} cy={y(p.value)} r={3} fill={color} />
      ))}
      <SvgText x={left} y={height - 4} fontSize={9} fill={colors.muted}>{points[0].label}</SvgText>
      <SvgText x={width - right} y={height - 4} fontSize={9} fill={colors.muted} textAnchor="end">
        {points[points.length - 1].label} {unit}
      </SvgText>
    </Svg>
  );
}
