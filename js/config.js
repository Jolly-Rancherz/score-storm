// Score Storm — shared constants and colour palettes.
export const VERSION = '0.1.0';
export const WORLD_W = 360; // the playfield is always 360 world units wide; height follows the screen

export const PALETTES = {
  neon: {
    bg: '#070B1F', bg2: '#0D1236', grid: 'rgba(90,130,255,0.10)',
    threat: '#FF2E93', player: '#19E6FF', spark: '#FFD23F', warn: '#FF5AB4',
    text: '#EAF2FF', dim: 'rgba(120,150,255,0.16)', solid: false,
  },
  colorblind: { // Okabe-Ito: orange vs sky blue vs yellow, separated by shape and brightness too
    bg: '#060E1A', bg2: '#0B1A2E', grid: 'rgba(86,180,233,0.10)',
    threat: '#E69F00', player: '#56B4E9', spark: '#F0E442', warn: '#FFFFFF',
    text: '#FFFFFF', dim: 'rgba(86,180,233,0.18)', solid: true,
  },
  contrast: {
    bg: '#000000', bg2: '#000000', grid: 'rgba(255,255,255,0.14)',
    threat: '#FFFFFF', player: '#00FFFF', spark: '#FFFF00', warn: '#FF00FF',
    text: '#FFFFFF', dim: 'rgba(255,255,255,0.22)', solid: true,
  },
};

export const SPEED_OPTIONS = [
  { id: 1, label: 'Normal' },
  { id: 0.8, label: 'Slow' },
  { id: 0.65, label: 'Slower' },
  { id: 0.5, label: 'Relaxed' },
];
