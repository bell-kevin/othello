/**
 * The rules of Othello, as published by the World Othello Federation (WOF).
 *
 * - 8×8 board. Columns are a–h from left to right, rows 1–8 from top to bottom.
 * - Start: White on d4 and e5, Black on d5 and e4. Black moves first.
 * - A move must outflank at least one opposing disc: the new disc and another
 *   disc of the mover's colour must bracket an unbroken straight line of
 *   opposing discs, horizontally, vertically or diagonally.
 * - Every disc outflanked by the move, in all eight directions, is flipped.
 *   Only lines that run through the new disc count: discs flipped by this
 *   move never set off further flips (no chain reactions).
 * - A player with no legal move must pass; a player with a legal move may not.
 * - The game ends when neither player can move (usually a full board).
 *   The player with more discs wins. Under WOF tournament rules, empty squares
 *   left at the end are counted for the winner.
 *
 * Everything here is pure: functions return new values and never touch the DOM,
 * so the same code runs in the browser, in the AI worker and in the tests.
 */

export const EMPTY = 0;
export const BLACK = 1;
export const WHITE = 2;

export type Player = typeof BLACK | typeof WHITE;
export type Cell = typeof EMPTY | Player;
/** 64 cells, index = row * 8 + col, row 0 is the top row (rank 1). */
export type Board = readonly Cell[];

export const SIZE = 8;
export const CELLS = SIZE * SIZE;

/** The eight compass directions as [row step, column step]. */
export const DIRECTIONS: ReadonlyArray<readonly [number, number]> = [
  [-1, -1], [-1, 0], [-1, 1],
  [0, -1], /* self */ [0, 1],
  [1, -1], [1, 0], [1, 1],
];

export function opponent(player: Player): Player {
  return player === BLACK ? WHITE : BLACK;
}

export function index(row: number, col: number): number {
  return row * SIZE + col;
}

export function rowOf(i: number): number {
  return Math.floor(i / SIZE);
}

export function colOf(i: number): number {
  return i % SIZE;
}

export function onBoard(row: number, col: number): boolean {
  return row >= 0 && row < SIZE && col >= 0 && col < SIZE;
}

/** "d3" style name of a square. */
export function squareName(i: number): string {
  return String.fromCharCode(97 + colOf(i)) + String(rowOf(i) + 1);
}

/** Index of a square name such as "d3" or "D3", or -1 if it is not a square. */
export function parseSquare(name: string): number {
  const m = /^([a-h])([1-8])$/i.exec(name.trim());
  if (!m) return -1;
  return index(Number(m[2]) - 1, m[1].toLowerCase().charCodeAt(0) - 97);
}

export function playerName(player: Player): string {
  return player === BLACK ? 'Black' : 'White';
}

/** The standard starting position. */
export function initialBoard(): Cell[] {
  const board: Cell[] = new Array<Cell>(CELLS).fill(EMPTY);
  board[parseSquare('d4')] = WHITE;
  board[parseSquare('e5')] = WHITE;
  board[parseSquare('d5')] = BLACK;
  board[parseSquare('e4')] = BLACK;
  return board;
}

/**
 * The discs that `player` would flip by playing on `square`, in direction
 * order. Empty when the move is illegal (occupied square or nothing outflanked).
 */
export function flipsFor(board: Board, square: number, player: Player): number[] {
  if (square < 0 || square >= CELLS || board[square] !== EMPTY) return [];
  const other = opponent(player);
  const row = rowOf(square);
  const col = colOf(square);
  const flips: number[] = [];
  for (const [dr, dc] of DIRECTIONS) {
    let r = row + dr;
    let c = col + dc;
    const line: number[] = [];
    while (onBoard(r, c) && board[index(r, c)] === other) {
      line.push(index(r, c));
      r += dr;
      c += dc;
    }
    // The line counts only if it is closed off by one of the mover's own discs.
    if (line.length > 0 && onBoard(r, c) && board[index(r, c)] === player) {
      flips.push(...line);
    }
  }
  return flips;
}

export function isLegal(board: Board, square: number, player: Player): boolean {
  return flipsFor(board, square, player).length > 0;
}

/** Every legal square for `player`, in board order (a1, b1, … h8). */
export function legalMoves(board: Board, player: Player): number[] {
  const moves: number[] = [];
  for (let i = 0; i < CELLS; i++) {
    if (board[i] === EMPTY && flipsFor(board, i, player).length > 0) moves.push(i);
  }
  return moves;
}

export function hasLegalMove(board: Board, player: Player): boolean {
  for (let i = 0; i < CELLS; i++) {
    if (board[i] === EMPTY && flipsFor(board, i, player).length > 0) return true;
  }
  return false;
}

/** Plays a legal move and returns the new board with the discs it flipped. */
export function applyMove(
  board: Board,
  square: number,
  player: Player,
): { board: Cell[]; flipped: number[] } {
  const flipped = flipsFor(board, square, player);
  if (flipped.length === 0) {
    throw new Error(`${squareName(square)} is not a legal move for ${playerName(player)}`);
  }
  const next = board.slice() as Cell[];
  next[square] = player;
  for (const f of flipped) next[f] = player;
  return { board: next, flipped };
}

export interface DiscCount {
  black: number;
  white: number;
  empty: number;
}

export function countDiscs(board: Board): DiscCount {
  let black = 0;
  let white = 0;
  for (const cell of board) {
    if (cell === BLACK) black++;
    else if (cell === WHITE) white++;
  }
  return { black, white, empty: CELLS - black - white };
}

export interface FinalScore {
  /** Score under WOF rules: empty squares go to the winner. */
  black: number;
  white: number;
  /** Discs actually on the board. */
  discs: DiscCount;
  winner: Player | null;
}

/** Final score of a finished game, empty squares counted for the winner. */
export function finalScore(board: Board): FinalScore {
  const discs = countDiscs(board);
  if (discs.black > discs.white) {
    return { black: discs.black + discs.empty, white: discs.white, discs, winner: BLACK };
  }
  if (discs.white > discs.black) {
    return { black: discs.black, white: discs.white + discs.empty, discs, winner: WHITE };
  }
  // A drawn game with empty squares splits them evenly (32–32).
  const half = discs.empty / 2;
  return { black: discs.black + half, white: discs.white + half, discs, winner: null };
}

/* ------------------------------------------------------------------------- */
/* Game record: a sequence of moves and passes with everything needed to undo */
/* ------------------------------------------------------------------------- */

export type Turn =
  | { kind: 'move'; player: Player; square: number; flipped: number[] }
  | { kind: 'pass'; player: Player };

export interface GameState {
  board: Cell[];
  /** Whose turn it is. Meaningless once the game is over. */
  toMove: Player;
  /** Everything played so far, passes included, oldest first. */
  turns: Turn[];
  over: boolean;
}

export function newGame(): GameState {
  return { board: initialBoard(), toMove: BLACK, turns: [], over: false };
}

/**
 * Plays `square` for the side to move, then settles forced passes:
 * if the opponent cannot move the pass is recorded and the turn comes back,
 * and if neither side can move the game is over.
 */
export function playMove(state: GameState, square: number): GameState {
  if (state.over) throw new Error('The game is over');
  const player = state.toMove;
  const { board, flipped } = applyMove(state.board, square, player);
  const turns: Turn[] = [...state.turns, { kind: 'move', player, square, flipped }];
  return settle({ board, toMove: opponent(player), turns, over: false });
}

/** Records forced passes and detects the end of the game. */
export function settle(state: GameState): GameState {
  if (state.over) return state;
  if (hasLegalMove(state.board, state.toMove)) return state;
  const other = opponent(state.toMove);
  if (!hasLegalMove(state.board, other)) {
    return { ...state, over: true };
  }
  return {
    ...state,
    turns: [...state.turns, { kind: 'pass', player: state.toMove }],
    toMove: other,
  };
}

/** Rebuilds a game from a list of turns (passes are recomputed, not trusted). */
export function replay(squares: readonly number[]): GameState {
  let state = newGame();
  for (const sq of squares) state = playMove(state, sq);
  return state;
}

/** The squares played so far, passes left out. Enough to rebuild the game. */
export function moveList(state: GameState): number[] {
  return state.turns.flatMap((t) => (t.kind === 'move' ? [t.square] : []));
}

/** Standard transcript such as "f5d6c3d3c4", the usual way games are shared. */
export function transcript(state: GameState): string {
  return moveList(state).map(squareName).join('');
}

/** Parses a transcript like "f5d6c3" (spaces and commas allowed). */
export function parseTranscript(text: string): number[] {
  const cleaned = text.replace(/[\s,.;-]+/g, '').toLowerCase();
  if (cleaned.length % 2 !== 0) throw new Error('A transcript is a list of squares such as f5d6c3');
  const squares: number[] = [];
  for (let i = 0; i < cleaned.length; i += 2) {
    const sq = parseSquare(cleaned.slice(i, i + 2));
    if (sq < 0) throw new Error(`"${cleaned.slice(i, i + 2)}" is not a square`);
    squares.push(sq);
  }
  return squares;
}

/**
 * Counts leaf positions `depth` plies ahead, a forced pass counting as a ply.
 * Used by the tests to check move generation against published figures.
 */
export function perft(board: Board, player: Player, depth: number, passed = false): number {
  if (depth === 0) return 1;
  const moves = legalMoves(board, player);
  if (moves.length === 0) {
    if (passed) return 1; // game over: the line ends here
    return perft(board, opponent(player), depth - 1, true);
  }
  let total = 0;
  for (const m of moves) {
    total += perft(applyMove(board, m, player).board, opponent(player), depth - 1, false);
  }
  return total;
}
