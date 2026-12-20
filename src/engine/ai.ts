/**
 * The computer opponent: an alpha-beta search over a mutable board, with an
 * evaluation built from the classic ideas of Othello strategy (corners,
 * mobility, frontier discs, edge stability) and an exact endgame solver.
 *
 * It runs in a Web Worker in the browser so the board stays responsive, and
 * directly in the tests.
 */

import {
  BLACK, CELLS, DIRECTIONS, EMPTY, SIZE, WHITE,
  colOf, index, onBoard, rowOf,
  type Board, type Player,
} from './rules.ts';

export type Level = 1 | 2 | 3 | 4 | 5;

export interface LevelInfo {
  level: Level;
  name: string;
  description: string;
}

export const LEVELS: readonly LevelInfo[] = [
  { level: 1, name: 'Beginner', description: 'Plays loosely and makes plenty of mistakes.' },
  { level: 2, name: 'Easy', description: 'Checks your likely reply, but still slips up.' },
  { level: 3, name: 'Medium', description: 'Reads a few moves ahead and values corners.' },
  { level: 4, name: 'Hard', description: 'Reads deep, knows strategy and plays the last 12 squares perfectly.' },
  { level: 5, name: 'Expert', description: 'Thinks longest and plays the last 14 squares perfectly.' },
];

interface LevelSettings {
  maxDepth: number;
  /** Milliseconds the search may take before it settles on the best move so far. */
  timeMs: number;
  /** Solve exactly once this many squares (or fewer) are empty. */
  exactEmpties: number;
  /** Random jitter added to each root move's score, in evaluation units. */
  noise: number;
}

const SETTINGS: Record<Level, LevelSettings> = {
  1: { maxDepth: 1, timeMs: 200, exactEmpties: 0, noise: 90 },
  2: { maxDepth: 2, timeMs: 300, exactEmpties: 4, noise: 30 },
  3: { maxDepth: 4, timeMs: 500, exactEmpties: 10, noise: 6 },
  4: { maxDepth: 8, timeMs: 1000, exactEmpties: 12, noise: 0 },
  5: { maxDepth: 14, timeMs: 2200, exactEmpties: 14, noise: 0 },
};

/* --------------------------- precomputed tables --------------------------- */

/** RAYS[sq] lists, for each direction that has room, the squares along it. */
const RAYS: number[][][] = [];
for (let sq = 0; sq < CELLS; sq++) {
  const rays: number[][] = [];
  for (const [dr, dc] of DIRECTIONS) {
    const ray: number[] = [];
    let r = rowOf(sq) + dr;
    let c = colOf(sq) + dc;
    while (onBoard(r, c)) {
      ray.push(index(r, c));
      r += dr;
      c += dc;
    }
    if (ray.length >= 2) rays.push(ray);
  }
  RAYS.push(rays);
}

/** NEIGHBOURS[sq]: the up to eight squares touching sq. */
const NEIGHBOURS: number[][] = [];
for (let sq = 0; sq < CELLS; sq++) {
  const list: number[] = [];
  for (const [dr, dc] of DIRECTIONS) {
    const r = rowOf(sq) + dr;
    const c = colOf(sq) + dc;
    if (onBoard(r, c)) list.push(index(r, c));
  }
  NEIGHBOURS.push(list);
}

/** Classic square values: corners are gold, squares next to them are risky. */
const WEIGHTS = [
  100, -25, 10, 5, 5, 10, -25, 100,
  -25, -45, -2, -2, -2, -2, -45, -25,
  10, -2, 1, 1, 1, 1, -2, 10,
  5, -2, 1, 0, 0, 1, -2, 5,
  5, -2, 1, 0, 0, 1, -2, 5,
  10, -2, 1, 1, 1, 1, -2, 10,
  -25, -45, -2, -2, -2, -2, -45, -25,
  100, -25, 10, 5, 5, 10, -25, 100,
];

const CORNERS = [0, 7, 56, 63];
/** For each corner: the X-square (diagonal) and the two C-squares beside it. */
const CORNER_NEIGHBOURS: Record<number, number[]> = {
  0: [9, 1, 8],
  7: [14, 6, 15],
  56: [49, 57, 48],
  63: [54, 62, 55],
};

/** Search order: corners first, X-squares last. */
const MOVE_ORDER: number[] = Array.from({ length: CELLS }, (_, i) => i).sort(
  (a, b) => WEIGHTS[b] - WEIGHTS[a],
);

/* ------------------------------ mutable board ----------------------------- */

class Timeout extends Error {}

/** A board that is changed in place and restored, which is far faster to search. */
class SearchBoard {
  cells: Int8Array;
  empties: number;
  private flipStack: Int8Array = new Int8Array(64 * 64);
  private stackTop = 0;
  nodes = 0;
  deadline = Infinity;

  constructor(board: Board) {
    this.cells = Int8Array.from(board);
    this.empties = 0;
    this.reset(board);
  }

  /** Puts the board back to `board`, e.g. after a search was cut off mid-move. */
  reset(board: Board): void {
    this.cells = Int8Array.from(board);
    this.empties = 0;
    for (const c of board) if (c === EMPTY) this.empties++;
    this.stackTop = 0;
  }

  canPlay(sq: number, player: number): boolean {
    const cells = this.cells;
    if (cells[sq] !== EMPTY) return false;
    const other = 3 - player;
    for (const ray of RAYS[sq]) {
      if (cells[ray[0]] !== other) continue;
      for (let k = 1; k < ray.length; k++) {
        const v = cells[ray[k]];
        if (v === player) return true;
        if (v !== other) break;
      }
    }
    return false;
  }

  moves(player: number): number[] {
    const list: number[] = [];
    for (const sq of MOVE_ORDER) if (this.canPlay(sq, player)) list.push(sq);
    return list;
  }

  mobility(player: number): number {
    let n = 0;
    for (let sq = 0; sq < CELLS; sq++) if (this.canPlay(sq, player)) n++;
    return n;
  }

  /** Plays a move and returns how many discs it flipped (0 = illegal, nothing changed). */
  play(sq: number, player: number): number {
    const cells = this.cells;
    const other = 3 - player;
    const start = this.stackTop;
    for (const ray of RAYS[sq]) {
      if (cells[ray[0]] !== other) continue;
      let k = 1;
      while (k < ray.length && cells[ray[k]] === other) k++;
      if (k < ray.length && cells[ray[k]] === player) {
        for (let j = 0; j < k; j++) {
          cells[ray[j]] = player;
          this.flipStack[this.stackTop++] = ray[j];
        }
      }
    }
    const flipped = this.stackTop - start;
    if (flipped === 0) return 0;
    cells[sq] = player;
    this.flipStack[this.stackTop++] = flipped;
    this.flipStack[this.stackTop++] = sq;
    this.empties--;
    this.nodes++;
    if ((this.nodes & 2047) === 0 && performance.now() > this.deadline) throw new Timeout();
    return flipped;
  }

  undo(player: number): void {
    const cells = this.cells;
    const sq = this.flipStack[--this.stackTop];
    const flipped = this.flipStack[--this.stackTop];
    cells[sq] = EMPTY;
    const other = 3 - player;
    for (let i = 0; i < flipped; i++) cells[this.flipStack[--this.stackTop]] = other;
    this.empties++;
  }

  discDiff(player: number): number {
    let diff = 0;
    const cells = this.cells;
    for (let i = 0; i < CELLS; i++) {
      if (cells[i] === player) diff++;
      else if (cells[i] !== EMPTY) diff--;
    }
    return diff;
  }
}

/* ------------------------------- evaluation ------------------------------- */

/** Discs on an edge that can never be flipped, counted out from each corner. */
function stableEdgeDiscs(cells: Int8Array, player: number): number {
  let stable = 0;
  const lines: Array<[number, number]> = [
    [0, 1], [0, SIZE], [7, -1], [7, SIZE], [56, 1], [56, -SIZE], [63, -1], [63, -SIZE],
  ];
  for (const [corner, step] of lines) {
    if (cells[corner] !== player) continue;
    let sq = corner;
    for (let k = 0; k < SIZE - 1 && cells[sq] === player; k++) {
      stable++;
      sq += step;
    }
  }
  return stable;
}

/** Score of the position for `player`; positive is good for `player`. */
function evaluate(b: SearchBoard, player: number): number {
  const cells = b.cells;
  const other = 3 - player;
  const empties = b.empties;

  let positional = 0;
  let frontierMine = 0;
  let frontierTheirs = 0;
  let mine = 0;
  let theirs = 0;
  for (let sq = 0; sq < CELLS; sq++) {
    const v = cells[sq];
    if (v === EMPTY) continue;
    let frontier = false;
    for (const n of NEIGHBOURS[sq]) {
      if (cells[n] === EMPTY) { frontier = true; break; }
    }
    if (v === player) {
      mine++;
      positional += WEIGHTS[sq];
      if (frontier) frontierMine++;
    } else {
      theirs++;
      positional -= WEIGHTS[sq];
      if (frontier) frontierTheirs++;
    }
  }

  // Squares next to a corner stop being dangerous once the corner is taken.
  for (const corner of CORNERS) {
    if (cells[corner] === EMPTY) continue;
    for (const sq of CORNER_NEIGHBOURS[corner]) {
      const v = cells[sq];
      if (v === EMPTY) continue;
      const refund = -WEIGHTS[sq];
      positional += v === player ? refund : -refund;
    }
  }

  const myMoves = b.mobility(player);
  const theirMoves = b.mobility(other);
  const mobility = (100 * (myMoves - theirMoves)) / (myMoves + theirMoves + 2);
  const frontier = (100 * (frontierTheirs - frontierMine)) / (frontierMine + frontierTheirs + 1);
  const stability = 25 * (stableEdgeDiscs(cells, player) - stableEdgeDiscs(cells, other));
  const discs = (100 * (mine - theirs)) / (mine + theirs);

  // Early on, discs barely matter and mobility matters most; late, the reverse.
  const late = 1 - empties / 60;
  return (
    positional * 1.0 +
    mobility * (1.6 - 0.6 * late) +
    frontier * 0.8 +
    stability * 1.0 +
    discs * (late > 0.8 ? 1.5 : 0.05)
  );
}

/* --------------------------------- search --------------------------------- */

const WIN = 100000;

function orderedMoves(b: SearchBoard, player: number, depth: number): number[] {
  const moves = b.moves(player);
  if (depth < 3 || moves.length < 3) return moves;
  // "Fastest first": try the moves that leave the opponent the fewest replies.
  const other = 3 - player;
  const scored = moves.map((m) => {
    b.play(m, player);
    const score = b.mobility(other) * 16 - WEIGHTS[m];
    b.undo(player);
    return { m, score };
  });
  scored.sort((x, y) => x.score - y.score);
  return scored.map((s) => s.m);
}

function negamax(
  b: SearchBoard, player: number, depth: number, alpha: number, beta: number, passed: boolean,
): number {
  if (depth <= 0) return evaluate(b, player);
  const moves = orderedMoves(b, player, depth);
  if (moves.length === 0) {
    if (passed) return finalValue(b, player);
    return -negamax(b, 3 - player, depth - 1, -beta, -alpha, true);
  }
  let best = -Infinity;
  for (const m of moves) {
    b.play(m, player);
    const score = -negamax(b, 3 - player, depth - 1, -beta, -alpha, false);
    b.undo(player);
    if (score > best) best = score;
    if (score > alpha) alpha = score;
    if (alpha >= beta) break;
  }
  return best;
}

/** Exact value of a finished game for `player`, empties counted for the winner. */
function finalValue(b: SearchBoard, player: number): number {
  let diff = b.discDiff(player);
  if (diff > 0) diff += b.empties;
  else if (diff < 0) diff -= b.empties;
  return diff === 0 ? 0 : Math.sign(diff) * WIN + diff;
}

/** Plays the position out perfectly: returns the final disc margin for `player`. */
function solve(b: SearchBoard, player: number, alpha: number, beta: number, passed: boolean): number {
  const moves = b.empties > 6 ? orderedMoves(b, player, 3) : b.moves(player);
  if (moves.length === 0) {
    if (passed) {
      let diff = b.discDiff(player);
      if (diff > 0) diff += b.empties;
      else if (diff < 0) diff -= b.empties;
      return diff;
    }
    return -solve(b, 3 - player, -beta, -alpha, true);
  }
  let best = -Infinity;
  for (const m of moves) {
    b.play(m, player);
    const score = -solve(b, 3 - player, -beta, -alpha, false);
    b.undo(player);
    if (score > best) best = score;
    if (score > alpha) alpha = score;
    if (alpha >= beta) break;
  }
  return best;
}

export interface SearchResult {
  /** The chosen square, or -1 when there is no legal move. */
  move: number;
  /** Score of each root move from the mover's point of view (higher is better). */
  scores: Map<number, number>;
  /** Depth the search completed, or "exact" when the ending was solved. */
  depth: number | 'exact';
  /** Final margin when the ending was solved exactly. */
  exactMargin?: number;
  nodes: number;
}

export interface SearchOptions {
  level: Level;
  /** Replaces Math.random, so tests can be repeatable. */
  random?: () => number;
  /** Overrides the level's time budget (ms). */
  timeMs?: number;
}

/** Picks a move for `player`. Never returns an illegal move. */
export function chooseMove(board: Board, player: Player, options: SearchOptions): SearchResult {
  const settings = SETTINGS[options.level];
  const random = options.random ?? Math.random;
  const b = new SearchBoard(board);
  const moves = b.moves(player);
  if (moves.length === 0) return { move: -1, scores: new Map(), depth: 0, nodes: 0 };
  if (moves.length === 1) {
    return { move: moves[0], scores: new Map([[moves[0], 0]]), depth: 0, nodes: 0 };
  }

  const start = performance.now();
  b.deadline = start + (options.timeMs ?? settings.timeMs);
  let scores = new Map<number, number>();
  let completedDepth: number | 'exact' = 0;
  let exactMargin: number | undefined;
  let rootOrder = orderedMoves(b, player, 3);

  // Exact endgame first when few enough squares remain.
  if (b.empties <= settings.exactEmpties) {
    try {
      const exact = new Map<number, number>();
      let alpha = -Infinity;
      for (const m of rootOrder) {
        b.play(m, player);
        // Each later root move only has to prove whether it beats the best so
        // far; one that cannot comes back as a bound below it, ties included.
        const v = -solve(b, 3 - player, -Infinity, alpha === -Infinity ? Infinity : -alpha + 1, false);
        b.undo(player);
        exact.set(m, v);
        if (v > alpha) alpha = v;
      }
      scores = new Map([...exact].map(([m, v]) => [m, v * 1000]));
      completedDepth = 'exact';
      exactMargin = alpha;
    } catch (e) {
      if (!(e instanceof Timeout)) throw e;
      // Fall back to the ordinary search with a little more time.
      b.reset(board);
      b.deadline = performance.now() + (options.timeMs ?? settings.timeMs) / 2;
    }
  }

  if (completedDepth !== 'exact') {
    for (let depth = 1; depth <= settings.maxDepth; depth++) {
      try {
        const current = new Map<number, number>();
        let alpha = -Infinity;
        // Levels with noise need every root score exact; the others only
        // need to know which move is best, so they search a narrower window.
        const exactScores = settings.noise > 0;
        for (const m of rootOrder) {
          b.play(m, player);
          const beta = exactScores || alpha === -Infinity ? Infinity : -alpha + 0.001;
          const v = -negamax(b, 3 - player, depth - 1, -Infinity, beta, false);
          b.undo(player);
          current.set(m, v);
          if (v > alpha) alpha = v;
        }
        scores = current;
        completedDepth = depth;
        rootOrder = [...rootOrder].sort((x, y) => (current.get(y) ?? 0) - (current.get(x) ?? 0));
      } catch (e) {
        if (!(e instanceof Timeout)) throw e;
        // An interrupted search leaves the board half-played; rebuild it.
        b.reset(board);
        break;
      }
      if (performance.now() > b.deadline) break;
    }
  }

  if (scores.size === 0) {
    // Not even depth 1 finished (only on a very slow device): use square values.
    for (const m of moves) scores.set(m, WEIGHTS[m]);
  }

  // Pick the best move, with the level's noise and a fair tie-break.
  let bestMove = moves[0];
  let bestScore = -Infinity;
  for (const [m, s] of scores) {
    const noisy = s + (random() * 2 - 1) * settings.noise + random() * 0.01;
    if (noisy > bestScore) {
      bestScore = noisy;
      bestMove = m;
    }
  }
  return { move: bestMove, scores, depth: completedDepth, exactMargin, nodes: b.nodes };
}

/** Exposed for tests: the exact final margin for `player` with perfect play. */
export function solveExactly(board: Board, player: Player): number {
  const b = new SearchBoard(board);
  return solve(b, player, -Infinity, Infinity, false);
}

export const __testing = { evaluate: (board: Board, player: Player) => evaluate(new SearchBoard(board), player), BLACK, WHITE };
