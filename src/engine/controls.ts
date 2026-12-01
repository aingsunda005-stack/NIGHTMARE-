import type { HospitalSceneEngine } from './HospitalScene';

export interface KeyboardControlCallbacks {
  onPauseToggle: () => void;
  onUseMedkit: () => void;
  onUseBattery: () => void;
  onUnlockAudio: () => void;
}

export class GameInputController {
  private engine: HospitalSceneEngine;
  private callbacks: KeyboardControlCallbacks;
  private keys = new Set<string>();
  private sensitivity = 1.0;
  private invertY = false;
  private crouchToggled = false;
  private draggingLook = false;
  private lastPointerX = 0;
  private lastPointerY = 0;
  private touchAnalog = { x: 0, y: 0 };
  private touchSprint = false;
  private isPlaying = false;

  constructor(engine: HospitalSceneEngine, callbacks: KeyboardControlCallbacks) {
    this.engine = engine;
    this.callbacks = callbacks;
    window.addEventListener('keydown', this.onKeyDown);
    window.addEventListener('keyup', this.onKeyUp);
    window.addEventListener('mousemove', this.onMouseMove);
    window.addEventListener('mouseup', this.onMouseUp);
    window.addEventListener('blur', this.onBlur);
    document.addEventListener('visibilitychange', this.onVisibility);
  }

  public setPlaying(playing: boolean): void {
    this.isPlaying = playing;
    if (!playing) {
      this.keys.clear();
      this.crouchToggled = false;
      this.touchAnalog = { x: 0, y: 0 };
      this.touchSprint = false;
      this.draggingLook = false;
      this.syncAxes();
      try {
        if (document.pointerLockElement) {
          document.exitPointerLock?.();
        }
      } catch {
        // ignore
      }
    }
  }

  public setSensitivity(sens: number, invertY: boolean): void {
    this.sensitivity = sens;
    this.invertY = invertY;
  }

  public setTouchAnalog(x: number, y: number): void {
    this.touchAnalog.x = x;
    this.touchAnalog.y = y;
    this.syncAxes();
  }

  public setTouchSprint(sprint: boolean): void {
    this.touchSprint = sprint;
    this.syncAxes();
  }

  public toggleTouchCrouch(): boolean {
    this.crouchToggled = !this.crouchToggled;
    this.syncAxes();
    return this.crouchToggled;
  }

  public attachCanvasPointer(canvas: HTMLCanvasElement): () => void {
    const onPointerDown = (e: PointerEvent) => {
      if (!this.isPlaying) return;
      this.callbacks.onUnlockAudio();
      if (e.pointerType === 'mouse') {
        this.draggingLook = true;
        this.lastPointerX = e.clientX;
        this.lastPointerY = e.clientY;
        try {
          canvas.requestPointerLock?.();
        } catch {
          // Pointer lock optional fallback to drag-look
        }
      }
    };
    canvas.addEventListener('pointerdown', onPointerDown);
    return () => {
      canvas.removeEventListener('pointerdown', onPointerDown);
    };
  }

  private onKeyDown = (e: KeyboardEvent): void => {
    const tag = (e.target as HTMLElement | null)?.tagName;
    if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT') return;

    if (e.code === 'Escape' || e.code === 'KeyP') {
      if (this.isPlaying || document.body.dataset.state === 'paused') {
        e.preventDefault();
        this.callbacks.onPauseToggle();
      }
      return;
    }

    if (!this.isPlaying) return;
    this.callbacks.onUnlockAudio();

    if (!e.repeat) {
      if (e.code === 'Space') {
        e.preventDefault();
        this.engine.setInputState({ jumpPressed: true });
      } else if (e.code === 'KeyE') {
        this.engine.setInputState({ interactPressed: true });
      } else if (e.code === 'KeyF') {
        this.engine.setInputState({ flashlightPressed: true });
      } else if (e.code === 'KeyQ') {
        this.engine.setInputState({ radioPressed: true });
      } else if (e.code === 'KeyC') {
        this.crouchToggled = !this.crouchToggled;
      } else if (e.code === 'Digit1') {
        this.callbacks.onUseMedkit();
      } else if (e.code === 'Digit2') {
        this.callbacks.onUseBattery();
      }
    }

    this.keys.add(e.code);
    this.syncAxes();
  };

  private onKeyUp = (e: KeyboardEvent): void => {
    this.keys.delete(e.code);
    this.syncAxes();
  };

  private onMouseMove = (e: MouseEvent): void => {
    if (!this.isPlaying) return;
    const locked = Boolean(document.pointerLockElement);
    if (!locked && !this.draggingLook) return;

    const dx = locked ? e.movementX : e.clientX - this.lastPointerX;
    const dy = locked ? e.movementY : e.clientY - this.lastPointerY;
    this.lastPointerX = e.clientX;
    this.lastPointerY = e.clientY;

    const mult = 0.0024 * this.sensitivity;
    this.engine.addLookDelta(dx * mult, (this.invertY ? -dy : dy) * mult);
  };

  private onMouseUp = (): void => {
    this.draggingLook = false;
  };

  private onBlur = (): void => {
    this.keys.clear();
    this.draggingLook = false;
    this.touchAnalog = { x: 0, y: 0 };
    this.syncAxes();
  };

  private onVisibility = (): void => {
    if (document.hidden) {
      this.onBlur();
    }
  };

  private syncAxes(): void {
    let kx = 0;
    let ky = 0;
    if (this.keys.has('KeyW') || this.keys.has('ArrowUp')) ky += 1;
    if (this.keys.has('KeyS') || this.keys.has('ArrowDown')) ky -= 1;
    if (this.keys.has('KeyD') || this.keys.has('ArrowRight')) kx += 1;
    if (this.keys.has('KeyA') || this.keys.has('ArrowLeft')) kx -= 1;

    const moveX = Math.max(-1, Math.min(1, kx + this.touchAnalog.x));
    const moveY = Math.max(-1, Math.min(1, ky + this.touchAnalog.y));
    const sprint = this.keys.has('ShiftLeft') || this.keys.has('ShiftRight') || this.touchSprint;
    const crouch = this.crouchToggled || this.keys.has('ControlLeft');

    this.engine.setInputState({ moveX, moveY, sprint, crouch });
  }

  public dispose(): void {
    window.removeEventListener('keydown', this.onKeyDown);
    window.removeEventListener('keyup', this.onKeyUp);
    window.removeEventListener('mousemove', this.onMouseMove);
    window.removeEventListener('mouseup', this.onMouseUp);
    window.removeEventListener('blur', this.onBlur);
    document.removeEventListener('visibilitychange', this.onVisibility);
  }
}
