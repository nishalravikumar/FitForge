/**
 * Water for one day: how much against the goal, and one-tap buttons to add a glass or a bottle (or take a glass back).
 * The total updates on screen at once and is saved on the phone.
 */
import React, { useEffect, useRef, useState } from 'react';
import { Pressable, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { Text } from '../i18n/Text';
import { t } from '../i18n';
import { api } from '../api/client';
import type { WaterDay } from '../api/types';
import { Alert } from '../utils/alert';
import { colors, font, radius, space } from '../theme';
import { Bar } from './motion';

const GLASS = 250;
const BOTTLE = 500;

/** 2000 → "2", 2450 → "2.45" */
const litres = (ml: number) => String(Math.round(ml / 10) / 100);

export function WaterCard({ date, ml, goalMl, onChange }: { date: string; ml: number; goalMl: number; onChange?: (ml: number) => void }) {
  const [shown, setShown] = useState(ml);
  // the server value wins when it changes (another day picked, a refresh)
  useEffect(() => setShown(ml), [ml, date]);
  const busy = useRef(Promise.resolve());
  const pending = useRef(0);

  const add = (delta: number) => {
    const next = Math.min(10000, Math.max(0, shown + delta));
    if (next === shown) return;
    setShown(next);
    pending.current += 1;
    // taps are saved one after another, so quick double taps all count; only the last answer updates the screen
    busy.current = busy.current.then(async () => {
      try {
        const w = await api<WaterDay>('/water', { method: 'POST', body: { date, ml: delta } });
        if (--pending.current === 0) {
          setShown(w.ml);
          onChange?.(w.ml);
        }
      } catch (e: any) {
        pending.current = Math.max(0, pending.current - 1);
        const w = await api<WaterDay>(`/water?date=${date}`).catch(() => null);
        setShown(w ? w.ml : ml);
        Alert.alert('Error', e.message);
      }
    });
  };

  const done = goalMl > 0 && shown >= goalMl;
  const glasses = Math.round(shown / GLASS);

  return (
    <View>
      <View style={{ flexDirection: 'row', alignItems: 'center', marginBottom: space.sm }}>
        <View style={{ width: 30, height: 30, borderRadius: 10, backgroundColor: colors.water + '22', alignItems: 'center', justifyContent: 'center', marginRight: 10 }}>
          <Ionicons name="water" size={16} color={colors.water} />
        </View>
        <Text style={[font.h3, { flex: 1 }]}>Water</Text>
        <Text style={{ color: done ? colors.water : colors.text, fontWeight: '800' }}>
          {t('{n} of {goal} L', { n: litres(shown), goal: litres(goalMl) })}
        </Text>
      </View>
      <Bar pct={goalMl > 0 ? Math.min(100, (shown / goalMl) * 100) : 0} height={10} color={colors.water} track={colors.card2} />
      <Text style={[font.tiny, { marginTop: 6 }]}>
        {done ? t('Water goal reached. Nice.') : t('{n} glasses · {left} ml to go', { n: glasses, left: Math.max(0, goalMl - shown) })}
      </Text>
      <View style={{ flexDirection: 'row', gap: space.sm, marginTop: space.md }}>
        <Pressable
          onPress={() => add(-GLASS)}
          disabled={shown <= 0}
          accessibilityRole="button"
          accessibilityLabel={t('Remove a glass')}
          hitSlop={6}
          style={[pill(colors.card2), { width: 44, opacity: shown <= 0 ? 0.4 : 1 }]}
        >
          <Ionicons name="remove" size={18} color={colors.text} />
        </Pressable>
        <Pressable onPress={() => add(GLASS)} accessibilityRole="button" style={[pill(colors.water + '22'), { flex: 1 }]}>
          <Ionicons name="add" size={16} color={colors.water} />
          <Text style={{ color: colors.water, fontWeight: '800', marginLeft: 4 }}>{t('Glass {ml} ml', { ml: GLASS })}</Text>
        </Pressable>
        <Pressable onPress={() => add(BOTTLE)} accessibilityRole="button" style={[pill(colors.water + '22'), { flex: 1 }]}>
          <Ionicons name="add" size={16} color={colors.water} />
          <Text style={{ color: colors.water, fontWeight: '800', marginLeft: 4 }}>{t('Bottle {ml} ml', { ml: BOTTLE })}</Text>
        </Pressable>
      </View>
    </View>
  );
}

const pill = (bg: string) => ({
  height: 40, borderRadius: radius.pill, backgroundColor: bg, flexDirection: 'row', alignItems: 'center', justifyContent: 'center',
} as const);
