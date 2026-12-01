import { useEffect, useState } from 'react';

interface OpeningCinematicProps {
  onContinue: () => void;
}

export function OpeningCinematic({ onContinue }: OpeningCinematicProps) {
  const [fadeInBlack, setFadeInBlack] = useState(true);

  useEffect(() => {
    const t = window.setTimeout(() => setFadeInBlack(false), 320);
    return () => window.clearTimeout(t);
  }, []);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.code === 'Enter' || e.code === 'Space') {
        e.preventDefault();
        onContinue();
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [onContinue]);

  return (
    <div className="fixed inset-0 z-20 flex flex-col justify-between p-6 md:p-12 pointer-events-auto">
      {/* Initial dark curtain fade */}
      <div
        className={`fixed inset-0 bg-black transition-opacity duration-700 pointer-events-none ${
          fadeInBlack ? 'opacity-100' : 'opacity-0'
        }`}
      />

      {/* Top/Bottom atmospheric vignette scrim keeping center hospital facade visible */}
      <div className="fixed inset-0 bg-gradient-to-b from-black/60 via-transparent to-black/70 pointer-events-none" />

      <div className="relative z-10 flex items-center justify-between text-xs tracking-[0.22em] text-[#a7b6bd] uppercase">
        <span>St. Jude Memorial Asylum · Sector 04</span>
        <span className="font-mono-tabular">02:14 AM</span>
      </div>

      {/* Center-upper negative space title lockup */}
      <div className="relative z-10 my-auto flex flex-col items-center text-center max-w-3xl mx-auto">
        <svg
          viewBox="0 0 64 40"
          className="w-16 h-10 mb-4 text-[#dc2626] drop-shadow-[0_2px_10px_rgba(0,0,0,0.9)]"
          fill="none"
          aria-hidden="true"
        >
          <path
            d="M32 4C18 4 7 14 2 20c5 6 16 16 30 16s25-10 30-16C57 14 46 4 32 4Z"
            stroke="currentColor"
            strokeWidth="2"
          />
          <circle cx="32" cy="20" r="8" stroke="currentColor" strokeWidth="2" />
          <circle cx="32" cy="20" r="3" fill="currentColor" />
        </svg>

        <h1
          className="font-display glitch-title text-4xl sm:text-6xl md:text-7xl font-extrabold tracking-[0.14em] text-[#f4f7f8] uppercase drop-shadow-[0_4px_18px_rgba(0,0,0,0.95)]"
          style={{ textWrap: 'balance' }}
        >
          NIGHTMARE
        </h1>
        <p className="font-display mt-2 text-base sm:text-xl tracking-[0.38em] text-[#ef4444] uppercase drop-shadow-[0_2px_10px_rgba(0,0,0,0.95)]">
          THE ABANDONED
        </p>

        <button
          type="button"
          data-start="true"
          onClick={onContinue}
          className="mt-10 px-8 py-3.5 bg-[#9e1b1b] hover:bg-[#b91c1c] active:scale-[0.98] text-white font-semibold tracking-[0.2em] text-sm uppercase border border-[#ef4444]/50 shadow-[0_8px_28px_rgba(0,0,0,0.75)] transition-all cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-white whitespace-nowrap shrink-0"
        >
          TAP TO CONTINUE
        </button>
      </div>

      <div className="relative z-10 text-center text-xs text-[#b4c0c7] tracking-wider drop-shadow">
        WASD Move · Mouse Look · E Interact · F Flashlight · Shift Sprint · C Crouch
      </div>
    </div>
  );
}
