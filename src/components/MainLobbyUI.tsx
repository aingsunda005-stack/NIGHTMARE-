import {
  CalendarCheck,
  Newspaper,
  Settings,
  ShoppingBag,
  User,
  Users,
} from 'lucide-react';
import type { RoomState, UserProfile } from '../game/types';
import type { ConnectionStatus } from '../services/multiplayer';

export type LobbyModalId =
  | null
  | 'multiplayer'
  | 'create_room'
  | 'join_room'
  | 'character'
  | 'inventory'
  | 'shop'
  | 'settings'
  | 'profile'
  | 'daily_reward'
  | 'news';

interface MainLobbyUIProps {
  profile: UserProfile;
  connectionStatus: ConnectionStatus;
  activeRoom: RoomState | null;
  canClaimDaily: boolean;
  onPlaySolo: () => void;
  onOpenModal: (modal: LobbyModalId) => void;
}

export function MainLobbyUI({
  profile,
  connectionStatus,
  activeRoom,
  canClaimDaily,
  onPlaySolo,
  onOpenModal,
}: MainLobbyUIProps) {
  return (
    <div className="fixed inset-0 z-20 flex flex-col justify-between p-4 sm:p-6 pointer-events-none">
      {/* Top Bar: Title Left · Utility Buttons Right */}
      <div className="flex items-center justify-between gap-4 pointer-events-auto">
        <div className="flex items-baseline gap-3">
          <span className="font-display text-lg sm:text-2xl font-bold tracking-[0.14em] text-[#eef2f3] uppercase">
            NIGHTMARE
          </span>
          <span className="hidden sm:inline text-xs tracking-[0.22em] text-[#9e1b1b] uppercase font-semibold">
            The Abandoned
          </span>
        </div>

        <div className="flex items-center gap-2 flex-wrap justify-end">
          <button
            type="button"
            onClick={() => onOpenModal('daily_reward')}
            className="flex items-center gap-1.5 px-3 py-2 bg-[#11161b]/92 hover:bg-[#1a2229] border border-[#2a343d] text-xs font-medium text-[#e8ecee] cursor-pointer whitespace-nowrap shrink-0"
          >
            <CalendarCheck className="w-3.5 h-3.5 text-[#d49b4b]" aria-hidden="true" />
            <span>DAILY REWARD{canClaimDaily ? ' (!)' : ''}</span>
          </button>

          <button
            type="button"
            onClick={() => onOpenModal('news')}
            className="flex items-center gap-1.5 px-3 py-2 bg-[#11161b]/92 hover:bg-[#1a2229] border border-[#2a343d] text-xs font-medium text-[#e8ecee] cursor-pointer whitespace-nowrap shrink-0"
          >
            <Newspaper className="w-3.5 h-3.5 text-[#8ea9c4]" aria-hidden="true" />
            <span>NEWS / EVENTS</span>
          </button>

          <button
            type="button"
            onClick={() => onOpenModal('settings')}
            className="flex items-center gap-1.5 px-3 py-2 bg-[#11161b]/92 hover:bg-[#1a2229] border border-[#2a343d] text-xs font-medium text-[#e8ecee] cursor-pointer whitespace-nowrap shrink-0"
          >
            <Settings className="w-3.5 h-3.5 text-[#9aa8af]" aria-hidden="true" />
            <span>SETTINGS</span>
          </button>

          <button
            type="button"
            onClick={() => onOpenModal('profile')}
            className="flex items-center gap-2 px-3 py-2 bg-[#11161b]/92 hover:bg-[#1a2229] border border-[#2a343d] text-xs font-medium text-[#e8ecee] cursor-pointer whitespace-nowrap shrink-0"
          >
            <User className="w-3.5 h-3.5 text-[#d49b4b]" aria-hidden="true" />
            <span>PROFILE</span>
            <span className="text-[#829199] font-mono-tabular">
              · {profile.username} · Lv.{profile.level}
            </span>
          </button>
        </div>
      </div>

      {/* Left Command Rail leaving Center-Right 3D Hospital Lobby unobstructed */}
      <div className="my-auto flex flex-col gap-2 w-56 sm:w-64 max-h-[68vh] overflow-y-auto pr-1 pointer-events-auto">
        <button
          type="button"
          data-start="true"
          onClick={onPlaySolo}
          className="w-full py-3 px-4 bg-[#9e1b1b] hover:bg-[#b91c1c] text-white text-left font-bold tracking-[0.16em] text-sm uppercase border border-[#ef4444]/40 cursor-pointer whitespace-nowrap"
        >
          PLAY
        </button>

        <button
          type="button"
          onClick={() => onOpenModal('multiplayer')}
          className="w-full py-2.5 px-4 bg-[#11161b]/92 hover:bg-[#1b232a] text-[#e8ecee] text-left font-semibold tracking-[0.12em] text-xs uppercase border border-[#2a343d] flex items-center justify-between cursor-pointer whitespace-nowrap"
        >
          <span className="flex items-center gap-2">
            <Users className="w-3.5 h-3.5 text-[#5b9e82]" aria-hidden="true" />
            MULTIPLAYER
          </span>
          <span className="text-[10px] font-mono-tabular text-[#829199]">
            {activeRoom ? activeRoom.roomId : connectionStatus === 'connected' ? 'ONLINE' : 'OFFLINE'}
          </span>
        </button>

        <div className="grid grid-cols-2 gap-2">
          <button
            type="button"
            onClick={() => onOpenModal('create_room')}
            className="py-2.5 px-3 bg-[#11161b]/92 hover:bg-[#1b232a] text-[#e8ecee] text-center font-semibold tracking-wider text-[11px] uppercase border border-[#2a343d] cursor-pointer whitespace-nowrap"
          >
            CREATE ROOM
          </button>
          <button
            type="button"
            onClick={() => onOpenModal('join_room')}
            className="py-2.5 px-3 bg-[#11161b]/92 hover:bg-[#1b232a] text-[#e8ecee] text-center font-semibold tracking-wider text-[11px] uppercase border border-[#2a343d] cursor-pointer whitespace-nowrap"
          >
            JOIN ROOM
          </button>
        </div>

        <div className="h-px bg-[#263038] my-1" />

        <button
          type="button"
          onClick={() => onOpenModal('character')}
          className="w-full py-2.5 px-4 bg-[#0d1115]/90 hover:bg-[#182026] text-[#d5dde0] text-left font-medium tracking-[0.12em] text-xs uppercase border border-[#222a32] cursor-pointer whitespace-nowrap"
        >
          CHARACTER
        </button>

        <button
          type="button"
          onClick={() => onOpenModal('inventory')}
          className="w-full py-2.5 px-4 bg-[#0d1115]/90 hover:bg-[#182026] text-[#d5dde0] text-left font-medium tracking-[0.12em] text-xs uppercase border border-[#222a32] cursor-pointer whitespace-nowrap"
        >
          INVENTORY
        </button>

        <button
          type="button"
          onClick={() => onOpenModal('shop')}
          className="w-full py-2.5 px-4 bg-[#0d1115]/90 hover:bg-[#182026] text-[#d5dde0] text-left font-medium tracking-[0.12em] text-xs uppercase border border-[#222a32] flex items-center justify-between cursor-pointer whitespace-nowrap"
        >
          <span className="flex items-center gap-2">
            <ShoppingBag className="w-3.5 h-3.5 text-[#d49b4b]" aria-hidden="true" />
            SHOP
          </span>
          <span className="font-mono-tabular text-[11px] text-[#d49b4b]">
            {profile.coins} CR
          </span>
        </button>
      </div>

      {/* Bottom status line */}
      <div className="flex items-center justify-between text-xs text-[#cbd5e1] bg-[#080b0e]/72 border border-[#1f2830] px-3.5 py-2 pointer-events-none">
        <span>
          ID: <span className="font-mono-tabular text-white">{profile.uid.slice(0, 10)}</span>
          {' · '}
          {profile.isGuest ? 'Guest Survivor' : 'Verified Account'}
        </span>
        <span className="hidden sm:inline">
          Escapes: <span className="font-mono-tabular text-white">{profile.escapes}</span>
          {' · '}
          Matches: <span className="font-mono-tabular text-white">{profile.matchesPlayed}</span>
        </span>
      </div>
    </div>
  );
}
