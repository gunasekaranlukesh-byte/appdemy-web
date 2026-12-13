# Contributing to Appdemy

## Branches

| Branch | Purpose | Deploys to |
|---|---|---|
| `main` | Always releasable. Protected: changes only via PR. | **Production** (appdemy.in) on every merge |
| `feat/<short-name>` | New features | Vercel **Preview** URL per push |
| `fix/<short-name>` | Bug fixes | Vercel Preview |
| `chore/…`, `docs/…` | Tooling, docs | Vercel Preview |

## Day-to-day flow

```bash
git checkout main && git pull
git checkout -b feat/quiz-timer
# …code…
npm run check                       # lint + build, same as CI
git commit -am "feat(quiz): add countdown timer"
git push -u origin feat/quiz-timer  # then open a PR on GitHub
```

1. Open a PR into `main`. Vercel comments a **preview URL**; GitHub Actions runs **CI** (lint + build) and checks the **PR title**.
2. Test on the preview URL (phone width + Tamil).
3. **Squash and merge.** The PR title becomes the commit on `main`, and Vercel deploys it to production.
4. Delete the branch.

## Commit / PR title format (Conventional Commits)

`type(scope): summary`. Examples:

- `feat(parent): weekly report PDF` → minor release (1.**1**.0)
- `fix(auth): retry OTP on timeout` → patch release (1.0.**1**)
- `feat!: drop 9th standard` or a `BREAKING CHANGE:` footer → major release (**2**.0.0)
- `docs:`, `chore:`, `ci:`, `refactor:`, `style:`, `test:` → no release

## Versioning & releases (automatic)

[release-please](https://github.com/googleapis/release-please) watches `main`:

1. After each merge it opens or updates a PR called **"chore(main): release x.y.z"** with the version bump in `package.json` and the new `CHANGELOG.md` section.
2. When you're ready to cut a release, merge that PR. It tags `vX.Y.Z` and publishes a GitHub Release.
3. The running version and commit are visible at `/api/health` and on `/super-admin/system`.

## Database changes

Never edit `supabase/schema.sql` for an existing database. Add a new numbered file in `supabase/migrations/` (e.g. `003_add_badges.sql`), make it safe to re-run, mention it in the PR, and run it in the Supabase SQL editor **before** merging code that depends on it.

## Environment variables

Set them in Vercel → Project → Settings → Environment Variables (Production and Preview). Never commit `.env.local`.

| Name | Where used |
|---|---|
| `NEXT_PUBLIC_SUPABASE_URL`, `NEXT_PUBLIC_SUPABASE_ANON_KEY` | Browser + server |
| `SUPABASE_SERVICE_ROLE_KEY` | Server only (payment verification) |
| `RAZORPAY_KEY_ID`, `RAZORPAY_KEY_SECRET` | Server only |
| `NEXT_PUBLIC_RAZORPAY_KEY_ID` | Browser checkout |
| `GEMINI_API_KEY` | Server only (Gemini Live voice teacher). Can instead be added in-app: Settings → AI Teacher |
| `ANTHROPIC_API_KEY` | Server only (step-by-step AI teacher). Can instead be added in-app |
| `AI_TEACHER_MODEL`, `AI_DAILY_LIMIT_FREE`, `AI_DAILY_LIMIT_PAID` | Optional AI teacher settings |

## Rollback

Vercel → Deployments → pick the last good production deployment → **Promote to Production** (instant). Then `git revert` the bad commit through a PR.
