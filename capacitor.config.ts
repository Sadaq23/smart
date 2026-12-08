import type { CapacitorConfig } from '@capacitor/cli';

const config: CapacitorConfig = {
  appId: 'com.smartledger.app',
  appName: 'Smart Ledger',
  webDir: 'dist',
  server: {
    androidScheme: 'https',
    allowNavigation: [],
  },
};

export default config;
