# ChordFlow Pro

ChordFlow Pro is a browser-based music chord studio.

## Run locally
Open `index.html` in a browser for the standard online experience. PWA installation and offline caching require the app to be served from HTTPS (or localhost), not opened as a `file://` URL.

## Install as an app
1. Deploy the repository using GitHub Pages or another HTTPS static host.
2. Open the deployed site in Chrome or another supported browser.
3. Use the browser's **Install app** or **Add to Home screen** option.

The PWA manifest and service worker are configured for the root app entry point. The service worker caches the app shell after the first successful load so it can reopen offline. ChordFlow's saved presets remain in the browser's local storage on that device.

## PWA files
- `manifest.webmanifest` — app name, display mode, colors and icon.
- `sw.js` — app-shell caching and offline navigation fallback.
- `icons/chordflow.svg` — scalable app icon artwork.

## Updating the offline cache
When publishing a new release, increment `CACHE_NAME` in `sw.js` so existing installations fetch the updated app shell.
