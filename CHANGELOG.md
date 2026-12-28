# Changelog

All notable changes to this project are documented here. This file is maintained automatically by release-please from Conventional Commit messages.

## [1.1.0](https://github.com/gunasekaranlukesh-byte/appdemy-web/compare/appdemy-web-v1.0.0...appdemy-web-v1.1.0) (2026-12-28)


### Features

* add admin content management panel ([fe62b62](https://github.com/gunasekaranlukesh-byte/appdemy-web/commit/fe62b62b2e89b7f8f9897a3fef3330b292489658))
* add admin users, analytics, and settings pages ([aa69746](https://github.com/gunasekaranlukesh-byte/appdemy-web/commit/aa69746a88de98e41494cf0f19034bbed922767c))
* add file upload support for lessons and questions ([9800c8a](https://github.com/gunasekaranlukesh-byte/appdemy-web/commit/9800c8a183d94e1945e498475bd79149f3578efb))
* AI voice teacher (Gemini Live + Claude), email login and full app ([#2](https://github.com/gunasekaranlukesh-byte/appdemy-web/issues/2)) ([7ba44df](https://github.com/gunasekaranlukesh-byte/appdemy-web/commit/7ba44dfe48aac08335cff8819e62693a8a687d39))
* **course:** interactive bilingual lessons, Course Library and Maths Unit 1 pilot ([#17](https://github.com/gunasekaranlukesh-byte/appdemy-web/issues/17)) ([98ab810](https://github.com/gunasekaranlukesh-byte/appdemy-web/commit/98ab81033bde8de74c8057eb35003a363c117bca))
* **lessons:** interactive video lesson for Maths Unit 1 Lesson 1 (voice-over, animation, your-turn activities) ([#23](https://github.com/gunasekaranlukesh-byte/appdemy-web/issues/23)) ([7a37c49](https://github.com/gunasekaranlukesh-byte/appdemy-web/commit/7a37c499915c667495ba808acb30d93861c4d7bf))
* **lessons:** Tanglish mode + shared video lesson player; Science U1 L1 (inertia & momentum) video lesson; Science Unit 1 course pack ([#27](https://github.com/gunasekaranlukesh-byte/appdemy-web/issues/27)) ([ea77fe5](https://github.com/gunasekaranlukesh-byte/appdemy-web/commit/ea77fe5ff3bb4e8a64242571779d094c1535e509))
* **nav:** let teachers and admins open the AI teacher to try it ([#14](https://github.com/gunasekaranlukesh-byte/appdemy-web/issues/14)) ([17d34b1](https://github.com/gunasekaranlukesh-byte/appdemy-web/commit/17d34b1f04a2406c9ba7e133dc7cbb4fcb1922e0))
* **voice:** Eleven v4 for lesson narration by default, with a model picker in Admin → AI Teacher ([#30](https://github.com/gunasekaranlukesh-byte/appdemy-web/issues/30)) ([f64a9aa](https://github.com/gunasekaranlukesh-byte/appdemy-web/commit/f64a9aa971ec0dc7f7e39075160430d660987922))
* **voice:** ElevenLabs lesson voice + worker diagnostics ([#26](https://github.com/gunasekaranlukesh-byte/appdemy-web/issues/26)) ([edb1bdc](https://github.com/gunasekaranlukesh-byte/appdemy-web/commit/edb1bdc15e793e0c9d05f4ca4a5b96e04ed85074))
* **voice:** free nightly voice queue — lessons register their lines, a cron records them within the Gemini free allowance ([#25](https://github.com/gunasekaranlukesh-byte/appdemy-web/issues/25)) ([b71478d](https://github.com/gunasekaranlukesh-byte/appdemy-web/commit/b71478d60577dbd650b4b1d32e8ef61842492e4c))
* **voice:** natural Gemini teacher voice for video lessons (English + Tamil), cached per line, device voice fallback ([#24](https://github.com/gunasekaranlukesh-byte/appdemy-web/issues/24)) ([1daccdb](https://github.com/gunasekaranlukesh-byte/appdemy-web/commit/1daccdb078d3e66ae457fffd2b24dbe88ea2e16c))
* ஆppdemy logo rollout + QA fixes (DB health check, daily keep-alive) ([#20](https://github.com/gunasekaranlukesh-byte/appdemy-web/issues/20)) ([313e369](https://github.com/gunasekaranlukesh-byte/appdemy-web/commit/313e369e9891c8ac3dd963f51a511845da8d3e04))


### Bug Fixes

* **auth:** app stuck on Loading after token refresh (Supabase auth-lock deadlock); add startup timeouts ([#15](https://github.com/gunasekaranlukesh-byte/appdemy-web/issues/15)) ([6489dc3](https://github.com/gunasekaranlukesh-byte/appdemy-web/commit/6489dc3a6adb3154bcfa6b81ba13073e5671b530))
* **auth:** don't show 'Complete your profile' to signed-up users; recover from duplicate profile ([#16](https://github.com/gunasekaranlukesh-byte/appdemy-web/issues/16)) ([04af086](https://github.com/gunasekaranlukesh-byte/appdemy-web/commit/04af08695925b627b899c4be9563dc7488160cc9))
* **auth:** log in by pasting the email link (default Supabase emails send links, not codes) ([#13](https://github.com/gunasekaranlukesh-byte/appdemy-web/issues/13)) ([0c29aa3](https://github.com/gunasekaranlukesh-byte/appdemy-web/commit/0c29aa35bd62087554b44451aaa80d7fdedfcae7))
* **lessons:** Continue button stuck on first step; no video flash or page jump when a lesson opens ([#22](https://github.com/gunasekaranlukesh-byte/appdemy-web/issues/22)) ([70d3e50](https://github.com/gunasekaranlukesh-byte/appdemy-web/commit/70d3e50683f958eaabbdcdec9234849777082ec2))
* **lessons:** play recorded voice via Web Audio (reliable on iPad); switching language mid-lesson uses the recorded voice immediately ([#29](https://github.com/gunasekaranlukesh-byte/appdemy-web/issues/29)) ([87067a2](https://github.com/gunasekaranlukesh-byte/appdemy-web/commit/87067a2f071b9359a8cdacea91a42f9221cfee6f))
* re-transfer analytics and users pages (fix transfer corruption) ([82b0ba1](https://github.com/gunasekaranlukesh-byte/appdemy-web/commit/82b0ba1526cb2630ff299e9a30c6a264a428917e))
* re-transfer settings page (fix null byte corruption) ([a472f3f](https://github.com/gunasekaranlukesh-byte/appdemy-web/commit/a472f3f2139ecaf3d59339f02ebb1d249209ac46))
* **voice:** recorded lesson audio plays without a login (no robot voice after the session expires); retry once; resume paused iPad audio ([#31](https://github.com/gunasekaranlukesh-byte/appdemy-web/issues/31)) ([502b553](https://github.com/gunasekaranlukesh-byte/appdemy-web/commit/502b5530561517803e185818ecbd9eaa104f3593))
* **voice:** respect ElevenLabs parallel-request limit (2 at a time, wait and retry when busy) ([#28](https://github.com/gunasekaranlukesh-byte/appdemy-web/issues/28)) ([b866521](https://github.com/gunasekaranlukesh-byte/appdemy-web/commit/b866521fb7781c8b81cd9eb98ed8b190f76f8c8d))

## 1.0.0

* Initial release: landing page, phone OTP auth, student lessons, quizzes, focus tracker, doubts chat, admin content manager, users, analytics and settings.
