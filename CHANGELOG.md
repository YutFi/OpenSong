# Changelog

All notable changes are recorded here. The format follows [Keep a Changelog](https://keepachangelog.com/en/1.1.0/) and the project uses [semantic versioning](https://semver.org/).

## [Unreleased]

### Added
- Smart auto-play: play one song and OpenSong keeps going by itself. When your queue runs low it quietly adds similar songs (same genre or artists you already listen to, played songs and recent repeats avoided, playable songs first). Your own queue always plays first and is never reordered; recommended songs are marked "Auto" and sit after it. New Up next card on Now playing, a queue drawer split into Your queue / Auto-play with clear, move, remove and "add to my queue", an Auto-play switch in the player and in Settings (on by default, remembered), and a setting for how many recent songs to avoid repeating. Turn it off and nothing is added and playback stops when your queue ends.
- Long track lists (over 150 rows, e.g. a big library) render only the rows near the screen, with no new dependency. In a headless-Chromium measurement with 5,000 tracks the Library page went from about 160,000 to about 1,200 DOM nodes, load from about 7.9 s to 2.3 s, and 20 scrolled frames from about 1.5 s to 0.47 s. Shorter lists are unchanged.
- Web app manifest: a stable `id`, `orientation`, and two shortcuts (Search, My Library) on the installed app's icon menu where the platform shows them.
- Every source now declares typed capabilities (how it plays, whether it needs a key, whether the equaliser and visualiser can apply, never offline). Settings → Music sources shows them as plain-language chips. No change to how sources behave.
- `docs/PRIVACY.md` (which host receives what, per source) and `docs/DEVICE_TESTING.md` (a checklist for testing on real iPhone, Android and Windows devices).
- Drag audio files anywhere onto the window (desktop browsers) to add them to the library, with a drop hint. Before, only the Library page accepted drops and a missed drop would open the file in the browser. Dropped folders are not read; use Add folder.
- Search has source filters (All sources, My library, and each enabled source). Each result shows its source and licence. An unavailable source is reported on the page instead of silently missing. With only YouTube selected, "Load more" pages through results and the Artists tab searches YouTube channels (both show their quota cost).
- Search collapses the same recording found in several places only when artist and title match and both lengths are known and within 3 seconds; the best copy is shown with "also on …".
- YouTube: local quota estimate (search 100 units, list calls 1) with a meter in Settings, a clear "quota used up" state that pauses YouTube calls until the next Pacific day, a **Check key** button that explains invalid keys, a disabled API and referrer restrictions, result pagination (`searchVideos`) and channel search (`searchChannels`) in the provider, merging of identical simultaneous requests, and no search for queries under 3 characters.
- The HTTP layer keeps the error body of failed requests and supports cancelling a request before it is sent (`beforeNetwork`, `NoRetryError`).
- Phone navigation now follows the five sections Home, Explore, Search, Library and Settings. A top bar with an "All pages" menu reaches everything else (New releases, Trending, Artists, Playlists, Favourites, Recently played, Equaliser, Visualiser, Statistics).
- iOS home-screen metadata (`apple-mobile-web-app-*`) and a 180 px touch icon.
- Now Playing has a landscape layout for phones held sideways (artwork left, controls right, no scrolling to reach play). Left and right safe-area insets are respected for notched phones.
- Icon buttons grow to 44 px on touch screens.
- Optional YouTube source (off by default, your own free Google API key): popular music chart and search, played in YouTube's official visible embedded player. No audio extraction. Equaliser, visualiser, crossfade, speed and background play do not apply to these songs. Catalogue entries from YouTube are removed after 30 days.
- "Listen now" shelf on Home with recent releases you can play.

### Fixed
- The logo gradient did not render on phones because a hidden copy of the logo in the desktop sidebar owned the shared SVG id. Each logo now has its own id.
- New releases on phones: the four filter dropdowns no longer run off the right edge (2×2 grid), and switches now show visible labels (also the Equaliser "on" switch).

### Changed
- New releases opens on "Listen now" (only releases with a legal stream) when the catalogue has any; "Everything" shows info-only releases too.

### Tests
- Browser test with 600 tracks: few rows in the DOM, and the last track is still reachable by scrolling.
- Browser test that reads the built manifest and checks that its id, display mode, icons (including maskable) and shortcut icons exist and load. This checks installability criteria, not an actual install on a device.
- Unit tests that keep each source's capabilities consistent with its declared key requirement, and a browser test for the Settings chips.
- Browser test for window-wide drag and drop, including that the Library page's own drop target does not import twice. Uses synthetic drag events in Chromium, not a real file drag from Windows Explorer.
- 13 new tests for the YouTube quota, error classification, paging, channel mapping and key validation. They use a stubbed `fetch` and hand-written response bodies (**mocked**); they do not show how the live API behaves.
- Two browser tests emulate a touch phone: tab bar and icon-button sizes (44 px), the "All pages" menu, and the landscape Now Playing layout (844 × 390). These are emulation in headless Chromium, not a real device.
- New browser test checks that no element on New releases is wider than a 390 px screen and that switch labels are visible text.

## [0.1.0]

First public version.

### Added
- Local-first PWA: playback with queue, shuffle, repeat, crossfade, speed, session resume, Media Session controls.
- Equaliser (5 / 10 / 15 bands, presets, saved presets, preamp with auto-headroom, bass / treble, loudness, balance, stereo width), output limiter with soft-clip guard.
- Real-time visualiser with 9 styles and immersive mode.
- Provider adapters: Jamendo, Internet Archive, Wikimedia Commons, ListenBrainz, MusicBrainz.
- Automatic catalogue sync, New releases and Trending pages, availability labels, follow artists.
- Library import with tag and cover-art reading, playlists with JSON / M3U import and export.
- Local recommendations with visible reasons, listening statistics with Wrapped-style summary.
- Unified search, settings, privacy controls, backup and restore, offline support.

### Known limitations
See `docs/KNOWN_LIMITATIONS.md`. Notably: live Jamendo, Wikimedia Commons and MusicBrainz responses, real-device background playback, Firefox / Safari, and the GitHub workflows were not verified.
