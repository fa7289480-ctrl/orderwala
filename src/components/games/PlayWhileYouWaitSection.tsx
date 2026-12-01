import React, { useEffect, useState } from 'react';
import { createPortal } from 'react-dom';
import { AnimatePresence, motion, useReducedMotion } from 'motion/react';
import {
  ArrowLeft,
  Gamepad2,
  Pause,
  Play,
  Sparkles,
  Volume2,
  VolumeX,
  X,
} from 'lucide-react';
import { EASE_OUT } from '../shared/MotionPrimitives';
import type { Order, Restaurant } from '../../types/models';
import { MemoryMatchGame } from './MemoryMatchGame';
import { Game2048 } from './Game2048';
import { TicTacToeGame } from './TicTacToeGame';
import { ReactionTestGame } from './ReactionTestGame';
import { FlappyMiniGame } from './FlappyMiniGame';

type GameId = 'memory' | '2048' | 'tictactoe' | 'reaction' | 'flappy';

interface GameMeta {
  id: GameId;
  title: string;
  description: string;
  badge: string;
  pausable: boolean;
}

const GAMES: GameMeta[] = [
  {
    id: 'memory',
    title: 'Memory Match',
    description: 'Flip cards and match all 8 delicious food pairs in as few moves as possible.',
    badge: 'Puzzle',
    pausable: true,
  },
  {
    id: '2048',
    title: '2048',
    description: 'Swipe or use arrow keys to merge matching tiles and reach 2048.',
    badge: 'Strategy',
    pausable: true,
  },
  {
    id: 'tictactoe',
    title: 'Tic-Tac-Toe',
    description: 'Challenge the CPU across Easy, Medium, or Hard difficulty.',
    badge: 'Classic',
    pausable: true,
  },
  {
    id: 'reaction',
    title: 'Reaction Test',
    description: 'Wait for the green signal and tap as fast as you can.',
    badge: 'Speed',
    pausable: true,
  },
  {
    id: 'flappy',
    title: 'Flappy Mini',
    description: 'Tap or press Space to fly through obstacles and set a high score.',
    badge: 'Arcade',
    pausable: true,
  },
];

interface PlayWhileYouWaitSectionProps {
  order: Order;
  restaurant: Restaurant | null;
}

function formatStatusLabel(status: Order['status']): string {
  switch (status) {
    case 'preparing':
      return 'Preparing';
    case 'ready':
      return 'Ready for Pickup / Serving';
    case 'served':
      return 'Served';
    case 'completed':
      return 'Completed';
    case 'cancelled':
      return 'Cancelled';
    default:
      return status;
  }
}

export const PlayWhileYouWaitSection: React.FC<PlayWhileYouWaitSectionProps> = ({
  order,
  restaurant,
}) => {
  const reduced = useReducedMotion();
  const [centerOpen, setCenterOpen] = useState(false);
  const [activeGame, setActiveGame] = useState<GameId | null>(null);
  const [soundEnabled, setSoundEnabled] = useState(true);
  const [paused, setPaused] = useState(false);

  const isReady = order.status === 'ready';
  const isTerminal =
    order.status === 'served' || order.status === 'completed' || order.status === 'cancelled';

  // Auto-pause when order becomes READY or terminal
  useEffect(() => {
    if (centerOpen && (isReady || isTerminal)) {
      setPaused(true);
    }
  }, [centerOpen, isReady, isTerminal]);

  // Close on Escape
  useEffect(() => {
    if (!centerOpen) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setCenterOpen(false);
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [centerOpen]);

  const prepMinutes = restaurant?.targetPrepTimeMin;
  const hasValidPrepTime = typeof prepMinutes === 'number' && prepMinutes > 0;

  const activeMeta = GAMES.find((g) => g.id === activeGame) || null;

  const handleViewOrder = () => {
    setCenterOpen(false);
    setActiveGame(null);
    setPaused(false);
    window.scrollTo({ top: 0, behavior: reduced ? 'auto' : 'smooth' });
  };

  return (
    <>
      <motion.section
        initial={reduced ? false : { opacity: 0, y: 8 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: reduced ? 0 : 0.22, ease: EASE_OUT }}
        className="bg-card border border-hairline rounded-[6px] p-4 sm:p-5 space-y-3"
      >
        <div className="flex items-start justify-between gap-3">
          <div className="space-y-1">
            <h2 className="font-display text-lg font-semibold text-ink flex items-center gap-2">
              <span aria-hidden="true">🎮</span>
              <span>Play While You Wait</span>
            </h2>
            <p className="text-sm text-ink">
              {order.status === 'ready'
                ? 'Your order is ready!'
                : order.status === 'cancelled'
                  ? 'This order was cancelled.'
                  : order.status === 'served' || order.status === 'completed'
                    ? 'Enjoy your meal!'
                    : 'Your delicious food is being prepared!'}
            </p>
          </div>
          <span className="shrink-0 text-xs font-medium px-2.5 py-1 rounded-[4px] bg-cream border border-hairline text-ink">
            {formatStatusLabel(order.status)}
          </span>
        </div>

        <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-muted bg-cream/70 border border-hairline rounded-[6px] px-3 py-2">
          <div>
            <span className="font-medium text-ink">{restaurant?.name || 'Restaurant'}</span>
            {' · '}
            <span className="tabular-nums">Order #{order.orderNumber}</span>
          </div>
          <div className="tabular-nums">
            {hasValidPrepTime
              ? `Estimated waiting time: ${prepMinutes} minutes`
              : "We'll notify you as soon as your order is ready."}
          </div>
        </div>

        <button
          type="button"
          onClick={() => {
            setPaused(false);
            setCenterOpen(true);
          }}
          className="btn-primary w-full min-h-[44px] gap-2 text-sm"
        >
          <Gamepad2 className="w-4 h-4" />
          <span>Play Games</span>
        </button>
      </motion.section>

      {typeof document !== 'undefined' &&
        createPortal(
          <AnimatePresence>
            {centerOpen && (
              <motion.div
                initial={reduced ? false : { opacity: 0 }}
                animate={{ opacity: 1 }}
                exit={reduced ? undefined : { opacity: 0 }}
                transition={{ duration: reduced ? 0 : 0.18 }}
                role="dialog"
                aria-modal="true"
                aria-label="Play While You Wait Game Center"
                className="fixed inset-0 z-[70] bg-cream text-ink flex flex-col overflow-hidden"
              >
                {/* Top Bar */}
                <header className="bg-card border-b border-hairline px-4 py-3 flex items-center justify-between gap-2 shrink-0">
                  <div className="flex items-center gap-2 min-w-0">
                    <button
                      type="button"
                      onClick={() => {
                        if (activeGame) {
                          setActiveGame(null);
                          setPaused(false);
                        } else {
                          setCenterOpen(false);
                        }
                      }}
                      aria-label={activeGame ? 'Back to games list' : 'Back to order'}
                      className="btn-secondary min-h-[40px] min-w-[40px] px-2.5 gap-1.5 text-xs"
                    >
                      <ArrowLeft className="w-4 h-4" />
                      <span className="hidden sm:inline">{activeGame ? 'Games' : 'Back'}</span>
                    </button>
                    <div className="min-w-0">
                      <div className="font-display font-semibold text-base truncate">
                        {activeMeta ? activeMeta.title : '🎮 Play While You Wait'}
                      </div>
                      <div className="text-xs text-muted truncate tabular-nums">
                        {restaurant?.name || 'OrderWala'} · #{order.orderNumber} ·{' '}
                        <span className="font-medium text-forest dark:text-sunshine">
                          {formatStatusLabel(order.status)}
                        </span>
                      </div>
                    </div>
                  </div>

                  <div className="flex items-center gap-1.5 shrink-0">
                    {activeMeta?.pausable && !isReady && !isTerminal && (
                      <button
                        type="button"
                        onClick={() => setPaused((p) => !p)}
                        aria-label={paused ? 'Resume game' : 'Pause game'}
                        className="btn-secondary min-h-[40px] min-w-[40px] px-2.5 gap-1 text-xs"
                      >
                        {paused ? <Play className="w-4 h-4" /> : <Pause className="w-4 h-4" />}
                        <span className="hidden sm:inline">{paused ? 'Resume' : 'Pause'}</span>
                      </button>
                    )}
                    <button
                      type="button"
                      onClick={() => setSoundEnabled((s) => !s)}
                      aria-label={soundEnabled ? 'Mute sound' : 'Enable sound'}
                      className="btn-secondary min-h-[40px] min-w-[40px] px-0"
                    >
                      {soundEnabled ? <Volume2 className="w-4 h-4" /> : <VolumeX className="w-4 h-4" />}
                    </button>
                    <button
                      type="button"
                      onClick={() => setCenterOpen(false)}
                      aria-label="Close game center"
                      className="btn-secondary min-h-[40px] min-w-[40px] px-0"
                    >
                      <X className="w-4 h-4" />
                    </button>
                  </div>
                </header>

                {/* Prominent READY / Terminal Notification */}
                {(isReady || isTerminal) && (
                  <div
                    role="status"
                    className={`px-4 py-3 border-b flex flex-wrap items-center justify-between gap-3 shrink-0 ${
                      order.status === 'cancelled'
                        ? 'bg-tomato/15 border-tomato/40 text-ink'
                        : 'bg-forest text-cream border-forest'
                    }`}
                  >
                    <div className="font-semibold text-sm sm:text-base">
                      {isReady
                        ? '🎉 Your order is ready!'
                        : order.status === 'cancelled'
                          ? 'Your order has been cancelled.'
                          : `Order status: ${formatStatusLabel(order.status)}`}
                    </div>
                    <button
                      type="button"
                      onClick={handleViewOrder}
                      className="px-4 min-h-[38px] rounded-[6px] bg-cream text-forest font-semibold text-xs hover:bg-cream/90 transition-colors"
                    >
                      View Order
                    </button>
                  </div>
                )}

                {/* Main Content */}
                <div className="flex-1 overflow-y-auto p-4 sm:p-6">
                  {!activeGame ? (
                    <div className="max-w-3xl mx-auto space-y-4">
                      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3.5">
                        {GAMES.map((g) => (
                          <motion.div
                            key={g.id}
                            whileHover={reduced ? undefined : { y: -2 }}
                            className="bg-card border border-hairline rounded-[6px] p-4 flex flex-col justify-between gap-3"
                          >
                            <div className="space-y-1.5">
                              <div className="flex items-center justify-between gap-2">
                                <h3 className="font-display font-semibold text-base text-ink">
                                  {g.title}
                                </h3>
                                <span className="text-[11px] font-medium px-2 py-0.5 rounded-[4px] bg-cream border border-hairline text-muted">
                                  {g.badge}
                                </span>
                              </div>
                              <p className="text-xs text-muted leading-relaxed">{g.description}</p>
                            </div>
                            <button
                              type="button"
                              onClick={() => {
                                setPaused(false);
                                setActiveGame(g.id);
                              }}
                              className="btn-primary w-full min-h-[40px] text-xs gap-1.5"
                            >
                              <Sparkles className="w-3.5 h-3.5" />
                              Play {g.title}
                            </button>
                          </motion.div>
                        ))}
                      </div>
                    </div>
                  ) : (
                    <div className="relative max-w-xl mx-auto">
                      {paused && !isReady && !isTerminal && (
                        <div className="mb-4 bg-card border border-hairline rounded-[6px] p-3 flex items-center justify-between gap-2">
                          <span className="text-sm font-medium text-ink">Game Paused</span>
                          <button
                            type="button"
                            onClick={() => setPaused(false)}
                            className="btn-primary min-h-[36px] px-4 text-xs gap-1.5"
                          >
                            <Play className="w-3.5 h-3.5" />
                            Resume
                          </button>
                        </div>
                      )}

                      {activeGame === 'memory' && (
                        <MemoryMatchGame soundEnabled={soundEnabled} paused={paused} />
                      )}
                      {activeGame === '2048' && (
                        <Game2048 soundEnabled={soundEnabled} paused={paused} />
                      )}
                      {activeGame === 'tictactoe' && (
                        <TicTacToeGame soundEnabled={soundEnabled} paused={paused} />
                      )}
                      {activeGame === 'reaction' && (
                        <ReactionTestGame soundEnabled={soundEnabled} paused={paused} />
                      )}
                      {activeGame === 'flappy' && (
                        <FlappyMiniGame soundEnabled={soundEnabled} paused={paused} />
                      )}
                    </div>
                  )}
                </div>
              </motion.div>
            )}
          </AnimatePresence>,
          document.body
        )}
    </>
  );
};
