import { Component, type ReactNode, useCallback, useEffect, useRef, useState } from 'react';
import { GameHUD } from './components/GameHUD';
import { MatchResultModal, PauseModal } from './components/GameOverlays';
import { LoadingScreen } from './components/LoadingScreen';
import { LobbyModals } from './components/LobbyModals';
import { MainLobbyUI, type LobbyModalId } from './components/MainLobbyUI';
import { OpeningCinematic } from './components/OpeningCinematic';
import { HorrorAudioEngine } from './engine/audio';
import { GameInputController } from './engine/controls';
import { HospitalSceneEngine, type HudSnapshot } from './engine/HospitalScene';
import { loadSettings, saveSettings } from './game/catalog';
import {
  applyMatchRewards,
  calculateMatchRewards,
  canClaimDailyReward,
  GENERATOR_PARTS_REQUIRED,
  purchaseShopItem,
} from './game/rules';
import type {
  GamePhase,
  GameSettings,
  JumpscareEvent,
  MatchSummary,
  RoomState,
  RoomSummary,
  UserProfile,
} from './game/types';
import {
  loadLocalGuestProfile,
  loginAsGuest,
  loginWithEmail,
  loginWithGoogle,
  logoutAccount,
  persistUserProfile,
  registerWithEmail,
  subscribeAuth,
} from './services/firebase';
import { multiplayerClient, type ConnectionStatus } from './services/multiplayer';

class AppErrorBoundary extends Component<
  { children: ReactNode },
  { hasError: boolean; message: string }
> {
  constructor(props: { children: ReactNode }) {
    super(props);
    this.state = { hasError: false, message: '' };
  }
  static getDerivedStateFromError(error: Error) {
    return { hasError: true, message: error.message };
  }
  render() {
    if (this.state.hasError) {
      return (
        <div className="fixed inset-0 bg-[#07090b] text-[#e8ecee] flex items-center justify-center p-6">
          <div className="max-w-md bg-[#0f1419] border border-[#3a2222] p-6 text-center">
            <h1 className="font-display text-xl text-white uppercase">Session Interrupted</h1>
            <p className="mt-2 text-xs text-[#9aa8af]">{this.state.message}</p>
            <button
              type="button"
              onClick={() => window.location.reload()}
              className="mt-5 px-5 py-2.5 bg-[#9e1b1b] text-white text-xs font-semibold uppercase tracking-wider cursor-pointer"
            >
              Reload Game
            </button>
          </div>
        </div>
      );
    }
    return this.props.children;
  }
}

const INITIAL_HUD: HudSnapshot = {
  hp: 100,
  stamina: 100,
  battery: 100,
  flashlightOn: true,
  zoneLabel: 'Main Reception Lobby',
  partsInBag: 0,
  partsInstalled: 0,
  partsRequired: GENERATOR_PARTS_REQUIRED,
  exitUnlocked: false,
  medkits: 0,
  batteries: 0,
  hasRadio: false,
  cluesFound: 0,
  keysOwned: [],
  interactPrompt: null,
  elapsedSeconds: 0,
  monsterDistance: 30,
  crouching: false,
  alive: true,
};

const LOADING_TIPS = [
  'The Watcher hears sprinting footsteps and radio static from across adjacent wards.',
  'Collect all 5 Generator Components and install them in the Basement Generator Room.',
  'Crouch [C] in the dark corridor to reduce your detection radius.',
  'Look for the Brass Key in Patient Ward B to unlock the Morgue wing.',
];

function NightGameShell() {
  const canvasMountRef = useRef<HTMLDivElement | null>(null);
  const engineRef = useRef<HospitalSceneEngine | null>(null);
  const audioRef = useRef<HorrorAudioEngine | null>(null);
  const inputRef = useRef<GameInputController | null>(null);

  const [settings, setSettings] = useState<GameSettings>(() => loadSettings());
  const [profile, setProfile] = useState<UserProfile>(() => loadLocalGuestProfile());
  const [phase, setPhase] = useState<GamePhase>(() => {
    const params = new URLSearchParams(window.location.search);
    return params.get('autostart') === '1' ? 'playing' : 'title';
  });
  const [modal, setModal] = useState<LobbyModalId>(null);
  const [loadingProgress, setLoadingProgress] = useState(0);
  const [loadingTip, setLoadingTip] = useState(LOADING_TIPS[0]);

  const [hud, setHud] = useState<HudSnapshot>(INITIAL_HUD);
  const [notice, setNotice] = useState<string | null>(null);
  const [jumpscare, setJumpscare] = useState<JumpscareEvent | null>(null);
  const [muted, setMuted] = useState(false);
  const [matchSummary, setMatchSummary] = useState<MatchSummary | null>(null);

  const [connStatus, setConnStatus] = useState<ConnectionStatus>('disconnected');
  const [connError, setConnError] = useState<string | null>(null);
  const [rooms, setRooms] = useState<RoomSummary[]>([]);
  const [activeRoom, setActiveRoom] = useState<RoomState | null>(null);
  const [localPlayerId, setLocalPlayerId] = useState<string | null>(null);

  const phaseRef = useRef(phase);
  phaseRef.current = phase;
  const profileRef = useRef(profile);
  profileRef.current = profile;
  const activeRoomRef = useRef(activeRoom);
  activeRoomRef.current = activeRoom;

  const isTouchDevice =
    typeof window !== 'undefined' &&
    ('ontouchstart' in window || navigator.maxTouchPoints > 0);
  const showTouchControls =
    settings.showTouchControls === 'always' ||
    (settings.showTouchControls === 'auto' && isTouchDevice);

  // Keep body data-state synced for tests and accessibility
  useEffect(() => {
    document.body.dataset.state = phase;
    inputRef.current?.setPlaying(phase === 'playing');
    engineRef.current?.setPaused(phase === 'paused');
  }, [phase]);

  const showTransientNotice = useCallback((msg: string) => {
    setNotice(msg);
    window.setTimeout(() => {
      setNotice((cur) => (cur === msg ? null : cur));
    }, 3600);
  }, []);

  const handleMatchEnd = useCallback(
    (
      outcome: 'escaped' | 'caught',
      elapsedSeconds: number,
      partsFound: number,
      cluesFound: number
    ) => {
      const { xpEarned, coinsEarned } = calculateMatchRewards(
        outcome,
        partsFound,
        cluesFound,
        elapsedSeconds
      );
      const summary: MatchSummary = {
        outcome,
        elapsedSeconds,
        partsFound,
        partsRequired: GENERATOR_PARTS_REQUIRED,
        cluesFound,
        xpEarned,
        coinsEarned,
        mode: activeRoomRef.current ? 'multiplayer' : 'solo',
      };
      setMatchSummary(summary);
      setPhase('gameover');

      const updated = applyMatchRewards(profileRef.current, summary);
      setProfile(updated);
      void persistUserProfile(updated);
    },
    []
  );

  // Initialize Three.js Scene + Audio + Input + Socket.IO + Firebase Auth ONCE
  useEffect(() => {
    const mount = canvasMountRef.current;
    if (!mount) return;

    const audio = new HorrorAudioEngine();
    audio.setVolumes(settings.masterVolume, settings.sfxVolume, settings.musicVolume);
    audioRef.current = audio;

    const engine = new HospitalSceneEngine(
      mount,
      audio,
      {
        onHudUpdate: (snap) => setHud(snap),
        onNotice: (txt) => showTransientNotice(txt),
        onJumpscare: (evt) => {
          setJumpscare(evt);
          window.setTimeout(() => setJumpscare(null), 950);
        },
        onMatchEnd: (outcome, elapsed, parts, clues) => {
          handleMatchEnd(outcome, elapsed, parts, clues);
        },
        onSendPlayerUpdate: (payload) => multiplayerClient.sendPlayerUpdate(payload),
        onSendInteract: (kind, targetId) => multiplayerClient.sendInteract(kind, targetId),
      },
      settings.quality
    );
    engineRef.current = engine;

    const input = new GameInputController(engine, {
      onPauseToggle: () => {
        if (phaseRef.current === 'playing') {
          setPhase('paused');
        } else if (phaseRef.current === 'paused') {
          setModal(null);
          setPhase('playing');
        }
      },
      onUseMedkit: () => engine.useMedkit(),
      onUseBattery: () => engine.useBattery(),
      onUnlockAudio: () => audio.unlock(),
    });
    input.setSensitivity(settings.mouseSensitivity, settings.invertY);
    inputRef.current = input;

    const canvasEl = mount.querySelector('canvas');
    const detachPointer = canvasEl ? input.attachCanvasPointer(canvasEl) : () => {};

    // Check ?autostart=1
    const params = new URLSearchParams(window.location.search);
    if (params.get('autostart') === '1') {
      engine.startMatch({ multiplayer: false });
      setPhase('playing');
    } else {
      engine.setMode('title');
      if (params.get('room')) {
        setModal('join_room');
      }
    }

    // Multiplayer client callbacks
    multiplayerClient.setCallbacks({
      onStatusChange: (status, err) => {
        setConnStatus(status);
        setConnError(err || null);
      },
      onRoomList: (list) => setRooms(list),
      onRoomState: (room) => {
        setActiveRoom(room);
        setLocalPlayerId(multiplayerClient.localPlayerId);
      },
      onMatchStarted: (payload) => {
        setActiveRoom(payload.room);
        setModal(null);
        setMatchSummary(null);
        engine.startMatch({
          multiplayer: true,
          doors: payload.doors,
          items: payload.items,
          monster: payload.monster,
        });
        setPhase('playing');
      },
      onMatchSync: (payload) => {
        engine.applyServerSync({
          matchElapsed: payload.matchElapsed,
          localPlayerId: multiplayerClient.localPlayerId,
          players: payload.players.map((p) => ({
            ...p,
            username: '',
            characterId: 'survivor_jacket',
            ready: true,
            isHost: false,
          })),
          monster: payload.monster,
        });
      },
      onItemCollected: (payload) => {
        engine.onServerItemCollected(payload.itemId);
        showTransientNotice(`Teammate collected ${payload.itemName}`);
      },
      onDoorToggled: (payload) => {
        engine.onServerDoorToggled(payload.doorId, payload.isOpen, payload.locked);
      },
      onGeneratorUpdated: (payload) => {
        engine.onServerGeneratorUpdated(payload.partsInstalled, payload.exitUnlocked);
      },
      onMatchEnded: (payload) => {
        handleMatchEnd(payload.outcome, payload.elapsedSeconds, payload.partsFound, 0);
      },
      onNotice: (txt) => showTransientNotice(txt),
    });

    multiplayerClient.connect(settings.backendUrl);

    const unsubAuth = subscribeAuth((loadedProfile) => {
      setProfile(loadedProfile);
      engine.setLobbyCharacter(loadedProfile.characterId);
    });

    return () => {
      unsubAuth();
      detachPointer();
      input.dispose();
      engine.dispose();
      audio.dispose();
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const updateProfile = useCallback((next: UserProfile) => {
    setProfile(next);
    engineRef.current?.setLobbyCharacter(next.characterId);
    void persistUserProfile(next);
  }, []);

  const updateSettings = useCallback((next: GameSettings) => {
    setSettings(next);
    saveSettings(next);
    engineRef.current?.applyQuality(next.quality);
    audioRef.current?.setVolumes(next.masterVolume, next.sfxVolume, next.musicVolume);
    inputRef.current?.setSensitivity(next.mouseSensitivity, next.invertY);
  }, []);

  const launchSoloMatch = useCallback(() => {
    audioRef.current?.unlock();
    setModal(null);
    setMatchSummary(null);
    setLoadingTip(LOADING_TIPS[Math.floor(Math.random() * LOADING_TIPS.length)]);
    setLoadingProgress(15);
    setPhase('loading');

    let p = 15;
    const timer = window.setInterval(() => {
      p += 28;
      if (p >= 100) {
        window.clearInterval(timer);
        setLoadingProgress(100);
        engineRef.current?.startMatch({ multiplayer: false });
        setPhase('playing');
      } else {
        setLoadingProgress(p);
      }
    }, 110);
  }, []);

  const handleContinueFromTitle = useCallback(() => {
    audioRef.current?.unlock();
    audioRef.current?.playClick();
    engineRef.current?.setMode('lobby');
    setPhase('lobby');
  }, []);

  const todayDate = new Date().toISOString().slice(0, 10);
  const canClaimDaily = canClaimDailyReward(profile.lastDailyClaim, todayDate);

  return (
    <div className="relative w-full h-full overflow-hidden bg-[#07090b]">
      {/* Isolated WebGL Canvas Container */}
      <div ref={canvasMountRef} data-testid="webgl-viewport" className="fixed inset-0 z-0" />

      {phase === 'title' && <OpeningCinematic onContinue={handleContinueFromTitle} />}

      {phase === 'lobby' && (
        <MainLobbyUI
          profile={profile}
          connectionStatus={connStatus}
          activeRoom={activeRoom}
          canClaimDaily={canClaimDaily}
          onPlaySolo={launchSoloMatch}
          onOpenModal={(m) => {
            audioRef.current?.unlock();
            audioRef.current?.playClick();
            setModal(m);
          }}
        />
      )}

      {phase === 'loading' && <LoadingScreen progress={loadingProgress} tip={loadingTip} />}

      {(phase === 'playing' || phase === 'paused') && (
        <GameHUD
          hud={hud}
          notice={notice}
          jumpscare={jumpscare}
          muted={muted}
          showTouchControls={showTouchControls}
          touchSensitivity={settings.touchSensitivity}
          onToggleMute={() => {
            const nextMuted = !muted;
            setMuted(nextMuted);
            audioRef.current?.setMuted(nextMuted);
          }}
          onPause={() => setPhase('paused')}
          onUseMedkit={() => engineRef.current?.useMedkit()}
          onUseBattery={() => engineRef.current?.useBattery()}
          onUseRadio={() => engineRef.current?.useRadio()}
          onTouchAnalog={(x, y) => inputRef.current?.setTouchAnalog(x, y)}
          onTouchLook={(dx, dy) => engineRef.current?.addLookDelta(dx, dy)}
          onTouchJump={() => engineRef.current?.setInputState({ jumpPressed: true })}
          onTouchCrouch={() => inputRef.current?.toggleTouchCrouch()}
          onTouchInteract={() => engineRef.current?.setInputState({ interactPressed: true })}
          onTouchFlashlight={() => engineRef.current?.setInputState({ flashlightPressed: true })}
          onTouchSprint={(active) => inputRef.current?.setTouchSprint(active)}
        />
      )}

      {phase === 'paused' && !modal && (
        <PauseModal
          onResume={() => setPhase('playing')}
          onOpenSettings={() => setModal('settings')}
          onLeaveMatch={() => {
            if (activeRoom) {
              multiplayerClient.leaveRoom();
              setActiveRoom(null);
            }
            engineRef.current?.setMode('lobby');
            setPhase('lobby');
          }}
        />
      )}

      {phase === 'gameover' && matchSummary && (
        <MatchResultModal
          summary={matchSummary}
          onPlayAgain={launchSoloMatch}
          onReturnLobby={() => {
            setMatchSummary(null);
            engineRef.current?.setMode('lobby');
            setPhase('lobby');
          }}
        />
      )}

      <LobbyModals
        modal={modal}
        profile={profile}
        settings={settings}
        connectionStatus={connStatus}
        connectionError={connError}
        rooms={rooms}
        activeRoom={activeRoom}
        localPlayerId={localPlayerId}
        canClaimDaily={canClaimDaily}
        onClose={() => setModal(null)}
        onUpdateProfile={updateProfile}
        onUpdateSettings={updateSettings}
        onGoogleLogin={async () => {
          const p = await loginWithGoogle();
          updateProfile(p);
        }}
        onEmailLogin={async (email, password) => {
          const p = await loginWithEmail(email, password);
          updateProfile(p);
        }}
        onEmailRegister={async (email, password, username) => {
          const p = await registerWithEmail(email, password, username);
          updateProfile(p);
        }}
        onGuestLogin={async () => {
          const p = await loginAsGuest();
          updateProfile(p);
        }}
        onLogout={async () => {
          const p = await logoutAccount();
          updateProfile(p);
        }}
        onCreateRoom={async (name, isPrivate) => {
          const res = await multiplayerClient.createRoom({
            roomName: name,
            isPrivate,
            username: profile.username,
            characterId: profile.characterId,
          });
          if (!res.ok) return res.error || 'Could not create room.';
          if (res.room) {
            setActiveRoom(res.room);
            setLocalPlayerId(multiplayerClient.localPlayerId);
          }
          return null;
        }}
        onJoinRoom={async (roomId) => {
          const res = await multiplayerClient.joinRoom({
            roomId,
            username: profile.username,
            characterId: profile.characterId,
          });
          if (!res.ok) return res.error || 'Could not join room.';
          if (res.room) {
            setActiveRoom(res.room);
            setLocalPlayerId(multiplayerClient.localPlayerId);
          }
          return null;
        }}
        onToggleReady={(ready) => multiplayerClient.setReady(ready)}
        onLeaveRoom={() => {
          multiplayerClient.leaveRoom();
          setActiveRoom(null);
        }}
        onStartMultiplayerMatch={async () => {
          const res = await multiplayerClient.startMatch();
          return res.ok ? null : res.error || 'Failed to start match.';
        }}
        onStartOfflinePractice={() => {
          setModal(null);
          launchSoloMatch();
        }}
        onReconnectServer={() => multiplayerClient.connect(settings.backendUrl)}
        onClaimDaily={() => {
          if (!canClaimDaily) return;
          updateProfile({
            ...profile,
            coins: profile.coins + 75,
            lastDailyClaim: todayDate,
          });
        }}
        onBuySkin={(skinId, price) => {
          const res = purchaseShopItem(profile, skinId, price);
          if (!res.ok) return res.reason || 'Purchase failed.';
          updateProfile({ ...res.profile, characterId: skinId });
          return null;
        }}
      />
    </div>
  );
}

export default function App() {
  return (
    <AppErrorBoundary>
      <NightGameShell />
    </AppErrorBoundary>
  );
}
