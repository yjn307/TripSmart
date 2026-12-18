import type { ExpoConfig } from 'expo/config';

// Dynamic config so secrets/IDs come from environment variables, not from git.
const config: ExpoConfig = {
  name: 'TripSmart',
  slug: 'tripsmart',
  version: '1.0.0',
  orientation: 'portrait',
  icon: './assets/images/icon.png',
  scheme: 'tripsmart',
  userInterfaceStyle: 'light',
  ios: {
    bundleIdentifier: process.env.IOS_BUNDLE_ID || 'edu.njit.tripsmart',
    supportsTablet: false,
    infoPlist: { ITSAppUsesNonExemptEncryption: false },
  },
  android: {
    package: process.env.ANDROID_PACKAGE || 'edu.njit.tripsmart',
    adaptiveIcon: {
      backgroundColor: '#E6F4FE',
      foregroundImage: './assets/images/android-icon-foreground.png',
      backgroundImage: './assets/images/android-icon-background.png',
      monochromeImage: './assets/images/android-icon-monochrome.png',
    },
    // Needed for the map in a development/production build on Android (Maps SDK for Android key).
    config: process.env.GOOGLE_MAPS_ANDROID_API_KEY
      ? { googleMaps: { apiKey: process.env.GOOGLE_MAPS_ANDROID_API_KEY } }
      : undefined,
    // FCM credentials for remote push (download from Firebase; see README "Push notifications").
    googleServicesFile: process.env.GOOGLE_SERVICES_JSON || undefined,
  },
  plugins: [
    'expo-router',
    ['expo-splash-screen', { backgroundColor: '#1F6FEB', image: './assets/images/splash-icon.png', imageWidth: 76 }],
    ['expo-notifications', { color: '#1F6FEB' }],
  ],
  experiments: { reactCompiler: true },
  extra: {
    eas: { projectId: process.env.EAS_PROJECT_ID || '4a0dcc8f-d913-4621-abde-4888e2abc05a' },
  },
};

export default config;
