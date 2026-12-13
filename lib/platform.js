'use client'
// Detects when Appdemy runs inside the native iPad/iPhone or Android app (Capacitor shell).

export function nativePlatform() {
  if (typeof window === 'undefined') return null
  const cap = window.Capacitor
  if (!cap?.isNativePlatform?.()) return null
  return cap.getPlatform?.() || null // 'ios' | 'android'
}

export const isNativeApp = () => !!nativePlatform()

// Apple requires in-app purchase for digital subscriptions bought inside an iOS app,
// so the iOS app doesn't sell plans; students subscribe on the website.
export const canPurchaseInApp = () => nativePlatform() !== 'ios'
