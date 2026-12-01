import React, { useCallback, useEffect, useRef, useState } from 'react';
import { RotateCcw } from 'lucide-react';
import { gameSounds } from './sound';

interface FlappyMiniGameProps {
  soundEnabled: boolean;
  paused: boolean;
}

const WIDTH = 320;
const HEIGHT = 400;
const BIRD_X = 72;
const BIRD_R = 12;
const GRAVITY = 0.38;
const JUMP_VY = -6.8;
const PIPE_W = 46;
const PIPE_GAP = 124;
const PIPE_SPEED = 2.2;
const BEST_KEY = 'orderwala_game_flappy_best';

interface Pipe {
  x: number;
  topH: number;
  passed: boolean;
}

export const FlappyMiniGame: React.FC<FlappyMiniGameProps> = ({ soundEnabled, paused }) => {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const [status, setStatus] = useState<'idle' | 'playing' | 'gameover'>('idle');
  const [score, setScore] = useState(0);
  const [best, setBest] = useState<number>(() => {
    const saved = localStorage.getItem(BEST_KEY);
    return saved ? Number(saved) || 0 : 0;
  });

  const stateRef = useRef<{
    birdY: number;
    birdVy: number;
    pipes: Pipe[];
    score: number;
    frame: number;
  }>({
    birdY: HEIGHT / 2,
    birdVy: 0,
    pipes: [],
    score: 0,
    frame: 0,
  });

  const resetGame = useCallback(() => {
    stateRef.current = {
      birdY: HEIGHT / 2,
      birdVy: 0,
      pipes: [],
      score: 0,
      frame: 0,
    };
    setScore(0);
    setStatus('idle');
  }, []);

  const flap = useCallback(() => {
    if (paused) return;
    if (status === 'gameover') {
      resetGame();
      return;
    }
    if (status === 'idle') {
      setStatus('playing');
    }
    stateRef.current.birdVy = JUMP_VY;
    gameSounds.jump(soundEnabled);
  }, [paused, status, resetGame, soundEnabled]);

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.code === 'Space' || e.key === ' ') {
        e.preventDefault();
        flap();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [flap]);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    let rafId = 0;

    const draw = () => {
      const s = stateRef.current;
      // Background (Cream)
      ctx.fillStyle = '#F3E8CC';
      ctx.fillRect(0, 0, WIDTH, HEIGHT);

      // Ground strip
      ctx.fillStyle = '#19532B';
      ctx.fillRect(0, HEIGHT - 16, WIDTH, 16);

      // Pipes
      for (const p of s.pipes) {
        ctx.fillStyle = '#19532B';
        ctx.fillRect(p.x, 0, PIPE_W, p.topH);
        const bottomY = p.topH + PIPE_GAP;
        ctx.fillRect(p.x, bottomY, PIPE_W, HEIGHT - 16 - bottomY);
      }

      // Bird
      ctx.beginPath();
      ctx.arc(BIRD_X, s.birdY, BIRD_R, 0, Math.PI * 2);
      ctx.fillStyle = '#F59E0B';
      ctx.fill();
      ctx.lineWidth = 2;
      ctx.strokeStyle = '#19532B';
      ctx.stroke();

      // Eye
      ctx.beginPath();
      ctx.arc(BIRD_X + 4, s.birdY - 3, 2.2, 0, Math.PI * 2);
      ctx.fillStyle = '#10281A';
      ctx.fill();
    };

    const tick = () => {
      const s = stateRef.current;

      if (status === 'playing' && !paused) {
        s.frame += 1;
        s.birdVy += GRAVITY;
        s.birdY += s.birdVy;

        if (s.frame % 95 === 1) {
          const minTop = 44;
          const maxTop = HEIGHT - 16 - PIPE_GAP - 44;
          const topH = minTop + Math.floor(Math.random() * (maxTop - minTop));
          s.pipes.push({ x: WIDTH, topH, passed: false });
        }

        for (const p of s.pipes) {
          p.x -= PIPE_SPEED;
          if (!p.passed && p.x + PIPE_W < BIRD_X) {
            p.passed = true;
            s.score += 1;
            setScore(s.score);
            gameSounds.score(soundEnabled);
            if (s.score > best) {
              setBest(s.score);
              localStorage.setItem(BEST_KEY, String(s.score));
            }
          }
        }
        s.pipes = s.pipes.filter((p) => p.x + PIPE_W > -10);

        // Collision detection
        let hit = s.birdY - BIRD_R < 0 || s.birdY + BIRD_R > HEIGHT - 16;
        if (!hit) {
          for (const p of s.pipes) {
            if (BIRD_X + BIRD_R > p.x && BIRD_X - BIRD_R < p.x + PIPE_W) {
              if (s.birdY - BIRD_R < p.topH || s.birdY + BIRD_R > p.topH + PIPE_GAP) {
                hit = true;
                break;
              }
            }
          }
        }

        if (hit) {
          gameSounds.lose(soundEnabled);
          setStatus('gameover');
        }
      }

      draw();
      rafId = requestAnimationFrame(tick);
    };

    rafId = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(rafId);
  }, [status, paused, soundEnabled, best]);

  return (
    <div className="flex flex-col items-center gap-3 w-full max-w-sm mx-auto">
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
          onClick={() => {
            gameSounds.tap(soundEnabled);
            resetGame();
          }}
          className="btn-secondary min-h-[36px] px-3 text-xs gap-1.5"
        >
          <RotateCcw className="w-3.5 h-3.5" />
          Restart
        </button>
      </div>

      <div className="relative rounded-[8px] overflow-hidden border-2 border-forest/40 touch-none select-none">
        <canvas
          ref={canvasRef}
          width={WIDTH}
          height={HEIGHT}
          onClick={flap}
          className="block w-[300px] sm:w-[320px] h-auto cursor-pointer"
          aria-label="Flappy Mini game canvas. Tap or press Space to fly."
        />

        {status === 'idle' && (
          <button
            type="button"
            onClick={flap}
            className="absolute inset-0 bg-ink/20 flex flex-col items-center justify-center text-center p-4 cursor-pointer"
          >
            <div className="bg-card/95 border border-hairline rounded-[6px] px-4 py-3 space-y-1">
              <div className="font-display text-lg font-semibold text-ink">Tap or Press Space</div>
              <div className="text-xs text-muted">Fly through the gaps!</div>
            </div>
          </button>
        )}

        {status === 'gameover' && (
          <div className="absolute inset-0 bg-ink/45 flex flex-col items-center justify-center text-center p-4">
            <div className="bg-card border border-hairline rounded-[6px] p-4 space-y-3 w-56">
              <div className="font-display text-xl font-bold text-tomato">Game Over</div>
              <div className="text-sm text-ink tabular-nums">
                Score: <span className="font-semibold">{score}</span> · Best:{' '}
                <span className="font-semibold text-forest dark:text-sunshine">{best}</span>
              </div>
              <button
                type="button"
                onClick={() => {
                  gameSounds.tap(soundEnabled);
                  resetGame();
                }}
                className="btn-primary w-full min-h-[40px] text-sm"
              >
                Play Again
              </button>
            </div>
          </div>
        )}
      </div>
    </div>
  );
};
