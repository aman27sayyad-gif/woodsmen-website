import * as THREE from "three";
import { woodMaterial, fabricMaterial, WOODS, FABRICS } from "./materials.js";
import { chair, table, lounge, sideboard, BACK } from "./models.js";
import logo from "./logo.json";

const $ = (s, r = document) => r.querySelector(s), $$ = (s, r = document) => [...r.querySelectorAll(s)];
const clamp = (x, a = 0, b = 1) => Math.min(b, Math.max(a, x)), lerp = (a, b, t) => a + (b - a) * t;
const ease = t => { t = clamp(t); return t * t * t * (t * (t * 6 - 15) + 10); }, out = t => 1 - (1 - clamp(t)) ** 4, win = (t, a, b) => clamp((t - a) / (b - a));
const calm = matchMedia("(prefers-reduced-motion: reduce)").matches;

/* ---- logo as inline svg ---- */
for (const el of $$("[data-logo]")) {
  const keys = el.dataset.logo.split(" "), box = { mark: [752, 733, 497, 209], word: [328, 982, 1332, 152], all: [328, 733, 1332, 509] }[keys[0]];
  const ds = (keys[0] == "all" ? ["mark", "word", "tag"] : [keys[0]]).flatMap(k => logo[k].map(p => p.d));
  el.innerHTML = `<svg viewBox="${box.join(" ")}" aria-hidden="true">${ds.map(d => `<path fill-rule="evenodd" d="${d}"/>`).join("")}</svg>`;
}

/* ---- renderer, light, studio ---- */
const canvas = $("#stage"); let renderer;
try { renderer = new THREE.WebGLRenderer({ canvas, antialias: true, alpha: true, powerPreference: "high-performance" }); }
catch (e) { document.documentElement.classList.add("no-webgl", "ready"); throw new Error("Woodsmen: this browser could not start WebGL, so the 3D furniture cannot be shown. " + e.message); }
renderer.toneMapping = THREE.ACESFilmicToneMapping; renderer.shadowMap.enabled = true; renderer.shadowMap.type = THREE.PCFShadowMap; renderer.setClearColor(0, 0);
const scene = new THREE.Scene(), cam = new THREE.PerspectiveCamera(26, 1, .05, 60);
{ // softboxes baked into the reflections
  const s = new THREE.Scene(), box = (c, i, w, h, x, y, z) => { const m = new THREE.Mesh(new THREE.PlaneGeometry(w, h), new THREE.MeshBasicMaterial({ color: new THREE.Color(c).multiplyScalar(i), side: 2 })); m.position.set(x, y, z); m.lookAt(0, 0, 0); s.add(m); };
  s.background = new THREE.Color("#5a504a").multiplyScalar(.55);
  box("#fff3e2", 9, 5, 4, -5, 4.5, 4); box("#ffe9d0", 3.2, 3, 6, 6.5, 2, 1.5); box("#fff", 5, 7, 2, 0, 7, -1); box("#ffdfc0", 5, 2, 5, -4, 2, -6); box("#8a7566", 1, 20, 20, 0, -5, 0);
  const p = new THREE.PMREMGenerator(renderer); scene.environment = p.fromScene(s, .03).texture; p.dispose();
}
const key = new THREE.DirectionalLight("#fff0dc", 3), rim = new THREE.DirectionalLight("#ffb98a", 2), focus = new THREE.Object3D(); scene.add(key, rim, focus); key.target = rim.target = focus;
key.castShadow = true; key.shadow.mapSize.set(2048, 2048); key.shadow.radius = 7; key.shadow.bias = -.0004; key.shadow.normalBias = .006; key.shadow.camera.near = .5; key.shadow.camera.far = 14;
const floor = new THREE.Mesh(new THREE.PlaneGeometry(60, 60).rotateX(-Math.PI / 2), new THREE.ShadowMaterial({ color: "#3a1c10", opacity: .3 })); floor.receiveShadow = true; scene.add(floor);
const blobTex = (() => { const c = document.createElement("canvas"); c.width = c.height = 128; const x = c.getContext("2d"), g = x.createRadialGradient(64, 64, 0, 64, 64, 64); for (let i = 0; i <= 12; i++) { const k = i / 12; g.addColorStop(k, `rgba(48,22,12,${(.5 * (1 - k) ** 2.2).toFixed(3)})`); } x.fillStyle = g; x.fillRect(0, 0, 128, 128); return new THREE.CanvasTexture(c); })();

/* ---- furniture ---- */
const wood = woodMaterial(), fabric = fabricMaterial();
const state = { wood: "oak", fabric: "burgundy" };
wood.userData.set("A", WOODS.raw); wood.userData.set("B", WOODS.oak); wood.userData.u.uWipe.value = 0; fabric.color.set(FABRICS.burgundy.color); fabric.sheenColor.set(FABRICS.burgundy.color).lerp(new THREE.Color("#fff"), .1);
const C = chair(wood, fabric), items = [C, table(wood), lounge(wood, fabric), sideboard(wood)], AT = [0, 4.6, 8.8, 12.8];
items.forEach((it, i) => {
  it.g = new THREE.Group(); it.g.position.x = AT[i]; it.g.add(it.root); scene.add(it.g); it.spin = 0; it.vel = 0;
  const b = new THREE.Mesh(new THREE.PlaneGeometry(it.size.w * 1.75, it.size.d * 2.1).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ map: blobTex, transparent: true, depthWrite: false })); b.position.y = .002; it.g.add(b); it.blob = b;
});
const strokes = [0, 1, 2].map(i => ({ p: C.parts["stroke" + i], z: 0, v: 0, tx: 0, ty: 0 }));
const N = new THREE.Vector3(0, Math.sin(BACK.rake), Math.cos(BACK.rake));
const order = ["postL", "postR", "crest", "low", "frontL", "frontR", "sideL", "sideR", "railF", "railB"];
for (const [n, p] of Object.entries(C.parts)) { p.stroke = n.startsWith("stroke"); const i = order.indexOf(n); p.arr = n == "pad" ? [3.6, 3.62] : [1.42 + i * .035, 1.86 + i * .035]; p.join = n == "pad" ? [3.62, 3.95] : [2.45 + i * .02, 2.75 + i * .02]; }

// sawdust in the workshop light
const dust = (() => { const n = 240, p = new Float32Array(n * 3); for (let i = 0; i < n; i++) { p[i * 3] = (Math.random() - .5) * 2.4; p[i * 3 + 1] = Math.random() * 1.5; p[i * 3 + 2] = (Math.random() - .5) * 1.8; } const g = new THREE.BufferGeometry(); g.setAttribute("position", new THREE.BufferAttribute(p, 3)); const c = document.createElement("canvas"); c.width = c.height = 32; const x = c.getContext("2d"), r = x.createRadialGradient(16, 16, 0, 16, 16, 16); r.addColorStop(0, "#fff"); r.addColorStop(1, "transparent"); x.fillStyle = r; x.fillRect(0, 0, 32, 32); const o = new THREE.Points(g, new THREE.PointsMaterial({ size: .007, map: new THREE.CanvasTexture(c), color: "#f0c79a", transparent: true, opacity: .5, depthWrite: false })); scene.add(o); return o; })();

// chair measurements
const dims = (() => { const g = new THREE.Group(), L = []; const line = (a, b, t) => { const o = new THREE.Line(new THREE.BufferGeometry().setFromPoints([a, b].map(v => new THREE.Vector3(...v))), new THREE.LineBasicMaterial({ color: "#6a1720", transparent: true })); g.add(o); for (const e of [a, b]) { const k = new THREE.Mesh(new THREE.SphereGeometry(.0045, 12, 8), new THREE.MeshBasicMaterial({ color: "#6a1720" })); k.position.set(...e); g.add(k); } const el = document.createElement("span"); el.className = "dim"; el.textContent = t; document.body.append(el); L.push({ el, p: new THREE.Vector3(...a).lerp(new THREE.Vector3(...b), .5) }); };
  line([-.26, .003, .33], [.26, .003, .33], "52 cm"); line([.35, .003, .24], [.35, .003, -.28], "50 cm"); line([.35, .003, -.28], [.35, .81, -.28], "81 cm"); g.visible = false; C.g.add(g); return { g, L, on: false }; })();

/* ---- camera script: t = section, w/h = metres that must fit, side = where the object sits ---- */
const K = [
  [0, [0, .6975, zc(.6975)], -.16, .226, .43, .2, "hero"], [.35, [0, .6975, zc(.6975)], -.16, .226, .43, .2, "hero"],
  [1, [.02, .70, -.27], -.7, .3, .36, .24, "r"], [1.35, [-.02, .70, -.27], -.5, .24, .36, .24, "r"],
  [2, [0, .56, -.02], .5, .2, 1.2, 1.42, "r"], [2.4, [0, .55, -.02], .8, .22, 1.2, 1.42, "r"],
  [3, [.25, .43, .2], 1.95, .36, .4, .34, "j"], [3.42, [.225, .4, .17], 2.15, .4, .36, .3, "j"],
  [4, [0, .41, 0], .62, .2, .76, .98, "r"], [4.4, [0, .41, 0], .42, .16, .76, .98, "r"],
  [5, [0, .41, 0], -.52, .17, .8, 1.0, "p"], [5.42, [0, .41, 0], -.52, .17, .8, 1.0, "p"],
  [6, [AT[1], .36, 0], .5, .24, 2.35, .95, "wide"], [6.4, [AT[1], .36, 0], .36, .2, 2.35, .95, "wide"],
  [7, [AT[2], .42, 0], -.6, .2, 1.05, 1.02, "l"], [7.4, [AT[2], .42, 0], -.45, .17, 1.05, 1.02, "l"],
  [8, [AT[3], .46, 0], .34, .15, 1.95, 1.05, "wide"], [9, [AT[3], .46, 0], .24, .13, 1.95, 1.05, "wide"]];
function zc(y) { return -.2 - (y - .43) * .23 - .03; }
let W = 1, H = 1, tall = false, tops = [];
const region = s => tall
  ? { p: [.5, .285, .86, .36], hero: [.5, .4, .84, .5], j: [.5, .3, .8, .46], r: [.5, .33, .86, .46], l: [.5, .33, .86, .46], wide: [.5, .34, .92, .46] }[s]
  : { p: [.32, .52, .5, .8], hero: [.5, .43, .5, .5], j: [.6, .5, .5, .74], r: [.69, .52, .5, .8], l: [.32, .52, .5, .8], wide: [.655, .52, .6, .74] }[s];
const TAN = Math.tan(THREE.MathUtils.degToRad(cam.fov / 2));
function solve(k) { const [cx, cy, fw, fh] = region(k[6]); return { p: k[1], az: k[2], el: k[3], d: Math.max(k[5] / (2 * TAN * fh), k[4] / (2 * TAN * (W / H) * fw)), cx, cy }; }
let KS = []; const copyOut = $("#joint .copy"), copyIn = $("#finish .copy");
const sections = $$("[data-t]");
let DPR = Math.min(devicePixelRatio || 1, 2);
function resize() {
  W = innerWidth; H = innerHeight; tall = W / H < 1 || W < 860; renderer.setPixelRatio(DPR); renderer.setSize(W, H, false); cam.aspect = W / H; KS = K.map(k => ({ t: k[0], ...solve(k) }));
  tops = sections.map(s => s.getBoundingClientRect().top + scrollY); const v = $("#veil"); v.width = W * Math.min(devicePixelRatio, 2); v.height = H * Math.min(devicePixelRatio, 2);
}
const sectionT = y => { let i = 0; while (i < tops.length - 1 && y >= tops[i + 1]) i++; return i >= tops.length - 1 ? tops.length - 1 : i + (y - tops[i]) / (tops[i + 1] - tops[i]); };

/* ---- interaction ---- */
const ptr = { x: 0, y: 0, sx: 0, sy: 0, in: false }, ray = new THREE.Raycaster(); let drag = null, hover = -1, apart = 0, apartS = 0, doorOn = 0, doorS = 0, T = 0, lastT = -1;
const live = () => T > 3.96 && T < 5.6 ? 0 : T >= 5.6 && T < 6.6 ? 1 : T >= 6.6 && T < 7.55 ? 2 : T >= 7.55 ? 3 : -1;
addEventListener("pointermove", e => {
  ptr.x = e.clientX / W * 2 - 1; ptr.y = -(e.clientY / H * 2 - 1); ptr.in = e.pointerType == "mouse";
  if (drag) { const dx = e.clientX - drag.x; drag.x = e.clientX; const it = items[drag.i]; it.spin += dx * .0085; it.vel = dx * .0085; }
});
addEventListener("pointerdown", e => { const i = live(); if (i < 0 || e.button || e.target.closest("a,button,input,label,form,.panel,[data-solid],nav")) return; drag = { x: e.clientX, i }; document.body.classList.add("grabbing"); });
const drop = () => { drag = null; document.body.classList.remove("grabbing"); }; addEventListener("pointerup", drop); addEventListener("pointercancel", drop); addEventListener("blur", drop);
document.addEventListener("pointerleave", () => { ptr.in = false; });
addEventListener("keydown", e => { const i = live(); if (i < 0 || e.target.closest("input,textarea")) return; if (e.key == "ArrowLeft" || e.key == "ArrowRight") { items[i].vel = (e.key == "ArrowLeft" ? -1 : 1) * .07; } });

const spec = $$("[data-spec]"); const say = () => { const p = $("input[name=piece]:checked").value, w = WOODS[state.wood].name.toLowerCase(), f = FABRICS[state.fabric].name.toLowerCase(); const s = `${p} in ${w}${/Chair/.test(p) ? `, ${f} seat` : ""}`; spec.forEach(e => e.textContent = s); return s; };
let wipe = 0, wipeTo = null; // 0..1 change of timber sweeping down the piece
function setWood(id) {
  if (id == state.wood) return; const u = wood.userData; u.set("A", WOODS[state.wood]); u.set("B", WOODS[id]); state.wood = wipeTo = id; wipe = 0; say();
}
$$("input[name=wood]").forEach(i => i.addEventListener("change", () => setWood(i.value)));
const fabTo = new THREE.Color(FABRICS.burgundy.color);
$$("input[name=fabric]").forEach(i => i.addEventListener("change", () => { state.fabric = i.value; fabTo.set(FABRICS[i.value].color); say(); }));
$$("input[name=piece]").forEach(i => i.addEventListener("change", say));
$("#apart").addEventListener("input", e => { apart = e.target.value / 100; if (apart && dims.on) $("#sizes").checked = dims.on = false; });
$("#sizes").addEventListener("change", e => { dims.on = e.target.checked; if (dims.on) $("#apart").value = apart = 0; });
$("#doors").addEventListener("click", e => { doorOn = doorOn ? 0 : 1; e.currentTarget.textContent = doorOn ? "Close the doors" : "Open the doors"; e.currentTarget.setAttribute("aria-pressed", !!doorOn); });
$$("[data-enquire]").forEach(b => b.addEventListener("click", () => { $(`input[name=piece][value="${b.dataset.enquire}"]`).checked = true; say(); }));

/* ---- frame ---- */
const white = new THREE.Color("#fff"), tmp = new THREE.Vector3(), q = new THREE.Quaternion(), eul = new THREE.Euler(), root = document.documentElement, light = $("#daylight"); let born = 0, prev = 0, slow = 0, frames = 0, navDay = null;
function camera(t) {
  let i = 0; while (i < KS.length - 2 && t > KS[i + 1].t) i++; const a = KS[i], b = KS[i + 1], hold = b.t - a.t < .46, u = win(t, a.t, b.t), k = hold ? u : ease(u);
  const L = (x, y) => lerp(x, y, k), d = Math.exp(L(Math.log(a.d), Math.log(b.d))) * (1 + (a.p[0] != b.p[0] && Math.abs(a.p[0] - b.p[0]) > 1 ? Math.sin(k * Math.PI) * .22 : 0)); // lift back while travelling between pieces
  const intro = 1 + .35 * (1 - out(born / 2.4)) * (t < .5 ? 1 : 0), sway = calm ? 0 : 1, az = L(a.az, b.az) + ptr.sx * .07 * sway * (t < 1 ? 2.4 : 1), el = L(a.el, b.el) - ptr.sy * .035 * sway * (t < 1 ? 2.2 : 1);
  tmp.set(L(a.p[0], b.p[0]), L(a.p[1], b.p[1]), L(a.p[2], b.p[2])); focus.position.set(tmp.x, .4, 0); const D = d * intro * (1 + .3 * apartS + .14 * doorS * win(t, 7.4, 8)); tmp.y += .1 * apartS;
  cam.position.set(tmp.x + Math.sin(az) * Math.cos(el) * D, tmp.y + Math.sin(el) * D, tmp.z + Math.cos(az) * Math.cos(el) * D); cam.lookAt(tmp);
  const cx = L(a.cx, b.cx), cy = L(a.cy, b.cy); cam.setViewOffset(W, H, (.5 - cx) * W, (.5 - cy) * H, W, H); return { cx, cy };
}
function tick(now) {
  const dt = Math.min(.05, (now - prev) / 1000 || .016); prev = now;
  const want = sectionT(scrollY); T += (want - T) * (calm ? 1 : 1 - Math.exp(-dt * 7)); if (Math.abs(want - T) < .0004) T = want;
  if (root.classList.contains("ready")) born += dt;
  ptr.sx += ((ptr.in ? ptr.x : 0) - ptr.sx) * (1 - Math.exp(-dt * 4)); ptr.sy += ((ptr.in ? ptr.y : 0) - ptr.sy) * (1 - Math.exp(-dt * 4));
  const day = ease(win(T, 3.55, 3.95)), { cx, cy } = camera(T), time = calm ? 0 : now / 1000;

  // strokes answer the pointer like keys in the hero
  hover = -1; if (T < .9 && ptr.in) { ray.setFromCamera(tmp.set(ptr.x, ptr.y, 0), cam); const h = ray.intersectObjects(strokes.map(s => s.p.o.children[0]), false)[0]; if (h) hover = strokes.findIndex(s => s.p.o.children[0] == h.object); }
  apartS += ((T > 4.3 && T < 5.75 ? apart : 0) - apartS) * (1 - Math.exp(-dt * 6));
  let spread = 0;
  for (const [n, p] of Object.entries(C.parts)) {
    if (p.stroke) continue; const a = out(win(T, ...p.arr)), j = n == "frontR" ? .62 * ease(win(T, 2.55, 2.95)) + .38 * ease(win(T, 3.06, 3.42)) : ease(win(T, ...p.join)), e = Math.max(1 - j, apartS); p.o.visible = a > .002; if (n == "crest") spread = Math.max((1 - j) * a, apartS);
    const far = (1 - a) * 2.2; p.o.position.copy(p.home).addScaledVector(p.ex, e + far); p.o.position.y += time ? Math.sin(time * .7 + p.home.x * 9 + p.home.z * 7) * .004 * e : 0;
    p.o.rotation.set(p.rot[0] * e + far * .5, p.rot[1] * e + far * .7, p.rot[2] * e + far * .3);
  }
  strokes.forEach((s, i) => {
    const d = 1 - out((born - .15 - i * .16) / 1.3), idle = (1 - win(T, .5, 1)) * (time ? Math.sin(time * .8 + i * 1.1) * .0035 : 0), to = (hover == i ? -.022 : 0) * (1 - win(T, .4, .9)); s.v += (to - s.z) * 190 * dt - s.v * 15 * dt; s.z += s.v * dt;
    s.p.o.position.copy(s.p.home).addScaledVector(N, s.z + idle - d * .25 + apartS * .06 * (i - 1) * 0); s.p.o.position.y += d * .22; q.setFromEuler(eul.set(s.z * 5 - d * .9, 0, d * .5)); s.p.o.quaternion.copy(s.p.q).multiply(q); s.p.o.visible = born > .05 + i * .16;
  });
  C.root.position.y = .12 * spread; C.blob.material.opacity = (1 - spread) * win(T, 2.6, 3); C.blob.visible = T > 2.6; floor.position.x = focus.position.x; floor.material.opacity = lerp(.5, .2, day) * win(T, 1.6, 2.2);

  items.forEach((it, i) => { it.g.visible = i == 0 ? T < 5.86 : T > i + 4.3 && T < i + 5.86 + (i == 3 ? 9 : 0); if (!(drag && drag.i == i)) { it.spin += it.vel; it.vel *= Math.exp(-dt * 3.2); if (live() != i) it.spin += (Math.round(it.spin / (Math.PI * 2)) * Math.PI * 2 - it.spin) * (1 - Math.exp(-dt * 3)); } else it.vel *= .8; it.g.rotation.y = it.spin; });
  doorS += (doorOn - doorS) * (1 - Math.exp(-dt * 4)); items[3].doors.forEach((d, i) => { d.rotation.y = d.userData.dir * ease(clamp(doorS * 1.3 - i * .1)) * 1.42; });

  // oil goes on from the top down; later the same sweep changes the timber
  const u = wood.userData.u; if (wipeTo) { wipe += dt / 1.5; if (wipe >= 1) { wood.userData.set("A", WOODS.raw); wipeTo = null; } }
  u.uTop.value = T < 3.5 ? 9 : 1.12; u.uWipe.value = wipeTo ? ease(wipe) : ease(win(T, 3.56, 4.05));
  fabric.color.lerp(fabTo, 1 - Math.exp(-dt * 6)); fabric.sheenColor.copy(fabric.color).lerp(white, .1); fabric.userData.u.uWv.value += (FABRICS[state.fabric].weave - fabric.userData.u.uWv.value) * (1 - Math.exp(-dt * 6));

  // light: one warm lamp in the dark, then a window
  scene.environmentIntensity = lerp(.26, .78, day); key.intensity = lerp(3.9, 2.5, day); key.color.set("#ffd9ae").lerp(new THREE.Color("#fff3e4"), day); rim.intensity = lerp(3.2, .9, day);
  const lx = lerp(-2.4 + ptr.sx * 2.4, -1.9, day), wide = lerp(1, 1.9, win(T, 5.4, 6)); key.position.set(focus.position.x + lx, lerp(3.6, 5.2, day), lerp(2.2, 2.4, day)); rim.position.set(focus.position.x + 2.6, 2.3, -3.4); const sc = key.shadow.camera; if (sc.right != wide) { sc.left = -wide; sc.right = wide; sc.top = wide; sc.bottom = -wide; sc.updateProjectionMatrix(); }
  renderer.toneMappingExposure = lerp(1.0, 1.06, day); dust.material.opacity = .55 * (1 - day); dust.visible = day < 1; if (time) { dust.rotation.y = time * .02; dust.position.y = Math.sin(time * .15) * .05; }
  copyOut.style.opacity = 1 - win(day, 0, .35); copyIn.style.opacity = win(day, .55, .95);
  const r = day * 175; light.style.background = day <= 0 ? "none" : day >= 1 ? "" : `radial-gradient(circle at ${cx * 100}% ${cy * 100}%, var(--cream) ${Math.max(0, r - 45)}vmax, transparent ${r}vmax)`; light.classList.toggle("full", day >= 1);

  dims.g.visible = dims.on && T > 4.6 && T < 5.7; dims.L.forEach(l => { l.el.style.opacity = dims.g.visible ? 1 : 0; if (dims.g.visible) { tmp.copy(l.p); C.g.localToWorld(tmp).project(cam); l.el.style.transform = `translate(${(tmp.x + 1) / 2 * W}px,${(1 - tmp.y) / 2 * H}px) translate(-50%,-50%)`; } });
  root.classList.toggle("spinnable", live() >= 0);
  renderer.render(scene, cam); if (!lastT || lastT != T) lastT = T;
  // keep it smooth on weaker graphics chips
  if (born > 3 && !document.hidden) { frames++; slow += dt; if (frames == 50) { if (slow / 50 > .027 && DPR > 1) { DPR = Math.max(1, DPR - .35); renderer.setPixelRatio(DPR); renderer.setSize(W, H, false); } frames = slow = 0; } }
}

/* ---- film: the three strokes are windows onto the workshop ---- */
const ask = $("#enquire"), film = $("#workshop"), video = $("#film"), veil = $("#veil"), vx = veil.getContext("2d"), marks = logo.mark.map(m => new Path2D(m.d)); let userPaused = calm;
function drawFilm() {
  const r = film.getBoundingClientRect(), p = clamp(-r.top / (r.height - H)), on = r.top < H && r.bottom > 0;
  if (on && !video.src) video.src = video.dataset.src; if (on && !userPaused && video.paused) video.play().catch(e => { if (e.name != "AbortError") { userPaused = true; label(); } }); if (!on && !video.paused) video.pause();
  if (on) { const w = veil.width, h = veil.height, k = ease(win(p, .06, .66)); veil.style.display = k >= 1 ? "none" : "block"; $("#filmtext").classList.toggle("in", k > .97);
    if (k < 1) { const s0 = Math.min(w * (tall ? .8 : .56) / 497, h * .5 / 209), s = s0 * Math.exp(k * Math.log(Math.max(w, h) / 38 / s0)), ox = lerp(1000.5, 980, ease(k * 3)), oy = 837.5; vx.setTransform(1, 0, 0, 1, 0, 0); vx.globalCompositeOperation = "source-over"; vx.fillStyle = "#EFE6D8"; vx.fillRect(0, 0, w, h); vx.globalCompositeOperation = "destination-out"; vx.setTransform(s, 0, 0, s, w / 2 - ox * s, h / 2 - oy * s); marks.forEach(m => vx.fill(m, "evenodd")); } }
  return r.top;
}
const label = () => { $("#filmbtn").textContent = userPaused ? "Play film" : "Pause film"; };
$("#filmbtn").addEventListener("click", () => { userPaused = !userPaused; userPaused ? video.pause() : video.play(); label(); }); label();

function loop(now) {
  const ft = drawFilm(), y = scrollY + 40, dayNav = y > tops[3] + (tops[4] - tops[3]) * .72 && ft > -(film.offsetHeight - H) * .42; if (dayNav !== navDay) { navDay = dayNav; root.classList.toggle("day", dayNav); }
  root.classList.toggle("asking", ask.getBoundingClientRect().top < -30);
  const covered = ft <= 0 && !drag; canvas.style.visibility = covered ? "hidden" : "visible"; if (!covered) tick(now); else { prev = now; dims.L.forEach(l => l.el.style.opacity = 0); }
  requestAnimationFrame(loop);
}

/* ---- enquiry: honest about being a preview ---- */
$("#form").addEventListener("submit", e => { e.preventDefault(); const f = new FormData(e.target), t = [`Piece: ${say()}`, `Name: ${f.get("name")}`, `Contact: ${f.get("contact")}`, f.get("note") && `Notes: ${f.get("note")}`].filter(Boolean).join("\n"); $("#summary").textContent = t; $("#result").hidden = false; $("#result").focus(); $("#copied").textContent = ""; });
$("#copy").addEventListener("click", async () => { try { await navigator.clipboard.writeText($("#summary").textContent); $("#copied").textContent = "Copied"; } catch { getSelection().selectAllChildren($("#summary")); $("#copied").textContent = "Copying is blocked in this browser. The text is selected, so press Cmd or Ctrl + C."; } });

addEventListener("resize", resize); say(); resize(); document.fonts.ready.then(resize); new ResizeObserver(() => { tops = sections.map(s => s.getBoundingClientRect().top + scrollY); }).observe(document.body);
T = sectionT(scrollY); renderer.compile(scene, cam); renderer.render(scene, cam); requestAnimationFrame(() => { root.classList.add("ready"); requestAnimationFrame(loop); });
window.__w = { jump: t => { const i = Math.floor(t), y = tops[i] + (t - i) * ((tops[i + 1] ?? document.body.scrollHeight) - tops[i]); scrollTo({ top: y, behavior: "instant" }); T = t; born = 9; }, items, info: () => ({ T, DPR, tris: renderer.info.render.triangles, calls: renderer.info.render.calls }), setWood, C };
