/**
 * The quest window on Today: level, rank and XP, today's quests and any penalty quest. Styled as a glowing
 * "system" status window; names are FitForge's own.
 */
import React, { useCallback, useState } from 'react';
import { t } from '../i18n';
import { Pressable, View } from 'react-native';
import { Text } from '../i18n/Text';
import { useFocusEffect } from '@react-navigation/native';
import { Ionicons } from '@expo/vector-icons';
import { api } from '../api/client';
import type { GameState, Quest } from '../api/types';
import { useRootNav } from '../hooks/useApi';
import { Alert } from '../utils/alert';
import { setAvatarLook } from './avatarStore';
import { AvatarPortrait } from './AvatarPortrait';
import { space } from '../theme';
import { Bar } from './motion';

export const SYS = {
  bg: '#0B1426', border: '#2F6BFF', glow: '#4F8BFF', text: '#CFE0FF', dim: '#7F96C2', gold: '#FFD25C', red: '#FF4D5E',
};

export function QuestPanel({ onStartWorkout }: { onStartWorkout: () => void }) {
  const nav = useRootNav();
  const [g, setG] = useState<GameState | null>(null);
  const [allQuests, setAllQuests] = useState(false);

  const load = useCallback(() => {
    api<GameState>('/game')
      .then((s) => { setG(s); setAvatarLook(s.avatar); })
      .catch(() => setG(null));
  }, []);
  useFocusEffect(load);

  if (!g) return null;

  const act = (q: Quest) => {
    if (q.done) return;
    switch (q.action) {
      case 'WORKOUT':
        onStartWorkout();
        break;
      case 'PENALTY_WORKOUT':
        if (g.penaltyPlan) nav.navigate('ActiveWorkout', { plan: g.penaltyPlan });
        break;
      case 'WARMUP':
        nav.navigate('GuidedRoutine', { kind: 'warmup', muscles: [], preset: 'full-body-warmup' });
        break;
      case 'COOLDOWN':
        nav.navigate('GuidedRoutine', { kind: 'cooldown', muscles: [], preset: 'full-body-cooldown' });
        break;
      case 'CHECK':
        Alert.alert(q.title, `Mark this quest complete for +${q.xp} XP?`, [
          { text: 'Not yet', style: 'cancel' },
          {
            text: 'Done',
            onPress: async () => {
              try {
                const s = await api<GameState>(`/game/quests/${q.id}/done`, { method: 'POST' });
                setG(s);
              } catch (e: any) {
                Alert.alert('Could not update quest', e.message);
              }
            },
          },
        ]);
        break;
    }
  };

  const pct = Math.min(100, Math.round((g.xpIntoLevel / g.xpForLevel) * 100));
  const doneCount = g.quests.filter((q) => q.done).length;
  // penalties first, then open quests, finished ones last; only 2 show until "Show all"
  const rank = (q: Quest) => (q.kind === 'PENALTY' ? 0 : q.done ? 2 : 1);
  const ordered = [...g.quests].sort((a, b) => rank(a) - rank(b));
  const shown = allQuests ? ordered : ordered.slice(0, 2);

  return (
    <View
      style={{
        backgroundColor: SYS.bg, borderRadius: 14, borderWidth: 1.5, borderColor: SYS.border, padding: space.lg,
        shadowColor: SYS.glow, shadowOpacity: 0.6, shadowRadius: 14, shadowOffset: { width: 0, height: 0 }, elevation: 8,
      }}
    >
      <View style={{ flexDirection: 'row', alignItems: 'center' }}>
        <View style={{ flex: 1 }}>
          <View style={{ flexDirection: 'row', alignItems: 'baseline' }}>
            <Text style={{ color: SYS.text, fontSize: 26, fontWeight: '900' }}>Lv {g.level}</Text>
            <View style={{ marginLeft: 10, paddingHorizontal: 8, paddingVertical: 1, borderRadius: 6, borderWidth: 1, borderColor: SYS.gold }}>
              <Text style={{ color: SYS.gold, fontWeight: '900', fontSize: 13 }}>{g.rank}-RANK</Text>
            </View>
          </View>
          <Text style={{ color: SYS.dim, fontSize: 12, marginTop: 2 }}>{g.title}{g.questStreak > 1 ? ` · ${g.questStreak}-day quest streak` : ''}</Text>
          <Bar pct={Math.max(2, pct)} height={6} color={SYS.glow} track="#16233D" radius={3} style={{ marginTop: 8 }} />
          <Text style={{ color: SYS.dim, fontSize: 11, marginTop: 3 }}>XP {g.xpIntoLevel} / {g.xpForLevel}</Text>
        </View>
        <Pressable onPress={() => nav.navigate('Avatar')} accessibilityLabel="Open avatar" style={{ alignItems: 'center', marginLeft: space.sm }}>
          <View style={{ borderRadius: 12, borderWidth: 1, borderColor: SYS.border, overflow: 'hidden' }}>
            <AvatarPortrait size={64} />
          </View>
        </Pressable>
      </View>

      <Text style={{ color: SYS.dim, fontSize: 11, letterSpacing: 2, fontWeight: '700', marginTop: space.md }}>
        [ QUESTS · {doneCount}/{g.quests.length} ]
      </Text>
      {!g.trainingDay && <Text style={{ color: SYS.dim, fontSize: 12, marginTop: 2 }}>Rest day. Recover, move a little, come back stronger.</Text>}
      {shown.map((q) => {
        const penalty = q.kind === 'PENALTY';
        const tint = penalty ? SYS.red : q.done ? '#2EDB7F' : SYS.text;
        return (
          <Pressable
            key={q.id}
            onPress={() => act(q)}
            accessibilityLabel={`Quest ${q.title}`}
            style={({ pressed }) => ({
              flexDirection: 'row', alignItems: 'center', marginTop: 8, padding: 10, borderRadius: 10,
              backgroundColor: penalty ? '#2A0E16' : '#0F1C36', borderWidth: 1, borderColor: penalty ? '#7A2233' : '#1D2E52',
              opacity: pressed ? 0.8 : 1,
            })}
          >
            <Ionicons
              name={q.done ? 'checkmark-circle' : penalty ? 'warning' : q.kind === 'SIDE' ? 'ellipse-outline' : 'flag'}
              size={20} color={tint}
            />
            <View style={{ flex: 1, marginLeft: 10 }}>
              <Text style={{ color: tint, fontWeight: '700', textDecorationLine: q.done ? 'line-through' : 'none' }}>{q.title}</Text>
              {!q.done && <Text style={{ color: SYS.dim, fontSize: 12, marginTop: 1 }} numberOfLines={allQuests ? undefined : 1}>{q.detail}</Text>}
            </View>
            <Text style={{ color: q.done ? '#2EDB7F' : SYS.gold, fontWeight: '800', fontSize: 12 }}>{q.done ? '✓' : `+${q.xp} XP`}</Text>
          </Pressable>
        );
      })}
      {ordered.length > 2 && (
        <Pressable onPress={() => setAllQuests(!allQuests)} hitSlop={8} style={{ alignItems: 'center', paddingTop: 10 }}>
          <Text style={{ color: SYS.glow, fontWeight: '700', fontSize: 13 }}>
            {allQuests ? t('Show less') : `${t('Show all')} (${ordered.length})`} {allQuests ? '▴' : '▾'}
          </Text>
        </Pressable>
      )}
    </View>
  );
}
