"""Regenerates the diagrams under docs/diagrams/.

    python3 scripts/make-diagram.py

Committed next to its output so every box, label and number on a diagram can be
re-derived rather than redrawn. Colours are the project's own design tokens
(src/client/tokens.css); keep them in step if the palette changes.
"""

import pathlib

P = dict(paper="#faf9f6", sunk="#f1efe9", ink="#16181d", soft="#4a4f58",
         rule="#d9d6ce", line="#c3341f", blue="#1a5fbf", green="#2a6336",
         zone="#eceae3")
S = "'Helvetica Neue', Helvetica, Arial, sans-serif"
M = "ui-monospace, 'SF Mono', Menlo, monospace"
OUT = pathlib.Path(__file__).resolve().parent.parent / "docs" / "diagrams"


def esc(t):
    """SVG text is XML: a literal < or & in a label breaks the document."""
    return t.replace("&", "&amp;").replace("<", "&lt;").replace(">", "&gt;")


def text(x, y, s, size=13, fill=None, weight=400, font=None, anchor="start", spacing=None):
    f = font or S
    sp = f' letter-spacing="{spacing}"' if spacing else ""
    return (f'<text x="{x}" y="{y}" font-family="{f}" font-size="{size}" font-weight="{weight}" '
            f'fill="{fill or P["soft"]}" text-anchor="{anchor}"{sp}>{esc(s)}</text>')


def box(x, y, w, h, title, sub, accent, fill=None, title_size=17):
    fill = fill or P["paper"]
    out = [f'<rect x="{x}" y="{y}" width="{w}" height="{h}" rx="8" fill="{fill}" stroke="{P["rule"]}" stroke-width="2"/>',
           f'<rect x="{x}" y="{y}" width="5" height="{h}" rx="2.5" fill="{accent}"/>',
           text(x + 20, y + 30, title, title_size, P["ink"], 700)]
    for i, line in enumerate(sub):
        if line:
            out.append(text(x + 20, y + 54 + i * 19, line, 13))
    return "\n".join(out)


def arrow(x1, y1, x2, y2, label, colour, marker, below=False, bg=None):
    s = [f'<line x1="{x1}" y1="{y1}" x2="{x2}" y2="{y2}" stroke="{colour}" stroke-width="2.5" marker-end="url(#{marker})"/>']
    if label:
        mx, my = (x1 + x2) / 2, (y1 + y2) / 2
        dy = 16 if below else -7
        s.append(f'<rect x="{mx-len(label)*3.7-8}" y="{my+dy-15}" width="{len(label)*7.4+16}" height="21" rx="4" fill="{bg or P["sunk"]}"/>')
        s.append(text(mx, my + dy, label, 12.5, colour, 400, M, "middle"))
    return "\n".join(s)


def svg(w, h, body, bg=None):
    return f'''<svg xmlns="http://www.w3.org/2000/svg" width="{w}" height="{h}" viewBox="0 0 {w} {h}">
<defs>
<marker id="ak" markerWidth="9" markerHeight="9" refX="8" refY="4.5" orient="auto"><path d="M0,0 L9,4.5 L0,9 z" fill="{P['ink']}"/></marker>
<marker id="ar" markerWidth="9" markerHeight="9" refX="8" refY="4.5" orient="auto"><path d="M0,0 L9,4.5 L0,9 z" fill="{P['blue']}"/></marker>
<marker id="al" markerWidth="9" markerHeight="9" refX="8" refY="4.5" orient="auto"><path d="M0,0 L9,4.5 L0,9 z" fill="{P['line']}"/></marker>
<marker id="ag" markerWidth="9" markerHeight="9" refX="8" refY="4.5" orient="auto"><path d="M0,0 L9,4.5 L0,9 z" fill="{P['green']}"/></marker>
</defs>
<rect width="{w}" height="{h}" fill="{bg or P["sunk"]}"/>
{body}
</svg>'''


def heading(x, y, title, rule_w=110):
    return "\n".join([text(x, y, title, 23, P["ink"], 800),
                      f'<line x1="{x}" y1="{y+14}" x2="{x+rule_w}" y2="{y+14}" stroke="{P["line"]}" stroke-width="4" stroke-linecap="round"/>'])


# ───────────────────────── 1. how it works ─────────────────────────

def how_it_works():
    W, H = 1180, 560
    p = [heading(40, 48, "How a day works — and why the answer never leaves the server", 150)]
    p.append(text(40, 110, "02:23 UTC · SCHEDULER", 12, P["soft"], 400, M, spacing=1.4))
    p.append(box(40, 124, 300, 108, "Pre-build tomorrow", [
        "Seeded generator lays a route,", "derives the counts, then strips clues",
        "while a CSP solver proves it unique."], P["blue"]))
    p.append(text(40, 276, "13:07 UTC · SCHEDULER", 12, P["soft"], 400, M, spacing=1.4))
    p.append(box(40, 290, 300, 126, "Publish the post", [
        "One board for everyone, graded by a", "human-style deductive solver.",
        "Idempotent — a double fire cannot", "produce a double post."], P["blue"]))
    p.append(box(430, 124, 320, 274, "Server", [
        "Holds the Board, solution included.", "", "PublicBoard = Omit<Board,",
        "  'solution' | 'minDeductionSteps'>", "", "Validates the submitted route,",
        "stamps the time, writes the streak", "bit and the leaderboard entry."], P["line"]))
    p.append(box(840, 124, 300, 274, "Client", [
        "Receives PublicBoard only.", "", "Draws its own route from the",
        "player's own taps. It never holds", "an answer to check against,",
        "because it was never sent one.", "", "Tap only — no drag, so a scroll",
        "gesture never lays track."], P["ink"]))
    p.append(arrow(340, 178, 430, 200, "board", P["blue"], "ar"))
    p.append(arrow(340, 353, 430, 322, "post", P["blue"], "ar"))
    p.append(arrow(750, 210, 840, 210, "PublicBoard", P["ink"], "ak"))
    p.append(arrow(840, 300, 750, 300, "placements", P["ink"], "ak"))
    p.append(f'<rect x="430" y="430" width="710" height="92" rx="8" fill="{P["paper"]}" stroke="{P["line"]}" stroke-width="2" stroke-dasharray="7 5"/>')
    p.append(text(452, 462, "The guarantee is structural, not a promise", 15.5, P["line"], 700))
    p.append(text(452, 486, "The solution is removed by the type, so no code path can leak it: not the board route, not the hint,", 13))
    p.append(text(452, 505, "which names a constraint instead of placing a piece, and not yesterday’s card, which ships drawn paths.", 13))
    p.append(text(40, 462, "ANY TIME", 12, P["soft"], 400, M, spacing=1.4))
    p.append(box(40, 476, 300, 46, "Archive · practice · streaks", [], P["green"]))
    return svg(W, H, "\n".join(p))


# ───────────────────────── 2. trust zones ─────────────────────────

def zones():
    W, H = 1240, 700
    p = [heading(40, 48, "Trust zones — what can talk to what, and what is believed", 150)]

    def zone(x, y, w, h, label, note):
        return "\n".join([
            f'<rect x="{x}" y="{y}" width="{w}" height="{h}" rx="12" fill="{P["zone"]}" stroke="{P["rule"]}" stroke-width="2" stroke-dasharray="6 4"/>',
            text(x + 18, y + 26, label, 13, P["ink"], 700, M, spacing=1.1),
            text(x + 18, y + 45, note, 12.5, P["soft"]),
        ])

    p.append(zone(40, 80, 360, 250, "ZONE 0 · REDDIT", "The player's feed. Nothing here is ours."))
    p.append(box(62, 136, 316, 80, "The post", [
        "Inline web view, 'regular' height.", "Playable without expanding."], P["soft"]))
    p.append(box(62, 232, 316, 76, "Expanded view", [
        "Opened only by a user gesture."], P["soft"]))

    p.append(zone(40, 356, 360, 300, "ZONE 1 · CLIENT (UNTRUSTED)", "Runs on the player's device. Assume it lies."))
    p.append(box(62, 412, 316, 224, "4 entry points", [
        "board.html · game.html",
        "leaderboard.html · archive.html",
        "",
        "Holds PublicBoard — never a",
        "solution. Draws the route from",
        "the player's own taps.",
        "",
        "Everything it sends is input,",
        "not evidence."], P["ink"]))

    p.append(zone(448, 80, 360, 576, "ZONE 2 · SERVER (TRUSTED)", "Our code. The only place anything is decided."))
    p.append(box(470, 136, 316, 150, "Hono on Devvit", [
        "index.cjs — CommonJS bundle",
        "/api/*      player-facing",
        "/internal/* scheduler + menu only",
        "",
        "30s request · 4MB in · 10MB out"], P["line"]))
    p.append(box(470, 306, 316, 170, "Scoring — the only path", [
        "Merges the givens server-side,",
        "re-validates the whole route,",
        "re-checks every row and column,",
        "times it from a server stamp,",
        "rejects impossible times.",
        "",
        "/api/verify and nowhere else."], P["line"]))
    p.append(box(470, 516, 316, 132, "Scheduler", [
        "publish-daily-board  13:07 UTC",
        "prebuild-boards      02:23 UTC",
        "",
        "Endpoints match /internal/.+ so",
        "a player cannot call them."], P["blue"]))

    p.append(zone(856, 80, 344, 576, "ZONE 3 · PLATFORM STORES", "Reddit's, reached only from Zone 2."))
    p.append(box(878, 136, 300, 220, "Devvit Redis", [
        "board:<date>         cached board",
        "lb:<date>            sorted set",
        "streak:<user>:<year> bitfield,",
        "  one bit per day of the year",
        "archive:index        sorted set",
        "",
        "No plain sets or lists — the",
        "platform does not provide them."], P["green"]))
    p.append(box(878, 376, 300, 150, "Reddit API (as user)", [
        "SUBSCRIBE_TO_SUBREDDIT",
        "SUBMIT_COMMENT",
        "",
        "Scoped to what the player",
        "explicitly asked for, nothing more."], P["green"]))
    p.append(box(878, 546, 300, 90, "Journeys", [
        "Milestones only. No PII, and",
        "never the board or the solution."], P["green"]))

    p.append(arrow(400, 250, 470, 200, "loads", P["ink"], "ak"))
    p.append(arrow(400, 500, 470, 390, "fetch", P["ink"], "ak"))
    p.append(arrow(786, 220, 878, 230, "", P["green"], "ag"))
    p.append(arrow(786, 390, 878, 430, "", P["green"], "ag"))

    y = 668
    p.append(f'<line x1="40" y1="{y-20}" x2="{W-40}" y2="{y-20}" stroke="{P["rule"]}" stroke-width="1.5"/>')
    p.append(text(40, y, "The boundary that matters is Zone 1 → Zone 2: everything crossing it is treated as a claim to be checked, never as a result to be trusted.", 13.5, P["ink"]))
    return svg(W, H, "\n".join(p))


# ──────────────────── 3. solve sequence ────────────────────

def sequence():
    """Lanes on the left, a dedicated notes column on the right, so nothing
    overlaps a lifeline."""
    W, H = 1420, 700
    NOTE_X = 1010
    p = [heading(40, 48, "One solve, end to end", 150)]

    lanes = [("Player", 140, P["soft"]), ("Client", 390, P["ink"]),
             ("Server", 640, P["line"]), ("Redis", 880, P["green"])]
    top, bottom = 96, 612
    for name, x, c in lanes:
        p.append(f'<rect x="{x-82}" y="{top}" width="164" height="42" rx="8" fill="{P["paper"]}" stroke="{P["rule"]}" stroke-width="2"/>')
        p.append(f'<rect x="{x-82}" y="{top}" width="164" height="4" rx="2" fill="{c}"/>')
        p.append(text(x, top + 28, name, 15, P["ink"], 700, S, "middle"))
        p.append(f'<line x1="{x}" y1="{top+42}" x2="{x}" y2="{bottom}" stroke="{P["rule"]}" stroke-width="2" stroke-dasharray="5 5"/>')

    p.append(f'<line x1="{NOTE_X-24}" y1="{top}" x2="{NOTE_X-24}" y2="{bottom}" stroke="{P["rule"]}" stroke-width="1.5"/>')
    p.append(text(NOTE_X, top + 28, "WHAT MATTERS", 12, P["soft"], 400, M, spacing=1.4))

    steps = [
        (176, 140, 390, "opens the post", P["soft"], "ak", "The board is already playable \u2014 no tap to start."),
        (224, 390, 640, "GET /api/board", P["ink"], "ak", "Returns PublicBoard. The solution field does not"),
        (248, None, None, None, None, None, "exist on the type, so it cannot be forgotten."),
        (286, 640, 390, "PublicBoard", P["line"], "al", ""),
        (336, 140, 390, "first tap", P["soft"], "ak", ""),
        (384, 390, 640, "POST /api/start", P["ink"], "ak", "The server stamps t0. The clock is never the"),
        (408, None, None, None, None, None, "client's, so a solve cannot be back-dated."),
        (446, 140, 390, "taps, taps, taps", P["soft"], "ak", "Only pieces that fit the neighbours are offered."),
        (508, 390, 640, "POST /api/verify", P["ink"], "ak", "Givens are re-merged, the route re-walked and"),
        (532, None, None, None, None, None, "every count re-checked, against the server's copy."),
        (560, 640, 880, "write", P["line"], "al", "Leaderboard entry, streak bit, archive index."),
        (596, 640, 390, "ok, timeMs, rank, streak", P["line"], "al", "Or an honest reason it was not recorded."),
    ]
    for y, x1, x2, label, colour, marker, note in steps:
        if x1 is not None:
            p.append(arrow(x1, y, x2, y, label, colour, marker))
        if note:
            p.append(text(NOTE_X, y + 4, note, 12.5, P["soft"]))

    p.append(f'<rect x="666" y="486" width="162" height="46" rx="8" fill="{P["paper"]}" stroke="{P["line"]}" stroke-width="2.5"/>')
    p.append(text(747, 504, "validated here", 12.5, P["line"], 700, M, "middle"))
    p.append(text(747, 522, "and nowhere else", 12.5, P["line"], 700, M, "middle"))

    p.append(f'<rect x="40" y="638" width="{W-80}" height="42" rx="8" fill="{P["paper"]}" stroke="{P["line"]}" stroke-width="2" stroke-dasharray="7 5"/>')
    p.append(text(62, 664, "The client is asked what the player did. It is never asked whether the player was right \u2014 the server already knows, and never said.", 13.5, P["ink"]))
    return svg(W, H, "\n".join(p))


OUT.mkdir(parents=True, exist_ok=True)
for name, maker in (("how-it-works", how_it_works), ("zones", zones), ("solve-sequence", sequence)):
    path = OUT / f"{name}.svg"
    path.write_text(maker(), encoding="utf-8")
    print(f"wrote {path.relative_to(OUT.parent.parent)}")
