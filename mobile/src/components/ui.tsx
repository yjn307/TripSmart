import Ionicons from '@expo/vector-icons/Ionicons';
import { Image } from 'expo-image';
import { Stack } from 'expo-router';
import type { ComponentProps, ReactNode } from 'react';
import {
  ActivityIndicator, Pressable, RefreshControl, ScrollView, StyleSheet, Switch, Text, TextInput,
  View, type TextInputProps, type ViewStyle,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useOnline } from '@/hooks/useAsync';
import { ago } from '@/lib/format';
import { colors, radius, space } from '@/theme';

export type IconName = ComponentProps<typeof Ionicons>['name'];

export function Icon({ name, size = 20, color = colors.text }: { name: string; size?: number; color?: string }) {
  return <Ionicons name={name as IconName} size={size} color={color} />;
}

/** Standard screen: header title, scroll, pull-to-refresh, safe area. */
export function Screen({
  title, children, onRefresh, refreshing = false, scroll = true, headerRight, edges = ['bottom'],
}: {
  title?: string;
  children: ReactNode;
  onRefresh?: () => void;
  refreshing?: boolean;
  scroll?: boolean;
  headerRight?: () => ReactNode;
  edges?: ('top' | 'bottom')[];
}) {
  return (
    <SafeAreaView style={styles.screen} edges={edges}>
      {title !== undefined && <Stack.Screen options={{ title, headerRight }} />}
      <OfflineBanner />
      {scroll ? (
        <ScrollView
          contentContainerStyle={styles.content}
          keyboardShouldPersistTaps="handled"
          refreshControl={onRefresh ? <RefreshControl refreshing={refreshing} onRefresh={onRefresh} /> : undefined}>
          {children}
        </ScrollView>
      ) : (
        <View style={[styles.content, { flex: 1 }]}>{children}</View>
      )}
    </SafeAreaView>
  );
}

export function OfflineBanner() {
  const online = useOnline();
  if (online) return null;
  return (
    <View style={styles.offline}>
      <Icon name="cloud-offline-outline" size={16} color="#fff" />
      <Text style={styles.offlineText}>You’re offline — showing what we have.</Text>
    </View>
  );
}

export function H1({ children }: { children: ReactNode }) {
  return <Text style={styles.h1}>{children}</Text>;
}
export function H2({ children, style }: { children: ReactNode; style?: object }) {
  return <Text style={[styles.h2, style]}>{children}</Text>;
}
export function P({ children, muted, style, numberOfLines }: { children: ReactNode; muted?: boolean; style?: object; numberOfLines?: number }) {
  return (
    <Text numberOfLines={numberOfLines} style={[styles.p, muted && { color: colors.muted }, style]}>
      {children}
    </Text>
  );
}

export function Card({ children, style, onPress }: { children: ReactNode; style?: ViewStyle; onPress?: () => void }) {
  if (onPress) {
    return (
      <Pressable onPress={onPress} style={({ pressed }) => [styles.card, style, pressed && { opacity: 0.85 }]}>
        {children}
      </Pressable>
    );
  }
  return <View style={[styles.card, style]}>{children}</View>;
}

export function Row({ children, style, gap = space.sm }: { children: ReactNode; style?: ViewStyle; gap?: number }) {
  return <View style={[{ flexDirection: 'row', alignItems: 'center', gap }, style]}>{children}</View>;
}

export function Button({
  title, onPress, variant = 'primary', loading, disabled, icon, small, style,
}: {
  title: string;
  onPress: () => void;
  variant?: 'primary' | 'secondary' | 'danger' | 'ghost';
  loading?: boolean;
  disabled?: boolean;
  icon?: string;
  small?: boolean;
  style?: ViewStyle;
}) {
  const bg = { primary: colors.primary, secondary: colors.primarySoft, danger: colors.danger, ghost: 'transparent' }[variant];
  const fg = variant === 'primary' || variant === 'danger' ? '#fff' : colors.primary;
  return (
    <Pressable
      accessibilityRole="button"
      onPress={onPress}
      disabled={disabled || loading}
      style={({ pressed }) => [
        styles.button,
        small && { paddingVertical: 8, paddingHorizontal: 12 },
        { backgroundColor: bg, opacity: disabled ? 0.5 : pressed ? 0.85 : 1 },
        style,
      ]}>
      {loading ? (
        <ActivityIndicator color={fg} />
      ) : (
        <Row gap={6} style={{ justifyContent: 'center' }}>
          {icon && <Icon name={icon} size={18} color={fg} />}
          <Text style={[styles.buttonText, { color: fg }, small && { fontSize: 14 }]}>{title}</Text>
        </Row>
      )}
    </Pressable>
  );
}

export function Field({ label, error, hint, ...props }: TextInputProps & { label: string; error?: string | null; hint?: string }) {
  return (
    <View style={{ marginBottom: space.md }}>
      <Text style={styles.label}>{label}</Text>
      <TextInput
        placeholderTextColor="#9CA3AF"
        style={[styles.input, error ? { borderColor: colors.danger } : null, props.multiline && { minHeight: 80, textAlignVertical: 'top' }]}
        {...props}
      />
      {error ? <Text style={styles.error}>{error}</Text> : hint ? <Text style={styles.hint}>{hint}</Text> : null}
    </View>
  );
}

export function Chip({ label, selected, onPress, icon }: { label: string; selected?: boolean; onPress?: () => void; icon?: string }) {
  return (
    <Pressable onPress={onPress} style={[styles.chip, selected && { backgroundColor: colors.primary, borderColor: colors.primary }]}>
      <Row gap={4}>
        {icon && <Icon name={icon} size={14} color={selected ? '#fff' : colors.text} />}
        <Text style={{ color: selected ? '#fff' : colors.text, fontSize: 14 }}>{label}</Text>
      </Row>
    </Pressable>
  );
}

export function Chips({ children }: { children: ReactNode }) {
  return <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: space.sm, marginBottom: space.md }}>{children}</View>;
}

export function Badge({ label, tone = 'info' }: { label: string; tone?: 'info' | 'warn' | 'danger' | 'success' }) {
  const bg = { info: colors.primarySoft, warn: colors.warnSoft, danger: colors.dangerSoft, success: colors.successSoft }[tone];
  const fg = { info: colors.primary, warn: '#92400E', danger: colors.danger, success: colors.success }[tone];
  return (
    <View style={{ backgroundColor: bg, paddingHorizontal: 8, paddingVertical: 2, borderRadius: 999, alignSelf: 'flex-start' }}>
      <Text style={{ color: fg, fontSize: 12, fontWeight: '600' }}>{label}</Text>
    </View>
  );
}

export function ListItem({
  title, subtitle, icon, image, right, onPress,
}: { title: string; subtitle?: string; icon?: string; image?: string | null; right?: ReactNode; onPress?: () => void }) {
  return (
    <Pressable onPress={onPress} disabled={!onPress} style={({ pressed }) => [styles.listItem, pressed && { backgroundColor: '#F3F4F6' }]}>
      {image ? (
        <Image source={{ uri: image }} style={styles.listThumb} contentFit="cover" transition={150} accessibilityIgnoresInvertColors />
      ) : icon && (
        <View style={styles.listIcon}>
          <Icon name={icon} size={20} color={colors.primary} />
        </View>
      )}
      <View style={{ flex: 1 }}>
        <Text style={styles.listTitle} numberOfLines={1}>{title}</Text>
        {subtitle ? <Text style={styles.listSub} numberOfLines={2}>{subtitle}</Text> : null}
      </View>
      {right ?? (onPress ? <Icon name="chevron-forward" size={18} color={colors.muted} /> : null)}
    </Pressable>
  );
}

export function ToggleRow({ label, value, onChange, hint }: { label: string; value: boolean; onChange: (v: boolean) => void; hint?: string }) {
  return (
    <Row style={{ justifyContent: 'space-between', paddingVertical: space.sm }}>
      <View style={{ flex: 1 }}>
        <Text style={styles.listTitle}>{label}</Text>
        {hint ? <Text style={styles.listSub}>{hint}</Text> : null}
      </View>
      <Switch value={value} onValueChange={onChange} />
    </Row>
  );
}

/** Loading / error-with-retry / empty states in one place. */
export function StateView({
  loading, error, empty, emptyText = 'Nothing here yet.', emptyIcon = 'file-tray-outline', onRetry, children,
}: {
  loading: boolean;
  error: string | null;
  empty?: boolean;
  emptyText?: string;
  emptyIcon?: string;
  onRetry?: () => void;
  children?: ReactNode;
}) {
  if (loading) {
    return (
      <View style={styles.center}>
        <ActivityIndicator size="large" color={colors.primary} />
      </View>
    );
  }
  if (error) {
    return (
      <View style={styles.center}>
        <Icon name="alert-circle-outline" size={40} color={colors.danger} />
        <P style={{ textAlign: 'center', marginVertical: space.md }}>{error}</P>
        {onRetry && <Button title="Try again" icon="refresh" onPress={onRetry} variant="secondary" />}
      </View>
    );
  }
  if (empty) {
    return (
      <View style={styles.center}>
        <Icon name={emptyIcon} size={40} color={colors.muted} />
        <P muted style={{ textAlign: 'center', marginTop: space.md }}>{emptyText}</P>
      </View>
    );
  }
  return <>{children}</>;
}

/** Inline error box used for one failed section on an otherwise working screen. */
export function InlineError({ message, onRetry }: { message: string; onRetry?: () => void }) {
  return (
    <View style={styles.inlineError}>
      <Icon name="warning-outline" size={18} color={colors.danger} />
      <Text style={{ flex: 1, color: colors.danger }}>{message}</Text>
      {onRetry && (
        <Pressable onPress={onRetry}>
          <Text style={{ color: colors.primary, fontWeight: '600' }}>Retry</Text>
        </Pressable>
      )}
    </View>
  );
}

/** "Source · updated 5 min ago" — required timestamp/attribution for API data. */
export function DataStamp({ source, fetchedAt, stale }: { source: string; fetchedAt?: string | null; stale?: boolean }) {
  return (
    <Text style={styles.stamp}>
      {source}
      {fetchedAt ? ` · updated ${ago(fetchedAt)}` : ''}
      {stale ? ' · offline copy' : ''}
    </Text>
  );
}

export function Divider() {
  return <View style={{ height: 1, backgroundColor: colors.border, marginVertical: space.md }} />;
}

export function ProgressBar({ percent, warn = 80 }: { percent: number; warn?: number }) {
  const p = Math.max(0, Math.min(100, percent));
  const color = percent > 100 ? colors.danger : percent >= warn ? colors.accent : colors.success;
  return (
    <View style={{ height: 10, backgroundColor: colors.border, borderRadius: 999, overflow: 'hidden' }}>
      <View style={{ width: `${p}%`, height: '100%', backgroundColor: color }} />
    </View>
  );
}

export const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: colors.bg },
  content: { padding: space.lg, paddingBottom: 48 },
  h1: { fontSize: 26, fontWeight: '700', color: colors.text, marginBottom: space.sm },
  h2: { fontSize: 18, fontWeight: '700', color: colors.text, marginTop: space.lg, marginBottom: space.sm },
  p: { fontSize: 15, color: colors.text, lineHeight: 21 },
  card: { backgroundColor: colors.card, borderRadius: radius.md, padding: space.lg, marginBottom: space.md, borderWidth: 1, borderColor: colors.border },
  button: { borderRadius: radius.md, paddingVertical: 14, paddingHorizontal: 18, alignItems: 'center', justifyContent: 'center' },
  buttonText: { fontSize: 16, fontWeight: '600' },
  label: { fontSize: 14, fontWeight: '600', color: colors.text, marginBottom: 6 },
  input: { backgroundColor: '#fff', borderWidth: 1, borderColor: colors.border, borderRadius: radius.sm, paddingHorizontal: 12, paddingVertical: 12, fontSize: 16, color: colors.text },
  error: { color: colors.danger, marginTop: 4, fontSize: 13 },
  hint: { color: colors.muted, marginTop: 4, fontSize: 13 },
  chip: { borderWidth: 1, borderColor: colors.border, backgroundColor: '#fff', borderRadius: 999, paddingHorizontal: 12, paddingVertical: 7 },
  listItem: { flexDirection: 'row', alignItems: 'center', gap: space.md, paddingVertical: space.md, paddingHorizontal: space.sm, borderRadius: radius.sm },
  listThumb: { width: 56, height: 56, borderRadius: 10, backgroundColor: colors.primarySoft },
  listIcon: { width: 36, height: 36, borderRadius: 18, backgroundColor: colors.primarySoft, alignItems: 'center', justifyContent: 'center' },
  listTitle: { fontSize: 16, fontWeight: '600', color: colors.text },
  listSub: { fontSize: 13, color: colors.muted, marginTop: 2 },
  center: { alignItems: 'center', justifyContent: 'center', paddingVertical: 48, paddingHorizontal: space.lg },
  inlineError: { flexDirection: 'row', alignItems: 'center', gap: space.sm, backgroundColor: colors.dangerSoft, padding: space.md, borderRadius: radius.sm, marginBottom: space.md },
  stamp: { fontSize: 12, color: colors.muted, marginTop: space.sm },
  offline: { flexDirection: 'row', alignItems: 'center', gap: 6, backgroundColor: '#374151', paddingVertical: 6, paddingHorizontal: space.lg },
  offlineText: { color: '#fff', fontSize: 13 },
});
