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

// Keep valid preferences even when another field was written by an older
// version. An unknown player or search level can leave both seats waiting.
function readSettings(input: Partial<Settings> | undefined): Settings {
  const result = { ...DEFAULT_SETTINGS };
  if (!input) return result;
  if (input.mode === 'ai' || input.mode === 'local') result.mode = input.mode;
  if (input.theme === 'dark' || input.theme === 'light' || input.theme === 'system') result.theme = input.theme;
  if (input.humanColor === 1 || input.humanColor === 2) result.humanColor = input.humanColor;
  if (typeof input.level === 'number' && Number.isInteger(input.level) && input.level >= 1 && input.level <= 5) {
    result.level = input.level;
  }
  for (const key of ['showMoves', 'showCoords', 'sound', 'animations'] as const) {
    if (typeof input[key] === 'boolean') result[key] = input[key];
  }
  return result;
}

export function load(): Saved | null {
  try {
    const raw = localStorage.getItem(KEY);
    if (!raw) return null;
    const data = JSON.parse(raw) as Partial<Saved>;
    if (!data || typeof data !== 'object' || Array.isArray(data)) return null;
    const settings = readSettings(data.settings);
    // The UI rebuilds the board from a prefix of the transcript. Never
    // shift later plays into an earlier turn by filtering out a broken move.
    const moves: number[] = [];
    for (const square of Array.isArray(data.moves) ? data.moves : []) {
      if (!Number.isInteger(square) || square < 0 || square >= 64 || moves.length === 60) break;
      moves.push(square);
    }
    const cursor = typeof data.position === 'number' ? Math.trunc(data.position) : 0;
    const position = Math.min(Math.max(0, cursor), moves.length);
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
