# Real-device test checklist

Automated tests run in headless desktop Chromium with phone emulation. They cannot show how OpenSong behaves on real hardware, so these checks need a person with a device. Record results (device, OS and browser version, pass or fail, notes) in the issue or pull request, and update [KNOWN_LIMITATIONS.md](KNOWN_LIMITATIONS.md) with what you find.

Do not mark a platform as supported until its section has been run on a real device.

## iPhone (Safari, then the installed home-screen app)

1. Open the deployed site in Safari. Share → Add to Home Screen. Check the name and icon, then launch it from the home screen.
2. Portrait and landscape: no horizontal scroll; the bottom tabs sit above the home indicator; in landscape nothing is hidden behind the notch or rounded corners.
3. Import a few local audio files (MP3, M4A, plus FLAC or Ogg if you have them). Note which formats play.
4. Play a local file. Open Now Playing, rotate the phone, check that play is reachable without scrolling.
5. Lock the screen. Does playback continue? Do the lock-screen controls show title and artwork and respond?
6. Switch apps and come back. Does the player state survive?
7. Equaliser and visualiser on a local file: audible change, smooth drawing, battery use over five minutes.
8. Turn on Airplane mode: does the app open and play local files?
9. Optional YouTube source with your own key: search, play (YouTube's player must be visible), and note what happens on lock and when switching apps. Do not expect background playback.
10. Storage: after a week of use, is the library still there?

## Android phone (Chrome, then the installed app)

1. Install from the browser menu or install prompt. Check icon and name.
2. Repeat checks 2 to 4 and 6 to 10 from the iPhone list.
3. Media Session: notification-shade and lock-screen controls for a local file and for an Internet Archive or Jamendo track.
4. Background playback for local and open-licence sources with the screen off.
5. Test one small and one large screen if you can.
6. Back button behaviour inside the installed app (queue, Now Playing, menus).

## Windows 10 / 11 (Chrome and Edge)

1. Install as an app from the address bar. Check the window, icon and Start menu entry.
2. Keyboard shortcuts (press `?` for the list), with the focus in different places.
3. Drag audio files from Explorer onto the window on a few different pages.
4. A larger library: import a few hundred files and check scrolling, search and memory use.
5. Fullscreen visualiser and the equaliser with real music.
6. Media keys and the system media overlay.

## Any platform

- Turn the network off mid-song and on again.
- Provider check: search a few words with each source on its own and note any red status in Settings → Music sources.
- With a real YouTube key: a normal search, then keep searching until you can see the quota meter move. Compare it with the quota page in the Google Cloud Console.
