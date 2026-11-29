#!/usr/bin/env python3
"""Generate the DeepMind extension icons (original artwork).

The icon is a dark rounded tile with a stylised repository graph: a trunk
branch and a feature branch merging, drawn in the DeepMind accent colours.
Rendered at 1024 px and downsampled for crisp small sizes.

Usage: python3 scripts/make-icons.py
Requires: Pillow
"""
from pathlib import Path
from PIL import Image, ImageDraw

ROOT = Path(__file__).resolve().parent.parent
OUT = ROOT / "public" / "icons"
SIZES = [16, 32, 48, 96, 128, 256]
S = 1024

BG_TOP = (22, 27, 38)
BG_BOTTOM = (13, 17, 23)
BORDER = (48, 58, 78)
ACCENT = (88, 166, 255)
ACCENT_2 = (63, 214, 160)


def render() -> Image.Image:
    img = Image.new("RGBA", (S, S), (0, 0, 0, 0))
    # vertical gradient background tile
    grad = Image.new("RGBA", (S, S))
    gd = ImageDraw.Draw(grad)
    for y in range(S):
        t = y / (S - 1)
        c = tuple(int(BG_TOP[i] * (1 - t) + BG_BOTTOM[i] * t) for i in range(3)) + (255,)
        gd.line([(0, y), (S, y)], fill=c)
    mask = Image.new("L", (S, S), 0)
    ImageDraw.Draw(mask).rounded_rectangle([24, 24, S - 24, S - 24], radius=220, fill=255)
    img.paste(grad, (0, 0), mask)

    d = ImageDraw.Draw(img)
    d.rounded_rectangle([24, 24, S - 24, S - 24], radius=220, outline=BORDER, width=18)

    w = 74  # stroke width
    trunk_x = 380
    top_y, bottom_y = 250, 780
    branch_x = 660
    # trunk
    d.line([(trunk_x, top_y), (trunk_x, bottom_y)], fill=ACCENT, width=w)
    # feature branch: leaves trunk, runs parallel, merges back
    d.line([(trunk_x, 330), (branch_x, 470)], fill=ACCENT_2, width=w)
    d.line([(branch_x, 470), (branch_x, 560)], fill=ACCENT_2, width=w)
    d.line([(branch_x, 560), (trunk_x, 700)], fill=ACCENT_2, width=w)

    def node(cx, cy, r, color):
        d.ellipse([cx - r, cy - r, cx + r, cy + r], fill=BG_BOTTOM, outline=color, width=w - 10)

    node(trunk_x, top_y, 78, ACCENT)
    node(trunk_x, bottom_y, 78, ACCENT)
    node(branch_x, 515, 86, ACCENT_2)
    return img


def main() -> None:
    OUT.mkdir(parents=True, exist_ok=True)
    big = render()
    for size in SIZES:
        big.resize((size, size), Image.LANCZOS).save(OUT / f"icon-{size}.png")
    print("wrote", ", ".join(f"icon-{s}.png" for s in SIZES), "to", OUT)


if __name__ == "__main__":
    main()
