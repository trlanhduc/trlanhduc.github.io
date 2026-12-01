/* Hero scene: a cable-stayed high-speed railway bridge over open water.
   Proportions follow common HSR cable-stayed practice (1 scene unit = 4 m):
   main span 400 m, side spans 160 m with an auxiliary pier, H-shaped concrete pylons
   about 88 m above deck (≈ span / 4.5), 15.6 m wide box girder 4.2 m deep, double track
   5.0 m apart on slab track, parapets and cable-trough walkways.
   Overhead contact line: steel masts every 48 m on the walkways, inclined cantilevers,
   messenger + contact wire (5.3 m above rail, 1.6 m system height, ±300 mm stagger),
   droppers every 6 m, feeder and protective wires on the mast tops.
   The train is an 8-car EMU (≈209 m): 27 m end cars with 12 m streamlined noses,
   25 m intermediate cars, 3.4 m wide, 3.8 m tall, two single-arm pantographs on the wire.
   Sky, planar water reflection, lighting that follows the site theme (light → day, dark → night),
   and a "digital twin" layer drawn in the scene (deck deflection ×30, cable tension tint, sensors).
   three.js r128, loaded before this file. */
(function () {
  const hero = document.querySelector('.hero'), canvas = document.getElementById('twin'), anchor = document.querySelector('.scene-anchor');
  if (!window.THREE) { hero.classList.add('no-webgl'); return; }
  let renderer;
  try { renderer = new THREE.WebGLRenderer({ canvas, antialias: true, powerPreference: 'high-performance' }); }
  catch (e) { hero.classList.add('no-webgl'); return; }
  renderer.setClearColor(0x0a1118, 1);

  const scene = new THREE.Scene();
  scene.fog = new THREE.Fog(0x888888, 300, 1600);
  const camera = new THREE.PerspectiveCamera(30, 1, 0.3, 8000);
  const V3 = (x, y, z) => new THREE.Vector3(x, y, z);
  const reduce = matchMedia('(prefers-reduced-motion: reduce)').matches;
  const GLOW = (() => { const c = document.createElement('canvas'); c.width = c.height = 64; const g = c.getContext('2d');
    const r = g.createRadialGradient(32, 32, 0, 32, 32, 32); r.addColorStop(0, 'rgba(255,255,255,1)'); r.addColorStop(0.25, 'rgba(255,255,255,.85)'); r.addColorStop(0.6, 'rgba(255,255,255,.18)'); r.addColorStop(1, 'rgba(255,255,255,0)');
    g.fillStyle = r; g.fillRect(0, 0, 64, 64); return new THREE.CanvasTexture(c); })();

  /* ================= lighting follows the site theme: light → day, dark → night ================= */
  const MOODS = {
    day:   { top: '#2e6db6', hor: '#c3dcee', sun: '#fff5e6', water: '#24577a', bridge: '#d9dbdd', elev: 0.8,  az: 0.9,   cloud: 0.45, light: 1.05, amb: 0.85, night: 0 },
    night: { top: '#03060e', hor: '#172741', sun: '#a9bede', water: '#050c1a', bridge: '#5a6476', elev: 0.2,  az: -0.17, cloud: 0.3,  light: 0.24, amb: 0.42, night: 1 },
  };
  const toState = m => ({ top: new THREE.Color(m.top), hor: new THREE.Color(m.hor), sun: new THREE.Color(m.sun), water: new THREE.Color(m.water), bridge: new THREE.Color(m.bridge), elev: m.elev, az: m.az, cloud: m.cloud, light: m.light, amb: m.amb, night: m.night });
  const themeMood = () => { const th = document.documentElement.dataset.theme; const dark = th ? th === 'dark' : !matchMedia('(prefers-color-scheme: light)').matches; return dark ? 'night' : 'day'; };
  let moodName = themeMood();
  const S = toState(MOODS[moodName]);
  let T = toState(MOODS[moodName]);
  function easeState(k) {
    for (const key of ['top', 'hor', 'sun', 'water', 'bridge']) S[key].lerp(T[key], k);
    for (const key of ['elev', 'az', 'cloud', 'light', 'amb', 'night']) S[key] += (T[key] - S[key]) * k;
  }

  /* ================= sky ================= */
  const NOISE = `
    float hash(vec2 p){ return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
    float noise(vec2 p){ vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f);
      return mix(mix(hash(i), hash(i + vec2(1.0, 0.0)), f.x), mix(hash(i + vec2(0.0, 1.0)), hash(i + vec2(1.0, 1.0)), f.x), f.y); }
    float fbm(vec2 p){ float v = 0.0, a = 0.5; for (int i = 0; i < 5; i++){ v += a * noise(p); p = p * 2.03 + 17.1; a *= 0.5; } return v; }`;
  const skyU = { top: { value: S.top }, hor: { value: S.hor }, sunCol: { value: S.sun }, sunDir: { value: V3(0, 0.1, -1) }, time: { value: 0 }, cloud: { value: S.cloud }, night: { value: S.night } };
  const sky = new THREE.Mesh(new THREE.SphereGeometry(3000, 48, 24), new THREE.ShaderMaterial({
    uniforms: skyU, side: THREE.BackSide, depthWrite: false, fog: false,
    vertexShader: `varying vec3 vW; void main(){ vec4 w = modelMatrix * vec4(position, 1.0); vW = w.xyz; gl_Position = projectionMatrix * viewMatrix * w; }`,
    fragmentShader: `
      uniform vec3 top, hor, sunCol, sunDir; uniform float time, cloud, night; varying vec3 vW;
      ${NOISE}
      void main(){
        vec3 d = normalize(vW - cameraPosition);
        float h = max(d.y, 0.0);
        vec3 col = mix(hor, top, pow(h, 0.42));
        float sd = max(dot(d, normalize(sunDir)), 0.0);
        col += sunCol * (pow(sd, 6.0) * 0.22 + pow(sd, 90.0) * 0.45 + pow(sd, 900.0) * 0.5);
        col += sunCol * smoothstep(0.99988, 0.99993, sd) * 1.4;
        col = mix(col, hor * 1.04, exp(-h * 22.0) * 0.55);
        if (d.y > 0.0) {
          vec2 uv = d.xz / (d.y + 0.06);
          float c = fbm(uv * vec2(0.35, 1.6) + vec2(time * 0.006, 0.0));
          c = smoothstep(0.52, 0.86, c) * cloud * smoothstep(0.0, 0.18, d.y);
          vec3 cc = mix(top * 0.75 + hor * 0.25, sunCol * 1.05, pow(sd, 2.5) * 0.85 + 0.1);
          col = mix(col, cc, c * 0.8);
          vec2 sp = d.xz / (d.y + 0.25) * 90.0;
          float star = step(0.9965, hash(floor(sp))) * smoothstep(0.08, 0.45, d.y) * (0.6 + 0.4 * sin(time * 2.0 + hash(floor(sp)) * 40.0));
          col += vec3(star) * night * (1.0 - c);
        } else { col = hor * 0.7; }
        gl_FragColor = vec4(col, 1.0);
      }`,
  }));
  sky.frustumCulled = false;
  scene.add(sky);

  /* ================= water with planar reflection ================= */
  const rt = new THREE.WebGLRenderTarget(512, 256, { minFilter: THREE.LinearFilter, magFilter: THREE.LinearFilter });
  const texMat = new THREE.Matrix4();
  const waterU = { refl: { value: rt.texture }, texMat: { value: texMat }, deep: { value: S.water }, hor: { value: S.hor }, sunCol: { value: S.sun }, sunDir: { value: V3(0, 0.1, -1) }, time: { value: 0 }, fogNear: { value: 600 }, fogFar: { value: 2800 }, night: { value: 0 } };
  const water = new THREE.Mesh(new THREE.PlaneGeometry(9000, 9000), new THREE.ShaderMaterial({
    uniforms: waterU, fog: false,
    vertexShader: `uniform mat4 texMat; varying vec4 vUv; varying vec3 vW;
      void main(){ vec4 w = modelMatrix * vec4(position, 1.0); vW = w.xyz; vUv = texMat * vec4(position, 1.0); gl_Position = projectionMatrix * viewMatrix * w; }`,
    fragmentShader: `
      uniform sampler2D refl; uniform vec3 deep, hor, sunCol, sunDir; uniform float time, fogNear, fogFar, night;
      varying vec4 vUv; varying vec3 vW;
      ${NOISE}
      float hgt(vec2 p){ return fbm(p * vec2(0.035, 0.11) + vec2(time * 0.035, time * 0.02)) + 0.35 * fbm(p * vec2(0.12, 0.3) - vec2(time * 0.07, -time * 0.03)); }
      void main(){
        vec2 p = vW.xz;
        float dist = length(vW.xz - cameraPosition.xz);
        float k = 9.0 / (1.0 + dist * 0.004);
        float h0 = hgt(p), hx = hgt(p + vec2(1.0, 0.0)), hz = hgt(p + vec2(0.0, 1.0));
        vec3 N = normalize(vec3((h0 - hx) * k, 1.0, (h0 - hz) * k));
        vec3 V = normalize(cameraPosition - vW);
        float fres = 0.05 + 0.95 * pow(1.0 - max(dot(N, V), 0.0), 4.0);
        vec2 uv = vUv.xy / vUv.w + vec2(N.x * 0.012, N.z * 0.05);
        vec3 r = texture2D(refl, uv).rgb;
        vec3 col = mix(deep, r, clamp(0.3 + fres, 0.0, 0.93));
        vec3 H = normalize(normalize(sunDir) + V);
        col += sunCol * pow(max(dot(N, H), 0.0), 260.0) * (2.2 - 1.6 * night);
        col = mix(col, hor, smoothstep(fogNear, fogFar, dist) * 0.85);
        gl_FragColor = vec4(col, 1.0);
      }`,
  }));
  water.rotation.x = -Math.PI / 2;
  water.updateMatrixWorld();
  scene.add(water);

  /* ================= distant hills ================= */
  const TH0 = -0.34;
  const hillMat = new THREE.MeshBasicMaterial({ color: 0x333344, fog: false, side: THREE.DoubleSide });
  {
    const pos = [], idx = [], n = 160, base = TH0 + Math.PI;
    for (let i = 0; i <= n; i++) {
      const a = base - 1.3 + 2.6 * i / n, r = 2300;
      const hh = 18 + 38 * Math.pow(Math.abs(Math.sin(i * 0.11) * Math.cos(i * 0.037 + 1.3)), 1.4) + 10 * Math.sin(i * 0.53) * Math.sin(i * 0.21);
      const x = Math.sin(a) * r, z = Math.cos(a) * r;
      pos.push(x, -2, z, x, Math.max(4, hh), z);
      if (i < n) { const j = i * 2; idx.push(j, j + 2, j + 1, j + 1, j + 2, j + 3); }
    }
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setIndex(idx);
    scene.add(new THREE.Mesh(g, hillMat));
  }

  /* ================= lights ================= */
  const hemi = new THREE.HemisphereLight(0xffffff, 0x223344, 0.7); scene.add(hemi);
  const sunL = new THREE.DirectionalLight(0xffffff, 1); scene.add(sunL);

  /* ================= geometry constants (units, 1 u = 4 m; heights above deck top) ================= */
  const DECK_Y = 7.5;                 // deck top above water (30 m navigation clearance)
  const PX = 50, SIDE = 90, AUX = 70; // pylons at ±50 (400 m main span), anchor piers ±90, auxiliary piers ±70
  const PYL_TOP = DECK_Y + 22;        // ≈ 88 m above deck
  const HALF_W = 1.95, GIRDER_D = 1.05;
  const TRACKS = [-0.625, 0.625];     // 5.0 m between track centres (350 km/h lines)
  const GAUGE = 0.1875;               // rail centrelines ±0.75 m (1435 mm gauge)
  const BED_H = 0.12, RAIL_TOP = 0.165; // slab track: rail top 0.66 m above deck
  const WIRE_H = RAIL_TOP + 1.325;    // contact wire 5.3 m above rail
  const MESS_H = WIRE_H + 0.4;        // messenger wire, 1.6 m system height
  const MAST = 12, MAST_Z = 1.55, MAST_H = 2.35, STAGGER = 0.075; // masts every 48 m, ±300 mm zig-zag
  const TRAIN_Z = TRACKS[1];

  /* ================= mechanics (deformation ×30) ================= */
  const NCAR = 8, NOSE_L = 3.0, GAP = 0.12;
  const CAR_LEN = Array.from({ length: NCAR }, (_, i) => (i === 0 || i === NCAR - 1) ? 3.85 : 6.25);
  const TRAIN_LEN = CAR_LEN.reduce((a, b) => a + b, 0) + (NCAR - 1) * GAP + 2 * NOSE_L;
  const SPEED = 21;                   // 21 u/s ≈ 84 m/s ≈ 302 km/h
  const TRACK_HALF = 260, PERIOD = (2 * TRACK_HALF + TRAIN_LEN) / SPEED + 1.5;
  const carX = new Float32Array(NCAR).fill(-999);
  let q = 0, qd = 0; const OM = 2 * Math.PI * 0.5, ZETA = 0.03;
  const phi = x => { const a = Math.abs(x); if (a <= PX) return Math.cos(Math.PI * x / (2 * PX)); if (a <= SIDE) return -0.25 * Math.sin(Math.PI * (a - PX) / (SIDE - PX)); return 0; };
  const env = x => { const a = Math.abs(x); if (a <= PX) return Math.cos(Math.PI * x / (2 * PX)); if (a <= SIDE) return 0.4 * Math.sin(Math.PI * (a - PX) / (SIDE - PX)); return 0; };
  function local(x) { let s = 0; for (let i = 0; i < NCAR; i++) { const c = carX[i]; if (Math.abs(c) > SIDE) continue; const d = (x - c) / 11; s += Math.exp(-d * d); } return s; }
  function w(x) { if (Math.abs(x) > SIDE) return 0; return -(q * phi(x) + 0.1 * local(x) * env(x)); }
  function modalForce() { let s = 0; for (let i = 0; i < NCAR; i++) if (Math.abs(carX[i]) <= SIDE) s += phi(carX[i]); return s * 0.15; }
  const NW = 2 * SIDE + 1, WY = new Float32Array(NW);
  const wAt = x => { if (x <= -SIDE || x >= SIDE) return 0; const f = x + SIDE, i = Math.floor(f), u = f - i; return WY[i] * (1 - u) + WY[Math.min(NW - 1, i + 1)] * u; };
  const deckY = x => DECK_Y + wAt(x);

  /* ================= materials ================= */
  const bridgeMat = new THREE.MeshLambertMaterial({ color: S.bridge, side: THREE.DoubleSide });
  const pylonMat = new THREE.MeshLambertMaterial({ color: S.bridge });
  const deckTopMat = new THREE.MeshLambertMaterial({ color: 0x9c9e9f, side: THREE.DoubleSide });
  const bedMat = new THREE.MeshLambertMaterial({ color: 0x74787d, side: THREE.DoubleSide });
  const railMat = new THREE.MeshLambertMaterial({ color: 0xb4b8bd, side: THREE.DoubleSide });
  const steelMat = new THREE.MeshLambertMaterial({ color: 0xaab1b7 });   // galvanised steel masts
  const tmp = new THREE.Color();

  /* ================= deck: everything that rides on the deflected girder ================= */
  const XS = []; for (let x = -320; x < -SIDE; x += 4) XS.push(x); for (let x = -SIDE; x <= SIDE; x++) XS.push(x); for (let x = SIDE + 4; x <= 320; x += 4) XS.push(x);
  const NX = XS.length;
  // a cross-section made of faces [[y0,z0],[y1,z1]] swept along the deck; faces are listed clockwise
  // (z to the right, y up) so the normal (0, dz, -dy) points outward
  const decks = [];
  function deckLoft(faces, mat) {
    const nf = faces.length, vps = nf * 2;
    const pos = new Float32Array(NX * vps * 3), nor = new Float32Array(NX * vps * 3), idx = [];
    faces.forEach((f, fi) => { const n = V3(0, f[1][1] - f[0][1], -(f[1][0] - f[0][0])).normalize();
      for (let i = 0; i < NX; i++) for (let v = 0; v < 2; v++) nor.set([n.x, n.y, n.z], (i * vps + fi * 2 + v) * 3); });
    for (let i = 0; i < NX - 1; i++) for (let f = 0; f < nf; f++) { const a = i * vps + f * 2, c = a + vps; idx.push(a, a + 1, c, a + 1, c + 1, c); }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.BufferAttribute(pos, 3)); g.setAttribute('normal', new THREE.BufferAttribute(nor, 3)); g.setIndex(idx);
    const m = new THREE.Mesh(g, mat); m.frustumCulled = false; scene.add(m);
    decks.push(() => {
      for (let i = 0; i < NX; i++) { const x = XS[i], y = deckY(x);
        for (let fi = 0; fi < nf; fi++) { const f = faces[fi], o = (i * vps + fi * 2) * 3;
          pos[o] = x; pos[o + 1] = y + f[0][0]; pos[o + 2] = f[0][1]; pos[o + 3] = x; pos[o + 4] = y + f[1][0]; pos[o + 5] = f[1][1]; } }
      g.attributes.position.needsUpdate = true;
    });
  }
  const bump = (z0, z1, h, y0 = 0) => [[[y0, z0], [h, z0]], [[h, z0], [h, z1]], [[h, z1], [y0, z1]]];
  deckLoft([[[0, -HALF_W], [0, HALF_W]]], deckTopMat);                                   // deck slab top
  deckLoft([[[0, HALF_W], [-0.22, HALF_W]], [[-0.22, HALF_W], [-GIRDER_D, 1.25]], [[-GIRDER_D, 1.25], [-GIRDER_D, -1.25]],
            [[-GIRDER_D, -1.25], [-0.22, -HALF_W]], [[-0.22, -HALF_W], [0, -HALF_W]]], bridgeMat); // streamlined box girder
  for (const tz of TRACKS) {
    deckLoft([...bump(tz - 0.4, tz + 0.4, 0.07), ...bump(tz - 0.3125, tz + 0.3125, BED_H, 0.07)], bedMat); // base plate + track slab
    deckLoft([...bump(tz - GAUGE - 0.009, tz - GAUGE + 0.009, RAIL_TOP, BED_H), ...bump(tz + GAUGE - 0.009, tz + GAUGE + 0.009, RAIL_TOP, BED_H)], railMat);
  }
  deckLoft([...bump(-HALF_W + 0.06, -1.2, 0.06), ...bump(1.2, HALF_W - 0.06, 0.06)], deckTopMat); // walkways over cable troughs
  deckLoft([...bump(-HALF_W, -HALF_W + 0.06, 0.28), ...bump(HALF_W - 0.06, HALF_W, 0.28)], bridgeMat); // parapets

  /* ================= overhead contact line ================= */
  const mastXs = []; for (let x = -312; x <= 312; x += MAST) mastXs.push(x);
  const sagAt = x => { const f = ((x % MAST) + MAST) % MAST / MAST; return Math.sin(Math.PI * f); };
  const zig = x => { const s = (x + 312) / MAST, k = Math.floor(s), u = s - k; return STAGGER * ((((k % 2) + 2) % 2) ? -1 : 1) * (1 - 2 * u); };
  const wireDefs = [];
  for (const tz of TRACKS) {
    wireDefs.push({ z: x => tz + zig(x), h: WIRE_H, sag: 0 });     // contact wire (zig-zag)
    wireDefs.push({ z: () => tz, h: MESS_H, sag: 0.22 });          // messenger wire
  }
  for (const s of [-1, 1]) {
    wireDefs.push({ z: () => s * (MAST_Z + 0.12), h: MAST_H + 0.12, sag: 0.14 }); // positive feeder
    wireDefs.push({ z: () => s * (MAST_Z + 0.25), h: MAST_H - 0.32, sag: 0.12 }); // protective wire
  }
  const droppers = []; for (const tz of TRACKS) for (let k = 0; k < mastXs.length - 1; k++) for (let j = 1; j < 8; j++) droppers.push({ x: mastXs[k] + 1.5 * j, tz });
  const NCANT = 9;
  const ohlPos = new Float32Array((wireDefs.length * (NX - 1) + droppers.length + mastXs.length * 2 * NCANT) * 6);
  const ohlGeo = new THREE.BufferGeometry(); ohlGeo.setAttribute('position', new THREE.BufferAttribute(ohlPos, 3));
  const ohlMat = new THREE.LineBasicMaterial({ color: 0x343a40, transparent: true, opacity: 0.9 });
  const ohl = new THREE.LineSegments(ohlGeo, ohlMat); ohl.frustumCulled = false; scene.add(ohl);
  // steel masts on the walkways (instanced boxes)
  const mastGeo = new THREE.BoxGeometry(0.07, 1, 0.07); mastGeo.translate(0, 0.5, 0);
  const masts = new THREE.InstancedMesh(mastGeo, steelMat, mastXs.length * 2); masts.frustumCulled = false; scene.add(masts);
  const mtx = new THREE.Matrix4(), qt = new THREE.Quaternion(), UP = V3(0, 1, 0), vA = V3(), vB = V3(), vD = V3(), vS = V3(), Q0 = new THREE.Quaternion();
  function seg(arr, k, a, b, c, d, e, f) { arr[k] = a; arr[k + 1] = b; arr[k + 2] = c; arr[k + 3] = d; arr[k + 4] = e; arr[k + 5] = f; return k + 6; }
  function updateOHL() {
    let k = 0;
    for (const L of wireDefs) for (let i = 0; i < NX - 1; i++) {
      const x0 = XS[i], x1 = XS[i + 1];
      k = seg(ohlPos, k, x0, deckY(x0) + L.h - L.sag * sagAt(x0), L.z(x0), x1, deckY(x1) + L.h - L.sag * sagAt(x1), L.z(x1));
    }
    for (const d of droppers) { const y = deckY(d.x); k = seg(ohlPos, k, d.x, y + WIRE_H, d.tz + zig(d.x), d.x, y + MESS_H - 0.22 * sagAt(d.x), d.tz); }
    let mi = 0;
    for (const x of mastXs) for (const s of [-1, 1]) {
      const y = deckY(x), zm = s * MAST_Z, tz = s * Math.abs(TRACKS[0]), cz = tz + zig(x);
      const cmz = tz - s * 0.05, cmy = MESS_H + 0.04;                              // messenger support on the cantilever
      const fD = 0.15 / (cmy - (WIRE_H - 0.02)), dz = zm + (cmz - zm) * fD;         // registration tube joint on the stay tube
      k = seg(ohlPos, k, x, y + MESS_H + 0.14, zm, x, y + MESS_H + 0.03, tz - s * 0.2);   // upper (horizontal) tube
      k = seg(ohlPos, k, x, y + WIRE_H - 0.02, zm, x, y + cmy, cmz);                      // inclined stay tube
      k = seg(ohlPos, k, x, y + MESS_H + 0.03, tz, x, y + MESS_H, tz);                    // messenger clamp
      k = seg(ohlPos, k, x, y + WIRE_H + 0.13, dz, x, y + WIRE_H + 0.13, cz + s * 0.28);  // registration tube
      k = seg(ohlPos, k, x, y + WIRE_H + 0.13, cz + s * 0.28, x, y + WIRE_H, cz);         // steady arm to the contact wire
      k = seg(ohlPos, k, x, y + MESS_H, tz, x, y + WIRE_H, cz);                            // support dropper
      k = seg(ohlPos, k, x, y + MAST_H, zm, x, y + MAST_H + 0.12, s * (MAST_Z + 0.12));    // feeder insulator bracket
      k = seg(ohlPos, k, x, y + MAST_H - 0.26, zm, x, y + MAST_H - 0.32, s * (MAST_Z + 0.25)); // protective wire bracket
      k = seg(ohlPos, k, x, y + MESS_H + 0.14, zm, x, y + WIRE_H - 0.02, zm);              // cantilever hinge post
      mtx.compose(vA.set(x, y + 0.06, zm), Q0, vS.set(1, MAST_H - 0.06, 1)); masts.setMatrixAt(mi++, mtx);
    }
    ohlGeo.attributes.position.needsUpdate = true; masts.instanceMatrix.needsUpdate = true;
  }
  function updateDeck() {
    for (let i = 0; i < NW; i++) WY[i] = w(-SIDE + i);
    decks.forEach(f => f());
    updateOHL();
  }

  /* ================= pylons, piers, foundations ================= */
  // chamfered box that tapers and leans between a bottom and a top centre; s = [size along x, size along z]
  function taper(p0, p1, s0, s1, mat) {
    const ring = s => { const hx = s[0] / 2, hz = s[1] / 2, c = Math.min(hx, hz) * 0.32;
      return [[hx, -hz + c], [hx, hz - c], [hx - c, hz], [-hx + c, hz], [-hx, hz - c], [-hx, -hz + c], [-hx + c, -hz], [hx - c, -hz]]; };
    const r0 = ring(s0), r1 = ring(s1), P = [];
    const b = i => [p0.x + r0[i % 8][0], p0.y, p0.z + r0[i % 8][1]], t = i => [p1.x + r1[i % 8][0], p1.y, p1.z + r1[i % 8][1]];
    for (let i = 0; i < 8; i++) P.push(...b(i), ...t(i + 1), ...b(i + 1), ...b(i), ...t(i), ...t(i + 1));
    for (let i = 0; i < 8; i++) P.push(p1.x, p1.y, p1.z, ...t(i + 1), ...t(i));
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.computeVertexNormals();
    const m = new THREE.Mesh(g, mat || bridgeMat); scene.add(m); return m;
  }
  const box = (x, y, z, sx, sy, sz, mat) => { const m = new THREE.Mesh(new THREE.BoxGeometry(sx, sy, sz), mat || bridgeMat); m.position.set(x, y, z); scene.add(m); return m; };
  const LEG_Z0 = 3.05, LEG_Z1 = 2.35, LEG_Y0 = 1.2;
  const legZ = y => LEG_Z0 + (LEG_Z1 - LEG_Z0) * (y - LEG_Y0) / (PYL_TOP - LEG_Y0);
  for (const px of [-PX, PX]) {
    box(px, 0.1, 0, 9.5, 2.2, 10.5);                                        // pile cap at waterline
    for (const s of [-1, 1]) {
      taper(V3(px, LEG_Y0, s * LEG_Z0), V3(px, DECK_Y - 1.7, s * legZ(DECK_Y - 1.7)), [2.6, 1.3], [2.15, 1.1], pylonMat);  // lower leg
      taper(V3(px, DECK_Y - 1.7, s * legZ(DECK_Y - 1.7)), V3(px, PYL_TOP, s * LEG_Z1), [2.0, 1.05], [1.35, 0.8], pylonMat); // upper leg
    }
    box(px, DECK_Y - GIRDER_D - 0.65, 0, 1.7, 1.3, 2 * legZ(DECK_Y - 1.7), pylonMat); // lower crossbeam carrying the girder
    box(px, DECK_Y + 10.6, 0, 1.15, 1.0, 2 * legZ(DECK_Y + 10.6), pylonMat);         // upper crossbeam
    box(px, PYL_TOP - 0.7, 0, 1.05, 1.1, 2 * legZ(PYL_TOP - 0.7), pylonMat);         // crown beam
  }
  for (const x of [-SIDE, -AUX, AUX, SIDE]) { box(x, 0.1, 0, 4.5, 2.0, 6); taper(V3(x, 1, 0), V3(x, DECK_Y - GIRDER_D, 0), [1.5, 2.2], [1.2, 2.7]); }
  for (let x = SIDE + 8; x <= 320; x += 8) for (const sx of [-x, x]) { taper(V3(sx, -0.5, 0), V3(sx, DECK_Y - GIRDER_D - 0.35, 0), [0.75, 1.5], [0.7, 2.3]); box(sx, DECK_Y - GIRDER_D - 0.2, 0, 0.9, 0.35, 2.6); }

  /* ================= stay cables: semi-fan, two vertical planes ================= */
  const NC = 14, cables = [];
  for (const px of [-PX, PX]) for (const side of [-1, 1]) for (let k = 0; k < NC; k++) for (const s of [-1, 1]) {
    const toCentre = Math.sign(-px) === side;                    // main-span side of this pylon
    const dx = px + side * (4.5 + k * (toCentre ? 3.2 : 2.65));  // 12.8 m / 10.6 m on the deck
    const ay = DECK_Y + 12.4 + k * 0.62;                         // ≈ 2.5 m apart in the pylon anchorage zone
    cables.push({ ax: px, ay, az: s * (legZ(ay) - 0.25), dx, dz: s * (HALF_W + 0.05), k, id: cables.length + 1 });
  }
  const cabPos = new Float32Array(cables.length * 6), cabCol = new Float32Array(cables.length * 6);
  const cabGeo = new THREE.BufferGeometry();
  cabGeo.setAttribute('position', new THREE.BufferAttribute(cabPos, 3)); cabGeo.setAttribute('color', new THREE.BufferAttribute(cabCol, 3));
  const cab = new THREE.LineSegments(cabGeo, new THREE.LineBasicMaterial({ vertexColors: true, transparent: true, opacity: 0.55 })); cab.frustumCulled = false; scene.add(cab);
  // solid cables for close views (instanced cylinders)
  const cylGeo = new THREE.CylinderGeometry(0.04, 0.04, 1, 6, 1, true); cylGeo.translate(0, 0.5, 0);
  const cylMat = new THREE.MeshLambertMaterial({ color: 0xffffff, emissive: 0x2a2a2a });
  const cyl = new THREE.InstancedMesh(cylGeo, cylMat, cables.length); cyl.frustumCulled = false; scene.add(cyl);
  const AMBER = new THREE.Color(0x7dc49a), NIGHTC = new THREE.Color(0xd6ebff), baseC = new THREE.Color(); // site accent (green) marks cables carrying more load
  function updateCables() {
    baseC.copy(S.bridge).multiplyScalar(1.2).lerp(NIGHTC, S.night * 0.85);
    cables.forEach((c, i) => {
      const yd = deckY(c.dx) - 0.15, o = i * 6;
      cabPos[o] = c.ax; cabPos[o + 1] = c.ay; cabPos[o + 2] = c.az; cabPos[o + 3] = c.dx; cabPos[o + 4] = yd; cabPos[o + 5] = c.dz;
      const u = Math.min(1, Math.max(0, -wAt(c.dx) / 1.1));
      tmp.copy(baseC).lerp(AMBER, u * 0.85);
      cabCol[o] = cabCol[o + 3] = tmp.r; cabCol[o + 1] = cabCol[o + 4] = tmp.g; cabCol[o + 2] = cabCol[o + 5] = tmp.b;
      vA.set(c.dx, yd, c.dz); vB.set(c.ax, c.ay, c.az); vD.subVectors(vB, vA); const len = vD.length();
      qt.setFromUnitVectors(UP, vD.normalize()); vS.set(1, len, 1); mtx.compose(vA, qt, vS); cyl.setMatrixAt(i, mtx); cyl.setColorAt(i, tmp);
    });
    cabGeo.attributes.position.needsUpdate = true; cabGeo.attributes.color.needsUpdate = true;
    cyl.instanceMatrix.needsUpdate = true; if (cyl.instanceColor) cyl.instanceColor.needsUpdate = true;
  }

  /* ================= lamps ================= */
  const lampsX = []; for (let x = -316; x <= 316; x += 8) lampsX.push(x);
  const lampPos = new Float32Array(lampsX.length * 2 * 3);
  const lampGeo = new THREE.BufferGeometry(); lampGeo.setAttribute('position', new THREE.BufferAttribute(lampPos, 3));
  const lampMat = new THREE.PointsMaterial({ map: GLOW, color: 0xffc98a, size: 6, sizeAttenuation: false, transparent: true, opacity: 0, blending: THREE.AdditiveBlending, depthWrite: false });
  const lamps = new THREE.Points(lampGeo, lampMat); lamps.frustumCulled = false; scene.add(lamps);
  const topLampGeo = new THREE.BufferGeometry(); const tl = [];
  for (const px of [-PX, PX]) for (const s of [-1, 1]) tl.push(px, PYL_TOP + 0.3, s * LEG_Z1);
  topLampGeo.setAttribute('position', new THREE.Float32BufferAttribute(tl, 3));
  const topLampMat = new THREE.PointsMaterial({ map: GLOW, color: 0xff5a4a, size: 9, sizeAttenuation: false, transparent: true, opacity: 0, blending: THREE.AdditiveBlending, depthWrite: false });
  scene.add(new THREE.Points(topLampGeo, topLampMat));
  function updateLamps(time) {
    lampsX.forEach((x, i) => { const y = deckY(x) + 0.55; lampPos.set([x, y, -HALF_W + 0.03, x, y, HALF_W - 0.03], i * 6); });
    lampGeo.attributes.position.needsUpdate = true;
    const glow = Math.min(1, S.night * 1.1 + Math.max(0, 0.25 - S.elev) * 1.2);
    lampMat.opacity = glow; lampMat.size = 4 + glow * 4;
    topLampMat.opacity = glow * (Math.sin(time * 3) > 0 ? 1 : 0.25);
  }

  /* ================= sensors and data stream ================= */
  const sensors = []; for (let x = -SIDE + 10; x <= SIDE - 10; x += 10) for (const z of [-HALF_W - 0.1, HALF_W + 0.1]) sensors.push([x, z]);
  const senPos = new Float32Array(sensors.length * 3);
  const senGeo = new THREE.BufferGeometry(); senGeo.setAttribute('position', new THREE.BufferAttribute(senPos, 3));
  const sen = new THREE.Points(senGeo, new THREE.PointsMaterial({ map: GLOW, color: 0x8fdcff, size: 7, sizeAttenuation: false, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false })); sen.frustumCulled = false; scene.add(sen);
  const SENS = new THREE.Color(0x8fdcff);
  const NP = 60, parts = Array.from({ length: NP }, () => ({ s: (Math.random() * sensors.length) | 0, a: Math.random(), v: 0.22 + Math.random() * 0.3, dx: (Math.random() - 0.5) * 5 }));
  const parPos = new Float32Array(NP * 3), parCol = new Float32Array(NP * 3);
  const parGeo = new THREE.BufferGeometry(); parGeo.setAttribute('position', new THREE.BufferAttribute(parPos, 3)); parGeo.setAttribute('color', new THREE.BufferAttribute(parCol, 3));
  const par = new THREE.Points(parGeo, new THREE.PointsMaterial({ map: GLOW, size: 5, sizeAttenuation: false, vertexColors: true, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false }));
  par.frustumCulled = false; scene.add(par);
  function updateSensors(dt) {
    sensors.forEach(([x, z], i) => { senPos[i * 3] = x; senPos[i * 3 + 1] = deckY(x) - 0.25; senPos[i * 3 + 2] = z; });
    senGeo.attributes.position.needsUpdate = true;
    parts.forEach((p, i) => {
      p.a += dt * p.v; if (p.a >= 1) { p.a = 0; p.s = (Math.random() * sensors.length) | 0; p.dx = (Math.random() - 0.5) * 5; }
      const [x, z] = sensors[p.s], e = p.a;
      parPos[i * 3] = x + p.dx * e; parPos[i * 3 + 1] = deckY(x) + 0.2 + e * 12; parPos[i * 3 + 2] = z * (1 + e * 0.6);
      const f = Math.pow(1 - e, 1.6) * 0.6; parCol[i * 3] = SENS.r * f; parCol[i * 3 + 1] = SENS.g * f; parCol[i * 3 + 2] = SENS.b * f;
    });
    parGeo.attributes.position.needsUpdate = true; parGeo.attributes.color.needsUpdate = true;
  }

  /* ================= high-speed train (8-car EMU) ================= */
  // car body cross-section in metres (right half, from the bottom centre to the roof centre), 3.4 m wide, 3.5 m tall
  const M = 0.25, H0 = 3.5, W0 = 1.70, BODY_B = 0.075;   // body bottom 0.3 m above rail
  const ROOF_Y = BODY_B + H0 * M, WIRE_REL = WIRE_H - RAIL_TOP;
  const NPR = 26;
  const PROF_R = new THREE.SplineCurve([[0, 0], [1.28, 0], [1.52, 0.07], [1.64, 0.3], [1.69, 0.75], [1.7, 1.3], [1.68, 1.95], [1.62, 2.45], [1.5, 2.88], [1.3, 3.18], [1.0, 3.38], [0.55, 3.48], [0, 3.5]]
    .map(p => new THREE.Vector2(p[0], p[1]))).getSpacedPoints(NPR);
  const LOOP = [], LOOPV = [];
  PROF_R.forEach((p, j) => { LOOP.push([p.x, p.y]); LOOPV.push(0.5 * j / NPR); });
  for (let j = NPR - 1; j >= 0; j--) { LOOP.push([-PROF_R[j].x, PROF_R[j].y]); LOOPV.push(1 - 0.5 * j / NPR); }
  const vOfY = y => { if (y <= PROF_R[0].y) return 0; for (let j = 1; j <= NPR; j++) if (PROF_R[j].y >= y) { const a = PROF_R[j - 1], b = PROF_R[j]; return 0.5 * (j - 1 + (y - a.y) / Math.max(1e-6, b.y - a.y)) / NPR; } return 0.5; };
  // sweep the section along x; station(k) gives { x, u, map(zp, yp) -> [z, y] in metres }
  function loft(nSt, station) {
    const n = LOOP.length, pos = [], uv = [], idx = [];
    for (let k = 0; k < nSt; k++) { const s = station(k); LOOP.forEach(([zp, yp], j) => { const [z, y] = s.map(zp, yp); pos.push(s.x, y * M, z * M); uv.push(s.u, LOOPV[j]); }); }
    for (let k = 0; k < nSt - 1; k++) for (let j = 0; j < n - 1; j++) { const a = k * n + j, b = a + 1, c = a + n, d = c + 1; idx.push(a, c, b, b, c, d); }
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); g.setIndex(idx);
    g.computeVertexNormals(); return g;
  }
  const bodyGeo = L => loft(2, k => ({ x: (k - 0.5) * L, u: k, map: (z, y) => [z, y] }));
  // streamlined nose, 12 m: the roof drops and the plan narrows to a low, flattened tip
  const YC = 0.9;
  const noseTop = t => YC + (H0 - YC) * Math.pow(Math.max(0, 1 - Math.pow(t, 1.9)), 0.62);
  const noseBot = t => YC * Math.pow(t, 3.2);
  const noseW = t => Math.pow(Math.max(0, 1 - Math.pow(t, 2.4)), 0.48);
  const noseMap = t => (zp, yp) => [zp * noseW(t), noseBot(t) + yp / H0 * (noseTop(t) - noseBot(t))];
  const NT = 44;
  const noseGeo = loft(NT + 1, k => { const t = 1 - Math.pow(1 - k / NT, 1.35); return { x: t * NOSE_L, u: t, map: noseMap(t) }; });

  // liveries painted on canvases; u runs along the car, v around the section (right side 0–0.5, left side 0.5–1)
  const ANISO = renderer.capabilities.getMaxAnisotropy();
  const canvasTex = c => { const t = new THREE.CanvasTexture(c); t.anisotropy = ANISO; return t; };
  const sides = fn => { fn(v => v); fn(v => 1 - v); };
  function rr(ctx, x, y, w, h, r) { r = Math.max(0, Math.min(r, w / 2, h / 2)); ctx.beginPath(); ctx.moveTo(x + r, y); ctx.arcTo(x + w, y, x + w, y + h, r); ctx.arcTo(x + w, y + h, x, y + h, r); ctx.arcTo(x, y + h, x, y, r); ctx.arcTo(x, y, x + w, y, r); ctx.closePath(); ctx.fill(); }
  function paint(build) {
    const c = document.createElement('canvas'), e = document.createElement('canvas'); c.width = e.width = 1024; c.height = e.height = 512;
    const g = c.getContext('2d'), ge = e.getContext('2d'); ge.fillStyle = '#000'; ge.fillRect(0, 0, 1024, 512);
    g.fillStyle = '#eef1f4'; g.fillRect(0, 0, 1024, 512);
    build(g, ge, v => (1 - v) * 512);
    return { map: canvasTex(c), emissiveMap: canvasTex(e) };
  }
  const BLUE = '#1d5db5', GLASS = '#121820', SKIRT = '#7d848b', ROOF = '#d3d8dd';
  function bodyLivery(Lm, endCar) {
    return paint((g, ge, Y) => {
      const X = m => m / Lm * 1024;
      const rect = (ctx, col, x0, x1, y0, y1, r) => sides(f => { const a = Y(f(vOfY(y0))), b = Y(f(vOfY(y1))); ctx.fillStyle = col; rr(ctx, X(x0), Math.min(a, b), X(x1) - X(x0), Math.abs(a - b), r || 0); });
      rect(g, ROOF, -1, Lm + 1, 3.0, 9);
      rect(g, SKIRT, -1, Lm + 1, -1, 0.42);
      rect(g, BLUE, -1, Lm + 1, 0.9, 1.08); rect(g, BLUE, -1, Lm + 1, 1.15, 1.2);
      const doors = endCar ? [[1.3, 2.3], [Lm - 1.5, Lm - 0.8]] : [[1.3, 2.3], [Lm - 2.3, Lm - 1.3]];
      for (const [d0, d1] of doors) { rect(g, '#9aa2aa', d0 - 0.04, d1 + 0.04, 0.44, 2.5, 4); rect(g, '#e4e8ec', d0, d1, 0.48, 2.46, 4); rect(g, GLASS, d0 + 0.2, d1 - 0.2, 1.6, 2.15, 4); }
      const w0 = 3.4, w1 = Lm - (endCar ? 2.1 : 3.4), pitch = 1.42, n = Math.floor((w1 - w0) / pitch), off = w0 + (w1 - w0 - n * pitch) / 2;
      for (let i = 0; i < n; i++) { const x = off + i * pitch + 0.14; rect(g, GLASS, x, x + 1.14, 1.5, 2.22, 6); rect(ge, '#fff', x, x + 1.14, 1.5, 2.22, 6); }
    });
  }
  function noseLivery() {
    return paint((g, ge, Y) => {
      const X = u => u * 1024;
      const poly = (ctx, col, pts) => sides(f => { ctx.fillStyle = col; ctx.beginPath(); pts.forEach(([u, y], i) => { const px = X(u), py = Y(f(vOfY(y))); i ? ctx.lineTo(px, py) : ctx.moveTo(px, py); }); ctx.closePath(); ctx.fill(); });
      poly(g, ROOF, [[0, 3.0], [0.3, 3.2], [0.3, 9], [0, 9]]);
      poly(g, SKIRT, [[0, -1], [1.01, -1], [1.01, 0.42], [0, 0.42]]);
      poly(g, BLUE, [[0, 0.9], [0.3, 0.92], [0.46, 1.15], [0.6, 1.75], [0.68, 2.05], [0.63, 2.1], [0.5, 1.6], [0.36, 1.14], [0, 1.08]]); // stripe sweeps up past the windscreen
      poly(g, BLUE, [[0, 1.15], [0.3, 1.16], [0.3, 1.2], [0, 1.2]]);
      // one-piece windscreen wrapping over the top of the nose
      const half = 0.5 - vOfY(2.2), u0 = 0.2, u1 = 0.56;
      const shape = (k, col) => { g.fillStyle = col; g.beginPath();
        for (let i = 0; i <= 24; i++) { const u = u0 + (u1 - u0) * i / 24, hw = half * k * Math.pow(Math.sin(Math.PI * i / 24), 0.45); i ? g.lineTo(X(u), Y(0.5 + hw)) : g.moveTo(X(u), Y(0.5 + hw)); }
        for (let i = 24; i >= 0; i--) { const u = u0 + (u1 - u0) * i / 24, hw = half * k * Math.pow(Math.sin(Math.PI * i / 24), 0.45); g.lineTo(X(u), Y(0.5 - hw)); }
        g.closePath(); g.fill(); };
      shape(1.08, '#5a636c'); shape(1, GLASS);
      const lamp = [[0.79, 1.12], [0.89, 1.22], [0.89, 1.5], [0.79, 1.42]];
      poly(g, '#5a636c', [[0.78, 1.08], [0.9, 1.18], [0.9, 1.55], [0.78, 1.46]]); poly(g, '#f6f2e6', lamp); poly(ge, '#fff', lamp);
    });
  }
  const bodyMat = (L, end) => new THREE.MeshPhongMaterial({ ...bodyLivery(L * 4, end), emissive: 0x000000, shininess: 55, specular: 0x2e2e2e });
  const midMat = bodyMat(CAR_LEN[1], false), endMat = bodyMat(CAR_LEN[0], true);
  const noseTex = noseLivery();
  const headNoseMat = new THREE.MeshPhongMaterial({ ...noseTex, emissive: 0xfff4dc, shininess: 70, specular: 0x3a3a3a });
  const tailNoseMat = new THREE.MeshPhongMaterial({ ...noseTex, emissive: 0xff2a1a, shininess: 70, specular: 0x3a3a3a });
  const capMat = new THREE.MeshLambertMaterial({ color: 0xdfe3e7, side: THREE.DoubleSide });
  const darkMat = new THREE.MeshLambertMaterial({ color: 0x2b3036 });
  const panMat = new THREE.MeshLambertMaterial({ color: 0x4a5058 });
  const roofMat = new THREE.MeshLambertMaterial({ color: 0xaeb4ba });
  const insMat = new THREE.MeshLambertMaterial({ color: 0xb08a5a });
  const secShape = k => new THREE.Shape(LOOP.map(([z, y]) => new THREE.Vector2(z * M * k, y * M * k + (1 - k) * H0 * M / 2)));
  const capGeo = new THREE.ShapeGeometry(secShape(1)); capGeo.rotateY(Math.PI / 2);
  const gangGeo = new THREE.ExtrudeGeometry(secShape(0.93), { depth: GAP + 0.06, bevelEnabled: false }); gangGeo.rotateY(Math.PI / 2);
  const rodGeo = new THREE.BoxGeometry(1, 1, 1);
  function rod(parent, a, b, th, mat) { const d = V3().subVectors(b, a), m = new THREE.Mesh(rodGeo, mat); m.position.copy(a).addScaledVector(d, 0.5); m.quaternion.setFromUnitVectors(UP, d.clone().normalize()); m.scale.set(th, d.length(), th); parent.add(m); return m; }
  function part(parent, geo, mat, x, y, z, sx, sy, sz) { const m = new THREE.Mesh(geo, mat); m.position.set(x, y, z); if (sx) m.scale.set(sx, sy, sz); parent.add(m); return m; }
  // single-arm pantograph raised to the contact wire
  function pantograph(g, px) {
    const y0 = ROOF_Y + 0.055, yh = WIRE_REL - 0.006;
    part(g, rodGeo, roofMat, px, ROOF_Y + 0.006, 0, 0.62, 0.014, 0.34);                // roof mounting plate
    for (const ix of [-0.17, 0.17]) for (const iz of [-0.1, 0.1]) part(g, rodGeo, insMat, px + ix, ROOF_Y + 0.035, iz, 0.03, 0.045, 0.03);
    part(g, rodGeo, panMat, px, y0, 0, 0.42, 0.016, 0.2);                                // base frame
    const hinge = V3(px - 0.17, y0 + 0.02, 0), knee = V3(px + 0.26, y0 + 0.2, 0), head = V3(px - 0.12, yh - 0.035, 0);
    rod(g, hinge, knee, 0.03, panMat); rod(g, V3(px - 0.1, y0 + 0.01, 0.05), V3(px + 0.24, y0 + 0.17, 0.05), 0.012, panMat);
    rod(g, knee, head, 0.02, panMat); rod(g, V3(px + 0.24, y0 + 0.19, -0.04), V3(px - 0.12, yh - 0.04, -0.04), 0.01, panMat);
    part(g, rodGeo, panMat, head.x, yh - 0.03, 0, 0.05, 0.02, 0.32);
    for (const sx of [-0.045, 0.045]) {
      part(g, rodGeo, darkMat, head.x + sx, yh, 0, 0.025, 0.014, 0.4);                 // carbon collector strips
      for (const s of [-1, 1]) rod(g, V3(head.x + sx, yh, s * 0.2), V3(head.x + sx, yh - 0.06, s * 0.26), 0.012, darkMat); // horns
    }
  }
  const bogieFrame = new THREE.BoxGeometry(0.78, 0.09, 0.5);
  const wheelGeo = new THREE.CylinderGeometry(0.115, 0.115, 0.035, 14); wheelGeo.rotateX(Math.PI / 2);
  function bogie(g, bx) {
    part(g, bogieFrame, darkMat, bx, 0.14, 0);
    for (const ax of [-0.3125, 0.3125]) for (const z of [-GAUGE, GAUGE]) part(g, wheelGeo, darkMat, bx + ax, 0.115, z);
  }
  const cars = [];
  for (let i = 0; i < NCAR; i++) {
    const g = new THREE.Group(), L = CAR_LEN[i], end = i === 0 || i === NCAR - 1;
    const body = new THREE.Mesh(bodyGeo(L), end ? endMat : midMat); body.position.y = BODY_B; g.add(body);
    if (!end) { const c = new THREE.Mesh(capGeo, capMat); c.position.set(L / 2, BODY_B, 0); g.add(c); }
    const c2 = new THREE.Mesh(capGeo, capMat); c2.position.set(-L / 2, BODY_B, 0); g.add(c2);
    bogie(g, -L / 2 + 0.8); bogie(g, end ? L / 2 + 0.55 : L / 2 - 0.8);
    if (end) {
      const n = new THREE.Mesh(noseGeo, i === 0 ? headNoseMat : tailNoseMat); n.position.set(L / 2, BODY_B, 0); g.add(n);
      const lp = []; for (const s of [-1, 1]) { const t = 0.84, [z, y] = noseMap(t)(s * 1.45, 1.3); lp.push(L / 2 + t * NOSE_L + 0.04, BODY_B + y * M, z * M); }
      const lg = new THREE.BufferGeometry(); lg.setAttribute('position', new THREE.Float32BufferAttribute(lp, 3));
      g.add(new THREE.Points(lg, new THREE.PointsMaterial({ map: GLOW, color: i === 0 ? 0xfff1cf : 0xff3b2a, size: i === 0 ? 11 : 7, sizeAttenuation: false, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false })));
    }
    if (i < NCAR - 1) { const gw = new THREE.Mesh(gangGeo, darkMat); gw.position.set(-L / 2 - GAP - 0.03, BODY_B, 0); g.add(gw); }
    if (i === 2 || i === 5) pantograph(g, 0.6);
    if (i === NCAR - 1) g.scale.x = -1;      // tail car: same car turned around
    scene.add(g); cars.push(g);
  }
  let noseTip = -999;
  function placeTrain(tc) {
    noseTip = -TRACK_HALF + SPEED * tc;
    let front = noseTip - NOSE_L;
    for (let i = 0; i < NCAR; i++) { carX[i] = front - CAR_LEN[i] / 2; front -= CAR_LEN[i] + GAP; }
    cars.forEach((g, i) => {
      const x = carX[i];
      g.position.set(x, deckY(x) + RAIL_TOP, TRAIN_Z);
      g.rotation.z = Math.atan((wAt(x + 2) - wAt(x - 2)) / 4);
      g.visible = Math.abs(x) < TRACK_HALF + 40;
    });
  }

  /* ================= camera ================= */
  const TARGET = V3(0, DECK_Y + 8, 0);
  let R = 300, mx = 0, my = 0, cmx = 0, cmy = 0;
  hero.addEventListener('pointermove', e => { const r = hero.getBoundingClientRect(); mx = (e.clientX - r.left) / r.width * 2 - 1; my = (e.clientY - r.top) / r.height * 2 - 1; });
  hero.addEventListener('pointerleave', () => { mx = 0; my = 0; });
  const orbitPos = (th, ph, r) => V3(TARGET.x + r * Math.sin(th) * Math.cos(ph), TARGET.y + r * Math.sin(ph), TARGET.z + r * Math.cos(th) * Math.cos(ph));
  function placeCamera(time) {
    cmx += (mx - cmx) * 0.035; cmy += (my - cmy) * 0.035;
    camera.position.copy(orbitPos(TH0 + Math.sin(time * 0.035) * 0.09 + cmx * 0.08, 0.09 - cmy * 0.025, R));
    camera.lookAt(TARGET);
  }

  function updateCamera(time) { placeCamera(time); camera.updateMatrixWorld(); }

  /* ================= reflection pass ================= */
  const mirror = new THREE.PerspectiveCamera();
  const clipAbove = [new THREE.Plane(V3(0, 1, 0), 0.05)];
  const dir = V3(), up = V3(), look = V3();
  function renderReflection() {
    mirror.position.set(camera.position.x, -camera.position.y, camera.position.z);
    dir.set(0, 0, -1).applyQuaternion(camera.quaternion);
    look.copy(camera.position).add(dir); look.y = -look.y;
    up.set(0, 1, 0).applyQuaternion(camera.quaternion); up.y = -up.y;
    mirror.up.copy(up); mirror.lookAt(look);
    mirror.updateMatrixWorld();
    mirror.projectionMatrix.copy(camera.projectionMatrix);
    mirror.matrixWorldInverse.copy(mirror.matrixWorld).invert();
    texMat.set(0.5, 0, 0, 0.5, 0, 0.5, 0, 0.5, 0, 0, 0.5, 0.5, 0, 0, 0, 1);
    texMat.multiply(mirror.projectionMatrix).multiply(mirror.matrixWorldInverse).multiply(water.matrixWorld);
    water.visible = false; sky.position.copy(mirror.position);
    renderer.setRenderTarget(rt); renderer.clippingPlanes = clipAbove; renderer.clear(); renderer.render(scene, mirror);
    renderer.setRenderTarget(null); renderer.clippingPlanes = [];
    water.visible = true; sky.position.copy(camera.position);
  }

  /* ================= apply mood ================= */
  const WARM = new THREE.Color(0xffd9a0), NEUTRAL = new THREE.Color(0xffffff), GREY = new THREE.Color(0x5c636b);
  function applyMood(time) {
    const az = TH0 + Math.PI + S.az, el = S.elev;
    const sd = V3(Math.sin(az) * Math.cos(el), Math.sin(el), Math.cos(az) * Math.cos(el)).normalize();
    skyU.sunDir.value.copy(sd); waterU.sunDir.value.copy(sd);
    skyU.cloud.value = S.cloud; skyU.night.value = S.night; skyU.time.value = time; waterU.time.value = time; waterU.night.value = S.night;
    sunL.position.copy(sd).multiplyScalar(500); sunL.color.copy(S.sun); sunL.intensity = S.light;
    hemi.color.copy(S.top).lerp(S.hor, 0.5).lerp(NEUTRAL, 0.3 * (1 - S.night)); hemi.groundColor.copy(S.water).lerp(GREY, 0.4); hemi.intensity = S.amb;
    scene.fog.color.copy(S.hor);
    hillMat.color.copy(S.hor).lerp(S.top, 0.45).multiplyScalar(0.62);
    bridgeMat.color.copy(S.bridge); pylonMat.color.copy(S.bridge).multiplyScalar(1.04); deckTopMat.color.copy(S.bridge).multiplyScalar(0.72);
    const em = 0.12 * S.night; bridgeMat.emissive.setRGB(em, em * 0.95, em * 0.85); pylonMat.emissive.setRGB(em * 1.6, em * 1.5, em * 1.3);
    for (const m of [midMat, endMat]) m.emissive.copy(WARM).multiplyScalar(S.night * 0.95);
    headNoseMat.emissive.setRGB(1, 0.96, 0.86).multiplyScalar(0.35 + 0.65 * S.night);
    hero.style.setProperty('--veil-a', (0.82 - 0.22 * S.night).toFixed(2));   // bright day sky needs a darker veil behind the text
  }

  /* ================= sizing ================= */
  function resize() {
    const w = canvas.clientWidth, h = canvas.clientHeight; if (!w || !h) return;
    const dpr = Math.min(window.devicePixelRatio || 1, 1.75);
    renderer.setPixelRatio(dpr); renderer.setSize(w, h, false);
    rt.setSize(Math.round(w * dpr * 0.5), Math.round(h * dpr * 0.5));
    camera.aspect = w / h;
    const k = 2 * Math.tan(THREE.MathUtils.degToRad(camera.fov / 2));
    const hr = canvas.getBoundingClientRect(), ar = anchor.getBoundingClientRect();
    const aw = Math.max(240, ar.width), ah = Math.max(220, ar.height);
    const cx = ar.left - hr.left + ar.width / 2, cy = ar.top - hr.top + ar.height / 2;
    R = Math.max(140 * h / (k * aw), 40 * h / (k * ah));
    camera.setViewOffset(w, h, w / 2 - cx, h / 2 - cy, w, h);
    camera.updateProjectionMatrix();
    scene.fog.near = R * 0.9; scene.fog.far = R * 5.5;
    waterU.fogNear.value = R * 1.4; waterU.fogFar.value = R * 9;
    if (reduce || !running) renderStill();
  }

  /* ================= follow the site theme ================= */
  function syncTheme() {
    const name = themeMood(); if (name === moodName) return;
    moodName = name; T = toState(MOODS[name]);
    if (reduce || !running) { easeState(1); renderStill(); }
  }
  new MutationObserver(syncTheme).observe(document.documentElement, { attributes: true, attributeFilter: ['data-theme'] });
  matchMedia('(prefers-color-scheme: light)').addEventListener('change', syncTheme);

  /* ================= frame ================= */
  function step(time, dt) {
    const tc = time % PERIOD;
    placeTrain(tc);
    const sub = 4, h = dt / sub;
    for (let s = 0; s < sub; s++) { const F = modalForce(); const qdd = OM * OM * (F - q) - 2 * ZETA * OM * qd; qd += qdd * h; q += qd * h; }
    updateDeck(); placeTrain(tc); updateCables(); updateLamps(time); updateSensors(dt);
  }
  function draw(time, dt) {
    applyMood(time); updateCamera(time);
    sky.position.copy(camera.position);
    renderReflection();
    renderer.render(scene, camera);
  }
  const T_START = (TRACK_HALF - 25) / SPEED;   // first frame: train already on the main span
  function renderStill() {
    placeTrain(T_START); q = modalForce(); qd = 0;
    updateDeck(); placeTrain(T_START); updateCables(); updateLamps(0); updateSensors(0);
    draw(2, 0);
  }

  let visible = true, last = 0, running = false, simT = 0;
  function loop(now) {
    requestAnimationFrame(loop);
    const dt = Math.min(0.05, last ? (now - last) / 1000 : 0.016); last = now;
    if (!visible || document.hidden || reduce) { last = 0; return; }
    const simDt = reduce ? 0 : dt;
    simT += simDt;
    easeState(reduce ? 1 : 1 - Math.exp(-dt * 1.8));
    step(simT + T_START, simDt); draw(simT + T_START, dt);
  }
  function startLoop() { if (running) return; running = true; requestAnimationFrame(loop); }
  new ResizeObserver(resize).observe(canvas);
  new IntersectionObserver(es => { visible = es[0].isIntersecting; }).observe(hero);
  resize();
  if (reduce) renderStill();
  else { step(T_START, 0.016); draw(T_START, 0.016); startLoop(); }
  hero.classList.add('ready');   // first frame is drawn: the page fades the canvas in and drops the loading bar
})();
