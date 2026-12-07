"""Generates the Devvit app icon (marketingAssets.icon), 1024x1024.

    python3 scripts/make-icon.py

Drawn from the project's own tokens (src/client/tokens.css) and the same
visual grammar as the board: an 8-unit-equivalent track, round caps, 90-degree
turns only, coral terminals. The mark is a single switchback — the move the
game is named for — kept to one stroke so it still reads at 32px, which is the
size Reddit actually renders it at next to a post.
"""

import pathlib

INK = "#16181d"
PAPER = "#faf9f6"
LINE = "#c3341f"
RULE = "#d9d6ce"

S = 1024
# One continuous switchback: in from the left, up, across, up, out at the top.
# Co-ordinates chosen so the mark sits optically centred with equal air.
PTS = [
    (150, 760),
    (380, 760),
    (380, 500),
    (640, 500),
    (640, 250),
    (874, 250),
]

stroke = 104  # ~10% of the canvas: thick enough to survive a 32px render
d = f"M {PTS[0][0]} {PTS[0][1]} " + " ".join(f"L {x} {y}" for x, y in PTS[1:])

# Faint grid, so the mark reads as a board rather than a generic chevron.
grid = []
for i in (1, 2, 3):
    v = i * S / 4
    grid.append(f'<line x1="{v}" y1="60" x2="{v}" y2="{S-60}" stroke="{RULE}" stroke-width="6"/>')
    grid.append(f'<line x1="60" y1="{v}" x2="{S-60}" y2="{v}" stroke="{RULE}" stroke-width="6"/>')

svg = f'''<svg xmlns="http://www.w3.org/2000/svg" width="{S}" height="{S}" viewBox="0 0 {S} {S}">
  <rect width="{S}" height="{S}" fill="{PAPER}"/>
  {chr(10).join("  " + g for g in grid)}
  <path d="{d}" fill="none" stroke="{INK}" stroke-width="{stroke}"
        stroke-linecap="round" stroke-linejoin="round"/>
  <circle cx="{PTS[0][0]}" cy="{PTS[0][1]}" r="{stroke * 0.60:.0f}" fill="{LINE}"/>
  <circle cx="{PTS[-1][0]}" cy="{PTS[-1][1]}" r="{stroke * 0.60:.0f}" fill="{LINE}"/>
</svg>'''

out = pathlib.Path(__file__).resolve().parent / "out" / "icon.svg"
out.parent.mkdir(parents=True, exist_ok=True)
out.write_text(svg, encoding="utf-8")
print(f"wrote {out}")
