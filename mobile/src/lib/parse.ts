// Parse SDK setup for React Native. Only PUBLIC keys live here — never the master key.
import 'react-native-get-random-values';
import AsyncStorage from '@react-native-async-storage/async-storage';
import Parse from 'parse/react-native.js';

const APP_ID = process.env.EXPO_PUBLIC_PARSE_APP_ID;
const JS_KEY = process.env.EXPO_PUBLIC_PARSE_JS_KEY;
const SERVER_URL = process.env.EXPO_PUBLIC_PARSE_SERVER_URL || 'https://parseapi.back4app.com/';

let initialized = false;

export function initParse() {
  if (initialized) return Parse;
  if (!APP_ID || !JS_KEY) {
    console.warn('Missing EXPO_PUBLIC_PARSE_APP_ID / EXPO_PUBLIC_PARSE_JS_KEY — copy mobile/.env.example to mobile/.env');
  }
  Parse.setAsyncStorage(AsyncStorage);
  Parse.initialize(APP_ID || 'missing-app-id', JS_KEY || 'missing-js-key');
  Parse.serverURL = SERVER_URL;
  initialized = true;
  return Parse;
}

export { Parse };

// Initialise on import so any screen (including a cold-start deep link) can call Parse immediately.
initParse();
