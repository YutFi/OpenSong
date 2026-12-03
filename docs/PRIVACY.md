# Privacy

OpenSong is a static web app. There is no OpenSong server, no account, no analytics and no tracking. Everything you create stays in your browser. The only network traffic is to the music sources you have enabled.

This page is written from the source code. If you add or change a source, update the table below in the same pull request.

## What stays on your device

Stored in your browser (IndexedDB and localStorage): imported audio files and cover art, playlists, favourites, followed artists, listening history, statistics, equaliser presets, cached catalogue entries, cached API responses, recent searches, settings, and any API keys you type in.

- **Backup** (Settings → Privacy) exports playlists, favourites, follows, history and settings. It deliberately leaves out audio files and your API keys.
- **Erase everything** (Settings → Privacy) removes all of the above.
- Clearing site data or switching browsers resets everything that is not in a backup.

## What is sent, and to whom

Requests go straight from your browser to the source. Your IP address and browser details are visible to that source, as with any website.

| Source | Contacted hosts | What is sent |
|---|---|---|
| Internet Archive | `archive.org`, `*.archive.org` | Search words, genre names, item ids. Audio and artwork are fetched from the same hosts when you play. |
| Wikimedia Commons | `commons.wikimedia.org`, `upload.wikimedia.org` | Search words and genre names. Audio and artwork from `upload.wikimedia.org`. |
| Jamendo (needs your client ID) | `api.jamendo.com`, `*.jamendo.com` | Search words, genre names, artist names, track ids, and **your Jamendo client ID**. Audio and artwork from `*.jamendo.com`. |
| ListenBrainz | `api.listenbrainz.org`, `coverartarchive.org` | Requests for the project-wide fresh-releases feed. No account and no listening history is sent. Cover art from the Cover Art Archive. |
| MusicBrainz | `musicbrainz.org`, `coverartarchive.org` | Search words and artist names. Cover art from the Cover Art Archive. |
| YouTube (optional, off by default, needs your API key) | `www.googleapis.com`, `www.youtube.com`, `*.ytimg.com` | Search words and chart region, and **your YouTube Data API key**, sent to Google's API. When you play a YouTube song, YouTube's own player and thumbnails load from Google servers, and Google may set its own cookies. Google's terms and privacy policy apply to that. |

Which sources are contacted right now is listed live under Settings → Privacy ("Servers this app contacts right now"). Sources you turn off, and sources that need a key you have not entered, are not contacted.

Also sent without you typing a search: while the app is open, release feeds and trending lists are refreshed on a schedule (new releases every 6 hours, trending every 12), when the tab becomes visible and when the network returns. These requests carry no listening history. Artist names are sent when you open an artist page or search for one.

**Nothing from YouTube is requested until you turn the source on, add a key and play a YouTube song.** A browser test checks that.

## API keys

Jamendo and YouTube keys are free, optional and entered by you. They are kept in this browser, are never added to backups or to the stored API cache, and are never committed to the repository. A key is sent only to its own provider. Anyone with access to your browser profile can read it, so restrict a YouTube key to this site's address in the Google Cloud Console.

## What OpenSong does not do

No analytics, advertising, fingerprinting, crash reporting, accounts, or telemetry. OpenSong sets no cookies. A strict Content-Security-Policy in the production build limits connections to the hosts above.

## Notifications

If you follow artists and allow browser notifications, OpenSong can notify you of new releases from those artists. This check runs only while the app is open. Nothing is sent to a push service.

## Questions

If this page is wrong or out of date, please open an issue. See also [PROVIDERS.md](PROVIDERS.md) and [KNOWN_LIMITATIONS.md](KNOWN_LIMITATIONS.md).
