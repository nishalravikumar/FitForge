import React from 'react';
import { Image, ImageSourcePropType, View } from 'react-native';
import { Text } from '../i18n/Text';
import { colors, recoveryColor } from '../theme';
import { growthColor } from './Gauge3D';

/**
 * Front + back anatomy chart, rendered from the TalktoFit 3D body (MIT; assets/anatomy, made with ttf/AnatomyMaker.tsx):
 * a clay body, one see-through layer per muscle that is tinted when it is worked, then shadows and highlights on top
 * so a highlighted muscle keeps its real shape and shading.
 */
const BASE = require('../../assets/anatomy/base.png');
const SHADE = require('../../assets/anatomy/shade.png');
const SHINE = require('../../assets/anatomy/shine.png');
const LAYER: Record<string, ImageSourcePropType> = {
  CHEST: require('../../assets/anatomy/chest.png'),
  SHOULDERS: require('../../assets/anatomy/shoulders.png'),
  BICEPS: require('../../assets/anatomy/biceps.png'),
  TRICEPS: require('../../assets/anatomy/triceps.png'),
  FOREARMS: require('../../assets/anatomy/forearms.png'),
  TRAPS: require('../../assets/anatomy/traps.png'),
  UPPER_BACK: require('../../assets/anatomy/upper_back.png'),
  LATS: require('../../assets/anatomy/lats.png'),
  LOWER_BACK: require('../../assets/anatomy/lower_back.png'),
  ABS: require('../../assets/anatomy/abs.png'),
  OBLIQUES: require('../../assets/anatomy/obliques.png'),
  GLUTES: require('../../assets/anatomy/glutes.png'),
  QUADS: require('../../assets/anatomy/quads.png'),
  HAMSTRINGS: require('../../assets/anatomy/hamstrings.png'),
  CALVES: require('../../assets/anatomy/calves.png'),
};
/** the layers are 960 x 860: front view on the left half, back view on the right */
const RATIO = 860 / 960;

/**
 * - primary / secondary: highlight worked muscles (red / orange)
 * - heat: muscle -> recovery % (colours green..red); muscles not in the map stay plain
 */
export function MuscleMap({
  primary = [], secondary = [], heat, growth, width = 220, labels = true,
}: {
  primary?: string[]; secondary?: string[]; heat?: Record<string, number>;
  /** muscle -> development 0..1 (blue -> violet -> gold); untrained muscles stay plain */
  growth?: Record<string, number>; width?: number; labels?: boolean;
}) {
  const colorFor = (m: string): { fill: string; opacity: number } | null => {
    if (growth) {
      const v = growth[m] ?? 0;
      return v <= 0 ? null : { fill: growthColor(v), opacity: 0.45 + 0.45 * Math.min(1, v) };
    }
    if (heat) {
      const v = heat[m];
      return v == null ? null : { fill: recoveryColor(v), opacity: 0.8 };
    }
    if (primary.includes(m)) return { fill: colors.musclePrimary, opacity: 0.9 };
    if (secondary.includes(m)) return { fill: colors.muscleSecondary, opacity: 0.75 };
    return null;
  };
  const height = width * RATIO;
  const fill = { position: 'absolute' as const, left: 0, top: 0, width, height };
  const lit = Object.keys(LAYER).flatMap((m) => {
    const c = colorFor(m);
    return c ? [{ m, ...c }] : [];
  });
  const label = lit.length ? `Muscles: ${lit.map((l) => l.m.toLowerCase().replace('_', ' ')).join(', ')}` : 'Body chart';
  return (
    <View style={{ alignItems: 'center' }}>
      <View style={{ width, height }} accessible accessibilityLabel={label}>
        <Image source={BASE} style={fill} resizeMode="stretch" />
        {lit.map((l) => (
          <Image key={l.m} source={LAYER[l.m]} style={[fill, { tintColor: l.fill, opacity: l.opacity }]} resizeMode="stretch" />
        ))}
        <Image source={SHADE} style={fill} resizeMode="stretch" />
        <Image source={SHINE} style={fill} resizeMode="stretch" />
      </View>
      {labels && (
        <View style={{ flexDirection: 'row', width }}>
          <Text style={{ flex: 1, textAlign: 'center', color: colors.muted, fontSize: 11, fontWeight: '700' }}>FRONT</Text>
          <Text style={{ flex: 1, textAlign: 'center', color: colors.muted, fontSize: 11, fontWeight: '700' }}>BACK</Text>
        </View>
      )}
    </View>
  );
}

export function MuscleLegend({ mode }: { mode: 'worked' | 'recovery' | 'growth' }) {
  const items =
    mode === 'worked'
      ? [{ c: colors.musclePrimary, t: 'Primary' }, { c: colors.muscleSecondary, t: 'Secondary' }]
      : mode === 'growth'
        ? [{ c: growthColor(0.1), t: 'Starting' }, { c: growthColor(0.5), t: 'Growing' }, { c: growthColor(1), t: 'Developed' }]
        : [{ c: recoveryColor(95), t: 'Fresh' }, { c: recoveryColor(55), t: 'Recovering' }, { c: recoveryColor(10), t: 'Fatigued' }];
  return (
    <View style={{ flexDirection: 'row', justifyContent: 'center', gap: 14, marginTop: 6 }}>
      {items.map((i) => (
        <View key={i.t} style={{ flexDirection: 'row', alignItems: 'center' }}>
          <View style={{ width: 10, height: 10, borderRadius: 5, backgroundColor: i.c, marginRight: 5 }} />
          <Text style={{ color: colors.muted, fontSize: 12 }}>{i.t}</Text>
        </View>
      ))}
    </View>
  );
}
