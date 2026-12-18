// Remote push via Expo. Requires a development build on Android (Expo Go removed remote push in SDK 53).
import AsyncStorage from '@react-native-async-storage/async-storage';
import Constants from 'expo-constants';
import * as Device from 'expo-device';
import * as Notifications from 'expo-notifications';
import { Platform } from 'react-native';
import { api } from './api';

const TOKEN_KEY = 'tripsmart.expoPushToken';

Notifications.setNotificationHandler({
  handleNotification: async () => ({
    shouldShowBanner: true,
    shouldShowList: true,
    shouldPlaySound: true,
    shouldSetBadge: false,
  }),
});

export type PushResult = { status: 'registered' | 'denied' | 'unsupported' | 'error'; token?: string; message?: string };

/** Ask permission (only if not already decided), get the Expo token and store it on the server. */
export async function registerForPush({ prompt = true } = {}): Promise<PushResult> {
  if (!Device.isDevice) return { status: 'unsupported', message: 'Push notifications need a physical device.' };
  try {
    if (Platform.OS === 'android') {
      // Android 13+ only shows the permission prompt after a channel exists.
      await Notifications.setNotificationChannelAsync('default', {
        name: 'Trip alerts',
        // eslint-disable-next-line import/namespace -- enum is re-exported; TypeScript resolves it
        importance: Notifications.AndroidImportance.HIGH,
      });
    }
    let { status } = await Notifications.getPermissionsAsync();
    if (status !== 'granted' && prompt) status = (await Notifications.requestPermissionsAsync()).status;
    if (status !== 'granted') return { status: 'denied', message: 'Notifications are turned off for TripSmart.' };

    const projectId = Constants.expoConfig?.extra?.eas?.projectId ?? Constants.easConfig?.projectId;
    if (!projectId) return { status: 'error', message: 'Missing EAS projectId — run `eas init` (see README).' };

    let token: string | undefined;
    for (let attempt = 0; attempt < 3 && !token; attempt++) {
      try {
        token = (await Notifications.getExpoPushTokenAsync({ projectId })).data;
      } catch (e) {
        if (attempt === 2) throw e;
        await new Promise((r) => setTimeout(r, 1500));
      }
    }
    await api.registerDeviceToken(token!, Platform.OS);
    await AsyncStorage.setItem(TOKEN_KEY, token!);
    return { status: 'registered', token };
  } catch (e: any) {
    return { status: 'error', message: e?.message || 'Could not register for notifications.' };
  }
}

export async function unregisterPush() {
  const token = await AsyncStorage.getItem(TOKEN_KEY);
  if (token) {
    await api.unregisterDeviceToken(token).catch(() => {});
    await AsyncStorage.removeItem(TOKEN_KEY);
  }
}

/** Deep-link target from a notification payload. */
export function urlFromResponse(response: Notifications.NotificationResponse | null | undefined): string | null {
  const url = response?.notification.request.content.data?.url;
  return typeof url === 'string' && url.startsWith('/') ? url : null;
}
