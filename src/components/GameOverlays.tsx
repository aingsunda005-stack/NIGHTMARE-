import type { MatchSummary } from '../game/types';

interface PauseModalProps {
  onResume: () => void;
  onOpenSettings: () => void;
  onLeaveMatch: () => void;
}

export function PauseModal({ onResume, onOpenSettings, onLeaveMatch }: PauseModalProps) {
  return (
    <div className="fixed inset-0 z-40 bg-black/78 flex items-center justify-center p-4 pointer-events-auto">
      <div
        role="dialog"
        aria-label="Game Paused"
        className="w-full max-w-sm bg-[#0d1115] border border-[#263038] p-7 text-[#e8ecee] shadow-2xl"
      >
        <h2 className="font-display text-2xl tracking-[0.16em] text-white uppercase text-center">
          Match Paused
        </h2>
        <p className="mt-2 text-xs text-[#8d99a0] text-center">
          The Watcher keeps stalking in multiplayer sessions.
        </p>

        <div className="mt-6 flex flex-col gap-3">
          <button
            type="button"
            onClick={onResume}
            className="w-full py-3 px-4 bg-[#9e1b1b] hover:bg-[#b91c1c] text-white text-sm font-semibold tracking-wider uppercase cursor-pointer whitespace-nowrap"
          >
            Resume Match
          </button>
          <button
            type="button"
            onClick={onOpenSettings}
            className="w-full py-3 px-4 bg-[#171e24] hover:bg-[#202931] border border-[#2b3640] text-sm font-medium tracking-wider uppercase cursor-pointer whitespace-nowrap"
          >
            Settings
          </button>
          <button
            type="button"
            onClick={onLeaveMatch}
            className="w-full py-3 px-4 bg-[#11161b] hover:bg-[#1a2229] border border-[#263038] text-[#b4c0c7] text-sm font-medium tracking-wider uppercase cursor-pointer whitespace-nowrap"
          >
            Leave to Lobby
          </button>
        </div>
      </div>
    </div>
  );
}

interface MatchResultModalProps {
  summary: MatchSummary;
  onPlayAgain: () => void;
  onReturnLobby: () => void;
}

export function MatchResultModal({
  summary,
  onPlayAgain,
  onReturnLobby,
}: MatchResultModalProps) {
  const escaped = summary.outcome === 'escaped';
  const mins = Math.floor(summary.elapsedSeconds / 60);
  const secs = summary.elapsedSeconds % 60;
  const timeFmt = `${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`;

  return (
    <div className="fixed inset-0 z-40 bg-black/84 flex items-center justify-center p-4 pointer-events-auto">
      <div
        role="dialog"
        aria-label={escaped ? 'Escaped the Hospital' : 'Caught by The Watcher'}
        className="w-full max-w-md bg-[#0d1115] border border-[#2c353d] p-8 text-[#e8ecee] shadow-2xl"
      >
        <div
          className={`text-xs font-semibold tracking-[0.22em] uppercase text-center ${
            escaped ? 'text-[#5b9e82]' : 'text-[#cf3a3a]'
          }`}
        >
          {escaped ? 'Extraction Complete' : 'Signal Terminated'}
        </div>
        <h2 className="font-display mt-2 text-3xl tracking-[0.14em] text-white uppercase text-center">
          {escaped ? 'You Escaped' : 'Caught By The Watcher'}
        </h2>

        <div className="mt-6 grid grid-cols-2 gap-3 text-center">
          <div className="bg-[#13191f] border border-[#222b33] p-3">
            <div className="text-[11px] uppercase tracking-wider text-[#829199]">Time</div>
            <div className="mt-1 text-xl font-bold font-mono-tabular text-white">{timeFmt}</div>
          </div>
          <div className="bg-[#13191f] border border-[#222b33] p-3">
            <div className="text-[11px] uppercase tracking-wider text-[#829199]">Generator</div>
            <div className="mt-1 text-xl font-bold font-mono-tabular text-white">
              {summary.partsFound}/{summary.partsRequired}
            </div>
          </div>
          <div className="bg-[#13191f] border border-[#222b33] p-3">
            <div className="text-[11px] uppercase tracking-wider text-[#829199]">XP Earned</div>
            <div className="mt-1 text-xl font-bold font-mono-tabular text-[#d49b4b]">
              +{summary.xpEarned}
            </div>
          </div>
          <div className="bg-[#13191f] border border-[#222b33] p-3">
            <div className="text-[11px] uppercase tracking-wider text-[#829199]">Salvage Coins</div>
            <div className="mt-1 text-xl font-bold font-mono-tabular text-[#5b9e82]">
              +{summary.coinsEarned}
            </div>
          </div>
        </div>

        <div className="mt-7 flex flex-col sm:flex-row gap-3">
          <button
            type="button"
            data-start="true"
            onClick={onPlayAgain}
            className="flex-1 py-3 px-4 bg-[#9e1b1b] hover:bg-[#b91c1c] text-white text-sm font-semibold tracking-wider uppercase cursor-pointer whitespace-nowrap"
          >
            Play Again
          </button>
          <button
            type="button"
            onClick={onReturnLobby}
            className="flex-1 py-3 px-4 bg-[#171e24] hover:bg-[#202931] border border-[#2b3640] text-sm font-medium tracking-wider uppercase cursor-pointer whitespace-nowrap"
          >
            Return to Lobby
          </button>
        </div>
      </div>
    </div>
  );
}
