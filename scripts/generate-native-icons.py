#!/usr/bin/env python3
"""
Generate native Android and iOS launcher icons and splash screens from
public/assets/icons/mascot.svg onto the brand cream background (#FFF8EE).

Idempotent: safe to re-run whenever mascot.svg or brand.config.json changes.
Skips any native platform whose directory has not been initialized yet.

Usage:
    python3 scripts/generate-native-icons.py [--root <project-dir>]
"""

from __future__ import annotations

import argparse
import glob
import json
import os
import shutil
import subprocess
import sys
import tempfile
from pathlib import Path
from typing import Tuple

from PIL import Image, ImageDraw

DEFAULT_BG_HEX = "#FFF8EE"
MASTER_RENDER_SIZE = 1024

# Android launcher & adaptive foreground sizes: (density, launcher_px, foreground_px)
ANDROID_MIPMAP_SPECS = [
    ("mipmap-mdpi", 48, 108),
    ("mipmap-hdpi", 72, 162),
    ("mipmap-xhdpi", 96, 216),
    ("mipmap-xxhdpi", 144, 324),
    ("mipmap-xxxhdpi", 192, 432),
]

IOS_APPICON_CONTENTS = {
    "images": [
        {
            "filename": "AppIcon-512@2x.png",
            "idiom": "universal",
            "platform": "ios",
            "size": "1024x1024",
        }
    ],
    "info": {
        "author": "xcode",
        "version": 1,
    },
}

IOS_SPLASH_FILENAMES = [
    ("splash-2732x2732-2.png", "1x"),
    ("splash-2732x2732-1.png", "2x"),
    ("splash-2732x2732.png", "3x"),
]

IOS_SPLASH_CONTENTS = {
    "images": [
        {"filename": filename, "idiom": "universal", "scale": scale}
        for filename, scale in IOS_SPLASH_FILENAMES
    ],
    "info": {
        "author": "xcode",
        "version": 1,
    },
}


def parse_hex_color(color_hex: str) -> Tuple[str, Tuple[int, int, int]]:
    cleaned = color_hex.strip().lstrip("#")
    if len(cleaned) == 3:
        cleaned = "".join(c * 2 for c in cleaned)
    if len(cleaned) != 6:
        cleaned = DEFAULT_BG_HEX.lstrip("#")
    rgb = (int(cleaned[0:2], 16), int(cleaned[2:4], 16), int(cleaned[4:6], 16))
    return f"#{cleaned.upper()}", rgb


def load_brand_bg(root: Path) -> Tuple[str, Tuple[int, int, int]]:
    brand_path = root / "brand.config.json"
    if brand_path.is_file():
        try:
            data = json.loads(brand_path.read_text(encoding="utf-8"))
            if isinstance(data.get("themeColor"), str):
                return parse_hex_color(data["themeColor"])
        except Exception:
            pass
    return parse_hex_color(DEFAULT_BG_HEX)


def find_chromium_binary() -> str | None:
    """Find a local Chromium / Chrome binary (env var, Playwright cache, or system PATH)."""
    for env_key in ("CHROME_BIN", "CHROMIUM_BIN"):
        candidate = os.environ.get(env_key)
        if candidate and os.path.isfile(candidate) and os.access(candidate, os.X_OK):
            return candidate

    home = Path.home()
    playwright_globs = [
        str(home / ".cache/ms-playwright/chromium-*/chrome-linux*/chrome"),
        str(home / ".cache/ms-playwright/chromium_headless_shell-*/chrome-headless-shell-linux*/chrome-headless-shell"),
        str(home / "Library/Caches/ms-playwright/chromium-*/chrome-mac*/Chromium.app/Contents/MacOS/Chromium"),
    ]
    for pattern in playwright_globs:
        matches = sorted(glob.glob(pattern), reverse=True)
        for match in matches:
            if os.path.isfile(match) and os.access(match, os.X_OK):
                return match

    for name in (
        "chromium",
        "chromium-browser",
        "google-chrome",
        "google-chrome-stable",
        "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome",
    ):
        found = shutil.which(name) if not name.startswith("/") else (name if os.path.isfile(name) else None)
        if found:
            return found

    return None


def _chromium_screenshot(chrome: str, svg_text: str, size: int, bg_css: str, default_bg_hex_argb: str) -> Image.Image:
    with tempfile.TemporaryDirectory(prefix="possum-icon-") as tmpdir:
        tmp = Path(tmpdir)
        html_path = tmp / "mascot.html"
        out_path = tmp / "render.png"
        html_path.write_text(
            f"""<!doctype html>
<html>
<head>
<meta charset="utf-8">
<style>
  html, body {{
    margin: 0;
    padding: 0;
    width: 100%;
    height: 100%;
    background: {bg_css};
    overflow: hidden;
  }}
  svg {{
    width: 100vw;
    height: 100vh;
    display: block;
  }}
</style>
</head>
<body>{svg_text}</body>
</html>
""",
            encoding="utf-8",
        )
        cmd = [
            chrome,
            "--headless",
            "--no-sandbox",
            "--disable-gpu",
            "--disable-dev-shm-usage",
            "--hide-scrollbars",
            "--force-device-scale-factor=1",
            f"--default-background-color={default_bg_hex_argb}",
            f"--window-size={size},{size}",
            f"--screenshot={out_path}",
            html_path.as_uri(),
        ]
        result = subprocess.run(cmd, capture_output=True, text=True, timeout=45)
        if result.returncode != 0 or not out_path.is_file():
            raise RuntimeError(
                f"Headless Chromium failed (exit {result.returncode}): {result.stderr.strip()[:400]}"
            )
        with Image.open(out_path) as img:
            return img.convert("RGBA")


def _recover_alpha_dual_matte(on_black: Image.Image, on_white: Image.Image) -> Image.Image:
    """Recover exact antialiased RGBA transparency from renders over #000000 and #FFFFFF."""
    w, h = on_black.size
    out = Image.new("RGBA", (w, h))
    pb = on_black.convert("RGB").load()
    pw = on_white.convert("RGB").load()
    po = out.load()
    for y in range(h):
        for x in range(w):
            rb, gb, bb = pb[x, y]
            rw, gw, bw = pw[x, y]
            alpha = 255.0 - ((rw - rb) + (gw - gb) + (bw - bb)) / 3.0
            a = max(0, min(255, round(alpha)))
            if a == 0:
                po[x, y] = (0, 0, 0, 0)
            else:
                inv = 255.0 / a
                po[x, y] = (
                    max(0, min(255, round(rb * inv))),
                    max(0, min(255, round(gb * inv))),
                    max(0, min(255, round(bb * inv))),
                    a,
                )
    return out


def render_svg_rgba(svg_path: Path, size: int = MASTER_RENDER_SIZE) -> Tuple[Image.Image, str]:
    """Render an SVG into a crisp RGBA PIL Image with transparent background."""
    # 1. cairosvg (Python)
    try:
        import cairosvg  # type: ignore
        import io

        png_bytes = cairosvg.svg2png(url=str(svg_path), output_width=size, output_height=size)
        with Image.open(io.BytesIO(png_bytes)) as img:
            return img.convert("RGBA"), "cairosvg"
    except ImportError:
        pass

    # 2. rsvg-convert (librsvg)
    rsvg = shutil.which("rsvg-convert")
    if rsvg:
        with tempfile.TemporaryDirectory(prefix="possum-rsvg-") as tmpdir:
            out_path = Path(tmpdir) / "mascot.png"
            subprocess.run(
                [rsvg, "-w", str(size), "-h", str(size), str(svg_path), "-o", str(out_path)],
                check=True,
                capture_output=True,
            )
            with Image.open(out_path) as img:
                return img.convert("RGBA"), "rsvg-convert"

    # 3. resvg
    resvg = shutil.which("resvg")
    if resvg:
        with tempfile.TemporaryDirectory(prefix="possum-resvg-") as tmpdir:
            out_path = Path(tmpdir) / "mascot.png"
            subprocess.run(
                [resvg, "--width", str(size), "--height", str(size), str(svg_path), str(out_path)],
                check=True,
                capture_output=True,
            )
            with Image.open(out_path) as img:
                return img.convert("RGBA"), "resvg"

    # 4. Headless Chromium (default in this workspace via Playwright Chromium)
    chrome = find_chromium_binary()
    if chrome:
        svg_text = svg_path.read_text(encoding="utf-8")
        img = _chromium_screenshot(chrome, svg_text, size, "transparent", "00000000")
        if img.getpixel((0, 0))[3] == 0 and img.getpixel((size - 1, size - 1))[3] == 0:
            return img, f"chromium ({Path(chrome).name})"
        # Fallback if a Chromium build ignores transparent default background
        on_black = _chromium_screenshot(chrome, svg_text, size, "#000000", "ff000000")
        on_white = _chromium_screenshot(chrome, svg_text, size, "#ffffff", "ffffffff")
        return _recover_alpha_dual_matte(on_black, on_white), f"chromium-matte ({Path(chrome).name})"

    raise RuntimeError(
        "No SVG renderer found. Install cairosvg, rsvg-convert, resvg, or set CHROME_BIN to a Chromium binary."
    )


def place_mascot(
    mascot_rgba: Image.Image,
    canvas_size: Tuple[int, int],
    mascot_fraction: float,
    bg_rgb: Tuple[int, int, int] | None,
) -> Image.Image:
    """Composite mascot centered onto a canvas of canvas_size (opaque RGB or transparent RGBA)."""
    cw, ch = canvas_size
    target = max(1, round(min(cw, ch) * mascot_fraction))
    scaled = mascot_rgba.resize((target, target), Image.Resampling.LANCZOS)

    if bg_rgb is None:
        canvas = Image.new("RGBA", (cw, ch), (0, 0, 0, 0))
        offset = ((cw - target) // 2, (ch - target) // 2)
        canvas.alpha_composite(scaled, dest=offset)
        return canvas

    canvas = Image.new("RGBA", (cw, ch), (*bg_rgb, 255))
    offset = ((cw - target) // 2, (ch - target) // 2)
    canvas.alpha_composite(scaled, dest=offset)
    return canvas.convert("RGB")


def make_round_launcher_icon(
    mascot_rgba: Image.Image,
    size: int,
    bg_rgb: Tuple[int, int, int],
    mascot_fraction: float = 0.76,
) -> Image.Image:
    """Render an antialiased circular Android launcher icon (RGBA)."""
    ss = 4
    hi = size * ss
    circle_bg = Image.new("RGBA", (hi, hi), (0, 0, 0, 0))
    draw = ImageDraw.Draw(circle_bg)
    draw.ellipse((0, 0, hi - 1, hi - 1), fill=(*bg_rgb, 255))

    target = max(1, round(hi * mascot_fraction))
    scaled = mascot_rgba.resize((target, target), Image.Resampling.LANCZOS)
    offset = ((hi - target) // 2, (hi - target) // 2)
    circle_bg.alpha_composite(scaled, dest=offset)

    # Apply smooth circular alpha mask in case mascot pixels touch the rim
    mask = Image.new("L", (hi, hi), 0)
    ImageDraw.Draw(mask).ellipse((0, 0, hi - 1, hi - 1), fill=255)
    circle_bg.putalpha(mask)

    return circle_bg.resize((size, size), Image.Resampling.LANCZOS)


def generate_android_assets(
    res_dir: Path,
    mascot_rgba: Image.Image,
    bg_hex: str,
    bg_rgb: Tuple[int, int, int],
) -> list[Path]:
    generated: list[Path] = []

    for density, launcher_px, foreground_px in ANDROID_MIPMAP_SPECS:
        mipmap_dir = res_dir / density
        mipmap_dir.mkdir(parents=True, exist_ok=True)

        # Legacy square launcher icon
        square_path = mipmap_dir / "ic_launcher.png"
        place_mascot(mascot_rgba, (launcher_px, launcher_px), 0.80, bg_rgb).save(
            square_path, format="PNG", optimize=True
        )
        generated.append(square_path)

        # Round launcher icon
        round_path = mipmap_dir / "ic_launcher_round.png"
        make_round_launcher_icon(mascot_rgba, launcher_px, bg_rgb, 0.76).save(
            round_path, format="PNG", optimize=True
        )
        generated.append(round_path)

        # Adaptive icon foreground (mascot centered at 62% width on transparent background)
        fg_path = mipmap_dir / "ic_launcher_foreground.png"
        place_mascot(mascot_rgba, (foreground_px, foreground_px), 0.62, None).save(
            fg_path, format="PNG", optimize=True
        )
        generated.append(fg_path)

    # Adaptive icon background color resource
    values_dir = res_dir / "values"
    values_dir.mkdir(parents=True, exist_ok=True)
    bg_xml_path = values_dir / "ic_launcher_background.xml"
    bg_xml_path.write_text(
        f'<?xml version="1.0" encoding="utf-8"?>\n'
        f"<resources>\n"
        f'    <color name="ic_launcher_background">{bg_hex}</color>\n'
        f"</resources>\n",
        encoding="utf-8",
    )
    generated.append(bg_xml_path)

    # Primary splash screen (512x512 centered possum on cream)
    drawable_dir = res_dir / "drawable"
    drawable_dir.mkdir(parents=True, exist_ok=True)
    splash_path = drawable_dir / "splash.png"
    place_mascot(mascot_rgba, (512, 512), 0.56, bg_rgb).save(
        splash_path, format="PNG", optimize=True
    )
    generated.append(splash_path)

    # If Capacitor generated density-specific splash PNGs (drawable-port-*/splash.png, etc.),
    # replace them in place at their existing dimensions so the default Capacitor logo never appears.
    for existing_splash in sorted(res_dir.glob("drawable-*/splash.png")):
        with Image.open(existing_splash) as prev:
            w, h = prev.size
        place_mascot(mascot_rgba, (w, h), 0.42, bg_rgb).save(
            existing_splash, format="PNG", optimize=True
        )
        generated.append(existing_splash)

    return generated


def generate_ios_assets(
    xcassets_dir: Path,
    mascot_rgba: Image.Image,
    bg_rgb: Tuple[int, int, int],
) -> list[Path]:
    generated: list[Path] = []

    # AppIcon.appiconset — 1024x1024 opaque RGB (Apple rejects alpha channels in App Icons)
    appicon_dir = xcassets_dir / "AppIcon.appiconset"
    appicon_dir.mkdir(parents=True, exist_ok=True)
    appicon_png = appicon_dir / "AppIcon-512@2x.png"
    icon_rgb = place_mascot(mascot_rgba, (1024, 1024), 0.80, bg_rgb)
    assert icon_rgb.mode == "RGB", "iOS AppIcon must be opaque RGB without alpha"
    icon_rgb.save(appicon_png, format="PNG", optimize=True)
    generated.append(appicon_png)

    appicon_json = appicon_dir / "Contents.json"
    appicon_json.write_text(json.dumps(IOS_APPICON_CONTENTS, indent=2) + "\n", encoding="utf-8")
    generated.append(appicon_json)

    # Splash.imageset — 2732x2732 opaque RGB centered possum on cream (sized safely for portrait & landscape)
    splash_dir = xcassets_dir / "Splash.imageset"
    splash_dir.mkdir(parents=True, exist_ok=True)
    splash_img = place_mascot(mascot_rgba, (2732, 2732), 0.28, bg_rgb)
    for filename, _scale in IOS_SPLASH_FILENAMES:
        out_path = splash_dir / filename
        splash_img.save(out_path, format="PNG", optimize=True)
        generated.append(out_path)

    splash_json = splash_dir / "Contents.json"
    splash_json.write_text(json.dumps(IOS_SPLASH_CONTENTS, indent=2) + "\n", encoding="utf-8")
    generated.append(splash_json)

    return generated


def main() -> int:
    parser = argparse.ArgumentParser(description="Generate Android & iOS icons and splashes from mascot.svg.")
    parser.add_argument(
        "--root",
        type=Path,
        default=Path(__file__).resolve().parent.parent,
        help="Repository root directory (defaults to parent of scripts/).",
    )
    args = parser.parse_args()
    root = args.root.resolve()

    svg_path = root / "public/assets/icons/mascot.svg"
    if not svg_path.is_file():
        print(f"Error: mascot SVG not found at {svg_path}", file=sys.stderr)
        return 1

    android_res = root / "android/app/src/main/res"
    ios_xcassets = root / "ios/App/App/Assets.xcassets"

    if not android_res.is_dir() and not ios_xcassets.is_dir():
        print(
            "No native platform asset directories found yet "
            "(checked android/app/src/main/res and ios/App/App/Assets.xcassets).\n"
            "Initialize platforms first with `npx cap add android` / `npx cap add ios`, then re-run."
        )
        return 0

    bg_hex, bg_rgb = load_brand_bg(root)
    mascot_rgba, renderer_name = render_svg_rgba(svg_path, MASTER_RENDER_SIZE)

    android_files: list[Path] = []
    ios_files: list[Path] = []

    if android_res.is_dir():
        android_files = generate_android_assets(android_res, mascot_rgba, bg_hex, bg_rgb)

    if ios_xcassets.is_dir():
        ios_files = generate_ios_assets(ios_xcassets, mascot_rgba, bg_rgb)

    print(f"Rendered {svg_path.relative_to(root)} via {renderer_name} on background {bg_hex}")
    if android_files:
        print(f"  Android: generated {len(android_files)} files under android/app/src/main/res/")
    else:
        print("  Android: skipped (android/app/src/main/res not present)")
    if ios_files:
        print(f"  iOS:     generated {len(ios_files)} files under ios/App/App/Assets.xcassets/")
    else:
        print("  iOS:     skipped (ios/App/App/Assets.xcassets not present)")

    return 0


if __name__ == "__main__":
    raise SystemExit(main())
