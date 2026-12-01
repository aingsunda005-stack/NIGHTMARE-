import { useState } from 'react';
import { Copy, Check, X } from 'lucide-react';
import { AVATAR_OPTIONS, CHARACTER_SKINS, NEWS_EVENTS } from '../game/catalog';
import { xpForNextLevel } from '../game/rules';
import type { GameSettings, GraphicsQuality, RoomState, RoomSummary, UserProfile } from '../game/types';
import type { ConnectionStatus } from '../services/multiplayer';
import type { LobbyModalId } from './MainLobbyUI';

interface LobbyModalsProps {
  modal: LobbyModalId;
  profile: UserProfile;
  settings: GameSettings;
  connectionStatus: ConnectionStatus;
  connectionError: string | null;
  rooms: RoomSummary[];
  activeRoom: RoomState | null;
  localPlayerId: string | null;
  canClaimDaily: boolean;
  onClose: () => void;
  onUpdateProfile: (next: UserProfile) => void;
  onUpdateSettings: (next: GameSettings) => void;
  onGoogleLogin: () => Promise<void>;
  onEmailLogin: (email: string, password: string) => Promise<void>;
  onEmailRegister: (email: string, password: string, username: string) => Promise<void>;
  onGuestLogin: () => Promise<void>;
  onLogout: () => Promise<void>;
  onCreateRoom: (name: string, isPrivate: boolean) => Promise<string | null>;
  onJoinRoom: (roomId: string) => Promise<string | null>;
  onToggleReady: (ready: boolean) => void;
  onLeaveRoom: () => void;
  onStartMultiplayerMatch: () => Promise<string | null>;
  onStartOfflinePractice: () => void;
  onReconnectServer: () => void;
  onClaimDaily: () => void;
  onBuySkin: (skinId: string, price: number) => string | null;
}

export function LobbyModals(props: LobbyModalsProps) {
  const { modal, profile, settings, activeRoom, onClose } = props;
  if (!modal) return null;

  return (
    <div className="fixed inset-0 z-30 bg-black/72 flex items-center justify-center p-4 pointer-events-auto">
      <div
        role="dialog"
        aria-label={modal.replace('_', ' ')}
        className="w-full max-w-2xl max-h-[88vh] overflow-y-auto bg-[#0c1014] border border-[#2a343d] p-6 text-[#e8ecee] shadow-2xl"
      >
        <div className="flex items-center justify-between border-b border-[#222b33] pb-3 mb-5">
          <h2 className="font-display text-xl tracking-[0.14em] text-white uppercase">
            {modal === 'create_room'
              ? 'Create Room'
              : modal === 'join_room'
              ? 'Join Room'
              : modal === 'daily_reward'
              ? 'Daily Reward'
              : modal === 'news'
              ? 'News & Events'
              : modal.toUpperCase()}
          </h2>
          <button
            type="button"
            aria-label="Close Dialog"
            onClick={onClose}
            className="p-1.5 text-[#9aa8af] hover:text-white cursor-pointer"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {(modal === 'multiplayer' || modal === 'create_room' || modal === 'join_room') && (
          <MultiplayerPanel {...props} initialTab={modal} />
        )}
        {modal === 'profile' && <ProfilePanel {...props} />}
        {modal === 'character' && <CharacterPanel {...props} />}
        {modal === 'inventory' && <InventoryPanel profile={profile} />}
        {modal === 'shop' && <ShopPanel profile={profile} onBuySkin={props.onBuySkin} onEquip={(id) => props.onUpdateProfile({ ...profile, characterId: id })} />}
        {modal === 'settings' && <SettingsPanel settings={settings} onUpdateSettings={props.onUpdateSettings} onReconnect={props.onReconnectServer} />}
        {modal === 'daily_reward' && <DailyPanel canClaim={props.canClaimDaily} onClaim={props.onClaimDaily} coins={profile.coins} />}
        {modal === 'news' && <NewsPanel />}
      </div>
    </div>
  );
}

function MultiplayerPanel(
  props: LobbyModalsProps & { initialTab: 'multiplayer' | 'create_room' | 'join_room' }
) {
  const {
    connectionStatus,
    connectionError,
    rooms,
    activeRoom,
    localPlayerId,
    onCreateRoom,
    onJoinRoom,
    onToggleReady,
    onLeaveRoom,
    onStartMultiplayerMatch,
    onStartOfflinePractice,
    onReconnectServer,
  } = props;

  const [tab, setTab] = useState<'browse' | 'create' | 'join'>(
    props.initialTab === 'create_room'
      ? 'create'
      : props.initialTab === 'join_room'
      ? 'join'
      : 'browse'
  );
  const [roomName, setRoomName] = useState(`${props.profile.username}'s Ward`);
  const [isPrivate, setIsPrivate] = useState(false);
  const [joinCode, setJoinCode] = useState('');
  const [feedback, setFeedback] = useState<string | null>(null);
  const [copied, setCopied] = useState(false);

  if (activeRoom) {
    const localPlayer = activeRoom.players.find((p) => p.id === localPlayerId);
    const isHost = activeRoom.hostId === localPlayerId;
    const allReady = activeRoom.players.every((p) => p.ready || p.isHost);
    const inviteUrl = `${window.location.origin}${window.location.pathname}?room=${activeRoom.roomId}`;

    const copyInvite = () => {
      void navigator.clipboard?.writeText(inviteUrl);
      setCopied(true);
      setTimeout(() => setCopied(false), 1800);
    };

    return (
      <div className="space-y-5">
        <div className="flex flex-wrap items-center justify-between gap-3 bg-[#12181d] border border-[#242e37] p-4">
          <div>
            <div className="text-xs uppercase tracking-wider text-[#8d99a0]">
              {activeRoom.isPrivate ? 'Private Ward' : 'Public Ward'} · Room ID
            </div>
            <div className="text-2xl font-bold font-mono-tabular text-white tracking-widest">
              {activeRoom.roomId}
            </div>
          </div>

          <button
            type="button"
            onClick={copyInvite}
            className="flex items-center gap-2 px-3.5 py-2 bg-[#1a2229] hover:bg-[#232e37] border border-[#323f4b] text-xs font-medium text-[#e8ecee] cursor-pointer"
          >
            {copied ? <Check className="w-3.5 h-3.5 text-[#5b9e82]" /> : <Copy className="w-3.5 h-3.5" />}
            <span>{copied ? 'Invite Link Copied' : 'Invite Friend'}</span>
          </button>
        </div>

        <div>
          <div className="text-xs uppercase tracking-wider text-[#8d99a0] mb-2">
            Survivors ({activeRoom.players.length}/{activeRoom.maxPlayers})
          </div>
          <div className="space-y-2">
            {activeRoom.players.map((p) => (
              <div
                key={p.id}
                className="flex items-center justify-between bg-[#12181d] border border-[#222b33] px-4 py-2.5 text-sm"
              >
                <div>
                  <span className="font-semibold text-white">{p.username}</span>
                  <span className="text-xs text-[#829199] ml-2">
                    {p.isHost ? 'Host' : 'Survivor'}
                  </span>
                </div>
                <span
                  className={`text-xs font-semibold uppercase tracking-wider ${
                    p.ready || p.isHost ? 'text-[#5b9e82]' : 'text-[#d49b4b]'
                  }`}
                >
                  {p.isHost ? 'Host Ready' : p.ready ? 'Ready' : 'Not Ready'}
                </span>
              </div>
            ))}
          </div>
        </div>

        {feedback && <p className="text-xs text-[#f87171]">{feedback}</p>}

        <div className="flex flex-wrap gap-3 pt-2">
          {!isHost && localPlayer && (
            <button
              type="button"
              onClick={() => onToggleReady(!localPlayer.ready)}
              className="flex-1 py-3 px-4 bg-[#224136] hover:bg-[#2c5345] text-white text-xs font-semibold uppercase tracking-wider cursor-pointer"
            >
              {localPlayer.ready ? 'Cancel Ready' : 'Ready Up'}
            </button>
          )}
          {isHost && (
            <button
              type="button"
              onClick={async () => {
                const err = await onStartMultiplayerMatch();
                if (err) setFeedback(err);
              }}
              disabled={!allReady}
              className="flex-1 py-3 px-4 bg-[#9e1b1b] hover:bg-[#b91c1c] disabled:opacity-45 text-white text-xs font-semibold uppercase tracking-wider cursor-pointer"
            >
              Start Match
            </button>
          )}
          <button
            type="button"
            onClick={onLeaveRoom}
            className="py-3 px-4 bg-[#171e24] hover:bg-[#212b33] border border-[#2c353d] text-xs uppercase tracking-wider text-[#c5d0d6] cursor-pointer"
          >
            Leave Room
          </button>
        </div>
      </div>
    );
  }

  return (
    <div className="space-y-5">
      {connectionStatus !== 'connected' && (
        <div className="bg-[#1b1214] border border-[#5c2323] p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div>
            <div className="text-xs font-semibold uppercase tracking-wider text-[#f87171]">
              Multiplayer Server {connectionStatus === 'connecting' ? 'Connecting...' : 'Unavailable'}
            </div>
            <p className="text-xs text-[#c7b3b3] mt-1">
              {connectionError || 'Real-time Socket.IO backend is offline. You can retry or launch Offline Practice Mode.'}
            </p>
          </div>
          <div className="flex gap-2 shrink-0">
            <button
              type="button"
              onClick={onReconnectServer}
              className="px-3 py-2 bg-[#222a32] hover:bg-[#2d3842] text-xs uppercase tracking-wider text-white cursor-pointer"
            >
              Reconnect
            </button>
            <button
              type="button"
              onClick={onStartOfflinePractice}
              className="px-3 py-2 bg-[#9e1b1b] hover:bg-[#b91c1c] text-xs font-semibold uppercase tracking-wider text-white cursor-pointer"
            >
              Offline Practice
            </button>
          </div>
        </div>
      )}

      <div className="flex gap-2 border-b border-[#222b33] pb-3">
        {(['browse', 'create', 'join'] as const).map((t) => (
          <button
            key={t}
            type="button"
            onClick={() => { setTab(t); setFeedback(null); }}
            className={`px-4 py-2 text-xs font-semibold uppercase tracking-wider cursor-pointer ${
              tab === t ? 'bg-[#9e1b1b] text-white' : 'bg-[#141a20] text-[#9aa8af] hover:text-white'
            }`}
          >
            {t === 'browse' ? 'Public Rooms' : t === 'create' ? 'Create Room' : 'Join by ID'}
          </button>
        ))}
      </div>

      {tab === 'browse' && (
        <div className="space-y-2">
          {rooms.length === 0 ? (
            <div className="py-8 text-center text-sm text-[#829199] border border-[#1d242b] bg-[#10151a]">
              No active public rooms found. Create one to host up to 4 survivors.
            </div>
          ) : (
            rooms.map((r) => (
              <div
                key={r.roomId}
                className="flex items-center justify-between bg-[#12181d] border border-[#222b33] p-3.5"
              >
                <div>
                  <div className="text-sm font-semibold text-white">{r.name}</div>
                  <div className="text-xs text-[#829199] font-mono-tabular">
                    ID: {r.roomId} · {r.playerCount}/{r.maxPlayers} Players · {r.status}
                  </div>
                </div>
                <button
                  type="button"
                  disabled={r.status === 'playing' || r.playerCount >= r.maxPlayers}
                  onClick={async () => {
                    const err = await onJoinRoom(r.roomId);
                    if (err) setFeedback(err);
                  }}
                  className="px-4 py-2 bg-[#9e1b1b] hover:bg-[#b91c1c] disabled:opacity-40 text-xs font-semibold uppercase tracking-wider text-white cursor-pointer"
                >
                  Join
                </button>
              </div>
            ))
          )}
        </div>
      )}

      {tab === 'create' && (
        <form
          className="space-y-4"
          onSubmit={async (e) => {
            e.preventDefault();
            const err = await onCreateRoom(roomName, isPrivate);
            if (err) setFeedback(err);
          }}
        >
          <div>
            <label htmlFor="room-name" className="block text-xs uppercase tracking-wider text-[#9aa8af] mb-1.5">
              Room Name
            </label>
            <input
              id="room-name"
              type="text"
              required
              maxLength={32}
              value={roomName}
              onChange={(e) => setRoomName(e.target.value)}
              className="w-full px-3.5 py-2.5 bg-[#12181d] border border-[#2b3640] text-sm text-white"
            />
          </div>

          <label className="flex items-center gap-2.5 text-sm text-[#c5d0d6] cursor-pointer">
            <input
              type="checkbox"
              checked={isPrivate}
              onChange={(e) => setIsPrivate(e.target.checked)}
              className="w-4 h-4 accent-[#9e1b1b]"
            />
            <span>Private Room (Invite ID only)</span>
          </label>

          <button
            type="submit"
            className="w-full py-3 bg-[#9e1b1b] hover:bg-[#b91c1c] text-white text-xs font-semibold uppercase tracking-wider cursor-pointer"
          >
            Create Multiplayer Ward (Max 4 Players)
          </button>
        </form>
      )}

      {tab === 'join' && (
        <form
          className="space-y-4"
          onSubmit={async (e) => {
            e.preventDefault();
            if (!joinCode.trim()) {
              setFeedback('Enter a 6-character Room ID.');
              return;
            }
            const err = await onJoinRoom(joinCode.trim().toUpperCase());
            if (err) setFeedback(err);
          }}
        >
          <div>
            <label htmlFor="join-code" className="block text-xs uppercase tracking-wider text-[#9aa8af] mb-1.5">
              Room ID Code
            </label>
            <input
              id="join-code"
              type="text"
              required
              maxLength={8}
              placeholder="e.g. A7K2P9"
              value={joinCode}
              onChange={(e) => setJoinCode(e.target.value.toUpperCase())}
              className="w-full px-3.5 py-2.5 bg-[#12181d] border border-[#2b3640] text-sm font-mono-tabular text-white uppercase"
            />
          </div>
          <button
            type="submit"
            className="w-full py-3 bg-[#9e1b1b] hover:bg-[#b91c1c] text-white text-xs font-semibold uppercase tracking-wider cursor-pointer"
          >
            Join Room
          </button>
        </form>
      )}

      {feedback && <p className="text-xs text-[#f87171]">{feedback}</p>}
    </div>
  );
}

function ProfilePanel(props: LobbyModalsProps) {
  const { profile, onUpdateProfile, onGoogleLogin, onEmailLogin, onEmailRegister, onGuestLogin, onLogout } = props;
  const [authMode, setAuthMode] = useState<'login' | 'register'>('login');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [regName, setRegName] = useState('');
  const [editName, setEditName] = useState(profile.username);
  const [statusMsg, setStatusMsg] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const nextXp = xpForNextLevel(profile.level);
  const xpPct = Math.min(100, Math.round((profile.xp / nextXp) * 100));

  const runAuth = async (fn: () => Promise<void>) => {
    setBusy(true);
    setStatusMsg(null);
    try {
      await fn();
    } catch (err) {
      setStatusMsg(err instanceof Error ? err.message : 'Authentication failed.');
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="space-y-6">
      <div className="bg-[#12181d] border border-[#242e37] p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <div className="text-xs uppercase tracking-wider text-[#8d99a0]">
            {profile.isGuest ? 'Guest Survivor Profile' : 'Authenticated Account'}
          </div>
          <div className="text-lg font-bold text-white mt-0.5">{profile.username}</div>
          <div className="text-xs font-mono-tabular text-[#829199]">
            Player ID: {profile.uid}
          </div>
        </div>
        <div className="text-right">
          <div className="text-sm font-bold text-[#d49b4b] font-mono-tabular">
            Level {profile.level}
          </div>
          <div className="w-36 h-2 bg-[#1a2229] mt-1.5">
            <div className="h-full bg-[#d49b4b]" style={{ width: `${xpPct}%` }} />
          </div>
          <div className="text-[11px] font-mono-tabular text-[#8d99a0] mt-1">
            {profile.xp} / {nextXp} XP
          </div>
        </div>
      </div>

      {/* Match Stats */}
      <div className="grid grid-cols-3 gap-3 text-center">
        <div className="bg-[#12181d] border border-[#222b33] p-3">
          <div className="text-[11px] uppercase text-[#829199]">Matches</div>
          <div className="text-lg font-bold font-mono-tabular text-white">{profile.matchesPlayed}</div>
        </div>
        <div className="bg-[#12181d] border border-[#222b33] p-3">
          <div className="text-[11px] uppercase text-[#829199]">Escapes</div>
          <div className="text-lg font-bold font-mono-tabular text-[#5b9e82]">{profile.escapes}</div>
        </div>
        <div className="bg-[#12181d] border border-[#222b33] p-3">
          <div className="text-[11px] uppercase text-[#829199]">Deaths</div>
          <div className="text-lg font-bold font-mono-tabular text-[#cf3a3a]">{profile.deaths}</div>
        </div>
      </div>

      {/* Username & Avatar */}
      <div className="space-y-3 border-t border-[#222b33] pt-4">
        <div className="flex gap-2">
          <input
            type="text"
            aria-label="Username"
            maxLength={24}
            value={editName}
            onChange={(e) => setEditName(e.target.value)}
            className="flex-1 px-3 py-2 bg-[#12181d] border border-[#2b3640] text-sm text-white"
          />
          <button
            type="button"
            onClick={() => {
              if (editName.trim().length < 2) {
                setStatusMsg('Username must be at least 2 characters.');
                return;
              }
              onUpdateProfile({ ...profile, username: editName.trim() });
              setStatusMsg('Username saved.');
            }}
            className="px-4 py-2 bg-[#1c252d] hover:bg-[#26323d] border border-[#323f4b] text-xs font-semibold uppercase text-white cursor-pointer"
          >
            Save Name
          </button>
        </div>

        <div className="flex flex-wrap gap-2">
          {AVATAR_OPTIONS.map((av) => (
            <button
              key={av.id}
              type="button"
              onClick={() => onUpdateProfile({ ...profile, avatarId: av.id })}
              className={`px-3 py-1.5 text-xs border cursor-pointer ${
                profile.avatarId === av.id
                  ? 'bg-[#9e1b1b] border-[#ef4444] text-white'
                  : 'bg-[#12181d] border-[#263038] text-[#9aa8af]'
              }`}
            >
              [{av.symbol}] {av.label}
            </button>
          ))}
        </div>
      </div>

      {/* Firebase Account Auth Actions */}
      <div className="space-y-4 border-t border-[#222b33] pt-4">
        <div className="flex flex-wrap gap-2">
          <button
            type="button"
            disabled={busy}
            onClick={() => runAuth(onGoogleLogin)}
            className="flex-1 py-2.5 px-4 bg-[#1c252d] hover:bg-[#27333e] border border-[#3a4856] text-xs font-semibold uppercase tracking-wider text-white cursor-pointer"
          >
            Sign in with Google
          </button>
          <button
            type="button"
            disabled={busy}
            onClick={() => runAuth(onGuestLogin)}
            className="py-2.5 px-4 bg-[#141a20] hover:bg-[#1d252d] border border-[#2a343d] text-xs font-semibold uppercase tracking-wider text-[#c5d0d6] cursor-pointer"
          >
            Guest Login
          </button>
          {!profile.isGuest && (
            <button
              type="button"
              disabled={busy}
              onClick={() => runAuth(onLogout)}
              className="py-2.5 px-4 bg-[#2e1618] hover:bg-[#3f1c1f] border border-[#6e2c2c] text-xs font-semibold uppercase tracking-wider text-[#fca5a5] cursor-pointer"
            >
              Logout
            </button>
          )}
        </div>

        <form
          className="space-y-2.5 bg-[#10151a] border border-[#1f272f] p-4"
          onSubmit={(e) => {
            e.preventDefault();
            if (authMode === 'login') {
              void runAuth(() => onEmailLogin(email, password));
            } else {
              void runAuth(() => onEmailRegister(email, password, regName));
            }
          }}
        >
          <div className="flex gap-2 mb-2">
            <button
              type="button"
              onClick={() => setAuthMode('login')}
              className={`px-3 py-1 text-xs uppercase font-semibold cursor-pointer ${
                authMode === 'login' ? 'bg-[#9e1b1b] text-white' : 'text-[#829199]'
              }`}
            >
              Email Login
            </button>
            <button
              type="button"
              onClick={() => setAuthMode('register')}
              className={`px-3 py-1 text-xs uppercase font-semibold cursor-pointer ${
                authMode === 'register' ? 'bg-[#9e1b1b] text-white' : 'text-[#829199]'
              }`}
            >
              Register
            </button>
          </div>

          {authMode === 'register' && (
            <input
              type="text"
              required
              minLength={2}
              maxLength={24}
              placeholder="Survivor Username"
              value={regName}
              onChange={(e) => setRegName(e.target.value)}
              className="w-full px-3 py-2 bg-[#141b21] border border-[#2b3640] text-sm text-white"
            />
          )}
          <input
            type="email"
            required
            placeholder="Email address"
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            className="w-full px-3 py-2 bg-[#141b21] border border-[#2b3640] text-sm text-white"
          />
          <input
            type="password"
            required
            minLength={6}
            placeholder="Password (min 6 chars)"
            value={password}
            onChange={(e) => setPassword(e.target.value)}
            className="w-full px-3 py-2 bg-[#141b21] border border-[#2b3640] text-sm text-white"
          />
          <button
            type="submit"
            disabled={busy}
            className="w-full py-2.5 bg-[#9e1b1b] hover:bg-[#b91c1c] text-xs font-semibold uppercase tracking-wider text-white cursor-pointer"
          >
            {authMode === 'login' ? 'Login with Email' : 'Create Account'}
          </button>
        </form>
      </div>

      {statusMsg && <p className="text-xs text-[#f3d4d4]">{statusMsg}</p>}
    </div>
  );
}

function CharacterPanel(props: LobbyModalsProps) {
  const { profile, onUpdateProfile } = props;
  return (
    <div className="grid sm:grid-cols-2 gap-3">
      {CHARACTER_SKINS.map((skin) => {
        const owned = profile.unlockedItems.includes(skin.id);
        const equipped = profile.characterId === skin.id;
        return (
          <div key={skin.id} className="bg-[#12181d] border border-[#242e37] p-4 flex flex-col justify-between">
            <div>
              <div className="flex items-center gap-2.5">
                <span className="w-4 h-4 border border-white/25 inline-block" style={{ backgroundColor: skin.coatColor }} />
                <span className="font-semibold text-white text-sm">{skin.name}</span>
              </div>
              <div className="text-xs text-[#829199] mt-0.5">{skin.role}</div>
              <p className="text-xs text-[#a5b2b9] mt-2">{skin.description}</p>
            </div>
            <button
              type="button"
              disabled={!owned || equipped}
              onClick={() => onUpdateProfile({ ...profile, characterId: skin.id })}
              className={`mt-4 py-2 px-3 text-xs font-semibold uppercase tracking-wider cursor-pointer ${
                equipped
                  ? 'bg-[#244237] text-[#a7f3d0]'
                  : owned
                  ? 'bg-[#9e1b1b] hover:bg-[#b91c1c] text-white'
                  : 'bg-[#1a2026] text-[#64737b] cursor-not-allowed'
              }`}
            >
              {equipped ? 'Equipped' : owned ? 'Equip in Lobby' : `Unlock in Shop (${skin.price} CR)`}
            </button>
          </div>
        );
      })}
    </div>
  );
}

function InventoryPanel({ profile }: { profile: UserProfile }) {
  return (
    <div className="space-y-4">
      <div>
        <div className="text-xs uppercase tracking-wider text-[#8d99a0] mb-2">Owned Skins & Gear</div>
        <div className="grid sm:grid-cols-2 gap-2">
          {profile.unlockedItems.map((id) => {
            const skin = CHARACTER_SKINS.find((s) => s.id === id);
            return (
              <div key={id} className="bg-[#12181d] border border-[#222b33] p-3 text-sm text-white">
                {skin ? skin.name : id}
                <div className="text-xs text-[#829199]">{skin?.role || 'Equipment'}</div>
              </div>
            );
          })}
        </div>
      </div>

      <div className="border-t border-[#222b33] pt-4">
        <div className="text-xs uppercase tracking-wider text-[#8d99a0] mb-2">Hospital Survival Field Kit</div>
        <ul className="text-xs text-[#b8c4ca] space-y-1.5">
          <li>· Tactical Flashlight [F]: Illuminates dark hospital wings; drains battery over time.</li>
          <li>· Generator Components (x5): High-Voltage Fuse, Alternator Coil, Diesel Can, Relay, Breaker Lever.</li>
          <li>· Trauma Medkit [1] & Cell Pack [2]: Found inside Operating Room, Lobby, and Courtyard.</li>
          <li>· Emergency Scanner Radio [Q]: Detects The Watcher distance & state.</li>
        </ul>
      </div>
    </div>
  );
}

function ShopPanel({
  profile,
  onBuySkin,
  onEquip,
}: {
  profile: UserProfile;
  onBuySkin: (id: string, price: number) => string | null;
  onEquip: (id: string) => void;
}) {
  const [msg, setMsg] = useState<string | null>(null);
  return (
    <div className="space-y-4">
      <div className="flex items-center justify-between bg-[#12181d] border border-[#242e37] px-4 py-2.5 text-sm">
        <span className="text-[#9aa8af]">Available Salvage Balance</span>
        <span className="font-mono-tabular font-bold text-[#d49b4b]">{profile.coins} CR</span>
      </div>
      {msg && <p className="text-xs text-[#f3d4d4]">{msg}</p>}
      <div className="grid sm:grid-cols-2 gap-3">
        {CHARACTER_SKINS.map((skin) => {
          const owned = profile.unlockedItems.includes(skin.id);
          return (
            <div key={skin.id} className="bg-[#12181d] border border-[#242e37] p-4 flex flex-col justify-between">
              <div>
                <div className="font-semibold text-white text-sm">{skin.name}</div>
                <div className="text-xs text-[#829199]">{skin.role}</div>
                <p className="text-xs text-[#a5b2b9] mt-2">{skin.description}</p>
              </div>
              {owned ? (
                <button
                  type="button"
                  onClick={() => {
                    onEquip(skin.id);
                    setMsg(`Equipped ${skin.name}.`);
                  }}
                  className="mt-4 py-2 px-3 bg-[#1d2730] hover:bg-[#273440] text-xs font-semibold uppercase text-white cursor-pointer"
                >
                  {profile.characterId === skin.id ? 'Equipped' : 'Owned · Equip'}
                </button>
              ) : (
                <button
                  type="button"
                  onClick={() => {
                    const err = onBuySkin(skin.id, skin.price);
                    setMsg(err || `Purchased ${skin.name}!`);
                  }}
                  className="mt-4 py-2 px-3 bg-[#9e1b1b] hover:bg-[#b91c1c] text-xs font-semibold uppercase text-white cursor-pointer"
                >
                  Buy · {skin.price} CR
                </button>
              )}
            </div>
          );
        })}
      </div>
    </div>
  );
}

function SettingsPanel({
  settings,
  onUpdateSettings,
  onReconnect,
}: {
  settings: GameSettings;
  onUpdateSettings: (next: GameSettings) => void;
  onReconnect: () => void;
}) {
  const qualities: GraphicsQuality[] = ['LOW', 'MEDIUM', 'HIGH', 'ULTRA'];

  return (
    <div className="space-y-4">
      <div>
        <div className="text-xs uppercase tracking-wider text-[#8d99a0] mb-2">
          Graphics Quality (LOW recommended for 3GB RAM Android)
        </div>
        <div className="grid grid-cols-4 gap-2">
          {qualities.map((q) => (
            <button
              key={q}
              type="button"
              onClick={() => onUpdateSettings({ ...settings, quality: q })}
              className={`py-2 text-xs font-semibold uppercase cursor-pointer ${
                settings.quality === q
                  ? 'bg-[#9e1b1b] text-white'
                  : 'bg-[#12181d] border border-[#242e37] text-[#9aa8af]'
              }`}
            >
              {q}
            </button>
          ))}
        </div>
      </div>

      <div className="grid sm:grid-cols-2 gap-4">
        <label className="block text-xs text-[#b8c4ca]">
          Master Volume ({Math.round(settings.masterVolume * 100)}%)
          <input
            type="range"
            min={0}
            max={1}
            step={0.05}
            value={settings.masterVolume}
            onChange={(e) => onUpdateSettings({ ...settings, masterVolume: Number(e.target.value) })}
            className="w-full mt-1 accent-[#9e1b1b]"
          />
        </label>
        <label className="block text-xs text-[#b8c4ca]">
          SFX Volume ({Math.round(settings.sfxVolume * 100)}%)
          <input
            type="range"
            min={0}
            max={1}
            step={0.05}
            value={settings.sfxVolume}
            onChange={(e) => onUpdateSettings({ ...settings, sfxVolume: Number(e.target.value) })}
            className="w-full mt-1 accent-[#9e1b1b]"
          />
        </label>
        <label className="block text-xs text-[#b8c4ca]">
          Mouse Sensitivity ({settings.mouseSensitivity.toFixed(1)})
          <input
            type="range"
            min={0.4}
            max={2.4}
            step={0.1}
            value={settings.mouseSensitivity}
            onChange={(e) => onUpdateSettings({ ...settings, mouseSensitivity: Number(e.target.value) })}
            className="w-full mt-1 accent-[#9e1b1b]"
          />
        </label>
        <label className="block text-xs text-[#b8c4ca]">
          Touch Sensitivity ({settings.touchSensitivity.toFixed(1)})
          <input
            type="range"
            min={0.4}
            max={2.4}
            step={0.1}
            value={settings.touchSensitivity}
            onChange={(e) => onUpdateSettings({ ...settings, touchSensitivity: Number(e.target.value) })}
            className="w-full mt-1 accent-[#9e1b1b]"
          />
        </label>
      </div>

      <div className="flex flex-wrap items-center justify-between gap-3 pt-1">
        <label className="flex items-center gap-2 text-xs text-[#c5d0d6] cursor-pointer">
          <input
            type="checkbox"
            checked={settings.invertY}
            onChange={(e) => onUpdateSettings({ ...settings, invertY: e.target.checked })}
            className="w-4 h-4 accent-[#9e1b1b]"
          />
          <span>Invert Look Y-Axis</span>
        </label>

        <div className="flex items-center gap-2 text-xs">
          <span className="text-[#8d99a0]">Touch Controls:</span>
          {(['auto', 'always', 'off'] as const).map((m) => (
            <button
              key={m}
              type="button"
              onClick={() => onUpdateSettings({ ...settings, showTouchControls: m })}
              className={`px-2.5 py-1 uppercase cursor-pointer ${
                settings.showTouchControls === m ? 'bg-[#9e1b1b] text-white' : 'bg-[#141a20] text-[#9aa8af]'
              }`}
            >
              {m}
            </button>
          ))}
        </div>
      </div>

      <div className="border-t border-[#222b33] pt-3">
        <label htmlFor="backend-url" className="block text-xs uppercase tracking-wider text-[#8d99a0] mb-1">
          Custom Multiplayer Server URL (Optional for GitHub Pages)
        </label>
        <div className="flex gap-2">
          <input
            id="backend-url"
            type="url"
            placeholder="Leave blank for same-origin server"
            value={settings.backendUrl}
            onChange={(e) => onUpdateSettings({ ...settings, backendUrl: e.target.value })}
            className="flex-1 px-3 py-2 bg-[#12181d] border border-[#2b3640] text-xs text-white"
          />
          <button
            type="button"
            onClick={onReconnect}
            className="px-3.5 py-2 bg-[#1d2730] hover:bg-[#273440] text-xs font-semibold uppercase text-white cursor-pointer"
          >
            Connect
          </button>
        </div>
      </div>
    </div>
  );
}

function DailyPanel({ canClaim, onClaim, coins }: { canClaim: boolean; onClaim: () => void; coins: number }) {
  return (
    <div className="space-y-4 text-center py-4">
      <div className="text-xs uppercase tracking-[0.2em] text-[#d49b4b]">Daily Salvage Supply</div>
      <div className="text-3xl font-bold font-mono-tabular text-white">+75 Salvage Coins</div>
      <p className="text-xs text-[#9aa8af]">
        Current Balance: <span className="font-mono-tabular text-white">{coins} CR</span>
      </p>
      <button
        type="button"
        disabled={!canClaim}
        onClick={onClaim}
        className="px-8 py-3 bg-[#9e1b1b] hover:bg-[#b91c1c] disabled:bg-[#1e262d] disabled:text-[#6b7a82] text-xs font-semibold uppercase tracking-wider text-white cursor-pointer"
      >
        {canClaim ? 'Claim Daily Reward' : 'Already Claimed Today'}
      </button>
    </div>
  );
}

function NewsPanel() {
  return (
    <div className="space-y-3">
      {NEWS_EVENTS.map((evt) => (
        <div key={evt.id} className="bg-[#12181d] border border-[#222b33] p-4">
          <div className="text-xs font-mono-tabular text-[#d49b4b]">{evt.date}</div>
          <h3 className="text-sm font-semibold text-white mt-0.5">{evt.title}</h3>
          <p className="text-xs text-[#9aa8af] mt-1.5 leading-relaxed">{evt.body}</p>
        </div>
      ))}
    </div>
  );
}
