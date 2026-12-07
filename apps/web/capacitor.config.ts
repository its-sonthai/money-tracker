import type { CapacitorConfig } from '@capacitor/cli';

const config: CapacitorConfig = {
  appId: 'com.moneytracker.app',
  appName: 'Money Tracker',
  webDir: 'dist',
  android: {
    allowMixedContent: false,
    backgroundColor: '#090B0E',
  },
  server: {
    androidScheme: 'https',
  },
};

export default config;
