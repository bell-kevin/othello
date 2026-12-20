import { test } from 'node:test';
import assert from 'node:assert/strict';

import {
  BLACK, EMPTY, WHITE,
  applyMove, countDiscs, finalScore, flipsFor, initialBoard, legalMoves, moveList,
  newGame, parseSquare, parseTranscript, perft, playMove, replay, settle, squareName,
  transcript,
  type Cell, type GameState,
} from '../src/engine/rules.ts';

/** Builds a board from 8 strings of 8 characters: B, W or '.'. */
function boardFrom(rows: string[]): Cell[] {
  assert.equal(rows.length, 8);
  const cells: Cell[] = [];
  for (const row of rows) {
    assert.equal(row.length, 8, `row "${row}" must be 8 wide`);
    for (const ch of row) cells.push(ch === 'B' ? BLACK : ch === 'W' ? WHITE : EMPTY);
  }
  return cells;
}

const names = (squares: number[]) => squares.map(squareName).sort();

test('square names run a1 (top left) to h8 (bottom right)', () => {
  assert.equal(squareName(0), 'a1');
  assert.equal(squareName(7), 'h1');
  assert.equal(squareName(56), 'a8');
  assert.equal(squareName(63), 'h8');
  for (let i = 0; i < 64; i++) assert.equal(parseSquare(squareName(i)), i);
  assert.equal(parseSquare('i9'), -1);
});

test('standard start: White on d4 and e5, Black on d5 and e4', () => {
  const b = initialBoard();
  assert.equal(b[parseSquare('d4')], WHITE);
  assert.equal(b[parseSquare('e5')], WHITE);
  assert.equal(b[parseSquare('d5')], BLACK);
  assert.equal(b[parseSquare('e4')], BLACK);
  assert.deepEqual(countDiscs(b), { black: 2, white: 2, empty: 60 });
  assert.equal(newGame().toMove, BLACK, 'Black moves first');
});

test("Black's four opening moves are d3, c4, f5 and e6", () => {
  assert.deepEqual(names(legalMoves(initialBoard(), BLACK)), ['c4', 'd3', 'e6', 'f5']);
  assert.deepEqual(names(legalMoves(initialBoard(), WHITE)), ['c5', 'd6', 'e3', 'f4']);
});

test('a move flips exactly the outflanked discs', () => {
  const { board, flipped } = applyMove(initialBoard(), parseSquare('f5'), BLACK);
  assert.deepEqual(names(flipped), ['e5']);
  assert.deepEqual(countDiscs(board), { black: 4, white: 1, empty: 59 });
});

test('flips happen in all eight directions at once', () => {
  const b = boardFrom([
    'B..B..B.',
    '.W.W.W..',
    '..WWW...',
    'BWW.WWB.',
    '..WWW...',
    '.W.W.W..',
    'B..B..B.',
    '........',
  ]);
  const sq = parseSquare('d4');
  const flipped = flipsFor(b, sq, BLACK);
  assert.equal(flipped.length, 16);
  const after = applyMove(b, sq, BLACK).board;
  assert.equal(countDiscs(after).white, 0);
});

test('a line needs a closing disc of your own colour', () => {
  // W W W runs to the edge with no black disc behind it: nothing to outflank.
  const b = boardFrom([
    '........',
    '........',
    '........',
    '.WWWWW..',
    '........',
    '........',
    '........',
    '........',
  ]);
  assert.deepEqual(flipsFor(b, parseSquare('a4'), BLACK), []);
  assert.deepEqual(flipsFor(b, parseSquare('g4'), BLACK), []);
});

test('a gap breaks the line', () => {
  const b = boardFrom([
    '........',
    '........',
    '........',
    '.WW.WB..',
    '........',
    '........',
    '........',
    '........',
  ]);
  assert.deepEqual(flipsFor(b, parseSquare('a4'), BLACK), []);
  assert.deepEqual(names(flipsFor(b, parseSquare('d4'), BLACK)), ['e4']);
});

test('only the line through the new disc flips: no chain reactions', () => {
  // Black plays a4 and flips b4. Afterwards b4 "outflanks" b5 together with
  // b6, but that line does not run through a4, so b5 stays white.
  const b = boardFrom([
    '........',
    '........',
    '........',
    '.WB.....',
    '.W......',
    '.B......',
    '........',
    '........',
  ]);
  const { board } = applyMove(b, parseSquare('a4'), BLACK);
  assert.equal(board[parseSquare('b4')], BLACK);
  assert.equal(board[parseSquare('b5')], WHITE);
});

test('you cannot outflank across your own disc', () => {
  // WOF rules: Black on a1 cannot flip c1 by jumping over its own b1.
  const b = boardFrom([
    '.BWB....',
    '........',
    '........',
    '........',
    '........',
    '........',
    '........',
    '........',
  ]);
  assert.deepEqual(flipsFor(b, parseSquare('a1'), BLACK), []);
});

test('occupied squares are never legal', () => {
  const b = initialBoard();
  assert.deepEqual(flipsFor(b, parseSquare('d4'), BLACK), []);
  assert.throws(() => applyMove(b, parseSquare('a1'), BLACK));
});

test('move generation matches published perft counts', () => {
  // Leaf counts from the start position, as published for Othello engines.
  const expected = [1, 4, 12, 56, 244, 1396, 8200, 55092];
  expected.forEach((n, depth) => assert.equal(perft(initialBoard(), BLACK, depth), n, `depth ${depth}`));
});

test('a player with no legal move passes and the turn comes back', () => {
  // White's only disc is b3 and nothing it could bracket; Black can take it from a3.
  const board = boardFrom([
    'BBBBBBBB',
    'BBBBBBBB',
    '.WBBBBBB',
    'BBBBBBBB',
    'BBBBBBBB',
    'BBBBBBBB',
    'BBBBBBBB',
    'BBBBBBBB',
  ]);
  const state: GameState = { board, toMove: WHITE, turns: [], over: false };
  const settled = settle(state);
  assert.equal(settled.over, false);
  assert.equal(settled.toMove, BLACK);
  assert.deepEqual(settled.turns, [{ kind: 'pass', player: WHITE }]);
  assert.deepEqual(names(legalMoves(settled.board, BLACK)), ['a3']);
  const done = playMove(settled, parseSquare('a3'));
  assert.equal(done.over, true);
  assert.equal(finalScore(done.board).black, 64);
});

test('the game ends when neither side can move, even with empty squares', () => {
  // Only black discs: nobody can ever outflank anything.
  const board = boardFrom([
    'BBBBBBBB',
    'BBBBBBBB',
    'BBBBBBBB',
    'BBBB....',
    '........',
    '........',
    '........',
    '........',
  ]);
  const state = settle({ board, toMove: WHITE, turns: [], over: false });
  assert.equal(state.over, true);
  const score = finalScore(board);
  assert.equal(score.winner, BLACK);
  // WOF: empty squares are counted for the winner.
  assert.equal(score.black, 64);
  assert.equal(score.white, 0);
  assert.equal(score.discs.black, 28);
});

test('the shortest possible game: nine moves wipe out White', () => {
  // Find one by search instead of trusting a remembered sequence.
  const found = findWipeout(newGame(), 9);
  assert.ok(found, 'a nine-move wipeout exists');
  const state = replay(found);
  assert.equal(state.over, true);
  const score = finalScore(state.board);
  assert.equal(score.discs.white + score.discs.black, 13);
  assert.equal(score.black + score.white, 64);
});

function findWipeout(state: GameState, depth: number): number[] | null {
  if (state.over) {
    const c = countDiscs(state.board);
    return c.black === 0 || c.white === 0 ? moveList(state) : null;
  }
  if (depth === 0) return null;
  for (const m of legalMoves(state.board, state.toMove)) {
    const found = findWipeout(playMove(state, m), depth - 1);
    if (found) return found;
  }
  return null;
}

test('a drawn game splits the empty squares', () => {
  const board = boardFrom([
    'BBBBBBBB',
    'BBBBBBBB',
    'BBBBBBBB',
    'BBB.....',
    '.....WWW',
    'WWWWWWWW',
    'WWWWWWWW',
    'WWWWWWWW',
  ]);
  const score = finalScore(board);
  assert.equal(score.winner, null);
  assert.equal(score.black, 32);
  assert.equal(score.white, 32);
});

test('transcripts round-trip', () => {
  const game = replay(parseTranscript('f5 d6 c3 d3 c4'));
  assert.equal(transcript(game), 'f5d6c3d3c4');
  assert.equal(game.toMove, WHITE);
  assert.throws(() => parseTranscript('f5d'));
  assert.throws(() => parseTranscript('z9'));
  assert.throws(() => replay(parseTranscript('a1')), /not a legal move/);
});

test('a full random game obeys the rules at every step', () => {
  let seed = 12345;
  const rand = () => ((seed = (seed * 1103515245 + 12345) % 2 ** 31) / 2 ** 31);
  for (let g = 0; g < 50; g++) {
    let state = newGame();
    while (!state.over) {
      const moves = legalMoves(state.board, state.toMove);
      assert.ok(moves.length > 0, 'settle() never leaves a side to move without a move');
      const before = countDiscs(state.board);
      const mover = state.toMove;
      state = playMove(state, moves[Math.floor(rand() * moves.length)]);
      const after = countDiscs(state.board);
      assert.equal(after.empty, before.empty - 1, 'each move fills one square');
      const last = state.turns.filter((t) => t.kind === 'move').at(-1)!;
      assert.equal(last.player, mover);
      const gained = mover === BLACK ? after.black - before.black : after.white - before.white;
      assert.equal(gained, 1 + (last.kind === 'move' ? last.flipped.length : 0));
    }
    assert.equal(legalMoves(state.board, BLACK).length, 0);
    assert.equal(legalMoves(state.board, WHITE).length, 0);
  }
});
