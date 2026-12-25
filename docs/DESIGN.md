# Possum Print · v2 simplified design spec

The first thing a child sees is white paper. The next is a row of tools they can try immediately. Show the result on the paper as soon as they tap. Keep the cream desk (#fff8ee), brushtail possum, little paper teeth and five pastel colours. Save the chunky rubber edge for one action at a time.

This is the implementation target. Load `public/css/tokens.css` before `app.css`. The new tokens are additive so the current three-row UI can keep running until markup and styles change together.

## What disappears from the first screen

Baseline: the eight mobile captures in `.review-shots/` at 390 × 844 CSS px. Counts include mode buttons across the full rails, including disabled and partially hidden choices. Exclude the shared header, PRINT, five tabs and the badge input. Camera includes consent actions. No sheet opens automatically.

| Mode | v1 → v2 buttons | What remains visible | Tray height incl. PRINT |
|---|---:|---|---:|
| Draw | 13 → 7 | Three dots, eraser, undo, More, clear | 192 + 80 → 128 |
| Stickers | 15 → 2–5 idle / 7 selected | Add, up to three recents, Frame; selection replaces these | 208 + 80 → 128 |
| Camera | 15 → 2 before consent / 7 live | Start or pick; then four filters, flip, shutter, effects | 216 + 80 → 0 / 144 |
| Badges | 13 → 3 | Frame, Font, Sticker below the input | 192 + 80 → 128 |
| Play | 8 → 6 for Maze | Four activities, one option, shuffle | 192 + 80 → 128 |

## Measure the paper first

Use border-box, `100vh` then `100dvh`, subtract all four safe insets once, center the board (max 520), preserve browser zoom. All dimensions below are CSS px at default type size, no insets. Set `min-width:0; min-height:0` on grid children.

| 390 × 844 | y | Height | Layout |
|---|---:|---:|---|
| Header | 0 | 60 | 2 + 56 + 2 |
| Stage | 60 | 588 | Flexible; 12 clear on each side, including room for tears |
| Integrated tray | 648 | 128 | 6 + 56 + 4 + 56 + 6; PRINT at right in row two |
| Modes | 776 | 68 | 6 + 56 + 6 |

Draw chrome falls from 496 to 256 px; the stage grows from 348 to 588. Keep the stage cream with the faint `--desk-pattern`, no dark inset, lip or rule. Center the sheet with `--paper-shadow`. Use 5px white masked teeth (`--paper-mask` and WebKit equivalent) beyond both ends, upper edge rotated 180°. A faint 48px tool and one short handwritten hint disappear on the first mark. Keep every hint, handle, tooth and selection out of exported pixels.

**Target 50–60% of usable height for the white sheet when its aspect permits.** Measure the padded stage with ResizeObserver. For H output rows, display width = `min(384, innerWidth, innerHeight × 384 / H, 0.60 × usableHeight × 384 / H)`; height = width × H / 384. At reference size, 520 rows gives 366 × 496 (59%); 600 gives 324 × 506 (60%). Keep the 5 cm default: 400 rows gives 366 × 381 (45%, up from about 288 × 300 in the Draw capture). Width limits short paper. Never stretch, invent printable margins or change paper consumption to meet a screen target. On long strips allow Fit / Width and Hand pan in a full-height editor, restoring position on return. Actual canvas stays **384 × H** at every DPR, black on white; map pointer coordinates through the displayed rect.

## Three levels of emphasis

1. **Hero.** Only `.btn--hero` gets `--stroke-hero`, `--shadow-hero`, pill radius, 28px icon and `--studio-type-action` (Fredoka 22). Set `--btn-edge` on the face or its ancestor. Press only the face with `--press-hero` and `--shadow-hero-down`. Green PRINT normally owns this treatment. Live Camera gives it to the blue shutter. Play gives it to mint Shuffle and uses a flat, green PRINT. In confirmation, only the final Print! or Save PNG gets depth. Empty or blocked states can have zero raised buttons.
2. **Tools.** Borderless `--tool-face` circles or pills, or a flat mode fill for Add / Start. Within each choice group only the selected tool gets full accent, `--stroke-selected`, `--shadow-selected` and `translateY(var(--lift-selected))`. Use a check where space allows. Use `--stroke-soft` for inputs and dividers. White art tiles have no stroke or lift.
3. **Quiet controls.** Default `.btn__face`: `--quiet-face`, `--ink-muted`, zero border/shadow/transform. Use `--quiet-feedback` on press. Undo, Clear, More, Box, Mute, gear, Back, Close and inactive tabs belong here. Disabled utilities stay transparent with muted icons; disabled PRINT uses the flat disabled pair. Reserve danger colour for deletion feedback and confirmation. No pulse or idle bounce.

All hit areas ≥56 × 56, even for a 24px icon or 36px status face. Use native buttons, stationary hit boxes, visible 3px `--focus-ring` (inset inside rails), accessible names and distinct silhouettes. `aria-pressed` on Mute changes speaker/slash only. Never use colour, sound or reading as the sole cue. Keep local SVGs, Fredoka for labels, Nunito for instructions, Patrick Hand for hints; load local WOFF2 with swap. Respect reduced motion including flashes, retain real timers and numeric progress. Announce results once via polite status. Mute silences all optional audio.

## One header and one mode bar

Header, left to right: **36px mascot · printer · ticket count · flexible space · Sticker Box · Mute · parent gear**. No brand capsule or second row. Use `36px minmax(56px,104px) max-content 1fr repeat(3,56px)` with zero gap and shared gutters. Below 360 use a 56px printer icon with status glyph; 36 + 56 + 44 + 168 fits 304px. If count or text needs more room, move Mute into the Sticker Box sheet header and label that opener “Sticker Box and sound”. Keep the gear visible. Hide the passive ticket output entirely when unlimited; otherwise one gold ticket and exact count, moon at zero, announce “N prints left”. Use `BRAND.name` for visually hidden identity, accessible product labels and title, `BRAND.mascotName` for animal copy. Keep art free of lettering; retain square app icons on cream and 60% mascot width for maskable icons.

Printer is a small flat pill: icon with dot plus Connect, spinner, check, warning triangle or Demo/download. Tap Connect directly invokes filtered Bluetooth picker; cancel preserves work. Suppress repeat while connecting. Connected opens status with segmented battery (unknown `?`). Paper/lid warnings override ready and open Add paper / Close lid with Recheck. Keep technical details in settings. Sticker Box opens local three-column saves, empty possum hint, Save current and saved previews. Confirm before deleting or replacing unsaved work. Reprints use normal preview.

Modes use equal `minmax(56px,1fr)` columns, 4px gaps, 28px icons over Fredoka 14 labels. Pencil Draw (coral), star Stickers (yellow), lens Camera (sky), ribbon Badges (lilac), dice Play (mint). Only `aria-current="page"` gets the selected treatment. Remove stripes and top markers. Switch on release, retain drafts, stop camera tracks on exit. Redistribute visible modes; fall back to first enabled if current is hidden.

## The tray is the action bar

Use the continuous cream desk, 12px side gutters (8 below 360), 4px gaps. Standard last row: `minmax(0,1fr) var(--studio-print-w)`; PRINT is 56 high, 156 wide at reference, 128 at 320. No floating row, empty band or overlay on artwork. Leave the same slot in place as content changes. Use compact icon + seconds or moon + “Nap time” for limited states. A valid draft always opens preview, including Demo. Empty disables PRINT. Zero tickets precedes cooldown; show sleeping possum and moon. Otherwise show 44px clock arc with seconds rounded up. Both allow preview and saving. Recheck on resume, local midnight and confirmation.

### Draw · two rows

1. Thin, Chunky (default), Giant, Eraser, Undo. Five equal cells, black dots 6 / 14 / 26 matching output widths. Round continuous strokes, one undo per stroke, 30 edits. Undo stays put when unavailable.
2. More (ellipsis), quiet hold-to-clear bin, PRINT. Clear fills a ring over 1.5s, cancels on early release, leave, cancel, lost capture or blur and is undoable. Disable when empty.

More opens one short sheet: Redo, Sticker, Stamp (Stars / Dots), Zoom, and paper silhouettes 5 / 7.5 / 10 cm (400 / 600 / 800 rows). Hide lengths above parent cap. Confirm cropping before shortening. Stamp replaces the selected dot until another tool is tapped; show its icon on More. Sticker opens the library, centers art and offers Place / Cancel before resuming drawing.

### Stickers · two rows, stable paper position

1. Idle: yellow **Add Sticker** and up to three 56px recent stamps. Give Add the remaining space; at 320 show two recents. Each tap places one. With no recents, center Add alone. **Selected:** replace the entire row with Bigger, Smaller (±15%), Rotate (15° clockwise), Flip (horizontal), Delete with Undo. Five equal icon targets; no offscreen delete.
2. Idle: Frame and PRINT. Frame sheet includes None, frame samples and Zoom. Selected: Move, Done and PRINT. Move opens directional nudges and Zoom. Done or tap blank deselects. Return focus to Add when selection is removed.

Place at center at 60% paper width, fit height. Select topmost hit, drag or pinch around midpoint, constrain bounds; dashed selection stays outside bitmap. Library opens only on request. Keep all local categories including Aussie Friends in a sticky 56px rail, active category highlighted. Flat Close, three-column white art grid, 8px gaps, full accessible names; allow captions to wrap instead of truncating. Tap places and dismisses. No network thumbnails.

### Camera · state replaces controls

- **Before consent:** zero tray height. On white paper show a 112px smiling possum, “Ready for a photo?”, flat blue Start Camera and quiet Pick Photo. Stack inside paper as needed. No filters, duplicate upload, shutter or PRINT. Request access only on Start. Denied or unavailable: explain briefly and keep local picker. Keep photos in memory unless explicitly saved.
- **Live:** 144px = 6 + 56 + 4 + 72 + 6. First row: four picture samples, Atkinson (default), Comic Ink, Halftone, Woodcut. Second: Flip camera, centered 72px raised shutter, Effects. Effects sheet contains small-faced Mirror, Big Head, Strip 1/2/3, Border, Woodcut brightness when applicable, and Pick Photo. Preserve 56px targets. No third row. Center-crop to shot aspect; preview capture processing.
- **Countdown:** lock choices, leave Cancel. Show 3, 2, 1 for one second each, 80ms white veil at capture. Repeat per shot. Divide output height with 8-dot white separators; show captured miniatures above live shot in order.
- **Complete strip or imported photo:** one 68px tray: Retake / Replace, Effects, PRINT. Hide capture-only settings for imports. Stop tracks when no longer needed. Never enable printing for a partial strip.

### Badges · two rows

1. Full-width 56px white text field, 24px type, 12px inset, no autocorrect. During typing replace the second row with a preset rail (KEEP OUT!, COOL!, SUPERSTAR, local symbols) and Done. Preserve focus on preset tap, insert at caret. Done or blur restores actions.
2. Frame thumbnail, Aa font, star sticker, PRINT. At 390 the left group has 206px. Below 360 use 128px PRINT and 2px internal gaps (3 × 56 + 4 = 172). Each tool opens just its own picker. Keep all eight frames, Fredoka / Bangers / Patrick Hand / Silkscreen samples and corner sticker removal. Wait for fonts before rasterizing; disable missing faces. Reserve corner space, measure, shrink, wrap to two lines. Flag overflow and block print until fixed.

### Play · two rows

1. Four equal illustrated choices: Maze, X/O, Finish, Dots. One mint selection.
2. Current option with chevron, raised dice Shuffle, flat green PRINT. At narrow widths use a dice icon with accessible name “Shuffle New One!” and compact option text. Open only the current activity's options: Maze Easy 7×7 / Medium 11×11 / Hard 15×15 with start/goal pictures; X/O one or two stacked grids; Finish monster / chest / robot with drawing space; Dots 1–15 / 1–25 / Mirror grid. Generate once on entry and explicit changes only. Freeze seed across preview, Back and print.

## Sheets, confirmation and grown-ups

Use one native modal at a time, `--scrim`, surface, 32px top corners, sheet shadow, no ink rim. Max 520px wide and 92% safe height. Pin title/close and actions, scroll middle. Focus heading, contain focus, restore opener or its logical replacement. Back/Escape dismisses unless sending. Destructive prompts default to Cancel. Use quiet Back and 1:1, plain size metadata and a single final action in preview. Keep parent choices flat with a checked selection, thin group dividers and flat Done. Use a 3 × 2 daily limit grid to avoid an orphaned 20.

**Ready?** Show length as rows / 80 to one decimal cm excluding tear feed. Center the frozen 384-dot 1-bit bitmap, fit width, pixelated, 16px vertical clearance, scroll long paper, allow 1:1. Send exactly those bytes. Footer Back 56 and Print! 64 in 1:2 columns. Demo: Save PNG and separate Connect if supported. Opaque 384 × H local PNG costs no tickets. Show reconnect, remedy or countdown when blocked. At zero: 112px sleeping mascot, “Printer is taking a nap!”, “Ask a grown-up for more tickets”, Back and Save PNG.

Recheck all limits and printer state at confirmation. Lock synchronously before async work, prevent repeat, dismissal and navigation. Drive 16px progress track and accessible percent from `onProgress`. Success updates tickets and cooldown once, shows check and Done. Failure retains preview, explains remedy and requires explicit retry. Never automatically resend.

**Parent lock:** hold the header gear continuously for 3s. Show clockwise elapsed ring from noon (48px diameter, 4px stroke). Cancel on early release, leave, pointer cancellation, lost capture or blur. Support Space/Enter hold without repeat resets. Suppress trailing click. Fresh multiplication factors 2–9, 30px question, numeric input, Cancel and Unlock. Wrong answer clears input for retry. No settings until correct. Relock on close.

Persist locally and apply immediately. Preserve all groups:

1. Daily limit Off / 3 / 5 / 10 / 15 / 20, remaining count, +5 Bonus Tickets when enabled, local midnight reset hint.
2. Cooldown Off / 10s / 30s / 60s. Maximum 50 / 75 / 100 / 130 mm (400 / 600 / 800 / 1040 rows). Flag oversized drafts; preserve original until resize accepted.
3. Density 1–8 (default 6), Test Strip with current density and normal confirmation. Tear feed in dots, default 40, equivalent mm, engine bounds.
4. Five visibility switches, at least one enabled. Stop camera when hidden.
5. Printer model (Phomemo T02 default, Auto, engine-supported models), connection, battery, firmware, paper/cover, reconnect and last error. Mark unknowns unavailable.
6. Separate Clear saved data and Reset settings actions, each with scope and second confirmation.

## DOM and CSS migration checklist

- Keep `.viewport > .board[data-mode]` and existing `data-action` hooks. Set board rows to `var(--studio-header-h) minmax(0,1fr) var(--studio-nav-h)`. Merge `.topbar__row--tools` into the first row. Retire compact-header toggle, old unlimited grid and printer pulse. Keep one live status region.
- `.workspace` rows: `minmax(0,1fr) var(--tray-h)`. Set `--tray-h` on workspace by state: `--studio-tray-two` normally, `0px` consent, `--studio-tray-live` live, `--studio-tray-one` complete. Remove 208/216 mode overrides. Move the **same** `.action > .btn--print` inside the last `.tray__row`, remove its background/padding/64px minimum and old board slot. Hide absent actions with `hidden` or unmount; no focusable ghosts. Keep logical focus when replacing rows.
- Replace tray scroll, negative rail margins, shadow padding and ink lip with `--studio-pad`, `--studio-gap`, `--studio-row-h`. Reset `.sticker-tool`, `.mode`, `.segmented__btn` and `.btn--shutter` minima to match their rows. Size shutter with `--studio-shutter`. Scope old global active and selected rules to hero and tool variants respectively. Remove raised overrides on mute, chips, gallery tiles, tabs and dialog controls. Keep focus styling independent of selection.
- Use horizontal snap rails only in pickers and presets; show a partial next item, scroll focused choices into view and make the last reachable. No whole-page horizontal scroll. Below 312px wrap tabs and permit tool rows to grow. Replace old 740/600/460 height overrides: when the stage would fall below 236px, allow one vertical workspace scroller with 236px minimum stage. With keyboard or enlarged text, let the board scroll, grow rows, reveal field and restore position on blur.
- Verify 320 × 568, 390 × 844 and 768 × 1024 with safe insets, long brand, unlimited/zero tickets, keyboard, reduced motion and offline reload. Compare the eight review states plus idle Stickers, live Camera and denied permission. Check no clipped actions, no paper jump on selection, one raised action maximum, intact draft and parent gates, and identical preview/export pixels.
