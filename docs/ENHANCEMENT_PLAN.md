# Enhancement plan (audit of version 0.1.0)

This is the Phase 1 output of the "mobile-first, multi-source" enhancement. It records what the repository already does (so nothing is rebuilt), what the baseline checks showed, and the gaps that the later phases close. It is based on reading the source, not on assumptions.

## Baseline (main at `81549d0`)

| Check | Result |
|---|---|
| `npm run typecheck` | passes |
| `npm test` (Vitest, jsdom) | 118 tests in 10 files, all pass |
| `npm run build` | succeeds; PWA precache 65 entries (about 1 MiB) |
| `npm run e2e` (Playwright, headless Chromium) | 16 of 16 pass |
| `npm audit --omit=dev` | 0 vulnerabilities |

Everything above ran in a headless desktop Chromium. Nothing has been run on a real iPhone, iPad, Android phone or Windows machine, in Safari or Edge, or against the live provider APIs.

## What already exists (keep, extend, do not duplicate)

- **Provider adapters** (`src/providers/*`): `MusicProvider` interface, six adapters (Jamendo, Internet Archive, Wikimedia Commons, ListenBrainz, MusicBrainz, YouTube), a registry, and a shared `fetchJson` layer with per-provider queue, retry with backoff, IndexedDB cache with TTL and stale fallback, and health counters.
- **YouTube** is already an opt-in provider: Data API v3 search and most-popular chart through the user's own key, a visible official IFrame player (`YouTubeStage`, `audio/ytPlayer.ts`), embeddable-only results, hand-over between embed and the audio engine, and an e2e test using a fake player. It never extracts audio.
- **Audio engine** (`src/audio/engine.ts`): two-deck Web Audio graph, 5/10/15-band EQ, preamp, bass/treble, loudness, width, balance, limiter plus soft clip, crossfade, speed, analyser, bypass element for streams without CORS, Media Session binding.
- **Storage**: Dexie database `opensong` (schema v1), `settings` in localStorage, backup and restore that exclude audio and API keys.
- **UI**: responsive shell, desktop sidebar, phone bottom tabs plus a "More" sheet, mini player, Now Playing, queue drawer, 15 pages, safe-area helpers, reduced-motion media query.
- **PWA**: manifest, Workbox precache, audio never cached, production CSP meta tag.
- **Docs**: README, CHANGELOG, ARCHITECTURE, PROVIDERS, INSTALLATION, DEVELOPMENT, DEPLOYMENT, TESTING, KNOWN_LIMITATIONS, DEPENDENCY_LICENSES, BUILD_REPORT.

## Gaps against the brief

| # | Gap found in the code | Phase |
|---|---|---|
| 1 | Phone bottom tabs are Home, Search, New, Library, More. The brief asks for Home, Explore, Search, Library, Settings; Explore and Settings are only reachable through "More". | 2 |
| 2 | No iOS PWA meta tags in `index.html` (`apple-mobile-web-app-capable`, status-bar style, title) and only a 192 px touch icon (iOS expects 180 px). | 2 / 6 |
| 3 | Now Playing and mini-player layouts have never been checked in landscape or on short screens (only a 390 px portrait overflow test exists). | 2 |
| 4 | Search has result-type tabs (songs, albums, artists, playlists) but no source filter (All, YouTube, Jamendo, Internet Archive, Wikimedia Commons, My library). Tracks are de-duplicated only by id. | 5 |
| 5 | Provider capabilities (can stream, needs key, supports EQ, supports offline, licence text) are free-form strings on each provider, not a typed structure the UI can query. | 3 |
| 6 | YouTube: no quota counter, no "quota exhausted" state, no API-key validation button, no pagination, no artist or channel search. Quota exhaustion currently surfaces only as a generic provider error. | 4 |
| 7 | `docs/PRIVACY.md` does not exist (the privacy information is in Settings and PROVIDERS). | 9 |
| 8 | No test of a Dexie schema upgrade, because the schema is still v1. Any change to tables in later phases needs a versioned migration and a test. | as needed |
| 9 | Windows: keyboard shortcuts, a fullscreen visualiser and drag-and-drop import on the Library page exist (drops elsewhere were lost and the browser would open the file). There is no large-library (windowed list) handling. | 8 |
| 10 | Docs claim "Never run against the live YouTube Data API". This stays true until it is tried with a real key, and must be reported plainly. | all |

## Status (updated as pull requests open)

| Phase | Pull request |
|---|---|
| 2 Mobile-first UI | #3 |
| 4 YouTube hardening | #4 |
| 5 Unified discovery | #5 (stacked on #4) |
| 8 Windows: window-wide drag and drop | #6 |
| 7, 9 Privacy page, real-device checklist | #7 |
| 3 Provider capabilities | #9 |
| 6 PWA manifest | #10 |
| Windowed lists for large libraries | #11 |
| README live-app button | #8 |

## Deliberate non-goals

- **Google account / OAuth playlist import.** The brief makes it optional ("if implemented"). It would add an OAuth client ID, consent-screen verification and token handling for a static site, with real privacy and policy cost. It is not planned; YouTube references can already be saved locally and added to playlists without an account.
- **Background playback for YouTube, equaliser or visualiser on YouTube audio, offline YouTube.** Not possible within the official player's rules.
- **Any backend, analytics, or paid service.**

## Phases and pull requests

Each phase is its own pull request from `main`, reviewable alone, and is not merged without the owner's go-ahead.

1. **Audit** (this document). No code changes.
2. **Mobile-first UI**: tab bar per the brief, iOS PWA meta and icon, landscape and short-screen layouts for the player, touch target sizes, tests at phone sizes and orientations.
3. **Provider architecture**: typed capability descriptor on every provider and a Settings view built from it. No behaviour change for existing sources.
4. **YouTube hardening**: quota tracking and exhaustion state, key validation, pagination, error classification, tests with mocked responses (labelled as mocked).
5. **Unified discovery**: source filter on Search, source and availability shown on every result, conservative duplicate detection (same recording only when artist, title and close duration agree).
6. **PWA and offline**: review of cache rules and offline behaviour, install guidance per platform.
7. **iOS and Android verification**: this needs real devices. I can write the manual test checklist and automated emulation checks, but cannot sign off a platform from here.
8. **Windows polish**: drag-and-drop import, large-list handling, shortcut review.
9. **Docs and deployment**: README, CHANGELOG, PRIVACY, PROVIDERS, KNOWN_LIMITATIONS, TESTING updated to match what was actually built and tested.

After each phase the typecheck, unit tests, build and Playwright run are repeated, and anything not verified is added to `docs/KNOWN_LIMITATIONS.md`.
