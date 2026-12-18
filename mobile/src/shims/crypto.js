// Parse JS SDK 8 (React Native build) calls require('crypto').randomUUID.
// React Native has no Node 'crypto' module, so metro.config.js points it here.
const ExpoCrypto = require('expo-crypto');

module.exports = {
  randomUUID: () => ExpoCrypto.randomUUID(),
};
