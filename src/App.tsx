import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Board } from './components/Board.tsx';
import { GameOverDialog, NewGameDialog, RulesDialog, SettingsDialog } from './components/Panels.tsx';
import {
  CopyIcon, GearIcon, HelpIcon, HintIcon, ListIcon, MoonIcon, PlusIcon, RedoIcon, SunIcon, UndoIcon,
} from './components/Icons.tsx';
import { LEVELS, type Level } from './engine/ai.ts';
import {
  BLACK, WHITE,
  countDiscs, finalScore, legalMoves, newGame, opponent, playMove, playerName, squareName, transcript,
  type GameState, type Player, type Turn,
} from './engine/rules.ts';
import { AiClient } from './lib/aiClient.ts';
import { playGameOver, playPass, playPlace } from './lib/sound.ts';
import { DEFAULT_SETTINGS, load, save, type Mode, type Settings } from './lib/storage.ts';

interface GameRecord {
  /** Every move played, including ones that were undone and can be redone. */
  moves: number[];
  /** How many of `moves` are on the board now. */
  position: number;
}

/** states[i] is the game after the first i moves. Stops at the first bad move. */
function buildStates(moves: readonly number[]): GameState[] {
  const states = [newGame()];
  for (const m of moves) {
    const prev = states[states.length - 1];
    try {
      states.push(playMove(prev, m));
    } catch {
      break;
    }
  }
  return states;
}

function initialRecord(): { settings: Settings; record: GameRecord; firstVisit: boolean } {
  const saved = load();
  if (!saved) return { settings: DEFAULT_SETTINGS, record: { moves: [], position: 0 }, firstVisit: true };
  const states = buildStates(saved.moves);
  const valid = saved.moves.slice(0, states.length - 1);
  return {
    settings: saved.settings,
    record: { moves: valid, position: Math.min(saved.position, valid.length) },
    firstVisit: false,
  };
}

const prefersReducedMotion = () =>
  typeof window !== 'undefined' && window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;

function levelName(level: Level): string {
  return LEVELS.find((l) => l.level === level)?.name ?? '';
}

type DialogName = 'rules' | 'new' | 'settings' | 'over' | null;

export default function App() {
  const initial = useMemo(initialRecord, []);
  const [settings, setSettings] = useState<Settings>(initial.settings);
  const [record, setRecord] = useState<GameRecord>(initial.record);
  // First visit: open the rules so a new player knows what to do.
  const [dialog, setDialog] = useState<DialogName>(initial.firstVisit ? 'rules' : null);
  const [thinking, setThinking] = useState(false);
  const [hint, setHint] = useState<number | null>(null);
  const [hintBusy, setHintBusy] = useState(false);
  const [toast, setToast] = useState<{ text: string; id: number } | null>(null);
  const [announcement, setAnnouncement] = useState('');
  const [movesOpen, setMovesOpen] = useState(false);
  const moveList = useRef<HTMLOListElement>(null);

  // Keep the latest turn in view without moving the game board on the page.
  useEffect(() => {
    const list = moveList.current;
    if (list) list.scrollTop = list.scrollHeight;
  }, [record.position, movesOpen, dialog]);

  const ai = useRef<AiClient | null>(null);
  const hintAi = useRef<AiClient | null>(null);
  if (!ai.current) ai.current = new AiClient();
  if (!hintAi.current) hintAi.current = new AiClient();
  useEffect(() => () => { ai.current?.dispose(); hintAi.current?.dispose(); }, []);

  const states = useMemo(() => buildStates(record.moves), [record.moves]);
  const state = states[record.position];
  const { board, toMove, over } = state;
  const legal = useMemo(() => (over ? [] : legalMoves(board, toMove)), [board, toMove, over]);
  const counts = countDiscs(board);
  const score = over ? finalScore(board) : null;

  const vsAi = settings.mode === 'ai';
  const human = settings.humanColor;
  const computer = opponent(human);
  const isHumanTurn = !over && (!vsAi || toMove === human);
  const animations = settings.animations && !prefersReducedMotion();

  /* ----------------------------- side effects ----------------------------- */

  // Save the game and settings on this device.
  useEffect(() => {
    save({ settings, moves: record.moves, position: record.position });
  }, [settings, record]);

  // Theme: "system" follows the device; light/dark override it.
  useEffect(() => {
    const root = document.documentElement;
    if (settings.theme === 'system') delete root.dataset.theme;
    else root.dataset.theme = settings.theme;
    const dark = settings.theme === 'dark' ||
      (settings.theme === 'system' && window.matchMedia?.('(prefers-color-scheme: dark)').matches);
    document.querySelector('meta[name="theme-color"]')?.setAttribute('content', dark ? '#0f1a14' : '#e9efe9');
  }, [settings.theme]);

  const showToast = useCallback((text: string) => setToast({ text, id: Date.now() }), []);
  useEffect(() => {
    if (!toast) return;
    const t = setTimeout(() => setToast(null), 2800);
    return () => clearTimeout(t);
  }, [toast]);

  // React to a move having been played: sound, screen-reader text, passes, game over.
  const lastPosition = useRef(record.position);
  useEffect(() => {
    const advanced = record.position > lastPosition.current;
    lastPosition.current = record.position;
    setHint(null);
    if (!advanced) return;

    const prev = states[record.position - 1];
    const newTurns: Turn[] = state.turns.slice(prev.turns.length);
    const move = newTurns.find((t) => t.kind === 'move');
    const passes = newTurns.filter((t) => t.kind === 'pass');
    if (settings.sound && move?.kind === 'move') playPlace(move.flipped.length);

    const parts: string[] = [];
    if (move?.kind === 'move') {
      const who = vsAi ? (move.player === human ? 'You' : 'The computer') : playerName(move.player);
      parts.push(`${who} played ${squareName(move.square)} and flipped ${move.flipped.length} disc${move.flipped.length === 1 ? '' : 's'}.`);
    }
    for (const p of passes) {
      const who = vsAi ? (p.player === human ? 'You have' : 'The computer has') : `${playerName(p.player)} has`;
      const text = `${who} no legal move, so ${vsAi ? (p.player === human ? 'you pass' : 'it passes') : 'the turn passes'}.`;
      parts.push(text);
      showToast(text);
      if (settings.sound) setTimeout(playPass, 350);
    }
    if (state.over) {
      const s = finalScore(state.board);
      parts.push(`Game over. Black ${s.black}, White ${s.white}.`);
      const happy = !vsAi || s.winner === human;
      const t = setTimeout(() => {
        setDialog('over');
        if (settings.sound) playGameOver(happy);
      }, animations ? 900 : 200);
      setAnnouncement(parts.join(' '));
      return () => clearTimeout(t);
    }
    parts.push(`${playerName(state.toMove)} to move.`);
    setAnnouncement(parts.join(' '));
    return undefined;
  }, [record.position, record.moves]); // eslint-disable-line react-hooks/exhaustive-deps

  const play = useCallback((square: number) => {
    setRecord((r) => ({ moves: [...r.moves.slice(0, r.position), square], position: r.position + 1 }));
  }, []);

  // The computer's turn.
  const recordRef = useRef(record);
  recordRef.current = record;
  const pausedForNewGame = dialog === 'new';
  useEffect(() => {
    if (!vsAi || over || toMove !== computer || pausedForNewGame) return;
    const snapshot = recordRef.current;
    const started = performance.now();
    let cancelled = false;
    setThinking(true);
    // Let the person's own flips finish before the reply lands.
    const minimum = animations ? 650 : 250;
    void ai.current!.request(board.slice(), toMove, settings.level).then((move) => {
      if (cancelled || move === null || move < 0) return;
      const wait = Math.max(0, minimum - (performance.now() - started));
      setTimeout(() => {
        if (cancelled) return;
        const now = recordRef.current;
        if (now.position !== snapshot.position || now.moves !== snapshot.moves) return;
        setThinking(false);
        play(move);
      }, wait);
    });
    return () => {
      cancelled = true;
      ai.current?.cancelAll();
      setThinking(false);
    };
  }, [vsAi, over, toMove, computer, board, settings.level, pausedForNewGame, animations, play]);

  /* ------------------------------- actions -------------------------------- */

  const undoTarget = useMemo(() => {
    if (!vsAi) return record.position > 0 ? record.position - 1 : null;
    for (let p = record.position - 1; p >= 0; p--) {
      if (!states[p].over && states[p].toMove === human) return p;
    }
    return null;
  }, [vsAi, record.position, states, human]);

  const redoTarget = useMemo(() => {
    const last = states.length - 1;
    if (record.position >= last) return null;
    if (!vsAi) return record.position + 1;
    for (let p = record.position + 1; p <= last; p++) {
      if (states[p].over || states[p].toMove === human) return p;
    }
    return last;
  }, [vsAi, record.position, states, human]);

  const undo = useCallback(() => {
    if (undoTarget === null) return;
    setRecord((r) => ({ ...r, position: undoTarget }));
  }, [undoTarget]);

  const redo = useCallback(() => {
    if (redoTarget === null) return;
    setRecord((r) => ({ ...r, position: redoTarget }));
  }, [redoTarget]);

  const askHint = useCallback(() => {
    if (!isHumanTurn || hintBusy) return;
    setHintBusy(true);
    const snapshot = recordRef.current;
    void hintAi.current!.request(board.slice(), toMove, 5, 900).then((move) => {
      setHintBusy(false);
      const now = recordRef.current;
      if (move === null || move < 0 || now.position !== snapshot.position || now.moves !== snapshot.moves) return;
      setHint(move);
    });
  }, [isHumanTurn, hintBusy, board, toMove]);

  const startGame = useCallback((choice: { mode: Mode; humanColor: Player; level: Level }) => {
    ai.current?.cancelAll();
    hintAi.current?.cancelAll();
    setHintBusy(false);
    setSettings((s) => ({ ...s, ...choice }));
    setRecord({ moves: [], position: 0 });
    lastPosition.current = 0;
    setDialog(null);
    setAnnouncement('New game. Black to move.');
  }, []);

  const copyMoves = useCallback(async () => {
    const text = transcript(state);
    try {
      await navigator.clipboard.writeText(text || '(no moves yet)');
      showToast('Moves copied');
    } catch {
      showToast(text || 'No moves yet');
    }
  }, [state, showToast]);

  // Keyboard shortcuts (ignored while a dialog is open).
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (dialog || e.altKey) return;
      const target = e.target as HTMLElement | null;
      if (target && ['INPUT', 'TEXTAREA', 'SELECT'].includes(target.tagName)) return;
      const key = e.key.toLowerCase();
      const mod = e.ctrlKey || e.metaKey;
      if ((mod && key === 'z' && !e.shiftKey) || (!mod && key === 'u')) { e.preventDefault(); undo(); }
      else if ((mod && (key === 'y' || (key === 'z' && e.shiftKey))) || (!mod && key === 'r')) { e.preventDefault(); redo(); }
      else if (mod) return;
      else if (key === 'h') askHint();
      else if (key === 'n') setDialog('new');
      else if (key === '?') setDialog('rules');
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [dialog, undo, redo, askHint]);

  /* -------------------------------- render -------------------------------- */

  const lastTurnMove = useMemo(() => {
    for (let i = state.turns.length - 1; i >= 0; i--) {
      const t = state.turns[i];
      if (t.kind === 'move') return t;
    }
    return null;
  }, [state]);

  const sideLabel = (p: Player): string => {
    if (!vsAi) return playerName(p);
    return p === human ? 'You' : 'Computer';
  };

  let status: string;
  if (over && score) {
    if (score.winner === null) status = `Draw, ${score.black}–${score.white}`;
    else if (vsAi) status = score.winner === human ? `You win ${Math.max(score.black, score.white)}–${Math.min(score.black, score.white)}` : `Computer wins ${Math.max(score.black, score.white)}–${Math.min(score.black, score.white)}`;
    else status = `${playerName(score.winner)} wins ${Math.max(score.black, score.white)}–${Math.min(score.black, score.white)}`;
  } else if (vsAi) {
    status = toMove === human ? 'Your move' : 'Computer is thinking…';
  } else {
    status = `${playerName(toMove)} to move`;
  }

  const headline = (() => {
    if (!score) return '';
    if (score.winner === null) return "It's a draw!";
    const margin = Math.abs(score.black - score.white);
    if (vsAi) return score.winner === human ? `You win by ${margin}!` : `The computer wins by ${margin}.`;
    return `${playerName(score.winner)} wins by ${margin}!`;
  })();

  const moveNumber = state.turns.filter((t) => t.kind === 'move').length;

  const playerCard = (p: Player) => {
    const active = !over && toMove === p;
    const n = p === BLACK ? counts.black : counts.white;
    const isComputer = vsAi && p === computer;
    return (
      <div className={`player ${active ? 'active' : ''} ${score?.winner === p ? 'winner' : ''}`} key={p}>
        <span className={`swatch ${p === BLACK ? 'is-black' : 'is-white'}`} />
        <span className="player-text">
          <span className="player-name">{sideLabel(p)}</span>
          <span className="player-sub">
            {active
              ? (isComputer && thinking ? <span className="dots" aria-label="thinking"><i /><i /><i /></span> : 'to move')
              : score?.winner === p ? 'winner'
              : isComputer ? levelName(settings.level)
              : playerName(p)}
          </span>
        </span>
        <span className="player-count" aria-label={`${n} discs`}>{n}</span>
      </div>
    );
  };

  return (
    <div className="app">
      <header className="topbar">
        <h1 className="brand">
          <span className="brand-mark" aria-hidden="true"><span /><span /></span>
          Othello
        </h1>
        <nav className="top-actions" aria-label="Game menu">
          <button type="button" className="chip-button new-game" onClick={() => setDialog('new')} aria-label="New game">
            <PlusIcon /><span>New game</span>
          </button>
          <button type="button" className="icon-button theme-toggle" onClick={() => setSettings((s) => ({ ...s, theme: s.theme === 'dark' || (s.theme === 'system' && window.matchMedia?.('(prefers-color-scheme: dark)').matches) ? 'light' : 'dark' }))} aria-label="Switch light or dark theme">
            <span className="only-dark"><SunIcon /></span><span className="only-light"><MoonIcon /></span>
          </button>
          <button type="button" className="icon-button" onClick={() => setDialog('rules')} aria-label="How to play">
            <HelpIcon />
          </button>
          <button type="button" className="icon-button" onClick={() => setDialog('settings')} aria-label="Settings">
            <GearIcon />
          </button>
        </nav>
      </header>

      <main className="layout">
        <section className="scoreboard" aria-label="Score">
          {playerCard(BLACK)}
          {playerCard(WHITE)}
        </section>

        <section className="board-area">
          <Board
            board={board}
            legal={isHumanTurn ? legal : []}
            toMove={toMove}
            showMoves={settings.showMoves}
            showCoords={settings.showCoords}
            lastMove={lastTurnMove?.square ?? null}
            lastFlips={lastTurnMove?.flipped ?? []}
            hint={hint}
            interactive={isHumanTurn}
            animations={animations}
            onPlay={play}
          />
        </section>

        <section className="controls" aria-label="Game controls">
          <p className={`status ${over ? 'done' : ''}`} role="status">
            <span className={`swatch small ${toMove === BLACK ? 'is-black' : 'is-white'} ${over ? 'hidden' : ''}`} />
            {status}
            <span className="move-count">Move {moveNumber}</span>
          </p>
          <div className="actions">
            <button type="button" className="action" onClick={undo} disabled={undoTarget === null}>
              <UndoIcon /><span>Undo</span>
            </button>
            <button type="button" className="action" onClick={redo} disabled={redoTarget === null}>
              <RedoIcon /><span>Redo</span>
            </button>
            <button type="button" className={`action ${hintBusy ? 'busy' : ''}`} onClick={askHint} disabled={!isHumanTurn || hintBusy}>
              <HintIcon /><span>{hintBusy ? 'Thinking' : 'Hint'}</span>
            </button>
            <button type="button" className="action moves-toggle" onClick={() => setMovesOpen((o) => !o)} aria-expanded={movesOpen}>
              <ListIcon /><span>Moves</span>
            </button>
          </div>
          {over && dialog !== 'over' && (
            <button type="button" className="button primary wide-button" onClick={() => setDialog('over')}>Show result</button>
          )}
        </section>

        <section className={`moves ${movesOpen ? 'open' : ''}`} aria-label="Move list">
          <div className="moves-head">
            <h2>Moves</h2>
            <button type="button" className="chip-button small" onClick={copyMoves} disabled={moveNumber === 0}>
              <CopyIcon /><span>Copy</span>
            </button>
          </div>
          {state.turns.length === 0 ? (
            <p className="empty-note">No moves yet. Black moves first.</p>
          ) : (
            <ol className="move-list" ref={moveList}>
              {state.turns.map((t, i) => (
                <li key={i} className={t.kind === 'pass' ? 'pass' : ''}>
                  <span className={`swatch tiny ${t.player === BLACK ? 'is-black' : 'is-white'}`} />
                  {t.kind === 'move' ? squareName(t.square) : 'pass'}
                </li>
              ))}
            </ol>
          )}
        </section>
      </main>

      <div className="sr-only" aria-live="polite">{announcement}</div>
      {toast && <div className="toast" key={toast.id} role="status">{toast.text}</div>}

      <RulesDialog open={dialog === 'rules'} onClose={() => setDialog(null)} />
      <NewGameDialog
        open={dialog === 'new'}
        settings={settings}
        onClose={() => setDialog(null)}
        onStart={startGame}
      />
      <SettingsDialog
        open={dialog === 'settings'}
        settings={settings}
        onClose={() => setDialog(null)}
        onChange={(patch) => setSettings((s) => ({ ...s, ...patch }))}
      />
      <GameOverDialog
        open={dialog === 'over'}
        score={score}
        headline={headline}
        onClose={() => setDialog(null)}
        canSwap={vsAi}
        onRematch={() => startGame({ mode: settings.mode, humanColor: settings.humanColor, level: settings.level })}
        onSwap={() => startGame({ mode: settings.mode, humanColor: opponent(settings.humanColor), level: settings.level })}
      />
    </div>
  );
}
