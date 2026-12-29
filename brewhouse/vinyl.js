import * as THREE from 'three';
import { surface } from './lights.js';
import { panel, picture, square, INK } from './panel.js';
import { plex, onPlex, signIn, get, page, art, hasArt } from './plex.js';
// The record player on the third floor and the bin of records beside it, after the listening room in BC's Runaway Anchor VR (src/records.js, src/deck.js).
// Flip through the sleeves, press one, and it goes on the turntable and plays through myStereo. Signed in to Plex, they are your own albums; until then, the house tunes.
const S = .315, LEAN = -.22, ease = t => t * t * (3 - 2 * t), PLATTER = [-9.5, 4.12, 10.0], PIVOT = [-9.62, 4.33, 10.035], TO_MIDDLE = Math.atan2(-.21, .12), REST = TO_MIDDLE + .9, armAt = k => TO_MIDDLE + .61 - .37 * Math.max(0, Math.min(1, k)), STAND = [-9.70, 4.605, 9.895];
export function vinyl({ parent, bin, music, press, v3, click, still }) {
  const paper = (w, h) => { const c = document.createElement('canvas'); c.width = w; c.height = h; return [c, c.getContext('2d')]; }, texture = c => { const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8; return t; };
  const house = music.tunes.slice(), jobs = new Set(), run = (ms, f, done) => { const j = { t: 0, ms: still ? 30 : ms, f, done }; jobs.add(j); return j; };
  // ---- sleeves
  const LOOK = { 'Low Tide': ['#1f4a55', '#e9d9b6', '#c9764a'], Lamplight: ['#5a2a22', '#f0c98a', '#e39a5f'], 'Last Boat': ['#d9c49a', '#24384a', '#a3452e'] }, covers = new Map(), id = m => (m.house ? m.title : String(m.ratingKey));
  function houseCover(g, m, n = 512) {
    const [a, b, c] = LOOK[m.title] || LOOK.Lamplight, k = n / 512; g.save(); g.scale(k, k); g.fillStyle = a; g.fillRect(0, 0, 512, 512); g.fillStyle = b; g.strokeStyle = b; g.lineWidth = 9;
    if (m.title === 'Low Tide') { g.beginPath(); g.arc(330, 190, 88, 0, 7); g.fill(); g.strokeStyle = c; for (let i = 0; i < 6; i++) { g.beginPath(); for (let x = -10; x < 530; x += 10) g.lineTo(x, 290 + i * 26 + Math.sin(x / 48 + i) * 9); g.stroke(); } } else if (m.title === 'Last Boat') { g.beginPath(); g.moveTo(110, 300); g.lineTo(400, 300); g.lineTo(350, 360); g.lineTo(160, 360); g.fill(); g.fillStyle = c; g.beginPath(); g.moveTo(250, 285); g.lineTo(250, 90); g.lineTo(370, 285); g.fill(); g.fillStyle = b; g.fillRect(0, 384, 512, 8); } else { const r = g.createRadialGradient(256, 190, 10, 256, 190, 210); r.addColorStop(0, b); r.addColorStop(1, a); g.fillStyle = r; g.fillRect(0, 0, 512, 420); g.fillStyle = c; g.beginPath(); g.moveTo(196, 160); g.lineTo(316, 160); g.lineTo(366, 270); g.lineTo(146, 270); g.fill(); g.fillRect(250, 270, 12, 120); }
    g.fillStyle = b; g.font = '600 50px "Zilla Slab", serif'; g.textAlign = 'left'; g.fillText(m.title, 34, 474); g.restore();
  }
  const thumb = m => m.thumb || m.parentThumb || m.grandparentThumb;
  function cover(m) {
    const k = id(m); let t = covers.get(k); if (t) { covers.delete(k); covers.set(k, t); return t; } const [c, g] = paper(512, 512); t = texture(c); covers.set(k, t); if (covers.size > 36) { const [old, x] = covers.entries().next().value; covers.delete(old); x.dispose(); }
    if (m.house) { houseCover(g, m); return t; } g.fillStyle = '#33261d'; g.fillRect(0, 0, 512, 512); g.fillStyle = '#f4e9d8'; g.font = '600 46px "Zilla Slab", serif'; fit(g, m.title, 36, 240, 440); g.font = '400 34px "Public Sans", sans-serif'; fit(g, m.parentTitle || '', 36, 292, 440);
    const url = hasArt(thumb(m)) ? art(thumb(m), 512, 512) : null, paint = () => { const i = url && picture(url, paint); if (i) { square(g, i, 0, 0, 512); t.needsUpdate = true; } }; paint(); return t;
  }
  function fit(g, s, x, y, max) { let q = String(s); while (q && g.measureText(q).width > max) q = q.slice(0, -1); g.fillText(q === String(s) ? q : q.trimEnd() + '…', x, y); }
  const face = new THREE.PlaneGeometry(S, S).translate(0, S / 2, .0031), card = new THREE.BoxGeometry(S, S, .006).translate(0, S / 2, 0), edge = surface({ color: '#cfc3ac', rough: .8 });
  function sleeve(m) { const g = new THREE.Group(), f = new THREE.Mesh(face, surface({ map: cover(m || house[0]), rough: .7, k: 1.3 })), b = new THREE.Mesh(card, edge); g.rotation.order = 'YXZ'; g.add(f, b); g.userData = { f }; g.dress = x => { f.material.uniforms.map.value = cover(x); }; return g; }
  // ---- the bin: two bays, each a stack with the front sleeve out in the open
  const [lx, ly] = paper(256, 128); { let r = 5; const rnd = () => (r = r * 16807 % 2147483647) / 2147483647; ly.fillStyle = '#1b1613'; ly.fillRect(0, 0, 256, 128); for (let y = 0; y < 128; y += 4) { ly.fillStyle = ['#d8ccb4', '#8c5a3c', '#3b5563', '#b9a98a', '#6e2f27', '#e3d9c5', '#54603f', '#c08a3e'][rnd() * 8 | 0]; ly.fillRect(rnd() * 5, y, 251, 2.6); } }
  const stripes = surface({ map: texture(lx), rough: .8 }), bays = [0, 1].map(k => {
    const y = bin[1] + (k ? .18 : -.18), at = d => v3(bin[0] + d, y, bin[2]), bay = { at: 0, list: k ? [...house.slice(1), house[0]] : house, total: 0, name: 'House tunes', busy: false }, place = (g, d) => { g.position.copy(at(d)); g.rotation.set(LEAN, Math.PI / 2, 0); parent.add(g); return g; };
    const stack = new THREE.Mesh(new THREE.BoxGeometry(S * .985, S * .97, .17).translate(0, S * .485, -.09), [edge, edge, stripes, edge, edge, edge]); stack.rotation.order = 'YXZ'; place(stack, .095);
    bay.back = place(sleeve(), .103); bay.front = place(sleeve(), .115); bay.item = i => { const n = bay.total || bay.list.length, j = ((i % n) + n) % n; return bay.list[j] || (bay.more?.(j), null); };
    bay.draw = () => { for (const [g, i] of [[bay.front, bay.at], [bay.back, bay.at + 1]]) { const m = bay.item(i); if (m) g.dress(m); } bay.front.rotation.x = LEAN; plate(); };
    bay.flip = d => { if (bay.busy) return; bay.busy = true; click(); if (d < 0) { bay.at--; bay.draw(); bay.front.rotation.x = LEAN + 1.5; } run(360, t => { bay.front.rotation.x = LEAN + 1.5 * ease(d > 0 ? t : 1 - t); }, () => { if (d > 0) bay.at++; bay.busy = false; bay.draw(); }); };
    // press the sleeve itself
    const hit = new THREE.Mesh(new THREE.PlaneGeometry(S, S)); hit.visible = true; hit.material = new THREE.MeshBasicMaterial({ colorWrite: false, depthWrite: false }); hit.position.copy(at(.118 - .16 * Math.sin(.22))).add(new THREE.Vector3(0, .155, 0)); hit.rotation.order = 'YXZ'; hit.rotation.set(LEAN, Math.PI / 2, 0); parent.add(hit); hit.userData = { size: [S, S], rows: [{ left: 0, right: 1, top: 0, bottom: 1, go: () => play(bay) }] }; press(hit); return bay;
  });
  // the plate on the front: what the front sleeve is, and arrows to flip
  const P = panel(1480, 270), plateMesh = new THREE.Mesh(new THREE.PlaneGeometry(.74, .135), new THREE.MeshBasicMaterial({ map: P.map })); plateMesh.rotation.order = 'YXZ'; plateMesh.rotation.set(-.75, Math.PI / 2, 0); plateMesh.position.copy(v3(bin[0] + .262, bin[1], bin[2] + .075)); plateMesh.userData = { rows: P.rows, size: [.74, .135] }; parent.add(plateMesh); press(plateMesh);
  const back = new THREE.Mesh(new THREE.BoxGeometry(.756, .15, .01).translate(0, 0, -.0056), surface({ color: '#c79a4b', metal: true, rough: .3 })); plateMesh.add(back);
  function plate() {
    if (!bays?.[1]) return; P.clear(); bays.forEach((b, k) => { const x = k * 740, m = b.item(b.at); if (k && plex.status !== 'in') { P.button(plex.status === 'out' ? 'Your own records' : 'Look at the screen', x + 24, 28, 692, 120, plex.status === 'out' ? signIn : null, { size: 56 }); P.text('Sign in to Plex, or flip the house tunes', x + 370, 218, { size: 34, weight: 400, align: 'center', color: INK.soft }); return; }
      P.button('', x + 20, 24, 118, 222, () => b.flip(-1), { icon: 'last' }); P.button('', x + 602, 24, 118, 222, () => b.flip(1), { icon: 'next' }); P.text(b.name, x + 370, 66, { size: 34, weight: 400, align: 'center', color: INK.soft }); P.text(m ? m.title : 'Loading…', x + 370, 138, { size: 50, align: 'center', max: 430 }); P.text(m ? (m.house ? m.by : m.parentTitle) : '', x + 370, 198, { size: 38, weight: 400, align: 'center', color: INK.soft, max: 430 }); P.zone(x + 146, 24, 448, 222, () => play(b)); }); P.done();
  }
  // ---- whose records these are
  let asked = 0;
  async function mine() {
    const own = ++asked; try { const lib = ((await get('/library/sections')).Directory || []).find(d => d.type === 'artist'); if (!lib || own !== asked) return;
      await Promise.all([['Most played', 'viewCount:desc'], ['Newest', 'addedAt:desc']].map(async ([name, sort], k) => { const b = bays[k], load = page(`/library/sections/${lib.key}/all`, { type: 9, sort }), got = new Set([0]), r = await load(0, 40); if (own !== asked || !r.items.length) return; const list = r.items.slice(); Object.assign(b, { name, list, total: r.total, at: 0, more: j => { const p = Math.floor(j / 40) * 40; if (got.has(p)) return; got.add(p); load(p, 40).then(q => { if (own !== asked) return; q.items.forEach((x, i) => { list[p + i] = x; }); b.busy || b.draw(); }).catch(() => got.delete(p)); } }); b.draw(); }));
    } catch { /* the house tunes stay in */ }
  }
  let was = ''; onPlex(() => { if (plex.status !== was) { if (plex.status === 'in') mine(); else if (was === 'in') { asked++; bays.forEach((b, k) => { Object.assign(b, { name: 'House tunes', list: k ? [...house.slice(1), house[0]] : house, total: 0, at: 0, more: null }); b.draw(); }); } was = plex.status; } plate(); });
  // ---- the turntable: a record with its own label, and an arm that follows it
  const [dc, dg] = paper(512, 512), dt_ = texture(dc), disc = new THREE.Mesh(new THREE.CircleGeometry(.15, 48).rotateX(-Math.PI / 2), surface({ map: dt_, rough: .35 })); disc.position.copy(v3(...PLATTER)); parent.add(disc);
  function label(m) { const g = dg; g.fillStyle = '#0d0c0c'; g.fillRect(0, 0, 512, 512); for (let r = 96; r < 250; r += 4) { g.strokeStyle = (r / 4 | 0) % 9 === 0 ? '#050505' : r % 8 ? '#1c1a1a' : '#131212'; g.lineWidth = 3; g.beginPath(); g.arc(256, 256, r, 0, 7); g.stroke(); } g.save(); g.beginPath(); g.arc(256, 256, 84, 0, 7); g.clip(); if (m) g.drawImage(cover(m).image, 172, 172, 168, 168); else { g.fillStyle = '#c23b2a'; g.fillRect(172, 172, 168, 168); } g.restore(); g.fillStyle = '#d8d8d8'; g.beginPath(); g.arc(256, 256, 6, 0, 7); g.fill(); dt_.needsUpdate = true; }
  const arm = new THREE.Group(), chrome = surface({ color: '#c9ccce', metal: true, rough: .2 }), rod = new THREE.Mesh(new THREE.CylinderGeometry(.0042, .0042, .2, 10).rotateZ(Math.PI / 2).translate(.1, 0, 0), chrome), head = new THREE.Mesh(new THREE.BoxGeometry(.034, .012, .017).translate(.206, -.006, 0), surface({ color: '#1b1b1c', rough: .5 })), weight = new THREE.Mesh(new THREE.CylinderGeometry(.013, .013, .03, 16).rotateZ(Math.PI / 2).translate(-.034, 0, 0), chrome); arm.add(rod, head, weight); arm.rotation.order = 'YZX'; arm.position.copy(v3(...PIVOT)); arm.rotation.y = REST; parent.add(arm);
  const shown = sleeve(house[0]); shown.position.copy(v3(...STAND)); shown.rotation.set(-.2, Math.PI / 2, 0); parent.add(shown); label(null);
  let on = null, up = 1, speed = 0, waiting = null, flying = null, turn = 0;
  const albumOf = m => (m.house ? m : { ratingKey: m.parentRatingKey || m.ratingKey, title: m.parentTitle || m.title, parentTitle: m.grandparentTitle, thumb: m.parentThumb || m.thumb || m.grandparentThumb });
  function putOn(m) { on = id(m); shown.dress(m); label(m); setTimeout(() => { if (on === id(m)) label(m); }, 900); }   // its picture may still be on its way
  function play(b) {
    const m = b.item(b.at); if (!m || b.busy || flying) return; click(); const g = sleeve(m), a = b.front.position.clone(), z = shown.position.clone(); parent.add(g); g.rotation.set(LEAN, Math.PI / 2, 0); g.position.copy(a); flying = id(m); start(m);
    run(1000, t => { const k = ease(t); g.position.lerpVectors(a, z, k); g.position.y += Math.sin(Math.PI * t) * .28; g.rotation.x = LEAN + (.02) * k; }, () => { g.removeFromParent(); g.userData.f.material.dispose(); flying = null; putOn(m); });
  }
  const start = m => { if (m.house) music.playHouse(m, 'bin'); else music.playAlbum(m, 'bin'); };
  music.ritual = (m, home) => { if (home !== 'office' || !m) return null; return new Promise(ok => { waiting?.(); waiting = ok; }); };   // no sound until the needle is down
  bays.forEach(b => b.draw());
  return { bays, play, arm, disc, get on() { return on; }, plate, tick(dt) {
    for (const j of [...jobs]) { j.t = Math.min(1, j.t + dt * 1000 / j.ms); j.f(j.t); if (j.t === 1) { jobs.delete(j); j.done?.(); } }
    const s = music.home === 'office' ? music.song : null, playing = !!s && music.playing, a = s && albumOf(s); if (a && !flying && on !== id(a)) putOn(a);
    const changing = !!flying, along = playing ? music.along : 0, to = playing && !changing ? armAt(along) : REST, far = Math.abs(to - arm.rotation.y), lifted = far > .012 || to === REST ? 1 : 0; up += Math.sign(lifted - up) * Math.min(Math.abs(lifted - up), dt * 3); if (up > .85 || far < .012) arm.rotation.y += Math.sign(to - arm.rotation.y) * Math.min(far, dt * (still ? 9 : .9)); arm.rotation.z = -.075 + .10 * up;
    if (waiting && playing && !changing && far < .012 && up < .05) { waiting(); waiting = null; } if (waiting && !playing) waiting = null;
    speed += ((playing ? 3.49 : 0) - speed) * Math.min(1, dt * 2.5); turn -= speed * dt; disc.rotation.y = turn;
  } };
}
