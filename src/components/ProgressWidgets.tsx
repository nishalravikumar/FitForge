/**
 * The richer Progress sections: a month calendar of workout days, a body-weight trend and a muscle-balance report.
 */
import React, { useMemo, useState } from 'react';
import { Pressable, View } from 'react-native';
import Svg, { Circle, Defs, Line, LinearGradient, Path, Rect, Stop, Text as SvgText } from 'react-native-svg';
import { Ionicons } from '@expo/vector-icons';
import { Text } from '../i18n/Text';
import { lang, t } from '../i18n';
import type { WeightPoint, WorkoutStats, WorkoutSummary } from '../api/types';
import { useFocusedQuery, useRootNav } from '../hooks/useApi';
import { colors, font, muscleLabels, radius, recoveryColor, space } from '../theme';
import { fmtW, wNum, wUnit } from '../utils/units';
import { MuscleMap } from './MuscleMap';
import { animateLayout, Bar } from './motion';

const pad2 = (n: number) => String(n).padStart(2, '0');
const isoOf = (d: Date) => `${d.getFullYear()}-${pad2(d.getMonth() + 1)}-${pad2(d.getDate())}`;
const locale = () => (lang === 'en' ? undefined : lang);

/* ───────────────────────── Workout calendar ───────────────────────── */

/** A month grid (Monday first): workout days filled, today ringed; tap a day to see what was done. */
export function WorkoutCalendar({ weeklyTarget, thisWeek }: { weeklyTarget?: number; thisWeek: number }) {
  const nav = useRootNav();
  const now = new Date();
  const [month, setMonth] = useState(() => new Date(now.getFullYear(), now.getMonth(), 1));
  const ym = `${month.getFullYear()}-${pad2(month.getMonth() + 1)}`;
  const { data } = useFocusedQuery<WorkoutSummary[]>(`/workouts/month?m=${ym}`);
  const [picked, setPicked] = useState<string | null>(null);

  const byDay = useMemo(() => {
    const m = new Map<string, WorkoutSummary[]>();
    for (const w of data ?? []) {
      const d = isoOf(new Date(w.startedAt));
      if (d.startsWith(ym)) m.set(d, [...(m.get(d) ?? []), w]);
    }
    return m;
  }, [data, ym]);

  const today = isoOf(now);
  const daysIn = new Date(month.getFullYear(), month.getMonth() + 1, 0).getDate();
  const lead = (month.getDay() + 6) % 7; // blanks before the 1st, Monday first
  const cells: (number | null)[] = [...Array(lead).fill(null), ...Array.from({ length: daysIn }, (_, i) => i + 1)];
  while (cells.length % 7) cells.push(null);
  const isCurrent = ym === today.slice(0, 7);
  const atFuture = month > now;
  const total = data?.filter((w) => isoOf(new Date(w.startedAt)).startsWith(ym)).length ?? 0;
  const activeDays = byDay.size;
  const minutes = (data ?? []).reduce((a, w) => a + w.durationMin, 0);
  // weekday letters from the phone's language, Monday first (2024-01-01 was a Monday)
  const weekdays = Array.from({ length: 7 }, (_, i) => new Date(2024, 0, 1 + i).toLocaleDateString(locale(), { weekday: 'narrow' }));
  const go = (delta: number) => { setPicked(null); setMonth(new Date(month.getFullYear(), month.getMonth() + delta, 1)); };
  const pickedList = picked ? byDay.get(picked) ?? [] : [];

  return (
    <View>
      {/* month switcher */}
      <View style={{ flexDirection: 'row', alignItems: 'center', marginBottom: space.md }}>
        <Pressable onPress={() => go(-1)} hitSlop={10} accessibilityRole="button" accessibilityLabel={t('Previous month')} style={navBtn()}>
          <Ionicons name="chevron-back" size={18} color={colors.text} />
        </Pressable>
        <Text style={[font.h3, { flex: 1, textAlign: 'center' }]}>
          {month.toLocaleDateString(locale(), { month: 'long', year: 'numeric' })}
        </Text>
        <Pressable onPress={() => go(1)} disabled={isCurrent || atFuture} hitSlop={10} accessibilityRole="button" accessibilityLabel={t('Next month')} style={[navBtn(), (isCurrent || atFuture) && { opacity: 0.3 }]}>
          <Ionicons name="chevron-forward" size={18} color={colors.text} />
        </Pressable>
      </View>

      {/* the month in numbers */}
      {/* one quiet line: the big tiles at the top of Progress already show the totals */}
      <Text style={[font.small, { textAlign: 'center', marginTop: -space.xs, marginBottom: space.md }]}>
        {total} {t('workouts')} · {activeDays} {t('active days')} · {minutes >= 60 ? `${Math.round(minutes / 6) / 10}h` : `${minutes}m`} {t('time trained')}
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
            const done = byDay.get(iso);
            const isToday = iso === today;
            const future = iso > today;
            const sel = picked === iso;
            return (
              <Pressable
                key={i}
                onPress={() => { if (!done) return; animateLayout(); setPicked(sel ? null : iso); }}
                disabled={!done}
                accessibilityRole={done ? 'button' : undefined}
                accessibilityLabel={done ? `${iso}: ${t('{n} workouts', { n: done.length })}` : iso}
                style={{ flex: 1, aspectRatio: 1, padding: 3 }}
              >
                <View
                  style={{
                    flex: 1, borderRadius: 999, alignItems: 'center', justifyContent: 'center',
                    backgroundColor: done ? (sel ? colors.text : colors.primary) : 'transparent',
                    borderWidth: isToday && !done ? 1.5 : 0, borderColor: colors.primary,
                  }}
                >
                  <Text style={{ fontSize: 13, fontWeight: done || isToday ? '800' : '500', color: done ? colors.primaryText : future ? colors.faint : colors.text }}>{day}</Text>
                  {done && done.length > 1 && <View style={{ position: 'absolute', bottom: 3, width: 4, height: 4, borderRadius: 2, backgroundColor: colors.primaryText }} />}
                </View>
              </Pressable>
            );
          })}
        </View>
      ))}

      {/* the tapped day */}
      {pickedList.length > 0 && (
        <View style={{ marginTop: space.sm, backgroundColor: colors.card2, borderRadius: radius.md, padding: space.sm }}>
          {pickedList.map((w) => (
            <Pressable key={w.id} onPress={() => nav.navigate('WorkoutDetail', { id: w.id })} style={{ flexDirection: 'row', alignItems: 'center', paddingVertical: 6 }}>
              <Ionicons name="barbell" size={16} color={colors.primary} style={{ marginRight: 8 }} />
              <View style={{ flex: 1 }}>
                <Text style={[font.body, { fontWeight: '700' }]} numberOfLines={1}>{w.name}</Text>
                <Text style={font.tiny}>{t('{m} min · {s} sets', { m: w.durationMin, s: w.setCount })}</Text>
              </View>
              <Ionicons name="chevron-forward" size={16} color={colors.faint} />
            </Pressable>
          ))}
        </View>
      )}

      {/* this week against the target */}
      {isCurrent && !!weeklyTarget && (
        <View style={{ marginTop: space.md }}>
          <View style={{ flexDirection: 'row', justifyContent: 'space-between', marginBottom: 6 }}>
            <Text style={font.small}>This week</Text>
            <Text style={[font.small, { color: thisWeek >= weeklyTarget ? colors.primary : colors.text, fontWeight: '700' }]}>
              {t('{n} of {target} workouts', { n: thisWeek, target: weeklyTarget })}
            </Text>
          </View>
          <View style={{ flexDirection: 'row', gap: 4 }}>
            {Array.from({ length: weeklyTarget }, (_, i) => (
              <View key={i} style={{ flex: 1, height: 6, borderRadius: 3, backgroundColor: i < thisWeek ? colors.primary : colors.card2 }} />
            ))}
          </View>
        </View>
      )}
    </View>
  );
}

// a function, not a constant: colours change with light/dark mode
const navBtn = () => ({ width: 34, height: 34, borderRadius: 17, backgroundColor: colors.card2, alignItems: 'center', justifyContent: 'center' } as const);

function MiniStat({ value, label, color }: { value: string | number; label: string; color: string }) {
  return (
    <View style={{ flex: 1, backgroundColor: color + '18', borderRadius: radius.md, paddingVertical: space.sm, alignItems: 'center' }}>
      <Text style={{ color, fontSize: 20, fontWeight: '800' }}>{value}</Text>
      <Text style={[font.tiny, { color: colors.muted }]}>{label}</Text>
    </View>
  );
}

/* ───────────────────────── Weight trend ───────────────────────── */

type Range = '1M' | '3M' | '6M' | 'ALL';
const RANGE_DAYS: Record<Range, number> = { '1M': 31, '3M': 92, '6M': 183, ALL: 100000 };

/**
 * Body weight over time: points placed by their real dates (so regular logging reads as a smooth line and gaps
 * show as gaps), a shaded area, a 7-day average, and the goal as a dashed line.
 */
export function WeightTrend({ points, goalKg, width }: { points: WeightPoint[]; goalKg?: number | null; width: number }) {
  const [range, setRange] = useState<Range>('3M');
  const now = Date.now();
  const day = 86400000;
  const shown = points.filter((p) => now - new Date(p.date + 'T12:00:00').getTime() <= RANGE_DAYS[range] * day);
  const pts = shown.length >= 2 ? shown : points.slice(-2);

  // logging habit: how many of the last 14 days have a weight
  const last14 = new Set(points.map((p) => p.date));
  let logged14 = 0;
  for (let i = 0; i < 14; i++) if (last14.has(isoOf(new Date(now - i * day)))) logged14++;

  const first = pts[0];
  const last = pts[pts.length - 1];
  const change = first && last ? last.weightKg - first.weightKg : 0;
  const spanDays = first && last ? Math.max(1, (new Date(last.date).getTime() - new Date(first.date).getTime()) / day) : 1;
  const perWeek = (change / spanDays) * 7;

  return (
    <View>
      <View style={{ flexDirection: 'row', gap: space.sm, marginBottom: space.md }}>
        <MiniStat value={last ? fmtW(last.weightKg) : '–'} label="current" color={colors.primary} />
        <MiniStat value={pts.length >= 2 ? `${change > 0 ? '+' : ''}${fmtW(change)}` : '–'} label="change" color={change <= 0 ? colors.accent : colors.warning} />
        <MiniStat value={`${logged14}/14`} label="days logged" color={colors.fiber} />
      </View>

      {pts.length >= 2 ? (
        <>
          <WeightChart pts={pts} goalKg={goalKg ?? undefined} width={width} />
          <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginTop: space.sm }}>
            <View style={{ flexDirection: 'row', gap: 4 }}>
              {(['1M', '3M', '6M', 'ALL'] as Range[]).map((r) => (
                <Pressable key={r} onPress={() => setRange(r)} accessibilityRole="button" accessibilityState={{ selected: range === r }}
                  style={{ paddingHorizontal: 10, paddingVertical: 5, borderRadius: radius.sm, backgroundColor: range === r ? colors.primary : colors.card2 }}>
                  <Text style={{ fontSize: 12, fontWeight: '800', color: range === r ? colors.primaryText : colors.muted }}>{r === 'ALL' ? t('All') : r}</Text>
                </Pressable>
              ))}
            </View>
            {Math.abs(perWeek) >= 0.05 && spanDays >= 7 && (
              <Text style={font.tiny}>{t('{w} per week', { w: `${perWeek > 0 ? '+' : ''}${fmtW(perWeek)}` })}</Text>
            )}
          </View>
          <View style={{ flexDirection: 'row', gap: space.md, marginTop: space.sm }}>
            <Legend color={colors.primary} label="Weigh-ins" />
            <Legend color={colors.accent} label="7-day average" />
            {!!goalKg && <Legend color={colors.warning} label="Goal" dashed />}
          </View>
        </>
      ) : (
        <View style={{ alignItems: 'center', paddingVertical: space.lg, backgroundColor: colors.card2, borderRadius: radius.md }}>
          <Ionicons name="trending-down-outline" size={28} color={colors.faint} />
          <Text style={[font.small, { marginTop: 6, textAlign: 'center', paddingHorizontal: space.lg }]}>
            Log your weight a few times a week to see your trend.
          </Text>
        </View>
      )}
    </View>
  );
}

function Legend({ color, label, dashed }: { color: string; label: string; dashed?: boolean }) {
  return (
    <View style={{ flexDirection: 'row', alignItems: 'center' }}>
      <View style={{ width: 14, height: 0, borderTopWidth: 2.5, borderColor: color, borderStyle: dashed ? 'dashed' : 'solid', marginRight: 5 }} />
      <Text style={font.tiny}>{label}</Text>
    </View>
  );
}

function WeightChart({ pts, goalKg, width }: { pts: WeightPoint[]; goalKg?: number; width: number }) {
  const height = 170;
  const L = 36, R = 10, T = 12, B = 22;
  const w = width - L - R;
  const h = height - T - B;
  const time = (p: WeightPoint) => new Date(p.date + 'T12:00:00').getTime();
  const t0 = time(pts[0]);
  const t1 = Math.max(t0 + 1, time(pts[pts.length - 1]));
  const vals = pts.map((p) => wNum(p.weightKg));
  const goal = goalKg ? wNum(goalKg) : undefined;
  // keep the goal in view only when it is reasonably close, so it doesn't flatten the line
  const spanAll = [...vals, ...(goal != null && Math.abs(goal - vals[vals.length - 1]) < 15 ? [goal] : [])];
  let lo = Math.min(...spanAll), hi = Math.max(...spanAll);
  const padV = Math.max(0.5, (hi - lo) * 0.15);
  lo -= padV; hi += padV;
  const x = (p: WeightPoint) => L + ((time(p) - t0) / (t1 - t0)) * w;
  const y = (v: number) => T + h - ((v - lo) / (hi - lo)) * h;

  // a gently curved line through the points
  const xy = pts.map((p, i) => [x(p), y(vals[i])] as const);
  let line = `M${xy[0][0]},${xy[0][1]}`;
  for (let i = 1; i < xy.length; i++) {
    const [px, py] = xy[i - 1];
    const [cx, cy] = xy[i];
    const mx = (px + cx) / 2;
    line += ` C${mx},${py} ${mx},${cy} ${cx},${cy}`;
  }
  const area = `${line} L${xy[xy.length - 1][0]},${T + h} L${xy[0][0]},${T + h} Z`;

  // 7-day moving average (by date)
  const avg = pts.map((p, i) => {
    const tt = time(p);
    const win = pts.filter((q) => time(q) <= tt && tt - time(q) < 7 * 86400000);
    return [x(p), y(win.reduce((a, q) => a + wNum(q.weightKg), 0) / win.length)] as const;
  });
  const avgPath = avg.map(([ax, ay], i) => `${i ? 'L' : 'M'}${ax},${ay}`).join(' ');
  const ticks = [hi - padV, (hi + lo) / 2, lo + padV];
  const fmtDate = (p: WeightPoint) => new Date(p.date + 'T12:00:00').toLocaleDateString(locale(), { day: 'numeric', month: 'short' });
  const lastXY = xy[xy.length - 1];

  return (
    <Svg width={width} height={height}>
      <Defs>
        <LinearGradient id="wArea" x1="0" y1="0" x2="0" y2="1">
          <Stop offset="0" stopColor={colors.primary} stopOpacity={0.35} />
          <Stop offset="1" stopColor={colors.primary} stopOpacity={0} />
        </LinearGradient>
      </Defs>
      {ticks.map((v, i) => (
        <React.Fragment key={i}>
          <Line x1={L} x2={width - R} y1={y(v)} y2={y(v)} stroke={colors.border} strokeWidth={1} strokeDasharray="2,4" />
          <SvgText x={L - 6} y={y(v) + 3} fontSize={10} fill={colors.muted} textAnchor="end">{v.toFixed(1)}</SvgText>
        </React.Fragment>
      ))}
      {goal != null && goal > lo && goal < hi && (
        <>
          <Line x1={L} x2={width - R} y1={y(goal)} y2={y(goal)} stroke={colors.warning} strokeWidth={1.5} strokeDasharray="6,4" />
          <SvgText x={width - R} y={y(goal) - 4} fontSize={10} fill={colors.warning} textAnchor="end" fontWeight="bold">{t('Goal')}</SvgText>
        </>
      )}
      <Path d={area} fill="url(#wArea)" />
      {pts.length >= 4 && <Path d={avgPath} fill="none" stroke={colors.accent} strokeWidth={1.5} strokeOpacity={0.9} />}
      <Path d={line} fill="none" stroke={colors.primary} strokeWidth={2.5} strokeLinejoin="round" strokeLinecap="round" />
      {pts.length <= 45 && xy.map(([cx, cy], i) => <Circle key={i} cx={cx} cy={cy} r={2.5} fill={colors.card} stroke={colors.primary} strokeWidth={1.5} />)}
      <Circle cx={lastXY[0]} cy={lastXY[1]} r={5} fill={colors.primary} stroke={colors.card} strokeWidth={2} />
      <SvgText x={L} y={height - 5} fontSize={10} fill={colors.muted}>{fmtDate(pts[0])}</SvgText>
      <SvgText x={width - R} y={height - 5} fontSize={10} fill={colors.muted} textAnchor="end">{`${fmtDate(pts[pts.length - 1])} · ${wUnit()}`}</SvgText>
    </Svg>
  );
}

/* ───────────────────────── Muscle balance ───────────────────────── */

const REGIONS: { key: string; title: string; icon: keyof typeof Ionicons.glyphMap; color: string; muscles: string[] }[] = [
  { key: 'upper', title: 'Upper body', icon: 'body-outline', color: '#6EA8FF', muscles: ['CHEST', 'UPPER_BACK', 'LATS', 'SHOULDERS', 'TRAPS', 'BICEPS', 'TRICEPS', 'FOREARMS'] },
  { key: 'core', title: 'Core', icon: 'ellipse-outline', color: '#A78BFA', muscles: ['ABS', 'OBLIQUES', 'LOWER_BACK'] },
  { key: 'lower', title: 'Lower body', icon: 'walk-outline', color: '#FF7A59', muscles: ['QUADS', 'HAMSTRINGS', 'GLUTES', 'CALVES', 'ADDUCTORS', 'ABDUCTORS'] },
];

/** Sets per muscle over the last 30 days: heat map, a balance score, the upper/core/lower split and per-region bars. */
export function MuscleBalance({ muscleSets }: { muscleSets: WorkoutStats['muscleSetsLast30Days'] }) {
  const [region, setRegion] = useState<string | null>(null);
  const maxSets = Math.max(1, ...muscleSets.map((m) => m.sets));
  const heat = Object.fromEntries(muscleSets.map((m) => [m.muscle, Math.round((m.sets / maxSets) * 100)]));
  const total = muscleSets.reduce((a, m) => a + m.sets, 0);
  const sorted = [...muscleSets].sort((a, b) => b.sets - a.sets);
  const top = sorted.filter((m) => m.sets > 0).slice(0, 3);
  const weak = sorted.filter((m) => m.sets < maxSets * 0.25).reverse().slice(0, 4);

  // balance score: 100 when every muscle gets the same work, lower as the spread grows (coefficient of variation)
  // every muscle counts (untrained ones as 0), and too few sets says so instead of giving a misleading score
  const all = Object.keys(muscleLabels).map((k) => muscleSets.find((m) => m.muscle === k)?.sets ?? 0);
  const n = all.length;
  const mean = all.reduce((a, v) => a + v, 0) / n;
  const sd = Math.sqrt(all.reduce((a, v) => a + (v - mean) ** 2, 0) / n);
  const enough = total >= 12;
  const score = !enough ? 0 : Math.max(0, Math.min(100, Math.round(100 - (sd / Math.max(0.1, mean)) * 50)));
  const scoreColor = enough ? recoveryColor(score) : colors.faint;
  const scoreWord = !enough ? 'Not enough data yet' : score >= 80 ? 'Well balanced' : score >= 60 ? 'Fairly balanced' : score >= 40 ? 'Uneven' : 'Very uneven';

  const regionSets = REGIONS.map((r) => ({ ...r, sets: muscleSets.filter((m) => r.muscles.includes(m.muscle)).reduce((a, m) => a + m.sets, 0) }));
  const regionTotal = Math.max(1, regionSets.reduce((a, r) => a + r.sets, 0));
  const listed = region ? muscleSets.filter((m) => REGIONS.find((r) => r.key === region)!.muscles.includes(m.muscle)) : muscleSets;

  return (
    <View>
      {/* score + heat map side by side */}
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: space.md }}>
        <ScoreRing value={score} color={scoreColor} empty={!enough} />
        <View style={{ flex: 1 }}>
          <Text style={[font.h3, { color: scoreColor }]}>{scoreWord}</Text>
          <Text style={font.small}>{t('{n} sets in the last 30 days', { n: Math.round(total) })}</Text>
        </View>
      </View>

      <View style={{ marginTop: space.md, backgroundColor: colors.card2, borderRadius: radius.lg, paddingVertical: space.md, alignItems: 'center' }}>
        <MuscleMap heat={heat} width={280} labels={false} />
        {/* colour scale */}
        <View style={{ width: 220, marginTop: space.sm }}>
          <Svg width={220} height={8}>
            <Defs>
              <LinearGradient id="heatScale" x1="0" y1="0" x2="1" y2="0">
                <Stop offset="0" stopColor={recoveryColor(5)} />
                <Stop offset="0.35" stopColor={recoveryColor(50)} />
                <Stop offset="0.7" stopColor={recoveryColor(70)} />
                <Stop offset="1" stopColor={recoveryColor(95)} />
              </LinearGradient>
            </Defs>
            <Rect x={0} y={0} width={220} height={8} rx={4} fill="url(#heatScale)" />
          </Svg>
          <View style={{ flexDirection: 'row', justifyContent: 'space-between', marginTop: 3 }}>
            <Text style={font.tiny}>Trained least</Text>
            <Text style={font.tiny}>Trained most</Text>
          </View>
        </View>
      </View>

      {/* upper / core / lower split */}
      <Text style={[font.small, { color: colors.text, fontWeight: '700', marginTop: space.lg, marginBottom: 6 }]}>Where your sets went</Text>
      <View style={{ flexDirection: 'row', height: 12, borderRadius: 6, overflow: 'hidden', backgroundColor: colors.card2 }}>
        {regionSets.map((r) => r.sets > 0 && <View key={r.key} style={{ flex: r.sets, backgroundColor: r.color }} />)}
      </View>
      <View style={{ flexDirection: 'row', gap: space.sm, marginTop: space.sm }}>
        {regionSets.map((r) => {
          const on = region === r.key;
          return (
            <Pressable key={r.key} onPress={() => { animateLayout(); setRegion(on ? null : r.key); }} accessibilityRole="button" accessibilityState={{ selected: on }}
              style={{ flex: 1, borderRadius: radius.md, padding: space.sm, backgroundColor: on ? r.color + '30' : colors.card2, borderWidth: 1, borderColor: on ? r.color : 'transparent' }}>
              <View style={{ flexDirection: 'row', alignItems: 'center' }}>
                <View style={{ width: 8, height: 8, borderRadius: 4, backgroundColor: r.color, marginRight: 5 }} />
                <Text style={[font.tiny, { color: colors.text, fontWeight: '700' }]} numberOfLines={1}>{r.title}</Text>
              </View>
              <Text style={{ color: r.color, fontSize: 18, fontWeight: '800', marginTop: 2 }}>{Math.round((r.sets / regionTotal) * 100)}%</Text>
              <Text style={font.tiny}>{t('{n} sets', { n: Math.round(r.sets) })}</Text>
            </Pressable>
          );
        })}
      </View>

      {/* strongest and weakest */}
      {top.length > 0 && (
        <View style={{ marginTop: space.lg, gap: space.sm }}>
          <ChipRow icon="trophy-outline" color={colors.primary} title="Most trained" items={top.map((m) => `${m.displayName} · ${Math.round(m.sets)}`)} />
          {weak.length > 0 && <ChipRow icon="alert-circle-outline" color={colors.warning} title="Needs work" items={weak.map((m) => `${m.displayName} · ${Math.round(m.sets)}`)} />}
        </View>
      )}

      {/* per-muscle bars */}
      <View style={{ marginTop: space.lg }}>
        <Text style={[font.small, { color: colors.text, fontWeight: '700', marginBottom: 4 }]}>
          {region ? t(REGIONS.find((r) => r.key === region)!.title) : t('All muscles')}
        </Text>
        {[...listed].sort((a, b) => b.sets - a.sets).map((m, i) => {
          const pct = (m.sets / maxSets) * 100;
          const c = recoveryColor(pct);
          return (
            <View key={m.muscle} style={{ flexDirection: 'row', alignItems: 'center', paddingVertical: 5 }}>
              <Text style={{ color: colors.text, width: 92, fontSize: 13 }} numberOfLines={1}>{m.displayName}</Text>
              {/* the bars grow in one after another */}
              <Bar pct={Math.max(pct, m.sets > 0 ? 4 : 0)} height={10} color={c} track={colors.card2} style={{ flex: 1 }} delay={Math.min(i, 10) * 40} />
              <Text style={{ color: m.sets === 0 ? colors.danger : colors.muted, width: 40, textAlign: 'right', fontSize: 12, fontWeight: '700' }}>{Math.round(m.sets)}</Text>
            </View>
          );
        })}
      </View>
      {weak.length > 0 && (
        <View style={{ flexDirection: 'row', marginTop: space.md, backgroundColor: colors.warning + '18', borderRadius: radius.md, padding: space.sm }}>
          <Ionicons name="bulb-outline" size={16} color={colors.warning} style={{ marginRight: 6, marginTop: 1 }} />
          <Text style={[font.small, { flex: 1, color: colors.text }]}>Your smart suggestions will prioritise the muscles that need work.</Text>
        </View>
      )}
    </View>
  );
}

function ScoreRing({ value, color, empty }: { value: number; color: string; empty?: boolean }) {
  const size = 76, stroke = 8, r = (size - stroke) / 2, c = 2 * Math.PI * r;
  return (
    <View style={{ width: size, height: size, alignItems: 'center', justifyContent: 'center' }}>
      <Svg width={size} height={size} style={{ position: 'absolute' }}>
        <Circle cx={size / 2} cy={size / 2} r={r} stroke={colors.card2} strokeWidth={stroke} fill="none" />
        <Circle cx={size / 2} cy={size / 2} r={r} stroke={color} strokeWidth={stroke} fill="none" strokeLinecap="round"
          strokeDasharray={`${(value / 100) * c},${c}`} transform={`rotate(-90 ${size / 2} ${size / 2})`} />
      </Svg>
      <Text style={{ color: colors.text, fontSize: 20, fontWeight: '800' }}>{empty ? '–' : value}</Text>
      <Text style={{ color: colors.muted, fontSize: 9, fontWeight: '700', marginTop: -2 }}>/ 100</Text>
    </View>
  );
}

function ChipRow({ icon, color, title, items }: { icon: keyof typeof Ionicons.glyphMap; color: string; title: string; items: string[] }) {
  return (
    <View>
      <View style={{ flexDirection: 'row', alignItems: 'center', marginBottom: 4 }}>
        <Ionicons name={icon} size={14} color={color} style={{ marginRight: 5 }} />
        <Text style={[font.tiny, { color, fontWeight: '800' }]}>{t(title).toUpperCase()}</Text>
      </View>
      <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 6 }}>
        {items.map((s) => (
          <View key={s} style={{ backgroundColor: color + '22', borderRadius: 999, paddingHorizontal: 10, paddingVertical: 4 }}>
            <Text style={{ color: colors.text, fontSize: 12, fontWeight: '600' }}>{s}</Text>
          </View>
        ))}
      </View>
    </View>
  );
}
