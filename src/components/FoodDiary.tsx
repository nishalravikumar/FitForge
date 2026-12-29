/**
 * The food diary on Progress: a month calendar coloured by how each day went against its calorie budget, and the
 * last 7 or 30 days of calories, macros and water.
 */
import React, { useMemo, useState } from 'react';
import { Pressable, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { Text } from '../i18n/Text';
import { lang, t } from '../i18n';
import type { NutritionTrend, NutritionTrendDay } from '../api/types';
import { useFocusedQuery, useRootNav } from '../hooks/useApi';
import { colors, font, radius, space } from '../theme';
import { animateLayout } from './motion';
import { BarChart } from './Charts';
import { MacroBar } from './Ring';
import { Button, Segmented } from './ui';

const pad2 = (n: number) => String(n).padStart(2, '0');
const isoOf = (d: Date) => `${d.getFullYear()}-${pad2(d.getMonth() + 1)}-${pad2(d.getDate())}`;
const locale = () => (lang === 'en' ? undefined : lang);

type Status = 'none' | 'under' | 'on' | 'over';
/** within 10% of the budget counts as on target */
export const dayStatus = (d: NutritionTrendDay): Status =>
  !d.logged ? 'none' : d.calories < d.budget * 0.9 ? 'under' : d.calories <= d.budget * 1.1 ? 'on' : 'over';
const statusColor = (s: Status) => (s === 'on' ? colors.primary : s === 'under' ? colors.accent : s === 'over' ? colors.warning : 'transparent');
const STATUS_LABEL: Record<Status, string> = { none: 'Nothing logged', under: 'Under budget', on: 'On target', over: 'Over budget' };

/* ───────────────────────── calendar ───────────────────────── */

export function FoodCalendar() {
  const nav = useRootNav();
  const now = new Date();
  const [month, setMonth] = useState(() => new Date(now.getFullYear(), now.getMonth(), 1));
  const ym = `${month.getFullYear()}-${pad2(month.getMonth() + 1)}`;
  const daysIn = new Date(month.getFullYear(), month.getMonth() + 1, 0).getDate();
  const { data } = useFocusedQuery<NutritionTrend>(`/nutrition/trend?from=${ym}-01&to=${ym}-${pad2(daysIn)}`);
  const [picked, setPicked] = useState<string | null>(null);

  const byDay = useMemo(() => new Map((data?.days ?? []).map((d) => [d.date, d])), [data]);
  const today = isoOf(now);
  const lead = (month.getDay() + 6) % 7; // Monday first
  const cells: (number | null)[] = [...Array(lead).fill(null), ...Array.from({ length: daysIn }, (_, i) => i + 1)];
  while (cells.length % 7) cells.push(null);
  const isCurrent = ym === today.slice(0, 7);
  const weekdays = Array.from({ length: 7 }, (_, i) => new Date(2024, 0, 1 + i).toLocaleDateString(locale(), { weekday: 'narrow' }));
  const go = (delta: number) => { setPicked(null); setMonth(new Date(month.getFullYear(), month.getMonth() + delta, 1)); };

  const logged = (data?.days ?? []).filter((d) => d.logged);
  const onTarget = logged.filter((d) => dayStatus(d) === 'on').length;
  const p = picked ? byDay.get(picked) : undefined;

  return (
    <View>
      <View style={{ flexDirection: 'row', alignItems: 'center', marginBottom: space.md }}>
        <Pressable onPress={() => go(-1)} hitSlop={10} accessibilityRole="button" accessibilityLabel={t('Previous month')} style={navBtn()}>
          <Ionicons name="chevron-back" size={18} color={colors.text} />
        </Pressable>
        <Text style={[font.h3, { flex: 1, textAlign: 'center' }]}>{month.toLocaleDateString(locale(), { month: 'long', year: 'numeric' })}</Text>
        <Pressable onPress={() => go(1)} disabled={isCurrent} hitSlop={10} accessibilityRole="button" accessibilityLabel={t('Next month')} style={[navBtn(), isCurrent && { opacity: 0.3 }]}>
          <Ionicons name="chevron-forward" size={18} color={colors.text} />
        </Pressable>
      </View>
      <Text style={[font.small, { textAlign: 'center', marginTop: -space.xs, marginBottom: space.md }]}>
        {t('{n} days logged · {k} on target', { n: logged.length, k: onTarget })}
      </Text>

      <View style={{ flexDirection: 'row' }}>
        {weekdays.map((d, i) => (
          <Text key={i} style={{ flex: 1, textAlign: 'center', color: colors.faint, fontSize: 11, fontWeight: '700', marginBottom: 6 }}>{d}</Text>
        ))}
      </View>
      {Array.from({ length: cells.length / 7 }, (_, row) => (
        <View key={row} style={{ flexDirection: 'row' }}>
          {cells.slice(row * 7, row * 7 + 7).map((day, i) => {
            if (day == null) return <View key={i} style={{ flex: 1, aspectRatio: 1 }} />;
            const iso = `${ym}-${pad2(day)}`;
            const d = byDay.get(iso);
            const s = d ? dayStatus(d) : 'none';
            const future = iso > today;
            const sel = picked === iso;
            const c = statusColor(s);
            return (
              <Pressable
                key={i}
                disabled={future}
                onPress={() => { animateLayout(); setPicked(sel ? null : iso); }}
                accessibilityRole="button"
                accessibilityLabel={`${iso}: ${t(STATUS_LABEL[s])}`}
                style={{ flex: 1, aspectRatio: 1, padding: 3 }}
              >
                <View
                  style={{
                    flex: 1, borderRadius: 999, alignItems: 'center', justifyContent: 'center',
                    backgroundColor: s === 'none' ? 'transparent' : c + '40',
                    borderWidth: sel ? 2 : s !== 'none' ? 1 : iso === today ? 1.5 : 0,
                    borderColor: sel ? colors.text : s !== 'none' ? c : colors.primary,
                  }}
                >
                  <Text style={{ fontSize: 13, fontWeight: s !== 'none' || iso === today ? '800' : '500', color: future ? colors.faint : colors.text }}>{day}</Text>
                  {d && d.waterMl >= (data?.targets.waterMl ?? Infinity) && (
                    <View style={{ position: 'absolute', bottom: 3, width: 4, height: 4, borderRadius: 2, backgroundColor: colors.water }} />
                  )}
                </View>
              </Pressable>
            );
          })}
        </View>
      ))}

      <View style={{ flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'center', columnGap: space.md, rowGap: 4, marginTop: space.sm }}>
        {(['under', 'on', 'over'] as Status[]).map((s) => (
          <View key={s} style={{ flexDirection: 'row', alignItems: 'center' }}>
            <View style={{ width: 10, height: 10, borderRadius: 5, backgroundColor: statusColor(s) + '40', borderWidth: 1, borderColor: statusColor(s), marginRight: 4 }} />
            <Text style={font.tiny}>{STATUS_LABEL[s]}</Text>
          </View>
        ))}
        <View style={{ flexDirection: 'row', alignItems: 'center' }}>
          <View style={{ width: 6, height: 6, borderRadius: 3, backgroundColor: colors.water, marginRight: 4 }} />
          <Text style={font.tiny}>Water goal reached</Text>
        </View>
      </View>

      {picked && (
        <View style={{ marginTop: space.md, backgroundColor: colors.card2, borderRadius: radius.md, padding: space.md }}>
          <Text style={[font.body, { fontWeight: '800' }]}>
            {new Date(picked + 'T12:00:00').toLocaleDateString(locale(), { weekday: 'long', day: 'numeric', month: 'long' })}
          </Text>
          {p && p.logged ? (
            <>
              <Text style={{ color: statusColor(dayStatus(p)), fontWeight: '700', marginTop: 2 }}>
                {t(STATUS_LABEL[dayStatus(p)])} · {t('{n} of {b} kcal', { n: Math.round(p.calories), b: p.budget })}
              </Text>
              <Text style={[font.small, { marginTop: 2 }]}>
                {t('Protein {p} g · Carbs {c} g · Fat {f} g', { p: Math.round(p.proteinG), c: Math.round(p.carbsG), f: Math.round(p.fatG) })}
              </Text>
            </>
          ) : (
            <Text style={[font.small, { marginTop: 2 }]}>Nothing logged</Text>
          )}
          {!!p?.waterMl && <Text style={[font.small, { marginTop: 2 }]}>{t('Water {n} L', { n: Math.round(p.waterMl / 100) / 10 })}</Text>}
          <Button
            title="Open in diary"
            icon="book-outline"
            small
            variant="secondary"
            style={{ marginTop: space.sm }}
            onPress={() => nav.navigate('Tabs', { screen: 'Nutrition', params: { date: picked } })}
          />
        </View>
      )}
    </View>
  );
}

const navBtn = () => ({ width: 34, height: 34, borderRadius: 17, backgroundColor: colors.card2, alignItems: 'center', justifyContent: 'center' } as const);

/* ───────────────────────── trends ───────────────────────── */

export function NutritionTrends() {
  const [days, setDays] = useState<'7' | '30'>('7');
  const n = Number(days);
  const today = new Date();
  const from = new Date(today.getFullYear(), today.getMonth(), today.getDate() - (n - 1));
  const { data } = useFocusedQuery<NutritionTrend>(`/nutrition/trend?from=${isoOf(from)}&to=${isoOf(today)}`);
  const list = data?.days ?? [];
  const logged = list.filter((d) => d.logged);
  const avg = (k: 'calories' | 'proteinG' | 'carbsG' | 'fatG' | 'fiberG') => (logged.length ? logged.reduce((a, d) => a + d[k], 0) / logged.length : 0);
  const avgBudget = list.length ? Math.round(list.reduce((a, d) => a + d.budget, 0) / list.length) : 0;
  const drank = list.filter((d) => d.waterMl > 0);
  const avgWater = drank.length ? drank.reduce((a, d) => a + d.waterMl, 0) / drank.length : 0;
  const tg = data?.targets;

  return (
    <View>
      <Segmented
        options={[{ value: '7', label: t('{n} days', { n: 7 }) }, { value: '30', label: t('{n} days', { n: 30 }) }]}
        value={days}
        onChange={(v) => { animateLayout(); setDays(v); }}
      />
      <View style={{ height: space.md }} />
      <BarChart
        data={list.map((d, i) => ({
          label: n <= 7
            ? new Date(d.date + 'T12:00:00').toLocaleDateString(locale(), { weekday: 'narrow' })
            : (i % 5 === 0 || i === list.length - 1) ? String(Number(d.date.slice(8))) : '',
          value: Math.round(d.calories),
          highlight: i === list.length - 1,
        }))}
        target={avgBudget}
        color={colors.calories + 'AA'}
        emptyText="Log meals to see your trends here."
      />
      {logged.length > 0 && tg && (
        <>
          <Text style={[font.tiny, { marginTop: space.sm }]}>Dashed line = average daily budget</Text>
          <View style={{ flexDirection: 'row', gap: space.sm, marginVertical: space.md }}>
            <Tile value={Math.round(avg('calories')).toLocaleString()} label={t('avg kcal / day')} color={colors.calories} />
            <Tile value={`${logged.length}/${list.length}`} label={t('days logged')} color={colors.accent} />
            <Tile value={logged.filter((d) => dayStatus(d) === 'on').length} label={t('on target')} color={colors.primary} />
          </View>
          <Text style={[font.small, { marginBottom: space.sm }]}>Average on the days you logged</Text>
          <MacroBar label="Protein" value={avg('proteinG')} target={tg.proteinG} color={colors.protein} />
          <MacroBar label="Carbs" value={avg('carbsG')} target={tg.carbsG} color={colors.carbs} />
          <MacroBar label="Fat" value={avg('fatG')} target={tg.fatG} color={colors.fat} />
          <MacroBar label="Fibre" value={avg('fiberG')} target={tg.fiberG} color={colors.fiber} />
        </>
      )}
      {tg && drank.length > 0 && (
        <>
          <MacroBar label="Water" value={avgWater} target={tg.waterMl} color={colors.water} unit="ml" />
          <Text style={font.tiny}>{t('Water goal reached on {k} of {n} days', { k: list.filter((d) => d.waterMl >= tg.waterMl).length, n: list.length })}</Text>
        </>
      )}
    </View>
  );
}

function Tile({ value, label, color }: { value: string | number; label: string; color: string }) {
  return (
    <View style={{ flex: 1, backgroundColor: color + '18', borderRadius: radius.md, paddingVertical: space.sm, alignItems: 'center' }}>
      <Text style={{ color, fontSize: 18, fontWeight: '800' }}>{value}</Text>
      <Text style={[font.tiny, { color: colors.muted, textAlign: 'center' }]}>{label}</Text>
    </View>
  );
}
