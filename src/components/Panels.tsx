import { useEffect, useState, type ReactNode } from 'react';
import { Dialog } from './Dialog.tsx';
import { LEVELS, type Level } from '../engine/ai.ts';
import { BLACK, WHITE, type FinalScore, type Player } from '../engine/rules.ts';
import type { Mode, Settings, Theme } from '../lib/storage.ts';

/* --------------------------------- rules --------------------------------- */

function MiniBoard({ rows, caption }: { rows: string[]; caption: string }) {
  // B/W discs, '*' a highlighted move, '.' empty.
  return (
    <figure className="mini">
      <div className="mini-board" style={{ gridTemplateColumns: `repeat(${rows[0].length}, 1fr)` }} aria-hidden="true">
        {rows.join('').split('').map((ch, i) => (
          <span key={i} className="mini-cell">
            {ch === 'B' && <span className="mini-disc is-black" />}
            {ch === 'W' && <span className="mini-disc is-white" />}
            {ch === 'b' && <span className="mini-disc is-black ring" />}
            {ch === 'f' && <span className="mini-disc is-black flipped" />}
            {ch === '*' && <span className="mini-dot" />}
          </span>
        ))}
      </div>
      <figcaption>{caption}</figcaption>
    </figure>
  );
}

export function RulesDialog({ open, onClose }: { open: boolean; onClose: () => void }) {
  return (
    <Dialog open={open} title="How to play" onClose={onClose} className="wide">
      <section className="prose">
        <h3>The goal</h3>
        <p>Finish with more discs of your colour on the board than your opponent. Every disc is black on one side and white on the other.</p>

        <h3>Setting up</h3>
        <MiniBoard rows={['....', '.WB.', '.BW.', '....']} caption="The centre at the start: White on d4 and e5, Black on d5 and e4." />
        <p>The game starts with four discs in the middle. <strong>Black always moves first</strong>, then the players take turns.</p>

        <h3>Making a move</h3>
        <MiniBoard rows={['......', 'bWWWB.', '......']} caption="Black plays on the left and outflanks the three white discs in a row." />
        <p>Place a disc of your colour on an empty square so that it <strong>outflanks</strong> your opponent: one or more of their discs must lie in a straight, unbroken line between your new disc and another disc of yours. Lines can run across, up and down, or diagonally.</p>
        <p>Every outflanked disc is flipped to your colour, in <strong>all eight directions at once</strong>, even when you would rather not flip some of them.</p>
        <MiniBoard rows={['......', 'bfffB.', '......']} caption="After the move: all three are now black." />
        <ul>
          <li>A move <strong>must flip at least one disc</strong>. Squares where you can play are marked with a small dot.</li>
          <li>Only lines that run through the disc you just placed are flipped. Discs that turn over never set off more flips (there are no chain reactions).</li>
          <li>You cannot jump over an empty square or over one of your own discs to outflank.</li>
          <li>Once placed, a disc never moves. It can only be flipped.</li>
        </ul>

        <h3>Passing</h3>
        <p>If you have no legal move, you must pass and your opponent moves again. You may never pass when you do have a move. This game passes for you automatically and tells you when it happens.</p>

        <h3>End of the game and scoring</h3>
        <p>The game ends when neither player can move. That is usually when the board is full, but it can happen earlier, for example when one colour has been wiped out.</p>
        <p>The player with more discs wins. As in World Othello Federation tournaments, any <strong>empty squares are counted for the winner</strong>, so a 40–20 game with 4 empty squares scores 44–20. A tie with empty squares splits them evenly.</p>
        <p className="small">Over a real board each player holds 32 discs. If one runs out but can still move, the opponent hands over discs. That can't happen here, so it never limits your moves.</p>

        <h3>Strategy tips</h3>
        <ul>
          <li><strong>Corners are gold.</strong> A disc in a corner can never be flipped.</li>
          <li><strong>Avoid the squares next to an empty corner</strong> (especially the diagonal ones, called X-squares). They tend to hand the corner to your opponent.</li>
          <li><strong>Fewer discs early is often better.</strong> Keep your options open and leave your opponent few good moves. Grabbing lots of discs early usually backfires.</li>
          <li><strong>Edges are strong when they are safe.</strong> A full row of your discs along an edge, anchored by a corner, can't be taken back.</li>
        </ul>

        <h3>Controls</h3>
        <ul>
          <li>Tap or click a marked square to play.</li>
          <li><strong>Undo</strong> takes back your last move (and the computer's reply). <strong>Redo</strong> plays it again.</li>
          <li><strong>Hint</strong> asks the computer for its best move for you.</li>
          <li>Keyboard: arrow keys move around the board, Enter or Space plays, <kbd>U</kbd> undo, <kbd>R</kbd> redo, <kbd>H</kbd> hint, <kbd>N</kbd> new game, <kbd>?</kbd> this help.</li>
          <li>Your game is saved on this device, so you can close the page and carry on later.</li>
        </ul>

        <p className="small">Othello is a registered trademark of MegaHouse. This is an independent, free and open source game that follows the published rules of the World Othello Federation.</p>
      </section>
    </Dialog>
  );
}

/* ------------------------------- new game -------------------------------- */

function Segmented<T extends string | number>({
  label, value, options, onChange,
}: {
  label: string;
  value: T;
  options: Array<{ value: T; label: ReactNode; hint?: string }>;
  onChange: (v: T) => void;
}) {
  return (
    <fieldset className="field">
      <legend>{label}</legend>
      <div className="segmented" role="radiogroup" aria-label={label}>
        {options.map((o) => (
          <button
            key={String(o.value)}
            type="button"
            role="radio"
            aria-checked={value === o.value}
            className={value === o.value ? 'active' : ''}
            onClick={() => onChange(o.value)}
          >
            {o.label}
          </button>
        ))}
      </div>
    </fieldset>
  );
}

export function NewGameDialog({
  open, settings, onClose, onStart,
}: {
  open: boolean;
  settings: Settings;
  onClose: () => void;
  onStart: (choice: { mode: Mode; humanColor: Player; level: Level }) => void;
}) {
  const [mode, setMode] = useState<Mode>(settings.mode);
  const [humanColor, setHumanColor] = useState<Player>(settings.humanColor);
  const [level, setLevel] = useState<Level>(settings.level);

  useEffect(() => {
    if (open) {
      setMode(settings.mode);
      setHumanColor(settings.humanColor);
      setLevel(settings.level);
    }
  }, [open, settings]);

  return (
    <Dialog
      open={open}
      title="New game"
      onClose={onClose}
      footer={
        <>
          <button type="button" className="button" onClick={onClose}>Cancel</button>
          <button type="button" className="button primary" onClick={() => onStart({ mode, humanColor, level })}>
            Start game
          </button>
        </>
      }
    >
      <Segmented<Mode>
        label="Opponent"
        value={mode}
        onChange={setMode}
        options={[
          { value: 'ai', label: 'Computer' },
          { value: 'local', label: 'Two players' },
        ]}
      />
      {mode === 'local' ? (
        <p className="field-note">Pass the device back and forth. Black moves first.</p>
      ) : (
        <>
          <Segmented<Player>
            label="You play"
            value={humanColor}
            onChange={setHumanColor}
            options={[
              { value: BLACK, label: <><span className="swatch is-black" /> Black (first)</> },
              { value: WHITE, label: <><span className="swatch is-white" /> White</> },
            ]}
          />
          <fieldset className="field">
            <legend>Difficulty</legend>
            <div className="levels" role="radiogroup" aria-label="Difficulty">
              {LEVELS.map((l) => (
                <button
                  key={l.level}
                  type="button"
                  role="radio"
                  aria-checked={level === l.level}
                  className={`level ${level === l.level ? 'active' : ''}`}
                  onClick={() => setLevel(l.level)}
                >
                  <span className="level-name">
                    {l.name}
                    <span className="pips" aria-hidden="true">
                      {Array.from({ length: 5 }, (_, i) => <span key={i} className={i < l.level ? 'on' : ''} />)}
                    </span>
                  </span>
                  <span className="level-desc">{l.description}</span>
                </button>
              ))}
            </div>
          </fieldset>
        </>
      )}
    </Dialog>
  );
}

/* -------------------------------- settings -------------------------------- */

function Toggle({ label, note, checked, onChange }: { label: string; note?: string; checked: boolean; onChange: (v: boolean) => void }) {
  return (
    <label className="toggle">
      <span>
        <span className="toggle-label">{label}</span>
        {note && <span className="toggle-note">{note}</span>}
      </span>
      <input type="checkbox" role="switch" checked={checked} onChange={(e) => onChange(e.target.checked)} />
      <span className="switch" aria-hidden="true" />
    </label>
  );
}

export function SettingsDialog({
  open, settings, onClose, onChange,
}: {
  open: boolean;
  settings: Settings;
  onClose: () => void;
  onChange: (patch: Partial<Settings>) => void;
}) {
  return (
    <Dialog open={open} title="Settings" onClose={onClose}>
      <Toggle label="Show legal moves" note="Mark the squares you can play." checked={settings.showMoves} onChange={(v) => onChange({ showMoves: v })} />
      <Toggle label="Board coordinates" note="Letters a–h and numbers 1–8 around the board." checked={settings.showCoords} onChange={(v) => onChange({ showCoords: v })} />
      <Toggle label="Sound" checked={settings.sound} onChange={(v) => onChange({ sound: v })} />
      <Toggle label="Animations" note="Flipping discs and transitions." checked={settings.animations} onChange={(v) => onChange({ animations: v })} />
      <Segmented<Theme>
        label="Theme"
        value={settings.theme}
        onChange={(v) => onChange({ theme: v })}
        options={[
          { value: 'system', label: 'Auto' },
          { value: 'light', label: 'Light' },
          { value: 'dark', label: 'Dark' },
        ]}
      />
    </Dialog>
  );
}

/* -------------------------------- game over ------------------------------- */

export function GameOverDialog({
  open, score, headline, onClose, onRematch, onSwap, canSwap,
}: {
  open: boolean;
  score: FinalScore | null;
  headline: string;
  onClose: () => void;
  onRematch: () => void;
  onSwap: () => void;
  canSwap: boolean;
}) {
  if (!score) return null;
  const empties = score.discs.empty;
  return (
    <Dialog
      open={open}
      title="Game over"
      onClose={onClose}
      className="game-over"
      footer={
        <>
          <button type="button" className="button" onClick={onClose}>See the board</button>
          {canSwap && <button type="button" className="button" onClick={onSwap}>Swap colours</button>}
          <button type="button" className="button primary" onClick={onRematch}>Play again</button>
        </>
      }
    >
      <p className="result-headline">{headline}</p>
      <div className="result-score" aria-label={`Black ${score.black}, White ${score.white}`}>
        <div className={`result-side ${score.winner === BLACK ? 'won' : ''}`}>
          <span className="swatch big is-black" />
          <span className="result-num">{score.black}</span>
          <span className="result-name">Black</span>
        </div>
        <span className="result-dash">–</span>
        <div className={`result-side ${score.winner === WHITE ? 'won' : ''}`}>
          <span className="swatch big is-white" />
          <span className="result-num">{score.white}</span>
          <span className="result-name">White</span>
        </div>
      </div>
      {empties > 0 && (
        <p className="field-note center">
          Discs on the board: {score.discs.black}–{score.discs.white}. {score.winner === null
            ? `The ${empties} empty squares are shared.`
            : `The ${empties} empty ${empties === 1 ? 'square goes' : 'squares go'} to the winner.`}
        </p>
      )}
    </Dialog>
  );
}
