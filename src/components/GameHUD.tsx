import { useEffect, useRef, useState, type TouchEvent } from 'react';
import { Volume2, VolumeX, Pause, Flashlight, Radio } from 'lucide-react';
import type { HudSnapshot } from '../engine/HospitalScene';
import type { JumpscareEvent } from '../game/types';

interface GameHUDProps {
  hud: HudSnapshot;
  notice: string | null;
  jumpscare: JumpscareEvent | null;
  muted: boolean;
  showTouchControls: boolean;
  touchSensitivity: number;
  onToggleMute: () => void;
  onPause: () => void;
  onUseMedkit: () => void;
  onUseBattery: () => void;
  onUseRadio: () => void;
  onTouchAnalog: (x: number, y: number) => void;
  onTouchLook: (dx: number, dy: number) => void;
  onTouchJump: () => void;
  onTouchCrouch: () => void;
  onTouchInteract: () => void;
  onTouchFlashlight: () => void;
  onTouchSprint: (active: boolean) => void;
}

export function GameHUD({
  hud,
  notice,
  jumpscare,
  muted,
  showTouchControls,
  touchSensitivity,
  onToggleMute,
  onPause,
  onUseMedkit,
  onUseBattery,
  onUseRadio,
  onTouchAnalog,
  onTouchLook,
  onTouchJump,
  onTouchCrouch,
  onTouchInteract,
  onTouchFlashlight,
  onTouchSprint,
}: GameHUDProps) {
  const [ghostHp, setGhostHp] = useState(hud.hp);
  const [stickOffset, setStickOffset] = useState({ x: 0, y: 0 });
  const analogCenterRef = useRef<{ x: number; y: number } | null>(null);
  const lookTouchRef = useRef<{ id: number; x: number; y: number } | null>(null);

  useEffect(() => {
    const t = window.setTimeout(() => setGhostHp(hud.hp), 380);
    return () => window.clearTimeout(t);
  }, [hud.hp]);

  const mins = Math.floor(hud.elapsedSeconds / 60);
  const secs = hud.elapsedSeconds % 60;
  const timeStr = `${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`;

  const handleAnalogStart = (e: TouchEvent<HTMLDivElement>) => {
    const rect = e.currentTarget.getBoundingClientRect();
    analogCenterRef.current = { x: rect.left + rect.width / 2, y: rect.top + rect.height / 2 };
    updateAnalog(e.touches[0].clientX, e.touches[0].clientY);
  };

  const handleAnalogMove = (e: TouchEvent<HTMLDivElement>) => {
    if (!analogCenterRef.current || e.touches.length === 0) return;
    updateAnalog(e.touches[0].clientX, e.touches[0].clientY);
  };

  const handleAnalogEnd = () => {
    analogCenterRef.current = null;
    setStickOffset({ x: 0, y: 0 });
    onTouchAnalog(0, 0);
  };

  const updateAnalog = (cx: number, cy: number) => {
    const center = analogCenterRef.current;
    if (!center) return;
    const maxR = 42;
    let dx = cx - center.x;
    let dy = cy - center.y;
    const dist = Math.hypot(dx, dy);
    if (dist > maxR) {
      dx = (dx / dist) * maxR;
      dy = (dy / dist) * maxR;
    }
    setStickOffset({ x: dx, y: dy });
    // Atas (dy < 0) = maju (+1), Bawah (dy > 0) = mundur (-1)
    // Kiri (dx < 0) = kiri (-1), Kanan (dx > 0) = kanan (+1)
    onTouchAnalog(dx / maxR, -dy / maxR);
  };

  const handleLookStart = (e: TouchEvent<HTMLDivElement>) => {
    const touch = e.changedTouches[0];
    if (!touch) return;
    lookTouchRef.current = { id: touch.identifier, x: touch.clientX, y: touch.clientY };
  };

  const handleLookMove = (e: TouchEvent<HTMLDivElement>) => {
    const cur = lookTouchRef.current;
    if (!cur) return;
    for (let i = 0; i < e.changedTouches.length; i++) {
      const t = e.changedTouches[i];
      if (t.identifier === cur.id) {
        const dx = t.clientX - cur.x;
        const dy = t.clientY - cur.y;
        cur.x = t.clientX;
        cur.y = t.clientY;
        const mult = 0.0055 * touchSensitivity;
        onTouchLook(dx * mult, dy * mult);
        break;
      }
    }
  };

  const handleLookEnd = () => {
    lookTouchRef.current = null;
  };

  return (
    <div className="fixed inset-0 z-30 pointer-events-none">
      {/* Low Health Red Peripheral Vignette */}
      {hud.hp <= 45 && (
        <div
          className="fixed inset-0 pointer-events-none transition-opacity duration-300"
          style={{
            boxShadow: `inset 0 0 ${hud.hp <= 25 ? '130px' : '85px'} rgba(158, 27, 27, ${
              hud.hp <= 25 ? 0.72 : 0.42
            })`,
          }}
        />
      )}

      {/* Dynamic Jumpscare Flash Overlay */}
      {jumpscare && (
        <div className="fixed inset-0 z-40 flex items-center justify-center bg-black/55 pointer-events-none">
          <div className="flex flex-col items-center text-center px-6">
            <svg viewBox="0 0 120 120" className="w-40 h-40 text-[#dc2626]" fill="none" aria-hidden="true">
              <ellipse cx="60" cy="60" rx="38" ry="48" stroke="currentColor" strokeWidth="3" fill="#090708" />
              <circle cx="44" cy="48" r="9" fill="#ef4444" />
              <circle cx="76" cy="48" r="9" fill="#ef4444" />
              <path d="M40 82 Q60 66 80 82" stroke="#ef4444" strokeWidth="4" />
            </svg>
            <p className="font-display mt-3 text-xl sm:text-2xl tracking-[0.2em] text-[#f87171] uppercase">
              {jumpscare.message}
            </p>
          </div>
        </div>
      )}

      {/* Center Reticle */}
      <div
        className="fixed left-1/2 top-1/2 -translate-x-1/2 -translate-y-1/2 w-1.5 h-1.5 rounded-full bg-white/70"
        aria-hidden="true"
      />

      {/* Top-Left Vitals & Zone Cluster */}
      <div className="fixed top-3 left-3 sm:top-5 sm:left-5 flex flex-col gap-1.5 w-48 sm:w-60 bg-[#080b0e]/78 border border-[#222b33] p-2.5 sm:p-3">
        <div className="text-[11px] uppercase tracking-[0.14em] text-[#9aa8af] truncate">
          {hud.zoneLabel}
        </div>

        {/* HP Bar with trailing ghost */}
        <div>
          <div className="flex justify-between text-[11px] font-mono-tabular mb-1">
            <span className="text-[#c5d0d6]">HP</span>
            <span className="text-white font-semibold">{hud.hp}</span>
          </div>
          <div className="relative h-2 bg-[#161c21] overflow-hidden">
            <div
              className="absolute inset-y-0 left-0 bg-[#ef4444]/40 transition-all duration-300"
              style={{ width: `${ghostHp}%` }}
            />
            <div
              className="relative h-full bg-[#9e1b1b] transition-all duration-100"
              style={{ width: `${hud.hp}%` }}
            />
          </div>
        </div>

        {/* Stamina + Battery */}
        <div className="grid grid-cols-2 gap-2 pt-0.5">
          <div>
            <div className="flex justify-between text-[10px] font-mono-tabular text-[#8d99a0] mb-0.5">
              <span>STM</span>
              <span>{hud.stamina}%</span>
            </div>
            <div className="h-1.5 bg-[#161c21]">
              <div className="h-full bg-[#5b9e82]" style={{ width: `${hud.stamina}%` }} />
            </div>
          </div>
          <div>
            <div className="flex justify-between text-[10px] font-mono-tabular text-[#8d99a0] mb-0.5">
              <span>LIGHT {hud.flashlightOn ? 'ON' : 'OFF'}</span>
              <span>{hud.battery}%</span>
            </div>
            <div className="h-1.5 bg-[#161c21]">
              <div className="h-full bg-[#d49b4b]" style={{ width: `${hud.battery}%` }} />
            </div>
          </div>
        </div>
      </div>

      {/* Top-Right Objective & Utility Controls */}
      <div className="fixed top-3 right-3 sm:top-5 sm:right-5 flex items-start gap-2 pointer-events-auto">
        <div className="bg-[#080b0e]/78 border border-[#222b33] px-3 py-2 text-right">
          <div className="text-[10px] uppercase tracking-[0.16em] text-[#8d99a0]">Objective</div>
          <div className="text-xs sm:text-sm font-semibold text-[#eef2f3] font-mono-tabular">
            {hud.exitUnlocked
              ? 'Escape: Forest Gate Open'
              : `Generator: ${hud.partsInstalled}/${hud.partsRequired} (Bag: ${hud.partsInBag})`}
          </div>
          <div className="text-[11px] font-mono-tabular text-[#829199] mt-0.5">
            {timeStr} · Clues {hud.cluesFound}
          </div>
        </div>

        <button
          type="button"
          tabIndex={-1}
          aria-label={muted ? 'Unmute Audio' : 'Mute Audio'}
          onClick={(e) => {
            e.currentTarget.blur();
            onToggleMute();
          }}
          className="p-2.5 bg-[#080b0e]/85 hover:bg-[#171e24] border border-[#222b33] text-[#d5dde0] cursor-pointer"
        >
          {muted ? <VolumeX className="w-4 h-4" /> : <Volume2 className="w-4 h-4" />}
        </button>

        <button
          type="button"
          tabIndex={-1}
          aria-label="Pause Match"
          onClick={(e) => {
            e.currentTarget.blur();
            onPause();
          }}
          className="p-2.5 bg-[#080b0e]/85 hover:bg-[#171e24] border border-[#222b33] text-[#d5dde0] cursor-pointer"
        >
          <Pause className="w-4 h-4" />
        </button>
      </div>

      {/* Center Notice & Interaction Prompt */}
      <div className="fixed top-20 left-1/2 -translate-x-1/2 flex flex-col items-center gap-2 max-w-md px-4 text-center">
        {notice && (
          <div className="bg-[#0d1115]/92 border border-[#3a2626] px-4 py-2 text-xs sm:text-sm text-[#f3d4d4]">
            {notice}
          </div>
        )}
      </div>

      {hud.interactPrompt && (
        <div className="fixed bottom-24 left-1/2 -translate-x-1/2 bg-[#0b0e12]/90 border border-[#d49b4b]/60 px-4 py-2 text-xs sm:text-sm font-medium text-[#f5e7cb] whitespace-nowrap">
          {hud.interactPrompt}
        </div>
      )}

      {/* Bottom Quick Slots */}
      <div className="fixed bottom-3 left-1/2 -translate-x-1/2 flex items-center gap-2 pointer-events-auto">
        <button
          type="button"
          tabIndex={-1}
          onClick={onUseMedkit}
          className="px-3 py-1.5 bg-[#080b0e]/85 hover:bg-[#171e24] border border-[#222b33] text-[11px] font-mono-tabular text-[#e8ecee] cursor-pointer whitespace-nowrap"
        >
          [1] Medkit: {hud.medkits}
        </button>
        <button
          type="button"
          tabIndex={-1}
          onClick={onUseBattery}
          className="px-3 py-1.5 bg-[#080b0e]/85 hover:bg-[#171e24] border border-[#222b33] text-[11px] font-mono-tabular text-[#e8ecee] cursor-pointer whitespace-nowrap"
        >
          [2] Cell: {hud.batteries}
        </button>
        {hud.hasRadio && (
          <button
            type="button"
            tabIndex={-1}
            onClick={onUseRadio}
            className="flex items-center gap-1 px-3 py-1.5 bg-[#080b0e]/85 hover:bg-[#171e24] border border-[#222b33] text-[11px] font-mono-tabular text-[#5b9e82] cursor-pointer whitespace-nowrap"
          >
            <Radio className="w-3 h-3" aria-hidden="true" />
            [Q] Scan
          </button>
        )}
      </div>

      {/* Android Landscape Touch Controls */}
      {showTouchControls && (
        <>
          {/* Right half touch-swipe camera look area */}
          <div
            onTouchStart={handleLookStart}
            onTouchMove={handleLookMove}
            onTouchEnd={handleLookEnd}
            onTouchCancel={handleLookEnd}
            className="fixed top-16 right-0 w-1/2 bottom-36 pointer-events-auto"
            aria-label="Touch Camera Look Area"
          />

          {/* Left Virtual Analog Stick */}
          <div
            onTouchStart={handleAnalogStart}
            onTouchMove={handleAnalogMove}
            onTouchEnd={handleAnalogEnd}
            onTouchCancel={handleAnalogEnd}
            className="fixed bottom-5 left-5 w-28 h-28 rounded-full bg-[#0c1014]/65 border border-[#475569]/60 flex items-center justify-center pointer-events-auto"
            aria-label="Movement Analog Stick"
          >
            <div
              className="w-11 h-11 rounded-full bg-[#9e1b1b]/85 border border-white/40"
              style={{
                transform: `translate(${stickOffset.x}px, ${stickOffset.y}px)`,
              }}
            />
          </div>

          {/* Right Thumb Action Buttons */}
          <div className="fixed bottom-4 right-4 grid grid-cols-3 gap-1.5 pointer-events-auto">
            <button
              type="button"
              onTouchStart={(e) => { e.preventDefault(); onTouchSprint(true); }}
              onTouchEnd={() => onTouchSprint(false)}
              className="w-12 h-11 bg-[#11161b]/85 border border-[#334155] text-[10px] font-semibold uppercase text-[#e8ecee]"
            >
              SPRINT
            </button>
            <button
              type="button"
              onClick={onTouchJump}
              className="w-12 h-11 bg-[#11161b]/85 border border-[#334155] text-[10px] font-semibold uppercase text-[#e8ecee]"
            >
              JUMP
            </button>
            <button
              type="button"
              onClick={onTouchFlashlight}
              aria-label="Toggle Flashlight"
              className="w-12 h-11 bg-[#11161b]/85 border border-[#d49b4b]/60 text-[10px] font-semibold uppercase text-[#d49b4b] flex items-center justify-center"
            >
              <Flashlight className="w-4 h-4" />
            </button>
            <button
              type="button"
              onClick={onTouchCrouch}
              className="w-12 h-11 bg-[#11161b]/85 border border-[#334155] text-[10px] font-semibold uppercase text-[#e8ecee]"
            >
              {hud.crouching ? 'STAND' : 'CROUCH'}
            </button>
            <button
              type="button"
              onClick={onTouchInteract}
              className="col-span-2 h-11 bg-[#9e1b1b]/90 border border-[#ef4444]/60 text-[11px] font-bold uppercase text-white"
            >
              INTERACT
            </button>
          </div>
        </>
      )}
    </div>
  );
}
