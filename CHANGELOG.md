# Changelog

All notable changes to this project are documented here. This file is maintained automatically by release-please from Conventional Commit messages.

## [1.1.0](https://github.com/gunasekaranlukesh-byte/appdemy-web/compare/appdemy-web-v1.0.0...appdemy-web-v1.1.0) (2026-12-15)


### Features

* add admin content management panel ([fe62b62](https://github.com/gunasekaranlukesh-byte/appdemy-web/commit/fe62b62b2e89b7f8f9897a3fef3330b292489658))
* add admin users, analytics, and settings pages ([aa69746](https://github.com/gunasekaranlukesh-byte/appdemy-web/commit/aa69746a88de98e41494cf0f19034bbed922767c))
* add file upload support for lessons and questions ([9800c8a](https://github.com/gunasekaranlukesh-byte/appdemy-web/commit/9800c8a183d94e1945e498475bd79149f3578efb))
* AI voice teacher (Gemini Live + Claude), email login and full app ([#2](https://github.com/gunasekaranlukesh-byte/appdemy-web/issues/2)) ([7ba44df](https://github.com/gunasekaranlukesh-byte/appdemy-web/commit/7ba44dfe48aac08335cff8819e62693a8a687d39))
* **course:** interactive bilingual lessons, Course Library and Maths Unit 1 pilot ([#17](https://github.com/gunasekaranlukesh-byte/appdemy-web/issues/17)) ([98ab810](https://github.com/gunasekaranlukesh-byte/appdemy-web/commit/98ab81033bde8de74c8057eb35003a363c117bca))
* **nav:** let teachers and admins open the AI teacher to try it ([#14](https://github.com/gunasekaranlukesh-byte/appdemy-web/issues/14)) ([17d34b1](https://github.com/gunasekaranlukesh-byte/appdemy-web/commit/17d34b1f04a2406c9ba7e133dc7cbb4fcb1922e0))


### Bug Fixes

* **auth:** app stuck on Loading after token refresh (Supabase auth-lock deadlock); add startup timeouts ([#15](https://github.com/gunasekaranlukesh-byte/appdemy-web/issues/15)) ([6489dc3](https://github.com/gunasekaranlukesh-byte/appdemy-web/commit/6489dc3a6adb3154bcfa6b81ba13073e5671b530))
* **auth:** don't show 'Complete your profile' to signed-up users; recover from duplicate profile ([#16](https://github.com/gunasekaranlukesh-byte/appdemy-web/issues/16)) ([04af086](https://github.com/gunasekaranlukesh-byte/appdemy-web/commit/04af08695925b627b899c4be9563dc7488160cc9))
* **auth:** log in by pasting the email link (default Supabase emails send links, not codes) ([#13](https://github.com/gunasekaranlukesh-byte/appdemy-web/issues/13)) ([0c29aa3](https://github.com/gunasekaranlukesh-byte/appdemy-web/commit/0c29aa35bd62087554b44451aaa80d7fdedfcae7))
* re-transfer analytics and users pages (fix transfer corruption) ([82b0ba1](https://github.com/gunasekaranlukesh-byte/appdemy-web/commit/82b0ba1526cb2630ff299e9a30c6a264a428917e))
* re-transfer settings page (fix null byte corruption) ([a472f3f](https://github.com/gunasekaranlukesh-byte/appdemy-web/commit/a472f3f2139ecaf3d59339f02ebb1d249209ac46))

## 1.0.0

* Initial release: landing page, phone OTP auth, student lessons, quizzes, focus tracker, doubts chat, admin content manager, users, analytics and settings.
