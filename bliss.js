(() => {
  'use strict';

  if (typeof window.THREE === 'undefined') return;
  const THREE = window.THREE;

  const PATCH_SIZE = 32;
  const PATCH_HALF = PATCH_SIZE * 0.5;
  const CLOUD_PATCH = 260;
  const CLOUD_HALF = CLOUD_PATCH * 0.5;

  const isLowSpecDevice = () => {
    const mobileUA = /Android|iPhone|iPad|iPod|Mobile/i.test(navigator.userAgent || '');
    const narrow = typeof window !== 'undefined' && window.innerWidth <= 760;
    const lowCores = typeof navigator !== 'undefined' && navigator.hardwareConcurrency && navigator.hardwareConcurrency <= 4;
    const lowRam = typeof navigator !== 'undefined' && navigator.deviceMemory && navigator.deviceMemory <= 4;
    return Boolean(mobileUA || narrow || lowCores || lowRam);
  };

  const isSmallDisplayDevice = () => {
    if (typeof window === 'undefined') return false;
    const mobileUA = /Android|iPhone|iPad|iPod|Mobile/i.test(navigator.userAgent || '');
    const smallViewport = typeof window.matchMedia === 'function'
      ? window.matchMedia('(max-width: 760px), (max-height: 500px)').matches
      : (window.innerWidth <= 760 || window.innerHeight <= 500);
    const coarseTouch = typeof window.matchMedia === 'function'
      ? window.matchMedia('(pointer: coarse)').matches && window.innerWidth <= 1024
      : false;
    return Boolean(smallViewport || coarseTouch || (mobileUA && window.innerWidth <= 1024));
  };

  const K_GRASS = 0;
  const K_FLOWER = 1;
  const K_HORIZON = 2;
  const K_CLOUD = 3;

  const clamp = (v, a, b) => Math.min(b, Math.max(a, Number.isFinite(v) ? v : a));
  const smooth = (a, b, x) => {
    const t = clamp((x - a) / (b - a), 0, 1);
    return t * t * (3 - 2 * t);
  };
  const mixRGB = (a, b, t) => [
    a[0] + (b[0] - a[0]) * t,
    a[1] + (b[1] - a[1]) * t,
    a[2] + (b[2] - a[2]) * t,
  ];
  const shadeRGB = (a, k) => [a[0] * k, a[1] * k, a[2] * k];
  const blend3RGB = (a, b, c, wa, wb, wc) => [
    a[0] * wa + b[0] * wb + c[0] * wc,
    a[1] * wa + b[1] * wb + c[1] * wc,
    a[2] * wa + b[2] * wb + c[2] * wc,
  ];
  const hex = (s) => {
    const n = parseInt(s.slice(1), 16);
    return [((n >> 16) & 255) / 255, ((n >> 8) & 255) / 255, (n & 255) / 255];
  };

  function mulberry32(a) {
    return () => {
      a |= 0;
      a = (a + 0x6d2b79f5) | 0;
      let t = Math.imul(a ^ (a >>> 15), 1 | a);
      t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  }

  // Matches GLSL hillY(vec2 p) exactly so character feet sit cleanly on the rolling hills.
  function hillY(x, z) {
    return (
      0.52 * Math.sin(x * 0.085 + 0.4) * Math.cos(z * 0.075 - 0.3) +
      0.34 * Math.sin(x * 0.038 - z * 0.048 + 1.2) +
      0.14 * Math.cos(x * 0.16 + z * 0.14)
    );
  }

  const C = {
    sun: hex('#FFF7E8'),
    grassDark: hex('#172604'),
    grassMid: hex('#4A700E'),
    grassLight: hex('#8AAA18'),
    grassTip: hex('#CACC34'),
    rimSunset: hex('#F4D040'),
    rimDay: hex('#D8FA78'),
    groundDarkSunset: hex('#162404'),
    groundMidSunset: hex('#34500E'),
    groundFarSunset: hex('#647616'),
    dappleSunset: hex('#B09A1C'),
    groundDarkDay: hex('#184409'),
    groundMidDay: hex('#3A7F15'),
    groundFarDay: hex('#60A824'),
    dappleDay: hex('#9BE042'),
    dirt: hex('#74491E'),
    dirtDark: hex('#4E3212'),
    turfSunset: hex('#6A8216'),
    turf2Sunset: hex('#A4A026'),
    turfDay: hex('#4D9818'),
    turf2Day: hex('#8ED630'),
    stem: hex('#4A8C24'),
    leaf: hex('#2C5A16'),
    hazeGold: hex('#E2A832'),
    hazeSun: hex('#F7944A'),
  };

  // Palettes for XP Bliss Day, MeadowBlush Sunset, and Starry Night
  const DAY_SKY = { top: hex('#266DD3'), horizon: hex('#A4D5FA'), glow: hex('#FFF8E4') };
  const SUNSET_SKY = { top: hex('#E2A8AE'), horizon: hex('#F8A68E'), glow: hex('#FFCB8C') };
  const NIGHT_SKY = { top: hex('#060A20'), horizon: hex('#1A2350'), glow: hex('#9DB0F0') };

  const LIGHT_DAY = [1.14, 1.13, 1.09];
  const LIGHT_SUNSET = [1.0, 0.96, 0.9];
  const LIGHT_NIGHT = [0.24, 0.29, 0.48];
  const CLOUD_DAY = [1.06, 1.06, 1.06];
  const CLOUD_SUNSET = [1.0, 0.96, 0.94];
  const CLOUD_NIGHT = [0.3, 0.34, 0.5];

  const FLOWER_COLS = ['#E0402C', '#F08030', '#F08AB0', '#D04A9A', '#3C6AE0', '#7A4AD0', '#F6F0EA', '#F2C83A'];

  function dayAt(hour) {
    const th = ((hour - 6) / 24) * Math.PI * 2;
    const e = Math.sin(th);
    const day = smooth(0.12, 0.5, e);
    const gold = (1 - day) * smooth(-0.22, 0.02, e);
    const night = Math.max(0, 1 - day - gold);
    return { th, e, day, gold, night };
  }

  function formatClock(hour) {
    const h24 = ((hour % 24) + 24) % 24;
    const hh = Math.floor(h24);
    const mm = Math.floor((h24 - hh) * 60);
    const period = hh >= 12 ? 'PM' : 'AM';
    const h12 = hh % 12 === 0 ? 12 : hh % 12;
    const label = h24 >= 7.5 && h24 < 16.5 ? 'XP Bliss Day' : h24 >= 16.5 && h24 < 19.8 ? 'Sunset' : h24 >= 5.2 && h24 < 7.5 ? 'Sunrise' : 'Night';
    return `${h12}:${String(mm).padStart(2, '0')} ${period} · ${label}`;
  }

  function putInstance(o, cx, cy, cz, sx, sy, sz, c, tip, rx, rz, h, kind) {
    o.push(cx, cy, cz, sx, sy, sz, c[0], c[1], c[2], tip, rx, rz, h, kind);
  }

  function buildWorldGeometry(lowSpec) {
    const rnd = mulberry32(7 * 9973 + 17);
    const main = [];
    const clouds = [];

    const addBlade = (x, z, c, n, bright) => {
      const tone = bright ? 0.3 + rnd() * 0.7 : rnd();
      const body = mixRGB(C.grassMid, C.grassLight, 0.1 + tone * 0.6);
      const slant = (rnd() - 0.5) * 0.52;
      const seedShade = rnd();
      const widthScale = lowSpec ? 1.05 : 0.85;
      for (let i = 0; i < n; i++) {
        const t = n > 1 ? i / (n - 1) : 1;
        let col = mixRGB(C.grassDark, body, Math.min(1, 0.3 + t * 1.1));
        if (i === n - 1) col = mixRGB(col, C.grassTip, 0.55);
        else if (i === n - 2) col = mixRGB(col, C.grassTip, 0.2);
        if (seedShade < 0.18) col = shadeRGB(col, 0.78);
        else if (seedShade < 0.28) col = mixRGB(col, C.grassTip, 0.35);
        putInstance(
          main,
          x + Math.round(i * slant) * c * 0.8,
          (i + 0.5) * c,
          z,
          c * widthScale,
          c,
          c * 0.38,
          col,
          t,
          x,
          z,
          (i + 0.5) * c,
          K_GRASS
        );
      }
    };

    // Dense 360-degree toroidal grass patch around the player (scaled for potato phones)
    const step = lowSpec ? 0.38 : 0.27;
    const ph1 = rnd() * 6.28;
    const ph2 = rnd() * 6.28;
    for (let gz = -PATCH_HALF; gz < PATCH_HALF; gz += step) {
      for (let gx = -PATCH_HALF; gx < PATCH_HALF; gx += step) {
        const x = gx + (rnd() - 0.5) * step * 0.9;
        const z = gz + (rnd() - 0.5) * step * 0.9;
        // Keep a subtle winding meadow footpath near x ~ 0 (repeating gently)
        const pathWave = Math.sin(z * 0.35) * 0.55;
        const distPath = Math.abs(x - pathWave);
        const onPath = distPath < 0.65;
        if (onPath && rnd() > 0.16) continue;

        const clump = 0.5 + 0.5 * Math.sin(x * 1.7 + z * 0.9 + ph1) * Math.sin(x * 0.7 - z * 1.4 + ph2);
        const c = 0.052 + rnd() * 0.022;
        const n = onPath ? 1 : 2 + Math.floor((0.35 + 0.65 * clump) * (1.2 + rnd() * 2.1));
        addBlade(x, z, c, Math.min(4, n), clump > 0.62);
      }
    }

    // Scattered voxel flowers across the meadow patch
    const addFlower = (x, z, stemH, s, petal, centre, leafy) => {
      const sw = s * 0.55;
      const n = Math.max(2, Math.round(stemH / sw));
      const fstep = stemH / n;
      const stemCol = mixRGB(C.stem, C.grassDark, rnd() * 0.25);
      for (let i = 0; i < n; i++) {
        const y = (i + 0.5) * fstep;
        putInstance(main, x, y, z, sw, fstep, sw, i % 2 ? shadeRGB(stemCol, 0.9) : stemCol, 0.4, x, z, y, K_FLOWER);
      }
      if (leafy && n > 2) {
        const a = Math.max(1, Math.floor(n * 0.3));
        const b = Math.max(a + 1, Math.floor(n * 0.55));
        putInstance(main, x - sw * 1.05, (a + 0.5) * fstep, z, sw * 1.1, sw * 0.9, sw * 1.1, C.leaf, 0.35, x, z, (a + 0.5) * fstep, K_FLOWER);
        putInstance(main, x + sw * 1.05, (b + 0.5) * fstep, z, sw * 1.1, sw * 0.9, sw * 1.1, C.leaf, 0.35, x, z, (b + 0.5) * fstep, K_FLOWER);
      }
      const hc = stemH + s * 0.5;
      const r = s * 0.8;
      const petals = [[-r, 0, 0], [r, 0, 0], [0, r * 0.72, -r * 0.45], [0, -r * 0.72, r * 0.45]];
      for (const [dx, dy, dz] of petals) {
        putInstance(main, x + dx, hc + dy, z + dz, s, s, s, petal, 0.85, x, z, hc, K_FLOWER);
      }
      putInstance(main, x, hc + s * 0.05, z + s * 0.45, s * 0.75, s * 0.75, s * 0.75, centre, 0.95, x, z, hc, K_FLOWER);
    };

    const flowerCount = lowSpec ? 95 : 165;
    for (let i = 0; i < flowerCount; i++) {
      const x = (rnd() * 2 - 1) * (PATCH_HALF - 0.8);
      const z = (rnd() * 2 - 1) * (PATCH_HALF - 0.8);
      if (Math.abs(x - Math.sin(z * 0.35) * 0.55) < 0.75) continue;
      const colHex = FLOWER_COLS[Math.floor(rnd() * FLOWER_COLS.length)];
      const cenHex = colHex === '#F2C83A' ? '#E86A2A' : '#F2C83A';
      const stemH = 0.22 + rnd() * 0.24;
      const s = 0.055 + rnd() * 0.032;
      addFlower(x, z, stemH, s, hex(colHex), hex(cenHex), rnd() < 0.55);
    }

    // Distant voxel cityscape & urban skyline anchored on the horizon (infinity travel toward city)
    const cityColors = [
      hex('#5A6D88'),
      hex('#6F829C'),
      hex('#4A5970'),
      hex('#7D848F'),
      hex('#8D8782'),
      hex('#53637A'),
    ];
    let bSeed = 1;
    const addTower = (x, z, w, h, d, col, hasTop, hasSpire, letterId = 0, flipU = 1) => {
      const seed = bSeed++;
      // Base sits at y = -2.5 and roof at exactly y = h (zero vertical gap)
      putInstance(main, x, h * 0.5 - 1.25, z, w, h + 2.5, d, col, seed, flipU, 0, letterId, K_HORIZON);
      if (hasTop) {
        const tw = w * 0.68;
        const td = d * 0.68;
        const th = 2.5 + rnd() * 5.5;
        putInstance(main, x, h + th * 0.5 - 0.15, z, tw, th + 0.3, td, shadeRGB(col, 0.92), seed + 0.3, flipU, 0, 0, K_HORIZON);
        if (hasSpire) {
          const sh = 3.5 + rnd() * 5.5;
          putInstance(main, x, h + th + sh * 0.5 - 0.15, z, 0.55, sh + 0.3, 0.55, hex('#9FB2C9'), seed + 0.6, flipU, 0, 0, K_HORIZON);
        }
      }
    };

    // Main downtown skyline straight ahead (-Z) across the meadow horizon
    const downtownCount = lowSpec ? 38 : 54;
    for (let i = 0; i < downtownCount; i++) {
      const u = (i / (downtownCount - 1)) * 2 - 1; // -1..1
      const x = u * 86 + (rnd() - 0.5) * 2.5;
      const z = -112 - Math.abs(u) * 18 - rnd() * 24;
      const centerBoost = Math.exp(-u * u * 3.4);
      const w = 4.2 + rnd() * 4.4;
      const d = 4.2 + rnd() * 4.4;
      const h = 8 + centerBoost * 24 + rnd() * 11;
      const col = cityColors[Math.floor(rnd() * cityColors.length)];
      addTower(x, z, w, h, d, col, h > 16 && rnd() < 0.65, h > 24 && rnd() < 0.45);
    }

    // 6 side-horizon skyscrapers spelling "SUCESS" on the right side (revealed at sunset)
    const sucessIds = [1, 2, 3, 4, 1, 1]; // S-U-C-E-S-S
    const sideZ = [-40, -26, -12, 2, 16, 30];
    for (let i = 0; i < 6; i++) {
      const colR = cityColors[i % cityColors.length];
      addTower(108, sideZ[i], 9.2, 25.5, 10.6, colR, false, false, sucessIds[i], 1);
    }

    // Mid-rise & urban blocks wrapping the rest of the 360-degree horizon
    const ringCount = lowSpec ? 46 : 68;
    for (let i = 0; i < ringCount; i++) {
      const ang = (i / ringCount) * Math.PI * 2;
      // Skip dense overlap right in front downtown core & the 6 right-side "SUCESS" buildings
      if (Math.cos(ang) > 0.72) continue;
      const r = 122 + rnd() * 22;
      const x = Math.sin(ang) * r;
      const z = -Math.cos(ang) * r;
      if (x > 85 && z > -55 && z < 45) continue;
      const w = 4.5 + rnd() * 5.0;
      const d = 4.5 + rnd() * 5.0;
      const cluster = 0.5 + 0.5 * Math.sin(ang * 3.0 + 0.7);
      const h = 5 + cluster * 11 + rnd() * 6;
      const col = cityColors[Math.floor(rnd() * cityColors.length)];
      addTower(x, z, w, h, d, col, h > 13 && rnd() < 0.4, false);
    }

    // 360-degree puffy voxel clouds distributed across the sky dome
    const cloudPalettes = [hex('#FAF5F0'), hex('#F8D4B8'), hex('#F4B0BA')];
    const cloudClusterCount = 26;
    for (let cIdx = 0; cIdx < cloudClusterCount; cIdx++) {
      const cx = (rnd() * 2 - 1) * CLOUD_HALF;
      const cz = (rnd() * 2 - 1) * CLOUD_HALF;
      const cy = 22 + rnd() * 16;
      const rate = 0.75 + rnd() * 0.5;
      const sunsetCol = cloudPalettes[cIdx % cloudPalettes.length];
      const blocks = 4 + Math.floor(rnd() * 4);
      for (let b = 0; b < blocks; b++) {
        const bx = cx + (rnd() - 0.5) * 14;
        const bz = cz + (rnd() - 0.5) * 9;
        const by = cy + (b === 0 ? 0 : rnd() * 2.8);
        const sx = 5.5 + rnd() * 8.5;
        const sy = 1.6 + rnd() * 2.2;
        const sz = 4.5 + rnd() * 6.5;
        putInstance(clouds, bx, by, bz, sx, sy, sz, sunsetCol, 0, cx, rate, 0, K_CLOUD);
      }
    }

    return { main, clouds };
  }

  const FACES_NO_BOTTOM = [0, 1, 2, 4, 5];

  function makeInstancedGeo(baseBox, data, faces) {
    const stride = 14;
    const g = new THREE.InstancedBufferGeometry();
    g.setAttribute('position', baseBox.getAttribute('position').clone());
    g.setAttribute('normal', baseBox.getAttribute('normal').clone());
    if (faces) {
      const srcIdx = baseBox.getIndex().array;
      const sub = [];
      for (const face of faces) {
        for (let i = 0; i < 6; i++) sub.push(srcIdx[face * 6 + i]);
      }
      g.setIndex(sub);
    } else {
      g.setIndex(baseBox.getIndex().clone());
    }
    const ib = new THREE.InstancedInterleavedBuffer(new Float32Array(data), stride);
    g.setAttribute('aCenter', new THREE.InterleavedBufferAttribute(ib, 3, 0));
    g.setAttribute('aSize', new THREE.InterleavedBufferAttribute(ib, 3, 3));
    g.setAttribute('aColor', new THREE.InterleavedBufferAttribute(ib, 4, 6));
    g.setAttribute('aBend', new THREE.InterleavedBufferAttribute(ib, 4, 10));
    g.instanceCount = data.length / stride;
    return g;
  }

  const NOISE_GLSL = /* glsl */ `
    float h21(vec2 p) { p = fract(p * vec2(123.34, 456.21)); p += dot(p, p + 45.32); return fract(p.x * p.y); }
    float vn(vec2 p) {
      vec2 i = floor(p), f = fract(p);
      f = f * f * (3.0 - 2.0 * f);
      return mix(mix(h21(i), h21(i + vec2(1.0, 0.0)), f.x), mix(h21(i + vec2(0.0, 1.0)), h21(i + vec2(1.0, 1.0)), f.x), f.y);
    }
    float fbm(vec2 p) { float s = 0.0, a = 0.5; for (int i = 0; i < 5; i++) { s += a * vn(p); p = p * 2.03 + 17.1; a *= 0.5; } return s; }
    float hillY(vec2 p) {
      return 0.52 * sin(p.x * 0.085 + 0.4) * cos(p.y * 0.075 - 0.3)
           + 0.34 * sin(p.x * 0.038 - p.y * 0.048 + 1.2)
           + 0.14 * cos(p.x * 0.16 + p.y * 0.14);
    }
  `;

  const LIGHT_GLSL = /* glsl */ `
    uniform vec3 uGlow;
    uniform vec3 uLight;
    uniform vec3 uSunDir;
    uniform vec3 uHazeA;
    uniform vec3 uHazeB;
    uniform float uHazeK;
    uniform vec2 uSunNdc;
    uniform float uAspect;
    float sunNear(vec2 ndc) { return exp(-length((ndc - uSunNdc) * vec2(uAspect, 1.0)) * 1.25); }
    vec3 hazeOf(vec3 col, float depth, float sunP) {
      float fog = 1.0 - exp(-depth * uHazeK);
      return mix(col, mix(uHazeA, uHazeB, sunP), fog);
    }
  `;

  const VOXEL_VERT = /* glsl */ `
    attribute vec3 aCenter;
    attribute vec3 aSize;
    attribute vec4 aColor;
    attribute vec4 aBend;
    uniform float uTime;
    uniform float uWind;
    uniform vec2 uPlayerXZ;
    uniform vec2 uCharXZ;
    uniform vec2 uChar2XZ;
    uniform float uHasChar2;
    uniform float uCloudShift;
    varying vec3 vColor;
    varying vec3 vN;
    varying vec3 vLocal;
    varying vec3 vSize;
    varying vec3 vWorld;
    varying float vTip;
    varying float vKind;
    varying float vDepth;
    varying float vLetter;
    varying float vFlipU;
    varying vec3 vClip;
    ${NOISE_GLSL}
    void main() {
      float kind = aBend.w;
      vec3 p = aCenter + position * aSize;
      if (kind < 1.5) {
        vec2 r = aBend.xy;
        vec2 rel = mod(r - uPlayerXZ + ${PATCH_HALF.toFixed(1)}, ${PATCH_SIZE.toFixed(1)}) - ${PATCH_HALF.toFixed(1)};
        vec2 worldR = uPlayerXZ + rel;
        float distEdge = length(rel);
        float edgeFade = smoothstep(${PATCH_HALF.toFixed(1)}, ${(PATCH_HALF - 3.2).toFixed(1)}, distEdge);
        float h = aBend.z * edgeFade;
        float groundH = hillY(worldR);

        p.xz += worldR - r;
        p.y = (aCenter.y + position.y * aSize.y) * edgeFade + groundH;

        // Rolling wind gusts + micro sway
        float s = sin(uTime * 0.75 - worldR.x * 0.32 - worldR.y * 0.14);
        float gust = s > 0.0 ? s * s * s : 0.0;
        float sway = sin(uTime * 2.2 + worldR.x * 3.7 + worldR.y * 2.9);
        vec2 lean = vec2(uWind * (0.12 * gust + 0.025 * sway), uWind * 0.04 * gust);

        // Part grass radially around the walking character(s)
        vec2 away = worldR - uCharXZ;
        float dChar = length(away);
        float part = smoothstep(0.95, 0.18, dChar);
        if (dChar > 0.001) {
          lean += normalize(away) * part * 0.65;
        }
        if (uHasChar2 > 0.5) {
          vec2 away2 = worldR - uChar2XZ;
          float dChar2 = length(away2);
          float part2 = smoothstep(0.95, 0.18, dChar2);
          if (dChar2 > 0.001) {
            lean += normalize(away2) * part2 * 0.65;
          }
        }

        p.x += lean.x * h;
        p.z += lean.y * h;
        p.y -= 0.45 * dot(lean, lean) * h;
      } else if (kind < 2.5) {
        // 360-degree horizon hills & terraces stay anchored around the player
        p.xz += uPlayerXZ;
      } else {
        // Drifting clouds wrap cleanly in 360 degrees around the player
        vec2 baseXZ = aCenter.xz;
        vec2 shifted = vec2(baseXZ.x + uCloudShift * aBend.y, baseXZ.y);
        vec2 rel = mod(shifted - uPlayerXZ + ${CLOUD_HALF.toFixed(1)}, ${CLOUD_PATCH.toFixed(1)}) - ${CLOUD_HALF.toFixed(1)};
        vec2 worldC = uPlayerXZ + rel;
        p.xz += worldC - baseXZ;
      }
      vec4 wp = vec4(p, 1.0);
      vec4 mv = viewMatrix * wp;
      gl_Position = projectionMatrix * mv;
      vColor = aColor.rgb;
      vTip = aColor.a;
      vKind = kind;
      vN = normal;
      vLocal = position;
      vSize = aSize;
      vWorld = wp.xyz;
      vDepth = -mv.z;
      vLetter = aBend.z;
      vFlipU = aBend.x;
      vClip = gl_Position.xyw;
    }
  `;

  const VOXEL_FRAG = /* glsl */ `
    uniform vec3 uRim;
    uniform float uRimK;
    uniform float uBlissMix;
    uniform float uCityGlow;
    uniform float uSunsetGlow;
    uniform vec3 uCloudLight;
    uniform float uCloudWhite;
    uniform vec3 uDirt;
    uniform vec3 uDirt2;
    uniform vec3 uTurf;
    uniform vec3 uTurf2;
    varying vec3 vColor;
    varying vec3 vN;
    varying vec3 vLocal;
    varying vec3 vSize;
    varying vec3 vWorld;
    varying float vTip;
    varying float vKind;
    varying float vDepth;
    varying float vLetter;
    varying float vFlipU;
    varying vec3 vClip;
    ${NOISE_GLSL}
    ${LIGHT_GLSL}
    bool glyphPixel(float id, int col, int row) {
      if (id < 1.5) {
        return row == 6 || row == 3 || row == 0 || (row > 3 && col == 0) || (row < 3 && col == 4);
      } else if (id < 2.5) {
        return row == 0 || (row > 0 && (col == 0 || col == 4));
      } else if (id < 3.5) {
        return row == 6 || row == 0 || col == 0;
      }
      return row == 6 || row == 0 || col == 0 || (row == 3 && col < 4);
    }
    void main() {
      vec3 n = normalize(vN);
      vec3 col = vColor;
      float sunP = sunNear(vClip.xy / max(vClip.z, 0.0001));
      if (vKind > 2.5) {
        col = mix(col, vec3(1.0), uCloudWhite);
        vec3 top = mix(col, vec3(1.0), 0.48);
        vec3 under = col * mix(vec3(0.88, 0.66, 0.58), vec3(0.84, 0.9, 0.97), uCloudWhite);
        float lit = 0.5 + 0.5 * dot(n, normalize(uSunDir));
        if (n.y < -0.5) col = under;
        else if (abs(n.y) < 0.5) col = mix(mix(col, under, 0.45), mix(col, top, 0.45), lit);
        else col = top;
        gl_FragColor = vec4(mix(col * uCloudLight, uHazeA, 0.1), 1.0);
        return;
      }
      if (vKind > 1.5) {
        // Distant voxel cityscape with sunlit glass by day & glowing windows at dusk/night
        vec3 lp = (vLocal + 0.5) * vSize;
        float sunDotC = max(0.0, dot(n, normalize(uSunDir)));
        float faceC = n.y > 0.5 ? 0.96 : mix(0.58, 0.92, sunDotC);
        col *= faceC;
        col = mix(col, col * uGlow * 1.2, max(n.y, 0.0) * 0.14 + sunDotC * 0.18);
        col *= uLight;

        vec3 winGlow = vec3(0.0);
        if (vLetter > 0.5 && abs(n.x) > 0.5 && uSunsetGlow > 0.01) {
          float u = vFlipU > 0.0 ? (vLocal.z + 0.5) : (0.5 - vLocal.z);
          float v = vLocal.y + 0.5;
          float gu = (u - 0.16) / 0.68;
          float gv = (v - 0.24) / 0.64;
          if (gu >= 0.0 && gu < 1.0 && gv >= 0.0 && gv < 1.0) {
            int gCol = int(floor(gu * 5.0));
            int gRow = int(floor(gv * 7.0));
            vec2 gWf = fract(vec2(gu * 5.0, gv * 7.0));
            if (gWf.x > 0.12 && gWf.x < 0.88 && gWf.y > 0.12 && gWf.y < 0.88 && glyphPixel(vLetter, gCol, gRow)) {
              winGlow = vec3(1.0, 0.84, 0.36) * uSunsetGlow * 1.45;
            }
          }
        }
        float suppressRandom = (vLetter > 0.5) ? (1.0 - uSunsetGlow * 0.9) : 1.0;
        if (abs(n.y) < 0.5 && vSize.y > 4.0 && vSize.x > 1.5 && vSize.z > 1.5) {
          vec2 wallUV = abs(n.x) > 0.5 ? lp.zy : lp.xy;
          vec2 cell = floor(wallUV * vec2(0.85, 0.65));
          vec2 wf = fract(wallUV * vec2(0.85, 0.65));
          bool inPane = wf.x > 0.24 && wf.x < 0.76 && wf.y > 0.28 && wf.y < 0.76 && wallUV.y > 2.2;
          if (inPane) {
            float wh = h21(cell + floor(vTip) * 17.3 + n.xz * 11.0);
            vec3 glassDay = mix(col * 0.85, uHazeA * 1.15, 0.55);
            col = mix(col, glassDay, 0.45 * uBlissMix);
            if (wh > 0.42 && uCityGlow > 0.02 && length(winGlow) < 0.01) {
              vec3 warmLit = mix(vec3(1.0, 0.80, 0.42), vec3(0.58, 0.92, 1.0), step(0.86, wh));
              winGlow = warmLit * uCityGlow * (0.65 + 0.45 * h21(cell + 3.7)) * suppressRandom;
            }
          }
        }
        float cityFog = (1.0 - exp(-vDepth * uHazeK)) * 0.72;
        vec3 finalCity = mix(col + winGlow, mix(uHazeA, uHazeB, sunP), cityFog) + winGlow * 0.35;
        gl_FragColor = vec4(finalCity, 1.0);
        return;
      } else if (vKind < 0.5) {
        // Blend between Sunset grass and bright XP Bliss Day emerald/lime grass
        vec3 dayRoot = vec3(0.10, 0.28, 0.04);
        vec3 dayMid = vec3(0.29, 0.61, 0.10);
        vec3 dayTip = vec3(0.75, 0.93, 0.30);
        float tintVar = clamp(col.r * 1.4, 0.75, 1.15);
        vec3 dayCol = mix(dayRoot, dayMid, smoothstep(0.0, 0.65, vTip)) * tintVar;
        dayCol = mix(dayCol, dayTip, smoothstep(0.65, 1.0, vTip));
        col = mix(col, dayCol, uBlissMix);
      }
      float sunDot = max(0.0, dot(n, normalize(uSunDir)));
      float face = n.y > 0.5 ? 0.98 : mix(0.62, 0.92, sunDot);
      col *= face;
      col = mix(col, col * uGlow * 1.25, max(n.y, 0.0) * 0.16 + sunDot * 0.22);
      col *= uLight;
      if (vKind < 0.5) {
        col += uRim * uRimK * pow(vTip, 2.0) * (0.04 + 0.24 * sunP + 0.35 * smoothstep(5.0, 22.0, vDepth));
      }
      gl_FragColor = vec4(hazeOf(col, vDepth, sunP), 1.0);
    }
  `;

  const GROUND_VERT = /* glsl */ `
    varying vec3 vW;
    varying float vDepth;
    varying vec3 vClip;
    ${NOISE_GLSL}
    void main() {
      vec4 wp = modelMatrix * vec4(position, 1.0);
      wp.y += hillY(wp.xz);
      vW = wp.xyz;
      vec4 mv = viewMatrix * wp;
      gl_Position = projectionMatrix * mv;
      vDepth = -mv.z;
      vClip = gl_Position.xyw;
    }
  `;

  const GROUND_FRAG = /* glsl */ `
    uniform float uTile;
    uniform vec3 uGDark;
    uniform vec3 uGMid;
    uniform vec3 uGFar;
    uniform vec3 uDapple;
    varying vec3 vW;
    varying float vDepth;
    varying vec3 vClip;
    ${NOISE_GLSL}
    ${LIGHT_GLSL}
    void main() {
      vec2 cell = floor(vW.xz / uTile);
      float hs = h21(cell);
      float chk = mod(cell.x + cell.y, 2.0);
      vec3 tile = mix(uGDark, uGMid, chk * 0.45 + hs * 0.55);
      float dap = smoothstep(0.5, 0.68, vn(cell * 0.16 + 11.0));
      tile = mix(tile, uDapple * (0.75 + 0.45 * hs), dap * 0.55);
      vec3 far = mix(uGMid, uGFar, smoothstep(4.0, 36.0, vDepth));
      vec3 col = mix(far, tile, clamp(1.3 - vDepth / 15.0, 0.0, 1.0));
      col = mix(col, col * uGlow * 1.2, 0.18) * uLight;
      float sunP = sunNear(vClip.xy / max(vClip.z, 0.0001));
      gl_FragColor = vec4(hazeOf(col, vDepth, sunP), 1.0);
    }
  `;

  const CHAR_VERT = /* glsl */ `
    attribute vec3 color;
    varying vec3 vColor;
    varying vec3 vN;
    varying float vDepth;
    varying vec3 vClip;
    void main() {
      vec4 wp = modelMatrix * vec4(position, 1.0);
      vec4 mv = viewMatrix * wp;
      gl_Position = projectionMatrix * mv;
      vColor = color;
      vN = normalize((modelMatrix * vec4(normal, 0.0)).xyz);
      vDepth = -mv.z;
      vClip = gl_Position.xyw;
    }
  `;

  const CHAR_FRAG = /* glsl */ `
    uniform vec3 uRim;
    uniform float uRimK;
    varying vec3 vColor;
    varying vec3 vN;
    varying float vDepth;
    varying vec3 vClip;
    ${LIGHT_GLSL}
    void main() {
      vec3 n = normalize(vN);
      float sunDot = max(0.0, dot(n, normalize(uSunDir)));
      float face = n.y > 0.5 ? 1.0 : mix(0.68, 0.96, sunDot);
      vec3 col = vColor * face;
      col = mix(col, col * uGlow * 1.2, max(n.y, 0.0) * 0.15 + sunDot * 0.22);
      col *= uLight;
      float rim = pow(1.0 - max(0.0, abs(n.z)), 2.0) * 0.18 * uRimK;
      col += uRim * rim;
      float sunP = sunNear(vClip.xy / max(vClip.z, 0.0001));
      gl_FragColor = vec4(hazeOf(col, vDepth, sunP), 1.0);
    }
  `;

  const SCREEN_VERT = /* glsl */ `
    varying vec2 vUv;
    void main() { vUv = position.xy * 0.5 + 0.5; gl_Position = vec4(position.xy, 0.0, 1.0); }
  `;

  const SKY_FRAG = /* glsl */ `
    uniform float uAspect;
    uniform float uTanHalf;
    uniform vec3 uCamFwd;
    uniform vec3 uCamRight;
    uniform vec3 uCamUp;
    uniform vec3 uTop;
    uniform vec3 uHor;
    uniform vec3 uGlow;
    uniform vec3 uSun;
    uniform vec3 uSunDir;
    uniform vec3 uMoonDir;
    uniform float uSunK;
    uniform float uMoonK;
    uniform float uGold;
    uniform float uNight;
    uniform float uTime;
    uniform float uClock;
    varying vec2 vUv;
    ${NOISE_GLSL}
    void main() {
      vec2 ndc = vUv * 2.0 - 1.0;
      vec3 rd = normalize(uCamFwd + ndc.x * uCamRight * uAspect * uTanHalf + ndc.y * uCamUp * uTanHalf);
      float az = atan(rd.x, -rd.z);
      float elev = rd.y;
      float t = clamp(1.0 - elev * 1.45, 0.0, 1.0);
      vec3 peach = mix(mix(uTop, uHor, 0.5), uGlow, 0.14 * uGold);
      vec3 c = mix(uTop, peach, smoothstep(0.0, 0.46, t));
      c = mix(c, uHor, smoothstep(0.48, 0.96, t));

      float sunCos = max(0.0, dot(rd, normalize(uSunDir)));
      float g1 = pow(sunCos, 16.0);
      float g2 = pow(sunCos, 4.0);
      float pinkB = smoothstep(0.55, 0.8, t) * (1.0 - smoothstep(0.88, 1.0, t)) * (1.0 - sunCos * 0.7) * uGold;
      c = mix(c, mix(uHor, vec3(0.96, 0.56, 0.58), 0.45), pinkB * 0.55);
      c = mix(c, uGlow, clamp((g1 * 0.55 + g2 * 0.25) * uSunK, 0.0, 1.0));
      c = mix(c, mix(uGlow, uSun, 0.6), pow(sunCos, 64.0) * 0.85 * uSunK);

      // Twinkling square stars across the night dome
      if (uNight > 0.01 && elev > 0.01) {
        vec2 sg = vec2(az / 3.14159 * 95.0, elev * 110.0);
        vec2 cell = floor(sg);
        float hs = h21(cell);
        vec2 sd = abs(fract(sg) - (vec2(h21(cell + 3.1), h21(cell + 7.7)) * 0.6 + 0.2));
        float star = step(0.982, hs) * step(max(sd.x, sd.y), 0.08 + 0.09 * h21(cell + 1.7));
        star *= 0.55 + 0.45 * sin(uClock * (1.5 + hs * 3.0) + hs * 40.0);
        c += vec3(0.92, 0.95, 1.0) * star * uNight * smoothstep(0.01, 0.22, elev);
      }

      // Soft horizon wisps wrapping in 360 degrees
      vec2 sp = vec2(az * 2.2 + uTime * 0.008, elev * 22.0);
      float n = fbm(sp + fbm(sp * 0.5) * 1.5);
      float band = smoothstep(0.02, 0.18, elev) * (1.0 - smoothstep(0.22, 0.48, elev));
      vec3 wisp = mix(mix(uHor, vec3(1.0, 0.92, 0.88), 0.45), uGlow, g2 * uGold);
      c = mix(c, wisp, smoothstep(0.55, 0.82, n) * band * 0.35 * (1.0 - 0.7 * uNight));

      // Square moon in world space
      vec3 mDir = normalize(uMoonDir);
      if (dot(rd, mDir) > 0.0 && uMoonK > 0.01) {
        vec3 mRight = normalize(cross(vec3(0.0, 1.0, 0.0), mDir));
        vec3 mUp = cross(mDir, mRight);
        vec2 mq = vec2(dot(rd, mRight), dot(rd, mUp));
        float mHalf = 0.028;
        vec2 msq = abs(mq) - vec2(mHalf);
        float mbox = max(msq.x, msq.y);
        float moonM = (1.0 - smoothstep(-0.0015, 0.0015, mbox)) * uMoonK;
        float sea = step(0.7, h21(floor((mq / (mHalf * 2.0) + 0.5) * 6.0) + 5.0)) * 0.16;
        c += vec3(0.55, 0.65, 1.0) * exp(-max(mbox, 0.0) / 0.03) * 0.25 * uMoonK;
        c = mix(c, vec3(0.9, 0.93, 1.0) - sea, moonM);
      }

      // Square sun in world space
      vec3 sDir = normalize(uSunDir);
      if (dot(rd, sDir) > 0.0 && uSunK > 0.01) {
        vec3 sRight = normalize(cross(vec3(0.0, 1.0, 0.0), sDir));
        vec3 sUp = cross(sDir, sRight);
        vec2 sq = vec2(dot(rd, sRight), dot(rd, sUp));
        float sHalf = 0.036;
        vec2 sbox = abs(sq) - vec2(sHalf);
        float box = max(sbox.x, sbox.y);
        float sunM = (1.0 - smoothstep(-0.0015, 0.0015, box)) * uSunK;
        c += uGlow * exp(-max(box, 0.0) / 0.02) * 0.35 * uSunK;
        c = mix(c, uSun, sunM);
      }

      if (elev < -0.02) {
        c = mix(c, mix(uHor, uGlow, 0.35 * uGold), smoothstep(-0.02, -0.08, elev));
      }
      c += (h21(gl_FragCoord.xy) - 0.5) / 255.0;
      gl_FragColor = vec4(c, 1.0);
    }
  `;

  const POST_FRAG = /* glsl */ `
    uniform float uAspect;
    uniform vec2 uSunNdc;
    uniform float uSunVisible;
    uniform vec2 uMoonNdc;
    uniform float uMoonVisible;
    uniform float uMoonK;
    uniform vec3 uGlow;
    uniform float uGlowK;
    varying vec2 vUv;
    void main() {
      vec2 ndc = vUv * 2.0 - 1.0;
      vec3 glow = vec3(0.0);
      if (uSunVisible > 0.01) {
        vec2 q = (ndc - uSunNdc) * vec2(uAspect, 1.0) * 0.5;
        float r = length(q * vec2(0.85, 1.0));
        float g = 0.24 * exp(-r * r / 0.005) + 0.1 * exp(-r / 0.14);
        glow += uGlow * g * uGlowK * uSunVisible;
      }
      if (uMoonVisible > 0.01 && uMoonK > 0.01) {
        vec2 mq = (ndc - uMoonNdc) * vec2(uAspect, 1.0) * 0.5;
        float mr = length(mq);
        float gm = (0.14 * exp(-mr * mr / 0.004) + 0.04 * exp(-mr / 0.11)) * uMoonK * uMoonVisible;
        glow += vec3(0.55, 0.65, 1.0) * gm;
      }
      vec2 v = vUv - 0.5;
      float vig = smoothstep(0.4, 1.0, length(v * vec2(1.0, 1.15)) * 1.15) * 0.12;
      gl_FragColor = vec4(glow * (1.0 - vig), vig);
    }
  `;

  function makeColoredBox(w, h, d, rgb) {
    const g = new THREE.BoxGeometry(w, h, d);
    const count = g.attributes.position.count;
    const colors = new Float32Array(count * 3);
    for (let i = 0; i < count; i++) {
      colors[i * 3] = rgb[0];
      colors[i * 3 + 1] = rgb[1];
      colors[i * 3 + 2] = rgb[2];
    }
    g.setAttribute('color', new THREE.BufferAttribute(colors, 3));
    return g;
  }

  const CHAR_PALETTES = {
    boy: {
      jacket: '#245EDB',
      hood: '#4B84F0',
      pack: '#F2B830',
      packPocket: '#C98A16',
      skin: '#F0C19A',
      hair: '#241D22',
      pants: '#243044',
      shoe: '#F4F1E8',
      eye: '#17181E',
    },
    girl: {
      jacket: '#DF5378',
      hood: '#F8A6BC',
      pack: '#5FD0B8',
      packPocket: '#369E8A',
      skin: '#F2C5A0',
      hair: '#3E2419',
      pants: '#262D40',
      shoe: '#F7F3EB',
      eye: '#17181E',
    },
  };

  function createVoxelCharacter(material, variant = 'boy') {
    const pal = CHAR_PALETTES[variant] || CHAR_PALETTES.boy;
    const root = new THREE.Group();
    const body = new THREE.Group();
    root.add(body);

    const colJacket = hex(pal.jacket);
    const colHood = hex(pal.hood);
    const colPack = hex(pal.pack);
    const colPackStrap = hex(pal.packPocket);
    const colSkin = hex(pal.skin);
    const colHair = hex(pal.hair);
    const colPants = hex(pal.pants);
    const colShoe = hex(pal.shoe);
    const colEye = hex(pal.eye);

    // Torso (centered above hips)
    const torsoMesh = new THREE.Mesh(makeColoredBox(0.38, 0.46, 0.22, colJacket), material);
    torsoMesh.position.set(0, 0.72, 0);
    body.add(torsoMesh);

    // Hoodie collar & backpack so back silhouette is distinctive
    const hoodMesh = new THREE.Mesh(makeColoredBox(0.32, 0.1, 0.16, colHood), material);
    hoodMesh.position.set(0, 0.94, 0.08);
    body.add(hoodMesh);

    const packMesh = new THREE.Mesh(makeColoredBox(0.28, 0.32, 0.11, colPack), material);
    packMesh.position.set(0, 0.72, 0.155);
    body.add(packMesh);

    const packPocket = new THREE.Mesh(makeColoredBox(0.22, 0.14, 0.04, colPackStrap), material);
    packPocket.position.set(0, 0.64, 0.215);
    body.add(packPocket);

    // Head pivot
    const headPivot = new THREE.Group();
    headPivot.position.set(0, 0.97, 0);
    body.add(headPivot);

    const headMesh = new THREE.Mesh(makeColoredBox(0.28, 0.28, 0.28, colSkin), material);
    headMesh.position.set(0, 0.14, 0);
    headPivot.add(headMesh);

    // Hair cap + full back + side coverage (non-coplanar offsets prevent z-fighting & side skin gaps)
    const hairTop = new THREE.Mesh(makeColoredBox(0.316, 0.088, 0.312, colHair), material);
    hairTop.position.set(0, 0.266, 0.004);
    headPivot.add(hairTop);

    const hairBack = new THREE.Mesh(makeColoredBox(0.308, 0.23, 0.14, colHair), material);
    hairBack.position.set(0, 0.135, 0.085);
    headPivot.add(hairBack);

    const hairBang = new THREE.Mesh(makeColoredBox(0.298, 0.056, 0.032, colHair), material);
    hairBang.position.set(0, 0.214, -0.144);
    headPivot.add(hairBang);

    // Upper side hair spanning back hair to forehead so side profile has no skin square
    const hairSideL = new THREE.Mesh(makeColoredBox(0.028, 0.125, 0.18, colHair), material);
    hairSideL.position.set(-0.141, 0.18, -0.055);
    const hairSideR = new THREE.Mesh(makeColoredBox(0.028, 0.125, 0.18, colHair), material);
    hairSideR.position.set(0.141, 0.18, -0.055);
    headPivot.add(hairSideL, hairSideR);

    // Lower sideburn / temple fill
    const hairBurnL = new THREE.Mesh(makeColoredBox(0.026, 0.085, 0.07, colHair), material);
    hairBurnL.position.set(-0.139, 0.095, -0.01);
    const hairBurnR = new THREE.Mesh(makeColoredBox(0.026, 0.085, 0.07, colHair), material);
    hairBurnR.position.set(0.139, 0.095, -0.01);
    headPivot.add(hairBurnL, hairBurnR);

    let hairTail = null;
    if (variant === 'girl') {
      // Longer cheek-framing locks and swaying ponytail above the backpack
      const cheekL = new THREE.Mesh(makeColoredBox(0.03, 0.13, 0.06, colHair), material);
      cheekL.position.set(-0.142, 0.075, -0.045);
      const cheekR = new THREE.Mesh(makeColoredBox(0.03, 0.13, 0.06, colHair), material);
      cheekR.position.set(0.142, 0.075, -0.045);
      headPivot.add(cheekL, cheekR);

      hairTail = new THREE.Group();
      hairTail.position.set(0, 0.165, 0.155);
      const tie = new THREE.Mesh(makeColoredBox(0.09, 0.06, 0.045, colHood), material);
      tie.position.set(0, 0, 0.02);
      const tail = new THREE.Mesh(makeColoredBox(0.115, 0.18, 0.075, colHair), material);
      tail.position.set(0, -0.075, 0.048);
      hairTail.add(tie, tail);
      headPivot.add(hairTail);
    }

    // Eyes on the front (-Z) face for when orbiting 360 degrees
    const eyeL = new THREE.Mesh(makeColoredBox(0.04, 0.045, 0.02, colEye), material);
    eyeL.position.set(-0.06, 0.14, -0.145);
    const eyeR = new THREE.Mesh(makeColoredBox(0.04, 0.045, 0.02, colEye), material);
    eyeR.position.set(0.06, 0.14, -0.145);
    headPivot.add(eyeL, eyeR);

    // Arms pivoting from shoulders
    function makeArm(side) {
      const pivot = new THREE.Group();
      pivot.position.set(side * 0.255, 0.91, 0);
      const sleeve = new THREE.Mesh(makeColoredBox(0.12, 0.32, 0.13, colJacket), material);
      sleeve.position.set(0, -0.16, 0);
      const hand = new THREE.Mesh(makeColoredBox(0.105, 0.10, 0.11, colSkin), material);
      hand.position.set(0, -0.35, 0);
      pivot.add(sleeve, hand);
      body.add(pivot);
      return pivot;
    }
    const armL = makeArm(-1);
    const armR = makeArm(1);

    // Legs pivoting from hips
    function makeLeg(side) {
      const pivot = new THREE.Group();
      pivot.position.set(side * 0.10, 0.49, 0);
      const pant = new THREE.Mesh(makeColoredBox(0.15, 0.39, 0.16, colPants), material);
      pant.position.set(0, -0.195, 0);
      const shoe = new THREE.Mesh(makeColoredBox(0.16, 0.10, 0.22, colShoe), material);
      shoe.position.set(0, -0.44, -0.025);
      pivot.add(pant, shoe);
      body.add(pivot);
      return pivot;
    }
    const legL = makeLeg(-1);
    const legR = makeLeg(1);

    return { root, body, headPivot, hairTail, armL, armR, legL, legR };
  }

  function createPeacefulAudio() {
    const AudioCtx = window.AudioContext || window.webkitAudioContext;
    if (!AudioCtx) {
      return {
        supported: false,
        start() { },
        pause() { },
        setMuted() { },
        unlock() { },
        relaunch() { },
      };
    }

    let ctx = null;
    let master = null;
    let padBus = null;
    let delayNode = null;
    let windGain = null;
    let timer = 0;
    let stepIdx = 0;
    let active = false;
    let muted = false;

    // Gentle peaceful Fmaj7 -> Cmaj7 -> G6 -> Am9 progression
    const CHORDS = [
      [174.61, 220.0, 261.63, 329.63],
      [130.81, 196.0, 246.94, 329.63],
      [196.0, 246.94, 293.66, 329.63],
      [220.0, 261.63, 329.63, 392.0],
    ];
    const MELODY = [523.25, 587.33, 659.25, 783.99, 880.0, 659.25, 587.33, 523.25];

    function ensureGraph() {
      if (ctx) return true;
      try {
        ctx = new AudioCtx();
      } catch {
        return false;
      }

      master = ctx.createGain();
      master.gain.value = 0.0001;
      master.connect(ctx.destination);

      const warmFilter = ctx.createBiquadFilter();
      warmFilter.type = 'lowpass';
      warmFilter.frequency.value = 980;
      warmFilter.Q.value = 0.65;
      warmFilter.connect(master);

      padBus = ctx.createGain();
      padBus.gain.value = 0.85;
      padBus.connect(warmFilter);

      // Soft ambient echo
      delayNode = ctx.createDelay(1.0);
      delayNode.delayTime.value = 0.44;
      const fb = ctx.createGain();
      fb.gain.value = 0.28;
      const delayFilter = ctx.createBiquadFilter();
      delayFilter.type = 'lowpass';
      delayFilter.frequency.value = 820;
      const wet = ctx.createGain();
      wet.gain.value = 0.26;
      delayNode.connect(delayFilter);
      delayFilter.connect(fb);
      fb.connect(delayNode);
      delayFilter.connect(wet);
      wet.connect(master);

      // Ultra-soft meadow breeze (filtered noise)
      const bufLen = ctx.sampleRate * 3;
      const noiseBuf = ctx.createBuffer(1, bufLen, ctx.sampleRate);
      const data = noiseBuf.getChannelData(0);
      let lastOut = 0;
      for (let i = 0; i < bufLen; i++) {
        const white = Math.random() * 2 - 1;
        lastOut = (lastOut + 0.025 * white) / 1.025;
        data[i] = lastOut * 2.5;
      }
      const noiseSrc = ctx.createBufferSource();
      noiseSrc.buffer = noiseBuf;
      noiseSrc.loop = true;

      const windFilter = ctx.createBiquadFilter();
      windFilter.type = 'bandpass';
      windFilter.frequency.value = 410;
      windFilter.Q.value = 0.9;

      windGain = ctx.createGain();
      windGain.gain.value = 0.032;

      const lfo = ctx.createOscillator();
      lfo.frequency.value = 0.11;
      const lfoGain = ctx.createGain();
      lfoGain.gain.value = 0.015;
      lfo.connect(lfoGain);
      lfoGain.connect(windGain.gain);
      lfo.start();

      noiseSrc.connect(windFilter);
      windFilter.connect(windGain);
      windGain.connect(master);
      noiseSrc.start();

      return true;
    }

    function playPadChord(notes, dur) {
      if (!ctx || muted || !active || ctx.state !== 'running') return;
      const now = ctx.currentTime;
      notes.forEach((freq, i) => {
        const osc = ctx.createOscillator();
        osc.type = i % 2 === 0 ? 'sine' : 'triangle';
        osc.frequency.setValueAtTime(freq, now);
        osc.detune.setValueAtTime((i - 1.5) * 3.5, now);

        const g = ctx.createGain();
        const peak = i === 0 ? 0.075 : 0.048;
        g.gain.setValueAtTime(0.0001, now);
        g.gain.linearRampToValueAtTime(peak, now + 1.8);
        g.gain.setValueAtTime(peak, now + dur - 2.2);
        g.gain.exponentialRampToValueAtTime(0.0001, now + dur + 1.2);

        osc.connect(g);
        g.connect(padBus);
        g.connect(delayNode);
        osc.start(now);
        osc.stop(now + dur + 1.3);
      });
    }

    function playChime(freq) {
      if (!ctx || muted || !active || ctx.state !== 'running') return;
      const now = ctx.currentTime;
      const osc = ctx.createOscillator();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(freq, now);

      const g = ctx.createGain();
      g.gain.setValueAtTime(0.0001, now);
      g.gain.linearRampToValueAtTime(0.042, now + 0.04);
      g.gain.exponentialRampToValueAtTime(0.0001, now + 2.4);

      osc.connect(g);
      g.connect(padBus);
      g.connect(delayNode);
      osc.start(now);
      osc.stop(now + 2.5);
    }

    function tick() {
      if (!active || muted || !ctx || ctx.state !== 'running') return;
      if (stepIdx % 4 === 0) {
        const chord = CHORDS[(stepIdx / 4) % CHORDS.length];
        playPadChord(chord, 6.2);
      }
      if (stepIdx % 2 === 1 || Math.random() < 0.45) {
        const note = MELODY[(stepIdx + Math.floor(Math.random() * 3)) % MELODY.length];
        playChime(note);
      }
      stepIdx += 1;
    }

    function syncVolume() {
      if (!ctx || !master) return;
      const now = ctx.currentTime;
      const target = active && !muted ? 0.42 : 0.0001;
      master.gain.cancelScheduledValues(now);
      master.gain.setTargetAtTime(target, now, active && !muted ? 0.35 : 0.12);
    }

    return {
      supported: true,
      unlock() {
        if (!active) return;
        if (!ensureGraph()) return;
        if (ctx.state === 'suspended') {
          ctx.resume().then(() => {
            syncVolume();
            if (!muted) tick();
          }).catch(() => { });
        }
      },
      start() {
        active = true;
        if (!ensureGraph()) return;
        if (ctx.state === 'suspended') {
          ctx.resume().then(() => {
            syncVolume();
            tick();
          }).catch(() => { });
        } else {
          syncVolume();
          tick();
        }
        if (!timer) {
          timer = window.setInterval(tick, 1650);
        }
      },
      pause() {
        active = false;
        if (timer) {
          window.clearInterval(timer);
          timer = 0;
        }
        syncVolume();
        if (ctx && ctx.state === 'running') {
          window.setTimeout(() => {
            if (!active && ctx && ctx.state === 'running') {
              ctx.suspend().catch(() => { });
            }
          }, 300);
        }
      },
      setMuted(nextMuted) {
        muted = Boolean(nextMuted);
        syncVolume();
        if (!muted && active) {
          this.unlock();
        }
      },
      relaunch() {
        muted = false;
        stepIdx = 0;
        this.start();
      },
    };
  }

  function createBlissTrackAudio(trackUrl) {
    const fallback = createPeacefulAudio();
    if (typeof window.Audio === 'undefined') {
      return fallback;
    }

    const BASE_VOL = 0.55;
    const FADE_OUT_SEC = 7.0;

    const el = new window.Audio(trackUrl);
    el.loop = false;
    el.preload = 'auto';
    el.volume = BASE_VOL;

    let active = false;
    let muted = false;
    let useFallback = false;
    let fadeTimer = 0;

    function syncEnvelope() {
      if (useFallback || muted || !active) return;
      const d = Number.isFinite(el.duration) && el.duration > 0 ? el.duration : 180;
      const t = Number.isFinite(el.currentTime) ? el.currentTime : 0;
      const outWindow = Math.min(FADE_OUT_SEC, d * 0.25);
      let gain = 1;
      if (t >= d - outWindow) {
        gain = clamp((d - t) / outWindow, 0, 1);
      }
      const eased = gain * gain * (3 - 2 * gain);
      el.volume = clamp(BASE_VOL * eased, 0, 1);
    }

    function startFadeTimer() {
      if (fadeTimer) return;
      fadeTimer = window.setInterval(syncEnvelope, 80);
    }

    function stopFadeTimer() {
      if (!fadeTimer) return;
      window.clearInterval(fadeTimer);
      fadeTimer = 0;
    }

    function tryPlay() {
      if (!active || muted || useFallback) return;
      syncEnvelope();
      startFadeTimer();
      if (el.paused) {
        const playPromise = el.play();
        if (playPromise && typeof playPromise.catch === 'function') {
          playPromise.catch(() => { });
        }
      }
    }

    el.addEventListener('timeupdate', syncEnvelope);

    el.addEventListener('ended', () => {
      if (!active || muted || useFallback) return;
      el.volume = BASE_VOL;
      try {
        el.currentTime = 0;
      } catch { }
      tryPlay();
    });

    el.addEventListener('error', () => {
      if (useFallback) return;
      stopFadeTimer();
      useFallback = true;
      fallback.setMuted(muted);
      if (active) fallback.start();
    });

    return {
      supported: true,
      unlock() {
        if (useFallback) {
          fallback.unlock();
          return;
        }
        tryPlay();
      },
      start() {
        active = true;
        if (useFallback) {
          fallback.start();
          return;
        }
        el.muted = muted;
        tryPlay();
      },
      pause() {
        active = false;
        stopFadeTimer();
        if (useFallback) {
          fallback.pause();
          return;
        }
        if (!el.paused) el.pause();
      },
      setMuted(nextMuted) {
        muted = Boolean(nextMuted);
        if (useFallback) {
          fallback.setMuted(muted);
          return;
        }
        el.muted = muted;
        if (muted) {
          stopFadeTimer();
          if (!el.paused) el.pause();
        } else if (active) {
          tryPlay();
        }
      },
      relaunch() {
        active = true;
        muted = false;
        if (useFallback) {
          fallback.pause();
          useFallback = false;
          el.src = trackUrl;
          el.load();
        }
        el.muted = false;
        el.volume = BASE_VOL;
        if (!el.paused) el.pause();
        try {
          el.currentTime = 0;
        } catch { }
        tryPlay();
      },
    };
  }

  function initBlissApp() {
    const win = document.getElementById('bliss');
    const viewport = document.getElementById('bliss-viewport');
    const canvas = document.getElementById('bliss-canvas');
    if (!win || !viewport || !canvas) return;

    const btnAutoWalk = win.querySelector('[data-bliss-autowalk]');
    const btnCycle = win.querySelector('[data-bliss-cycle]');
    const btnReset = win.querySelector('[data-bliss-reset]');
    const btnSound = win.querySelector('[data-bliss-sound]');
    let btnRelaunch = win.querySelector('[data-bliss-relaunch]');
    if (!btnRelaunch && btnSound && btnSound.parentElement) {
      btnRelaunch = document.createElement('button');
      btnRelaunch.className = 'bliss-btn';
      btnRelaunch.type = 'button';
      btnRelaunch.dataset.blissRelaunch = '';
      btnRelaunch.textContent = 'Relaunch Music';
      btnSound.parentElement.appendChild(btnRelaunch);
    }
    const btnControls = win.querySelector('[data-bliss-toggle="controls"]');
    const btnInfo = win.querySelector('[data-bliss-toggle="info"]');
    const panelControls = win.querySelector('[data-bliss-panel="controls"]');
    const panelInfo = win.querySelector('[data-bliss-panel="info"]');
    const hudRoot = win.querySelector('.bliss-hud');
    const presetBtns = [...win.querySelectorAll('[data-bliss-preset]')];
    const charBtns = [...win.querySelectorAll('[data-bliss-char]')];
    const statusTime = win.querySelector('[data-bliss-status-time]');
    const statusMode = win.querySelector('[data-bliss-status-mode]');
    const audio = createBlissTrackAudio('assets/bliss-music.mp3');

    const state = {
      initialized: false,
      running: false,
      autoWalk: false,
      sitting: false,
      charMode: 'boy', // 'boy' | 'girl' | 'both'
      cycle: false,
      muted: false,
      openPanel: null, // 'controls' | 'info' | null
      hour: 12.2, // XP Bliss daytime default
      charX: 0,
      charZ: 0,
      charYaw: 0, // 0 faces -Z
      walkPhase: 0,
      walkBlend: 0,
      sitBlend: 0,
      // Camera orbit state
      dragYaw: 0,
      dragPitch: 0.14,
      targetDragYaw: 0,
      targetDragPitch: 0.14,
      hoverYaw: 0,
      hoverPitch: 0,
      targetHoverYaw: 0,
      targetHoverPitch: 0,
      camDist: 2.85,
      targetCamDist: 2.85,
      dragging: false,
      dragPointerId: null,
      lastPointerX: 0,
      lastPointerY: 0,
      keys: new Set(),
      padX: 0,
      padZ: 0,
      isSmallDisplay: isSmallDisplayDevice(),
    };

    let renderer, camera, screenCam, mainScene, screenScene, screen;
    let voxelMat, groundMat, charMat, skyMat, postMat;
    let groundMesh, boyRig, girlRig;
    const lowSpec = isLowSpecDevice();
    const groundSegs = lowSpec ? 60 : 96;
    let dprScale = 1;
    let slowFrames = 0;
    let perfChecked = false;
    let raf = 0;
    let lastNow = -1;
    let simTime = 0;
    let simClock = 0;
    let cloudShift = 0;
    let W = 0;
    let H = 0;

    function syncUI() {
      if (btnAutoWalk) {
        btnAutoWalk.setAttribute('aria-pressed', String(state.autoWalk));
        btnAutoWalk.textContent = state.autoWalk ? 'Auto Walk: ON' : 'Auto Walk: OFF';
      }
      if (btnSit) {
        btnSit.setAttribute('aria-pressed', String(state.sitting));
        btnSit.setAttribute('aria-label', state.sitting ? 'Stand up' : 'Sit down');
        btnSit.hidden = state.isSmallDisplay && Boolean(state.openPanel);
      }
      if (btnCycle) {
        btnCycle.setAttribute('aria-pressed', String(state.cycle));
        btnCycle.textContent = state.cycle ? 'Day Cycle: ON' : 'Day Cycle: OFF';
      }
      presetBtns.forEach((btn) => {
        const target = parseFloat(btn.dataset.blissPreset);
        const diff = Math.abs(((state.hour - target + 36) % 24) - 12);
        const active = !state.cycle && diff < 1.2;
        btn.setAttribute('aria-pressed', String(active));
      });
      charBtns.forEach((btn) => {
        btn.setAttribute('aria-pressed', String(btn.dataset.blissChar === state.charMode));
      });
      if (btnSound) {
        btnSound.setAttribute('aria-pressed', String(!state.muted));
        btnSound.textContent = state.muted ? 'Music: OFF' : 'Music: ON';
      }
      if (panelControls && btnControls) {
        const open = state.openPanel === 'controls';
        panelControls.hidden = !open;
        btnControls.setAttribute('aria-expanded', String(open));
      }
      if (panelInfo && btnInfo) {
        const open = state.openPanel === 'info';
        panelInfo.hidden = !open;
        btnInfo.setAttribute('aria-expanded', String(open));
      }
      if (statusTime) statusTime.textContent = formatClock(state.hour);
      if (statusMode) {
        if (state.isSmallDisplay) {
          statusMode.textContent = state.sitting
            ? 'Sitting · Drag to look · Pad to stand'
            : state.autoWalk
              ? 'Auto Walk · Drag to look · Pad to steer'
              : 'Pad to walk · Drag to look';
        } else {
          statusMode.textContent = state.sitting
            ? 'Sitting · Mouse to look · WASD to stand'
            : state.autoWalk
              ? 'Auto Walk · Mouse to look · WASD to steer'
              : 'Manual · WASD to walk · Mouse to look';
        }
      }
      if (pspRoot) {
        const showPsp = state.isSmallDisplay && !state.openPanel;
        if (!showPsp) clearPadInput();
        pspRoot.hidden = !showPsp;
      }
    }

    function setupScene() {
      if (state.initialized) return;
      state.initialized = true;

      try {
        renderer = new THREE.WebGLRenderer({
          canvas,
          antialias: !lowSpec,
          alpha: false,
          powerPreference: lowSpec ? 'default' : 'high-performance',
        });
      } catch {
        viewport.innerHTML = '<p class="bliss-fallback">WebGL is unavailable in this browser session.</p>';
        return;
      }
      renderer.autoClear = false;

      camera = new THREE.PerspectiveCamera(48, 1, 0.05, 600);
      screenCam = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1);

      const shared = {
        uTime: { value: 0 },
        uWind: { value: 1.5 },
        uAspect: { value: 1 },
        uGlow: { value: new THREE.Vector3() },
        uLight: { value: new THREE.Vector3(1, 1, 1) },
        uSunDir: { value: new THREE.Vector3(-0.5, 0.5, -0.7) },
        uHazeA: { value: new THREE.Vector3() },
        uHazeB: { value: new THREE.Vector3() },
        uHazeK: { value: 0.008 },
        uSunNdc: { value: new THREE.Vector2() },
      };

      voxelMat = new THREE.ShaderMaterial({
        vertexShader: VOXEL_VERT,
        fragmentShader: VOXEL_FRAG,
        uniforms: {
          ...shared,
          uPlayerXZ: { value: new THREE.Vector2(0, 0) },
          uCharXZ: { value: new THREE.Vector2(0, 0) },
          uChar2XZ: { value: new THREE.Vector2(0, 0) },
          uHasChar2: { value: 0 },
          uCloudShift: { value: 0 },
          uRim: { value: new THREE.Vector3(...C.rimDay) },
          uRimK: { value: 1 },
          uBlissMix: { value: 1 },
          uCityGlow: { value: 0 },
          uSunsetGlow: { value: 0 },
          uCloudLight: { value: new THREE.Vector3(1, 1, 1) },
          uCloudWhite: { value: 1 },
          uDirt: { value: new THREE.Vector3(...C.dirt) },
          uDirt2: { value: new THREE.Vector3(...C.dirtDark) },
          uTurf: { value: new THREE.Vector3(...C.turfDay) },
          uTurf2: { value: new THREE.Vector3(...C.turf2Day) },
        },
      });

      groundMat = new THREE.ShaderMaterial({
        vertexShader: GROUND_VERT,
        fragmentShader: GROUND_FRAG,
        uniforms: {
          ...shared,
          uTile: { value: 0.09 },
          uGDark: { value: new THREE.Vector3(...C.groundDarkDay) },
          uGMid: { value: new THREE.Vector3(...C.groundMidDay) },
          uGFar: { value: new THREE.Vector3(...C.groundFarDay) },
          uDapple: { value: new THREE.Vector3(...C.dappleDay) },
        },
      });

      charMat = new THREE.ShaderMaterial({
        vertexShader: CHAR_VERT,
        fragmentShader: CHAR_FRAG,
        uniforms: {
          ...shared,
          uRim: voxelMat.uniforms.uRim,
          uRimK: voxelMat.uniforms.uRimK,
        },
      });

      skyMat = new THREE.ShaderMaterial({
        vertexShader: SCREEN_VERT,
        fragmentShader: SKY_FRAG,
        depthTest: false,
        depthWrite: false,
        uniforms: {
          uAspect: shared.uAspect,
          uTanHalf: { value: Math.tan((48 * Math.PI) / 360) },
          uCamFwd: { value: new THREE.Vector3(0, 0, -1) },
          uCamRight: { value: new THREE.Vector3(1, 0, 0) },
          uCamUp: { value: new THREE.Vector3(0, 1, 0) },
          uTop: { value: new THREE.Vector3() },
          uHor: { value: new THREE.Vector3() },
          uGlow: shared.uGlow,
          uSun: { value: new THREE.Vector3(...C.sun) },
          uSunDir: shared.uSunDir,
          uMoonDir: { value: new THREE.Vector3(0.5, -0.5, -0.7) },
          uSunK: { value: 1 },
          uMoonK: { value: 0 },
          uGold: { value: 0 },
          uNight: { value: 0 },
          uTime: shared.uTime,
          uClock: { value: 0 },
        },
      });

      postMat = new THREE.ShaderMaterial({
        vertexShader: SCREEN_VERT,
        fragmentShader: POST_FRAG,
        depthTest: false,
        depthWrite: false,
        transparent: true,
        premultipliedAlpha: true,
        uniforms: {
          uAspect: shared.uAspect,
          uSunNdc: shared.uSunNdc,
          uSunVisible: { value: 1 },
          uMoonNdc: { value: new THREE.Vector2() },
          uMoonVisible: { value: 0 },
          uMoonK: skyMat.uniforms.uMoonK,
          uGlow: shared.uGlow,
          uGlowK: { value: 1 },
        },
      });

      const tri = new THREE.BufferGeometry();
      tri.setAttribute('position', new THREE.Float32BufferAttribute([-1, -1, 0, 3, -1, 0, -1, 3, 0], 3));
      screen = new THREE.Mesh(tri, postMat);
      screen.frustumCulled = false;
      screenScene = new THREE.Scene();
      screenScene.add(screen);

      const skyMesh = new THREE.Mesh(tri, skyMat);
      skyMesh.frustumCulled = false;
      skyMesh.renderOrder = -1;

      const groundGeo = new THREE.PlaneGeometry(240, 240, groundSegs, groundSegs).rotateX(-Math.PI / 2);
      groundMesh = new THREE.Mesh(groundGeo, groundMat);
      groundMesh.frustumCulled = false;

      const worldData = buildWorldGeometry(lowSpec);
      const box = new THREE.BoxGeometry(1, 1, 1);
      const meadowMesh = new THREE.Mesh(makeInstancedGeo(box, worldData.main, FACES_NO_BOTTOM), voxelMat);
      meadowMesh.frustumCulled = false;
      const cloudMesh = new THREE.Mesh(makeInstancedGeo(box, worldData.clouds, null), voxelMat);
      cloudMesh.frustumCulled = false;

      boyRig = createVoxelCharacter(charMat, 'boy');
      girlRig = createVoxelCharacter(charMat, 'girl');
      girlRig.root.visible = false;

      mainScene = new THREE.Scene();
      mainScene.add(skyMesh, groundMesh, meadowMesh, cloudMesh, boyRig.root, girlRig.root);

      resize();
      if (typeof ResizeObserver !== 'undefined') {
        new ResizeObserver(resize).observe(viewport);
      }
      syncUI();
    }

    function resize() {
      const nextSmall = isSmallDisplayDevice();
      if (nextSmall !== state.isSmallDisplay) {
        state.isSmallDisplay = nextSmall;
        if (!nextSmall) clearPadInput();
        syncUI();
      }
      if (!renderer || !viewport) return;
      W = viewport.clientWidth;
      H = viewport.clientHeight;
      if (W < 2 || H < 2) return;
      const maxDpr = lowSpec ? 1.2 : 2;
      const dpr = Math.min(maxDpr, (window.devicePixelRatio || 1) * dprScale);
      renderer.setPixelRatio(dpr);
      renderer.setSize(W, H, false);
      const aspect = W / H;
      const t = clamp((aspect - 0.6) / 1.4, 0, 1);
      const vfov = 52 - 10 * t * t * (3 - 2 * t);
      camera.fov = vfov;
      camera.aspect = aspect;
      camera.updateProjectionMatrix();
      skyMat.uniforms.uTanHalf.value = Math.tan((vfov * Math.PI) / 360);
    }

    const tmpVec = new THREE.Vector3();
    const camFwd = new THREE.Vector3();
    const camRight = new THREE.Vector3();
    const camUp = new THREE.Vector3();
    const sunDirVec = new THREE.Vector3();
    const moonDirVec = new THREE.Vector3();

    function stepFrame(now) {
      if (!state.running) return;
      raf = requestAnimationFrame(stepFrame);

      const dt = lastNow < 0 ? 0.016 : Math.min(0.05, (now - lastNow) / 1000);
      lastNow = now;
      if (W < 2 || H < 2) return;

      // Auto-downscale pixel ratio once if running slowly on a potato device
      if (!perfChecked && dt > 0.042) {
        slowFrames += 1;
        if (slowFrames >= 25) {
          perfChecked = true;
          dprScale = 0.75;
          resize();
        }
      } else if (slowFrames > 0 && dt < 0.03) {
        slowFrames = Math.max(0, slowFrames - 1);
      }

      const reduce = typeof window.matchMedia === 'function' && window.matchMedia('(prefers-reduced-motion: reduce)').matches;

      // 1. Advance time & cycle
      if (!reduce) {
        simTime += dt * 1.4;
        simClock += dt;
        cloudShift += dt * 1.1;
        if (state.cycle) {
          // 96s full 24h cycle keeps bright daytime >= 32s (44s total sunlit day)
          state.hour = (state.hour + (dt * 24) / 96) % 24;
          if (statusTime) statusTime.textContent = formatClock(state.hour);
        }
      }

      // 2. Smoothly ease camera orbit angles ("by mouse the world moves")
      const camEase = 1 - Math.exp(-dt / 0.09);
      state.dragYaw += (state.targetDragYaw - state.dragYaw) * camEase;
      state.dragPitch += (state.targetDragPitch - state.dragPitch) * camEase;
      state.hoverYaw += (state.targetHoverYaw - state.hoverYaw) * camEase;
      state.hoverPitch += (state.targetHoverPitch - state.hoverPitch) * camEase;
      state.camDist += (state.targetCamDist - state.camDist) * camEase;

      const totalYaw = state.dragYaw + state.hoverYaw;
      const totalPitch = clamp(state.dragPitch + state.hoverPitch, -0.14, 0.72);

      // 3. Movement from WASD + PSP touch pad + Auto Walk
      let moveFwd = 0;
      let moveRight = 0;
      if (state.keys.has('KeyW') || state.keys.has('ArrowUp')) moveFwd += 1;
      if (state.keys.has('KeyS') || state.keys.has('ArrowDown')) moveFwd -= 1;
      if (state.keys.has('KeyD') || state.keys.has('ArrowRight')) moveRight += 1;
      if (state.keys.has('KeyA') || state.keys.has('ArrowLeft')) moveRight -= 1;

      moveFwd += state.padZ;
      moveRight += state.padX;

      if (state.autoWalk && moveFwd === 0) {
        moveFwd = 1;
      }

      const fwdX = -Math.sin(totalYaw);
      const fwdZ = -Math.cos(totalYaw);
      const rightX = Math.cos(totalYaw);
      const rightZ = -Math.sin(totalYaw);

      let vx = fwdX * moveFwd + rightX * moveRight;
      let vz = fwdZ * moveFwd + rightZ * moveRight;
      const vLen = Math.hypot(vx, vz);
      const isSprint = state.keys.has('ShiftLeft') || state.keys.has('ShiftRight');
      const walkSpeed = isSprint ? 3.5 : 2.15;

      let activeSpeed = 0;
      if (vLen > 0.001) {
        vx /= vLen;
        vz /= vLen;
        activeSpeed = walkSpeed;
        state.charX += vx * activeSpeed * dt;
        state.charZ += vz * activeSpeed * dt;

        const targetYaw = Math.atan2(-vx, -vz);
        let diff = targetYaw - state.charYaw;
        while (diff > Math.PI) diff -= Math.PI * 2;
        while (diff < -Math.PI) diff += Math.PI * 2;
        state.charYaw += diff * (1 - Math.exp(-dt / 0.1));
      }

      // 4. Character placement on rolling Bliss terrain & walk/sit animation
      const groundY = hillY(state.charX, state.charZ);

      if (activeSpeed > 0.1 && state.sitting) {
        state.sitting = false;
        syncUI();
      }

      state.walkBlend += ((activeSpeed > 0.1 ? 1 : 0) - state.walkBlend) * (1 - Math.exp(-dt / 0.12));
      const sitTarget = state.sitting && activeSpeed <= 0.1 ? 1 : 0;
      state.sitBlend += (sitTarget - state.sitBlend) * (1 - Math.exp(-dt / 0.16));
      if (activeSpeed > 0.1) {
        state.walkPhase += dt * (isSprint ? 11.5 : 7.6);
      }

      const animateRig = (rig, phaseOffset) => {
        const phase = state.walkPhase + phaseOffset;
        const walk = state.walkBlend;
        const sit = state.sitBlend;
        const swing = Math.sin(phase) * 0.62 * walk;
        const strideBob = Math.abs(Math.sin(phase)) * 0.055 * walk;
        const idleBreath = Math.sin(simClock * 2.2 + phaseOffset) * 0.012 * (1 - walk);
        const sitLook = Math.sin(simClock * 0.9 + phaseOffset) * 0.055 * sit;

        rig.legL.rotation.x = swing + 1.34 * sit;
        rig.legR.rotation.x = -swing + 1.34 * sit;
        rig.legL.rotation.z = -0.09 * sit;
        rig.legR.rotation.z = 0.09 * sit;

        rig.armL.rotation.x = -swing * 0.82 - 0.42 * sit;
        rig.armR.rotation.x = swing * 0.82 - 0.42 * sit;
        rig.armL.rotation.z = -0.20 * sit;
        rig.armR.rotation.z = 0.20 * sit;

        rig.body.position.y = strideBob + idleBreath * (1 - sit * 0.5) - 0.40 * sit;
        rig.body.rotation.x = -0.06 * walk + 0.16 * sit;

        rig.headPivot.rotation.x = -0.10 * sit + Math.sin(simClock * 0.75 + phaseOffset) * 0.025 * sit;
        rig.headPivot.rotation.y = Math.sin(phase * 0.5) * 0.04 * walk + sitLook;
        if (rig.hairTail) {
          rig.hairTail.rotation.x = 0.12 * walk + Math.sin(phase * 2.0) * 0.07 * walk + 0.08 * sit;
        }
      };

      const showBoy = state.charMode === 'boy' || state.charMode === 'both';
      const showGirl = state.charMode === 'girl' || state.charMode === 'both';
      boyRig.root.visible = showBoy;
      girlRig.root.visible = showGirl;

      let char1X = state.charX;
      let char1Z = state.charZ;
      let char2X = state.charX;
      let char2Z = state.charZ;

      if (state.charMode === 'both') {
        const sideX = Math.cos(state.charYaw);
        const sideZ = -Math.sin(state.charYaw);
        const backX = Math.sin(state.charYaw);
        const backZ = Math.cos(state.charYaw);
        char1X = state.charX - sideX * 0.42;
        char1Z = state.charZ - sideZ * 0.42;
        char2X = state.charX + sideX * 0.44 + backX * 0.14;
        char2Z = state.charZ + sideZ * 0.44 + backZ * 0.14;
        boyRig.root.position.set(char1X, hillY(char1X, char1Z), char1Z);
        boyRig.root.rotation.y = state.charYaw;
        girlRig.root.position.set(char2X, hillY(char2X, char2Z), char2Z);
        girlRig.root.rotation.y = state.charYaw;
        animateRig(boyRig, 0);
        animateRig(girlRig, 0.55);
      } else if (state.charMode === 'girl') {
        girlRig.root.position.set(char1X, groundY, char1Z);
        girlRig.root.rotation.y = state.charYaw;
        animateRig(girlRig, 0);
      } else {
        boyRig.root.position.set(char1X, groundY, char1Z);
        boyRig.root.rotation.y = state.charYaw;
        animateRig(boyRig, 0);
      }

      // 5. Third-person camera behind character
      const lookTargetX = state.charX + fwdX * 0.4;
      const lookTargetY = groundY + 1.05 - 0.34 * state.sitBlend;
      const lookTargetZ = state.charZ + fwdZ * 0.4;

      const horizDist = Math.cos(totalPitch) * state.camDist;
      const vertOffset = Math.sin(totalPitch) * state.camDist + 0.55;
      const camX = state.charX - fwdX * horizDist;
      const camZ = state.charZ - fwdZ * horizDist;
      const minCamY = hillY(camX, camZ) + 0.36;
      const camY = Math.max(minCamY, groundY + vertOffset);

      camera.position.set(camX, camY, camZ);
      camera.lookAt(lookTargetX, lookTargetY, lookTargetZ);
      camera.updateMatrixWorld();

      // Snap infinite ground plane to vertex grid step to prevent vertex swimming
      const groundStep = 240 / groundSegs;
      groundMesh.position.set(
        Math.round(state.charX / groundStep) * groundStep,
        0,
        Math.round(state.charZ / groundStep) * groundStep
      );

      // 6. Sun, Moon, Sky & Dynamic XP Bliss <-> Sunset <-> Night colors
      const D = dayAt(state.hour);
      const sunElev = Math.sin(D.th);
      const sunHoriz = Math.cos(D.th);
      sunDirVec.set(sunHoriz * 0.68, sunElev, -0.73).normalize();
      moonDirVec.set(-sunHoriz * 0.68, -sunElev, -0.73).normalize();

      const sunUp = smooth(-0.14, 0.04, D.e);
      const moonUp = smooth(0.05, 0.22, -D.e);

      const w3 = (a, b, c) => blend3RGB(a, b, c, D.day, D.gold, D.night);
      const skyTop = w3(DAY_SKY.top, SUNSET_SKY.top, NIGHT_SKY.top);
      const skyHor = w3(DAY_SKY.horizon, SUNSET_SKY.horizon, NIGHT_SKY.horizon);
      const skyGlow = w3(DAY_SKY.glow, SUNSET_SKY.glow, NIGHT_SKY.glow);
      const lightRGB = w3(LIGHT_DAY, LIGHT_SUNSET, LIGHT_NIGHT);
      const cloudRGB = w3(CLOUD_DAY, CLOUD_SUNSET, CLOUD_NIGHT);

      const hazeA = w3(mixRGB(DAY_SKY.horizon, [0.82, 0.91, 0.98], 0.35), mixRGB(SUNSET_SKY.horizon, C.hazeGold, 0.7), shadeRGB(NIGHT_SKY.horizon, 0.9));
      const hazeB = w3(mixRGB(DAY_SKY.glow, DAY_SKY.horizon, 0.5), mixRGB(SUNSET_SKY.glow, C.hazeSun, 0.55), shadeRGB(NIGHT_SKY.glow, 0.35));

      const gDark = w3(C.groundDarkDay, C.groundDarkSunset, shadeRGB(C.groundDarkSunset, 0.75));
      const gMid = w3(C.groundMidDay, C.groundMidSunset, shadeRGB(C.groundMidSunset, 0.72));
      const gFar = w3(C.groundFarDay, C.groundFarSunset, shadeRGB(C.groundFarSunset, 0.65));
      const gDapple = w3(C.dappleDay, C.dappleSunset, shadeRGB(C.dappleSunset, 0.6));
      const turf1 = mixRGB(C.turfSunset, C.turfDay, D.day);
      const turf2 = mixRGB(C.turf2Sunset, C.turf2Day, D.day);
      const rimCol = mixRGB(C.rimSunset, C.rimDay, D.day);

      // Extract camera world basis for 3D sky & post bloom projection
      camera.matrixWorld.extractBasis(camRight, camUp, tmpVec);
      camFwd.copy(tmpVec).negate();

      const aspect = W / H;
      const sunBehind = sunDirVec.dot(camFwd);
      if (sunBehind > 0.05) {
        tmpVec.copy(camera.position).add(sunDirVec).project(camera);
        voxelMat.uniforms.uSunNdc.value.set(tmpVec.x, tmpVec.y);
        postMat.uniforms.uSunVisible.value = smooth(0.05, 0.25, sunBehind);
      } else {
        voxelMat.uniforms.uSunNdc.value.set(2, 2);
        postMat.uniforms.uSunVisible.value = 0;
      }

      const moonBehind = moonDirVec.dot(camFwd);
      if (moonBehind > 0.05) {
        tmpVec.copy(camera.position).add(moonDirVec).project(camera);
        postMat.uniforms.uMoonNdc.value.set(tmpVec.x, tmpVec.y);
        postMat.uniforms.uMoonVisible.value = smooth(0.05, 0.25, moonBehind);
      } else {
        postMat.uniforms.uMoonVisible.value = 0;
      }

      // Push uniforms
      voxelMat.uniforms.uTime.value = simTime;
      voxelMat.uniforms.uAspect.value = aspect;
      voxelMat.uniforms.uPlayerXZ.value.set(state.charX, state.charZ);
      voxelMat.uniforms.uCharXZ.value.set(char1X, char1Z);
      voxelMat.uniforms.uChar2XZ.value.set(char2X, char2Z);
      voxelMat.uniforms.uHasChar2.value = state.charMode === 'both' ? 1 : 0;
      voxelMat.uniforms.uCloudShift.value = cloudShift;
      voxelMat.uniforms.uGlow.value.set(...skyGlow);
      voxelMat.uniforms.uLight.value.set(...lightRGB);
      voxelMat.uniforms.uSunDir.value.copy(D.e > -0.25 ? sunDirVec : moonDirVec);
      voxelMat.uniforms.uHazeA.value.set(...hazeA);
      voxelMat.uniforms.uHazeB.value.set(...hazeB);
      voxelMat.uniforms.uHazeK.value = 0.0085 - 0.002 * D.day;
      voxelMat.uniforms.uBlissMix.value = D.day;
      voxelMat.uniforms.uCityGlow.value = D.night + D.gold * 0.65;
      voxelMat.uniforms.uSunsetGlow.value = smooth(0.12, 0.72, D.gold);
      voxelMat.uniforms.uRim.value.set(...rimCol);
      voxelMat.uniforms.uRimK.value = sunUp * (1 - 0.45 * D.day) + 0.15 * moonUp;
      voxelMat.uniforms.uCloudLight.value.set(...cloudRGB);
      voxelMat.uniforms.uCloudWhite.value = D.day * 0.96 + D.night * 0.55;
      voxelMat.uniforms.uTurf.value.set(...turf1);
      voxelMat.uniforms.uTurf2.value.set(...turf2);

      groundMat.uniforms.uGDark.value.set(...gDark);
      groundMat.uniforms.uGMid.value.set(...gMid);
      groundMat.uniforms.uGFar.value.set(...gFar);
      groundMat.uniforms.uDapple.value.set(...gDapple);

      skyMat.uniforms.uAspect.value = aspect;
      skyMat.uniforms.uCamFwd.value.copy(camFwd);
      skyMat.uniforms.uCamRight.value.copy(camRight);
      skyMat.uniforms.uCamUp.value.copy(camUp);
      skyMat.uniforms.uTop.value.set(...skyTop);
      skyMat.uniforms.uHor.value.set(...skyHor);
      skyMat.uniforms.uSunDir.value.copy(sunDirVec);
      skyMat.uniforms.uMoonDir.value.copy(moonDirVec);
      skyMat.uniforms.uSunK.value = sunUp;
      skyMat.uniforms.uMoonK.value = moonUp;
      skyMat.uniforms.uGold.value = D.gold;
      skyMat.uniforms.uNight.value = D.night;
      skyMat.uniforms.uClock.value = simClock;

      postMat.uniforms.uGlowK.value = (0.9 + 0.1 * Math.cos(simTime * 0.8)) * sunUp * (1 - 0.5 * D.day);

      renderer.setRenderTarget(null);
      renderer.clear();
      renderer.render(mainScene, camera);
      renderer.render(screenScene, screenCam);
    }

    function startLoop() {
      setupScene();
      if (!renderer || state.running) return;
      state.running = true;
      lastNow = -1;
      resize();
      raf = requestAnimationFrame(stepFrame);
      audio.start();
    }

    function stopLoop() {
      state.running = false;
      state.keys.clear();
      clearPadInput();
      if (raf) {
        cancelAnimationFrame(raf);
        raf = 0;
      }
      audio.pause();
    }

    function updateVisibility() {
      const visible = !win.hidden && win.dataset.windowState === 'open';
      if (visible) startLoop();
      else stopLoop();
    }

    // Transparent PSP-style 4-arrow walk pad for small display devices
    const pspRoot = document.createElement('div');
    pspRoot.className = 'bliss-psp';
    pspRoot.setAttribute('aria-label', 'Walk controls');
    pspRoot.hidden = !state.isSmallDisplay || Boolean(state.openPanel);
    pspRoot.innerHTML = `
      <div class="bliss-psp-dpad" role="group" aria-label="Walk directional pad">
        <span class="bliss-psp-ring" aria-hidden="true"></span>
        <button class="bliss-psp-arm is-up" type="button" data-psp-dir="up" aria-label="Walk forward"><span>▲</span></button>
        <button class="bliss-psp-arm is-right" type="button" data-psp-dir="right" aria-label="Walk right"><span>▶</span></button>
        <button class="bliss-psp-arm is-down" type="button" data-psp-dir="down" aria-label="Walk backward"><span>▼</span></button>
        <button class="bliss-psp-arm is-left" type="button" data-psp-dir="left" aria-label="Walk left"><span>◀</span></button>
        <span class="bliss-psp-pivot" aria-hidden="true"></span>
      </div>
    `;
    (hudRoot || viewport).appendChild(pspRoot);

    const pspDpad = pspRoot.querySelector('.bliss-psp-dpad');
    const pspArms = {
      up: pspRoot.querySelector('[data-psp-dir="up"]'),
      right: pspRoot.querySelector('[data-psp-dir="right"]'),
      down: pspRoot.querySelector('[data-psp-dir="down"]'),
      left: pspRoot.querySelector('[data-psp-dir="left"]'),
    };

    let dpadPointerId = null;

    function updateDpadVisuals(dirX, dirZ) {
      if (pspArms.up) pspArms.up.classList.toggle('is-active', dirZ > 0);
      if (pspArms.down) pspArms.down.classList.toggle('is-active', dirZ < 0);
      if (pspArms.right) pspArms.right.classList.toggle('is-active', dirX > 0);
      if (pspArms.left) pspArms.left.classList.toggle('is-active', dirX < 0);
    }

    function clearPadInput() {
      dpadPointerId = null;
      state.padX = 0;
      state.padZ = 0;
      updateDpadVisuals(0, 0);
    }

    function applyDpadFromPoint(clientX, clientY, targetArm) {
      if (!pspDpad) return;
      const rect = pspDpad.getBoundingClientRect();
      if (rect.width < 2 || rect.height < 2) return;
      const nx = (clientX - (rect.left + rect.width * 0.5)) / (rect.width * 0.5);
      const ny = (clientY - (rect.top + rect.height * 0.5)) / (rect.height * 0.5);
      const dist = Math.hypot(nx, ny);

      let dirX = 0;
      let dirZ = 0;
      if (dist < 0.14 && targetArm) {
        if (targetArm === 'up') dirZ = 1;
        else if (targetArm === 'down') dirZ = -1;
        else if (targetArm === 'right') dirX = 1;
        else if (targetArm === 'left') dirX = -1;
      } else if (dist >= 0.12) {
        if (Math.abs(nx) > 0.28) dirX = nx > 0 ? 1 : -1;
        if (Math.abs(ny) > 0.28) dirZ = ny < 0 ? 1 : -1;
        if (dirX === 0 && dirZ === 0) {
          if (Math.abs(nx) > Math.abs(ny)) dirX = nx > 0 ? 1 : -1;
          else dirZ = ny < 0 ? 1 : -1;
        }
      }
      state.padX = dirX;
      state.padZ = dirZ;
      updateDpadVisuals(dirX, dirZ);
    }

    pspRoot.addEventListener('contextmenu', (e) => e.preventDefault());

    if (pspDpad) {
      pspDpad.addEventListener('pointerdown', (e) => {
        if (e.button !== 0) return;
        e.preventDefault();
        e.stopPropagation();
        audio.unlock();
        dpadPointerId = e.pointerId;
        try { pspDpad.setPointerCapture(e.pointerId); } catch { }
        const armBtn = e.target.closest('[data-psp-dir]');
        applyDpadFromPoint(e.clientX, e.clientY, armBtn ? armBtn.dataset.pspDir : '');
      });

      pspDpad.addEventListener('pointermove', (e) => {
        if (e.pointerId !== dpadPointerId) return;
        e.preventDefault();
        e.stopPropagation();
        applyDpadFromPoint(e.clientX, e.clientY, '');
      });

      const endDpad = (e) => {
        if (e.pointerId !== dpadPointerId) return;
        dpadPointerId = null;
        state.padX = 0;
        state.padZ = 0;
        updateDpadVisuals(0, 0);
      };
      pspDpad.addEventListener('pointerup', endDpad);
      pspDpad.addEventListener('pointercancel', endDpad);
    }

    window.addEventListener('resize', () => {
      const nextSmall = isSmallDisplayDevice();
      if (nextSmall !== state.isSmallDisplay) {
        state.isSmallDisplay = nextSmall;
        if (!nextSmall) clearPadInput();
        syncUI();
      }
    });

    const btnSit = document.createElement('button');
    btnSit.className = 'bliss-sit-fab';
    btnSit.type = 'button';
    btnSit.dataset.blissSit = '';
    btnSit.setAttribute('aria-pressed', 'false');
    btnSit.setAttribute('aria-label', 'Sit down');
    btnSit.textContent = 'Sit';
    (hudRoot || viewport).appendChild(btnSit);

    // Prevent HUD clicks/hovers from moving camera & unlock audio on user gesture
    if (hudRoot) {
      hudRoot.addEventListener('pointerdown', (e) => {
        e.stopPropagation();
        audio.unlock();
      });
      hudRoot.addEventListener('pointermove', (e) => e.stopPropagation());
      hudRoot.addEventListener('wheel', (e) => e.stopPropagation(), { passive: true });
    }

    // Mouse moves the world: smooth hover-look + 360-degree drag orbit + wheel zoom
    viewport.addEventListener('pointerdown', (e) => {
      if (e.button !== 0) return;
      audio.unlock();
      if (state.openPanel) {
        state.openPanel = null;
        syncUI();
      }
      state.dragging = true;
      state.dragPointerId = e.pointerId;
      state.lastPointerX = e.clientX;
      state.lastPointerY = e.clientY;
      viewport.setPointerCapture(e.pointerId);
      viewport.classList.add('is-grabbing');
    });

    viewport.addEventListener('pointermove', (e) => {
      const r = viewport.getBoundingClientRect();
      if (r.width > 0 && r.height > 0 && !state.dragging && e.pointerType !== 'touch') {
        const nx = ((e.clientX - r.left) / r.width) * 2 - 1;
        const ny = ((e.clientY - r.top) / r.height) * 2 - 1;
        state.targetHoverYaw = -nx * 0.95;
        state.targetHoverPitch = ny * 0.22;
      }
      if (state.dragging && e.pointerId === state.dragPointerId) {
        const dx = e.clientX - state.lastPointerX;
        const dy = e.clientY - state.lastPointerY;
        state.lastPointerX = e.clientX;
        state.lastPointerY = e.clientY;
        state.targetDragYaw -= dx * 0.0075;
        state.targetDragPitch = clamp(state.targetDragPitch + dy * 0.0055, -0.14, 0.72);
      }
    });

    const endDrag = (e) => {
      if (e && e.pointerId !== undefined && state.dragPointerId !== null && e.pointerId !== state.dragPointerId) return;
      state.dragging = false;
      state.dragPointerId = null;
      viewport.classList.remove('is-grabbing');
    };
    viewport.addEventListener('pointerup', endDrag);
    viewport.addEventListener('pointercancel', endDrag);
    viewport.addEventListener('pointerleave', () => {
      endDrag();
      state.targetHoverYaw = 0;
      state.targetHoverPitch = 0;
    });

    viewport.addEventListener(
      'wheel',
      (e) => {
        e.preventDefault();
        state.targetCamDist = clamp(state.targetCamDist + e.deltaY * 0.0022, 1.9, 5.5);
      },
      { passive: false }
    );

    // WASD & Arrow key walking when Bliss.exe is open
    window.addEventListener('keydown', (e) => {
      if (!state.running) return;
      if (e.key === 'Escape' && state.openPanel) {
        state.openPanel = null;
        syncUI();
        return;
      }
      const activeEl = document.activeElement;
      if (activeEl && (activeEl.tagName === 'INPUT' || activeEl.tagName === 'TEXTAREA')) return;
      if (!win.classList.contains('is-active')) return;
      audio.unlock();
      if (e.code === 'KeyC' && !e.repeat) {
        state.sitting = !state.sitting;
        if (state.sitting) state.autoWalk = false;
        syncUI();
        return;
      }
      if (['KeyW', 'KeyA', 'KeyS', 'KeyD', 'ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'ShiftLeft', 'ShiftRight'].includes(e.code)) {
        if (e.code.startsWith('Arrow')) e.preventDefault();
        state.keys.add(e.code);
      }
    });

    window.addEventListener('keyup', (e) => {
      state.keys.delete(e.code);
    });

    window.addEventListener('blur', () => {
      state.keys.clear();
      clearPadInput();
    });

    // Floating Pencil (controls) & Info buttons + menu actions
    if (btnControls) {
      btnControls.addEventListener('click', () => {
        state.openPanel = state.openPanel === 'controls' ? null : 'controls';
        syncUI();
      });
    }

    if (btnInfo) {
      btnInfo.addEventListener('click', () => {
        state.openPanel = state.openPanel === 'info' ? null : 'info';
        syncUI();
      });
    }

    if (btnSound) {
      btnSound.addEventListener('click', () => {
        state.muted = !state.muted;
        audio.setMuted(state.muted);
        syncUI();
      });
    }

    if (btnRelaunch) {
      btnRelaunch.addEventListener('click', () => {
        state.muted = false;
        audio.relaunch();
        syncUI();
      });
    }

    // Toolbar / drawer buttons
    if (btnAutoWalk) {
      btnAutoWalk.addEventListener('click', () => {
        state.autoWalk = !state.autoWalk;
        if (state.autoWalk) state.sitting = false;
        syncUI();
      });
    }

    if (btnSit) {
      btnSit.addEventListener('click', () => {
        state.sitting = !state.sitting;
        if (state.sitting) state.autoWalk = false;
        syncUI();
      });
    }

    if (btnCycle) {
      btnCycle.addEventListener('click', () => {
        state.cycle = !state.cycle;
        syncUI();
      });
    }

    presetBtns.forEach((btn) => {
      btn.addEventListener('click', () => {
        state.cycle = false;
        const parsed = parseFloat(btn.dataset.blissPreset);
        state.hour = Number.isFinite(parsed) ? parsed : 12.2;
        syncUI();
      });
    });

    charBtns.forEach((btn) => {
      btn.addEventListener('click', () => {
        state.charMode = btn.dataset.blissChar || 'boy';
        syncUI();
      });
    });

    if (btnReset) {
      btnReset.addEventListener('click', () => {
        state.targetDragYaw = 0;
        state.targetDragPitch = 0.14;
        state.targetHoverYaw = 0;
        state.targetHoverPitch = 0;
        state.targetCamDist = 2.85;
      });
    }

    // Sync lifecycle with XP window state
    const mo = new MutationObserver(() => {
      updateVisibility();
      if (state.running) resize();
    });
    mo.observe(win, { attributes: true, attributeFilter: ['hidden', 'data-window-state', 'class'] });

    syncUI();
    updateVisibility();
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', initBlissApp);
  } else {
    initBlissApp();
  }
})();
