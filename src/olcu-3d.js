/* Ölçüye göre değişen 3D önizleme.
   Telefonu yormamak için: hareket yokken hiç çizmez, gölgeyi yalnızca ölçü değişince yeniler,
   kare hızı düşerse çözünürlüğü kendiliğinden azaltır. Ölçüler cm, sahne metre. */
import {
  WebGLRenderer, Scene, PerspectiveCamera, HemisphereLight, DirectionalLight, Group, Mesh, BoxGeometry,
  MeshStandardMaterial, MeshBasicMaterial, ShadowMaterial, PlaneGeometry, CanvasTexture, RepeatWrapping,
  SRGBColorSpace, Vector3
} from 'three';

/* Köşe yuvarlaklığı ölçüyle esnemeyen kutu: noktalar her seferinde yerine yeniden konur */
class Box extends Mesh {
  constructor(mat, r, n = 5) {
    super(new BoxGeometry(2, 2, 2, n, n, n), mat);
    this.castShadow = this.receiveShadow = true;
    this.r = r;
    const p = this.geometry.attributes.position, nor = this.geometry.attributes.normal, v = new Vector3();
    this.sign = new Float32Array(p.count * 3);
    this.dir = new Float32Array(p.count * 3);
    const inner = 1 / n, map = c => Math.sign(c) * Math.max(0, (Math.abs(c) - inner) / (1 - inner));
    for (let i = 0; i < p.count; i++) {
      v.fromBufferAttribute(p, i);
      this.sign.set([Math.sign(v.x), Math.sign(v.y), Math.sign(v.z)], i * 3);
      v.set(map(v.x), map(v.y), map(v.z)).normalize();
      this.dir.set([v.x, v.y, v.z], i * 3);
      nor.setXYZ(i, v.x, v.y, v.z);
    }
    this.face = Array.from({length: p.count}, (_, i) => Math.floor(i / ((n + 1) * (n + 1)) / 2)); // 0:x 1:y 2:z
    this.frustumCulled = false;
  }
  /* boyut ve merkez, cm */
  put(w, h, d, x, y, z, turn = false) {
    const half = [w / 200, h / 200, d / 200], r = Math.min(this.r / 100, ...half);
    const p = this.geometry.attributes.position, uv = this.geometry.attributes.uv, a = p.array;
    for (let i = 0; i < p.count; i++) {
      for (let k = 0; k < 3; k++) a[i * 3 + k] = this.sign[i * 3 + k] * (half[k] - r) + this.dir[i * 3 + k] * r;
      const X = a[i * 3], Y = a[i * 3 + 1], Z = a[i * 3 + 2], f = this.face[i];
      const s = f === 0 ? Z : X, t = f === 1 ? Z : Y;
      turn ? uv.setXY(i, t + y / 100, s + x / 100) : uv.setXY(i, s + x / 100, t + z / 100);
    }
    p.needsUpdate = uv.needsUpdate = true;
    this.position.set(x / 100, y / 100, z / 100);
    this.visible = true;
  }
}

function texture(draw, size, repeat) {
  const c = document.createElement('canvas');
  c.width = c.height = size;
  draw(c.getContext('2d'), size);
  const t = new CanvasTexture(c);
  t.wrapS = t.wrapT = RepeatWrapping;
  t.repeat.set(repeat, repeat);
  t.colorSpace = SRGBColorSpace;
  t.anisotropy = 4;
  return t;
}
const wood = () => texture((g, s) => {
  g.fillStyle = '#C39667'; g.fillRect(0, 0, s, s);
  let seed = 7; const rnd = () => (seed = seed * 16807 % 2147483647) / 2147483647;
  for (let i = 0; i < 190; i++) {
    const y = rnd() * s, k = 1 + Math.floor(rnd() * 2), a = 2 + rnd() * 5, f = rnd() * 6;
    g.strokeStyle = rnd() > .45 ? `rgba(104,66,34,${.05 + rnd() * .15})` : `rgba(236,203,160,${.06 + rnd() * .14})`;
    g.lineWidth = .6 + rnd() * 2.6;
    for (const o of [-s, 0, s]) { // dikişsiz tekrar
      g.beginPath();
      for (let x = 0; x <= s; x += 16) g.lineTo(x, y + o + Math.sin(x / s * Math.PI * 2 * k + f) * a);
      g.stroke();
    }
  }
}, 512, 1);
const cloth = () => texture((g, s) => {
  g.fillStyle = '#5E7478'; g.fillRect(0, 0, s, s);
  let seed = 11; const rnd = () => (seed = seed * 16807 % 2147483647) / 2147483647;
  for (let i = 0; i < 5200; i++) {
    g.fillStyle = rnd() > .5 ? 'rgba(255,255,255,.07)' : 'rgba(10,25,30,.09)';
    const w = 1 + rnd() * 4; rnd() > .5 ? g.fillRect(rnd() * s, rnd() * s, w, 1) : g.fillRect(rnd() * s, rnd() * s, 1, w);
  }
}, 256, 3);

/* ---------- Mobilyalar ---------- */
function table() {
  const g = new Group(), mat = new MeshStandardMaterial({map: wood(), roughness: .62});
  const top = new Box(mat, .7), legs = [0, 1, 2, 3].map(() => new Box(mat, .5, 3)), rails = [0, 1, 2, 3].map(() => new Box(mat, .3, 3));
  g.add(top, ...legs, ...rails);
  return {
    group: g,
    size: v => [v.en, v.yukseklik, v.derinlik],
    build(v) {
      const {en: W, derinlik: D, yukseklik: H, kalinlik: T, ayak: L} = v, h = H - T, x = W / 2 - L / 2 - 2, z = D / 2 - L / 2 - 2;
      top.put(W, T, D, 0, H - T / 2, 0);
      legs.forEach((l, i) => l.put(L, h, L, i % 2 ? x : -x, h / 2, i < 2 ? z : -z, true));
      const rh = Math.min(8, h * .2), t = Math.min(2.4, L * .6);
      rails[0].put(2 * x - L, rh, t, 0, h - rh / 2, z); rails[1].put(2 * x - L, rh, t, 0, h - rh / 2, -z);
      rails[2].put(t, rh, 2 * z - L, x, h - rh / 2, 0); rails[3].put(t, rh, 2 * z - L, -x, h - rh / 2, 0);
    },
    lines(v, sx, sz) {
      const {en: W, derinlik: D, yukseklik: H, kalinlik: T, ayak: L} = v, X = W / 2, Z = D / 2;
      return {
        en: [[-X, 0, sz * (Z + 16)], [X, 0, sz * (Z + 16)]],
        derinlik: [[sx * (X + 16), 0, -Z], [sx * (X + 16), 0, Z]],
        yukseklik: [[-sx * (X + 13), 0, sz * Z], [-sx * (X + 13), H, sz * Z]],
        kalinlik: [[sx * (X + 5), H - T, sz * Z], [sx * (X + 5), H, sz * Z]],
        ayak: [[sx * (X - 2 - L), 5, sz * (Z + 3)], [sx * (X - 2), 5, sz * (Z + 3)]]
      };
    }
  };
}

function sofa() {
  const g = new Group(), mat = new MeshStandardMaterial({map: cloth(), roughness: .95}), foot = new MeshStandardMaterial({color: 0x2a2320, roughness: .6});
  const mk = (n, r, seg = 5) => Array.from({length: n}, () => { const b = new Box(mat, r, seg); g.add(b); return b; });
  const base = mk(2, 2, 3), backs = mk(2, 4), arms = mk(2, 5), seats = mk(9, 4.5), pads = mk(10, 6);
  const feet = Array.from({length: 5}, () => { const b = new Box(foot, .6, 3); g.add(b); return b; });
  const A = 17, B = 17, F = 8;
  return {
    group: g,
    size: v => [v.uzun, v.sirt, v.kisa],
    build(v) {
      const {uzun: W, kisa: S, derinlik: D, oturma: O, sirt: H} = v, m = v.yon === 'sol' ? -1 : 1;
      const zb = -S / 2, C = 15, bh = O - C - F, y = F + bh / 2;
      base[0].put(W, bh, D, 0, y, zb + D / 2);
      base[1].put(D, bh, S - D, m * (W / 2 - D / 2), y, zb + D + (S - D) / 2);
      backs[0].put(W, H - F, B, 0, F + (H - F) / 2, zb + B / 2);
      backs[1].put(B, H - F, S, m * (W / 2 - B / 2), F + (H - F) / 2, 0);
      const ah = Math.min(H - 6, O + 17) - F;
      arms[0].put(A, ah, D - 1, -m * (W / 2 - A / 2), F + ah / 2, zb + D / 2 + .5);
      arms[1].put(D - 1, ah, A, m * (W / 2 - D / 2 + .5), F + ah / 2, S / 2 - A / 2);
      seats.forEach(s => s.visible = false); pads.forEach(s => s.visible = false);
      let si = 0, pi = 0;
      const seat = (w, d, x, z) => seats[si++].put(w - .6, C, d, x, O - C / 2, z);
      const ph = H - O + 3, pt = 15, py = O + ph / 2 - 1;
      const pad = (w, d, x, z) => pads[pi++].put(w - 1, ph, d, x, py, z);
      const L1 = W - A - D, n1 = Math.max(1, Math.min(4, Math.round(L1 / 72))), c = L1 / n1;
      for (let i = 0; i < n1; i++) {
        const x = -m * (W / 2 - A - c * (i + .5));
        seat(c, D - B + 1, x, zb + B + (D - B) / 2); pad(c, pt, x, zb + B + pt / 2 - 2);
      }
      const q = D - B, cx = m * (W / 2 - D + q / 2);
      seat(q, q + 1, cx, zb + B + q / 2); pad(q - pt + 2, pt, cx - m * (pt / 2 - 1), zb + B + pt / 2 - 2);
      const L2 = S - D - A, n2 = Math.max(1, Math.min(4, Math.round(L2 / 72))), e = L2 / n2;
      for (let i = 0; i < n2; i++) {
        const z = zb + D + e * (i + .5);
        seats[si++].put(q + 1, C, e - .6, cx, O - C / 2, z);
        pads[pi++].put(pt, ph, e - 1, m * (W / 2 - B - pt / 2 + 2), py, z);
      }
      const f = (i, x, z) => feet[i].put(5, F + 1, 5, x, F / 2, z);
      f(0, m * (W / 2 - 7), zb + 7); f(1, -m * (W / 2 - 7), zb + 7); f(2, -m * (W / 2 - 7), zb + D - 7);
      f(3, m * (W / 2 - 7), S / 2 - 7); f(4, m * (W / 2 - D + 7), S / 2 - 7);
    },
    lines(v, sx, sz) {
      const {uzun: W, kisa: S, derinlik: D, oturma: O, sirt: H} = v, m = v.yon === 'sol' ? -1 : 1, X = W / 2, Z = S / 2;
      return {
        uzun: [[-X, 0, sz * (Z + 18)], [X, 0, sz * (Z + 18)]],
        kisa: [[sx * (X + 18), 0, -Z], [sx * (X + 18), 0, Z]],
        derinlik: [[-m * (X + 6), 1, -Z], [-m * (X + 6), 1, -Z + D]],
        oturma: [[m * (X - D - 5), 0, Z - 30], [m * (X - D - 5), O, Z - 30]],
        sirt: [[-m * (X + 9), 0, -Z], [-m * (X + 9), H, -Z]]
      };
    }
  };
}

/* ---------- Sahne ---------- */
export function kur(host, {sakin = false} = {}) {
  const renderer = new WebGLRenderer({antialias: true, alpha: true, powerPreference: 'low-power'});
  const canvas = renderer.domElement;
  canvas.setAttribute('aria-hidden', 'true');
  host.prepend(canvas);
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.autoUpdate = false;

  const scene = new Scene(), cam = new PerspectiveCamera(26, 1, .1, 60);
  scene.add(new HemisphereLight(0xffffff, 0xaeb8ba, 2.1));
  const sun = new DirectionalLight(0xfff4e6, 2.6);
  sun.position.set(-2.6, 5.2, 3.4); sun.castShadow = true;
  sun.shadow.mapSize.set(1024, 1024); sun.shadow.radius = 5; sun.shadow.normalBias = .02;
  Object.assign(sun.shadow.camera, {left: -3.4, right: 3.4, top: 3.4, bottom: -3.4, near: .5, far: 13});
  scene.add(sun);
  const floor = new Mesh(new PlaneGeometry(14, 14), new ShadowMaterial({opacity: .24}));
  floor.rotation.x = -Math.PI / 2; floor.receiveShadow = true; scene.add(floor);

  const makers = {masa: table, kose: sofa}, made = {};
  const lineMat = new MeshBasicMaterial({color: 0x59636c}), onMat = new MeshBasicMaterial({color: 0x04802d});
  const lines = {}, unit = new BoxGeometry(1, 1, 1);

  let kind, model, goal = {}, now = {}, lim = {}, active = '', extra = {};
  let yaw = -.55, pitch = .36, yawGoal = null, spin = 0, dist = 0, W = 1, H = 1;
  let running = false, last = 0, dirty = true, slow = 0, dpr = Math.min(devicePixelRatio || 1, 2);

  const wake = () => { if (!running) { running = true; last = 0; requestAnimationFrame(tick); } };

  function resize() {
    W = host.clientWidth; H = host.clientHeight;
    if (!W || !H) return;
    renderer.setPixelRatio(dpr); renderer.setSize(W, H, false);
    cam.aspect = W / H; cam.updateProjectionMatrix();
    dist = 0; wake();
  }

  /* Kamera büyümeyi tamamen yutmasın diye yarı yarıya uzaklaşır: uzayan masa gerçekten uzun görünür */
  function fit() {
    const s = model.size(now), b = model.size(lim), k = s.map((x, i) => (x * .55 + b[i] * .45) / 100);
    const r = Math.hypot(k[0], k[2]) / 2, tv = Math.tan(cam.fov * Math.PI / 360);
    const hw = (r + .22) / (tv * cam.aspect), hh = (k[1] / 2 * Math.cos(pitch) + r * Math.sin(pitch) + .16) / tv;
    return {d: Math.max(hw, hh) + r * .55, y: s[1] / 200};
  }

  const P = new Vector3();
  function drawLines() {
    const sx = Math.sin(yaw) >= 0 ? 1 : -1, sz = Math.cos(yaw) >= 0 ? 1 : -1, all = model.lines(now, sx, sz);
    for (const id in lines) {
      const L = lines[id], pts = all[id];
      if (!pts) { L.mesh.visible = false; L.el.hidden = true; continue; }
      const on = id === active, [a, b] = pts, t = on ? 1.3 : .6;
      L.mesh.visible = on || !L.small;
      L.mesh.material = on ? onMat : lineMat;
      L.mesh.scale.set(...[0, 1, 2].map(i => Math.max(t, Math.abs(a[i] - b[i])) / 100));
      L.mesh.position.set(...[0, 1, 2].map(i => (a[i] + b[i]) / 200 + (i === 1 ? .006 : 0)));
      P.copy(L.mesh.position).project(cam);
      const w = L.el.offsetWidth / 2 + 4, x = Math.min(W - w, Math.max(w, (P.x + 1) / 2 * W)), y = Math.min(H - 16, Math.max(16, (1 - P.y) / 2 * H));
      L.el.hidden = !L.mesh.visible;
      L.el.classList.toggle('on', on);
      L.el.style.transform = `translate(${x.toFixed(1)}px,${y.toFixed(1)}px) translate(-50%,-50%)`;
      const txt = Math.round(goal[id]) + ' cm';
      if (L.txt !== txt) L.el.textContent = L.txt = txt;
    }
  }

  function tick(t) {
    if (!model || !W || !H) { running = false; return; }
    const raw = last ? t - last : 16, dt = Math.min(raw, 50) / 1000; last = t;
    // art arda yavaş kareler gelirse çözünürlüğü düşür
    slow = raw > 26 && raw < 400 ? slow + 1 : Math.max(0, slow - 1);
    if (slow > 12 && dpr > 1) { dpr = Math.max(1, dpr - .5); slow = 0; renderer.setPixelRatio(dpr); renderer.setSize(W, H, false); }

    let busy = false;
    const e = sakin ? 1 : 1 - Math.exp(-dt * 15);
    for (const k in goal) {
      const d = goal[k] - now[k];
      if (Math.abs(d) > .04) { now[k] += d * e; busy = dirty = true; } else if (d) { now[k] = goal[k]; dirty = true; }
    }
    if (dirty) { model.build({...now, ...extra}); renderer.shadowMap.needsUpdate = true; dirty = false; }
    if (yawGoal !== null) {
      const d = yawGoal - yaw; yaw += d * (sakin ? 1 : 1 - Math.exp(-dt * 9));
      if (Math.abs(yawGoal - yaw) < .002) { yaw = yawGoal; yawGoal = null; } else busy = true;
    } else if (!held && Math.abs(spin) > .02) { yaw += spin * dt; spin *= Math.exp(-dt * 4.5); busy = true; }
    const f = fit();
    if (!dist) dist = f.d; else if (Math.abs(f.d - dist) > .002) { dist += (f.d - dist) * (sakin ? 1 : 1 - Math.exp(-dt * 8)); busy = true; }
    cam.position.set(Math.sin(yaw) * Math.cos(pitch) * dist, Math.sin(pitch) * dist + f.y, Math.cos(yaw) * Math.cos(pitch) * dist);
    cam.lookAt(0, f.y * .9, 0); cam.updateMatrixWorld();
    drawLines();
    renderer.render(scene, cam);
    api.kare++;
    if (busy) requestAnimationFrame(tick); else running = false;
  }

  /* Yana sürükleyince döner; dikey sürükleme telefonda sayfayı kaydırmaya devam eder */
  let held = false, px = 0, py = 0, pt = 0;
  canvas.addEventListener('pointerdown', e => { held = true; px = e.clientX; py = e.clientY; pt = e.timeStamp; spin = 0; yawGoal = null; canvas.setPointerCapture(e.pointerId); });
  canvas.addEventListener('pointermove', e => {
    if (!held) return;
    const dx = e.clientX - px, k = 4.2 / Math.max(320, W);
    yaw -= dx * k;
    if (e.pointerType === 'mouse') pitch = Math.min(.95, Math.max(.08, pitch + (e.clientY - py) * .005));
    spin = sakin ? 0 : -dx * k / Math.max(.008, (e.timeStamp - pt) / 1000) * .6;
    px = e.clientX; py = e.clientY; pt = e.timeStamp; wake();
  });
  const drop = e => { if (held) { held = false; if (e.timeStamp - pt > 80) spin = 0; spin = Math.max(-6, Math.min(6, spin)); wake(); } };
  canvas.addEventListener('pointerup', drop); canvas.addEventListener('pointercancel', drop);
  canvas.addEventListener('webglcontextrestored', () => { dirty = true; wake(); });
  new ResizeObserver(resize).observe(host);

  const api = {
    kare: 0,
    /* tur: 'masa' | 'kose', olcu: {id: cm}, sinir: {id: en büyük cm}, kucuk: yalnızca seçilince çizgisi görünenler */
    goster(tur, olcu, {sinir, kucuk = [], ek = {}, acilis = null}) {
      if (tur !== kind) {
        kind = tur;
        if (model) model.group.visible = false;
        model = made[tur] ||= (m => (scene.add(m.group), m))(makers[tur]());
        model.group.visible = true;
        for (const id in lines) { lines[id].el.remove(); scene.remove(lines[id].mesh); delete lines[id]; }
        for (const id in olcu) {
          const el = document.createElement('span'); el.className = 'cizgi'; host.append(el);
          const mesh = new Mesh(unit, lineMat); scene.add(mesh);
          lines[id] = {el, mesh, small: kucuk.includes(id)};
        }
        now = {...(sakin || !acilis ? olcu : acilis)}; dist = 0;
      }
      // köşe yönü değişince kamera koltuğun açık tarafına geçer
      if (tur === 'kose' && ek.yon !== extra.yon) { spin = 0; yawGoal = ek.yon === 'sol' ? .55 : -.55; }
      goal = {...olcu}; lim = sinir; extra = ek; dirty = true; wake();
    },
    sec(id) { if (active !== id) { active = id; wake(); } },
    cevir() { spin = 0; yawGoal = (yawGoal ?? yaw) + Math.PI / 4; wake(); }
  };
  resize();
  return api;
}
