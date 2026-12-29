/**
 * Log activity outside the gym: pick what you did (walk, cricket, yoga...) and for how long. The calories burned are
 * estimated from the activity's MET value and your body weight, and half of them are added to that day's food budget.
 */
import React, { useEffect, useMemo, useState } from 'react';
import { KeyboardAvoidingView, Platform, Pressable, ScrollView, TextInput, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { Text } from '../i18n/Text';
import { t } from '../i18n';
import { Alert } from '../utils/alert';
import { api, isoDate } from '../api/client';
import type { ActivityDay, ActivityEntry, ActivityKind } from '../api/types';
import type { StackProps } from '../navigation';
import { useAuth } from '../context/AuthContext';
import { Button, Card, Chip, SectionLabel, styles } from '../components/ui';
import { animateLayout } from '../components/motion';
import { colors, font, radius, space } from '../theme';
import { numOnly } from '../utils/units';
import { ACTIVITY_GROUPS, activityKcal } from '../local/catalog/activities';
import { useBackClose } from '../hooks/useBackClose';

const QUICK_MINUTES = [15, 30, 45, 60, 90];

export default function ActivityLogScreen({ route }: StackProps<'ActivityLog'>) {
  const date = route.params?.date ?? isoDate();
  const isToday = date === isoDate();
  const { profile } = useAuth();
  const [kinds, setKinds] = useState<ActivityKind[]>([]);
  const [day, setDay] = useState<ActivityDay | null>(null);
  const [picked, setPicked] = useState<ActivityKind | null>(null);
  const [minutes, setMinutes] = useState('30');
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    api<ActivityKind[]>('/activities/kinds').then(setKinds).catch(() => {});
    api<ActivityDay>(`/activities?date=${date}`).then(setDay).catch((e) => Alert.alert('Error', e.message));
  }, [date]);

  const groups = useMemo(
    () => ACTIVITY_GROUPS.map((g) => ({ ...g, items: kinds.filter((k) => k.group === g.key) })).filter((g) => g.items.length),
    [kinds],
  );

  const mins = parseInt(minutes, 10);
  const validMins = Number.isInteger(mins) && mins >= 1 && mins <= 600;
  // the same formula the app saves with, shown before saving
  const estimate = picked && validMins ? activityKcal(picked.met, profile?.weightKg ?? 70, mins) : 0;
  // back closes the picked activity first, then leaves
  useBackClose(!!picked, () => setPicked(null));

  const log = async () => {
    if (!picked) return;
    if (!validMins) return Alert.alert('Minutes must be between 1 and 600');
    setSaving(true);
    try {
      const d = await api<ActivityDay>('/activities', { method: 'POST', body: { date, kind: picked.key, minutes: mins } });
      animateLayout();
      setDay(d);
      setPicked(null);
    } catch (e: any) {
      Alert.alert('Could not save', e.message);
    } finally {
      setSaving(false);
    }
  };

  const remove = (a: ActivityEntry) =>
    Alert.alert(t('Delete {name}?', { name: t(a.name) }), undefined, [
      { text: 'Cancel', style: 'cancel' },
      {
        text: 'Delete', style: 'destructive',
        onPress: async () => {
          try {
            await api(`/activities/${a.id}`, { method: 'DELETE' });
            animateLayout();
            setDay(await api<ActivityDay>(`/activities?date=${date}`));
          } catch (e: any) {
            Alert.alert('Error', e.message);
          }
        },
      },
    ]);

  return (
    <KeyboardAvoidingView style={styles.screen} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
      <ScrollView contentContainerStyle={styles.content} keyboardShouldPersistTaps="handled">
        {!isToday && (
          <Text style={[font.small, { textAlign: 'center' }]}>
            {new Date(date + 'T12:00:00').toLocaleDateString(undefined, { weekday: 'long', day: 'numeric', month: 'long' })}
          </Text>
        )}

        {picked ? (
          <Card>
            <View style={{ flexDirection: 'row', alignItems: 'center' }}>
              <Text style={[font.h2, { flex: 1 }]}>{picked.name}</Text>
              <Pressable onPress={() => setPicked(null)} hitSlop={10} accessibilityRole="button" accessibilityLabel={t('Choose another activity')}>
                <Ionicons name="close-circle" size={24} color={colors.faint} />
              </Pressable>
            </View>
            <Text style={[font.small, { marginTop: space.md, marginBottom: 6 }]}>How long?</Text>
            <View style={{ flexDirection: 'row', flexWrap: 'wrap', rowGap: 8 }}>
              {QUICK_MINUTES.map((m) => (
                <Chip key={m} label={t('{n} min', { n: m })} active={minutes === String(m)} onPress={() => setMinutes(String(m))} />
              ))}
            </View>
            <View style={{ flexDirection: 'row', alignItems: 'center', marginTop: space.sm }}>
              <TextInput
                value={minutes}
                onChangeText={(v) => setMinutes(numOnly(v, false, 3))}
                keyboardType="number-pad"
                style={[styles.input, { width: 90, textAlign: 'center' }]}
                accessibilityLabel={t('Minutes')}
              />
              <Text style={[font.body, { marginLeft: 8 }]}>minutes</Text>
            </View>
            <View style={{ marginTop: space.md, padding: space.md, borderRadius: radius.md, backgroundColor: colors.steps + '18' }}>
              <Text style={{ color: colors.steps, fontSize: 22, fontWeight: '800' }}>
                {validMins ? t('≈ {n} kcal burned', { n: estimate }) : '–'}
              </Text>
              {validMins && (
                <Text style={[font.small, { marginTop: 2 }]}>{t('+{n} kcal added to your food budget', { n: Math.round(estimate * 0.5) })}</Text>
              )}
            </View>
            <Button title="Log activity" icon="checkmark" onPress={log} loading={saving} disabled={!validMins} style={{ marginTop: space.md }} />
          </Card>
        ) : (
          groups.map((g) => (
            <View key={g.key}>
              <SectionLabel title={g.label} />
              <View style={{ flexDirection: 'row', flexWrap: 'wrap', rowGap: 8, marginTop: space.md }}>
                {g.items.map((k) => (
                  <Chip key={k.key} label={k.name} onPress={() => { animateLayout(); setPicked(k); }} />
                ))}
              </View>
            </View>
          ))
        )}

        <SectionLabel title={isToday ? 'Logged today' : 'Logged that day'} />
        <Card>
          {!day || day.entries.length === 0 ? (
            <Text style={[font.small, { textAlign: 'center' }]}>Nothing logged yet. Pick an activity above.</Text>
          ) : (
            <>
              {day.entries.map((a, i) => (
                <View key={a.id} style={{ flexDirection: 'row', alignItems: 'center', paddingVertical: 8, borderTopWidth: i === 0 ? 0 : 1, borderColor: colors.border }}>
                  <Ionicons name="flash" size={16} color={colors.steps} style={{ marginRight: 8 }} />
                  <View style={{ flex: 1 }}>
                    <Text style={{ color: colors.text, fontWeight: '700' }}>{a.name}</Text>
                    <Text style={font.small}>{t('{m} min · {k} kcal', { m: a.minutes, k: a.kcal })}</Text>
                  </View>
                  <Pressable onPress={() => remove(a)} hitSlop={8} accessibilityRole="button" accessibilityLabel={t('Delete {name}?', { name: t(a.name) })}>
                    <Ionicons name="trash-outline" size={18} color={colors.faint} />
                  </Pressable>
                </View>
              ))}
              <Text style={[font.small, { marginTop: space.sm, color: colors.steps, fontWeight: '700' }]}>
                {t('Total {k} kcal · +{b} kcal to your food budget', { k: day.totalKcal, b: day.bonusKcal })}
              </Text>
            </>
          )}
        </Card>

        <Text style={[font.tiny, { textAlign: 'center' }]}>
          Calories are estimates from each activity's MET value and your body weight. Half of them are added to your food budget.
        </Text>
      </ScrollView>
    </KeyboardAvoidingView>
  );
}
