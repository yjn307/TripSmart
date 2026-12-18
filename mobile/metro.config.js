// Learn more: https://docs.expo.dev/guides/customizing-metro
const { getDefaultConfig } = require('expo/metro-config');
const path = require('path');

const config = getDefaultConfig(__dirname);

// Map Node's 'crypto' (used by the Parse SDK for UUIDs) to a small expo-crypto shim.
const shim = path.resolve(__dirname, 'src/shims/crypto.js');
// react-native-maps has no web build; a stub keeps `expo start --web` usable for quick UI checks.
const mapsWeb = path.resolve(__dirname, 'src/shims/maps.web.tsx');
const upstream = config.resolver.resolveRequest;
config.resolver.resolveRequest = (context, moduleName, platform) => {
  if (moduleName === 'crypto') return { type: 'sourceFile', filePath: shim };
  if (platform === 'web' && moduleName === 'react-native-maps') return { type: 'sourceFile', filePath: mapsWeb };
  return upstream ? upstream(context, moduleName, platform) : context.resolveRequest(context, moduleName, platform);
};

module.exports = config;
