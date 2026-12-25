# Sticker studio · implementation guide

The desk stays still while the paper and tools change. Reserve colour for things a child can touch, status and the possum. Everything inside the printable rectangle is black or white. Show the result of each choice immediately, without a separate Apply step.

Use `public/css/tokens.css` first. Import `BRAND` from `public/js/brand.js` and set every product-name slot (including accessible labels and document title) from `BRAND.name` via text content. Keep the full accessible name if the visible label truncates. Use `BRAND.mascotName` if naming the animal. No lettering in the art or CSS-generated product copy. Use `public/assets/icons/mascot.svg` at 36px in the header and 112px in empty states. For ordinary 192/512 icons render it square on `--desk`; for maskable variants center at 60% width on a full-bleed cream square.

## Board geometry

CSS px at default text size, border-box throughout. Set viewport `width=device-width,initial-scale=1,viewport-fit=cover`. Preserve zoom. Body margin 0, `--desk` plus `--desk-pattern`, `--ink`, `--type-body`. Give the viewport wrapper `height:100vh; height:100dvh`, padding from the four `--safe-*` variables, overflow hidden. Center `.board` horizontally, width 100%, max-width `--board-max` (520), height 100%, background `--desk`, `--shadow-board`, isolation isolate. No outer gutters on phones. Use a single minmax(0,1fr) column, min-width and min-height 0 on grid children. Set grid rows to `var(--header-h) minmax(0,1fr) var(--action-h) var(--nav-h)`; `.workspace` has rows `minmax(0,1fr) var(--tray-h)`.

| Region | 390 × 844, no insets (x, y, w, h) | Internal geometry |
|---|---|---|
| Header | 0, 0, 390, 128 | 4 top, 56, 8 gap, 56, 4 bottom; 12 sides |
| Stage | 0, 128, 390, 348 | 16 padding, centered on dotted inset mat |
| Tools | 0, 476, 390, 192 | 4 top, three 56 rows, 8 gaps, 4 bottom; 12 sides |
| Action | 0, 668, 390, 80 | 8 top, 64 button, 8 bottom |
| Modes | 0, 748, 390, 96 | 12 top, 72 tabs, 12 bottom; 12 sides |

Scale only the stage with available height. At usable heights under 740 set tray to 128 with internal vertical scroll; under 600 set `.workspace` to one vertical scroller with stage at least 236 and tray auto (192 minimum). Below 460 collapse the second header row into a tools sheet opened by a 56 square menu replacing the brand pill; preserve printer and tickets, set header to 64. While typing with the software keyboard, allow the entire board to scroll vertically, bring input into view and restore position on blur. Use `interactive-widget=resizes-content` where supported. At large text sizes let rows grow and use the same scroll fallback. Keep 56 minimum targets. No document horizontal scroll. At widths under 360 use 8 gutters and 4 gaps between tabs; below 312 wrap tabs onto a second row and increase nav height by 80. Allow intentional horizontal scroll **only inside rails** (`overflow-x:auto`, snap proximity at start, last item fully reachable, visible partial next item, scroll focused item into view). No nested horizontal swipe navigation.

## Shared parts

- Load local WOFF2 via `@font-face` matching token family names, `font-display:swap`. Fredoka 600 for tabs, buttons, titles and PRINT; Nunito 600 for instructions and settings; Patrick Hand 20 for one-line hints. Reserve Bangers and Silkscreen for badge artwork and their samples. Wait for the chosen font before rasterizing; disable missing font choices. Cache assets locally.
- `.btn` is a stationary transparent native button, minimum 56 × 56, padding 0. `.btn__face` fills it, centered flex, gap 6, horizontal padding 12 (0 for icon-only), `--type-button`, ink, surface, `--stroke`, radius 18, `--shadow-raised`. Use `--btn-edge` for the corresponding mode edge. Active: face `--press-transform` and `--shadow-pressed`, transition transform/shadow `--time-press` ease-out. Disabled: neutral disabled pair, no shadow. Selected chips use the mode colour plus inset 2px ink ring and check. Pill radius for chips. Use dark ink on all pastels; white on solid danger red. Focus-visible 3px `--focus` outline offset 2, inset where clipped. Give each row 4px shadow clearance.
- Icons: local SVG, 24-unit grid, 2.25 round strokes, simple silhouette, 28 square (36 for primary actions). Put an icon before every action label; icon-only buttons require accessible names. Never rely solely on colour, sound or literacy. Use `touch-action:manipulation` for buttons; `none` only on direct manipulation surfaces. No hover requirement. Mute suppresses all optional sounds. Announce results in one polite status region. Respect reduced motion tokens; omit pulse, bounce, flash and animated feed decoration when reduced. Keep actual safety timers, numeric countdown and progress values intact.
- Layer order: stage, selection, tools, chrome, action, scrim, sheet, toast (`--z-*`). Prefer native modal dialogs with `::backdrop` in `--scrim`; put modal announcements inside. Center bottom sheets in the safe area, max-width 520, max-height 92% of safe height, surface, 32 top corners, sheet shadow, 16 padding, 12 gaps. Pin heading/close and footer; scroll middle only. Focus heading on open, contain focus, restore opener on close. Android Back/Escape closes topmost layer unless sending. Never dismiss a destructive prompt by accepting it.

## Fixed chrome

**Row 1:** columns `minmax(0,1fr) 112px 84px`, gap 8. Brand pill (154 × 56 at reference), surface, 8 padding, 36 possum, 4 gap, Fredoka 18 single line ellipsis. Below 360 show mascot alone if needed. Printer button: 24 printer plus 16px label, disconnected coral **Connect** with a soft shadow pulse every 1800ms. Tap invokes the filtered Bluetooth picker directly; cancellation returns to Connect with work intact. Connecting: amber, spinner and ellipsis, prevent repeat. Connected: green, printer/check and 32 × 16 four-segment battery (unknown shows `?`); tap opens status. Yellow warning overrides green: triangle plus paper roll or open lid, tap for “Add paper” or “Close lid” and Recheck. Keep BLE technical strings in settings. Unsupported browser: show Demo with download icon.

Ticket status is a passive counter: five 14px outlined stars, filled gold up to remaining count; above five show one gold ticket and exact number. At zero show empty stars and moon. Announce “N prints left”. When unlimited remove column and gap. **Row 2:** Sticker Box (flex, box icon + label), mute and gear (56 square each), 8 gaps. Mute icon alternates speaker/slash with `aria-pressed`; gear uses muted ink and a flat face. Sticker Box opens a local three-column saved-thumbnail sheet with an empty possum hint, Save current and selectable saved previews. Reprints follow normal confirmation. Require confirmation before replacing unsaved work or deleting a save.

**Modes:** grid `repeat(visibleCount,minmax(56px,1fr))`, gap 8 (66.8 each at reference). Stack 32 icon, gap 4, `--type-tab`. In order: pencil Draw `--draw`, peeling star Stickers `--stickers`, lens Camera `--camera`, ribbon Badges `--badges`, dice Play `--play`. Inactive surface with 6px accent stripe inside base. Current tab fills with accent, lifts `--lift` over `--time-pop` / `--ease-pop`, and shows a centered ink 20 × 4 marker above icon. `aria-current=page`. Switch on release; preserve drafts, stop camera tracks when leaving. Remove hidden modes and redistribute equally; if current disappears choose first available.

## Paper and action

Center `.paper` at width `min(384px, available stage width, available stage height × 384 / H)` and aspect `384 / H` (measure padded content box via ResizeObserver). At reference, 400 rows gives 303.36 × 316. Canvas backing dimensions **384 × H**, independent of DPR. Convert pointer offsets using actual bounding rect ratios. Use white paper and black marks. For long strips offer a 56 magnifier in the tool rail to open a full-height editor with Fit/Width and a Hand pan tool; in Width use vertical scrolling, switch to Hand to scroll a drawing surface. Preserve position on return.

Apply `filter:var(--paper-shadow)` to wrapper. Absolute white `::before` and `::after` at bottom:100% and top:100%, full width, height `--paper-tear`, `mask:var(--paper-mask)`; rotate the upper one 180deg. Keep decorations, handles, placeholders, and hints outside exported pixels. Empty paper gets a centered faint 48px tool outline and short note, removed on first mark.

Center floating PRINT (printer + `--type-hero`, green connected face/edge, pill, width min(256px,100%)) in its own action row. Empty disables with outline printer. Nonempty always opens confirmation, including Demo. During cooldown show clock, seconds remaining rounded up and a 44px circular remaining-time arc; no hardware action until expiry. Zero tickets takes precedence over cooldown: show sleeping possum (36 mascot plus moon and Zs) and “Nap time”. These states still allow viewing and saving. Re-evaluate limits on resume, midnight and confirmation.

## Tool trays, top to bottom

Use a surface tray with 26px top corners and 2px ink top border drawn inset. Each numbered line is one row; equal columns with 8 gaps unless called a rail. Extra choices scroll vertically within tray. Preserve active chip in view. Default to Draw, Short and Chunky on first visit.

### Draw

1. Rail of six 56px square tools, 6px gaps: Thin, Chunky, Giant (6, 14, 26 black circles), stamp opens Stars/Dots picker, Eraser, magnifier. Use matching round brush widths in output dots, smooth continuous strokes, one undo entry per stroke.
2. Undo, Redo, Hold to clear, Add sticker; disable unavailable history (30 edits). Clear fills a ring over 1.5s, cancels on release/leave/cancel/blur and is undoable. Add opens the sticker library, centers selection and offers Place before drawing over it.
3. Short / Medium / Long paper silhouettes with 5 / 7.5 / 10 cm labels (400/600/800 rows). Hide over-cap lengths. Confirm any cropping before shortening.

### Stickers

1. Add sticker opens library; Frame opens a rail of previews including None; magnifier at right. Start with library open on empty draft.
2. Selection rail of 64px icon tiles: Bigger, Smaller (±15%), Rotate (15° clockwise), Flip (horizontal), Delete (danger-soft), Frame. Disable object actions without selection.
3. Recent sticker thumbnails, 56 square; tap to add another. Tap blank to deselect. New art centered at 60% paper width, fit height. Tap topmost hit, drag, pinch around midpoint; constrain bounds, show dashed selection outside bitmap. Provide arrow nudges in selected object's Move sheet. Delete offers Undo.

Library sheet: sticky 56 category rail (dino, paw, rocket, car, wand, monster, apple, speech bubble for the eight scope groups); below, vertical three-column grid, 8 gaps, white square tiles, 8 padding, black line art. Tap places and closes. No network thumbnails.

### Camera

Stage doubles as live filtered viewfinder, center-cropped to shot aspect. Show camera consent action before starting. On denial or missing camera show Choose photo using local file input. Keep photos in memory unless explicitly saved.

1. Filter rail: Atkinson (default), Comic Ink, Halftone, Woodcut. Woodcut opens a brightness range in a 56px row below. Preview the same processing used for capture.
2. Rail: Mirror, Big Head toggles, segmented 1 / 2 / 3 shot selector, Border. Divide final height among shots with 8-dot white separators. Show captured miniatures above current shot in paper order.
3. Flip camera, central 80px circular shutter, Upload. For this mode increase tray height by 24 and last row to 80. On shutter lock options; overlay large 3, 2, 1 for one second each, single 80ms white veil at capture; repeat per shot with Cancel available. Replace live view with completed strip and shutter with Retake. Enable PRINT only for a complete strip.

### Badges

1. Frame rail, 80 × 56 samples: Stars, Cloud, Dino Chomp, Caution Stripes, Ribbon, Shield, Speech Bubble, This Belongs To.
2. Full-width 56 text input, 24px type, 12 inset. On focus replace the frame row with the preset rail: KEEP OUT!, COOL!, SUPERSTAR, plus local symbol artwork. Keep input focus when tapping a preset; insert at caret. No autocorrect.
3. Font rail showing Aa in Fredoka, Bangers, Patrick Hand and Silkscreen; corner star toggle opens sticker choice. Reserve corner area before fitting. Measure and shrink text to inner frame, wrap to two lines, flag overflow and block print instead of clipping.

### Play

1. Four equal icon tabs: Maze, Tic-Tac-Toe, Finish It, Dots (Dot-to-Dot & Mirror). Compact labels: Maze, X/O, Finish, Dots.
2. Maze Easy 7×7 / Medium 11×11 / Hard 15×15 with start and goal pictures; X/O one or two stacked grids; Finish monster / chest / robot with blank drawing room; Dots 1–15 / 1–25 / Mirror grid.
3. Full-width mint dice button **Shuffle New One!** Generate once on entry and on explicit changes; freeze the seed across preview, Back and print.

## Confirm and feed

Open sheet with heading “Ready?” and size pill `~6.5 cm` (format actual rows / 80 to one decimal; exclude tear feed). Center frozen final 1-bit bitmap, 384 dots wide at source, fit width up to 384 CSS px, 16 vertical padding for teeth and shadow, scroll long paper vertically. Use pixelated rendering and offer 1:1 inspection. Send the same bytes shown, no rerender. Footer: 56 Back and green 64 Print! in 1:2 columns. In Demo show Save PNG as primary, Connect separately if supported. Save opaque 384 × H PNG locally, without spending tickets.

When blocked, replace hardware action with reconnect, warning remedy or countdown. At zero show 112 sleeping mascot, **Printer is taking a nap!** and “Ask a grown-up for more tickets”; keep Back and Save PNG. On confirm recheck state and lock synchronously before async work. Disable repeat, dismissal and navigation; show moving paper above a 16px rounded progress track filled by `onProgress`, accessible percent. Success: update tickets and cooldown once, checkmark and Done. Failure: retain frozen preview, explain remedy, unlock Back, require explicit confirmation for retry; never automatically resend.

## Grown-ups

Hold gear continuously for 3 seconds. Draw a 48px diameter 4px stroke ring clockwise from noon using elapsed time. Cancel on early release, leave, pointer cancellation, lost capture or blur. Support Space/Enter hold without key-repeat resets. At completion suppress trailing click; open multiplication dialog with fresh factors 2–9, 30px question, numeric input, Cancel and Unlock. Wrong answer clears field and offers retry; no settings visible until correct. Closing drawer relocks.

Drawer: title “Grown-ups”, Done at right. Single column, 16px Nunito labels, 8px label/control gap, 20 between groups, thin `--line` separators. Use wrapping choice chips and 56-high controls. Persist changes locally and immediately reflect limits. In order:

1. Daily limit Off / 3 / 5 / 10 / 15 / 20, remaining count, +5 Bonus Tickets when enabled, local midnight reset hint.
2. Cooldown Off / 10s / 30s / 60s. Max length 50 / 75 / 100 / 130 mm (400 / 600 / 800 / 1040 rows). Flag existing oversized drafts before resize; preserve original until accepted.
3. Density slider 1–8 step 1, current value (default 6), Test Strip using current density and standard confirmation. Tear feed margin in dots, default 40, show equivalent mm, constrain to engine limits.
4. Five labelled visibility switches, keep at least one enabled. Stop camera when hidden.
5. Printer model select default Phomemo T02, Auto and engine-supported models. BLE diagnostics: connection, battery, firmware, paper/cover, reconnect and last error; display unknown values as unavailable.
6. Separate red Clear saved data and Reset settings actions, each with explicit scope and second confirmation, Cancel focused.

## DOM contract

Lowercase blocks, `block__part`, `block--variant`; use `data-mode` for routing, `data-state` for mutually exclusive states, `data-action` for events. Style selection from ARIA. Keep browser semantics; no clickable divs. Mount one active mode and one active sheet. Skeleton (repeat buttons with the same face wrapper):

```html
<div class="viewport">
  <div class="board" data-mode="draw">
    <header class="topbar">
      <div class="topbar__row">
        <div class="brand"><img src="./assets/icons/mascot.svg" alt=""><span data-brand-name></span></div>
        <button class="btn printer" data-action="connect" data-state="disconnected"><span class="btn__face">Connect</span></button>
        <output class="tickets"></output>
      </div>
      <div class="topbar__row topbar__row--tools"><!-- box, mute, parent --></div>
    </header>
    <main class="workspace">
      <section class="stage" aria-label="Paper">
        <div class="paper"><canvas width="384" height="400"></canvas></div>
        <div class="stage__overlay"></div>
      </section>
      <section class="tray" aria-label="Drawing tools">
        <div class="tray__row"></div><div class="tray__row rail"></div><div class="tray__row"></div>
      </section>
    </main>
    <div class="action"><button class="btn btn--print" data-action="preview" disabled><span class="btn__face">PRINT</span></button></div>
    <nav class="modes" aria-label="Create"><!-- .btn.mode[data-mode] --></nav>
    <div class="toast" role="status"></div>
  </div>
</div>
<dialog class="sheet sheet--preview" aria-labelledby="sheet-title">
  <header class="sheet__head"><h2 id="sheet-title">Ready?</h2></header>
  <div class="sheet__body"><!-- .paper or settings groups --></div>
  <footer class="sheet__actions"></footer>
</dialog>
```

Check 320 × 568, 390 × 844 and 768 × 1024 with insets, keyboard, longer brand, reduced motion and offline reload. Verify reachable rail ends, intact paper edges, no page overflow, 56px targets, and that overlays never enter PNG or printer bytes.
