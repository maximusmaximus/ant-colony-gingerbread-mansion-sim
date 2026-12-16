import * as THREE from 'three';

export interface ProceduralTexturePack {
  gingerbreadMap: THREE.CanvasTexture;
  gingerbreadBump: THREE.CanvasTexture;
  gingerbreadRough: THREE.CanvasTexture;
  frostingBump: THREE.CanvasTexture;
  soilMap: THREE.CanvasTexture;
  soilBump: THREE.CanvasTexture;
  soilTopMap: THREE.CanvasTexture;
  walnutMap: THREE.CanvasTexture;
  waferShingleMap: THREE.CanvasTexture;
  waferShingleBump: THREE.CanvasTexture;
  interiorFloorMap: THREE.CanvasTexture;
  peppermintRedMap: THREE.CanvasTexture;
  peppermintGreenMap: THREE.CanvasTexture;
  candyCaneMap: THREE.CanvasTexture;
  sugarCrystalBump: THREE.CanvasTexture;
  sugarGlassMap: THREE.CanvasTexture;
  mmMaps: Record<string, THREE.CanvasTexture>;
  dispose(): void;
}

// Deterministic PRNG for consistent crisp procedural textures
function mulberry32(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function makeCanvas(w: number, h: number): [HTMLCanvasElement, CanvasRenderingContext2D] {
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  const ctx = c.getContext('2d')!;
  return [c, ctx];
}

function finalizeTexture(
  canvas: HTMLCanvasElement,
  isColor: boolean,
  repeatX = 1,
  repeatY = 1
): THREE.CanvasTexture {
  const tex = new THREE.CanvasTexture(canvas);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(repeatX, repeatY);
  tex.anisotropy = 8;
  if (isColor) {
    tex.colorSpace = THREE.SRGBColorSpace;
  }
  tex.needsUpdate = true;
  return tex;
}

function createGingerbreadTextures(): {
  map: THREE.CanvasTexture;
  bump: THREE.CanvasTexture;
  rough: THREE.CanvasTexture;
} {
  const size = 512;
  const rand = mulberry32(104729);

  const [cCol, ctxCol] = makeCanvas(size, size);
  const [cBump, ctxBump] = makeCanvas(size, size);
  const [cRough, ctxRough] = makeCanvas(size, size);

  // Rich baked spiced gingerbread base
  const grad = ctxCol.createRadialGradient(size * 0.5, size * 0.5, size * 0.08, size * 0.5, size * 0.5, size * 0.72);
  grad.addColorStop(0, '#c67d3b');
  grad.addColorStop(0.7, '#b46a2c');
  grad.addColorStop(1, '#9c5620');
  ctxCol.fillStyle = grad;
  ctxCol.fillRect(0, 0, size, size);

  ctxBump.fillStyle = '#808080';
  ctxBump.fillRect(0, 0, size, size);

  ctxRough.fillStyle = '#b0b0b0';
  ctxRough.fillRect(0, 0, size, size);

  // Subtle baked biscuit mottling
  for (let i = 0; i < 900; i++) {
    const x = rand() * size;
    const y = rand() * size;
    const r = 4 + rand() * 18;
    const warm = rand() > 0.45;
    ctxCol.fillStyle = warm ? 'rgba(218, 152, 84, 0.08)' : 'rgba(110, 52, 16, 0.08)';
    ctxCol.beginPath();
    ctxCol.arc(x, y, r, 0, Math.PI * 2);
    ctxCol.fill();

    ctxBump.fillStyle = warm ? 'rgba(210,210,210,0.08)' : 'rgba(55,55,55,0.08)';
    ctxBump.beginPath();
    ctxBump.arc(x, y, r, 0, Math.PI * 2);
    ctxBump.fill();
  }

  // Baked air pores & spice speckles (clove/cinnamon/ginger grains)
  for (let i = 0; i < 4200; i++) {
    const x = rand() * size;
    const y = rand() * size;
    const r = 0.6 + rand() * 2.4;
    const type = rand();
    if (type < 0.42) {
      // Tiny dark air pit
      ctxCol.fillStyle = 'rgba(72, 34, 10, 0.34)';
      ctxBump.fillStyle = 'rgba(20, 20, 20, 0.45)';
      ctxRough.fillStyle = 'rgba(235, 235, 235, 0.35)';
    } else if (type < 0.78) {
      // Spice grain
      ctxCol.fillStyle = 'rgba(128, 60, 18, 0.25)';
      ctxBump.fillStyle = 'rgba(165, 165, 165, 0.28)';
      ctxRough.fillStyle = 'rgba(180, 180, 180, 0.25)';
    } else {
      // Tiny baked sugar sparkle
      ctxCol.fillStyle = 'rgba(255, 224, 178, 0.28)';
      ctxBump.fillStyle = 'rgba(235, 235, 235, 0.38)';
      ctxRough.fillStyle = 'rgba(75, 75, 75, 0.4)';
    }
    ctxCol.beginPath();
    ctxCol.arc(x, y, r, 0, Math.PI * 2);
    ctxCol.fill();

    ctxBump.beginPath();
    ctxBump.arc(x, y, r, 0, Math.PI * 2);
    ctxBump.fill();

    ctxRough.beginPath();
    ctxRough.arc(x, y, r, 0, Math.PI * 2);
    ctxRough.fill();
  }

  // Faint baked cookie panel seams
  ctxCol.strokeStyle = 'rgba(85, 40, 12, 0.16)';
  ctxCol.lineWidth = 2;
  for (let y = 64; y < size; y += 64) {
    ctxCol.beginPath();
    ctxCol.moveTo(0, y);
    ctxCol.lineTo(size, y);
    ctxCol.stroke();
  }

  return {
    map: finalizeTexture(cCol, true, 2, 2),
    bump: finalizeTexture(cBump, false, 2, 2),
    rough: finalizeTexture(cRough, false, 2, 2),
  };
}

function createFrostingBump(): THREE.CanvasTexture {
  const size = 256;
  const rand = mulberry32(4211);
  const [c, ctx] = makeCanvas(size, size);
  ctx.fillStyle = '#888888';
  ctx.fillRect(0, 0, size, size);

  // Soft whipped royal icing swirls
  for (let y = 0; y < size; y += 10) {
    ctx.strokeStyle = `rgba(215, 215, 215, ${0.14 + rand() * 0.12})`;
    ctx.lineWidth = 4 + rand() * 4;
    ctx.beginPath();
    for (let x = 0; x <= size; x += 16) {
      const yy = y + Math.sin((x / size) * Math.PI * 4 + y * 0.12) * 3.5;
      if (x === 0) ctx.moveTo(x, yy);
      else ctx.lineTo(x, yy);
    }
    ctx.stroke();
  }
  for (let i = 0; i < 1800; i++) {
    const x = rand() * size;
    const y = rand() * size;
    ctx.fillStyle = rand() > 0.5 ? 'rgba(245,245,245,0.22)' : 'rgba(95,95,95,0.16)';
    ctx.fillRect(x, y, 2, 2);
  }
  return finalizeTexture(c, false, 3, 3);
}

function createSoilTextures(): {
  sideMap: THREE.CanvasTexture;
  sideBump: THREE.CanvasTexture;
  topMap: THREE.CanvasTexture;
} {
  const w = 512;
  const h = 256;
  const rand = mulberry32(77311);
  const [cCol, ctxCol] = makeCanvas(w, h);
  const [cBump, ctxBump] = makeCanvas(w, h);

  // Realistic geological soil strata from rich dark topsoil down to loamy ochre clay
  const strata = ctxCol.createLinearGradient(0, 0, 0, h);
  strata.addColorStop(0.0, '#3d2817');
  strata.addColorStop(0.16, '#4f331c');
  strata.addColorStop(0.45, '#6b4728');
  strata.addColorStop(0.75, '#59391f');
  strata.addColorStop(1.0, '#3e2614');
  ctxCol.fillStyle = strata;
  ctxCol.fillRect(0, 0, w, h);

  ctxBump.fillStyle = '#808080';
  ctxBump.fillRect(0, 0, w, h);

  // Wavy organic strata bands
  for (let band = 0; band < 14; band++) {
    const baseY = (band / 14) * h;
    ctxCol.strokeStyle = band % 2 === 0 ? 'rgba(135, 92, 52, 0.16)' : 'rgba(42, 24, 10, 0.18)';
    ctxCol.lineWidth = 6 + rand() * 14;
    ctxCol.beginPath();
    for (let x = 0; x <= w; x += 16) {
      const y = baseY + Math.sin((x / w) * Math.PI * 2 * (1 + (band % 3)) + band) * 7;
      if (x === 0) ctxCol.moveTo(x, y);
      else ctxCol.lineTo(x, y);
    }
    ctxCol.stroke();
  }

  // Soil granules, sand flecks, and small buried pebbles
  for (let i = 0; i < 6500; i++) {
    const x = rand() * w;
    const y = rand() * h;
    const r = 0.6 + rand() * 2.2;
    const p = rand();
    if (p < 0.04) {
      // Small mineral pebble
      ctxCol.fillStyle = 'rgba(168, 146, 118, 0.65)';
      ctxBump.fillStyle = 'rgba(240, 240, 240, 0.7)';
      ctxCol.beginPath();
      ctxCol.ellipse(x, y, r * 1.9, r * 1.2, rand() * Math.PI, 0, Math.PI * 2);
      ctxCol.fill();
      ctxBump.beginPath();
      ctxBump.ellipse(x, y, r * 1.9, r * 1.2, rand() * Math.PI, 0, Math.PI * 2);
      ctxBump.fill();
    } else if (p < 0.5) {
      ctxCol.fillStyle = 'rgba(34, 18, 8, 0.34)';
      ctxBump.fillStyle = 'rgba(35, 35, 35, 0.42)';
      ctxCol.fillRect(x, y, r, r);
      ctxBump.fillRect(x, y, r, r);
    } else {
      ctxCol.fillStyle = 'rgba(155, 108, 66, 0.26)';
      ctxBump.fillStyle = 'rgba(195, 195, 195, 0.36)';
      ctxCol.fillRect(x, y, r, r);
      ctxBump.fillRect(x, y, r, r);
    }
  }

  // Delicate topsoil rootlets near the upper rim
  ctxCol.strokeStyle = 'rgba(138, 108, 72, 0.25)';
  ctxCol.lineWidth = 1;
  for (let i = 0; i < 36; i++) {
    let rx = rand() * w;
    let ry = 2 + rand() * 14;
    ctxCol.beginPath();
    ctxCol.moveTo(rx, ry);
    for (let seg = 0; seg < 6; seg++) {
      rx += (rand() - 0.5) * 10;
      ry += 4 + rand() * 7;
      ctxCol.lineTo(rx, ry);
    }
    ctxCol.stroke();
  }

  // Topsoil lawn terrace texture (rich soil + subtle powdered sugar frosting dust near center)
  const [cTop, ctxTop] = makeCanvas(512, 512);
  ctxTop.fillStyle = '#472e19';
  ctxTop.fillRect(0, 0, 512, 512);
  for (let i = 0; i < 8000; i++) {
    const x = rand() * 512;
    const y = rand() * 512;
    const r = 0.8 + rand() * 2.6;
    ctxTop.fillStyle = rand() > 0.5 ? 'rgba(98, 66, 36, 0.32)' : 'rgba(38, 22, 10, 0.32)';
    ctxTop.beginPath();
    ctxTop.arc(x, y, r, 0, Math.PI * 2);
    ctxTop.fill();
  }
  // Soft sugar-snow dusting around the mansion courtyard
  const sugarDust = ctxTop.createRadialGradient(256, 256, 70, 256, 256, 240);
  sugarDust.addColorStop(0, 'rgba(255, 248, 240, 0.36)');
  sugarDust.addColorStop(0.65, 'rgba(255, 245, 232, 0.14)');
  sugarDust.addColorStop(1, 'rgba(255, 245, 232, 0)');
  ctxTop.fillStyle = sugarDust;
  ctxTop.fillRect(0, 0, 512, 512);

  return {
    sideMap: finalizeTexture(cCol, true, 1, 1),
    sideBump: finalizeTexture(cBump, false, 1, 1),
    topMap: finalizeTexture(cTop, true, 1, 1),
  };
}

function createWalnutTexture(): THREE.CanvasTexture {
  const [c, ctx] = makeCanvas(512, 256);
  const rand = mulberry32(9901);
  ctx.fillStyle = '#2d1a0f';
  ctx.fillRect(0, 0, 512, 256);
  for (let y = 0; y < 256; y += 2) {
    const tone = 30 + Math.floor(Math.sin(y * 0.08 + rand() * 0.3) * 14 + rand() * 10);
    ctx.strokeStyle = `rgba(${tone + 26}, ${tone + 6}, ${Math.max(5, tone - 10)}, 0.45)`;
    ctx.lineWidth = 2;
    ctx.beginPath();
    for (let x = 0; x <= 512; x += 32) {
      const yy = y + Math.sin(x * 0.015 + y * 0.04) * 3;
      if (x === 0) ctx.moveTo(x, yy);
      else ctx.lineTo(x, yy);
    }
    ctx.stroke();
  }
  return finalizeTexture(c, true, 2, 1);
}

function createWaferShingleTextures(): {
  map: THREE.CanvasTexture;
  bump: THREE.CanvasTexture;
} {
  const size = 512;
  const [cCol, ctxCol] = makeCanvas(size, size);
  const [cBump, ctxBump] = makeCanvas(size, size);

  ctxCol.fillStyle = '#4e2a17';
  ctxCol.fillRect(0, 0, size, size);
  ctxBump.fillStyle = '#303030';
  ctxBump.fillRect(0, 0, size, size);

  const rows = 8;
  const cols = 8;
  const tileW = size / cols;
  const tileH = size / rows;

  for (let r = 0; r < rows; r++) {
    const offset = (r % 2) * (tileW * 0.5);
    for (let col = -1; col <= cols; col++) {
      const x = col * tileW + offset;
      const y = r * tileH;

      // Scalloped chocolate-wafer shingle
      const g = ctxCol.createLinearGradient(x, y, x, y + tileH);
      g.addColorStop(0, '#784225');
      g.addColorStop(0.75, '#5d3119');
      g.addColorStop(1, '#44200e');
      ctxCol.fillStyle = g;
      ctxCol.beginPath();
      ctxCol.roundRect(x + 3, y + 2, tileW - 6, tileH - 4, [6, 6, 18, 18]);
      ctxCol.fill();

      // Subtle wafer waffle score lines
      ctxCol.strokeStyle = 'rgba(165, 102, 58, 0.28)';
      ctxCol.lineWidth = 1.5;
      ctxCol.strokeRect(x + 9, y + 8, tileW - 18, tileH - 22);

      // Royal icing scallop edge along bottom of each shingle
      ctxCol.strokeStyle = 'rgba(255, 248, 240, 0.85)';
      ctxCol.lineWidth = 3.5;
      ctxCol.beginPath();
      ctxCol.arc(x + tileW * 0.5, y + tileH - 18, tileW * 0.36, 0.15 * Math.PI, 0.85 * Math.PI);
      ctxCol.stroke();

      ctxBump.fillStyle = '#d4d4d4';
      ctxBump.beginPath();
      ctxBump.roundRect(x + 3, y + 2, tileW - 6, tileH - 4, [6, 6, 18, 18]);
      ctxBump.fill();
    }
  }

  return {
    map: finalizeTexture(cCol, true, 3, 2),
    bump: finalizeTexture(cBump, false, 3, 2),
  };
}

function createInteriorFloorTexture(): THREE.CanvasTexture {
  const size = 256;
  const [c, ctx] = makeCanvas(size, size);
  const step = 32;
  for (let y = 0; y < size; y += step) {
    for (let x = 0; x < size; x += step) {
      const odd = ((x / step) + (y / step)) % 2 === 0;
      ctx.fillStyle = odd ? '#d8a66a' : '#8e5124';
      ctx.fillRect(x, y, step, step);
      ctx.strokeStyle = 'rgba(255, 240, 220, 0.22)';
      ctx.strokeRect(x + 1, y + 1, step - 2, step - 2);
    }
  }
  return finalizeTexture(c, true, 3, 3);
}

function createPeppermintTexture(stripeHex: string): THREE.CanvasTexture {
  const size = 256;
  const [c, ctx] = makeCanvas(size, size);
  const cx = size / 2;
  const cy = size / 2;

  ctx.fillStyle = '#fff9f5';
  ctx.fillRect(0, 0, size, size);

  // Swirled peppermint pinwheel spokes
  const spokes = 8;
  ctx.fillStyle = stripeHex;
  for (let i = 0; i < spokes; i++) {
    const baseAngle = (i / spokes) * Math.PI * 2;
    ctx.beginPath();
    ctx.moveTo(cx, cy);
    for (let r = 0; r <= cx; r += 4) {
      const a = baseAngle + (r / cx) * 1.15;
      ctx.lineTo(cx + Math.cos(a) * r, cy + Math.sin(a) * r);
    }
    for (let r = cx; r >= 0; r -= 4) {
      const a = baseAngle + 0.34 + (r / cx) * 1.15;
      ctx.lineTo(cx + Math.cos(a) * r, cy + Math.sin(a) * r);
    }
    ctx.closePath();
    ctx.fill();
  }

  // Glossy candy center dot
  ctx.fillStyle = '#ffffff';
  ctx.beginPath();
  ctx.arc(cx, cy, 12, 0, Math.PI * 2);
  ctx.fill();

  return finalizeTexture(c, true, 1, 1);
}

function createCandyCaneTexture(): THREE.CanvasTexture {
  const size = 256;
  const [c, ctx] = makeCanvas(size, size);
  ctx.fillStyle = '#fff8f6';
  ctx.fillRect(0, 0, size, size);

  // Diagonal barber-pole peppermint stripes
  for (let i = -size; i < size * 2; i += 48) {
    ctx.fillStyle = '#e02130';
    ctx.beginPath();
    ctx.moveTo(i, 0);
    ctx.lineTo(i + 20, 0);
    ctx.lineTo(i + 20 - size, size);
    ctx.lineTo(i - size, size);
    ctx.closePath();
    ctx.fill();

    // Fine thin parallel accent stripe
    ctx.fillStyle = '#ff6b78';
    ctx.beginPath();
    ctx.moveTo(i + 25, 0);
    ctx.lineTo(i + 30, 0);
    ctx.lineTo(i + 30 - size, size);
    ctx.lineTo(i + 25 - size, size);
    ctx.closePath();
    ctx.fill();
  }
  return finalizeTexture(c, true, 1, 3);
}

function createSugarCrystalBump(): THREE.CanvasTexture {
  const size = 256;
  const rand = mulberry32(314159);
  const [c, ctx] = makeCanvas(size, size);
  ctx.fillStyle = '#757575';
  ctx.fillRect(0, 0, size, size);
  for (let i = 0; i < 4800; i++) {
    const x = rand() * size;
    const y = rand() * size;
    const s = 1 + rand() * 2.8;
    const v = Math.floor(150 + rand() * 105);
    ctx.fillStyle = `rgb(${v},${v},${v})`;
    ctx.fillRect(x, y, s, s);
  }
  return finalizeTexture(c, false, 2, 2);
}

function createSugarGlassTexture(): THREE.CanvasTexture {
  const size = 256;
  const [c, ctx] = makeCanvas(size, size);
  const g = ctx.createRadialGradient(128, 128, 10, 128, 128, 150);
  g.addColorStop(0, '#fff2c2');
  g.addColorStop(0.65, '#ffd075');
  g.addColorStop(1, '#e69b38');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, size, size);

  // Royal icing leaded diamond/cross mullions
  ctx.strokeStyle = '#fff9f0';
  ctx.lineWidth = 10;
  ctx.strokeRect(5, 5, size - 10, size - 10);
  ctx.lineWidth = 7;
  ctx.beginPath();
  ctx.moveTo(128, 0);
  ctx.lineTo(128, 256);
  ctx.moveTo(0, 128);
  ctx.lineTo(256, 128);
  ctx.stroke();

  return finalizeTexture(c, true, 1, 1);
}

function createMMTexture(hex: string): THREE.CanvasTexture {
  const size = 256;
  const [c, ctx] = makeCanvas(size, size);
  ctx.fillStyle = hex;
  ctx.fillRect(0, 0, size, size);

  // Subtle candy shell sheen variation
  const g = ctx.createRadialGradient(size * 0.5, size * 0.5, 8, size * 0.5, size * 0.5, size * 0.45);
  g.addColorStop(0, 'rgba(255,255,255,0.14)');
  g.addColorStop(1, 'rgba(0,0,0,0.1)');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, size, size);

  // Crisp brand-style lowercase "m" centered on the sphere UV front & back
  ctx.fillStyle = 'rgba(255, 255, 255, 0.94)';
  ctx.font = '900 72px Georgia, serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText('m', size * 0.25, size * 0.52);
  ctx.fillText('m', size * 0.75, size * 0.52);

  return finalizeTexture(c, true, 1, 1);
}

export function createProceduralTextures(): ProceduralTexturePack {
  const ginger = createGingerbreadTextures();
  const frostingBump = createFrostingBump();
  const soil = createSoilTextures();
  const walnutMap = createWalnutTexture();
  const wafer = createWaferShingleTextures();
  const interiorFloorMap = createInteriorFloorTexture();
  const peppermintRedMap = createPeppermintTexture('#de1e33');
  const peppermintGreenMap = createPeppermintTexture('#1c9c56');
  const candyCaneMap = createCandyCaneTexture();
  const sugarCrystalBump = createSugarCrystalBump();
  const sugarGlassMap = createSugarGlassTexture();

  const mmPalette: Record<string, string> = {
    red: '#e1252c',
    blue: '#1678d8',
    green: '#27a844',
    yellow: '#f6c915',
    orange: '#f26a1b',
    brown: '#5b331b',
  };
  const mmMaps: Record<string, THREE.CanvasTexture> = {};
  for (const [key, hex] of Object.entries(mmPalette)) {
    mmMaps[key] = createMMTexture(hex);
  }

  const all: THREE.Texture[] = [
    ginger.map,
    ginger.bump,
    ginger.rough,
    frostingBump,
    soil.sideMap,
    soil.sideBump,
    soil.topMap,
    walnutMap,
    wafer.map,
    wafer.bump,
    interiorFloorMap,
    peppermintRedMap,
    peppermintGreenMap,
    candyCaneMap,
    sugarCrystalBump,
    sugarGlassMap,
    ...Object.values(mmMaps),
  ];

  return {
    gingerbreadMap: ginger.map,
    gingerbreadBump: ginger.bump,
    gingerbreadRough: ginger.rough,
    frostingBump,
    soilMap: soil.sideMap,
    soilBump: soil.sideBump,
    soilTopMap: soil.topMap,
    walnutMap,
    waferShingleMap: wafer.map,
    waferShingleBump: wafer.bump,
    interiorFloorMap,
    peppermintRedMap,
    peppermintGreenMap,
    candyCaneMap,
    sugarCrystalBump,
    sugarGlassMap,
    mmMaps,
    dispose() {
      for (const tex of all) tex.dispose();
    },
  };
}
