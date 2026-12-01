# AdShield iOS

Lightweight iOS SwiftUI + `WKWebView` wrapper for mobile YouTube (`https://m.youtube.com`) featuring built-in ad blocking, background/lock-screen audio playback, and an automated GitHub Actions pipeline to build an unsigned `.ipa` without needing a Mac locally.

## Features

- **Full-screen mobile YouTube (`WKWebView`)** with dark theme (`#0F0F0F`), inline media playback, autoplay without user gesture restrictions, Picture-in-Picture support, and a modern iOS Safari User-Agent.
- **Built-in ad blocking (`adblock.js`)** injected at document start across all frames:
  - Hides promoted/ad slots and ad overlays.
  - Runs a 100ms loop on `#movie_player` to mute, fast-forward (`16x`), seek to the end of short ads, and auto-click visible skip buttons (`Skip`, `Preskoči`, and standard YouTube skip selectors), immediately restoring normal playback speed and audio when the ad ends.
- **Background audio playback**:
  - `UIBackgroundModes` (`audio`) + `AVAudioSession` configured with `.playback` / `.moviePlayback`.
  - Overrides `document.hidden` / `visibilityState` and blocks `visibilitychange` / `webkitvisibilitychange` so playback continues when locking the screen.

## Building the Unsigned `.ipa` on GitHub Actions

1. Push this directory to a GitHub repository on the `main` branch.
2. Open the **Actions** tab and run (or wait for) the **Build AdShield iOS IPA** workflow.
3. Download the **`AdShield-iOS`** artifact containing `AdShield-iOS.ipa`.
4. Sideload `AdShield-iOS.ipa` onto your iOS device (iOS 15.0+) using AltStore, SideStore, Sideloadly, or TrollStore.

## Local macOS Build (Optional)

```bash
brew install xcodegen
xcodegen generate
open AdShieldiOS.xcodeproj
```
