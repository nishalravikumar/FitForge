/**
 * Open-source licences: FitForge's own MIT licence, the 3D models and food model bundled with it, and every library
 * inside the app, with their full licence texts (their licences ask for these notices to ship with the app).
 * The list is made by tools/make-licences.cjs into src/licences/notices.json.
 */
import React, { useState } from 'react';
import { Pressable, ScrollView, Text as RawText, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import Constants from 'expo-constants';
import { Text } from '../i18n/Text';
import { t } from '../i18n';
import { Card } from '../components/ui';
import { colors, font, space } from '../theme';
import NOTICES from '../licences/notices.json';

interface Notices {
  bundled: [name: string, about: string, licence: string, text: string][];
  packages: [name: string, version: string, licence: string, text: number][];
  texts: string[];
  android: [name: string, version: string][];
  apache: number;
}
const N = NOTICES as unknown as Notices;

/** a name that opens to show its licence text */
function Entry({ title, sub, licence, text }: { title: string; sub?: string; licence: string; text: string }) {
  const [open, setOpen] = useState(false);
  return (
    <View style={{ borderBottomWidth: 1, borderColor: colors.border }}>
      <Pressable
        onPress={() => setOpen((o) => !o)}
        accessibilityRole="button"
        accessibilityState={{ expanded: open }}
        accessibilityLabel={`${title}, ${licence}`}
        style={{ flexDirection: 'row', alignItems: 'center', paddingVertical: 10, gap: 8 }}
      >
        <View style={{ flex: 1 }}>
          <RawText style={{ color: colors.text, fontWeight: '600' }}>{title}</RawText>
          {!!sub && <RawText style={{ color: colors.muted, fontSize: 12, marginTop: 2 }}>{sub}</RawText>}
        </View>
        <RawText style={{ color: colors.muted, fontSize: 12 }}>{licence}</RawText>
        <Ionicons name={open ? 'chevron-up' : 'chevron-down'} size={16} color={colors.muted} />
      </Pressable>
      {open && (
        <RawText selectable style={{ color: colors.muted, fontSize: 11, lineHeight: 16, paddingBottom: 12, fontFamily: undefined }}>
          {text}
        </RawText>
      )}
    </View>
  );
}

export default function LicencesScreen() {
  const [showAndroid, setShowAndroid] = useState(false);
  const version = Constants.expoConfig?.version ?? '';
  return (
    <ScrollView contentContainerStyle={{ padding: space.lg, gap: space.md, paddingBottom: space.xl * 2 }}>
      <Card>
        <RawText style={[font.h3, { color: colors.text }]}>FitForge {version}</RawText>
        <Text style={[font.small, { marginTop: space.sm, lineHeight: 19 }]}>
          FitForge is open source under the MIT licence. It is built with other people's work, and their licences ask for these notices to be included with the app. Tap a name to read its licence.
        </Text>
      </Card>

      <Card>
        <Text style={font.h3}>Made with</Text>
        {N.bundled.map(([name, about, licence, text]) => (
          <Entry key={name} title={name} sub={about} licence={licence} text={text} />
        ))}
      </Card>

      <Card>
        <Text style={font.h3}>Libraries</Text>
        {N.packages.map(([name, ver, licence, t]) => (
          <Entry key={name + ver} title={name} sub={ver} licence={licence} text={N.texts[t]} />
        ))}
      </Card>

      <Card>
        <Text style={font.h3}>Android libraries</Text>
        <Text style={[font.small, { marginTop: space.sm, lineHeight: 19 }]}>
          Google's Android libraries and Kotlin coroutines, under the Apache License 2.0.
        </Text>
        <Pressable onPress={() => setShowAndroid((s) => !s)} accessibilityRole="button" accessibilityState={{ expanded: showAndroid }} style={{ paddingVertical: 10 }}>
          <RawText style={{ color: colors.primary, fontWeight: '600' }}>
            {showAndroid ? t('Show less') : `${t('Show all')} (${N.android.length})`}
          </RawText>
        </Pressable>
        {showAndroid && (
          <RawText selectable style={{ color: colors.muted, fontSize: 11, lineHeight: 16, marginBottom: space.sm }}>
            {N.android.map(([n, v]) => `${n} ${v}`).join('\n')}
          </RawText>
        )}
        <Entry title="Apache License 2.0" licence="Apache-2.0" text={N.texts[N.apache]} />
      </Card>
    </ScrollView>
  );
}
