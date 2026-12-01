import React, { useEffect, useRef, useState } from 'react';
import { RotateCcw } from 'lucide-react';
import { gameSounds } from './sound';

interface TicTacToeGameProps {
  soundEnabled: boolean;
  paused: boolean;
}

type Cell = 'X' | 'O' | null;
type Difficulty = 'easy' | 'medium' | 'hard';

const WIN_LINES = [
  [0, 1, 2],
  [3, 4, 5],
  [6, 7, 8],
  [0, 3, 6],
  [1, 4, 7],
  [2, 5, 8],
  [0, 4, 8],
  [2, 4, 6],
];

function checkWinner(board: Cell[]): { winner: 'X' | 'O' | 'draw' | null; line: number[] | null } {
  for (const line of WIN_LINES) {
    const [a, b, c] = line;
    if (board[a] && board[a] === board[b] && board[a] === board[c]) {
      return { winner: board[a], line };
    }
  }
  if (board.every((c) => c !== null)) {
    return { winner: 'draw', line: null };
  }
  return { winner: null, line: null };
}

function minimax(board: Cell[], isMax: boolean): number {
  const { winner } = checkWinner(board);
  if (winner === 'O') return 10;
  if (winner === 'X') return -10;
  if (winner === 'draw') return 0;

  let best = isMax ? -Infinity : Infinity;
  for (let i = 0; i < 9; i++) {
    if (board[i] === null) {
      board[i] = isMax ? 'O' : 'X';
      const score = minimax(board, !isMax);
      board[i] = null;
      best = isMax ? Math.max(best, score) : Math.min(best, score);
    }
  }
  return best;
}

function pickCpuMove(board: Cell[], difficulty: Difficulty): number {
  const empty = board.map((v, i) => (v === null ? i : -1)).filter((i) => i !== -1);
  if (empty.length === 0) return -1;

  if (difficulty === 'easy') {
    return empty[Math.floor(Math.random() * empty.length)];
  }

  if (difficulty === 'medium' && Math.random() < 0.45) {
    return empty[Math.floor(Math.random() * empty.length)];
  }

  let bestScore = -Infinity;
  let bestMove = empty[0];
  for (const idx of empty) {
    board[idx] = 'O';
    const score = minimax(board, false);
    board[idx] = null;
    if (score > bestScore) {
      bestScore = score;
      bestMove = idx;
    }
  }
  return bestMove;
}

export const TicTacToeGame: React.FC<TicTacToeGameProps> = ({ soundEnabled, paused }) => {
  const [board, setBoard] = useState<Cell[]>(Array(9).fill(null));
  const [difficulty, setDifficulty] = useState<Difficulty>('medium');
  const [isCpuTurn, setIsCpuTurn] = useState(false);
  const [scores, setScores] = useState({ player: 0, cpu: 0, draws: 0 });
  const timerRef = useRef<number | null>(null);

  const { winner, line } = checkWinner(board);

  useEffect(() => {
    return () => {
      if (timerRef.current !== null) window.clearTimeout(timerRef.current);
    };
  }, []);

  const handleRestart = () => {
    if (timerRef.current !== null) {
      window.clearTimeout(timerRef.current);
      timerRef.current = null;
    }
    gameSounds.tap(soundEnabled);
    setBoard(Array(9).fill(null));
    setIsCpuTurn(false);
  };

  const handleCellClick = (idx: number) => {
    if (paused || isCpuTurn || winner || board[idx] !== null) return;
    gameSounds.tap(soundEnabled);

    const next = [...board];
    next[idx] = 'X';
    setBoard(next);

    const afterPlayer = checkWinner(next);
    if (afterPlayer.winner === 'X') {
      setScores((s) => ({ ...s, player: s.player + 1 }));
      gameSounds.win(soundEnabled);
      return;
    }
    if (afterPlayer.winner === 'draw') {
      setScores((s) => ({ ...s, draws: s.draws + 1 }));
      return;
    }

    setIsCpuTurn(true);
    timerRef.current = window.setTimeout(() => {
      const cpuIdx = pickCpuMove([...next], difficulty);
      if (cpuIdx !== -1) {
        next[cpuIdx] = 'O';
        setBoard([...next]);
        const afterCpu = checkWinner(next);
        if (afterCpu.winner === 'O') {
          setScores((s) => ({ ...s, cpu: s.cpu + 1 }));
          gameSounds.lose(soundEnabled);
        } else if (afterCpu.winner === 'draw') {
          setScores((s) => ({ ...s, draws: s.draws + 1 }));
        } else {
          gameSounds.tap(soundEnabled);
        }
      }
      setIsCpuTurn(false);
      timerRef.current = null;
    }, 320);
  };

  return (
    <div className="flex flex-col items-center gap-4 w-full max-w-sm mx-auto">
      <div className="w-full flex flex-wrap items-center justify-between gap-2 bg-card border border-hairline rounded-[6px] px-3 py-2">
        <div className="flex items-center gap-1.5">
          {(['easy', 'medium', 'hard'] as Difficulty[]).map((d) => (
            <button
              key={d}
              type="button"
              onClick={() => {
                setDifficulty(d);
                handleRestart();
              }}
              className={`px-2.5 py-1 rounded-[4px] text-xs font-medium capitalize transition-colors ${
                difficulty === d
                  ? 'bg-forest text-cream'
                  : 'bg-cream text-ink border border-hairline hover:bg-hairline/30'
              }`}
            >
              {d}
            </button>
          ))}
        </div>
        <button
          type="button"
          onClick={handleRestart}
          className="btn-secondary min-h-[34px] px-2.5 text-xs gap-1"
        >
          <RotateCcw className="w-3.5 h-3.5" />
          Restart
        </button>
      </div>

      <div className="w-full grid grid-cols-3 gap-2 text-center text-xs bg-card border border-hairline rounded-[6px] py-2">
        <div>
          <div className="text-muted">You (X)</div>
          <div className="font-semibold text-forest dark:text-sunshine text-base tabular-nums">{scores.player}</div>
        </div>
        <div>
          <div className="text-muted">Draws</div>
          <div className="font-semibold text-ink text-base tabular-nums">{scores.draws}</div>
        </div>
        <div>
          <div className="text-muted">CPU (O)</div>
          <div className="font-semibold text-tomato text-base tabular-nums">{scores.cpu}</div>
        </div>
      </div>

      <div className="grid grid-cols-3 gap-2.5 w-full max-w-[280px]">
        {board.map((cell, idx) => {
          const isWinningCell = line?.includes(idx) ?? false;
          return (
            <button
              key={idx}
              type="button"
              onClick={() => handleCellClick(idx)}
              disabled={paused || isCpuTurn || Boolean(winner) || cell !== null}
              aria-label={`Cell ${idx + 1}${cell ? `: ${cell}` : ''}`}
              className={`aspect-square rounded-[6px] border text-3xl font-display font-bold flex items-center justify-center transition-colors focus-visible:outline-2 focus-visible:outline-forest ${
                isWinningCell
                  ? 'bg-forest/15 border-forest text-forest dark:text-sunshine'
                  : 'bg-card border-hairline text-ink hover:border-forest/50'
              }`}
            >
              {cell === 'X' && <span className="text-forest dark:text-sunshine">X</span>}
              {cell === 'O' && <span className="text-tomato">O</span>}
            </button>
          );
        })}
      </div>

      {winner && (
        <div
          className={`w-full rounded-[6px] border p-3.5 text-center space-y-2 ${
            winner === 'X'
              ? 'bg-forest/10 border-forest text-forest dark:text-sunshine'
              : winner === 'O'
                ? 'bg-tomato/10 border-tomato/40 text-tomato'
                : 'bg-card border-hairline text-ink'
          }`}
        >
          <div className="font-semibold text-sm">
            {winner === 'X' ? 'You won this round!' : winner === 'O' ? 'CPU won this round!' : "It's a draw!"}
          </div>
          <button type="button" onClick={handleRestart} className="btn-primary px-5 min-h-[38px] text-xs">
            Play Again
          </button>
        </div>
      )}
    </div>
  );
};
