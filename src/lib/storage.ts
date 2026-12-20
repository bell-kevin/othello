import type { Level } from '../engine/ai.ts';
import type { Player } from '../engine/rules.ts';

export type Mode = 'ai' | 'local';
export type Theme = 'system' | 'light' | 'dark';

export interface Settings {
  mode: Mode;
  /** The colour the person plays against the computer. */
  humanColor: Player;
  level: Level;
  showMoves: boolean;
  showCoords: boolean;
  sound: boolean;
  animations: boolean;
  theme: Theme;
}

export const DEFAULT_SETTINGS: Settings = {
  mode: 'ai',
  humanColor: 1,
  level: 3,
  showMoves: true,
  showCoords: true,
  sound: true,
  animations: true,
  theme: 'system',
};

export interface Saved {
  settings: Settings;
  /** Squares played, passes left out. */
  moves: number[];
  /** How many of those moves are on the board (the rest can be redone). */
  position: number;
}

const KEY = 'othello:v1';

export function load(): Saved | null {
  try {
    const raw = localStorage.getItem(KEY);
    if (!raw) return null;
    const data = JSON.parse(raw) as Partial<Saved>;
    const settings = { ...DEFAULT_SETTINGS, ...(data.settings ?? {}) };
    const moves = Array.isArray(data.moves) ? data.moves.filter((m) => Number.isInteger(m) && m >= 0 && m < 64) : [];
    const position = Math.min(Math.max(0, Number(data.position) || 0), moves.length);
    return { settings, moves, position };
  } catch {
    return null;
  }
}

export function save(data: Saved): void {
  try {
    localStorage.setItem(KEY, JSON.stringify(data));
  } catch {
    // Private browsing or a full disk: the game still works, it just won't resume.
  }
}
