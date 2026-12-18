import { Tabs } from 'expo-router';
import { Icon } from '@/components/ui';
import { colors } from '@/theme';

const TABS: { name: string; title: string; icon: string }[] = [
  { name: 'home', title: 'Home', icon: 'home' },
  { name: 'explore', title: 'Explore', icon: 'compass' },
  { name: 'trips', title: 'My trips', icon: 'airplane' },
  { name: 'notifications', title: 'Alerts', icon: 'notifications' },
  { name: 'profile', title: 'Profile', icon: 'person' },
];

export default function TabLayout() {
  return (
    <Tabs
      screenOptions={{
        tabBarActiveTintColor: colors.primary,
        headerStyle: { backgroundColor: colors.bg },
        headerShadowVisible: false,
        headerTitleStyle: { fontWeight: '700' },
        sceneStyle: { backgroundColor: colors.bg },
      }}>
      {TABS.map((t) => (
        <Tabs.Screen
          key={t.name}
          name={t.name}
          options={{
            title: t.title,
            tabBarIcon: ({ color, focused }) => <Icon name={focused ? t.icon : `${t.icon}-outline`} color={String(color)} size={22} />,
          }}
        />
      ))}
    </Tabs>
  );
}
