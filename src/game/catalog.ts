import type { GameSettings } from './types';

export interface CharacterSkin {
  id: string;
  name: string;
  role: string;
  price: number;
  coatColor: string;
  accentColor: string;
  description: string;
}

export const CHARACTER_SKINS: CharacterSkin[] = [
  {
    id: 'survivor_jacket',
    name: 'Dr. Ethan Mercer',
    role: 'Night Shift Resident',
    price: 0,
    coatColor: '#2b363c',
    accentColor: '#8b5a2b',
    description: 'Standard dark canvas coat with tactical field pack.',
  },
  {
    id: 'survivor_paramedic',
    name: 'Maya Vance',
    role: 'Trauma Paramedic',
    price: 120,
    coatColor: '#1d3b42',
    accentColor: '#9e1b1b',
    description: 'Emergency responder uniform with crimson medical trim.',
  },
  {
    id: 'survivor_hazmat',
    name: 'Containment Tech',
    role: 'Biohazard Unit',
    price: 220,
    coatColor: '#8e7220',
    accentColor: '#191b1d',
    description: 'Reinforced yellow containment suit built for the Morgue.',
  },
  {
    id: 'survivor_detective',
    name: 'Inspector Cole',
    role: 'Missing Persons',
    price: 300,
    coatColor: '#3b2c25',
    accentColor: '#6b7280',
    description: 'Weathered trench coat from the Blackwood Precinct.',
  },
];

export const AVATAR_OPTIONS = [
  { id: 'avatar_paramedic', label: 'Medic Cross', symbol: '+' },
  { id: 'avatar_watcher', label: 'Watcher Eye', symbol: 'O' },
  { id: 'avatar_skull', label: 'Morgue Tag', symbol: 'X' },
  { id: 'avatar_bolt', label: 'Generator', symbol: 'Z' },
];

export const NEWS_EVENTS = [
  {
    id: 'evt_1',
    date: 'Dec 2026',
    title: 'Ward 4 Quarantine Breach',
    body: 'The Watcher now responds to sprinting footsteps, open flashlights, and emergency scanner bursts. Crouch with [C] when crossing the Central Corridor.',
  },
  {
    id: 'evt_2',
    date: 'Season 01',
    title: '4-Player Co-Op Extraction Live',
    body: 'Create a Public or Private Ward, invite up to 3 teammates, split up to recover all 5 generator components, and escape together through the Foggy Forest gate.',
  },
  {
    id: 'evt_3',
    date: 'Mobile Update',
    body: 'Landscape Android touchscreen analog controls and 4-tier graphics presets (LOW to ULTRA) are tuned for 3 GB RAM devices.',
  },
];

export const DEFAULT_SETTINGS: GameSettings = {
  quality: 'HIGH',
  masterVolume: 0.85,
  sfxVolume: 0.9,
  musicVolume: 0.65,
  mouseSensitivity: 1.0,
  touchSensitivity: 1.0,
  invertY: false,
  showTouchControls: 'auto',
  backendUrl: '',
};

const SETTINGS_STORAGE_KEY = 'nightmare_settings_v1';

export function loadSettings(): GameSettings {
  try {
    const raw = localStorage.getItem(SETTINGS_STORAGE_KEY);
    if (raw) {
      return { ...DEFAULT_SETTINGS, ...(JSON.parse(raw) as Partial<GameSettings>) };
    }
  } catch {
    // ignore
  }
  return { ...DEFAULT_SETTINGS };
}

export function saveSettings(settings: GameSettings): void {
  try {
    localStorage.setItem(SETTINGS_STORAGE_KEY, JSON.stringify(settings));
  } catch {
    // ignore
  }
}
