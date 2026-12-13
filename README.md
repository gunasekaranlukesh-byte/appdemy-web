# Appdemy

Tamil Nadu State Board (Samacheer Kalvi) learning platform for Standards 9–12: video lessons, chapter quizzes, AI focus tracking, an AI voice teacher that explains doubts out loud in Tamil or English, live doubt clearing with teachers, and weekly parent reports. Bilingual (English / தமிழ்), installable as a PWA.

**Production:** https://appdemy.in · **Stack:** Next.js 14 (App Router) · Supabase (Postgres, Auth, Storage, Realtime) · Razorpay · Tailwind · Vercel

## Roles & pages

| Role | Pages |
|---|---|
| Student | `/dashboard` `/ask` (AI voice teacher) `/learn` `/learn/[chapterId]` `/quizzes` `/quizzes/[chapterId]` `/doubts` `/focus` `/pricing` |
| Teacher | `/dashboard` `/doubts` `/teacher/students` `/teacher/analytics` |
| Parent | `/dashboard` `/parent/progress` `/parent/reports` |
| Content manager | `/dashboard` `/admin/content` `/content-mgr/review` |
| Admin | `/dashboard` `/admin/ai-teacher` `/admin/users` `/admin/analytics` `/admin/revenue` `/admin/content` `/admin/settings` |
| Super admin | everything above + `/super-admin/system` |

New users sign up with phone OTP as student, teacher or parent. Admin roles are assigned from `/admin/users`.

## Native apps

iPad/iPhone and Android apps live in [`native/`](native/README.md) (Capacitor). They load the live site, so web deploys update the apps instantly. Run on an iPad: `cd native && npm install && npm run ios`.

## Local development

```bash
nvm use            # Node 20
npm install
cp .env.example .env.local   # fill in Supabase + Razorpay test keys
npm run dev        # http://localhost:3000
npm run check      # lint + production build (same as CI)
```

Database: run `supabase/schema.sql`, then each file in `supabase/migrations/` in order, in the Supabase SQL editor. See [DEPLOY.md](DEPLOY.md).

## Workflow, versioning and releases

See [CONTRIBUTING.md](CONTRIBUTING.md). In short: branch → PR (Vercel preview + CI) → squash-merge to `main` (auto-deploys production) → release-please bumps the version and changelog.

## AI teacher

Two providers, chosen by an admin at **Settings → AI Teacher** (`/admin/ai-teacher`), where the API keys are also added:

- **Gemini Live**: real-time voice conversation like the Gemini app. Students can interrupt it, and it speaks Tamil and English. The browser gets a single-use, short-lived token from `/api/ai-teacher/live-token`; the Gemini key, system instruction and syllabus context are locked into that token on the server.
- **Claude step-by-step**: voice, text or photo questions answered step by step and read aloud (`/api/ai-teacher`).

Both answer **only from the student's syllabus**, or only from the open chapter if the admin sets that scope. They teach from each chapter's **AI teacher notes** (Content Manager → Chapter), its lessons and its question bank. Requires migrations 003 and 004.

Health check: `GET /api/health` returns version, commit and environment.
