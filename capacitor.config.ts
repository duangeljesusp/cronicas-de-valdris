/**
 * Capacitor configuration tuned for packaging Aetherion: Crónicas de Valdris as a native Android APK/AAB.
 *
 * Build & sync steps:
 *   npm run build
 *   npx cap add android
 *   npx cap sync android
 *
 * Recommended native AndroidManifest.xml flags (inside <application> / <activity>):
 *   android:hardwareAccelerated="true"
 *   android:largeHeap="true"
 *   android:screenOrientation="sensorLandscape"
 *   android:configChanges="orientation|keyboardHidden|keyboard|screenSize|smallestScreenSize|locale|layoutDirection|fontScale|screenLayout|density|uiMode"
 */
const capacitorConfig = {
  appId: 'com.aetherion.valdris',
  appName: 'Aetherion: Crónicas de Valdris',
  webDir: 'dist',
  server: {
    androidScheme: 'https',
    cleartext: false,
  },
  android: {
    allowMixedContent: false,
    backgroundColor: '#0b0e14',
    captureInput: true,
    webContentsDebuggingEnabled: false,
    useLegacyBridge: false,
  },
  plugins: {
    StatusBar: {
      overlaysWebView: true,
      style: 'DARK',
      backgroundColor: '#0b0e14',
    },
    SplashScreen: {
      launchAutoHide: true,
      backgroundColor: '#0b0e14',
      showSpinner: false,
    },
  },
};

export default capacitorConfig;
