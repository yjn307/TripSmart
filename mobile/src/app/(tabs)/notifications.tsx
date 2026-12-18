// Screen 28 — Notification center: read alerts and open the related screen.
import { router, Stack } from 'expo-router';
import { Pressable, Text, View } from 'react-native';
import { Icon, Screen, StateView } from '@/components/ui';
import { useAsync } from '@/hooks/useAsync';
import { api } from '@/lib/api';
import type { AppNotification } from '@/lib/types';
import { ago } from '@/lib/format';
import { colors, radius, space } from '@/theme';

const ICON: Record<string, string> = {
  trip_reminder: 'alarm-outline',
  weather_alert: 'rainy-outline',
  budget_warning: 'wallet-outline',
  trip_invitation: 'people-outline',
  itinerary_ready: 'calendar-outline',
  admin_message: 'megaphone-outline',
};

export default function NotificationCenter() {
  const n = useAsync(() => api.listNotifications(), []);

  async function open(item: AppNotification) {
    if (!item.readAt) {
      n.setData((d) => d && { ...d, unread: Math.max(0, d.unread - 1), notifications: d.notifications.map((x) => (x.id === item.id ? { ...x, readAt: new Date().toISOString() } : x)) });
      api.markNotificationRead({ notificationId: item.id }).catch(() => {});
    }
    if (item.url && item.url !== '/notifications') router.push(item.url as never);
  }

  async function markAll() {
    await api.markNotificationRead({ all: true }).catch(() => {});
    n.reload();
  }

  return (
    <Screen edges={[]} onRefresh={n.refresh} refreshing={n.refreshing}>
      <Stack.Screen options={{}} />
      {!!n.data?.unread && (
        <Pressable onPress={markAll} style={{ alignSelf: 'flex-end', marginBottom: space.sm }}>
          <Text style={{ color: colors.primary, fontWeight: '600' }}>Mark all as read ({n.data.unread})</Text>
        </Pressable>
      )}
      <StateView loading={n.loading} error={n.error} onRetry={n.reload} empty={!n.data?.notifications.length} emptyText="No alerts yet. Trip reminders, weather and budget alerts will show up here." emptyIcon="notifications-off-outline">
        {n.data?.notifications.map((item) => (
          <Pressable
            key={item.id}
            onPress={() => open(item)}
            style={{ flexDirection: 'row', gap: space.md, padding: space.md, marginBottom: space.sm, borderRadius: radius.md, backgroundColor: item.readAt ? colors.card : colors.primarySoft, borderWidth: 1, borderColor: colors.border }}>
            <Icon name={ICON[item.type] || 'notifications-outline'} color={colors.primary} size={22} />
            <View style={{ flex: 1 }}>
              <Text style={{ fontWeight: item.readAt ? '500' : '700', color: colors.text, fontSize: 15 }}>{item.title}</Text>
              <Text style={{ color: colors.text, marginTop: 2 }}>{item.message}</Text>
              <Text style={{ color: colors.muted, fontSize: 12, marginTop: 4 }}>{ago(item.createdAt)}</Text>
            </View>
            {!item.readAt && <View style={{ width: 8, height: 8, borderRadius: 4, backgroundColor: colors.primary, marginTop: 6 }} />}
          </Pressable>
        ))}
      </StateView>
    </Screen>
  );
}
