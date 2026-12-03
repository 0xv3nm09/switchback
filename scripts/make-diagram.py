"""Regenerates docs/diagrams/how-it-works.svg. Committed next to its output so
any number or claim on the diagram can be re-derived rather than redrawn."""

P = dict(paper="#faf9f6", sunk="#f1efe9", ink="#16181d", soft="#4a4f58",
         rule="#d9d6ce", line="#c3341f", blue="#1a5fbf", green="#2a6336")
S = "'Helvetica Neue', Helvetica, Arial, sans-serif"
M = "ui-monospace, 'SF Mono', Menlo, monospace"


def esc(t):
    """SVG text is XML: a literal < or & in a label breaks the document."""
    return t.replace("&", "&amp;").replace("<", "&lt;").replace(">", "&gt;")


def box(x, y, w, h, title, sub, accent, fill=None):
    fill = fill or P["paper"]
    out = [
        f'<rect x="{x}" y="{y}" width="{w}" height="{h}" rx="8" fill="{fill}" stroke="{P["rule"]}" stroke-width="2"/>',
        f'<rect x="{x}" y="{y}" width="5" height="{h}" rx="2.5" fill="{accent}"/>',
        f'<text x="{x+20}" y="{y+30}" font-family="{S}" font-size="17" font-weight="700" fill="{P["ink"]}">{esc(title)}</text>',
    ]
    for i, line in enumerate(sub):
        if not line:
            continue
        out.append(
            f'<text x="{x+20}" y="{y+54+i*19}" font-family="{S}" font-size="13" fill="{P["soft"]}">{esc(line)}</text>'
        )
    return "\n".join(out)


def arrow(x1, y1, x2, y2, label, colour, marker):
    s = [f'<line x1="{x1}" y1="{y1}" x2="{x2}" y2="{y2}" stroke="{colour}" stroke-width="2.5" marker-end="url(#{marker})"/>']
    mx, my = (x1 + x2) / 2, (y1 + y2) / 2
    s.append(f'<rect x="{mx-len(label)*3.7-8}" y="{my-22}" width="{len(label)*7.4+16}" height="21" rx="4" fill="{P["sunk"]}"/>')
    s.append(f'<text x="{mx}" y="{my-7}" text-anchor="middle" font-family="{M}" font-size="12.5" fill="{colour}">{label}</text>')
    return "\n".join(s)


W, H = 1180, 560
p = [f'<rect width="{W}" height="{H}" fill="{P["sunk"]}"/>']
p.append(f'<text x="40" y="48" font-family="{S}" font-size="23" font-weight="800" fill="{P["ink"]}">How a day works — and why the answer never leaves the server</text>')
p.append(f'<line x1="40" y1="62" x2="150" y2="62" stroke="{P["line"]}" stroke-width="4" stroke-linecap="round"/>')

p.append(f'<text x="40" y="110" font-family="{M}" font-size="12" letter-spacing="1.4" fill="{P["soft"]}">02:23 UTC · SCHEDULER</text>')
p.append(box(40, 124, 300, 108, "Pre-build tomorrow", [
    "Seeded generator lays a route,",
    "derives the counts, then strips clues",
    "while a CSP solver proves it unique."], P["blue"]))

p.append(f'<text x="40" y="276" font-family="{M}" font-size="12" letter-spacing="1.4" fill="{P["soft"]}">13:07 UTC · SCHEDULER</text>')
p.append(box(40, 290, 300, 126, "Publish the post", [
    "One board for everyone, graded by a",
    "human-style deductive solver.",
    "Idempotent — a double fire cannot",
    "produce a double post."], P["blue"]))

p.append(box(430, 124, 320, 274, "Server", [
    "Holds the Board, solution included.",
    "",
    "PublicBoard = Omit<Board,",
    "  'solution' | 'minDeductionSteps'>",
    "",
    "Validates the submitted route,",
    "stamps the time, writes the streak",
    "bit and the leaderboard entry."], P["line"]))

p.append(box(840, 124, 300, 274, "Client", [
    "Receives PublicBoard only.",
    "",
    "Draws its own route from the",
    "player's own taps. It never holds",
    "an answer to check against,",
    "because it was never sent one.",
    "",
    "Tap only — no drag, so a scroll",
    "gesture never lays track."], P["ink"]))

p.append(arrow(340, 178, 430, 200, "board", P["blue"], "ar"))
p.append(arrow(340, 353, 430, 322, "post", P["blue"], "ar"))
p.append(arrow(750, 210, 840, 210, "PublicBoard", P["ink"], "ak"))
p.append(arrow(840, 300, 750, 300, "placements", P["ink"], "ak"))

p.append(f'<rect x="430" y="430" width="710" height="92" rx="8" fill="{P["paper"]}" stroke="{P["line"]}" stroke-width="2" stroke-dasharray="7 5"/>')
p.append(f'<text x="452" y="462" font-family="{S}" font-size="15.5" font-weight="700" fill="{P["line"]}">The guarantee is structural, not a promise</text>')
p.append(f'<text x="452" y="486" font-family="{S}" font-size="13" fill="{P["soft"]}">The solution is removed by the type, so no code path can leak it: not the board route, not the hint,</text>')
p.append(f'<text x="452" y="505" font-family="{S}" font-size="13" fill="{P["soft"]}">which names a constraint instead of placing a piece, and not yesterday’s card, which ships drawn paths.</text>')

p.append(f'<text x="40" y="462" font-family="{M}" font-size="12" letter-spacing="1.4" fill="{P["soft"]}">ANY TIME</text>')
p.append(box(40, 476, 300, 46, "Archive · practice · streaks", [], P["green"]))

svg = f'''<svg xmlns="http://www.w3.org/2000/svg" width="{W}" height="{H}" viewBox="0 0 {W} {H}">
<defs>
<marker id="ak" markerWidth="9" markerHeight="9" refX="8" refY="4.5" orient="auto"><path d="M0,0 L9,4.5 L0,9 z" fill="{P['ink']}"/></marker>
<marker id="ar" markerWidth="9" markerHeight="9" refX="8" refY="4.5" orient="auto"><path d="M0,0 L9,4.5 L0,9 z" fill="{P['blue']}"/></marker>
</defs>
{chr(10).join(p)}
</svg>'''

import pathlib
out = pathlib.Path(__file__).parent / "out" / "how-it-works.svg"
out.parent.mkdir(parents=True, exist_ok=True)
out.write_text(svg, encoding="utf-8")
print(f"wrote {out} ({len(svg)} bytes)")
