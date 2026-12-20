# ComixPlus

<p align="center">
  <img src="design/icon-final-512.png" alt="ComixPlus icon" width="128">
</p>

A thin Android WebView client for [Comix](https://comix.ws) with aggressive ad blocking and a full custom "liquid glass" interface, including a rebuilt home page. No accounts, no telemetry, no cloud. Everything runs on your device.

🇮🇩 [Baca dalam Bahasa Indonesia](#-bahasa-indonesia)

## ✨ Features

- 🛡️ **Ad and tracker blocking**: requests to known ad and analytics hosts are blocked at the WebView level before they load, plus a shield script that hides leftover ad slots and removes overlay popups as they appear.
- 🚫 **Popunder neutering**: the pop-under tricks sites use to open new tabs are intercepted and dropped, so a tap never spawns a random browser tab.
- 🧊 **Liquid glass UI**: buttons, chips, menus, cards, and dialogs across Browse, Community, Profile, Collections, and the reader are restyled with translucent frosted panels, soft borders, and inner highlights, following the site's own accent color.
- 🏠 **Rebuilt home page**: the stock home is replaced by an overlay that re-renders the site's data into a custom layout: a Continue Reading hero, quick chips (Trending, Latest, Collections, Community), New chapters from your follows, Reading history, Popular, Latest updates, and your collections.
- 🎨 **Theme aware**: the accent, the home background, and the Continue Reading gradient are all derived from the site's own Theme setting (main, dark, light, or custom), so the UI follows whatever theme you picked on the site.
- 📚 **Compact browse rows**: on narrow screens, list rows become compact poster cards with an enlarged meta line and a two-line synopsis under the title.
- 🧹 **History cleanup**: a select mode on the profile's history tab lets you remove several reading-history items at once.
- 🔗 **Smart navigation**: Comix deep links resolve to the current mirror, external links open in your real browser, and the system back button works the way you expect inside the WebView.
- 📴 **Offline handling**: a clear offline page appears when the network drops instead of the raw WebView error.
- 📂 **File chooser**: native file picking (including images) works inside the site, wired to the WebView's file chooser callbacks.
- 🪶 **Lightweight**: a single activity, a single JavaScript file, and one small dependency. The APK is a few hundred kilobytes.

## ⬇️ Download

No official releases yet. For now, build it from source yourself (see [Build](#-build)). The app requires Android 7.0 (API 24) or newer.

## ⚙️ Settings

ComixPlus deliberately has almost no settings of its own. The important ones live on the site itself, and the app follows them:

- 🎨 **Theme**: set on the site under Settings > Display > Theme. The app reads the theme's accent and background colors and derives the whole glass UI from them, live.
- 🏠 **Home layout**: the redesigned home overlay comes with the app, no configuration needed. Use the bottom dock's home button to reach it; the gear item opens the site settings.

## 🔒 Privacy

- 📵 No analytics, no crash reporting, no ads of its own, no network calls except to the site itself and its content.
- 🗂️ All reading history, follows, and collections stay in the site's own storage on your device. The app never reads or copies it.
- 🛡️ The ad blocker only compares hostnames against a local block list. Nothing is sent anywhere.

## 🛠️ Technology

- Java (single activity, no frameworks)
- Android WebView + androidx.webkit (`WebViewCompat.addDocumentStartJavaScript` for the shield)
- A large injected script (`comix_shield.js`, plain ES5-compatible JavaScript) doing ad blocking, glass styling, and the home overlay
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

It lands in `app/build/outputs/apk/release/app-release.apk`.

## 🗂️ Layout

- `app/src/main/java/com/nirune/comix/MainActivity.java`: the WebView activity (blocking, deep links, file chooser, offline page)
- `app/src/main/assets/comix_shield.js`: the injected shield: ad blocking, glass UI, and the home redesign
- `app/src/main/res`: launcher icons and the app name
- `design/`: icon source files and liquid glass style previews

## 📄 License

No license file has been added yet, so all rights are reserved by the author for now.

---

## 🇮🇩 Bahasa Indonesia

Aplikasi Android berbasis WebView untuk Comix (comix.ws) dengan pemblokiran iklan dan antarmuka "liquid glass" kustom, termasuk halaman utama yang dibangun ulang. Tanpa akun, tanpa telemetri, tanpa cloud. Semuanya jalan di perangkat lu.

### ✨ Fitur

- 🛡️ **Blokir iklan dan tracker**: request ke host iklan dan analitik diblokir di level WebView sebelum dimuat, plus script pelindung yang menyembunyikan sisa slot iklan dan menghapus overlay popup saat muncul.
- 🚫 **Netralisasi popunder**: trik pop-under yang membuka tab baru dicegat dan dibuang, jadi satu tap nggak bikin tab browser liar.
- 🧊 **UI liquid glass**: tombol, chip, menu, kartu, dan dialog di Browse, Community, Profile, Collections, dan reader distyle ulang jadi panel transparan buram dengan border lembut dan highlight dalam, mengikuti warna accent bawaan site.
- 🏠 **Halaman utama baru**: home bawaan diganti overlay yang merender ulang data site jadi tata letak kustom: hero Continue Reading, chip cepat (Trending, Latest, Collections, Community), bab baru dari follow, riwayat baca, Popular, update terbaru, dan koleksi lu.
- 🎨 **Ikut tema**: accent, background home, dan gradient Continue Reading semuanya diturunkan dari pengaturan Theme di site-nya sendiri (main, dark, light, atau custom), jadi UI ngikutin tema yang lu pilih.
- 🧹 **Bersih-bersih riwayat**: mode select di tab history profile buat hapus beberapa item riwayat baca sekaligus.
- 🔗 **Navigasi pintar**: deep link Comix diarahkan ke mirror aktif, link luar kebuka di browser asli lu, dan tombol back sistem jalan sesuai ekspektasi di dalam WebView.
- 📴 **Offline**: halaman offline yang jelas muncul saat koneksi putus, bukan error WebView mentah.
- 📂 **File chooser**: pemilihan file native (termasuk gambar) jalan di dalam site.
- 🪶 **Ringan**: satu activity, satu file JavaScript, satu dependensi kecil.

### ⬇️ Download

Belum ada rilis resmi. Untuk sekarang, build sendiri dari source (lihat [Build](#-build)). Minimal Android 7.0 (API 24).

### ⚙️ Pengaturan

ComixPlus sengaja hampir nggak punya pengaturan sendiri. Yang penting ada di site-nya, dan aplikasinya ngikutin:

- 🎨 **Theme**: diatur di site lewat Settings > Display > Theme. Aplikasi baca warna accent dan background tema lalu turunkan seluruh UI glass-nya, secara live.
- 🏠 **Tata letak home**: overlay home baru bawaan aplikasi, nggak perlu dikonfigurasi. Pakai tombol home di dock bawah buat menuju ke sana; ikon gear buka pengaturan site.

### 🔒 Privasi

- 📵 Nggak ada analitik, crash report, iklan sendiri, atau panggilan network selain ke site dan kontennya.
- 🗂️ Riwayat baca, follow, dan koleksi tetap di penyimpanan site di perangkat lu. Aplikasi nggak pernah baca atau salin.
- 🛡️ Pemblokir iklan cuma membandingkan hostname dengan block list lokal. Nggak ada yang dikirim ke mana pun.

### 🔨 Build

Butuh JDK 17 dan Android SDK (compileSdk 34).

```bash
JAVA_HOME=/path/to/jdk-17 ./gradlew assembleDebug
```

APK ada di `app/build/outputs/apk/debug/app-debug.apk`. Buat APK release:

```bash
JAVA_HOME=/path/to/jdk-17 ./gradlew assembleRelease
```

Ada di `app/build/outputs/apk/release/app-release.apk`.
