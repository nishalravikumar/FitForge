import React from 'react';
import { StyleSheet, View } from 'react-native';
import Svg, { Circle, Defs, G, Line, LinearGradient, Polygon, RadialGradient, Stop, Text as SvgText } from 'react-native-svg';
import { Text } from '../i18n/Text';
import { colors } from '../theme';

/** mixes two #rrggbb colours */
function mix(a: string, b: string, k: number) {
  const p = (h: string, i: number) => parseInt(h.slice(1 + 2 * i, 3 + 2 * i), 16);
  const c = [0, 1, 2].map((i) => Math.round(p(a, i) + (p(b, i) - p(a, i)) * k).toString(16).padStart(2, '0'));
  return '#' + c.join('');
}

/** growth colour: barely started (cool blue) -> growing (violet) -> fully developed (gold) */
export function growthColor(v: number) {
  const x = Math.max(0, Math.min(1, v));
  return x < 0.5 ? mix('#3b82f6', '#a855f7', x / 0.5) : mix('#a855f7', '#f5b300', (x - 0.5) / 0.5);
}

let uid = 0;

/**
 * A ring gauge with depth: a bevelled rim, a sunken track, a gradient arc with a glossy highlight and a glowing tip.
 * Drawn with react-native-svg (no extra cost per frame: it only redraws when the value changes).
 */
export function Gauge3D({
  value, size = 120, stroke, color = colors.accent, label, sublabel,
}: { value: number; size?: number; stroke?: number; color?: string; label?: string; sublabel?: string }) {
  const id = React.useRef(`g${uid++}`).current;
  const w = stroke ?? Math.max(6, size * 0.11);
  const c = size / 2;
  const r = c - w / 2 - size * 0.05;
  const len = 2 * Math.PI * r;
  const p = Math.max(0, Math.min(1, value || 0));
  const tip = -Math.PI / 2 + 2 * Math.PI * p;
  const light = mix(color.length === 7 ? color : '#a855f7', '#ffffff', 0.45);
  const dark = mix(color.length === 7 ? color : '#a855f7', '#000000', 0.35);
  return (
    <View style={{ width: size, height: size }}>
      <Svg width={size} height={size}>
        <Defs>
          <RadialGradient id={`${id}rim`} cx="50%" cy="35%" r="65%">
            <Stop offset="0" stopColor="#ffffff" stopOpacity={0.10} />
            <Stop offset="0.7" stopColor="#000000" stopOpacity={0.05} />
            <Stop offset="1" stopColor="#000000" stopOpacity={0.45} />
          </RadialGradient>
          <LinearGradient id={`${id}arc`} x1="0" y1="0" x2="1" y2="1">
            <Stop offset="0" stopColor={light} />
            <Stop offset="1" stopColor={dark} />
          </LinearGradient>
          <RadialGradient id={`${id}face`} cx="50%" cy="30%" r="70%">
            <Stop offset="0" stopColor={colors.card2} />
            <Stop offset="1" stopColor={colors.card} />
          </RadialGradient>
        </Defs>
        {/* rim and face */}
        <Circle cx={c} cy={c} r={c - 1} fill={`url(#${id}face)`} />
        <Circle cx={c} cy={c} r={c - 1} fill={`url(#${id}rim)`} />
        {/* sunken track: a dark band with a lit lower edge */}
        <Circle cx={c} cy={c} r={r} stroke="#000000" strokeOpacity={0.35} strokeWidth={w} fill="none" />
        <Circle cx={c} cy={c + w * 0.12} r={r} stroke="#ffffff" strokeOpacity={0.05} strokeWidth={w * 0.6} fill="none" />
        {p > 0 && (
          <G transform={`rotate(-90 ${c} ${c})`}>
            {/* shadow under the arc, then the arc, then its gloss */}
            <Circle cx={c + 1} cy={c + 2} r={r} stroke="#000000" strokeOpacity={0.35} strokeWidth={w} fill="none"
              strokeDasharray={`${len * p} ${len}`} strokeLinecap="round" />
            <Circle cx={c} cy={c} r={r} stroke={`url(#${id}arc)`} strokeWidth={w} fill="none"
              strokeDasharray={`${len * p} ${len}`} strokeLinecap="round" />
            <Circle cx={c} cy={c} r={r - w * 0.22} stroke="#ffffff" strokeOpacity={0.35} strokeWidth={w * 0.18} fill="none"
              strokeDasharray={`${len * p * 0.96} ${len}`} strokeLinecap="round" />
          </G>
        )}
        {p > 0 && (
          <>
            <Circle cx={c + r * Math.cos(tip)} cy={c + r * Math.sin(tip)} r={w * 0.85} fill={light} opacity={0.25} />
            <Circle cx={c + r * Math.cos(tip)} cy={c + r * Math.sin(tip)} r={w * 0.32} fill="#ffffff" opacity={0.9} />
          </>
        )}
      </Svg>
      <View style={[StyleSheet.absoluteFillObject, { alignItems: 'center', justifyContent: 'center' }]} pointerEvents="none">
        {label != null && <Text style={{ color: colors.text, fontWeight: '800', fontSize: size >= 110 ? 24 : size >= 60 ? 14 : 11 }}>{label}</Text>}
        {sublabel != null && <Text style={{ color: colors.muted, fontSize: size >= 110 ? 11 : 9, fontWeight: '700' }}>{sublabel}</Text>}
      </View>
    </View>
  );
}

/**
 * The four character stats as a lit, raised diamond: each axis runs from the centre to the stat's share of the
 * highest one (at least 10, so a new character starts small), with soft rings behind for scale.
 */
export function StatRadar({ stats, size = 150, color = colors.accent }: { stats: Record<string, number>; size?: number; color?: string }) {
  const id = React.useRef(`r${uid++}`).current;
  const keys = Object.keys(stats);
  const c = size / 2;
  const R = c - 26;
  const pad = 36; // room for the side labels
  const cx = c + pad;
  const top = Math.max(10, ...Object.values(stats));
  const at = (i: number, k: number) => {
    const a = -Math.PI / 2 + (2 * Math.PI * i) / keys.length;
    return [cx + R * k * Math.cos(a), c + R * k * Math.sin(a)];
  };
  const shape = keys.map((key, i) => at(i, 0.12 + 0.88 * (stats[key] / top)).join(',')).join(' ');
  return (
    <Svg width={size + 2 * pad} height={size}>
      <Defs>
        <LinearGradient id={`${id}f`} x1="0" y1="0" x2="1" y2="1">
          <Stop offset="0" stopColor={mix(color, '#ffffff', 0.35)} stopOpacity={0.9} />
          <Stop offset="1" stopColor={mix(color, '#000000', 0.3)} stopOpacity={0.9} />
        </LinearGradient>
      </Defs>
      {[1, 0.66, 0.33].map((k) => (
        <Polygon key={k} points={keys.map((_, i) => at(i, k).join(',')).join(' ')} fill="none" stroke={colors.border} strokeWidth={1} />
      ))}
      {keys.map((_, i) => {
        const [x, y] = at(i, 1);
        return <Line key={i} x1={cx} y1={c} x2={x} y2={y} stroke={colors.border} strokeWidth={1} />;
      })}
      {/* drop shadow, body, top light */}
      <Polygon points={shape} fill="#000000" opacity={0.35} transform="translate(2,4)" />
      <Polygon points={shape} fill={`url(#${id}f)`} stroke={mix(color, '#ffffff', 0.5)} strokeWidth={1.5} />
      {keys.map((key, i) => {
        const [x, y] = at(i, 1.12);
        const side = Math.abs(x - cx) < 2 ? 'middle' : x < cx ? 'end' : 'start';
        const dy = y < c - 2 ? -2 : y > c + 2 ? 11 : 4;
        return (
          <SvgText key={key} x={x} y={y + dy} fill={colors.muted} fontSize={11} fontWeight="700" fontFamily="sans-serif" textAnchor={side}>
            {`${key} ${stats[key]}`}
          </SvgText>
        );
      })}
    </Svg>
  );
}
