import { chooseMove, type Level } from '../engine/ai.ts';
import type { Cell, Player } from '../engine/rules.ts';
import type { AiRequest, AiResponse } from '../engine/ai.worker.ts';

const FAILED = -2;
const CANCELLED = -3;

/**
 * Asks the AI for a move. Uses a Web Worker when the browser allows one and
 * falls back to the main thread otherwise. Starting a new request cancels the
 * old one (the busy worker is replaced), so undo and new game never wait for
 * or receive a stale move.
 */
export class AiClient {
  private worker: Worker | null = null;
  private workersFailed = false;
  private latestId = 0;
  private pending = new Map<number, (move: number) => void>();

  private getWorker(): Worker | null {
    if (this.worker || this.workersFailed) return this.worker;
    try {
      const worker = new Worker(new URL('../engine/ai.worker.ts', import.meta.url), { type: 'module' });
      worker.onmessage = (event: MessageEvent<AiResponse>) => {
        const resolve = this.pending.get(event.data.id);
        if (resolve) {
          this.pending.delete(event.data.id);
          resolve(event.data.move);
        }
      };
      worker.onerror = () => {
        this.workersFailed = true;
        this.dropWorker(FAILED);
      };
      this.worker = worker;
    } catch {
      this.workersFailed = true;
    }
    return this.worker;
  }

  private dropWorker(answer: number): void {
    this.worker?.terminate();
    this.worker = null;
    for (const [id, resolve] of this.pending) {
      this.pending.delete(id);
      resolve(answer);
    }
  }

  /** Resolves with the chosen square, or null if the request was cancelled. */
  async request(board: Cell[], player: Player, level: Level, timeMs?: number): Promise<number | null> {
    this.cancelAll();
    const id = ++this.latestId;
    const worker = this.getWorker();
    if (worker) {
      const move = await new Promise<number>((resolve) => {
        this.pending.set(id, resolve);
        const req: AiRequest = { id, board, player, level, timeMs };
        worker.postMessage(req);
      });
      if (move === CANCELLED || id !== this.latestId) return null;
      if (move !== FAILED) return move;
    }
    // Main-thread fallback: yield first so the page can paint "thinking".
    await new Promise((r) => setTimeout(r, 30));
    if (id !== this.latestId) return null;
    return chooseMove(board, player, { level, timeMs }).move;
  }

  /** Stops whatever the AI is working on; its answer will never arrive. */
  cancelAll(): void {
    this.latestId++;
    if (this.pending.size > 0) this.dropWorker(CANCELLED);
  }

  dispose(): void {
    this.cancelAll();
    this.worker?.terminate();
    this.worker = null;
  }
}
