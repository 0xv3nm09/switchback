import type { Cell, DeductionStep, Difficulty, Mark, NotRecordedReason, Placement, PublicBoard, SubmittedMark } from './types.js';

/**
 * The wire contract between the client and the server. Types only — no
 * logic, no imports from the puzzle or server zones.
 */

export type BoardResponse = {
  board: PublicBoard;
  /** 'today' when playing the post's own board; 'archive' for a past board;
   * 'practice' for a same-date different-tier board. */
  mode: 'today' | 'archive' | 'practice';
  /** Current streak for the logged-in user, null when anonymous. */
  streak: number | null;
  /** True when this user already has a verified solve of this board. */
  solvedAlready: boolean;
  /** The server's UTC date — the client renders "today" from this, never
   * from its own clock. */
  today: string;
  /** Preview harnesses only (query-param gated; the shipped server never
   * sets it): pre-applied marks for seeded UI states. */
  previewMarks?: SubmittedMark[];
};

export type StartResponse = { recorded: boolean };

export type VerifyRequest = {
  placements: Placement[];
  /** The player's full mark state, for the offence display server-side. */
  marks?: SubmittedMark[];
  /** Client-measured elapsed ms — display only, never recorded (T-18). */
  elapsedMs?: number;
  /** Explicit puzzle date for archive play; defaults to the post's date. */
  date?: string;
  /** Practice-board size (6|7|8): same date, other tier, outside the day's
   * leaderboard and streak entirely. */
  practice?: number;
  /** Preview harnesses only; the shipped server ignores it and always uses
   * the platform-supplied identity (FR-18). */
  identity?: string;
};

export type VerifyResponse = {
  solved: boolean;
  /** Route offence when not solved (DR-02: nothing is cleared, no penalty).
   * 'no-board' = the board itself could not be loaded — never blame the player. */
  reason?: 'branch' | 'loop' | 'disconnected' | 'bad-terminal' | 'counts' | 'no-board';
  offendingLines?: Array<{ axis: 'row' | 'col'; index: number }>;
  /** Server-computed when the start stamp exists; client-displayed otherwise. */
  timeMs?: number;
  /** True when the solve was recorded on the day's leaderboard. */
  recorded: boolean;
  notRecordedBecause?: NotRecordedReason;
  /** 1-based rank among the day's verified solves. */
  rank?: number;
  total?: number;
  streak?: number;
  streakRecorded?: boolean;
};

export type HintRequest = {
  marks: SubmittedMark[];
  /** Explicit date for archive play. */
  date?: string;
  /** Practice-board size (6|7|8). */
  practice?: number;
};

export type HintResponse = { hint: DeductionStep | null };

export type ChainResponse = { steps: DeductionStep[] };

/** Yesterday's expired puzzle, published as history for the result card
 * (A3). The solution leaves the server only after the day has passed. */
export type YesterdayResponse = {
  date: string;
  difficulty: Difficulty;
  size: number;
  /** Yesterday's finished route as DRAWN path strings, not placements. The
   *  result card needs a picture; sending `Array<{cell,piece}>` would hand the
   *  client a payload it could post straight back to /api/verify and claim a
   *  streak bit for a board it never solved. */
  routePaths: string[];
  /** Public board data (never secret) — the mini route draws its terminals. */
  entry: Cell;
  exit: Cell;
  medianMs?: number;
  solvers?: number;
};

export type LeaderboardEntry = {
  rank: number;
  username: string;
  timeMs: number;
  isYou: boolean;
};

export type LeaderboardResponse = {
  date: string;
  entries: LeaderboardEntry[];
  you: { rank: number; timeMs: number } | null;
  /** The logged-in user's name, so the client can highlight without a lookup. */
  username: string | null;
};

export type ArchiveEntry = {
  date: string;
  solved: boolean;
};

export type ArchiveResponse = {
  today: string;
  entries: ArchiveEntry[];
};

export type EngagementResponse = { ok: boolean; error?: string };

/** A cell reference in wire form. */
export type WireCell = Cell;
export type WireMark = Mark;
