import React from 'react';
import {
  ActivityIndicator,
  Pressable,
  StyleProp,
  StyleSheet,
  TextInput,
  TextInputProps,
  TextStyle,
  View,
  ViewStyle,
} from 'react-native';
import { Text } from '../i18n/Text';
import { t } from '../i18n';
import { Ionicons } from '@expo/vector-icons';
import { colors, density, font, radius, space } from '../theme';
import { PressableScale } from './motion';

export function Card({ children, style, onPress }: { children: React.ReactNode; style?: StyleProp<ViewStyle>; onPress?: () => void }) {
  if (onPress) {
    return (
      <PressableScale onPress={onPress} scaleTo={0.98} style={[styles.card, style]}>
        {children}
      </PressableScale>
    );
  }
  return <View style={[styles.card, style]}>{children}</View>;
}

/** a button given flex: 1 by its row keeps it on the wrapper too, so it still shares the row */
function flexOf(style: StyleProp<ViewStyle>): ViewStyle | null {
  const f = StyleSheet.flatten(style) as ViewStyle | undefined;
  return f && (f.flex != null || f.alignSelf != null) ? { flex: f.flex, alignSelf: f.alignSelf } : null;
}

type ButtonVariant = 'primary' | 'secondary' | 'ghost' | 'danger';

export function Button({
  title, onPress, variant = 'primary', icon, loading, disabled, style, small,
}: {
  title: string; onPress?: () => void; variant?: ButtonVariant; icon?: keyof typeof Ionicons.glyphMap;
  loading?: boolean; disabled?: boolean; style?: StyleProp<ViewStyle>; small?: boolean;
}) {
  const bg = { primary: colors.primary, secondary: colors.card2, ghost: 'transparent', danger: colors.danger }[variant];
  const fg = variant === 'primary' ? colors.primaryText : variant === 'danger' ? '#fff' : colors.text;
  return (
    <View style={[disabled && { opacity: 0.45 }, flexOf(style)]}>
    <PressableScale
      onPress={onPress}
      disabled={disabled || loading}
      style={[
        styles.button,
        density === 'compact' && { paddingVertical: 11, minHeight: 44 },
        small && { paddingVertical: 8, paddingHorizontal: 12, minHeight: 38 },
        { backgroundColor: bg },
        variant === 'ghost' && { borderWidth: 1, borderColor: colors.border },
        style,
        flexOf(style) && { flex: undefined, alignSelf: undefined },
      ]}
    >
      {loading ? (
        <ActivityIndicator color={fg} />
      ) : (
        <>
          {icon && <Ionicons name={icon} size={small ? 16 : 19} color={fg} style={{ marginRight: 6 }} />}
          <Text style={{ color: fg, fontWeight: '700', fontSize: small ? 14 : 16 }}>{title}</Text>
        </>
      )}
    </PressableScale>
    </View>
  );
}

export function Chip({
  label, active, onPress, color, small,
}: { label: string; active?: boolean; onPress?: () => void; color?: string; small?: boolean }) {
  return (
    <PressableScale
      onPress={onPress}
      scaleTo={0.93}
      style={[
        styles.chip,
        small && { paddingVertical: 3, paddingHorizontal: 8 },
        active && { backgroundColor: color ?? colors.primary, borderColor: color ?? colors.primary },
      ]}
    >
      <Text style={{ color: active ? colors.primaryText : colors.text, fontSize: small ? 11 : 13, fontWeight: '600' }}>{label}</Text>
    </PressableScale>
  );
}

export function SectionHeader({
  title, action, onAction, icon, iconColor,
}: { title: string; action?: string; onAction?: () => void; icon?: keyof typeof Ionicons.glyphMap; iconColor?: string }) {
  return (
    <View style={styles.sectionHeader}>
      <View style={{ flexDirection: 'row', alignItems: 'center', flex: 1 }}>
        {icon && <Ionicons name={icon} size={18} color={iconColor ?? colors.muted} style={{ marginRight: 8 }} />}
        <Text style={[font.h3, { flexShrink: 1 }]}>{title}</Text>
      </View>
      {action && (
        <Pressable onPress={onAction} hitSlop={10}>
          <Text style={{ color: colors.accent, fontWeight: '600' }}>{action}</Text>
        </Pressable>
      )}
    </View>
  );
}

/** a small grey heading that groups the cards below it, e.g. "TODAY'S PLAN" */
export function SectionLabel({ title, right }: { title: string; right?: React.ReactNode }) {
  return (
    <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginBottom: -space.sm, marginTop: space.xs }}>
      <Text style={{ color: colors.muted, fontSize: 12, fontWeight: '800', letterSpacing: 1.2 }}>{t(title).toUpperCase()}</Text>
      {right}
    </View>
  );
}

/** "Show all (5)" / "Show less" link under a shortened list */
export function MoreToggle({ open, count, onPress, color }: { open: boolean; count?: number; onPress: () => void; color?: string }) {
  return (
    <Pressable onPress={onPress} hitSlop={8} style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'center', paddingTop: space.md }}>
      <Text style={{ color: color ?? colors.accent, fontWeight: '700', fontSize: 13 }}>
        {open ? t('Show less') : count != null ? `${t('Show all')} (${count})` : t('Show all')}
      </Text>
      <Ionicons name={open ? 'chevron-up' : 'chevron-down'} size={15} color={color ?? colors.accent} style={{ marginLeft: 4 }} />
    </Pressable>
  );
}

export function Segmented<T extends string>({
  options, value, onChange,
}: { options: { value: T; label: string }[]; value: T; onChange: (v: T) => void }) {
  return (
    <View style={styles.segmented}>
      {options.map((o) => (
        <Pressable
          key={o.value}
          onPress={() => onChange(o.value)}
          style={[styles.segment, value === o.value && { backgroundColor: colors.card2 }]}
        >
          <Text style={{ color: value === o.value ? colors.text : colors.muted, fontWeight: '700' }}>{o.label}</Text>
        </Pressable>
      ))}
    </View>
  );
}

export function Stat({ label, value, unit, color }: { label: string; value: string | number; unit?: string; color?: string }) {
  return (
    <View style={{ flex: 1, alignItems: 'center' }}>
      <Text style={{ fontSize: 22, fontWeight: '800', color: color ?? colors.text }}>
        {value}
        {unit ? <Text style={{ fontSize: 13, color: colors.muted, fontWeight: '600' }}> {unit}</Text> : null}
      </Text>
      <Text style={font.tiny}>{label}</Text>
    </View>
  );
}

export function Field({ label, style, ...props }: TextInputProps & { label?: string }) {
  return (
    <View style={{ marginBottom: space.md }}>
      {label && <Text style={[font.small, { marginBottom: 6 }]}>{label}</Text>}
      <TextInput placeholderTextColor={colors.faint} style={[styles.input, style]} {...props} />
    </View>
  );
}

export function OptionCard({
  title, subtitle, icon, selected, onPress,
}: { title: string; subtitle?: string; icon?: keyof typeof Ionicons.glyphMap; selected?: boolean; onPress: () => void }) {
  return (
    <PressableScale
      onPress={onPress}
      scaleTo={0.98}
      style={[styles.option, selected && { borderColor: colors.primary, backgroundColor: colors.selectedBg }]}
    >
      {icon && <Ionicons name={icon} size={24} color={selected ? colors.primary : colors.muted} style={{ marginRight: 12 }} />}
      <View style={{ flex: 1 }}>
        <Text style={[font.h3, { fontSize: 16 }]}>{title}</Text>
        {subtitle && <Text style={[font.small, { marginTop: 2 }]}>{subtitle}</Text>}
      </View>
      {selected && <Ionicons name="checkmark-circle" size={22} color={colors.primary} />}
    </PressableScale>
  );
}

export function Loading() {
  return (
    <View style={{ flex: 1, alignItems: 'center', justifyContent: 'center', padding: 40 }}>
      <ActivityIndicator color={colors.primary} size="large" />
    </View>
  );
}

export function ErrorBanner({ message, onRetry }: { message: string; onRetry?: () => void }) {
  return (
    <Card style={{ borderColor: colors.danger, borderWidth: 1 }}>
      <Text style={{ color: colors.text, marginBottom: onRetry ? 10 : 0 }}>{message}</Text>
      {onRetry && <Button title="Try again" variant="secondary" small onPress={onRetry} />}
    </Card>
  );
}

export function EmptyState({ icon, title, subtitle }: { icon: keyof typeof Ionicons.glyphMap; title: string; subtitle?: string }) {
  return (
    <View style={{ alignItems: 'center', padding: space.xl }}>
      <View style={{ width: 64, height: 64, borderRadius: 32, backgroundColor: colors.card2, alignItems: 'center', justifyContent: 'center' }}>
        <Ionicons name={icon} size={30} color={colors.muted} />
      </View>
      <Text style={[font.h3, { marginTop: 12 }]}>{title}</Text>
      {subtitle && <Text style={[font.small, { textAlign: 'center', marginTop: 4 }]}>{subtitle}</Text>}
    </View>
  );
}

export function Pill({ text, color }: { text: string; color?: string }) {
  return (
    <View style={[styles.pill, { backgroundColor: (color ?? colors.accent) + '26' }]}>
      <Text style={{ color: color ?? colors.accent, fontSize: 12, fontWeight: '700' }}>{text}</Text>
    </View>
  );
}

/** shared styles; the coloured ones are read fresh on every draw so they follow the light/dark theme */
export const styles = {
  get screen(): ViewStyle { return { flex: 1, backgroundColor: colors.bg }; },
  get content(): ViewStyle { return { padding: space.lg, paddingBottom: 40, gap: space.lg }; },
  get card(): ViewStyle {
    return { backgroundColor: colors.card, borderRadius: density === 'compact' ? radius.md : radius.lg, padding: space.lg, borderWidth: 1, borderColor: colors.border + '99' };
  },
  button: {
    flexDirection: 'row', alignItems: 'center', justifyContent: 'center',
    paddingVertical: 14, paddingHorizontal: 18, borderRadius: radius.md, minHeight: 48,
  },
  get chip(): ViewStyle {
    return {
      paddingVertical: 7, paddingHorizontal: 12, borderRadius: radius.pill, borderWidth: 1,
      borderColor: colors.border, backgroundColor: colors.card, marginRight: 8,
    };
  },
  sectionHeader: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  get segmented(): ViewStyle { return { flexDirection: 'row', backgroundColor: colors.card, borderRadius: radius.md, padding: 4 }; },
  segment: { flex: 1, alignItems: 'center', paddingVertical: 9, borderRadius: radius.sm },
  get input(): TextStyle {
    return {
      backgroundColor: colors.card2, borderRadius: radius.md, paddingHorizontal: 14, paddingVertical: 12,
      color: colors.text, fontSize: 16, borderWidth: 1, borderColor: colors.border,
    };
  },
  get option(): ViewStyle {
    return {
      flexDirection: 'row', alignItems: 'center', padding: space.lg, borderRadius: radius.lg,
      backgroundColor: colors.card, borderWidth: 1.5, borderColor: colors.border, marginBottom: space.md,
    };
  },
  pill: { paddingHorizontal: 10, paddingVertical: 4, borderRadius: radius.pill, alignSelf: 'flex-start' },
  row: { flexDirection: 'row', alignItems: 'center' },
} satisfies Record<string, ViewStyle | TextStyle>;
