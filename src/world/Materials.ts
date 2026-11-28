import * as THREE from 'three';

function hash2(x: number, y: number): number {
  const n = Math.sin(x * 127.1 + y * 311.7) * 43758.5453123;
  return n - Math.floor(n);
}

/**
 * Generates weathered Shushan courtyard stone maps with matte-satin roughness (0.68-0.95)
 * so moonlight produces rich mineral variation WITHOUT blinding mirror-white specular glare.
 */
export function createCourtyardStoneMaps(): {
  map: THREE.CanvasTexture;
  bumpMap: THREE.CanvasTexture;
  roughnessMap: THREE.CanvasTexture;
} {
  const size = 512;
  const albedoC = document.createElement('canvas');
  const bumpC = document.createElement('canvas');
  const roughC = document.createElement('canvas');
  albedoC.width = bumpC.width = roughC.width = size;
  albedoC.height = bumpC.height = roughC.height = size;

  const aCtx = albedoC.getContext('2d')!;
  const bCtx = bumpC.getContext('2d')!;
  const rCtx = roughC.getContext('2d')!;

  aCtx.fillStyle = '#2d3642';
  aCtx.fillRect(0, 0, size, size);
  bCtx.fillStyle = '#888888';
  bCtx.fillRect(0, 0, size, size);
  rCtx.fillStyle = '#d8d8d8';
  rCtx.fillRect(0, 0, size, size);

  const rows = 8;
  const rowH = size / rows;
  for (let row = 0; row < rows; row++) {
    const cols = 4;
    const colW = size / cols;
    const offset = (row % 2) * (colW * 0.5);
    for (let col = -1; col <= cols; col++) {
      const x = col * colW + offset;
      const y = row * rowH;
      const h = hash2(col + row * 7, row * 13 + 3);
      const tone = Math.floor(36 + h * 22);
      const green = Math.floor(tone * 1.12 + 4);
      const blue = Math.floor(tone * 1.24 + 8);

      aCtx.fillStyle = `rgb(${tone},${green},${blue})`;
      aCtx.fillRect(x + 3, y + 3, colW - 6, rowH - 6);

      // Crisp moonlight bevel highlight (top/left) & recessed shadow edge (bottom/right)
      aCtx.strokeStyle = `rgba(156, 192, 214, ${(0.09 + h * 0.07).toFixed(3)})`;
      aCtx.lineWidth = 2;
      aCtx.beginPath();
      aCtx.moveTo(x + 5, y + rowH - 6);
      aCtx.lineTo(x + 5, y + 5);
      aCtx.lineTo(x + colW - 6, y + 5);
      aCtx.stroke();

      aCtx.strokeStyle = 'rgba(8, 13, 20, 0.42)';
      aCtx.beginPath();
      aCtx.moveTo(x + colW - 5, y + 6);
      aCtx.lineTo(x + colW - 5, y + rowH - 5);
      aCtx.lineTo(x + 6, y + rowH - 5);
      aCtx.stroke();

      const bVal = Math.floor(146 + h * 68);
      bCtx.fillStyle = `rgb(${bVal},${bVal},${bVal})`;
      bCtx.fillRect(x + 3, y + 3, colW - 6, rowH - 6);

      // Disciplined stone roughness (172..242 -> roughness 0.67..0.95) with subtle mineral flecks
      const rVal = Math.floor(172 + h * 70);
      rCtx.fillStyle = `rgb(${rVal},${rVal},${rVal})`;
      rCtx.fillRect(x + 3, y + 3, colW - 6, rowH - 6);

      if (h > 0.42) {
        aCtx.strokeStyle = 'rgba(12, 18, 26, 0.36)';
        aCtx.lineWidth = 1.3;
        aCtx.beginPath();
        aCtx.moveTo(x + 12, y + rowH * (0.28 + (h * 0.35)));
        aCtx.lineTo(x + colW * 0.56, y + rowH * 0.55);
        aCtx.lineTo(x + colW - 14, y + rowH * 0.72);
        aCtx.stroke();
      }

      aCtx.strokeStyle = '#111720';
      aCtx.lineWidth = 5;
      aCtx.strokeRect(x, y, colW, rowH);
      bCtx.strokeStyle = '#181818';
      bCtx.lineWidth = 5;
      bCtx.strokeRect(x, y, colW, rowH);

      if (h > 0.68) {
        aCtx.fillStyle = 'rgba(30, 66, 54, 0.46)';
        aCtx.fillRect(x + 2, y + rowH - 8, colW * 0.44, 7);
      }
    }
  }

  for (let i = 0; i < 3200; i++) {
    const px = hash2(i, 1.3) * size;
    const py = hash2(i, 9.7) * size;
    const r = 1 + hash2(i, 4.1) * 3.0;
    const light = hash2(i, 6.2) > 0.5;
    aCtx.fillStyle = light ? 'rgba(170,192,214,0.05)' : 'rgba(8,12,18,0.12)';
    aCtx.fillRect(px, py, r, r);
  }

  const wrap = (c: HTMLCanvasElement, srgb: boolean) => {
    const tex = new THREE.CanvasTexture(c);
    tex.wrapS = THREE.RepeatWrapping;
    tex.wrapT = THREE.RepeatWrapping;
    tex.repeat.set(9, 9);
    tex.anisotropy = 8;
    if (srgb) tex.colorSpace = THREE.SRGBColorSpace;
    return tex;
  };

  return {
    map: wrap(albedoC, true),
    bumpMap: wrap(bumpC, false),
    roughnessMap: wrap(roughC, false),
  };
}

/**
 * Carved moonlit jade-stone bridge deck maps with subtle side key-fret inlays
 * and disciplined satin roughness (0.58-0.88) for corridor bridges.
 */
export function createJadeBridgeDeckMaps(): {
  map: THREE.CanvasTexture;
  bumpMap: THREE.CanvasTexture;
  roughnessMap: THREE.CanvasTexture;
} {
  const w = 512;
  const h = 512;
  const albedoC = document.createElement('canvas');
  const bumpC = document.createElement('canvas');
  const roughC = document.createElement('canvas');
  albedoC.width = bumpC.width = roughC.width = w;
  albedoC.height = bumpC.height = roughC.height = h;

  const aCtx = albedoC.getContext('2d')!;
  const bCtx = bumpC.getContext('2d')!;
  const rCtx = roughC.getContext('2d')!;

  aCtx.fillStyle = '#334654';
  aCtx.fillRect(0, 0, w, h);
  bCtx.fillStyle = '#868686';
  bCtx.fillRect(0, 0, w, h);
  rCtx.fillStyle = '#c8c8c8';
  rCtx.fillRect(0, 0, w, h);

  const rows = 8;
  const rowH = h / rows;
  for (let row = 0; row < rows; row++) {
    const y = row * rowH;
    const hVal = hash2(row * 5, 11.3);
    const tone = Math.floor(54 + hVal * 18);
    aCtx.fillStyle = `rgb(${tone},${Math.floor(tone * 1.28 + 10)},${Math.floor(tone * 1.38 + 16)})`;
    aCtx.fillRect(28, y + 3, w - 56, rowH - 6);

    // Center spine stone seam & jade runner trim
    aCtx.strokeStyle = 'rgba(14, 22, 30, 0.55)';
    aCtx.lineWidth = 4;
    aCtx.strokeRect(28, y + 2, w - 56, rowH - 4);
    aCtx.strokeStyle = 'rgba(130, 214, 212, 0.18)';
    aCtx.lineWidth = 2;
    aCtx.strokeRect(34, y + 6, w - 68, rowH - 12);

    const bVal = Math.floor(156 + hVal * 52);
    bCtx.fillStyle = `rgb(${bVal},${bVal},${bVal})`;
    bCtx.fillRect(28, y + 3, w - 56, rowH - 6);
    bCtx.strokeStyle = '#202020';
    bCtx.lineWidth = 4;
    bCtx.strokeRect(28, y + 2, w - 56, rowH - 4);

    const rVal = Math.floor(152 + hVal * 48);
    rCtx.fillStyle = `rgb(${rVal},${rVal},${rVal})`;
    rCtx.fillRect(28, y + 3, w - 56, rowH - 6);
  }

  // Carved side border runners
  for (const bx of [0, w - 26]) {
    aCtx.fillStyle = '#283644';
    aCtx.fillRect(bx, 0, 26, h);
    aCtx.strokeStyle = 'rgba(218, 184, 108, 0.42)';
    aCtx.lineWidth = 2;
    aCtx.strokeRect(bx + 3, 2, 20, h - 4);
    bCtx.fillStyle = '#b4b4b4';
    bCtx.fillRect(bx, 0, 26, h);
    rCtx.fillStyle = '#b0b0b0';
    rCtx.fillRect(bx, 0, 26, h);
  }

  for (let i = 0; i < 1800; i++) {
    const px = hash2(i, 2.9) * w;
    const py = hash2(i, 7.3) * h;
    aCtx.fillStyle = hash2(i, 4.7) > 0.5 ? 'rgba(190,235,235,0.04)' : 'rgba(8,14,20,0.10)';
    aCtx.fillRect(px, py, 2, 2);
  }

  const wrap = (c: HTMLCanvasElement, srgb: boolean) => {
    const tex = new THREE.CanvasTexture(c);
    tex.wrapS = THREE.ClampToEdgeWrapping;
    tex.wrapT = THREE.RepeatWrapping;
    tex.repeat.set(1, 2.2);
    tex.anisotropy = 8;
    if (srgb) tex.colorSpace = THREE.SRGBColorSpace;
    return tex;
  };

  return {
    map: wrap(albedoC, true),
    bumpMap: wrap(bumpC, false),
    roughnessMap: wrap(roughC, false),
  };
}

export function createCarvedStoneTexture(): THREE.CanvasTexture {
  const w = 256;
  const h = 512;
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  const ctx = c.getContext('2d')!;

  ctx.fillStyle = '#3a4656';
  ctx.fillRect(0, 0, w, h);

  for (let y = 0; y < h; y += 64) {
    const v = Math.floor(54 + hash2(y, 2.7) * 20);
    ctx.fillStyle = `rgb(${v},${v + 8},${v + 18})`;
    ctx.fillRect(0, y + 2, w, 60);
    ctx.fillStyle = '#181e28';
    ctx.fillRect(0, y, w, 3);
  }

  const drawFret = (y0: number) => {
    ctx.strokeStyle = 'rgba(14, 18, 24, 0.55)';
    ctx.lineWidth = 5;
    ctx.strokeRect(8, y0 + 2, w - 16, 42);
    ctx.strokeStyle = 'rgba(222, 184, 108, 0.54)';
    ctx.lineWidth = 3;
    ctx.strokeRect(8, y0, w - 16, 42);
    for (let x = 18; x < w - 24; x += 28) {
      ctx.strokeRect(x, y0 + 8, 18, 26);
      ctx.strokeRect(x + 5, y0 + 14, 8, 14);
    }
  };
  drawFret(32);
  drawFret(h - 76);

  for (let i = 0; i < 1200; i++) {
    const px = hash2(i, 7.1) * w;
    const py = hash2(i, 12.3) * h;
    ctx.fillStyle = hash2(i, 3.3) > 0.5 ? 'rgba(180,200,220,0.08)' : 'rgba(20,26,34,0.13)';
    ctx.fillRect(px, py, 2, 2);
  }

  const tex = new THREE.CanvasTexture(c);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

export function createLacquerWoodTexture(): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = 256;
  c.height = 256;
  const ctx = c.getContext('2d')!;
  ctx.fillStyle = '#5a1e1f';
  ctx.fillRect(0, 0, 256, 256);

  for (let i = 0; i < 90; i++) {
    const x = (i / 90) * 256;
    const alpha = 0.04 + hash2(i, 5.1) * 0.08;
    ctx.fillStyle = i % 2 === 0 ? `rgba(128,44,38,${alpha})` : `rgba(28,8,10,${alpha})`;
    ctx.fillRect(x, 0, 3, 256);
  }
  ctx.fillStyle = 'rgba(220, 180, 98, 0.6)';
  ctx.fillRect(0, 14, 256, 5);
  ctx.fillRect(0, 236, 256, 5);

  const tex = new THREE.CanvasTexture(c);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

/** Crisp gold-on-lacquer carved archway plaque reading 「锁妖剑台」. */
export function createArchwayPlaqueTexture(): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = 512;
  c.height = 192;
  const ctx = c.getContext('2d')!;

  const bg = ctx.createLinearGradient(0, 0, 0, 192);
  bg.addColorStop(0, '#1e1416');
  bg.addColorStop(0.5, '#33171a');
  bg.addColorStop(1, '#1a1114');
  ctx.fillStyle = bg;
  ctx.fillRect(0, 0, 512, 192);

  // Double antique gold carved frame
  ctx.strokeStyle = '#dfb864';
  ctx.lineWidth = 10;
  ctx.strokeRect(8, 8, 496, 176);
  ctx.strokeStyle = 'rgba(246, 218, 145, 0.55)';
  ctx.lineWidth = 2;
  ctx.strokeRect(20, 20, 472, 152);

  // Corner cloud ornaments
  ctx.fillStyle = '#dfb864';
  for (const [cx, cy] of [[26, 26], [486, 26], [26, 166], [486, 166]]) {
    ctx.beginPath();
    ctx.arc(cx, cy, 7, 0, Math.PI * 2);
    ctx.fill();
  }

  // Carved gilded calligraphy
  ctx.font = 'bold 88px "STKaiti", "KaiTi", "Songti SC", Georgia, serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillStyle = 'rgba(0, 0, 0, 0.6)';
  ctx.fillText('锁 妖 剑 台', 259, 102);
  const gold = ctx.createLinearGradient(0, 50, 0, 140);
  gold.addColorStop(0, '#fff2c2');
  gold.addColorStop(0.5, '#e2bd68');
  gold.addColorStop(1, '#a97f32');
  ctx.fillStyle = gold;
  ctx.fillText('锁 妖 剑 台', 256, 98);

  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

/** Soft radial circular sprite texture so ambient particles are luminous orbs/petals, never squares. */
export function createSoftParticleTexture(kind: 'orb' | 'petal'): THREE.CanvasTexture {
  const size = 64;
  const c = document.createElement('canvas');
  c.width = size;
  c.height = size;
  const ctx = c.getContext('2d')!;
  ctx.clearRect(0, 0, size, size);

  if (kind === 'orb') {
    const g = ctx.createRadialGradient(32, 32, 2, 32, 32, 30);
    g.addColorStop(0, 'rgba(255, 255, 255, 1.0)');
    g.addColorStop(0.35, 'rgba(220, 250, 240, 0.72)');
    g.addColorStop(0.75, 'rgba(120, 215, 200, 0.18)');
    g.addColorStop(1, 'rgba(0, 0, 0, 0.0)');
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, size, size);
  } else {
    // Organic curved peach blossom petal silhouette
    ctx.save();
    ctx.translate(32, 32);
    ctx.rotate(-0.45);
    const g = ctx.createRadialGradient(0, -4, 2, 0, 0, 24);
    g.addColorStop(0, 'rgba(255, 240, 245, 0.98)');
    g.addColorStop(0.65, 'rgba(248, 186, 206, 0.85)');
    g.addColorStop(1, 'rgba(218, 128, 158, 0.0)');
    ctx.fillStyle = g;
    ctx.beginPath();
    ctx.ellipse(0, 0, 14, 22, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  }

  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

export function createXiaoyaoRobeTexture(): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = 256;
  c.height = 256;
  const ctx = c.getContext('2d')!;

  const g = ctx.createLinearGradient(0, 0, 0, 256);
  g.addColorStop(0, '#eef3f7');
  g.addColorStop(0.45, '#d6e4ee');
  g.addColorStop(0.55, '#254a78');
  g.addColorStop(1, '#19355a');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, 256, 256);

  ctx.strokeStyle = 'rgba(255,255,255,0.06)';
  ctx.lineWidth = 1;
  for (let y = 0; y < 256; y += 8) {
    ctx.beginPath();
    ctx.moveTo(0, y);
    ctx.lineTo(256, y);
    ctx.stroke();
  }
  ctx.fillStyle = '#d4af63';
  ctx.fillRect(0, 234, 256, 7);
  ctx.strokeStyle = '#f2d896';
  ctx.lineWidth = 2;
  for (let x = 8; x < 248; x += 24) {
    ctx.strokeRect(x, 214, 14, 14);
  }

  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

export function createShushanSkyDome(panoramaUrl?: string): THREE.Mesh {
  const geo = new THREE.SphereGeometry(140, 56, 36);

  const mat = new THREE.ShaderMaterial({
    side: THREE.BackSide,
    depthWrite: false,
    uniforms: {
      uTime: { value: 0 },
      uPanorama: { value: null as THREE.Texture | null },
      uHasPanorama: { value: 0 },
      uMoonDir: { value: new THREE.Vector3(-0.35, 0.34, -0.87).normalize() },
      uSkyTint: { value: new THREE.Color('#ffffff') },
      uSkyAdd: { value: new THREE.Color('#000000') },
    },
    vertexShader: /* glsl */ `
      varying vec3 vDir;
      varying vec2 vUv;
      void main() {
        vDir = normalize(position);
        vUv = uv;
        gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
      }
    `,
    fragmentShader: /* glsl */ `
      uniform float uTime;
      uniform sampler2D uPanorama;
      uniform float uHasPanorama;
      uniform vec3 uMoonDir;
      uniform vec3 uSkyTint;
      uniform vec3 uSkyAdd;
      varying vec3 vDir;
      varying vec2 vUv;

      float hash(vec2 p) {
        return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453);
      }
      float noise(vec2 p) {
        vec2 i = floor(p), f = fract(p);
        vec2 u = f * f * (3.0 - 2.0 * f);
        return mix(
          mix(hash(i), hash(i + vec2(1.0, 0.0)), u.x),
          mix(hash(i + vec2(0.0, 1.0)), hash(i + vec2(1.0, 1.0)), u.x),
          u.y
        );
      }
      float fbm(vec2 p) {
        float v = 0.0, a = 0.5;
        for (int i = 0; i < 4; i++) {
          v += a * noise(p);
          p *= 2.03;
          a *= 0.5;
        }
        return v;
      }

      void main() {
        vec3 d = normalize(vDir);

        // Luminous twilight Xianxia gradient fallback (never muddy dark)
        vec3 zenith = vec3(0.045, 0.088, 0.195);
        vec3 midSky = vec3(0.105, 0.225, 0.345);
        vec3 horizon = vec3(0.275, 0.410, 0.465);
        vec3 warmBand = vec3(0.76, 0.62, 0.42);
        vec3 below = vec3(0.095, 0.195, 0.270);

        vec3 baseSky = d.y >= 0.0
          ? mix(horizon, mix(midSky, zenith, smoothstep(0.08, 0.72, d.y)), smoothstep(0.0, 0.40, d.y))
          : mix(horizon, below, smoothstep(0.0, -0.38, d.y));

        // Warm golden-peach horizon atmospheric glow
        float horizonGlow = exp(-abs(d.y - 0.02) * 9.5);
        baseSky += warmBand * horizonGlow * 0.24;

        // Subtle drifting luminous golden-cyan cloud wisps across mid/upper sky
        float cloudWisp = 0.0;
        if (d.y > -0.08) {
          vec2 cuv = d.xz / (max(d.y, 0.10) + 0.26) * 1.35 + vec2(uTime * 0.009, -uTime * 0.004);
          float cl1 = fbm(cuv * 1.55);
          float cl2 = fbm(cuv * 2.65 - vec2(uTime * 0.012, 0.0));
          float cl = cl1 * 0.65 + cl2 * 0.35;
          cloudWisp = smoothstep(0.45, 0.80, cl) * smoothstep(-0.06, 0.18, d.y) * smoothstep(0.92, 0.16, d.y);
          vec3 wispCol = mix(vec3(0.96, 0.82, 0.58), vec3(0.46, 0.86, 0.90), smoothstep(0.02, 0.36, d.y));
          baseSky = mix(baseSky, wispCol, cloudWisp * 0.36);
        }

        // Soft moon/sun celestial aura & disc
        float mDot = max(dot(d, normalize(uMoonDir)), 0.0);
        float moonCorona = pow(mDot, 10.0) * 0.32 + pow(mDot, 48.0) * 0.44;
        float moonCore = pow(mDot, 220.0) * 0.55;
        float moonDisc = smoothstep(0.9968, 0.9985, mDot);

        vec3 col = baseSky;
        if (uHasPanorama > 0.5) {
          vec3 pano = texture2D(uPanorama, vUv).rgb;
          // Crisp luminous clarity lift without blowing out highlights
          vec3 crispPano = pano * 1.07 + vec3(0.012, 0.018, 0.024);
          col = mix(baseSky, crispPano, 0.86);

          // Blend subtle animated golden-cyan cloud wisps over the panorama so the sky feels alive
          vec3 driftTint = mix(vec3(0.98, 0.84, 0.56), vec3(0.45, 0.90, 0.88), smoothstep(0.04, 0.34, d.y));
          col += driftTint * cloudWisp * 0.11;

          // Subtle animated emerald-gold twilight aurora veil
          float az = atan(d.z, d.x);
          float auroraWave = sin(az * 4.0 + uTime * 0.28 + sin(az * 7.0 - uTime * 0.18) * 0.7) * 0.5 + 0.5;
          float auroraMask = smoothstep(0.04, 0.20, d.y) * smoothstep(0.48, 0.18, d.y) * pow(auroraWave, 2.2);
          vec3 auroraCol = mix(vec3(0.28, 0.86, 0.76), vec3(0.96, 0.80, 0.46), 0.5 + 0.5 * sin(az * 2.0 + uTime * 0.15));
          col += auroraCol * auroraMask * 0.10;

          // Soft warm atmospheric horizon haze & luminous moon/sun halo
          col += vec3(0.92, 0.78, 0.54) * horizonGlow * 0.08;
          col += vec3(0.68, 0.86, 0.96) * moonCorona * 0.28 + vec3(1.0, 0.95, 0.80) * moonCore * 0.30;
        } else {
          col += vec3(0.58, 0.82, 0.94) * moonCorona + vec3(1.0, 0.95, 0.82) * moonCore;
          col = mix(col, vec3(1.08, 1.05, 0.94), moonDisc);
        }

        // Shimmering celestial starlight in upper twilight dome
        if (d.y > 0.14) {
          float upperMask = smoothstep(0.14, 0.46, d.y);
          vec2 starUv1 = floor(d.xz / (d.y + 0.36) * 96.0);
          float sh1 = hash(starUv1);
          float s1 = smoothstep(0.9935, 0.9994, sh1) * (0.55 + 0.45 * sin(uTime * 2.4 + sh1 * 72.0));
          vec2 starUv2 = floor(d.xz / (d.y + 0.42) * 148.0 + 17.3);
          float sh2 = hash(starUv2);
          float s2 = smoothstep(0.9955, 0.9997, sh2) * (0.5 + 0.5 * cos(uTime * 3.1 + sh2 * 54.0));
          col += (vec3(0.84, 0.94, 1.08) * s1 + vec3(1.0, 0.92, 0.76) * s2 * 0.8) * upperMask * 0.85;
        }

        gl_FragColor = vec4(col * uSkyTint + uSkyAdd * smoothstep(0.65, -0.18, d.y), 1.0);
      }
    `,
  });

  if (panoramaUrl) {
    const loader = new THREE.TextureLoader();
    loader.load(
      panoramaUrl,
      (tex) => {
        tex.colorSpace = THREE.SRGBColorSpace;
        tex.wrapS = THREE.RepeatWrapping;
        tex.wrapT = THREE.ClampToEdgeWrapping;
        tex.minFilter = THREE.LinearMipmapLinearFilter;
        tex.magFilter = THREE.LinearFilter;
        tex.anisotropy = 4;
        mat.uniforms.uPanorama.value = tex;
        mat.uniforms.uHasPanorama.value = 1;
      },
      undefined,
      () => {},
    );
  }

  const mesh = new THREE.Mesh(geo, mat);
  mesh.frustumCulled = false;
  return mesh;
}

/**
 * Stratified emerald-slate cliff rock maps for Shushan canyon walls.
 */
export function createCanyonCliffMaps(): {
  map: THREE.CanvasTexture;
  bumpMap: THREE.CanvasTexture;
  roughnessMap: THREE.CanvasTexture;
} {
  const size = 512;
  const albedoC = document.createElement('canvas');
  const bumpC = document.createElement('canvas');
  const roughC = document.createElement('canvas');
  albedoC.width = bumpC.width = roughC.width = size;
  albedoC.height = bumpC.height = roughC.height = size;

  const aCtx = albedoC.getContext('2d')!;
  const bCtx = bumpC.getContext('2d')!;
  const rCtx = roughC.getContext('2d')!;

  aCtx.fillStyle = '#1f2d38';
  aCtx.fillRect(0, 0, size, size);
  bCtx.fillStyle = '#808080';
  bCtx.fillRect(0, 0, size, size);
  rCtx.fillStyle = '#dcdcdc';
  rCtx.fillRect(0, 0, size, size);

  for (let y = 0; y < size; y += 14) {
    const h = hash2(y, 3.7);
    const strataH = 8 + Math.floor(h * 10);
    const base = Math.floor(28 + h * 26);
    const r = base;
    const g = Math.floor(base * 1.24 + (h > 0.62 ? 12 : 4));
    const b = Math.floor(base * 1.32 + 10);

    aCtx.fillStyle = `rgb(${r},${g},${b})`;
    aCtx.fillRect(0, y, size, strataH);

    aCtx.fillStyle = 'rgba(8, 14, 20, 0.55)';
    aCtx.fillRect(0, y + strataH - 2, size, 3);

    if (h > 0.58) {
      aCtx.fillStyle = `rgba(34, 88, 72, ${(0.28 + h * 0.25).toFixed(2)})`;
      aCtx.fillRect(0, y, size, 4);
    }

    const bVal = Math.floor(105 + h * 110);
    bCtx.fillStyle = `rgb(${bVal},${bVal},${bVal})`;
    bCtx.fillRect(0, y, size, strataH);
    bCtx.fillStyle = '#202020';
    bCtx.fillRect(0, y + strataH - 2, size, 3);

    const rVal = Math.floor(190 + h * 48);
    rCtx.fillStyle = `rgb(${rVal},${rVal},${rVal})`;
    rCtx.fillRect(0, y, size, strataH);
  }

  for (let i = 0; i < 42; i++) {
    const fx = hash2(i, 8.3) * size;
    const fy = hash2(i, 19.1) * size;
    const fh = 32 + hash2(i, 5.4) * 90;
    aCtx.strokeStyle = 'rgba(10, 16, 24, 0.42)';
    aCtx.lineWidth = 2 + hash2(i, 2.2) * 2;
    aCtx.beginPath();
    aCtx.moveTo(fx, fy);
    aCtx.lineTo(fx + (hash2(i, 11.7) - 0.5) * 18, fy + fh);
    aCtx.stroke();

    bCtx.strokeStyle = '#181818';
    bCtx.lineWidth = 3;
    bCtx.beginPath();
    bCtx.moveTo(fx, fy);
    bCtx.lineTo(fx + (hash2(i, 11.7) - 0.5) * 18, fy + fh);
    bCtx.stroke();
  }

  for (let i = 0; i < 2400; i++) {
    const px = hash2(i, 4.9) * size;
    const py = hash2(i, 15.3) * size;
    aCtx.fillStyle = hash2(i, 6.1) > 0.5 ? 'rgba(130, 175, 190, 0.06)' : 'rgba(6, 10, 15, 0.14)';
    aCtx.fillRect(px, py, 2, 2);
  }

  const wrap = (c: HTMLCanvasElement, srgb: boolean) => {
    const tex = new THREE.CanvasTexture(c);
    tex.wrapS = THREE.RepeatWrapping;
    tex.wrapT = THREE.RepeatWrapping;
    tex.repeat.set(2, 2);
    tex.anisotropy = 8;
    if (srgb) tex.colorSpace = THREE.SRGBColorSpace;
    return tex;
  };

  return {
    map: wrap(albedoC, true),
    bumpMap: wrap(bumpC, false),
    roughnessMap: wrap(roughC, false),
  };
}

/**
 * Wet mossy river-bed pebble & slate maps for the Crossing 0 shallow stream ford.
 */
export function createStreamStoneMaps(): {
  map: THREE.CanvasTexture;
  bumpMap: THREE.CanvasTexture;
  roughnessMap: THREE.CanvasTexture;
} {
  const size = 512;
  const albedoC = document.createElement('canvas');
  const bumpC = document.createElement('canvas');
  const roughC = document.createElement('canvas');
  albedoC.width = bumpC.width = roughC.width = size;
  albedoC.height = bumpC.height = roughC.height = size;

  const aCtx = albedoC.getContext('2d')!;
  const bCtx = bumpC.getContext('2d')!;
  const rCtx = roughC.getContext('2d')!;

  aCtx.fillStyle = '#18333a';
  aCtx.fillRect(0, 0, size, size);
  bCtx.fillStyle = '#686868';
  bCtx.fillRect(0, 0, size, size);
  rCtx.fillStyle = '#7c7c7c';
  rCtx.fillRect(0, 0, size, size);

  for (let i = 0; i < 420; i++) {
    const px = hash2(i, 1.7) * size;
    const py = hash2(i, 5.9) * size;
    const rx = 8 + hash2(i, 9.1) * 16;
    const ry = 6 + hash2(i, 13.4) * 13;
    const rot = hash2(i, 2.3) * Math.PI;
    const h = hash2(i, 7.7);

    const tone = Math.floor(32 + h * 34);
    aCtx.save();
    aCtx.translate(px, py);
    aCtx.rotate(rot);
    aCtx.fillStyle = h > 0.72
      ? `rgb(${tone},${Math.floor(tone * 1.42)},${Math.floor(tone * 1.24)})`
      : `rgb(${tone},${Math.floor(tone * 1.24)},${Math.floor(tone * 1.38)})`;
    aCtx.beginPath();
    aCtx.ellipse(0, 0, rx, ry, 0, 0, Math.PI * 2);
    aCtx.fill();
    aCtx.strokeStyle = 'rgba(10, 22, 28, 0.55)';
    aCtx.lineWidth = 2;
    aCtx.stroke();
    aCtx.restore();

    const bVal = Math.floor(135 + h * 85);
    bCtx.save();
    bCtx.translate(px, py);
    bCtx.rotate(rot);
    bCtx.fillStyle = `rgb(${bVal},${bVal},${bVal})`;
    bCtx.beginPath();
    bCtx.ellipse(0, 0, rx, ry, 0, 0, Math.PI * 2);
    bCtx.fill();
    bCtx.restore();

    const rVal = Math.floor(88 + h * 62);
    rCtx.save();
    rCtx.translate(px, py);
    rCtx.rotate(rot);
    rCtx.fillStyle = `rgb(${rVal},${rVal},${rVal})`;
    rCtx.beginPath();
    rCtx.ellipse(0, 0, rx, ry, 0, 0, Math.PI * 2);
    rCtx.fill();
    rCtx.restore();
  }

  const wrap = (c: HTMLCanvasElement, srgb: boolean) => {
    const tex = new THREE.CanvasTexture(c);
    tex.wrapS = THREE.RepeatWrapping;
    tex.wrapT = THREE.RepeatWrapping;
    tex.repeat.set(3, 3.5);
    tex.anisotropy = 8;
    if (srgb) tex.colorSpace = THREE.SRGBColorSpace;
    return tex;
  };

  return {
    map: wrap(albedoC, true),
    bumpMap: wrap(bumpC, false),
    roughnessMap: wrap(roughC, false),
  };
}

/**
 * Warm aged cedar/bamboo wood grain texture for camp furniture, logs, and sword racks.
 */
export function createCampWoodTexture(): THREE.CanvasTexture {
  const size = 256;
  const c = document.createElement('canvas');
  c.width = size;
  c.height = size;
  const ctx = c.getContext('2d')!;

  ctx.fillStyle = '#4e3121';
  ctx.fillRect(0, 0, size, size);

  for (let y = 0; y < size; y += 3) {
    const h = hash2(y, 4.3);
    const r = Math.floor(68 + h * 26);
    const g = Math.floor(42 + h * 18);
    const b = Math.floor(26 + h * 12);
    ctx.fillStyle = `rgb(${r},${g},${b})`;
    ctx.fillRect(0, y, size, 3);
  }
  for (let i = 0; i < 420; i++) {
    const px = hash2(i, 3.1) * size;
    const py = hash2(i, 8.7) * size;
    const len = 10 + hash2(i, 5.5) * 26;
    ctx.fillStyle = hash2(i, 2.2) > 0.5 ? 'rgba(28, 15, 9, 0.28)' : 'rgba(138, 92, 60, 0.16)';
    ctx.fillRect(px, py, len, 1.5);
  }

  const tex = new THREE.CanvasTexture(c);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

/**
 * Mossy Shushan mountain soil, scattered alpine turf & pebble PBR maps for Open World Kyushu.
 */
export function createOpenWorldTerrainMaps(): {
  map: THREE.CanvasTexture;
  bumpMap: THREE.CanvasTexture;
  roughnessMap: THREE.CanvasTexture;
} {
  const size = 512;
  const albedoC = document.createElement('canvas');
  const bumpC = document.createElement('canvas');
  const roughC = document.createElement('canvas');
  albedoC.width = bumpC.width = roughC.width = size;
  albedoC.height = bumpC.height = roughC.height = size;

  const aCtx = albedoC.getContext('2d')!;
  const bCtx = bumpC.getContext('2d')!;
  const rCtx = roughC.getContext('2d')!;

  aCtx.fillStyle = '#253533';
  aCtx.fillRect(0, 0, size, size);
  bCtx.fillStyle = '#7c7c7c';
  bCtx.fillRect(0, 0, size, size);
  rCtx.fillStyle = '#e0e0e0';
  rCtx.fillRect(0, 0, size, size);

  for (let i = 0; i < 650; i++) {
    const px = hash2(i, 1.9) * size;
    const py = hash2(i, 6.7) * size;
    const rad = 10 + hash2(i, 4.3) * 28;
    const moss = hash2(i, 9.1);
    aCtx.fillStyle =
      moss > 0.52
        ? `rgba(38, 68, 54, ${(0.24 + moss * 0.22).toFixed(2)})`
        : `rgba(28, 39, 44, ${(0.22 + moss * 0.2).toFixed(2)})`;
    aCtx.beginPath();
    aCtx.arc(px, py, rad, 0, Math.PI * 2);
    aCtx.fill();

    const bv = Math.floor(110 + moss * 60);
    bCtx.fillStyle = `rgba(${bv},${bv},${bv},0.34)`;
    bCtx.beginPath();
    bCtx.arc(px, py, rad * 0.85, 0, Math.PI * 2);
    bCtx.fill();
  }

  for (let i = 0; i < 1400; i++) {
    const px = hash2(i, 2.5) * size;
    const py = hash2(i, 8.9) * size;
    const len = 3 + hash2(i, 5.1) * 7;
    aCtx.strokeStyle = hash2(i, 7.2) > 0.5 ? 'rgba(66, 108, 78, 0.35)' : 'rgba(22, 34, 32, 0.38)';
    aCtx.lineWidth = 1.4;
    aCtx.beginPath();
    aCtx.moveTo(px, py);
    aCtx.lineTo(px + (hash2(i, 3.8) - 0.5) * 4, py - len);
    aCtx.stroke();
  }

  for (let i = 0; i < 240; i++) {
    const px = hash2(i, 12.1) * size;
    const py = hash2(i, 15.7) * size;
    const rx = 2 + hash2(i, 4.9) * 5;
    aCtx.fillStyle = 'rgba(72, 86, 94, 0.55)';
    aCtx.beginPath();
    aCtx.ellipse(px, py, rx, rx * 0.72, hash2(i, 2.1) * Math.PI, 0, Math.PI * 2);
    aCtx.fill();
    bCtx.fillStyle = '#cfcfcf';
    bCtx.beginPath();
    bCtx.ellipse(px, py, rx, rx * 0.72, 0, 0, Math.PI * 2);
    bCtx.fill();
    rCtx.fillStyle = '#b6b6b6';
    rCtx.beginPath();
    rCtx.ellipse(px, py, rx, rx * 0.72, 0, 0, Math.PI * 2);
    rCtx.fill();
  }

  const wrap = (c: HTMLCanvasElement, srgb: boolean) => {
    const tex = new THREE.CanvasTexture(c);
    tex.wrapS = THREE.RepeatWrapping;
    tex.wrapT = THREE.RepeatWrapping;
    tex.repeat.set(18, 18);
    tex.anisotropy = 8;
    if (srgb) tex.colorSpace = THREE.SRGBColorSpace;
    return tex;
  };
  return { map: wrap(albedoC, true), bumpMap: wrap(bumpC, false), roughnessMap: wrap(roughC, false) };
}

/**
 * Volcanically cracked basalt crust with glowing molten lava vein emissive map.
 */
export function createLavaCrustMaps(): {
  map: THREE.CanvasTexture;
  emissiveMap: THREE.CanvasTexture;
  roughnessMap: THREE.CanvasTexture;
} {
  const size = 256;
  const albedoC = document.createElement('canvas');
  const emC = document.createElement('canvas');
  const rC = document.createElement('canvas');
  albedoC.width = emC.width = rC.width = size;
  albedoC.height = emC.height = rC.height = size;

  const aCtx = albedoC.getContext('2d')!;
  const eCtx = emC.getContext('2d')!;
  const rCtx = rC.getContext('2d')!;

  aCtx.fillStyle = '#1b1011';
  aCtx.fillRect(0, 0, size, size);
  eCtx.fillStyle = '#180502';
  eCtx.fillRect(0, 0, size, size);
  rCtx.fillStyle = '#d4d4d4';
  rCtx.fillRect(0, 0, size, size);

  for (let i = 0; i < 36; i++) {
    let x = hash2(i, 1.1) * size;
    let y = hash2(i, 4.7) * size;
    eCtx.strokeStyle = i % 3 === 0 ? '#ffbe42' : '#ff4d14';
    eCtx.lineWidth = 2 + hash2(i, 2.8) * 3.5;
    aCtx.strokeStyle = '#ff6a22';
    aCtx.lineWidth = eCtx.lineWidth + 1.5;
    rCtx.strokeStyle = '#626262';
    rCtx.lineWidth = eCtx.lineWidth;

    aCtx.beginPath();
    eCtx.beginPath();
    rCtx.beginPath();
    aCtx.moveTo(x, y);
    eCtx.moveTo(x, y);
    rCtx.moveTo(x, y);
    for (let s = 0; s < 5; s++) {
      x += (hash2(i * 11 + s, 3.2) - 0.5) * 64;
      y += (hash2(i * 11 + s, 8.6) - 0.5) * 64;
      aCtx.lineTo(x, y);
      eCtx.lineTo(x, y);
      rCtx.lineTo(x, y);
    }
    aCtx.stroke();
    eCtx.stroke();
    rCtx.stroke();
  }

  const wrap = (c: HTMLCanvasElement, srgb: boolean) => {
    const tex = new THREE.CanvasTexture(c);
    tex.wrapS = THREE.RepeatWrapping;
    tex.wrapT = THREE.RepeatWrapping;
    tex.repeat.set(3, 3);
    if (srgb) tex.colorSpace = THREE.SRGBColorSpace;
    return tex;
  };
  return { map: wrap(albedoC, true), emissiveMap: wrap(emC, true), roughnessMap: wrap(rC, false) };
}

/**
 * Fine directional chestnut fur strand grain for realistic Red Hare warhorse coat.
 */
export function createHorseCoatMaps(): {
  map: THREE.CanvasTexture;
  bumpMap: THREE.CanvasTexture;
  roughnessMap: THREE.CanvasTexture;
} {
  const size = 256;
  const albedoC = document.createElement('canvas');
  const bumpC = document.createElement('canvas');
  const roughC = document.createElement('canvas');
  albedoC.width = bumpC.width = roughC.width = size;
  albedoC.height = bumpC.height = roughC.height = size;

  const aCtx = albedoC.getContext('2d')!;
  const bCtx = bumpC.getContext('2d')!;
  const rCtx = roughC.getContext('2d')!;

  aCtx.fillStyle = '#cf9e8e';
  aCtx.fillRect(0, 0, size, size);
  bCtx.fillStyle = '#808080';
  bCtx.fillRect(0, 0, size, size);
  rCtx.fillStyle = '#8e8e8e';
  rCtx.fillRect(0, 0, size, size);

  for (let i = 0; i < 2400; i++) {
    const px = hash2(i, 2.3) * size;
    const py = hash2(i, 9.7) * size;
    const len = 5 + hash2(i, 4.1) * 10;
    const h = hash2(i, 7.5);
    aCtx.strokeStyle = h > 0.5 ? 'rgba(255, 224, 210, 0.16)' : 'rgba(54, 18, 12, 0.22)';
    aCtx.lineWidth = 1.1;
    aCtx.beginPath();
    aCtx.moveTo(px, py);
    aCtx.lineTo(px + len, py + (h - 0.5) * 2.2);
    aCtx.stroke();

    const bv = Math.floor(110 + h * 70);
    bCtx.strokeStyle = `rgb(${bv},${bv},${bv})`;
    bCtx.lineWidth = 1;
    bCtx.beginPath();
    bCtx.moveTo(px, py);
    bCtx.lineTo(px + len, py);
    bCtx.stroke();

    const rv = Math.floor(118 + h * 64);
    rCtx.strokeStyle = `rgb(${rv},${rv},${rv})`;
    rCtx.lineWidth = 1;
    rCtx.beginPath();
    rCtx.moveTo(px, py);
    rCtx.lineTo(px + len, py);
    rCtx.stroke();
  }

  const wrap = (c: HTMLCanvasElement, srgb: boolean) => {
    const tex = new THREE.CanvasTexture(c);
    tex.wrapS = THREE.RepeatWrapping;
    tex.wrapT = THREE.RepeatWrapping;
    tex.repeat.set(3, 3);
    if (srgb) tex.colorSpace = THREE.SRGBColorSpace;
    return tex;
  };
  return { map: wrap(albedoC, true), bumpMap: wrap(bumpC, false), roughnessMap: wrap(roughC, false) };
}

/**
 * Folded Chinese Damascus steel pattern maps for the flying Xianxia Jian blade.
 */
export function createDamascusBladeMaps(): {
  map: THREE.CanvasTexture;
  bumpMap: THREE.CanvasTexture;
  roughnessMap: THREE.CanvasTexture;
} {
  const size = 256;
  const albedoC = document.createElement('canvas');
  const bumpC = document.createElement('canvas');
  const roughC = document.createElement('canvas');
  albedoC.width = bumpC.width = roughC.width = size;
  albedoC.height = bumpC.height = roughC.height = size;

  const aCtx = albedoC.getContext('2d')!;
  const bCtx = bumpC.getContext('2d')!;
  const rCtx = roughC.getContext('2d')!;

  aCtx.fillStyle = '#ddebf8';
  aCtx.fillRect(0, 0, size, size);
  bCtx.fillStyle = '#808080';
  bCtx.fillRect(0, 0, size, size);
  rCtx.fillStyle = '#484848';
  rCtx.fillRect(0, 0, size, size);

  for (let y = 0; y < size; y += 4) {
    aCtx.strokeStyle = y % 8 === 0 ? 'rgba(130, 178, 214, 0.34)' : 'rgba(255, 255, 255, 0.25)';
    aCtx.lineWidth = 1.6;
    bCtx.strokeStyle = y % 8 === 0 ? '#686868' : '#a8a8a8';
    bCtx.lineWidth = 1.4;
    rCtx.strokeStyle = y % 8 === 0 ? '#686868' : '#343434';
    rCtx.lineWidth = 1.6;
    for (const ctx of [aCtx, bCtx, rCtx]) {
      ctx.beginPath();
      for (let x = 0; x <= size; x += 12) {
        const yy = y + Math.sin(x * 0.08 + y * 0.05) * 4.5;
        if (x === 0) ctx.moveTo(x, yy);
        else ctx.lineTo(x, yy);
      }
      ctx.stroke();
    }
  }

  const wrap = (c: HTMLCanvasElement, srgb: boolean) => {
    const tex = new THREE.CanvasTexture(c);
    tex.wrapS = THREE.RepeatWrapping;
    tex.wrapT = THREE.RepeatWrapping;
    tex.repeat.set(2, 6);
    if (srgb) tex.colorSpace = THREE.SRGBColorSpace;
    return tex;
  };
  return { map: wrap(albedoC, true), bumpMap: wrap(bumpC, false), roughnessMap: wrap(roughC, false) };
}
