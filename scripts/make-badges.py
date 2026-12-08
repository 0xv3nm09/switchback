"""Generate the README badges as SVGs committed to this repo.

shields.io badges render unreliably on the developers.reddit.com app listing —
seven of ten loaded on one render, zero on the next — and that listing is a
required submission surface. Assets served from raw.githubusercontent.com do
render there reliably (the poster proves it), so the badges are built here and
committed instead of fetched at view time.

    python3 -I scripts/make-badges.py

Flat style, matching shields.io closely enough that the row reads as normal.
"""
from pathlib import Path

OUT = Path("docs/badges")
GREEN, GREY, BLUE, ORANGE = "#2ea44f", "#555555", "#007ec6", "#ff4500"

# Verdana 11px advance widths, close enough for a badge and stable offline.
NARROW = set("iljtfIr.,:;'|!")
WIDE = set("mwMW@")


def text_width(s: str) -> float:
    w = 0.0
    for ch in s:
        w += 4.0 if ch in NARROW else 9.5 if ch in WIDE else 6.0 if ch == " " else 7.0
    return w


def badge(label: str, message: str, colour: str) -> str:
    lw = text_width(label) + 20
    mw = text_width(message) + 20
    total = lw + mw
    return f'''<svg xmlns="http://www.w3.org/2000/svg" width="{total:.0f}" height="20" role="img" aria-label="{label}: {message}">
  <title>{label}: {message}</title>
  <linearGradient id="s" x2="0" y2="100%">
    <stop offset="0" stop-color="#bbb" stop-opacity=".1"/>
    <stop offset="1" stop-opacity=".1"/>
  </linearGradient>
  <clipPath id="r"><rect width="{total:.0f}" height="20" rx="3" fill="#fff"/></clipPath>
  <g clip-path="url(#r)">
    <rect width="{lw:.0f}" height="20" fill="{GREY}"/>
    <rect x="{lw:.0f}" width="{mw:.0f}" height="20" fill="{colour}"/>
    <rect width="{total:.0f}" height="20" fill="url(#s)"/>
  </g>
  <g fill="#fff" text-anchor="middle" font-family="Verdana,DejaVu Sans,Geneva,sans-serif" font-size="11">
    <text x="{lw/2:.0f}" y="15" fill="#010101" fill-opacity=".3">{label}</text>
    <text x="{lw/2:.0f}" y="14">{label}</text>
    <text x="{lw + mw/2:.0f}" y="15" fill="#010101" fill-opacity=".3">{message}</text>
    <text x="{lw + mw/2:.0f}" y="14">{message}</text>
  </g>
</svg>
'''


BADGES = {
    "play-live":       ("play", "live on Reddit", ORANGE),
    "boards-verified": ("boards verified unique", "1,000", GREEN),
    "no-solutions":    ("solutions sent to client", "0", GREEN),
    "license":         ("license", "MIT", BLUE),
}

OUT.mkdir(parents=True, exist_ok=True)
for name, (label, message, colour) in BADGES.items():
    p = OUT / f"{name}.svg"
    p.write_text(badge(label, message, colour), encoding="utf-8")
    print(f"  {p}  ({label}: {message})")
