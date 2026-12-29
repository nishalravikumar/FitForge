import React from 'react';
import { ScrollView, View } from 'react-native';
import { Text } from '../i18n/Text';
import { SafeAreaView } from 'react-native-safe-area-context';
import type { StackProps } from '../navigation';
import { Button, Card, Stat, styles } from '../components/ui';
import { MuscleMap } from '../components/MuscleMap';
import { colors, font, space } from '../theme';
import { SYS } from '../components/QuestPanel';
import { AvatarPortrait } from '../components/AvatarPortrait';
import { refreshAvatar } from '../components/avatarStore';
import { JP } from '../utils/motivation';
import { wNum, wUnit } from '../utils/units';
import { t } from '../i18n';
import { Stagger } from '../components/motion';

export default function WorkoutCompleteScreen({ route, navigation }: StackProps<'WorkoutComplete'>) {
  const s = route.params.summary;
  const r = s.rewards;
  React.useEffect(() => { refreshAvatar(); }, []);
  return (
    <SafeAreaView style={styles.screen}>
      <ScrollView contentContainerStyle={[styles.content, { alignItems: 'stretch' }]}>
<Stagger>
        <View style={{ alignItems: 'center', marginTop: space.xl }}>
          <Text style={{ fontSize: 64 }}>🏆</Text>
          <Text style={[font.h1, { marginTop: space.sm }]}>{JP.done.jp}!</Text>
          <Text style={[font.h3, { marginTop: 2 }]}>Workout complete · {JP.done.romaji}</Text>
          <Text style={[font.small, { marginTop: 4 }]}>{s.name}</Text>
        </View>

        {r && (
          <View style={{ backgroundColor: SYS.bg, borderRadius: 14, borderWidth: 1.5, borderColor: SYS.border, padding: space.lg }}>
            <Text style={{ color: SYS.dim, fontSize: 11, letterSpacing: 2, fontWeight: '700' }}>[ QUEST REWARDS ]</Text>
            <View style={{ flexDirection: 'row', alignItems: 'center', marginTop: space.sm }}>
              <View style={{ flex: 1 }}>
                <Text style={{ color: SYS.gold, fontSize: 30, fontWeight: '900' }}>+{r.xp} XP</Text>
                {r.levelAfter > r.levelBefore ? (
                  <Text style={{ color: SYS.text, fontWeight: '900', fontSize: 16, marginTop: 2 }}>
                    {JP.levelUp.jp} LEVEL UP! Lv {r.levelBefore} → Lv {r.levelAfter} · {r.rankAfter}-Rank
                  </Text>
                ) : (
                  <Text style={{ color: SYS.dim, marginTop: 2 }}>Lv {r.levelAfter} · {r.rankAfter}-Rank</Text>
                )}
                <Text style={{ color: SYS.text, marginTop: 6, fontWeight: '700' }}>
                  {Object.entries(r.stats).map(([k, v]) => `${k} +${v}`).join('   ')}
                </Text>
              </View>
              <View style={{ borderRadius: 12, borderWidth: 1, borderColor: SYS.border, overflow: 'hidden' }}>
                <AvatarPortrait size={96} />
              </View>
            </View>
            {r.questsCompleted.map((q) => (
              <Text key={q} style={{ color: '#2EDB7F', marginTop: 6, fontWeight: '700' }}>✓ {q}</Text>
            ))}
            <Text style={{ color: SYS.dim, fontSize: 11, letterSpacing: 2, fontWeight: '700', marginTop: space.md }}>[ AVATAR GROWTH ]</Text>
            {r.notes.map((n) => (
              <Text key={n} style={{ color: SYS.text, marginTop: 4 }}>• {n}</Text>
            ))}
            <Button title="View avatar" variant="ghost" small icon="body-outline" style={{ marginTop: space.md }} onPress={() => navigation.navigate('Avatar')} />
          </View>
        )}

        <Card>
          <View style={{ flexDirection: 'row' }}>
            <Stat label="minutes" value={s.durationMin} />
            <Stat label="sets" value={s.setCount} />
            <Stat label={t('{unit} lifted', { unit: wUnit() })} value={Math.round(wNum(s.totalVolumeKg)).toLocaleString()} />
            <Stat label="kcal" value={s.caloriesBurned ?? 0} color={colors.warning} />
          </View>
        </Card>

        {s.personalRecords.length > 0 && (
          <Card style={{ borderWidth: 1, borderColor: colors.warning }}>
            <Text style={[font.h3, { color: colors.warning }]}>🎉 New personal records</Text>
            {s.personalRecords.map((pr) => (
              <Text key={pr} style={{ color: colors.text, marginTop: 6 }}>• {pr}</Text>
            ))}
          </Card>
        )}

        <Card>
          <Text style={[font.h3, { marginBottom: space.sm }]}>Muscles trained</Text>
          <MuscleMap primary={s.muscles} width={290} />
          <Text style={[font.small, { marginTop: space.md, textAlign: 'center' }]}>
            These muscles now need 48–72 hours to recover. Your next suggestion will account for it.
          </Text>
        </Card>

        <Card style={{ borderWidth: 1, borderColor: colors.accent }}>
          <Text style={[font.h3, { color: colors.accent }]}>🧘 Cool down · ~5 min</Text>
          <Text style={[font.small, { marginTop: 4 }]}>
            Guided 3D stretches for the muscles you just trained. Helps your heart rate settle and eases stiffness tomorrow.
          </Text>
          <Button
            title="Start cool-down"
            icon="leaf-outline"
            variant="secondary"
            style={{ marginTop: space.md }}
            onPress={() => navigation.navigate('GuidedRoutine', { kind: 'cooldown', muscles: s.muscles, name: s.name })}
          />
        </Card>

        <Button title="Done" onPress={() => navigation.popToTop()} />
      </Stagger>
</ScrollView>
    </SafeAreaView>
  );
}
