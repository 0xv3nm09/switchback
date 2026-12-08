import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import type { JSX } from 'react';
import { createRoot } from 'react-dom/client';

import { addWebViewModeListener, getWebViewMode, removeWebViewModeListener, requestExpandedMode } from '@devvit/web/client';
import type { WebViewMode } from '@devvit/web/client';
import { safeContext } from '../lib/context.js';
import { parsePreview, type PreviewConfig } from '../lib/preview.js';

import type { BoardResponse, VerifyResponse } from '../../shared/api.js';
import type { Mark, Piece, PublicBoard } from '../../shared/types.js';
import { api } from '../lib/api.js';
import { telemetry } from '../lib/telemetry.js';
import { Board, cellOf, keyOf, nextInCycle, routePolyline } from './Board.js';
import { ResultCard } from './ResultCard.js';
import { Empty } from './Empty.js';

type Phase = 'loading' | 'ready' | 'verifying' | 'resolved';

const PRACTICE_SIZES = [6, 7, 8] as const;
/** How long a tapped Reset stays armed before it disarms itself. */
const RESET_ARM_MS = 4000;
const sizeName = (size: number): string =>
  size === 6 ? 'easy 6×6' : size === 7 ? 'medium 7×7' : 'hard 8×8';

/** The game loop (§5.2): loading → ready → playing (local) → verifying →
 * resolved (train, result card). Editing after a wrong commit just keeps
 * playing — nothing is cleared, nothing is penalised (DR-02). */
function BoardApp({ initialDate }: { initialDate?: string | undefined }): JSX.Element {
  const [phase, setPhase] = useState<Phase>('loading');
  const [boardResp, setBoardResp] = useState<BoardResponse | null>(null);
  const [marks, setMarks] = useState<Map<string, Mark>>(new Map());
  const [flashes, setFlashes] = useState<Set<string>>(new Set());
  const [status, setStatus] = useState<{ text: string; tone: 'info' | 'error' | 'hint' } | null>(null);
  const [result, setResult] = useState<VerifyResponse | null>(null);
  const [resolvedRoute, setResolvedRoute] = useState<string | null>(null);
  const [tapped, setTapped] = useState(false);
  const [confirmReset, setConfirmReset] = useState(false);
  const resetArmed = useRef<ReturnType<typeof setTimeout> | null>(null);
  const [now, setNow] = useState(() => Date.now());
  const [fetchTick, setFetchTick] = useState(0);
  const [fetchFailed, setFetchFailed] = useState(false);
  // Practice: same date, other tier — outside the day's leaderboard and streak.
  const [practice, setPractice] = useState<number | null>(null);
  // B1: a flawless solve uses no hints and commits nothing wrong.
  const [stats, setStats] = useState<{ hints: number; wrong: number }>({ hints: 0, wrong: 0 });
  const startedAt = useRef<number | null>(null);
  const firstTapFired = useRef(false);
  const lastReported = useRef(0); // telemetry progress only moves forward (🟡 audit 10)

  const [preview] = useState<PreviewConfig>(() => parsePreview(location.search));
  const board: PublicBoard | null = boardResp?.board ?? null;
  const date = boardResp ? boardResp.board.date : initialDate ?? '';
  const anonymous = preview.enabled && !preview.anonymous ? false : !safeContext().userId;

  // Inline stays the playable board (FR-40, zero reading). The EXPANDED view
  // is the home landing: value proposition, record, navigation — with the
  // board right below, so even there no click is required to play. The
  // preview harness (?preview=1…) forces layouts and UI states for LOCAL
  // visual testing; it is unreachable from Reddit and never affects the
  // shipped gameplay paths.
  const [mode, setMode] = useState<WebViewMode>(() => (preview.mode as WebViewMode | null) ?? detectMode());
  useEffect(() => {
    const sync = (): void => setMode(getWebViewMode());
    try {
      addWebViewModeListener(sync);
      return () => removeWebViewModeListener(sync);
    } catch {
      return undefined; // outside the Devvit host
    }
  }, []);

  const decisionCount = useMemo(() => [...marks.values()].filter((m) => m.kind !== 'empty').length, [marks]);

  useEffect(() => {
    let cancelled = false;
    void (async () => {
      const res = await api.board(initialDate ?? 'today', preview, practice ?? undefined);
      if (cancelled) return;
      // A fresh fetch is a fresh board — never carry marks across sizes.
      setMarks(new Map());
      setResolvedRoute(null);
      setResult(null);
      setStatus(null);
      setTapped(false);
      firstTapFired.current = false;
      startedAt.current = null;
      autoCommitted.current = false;
      setBoardResp(res);
      setPhase('ready');
      telemetry.appReady();
      if (res?.previewMarks?.length) {
        setMarks(new Map(res.previewMarks.map((m) => [keyOf(m.cell.r, m.cell.c), m.mark])));
        firstTapFired.current = true; // seeded states skip the cold-start cue
        startedAt.current = Date.now() - 90_000; // plausible elapsed time
        setTapped(true);
      }
      setFetchFailed(res === null);
      if (res === null) {
        setStatus({ text: 'The board could not be loaded.', tone: 'error' });
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [initialDate, preview, practice, fetchTick]);

  // A periodic tick so the timer line stays honest while playing.
  useEffect(() => {
    if (phase !== 'ready' || !tapped) return;
    const t = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(t);
  }, [phase, tapped]);

  const allDecided = board !== null && decisionCount === board.size * board.size - board.givens.length;

  const firstCommittedTap = useCallback((): void => {
    if (firstTapFired.current) return;
    firstTapFired.current = true;
    startedAt.current = Date.now();
    setTapped(true);
    // Journey.Start on the first explicit, committed tap (FR-29); the server
    // stamps the completion-time anchor on the same event (§5.3).
    // The played date rides along: archive and practice solves stamp the
    // start key for THEIR date, not today's (🔴 review H3 — archive time loss).
    if (!anonymous) void api.start(preview, practice ?? undefined, boardResp?.board.date);
    telemetry.journeyStart();
  }, [anonymous, preview, practice]);

  const onTapCell = useCallback(
    (cell: { r: number; c: number }) => {
      if (!board) return;
      // Playing on disarms a pending Reset: arm, lay three more pieces, then
      // reach for Reset again and it should ask once more, not wipe at once.
      setConfirmReset(false);
      const key = keyOf(cell.r, cell.c);
      const isGiven = board.givens.some((g) => keyOf(g.cell.r, g.cell.c) === key);
      if (isGiven) {
        // FR-15: brief non-blocking cue, nothing changes.
        setFlashes((prev) => new Set(prev).add(key));
        setTimeout(() => setFlashes((prev) => {
          const next = new Set(prev);
          next.delete(key);
          return next;
        }), 480);
        return;
      }
      firstCommittedTap();
      setMarks((prev) => {
        const next = new Map(prev);
        next.set(key, nextInCycle(board, prev, cell));
        return next;
      });
      setStatus(null); // a wrong-commit flag clears on the next edit (DR-02)
    },
    [board, firstCommittedTap],
  );

  // Progress telemetry (🟡 audit 10): reads the settled mark count — never a
  // stale pre-update value — and only ever moves forward, so cycling a
  // square back to empty cannot re-fire a boundary.
  const boardTotal = board ? board.size * board.size - board.givens.length : 0;
  useEffect(() => {
    if (!board || decisionCount === 0) return;
    if (decisionCount > lastReported.current && decisionCount % 10 === 0) {
      lastReported.current = decisionCount;
      telemetry.progress(Math.min(1, decisionCount / boardTotal));
    }
  }, [board, decisionCount, boardTotal]);

  const onCommit = useCallback(async () => {
    if (!board || !allDecided) return;
    setPhase('verifying');
    const placements = [];
    for (const [key, m] of marks) {
      if (m.kind === 'piece' && m.piece) placements.push({ cell: cellOf(key), piece: m.piece });
    }
    const elapsedMs = startedAt.current !== null ? Date.now() - startedAt.current : undefined;
    const req = {
      placements,
      ...(elapsedMs !== undefined ? { elapsedMs } : {}),
      ...(boardResp?.mode === 'archive' ? { date } : {}),
      ...(practice ? { practice } : {}),
    };
    const res = await api.verify(req, preview);
    if (res === null) {
      setPhase('ready');
      setStatus({ text: 'The server could not be reached — your board is untouched. Try again.', tone: 'error' });
      return;
    }
    if (!res.solved) {
      setPhase('ready');
      setStats((s) => ({ ...s, wrong: s.wrong + 1 }));
      const lines = res.offendingLines ?? [];
      const lineText = lines
        .slice(0, 3)
        .map((l) => `${l.axis === 'row' ? 'row' : 'column'} ${l.index + 1}`)
        .join(', ');
      const why =
        res.reason === 'loop'
          ? 'The track closes a loop before the exit.'
          : res.reason === 'branch' || res.reason === 'disconnected'
            ? 'The track does not form a single line from entry to exit.'
            : res.reason === 'bad-terminal'
              ? 'The entrance or exit is not connected.'
              : lineText
                ? `These lines are off: ${lineText}.`
                : 'Not solved yet — every count must match exactly.';
      setStatus({ text: `${why} Nothing was cleared — edit and commit again.`, tone: 'error' });
      return;
    }

    // Solved: the route resolves and the train runs it (S-02). Nothing else
    // is allowed to take its time.
    const route = routePolyline(board, marks);
    setResolvedRoute(route);
    setResult(res);
    telemetry.journeyEnd(true, res.timeMs ?? elapsedMs);
    setPhase('resolved');
  }, [board, marks, allDecided, boardResp, date, preview, practice]);

  // state=result: seed, then run the commit → train → result path on its own.
  const autoCommitted = useRef(false);
  useEffect(() => {
    if (preview.state !== 'result' || autoCommitted.current) return;
    if (!board || !allDecided || phase !== 'ready') return;
    autoCommitted.current = true;
    void onCommit();
  }, [preview.state, board, allDecided, phase, onCommit]);

  // Don't leave the Reset arm-timer running against an unmounted tree. This
  // must stay ABOVE the `if (!board)` return below — a hook after an early
  // return changes the hook count between renders (React #310).
  useEffect(
    () => () => {
      if (resetArmed.current !== null) clearTimeout(resetArmed.current);
    },
    [],
  );

  const onHint = useCallback(async () => {
    if (!board) return;
    const res = await api.hint(
      [...marks.entries()].map(([k, m]) => ({ cell: cellOf(k), mark: m })),
      boardResp?.mode === 'archive' ? date : undefined,
      preview,
      practice ?? undefined,
    );
    if (res === null) {
      setStatus({ text: 'No hint available right now.', tone: 'info' });
      return;
    }
    telemetry.hintTaken();
    setStats((s) => ({ ...s, hints: s.hints + 1 }));
    setStatus({ text: res.hint ? res.hint.because : 'Nothing decidable from here — check your current pieces.', tone: 'hint' });
  }, [board, marks, boardResp, date, preview, practice]);

  if (!board) {
    // Loading and failure are different states with different words — a
    // judge already on the post must never be told to go find the post.
    if (phase === 'loading') {
      return (
        <div className="sb-root sb-frame">
          <Empty title="Loading today's board…" />
        </div>
      );
    }
    if (fetchFailed) {
      return (
        <div className="sb-root sb-frame">
          <Empty title="The board could not be loaded." body="Check your connection and try again." />
          <button type="button" className="sb-button sb-button--primary" onClick={() => setFetchTick((t) => t + 1)}>
            Retry
          </button>
        </div>
      );
    }
    return (
      <div className="sb-root sb-frame">
        <Empty title="Today's board is on its way." body="Open the latest post in the subreddit to play." />
      </div>
    );
  }

  /** Reset is two-step: the first tap arms it, the second clears. It disarms
   *  itself after RESET_ARM_MS so a forgotten first tap cannot combine with a
   *  much later one to wipe a solve in progress. */
  const onReset = (): void => {
    if (!confirmReset) {
      setConfirmReset(true);
      if (resetArmed.current !== null) clearTimeout(resetArmed.current);
      resetArmed.current = setTimeout(() => setConfirmReset(false), RESET_ARM_MS);
      return;
    }
    if (resetArmed.current !== null) clearTimeout(resetArmed.current);
    resetArmed.current = null;
    setConfirmReset(false);
    playAgain();
    setStatus({ text: 'Board cleared — start again.', tone: 'info' });
  };

  const playAgain = (): void => {
    setMarks(new Map());
    setResult(null);
    setResolvedRoute(null);
    setPhase('ready');
    setStatus(null);
    setStats({ hints: 0, wrong: 0 });
    firstTapFired.current = false;
    startedAt.current = null;
    setTapped(false);
  };

  const switchBoard = (size: number | null): void => {
    setPractice(size);
    setFetchTick((t) => t + 1); // refetch (clears marks via the fetch effect)
  };

  const weekday = new Date(`${board.date}T00:00:00Z`).toLocaleDateString('en-GB', { weekday: 'long', timeZone: 'UTC' });
  const elapsedLabel = startedAt.current !== null ? `${Math.max(0, Math.round((now - startedAt.current) / 1000))}s` : null;

  return (
    <div className="sb-root sb-frame" data-mode={mode}>
      <div className="sb-header">
        <span className="sb-title">Switchback</span>
        {preview.enabled ? <span className="sb-badge sb-badge--preview">preview</span> : null}
        <span className="sb-label">
          {weekday} {board.date}
          {boardResp?.streak !== null && boardResp?.streak !== undefined ? ` · streak ${boardResp.streak}` : ''}
          {boardResp?.mode === 'archive' ? ' · archive' : ''}
          {boardResp?.mode === 'practice' ? ' · practice' : ''}
        </span>
        <span className="sb-actions">
          {mode === 'inline' && boardResp?.mode !== 'practice' ? (
            <button
              type="button"
              className="sb-button"
              onClick={(e) => requestExpandedMode(e.nativeEvent, 'game', { title: "Today's board" })}
            >
              Full board
            </button>
          ) : null}
        </span>
      </div>

      {mode === 'inline' ? (
        boardResp?.mode !== 'practice' ? (
          // The rules live HERE, not only in the expanded view's "How to play".
          // Inline is where a cold player — and a judge — meets the game, and a
          // grid of numbers explains nothing on its own. One line, so the board
          // still clears the fold (FR-03).
          <p className="sb-tagline">
            <strong className="sb-tagline-rule">
              Tap squares to lay one continuous track between the two signals.
            </strong>{' '}
            The numbers count track pieces in each row and column — everyone on Reddit
            plays the same board today.
          </p>
        ) : null
      ) : (
        <HomeHero board={board} streak={boardResp?.streak ?? null} solvedAlready={boardResp?.solvedAlready ?? false} />
      )}

      <Board board={board} marks={marks} onTapCell={onTapCell} flashes={flashes} resolvedRoute={resolvedRoute} />

      {phase !== 'resolved' ? (
        <>
          <p
            className={`sb-cue${status?.tone === 'error' ? ' sb-cue--error' : status?.tone === 'hint' ? ' sb-cue--hint' : ''}`}
            role="status"
            aria-live={status?.tone === 'error' ? 'assertive' : 'polite'}
          >
            {status
              ? status.text
              : !tapped
                ? 'Tap a square to lay track — one line, entrance to exit, matching every count.'
                : allDecided
                  ? 'Every square is decided — commit when it feels right.'
                  : `${board.size * board.size - board.givens.length - decisionCount} square${board.size * board.size - board.givens.length - decisionCount === 1 ? '' : 's'} left to decide${elapsedLabel ? ` · ${elapsedLabel}` : ''}`}
          </p>
          <div className="sb-controls">
            <button type="button" className="sb-button" onClick={() => void onHint()}>
              Hint
            </button>
            {/* Only once there is something to clear, and two-step: a single
             *  stray tap must not be able to wipe a long solve. */}
            {marks.size > 0 ? (
              <button
                type="button"
                className={`sb-button${confirmReset ? ' sb-button--warn' : ''}`}
                onClick={onReset}
                aria-label={confirmReset ? 'Tap again to clear the board' : 'Clear the board'}
              >
                {confirmReset ? 'Tap again to clear' : 'Reset'}
              </button>
            ) : null}
            <button type="button" className="sb-button sb-button--primary" disabled={!allDecided || phase === 'verifying'} onClick={() => void onCommit()}>
              {phase === 'verifying' ? 'Checking…' : 'Commit'}
            </button>
          </div>
        </>
      ) : null}

      {phase === 'resolved' && result ? (
        <ResultCard
          result={result}
          clientTimeMs={startedAt.current !== null ? now - startedAt.current : 0}
          date={date}
          board={board}
          placements={[
            // The share diagram must include the pre-laid tracks too, or the
            // picture is missing pieces (🟡 review M5).
            ...board.givens.map((g) => ({ cell: g.cell, piece: g.piece })),
            ...[...marks.entries()]
              .filter(([, m]) => m.kind === 'piece' && m.piece)
              .map(([k, m]) => ({ cell: cellOf(k), piece: (m as { kind: 'piece'; piece: Piece }).piece })),
          ]}
          hintsUsed={stats.hints}
          streak={boardResp?.streak ?? null}
          practice={practice}
          onReplayBoard={playAgain}
        />
      ) : null}

      {boardResp?.mode !== 'practice' ? (
        <div className="sb-practice">
          <span className="sb-label">try another tier</span>
          <div className="sb-practicerow">
            {PRACTICE_SIZES.filter((s) => s !== board.size).map((s) => (
              <button key={s} type="button" className="sb-button" onClick={() => switchBoard(s)}>
                {sizeName(s)}
              </button>
            ))}
          </div>
        </div>
      ) : (
        <div className="sb-practice">
          <button type="button" className="sb-button" onClick={() => switchBoard(null)}>
            Back to today's board
          </button>
        </div>
      )}
    </div>
  );
}

/** The landing hero for the expanded view (S-01 expanded): value first,
 * navigation second, the board immediately below — play still needs no click. */
function HomeHero({
  board,
  streak,
  solvedAlready,
}: {
  board: PublicBoard;
  streak: number | null;
  solvedAlready: boolean;
}): JSX.Element {
  const [rulesOpen, setRulesOpen] = useState(false);
  return (
    <header className="sb-hero">
      <div className="sb-hero-top">
        <span className="sb-badge">
          {board.difficulty} · {board.size}×{board.size}
        </span>
        {solvedAlready ? <span className="sb-badge sb-badge--solved">solved today</span> : null}
        {streak !== null ? (
          <span className="sb-badge sb-badge--streak">streak {streak}</span>
        ) : null}
      </div>
      <p className="sb-valueline">
        One board a day — everyone on Reddit plays the same one. Lay a single line of track
        from the entrance to the exit, match every count, and watch the train run your route.
      </p>
      <div className="sb-cards">
        <button
          type="button"
          className="sb-cardbtn"
          onClick={(e) => requestExpandedMode(e.nativeEvent, 'leaderboard', { title: 'Leaderboard' })}
        >
          Leaderboard
        </button>
        <button
          type="button"
          className="sb-cardbtn"
          onClick={(e) => requestExpandedMode(e.nativeEvent, 'archive', { title: 'Archive' })}
        >
          Archive
        </button>
        <button
          type="button"
          className="sb-cardbtn"
          aria-expanded={rulesOpen}
          onClick={() => setRulesOpen((v) => !v)}
        >
          How to play
        </button>
      </div>
      {rulesOpen ? (
        <div className="sb-rules">
          <ol>
            <li>Tap a square to cycle it: empty → X (a deduction aid) → track. Only pieces that fit the neighbouring track are ever offered.</li>
            <li>Match every row and column count — satisfied counts fill in, over-filled ones get an outline. The board reads fully without colour.</li>
            <li>When every square is decided, commit. A wrong route costs nothing: the offending lines are named and nothing is cleared.</li>
          </ol>
          <p>
            Every board has exactly one solution, proven before it is published. The hint names the
            next deduction and why it is decidable — it never places a piece.
          </p>
        </div>
      ) : null}
    </header>
  );
}

function detectMode(): WebViewMode {
  try {
    return getWebViewMode();
  } catch {
    return 'inline';
  }
}

export function mountBoardApp(root: HTMLElement, initialDate?: string | undefined): void {
  createRoot(root).render(<BoardApp initialDate={initialDate} />);
}
