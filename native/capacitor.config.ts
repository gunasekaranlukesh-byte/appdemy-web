import type { CapacitorConfig } from '@capacitor/cli'

// The native app is a secure shell around the live Appdemy site, so content, AI teacher and
// fixes ship instantly without an App Store update. Override the URL for testing:
//   APPDEMY_URL=https://appdemy-web-git-<branch>-bytediscite.vercel.app npx cap sync
const url = process.env.APPDEMY_URL || 'https://appdemy-web-pi.vercel.app'

const config: CapacitorConfig = {
  appId: 'in.appdemy.app',
  appName: 'Appdemy',
  webDir: 'www',
  server: {
    url,
    cleartext: false,
    errorPath: 'offline.html', // shown from the app bundle when the device is offline
    allowNavigation: ['*.vercel.app', 'appdemy.in', '*.appdemy.in', '*.supabase.co', 'checkout.razorpay.com', 'api.razorpay.com'],
  },
  ios: {
    contentInset: 'automatic',
    backgroundColor: '#FFFFFF',
    preferredContentMode: 'mobile',
  },
  android: {
    backgroundColor: '#FFFFFF',
  },
  plugins: {
    SplashScreen: {
      launchShowDuration: 1200,
      launchAutoHide: true,
      backgroundColor: '#FFFFFF',
      showSpinner: false,
    },
    StatusBar: {
      style: 'LIGHT',
      backgroundColor: '#FFFFFF',
    },
  },
}

export default config
