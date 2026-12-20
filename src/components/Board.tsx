import { useEffect, useMemo, useRef, useState, type KeyboardEvent } from 'react';
import {
  BLACK, EMPTY, SIZE, WHITE,
  colOf, rowOf, squareName,
  type Cell, type Player,
} from '../engine/rules.ts';

export interface BoardProps {
  board: readonly Cell[];
  /** Legal squares for the side to move (empty when it is not a person's turn). */
  legal: readonly number[];
  toMove: Player;
  showMoves: boolean;
  showCoords: boolean;
  /** The square just played, and the discs it flipped (for the ripple). */
  lastMove: number | null;
  lastFlips: readonly number[];
  hint: number | null;
  interactive: boolean;
  animations: boolean;
  onPlay: (square: number) => void;
}

const FILES = 'abcdefgh';

function describe(cell: Cell): string {
  return cell === BLACK ? 'black disc' : cell === WHITE ? 'white disc' : 'empty';
}

export function Board(props: BoardProps) {
  const {
    board, legal, toMove, showMoves, showCoords, lastMove, lastFlips, hint, interactive, animations, onPlay,
  } = props;
  const legalSet = useMemo(() => new Set(legal), [legal]);
  const flipSet = useMemo(() => new Set(lastFlips), [lastFlips]);

  // Roving focus: one square takes Tab, the arrow keys move between squares.
  const [focus, setFocus] = useState(() => legal[0] ?? 19);
  const cellRefs = useRef<Array<HTMLButtonElement | null>>([]);
  const hasKeyboardFocus = useRef(false);

  useEffect(() => {
    if (hasKeyboardFocus.current) cellRefs.current[focus]?.focus();
  }, [focus]);

  const onKeyDown = (event: KeyboardEvent<HTMLDivElement>) => {
    let r = rowOf(focus);
    let c = colOf(focus);
    switch (event.key) {
      case 'ArrowUp': r = (r + SIZE - 1) % SIZE; break;
      case 'ArrowDown': r = (r + 1) % SIZE; break;
      case 'ArrowLeft': c = (c + SIZE - 1) % SIZE; break;
      case 'ArrowRight': c = (c + 1) % SIZE; break;
      case 'Home': c = 0; break;
      case 'End': c = SIZE - 1; break;
      default: return;
    }
    event.preventDefault();
    hasKeyboardFocus.current = true;
    setFocus(r * SIZE + c);
  };

  // Ripple: flipped discs turn one after another, outward from the new disc.
  const delayFor = (sq: number): number => {
    if (!animations || lastMove === null || !flipSet.has(sq)) return 0;
    const d = Math.max(Math.abs(rowOf(sq) - rowOf(lastMove)), Math.abs(colOf(sq) - colOf(lastMove)));
    return 60 + (d - 1) * 70;
  };

  const turnClass = toMove === BLACK ? 'turn-black' : 'turn-white';

  return (
    <div className={`board-frame ${showCoords ? 'with-coords' : ''}`}>
      {showCoords && (
        <>
          <div className="coords coords-top" aria-hidden="true">
            {FILES.split('').map((f) => <span key={f}>{f}</span>)}
          </div>
          <div className="coords coords-left" aria-hidden="true">
            {Array.from({ length: SIZE }, (_, i) => <span key={i}>{i + 1}</span>)}
          </div>
        </>
      )}
      <div
        className={`board ${turnClass} ${animations ? 'animated' : ''}`}
        role="grid"
        aria-label="Othello board"
        onKeyDown={onKeyDown}
      >
        <span className="dot" style={{ left: '25%', top: '25%' }} aria-hidden="true" />
        <span className="dot" style={{ left: '75%', top: '25%' }} aria-hidden="true" />
        <span className="dot" style={{ left: '25%', top: '75%' }} aria-hidden="true" />
        <span className="dot" style={{ left: '75%', top: '75%' }} aria-hidden="true" />
        {Array.from({ length: SIZE }, (_, row) => (
          <div role="row" className="board-row" key={row}>
            {Array.from({ length: SIZE }, (_, col) => {
              const sq = row * SIZE + col;
              const cell = board[sq];
              const isLegal = interactive && legalSet.has(sq);
              const label = `${squareName(sq)}, ${describe(cell)}${isLegal ? ', legal move' : ''}${sq === hint ? ', suggested by hint' : ''}${sq === lastMove ? ', last move' : ''}`;
              return (
                <div role="gridcell" className="cell-wrap" key={sq}>
                  <button
                    ref={(el) => { cellRefs.current[sq] = el; }}
                    type="button"
                    className={[
                      'cell',
                      isLegal ? 'legal' : '',
                      isLegal && showMoves ? 'show-legal' : '',
                      sq === hint ? 'hint' : '',
                    ].join(' ')}
                    tabIndex={sq === focus ? 0 : -1}
                    aria-label={label}
                    aria-disabled={!isLegal}
                    onFocus={() => { if (focus !== sq) setFocus(sq); }}
                    onClick={() => { if (isLegal) onPlay(sq); }}
                  >
                    {cell !== EMPTY && (
                      <span
                        className={`disc ${cell === BLACK ? 'is-black' : 'is-white'} ${sq === lastMove ? 'placed' : ''}`}
                        style={{ transitionDelay: `${delayFor(sq)}ms` }}
                      >
                        <span className="face face-black" />
                        <span className="face face-white" />
                      </span>
                    )}
                    {sq === lastMove && <span className="last-marker" aria-hidden="true" />}
                  </button>
                </div>
              );
            })}
          </div>
        ))}
      </div>
    </div>
  );
}
