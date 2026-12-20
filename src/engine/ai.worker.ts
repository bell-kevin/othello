/// <reference lib="webworker" />
// Runs the AI off the main thread, so the board keeps animating while it thinks.
import { chooseMove, type Level } from './ai.ts';
import type { Cell, Player } from './rules.ts';

export interface AiRequest {
  id: number;
  board: Cell[];
  player: Player;
  level: Level;
  timeMs?: number;
}

export interface AiResponse {
  id: number;
  move: number;
}

self.onmessage = (event: MessageEvent<AiRequest>) => {
  const { id, board, player, level, timeMs } = event.data;
  const { move } = chooseMove(board, player, { level, timeMs });
  const response: AiResponse = { id, move };
  self.postMessage(response);
};
