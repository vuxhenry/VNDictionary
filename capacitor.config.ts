import type { CapacitorConfig } from '@capacitor/cli';

const config: CapacitorConfig = {
  appId: 'com.vndictionary.app',
  appName: 'Từ Điển Anh-Việt',
  webDir: 'dist',
  server: {
    androidScheme: 'https',
    iosScheme: 'capacitor',
  },
  plugins: {
    StatusBar: {
      overlaysWebView: false,
    },
    Keyboard: {
      resize: 'body',
      resizeOnFullScreen: true,
    },
    CapacitorUpdater: {
      autoUpdate: false,
      resetWhenUpdate: true,
      responseTimeout: 120,
      statsUrl: '',
    },
  },
};

export default config;
