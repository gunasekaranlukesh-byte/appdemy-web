#!/usr/bin/env bash
# Run Appdemy on this Mac and open it on an iPad/phone over a secure https link.
# Usage:  bash scripts/ipad-test.sh
# (iPad Safari only allows the microphone on https pages, so a plain http://192.168… link won't work for the voice teacher.)
set -euo pipefail
cd "$(dirname "$0")/.."

say() { printf "\n\033[1;38;5;202m▶ %s\033[0m\n" "$1"; }

# ── 1. Tools ─────────────────────────────────────────────
command -v node >/dev/null || { echo "Node.js is missing. Install it with:  brew install node@20"; exit 1; }
command -v cloudflared >/dev/null || { say "Installing cloudflared (secure tunnel, free, no account)…"; brew install cloudflared; }

say "Installing app dependencies…"
npm install --no-audit --no-fund --loglevel=error

# ── 2. Settings / keys (stay on this Mac in .env.local, never committed) ──
if [ ! -f .env.local ]; then
  say "Fetching your Supabase/Razorpay settings from Vercel (log in if a browser opens)…"
  npx --yes vercel@latest link --yes --project appdemy-web || true
  npx --yes vercel@latest env pull .env.local --environment=production --yes || true
  touch .env.local
fi

need() {
  local name="$1" prompt="$2" secret="${3:-}"
  if ! grep -qE "^${name}=.+" .env.local; then
    if [ -n "$secret" ]; then read -rsp "$prompt: " val; echo; else read -rp "$prompt: " val; fi
    [ -n "$val" ] && { sed -i '' "/^${name}=/d" .env.local 2>/dev/null || true; echo "${name}=${val}" >> .env.local; }
  fi
}
need NEXT_PUBLIC_SUPABASE_URL "Supabase Project URL (Supabase → Settings → API)"
need NEXT_PUBLIC_SUPABASE_ANON_KEY "Supabase anon public key" secret
need SUPABASE_SERVICE_ROLE_KEY "Supabase service_role key (stays on this Mac)" secret
need GEMINI_API_KEY "Gemini API key from aistudio.google.com/apikey (Enter to skip)" secret

if grep -qE "^GEMINI_API_KEY=.+" .env.local && ! grep -q "^AI_TEACHER_PROVIDER=" .env.local; then
  if grep -qE "^ANTHROPIC_API_KEY=.+" .env.local; then echo "AI_TEACHER_PROVIDER=both" >> .env.local; else echo "AI_TEACHER_PROVIDER=gemini" >> .env.local; fi
fi

# ── 3. Build & start ─────────────────────────────────────
say "Building the app (about a minute)…"
npm run build >/tmp/appdemy-build.log 2>&1 || { tail -30 /tmp/appdemy-build.log; exit 1; }

PORT=3123
npx next start -p $PORT >/tmp/appdemy-server.log 2>&1 &
SERVER=$!
LOG=/tmp/appdemy-tunnel.log
cloudflared tunnel --no-autoupdate --url http://localhost:$PORT >"$LOG" 2>&1 &
TUNNEL=$!
trap 'echo; echo "Stopping…"; kill $SERVER $TUNNEL 2>/dev/null || true' EXIT INT TERM

say "Creating a secure link for your iPad…"
URL=""
for _ in $(seq 1 40); do
  URL=$(grep -oE "https://[a-z0-9-]+\.trycloudflare\.com" "$LOG" | head -1 || true)
  [ -n "$URL" ] && break
  sleep 1
done
[ -z "$URL" ] && { echo "Couldn't create the link. Log:"; tail -20 "$LOG"; exit 1; }

echo
echo "────────────────────────────────────────────────────────"
echo "  Open this on the iPad (Safari):  $URL"
echo "  AI teacher directly:             $URL/ask"
echo "────────────────────────────────────────────────────────"
npx --yes qrcode-terminal@0.12.0 "$URL" 2>/dev/null || true
cat <<TIP

On the iPad:
  1. Scan the QR code with the Camera app (or type the link in Safari).
  2. Log in with your phone number + OTP.
  3. Tap "AI Teacher" → "Start talking" → Allow microphone.
  4. To install it like an app: Share button → "Add to Home Screen".

Keep this Terminal window open while testing. Press Ctrl+C to stop.
TIP
wait $SERVER
