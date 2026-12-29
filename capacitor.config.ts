import type { CapacitorConfig } from '@capacitor/cli';

const config: CapacitorConfig = {
  appId: 'com.liferpg.console',
  appName: '人生控制台',
  webDir: 'dist',
  android: {
    allowMixedContent: false,
    backgroundColor: '#f6f1e7',
  },
  plugins: {
    StatusBar: {
      style: 'LIGHT',
      overlaysWebView: false,
      backgroundColor: '#f6f1e7',
    },
  },
};

export default config;
