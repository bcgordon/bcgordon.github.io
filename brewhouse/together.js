// Working together: up to three people in the building at once. This is the building's side of it: who is where, what they look like, the meeting panel and dialog, and everything that has to be the same for everyone.
// people/people.js does the connecting. Browsers talk straight to each other; nobody is contacted until you press Start or Join.
import * as THREE from 'three';
import { gather, canShare } from './people/people.js';
import * as avatars from './people/avatars.js';
import { customizer } from './people/customizer.js';
import { voices } from './people/voices.js';
import { newCode, tidy, pretty, whole, memory } from './link.js';
import { panel, INK } from './panel.js';
import { friends, nameFrom } from './friends/friends.js'; import { board, friendsOn, doorstep } from './friends/board.js';

export const MOST = 3; const PLACE = 'lifeinthemeadow.com/brewhouse';
const mine = memory('brew-house-room'), myName = memory('brew-house-name'), myLook = memory('brew-house-look'), $ = id => document.getElementById(id);
const { person, known, PLAIN } = avatars;
const cleanName = s => String(s || '').replace(/\s+/g, ' ').trim().slice(0, 24);

// h: what the building lends us. { scene, rig, camera, renderer, me, cab, base(), L, board, stereo, hands, still, chime(in), sendCab(l), acts: { id: () => ... }, states: { key: { get, set } }, screens: [meshes], ui(), aside(list) }
export function together(h) {
  let room = null, busy = false, code = '', note = '', micNote = '', trouble = '', mates = new Map(), last = {}, local = {}, sent = 0, checked = 0, cabWish = null, empty = 0, landed = false, away = null; const sound = voices();
  const ui = panel(900, 620), link = () => `${location.origin}${location.pathname.replace(/index\.html$/, '')}#with=${code}`;
  // how you look: kept in this browser, and told to the others as you change it
  let looking = false; const you = customizer({ avatars, renderer: h.renderer, look: known(myLook.get()) || known(memory('meadows-look').get()), changed: l => { myLook.set(l); room?.set({ look: l }); } }), look = () => you.look; if (myLook.get() !== you.look) myLook.set(you.look);
  you.onChange(() => { if (looking) draw(); portrait(); });
  const own = () => { let c = mine.get(); if (!whole(c)) { c = newCode(); mine.set(c); } return c; };

  // ---------- friends you have met before, here or in any of the other places on lifeinthemeadow.com (friends/). They ring, and you let them in
  if (!myName.get()) myName.set(nameFrom('brew-house-name'));
  const F = friends({ salt: 'own your media hq', app: 'in the building', name: () => myName.get(), room: () => room, code: () => code, full: () => !!room && mates.size + 1 >= MOST, changed: () => { draw(); h.ui(); }, rang() { h.chime(true); if (!h.renderer.xr.isPresenting && $('together').hidden) show(); },
    async host() { if (!room) { while (busy) await new Promise(ok => setTimeout(ok, 100)); await join(newCode()); } return code; }, async come(c) { const t = tidy(c); if (!whole(t)) return; if (room) leave(); await join(t); } });
  let show = () => {}, drawFriends = () => {}; const B = board(ui, F, { ink: INK, long: 8, title: 'Work together', words: `Up to ${MOST} people here at once: see each other, talk, and share the screen, the lights and the music.`, start: ['Start a meeting', () => join()], join: c => join(c), name: () => myName.get(), rename: s => { myName.set(cleanName(s)); const i = $('myname'); if (i && document.activeElement !== i) i.value = myName.get(); }, look: () => { looking = true; draw(); }, note: () => note, draw: () => draw() });

  // ---------- coming and going
  async function join(with_ = own(), name = myName.get()) {
    if (room || busy) return; busy = true; code = tidy(with_); note = 'Connecting\u2026'; trouble = micNote = ''; F.hush(); landed = false; last = {}; local = {}; for (const k in h.states) local[k] = JSON.stringify(h.states[k].get()); draw();
    try {
      const shared = { screen: { kind: 'board', n: 0 }, cab: null, ...Object.fromEntries(Object.keys(h.states).map(k => [k, null])) };
      const r = await gather({ site: 'own-your-media-hq', code, max: MOST, kind: 'person', name: cleanName(name) || 'Guest', shared, on: { people, pose, gone, voice: hear, said, shared: changed, picture, slide, turn: s => h.board.step(s), full, trouble: (c, t) => { if (/turn|handshake|peer|link|connect/i.test(c)) note = 'Someone is here, but your two networks won\u2019t connect.'; console.warn(c, t); draw(); } } });
      await r.ready; if (r.left) return; room = r; room.set({ look: look(), vr: h.renderer.xr.isPresenting }); note = ''; people(room.people()); talk(true); h.ui();
    } catch (e) { console.warn(e); note = 'Could not connect. Check the internet and try again.'; room = null; } finally { busy = false; draw(); }
  }
  function leave(why = '') { const r = room; room = null; if (r && !r.left) r.leave(); for (const id of [...mates.keys()]) gone(id, true); for (const p of pics) p.g.visible = false; picture(null); for (const id of [...mates.keys()]) sound.drop(id); h.board.theirs = null; note = why; draw(); h.ui(); }
  function full() { leave(); note = `That room already has ${MOST} people.`; busy = false; draw(); }
  async function talk(on) { if (!room) return; micNote = ''; try { await room.talk(on); } catch { micNote = 'Your microphone is off, so you can listen but not talk.'; } draw(); }

  // ---------- the others
  function people(list) {
    if (!room) return; const here = list.filter(p => p.kind === 'person'); let fresh = false;
    for (const p of here) { let m = mates.get(p.id); if (!m) { m = { id: p.id, pose: null, body: null, tag: null, name: '' }; mates.set(p.id, m); fresh = true; h.chime(true); } const nm = cleanName(p.name) || 'Guest', lk = known(p.look) || PLAIN; if (m.name !== nm || m.muted !== p.muted) { m.name = nm; m.muted = p.muted; tag(m); } m.sharing = p.sharing; if (p.look && m.look !== lk) dress(m, lk); }
    for (const id of [...mates.keys()]) if (!here.some(p => p.id === id)) gone(id);
    if (fresh && here.every(p => p.joined > room.card.joined)) { for (const k in h.states) room.put(k, h.states[k].get()); room.put('cab', { to: h.cab.to, k: Date.now() }); if ((room.get('screen')?.kind ?? 'board') === 'board') h.board.tell(); }   // whoever was here first brings a newcomer up to date
    const lost = () => { const s = room?.get('screen'); return s?.by && s.by !== room.me && !room.people().some(p => p.id === s.by) ? s.by : ''; };   // whoever was showing something has gone
    if (lost() && !empty) empty = setTimeout(() => { empty = 0; const by = lost(); if (by) room.put('screen', { kind: 'board', n: 0, at: 0, gone: by }); }, 4000);
    draw(); h.ui();
  }
  async function dress(m, lk) { m.look = lk; let b; try { b = await person(lk, h.light(h.me.l)); } catch (e) { console.warn(e); return; } if (mates.get(m.id) !== m || m.look !== lk) { b.dispose(); return; } m.body?.dispose(); m.body = b; m.light = undefined; b.group.visible = false; h.scene.add(b.group); }
  function tag(m) {
    if (!m.tag) { const c = document.createElement('canvas'); c.width = 512; c.height = 96; const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; m.tag = new THREE.Sprite(new THREE.SpriteMaterial({ map: t, transparent: true, depthWrite: false, toneMapped: false })); m.tag.scale.set(.48, .09, 1); m.tag.renderOrder = 9; m.tag.visible = false; h.scene.add(m.tag); }
    const t = m.tag.material.map, c = t.image.getContext('2d'); c.clearRect(0, 0, 512, 96); c.font = '700 46px "Public Sans", sans-serif'; const s = m.name + (m.muted ? '  \u00b7 muted' : ''), w = Math.min(500, c.measureText(s).width + 48); c.fillStyle = 'rgba(35,26,20,.82)'; c.beginPath(); c.roundRect(256 - w / 2, 10, w, 76, 38); c.fill(); c.fillStyle = m.muted ? '#c4b5a2' : '#f4e9d8'; c.textAlign = 'center'; c.textBaseline = 'middle'; c.fillText(s, 256, 50, 456); t.needsUpdate = true;
  }
  function gone(id, quiet) { const m = mates.get(id); if (!m) return; mates.delete(id); m.body?.dispose(); sound.drop(id); if (m.tag) { m.tag.removeFromParent(); m.tag.material.map.dispose(); m.tag.material.dispose(); } if (!quiet) { h.chime(false); draw(); h.ui(); } }
  const hear = (id, stream) => sound.add(id, stream), link_ = id => Object.values(room?.room.getPeers() || {}).find(p => p.userId === id)?.connection;
  // a pose: which way of being here (1 in the elevator, 2 headset, 4 right hand, 8 left hand, 16 right closed, 32 left closed), the floor, then seven numbers for the eyes and for each hand
  const P = new Float32Array(23), V = new THREE.Vector3(), Q = new THREE.Quaternion(), M = new THREE.Matrix4(), S = new THREE.Vector3();
  function pose(id, d) { const m = mates.get(id); if (!m || d.length !== 23 || !d.every(Number.isFinite)) return; m.pose = d; m.heard = performance.now(); if (!landed) { landed = true; apart(m); } }
  const place = m => { const d = m.pose, lift = d[0] & 1 ? h.cab.y : 0, seven = i => [d[i], d[i + 1] + lift, d[i + 2], d[i + 3], d[i + 4], d[i + 5], d[i + 6]]; return { h: seven(2), f: d[1] + lift, r: d[0] & 4 ? [...seven(9), d[0] & 16] : null, l: d[0] & 8 ? [...seven(16), d[0] & 32] : null }; };
  function apart(m) { const p = place(m).h, x = h.eyes(V).x, z = V.z; if (Math.hypot(p[0] - x, p[2] - z) < .8 && Math.abs(p[1] - V.y) < 1) h.aside([[p[0] + 1, -p[2]], [p[0] - 1, -p[2]], [p[0], -p[2] - 1.1], [p[0], -p[2] + 1.1]]); }   // don't stand in each other
  function send(now) {
    if (now - sent < 66) return; sent = now; const vr = h.renderer.xr.isPresenting, lift = h.me.inCab ? h.cab.y : 0; let flags = +!!h.me.inCab + 2 * vr; h.camera.getWorldPosition(V); h.camera.getWorldQuaternion(Q); P.fill(0); P.set([V.x, V.y - lift, V.z, Q.x, Q.y, Q.z, Q.w], 2); P[1] = h.floor() - lift;
    const frame = vr && h.renderer.xr.getFrame(), space = vr && h.renderer.xr.getReferenceSpace(); if (frame) for (const { src } of h.hands) { const i = src?.handedness === 'left' ? 1 : src?.handedness === 'right' ? 0 : -1, g = i >= 0 && src.gripSpace && frame.getPose(src.gripSpace, space); if (!g) continue; M.fromArray(g.transform.matrix).premultiply(h.rig.matrixWorld).decompose(V, Q, S); P.set([V.x, V.y - lift, V.z, Q.x, Q.y, Q.z, Q.w], 9 + i * 7); flags |= 4 << i; if (src.gamepad?.buttons.some((b, k) => k < 2 && b.pressed)) flags |= 16 << i; }
    P[0] = flags; room.pose(P);
  }

  // ---------- what is the same for everyone. A change here is told to the others, and a change there is made here.
  function changed(k, v) {
    if (v === null || v === undefined) return; if (k === 'cab') { if (v.by !== room?.me) cabWish = v.to; return; } if (k === 'screen') { h.board.shown(v, v.by === room?.me); draw(); return; }
    if (!h.states[k]) return; last[k] = JSON.stringify(v); if (last[k] !== JSON.stringify(h.states[k].get())) h.states[k].set(v); local[k] = JSON.stringify(h.states[k].get());
  }
  function check() { for (const k in h.states) { const v = h.states[k].get(); if (v === undefined) continue; const s = JSON.stringify(v), key = h.states[k].same ? h.states[k].same(v) : s, was = local[k + '='] ?? local[k]; if (key === was) { local[k + '='] = key; continue; } local[k + '='] = key; local[k] = s; const theirs = last[k] && (h.states[k].same ? h.states[k].same(JSON.parse(last[k])) : last[k]); if (key !== theirs) { last[k] = s; room.put(k, v); } } }
  const said = (type, id, from) => { if (type === 'mate') { F.told(id, from); return; } if (type === 'act' && Object.hasOwn(h.acts, id)) h.acts[id](); }, acted = id => { if (room && Object.hasOwn(h.acts, id)) room.say('act', id); }, called = l => { if (room) room.put('cab', { to: l, k: Date.now(), by: room.me }); };

  // ---------- one shared picture, on the big screens
  const video = Object.assign(document.createElement('video'), { autoplay: true, playsInline: true, muted: true }), film = new THREE.VideoTexture(video); film.colorSpace = THREE.SRGBColorSpace; film.generateMipmaps = true; film.minFilter = THREE.LinearMipmapLinearFilter; film.anisotropy = 4;
  const shine = new THREE.MeshBasicMaterial({ map: film, toneMapped: false }), black = new THREE.MeshBasicMaterial({ color: '#0b0a09' }), pics = h.screens.map(s => { const g = new THREE.Group(), { width: w, height: hh } = s.geometry.parameters, back = new THREE.Mesh(new THREE.PlaneGeometry(w, hh), black), pic = new THREE.Mesh(new THREE.PlaneGeometry(1, 1), shine); g.visible = false; back.position.z = .006; pic.position.z = .009; g.add(back, pic); g.visible = false; s.add(g); return { g, pic, w, h: hh }; });
  function picture(stream, own_) { if (video.srcObject !== stream) { video.srcObject = stream; if (stream) video.play().catch(() => {}); } away = stream && !own_ ? stream : null; if (stream && h.mac.status === 'asking') h.mac.putAway(); fit(); h.ui(); draw(); }
  const fit = () => { const a = video.videoWidth / video.videoHeight || 1.6; for (const p of pics) { const s = Math.min(p.w / a, p.h); p.pic.scale.set(s * a, s, 1); } }; video.addEventListener('resize', fit);
  async function share() { if (!room) return; if (room.sharing) { room.unshare(); draw(); h.ui(); return; } try { await room.share(); } catch (e) { if (e.name !== 'NotAllowedError') console.warn(e); } draw(); h.ui(); }
  const slide = blob => createImageBitmap(blob).then(i => h.board.lent(i)).catch(() => {});

  // ---------- every frame
  const ears = { p: new THREE.Vector3(), ahead: new THREE.Vector3(), up: new THREE.Vector3() };
  const step = doorstep(THREE, h, ui, F);   // somebody rings while you are in a headset
  function tick(dt, now) {
    step.tick(); if (!room) return; if (cabWish !== null && h.cab.phase === 'open') { const l = cabWish; cabWish = null; if (h.cab.l !== l) h.sendCab(l); }
    send(now); if (now - checked > 200) { checked = now; check(); }
    h.camera.getWorldPosition(ears.p); h.camera.getWorldQuaternion(Q); ears.ahead.set(0, 0, -1).applyQuaternion(Q); ears.up.set(0, 1, 0).applyQuaternion(Q); const vr = h.renderer.xr.isPresenting; if (room.card.vr !== vr) room.set({ vr });
    pics.forEach((p, i) => { p.g.visible = !!video.srcObject && h.me.l === i + 1; });   // only where you can see it: every new frame costs the headset something
    if (away) { video.muted = false; video.volume = h.nearScreen() ? .9 : .08; } else video.muted = true;
    const heads = new Map(); for (const m of mates.values()) {
      const on = m.pose && now - m.heard < 15000, p = on && place(m); if (m.body) { m.body.group.visible = !!on; if (on) { const e = h.light(h.level(p.f)); if (m.light !== e) { m.light = e; m.body.env(e); } } if (on) m.body.follow(p, dt, { tone: h.tone(p.h[1]), loud: m.muted ? 0 : sound.loud(m.id, link_(m.id)), asleep: now - m.heard > 4000 }); }
      if (m.tag) { m.tag.visible = !!on; if (on) { const at = m.body ? m.body.head.position : V.fromArray(p.h); m.tag.position.set(at.x, at.y + .3, at.z); const d = Math.max(1, m.tag.position.distanceTo(ears.p) / 3.2); m.tag.scale.set(.48 * d, .09 * d, 1); } }
      if (p) heads.set(m.id, { x: p.h[0], y: p.h[1], z: p.h[2] });
    }
    sound.place(heads, ears, vr);
  }
  const near = (x, y, l) => [...mates.values()].some(m => { if (!m.pose) return false; const p = place(m); return Math.hypot(p.h[0] - x, -p.h[2] - y) < .45 && Math.abs(p.f - l) < 1.4; });   // somebody already sits there

  // ---------- the panel on the wall, on every floor
  function draw() {
    const p = ui; p.clear(); if (looking) { you.paint(p.g, p.W, p.H, p.zone, { done: () => { looking = false; draw(); } }); p.done(); page(); return; } const line = (s, y, o = {}) => p.text(s, 40, y, { size: 32, weight: 500, color: INK.soft, max: 820, ...o });
    if (busy && !F.knock) { p.text('Connecting\u2026', 450, 300, { size: 54, weight: 900, align: 'center' }); p.done(); page(); return; }
    if (B.draw(!!room)) { p.done(); page(); return; }
    {
      p.text(`Meeting code  ${pretty(code)}`, 40, 78, { size: 48, weight: 900, color: INK.gold, max: 820 }); line(`Others open ${PLACE} and press Meet.`, 126, { size: 29 });
      const list = [{ name: `${room.card.name} (you)`, muted: room.card.muted }, ...mates.values()]; for (let i = 0; i < MOST; i++) { const m = list[i], y = 156 + i * 80; p.box(40, y, 820, 70, m ? INK.lift : INK.deep, 14); p.text(m ? m.name : 'Empty place', 66, y + 48, { size: 36, weight: m ? 700 : 400, color: m ? INK.cream : INK.soft, max: 560 }); if (!m && i === list.length && !F.via && F.all.some(q => !F.isHere(q.key))) p.button('Ask a friend over', 500, y + 6, 352, 58, () => B.go('pick'), { size: 30, on: true }); if (m) p.text(m.sharing ? 'sharing' : m.muted ? 'muted' : 'talking', 834, y + 47, { size: 30, weight: 500, align: 'right', color: m.muted ? INK.soft : INK.gold }); }
      p.text(micNote || note || F.note || (list.length === 1 ? 'Waiting for the others.' : ''), 40, 440, { size: 30, weight: 500, color: INK.soft, max: F.via ? 600 : 820 }); if (F.via) p.button('Never mind', 660, 402, 200, 56, () => F.stop(), { size: 28 });
      p.button(room.card.muted ? 'Talk' : 'Mute me', 40, 470, 260, 120, () => talk(room.card.muted), { on: !room.card.muted, size: 46 }); p.button('Leave', 320, 470, 260, 120, () => leave(), { size: 46 }); p.button('My look', 600, 470, 260, 120, () => { looking = true; draw(); }, { size: 46 });
    }
    p.done(); page();
  }

  // ---------- the same on the page
  function portrait() { const g = $('face')?.getContext('2d'); if (g) g.drawImage(you.picture, 40, 0, 280, 280, 0, 0, 240, 240); }   // the top of the picture of you
  let choosing = false, card = null; function choose(on) { choosing = on; card ||= you.card($('looks'), { done: () => { choose(false); $(room ? 'relook' : 'mylook').focus(); } }); page(); if (on) { $('together').scrollTop = 0; $('looks').querySelector('button').focus(); } }
  function page() {
    if (!$('together')) return; drawFriends(); const on = !!room; $('meetup').textContent = F.knock ? 'Someone\u2019s at the door' : on ? `Meeting (${mates.size + 1} of ${MOST})` : busy ? 'Connecting\u2026' : 'Meet'; $('meetup').setAttribute('aria-current', on); $('mute').hidden = !on; if (on) { $('mute').textContent = room.card.muted ? 'Unmute' : 'Mute'; }
    $('before').hidden = on || choosing; $('during').hidden = !on || choosing; $('looks').hidden = !choosing; $('mnote').hidden = choosing; $('joinit').disabled = busy; $('joinit').textContent = busy ? 'Connecting\u2026' : invited() ? 'Join the meeting' : 'Start a meeting'; $('mnote').textContent = micNote || note; $('pals').hidden = choosing; if (!on) return;
    $('roomcode').textContent = pretty(code); $('who').replaceChildren(...[`${room.card.name} (you)`, ...[...mates.values()].map(m => m.name)].map(t => Object.assign(document.createElement('li'), { textContent: t }))); $('sharing').hidden = !canShare(); $('sharing').textContent = room.sharing ? 'Stop sharing my screen' : 'Share my screen';
  }
  const invited = () => { const c = tidy($('with').value); return c && c !== mine.get() ? c : ''; };
  function wire() {
    const box = $('together'), at = tidy(decodeURIComponent(location.hash.match(/with=([^&]+)/)?.[1] || '')); $('myname').value = myName.get(); if (whole(at)) $('with').value = pretty(at);
    const open = () => { box.hidden = false; choosing = false; page(); you.snap(); portrait(); (room ? $('copy') : $('myname')).focus(); }, shut = () => { box.hidden = true; h.canvas.focus(); };
    show = open; const named = f => { if (!myName.get()) myName.set(cleanName($('myname').value)); if (myName.get()) { h.audio(); f(); return; } note = 'First, enter your name, so your friend knows it\u2019s you.'; page(); $('myname').focus(); };
    drawFriends = friendsOn($('pals'), F, { go: named, inside: () => !!room }); $('myname').oninput = () => { myName.set(cleanName($('myname').value)); if (/^First, enter/.test(note)) note = ''; draw(); }; F.attend();
    $('meetup').onclick = () => box.hidden ? open() : shut(); $('shutit').onclick = shut; box.addEventListener('keydown', e => { e.stopPropagation(); if (e.key === 'Escape') shut(); }); $('with').oninput = page;
    $('form').onsubmit = e => { e.preventDefault(); h.audio(); const c = invited(); if (c && !whole(c)) { note = 'That code should have eight letters and numbers.'; page(); return; } named(() => join(c || own(), $('myname').value)); };
    $('mylook').onclick = $('relook').onclick = () => choose(true); $('mute').onclick = () => { talk(room.card.muted); h.canvas.focus(); }; $('leaveit').onclick = () => leave(); $('sharing').onclick = share;
    $('copy').onclick = async () => { try { await navigator.clipboard.writeText(link()); $('copy').textContent = 'Copied'; } catch { $('copy').textContent = link(); } setTimeout(() => { $('copy').textContent = 'Copy the invite link'; }, 4000); };
    return whole(at) ? open : null;
  }
  draw(); return { ui, step: step.mesh, friends: F, board: B, hears: id => sound.has(id), draw, join, leave, talk, share, tick, bodies: () => [...mates.values()].flatMap(m => m.body ? [m.body.group] : []), acted, called, near, wire, mates, get on() { return !!room; }, get room() { return room; }, get code() { return code; }, get note() { return note; }, get film() { return away; }, look, you, choose };
}
