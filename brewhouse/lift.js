// The desk in the office on the third floor stands on telescoping legs: it goes up and down with everything on it, and the chair rolls out of the way.
// The building is one baked model, so what belongs to the desk and to the chair is found by where it stands, and drawn separately from then on.
import * as THREE from 'three';
import { panel, INK } from './panel.js';
import { memory } from './link.js';
const BUILT = .765, LOW = .62, HIGH = 1.28, UP = .92, SPEED = .11, INCH = .0254, BACK = .9;   // metres: the height it was modelled at, how far it goes, from where on you stand at it, how fast, and how far the chair rolls back
const clamp = THREE.MathUtils.clamp, smooth = THREE.MathUtils.smoothstep, X = 6.2, Y = 5;

// The things in a mesh that lie inside a box, as a mesh of their own. Both draw from the same points, so the lamps go on lighting them as before
function part(m, box, keep = () => true) {
  const g = m.geometry, p = g.attributes.position.array, idx = g.index.array, n = p.length / 3, up = new Int32Array(n).map((_, i) => i), top = i => { while (up[i] !== i) i = up[i] = up[up[i]]; return i; }, at = new Map(), b = new Map(), v = new THREE.Vector3(); let some = false;
  for (let i = 0; i < n; i++) if (box.containsPoint(v.fromArray(p, i * 3))) { some = true; break; } if (!some) return null;
  for (let i = 0; i < n; i++) { const k = `${Math.round(p[i * 3] * 2e3)},${Math.round(p[i * 3 + 1] * 2e3)},${Math.round(p[i * 3 + 2] * 2e3)}`; if (at.has(k)) up[top(i)] = top(at.get(k)); else at.set(k, i); }
  for (let i = 0; i < idx.length; i += 3) { up[top(idx[i])] = top(idx[i + 1]); up[top(idx[i + 1])] = top(idx[i + 2]); }
  for (let i = 0; i < n; i++) { const r = top(i); if (!b.has(r)) b.set(r, new THREE.Box3()); b.get(r).expandByPoint(v.fromArray(p, i * 3)); }
  const mine = new Set([...b].filter(([, q]) => box.containsBox(q)).map(([r]) => r)); if (!mine.size) return null; const stay = [], go = [];
  for (let i = 0; i < idx.length; i += 3) { const r = top(idx[i]); if (!mine.has(r)) stay.push(idx[i], idx[i + 1], idx[i + 2]); else if (keep(b.get(r))) go.push(idx[i], idx[i + 1], idx[i + 2]); }
  const make = list => { const q = new THREE.BufferGeometry(); for (const k in g.attributes) q.setAttribute(k, g.attributes[k]); q.setIndex(new THREE.BufferAttribute(new idx.constructor(list), 1)); return q; }, moved = new THREE.Mesh(make(go), m.material); moved.geometry.computeBoundingSphere(); moved.geometry.boundingSphere.radius = 1.7; moved.geometry.boundingSphere.center.set(X, box.min.y + .7, -Y + .4);
  moved.name = m.name + ' moving'; moved.renderOrder = m.renderOrder; Object.assign(moved.userData, m.userData); const all = m.geometry; m.geometry = make(stay); m.geometry.boundingSphere = all.boundingSphere?.clone() ?? null; return moved;
}

// h: { group, floor: its height, photos, seat, hots, grid, blocks: [walls, tops] per state of the floor, surface, hum(seconds), moved(), changed(), still, sit(up) }
export function lift(h) {
  const Z = h.floor, desk = new THREE.Group(), chair = new THREE.Group(), saved = memory('office-desk'), box = (x0, x1, y0, y1, top) => new THREE.Box3(new THREE.Vector3(x0, Z - .06, -y1), new THREE.Vector3(x1, Z + top, -y0));
  const [a, b, c] = saved.get().split(',').map(Number), sizes = { sit: a >= LOW && a < UP ? a : BUILT, stand: b >= UP && b <= HIGH ? b : 1.1 };
  let at = c ? sizes.stand : sizes.sit, to = at, note = '', probe = null, rolled = null;
  for (const m of [...h.group.children]) if (m.isMesh && m.geometry.index) {
    const onDesk = part(m, box(4.7, 7.7, 4.38, 5.65, 1.7), q => q.min.y > Z + .3); if (onDesk?.geometry.index.count) desk.add(onDesk);   // its old legs are left out
    if (m.name.includes('chair.arm-classic')) { const q = part(m, box(5.4, 7, 3.2, 4.6, 1.3)); if (q) { chair.add(q); h.photos.push(q); } }
  }
  // the new legs: a foot and an outer tube that stay, a middle one that goes half as far, and an inner one under the top
  const steel = h.surface({ color: '#2f2b28', rough: .42 }), bar = (w, d, t, x, y, z, g) => { const m = new THREE.Mesh(new THREE.BoxGeometry(w, t, d), steel); m.position.set(X + x, Z + z + t / 2, -(Y + y)); g.add(m); return m; }, legs = new THREE.Group(), middle = new THREE.Group();
  for (const s of [-1, 1]) { bar(.075, .72, .035, s * 1.02, -.02, 0, legs); bar(.1, .07, .465, s * 1.02, -.02, .035, legs); bar(.082, .054, .46, s * 1.02, -.02, .05, middle); bar(.064, .04, .46, s * 1.02, -.02, BUILT - .075 - .46, desk); bar(.09, .6, .025, s * 1.02, -.02, BUILT - .1, desk); } bar(1.96, .06, .045, 0, .1, BUILT - .122, desk);
  h.group.add(desk, chair, legs, middle);
  // the buttons, on the right-hand side of the top
  const ui = panel(900, 330), W = .29, H = W * 330 / 900, pad = new THREE.Mesh(new THREE.PlaneGeometry(W, H), new THREE.MeshBasicMaterial({ map: ui.map })), foot = new THREE.Mesh(new THREE.BoxGeometry(W + .014, H + .014, .014).translate(0, 0, -.0085), steel); pad.add(foot); pad.position.set(X + .74, Z + BUILT + .045, -(Y - .33)); pad.rotation.x = -.95; pad.userData = { rows: ui.rows, size: [W, H] }; desk.add(pad);
  const inches = v => `${(v / INCH).toFixed(1)} in`, isUp = () => to >= UP;
  function draw() {
    ui.clear(INK.deep); const y = 24, t = 168; ui.button('Sit', 24, y, 220, t, () => go('sit'), { on: !isUp(), size: 66 }); ui.button('Stand', 260, y, 250, t, () => go('stand'), { on: isUp(), size: 66 });
    for (const [i, s] of [[0, -1], [1, 1]]) { const x = 526 + i * 181; ui.button('', x, y, 169, t, () => nudge(s)); ui.g.fillStyle = INK.cream; ui.g.beginPath(); ui.g.moveTo(x + 84, y + 84 - s * 34); ui.g.lineTo(x + 84 - 40, y + 84 + s * 26); ui.g.lineTo(x + 84 + 40, y + 84 + s * 26); ui.g.fill(); }
    if (note) ui.text(note, 24, 276, { size: 44, weight: 700, color: INK.gold, max: 852 }); else { ui.text(inches(to), 24, 278, { size: 56 }); if (h.canMatch()) ui.button(probe ? 'Stop' : 'Match my real desk', 400, 212, 476, 98, match, { size: 46 }); } ui.done();
  }
  const keep = () => saved.set([sizes.sit, sizes.stand].map(v => v.toFixed(4)).join() + ',' + +isUp());
  function aim(v) { const was = isUp(); to = clamp(v, LOW, HIGH); if (Math.abs(to - at) > .004) { if (h.still) at = to; else h.hum(Math.abs(to - at) / SPEED); } if (was !== isUp()) h.sit(isUp()); pose(); draw(); h.changed(); }
  function go(k) { note = ''; probe = null; aim(sizes[k]); keep(); }
  function nudge(s) { note = ''; probe = null; const v = clamp(Math.round((to + s * INCH) / INCH * 2) / 2 * INCH, LOW, HIGH); sizes[v >= UP ? 'stand' : 'sit'] = v; aim(v); keep(); }
  // Your real desk: rest a hand or a controller on it, hold still for a moment, and this one comes to that height
  function match() { if (probe) { probe = null; note = ''; draw(); return; } probe = { t: 0, still: 0, y: null }; note = 'Rest a hand on your real desk\u2026'; draw(); }
  function feel(dt) {
    if (!probe) return; probe.t += dt; if (probe.done) { if (probe.t > 3) { probe = null; note = ''; draw(); } return; } if (!h.canMatch() || probe.t > 20) { probe = { done: true, t: 0 }; note = 'No hand on a desk found. Try again.'; draw(); return; } if (probe.t < 1.5) return;
    const y = h.lowestHand(); if (y === null || y < Z + .5 || y > Z + 1.35 || probe.y === null || Math.abs(y - probe.y) > .008) { probe.y = y; probe.still = 0; return; } if ((probe.still += dt) < 1.2) return;
    const v = clamp(y - Z, LOW, HIGH); sizes[v >= UP ? 'stand' : 'sit'] = v; probe = { done: true, t: 0 }; note = `Matched: ${inches(v)}`; aim(v); keep(); h.found();
  }
  // where you can walk: the chair takes its place on the floor along
  function roll(away) {
    if (rolled === away) return; const first = rolled === null; rolled = away; h.seat.y = away ? h.seat.home - BACK : h.seat.home; if (first && !away) return;
    const { nx, x0, y0, step } = h.grid, i0 = Math.round((5.4 - x0) / step), i1 = Math.round((7 - x0) / step), j0 = Math.round((3.3 - y0) / step), j1 = Math.round((4.2 - y0) / step), by = Math.round(BACK / step);
    for (const [walk, tall] of h.blocks) for (const [g, free] of [[walk, 3], [tall, 2]]) { const o = h.plain.get(g) || h.plain.set(g, g.slice()).get(g); for (let j = j0 - by; j <= j1; j++) for (let i = i0; i <= i1; i++) g[j * nx + i] = o[j * nx + i]; if (!away) continue; for (let j = j0; j <= j1; j++) for (let i = i0; i <= i1; i++) if (o[j * nx + i] !== free) { g[j * nx + i] = free; g[(j - by) * nx + i] = o[j * nx + i]; } }
  }
  h.plain = new Map(); h.seat.home = h.seat.y; let was = 0;
  function pose() { const d = at - BUILT; for (const q of h.hots) q.box.translate(new THREE.Vector3(0, d - was, 0)); was = d; desk.position.y = d; middle.position.y = (at - LOW) / 2; const k = smooth(at, .8, 1.02); chair.position.z = BACK * k; roll(k > .5); }
  const me = {
    desk, chair, pad, draw, go, match, get up() { return isUp(); }, get height() { return at; }, get target() { return to; }, get moving() { return at !== to; }, get k() { return smooth(at, .8, 1.05); }, sizes, get note() { return note; },
    spot: { x: h.seat.x, y: h.seat.y, z: h.seat.z, l: h.seat.l, yaw: h.seat.yaw, up: true }, follow(v) { if (Number.isFinite(v)) aim(v); },
    tick(dt) { feel(dt); if (at === to) return; const s = SPEED * dt; at = Math.abs(to - at) <= s ? to : at + Math.sign(to - at) * s; pose(); if (at === to) h.moved(); },
  };
  pose(); draw(); return me;
}
