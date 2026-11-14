import type { Cell, DeductionStep, Mark, NotRecordedReason, Placement, PublicBoard, SubmittedMark } from './types.js';

/**
 * The wire contract between the client and the server. Types only — no
 * logic, no imports from the puzzle or server zones.
 */

export type BoardResponse = {
  board: PublicBoard;
  /** 'today' when playing the post's own board; 'archive' for a past board. */
  mode: 'today' | 'archive';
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
  /** Preview harnesses only; the shipped server ignores it and always uses
   * the platform-supplied identity (FR-18). */
  identity?: string;
};

export type VerifyResponse = {
  solved: boolean;
  /** Route offence when not solved (DR-02: nothing is cleared, no penalty). */
  reason?: 'branch' | 'loop' | 'disconnected' | 'bad-terminal' | 'counts';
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
};

export type HintResponse = { hint: DeductionStep | null };

export type ChainResponse = { steps: DeductionStep[] };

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
