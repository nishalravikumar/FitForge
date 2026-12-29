import React, { useEffect, useState } from 'react';
import { Modal, Pressable, View } from 'react-native';
import { Text } from '../i18n/Text';
import { setDialogHost, type DialogRequest } from '../utils/alert';
import { colors, font, radius, space } from '../theme';

/** In-app confirm/alert dialog used on web (see utils/alert.ts). Queues requests so none are lost. */
export function DialogHost() {
  const [queue, setQueue] = useState<DialogRequest[]>([]);

  useEffect(() => {
    setDialogHost((req) => setQueue((q) => [...q, req]));
    return () => setDialogHost(null);
  }, []);

  const current = queue[0];
  if (!current) return null;

  const press = (i: number) => {
    const b = current.buttons[i];
    setQueue((q) => q.slice(1));
    b?.onPress?.();
  };
  const cancelIndex = current.buttons.findIndex((b) => b.style === 'cancel');
  // three or more choices: full-width buttons, one per line, with Cancel at the bottom
  const stacked = current.buttons.length > 2;
  const order = current.buttons.map((_, i) => i);
  if (stacked && cancelIndex >= 0) order.push(order.splice(cancelIndex, 1)[0]);
  // one filled button only (the last plain choice); any other plain choices are outlined so they read as alternatives
  let mainIndex = -1;
  current.buttons.forEach((b, i) => { if (b.style !== 'cancel' && b.style !== 'destructive') mainIndex = i; });

  return (
    <Modal transparent animationType="fade" visible onRequestClose={() => press(cancelIndex >= 0 ? cancelIndex : 0)}>
      <View style={{ flex: 1, backgroundColor: '#000a', alignItems: 'center', justifyContent: 'center', padding: space.xl }}>
        <View accessibilityRole="alert" style={{ width: '100%', maxWidth: 360, backgroundColor: colors.card, borderRadius: radius.lg, padding: space.xl }}>
          <Text style={font.h3}>{current.title}</Text>
          {!!current.message && <Text style={[font.small, { marginTop: space.sm, lineHeight: 19 }]}>{current.message}</Text>}
          <View
            style={
              stacked
                ? { gap: space.sm, marginTop: space.xl }
                : { flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'flex-end', gap: space.sm, marginTop: space.xl }
            }
          >
            {order.map((i) => {
              const b = current.buttons[i];
              const destructive = b.style === 'destructive';
              const cancel = b.style === 'cancel';
              const alt = !destructive && !cancel && i !== mainIndex;
              return (
                <Pressable
                  key={`${b.text}-${i}`}
                  onPress={() => press(i)}
                  accessibilityRole="button"
                  style={({ pressed }) => ({
                    paddingVertical: stacked ? 13 : 10, paddingHorizontal: 16, borderRadius: radius.md, opacity: pressed ? 0.8 : 1,
                    alignItems: 'center',
                    backgroundColor: destructive ? colors.danger : cancel ? colors.card2 : alt ? 'transparent' : colors.primary,
                    borderWidth: alt ? 1.5 : 0,
                    borderColor: colors.primary,
                  })}
                >
                  <Text style={{ fontWeight: '700', color: destructive ? '#fff' : cancel ? colors.text : alt ? colors.primary : colors.primaryText }}>{b.text ?? 'OK'}</Text>
                </Pressable>
              );
            })}
          </View>
        </View>
      </View>
    </Modal>
  );
}
