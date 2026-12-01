import React, { useEffect, useRef, useState } from 'react';
import { RotateCcw, Zap } from 'lucide-react';
import { gameSounds } from './sound';

interface ReactionTestGameProps {
  soundEnabled: boolean;
  paused: boolean;
}

type Phase = 'idle' | 'waiting' | 'ready' | 'too_early' | 'result';

const BEST_KEY = 'orderwala_game_reaction_best';

export const ReactionTestGame: React.FC<ReactionTestGameProps> = ({ soundEnabled, paused }) => {
  const [phase, setPhase] = useState<Phase>('idle');
  const [reactionMs, setReactionMs] = useState<number | null>(null);
  const [bestMs, setBestMs] = useState<number | null>(() => {
    const saved = localStorage.getItem(BEST_KEY);
    const num = saved ? Number(saved) : NaN;
    return Number.isFinite(num) && num > 0 ? num : null;
  });

  const startTimeRef = useRef<number>(0);
  const timerRef = useRef<number | null>(null);

  const clearTimer = () => {
    if (timerRef.current !== null) {
      window.clearTimeout(timerRef.current);
      timerRef.current = null;
    }
  };

  useEffect(() => {
    return () => clearTimer();
  }, []);

  useEffect(() => {
    if (paused && phase === 'waiting') {
      clearTimer();
      setPhase('idle');
    }
  }, [paused, phase]);

  const startRound = () => {
    if (paused) return;
    clearTimer();
    gameSounds.tap(soundEnabled);
    setReactionMs(null);
    setPhase('waiting');
    const delay = 1500 + Math.floor(Math.random() * 2500);
    timerRef.current = window.setTimeout(() => {
      startTimeRef.current = performance.now();
      setPhase('ready');
      timerRef.current = null;
    }, delay);
  };

  const handlePadClick = () => {
    if (paused) return;
    if (phase === 'idle' || phase === 'too_early' || phase === 'result') {
      startRound();
      return;
    }
    if (phase === 'waiting') {
      clearTimer();
      gameSounds.lose(soundEnabled);
      setPhase('too_early');
      return;
    }
    if (phase === 'ready') {
      const elapsed = Math.max(1, Math.round(performance.now() - startTimeRef.current));
      setReactionMs(elapsed);
      setPhase('result');
      gameSounds.score(soundEnabled);
      if (bestMs === null || elapsed < bestMs) {
        setBestMs(elapsed);
        localStorage.setItem(BEST_KEY, String(elapsed));
      }
    }
  };

  const padStyle =
    phase === 'ready'
      ? 'bg-forest text-cream border-forest'
      : phase === 'waiting'
        ? 'bg-tomato text-white border-tomato'
        : phase === 'too_early'
          ? 'bg-sunshine/25 text-ink border-sunshine'
          : 'bg-card text-ink border-hairline hover:border-forest/50';

  return (
    <div className="flex flex-col items-center gap-4 w-full max-w-md mx-auto">
      <div className="w-full flex items-center justify-between gap-2 bg-card border border-hairline rounded-[6px] px-4 py-2.5">
        <div className="text-sm">
          <span className="text-muted">Best:</span>{' '}
          <span className="font-semibold text-forest dark:text-sunshine tabular-nums">
            {bestMs !== null ? `${bestMs} ms` : '—'}
          </span>
        </div>
        <button
          type="button"
          onClick={() => {
            clearTimer();
            setPhase('idle');
            setReactionMs(null);
          }}
          className="btn-secondary min-h-[36px] px-3 text-xs gap-1.5"
        >
          <RotateCcw className="w-3.5 h-3.5" />
          Reset
        </button>
      </div>

      <button
        type="button"
        onClick={handlePadClick}
        disabled={paused}
        className={`w-full min-h-[240px] rounded-[8px] border-2 p-6 flex flex-col items-center justify-center gap-3 text-center transition-colors select-none cursor-pointer focus-visible:outline-2 focus-visible:outline-forest ${padStyle}`}
      >
        <Zap className="w-8 h-8" />
        {phase === 'idle' && (
          <>
            <div className="font-display text-2xl font-semibold">Tap to Start</div>
            <p className="text-sm opacity-80">Wait for green, then tap as fast as you can.</p>
          </>
        )}
        {phase === 'waiting' && (
          <>
            <div className="font-display text-2xl font-semibold">Wait for Green...</div>
            <p className="text-sm opacity-90">Do not tap yet!</p>
          </>
        )}
        {phase === 'ready' && (
          <>
            <div className="font-display text-3xl font-bold">TAP NOW!</div>
            <p className="text-sm opacity-90">Go! Go! Go!</p>
          </>
        )}
        {phase === 'too_early' && (
          <>
            <div className="font-display text-2xl font-semibold text-tomato">Too Early!</div>
            <p className="text-sm text-muted">You tapped before green. Tap to try again.</p>
          </>
        )}
        {phase === 'result' && (
          <>
            <div className="font-display text-4xl font-bold tabular-nums text-forest dark:text-sunshine">
              {reactionMs} ms
            </div>
            <p className="text-sm text-muted">Tap anywhere here to test again.</p>
          </>
        )}
      </button>
    </div>
  );
};
