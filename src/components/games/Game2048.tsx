import React, { useCallback, useEffect, useRef, useState } from 'react';
import { RotateCcw, Trophy } from 'lucide-react';
import { gameSounds } from './sound';

interface Game2048Props {
  soundEnabled: boolean;
  paused: boolean;
}

type Grid = number[][];
type Direction = 'up' | 'down' | 'left' | 'right';

const BEST_KEY = 'orderwala_game_2048_best';

function createEmptyGrid(): Grid {
  return Array.from({ length: 4 }, () => [0, 0, 0, 0]);
}

function addRandomTile(grid: Grid): Grid {
  const empty: [number, number][] = [];
  for (let r = 0; r < 4; r++) {
    for (let c = 0; c < 4; c++) {
      if (grid[r][c] === 0) empty.push([r, c]);
    }
  }
  if (empty.length === 0) return grid;
  const [r, c] = empty[Math.floor(Math.random() * empty.length)];
  const next = grid.map((row) => [...row]);
  next[r][c] = Math.random() < 0.9 ? 2 : 4;
  return next;
}

function initGrid(): Grid {
  return addRandomTile(addRandomTile(createEmptyGrid()));
}

function slideRowLeft(row: number[]): { row: number[]; gained: number; moved: boolean } {
  const nonZero = row.filter((v) => v !== 0);
  const merged: number[] = [];
  let gained = 0;
  for (let i = 0; i < nonZero.length; i++) {
    if (i + 1 < nonZero.length && nonZero[i] === nonZero[i + 1]) {
      const val = nonZero[i] * 2;
      merged.push(val);
      gained += val;
      i++;
    } else {
      merged.push(nonZero[i]);
    }
  }
  while (merged.length < 4) merged.push(0);
  const moved = merged.some((v, idx) => v !== row[idx]);
  return { row: merged, gained, moved };
}

function rotateGrid(grid: Grid): Grid {
  const next = createEmptyGrid();
  for (let r = 0; r < 4; r++) {
    for (let c = 0; c < 4; c++) {
      next[c][3 - r] = grid[r][c];
    }
  }
  return next;
}

function moveGrid(grid: Grid, dir: Direction): { grid: Grid; gained: number; moved: boolean } {
  let working = grid.map((r) => [...r]);
  const rotations = dir === 'left' ? 0 : dir === 'down' ? 1 : dir === 'right' ? 2 : 3;
  for (let i = 0; i < rotations; i++) working = rotateGrid(working);

  let totalGained = 0;
  let anyMoved = false;
  working = working.map((row) => {
    const res = slideRowLeft(row);
    totalGained += res.gained;
    if (res.moved) anyMoved = true;
    return res.row;
  });

  for (let i = 0; i < (4 - rotations) % 4; i++) working = rotateGrid(working);
  return { grid: working, gained: totalGained, moved: anyMoved };
}

function canMove(grid: Grid): boolean {
  for (let r = 0; r < 4; r++) {
    for (let c = 0; c < 4; c++) {
      if (grid[r][c] === 0) return true;
      if (r < 3 && grid[r][c] === grid[r + 1][c]) return true;
      if (c < 3 && grid[r][c] === grid[r][c + 1]) return true;
    }
  }
  return false;
}

function tileClasses(val: number): string {
  switch (val) {
    case 0:
      return 'bg-cream/70 dark:bg-ink/10 text-transparent';
    case 2:
      return 'bg-cream text-ink border-hairline';
    case 4:
      return 'bg-sunshine/25 text-ink border-sunshine/40';
    case 8:
      return 'bg-sunshine/60 text-ink border-sunshine';
    case 16:
      return 'bg-forest/20 text-forest dark:text-sunshine border-forest/40';
    case 32:
      return 'bg-forest/40 text-ink dark:text-cream border-forest/60';
    case 64:
      return 'bg-forest/70 text-cream border-forest';
    case 128:
    case 256:
    case 512:
      return 'bg-forest text-cream border-forest';
    default:
      return 'bg-tomato text-white border-tomato';
  }
}

export const Game2048: React.FC<Game2048Props> = ({ soundEnabled, paused }) => {
  const [grid, setGrid] = useState<Grid>(() => initGrid());
  const [score, setScore] = useState(0);
  const [best, setBest] = useState<number>(() => {
    const saved = localStorage.getItem(BEST_KEY);
    return saved ? Number(saved) || 0 : 0;
  });
  const [won, setWon] = useState(false);
  const [keepPlaying, setKeepPlaying] = useState(false);
  const [gameOver, setGameOver] = useState(false);
  const touchStartRef = useRef<{ x: number; y: number } | null>(null);

  const handleMove = useCallback(
    (dir: Direction) => {
      if (paused || gameOver || (won && !keepPlaying)) return;
      const res = moveGrid(grid, dir);
      if (!res.moved) return;

      const withTile = addRandomTile(res.grid);
      const nextScore = score + res.gained;
      setGrid(withTile);
      setScore(nextScore);

      if (nextScore > best) {
        setBest(nextScore);
        localStorage.setItem(BEST_KEY, String(nextScore));
      }

      if (res.gained > 0) {
        gameSounds.score(soundEnabled);
      } else {
        gameSounds.tap(soundEnabled);
      }

      if (!won && withTile.some((row) => row.some((v) => v >= 2048))) {
        setWon(true);
        gameSounds.win(soundEnabled);
      } else if (!canMove(withTile)) {
        setGameOver(true);
        gameSounds.lose(soundEnabled);
      }
    },
    [paused, gameOver, won, keepPlaying, grid, score, best, soundEnabled]
  );

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (paused) return;
      const map: Record<string, Direction> = {
        ArrowUp: 'up',
        ArrowDown: 'down',
        ArrowLeft: 'left',
        ArrowRight: 'right',
      };
      const dir = map[e.key];
      if (dir) {
        e.preventDefault();
        handleMove(dir);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [handleMove, paused]);

  const handleRestart = () => {
    gameSounds.tap(soundEnabled);
    setGrid(initGrid());
    setScore(0);
    setWon(false);
    setKeepPlaying(false);
    setGameOver(false);
  };

  return (
    <div className="flex flex-col items-center gap-4 w-full max-w-sm mx-auto">
      <div className="w-full flex items-center justify-between gap-2 bg-card border border-hairline rounded-[6px] px-4 py-2.5">
        <div className="flex items-center gap-4 text-sm">
          <div>
            <span className="text-muted">Score:</span>{' '}
            <span className="font-semibold text-ink tabular-nums">{score}</span>
          </div>
          <div>
            <span className="text-muted">Best:</span>{' '}
            <span className="font-semibold text-forest dark:text-sunshine tabular-nums">{best}</span>
          </div>
        </div>
        <button
          type="button"
          onClick={handleRestart}
          className="btn-secondary min-h-[36px] px-3 text-xs gap-1.5"
        >
          <RotateCcw className="w-3.5 h-3.5" />
          Restart
        </button>
      </div>

      <div
        className="w-full aspect-square bg-hairline/40 border border-hairline rounded-[8px] p-2.5 grid grid-cols-4 gap-2 touch-none select-none"
        onTouchStart={(e) => {
          const t = e.touches[0];
          touchStartRef.current = { x: t.clientX, y: t.clientY };
        }}
        onTouchEnd={(e) => {
          if (!touchStartRef.current) return;
          const t = e.changedTouches[0];
          const dx = t.clientX - touchStartRef.current.x;
          const dy = t.clientY - touchStartRef.current.y;
          touchStartRef.current = null;
          if (Math.max(Math.abs(dx), Math.abs(dy)) < 24) return;
          if (Math.abs(dx) > Math.abs(dy)) {
            handleMove(dx > 0 ? 'right' : 'left');
          } else {
            handleMove(dy > 0 ? 'down' : 'up');
          }
        }}
      >
        {grid.flatMap((row, r) =>
          row.map((val, c) => (
            <div
              key={`${r}-${c}`}
              className={`rounded-[6px] border flex items-center justify-center font-display font-bold tabular-nums transition-colors ${
                val >= 1000 ? 'text-lg sm:text-xl' : 'text-xl sm:text-2xl'
              } ${tileClasses(val)}`}
            >
              {val > 0 ? val : ''}
            </div>
          ))
        )}
      </div>

      <p className="text-xs text-muted text-center">
        Use arrow keys on desktop or swipe on mobile to merge tiles to 2048.
      </p>

      {(won && !keepPlaying) && (
        <div className="w-full bg-forest/10 border border-forest rounded-[6px] p-4 text-center space-y-2">
          <div className="inline-flex items-center gap-2 text-forest dark:text-sunshine font-semibold">
            <Trophy className="w-5 h-5" />
            <span>You reached 2048!</span>
          </div>
          <div className="flex items-center justify-center gap-2">
            <button type="button" onClick={() => setKeepPlaying(true)} className="btn-secondary px-4 min-h-[38px] text-xs">
              Keep Playing
            </button>
            <button type="button" onClick={handleRestart} className="btn-primary px-4 min-h-[38px] text-xs">
              New Game
            </button>
          </div>
        </div>
      )}

      {gameOver && (
        <div className="w-full bg-tomato/10 border border-tomato/40 rounded-[6px] p-4 text-center space-y-2">
          <div className="font-semibold text-tomato">No more moves! Final score: {score}</div>
          <button type="button" onClick={handleRestart} className="btn-primary px-5 min-h-[38px] text-xs">
            Try Again
          </button>
        </div>
      )}
    </div>
  );
};
