import * as THREE from "three";
import { SVGLoader } from "three/examples/jsm/loaders/SVGLoader.js";
import { toCreasedNormals } from "three/examples/jsm/utils/BufferGeometryUtils.js";
import logo from "./logo.json";
const V = (x, y, z) => new THREE.Vector3(x, y, z);
let seed = 7; const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
const boardOffset = () => [.05 + rnd() * .11, rnd() * 9, .05 + rnd() * .1]; // where in the tree this board was cut

/* ---- lofting: rings of points -> smooth closed solid ---- */
function loft(rings, gps) {
  const n = rings[0].length, pos = [], g = [], idx = [];
  const add = (p, q) => { pos.push(p.x, p.y, p.z); g.push(q[0], q[1], q[2]); };
  rings.forEach((r, i) => r.forEach((p, j) => add(p, gps[i][j])));
  for (let i = 0; i < rings.length - 1; i++) for (let j = 0; j < n; j++) {
    const a = i * n + j, b = i * n + (j + 1) % n, c = a + n, d = b + n; idx.push(a, b, c, b, d, c);
  }
  for (const [ri, flip] of [[0, 1], [rings.length - 1, 0]]) {
    const c = rings[ri].reduce((s, p) => s.add(p), V(0, 0, 0)).divideScalar(n), q = [0, 1, 2].map(k => gps[ri].reduce((s, p) => s + p[k], 0) / n), ci = pos.length / 3; add(c, q);
    for (let j = 0; j < n; j++) { const a = ri * n + j, b = ri * n + (j + 1) % n; flip ? idx.push(ci, b, a) : idx.push(ci, a, b); }
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3)); geo.setAttribute("gpos", new THREE.Float32BufferAttribute(g, 3));
  geo.setIndex(idx); geo.computeVertexNormals(); return geo;
}
function section(hx, hz, r) { // rounded rectangle, or ellipse when r is null
  const out = [];
  if (r == null) { for (let i = 0; i < 40; i++) { const a = i / 40 * Math.PI * 2; out.push([Math.cos(a) * hx, Math.sin(a) * hz]); } return out; }
  r = Math.min(r, hx * .999, hz * .999);
  [[1, 1, 0], [-1, 1, 1], [-1, -1, 2], [1, -1, 3]].forEach(([sx, sz, q]) => { for (let i = 0; i <= 8; i++) { const a = (q + i / 8) * Math.PI / 2; out.push([sx * (hx - r) + Math.cos(a) * r, sz * (hz - r) + Math.sin(a) * r]); } });
  return out;
}
/* sweep a section along a path. sec(t) -> [halfWidth, halfDepth, cornerRadius|null]; side = direction of halfWidth */
function sweep(pts, sec, { side = V(1, 0, 0), segs = 36, round = .004 } = {}) {
  const curve = pts.length > 2 ? new THREE.CatmullRomCurve3(pts, false, "centripetal") : new THREE.LineCurve3(...pts);
  const L = curve.getLength(), off = boardOffset() , rings = [], gps = [];
  const cap = 6; // rounded ends
  const start = Array.from({ length: cap + 1 }, (_, i) => { const a = i / cap * Math.PI / 2; return [round * (1 - Math.cos(a)) / L, round * (1 - Math.sin(a))]; });
  const all = [...start]; for (let i = 1; i < segs; i++) all.push([round / L + (1 - 2 * round / L) * i / segs, 0]);
  all.push(...start.slice().reverse().map(([t, k]) => [1 - t, k]));
  for (const [t, inset] of all) {
    const p = curve.getPointAt(Math.min(1, Math.max(0, t))), T = curve.getTangentAt(Math.min(1, Math.max(0, t)));
    const X = side.clone().addScaledVector(T, -side.dot(T)).normalize(), Z = X.clone().cross(T).normalize();
    const [hx, hz, r] = sec(t), s = section(hx - inset, hz - inset, r == null ? null : Math.max(.0004, r - inset * .5));
    rings.push(s.map(([a, b]) => p.clone().addScaledVector(X, a).addScaledVector(Z, b)));
    gps.push(s.map(([a, b]) => [a + off[0], t * L + off[1], b + off[2]]));
  }
  // orientation: X, T, Z right handed -> rings run clockwise seen from the tip
  const geo = loft(rings, gps), ix = geo.index.array; for (let i = 0; i < ix.length; i += 3) { const a = ix[i]; ix[i] = ix[i + 1]; ix[i + 1] = a; }
  geo.computeVertexNormals(); return geo;
}
const board = (a, b, hx, hz, r = .003, side) => sweep([a, b], () => [hx, hz, r], { side, segs: 2, round: Math.min(r, .004) });

/* flat slab from a plan outline: outline(angle) -> [x,z]; profile = [[inset, y]...] bottom to top */
function slab(outline, profile, n = 160, grain = "x") {
  const off = boardOffset(), rings = [], gps = [];
  const base = Array.from({ length: n }, (_, i) => outline(-i / n * Math.PI * 2));
  const nor = base.map((p, i) => { const a = base[(i + n - 1) % n], b = base[(i + 1) % n]; const v = [b[1] - a[1], a[0] - b[0]], l = Math.hypot(...v) || 1; const s = (v[0] * p[0] + v[1] * p[1]) < 0 ? -1 : 1; return [v[0] / l * s, v[1] / l * s]; });
  for (const [ins, y, k = 1] of profile) {
    const r = base.map((p, i) => V((p[0] - nor[i][0] * ins) * k, y, (p[1] - nor[i][1] * ins) * k)); rings.push(r);
    gps.push(r.map(p => grain == "x" ? [p.z + off[0], p.x + off[1], p.y + off[2]] : [p.x + off[0], p.z + off[1], p.y + off[2]]));
  }
  return loft(rings, gps);
}
const superE = (a, b, e) => t => { const c = Math.cos(t), s = Math.sin(t); return [Math.sign(c) * Math.abs(c) ** (2 / e) * a, Math.sign(s) * Math.abs(s) ** (2 / e) * b]; };
/* soft cushion lying in xz, thickness h, crowned top */
function cushion(outline, h, crown, n = 120) {
  const prof = [[0, 0, .001], [0, 0, .5], [.03, 0, .9], [.012, .0, 1]];
  for (let i = 0; i <= 14; i++) { const a = -Math.PI / 2 + i / 14 * Math.PI, r = h / 2; prof.push([r * .75 * (1 - Math.cos(a)), r + Math.sin(a) * r, 1]); }
  for (let i = 1; i <= 16; i++) { const k = 1 - i / 16; prof.push([h * .375, h + crown * (1 - k ** 3.2), Math.max(k, .001)]); }
  const g = slab(outline, prof, n); g.computeVertexNormals(); return g;
}

/* ---- the three strokes of the Woodsmen mark ---- */
const MARK = { x0: 752, x1: 1249, y0: 733, y1: 942 };
export const strokeShapes = logo.mark.map(m => new SVGLoader().parse(`<svg xmlns="http://www.w3.org/2000/svg"><path d="${m.d}"/></svg>`).paths[0].toShapes(true)[0]);
/* returns geometry centred on its own middle + that middle in mark space (metres) */
function stroke(i, scale, depth, bevel) {
  const s = strokeShapes[i], pts = s.getPoints(28).map(p => new THREE.Vector2((p.x - (MARK.x0 + MARK.x1) / 2) * scale, -(p.y - (MARK.y0 + MARK.y1) / 2) * scale));
  const clean = [pts[0]]; for (const p of pts) if (p.distanceTo(clean.at(-1)) > scale * .9) clean.push(p); if (clean[0].distanceTo(clean.at(-1)) < scale * .6) clean.pop();
  const box = new THREE.Box2().setFromPoints(clean), mid = box.getCenter(new THREE.Vector2()); clean.forEach(p => p.sub(mid));
  let g = new THREE.ExtrudeGeometry(new THREE.Shape(clean), { depth: depth - 2 * bevel, bevelEnabled: true, bevelThickness: bevel, bevelSize: bevel, bevelOffset: -bevel, bevelSegments: 5 });
  g.translate(0, 0, -(depth - 2 * bevel) / 2); g.deleteAttribute("uv"); g = toCreasedNormals(g, .6);
  const off = boardOffset(), P = g.attributes.position, q = new Float32Array(P.count * 3), ax = .456, ay = -.89;
  for (let k = 0; k < P.count; k++) { const x = P.getX(k), y = P.getY(k); q[k * 3] = x * -ay + y * ax + off[0]; q[k * 3 + 1] = x * ax + y * ay + off[1]; q[k * 3 + 2] = P.getZ(k) + off[2]; }
  g.setAttribute("gpos", new THREE.BufferAttribute(q, 3)); return { g, mid };
}
/* sewn edge around a cushion */
function piping(outline, y, r = .0032) {
  const p = Array.from({ length: 140 }, (_, i) => { const [x, z] = outline(i / 140 * Math.PI * 2); return V(x, y, z); }), g = new THREE.TubeGeometry(new THREE.CatmullRomCurve3(p, true), 280, r, 10, true); g.deleteAttribute("uv");
  g.setAttribute("gpos", g.attributes.position.clone()); return g;
}
const mesh = (g, m, x = 0, y = 0, z = 0) => { const o = new THREE.Mesh(g, m); o.position.set(x, y, z); o.castShadow = o.receiveShadow = true; return o; };
const dark = new THREE.MeshStandardMaterial({ color: "#150b07", roughness: 1 });

/* ================= 1. Three Stroke Chair ================= */
export const BACK = { rake: Math.atan(.23), y: .69 };
const zBack = y => -.2 - (y - .43) * .23, bow = x => -.036 * (1 - (x / .225) ** 2);
export function chair(wood, fabric) {
  const root = new THREE.Group(), parts = {};
  const part = (name, geos, ex, rot = [0, 0, 0]) => { // geometry is in assembled space; recentre so parts can turn about themselves
    const g = new THREE.Group(), b = new THREE.Box3(); geos.forEach(([geo]) => { geo.computeBoundingBox(); b.union(geo.boundingBox); });
    const c = b.getCenter(V(0, 0, 0)); geos.forEach(([geo, m]) => { geo.translate(-c.x, -c.y, -c.z); g.add(mesh(geo, m || wood)); });
    g.position.copy(c); parts[name] = { o: g, home: c.clone(), ex: V(...ex), rot }; root.add(g); return g;
  };
  const S = [-1, 1], hs = .4 / 497;
  for (const s of S) {
    const n = s < 0 ? "L" : "R";
    // front leg: tapered round, with two mortises
    const leg = sweep([V(s * .24, 0, .232), V(s * .232, .2, .222), V(s * .228, .424, .213)], t => { const r = .0125 + .0085 * Math.min(1, t * 1.25) ** .8; return [r, r, null]; }, { round: .004 });
    const m1 = new THREE.BoxGeometry(.0042, .034, .011).translate(s * (.228 - .0202), .396, .2145), m2 = new THREE.BoxGeometry(.011, .034, .0042).translate(s * .2285, .396, .2145 - .0202);
    part("front" + n, [[leg], [m1, dark], [m2, dark]], [s * .2, -.02, .2], [0, 0, s * .1]);
    // back post: floor to crest in one curve
    const post = sweep([V(s * .2, 0, -.262), V(s * .207, .22, -.212), V(s * .212, .43, zBack(.43)), V(s * .219, .62, zBack(.62)), V(s * .225, .79, zBack(.79))], t => [.012 + .006 * Math.sin(Math.min(1, t * 1.05 + .08) * 2.6), .0135 + .0085 * Math.sin(Math.min(1, t * 1.05 + .08) * 2.75), null], { round: .004, segs: 60 });
    part("post" + n, [[post]], [s * .27, -.03, -.1], [0, 0, s * .06]);
    // side rail with tenons
    const a = V(s * .2285, .396, .2145), b = V(s * .212, .396, -.193), d = b.clone().sub(a).normalize();
    part("side" + n, [[board(a.clone().addScaledVector(d, .014), b.clone().addScaledVector(d, -.012), .0095, .0255, .004, V(1, 0, 0))], [board(a.clone().addScaledVector(d, -.008), a.clone().addScaledVector(d, .03), .005, .0165, .001, V(1, 0, 0))], [board(b.clone().addScaledVector(d, -.03), b.clone().addScaledVector(d, .008), .005, .0165, .001, V(1, 0, 0))]], [s * .1, -.05, .03]);
  }
  const cross = (y, z, w) => [[board(V(-w + .014, y, z), V(w - .014, y, z), .0095, .0255, .004, V(0, 0, 1))], [board(V(-w - .008, y, z), V(-w + .03, y, z), .005, .0165, .001, V(0, 0, 1))], [board(V(w - .03, y, z), V(w + .008, y, z), .005, .0165, .001, V(0, 0, 1))]];
  part("railF", cross(.396, .2145, .2285), [0, -.05, .16]);
  part("railB", cross(.396, -.193, .212), [0, -.08, -.16]);
  const across = (y, w, hz) => Array.from({ length: 9 }, (_, i) => { const x = -w + i / 8 * 2 * w; return V(x, y, zBack(y) + bow(x) * hz); });
  const up = V(0, Math.cos(BACK.rake), -Math.sin(BACK.rake));
  part("low", [[sweep(across(.603, .221, 1), () => [.0135, .0095, .005], { side: up, segs: 40 })]], [0, -.11, -.02]);
  part("crest", [[sweep(across(.79, .262, 1), t => { const k = Math.sin(Math.PI * Math.min(1, Math.max(0, t))) ** .5; return [.018 + .009 * k, .011, .0095]; }, { side: up, segs: 60, round: .009 })]], [0, .17, -.02]);
  for (let i = 0; i < 3; i++) {
    const { g, mid } = stroke(i, hs, .013, .0022), x = mid.x, y = .6975 + mid.y * Math.cos(BACK.rake), o = new THREE.Group(); o.add(mesh(g, wood));
    o.position.set(x, y, zBack(y) + bow(x)); o.rotation.set(-BACK.rake, Math.atan(.072 * x / .225 / .225) * -1, 0, "XYZ");
    parts["stroke" + i] = { o, home: o.position.clone(), ex: V(0, 0, 0), rot: [0, 0, 0], q: o.quaternion.clone() }; root.add(o);
  }
  const plan = t => { const [x, z] = superE(1, 1, 7)(t); return [x * (.224 + z * .024), z * .212 + .017]; };
  part("pad", [[cushion(plan, .03, .016).translate(0, .4235, 0), fabric], [piping(plan, .4235 + .017), fabric]], [0, .3, .05]);
  return { root, parts, size: { w: .52, h: .81, d: .5 } };
}

/* ================= 2. Slant Table ================= */
export function table(wood) {
  const root = new THREE.Group(), H = .74, th = .036;
  root.add(mesh(slab(superE(1.1, .48, 5), [[.05, H - th, .001], [.05, H - th, .9], [.05, H - th], [.046, H - th + .001], [.012, H - .015], [.006, H - .011], [.002, H - .007], [0, H - .004], [.001, H - .0015], [.004, H], [.01, H], [.02, H, .8], [.02, H, .001]], 220), wood));
  const s = (H - th + .004) / 209;
  for (let i = 0; i < 3; i++) { const { g, mid } = stroke(i, s * .98, .3, .008); g.scale(.74, 1, 1); root.add(mesh(g, wood, mid.x * .74, (H - th) / 2 + mid.y * 1.0, 0)); }
  return { root, size: { w: 2.2, h: .74, d: .96 } };
}

/* ================= 3. Lean Lounge Chair ================= */
export function lounge(wood, fabric) {
  const root = new THREE.Group(), add = (g, m = wood) => { const o = mesh(g, m); root.add(o); return o; };
  for (const s of [-1, 1]) {
    const x = s * .335;
    add(sweep([V(x + s * .012, 0, .36), V(x, .3, .31), V(x, .535, .285)], t => { const r = .0135 + .008 * Math.min(1, t * 1.3); return [r, r * 1.08, null]; }));
    add(sweep([V(x + s * .012, 0, -.4), V(x, .24, -.31), V(x, .515, -.25)], t => { const r = .0135 + .008 * Math.min(1, t * 1.3); return [r, r * 1.08, null]; }));
    add(sweep([V(x - s * .005, .548, .4), V(x, .556, .28), V(x + s * .012, .548, .02), V(x + s * .004, .528, -.2), V(x - s * .018, .518, -.34)], t => { const k = Math.sin(Math.PI * Math.min(1, t * .85 + .12)) ** .7; return [.017 + .02 * k, .0105, .009]; }, { side: V(1, 0, 0), segs: 60, round: .009 })); // arm
    add(board(V(x, .285, .315), V(x, .225, -.315), .0105, .029, .005, V(1, 0, 0)));
    add(sweep([V(s * .27, .19, -.2), V(s * .27, .5, -.315), V(s * .262, .8, -.45)], () => [.0105, .017, .006], { side: V(1, 0, 0) }));
  }
  add(board(V(-.33, .283, .29), V(.33, .283, .29), .0105, .029, .005, V(0, 0, 1)));
  add(board(V(-.33, .228, -.275), V(.33, .228, -.275), .0105, .029, .005, V(0, 0, 1)));
  const up = V(0, .91, -.41).normalize();
  add(sweep([V(-.3, .8, -.44), V(-.15, .808, -.462), V(0, .81, -.468), V(.15, .808, -.462), V(.3, .8, -.44)], () => [.026, .011, .0095], { side: up, segs: 40, round: .009 }));
  for (const y of [.38, .5, .62]) add(board(V(-.265, y, -.27 - (y - .38) * .41), V(.265, y, -.27 - (y - .38) * .41), .017, .006, .004, up));
  const so = superE(.292, .3, 7), bo = superE(.288, .255, 6), pipe = (c, o, y) => { const m = mesh(piping(o, y, .0042), fabric); c.add(m); };
  const seat = add(cushion(so, .105, .028), fabric); pipe(seat, so, .062);
  seat.rotation.x = -.09; seat.position.set(0, .285, .03);
  const back = add(cushion(bo, .09, .04), fabric); pipe(back, bo, .053); back.position.set(0, .625, -.355); back.rotation.x = Math.PI / 2 - .4;
  return { root, size: { w: .74, h: .84, d: .86 } };
}

/* ================= 4. Bevel Sideboard ================= */
function clip(poly, x0, x1, y0, y1) {
  for (const [ax, v, sg] of [[0, x0, 1], [0, x1, -1], [1, y0, 1], [1, y1, -1]]) { const out = []; poly.forEach((p, i) => { const q = poly[(i + 1) % poly.length], a = (p[ax] - v) * sg, b = (q[ax] - v) * sg; if (a >= 0) out.push(p); if (a * b < 0) { const t = a / (a - b); out.push([p[0] + (q[0] - p[0]) * t, p[1] + (q[1] - p[1]) * t]); } }); poly = out; if (!poly.length) return poly; } return poly;
}
export function sideboard(wood) {
  const root = new THREE.Group(), doors = [], add = (g, m = wood, p = root) => { const o = mesh(g, m); p.add(o); return o; };
  const W = 1.74, D = .44, y0 = .19, y1 = .75, t = .011, hw = W / 2;
  const X = V(0, 0, 1);
  add(board(V(-hw, y1 - t, 0), V(hw, y1 - t, 0), D / 2, t, .004, X)); add(board(V(-hw, y0 + t, 0), V(hw, y0 + t, 0), D / 2, t, .004, X));
  for (const s of [-1, 1]) add(board(V(s * (hw - t), y0 + .002, 0), V(s * (hw - t), y1 - .002, 0), D / 2, t, .004, X));
  const iw = W - 4 * t, dw = iw / 3;
  for (const s of [-.5, .5]) add(board(V(s * dw, y0 + 2 * t, -.012), V(s * dw, y1 - 2 * t, -.012), D / 2 - .03, .008, .002, X));
  add(board(V(-hw + .01, (y0 + y1) / 2, -D / 2 + .012), V(hw - .01, (y0 + y1) / 2, -D / 2 + .012), (y1 - y0) / 2 - .012, .005, .001, V(0, 1, 0)));
  add(board(V(-hw + .02, .47, -.03), V(hw - .02, .47, -.03), D / 2 - .06, .008, .002, X));
  for (const sx of [-1, 1]) for (const sz of [-1, 1]) add(sweep([V(sx * (hw - .15), y0 + .004, sz * .15), V(sx * (hw - .09), 0, sz * .19)], q => { const r = .021 - .009 * q; return [r, r, null]; }));
  const h = y1 - y0 - 4 * t - .006, sl = .456 / .89;
  for (let i = 0; i < 3; i++) {
    const g = new THREE.Group(), left = i < 2, cx = (i - 1) * dw, w = dw - .005; g.position.set(cx + (left ? -w / 2 : w / 2), (y0 + y1) / 2, D / 2 - .021);
    const inner = new THREE.Group(); inner.position.x = left ? w / 2 : -w / 2; g.add(inner);
    add(board(V(0, -h / 2, 0), V(0, h / 2, 0), w / 2, .007, .001), wood, inner);
    const pitch = .0268, bw = .0185;
    for (let k = -30; k < 30; k++) {
      const x = k * pitch, d = sl * h / 2, P = clip([[x - d, h / 2], [x + bw - d, h / 2], [x + bw + d, -h / 2], [x + d, -h / 2]], -w / 2 + .001, w / 2 - .001, -h / 2, h / 2);
      if (P.length < 3) continue; const ar = Math.abs(P.reduce((s, p, i) => { const q = P[(i + 1) % P.length]; return s + p[0] * q[1] - q[0] * p[1]; }, 0) / 2); if (ar < 2e-4) continue;
      const b = .003; let e = new THREE.ExtrudeGeometry(new THREE.Shape(P.map(p => new THREE.Vector2(...p))), { depth: .006, bevelEnabled: true, bevelSize: b, bevelOffset: -b, bevelThickness: b, bevelSegments: 3 }); e.deleteAttribute("uv"); e = toCreasedNormals(e, .7); e.translate(0, 0, .007);
      const off = boardOffset(), A = e.attributes.position, q = new Float32Array(A.count * 3); for (let n = 0; n < A.count; n++) { const X = A.getX(n), Y = A.getY(n); q[n * 3] = X * .89 + Y * .456 + off[0]; q[n * 3 + 1] = X * .456 - Y * .89 + off[1]; q[n * 3 + 2] = A.getZ(n) + off[2]; }
      e.setAttribute("gpos", new THREE.BufferAttribute(q, 3)); add(e, wood, inner);
    }
    g.userData.dir = left ? -1 : 1; doors.push(g); root.add(g);
  }
  // a few ceramics, so the open cabinet and top are not empty
  const cer = c => new THREE.MeshPhysicalMaterial({ color: c, roughness: .55, side: THREE.DoubleSide }), lathe = (p, c, x, y, z) => { const o = mesh(new THREE.LatheGeometry(new THREE.SplineCurve(p.map(q => new THREE.Vector2(...q))).getPoints(48), 72), cer(c), x, y, z); root.add(o); };
  const vase = [[.0, 0], [.045, .0], [.078, .06], [.082, .12], [.05, .2], [.021, .245], [.022, .29], [.028, .302], [.022, .3]], bowl = [[0, 0], [.04, 0], [.075, .02], [.115, .062], [.111, .062], [.07, .025], [0, .012]];
  lathe(vase, "#e9e0d2", -.56, y1, -.02); lathe(vase.map(([a, b]) => [a * .72, b * .62]), "#5b131c", -.38, y1, .05); lathe(bowl.map(([a, b]) => [a * 1.25, b * 1.2]), "#e9e0d2", .5, y1, 0);
  for (let k = 0; k < 3; k++) lathe(bowl, "#ded3c2", -.02, .478 + k * .016, -.02);
  lathe(vase.map(([a, b]) => [a * .8, b * .6]), "#5b131c", .58, .212, 0); lathe(bowl, "#e9e0d2", -.6, .212, 0); lathe(vase.map(([a, b]) => [a * .6, b * .55]), "#ded3c2", -.5, .478, -.03);
  return { root, doors, size: { w: W, h: y1, d: D } };
}
