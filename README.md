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
| Admin | `/dashboard` `/admin/users` `/admin/analytics` `/admin/revenue` `/admin/content` `/admin/settings` |
| Super admin | everything above + `/super-admin/system` |

New users sign up with phone OTP as student, teacher or parent. Admin roles are assigned from `/admin/users`.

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

Health check: `GET /api/health` returns version, commit and environment.
