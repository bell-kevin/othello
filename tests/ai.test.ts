import { test } from 'node:test';
import assert from 'node:assert/strict';

import { __testing, chooseMove, solveExactly, LEVELS, type Level } from '../src/engine/ai.ts';
import {
  BLACK, EMPTY, WHITE,
  applyMove, finalScore, initialBoard, legalMoves, newGame, opponent, playMove,
  type Cell, type Player,
} from '../src/engine/rules.ts';

function boardFrom(rows: string[]): Cell[] {
  const cells: Cell[] = [];
  for (const row of rows) for (const ch of row) cells.push(ch === 'B' ? BLACK : ch === 'W' ? WHITE : EMPTY);
  return cells;
}

function seeded(seed: number) {
  return () => ((seed = (seed * 1103515245 + 12345) % 2 ** 31) / 2 ** 31);
}

/** Plain minimax over the real rules, the slow obvious way, to check the solver. */
function bruteForce(board: Cell[], player: Player, passed = false): number {
  const moves = legalMoves(board, player);
  if (moves.length === 0) {
    if (passed) {
      const s = finalScore(board);
      return player === BLACK ? s.black - s.white : s.white - s.black;
    }
    return -bruteForce(board, opponent(player), true);
  }
  let best = -Infinity;
  for (const m of moves) best = Math.max(best, -bruteForce(applyMove(board, m, player).board, opponent(player)));
  return best;
}

test('every level returns a legal move from the start', () => {
  for (const { level } of LEVELS) {
    const result = chooseMove(initialBoard(), BLACK, { level, random: seeded(level), timeMs: 150 });
    assert.ok(legalMoves(initialBoard(), BLACK).includes(result.move), `level ${level}`);
  }
});

test('no legal move gives -1', () => {
  const board = boardFrom(Array(8).fill('BBBBBBBB'));
  assert.equal(chooseMove(board, WHITE, { level: 3 }).move, -1);
});

test('the evaluation values corners and dislikes the squares beside empty corners', () => {
  const base = [
    '........',
    '........',
    '..WWW...',
    '..BWB...',
    '..BBW...',
    '........',
    '........',
    '........',
  ];
  const withCorner = boardFrom(['B.......', ...base.slice(1)]);
  const withXSquare = boardFrom([base[0], '.B......', ...base.slice(2)]);
  const plain = boardFrom(base);
  const evaluate = __testing.evaluate;
  assert.ok(evaluate(withCorner, BLACK) > evaluate(plain, BLACK) + 50);
  assert.ok(evaluate(withXSquare, BLACK) < evaluate(plain, BLACK));
  // The score is symmetric: what is good for Black is bad for White.
  assert.equal(evaluate(withCorner, WHITE), -evaluate(withCorner, BLACK));
});

test('the endgame solver agrees with brute force', () => {
  const rand = seeded(99);
  let checked = 0;
  for (let g = 0; g < 40 && checked < 12; g++) {
    let state = newGame();
    // Random play down to 9 empty squares.
    while (!state.over && state.board.filter((c) => c === EMPTY).length > 9) {
      const moves = legalMoves(state.board, state.toMove);
      state = playMove(state, moves[Math.floor(rand() * moves.length)]);
    }
    if (state.over) continue;
    assert.equal(solveExactly(state.board, state.toMove), bruteForce(state.board, state.toMove));
    checked++;
  }
  assert.ok(checked >= 10);
});

test('Hard plays a perfect ending', () => {
  const rand = seeded(2026);
  for (let g = 0; g < 6; g++) {
    let state = newGame();
    while (!state.over && state.board.filter((c) => c === EMPTY).length > 10) {
      const moves = legalMoves(state.board, state.toMove);
      state = playMove(state, moves[Math.floor(rand() * moves.length)]);
    }
    if (state.over) continue;
    const best = solveExactly(state.board, state.toMove);
    const { move, depth } = chooseMove(state.board, state.toMove, { level: 4, timeMs: 5000 });
    assert.equal(depth, 'exact');
    const after = applyMove(state.board, move, state.toMove).board;
    // The chosen move keeps the best achievable result.
    assert.equal(valueAfter(after, state.toMove), best);
  }
});

/** Exact value for `mover` after its move, allowing for the opponent passing. */
function valueAfter(after: Cell[], mover: Player): number {
  return -solveExactly(after, opponent(mover));
}

test('Hard beats Beginner as Black and as White', () => {
  for (const expertColour of [BLACK, WHITE] as Player[]) {
    const rand = seeded(expertColour);
    let state = newGame();
    while (!state.over) {
      const level: Level = state.toMove === expertColour ? 4 : 1;
      const { move } = chooseMove(state.board, state.toMove, { level, random: rand, timeMs: 60 });
      state = playMove(state, move);
    }
    assert.equal(finalScore(state.board).winner, expertColour);
  }
});

test('the AI stays inside its time budget', () => {
  // A busy middle-game position.
  const rand = seeded(5);
  let state = newGame();
  for (let i = 0; i < 20 && !state.over; i++) {
    const moves = legalMoves(state.board, state.toMove);
    state = playMove(state, moves[Math.floor(rand() * moves.length)]);
  }
  const start = performance.now();
  chooseMove(state.board, state.toMove, { level: 5, timeMs: 400 });
  assert.ok(performance.now() - start < 1500);
});
