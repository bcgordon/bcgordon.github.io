// A computer that joins a meeting only to put its screen up. It takes nobody's place.
import { gather, pick } from './people/people.js';
import { tidy, pretty, whole } from './link.js';
const $ = id => document.getElementById(id), say = t => { $('status').textContent = t; }, at = tidy(location.hash.match(/with=([^&]+)/)?.[1] || ''); let room = null;
if (whole(at)) $('code').value = pretty(at);
$('code').addEventListener('input', () => { const c = tidy($('code').value); $('code').value = c.length > 4 ? pretty(c) : c; });
if (!navigator.mediaDevices?.getDisplayMedia) { $('share').disabled = true; say('This browser can\u2019t share a screen. Open this page on a computer, in Chrome or Edge.'); }
const show = on => { $('share').hidden = on; $('stop').hidden = !on; $('code').disabled = on; };
function stop(t = 'Stopped. Nothing is being shared.') { const r = room; room = null; if (r && !r.left) { r.unshare(); setTimeout(r.leave, 300); } show(false); say(t); }
$('form').addEventListener('submit', async e => {
  e.preventDefault(); if (room) return; const code = tidy($('code').value); if (!whole(code)) { say('Type the eight letters and numbers of the meeting code.'); $('code').focus(); return; }
  let stream; try { stream = await pick(); } catch (x) { say(x.name === 'NotAllowedError' ? 'Nothing was shared.' : 'The screen could not be shared. Try again.'); return; }
  show(true); say('Looking for the meeting\u2026'); let was = false, up = Infinity, r = null;
  try {
    r = room = await gather({ site: 'own-your-media-hq', code, max: 3, kind: 'computer', name: 'A computer', shared: { screen: { kind: 'board', n: 0 }, cab: null, setting: null, sky: null, off: null, fire: null, book: null, music: null }, on: {
      people(list) { if (r?.left) return; const n = list.filter(p => p.kind === 'person').length; if (n) { say(`Your screen is up. ${n === 1 ? 'One person' : `${n} people`} can see it. Leave this page open.`); was = true; } else say(was ? 'Everyone has left. Your screen is still ready for them.' : 'Nobody is in the meeting yet. Check the code.'); },
      shared(k, v) { if (k === 'screen' && was && r && room === r && v && !(v.kind === 'live' && v.by === room.me) && v.gone !== room.me && room.sharing && performance.now() - up > 8000) stop('Something else has been put on the screen.'); },
    } });
    if (!stream.active) { stop(); return; } await r.share(stream); up = performance.now(); stream.getVideoTracks()[0].addEventListener('ended', () => stop());
  } catch (x) { console.warn(x); stream.getTracks().forEach(t => t.stop()); stop('Could not reach the meeting. Try again.'); }
});
$('stop').addEventListener('click', () => stop());
