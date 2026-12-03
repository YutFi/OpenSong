
<div align="center">

<img src="docs/assets/banner.png" alt="OpenSong: Free music, in your browser. The Equaliser and Visualiser pages, shown playing a generated test tone." width="100%" />

<br />

# OpenSong

**Free, open-source music streaming and discovery that lives in your browser.**
No accounts. No ads. No subscription. No servers of ours. Your library, playlists and listening history never leave your device.

<br />

[![Open OpenSong](https://img.shields.io/badge/%E2%96%B6%20Open%20OpenSong-Live%20app%2C%20no%20sign--up-ff7a45?style=for-the-badge)](https://yutfi.github.io/OpenSong/)

<sub>Opens in your browser. Nothing to install, no account. On a phone, use Share → Add to Home Screen (iPhone) or Install app (Android) to keep it on your home screen.</sub>

<br />

[![Version](https://img.shields.io/badge/Version-0.1.0-ff7a45?style=for-the-badge)](CHANGELOG.md)
[![License](https://img.shields.io/badge/License-GPL--3.0-ff3d6e?style=for-the-badge)](LICENSE)
[![Platform](https://img.shields.io/badge/Installable-PWA-6e56cf?style=for-the-badge)](#features)

![React](https://img.shields.io/badge/React_19-20232a?style=flat-square&logo=react&logoColor=61dafb)
![TypeScript](https://img.shields.io/badge/TypeScript-3178c6?style=flat-square&logo=typescript&logoColor=white)
![Vite](https://img.shields.io/badge/Vite-646cff?style=flat-square&logo=vite&logoColor=white)
![Tailwind CSS](https://img.shields.io/badge/Tailwind_CSS_4-06b6d4?style=flat-square&logo=tailwindcss&logoColor=white)
![Web Audio](https://img.shields.io/badge/Web_Audio_API-ff7a45?style=flat-square)
![Dexie](https://img.shields.io/badge/Dexie_(IndexedDB)-0b0b0f?style=flat-square)
![Vitest](https://img.shields.io/badge/Vitest-6e9f18?style=flat-square&logo=vitest&logoColor=white)
![Playwright](https://img.shields.io/badge/Playwright-2ead33?style=flat-square&logo=playwright&logoColor=white)

[**Open the app**](https://yutfi.github.io/OpenSong/) · [Features](#features) · [How it works](#how-it-works) · [Music sources](#music-sources) · [Install](#install) · [Privacy](#privacy) · [Project structure](#project-structure) · [Known limits](#known-limits)

<sub>The banner shows the app's own Equaliser and Visualiser pages playing two generated test tones (titled "Generated chord demo"). No catalogue music is shown.</sub>

</div>

<br />

OpenSong plays music that is *legally free to stream*: Creative Commons and public-domain recordings from [Jamendo](https://www.jamendo.com), the [Internet Archive](https://archive.org) and [Wikimedia Commons](https://commons.wikimedia.org), plus any audio files you own. Optionally, you can add your own free YouTube key to hear today's popular songs in YouTube's official player. Those songs are free to listen to, not openly licensed, and come with limits (see below). It discovers new releases through the open [MusicBrainz](https://musicbrainz.org) and [ListenBrainz](https://listenbrainz.org) projects, and gives you a serious equaliser, a real-time visualiser, playlists, recommendations and listening statistics, all computed locally.

> **What OpenSong is not.** It is not a way to listen to Spotify, YouTube, Apple Music or other commercial catalogues, and it never will be: it does not scrape them, bypass DRM, or rip audio. If a release is only known as metadata, OpenSong says so and shows no play button. *Knowing a release exists never implies the right to stream it.*

## Features

| | |
| --- | --- |
| ▶️ **Playback** | Queue (play next, add, reorder, remove), shuffle, repeat (off, all, one), crossfade, playback speed, resume where you left off, keyboard shortcuts, lock-screen controls through the Media Session API. |
| 🎚️ **Equaliser** | 5, 10 or 15 bands (±12 dB), 11 presets, your own saved presets, preamp with auto-headroom, bass and treble, loudness lift, balance, stereo width, live response curve, output limiter plus soft clip so boosts cannot clip. |
| 🌈 **Visualiser** | 9 styles driven by the *real* audio signal (`AnalyserNode`), colour, glow, sensitivity and speed controls, presets, immersive fullscreen, low-power mode. If a source cannot be analysed it says so and never fakes motion. |
| 🆕 **New releases** | Catalogue sync while the app is open (new releases every 6 h, trending every 12 h, daily clean-up) and on demand. Filter by date window, type, genre, country, source, independent artists, followed artists and playable-only, grouped by the exact release date each source reports. |
| 🏷️ **Availability labels** | Every release is **Full stream**, **Preview**, **External**, **Metadata only** or **Local file**. |
| 🏠 **Home** | Recently played, continue listening, recommended for you, new releases, trending, independent artists, discover something new, "because you listen to...", favourite genres and your playlists. |
| 📚 **Library** | Import MP3, WAV, FLAC, OGG/Opus and M4A/AAC from files or folders. Tags and cover art are read automatically, duplicates are detected, and everything is stored in the browser (IndexedDB). |
| 🎶 **Playlists** | Create, edit, reorder (drag or menu), cover image, export and import as JSON or M3U/M3U8. |
| ✨ **Recommendations** | A transparent local model (artist and genre affinity with time decay, favourites, follows). Every pick shows *why* it was chosen, and it can be turned off. |
| 📊 **Statistics** | A Wrapped-style summary: time listened, top songs, artists, albums and genres, listening by hour, sessions, "on repeat", busiest month, a rule-based listener type that always shows its reason, and CSV export. |
| 🔎 **Search** | One box across your library, playlists, the local catalogue and every enabled source. |
| 🔒 **Privacy and data** | Backup and restore (JSON), erase everything, a list of the servers contacted, no analytics, no cookies. |
| 📲 **PWA** | Installable. The app shell, your library, playlists and statistics work offline. |

## How it works

```mermaid
flowchart LR
  A["Your audio files"] --> B["Library import<br/>tags and cover art"]
  S["Open sources<br/>Jamendo, Internet Archive,<br/>Wikimedia Commons,<br/>MusicBrainz, ListenBrainz"] --> P["Provider adapters<br/>queue, retry, cache"]
  P --> C["Catalogue sync<br/>deduplicated releases"]
  B --> D[("IndexedDB<br/>library, playlists, history")]
  C --> D
  D --> U["React UI"]
  U --> E["Audio engine<br/>equaliser, limiter, analyser"]
  E --> V["Visualiser and speakers"]
```

1. Each music source is an adapter behind one interface. Every request goes through a serial queue per source with retry, backoff and a cached fallback, so one failing source never blocks the others.
2. Releases are merged by artist and title, keeping the best availability and the exact date the source reports. Dates are never invented.
3. Your library, playlists, favourites and history live in IndexedDB, and the pages update live from it.
4. Playback goes through a Web Audio graph: two decks for crossfade, preamp, EQ bands, bass and treble, stereo width, balance, an output limiter with a soft-clip guard, then an analyser that feeds the visualiser. Streams whose host sends no CORS headers play unprocessed, and the app says so.

## Music sources

| Source | Role | Playback | Key |
| --- | --- | --- | --- |
| Jamendo | Independent music, Creative Commons | Full streams | Your own free client ID |
| Internet Archive | Netlabels, live and historical audio | Full streams, only for items declaring an open licence | None |
| Wikimedia Commons | Freely licensed recordings | Full streams | None |
| ListenBrainz | Fresh releases, community trends | Metadata only | None |
| MusicBrainz | Artist and album encyclopedia | Metadata only | None |
| YouTube (optional, off by default) | Popular music chart for your region | Plays in YouTube's own visible player: no equaliser, visualiser or background play | Your own free Google API key |

Each track shows its licence and a link back to its source. Rate limits and the rules for adding a source are in [docs/PROVIDERS.md](docs/PROVIDERS.md).

## Install

**Just want to listen?** Open the live app: <https://yutfi.github.io/OpenSong/>. It is the version deployed from `main` by GitHub Pages, so changes in open pull requests only appear there after they are merged. The steps below are for running it yourself.

Requires Node.js 22.12 or newer.

```bash
git clone https://github.com/YutFi/OpenSong.git
cd OpenSong
npm install
npm run dev          # http://localhost:5173
```

```bash
npm run build        # type-check + production build into dist/
npm run preview      # serve the build on :4173
npm test             # unit and component tests
npm run e2e          # Playwright tests (build first; see docs/DEVELOPMENT.md)
npm run licenses     # check production dependency licences
```

**Optional: full-length Jamendo streaming.** Jamendo requires a client ID. Create a free one at <https://developer.jamendo.com/v3.0>, then paste it into **Settings → Music sources**. It is stored only in your browser and is never added to backups. Without it, OpenSong still plays Internet Archive and Wikimedia Commons music and your own files.

**Deploy.** Fork the repo, set **Settings → Pages → Source** to **GitHub Actions**, and push to `main`. See [docs/DEPLOYMENT.md](docs/DEPLOYMENT.md), which also covers Netlify, Cloudflare Pages and any static host.

## Privacy

- No accounts, analytics, ads, cookies or telemetry in OpenSong itself, and no backend. (YouTube's player, if you opt in, is separate; see below.)
- Your history, favourites, playlists, library and settings live in your browser (IndexedDB and localStorage).
- Search words and artist names you look up are sent to the sources you have enabled. **Settings → Privacy** lists exactly which hosts are contacted.
- Only if you turn on the optional YouTube source and play a YouTube song: YouTube's own player loads from Google servers and may set its own cookies. OpenSong itself sets none.
- A strict Content-Security-Policy limits the production build to those hosts.
- Full details, written from the code: [docs/PRIVACY.md](docs/PRIVACY.md). What still needs checking on real phones and Windows: [docs/DEVICE_TESTING.md](docs/DEVICE_TESTING.md).

## Project structure

```text
src/
├── audio/        # Web Audio engine, equaliser maths, visualiser drawing, Media Session, YouTube player
├── catalog/      # Catalogue sync and queries
├── providers/    # One adapter per music source
├── store/        # zustand stores (player, settings, UI)
├── lib/          # IndexedDB, library import, queue logic, recommendations, stats, M3U, validation
├── components/   # Player bar, queue, cards, dialogs, charts
└── pages/        # Home, Explore, Search, New releases, Library, Playlists, Equaliser, Visualiser, Stats, Settings ...
e2e/              # Playwright end-to-end tests with generated audio
docs/             # Architecture, providers, deployment, development, testing, limitations, dependency licences
```

Architecture overview: [docs/ARCHITECTURE.md](docs/ARCHITECTURE.md). Bug reports, fixes and new sources are welcome: read [CONTRIBUTING.md](CONTRIBUTING.md) and the [Code of Conduct](CODE_OF_CONDUCT.md). Security issues: [SECURITY.md](SECURITY.md).

## Known limits

OpenSong is early software. This is what has actually been checked, and how.

| Checked | How |
| --- | --- |
| Logic layer: queue, EQ maths, recommender, statistics, sync merge, dedupe and windows, input validation, M3U, backup, HTTP retry and cache, availability labelling | 111 automated unit and component tests (`npm test`) |
| Type safety and the production build | `npm run typecheck`, `npm run build` |
| Real audio in a real browser | 13 Playwright end-to-end tests in desktop Chrome: imports a generated WAV and reads its tags; plays it; measures the live analyser; confirms the equaliser changes a 1 kHz tone by about +12 dB and -12 dB; confirms the limiter keeps a heavily boosted signal under full scale; confirms the visualiser canvas draws from live audio; playlist persistence across reload; offline reload with the service worker; 390 px phone viewport without horizontal overflow; every route renders; no Content-Security-Policy violations in the production build; first load is about 168 KB of gzipped JavaScript and does not load the tag parser until you import files |
| The app keeps working when every music source is unreachable | End-to-end test (the build environment could not reach the provider hosts) |
| Dependencies | 26 production packages, all permissive-licensed and GPL-3.0-compatible ([list](docs/DEPENDENCY_LICENSES.md)). `npm audit --omit=dev` reported 0 known vulnerabilities |

**Not verified.** Please read [docs/KNOWN_LIMITATIONS.md](docs/KNOWN_LIMITATIONS.md) before relying on these:

- **Live responses from Jamendo, Wikimedia Commons and MusicBrainz.** Those adapters are tested against fixtures built from the documented response shapes. The ListenBrainz and Internet Archive shapes were compared with real responses, but none of the five has been run end to end from a browser against the live service.
- **YouTube.** Not run against the live API or the live player. Tests use a fixture and a fake player. See [docs/PROVIDERS.md](docs/PROVIDERS.md).
- Whether each remote audio host sends the CORS headers the equaliser and visualiser need. When one does not, OpenSong plays the stream unprocessed and says so.
- Lock-screen and background playback on real iOS and Android devices.
- Firefox and Safari (only Chrome was tested).
- The GitHub Actions workflows and the GitHub Pages deployment (their YAML parses, but they have not run).
- Screen-reader behaviour. Labels and keyboard support are in place, but there has been no assistive-technology testing.

No source currently returns preview-only streams, so the **Preview** label exists in the data model but you should not expect to see it yet.

<div align="center">

<br />

<sub>Music remains the property of its artists and is played only under the terms each source publishes. Licensed under the <a href="LICENSE">GNU General Public License v3.0 only</a>.</sub>

<br />

**OpenSong** · Free music, in your browser.

</div>
