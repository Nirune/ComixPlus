# ComixPlus

<p align="center">
  <img src="design/icon-final-512.png" alt="ComixPlus icon" width="128">
</p>

A thin Android WebView client for [Comix](https://comix.ws) with aggressive ad blocking and a full custom "liquid glass" interface, including a rebuilt home page. No separate ComixPlus account or backend. You sign in to comix.ws with email or Google inside the WebView.

> **~473 KB APK** — smaller than a single manga chapter page image. One activity, one JavaScript file, one dependency. Installs in a second, almost no storage used.

## 📱 Preview

<p align="center">
  <img src="design/preview/preview-trio.png" alt="ComixPlus on a phone: rebuilt home with announcement feed, compact browse list, and series detail page" width="900">
</p>

## ✨ Features

- 🛡️ **Ad and tracker blocking**: requests to known ad and analytics hosts are blocked at the WebView level before they load, plus a shield script that hides leftover ad slots and removes overlay popups as they appear.
- 🚫 **Popunder neutering**: the pop-under tricks sites use to open new tabs are intercepted and dropped, so a tap never spawns a random browser tab.
- 🧊 **Liquid glass UI**: buttons, chips, menus, cards, and dialogs across Browse, Community, Profile, Collections, and the reader are restyled with translucent frosted panels, soft borders, and inner highlights, following the site's own accent color.
- 🏠 **Rebuilt home page**: the stock home is replaced by an overlay that re-renders the site's data into a custom layout: a Continue Reading hero, quick chips (Trending, Latest, Collections, Community), New chapters from your follows, Reading history, Popular, Latest updates, and your collections.
- 📢 **Announcement feed**: the site's plain announcement pill is re-rendered into categorized glass cards with icons, linkified domains, dismiss and expand actions, derived live from the site's own `.announce` list.
- 🎨 **Theme aware**: the accent, the home background, and the Continue Reading gradient are all derived from the site's own Theme setting (main, dark, light, or custom), so the UI follows whatever theme you picked on the site.
- 🔐 **Google sign-in on Waydroid/desktop WebView**: OAuth hosts (accounts.google.com, gstatic, googleusercontent, challenges.cloudflare.com) stay inside the WebView with popup-forwarding logic, so "Continue with Google" works even without Play Services or an external browser.
- 📚 **Compact browse rows**: on narrow screens, list rows become compact poster cards with an enlarged meta line and a two-line synopsis under the title.
- 🧹 **History cleanup**: a select mode on the profile's history tab lets you remove several reading-history items at once.
- 🧩 **Fragility kill-switch**: if comix.ws changes its DOM and breaks the overlay or glass styling, the shield can be disabled without rebuilding the APK: via URL `?cg_no_home=1`, `?cg_no_glass=1`, `?cg_no_adblock=1`, `?cg_no_all=1`, or via console `__comixDisable('home')`, `__comixEnable('all')`, `__comixFlags()`. Flags are persisted in `localStorage` (`cg_flags`).
- 🔗 **Smart navigation**: Comix deep links resolve to the current mirror, external links open in your real browser, and the system back button works the way you expect inside the WebView.
- 📴 **Offline handling**: a clear offline page appears when the network drops instead of the raw WebView error.
- 📂 **File chooser**: native file picking (including images) works inside the site, wired to the WebView's file chooser callbacks.
- 🪶 **Ridiculously lightweight — ~473 KB**: the whole app is one Java activity, one injected JavaScript file and a single `androidx.webkit` dependency, so the release APK is only about **473 KB** (484,096 bytes). No bundled frameworks, no image libraries, no native reader to bloat it — the WebView does the heavy lifting and the shield just restyles it. That's a fraction of most manga reader APKs (often 15–90 MB) and it installs almost instantly.

## ⬇️ Download

The latest release is available at [Releases](https://github.com/Nirune/ComixPlus/releases) (e.g. `v1.27.6` — **only ~473 KB**, `ComixPlus-v1.27.6-release.apk` at 484,096 bytes). The app requires Android 7.0 (API 24) or newer. Alternatively, build it from source yourself (see [Build](#-build)).

> **Signing note:** current release APKs are still signed with the debug keystore (`signingConfig debug`). A future release will switch to a proper release keystore; when that happens a clean reinstall will be required. Until then, updates from GitHub work fine as long as they stay on the same debug signature.

## ⚙️ Settings

ComixPlus deliberately has almost no settings of its own. The important ones live on the site itself, and the app follows them:

- 🎨 **Theme**: set on the site under Settings > Display > Theme. The app reads the theme's accent and background colors and derives the whole glass UI from them, live.
- 🏠 **Home layout**: the redesigned home overlay comes with the app, no configuration needed. Use the bottom dock's home button to reach it; the gear item opens the site settings.
- 🧩 **Recovery flags**: if the UI breaks after a site update, open any Comix page with `?cg_no_all=1` to get back the stock site, or in the WebView console run `__comixDisable('home')` to only kill the home overlay. `__comixFlags()` shows saved flags.

## 🔒 Privacy

- 📵 No analytics, no crash reporting, no ads of its own, no network calls except to the site itself, its content, and OAuth/captcha hosts (Google, Cloudflare Turnstile) during sign-in.
- 🗂️ All reading history, follows, and collections stay in the site's own storage on your device. The app never reads or copies it.
- 🛡️ The ad blocker only compares hostnames against a local block list. Nothing is sent anywhere.

## 🛠️ Technology

- Java (single activity, no frameworks)
- Android WebView + androidx.webkit (`WebViewCompat.addDocumentStartJavaScript` for the shield)
- A large injected script (`comix_shield.js`, plain ES5-compatible JavaScript) doing ad blocking, OAuth fix for Waydroid, glass styling, announcement re-render, kill-switch flags and the home overlay
- minSdk 24, compileSdk 34, targetSdk 34
- AGP 8.4.0, Gradle 8.6

## 🔨 Build

Needs JDK 17 and the Android SDK (compileSdk 34).

```bash
JAVA_HOME=/path/to/jdk-17 ./gradlew assembleDebug
```

The built APK is at `app/build/outputs/apk/debug/app-debug.apk`. For a release APK:

```bash
JAVA_HOME=/path/to/jdk-17 ./gradlew assembleRelease
```

It lands in `app/build/outputs/apk/release/app-release.apk`. If you have a release keystore, set `signingConfig` in `app/build.gradle.kts` to your own keystore before building.

## 🗂️ Layout

- `app/src/main/java/com/nirune/comix/MainActivity.java`: the WebView activity (blocking, deep links, OAuth popup handling for Waydroid, file chooser, offline page)
- `app/src/main/assets/comix_shield.js`: the injected shield: ad blocking, OAuth same-window forcing, glass UI, announcement feed, kill-switch flags and the home redesign
- `app/src/main/res`: launcher icons and the app name
- `design/`: icon source files, liquid glass style previews, and phone preview mockups (`preview/preview-trio.png`, captured on a real device)

## 📄 License

Released under the [MIT License](LICENSE). It covers the ComixPlus code only, not the Comix site or its content.

