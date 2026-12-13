# Appdemy native apps (iPad/iPhone + Android)

Capacitor 8 shells that load the live Appdemy site (`server.url` in `capacitor.config.ts`).
Lessons, the AI teacher and bug fixes go live through Vercel; you only rebuild the app for
native changes (icon, permissions, version number, new Capacitor plugins).

| | |
|---|---|
| Bundle / package ID | `in.appdemy.app` |
| Loads | `https://appdemy-web-pi.vercel.app` (override with `APPDEMY_URL=… npx cap sync`) |
| Offline | `www/offline.html` from the app bundle |
| Permissions | Microphone (AI voice teacher), Camera + Photos (photo questions, focus tracker) |
| Payments | Hidden on iOS (Apple rules for digital subscriptions); students subscribe on the website |

## Run on your iPad (free, ~10 minutes the first time)

Needs: a Mac with **Xcode 26+** (App Store), Node 22+, and the iPad.

```bash
cd ~/"Training app"/appdemy-web/native
npm install
npm run ios          # syncs and opens the project in Xcode
```

In Xcode:
1. Click **App** (blue icon, top of the left sidebar) → **Signing & Capabilities** → tick **Automatically manage signing** → **Team: Add an Account…** → sign in with your Apple ID → pick **(Personal Team)**.
2. Connect the iPad with a USB cable (first time), unlock it and tap **Trust**.
3. On the iPad: **Settings → Privacy & Security → Developer Mode → On** (it restarts).
4. In Xcode's top bar pick your **iPad** as the run destination and press **▶ Run**.
5. First launch only: iPad **Settings → General → VPN & Device Management → your Apple ID → Trust**.

After the first USB run you can run over Wi-Fi: Xcode → **Window → Devices and Simulators** → select the iPad → **Connect via network**.

With a free Apple ID the app works for 7 days, then just press Run again. A paid
Apple Developer account (US$99/yr) removes that limit and enables TestFlight + App Store.

## Android (later)

Needs Android Studio 2025.2+.

```bash
cd native && npm install && npm run android   # opens Android Studio → ▶ Run on a phone/tablet with USB debugging
```

## Releasing

- **App Store:** Apple Developer account → in Xcode bump **Version** / **Build** → Product → Archive → Distribute → App Store Connect → TestFlight → submit for review.
- **Google Play:** Android Studio → Build → Generate Signed App Bundle → upload to Play Console.
- Keep `version` in this `package.json` in step with the app's Version.

## Updating icons / splash

Replace `assets/icon-only.png` (1024×1024) and `assets/splash.png` (2732×2732), then `npm run assets && npx cap sync`.
