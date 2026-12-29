import React, { useEffect, useRef, useState } from 'react';
import { useNavigation, useRoute, type RouteProp } from '@react-navigation/native';
import { Pressable, RefreshControl, ScrollView, View } from 'react-native';
import { Text } from '../i18n/Text';
import { Alert } from '../utils/alert';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Ionicons } from '@expo/vector-icons';
import { api, isoDate } from '../api/client';
import type { ActivityDay, DayCalories, DayNutrition, FoodEntry, Meal } from '../api/types';
import type { TabParamList } from '../navigation';
import { WaterCard } from '../components/WaterCard';
import { t } from '../i18n';
import { useFocusedQuery, useRootNav } from '../hooks/useApi';
import { Button, Card, ErrorBanner, Loading, MoreToggle, SectionLabel, styles } from '../components/ui';
import { MacroBar, Ring } from '../components/Ring';
import { BarChart } from '../components/Charts';
import { colors, font, space } from '../theme';
import { animateLayout, Stagger } from '../components/motion';

const MEALS: { key: Meal; label: string; icon: keyof typeof Ionicons.glyphMap }[] = [
  { key: 'BREAKFAST', label: 'Breakfast', icon: 'sunny-outline' },
  { key: 'LUNCH', label: 'Lunch', icon: 'restaurant-outline' },
  { key: 'SNACK', label: 'Snacks', icon: 'cafe-outline' },
  { key: 'DINNER', label: 'Dinner', icon: 'moon-outline' },
];

const STATUS_COLOR: Record<string, string> = { LOW: colors.danger, OK: colors.muted, ON_TRACK: colors.primary, OVER: colors.warning };
const STATUS_LABEL: Record<string, string> = { LOW: 'Behind', OK: 'On pace', ON_TRACK: 'Done', OVER: 'Over' };

export default function NutritionScreen() {
  const nav = useRootNav();
  const route = useRoute<RouteProp<TabParamList, 'Nutrition'>>();
  const tabNav = useNavigation();
  const [date, setDate] = useState(new Date());
  const [allGaps, setAllGaps] = useState(false);
  const dateStr = isoDate(date);
  const isToday = dateStr === isoDate();
  const { data, setData, error, loading, refreshing, refresh, reload } = useFocusedQuery<DayNutrition>(`/nutrition/day?date=${dateStr}`);
  const week = useFocusedQuery<DayCalories[]>('/nutrition/week');
  const acts = useFocusedQuery<ActivityDay>(`/activities?date=${dateStr}`);

  // opened on a day from the food calendar in Progress: show that day from the top, then forget the request
  const scroller = useRef<ScrollView>(null);
  const wanted = route.params?.date;
  useEffect(() => {
    if (!wanted || !/^\d{4}-\d{2}-\d{2}$/.test(wanted)) return;
    const d = new Date(wanted + 'T12:00:00');
    if (!Number.isNaN(d.getTime()) && wanted <= isoDate()) setDate(d);
    scroller.current?.scrollTo({ y: 0, animated: false });
    tabNav.setParams({ date: undefined } as never);
  }, [wanted]);

  const shift = (days: number) => {
    const d = new Date(date);
    d.setDate(d.getDate() + days);
    if (d > new Date()) return;
    setDate(d);
  };

  const remove = (f: FoodEntry) =>
    Alert.alert(`Delete ${f.name}?`, undefined, [
      { text: 'Cancel', style: 'cancel' },
      {
        text: 'Delete', style: 'destructive',
        onPress: async () => {
          try {
            await api(`/nutrition/entries/${f.id}`, { method: 'DELETE' });
            animateLayout(); // the row folds away instead of vanishing
            reload();
            week.reload();
          } catch (e: any) {
            Alert.alert('Error', e.message);
          }
        },
      },
    ]);

  const n = data;
  const budget = n ? n.targets.calories + n.caloriesBurnedEstimate : 0;
  const left = n ? Math.round(n.remaining.calories) : 0;

  return (
    <SafeAreaView style={styles.screen} edges={['top']}>
      <ScrollView
        ref={scroller}
        contentContainerStyle={styles.content}
        refreshControl={<RefreshControl refreshing={refreshing} onRefresh={() => { refresh(); week.reload(); acts.reload(); }} tintColor={colors.primary} />}
      >
<Stagger>
        <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' }}>
          <Text style={font.h1}>Nutrition</Text>
          <View style={{ flexDirection: 'row', alignItems: 'center' }}>
            <Pressable onPress={() => shift(-1)} hitSlop={10}><Ionicons name="chevron-back" size={22} color={colors.text} /></Pressable>
            <Text style={{ color: colors.text, fontWeight: '700', marginHorizontal: 8 }}>
              {isToday ? 'Today' : date.toLocaleDateString(undefined, { weekday: 'short', day: 'numeric', month: 'short' })}
            </Text>
            <Pressable onPress={() => shift(1)} hitSlop={10} disabled={isToday}>
              <Ionicons name="chevron-forward" size={22} color={isToday ? colors.faint : colors.text} />
            </Pressable>
          </View>
        </View>

        {error && <ErrorBanner message={error} onRetry={reload} />}
        {loading && !n && <Loading />}

        {n && (
          <>
            <Card>
              <View style={{ flexDirection: 'row', alignItems: 'center' }}>
                <Ring
                  progress={n.consumed.calories / budget}
                  size={140}
                  stroke={13}
                  label={String(Math.abs(left))}
                  sublabel={left >= 0 ? 'kcal remaining' : 'kcal over'}
                />
                <View style={{ flex: 1, marginLeft: space.lg }}>
                  <Row label="Target" value={`${n.targets.calories}`} />
                  {n.caloriesBurnedEstimate > 0 && <Row label="Activity bonus" value={`+${n.caloriesBurnedEstimate}`} color={colors.steps} />}
                  <Row label="Eaten" value={`${Math.round(n.consumed.calories)}`} color={colors.calories} />
                </View>
              </View>
              <View style={{ marginTop: space.lg }}>
                <MacroBar label="Protein" value={n.consumed.proteinG} target={n.targets.proteinG} color={colors.protein} />
                <MacroBar label="Carbs" value={n.consumed.carbsG} target={n.targets.carbsG} color={colors.carbs} />
                <MacroBar label="Fat" value={n.consumed.fatG} target={n.targets.fatG} color={colors.fat} />
                <MacroBar label="Fibre" value={n.consumed.fiberG} target={n.targets.fiberG} color={colors.fiber} />
              </View>
            </Card>

            <View style={{ flexDirection: 'row', gap: space.md }}>
              <Button title="Snap meal" icon="camera" style={{ flex: 1 }} onPress={() => nav.navigate('FoodCapture', { date: dateStr })} />
              <Button
                title="Add food"
                icon="search"
                variant="secondary"
                style={{ flex: 1 }}
                onPress={() => nav.navigate('FoodSearch', { date: dateStr })}
              />
            </View>

            <Card>
              <WaterCard
                date={dateStr}
                ml={n.waterMl}
                goalMl={n.targets.waterMl}
                onChange={(ml) => setData((d) => (d && d.date === dateStr ? { ...d, waterMl: ml } : d))}
              />
            </Card>

            <Card>
              <View style={{ flexDirection: 'row', alignItems: 'center' }}>
                <View style={{ width: 30, height: 30, borderRadius: 10, backgroundColor: colors.steps + '22', alignItems: 'center', justifyContent: 'center', marginRight: 10 }}>
                  <Ionicons name="bicycle" size={16} color={colors.steps} />
                </View>
                <Text style={[font.h3, { flex: 1 }]}>Other activities</Text>
                <Pressable hitSlop={10} onPress={() => nav.navigate('ActivityLog', { date: dateStr })} accessibilityRole="button" accessibilityLabel={t('Log activity')}>
                  <Ionicons name="add-circle" size={26} color={colors.steps} />
                </Pressable>
              </View>
              {acts.data && acts.data.entries.length > 0 ? (
                <View style={{ marginTop: space.sm }}>
                  {acts.data.entries.map((a) => (
                    <View key={a.id} style={{ flexDirection: 'row', justifyContent: 'space-between', paddingVertical: 4, marginLeft: 40 }}>
                      <Text style={{ color: colors.text, fontWeight: '600', flex: 1 }} numberOfLines={1}>{a.name}</Text>
                      <Text style={font.small}>{t('{m} min · {k} kcal', { m: a.minutes, k: a.kcal })}</Text>
                    </View>
                  ))}
                </View>
              ) : (
                <Text style={[font.small, { marginTop: 6, marginLeft: 40 }]}>Walks, sports, yoga, dancing... Tap + to log one.</Text>
              )}
            </Card>

            <SectionLabel title="Meals" />

            <Card style={{ paddingVertical: space.sm }}>
            {MEALS.map((m, mi) => {
              const items = n.entries.filter((e) => e.meal === m.key);
              const kcal = items.reduce((a, e) => a + e.calories, 0);
              return (
                <View key={m.key} style={{ paddingVertical: space.sm, borderTopWidth: mi === 0 ? 0 : 1, borderColor: colors.border }}>
                  <View style={{ flexDirection: 'row', alignItems: 'center' }}>
                    <View style={{ width: 34, height: 34, borderRadius: 17, backgroundColor: colors.card2, alignItems: 'center', justifyContent: 'center' }}>
                      <Ionicons name={m.icon} size={18} color={colors.text} />
                    </View>
                    <Text style={[font.h3, { flex: 1, marginLeft: 8 }]}>{m.label}</Text>
                    {kcal > 0 && <Text style={{ color: colors.muted, marginRight: 10 }}>{Math.round(kcal)} kcal</Text>}
                    <Pressable hitSlop={10} onPress={() => nav.navigate('FoodSearch', { meal: m.key, date: dateStr })}>
                      <Ionicons name="add-circle" size={26} color={colors.primary} />
                    </Pressable>
                  </View>
                  {items.map((f) => (
                    <Pressable key={f.id} onLongPress={() => remove(f)} style={{ paddingVertical: 6, marginLeft: 42 }}>
                      <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' }}>
                        <Text style={{ color: colors.text, fontWeight: '600', flex: 1 }}>
                          {f.source === 'CAMERA' ? '📷 ' : ''}{f.name}
                        </Text>
                        <Text style={{ color: colors.text }}>{Math.round(f.calories)} kcal</Text>
                        <Pressable onPress={() => remove(f)} hitSlop={8} accessibilityLabel={`Delete ${f.name}`} style={{ marginLeft: 10 }}>
                          <Ionicons name="trash-outline" size={17} color={colors.faint} />
                        </Pressable>
                      </View>
                      <Text style={font.small}>
                        {f.portion ? `${f.portion} · ` : ''}P {Math.round(f.proteinG)}g · C {Math.round(f.carbsG)}g · F {Math.round(f.fatG)}g
                      </Text>
                    </Pressable>
                  ))}
                </View>
              );
            })}
            </Card>

            <SectionLabel title={isToday ? "Today's gaps" : 'Day summary'} />
            <Card>
              {(allGaps ? n.gaps : n.gaps.slice(0, 2)).map((g, i) => (
                <View key={g.nutrient} style={{ paddingVertical: 8, borderTopWidth: i === 0 ? 0 : 1, borderColor: colors.border }}>
                  <View style={{ flexDirection: 'row', justifyContent: 'space-between' }}>
                    <Text style={{ color: colors.text, fontWeight: '700' }}>{g.label}</Text>
                    <Text style={{ color: STATUS_COLOR[g.status], fontWeight: '700' }}>{STATUS_LABEL[g.status]} · {g.percent}%</Text>
                  </View>
                  <Text style={[font.small, { marginTop: 2 }]}>{g.suggestion}</Text>
                </View>
              ))}
              {n.gaps.length > 2 && <MoreToggle open={allGaps} count={n.gaps.length} onPress={() => setAllGaps(!allGaps)} />}
            </Card>
          </>
        )}

        {week.data && (
          <Card>
            <Text style={[font.h3, { marginBottom: space.md }]}>Last 7 days</Text>
            <BarChart
              data={week.data.map((d) => ({
                label: new Date(d.date + 'T12:00:00').toLocaleDateString(undefined, { weekday: 'narrow' }),
                value: d.calories,
                highlight: d.date === dateStr,
              }))}
              target={week.data[0]?.targetCalories}
              color={colors.calories + 'AA'}
              emptyText="Log meals to see your week here."
            />
            {week.data.some((d) => d.calories > 0) && (
              <Text style={[font.tiny, { marginTop: space.sm }]}>Dashed line = daily calorie target</Text>
            )}
            <Text style={[font.small, { marginTop: space.md }]}>
              Protein target hit on {week.data.filter((d) => d.proteinG >= d.targetProteinG * 0.9).length} of 7 days
            </Text>
          </Card>
        )}
      </Stagger>
</ScrollView>
    </SafeAreaView>
  );
}

function Row({ label, value, color, bold }: { label: string; value: string; color?: string; bold?: boolean }) {
  return (
    <View style={{ flexDirection: 'row', justifyContent: 'space-between', marginVertical: 2 }}>
      <Text style={{ color: colors.muted, fontWeight: bold ? '700' : '400' }}>{label}</Text>
      <Text style={{ color: color ?? colors.text, fontWeight: bold ? '800' : '600' }}>{value}</Text>
    </View>
  );
}
