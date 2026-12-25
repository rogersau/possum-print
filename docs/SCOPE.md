# Kids Thermal Sticker Studio — Product & Technical Scope

An offline-first, zero-account, zero-ad **Progressive Web App (PWA)** for Android Chrome (and desktop Chrome/Edge) designed for **kids ages ~4–9** using a **Phomemo T02** (48 mm / 384 px / 203 dpi) thermal sticker printer.

Built on top of [Phomymo's](https://github.com/transcriptionstream/phomymo) MIT-licensed Web Bluetooth & ESC/POS printer engine (`ble.js`, `printer.js`, `printers.json`, `constants.js`), replacing its complex business-label interface with a chunky, touch-first creative studio and parent paper-roll guardrails.

---

## 1. Design Principles

1. **Zero reading required for core flow, room to grow for 7–9 yr olds:** Large icon-first buttons (`>= 56px` touch targets), bright high-contrast colors, and gentle animations, while still offering text input, frames, and harder mazes for older kids.
2. **100% offline & local:** Zero external API calls, zero analytics, zero accounts, zero external links inside the kid UI. Safe on a phone/tablet in Airplane Mode (with Bluetooth enabled).
3. **Thermal-first graphics:** Everything renders cleanly to **384 px wide** (`48 bytes/row`) 1-bit black-and-white. Line art uses crisp thresholding (never muddy gray speckles); photos use thermal-optimized filters (Atkinson, Halftone, Comic Edge).
4. **Parent sanity by default:** Built-in protections so kids cannot accidentally burn a full sticker roll in 30 seconds.
5. **Works without a printer (Preview/Demo Mode):** Every mode works without a T02 connected so you can test layouts, see exact 1-bit thermal output, and save/download stickers as PNGs.

---

## 2. Core User Interface & Navigation

```mermaid
flowchart TD
    Top["Top Bar: Printer Status Pill · Ticket Pips · Sound Mute · Parent Lock (Hold 3s)"]
    Tabs["Bottom Mode Tabs (5 Large Icon Buttons)"]
    Canvas["Main Creative Stage (384px-proportional paper strip)"]
    PrintBtn["Big Floating PRINT Button"]
    Preview["Thermal Preview & Confirm Modal (1-bit exact preview + tear-edge strip)"]
    BLE["Phomymo BLE Engine (ble.js + printer.js → T02)"]

    Top --> Canvas
    Tabs --> Canvas
    Canvas --> PrintBtn
    PrintBtn --> Preview
    Preview -->|"Confirmed & Within Limits"| BLE
```

### Top Bar (Always Visible, Minimal)
* **Printer Status Pill:**
  * Disconnected: friendly pulsing **"Connect"** button (one tap opens Android Chrome BLE picker filtered for Phomemo).
  * Connected: green printer icon + live battery bar (queried via `ble.js`) + simple alert icon if cover is open or paper is out.
* **Ticket Pips (when daily limit is enabled):** Visual stars/tickets (e.g., `★★★★★` or `🎟️ 5 left`) so younger kids can see remaining prints without doing math.
* **Sound Toggle:** Optional cute Web Audio pops/shutter/chime (muted cleanly with one tap).
* **Parent Lock (`⚙️`):** Tucked in the corner; requires **3-second press-and-hold + a simple multiplication problem** (e.g., `6 × 7 = ?`) to unlock.

---

## 3. The 5 Creative Modes (v1)

All 5 modes render to the same normalized **`384 × H` canvas pipeline** (where `H` is clamped by the parent-configured max sticker length).

### Mode 1: Doodle Pad
* Smooth touch/stylus drawing canvas with proportional 48 mm paper aspect ratio (selectable length: **Short 50 mm**, **Medium 75 mm**, **Long 100 mm**, within parent cap).
* **Tools:** 3 brush widths (Thin, Chunky, Giant), 1–2 fun stamp/pattern brushes (stars/dots), Eraser, Undo/Redo stack (up to 30 steps).
* **Safe Clear:** Hold-to-clear or confirm dialog so kids don't accidentally wipe a drawing.
* **Quick Stamp Drop-In:** Ability to drop stickers from the library onto a doodle (or doodle on top of a coloring sticker!).

### Mode 2: Sticker & Coloring Pack
* Built-in **100% offline SVG line-art library** drawn with thick, crisp black strokes (`2.5–4 px` at 384 px width) specifically meant to look great as **color-in stickers**.
* **Categories (icon tabs):**
  * Dinosaurs, Animals, Space & Robots, Vehicles, Fantasy (unicorns/dragons/castles), Silly Monsters, Food & Nature, Frames & Speech Bubbles.
* **Kid-friendly manipulation:** Tap to place, drag to move, pinch or tap big **`+` / `-` / Rotate / Flip / Trash** buttons. Multiple stickers can be combined on one strip.

### Mode 3: Photo Booth
* Uses `getUserMedia` (front/rear camera flip button) with **real-time live thermal preview** directly on the viewfinder (inspired by [Photoboot](https://github.com/marijnvandevoorde/photoboot)).
* **Live Filters (tuned for 203 dpi thermal paper):**
  * **Atkinson Dither** (crisp high-contrast "classic Mac / Game Boy" look — cleaner on faces than raw Floyd-Steinberg)
  * **Comic Ink** (Sobel edge outlines + high-contrast shadows so photos turn into colorable comic stickers!)
  * **Halftone Dots** (retro newspaper/pop-art dot pattern)
  * **High-Contrast Woodcut** (bold 2-tone threshold with brightness slider)
* **Fun Extras:** 3-second countdown with visual flash, **Single Shot** or **2–3 Shot Photo Strip**, optional **Mirror** or **Big Head** lens twist, plus optional cute border frame.

### Mode 4: Name Badges & Signs
* Pick a **frame/banner template** (Stars, Cloud, Dino Chomp, Caution Stripes, Ribbon, Shield, Speech Bubble, "THIS BELONGS TO").
* Type a name or short message (plus tap-to-insert fun preset words/emojis like *"KEEP OUT!"*, *"COOL!"*, *"SUPERSTAR"* for early readers).
* Choose from **4–5 bundled offline open-source display fonts** (self-hosted WOFF2, e.g., Fredoka, Bangers, Patrick Hand, Silkscreen/Pixel) + automatic text sizing so it always fits cleanly inside the frame.
* Optional small sticker/icon alongside the text.

### Mode 5: Printable Mini Activities
* Instant, procedurally generated B&W paper games with a big **"Make New One!"** shuffle button:
  1. **Mazes:** Generated via randomized depth-first search (guaranteed solvable!) with **Easy (7×7)**, **Medium (11×11)**, and **Hard (15×15)** sizes, plus cute start/finish icons (e.g., mouse → cheese, rocket → planet).
  2. **Tic-Tac-Toe Sheet:** Crisp 3×3 (or 2× stacked mini grids) ready to stick on a notebook and play with a pencil.
  3. **Finish-the-Drawing Prompts:** Half-drawn templates with empty drawing space (*"Give this monster a crazy face!"*, *"Draw what's inside the treasure chest!"*, *"Design a robot!"*).
  4. **Mini Dot-to-Dot / Grid Doodle:** Simple numbered connect-the-dots (1–15 / 1–25) or symmetry mirror-draw grids.

---

## 4. Print Preview & Parent Guardrails

### Print Confirmation Modal (Always Shown Before Printing)
* Displays the **exact 1-bit thermal bitmap** inside a stylized white thermal receipt/sticker strip with serrated tear edges.
* Shows simple size indicator (e.g., `~6.5 cm`) and big **PRINT!** / **Go Back** buttons.
* During printing, shows a cheerful animated feeding progress bar (driven by Phomymo's `onProgress` callback) and locks buttons so double-taps cannot queue duplicate jobs.

### Parent Settings Drawer (Behind 3s Hold + Multiplication Gate)
* **Daily Sticker Limit:** Off, or `3 / 5 / 10 / 15 / 20` prints per day (resets automatically at local midnight; includes a **"+5 Bonus Tickets"** button for parents).
  * When tickets hit 0, Print shows a friendly *"Printer is taking a nap! Ask a grown-up for more tickets"* screen.
* **Cooldown Between Prints:** Off, `10s`, `30s`, `60s` (prevents rapid button-mashing).
* **Max Sticker Length Cap:** `50 mm` (400 px), `75 mm` (600 px), `100 mm` (800 px), or `130 mm` (1040 px).
* **Print Density (Darkness):** Slider `1–8` (default `6`, mapped directly to Phomymo's `density` setting; includes a 1-tap tiny density test strip).
* **Feed After Print:** Adjustable tear-off margin (default `32–48` dots so the T02 tear bar cuts cleanly below the art).
* **Printer Model:** Locked to **Phomemo T02** by default (with option to switch to Auto or other Phomymo-supported models like M02/M02 Pro/M110/D30).
* **Mode Toggles:** Ability for parents to hide specific modes (e.g., hide Camera or Badges for a 4-year-old).
* **Reset / Clear Saved Data** & **BLE Diagnostics** (reconnect, battery/firmware readout).

---

## 5. Technical Architecture

### Stack Choice: Zero-Build Static PWA (Vanilla ES Modules)
Matching Phomymo's architecture keeps the project dead simple to develop, fork, self-host, and deploy straight to GitHub Pages or Cloudflare Pages:

* **HTML5 + Modular CSS** (CSS custom properties, responsive portrait-first layout optimized for Android phones and tablets, `touch-action: none` on drawing canvases).
* **Vanilla ES Modules (no bundler required):**
  * **Hardware layer (reused from Phomymo, MIT licensed with attribution):**
    * `js/printer/ble.js` — Web Bluetooth transport, retries, device status queries
    * `js/printer/printer.js` — ESC/POS raster printing (`m-series` / T02 + full Phomymo support)
    * `js/printer/printers.json` & `js/printer/constants.js`
  * **Imaging & Thermal Pipeline (`js/imaging/`):**
    * `dither.js` — Sharp threshold (line art), Atkinson, Floyd-Steinberg, Ordered Bayer Halftone, Comic Edge (Sobel + threshold)
    * `raster.js` — `HTMLCanvasElement (384×H)` → `{ data: Uint8Array, widthBytes: 48, heightLines: H }`
  * **Creative Modes (`js/modes/`):**
    * `doodle.js`, `stickers.js`, `photobooth.js`, `badges.js`, `activities.js`
  * **Assets (`assets/`):**
    * `stickers/*.svg` (or bundled JS SVG catalog for instant zero-network rendering onto canvas)
    * `fonts/*.woff2` (self-hosted open-source kid display fonts)
  * **Core App (`js/`):**
    * `app.js` — Mode router, top bar, print pipeline orchestration
    * `guardrails.js` — Daily ticket counter, cooldown timer, parent math gate, `localStorage` persistence
    * `sound.js` — Zero-asset Web Audio synth effects
* **PWA Offline Support:**
  * `manifest.webmanifest` (`display: standalone`, `orientation: portrait`, custom app icons)
  * `sw.js` — Cache-first Service Worker precaching every JS/CSS/font/SVG asset so the entire app works offline after the first load.

### Testing & Verification Plan
* **Automated tests (Playwright):** Verify all 5 modes render non-empty 384 px canvases, dithering produces exact `48 * H` byte rasters, parent gate blocks/unlocks settings, daily limit & cooldown enforce properly, and mobile viewport (`390×844`) has zero overflow or clipped buttons.
* **Real hardware test on Android Chrome + Phomemo T02:** Verify BLE pairing, T02 density/feed tear margin, and visual print quality across line art, photo booth filters, and mazes.

---

## 6. Phased Build Plan

| Phase | Deliverable | Goal |
|---|---|---|
| **Phase 1: Foundation + Print Engine** | PWA shell, Phomymo BLE/T02 integration, 384 px raster + dithering pipeline, Thermal Preview modal, Parent Gate + cooldown/daily limit, Demo Mode | End-to-end working app that connects to your T02 on Android and prints a test sticker with guardrails |
| **Phase 2: Doodle Pad + Sticker Library** | Full touch Doodle Pad + rich offline SVG coloring-sticker catalog (6–8 categories) + sticker placement/manipulation | Immediately fun daily driver for kids |
| **Phase 3: Badges + Mini Activities** | Bundled offline kid fonts + frame templates + procedural Mazes, Tic-Tac-Toe, Finish-the-Drawing, Dot-to-Dot | High replayability without needing photos |
| **Phase 4: Photo Booth + Polish** | Live camera viewfinder with Atkinson / Comic / Halftone / Woodcut filters, photo strips, twists, Web Audio sound effects, PWA icons & offline Service Worker caching | Complete v1 ready to deploy to GitHub/Cloudflare Pages |

---

## 7. Open Questions Before We Build

1. **App name:** Any fun name you want on the Android home screen icon? (e.g., *StickerZap*, *DoodlePrint*, *Sticko*, *Printy*, or something personal for your kid(s)?)
2. **Favorite sticker themes:** Any specific obsessions we should definitely pack into the offline coloring-sticker library (e.g., dinosaurs, cats, Pokémon-ish monsters, trucks, ballet, fairies, space, Minecraft-style pixel art)?
3. **Repo / workspace setup:** Want to build it right here in this workspace (and push to a GitHub repo for instant GitHub Pages HTTPS testing on your Android phone)?
