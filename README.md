# Possum Print

An open-source, offline-first **kids thermal sticker studio** (**Web PWA + Native Android & iOS via Capacitor 9**), built for **Phomemo T02** (48 mm / 384 px / 203 dpi) pocket thermal sticker printers.

No accounts. No ads. No subscriptions. No cloud uploads. Everything runs 100% locally on your device.

**Target domain:** `https://sticker.maybalco.com` · **Live Preview:** `https://rogersau.github.io/possum-print/`

---

## Features

### 5 Kid-Friendly Creative Modes (Ages ~4–9)
1. **Draw (Doodle Pad)** — Smooth finger drawing with Thin / Chunky / Giant brushes, Star & Dot stamp brushes, Eraser, 30-step Undo/Redo, 1.5-second Hold-to-Clear, drop-in coloring stickers, Short/Medium/Long paper strips, and a full-height zoom editor.
2. **Stickers (Color-In Sticker Pack)** — **48 offline B&W line-art coloring stickers** across 8 categories (Aussie Friends incl. Possums, Dinos, Critters, Space, Vehicles, Fantasy/Magic, Silly Monsters, and Fun Shapes), plus 10 thermal frames, pinch/drag/rotate/flip controls, and quick-stamp recents.
3. **Camera (Photo Booth)** — Live thermal-filtered viewfinder (**Atkinson**, **Comic Ink**, **Halftone**, **Woodcut**) with Mirror & Big Head twists, 1–3 shot photo strips, 3-2-1 countdown flash, and local gallery photo upload fallback.
4. **Badges (Name Badges & Signs)** — 10 bold frames, 4 bundled offline display fonts (Fredoka, Bangers, Patrick Hand, Silkscreen), tap-to-insert kid presets, smart auto-fit with overflow protection, and optional corner stickers.
5. **Play (Printable Mini Activities)** — Procedural, guaranteed-solvable **Mazes** (Easy 7×7, Medium 11×11, Hard 15×15), **Tic-Tac-Toe** sheets, 8 **Finish-the-Drawing** prompts, 6 numbered **Dot-to-Dot** puzzles, and **Mirror Symmetry** drawing grids.

### Parent Roll-Protection Guardrails
Unlocked via a **3-second press-and-hold** on the gear icon + a fresh multiplication check:
* **Daily Sticker Limit** (`Off`, `3`, `5`, `10`, `15`, `20`) with visual star/ticket pips, automatic local midnight reset, and a **+5 Bonus Tickets** button.
* **Print Cooldown** (`Off`, `10s`, `30s`, `60s`) with a visual countdown ring to stop rapid button-mashing.
* **Max Sticker Length Cap** (`50 mm` – `130 mm`).
* **Exact 1-Bit Thermal Preview Confirmation** before every print (plus Demo Mode PNG download without a printer).
* **Print Density (`1–8`) + Test Strip**, adjustable **Tear Feed Margin**, **Mode Visibility Toggles**, and **Printer Model Selector** (defaults to **Phomemo T02**, with support for additional Phomemo printers via Phomymo's engine).

---

## Quick Start (Android + Phomemo T02)

1. Force-close or uninstall the official Phomemo app so it doesn't hold the Bluetooth LE connection.
2. Open **Possum Print** in **Google Chrome** (or Edge/Brave) on Android.
3. Optional: Chrome menu (`⋮`) → **Add to Home screen** to install it as an offline standalone app.
4. Turn on your **Phomemo T02**, tap **Connect** in the top bar, pick your `T02` device, and start printing!

*(Note: Web Bluetooth requires Chrome/Edge/Brave on Android or Desktop over HTTPS or `localhost`. Firefox and iOS Safari do not support Web Bluetooth natively; Demo Mode still lets you design and save 384 px thermal PNGs on any browser.)*

---

## Native Android & iOS Apps (v1.0)

Possum Print ships with full **Capacitor 9** projects (`android/` and `ios/`) sharing 100% of `public/` with native Bluetooth LE (`@capacitor-community/bluetooth-le` — including **iOS CoreBluetooth** and **silent auto-reconnect** to your last T02!), native Save/Share PNG, gentle haptics, and Android Back button support:

- **Android APK:** Download `possum-print-android.apk` directly from [GitHub Releases](https://github.com/rogersau/possum-print/releases) — built automatically via `.github/workflows/build-android.yml`.
- **iOS (iPhone & iPad):** Open `ios/App/App.xcodeproj` in Xcode (uses Swift Package Manager — no CocoaPods needed!) to deploy to your device or TestFlight.
- Full native build, signing, Play Store, F-Droid, and TestFlight instructions: **[docs/NATIVE.md](./docs/NATIVE.md)**.

---

## Local Development

Zero build step — serve `public/` over HTTP on `localhost`:

```bash
python3 -m http.server 8080 --directory public
# Open http://localhost:8080 in Chrome
```

---

## Easy Rebranding

The app name and branding live in one file: `brand.config.json`.

1. Edit `brand.config.json` (change `name`, `shortName`, `tagline`, `domain`, etc.).
2. Sync across `public/js/brand.js`, `public/manifest.webmanifest`, and `public/index.html`:

```bash
node scripts/sync-brand.mjs
```

---

## Deployment

### Cloudflare Workers Static Assets (`sticker.maybalco.com`)
Configured in `wrangler.jsonc` and `.github/workflows/deploy-cloudflare.yml`:
* Manual deploy: `npx wrangler deploy`
* GitHub Actions auto-deploy: add repository secrets `CLOUDFLARE_API_TOKEN` and `CLOUDFLARE_ACCOUNT_ID`, and set repository variable `CLOUDFLARE_DEPLOY_ENABLED=true`.

### GitHub Pages
`.github/workflows/deploy-pages.yml` publishes `public/` directly to GitHub Pages on every push to `main`.

---

## Credits & License

* **MIT License** — see [LICENSE](./LICENSE).
* Web Bluetooth transport and ESC/POS thermal printer protocol modules in `public/js/printer/` (`ble.js`, `printer.js`, `constants.js`, `printers.json`) are adapted from [Phomymo](https://github.com/transcriptionstream/phomymo) (MIT License).
* Bundled offline fonts (Fredoka, Nunito, Bangers, Patrick Hand, Silkscreen) are licensed under the SIL Open Font License 1.1 (`public/assets/fonts/OFL-LICENSES.txt`).
