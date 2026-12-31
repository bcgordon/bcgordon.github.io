// Your own Mac on the screens in Own Your Media HQ, live. The way the two find each other is from BC's Runaway Anchor VR (src/computer.js, src/link.js): both know a short code, the picture goes straight from the Mac to here, encrypted, and it can only be watched.
import * as THREE from 'three';
import { link, newCode, pretty, memory, gathered, farewell, ICE } from './link.js';
import { panel, INK } from './panel.js';
const saved = memory('brew-house-mac'), home = /(^|\.)lifeinthemeadow\.com$|^localhost$/.test(location.hostname);
export const PLACE = 'lifeinthemeadow.com/brewhouse', address = () => location.hostname === 'localhost' ? `${location.host}${location.pathname.replace(/[^/]*$/, '')}mac.html` : `${PLACE}/mac`;
export function computer({ changed = () => {}, meeting = () => '' } = {}) {
  const video = Object.assign(document.createElement('video'), { muted: true, autoplay: true, playsInline: true }), film = new THREE.VideoTexture(video); film.colorSpace = THREE.SRGBColorSpace; film.generateMipmaps = true; film.minFilter = THREE.LinearMipmapLinearFilter; film.anisotropy = 4;   // small print stays calm from further off
 
  const glass = new THREE.MeshBasicMaterial({ map: film, toneMapped: false }), screens = [], ask_ = panel(1600, 900);
  let code = saved.get(), status = 'idle', line = null, pc = null, channel = null, timer = 0, here = false, note = '', hidden = false;   // status: idle, asking (the code is up), live. hidden: the slides are up, with the Mac still on
  function draw() {
    if (status === 'asking') {
      const W = 1600, c = (t, y, o) => ask_.text(t, W / 2, y, { align: 'center', ...o }); ask_.clear(INK.deep); c('On your Mac, open this page in Chrome:', 150, { size: 58, weight: 500 }); const met = meeting(); c(met ? address().replace(/mac(\.html)?$/, 'share$1') : address(), 245, { size: 70, weight: 700, color: INK.gold, max: W - 80 });
      c('Type this code, then press Share my screen:', 390, { size: 58, weight: 500 }); c(pretty(met || code).split('').join(' '), 600, { size: 190, weight: 700, color: INK.gold }); c(note || 'Waiting for your Mac\u2026', 760, { size: 50, weight: 500, color: INK.soft, max: W - 80 }); ask_.done();
    }
    for (const s of screens) s.show(); changed();
  }
  // One screen it is on. mesh: what is there without a Mac. bar: where its row of buttons goes. more: buttons of its own for when there is no Mac. extra: more that are always there
  function screen(mesh, bar, more = [], big, extra = () => []) {
    const { width: w, height: h } = mesh.geometry.parameters, own = mesh.material, asks = new THREE.MeshBasicMaterial({ map: ask_.map, toneMapped: false }), dark = new THREE.MeshBasicMaterial({ color: '#0b0a09' }), pic = new THREE.Mesh(new THREE.PlaneGeometry(1, 1), glass);
    pic.position.z = .003; pic.visible = false; mesh.add(pic); const { width: bw, height: bh } = bar.geometry.parameters, H = 110, W = Math.round(H * bw / bh), ui = panel(W, H); bar.material = new THREE.MeshBasicMaterial({ map: ui.map, toneMapped: false }); bar.userData = { rows: ui.rows, size: [bw, bh] };
    const me = { mesh, bar, pic, show() {
      const live = status === 'live' && !hidden; pic.visible = live; mesh.material = live ? dark : status === 'asking' ? asks : own; const a = video.videoWidth / video.videoHeight || 1.6, s = Math.min(w / a, h); pic.scale.set(s * a, s, 1);
      const row = status === 'live' ? [[hidden ? 'Show my Mac' : more.length ? 'Show the slides' : 'Hide my Mac', () => { hidden = !hidden; draw(); }], ...(hidden && more.length ? more : big ? [[big.on() ? 'Smaller' : 'Bigger', big.press]] : []), ['Disconnect', putAway]] : status === 'asking' ? [['Not now', putAway], ...meeting() ? [] : [['New code', () => { saved.set(''); code = ''; ask(); }]]] : [...more, [note || 'Connect my Mac', ask]];
      row.splice(row.length - (status === 'live' ? 1 : 0), 0, ...extra());
      ui.clear('#2b221a'); const size = 50; ui.g.font = `700 ${size}px "Public Sans", sans-serif`; const wide = row.map(([t]) => ui.g.measureText(t).width + 70), k = Math.min(1, (W - 20) / (wide.reduce((n, x) => n + x + 12, -12))); let x = (W - wide.reduce((n, q) => n + q * k + 12 * k, -12 * k)) / 2;
      row.forEach(([t, go], i) => { ui.button(t, x, 10, wide[i] * k, H - 20, go, { size: size * k, max: 1e4 }); x += (wide[i] + 12) * k; }); ui.done();
    } };
    screens.push(me); me.show(); return me;
  }
  video.addEventListener('resize', draw);
  function ask() { if (!home) { note = `Open ${PLACE}`; draw(); return; } if (meeting()) { note = 'Everyone in the meeting will see it.'; status = 'asking'; draw(); return; } if (!code) code = newCode(); note = ''; hidden = false; status = 'asking'; listen(true); draw(); }
  function putAway() { const old = pc; pc = null; farewell(old, channel); hang(); line?.close(); line = null; status = 'idle'; note = ''; draw(); }
  function hang() { clearTimeout(timer); const old = pc; pc = channel = null; if (old) { old.onconnectionstatechange = old.ontrack = null; old.close(); } video.srcObject = null; }
  function listen(fresh) {   // the Mac keeps offering its picture until it is answered
    if (line && !fresh) return; line?.close(); const mine = line = link(code, 'office', { heard: m => { if (line === mine) offered(m); }, state(s) { if (line !== mine) return; if (status !== 'asking') return; note = s === 'off' ? 'Can\u2019t reach the service that introduces the two. Trying again\u2026' : s === 'taken' ? 'This code is open in another window.' : ''; draw(); } });
  }
  async function offered(m) {
    if (status === 'live' && pc?.connectionState === 'connected') return; hang(); const mine = pc = new RTCPeerConnection(ICE), by = line; let track = null;
    const lost = () => { if (pc !== mine) return; const was = status === 'live'; hang(); hidden = false; status = here ? 'asking' : 'idle'; note = here ? was ? 'Lost the Mac. Waiting for it to come back\u2026' : 'Found your Mac, but can\u2019t reach it. Look at the Mac.' : ''; draw(); };
    mine.ontrack = e => { track = e.track; try { e.receiver.jitterBufferTarget = 0; } catch { /* only a hint */ } };
    mine.onconnectionstatechange = () => { if (mine.connectionState === 'failed') lost(); };
    mine.ondatachannel = async ({ channel: via }) => {
      if (channel || pc !== mine) return; channel = via; via.addEventListener('close', lost);
      try { await by.prove(mine, via); } catch { lost(); return; } if (pc !== mine) return; clearTimeout(timer);
      via.addEventListener('message', e => { if (e.data !== 'bye' || pc !== mine) return; hang(); status = 'idle'; note = ''; draw(); });
      video.srcObject = new MediaStream([track]); video.play().catch(() => {}); saved.set(code); note = ''; hidden = false; status = 'live'; draw();
    };
    timer = setTimeout(lost, 15000); if (status === 'asking' && !/reach it/.test(note)) { note = 'Found your Mac. Connecting\u2026'; draw(); }
    try { await mine.setRemoteDescription({ type: 'offer', sdp: m.sdp.sdp }); await mine.setLocalDescription(); await gathered(mine); if (pc === mine) by.send(mine.localDescription, m.connectionId); } catch (e) { console.warn(e); lost(); }
  }
  // A Mac that has been here before can come straight back. Nothing is contacted until there is a code, or while you are not at one of the screens.
  function near(on) { if (on === here) return; here = on; if (on) { if (home && saved.get() && !line) { code = saved.get(); listen(); } } else if (status !== 'live') { line?.close(); line = null; hang(); note = ''; status = 'idle'; draw(); } }
  return { screen, ask, putAway, near, draw, video, get status() { return status; }, get code() { return code; }, get showing() { return status === 'live' && !hidden; } };
}
