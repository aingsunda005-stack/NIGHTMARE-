import * as THREE from 'three';

export interface HospitalTextureSet {
  floorColor: THREE.CanvasTexture;
  floorBump: THREE.CanvasTexture;
  wallColor: THREE.CanvasTexture;
  wallBump: THREE.CanvasTexture;
  asphaltColor: THREE.CanvasTexture;
  metalColor: THREE.CanvasTexture;
  woodDoorColor: THREE.CanvasTexture;
  dispose: () => void;
}

function makeCanvas(size: number): [HTMLCanvasElement, CanvasRenderingContext2D] {
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d')!;
  return [canvas, ctx];
}

function configureTexture(
  canvas: HTMLCanvasElement,
  repeatX: number,
  repeatY: number,
  isColor: boolean,
  maxAnisotropy: number
): THREE.CanvasTexture {
  const tex = new THREE.CanvasTexture(canvas);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(repeatX, repeatY);
  tex.colorSpace = isColor ? THREE.SRGBColorSpace : THREE.NoColorSpace;
  tex.anisotropy = Math.min(8, maxAnisotropy);
  tex.needsUpdate = true;
  return tex;
}

export function createHospitalTextures(maxAnisotropy: number): HospitalTextureSet {
  // 1. Hospital Decayed Checkered Tile Floor + Bump
  const [floorC, fCtx] = makeCanvas(256);
  const [floorBC, fbCtx] = makeCanvas(256);
  const tile = 64;
  for (let y = 0; y < 256; y += tile) {
    for (let x = 0; x < 256; x += tile) {
      const dark = ((x / tile + y / tile) & 1) === 0;
      const base = dark ? 42 : 66;
      const v = base + Math.floor(Math.random() * 12);
      fCtx.fillStyle = `rgb(${v - 4}, ${v + 2}, ${v})`;
      fCtx.fillRect(x, y, tile, tile);

      fbCtx.fillStyle = 'rgb(165,165,165)';
      fbCtx.fillRect(x + 2, y + 2, tile - 4, tile - 4);
      fbCtx.strokeStyle = 'rgb(40,40,40)';
      fbCtx.lineWidth = 3;
      fbCtx.strokeRect(x, y, tile, tile);
    }
  }
  // Grime & water puddles
  for (let i = 0; i < 45; i++) {
    const px = Math.random() * 256;
    const py = Math.random() * 256;
    const r = 6 + Math.random() * 20;
    fCtx.fillStyle = `rgba(18, 24, 22, ${0.15 + Math.random() * 0.25})`;
    fCtx.beginPath();
    fCtx.arc(px, py, r, 0, Math.PI * 2);
    fCtx.fill();
  }

  // 2. Cracked Plaster Hospital Wall + Bump
  const [wallC, wCtx] = makeCanvas(256);
  const [wallBC, wbCtx] = makeCanvas(256);
  wCtx.fillStyle = '#333b39';
  wCtx.fillRect(0, 0, 256, 256);
  // Lower tiled wainscot band
  wCtx.fillStyle = '#232c2a';
  wCtx.fillRect(0, 150, 256, 106);
  wCtx.fillStyle = '#181e1d';
  wCtx.fillRect(0, 146, 256, 6);

  wbCtx.fillStyle = '#888888';
  wbCtx.fillRect(0, 0, 256, 256);
  for (let i = 0; i < 160; i++) {
    const x = Math.random() * 256;
    const y = Math.random() * 256;
    const s = 4 + Math.random() * 18;
    wCtx.fillStyle = `rgba(18, 22, 20, ${0.08 + Math.random() * 0.14})`;
    wCtx.fillRect(x, y, s, s * 0.7);
    wbCtx.fillStyle = `rgba(45, 45, 45, 0.2)`;
    wbCtx.fillRect(x, y, s, s * 0.7);
  }
  // Cracks
  wCtx.strokeStyle = 'rgba(15, 16, 16, 0.55)';
  wbCtx.strokeStyle = 'rgb(20, 20, 20)';
  for (let c = 0; c < 6; c++) {
    let cx = Math.random() * 256;
    let cy = Math.random() * 256;
    wCtx.beginPath();
    wbCtx.beginPath();
    wCtx.moveTo(cx, cy);
    wbCtx.moveTo(cx, cy);
    for (let s = 0; s < 5; s++) {
      cx += (Math.random() - 0.5) * 30;
      cy += Math.random() * 28;
      wCtx.lineTo(cx, cy);
      wbCtx.lineTo(cx, cy);
    }
    wCtx.stroke();
    wbCtx.stroke();
  }

  // 3. Wet Asphalt / Mud Courtyard
  const [aspC, aCtx] = makeCanvas(256);
  aCtx.fillStyle = '#171b1e';
  aCtx.fillRect(0, 0, 256, 256);
  for (let i = 0; i < 650; i++) {
    const g = 18 + Math.floor(Math.random() * 28);
    aCtx.fillStyle = `rgb(${g}, ${g + 3}, ${g + 5})`;
    aCtx.fillRect(Math.random() * 256, Math.random() * 256, 3, 3);
  }

  // 4. Rusted Industrial Metal
  const [metC, mCtx] = makeCanvas(128);
  mCtx.fillStyle = '#32383b';
  mCtx.fillRect(0, 0, 128, 128);
  for (let i = 0; i < 60; i++) {
    mCtx.fillStyle = `rgba(110, 48, 24, ${0.15 + Math.random() * 0.25})`;
    mCtx.fillRect(Math.random() * 128, Math.random() * 128, 14, 8);
  }

  // 5. Reinforced Hospital Door
  const [doorC, dCtx] = makeCanvas(128);
  dCtx.fillStyle = '#3c3128';
  dCtx.fillRect(0, 0, 128, 128);
  dCtx.strokeStyle = '#1f1914';
  dCtx.lineWidth = 6;
  dCtx.strokeRect(4, 4, 120, 120);
  dCtx.fillStyle = '#1d2729';
  dCtx.fillRect(36, 18, 56, 34); // dark reinforced window panel

  const floorColor = configureTexture(floorC, 12, 12, true, maxAnisotropy);
  const floorBump = configureTexture(floorBC, 12, 12, false, maxAnisotropy);
  const wallColor = configureTexture(wallC, 2, 1, true, maxAnisotropy);
  const wallBump = configureTexture(wallBC, 2, 1, false, maxAnisotropy);
  const asphaltColor = configureTexture(aspC, 16, 16, true, maxAnisotropy);
  const metalColor = configureTexture(metC, 1, 1, true, maxAnisotropy);
  const woodDoorColor = configureTexture(doorC, 1, 1, true, maxAnisotropy);

  return {
    floorColor,
    floorBump,
    wallColor,
    wallBump,
    asphaltColor,
    metalColor,
    woodDoorColor,
    dispose: () => {
      floorColor.dispose();
      floorBump.dispose();
      wallColor.dispose();
      wallBump.dispose();
      asphaltColor.dispose();
      metalColor.dispose();
      woodDoorColor.dispose();
    },
  };
}
