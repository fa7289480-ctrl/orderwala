import React, { useCallback, useEffect, useRef, useState } from 'react';
import { motion, useReducedMotion } from 'motion/react';
import { RotateCcw, Trophy } from 'lucide-react';
import { gameSounds } from './sound';

interface MemoryMatchGameProps {
  soundEnabled: boolean;
  paused: boolean;
}

interface CardItem {
  id: number;
  symbol: string;
  label: string;
  flipped: boolean;
  matched: boolean;
}

const SYMBOLS: { symbol: string; label: string }[] = [
  { symbol: '🍔', label: 'Burger' },
  { symbol: '🍕', label: 'Pizza' },
  { symbol: '🌮', label: 'Taco' },
  { symbol: '🍟', label: 'Fries' },
  { symbol: '🍣', label: 'Sushi' },
  { symbol: '🥗', label: 'Salad' },
  { symbol: '🍰', label: 'Cake' },
  { symbol: '☕', label: 'Coffee' },
];

function createDeck(): CardItem[] {
  const doubled = [...SYMBOLS, ...SYMBOLS].map((item, idx) => ({
    id: idx,
    symbol: item.symbol,
    label: item.label,
    flipped: false,
    matched: false,
  }));
  for (let i = doubled.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [doubled[i], doubled[j]] = [doubled[j], doubled[i]];
  }
  return doubled;
}

export const MemoryMatchGame: React.FC<MemoryMatchGameProps> = ({ soundEnabled, paused }) => {
  const reduced = useReducedMotion();
  const [cards, setCards] = useState<CardItem[]>(() => createDeck());
  const [selectedIds, setSelectedIds] = useState<number[]>([]);
  const [moves, setMoves] = useState(0);
  const [score, setScore] = useState(0);
  const [locked, setLocked] = useState(false);
  const timeoutRef = useRef<number | null>(null);

  const matchedCount = cards.filter((c) => c.matched).length;
  const isWon = matchedCount === cards.length;

  useEffect(() => {
    return () => {
      if (timeoutRef.current !== null) {
        window.clearTimeout(timeoutRef.current);
      }
    };
  }, []);

  const handleRestart = useCallback(() => {
    if (timeoutRef.current !== null) {
      window.clearTimeout(timeoutRef.current);
      timeoutRef.current = null;
    }
    gameSounds.tap(soundEnabled);
    setCards(createDeck());
    setSelectedIds([]);
    setMoves(0);
    setScore(0);
    setLocked(false);
  }, [soundEnabled]);

  const handleCardClick = (id: number) => {
    if (paused || locked || isWon) return;
    const target = cards.find((c) => c.id === id);
    if (!target || target.flipped || target.matched) return;

    gameSounds.tap(soundEnabled);
    const nextCards = cards.map((c) => (c.id === id ? { ...c, flipped: true } : c));
    const nextSelected = [...selectedIds, id];
    setCards(nextCards);
    setSelectedIds(nextSelected);

    if (nextSelected.length === 2) {
      setMoves((m) => m + 1);
      setLocked(true);
      const [firstId, secondId] = nextSelected;
      const first = nextCards.find((c) => c.id === firstId)!;
      const second = nextCards.find((c) => c.id === secondId)!;

      if (first.symbol === second.symbol) {
        const nextMatchedTotal = matchedCount + 2;
        setCards((prev) =>
          prev.map((c) => (c.id === firstId || c.id === secondId ? { ...c, matched: true } : c))
        );
        setScore((s) => s + 100);
        setSelectedIds([]);
        setLocked(false);
        if (nextMatchedTotal === cards.length) {
          gameSounds.win(soundEnabled);
        } else {
          gameSounds.match(soundEnabled);
        }
      } else {
        timeoutRef.current = window.setTimeout(() => {
          setCards((prev) =>
            prev.map((c) => (c.id === firstId || c.id === secondId ? { ...c, flipped: false } : c))
          );
          setSelectedIds([]);
          setLocked(false);
          timeoutRef.current = null;
        }, 650);
      }
    }
  };

  return (
    <div className="flex flex-col items-center gap-4 w-full max-w-md mx-auto">
      <div className="w-full flex items-center justify-between gap-2 bg-card border border-hairline rounded-[6px] px-4 py-2.5">
        <div className="flex items-center gap-4 text-sm">
          <div>
            <span className="text-muted">Moves:</span>{' '}
            <span className="font-semibold text-ink tabular-nums">{moves}</span>
          </div>
          <div>
            <span className="text-muted">Score:</span>{' '}
            <span className="font-semibold text-forest dark:text-sunshine tabular-nums">{score}</span>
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

      <div className="grid grid-cols-4 gap-2.5 w-full">
        {cards.map((card) => {
          const revealed = card.flipped || card.matched;
          return (
            <motion.button
              key={card.id}
              type="button"
              onClick={() => handleCardClick(card.id)}
              disabled={paused || revealed || locked}
              whileTap={reduced || revealed ? undefined : { scale: 0.94 }}
              animate={
                card.matched && !reduced
                  ? { scale: [1, 1.06, 1] }
                  : { scale: 1 }
              }
              transition={{ duration: reduced ? 0 : 0.2 }}
              aria-label={revealed ? card.label : 'Hidden card'}
              className={`aspect-square rounded-[6px] border text-2xl sm:text-3xl flex items-center justify-center select-none transition-colors focus-visible:outline-2 focus-visible:outline-forest ${
                card.matched
                  ? 'bg-forest/15 border-forest text-ink dark:bg-forest/30'
                  : revealed
                    ? 'bg-card border-forest/50 text-ink'
                    : 'bg-forest text-cream border-forest hover:bg-forest/90 cursor-pointer'
              }`}
            >
              {revealed ? (
                <span aria-hidden="true">{card.symbol}</span>
              ) : (
                <span className="text-xs font-semibold tracking-wider opacity-70">?</span>
              )}
            </motion.button>
          );
        })}
      </div>

      {isWon && (
        <motion.div
          initial={reduced ? false : { opacity: 0, scale: 0.95 }}
          animate={{ opacity: 1, scale: 1 }}
          className="w-full bg-forest/10 border border-forest rounded-[6px] p-4 text-center space-y-2"
        >
          <div className="inline-flex items-center gap-2 text-forest dark:text-sunshine font-semibold">
            <Trophy className="w-5 h-5" />
            <span>You matched all pairs in {moves} moves!</span>
          </div>
          <div>
            <button type="button" onClick={handleRestart} className="btn-primary px-5 min-h-[40px] text-sm">
              Play Again
            </button>
          </div>
        </motion.div>
      )}
    </div>
  );
};
