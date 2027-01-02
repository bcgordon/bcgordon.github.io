// Own Your Media HQ: a three-floor office in an old brewery that you can walk through. Mouse and keys, touch, and WebXR headsets.
// The model (house-0.bin, house-1.bin, house.json, t/light-*.jpg) comes from the Blender scene brew.py by way of bakeb.py; the pictures in t/ from texb.py and city.py.
// Changed since, in these files only (not in brew.py, so do the same there before building the model again): on the second floor the cafe table at (-3.1, 3.35), its two chairs, its plant and their shadows are gone.
// Units are metres. Scene data is z-up (x, y, height); three.js is y-up, so (x, y, h) becomes (x, h, -y).
import * as THREE from 'three';
import { surface, glass as glassMat, lighting, U as LU, SETTINGS, SKIES } from './lights.js';
import { desk as makeDesk } from './desk.js';
import { computer } from './computer.js';
import { music as player } from './music.js';
import { panel } from './panel.js';
import { vinyl } from './vinyl.js';
import { signs, withoutOldName } from './signs.js';
import { lift as standing } from './lift.js';
import { together } from './together.js';
import { measure } from './people/avatars.js';

const $ = id => document.getElementById(id);
const EYE = 1.65, SIT_EYE = 1.2, WALK = 2.4, RUN = 4.8, LEVEL = [0, 4.6, 9.2], SHAFT = { x: 0, y: -1.6 };
const ARRIVE = [{ at: [0, -6.9], look: [0, 0] }, { at: [0, 3.0], look: [.6, 8] }, { at: [0, 2.6], look: [-.4, 8] }], MEETING = { at: [5.75, 7.3], look: [8.2, 3] }, TAPROOM = { at: [4.4, 3.95], look: [8.2, 1.4] };
const SUN = new THREE.Vector3(-.797, .5, .338);   // towards the morning sun, y up
const still = matchMedia('(prefers-reduced-motion: reduce)').matches, small = /Quest|Android|iPhone|iPad|Mobile/i.test(navigator.userAgent);
const v3 = (x, y, h) => new THREE.Vector3(x, h, -y), clamp = (v, a, b) => Math.max(a, Math.min(b, v)), ease = t => t * t * (3 - 2 * t), wait = ms => new Promise(r => setTimeout(r, ms));

// ---------- picture
const canvas = $('view');
const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, stencil: true, powerPreference: 'high-performance' });
renderer.setPixelRatio(Math.min(devicePixelRatio, 2));
THREE.ShaderChunk.tonemapping_pars_fragment = THREE.ShaderChunk.tonemapping_pars_fragment.replace(
  'vec3 CustomToneMapping( vec3 color ) { return color; }',
  'vec3 CustomToneMapping( vec3 color ) { vec3 c=AgXToneMapping(color); c=pow(c,vec3(1.12))*1.08; return clamp(mix(vec3(dot(c,vec3(.2126,.7152,.0722))),c,1.04),0.,1.); }');
renderer.toneMapping = THREE.CustomToneMapping;
renderer.xr.enabled = true; renderer.xr.setReferenceSpaceType('local-floor');
const scene = new THREE.Scene(), camera = new THREE.PerspectiveCamera(68, 1, .08, 600), rig = new THREE.Group();
rig.add(camera); scene.add(rig);

// ---------- loading, with real progress
let have = 0, all = 4e7;
async function load(name) {
  const res = await fetch(name); if (!res.ok) throw new Error(name + ' did not load (' + res.status + ')');
  const reader = res.body.getReader(), chunks = [];
  for (;;) { const { done, value } = await reader.read(); if (done) break; chunks.push(value); have += value.length; $('bar').value = Math.min(1, have / all); }
  return new Blob(chunks);
}
async function picture(name, { color = true, repeat = true, mip = true, shrink = 1 } = {}) {
  const blob = await load('t/' + name), o = { imageOrientation: 'flipY', colorSpaceConversion: 'none', premultiplyAlpha: 'none' };
  let image = await createImageBitmap(blob, o);
  if (shrink < 1) { const w = Math.round(image.width * shrink), h = Math.round(image.height * shrink); image.close(); image = await createImageBitmap(blob, { ...o, resizeWidth: w, resizeHeight: h, resizeQuality: 'high' }); }
  const t = new THREE.Texture(image); t.flipY = false; t.generateMipmaps = mip; if (!mip) t.minFilter = THREE.LinearFilter;
  if (color) t.colorSpace = THREE.SRGBColorSpace;
  if (repeat) { t.wrapS = t.wrapT = THREE.RepeatWrapping; t.anisotropy = 8; }
  t.needsUpdate = true; return t;
}

// ---------- materials. The light is worked out ahead of time; lights.js adds it up.
const LOOKS = {   // size: metres one picture covers. Colors are stored around 60% grey and multiplied by the color wanted.
  stone: { size: 3, rough: .9, bump: .95 }, plaster: { size: 1.7, rough: .9, bump: .7 }, brick: { size: .92, rough: .88, bump: .8 }, concrete: { size: 2.6, rough: .42, bump: .25 }, planks: { size: 1.5, rough: .55, bump: .7 }, herring: { size: 1.5, rough: .42, bump: .5 },
  oak: { size: 1.1, rough: .55, bump: .5 }, walnut: { size: 1.1, rough: .42, bump: .4 }, copper: { size: 1.3, rough: .25, bump: .12, metal: 1 }, cobble: { size: 1.6, rough: .85, bump: .8 }, linen: { size: .5, rough: .95, bump: .8 }, leather: { size: .6, rough: .5, bump: .6 },
};
const PLAIN = { brass: { roughness: .24, metalness: 1 }, chrome: { roughness: .2, metalness: 1 }, paint: { roughness: .45 }, flat: { roughness: .6 }, bottle: { roughness: .08 } };
const U = { dusk: { value: 0 }, dark: { value: 0 }, t: { value: 0 } };   // how far evening, and then night, has come
let L = null;   // the lamps

// ---------- the house
const G = {}, tex = {}, photos = [], envs = []; let grid, seats, hots, H;
for (const n of ['SH', 'L1', 'L2', 'L3', 'CAB', 'BOOK', 'OUT']) { G[n] = new THREE.Group(); scene.add(G[n]); }
const floorGroup = n => G['L' + (n + 1)];
async function build() {
  H = JSON.parse(await (await load('house.json')).text()); all = H.bytes || all; const has = H.has, jobs = [], names = [...new Set(H.parts.map(p => p.photo ? p.mat : p.mat.split('|')[0]))];
  const want = (key, name, o) => jobs.push(picture(name, o).then(t => { tex[key] = t; }));
  jobs.push(Promise.all([0, 1].map(i => load(`house-${i}.bin`).then(b => b.arrayBuffer()))).then(([a, b]) => { const u = new Uint8Array(a.byteLength + b.byteLength); u.set(new Uint8Array(a)); u.set(new Uint8Array(b), a.byteLength); tex.buf = u.buffer; }));
  for (const g of ['SH', 'L1', 'L2', 'L3']) for (const s of ['day', 'la', 'lb']) want(`light-${s}-${g}`, `light-${s}-${g}.jpg`, { repeat: false });
  for (const s of ['day', 'dusk']) { want('front-' + s, `city-${s}-front.jpg`, { repeat: false, shrink: small ? .6 : 1 }); want('rest-' + s, `city-${s}-rest.jpg`, { repeat: false, shrink: small ? .5 : 1 }); }
  want('waves', 'waves.jpg', { color: false }); want('ring', 'oym-ring.jpg', { repeat: false }); want('stripe', 'oym-stripe.jpg', { repeat: false }); jobs.push(load('signs.json').then(b => b.text()).then(t => { H.letters = JSON.parse(t); }));
  for (const n of names) {
    if (LOOKS[n]) { want(n, n + '.jpg'); want(n + '_n', n + '_n.jpg', { color: false }); } else if (has[n]) { const f = n.replace(/[|.]/g, '_'); want(n, f + (n.includes('leaves') ? '.webp' : '.jpg')); if (has[n].includes('nor')) want(n + '_n', f + '_n.jpg', { color: false }); if (has[n].includes('arm')) want(n + '_r', f + '_r.jpg', { color: false }); }
  }
  await Promise.all(jobs); const buf = tex.buf; delete tex.buf;
  L = lighting(renderer, H, LEVEL); const lightOf = {}; for (const g of ['SH', 'L1', 'L2', 'L3']) lightOf[g] = L.picture(g, ...['day', 'la', 'lb'].map(s => tex[`light-${s}-${g}`]));
  const made = {}, glass = glassMat();
  const material = p => {
    const [look, hex] = p.mat.split('|'), lm = p.kind === 'lm', key = p.mat + p.kind + (p.two ? '2' : '') + (lm ? p.group : ''); if (made[key]) return made[key];
    if (p.kind === 'glass' || /_glass$/.test(p.mat)) return glass;
    if (p.kind === 'glow') return made[key] = new THREE.MeshBasicMaterial({ vertexColors: true });
    const o = { light: lm ? 'picture' : 'points', lightMap: lm ? lightOf[p.group] : null, two: !!p.two }, K = LOOKS[look];
    if (p.photo) { const cut = p.mat.includes('leaves'), metal = /arm-modern|coffee|side-tall|stool|brass|steel|pendant|lounge/.test(p.mat); Object.assign(o, { map: tex[p.mat], bumps: tex[p.mat + '_n'], scan: !cut && !!tex[p.mat + '_n'], arm: cut ? null : tex[p.mat + '_r'], shine: metal ? 1 : 0, rough: .7, cut }); }
    else if (K) Object.assign(o, { map: tex[look], size: K.size, color: lm ? hex : K.metal ? '#e8a27c' : '#fff', k: 1 / .6, rough: K.rough, metal: !!K.metal, bumps: tex[look + '_n'], bump: K.bump, relief: /stone|brick|cobble/.test(look), floor: lm && /concrete|herring|planks/.test(look) });
    else { const q = PLAIN[look] || {}; Object.assign(o, { rough: q.roughness ?? .6, metal: !!q.metalness, color: look === 'brass' ? '#c79a4b' : look === 'chrome' ? '#c9ccce' : lm ? hex : '#fff' }); }
    return made[key] = surface(o);
  };
  for (const p of H.parts) {
    const g = new THREE.BufferGeometry(), f32 = ([at, n]) => new Float32Array(buf, at, n), u8 = ([at, n]) => new Uint8Array(buf, at, n);
    const four = q => { const a = u8(q), n = a.length / 3, o = new Uint8Array(n * 4); for (let i = 0, j = 0; i < a.length; i += 3, j += 4) { o[j] = a[i]; o[j + 1] = a[i + 1]; o[j + 2] = a[i + 2]; } return o; };   // graphics chips read fours quicker than threes
    g.setAttribute('position', new THREE.BufferAttribute(f32(p.pos), 3)); g.setIndex(new THREE.BufferAttribute(p.pos[1] / 3 < 65536 ? new Uint16Array(new Uint32Array(buf, ...p.idx)) : new Uint32Array(buf, ...p.idx), 1)); g.setAttribute('normal', new THREE.BufferAttribute(new Int8Array(four(p.nor).buffer), 4, true));
    if (p.uv) g.setAttribute('uv', new THREE.BufferAttribute(f32(p.uv), 2)); if (p.luv) g.setAttribute('luv', new THREE.BufferAttribute(f32(p.luv), 2)); if (p.day) for (const k of ['tint', 'day', 'la', 'lb']) g.setAttribute(k, new THREE.BufferAttribute(four(p[k]), 4, true));
    if (p.kind === 'glow') L.bulb(g, p.mat.split('|')[1], p.group === 'OUT'); L.add(p, g, p.group[0] === 'L' ? +p.group[1] - 1 : -1);
    const m = new THREE.Mesh(g, material(p)); m.name = p.group + ' ' + p.mat; m.renderOrder = p.kind === 'glass' ? 6 : p.mat.includes('leaves') ? 1 : 0; G[p.group].add(m); if (p.photo && p.group[0] === 'L') { m.userData.floor = +p.group[1] - 1; photos.push(m); }
  }
  // the bookcase turns on its left-hand edge
  const [hx, hy, hz] = H.hinge; for (const m of G.BOOK.children) m.position.set(-hx, -hz, hy); G.BOOK.position.set(hx, hz, -hy);
  seats = H.seats.map(({ at: [x, y, z, dx, dy], floor }) => ({ x, y, z, l: +floor[1] - 1, yaw: Math.atan2(-dx, dy) }));
  hots = H.hots.map(h => ({ ...h, l: +h.setup[1] - 1, box: new THREE.Box3().setFromPoints([v3(...h.lo), v3(...h.hi)]) }));
  for (const [fix] of L.levels) {   // every lamp you can reach with a pointer
    const at = L.lamps.filter(q => q.fix === fix), b = new THREE.Box3().setFromPoints(at.map(q => v3(q.x, q.y, q.h))), hang = at[0].g === 1; b.expandByVector(new THREE.Vector3(.2, hang ? .24 : .16, .2)); hots.push({ id: 'lamp', lamp: fix, l: at[0].l, box: b });
  }
  grid = H.grid; const n = grid.nx * grid.ny; for (const s in grid.sets) grid.sets[s] = grid.sets[s].map(at => new Uint8Array(buf, at, n));
  office();
}

// ---------- the desk on the third floor goes up and down (lift.js). At it you either sit in its chair or, when it is up, stand at the same place.
let riser = null, humming = null;
function office() {
  const seat = seats.find(s => s.l === 2 && Math.hypot(s.x - 6.2, s.y - 3.92) < .3), spot = new THREE.Vector3();
  riser = standing({ group: G.L3, floor: LEVEL[2], photos, seat, grid, blocks: [grid.sets.L3, grid.sets.L3open], surface, still, hots: hots.filter(q => q.lamp && q.l === 2 && Math.abs(q.box.getCenter(spot).x - 5.52) < .4 && Math.abs(spot.z + 4.97) < .4 && spot.y < LEVEL[2] + 1.6),
    canMatch: () => renderer.xr.isPresenting, lowestHand, moved: () => mirrors(), changed: () => ui(), found: () => { if (audio()) tone(1318, AC.currentTime, .5, .08); },
    hum(t) { if (!audio()) return; humming?.gain.linearRampToValueAtTime(0, AC.currentTime + .05); humming = null; if (me.l !== 2) return; const now = AC.currentTime, g = humming = AC.createGain(), f = AC.createBiquadFilter(); f.type = 'lowpass'; f.frequency.value = 420; g.gain.setValueAtTime(0, now); g.gain.linearRampToValueAtTime(.035, now + .15); g.gain.setValueAtTime(.035, now + t); g.gain.linearRampToValueAtTime(0, now + t + .12); f.connect(g); g.connect(out); for (const q of [98, 147.6]) { const o = AC.createOscillator(); o.type = 'sawtooth'; o.frequency.value = q; o.connect(f); o.start(now); o.stop(now + t + .15); } },
    sit(up) {   // whoever is at the desk goes along. In the headset your own body does that, so nothing is done to your height unless it was made up
      if (!up && me.seat === riser.spot) me.seat = riser.seat; else if (up && me.seat === riser.seat) { me.seat = riser.spot; if (renderer.xr.isPresenting && camera.position.y > 1.4) rig.position.y = LEVEL[2]; } ui();
    } });
  riser.seat = seat; for (const k of ['sessionstart', 'sessionend']) renderer.xr.addEventListener(k, () => setTimeout(riser.draw));
}
const atDeskNow = () => !!riser && (me.seat === riser.spot || me.seat === riser.seat);
function lowestHand() {   // how high the lowest hand is, at its underside
  const f = renderer.xr.getFrame(), space = renderer.xr.getReferenceSpace(); let low = null; if (!f) return null;
  for (const { src } of hands) { if (!src) continue; const tip = src.hand?.get('index-finger-tip'), p = tip ? f.getJointPose?.(tip, space) : src.gripSpace && f.getPose(src.gripSpace, space); if (!p) continue; const y = rig.position.y + p.transform.position.y - (tip ? .008 : .03); if (low === null || y < low) low = y; } return low;
}

// ---------- floors: heights are kept per floor, on a 10 cm grid
const mapOf = l => grid.sets[l === 2 && book.open ? 'L3open' : 'L' + (l + 1)];
const cell = (x, y) => { const i = Math.round((x - grid.x0) / grid.step), j = Math.round((y - grid.y0) / grid.step); return i < 0 || j < 0 || i >= grid.nx || j >= grid.ny ? -1 : j * grid.nx + i; };
const inShaft = (x, y) => Math.hypot(x - SHAFT.x, y - SHAFT.y);
function floorAt(x, y, l = me.l) {   // height above this floor, or null where you can't stand
  const r = inShaft(x, y);
  if (me.inCab && cab.phase !== 'open') return r < .72 ? 0 : null;
  if (r < 1.16 && !(cab.phase === 'open' && cab.l === l)) return null;
  const c = cell(x, y), w = mapOf(l)[0]; return c < 0 || !w[c] ? null : (w[c] - 1) / 100;
}
const rawAt = (x, y, l = me.l) => { const c = cell(x, y), r = mapOf(l)[1]; return c < 0 || r[c] === 255 ? null : r[c] / 100; };

// ---------- out of the windows: wrap-round pictures of the city, a sharper one ahead, and the river in front
const CITY = /* glsl */`uniform sampler2D restDay, restDusk, restDark, frontDay, frontDusk, frontDark, scopeDay, scopeDusk, scopeDark, signDusk, signDark; uniform float dusk, dark, scoped, signOn; uniform vec2 neon;
  vec3 mixed(sampler2D a, sampler2D b, sampler2D n, vec2 uv, vec2 gx, vec2 gy){ vec3 c=vec3(0.); if(dusk<.999) c+=textureGrad(a,uv,gx,gy).rgb*(1.-dusk)*1.44; if(dusk>.001&&dark<.999) c+=textureGrad(b,uv,gx,gy).rgb*dusk*(1.-dark)*.99; if(dark>.001) c+=textureGrad(n,uv,gx,gy).rgb*dark*.62; return c; }
  vec3 cityAt(vec3 d){ float lon=atan(d.x,-d.z), lat=asin(clamp(d.y,-1.,1.)); vec2 a=vec2(lon,lat)*57.29578; vec2 gx=dFdx(a), gy=dFdy(a); if(abs(gx.x)>90.) gx.x=0.; if(abs(gy.x)>90.) gy.x=0.;
    if(scoped>.5 && a.x>-17.9 && a.x<7.9 && a.y>-.9 && a.y<9.9) return mixed(scopeDay,scopeDusk,scopeDark,(a+vec2(18.,1.))/vec2(26.,11.),gx/vec2(26.,11.),gy/vec2(26.,11.));
    if(abs(a.x)<69.8 && a.y>-11.8 && a.y<37.8){ vec2 uv=(a+vec2(70.,12.))/vec2(140.,50.); vec3 c=mixed(frontDay,frontDusk,frontDark,uv,gx/vec2(140.,50.),gy/vec2(140.,50.));
      if(signOn>.5 && dusk>.001 && a.x>33.1 && a.x<44.9 && a.y>-.9 && a.y<8.9){   // the Grain Belt sign: another picture has its letters dark, and the bright one shows only as far along as they have come on
        float lit=a.y>3.125?smoothstep(-.04,.04,neon.x-a.x):neon.y; if(lit<.999){ uv=(a-vec2(33.,-1.))/vec2(12.,10.); vec2 sx=gx/vec2(12.,10.), sy=gy/vec2(12.,10.); vec3 o=vec3(0.); if(dusk<.999) o+=textureGrad(frontDay,(a+vec2(70.,12.))/vec2(140.,50.),gx/vec2(140.,50.),gy/vec2(140.,50.)).rgb*(1.-dusk)*1.44; if(dark<.999) o+=textureGrad(signDusk,uv,sx,sy).rgb*dusk*(1.-dark)*.99; if(dark>.001) o+=textureGrad(signDark,uv,sx,sy).rgb*dark*.62; c=mix(o,c,lit); } }
      return c; }
    return mixed(restDay,restDusk,restDark,(a+vec2(180.,30.))/vec2(360.,120.),gx/vec2(360.,120.),gy/vec2(360.,120.)); }`;
const cityUniforms = {};
function city() {
  Object.assign(cityUniforms, { restDay: { value: tex['rest-day'] }, restDusk: { value: tex['rest-dusk'] }, frontDay: { value: tex['front-day'] }, frontDusk: { value: tex['front-dusk'] }, restDark: { value: null }, frontDark: { value: null }, scopeDay: { value: null }, scopeDusk: { value: null }, scopeDark: { value: null }, scoped: { value: 0 }, signDusk: { value: null }, signDark: { value: null }, signOn: { value: 0 }, neon: { value: new THREE.Vector2(99, 1) }, dusk: U.dusk, dark: U.dark, waves: { value: tex.waves }, t: U.t });
  const vert = 'varying vec3 w; void main(){ vec4 p=modelMatrix*vec4(position,1.); w=p.xyz; gl_Position=projectionMatrix*viewMatrix*p; }', end = '\n#include <tonemapping_fragment>\n#include <colorspace_fragment>\n', eye = 'const vec3 C=vec3(0.,6.2,-8.);';
  const dome = new THREE.Mesh(new THREE.SphereGeometry(260, 64, 40), new THREE.ShaderMaterial({ side: THREE.BackSide, depthWrite: false, uniforms: cityUniforms, vertexShader: vert, fragmentShader: `varying vec3 w; ${CITY} ${eye} void main(){ gl_FragColor=vec4(cityAt(normalize(w-C)),1.); ${end}}` }));
  dome.position.set(0, 6.2, -8); dome.renderOrder = 4; scene.add(dome);
  const river = new THREE.Mesh(new THREE.PlaneGeometry(420, 196).rotateX(-Math.PI / 2), new THREE.ShaderMaterial({ uniforms: cityUniforms, vertexShader: vert, fragmentShader: `varying vec3 w; uniform sampler2D waves; uniform float t; ${CITY} ${eye}
    vec2 wv(vec2 p){ return texture2D(waves,p).xy*2.-1.; }
    void main(){ vec3 v=cameraPosition-w; float far=length(v); v/=far; vec2 p=w.xz; if(length(w-C)>259.) discard;
      vec2 n=wv(p/13.+t*vec2(.010,.004))+wv(p.yx/8.3+t*vec2(-.008,.011))*.8+wv(p/39.+t*vec2(.005,-.003))*.9; n*=.24/(1.+far*.022);
      vec3 N=normalize(vec3(n.x,1.,-n.y)), r=reflect(-v,N); r.y=abs(r.y)+.012; float f=.03+.97*pow(1.-max(dot(N,v),0.),5.);
      vec3 q=w+normalize(r)*220.; vec3 c=mix(mix(vec3(.030,.055,.055),vec3(.010,.014,.024)*(1.-.75*dark),dusk),cityAt(normalize(q-C)),min(f,.85));
      c=mix(c,cityAt(normalize(w-C)),smoothstep(120.,215.,-w.z)); gl_FragColor=vec4(c,1.); ${end}}` }));
  river.position.set(0, -6, -21.2 - 98); river.renderOrder = 3; scene.add(river);
}
// The sign comes on as it has since 1989: GRAIN BELT a letter at a time, then BEER all at once. The numbers are where each letter ends, in degrees round from straight ahead.
const LETTERS_END = [37, 38.558, 39.185, 39.812, 40.125, 40.88, 41.638, 42.262, 42.885, 99];
function neon(now) { if (!cityUniforms.signOn.value) return; const s = still ? 8 : now / 1000 % 11, n = s < .9 ? 0 : Math.min(9, 1 + Math.floor((s - .9) / .42)); cityUniforms.neon.value.set(s > 10.2 ? 37 : LETTERS_END[n], s > 5.2 && s <= 10.2 ? 1 : 0); }
let signPics = null; const signLoad = () => signPics ||= Promise.all(['dusk', 'night'].map(s => picture(`city-${s}-sign.jpg`, { repeat: false }))).then(([a, b]) => { cityUniforms.signDusk.value = a; cityUniforms.signDark.value = b; renderer.initTexture(a); renderer.initTexture(b); cityUniforms.signOn.value = 1; }).catch(() => { signPics = null; });
let scopePics = null;
let nightPics = null;   // the night outside comes in once you are inside, so that it doesn't keep you at the door
const nightLoad = () => nightPics ||= Promise.all([picture('city-night-front.jpg', { repeat: false, shrink: small ? .6 : 1 }), picture('city-night-rest.jpg', { repeat: false, shrink: small ? .5 : 1 })]).then(([a, b]) => { cityUniforms.frontDark.value = a; cityUniforms.restDark.value = b; renderer.initTexture(a); renderer.initTexture(b); return true; }).catch(() => { nightPics = null; return false; });
const scopeLoad = () => scopePics ||= Promise.all(['day', 'dusk', 'night'].map(s => picture(`city-${s}-scope.jpg`, { repeat: false }))).then(([a, b, c]) => { cityUniforms.scopeDay.value = a; cityUniforms.scopeDusk.value = b; cityUniforms.scopeDark.value = c; cityUniforms.scoped.value = 1; }).catch(() => { scopePics = null; });

// what shiny things reflect: the building itself, captured once per floor and time of day
const CAPTURE = [[-1.2, -6.2, 1.7], [0, 3.6, 6.4], [-.5, 3.4, 11.0]];
const ROOM = [[-10.2, 8.2, 0, 4.5], [-10.2, 8.2, 4.6, 9.1], [-10.2, 8.2, 9.2, 13.4]];   // half the width and depth, floor and ceiling
const falls = [null, null, null];   // the light the people on each floor stand in (people/crystal/light.js)
let eyes = null, spare = null, seen = [];   // seen: which floors' reflections still show an older light, with the side of the box that is next
function mirrorSide(l, side) {   // one side of a floor's reflection box
  if (!eyes) { eyes = new THREE.CubeCamera(.1, 400, null); eyes.coordinateSystem = renderer.coordinateSystem; eyes.updateCoordinateSystem(); scene.add(eyes); }
  spare ||= mirrorBox(); eyes.position.copy(v3(...CAPTURE[l])); eyes.updateMatrixWorld(true); const was = { m: me.l, cab: G.CAB.visible, xr: renderer.xr.enabled, t: renderer.getRenderTarget(), ph: photos.map(m => m.visible), hide: [marker, dots, tip, wash].map(o => o.visible), env: LU.env.value };
  const folk = (crew?.bodies() || []).filter(b => b.visible); for (const b of folk) b.visible = false; for (const o of [marker, dots, tip, wash]) o.visible = false; showFor(l); room(l); renderer.xr.enabled = false; spare.texture.generateMipmaps = side === 5; renderer.setRenderTarget(spare, side); renderer.render(scene, eyes.children[side]); renderer.setRenderTarget(was.t); renderer.xr.enabled = was.xr;
  for (const b of folk) b.visible = true; photos.forEach((m, i) => { m.visible = was.ph[i]; }); [marker, dots, tip, wash].forEach((o, i) => { o.visible = was.hide[i]; }); if (side === 5) { const old = envs[l]; envs[l] = spare; spare = old; const [w, d, a, b] = ROOM[l]; measure(renderer, envs[l].texture, { min: [-w, a, -d], max: [w, b, d], eye: v3(...CAPTURE[l]).toArray(), expose: 1.5 }).then(q => { falls[l] = q; }, console.warn); } LU.env.value = was.env; surroundings();
}
const mirrorBox = () => new THREE.WebGLCubeRenderTarget(256, { type: THREE.HalfFloatType, generateMipmaps: true, minFilter: THREE.LinearMipmapLinearFilter });
const mirrors = () => { seen = [me.l, ...[0, 1, 2].filter(l => l !== me.l)].map(l => ({ l, side: 0 })); };   // take them all again, the floor you are on first
function runMirrors() { if (L.changing || !seen.length) return; const s = seen[0]; mirrorSide(s.l, s.side); if (++s.side > 5) seen.shift(); }
function room(l) { LU.env.value = envs[l]?.texture || dimBox(); const [w, d, a, b] = ROOM[l]; LU.room.value[0].set(w, a, -d); LU.room.value[1].set(-w, b, d); LU.eyeAt.value.copy(v3(...CAPTURE[l])); }
let dimmest = null; const dimBox = () => { if (!dimmest) { const c = document.createElement('canvas'); c.width = c.height = 4; const g = c.getContext('2d'); g.fillStyle = '#3a3029'; g.fillRect(0, 0, 4, 4); dimmest = new THREE.CubeTexture(Array(6).fill(c)); dimmest.colorSpace = THREE.SRGBColorSpace; dimmest.needsUpdate = true; } return dimmest; };
function surroundings() { room(me.l); showFor(me.l, me.inCab && cab.phase === 'moving'); }
function showFor(l, moving) { for (const m of photos) m.visible = moving ? false : m.userData.floor === l; G.OUT.visible = true; }
const artLevel = n => { for (const m of arts) m.color.setScalar(.62 - .36 * n.dusk - .06 * n.dark); };

// ---------- pictures drawn here: slides, monitors, wall art, switch plates
const TYPE = '"Zilla Slab", serif', TEXT = '"Public Sans", sans-serif', arts = [];
let poster = null;
function canvasTexture(w, h) { const c = document.createElement('canvas'); c.width = w; c.height = h; const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8; return t; }
const drawn = (title, lines) => (c, w, h) => {
  c.fillStyle = '#231a14'; c.fillRect(0, 0, w, h); if (poster) { const s = w * .46, k = h / poster.height; c.drawImage(poster, (poster.width - s / k) / 2, 0, s / k, poster.height, w - s, 0, s, h); }
  c.fillStyle = '#f4e9d8'; c.textBaseline = 'top'; c.font = '600 136px ' + TYPE; title.split('\n').forEach((l, i) => c.fillText(l, 110, 210 + i * 145)); c.font = '400 52px ' + TEXT; const y = 250 + title.split('\n').length * 145 + 40; lines.forEach((l, i) => c.fillText(l, 114, y + i * 76));
};
const shownPic = img => (c, w, h) => { c.fillStyle = '#0b0a09'; c.fillRect(0, 0, w, h); const k = Math.min(w / img.width, h / img.height); c.drawImage(img, (w - img.width * k) / 2, (h - img.height * k) / 2, img.width * k, img.height * k); };
class Board {   // the slides on the two big screens. theirs: the slide someone else here has put up from their own pictures
  constructor(slides) { this.texture = canvasTexture(1920, 1080); this.stock = this.slides = slides; this.i = 0; this.theirs = null; this.draw(); }
  draw() { (this.theirs ? shownPic(this.theirs) : this.slides[this.i])(this.texture.image.getContext('2d'), 1920, 1080); this.texture.needsUpdate = true; }
  step(n) { if (this.theirs && crew?.on) { crew.room.turn(n); return; } this.theirs = null; this.i = (this.i + n + this.slides.length) % this.slides.length; this.draw(); this.tell(); }
  use(slides) { this.theirs = null; this.slides = slides; this.i = 0; this.draw(); this.tell(); }
  tell() { if (!crew?.on || crew.room.sharing && crew.room.get('screen')?.kind === 'live') return; if (this.slides === this.stock) crew.room.show({ kind: 'board', n: this.i }); else { const n = this.i; this.texture.image.toBlob(b => { if (b && crew.on && n === this.i) crew.room.sendSlide(b, n, this.slides.length); }, 'image/jpeg', .88); } }
  shown(v, mine) { if (mine) return; if (v.kind === 'board') { this.theirs = null; this.slides = this.stock; this.i = clamp(v.n | 0, 0, this.stock.length - 1); this.draw(); } }
  lent(img) { this.theirs = img; this.draw(); }
}
let crew = null;   // the others who are here (together.js)
let board = null;
const quad = (s, map, mat) => {
  const m = new THREE.Mesh(new THREE.PlaneGeometry(s.w, s.h), mat || new THREE.MeshBasicMaterial({ map, toneMapped: false })); m.position.set(s.at[0], s.at[2] + s.h / 2, -s.at[1]); m.rotation.y = Math.atan2(s.right[1], s.right[0]); m.updateMatrixWorld(); return m;
};
const crop = (m, x, y, w, h, W, H_) => { const uv = m.geometry.attributes.uv; for (let k = 0; k < 4; k++) uv.setXY(k, (x + uv.getX(k) * w) / W, 1 - (y + (1 - uv.getY(k)) * h) / H_); return m; };
const canvasFlip = img => { const S = document.createElement('canvas'); S.width = img.width; S.height = img.height; const q = S.getContext('2d'); q.translate(0, S.height); q.scale(1, -1); q.drawImage(img, 0, 0); return S; };
function drawArt() {
  const t = canvasTexture(2048, 2048), c = t.image.getContext('2d'), ink = '#2b2420', cream = '#efe4cf'; let r = 11; const rnd = () => (r = (r * 16807) % 2147483647) / 2147483647;
  const box = (i, bg, f) => { c.save(); c.translate((i % 4) * 512, (i / 4 | 0) * 512); c.beginPath(); c.rect(0, 0, 512, 512); c.clip(); c.fillStyle = bg; c.fillRect(0, 0, 512, 512); f(); c.restore(); };
  const hop = (x, y, s, col) => { for (let j = 0; j < 7; j++) for (let k = -2; k <= 2; k++) { const w = Math.sin((j + 1) / 8 * Math.PI) * 26 * s; c.fillStyle = col; c.strokeStyle = cream; c.lineWidth = 2; c.beginPath(); c.ellipse(x + k * w * .5, y + j * 19 * s, w * .42 + 5, 20 * s, k * -.18, 0, 7); c.fill(); c.stroke(); } };
  const words = (s, y, size, col = ink, font = TYPE) => { c.fillStyle = col; c.textAlign = 'center'; c.textBaseline = 'middle'; c.font = `600 ${size}px ${font}`; c.fillText(s, 256, y); };
  box(0, cream, () => { c.strokeStyle = '#4d6b34'; c.lineWidth = 6; c.beginPath(); c.moveTo(256, 40); c.bezierCurveTo(200, 120, 320, 180, 256, 260); c.stroke(); hop(256, 200, 1.35, '#6c8a45'); hop(150, 120, .8, '#7f9c55'); hop(368, 140, .8, '#5b7a3b'); words('HUMULUS', 452, 40); });
  box(1, '#d9a441', () => { for (let k = 0; k < 9; k++) { const x = 90 + k * 42; c.strokeStyle = '#6d4413'; c.lineWidth = 4; c.beginPath(); c.moveTo(256 + (x - 256) * .4, 420); c.quadraticCurveTo(x, 260, x, 80); c.stroke(); for (let j = 0; j < 8; j++) for (const s of [-1, 1]) { c.fillStyle = '#8a5a1e'; c.beginPath(); c.ellipse(x + s * 9, 84 + j * 17, 5, 12, s * .45, 0, 7); c.fill(); } } words('BARLEY', 456, 40, '#4a2c0a'); });
  box(2, '#274653', () => { for (let k = 0; k < 9; k++) { c.strokeStyle = k % 2 ? '#e7d8b8' : '#c9764a'; c.lineWidth = 7; c.beginPath(); for (let x = 0; x <= 512; x += 8) c.lineTo(x, 150 + k * 26 + Math.sin(x / 60 + k * .5) * 16); c.stroke(); } words('WATER', 456, 40, cream); });
  box(3, '#efe4cf', () => { c.fillStyle = '#b4583c'; c.beginPath(); c.arc(300, 210, 130, 0, 7); c.fill(); c.fillStyle = '#33506b'; c.fillRect(60, 250, 260, 200); });
  box(4, '#dfe0d2', () => { c.fillStyle = '#5d6f4e'; for (let k = 0; k < 6; k++) { c.beginPath(); c.arc(256, 470, 420 - k * 66, Math.PI, 0); c.globalAlpha = .25 + k * .13; c.fill(); } c.globalAlpha = 1; });
  box(5, '#3a2a22', () => { for (let k = 0; k < 6; k++) { c.fillStyle = ['#c9764a', '#e0a96d', '#8a3f27'][k % 3]; c.fillRect(50 + k * 70, 90 + (k * 53 % 130), 56, 330 - (k * 53 % 130)); } });
  box(6, '#e9dcc4', () => { c.strokeStyle = '#6b3f3a'; c.lineWidth = 5; for (let k = 0; k < 14; k++) { c.beginPath(); c.arc(256, 256, 14 + k * 15, k * .5, k * .5 + 4.6); c.stroke(); } });
  box(7, '#b4583c', () => { c.fillStyle = cream; c.beginPath(); c.roundRect(150, 170, 190, 190, 22); c.fill(); c.strokeStyle = cream; c.lineWidth = 24; c.beginPath(); c.arc(345, 260, 48, -1.4, 1.4); c.stroke(); for (let k = 0; k < 3; k++) { c.lineWidth = 9; c.beginPath(); c.moveTo(195 + k * 50, 140); c.bezierCurveTo(175 + k * 50, 110, 220 + k * 50, 90, 198 + k * 50, 56); c.stroke(); } words('COFFEE FIRST', 440, 48, cream); });
  box(8, '#24384a', () => { words('ONE', 130, 120, cream); words('MORE', 250, 120, '#e0a96d'); words('CUP', 370, 120, cream); });
  for (const [i, bg, a, b] of [[9, '#c23b2a', '#f2e2c4', 'NORTH SIDE'], [10, '#e3b34c', '#2b2420', 'RIVER ROAD'], [11, '#2f5a63', '#f0c98a', 'SLOW TAPE']]) box(i, bg, () => { c.fillStyle = a; for (let k = 0; k < 7; k++) { c.beginPath(); if (i === 9) c.fillRect(60 + k * 58, 380 - (k * 97 % 190), 34, 60 + (k * 97 % 190)); else if (i === 10) { c.lineWidth = 12; c.strokeStyle = a; c.arc(256, 460, 60 + k * 44, Math.PI * 1.05, Math.PI * 1.95); c.stroke(); } else { c.lineWidth = 8; c.strokeStyle = a; c.arc(256, 290, 20 + k * 22, 0, 7); c.stroke(); } } words(b, 62, 54, a); });
  box(13, '#efe4cf', () => { c.strokeStyle = ink; c.lineWidth = 5; c.fillStyle = '#c9764a'; for (const [x, s] of [[130, 1], [330, 1.25]]) { c.beginPath(); c.moveTo(x - 60 * s, 380); c.lineTo(x - 60 * s, 270 - 20 * s); c.quadraticCurveTo(x - 50 * s, 200 - 30 * s, x - 14 * s, 180 - 30 * s); c.lineTo(x - 14 * s, 110); c.lineTo(x + 14 * s, 110); c.lineTo(x + 14 * s, 180 - 30 * s); c.quadraticCurveTo(x + 50 * s, 200 - 30 * s, x + 60 * s, 270 - 20 * s); c.lineTo(x + 60 * s, 380); c.closePath(); c.fill(); c.stroke(); } words('BREW KETTLES, 1891', 448, 38); });
  // the club's two seals, on posters
  for (const [i, bg, k, line, col] of [[14, '#f9ebd1', 'ring', 'OWN YOUR MEDIA HQ', '#13120f'], [15, '#c32f26', 'stripe', 'THEN GO OUTSIDE', '#f9ebd1']]) box(i, bg, () => { const S = canvasFlip(tex[k].image); c.save(); c.beginPath(); c.arc(256, 214, 150, 0, 7); c.clip(); c.drawImage(S, 106, 64, 300, 300); c.restore(); words(line, 440, i === 14 ? 30 : 34, col); });
  const f = tex['front-dusk'].image; if (f) { const S = document.createElement('canvas'); S.width = 512; S.height = 512; const q = S.getContext('2d'); q.translate(0, 512); q.scale(1, -1); q.drawImage(f, f.width * .39, f.height * .13, f.width * .18, f.width * .125, 0, 0, 512, 512); box(12, '#000', () => c.drawImage(S, 0, 0)); }
  t.needsUpdate = true; return t;
}
function drawMonitors() {
  const t = canvasTexture(1536, 864), c = t.image.getContext('2d'); let r = 7; const rnd = () => (r = (r * 16807) % 2147483647) / 2147483647;
  for (let i = 0; i < 6; i++) {
    const dark = i % 3 === 1; c.save(); c.translate((i % 3) * 512, (i / 3 | 0) * 288); c.beginPath(); c.rect(0, 0, 512, 288); c.clip(); c.fillStyle = dark ? '#1f1c1a' : '#f1ece2'; c.fillRect(0, 0, 512, 288); c.fillStyle = dark ? '#2d2825' : '#dfd6c5'; c.fillRect(0, 0, 512, 20); c.fillRect(0, 20, 84, 268); c.fillStyle = dark ? '#6b615a' : '#b5a991'; for (let k = 0; k < 9; k++) c.fillRect(12, 36 + k * 22, 28 + rnd() * 34, 6);
    if (i % 3 === 0) for (let k = 0; k < 11; k++) { c.fillStyle = k % 4 === 3 ? '#c9974a' : '#33506b'; const q = 30 + rnd() * 150; c.fillRect(112 + k * 34, 258 - q, 22, q); }
    if (i % 3 === 1) for (let k = 0; k < 15; k++) { let q = 104 + (k * 7 % 4) * 16; for (let j = 0; j < 4 && q < 440; j++) { c.fillStyle = ['#e0a96d', '#8fb0a2', '#a99c90', '#c9764a'][(k + j * 3) % 4]; const l = 20 + rnd() * 70; c.fillRect(q, 38 + k * 16, l, 5); q += l + 9; } }
    if (i % 3 === 2) { for (let k = 0; k < 6; k++) { c.fillStyle = ['#c9764a', '#5d6f4e', '#33506b', '#d9a441', '#8a5a34', '#a99c90'][(k + i) % 6]; c.fillRect(104 + (k % 3) * 132, 40 + (k / 3 | 0) * 122, 120, 108); } } c.restore();
  }
  t.needsUpdate = true; return t;
}
const plates = {};
function drawCabPanel() { const t = plates.cab, c = t.image.getContext('2d'); c.fillStyle = '#b98d42'; c.fillRect(0, 0, 256, 676); c.textAlign = 'center'; c.textBaseline = 'middle';
  ['3', '2', '1'].forEach((s, i) => { const l = 2 - i, on = cab.to === l; c.fillStyle = on ? '#fff0cf' : plates.hover === l ? '#4a3a28' : '#2b221a'; c.beginPath(); c.arc(128, 120 + i * 216, 84, 0, 7); c.fill(); c.fillStyle = on ? '#2b221a' : '#fff0cf'; c.font = '600 104px ' + TYPE; c.fillText(s, 128, 128 + i * 216); }); t.needsUpdate = true; }
function drawSwitch() { const t = plates.dusk, c = t.image.getContext('2d'), n = L.state.sky; c.fillStyle = '#b98d42'; c.fillRect(0, 0, 300, 460); c.textAlign = 'left'; c.textBaseline = 'middle'; c.font = '600 44px ' + TYPE; c.fillStyle = '#2b221a'; SKIES.forEach((s, i) => c.fillText(s, 112, 94 + i * 136)); c.beginPath(); c.roundRect(24, 50, 72, 360, 36); c.fill(); c.fillStyle = ['#ffe9b8', '#e0803a', '#8fa6d8'][n]; c.beginPath(); c.arc(60, 94 + n * 136, 29, 0, 7); c.fill(); t.needsUpdate = true; }
// the light panel on each floor: how bright it is inside, and what time it is outside
const lightPanel = panel(900, 620), MEET_AT = [[0, [4.35, .33, 1.1], 0], [1, [3.6, 7.93, 5.68], 0], [2, [3.6, 7.93, 11.4], 0]], LIGHTS_AT = [[0, [4.35, .33, 1.52], 0], [1, [3.6, 7.93, 6.1], 0], [2, [3.6, 7.93, 10.98], 0]];
function drawLights() { const p = lightPanel, q = L.state; p.clear(); p.text('Lights', 40, 84, { size: 54, weight: 900 }); SETTINGS.forEach((s, i) => p.button(s, 40 + i * 278, 116, 264, 140, () => setLights(s), { on: q.setting === s, size: 52 })); p.text('Outside', 40, 370, { size: 54, weight: 900 }); SKIES.forEach((s, i) => p.button(s, 40 + i * 278, 402, 264, 140, () => setSky(i), { on: q.sky === i, size: 48 })); if (renderer.xr.isPresenting && sharp.fps) p.text(`Picture size ${(sharp.made * sharp.now).toFixed(2)}, ${sharp.fps.toFixed()} of ${Math.round(sharp.want)} a second`, 860, 596, { size: 26, weight: 500, color: '#c4b5a2', align: 'right' }); p.done(); }   // the small line says how the headset is keeping up
function drawDarts() {
  const t = canvasTexture(512, 512), c = t.image.getContext('2d'), P = Math.PI / 10; c.translate(256, 256); const seg = (i, r0, r1, col) => { c.fillStyle = col; c.beginPath(); c.arc(0, 0, r1, (i - .5) * P, (i + .5) * P); c.arc(0, 0, r0, (i + .5) * P, (i - .5) * P, true); c.fill(); };
  for (let i = 0; i < 20; i++) { const k = i % 2; seg(i, 20, 200, k ? '#e6dcc4' : '#1f1c1a'); seg(i, 112, 124, k ? '#1f6a43' : '#a3282a'); seg(i, 188, 200, k ? '#1f6a43' : '#a3282a'); }
  for (const [r, col] of [[20, '#1f6a43'], [9, '#a3282a']]) { c.fillStyle = col; c.beginPath(); c.arc(0, 0, r, 0, 7); c.fill(); }
  c.fillStyle = '#efe4cf'; c.font = '600 30px ' + TEXT; c.textAlign = 'center'; c.textBaseline = 'middle'; [6, 10, 15, 2, 17, 3, 19, 7, 16, 8, 11, 14, 9, 12, 5, 20, 1, 18, 4, 13].forEach((n, i) => c.fillText(n, Math.cos(i * P) * 226, Math.sin(i * P) * 226)); t.needsUpdate = true; return t;
}
function drawMenu() {
  const t = canvasTexture(1774, 640), c = t.image.getContext('2d'); c.fillStyle = '#1d211f'; c.fillRect(0, 0, 1774, 640); c.fillStyle = '#efe4cf'; c.textBaseline = 'alphabetic'; c.textAlign = 'center'; c.font = '600 96px ' + TYPE; c.fillText('On tap', 887, 108); c.fillStyle = '#c9764a'; c.fillRect(787, 132, 200, 5);
  [['River Road Lager', '4.6'], ['Limestone Pale Ale', '5.4'], ['Vat No. 2 Amber', '5.8'], ['North Side IPA', '6.5'], ['Cooper\u2019s Wheat', '4.9'], ['Old Flywheel Stout', '6.1'], ['Copper Kettle Red', '5.5'], ['Last Call Porter', '6.8'], ['Bridge City Cider', '5.0'], ['House root beer', '0.0']].forEach(([n, p], i) => { const x = i < 5 ? 90 : 960, y = 222 + (i % 5) * 88; c.textAlign = 'left'; c.fillStyle = '#e0a96d'; c.font = '600 44px ' + TYPE; c.fillText(i + 1, x, y); c.fillStyle = '#efe4cf'; c.font = '500 46px ' + TEXT; c.fillText(n, x + 66, y); c.textAlign = 'right'; c.fillStyle = '#a99c90'; c.font = '400 38px ' + TEXT; c.fillText(p + '%', x + 724, y); });
  t.needsUpdate = true; return t;
}
function screens() {
  board = new Board([drawn('Own Your\nMedia HQ', ['Press the screen for the next slide.']), drawn('Your slides\ngo here', ['Choose “Use my pictures” below the view.', 'They stay on your computer.'])]);
  const art = drawArt(), artMat = new THREE.MeshBasicMaterial({ map: art }), mon = drawMonitors(), monMat = new THREE.MeshBasicMaterial({ map: mon, toneMapped: false }); arts.push(artMat);
  plates.cab = canvasTexture(256, 676); plates.dusk = canvasTexture(300, 460);
  for (const s of H.screens) {
    if (/^art(9|10|11)$/.test(s.kind)) continue;   // myStereo's screen hangs there now
    let m; const g = G[s.setup];
    if (s.kind === 'conf' || s.kind === 'boss') m = quad(s, board.texture); else if (s.kind === 'desk4') { m = crop(quad(s, null, monMat), 512, 288, 512, 288, 1536, 864); D3.desk = m; }
    else if (s.kind === 'cab') { m = quad(s, plates.cab); plates.cabMesh = m; } else if (s.kind === 'dusk') m = quad(s, null, new THREE.MeshBasicMaterial({ map: plates.dusk }));
    else if (s.kind === 'darts') { const mat = new THREE.MeshBasicMaterial({ map: drawDarts(), transparent: true }); arts.push(mat); m = quad(s, null, mat); }
    else if (s.kind === 'menu') { const mat = new THREE.MeshBasicMaterial({ map: drawMenu() }); arts.push(mat); m = quad(s, null, mat); }
    else if (s.kind.startsWith('art')) { const i = s.setup === 'L1' && s.at[1] === .36 && { art0: 14, art2: 15 }[s.kind] || +s.kind.slice(3), a = s.w / s.h, w = a < 1 ? 512 * a : 512, h = a < 1 ? 512 : 512 / a; m = crop(quad(s, null, artMat), (i % 4) * 512 + (512 - w) / 2, (i / 4 | 0) * 512 + (512 - h) / 2, w, h, 2048, 2048); }
    else { const i = +s.kind.slice(4) % 6; m = crop(quad(s, null, monMat), (i % 3) * 512, (i / 3 | 0) * 288, 512, 288, 1536, 864); }
    m.name = s.kind; (s.kind === 'desk4' ? riser.desk : g).add(m); if (s.kind === 'conf' || s.kind === 'boss') D3[s.kind] = m;
  }
  drawCabPanel(); drawSwitch(); drawLights(); crew = working(); wired();
}

// ---------- your own computer and your own music: screens you can press
const mac = computer({ meeting: () => crew?.on ? crew.code : '' }), panels = [], stereo = player(null, { say() {}, hushVideo() {}, ask() {} });   // panels: { m, l }
function pressable(m, l) { panels.push({ m, l }); return m; }
function wired() {
  const slides = [['Back', () => board.step(-1)], ['Next slide', () => board.step(1)]], strip = (m, w, h, gap, l) => { const s = new THREE.Mesh(new THREE.PlaneGeometry(w, h)); s.position.copy(m.position); s.rotation.copy(m.rotation); s.translateY(-m.geometry.parameters.height / 2 - gap - h / 2); s.translateZ(.012); m.parent.add(s); return pressable(s, l); };
  mac.screen(D3.conf, strip(D3.conf, 2.6, .17, .05, 1), slides); mac.screen(D3.boss, strip(D3.boss, 2.3, .15, .05, 2), slides);
  // the screen on your desk. Bigger makes it grow where it stands. Under it, too: the window onto your real keyboard
  const d = D3.desk, home = d.position.clone(), bar = strip(d, 1.04, .056, .014, 2), GROW = 1.4; let big = false, scr;
  const back = new THREE.Mesh(new THREE.BoxGeometry(d.geometry.parameters.width + .02, d.geometry.parameters.height + .02, .012), new THREE.MeshBasicMaterial({ color: '#14110f' })); back.position.z = -.008; back.visible = false; d.add(back);
  const size = on => { big = back.visible = on; d.scale.setScalar(on ? GROW : 1); d.position.copy(home); if (on) { d.position.y += d.geometry.parameters.height * (GROW - 1) / 2; d.position.z += .03; } scr.show(); };
  scr = mac.screen(d, bar, [], { on: () => big, press: () => size(!big) }, () => !keys_.can ? [] : [[realDesk.open ? 'Hide my keyboard' : 'See my keyboard', seeKeyboard], ...(realDesk.open ? [[realDesk.adjusting ? 'Done' : 'Adjust window', () => { realDesk.adjust(); mac.draw(); }]] : [])]); D3.deskSmall = () => { if (big && mac.status !== 'live') size(false); };
  realDesk.fit(DESK, [6.2, LEVEL[2] + .812, -4.5, 0]);
  riser.draw(); pressable(riser.pad, 2);
  for (const [l, at, yaw] of LIGHTS_AT) { const w = .52, h = w * 620 / 900, m = new THREE.Mesh(new THREE.PlaneGeometry(w, h), new THREE.MeshBasicMaterial({ map: lightPanel.map })), b = new THREE.Mesh(new THREE.BoxGeometry(w + .03, h + .03, .024).translate(0, 0, -.0135), surface({ color: '#c79a4b', metal: true, rough: .3 })); m.add(b); m.position.copy(v3(...at)); m.rotation.y = yaw; m.userData = { rows: lightPanel.rows, size: [w, h] }; floorGroup(l).add(m); pressable(m, l); D3['lights' + l] = m; }
  // working together: a panel beside the lights on every floor
  const others = crew.ui; for (const [l, at, yaw] of MEET_AT) { const w = .52, h = w * 620 / 900, m = new THREE.Mesh(new THREE.PlaneGeometry(w, h), new THREE.MeshBasicMaterial({ map: others.map })), b = new THREE.Mesh(new THREE.BoxGeometry(w + .03, h + .03, .024).translate(0, 0, -.0135), surface({ color: '#c79a4b', metal: true, rough: .3 })); m.add(b); m.position.copy(v3(...at)); m.rotation.y = yaw; m.userData = { rows: others.rows, size: [w, h] }; floorGroup(l).add(m); pressable(m, l); D3['meet' + l] = m; }
  panels.push({ m: crew.step, get l() { return crew.step.visible ? me.l : -1; } });
  // myStereo: over the juke box, and by the record player
  const put = (w, at, yaw, g, l) => { const h = w * 1020 / 1500, m = new THREE.Mesh(new THREE.PlaneGeometry(w, h), new THREE.MeshBasicMaterial({ toneMapped: false })), box = (q, c, z) => { const b = new THREE.Mesh(new THREE.BoxGeometry(w + q, h + q, .022), surface({ color: c, metal: c === '#c79a4b', rough: .3 })); b.position.z = z; m.add(b); }; box(.05, '#c79a4b', -.02); box(.02, '#14110f', -.014); m.position.copy(v3(...at)); m.rotation.y = yaw; g.add(m); stereo.attach(m, [w, h]); return pressable(m, l); };
  D3.juke = put(1.12, [9.52, 7.1, 2.02], -Math.PI / 2 - .12, G.L1, 0); D3.player = put(1.9, [-9.8, 3.66, LEVEL[2] + 1.86], Math.PI / 2, G.L3, 2); stereo.draw();
}
// ---------- working together with up to two others. What is the same for everyone: slides, the shared screen, lights and lamps, the sky, the fire, the bookcase, the elevator and the house tunes.
function working() {
  const tones = new THREE.Color(), lamps = () => [...L.levels].filter(([, v]) => v !== 1).map(([k]) => k).sort((a, b) => a - b);
  return together({
    canvas, scene, rig, camera, renderer, me, cab, L, mac, board, stereo, hands, audio, ui, nearScreen, screens: [D3.conf, D3.boss],
    eyes: v => camera.getWorldPosition(v), floor: () => base() + me.h,
    chime(here) { if (!audio()) return; const t = AC.currentTime; for (const [k, f] of (here ? [523, 784] : [784, 523]).entries()) tone(f, t + k * .16, .9, .07, 'sine', out, .01); },
    aside(list) { if (me.seat || me.inCab) return; for (const [x, y] of list) { const f = floorAt(x, y); if (f === null) continue; if (renderer.xr.isPresenting) place(x, y); else { me.path = null; me.x = x; me.y = y; setH(); } return; } },
    sendCab: l => sendCab(l, true), light: l => falls[l], level: y => y > LEVEL[2] - .8 ? 2 : y > LEVEL[1] - .8 ? 1 : 0, tone: () => tones.setRGB(1, .95, .88).multiplyScalar(crewTone()),
    acts: Object.fromEntries(['coffee', 'deskbell', 'whistle', 'bell', 'tap', 'tap1'].map(k => [k, () => ACT[k]()])),
    states: {
      setting: { get: () => L.state.setting, set: v => { if (SETTINGS.includes(v)) { L.set({ setting: v }, still); drawLights(); ui(); mirrors(); } } },
      sky: { get: () => L.state.sky, set: v => { if ([0, 1, 2].includes(v)) setSky(v); } },
      off: { get: lamps, set: v => { if (!Array.isArray(v)) return; for (const k of L.levels.keys()) if (L.lampOn(k) === v.includes(k)) L.pressLamp(k, !v.includes(k)); mirrors(); } },
      desk: { get: () => +riser.target.toFixed(3), set: v => riser.follow(v) }, fire: { get: () => fire.on, set: v => { if (fire.on !== !!v) ACT.fire(); } }, book: { get: () => book.open, set: v => { if (book.open !== !!v) toggleBook(); } },
      music: { get: () => stereo.state, set: v => stereo.follow(v), same: v => `${v.title}|${v.on}|${v.on && v.home}` },
    },
  });
}
const crewTone = () => ({ Bright: .62, Soft: .55, Low: .43 })[L.state.setting] ?? .55;   // people carry no light of their own, so they are dimmed with the room
// ---------- your real desk: a window in the one here onto your own keyboard, as in the Runaway Anchor (desk.js)
const realDesk = makeDesk({ camera, scene: { background: new THREE.Color('#14110f') } }), DESK = { get group() { return riser.desk; }, hits: [], glow: () => night ? .45 : 1 }, keys_ = { mixed: false, get can() { return keys_.mixed && renderer.xr.isPresenting; } };   // mixed: this headset can show the real room
const deskSeat = () => riser.up ? riser.spot : riser.seat;
// A visit can't change its kind, so the first press ends this one and starts the other straight away. The headset only allows that just after a press has been let go, and if it says no there is a button for it on the page.
function seeKeyboard() {
  if (realDesk.on) { if (realDesk.open) realDesk.shut(); else { if (me.seat !== deskSeat()) { placeSeat(deskSeat()); } realDesk.reveal(); } mac.draw(); return; }
  const s = renderer.xr.getSession(); if (!s) return;
  s.addEventListener('select', async () => { $('atdesk').hidden = false; const over = new Promise(ok => { s.addEventListener('end', ok, { once: true }); }); await s.end(); await over; enter(true); }, { once: true });
}
const PR = new THREE.Raycaster(), wash = new THREE.Mesh(new THREE.PlaneGeometry(1, 1), new THREE.MeshBasicMaterial({ color: '#ffd9a0', transparent: true, opacity: .28, depthWrite: false, toneMapped: false })); wash.visible = false; wash.renderOrder = 8;
function panelAt(o, d, reach = 10) {   // the button you point at on one of those screens, or the screen itself
  PR.set(o, d); PR.far = reach; let best = null; for (const { m, l } of panels) { if (l !== me.l) continue; const q = PR.intersectObject(m, false)[0]; if (q && d.dot(tmp.set(0, 0, 1).applyQuaternion(m.quaternion)) < 0 && (!best || q.distance < best.distance)) best = q; }
  if (!best) return null; for (let k = .15; k < best.distance - .45; k += .1) { const x = o.x + d.x * k, y = -(o.z + d.z * k), t = rawAt(x, y); if (t !== null && t >= 2.05 && o.y + d.y * k < LEVEL[me.l] + 2.6) return null; }
  const { x, y } = best.uv, row = (best.object.userData.rows || []).findLast(r => x > r.left && x < r.right && 1 - y > r.top && 1 - y < r.bottom); return { m: best.object, row, at: best.point, far: best.distance };
}
function washOver(p) { wash.visible = !!p?.row; if (!p?.row) return; const [w, h] = p.m.userData.size, r = p.row; if (wash.parent !== p.m) p.m.add(wash); wash.scale.set(w * (r.right - r.left), h * (r.bottom - r.top), 1); wash.position.set(((r.left + r.right) / 2 - .5) * w, (.5 - (r.top + r.bottom) / 2) * h, .004); }

// ---------- sound, made on the spot
let AC = null, out = null;
function audio() { if (!AC) { try { AC = new (window.AudioContext || window.webkitAudioContext)(); out = AC.createGain(); out.gain.value = .55; const k = AC.createDynamicsCompressor(); out.connect(k); k.connect(AC.destination); } catch { return null; } } if (AC.state === 'suspended') AC.resume(); return AC; }
function tone(f, at, len, vol, type = 'sine', to = out, attack = .005) { const o = AC.createOscillator(), g = AC.createGain(); o.type = type; o.frequency.value = f; g.gain.setValueAtTime(0, at); g.gain.linearRampToValueAtTime(vol, at + attack); g.gain.exponentialRampToValueAtTime(.0001, at + len); o.connect(g); g.connect(to); o.start(at); o.stop(at + len + .05); return o; }
let noiseBuf = null;
function hiss(at, len, vol, freq, q = .7, type = 'bandpass', to = out, attack = .02) { if (!noiseBuf) { noiseBuf = AC.createBuffer(1, AC.sampleRate * 2, AC.sampleRate); const d = noiseBuf.getChannelData(0); for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1; } const s = AC.createBufferSource(), f = AC.createBiquadFilter(), g = AC.createGain(); s.buffer = noiseBuf; s.loop = true; f.type = type; f.frequency.value = freq; f.Q.value = q; g.gain.setValueAtTime(0, at); g.gain.linearRampToValueAtTime(vol, at + attack); g.gain.setValueAtTime(vol, at + Math.max(attack, len * .7)); g.gain.linearRampToValueAtTime(0, at + len); s.connect(f); f.connect(g); g.connect(to); s.start(at); s.stop(at + len + .05); return { g, s }; }
const bell = (f, vol, len) => { const t = AC.currentTime; for (const [k, v, d] of [[1, 1, 1], [2.0, .6, .7], [2.76, .5, .5], [5.4, .3, .25], [.5, .5, 1.2]]) tone(f * k, t, len * d, vol * v, 'sine', out, .002); };

// ---------- the elevator
const cab = { y: 0, l: 0, to: 0, phase: 'open', t: 1, from: 0, doors: 1 }, leaves = [];
function elevatorDoors() {
  const metal = surface({ color: '#c79a4b', metal: true, rough: .25 });
  const make = (r, h, side, parent, y) => [-1, 1].map(s => {   // a curved sheet of glass that slides round the shaft
    const g = new THREE.Group(), th = .69, mid = side === 1 ? Math.PI : 0;   // three measures a cylinder from +z, which is -y here
    const a = new THREE.Mesh(new THREE.CylinderGeometry(r, r, h, 12, 1, true, s > 0 ? 0 : -th, th), glassMat()); a.position.y = h / 2; a.renderOrder = 6; g.add(a);
    for (const e of [.015, th - .015]) { const p = new THREE.Mesh(new THREE.BoxGeometry(.03, h, .03), metal); p.position.set(Math.sin(s * e) * r, h / 2, Math.cos(s * e) * r); p.rotation.y = s * e; g.add(p); }
    for (const z of [.02, h - .03]) { const p = new THREE.Mesh(new THREE.TorusGeometry(r, .014, 6, 12, th).rotateX(Math.PI / 2).rotateY(s > 0 ? Math.PI / 2 - Math.PI / 2 : 0), metal); p.visible = false; g.add(p); }
    g.position.set(SHAFT.x, y, -SHAFT.y); g.userData = { mid, s, th }; parent.add(g); return g;
  });
  LEVEL.forEach((z, l) => leaves.push({ l, set: make(1.2, 2.25, l === 0 ? 0 : 1, floorGroup(l), z) }));
  leaves.push({ side: 0, set: make(1.03, 2.18, 0, G.CAB, 0) }, { side: 1, set: make(1.03, 2.18, 1, G.CAB, 0) }); setDoors();
}
function setDoors() { for (const d of leaves) { const open = d.l !== undefined ? (d.l === cab.l && cab.phase !== 'moving' ? cab.doors : 0) : ((cab.l === 0 ? 0 : 1) === d.side && cab.phase !== 'moving' ? cab.doors : 0); for (const g of d.set) g.rotation.y = g.userData.mid + g.userData.s * g.userData.th * ease(open); } }
let hum = null;
function sendCab(l, told) { audio(); if (!told) crew?.called(l); if (cab.phase !== 'open') { return; } cab.to = l; drawCabPanel(); if (cab.l === l) { if (AC) bell(1200, .05, .6); return; } cab.phase = 'closing'; cab.t = 0; }
function runCab(dt) {
  if (cab.phase === 'open') return; cab.t += dt;
  if (cab.phase === 'closing') { cab.doors = Math.max(0, 1 - cab.t / .9); if (cab.t >= 1.0) { cab.phase = 'moving'; cab.t = 0; cab.from = cab.y; cab.time = 2.2 + 3.0 * Math.abs(cab.to - cab.l); if (AC) hum = hiss(AC.currentTime, cab.time, .09, 150, .9, 'bandpass', out, .5); if (AC) { const o = tone(74, AC.currentTime, cab.time, .05, 'triangle', out, .6); } } }
  else if (cab.phase === 'moving') { const k = Math.min(1, cab.t / cab.time); cab.y = cab.from + (LEVEL[cab.to] - cab.from) * ease(k); G.CAB.position.y = cab.y;
    if (me.inCab) { const l = cab.y > 6.9 ? 2 : cab.y > 2.3 ? 1 : 0; if (l !== me.l) { me.l = l; surroundings(); ui(); } }
    if (k === 1) { cab.l = cab.to; if (me.inCab) me.l = cab.l; cab.phase = 'opening'; cab.t = 0; if (AC) { bell(880, .07, 1.2); } surroundings(); ui(); } }
  else if (cab.phase === 'opening') { cab.doors = Math.min(1, cab.t / .9); if (cab.t >= .95) { cab.phase = 'open'; cab.doors = 1; } }
  setDoors();
}

// ---------- the bells and whistles
const book = { open: false, a: 0 }, fire = { on: true, k: 1 }, tap = { t: -1 }, tap1 = { t: -1 }, cup = { t: -1 }, puffs = []; let night = false, dim = 0, lift = 0, scope = false;
const D3 = {};
function sign(lines, w, h, at, yaw, g = G.L1) {   // painted letters: lines of text, size in metres, where the middle is
  const k = 512 / Math.max(w, h) * 2, t = canvasTexture(Math.round(w * k), Math.round(h * k)), c = t.image.getContext('2d'), W = t.image.width, H = t.image.height, row = H / lines.length;
  c.fillStyle = '#fff'; c.textAlign = 'center'; c.textBaseline = 'middle'; let size = row * .8; c.font = `600 ${size}px "Public Sans", sans-serif`; size *= Math.min(1, W * .96 / Math.max(...lines.map(l => c.measureText(l).width))); c.font = `600 ${size}px "Public Sans", sans-serif`;
  lines.forEach((l, i) => c.fillText(l, W / 2, row * (i + .5)));
  const m = new THREE.Mesh(new THREE.PlaneGeometry(w, h), new THREE.MeshBasicMaterial({ map: t, color: '#efe0c4', transparent: true, depthWrite: false })); m.position.copy(v3(...at)); m.rotation.y = yaw; m.renderOrder = 6; g.add(m);
}
function extras() {
  withoutOldName(G.L1); D3.signs = signs({ data: H.letters, seals: { ring: tex.ring, stripe: tex.stripe }, G, v3, surface });
  sign(['\u2190  Tap room'], 3.2, .5, [6.3, .35, 2.9], 0); sign(['Tap room'], 2.3, .46, [3.55, 2.5, 3.35], -Math.PI / 2); sign(['Conference', 'room'], .82, .36, [4.95, 4.47, 6.22], -Math.PI / 2, G.L2);
  const flame = new THREE.ShaderMaterial({ transparent: true, depthWrite: false, side: THREE.DoubleSide, blending: THREE.AdditiveBlending, uniforms: { t: U.t, k: { value: 1 } }, vertexShader: 'varying vec2 u; varying float s; void main(){ u=uv; s=position.z*9.+position.x; gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.); }',
    fragmentShader: `varying vec2 u; varying float s; uniform float t,k; float h(vec2 p){return fract(sin(dot(p,vec2(41.3,289.1)))*43758.5);} float n(vec2 p){vec2 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);return mix(mix(h(i),h(i+vec2(1,0)),f.x),mix(h(i+vec2(0,1)),h(i+vec2(1,1)),f.x),f.y);}
      void main(){ vec2 p=vec2(u.x*5.+floor(s),u.y*2.6-t*1.9); float q=n(p)*.6+n(p*2.1+3.)*.3+n(p*4.3)*.15; float e=(1.-pow(abs(u.x*2.-1.),2.))*1.15-u.y*1.25+q*.75-.42; float a=smoothstep(.0,.55,e)*k; gl_FragColor=vec4(mix(vec3(1.,.22,.03),vec3(1.,.78,.35),smoothstep(.15,.8,e))*a*.85,1.); #include <tonemapping_fragment>\n #include <colorspace_fragment>\n }`.replace('#include <tone', '\n#include <tone') });
  D3.flames = new THREE.Group(); for (let i = 0; i < 3; i++) { const m = new THREE.Mesh(new THREE.PlaneGeometry(1.1 - i * .12, .74 - i * .08).translate(0, .37, (i - 1) * .11), flame); D3.flames.add(m); } D3.flames.position.copy(v3(...H.fire)); D3.flames.position.y += .08; D3.flames.rotation.y = -Math.PI / 2; D3.flames.children.forEach(m => { m.renderOrder = 5; }); G.L3.add(D3.flames); D3.flame = flame;
  D3.vinyl = vinyl({ parent: G.L3, bin: H.bin, music: stereo, press: m => pressable(m, 2), v3, still, click: () => { if (audio()) hiss(AC.currentTime, .16, .10, 1800, .8, 'bandpass', out, .01); } });
  const lit = o => surface({ color: o.color, metal: !!o.metalness, rough: o.roughness, glow: o.emissive, glowK: o.emissiveIntensity, two: !!o.side });   // a small thing, lit by the room round it
  const bellPts = [[.0, 0], [.03, 0], [.05, -.03], [.075, -.1], [.09, -.2], [.12, -.28], [.16, -.31], [.15, -.315]].map(p => new THREE.Vector2(...p));
  D3.bell = new THREE.Group(); const bm = new THREE.Mesh(new THREE.LatheGeometry(bellPts, 32), lit({ color: '#d0a04c', metalness: 1, roughness: .2, side: THREE.DoubleSide })), cl = new THREE.Mesh(new THREE.SphereGeometry(.03, 14, 10), lit({ color: '#333', roughness: .5 })), rope = new THREE.Mesh(new THREE.CylinderGeometry(.006, .006, .3), lit({ color: '#c9b48c' })); cl.position.y = -.31; rope.position.y = -.46; D3.bell.add(bm, cl, rope); D3.bell.position.copy(v3(...H.bell)); G.L3.add(D3.bell); D3.ring = 0;
  const glass = glassMat(), pint = new THREE.Mesh(new THREE.CylinderGeometry(.043, .034, .15, 24, 1, true), glass), beer = new THREE.Mesh(new THREE.CylinderGeometry(.041, .033, .138, 24).translate(0, .069, 0), lit({ color: '#d98a1e', roughness: .15, emissive: '#7a3d05', emissiveIntensity: .35 })), foam = new THREE.Mesh(new THREE.CylinderGeometry(.0415, .0415, .018, 24), lit({ color: '#fff4dc', roughness: .9, emissive: '#6b5a40', emissiveIntensity: .5 })), stream = new THREE.Mesh(new THREE.CylinderGeometry(.005, .004, .21), beer.material);
  pint.position.y = .076; pint.renderOrder = 7; D3.tap = new THREE.Group(); D3.tap.add(pint, beer, foam, stream); D3.tap.position.copy(v3(...H.tap)); beer.scale.y = .001; foam.visible = stream.visible = false; stream.position.y = .13; tap.g = D3.tap; G.L3.add(D3.tap); tap1.g = D3.tap.clone(); tap1.g.position.copy(v3(...H.tap2)); tap1.g.children.forEach(m => { m.renderOrder = m.renderOrder; }); G.L1.add(tap1.g);
  D3.cup = new THREE.Group(); const mug = new THREE.Mesh(new THREE.LatheGeometry([[0, 0], [.025, 0], [.036, .055], [.032, .055], [.022, .006], [0, .006]].map(p => new THREE.Vector2(...p)), 24), lit({ color: '#f3efe6', roughness: .35, emissive: '#5a5246', emissiveIntensity: .6 })), cof = new THREE.Mesh(new THREE.CircleGeometry(.031, 24).rotateX(-Math.PI / 2), lit({ color: '#6b3b17', roughness: .3, emissive: '#3a1c08', emissiveIntensity: .5 })); D3.cof = cof; cof.position.y = .008; D3.cup.add(mug, cof); D3.cup.position.copy(v3(-8, 3.12, 4.6 + .962)); D3.cup.visible = false; G.L2.add(D3.cup);
  const st = canvasTexture(64, 64), q = st.image.getContext('2d'), gr = q.createRadialGradient(32, 32, 2, 32, 32, 31); gr.addColorStop(0, 'rgba(255,255,255,.55)'); gr.addColorStop(1, 'rgba(255,255,255,0)'); q.fillStyle = gr; q.fillRect(0, 0, 64, 64); st.needsUpdate = true; D3.steam = st;
}
function puff(pos, dir, size, life) { const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: D3.steam, transparent: true, depthWrite: false, opacity: .6 })); s.position.copy(pos); s.renderOrder = 8; scene.add(s); puffs.push({ s, v: dir, size, life, t: 0 }); }
async function setSky(n) { if (L.state.sky === n && !L.skyNext) return; L.skyNext = n; if (n === 2 && !cityUniforms.frontDark.value && !await nightLoad()) n = 1; if (L.skyNext === null || L.skyNext < n) return; L.skyNext = null; night = n > 0; L.set({ sky: n }, still); drawSwitch(); drawLights(); ui(); mirrors(); }   // 0 morning, 1 evening, 2 night
function setLights(name) { L.set({ setting: name }, still); L.allOn(); drawLights(); ui(); mirrors(); }
const setNight = on => setSky(+on);
function toggleBook() { book.open = !book.open; const t = audio() && AC.currentTime; if (AC) { hiss(t, 1.7, .12, 260, 1.2, 'bandpass', out, .2); tone(92, t, .25, .12, 'square'); tone(60, t + 1.65, .3, .2, 'triangle'); } if (!book.open && me.l === 2 && me.x < -5 && me.y < -3.2) { me.path = null; } }
const pour = p => { if (p.t >= 0 && p.t < 4) return; p.t = 0; if (audio()) hiss(AC.currentTime, 3.2, .06, 1500, .8, 'bandpass', out, .1); };
const ACT = {
  call1: () => sendCab(0), call2: () => sendCab(1), call3: () => sendCab(2), conf: () => { board.step(1); }, boss: () => { board.step(1); }, dusk: () => { if (audio()) tone(180, AC.currentTime, .09, .25, 'square'); setSky((L.state.sky + 1) % 3); }, scope: () => lookThrough(true),
  coffee: () => { if (cup.t >= 0 && cup.t < 4) return; cup.t = 0; D3.cup.visible = true; if (audio()) { const t = AC.currentTime; hiss(t, .5, .12, 900, 1, 'bandpass'); hiss(t + .4, 3, .06, 420, 1.2); tone(98, t + .4, 3, .06, 'sawtooth', out, .3); } },
  deskbell: () => { if (audio()) bell(2093, .14, 1.8); }, record: () => stereo.playAt('office'),
  fire: () => { fire.on = !fire.on; if (audio()) hiss(AC.currentTime, .6, .12, fire.on ? 700 : 2400, .6); }, book: toggleBook,
  whistle: () => { if (audio()) { const t = AC.currentTime; hiss(t, 2.4, .16, 2400, .5, 'highpass', out, .08); for (const f of [392, 494, 587, 784]) { const o = tone(f, t, 2.6, .1, 'triangle', out, .15); o.frequency.setValueAtTime(f * .9, t); o.frequency.linearRampToValueAtTime(f, t + .25); o.frequency.setValueAtTime(f, t + 2); o.frequency.linearRampToValueAtTime(f * .82, t + 2.5); } } for (let i = 0; i < 16; i++) setTimeout(() => puff(v3(-6.5, -2.95, 9.2 + 2.2), new THREE.Vector3((Math.random() - .5) * .5, .9 + Math.random() * .5, .25 + (Math.random() - .5) * .4), .3, 1.8), i * 130); },
  bell: () => { D3.ring = 1; if (audio()) bell(523, .2, 4.5); }, tap: () => pour(tap), tap1: () => pour(tap1), juke: () => stereo.playAt('tap'),
};
const LABEL = { record: () => stereo.playing ? 'Stop the music' : 'Play music', fire: () => fire.on ? 'Put the fire out' : 'Light the fire', dusk: () => ['Turn it to evening', 'Turn it to night', 'Back to morning'][L.state.sky], book: () => book.open ? 'Close the bookcase' : 'Pull the green book', tap: () => tap.t >= 4 ? 'Pour another' : 'Pour a beer', tap1: () => tap1.t >= 4 ? 'Pour another' : 'Pour a beer', juke: () => stereo.playing ? 'Stop the music' : 'Play music' };
const act = h => { if (!h.lamp) { ACT[h.id](); crew?.acted(h.id); return; } if (audio()) tone(1400, AC.currentTime, .03, .12, 'square'); L.pressLamp(h.lamp); mirrors(); };
let before = null;
function lookThrough(on) {   // the telescope: a long lens on the tallest towers
  if (on === scope || renderer.xr.isPresenting && on) return; scope = on; document.body.classList.toggle('scope', on); camera.near = on ? .5 : .08;
  if (on) { scopeLoad(); before = { ...me }; me.path = null; me.seat = null; me.x = 1.5; me.y = 12.4; me.yaw = .1; me.pitch = .075; height = LEVEL[2] + 1.5; } else if (before) { Object.assign(me, { x: before.x, y: before.y, yaw: 0, pitch: 0 }); const p = nearestFloor(me.x, me.y, 3); if (p) [me.x, me.y] = p; before = null; } shown = ''; ui();
}
function runExtras(dt, now) { riser?.tick(dt);
  L.tick(dt, me.l); runMirrors();
  dim += ((me.l === 2 && me.x < -5 && me.y < -3.7 ? 1 : 0) - dim) * Math.min(1, dt * 3);   // eyes get used to the hidden room
  lift += (+(meeting() || inTap()) - lift) * Math.min(1, dt * 3);   // and to the corner rooms, which are dim in the morning
  renderer.toneMappingExposure = L.now.exposure * (1 - dim * (.5 - .25 * U.dusk.value)) * (1 + .35 * lift * (1 - U.dusk.value));
  const w = book.open ? 1 : 0; if (book.a !== w) { book.a = still ? w : clamp(book.a + Math.sign(w - book.a) * dt / 1.6, 0, 1); G.BOOK.rotation.y = 1.75 * ease(book.a); }
  fire.k += ((fire.on ? 1 : 0) - fire.k) * Math.min(1, dt * 3); if (Math.abs(+fire.on - fire.k) < .004) fire.k = +fire.on; L.fire(fire.k); D3.flame.uniforms.k.value = fire.k; D3.flames.visible = fire.k > .02 && me.l === 2;
  D3.vinyl.tick(dt); crew?.tick(dt, performance.now());
  stereo.hear({ tap: me.l === 0 ? 1 / (1 + .1 * Math.hypot(me.x - 9.5, me.y - 7.3)) : me.l === 1 ? .09 : .03, office: me.l === 2 ? 1 / (1 + .1 * Math.hypot(me.x + 9.5, me.y - 4.2)) : me.l === 1 ? .09 : .03 });
  D3.deskSmall?.(); stereo.move(me.l === 0 && Math.hypot(me.x - 9.52, me.y - 7.1) < 10.3 ? 'tap' : me.l === 2 && Math.hypot(me.x + 9.8, me.y - 3.66) < 10.3 ? 'office' : '');   // as far as its buttons can be pressed from
  mac.near(nearScreen() || me.l === 2 && me.x > 2.5);
  if (D3.ring > 0) { D3.ring = Math.max(0, D3.ring - dt / 3.5); D3.bell.rotation.x = Math.sin((1 - D3.ring) * 24) * .5 * D3.ring; }
  for (const p of [tap, tap1]) if (p.t >= 0 && p.t < 4) { p.t = Math.min(4, p.t + dt); const k = clamp(p.t / 3.2, .001, 1), [, beer, foam, stream] = p.g.children; beer.scale.y = k; foam.visible = p.t > .4; foam.position.y = .138 * k + .006; stream.visible = p.t < 3.2; }
  if (cup.t >= 0) { const o = cup.t; cup.t += dt; D3.cof.position.y = .008 + .04 * clamp((cup.t - .5) / 2.8, 0, 1); D3.cof.scale.setScalar(.72 + .28 * clamp((cup.t - .5) / 2.8, 0, 1)); if (Math.floor(cup.t * 3) !== Math.floor(o * 3) && cup.t < 9 && cup.t > 1) puff(D3.cup.position.clone().add(new THREE.Vector3(0, .07, 0)), new THREE.Vector3((Math.random() - .5) * .05, .12, 0), .07, 1.6); }
  for (let i = puffs.length; i--;) { const p = puffs[i]; p.t += dt; const k = p.t / p.life; if (k >= 1) { scene.remove(p.s); p.s.material.dispose(); puffs.splice(i, 1); continue; } p.s.position.addScaledVector(p.v, dt); p.s.scale.setScalar(p.size * (1 + 3 * k)); p.s.material.opacity = .45 * (1 - k); }
}

// ---------- where you are
const me = { x: 0, y: -6.9, l: 0, h: 0, yaw: 0, pitch: 0, seat: null, path: null, inCab: false, trip: 0 };
const facing = (x, y, tx, ty) => Math.atan2(-(tx - x), ty - y), base = () => me.inCab ? cab.y : LEVEL[me.l];
function nearestFloor(x, y, reach = 1.6) { if (floorAt(x, y) !== null) return [x, y]; let best = null, d = reach; for (let a = -reach; a <= reach; a += .1) for (let b = -reach; b <= reach; b += .1) { const l = Math.hypot(a, b); if (l < d && floorAt(x + a, y + b) !== null) { d = l; best = [x + a, y + b]; } } return best; }
const clear = (a, b) => { const l = Math.hypot(b[0] - a[0], b[1] - a[1]), n = Math.ceil(l / .05); let h = floorAt(...a); for (let i = 1; i <= n; i++) { const f = floorAt(a[0] + (b[0] - a[0]) * i / n, a[1] + (b[1] - a[1]) * i / n); if (f === null || Math.abs(f - h) > .27) return false; h = f; } return true; };
function route(from, to) {   // shortest way over the floor grid, then pulled straight
  const { nx, ny, x0, y0, step } = grid, N = nx * ny, ok = new Int16Array(N).fill(-2), at = c => { if (ok[c] === -2) { const f = floorAt(x0 + (c % nx) * step, y0 + Math.floor(c / nx) * step); ok[c] = f === null ? -1 : Math.round(f * 100); } return ok[c]; };
  const s = cell(...from), e = cell(...to), prev = new Int32Array(N).fill(-1), dist = new Float32Array(N).fill(Infinity), buckets = [[s]]; dist[s] = 0; prev[s] = s;
  search: for (let b = 0; b < buckets.length; b++) for (const c of buckets[b] || []) { if (dist[c] < b - .001) continue; if (c === e) break search; const i = c % nx, j = (c - i) / nx;
    for (let dj = -1; dj <= 1; dj++) for (let di = -1; di <= 1; di++) { if (!di && !dj || i + di < 0 || i + di >= nx || j + dj < 0 || j + dj >= ny) continue; const n = c + dj * nx + di; if (at(n) < 0 || Math.abs(at(n) - Math.max(0, at(c))) > 27) continue; const d = dist[c] + (di && dj ? 1.414 : 1); if (d < dist[n] - .001) { dist[n] = d; prev[n] = c; (buckets[Math.floor(d)] ||= []).push(n); } } }
  if (prev[e] < 0) return null; const pts = []; for (let c = e; c !== s; c = prev[c]) pts.unshift([x0 + (c % nx) * step, y0 + Math.floor(c / nx) * step]); pts.push(to);
  const o = []; let a = from, k = 0; while (k < pts.length) { let far = k; for (let q = pts.length - 1; q > k; q -= Math.max(1, pts.length >> 6)) if (clear(a, pts[q])) { far = q; break; } a = pts[far]; o.push(a); k = far + 1; } return o;
}
const setH = () => { me.h = floorAt(me.x, me.y) ?? me.h; me.inCab = inShaft(me.x, me.y) < 1.0 && (me.inCab || cab.l === me.l); };
function stand() { if (scope) lookThrough(false); if (!me.seat) return; const s = me.seat, p = nearestFloor(s.x - Math.sin(s.yaw) * .1, s.y + Math.cos(s.yaw) * .1, 3) || ARRIVE[me.l].at; me.seat = null; [me.x, me.y] = p; setH(); ui(); }
const taken = s => !!crew?.near(s.x, s.y, LEVEL[s.l]);
function sit(s) { if (taken(s)) { const p = nearestFloor(s.x, s.y, 3); if (p) { [me.x, me.y] = p; setH(); } return; } me.path = null; me.inCab = false; me.l = s.l; me.seat = s; me.x = s.x; me.y = s.y; me.h = s.z - LEVEL[s.l]; me.yaw = s.yaw; me.pitch = 0; surroundings(); ui(); }
function walkTo(x, y, then) {
  stand(); const p = nearestFloor(x, y, 2), from = nearestFloor(me.x, me.y); const r = p && from && route(from, p); if (!r) return false;
  if (still) { [me.x, me.y] = p; setH(); then?.(); ui(); return true; }
  me.path = { pts: r, then, speed: Math.max(WALK * 1.25, r.reduce((l, q, i) => l + Math.hypot(q[0] - (i ? r[i - 1][0] : me.x), q[1] - (i ? r[i - 1][1] : me.y)), 0) / 5) }; return true;
}
function arriveAt(l, a = ARRIVE[l]) { me.l = l; me.inCab = false; me.seat = null; me.path = null; [me.x, me.y] = a.at; me.h = 0; me.yaw = facing(...a.at, ...a.look); me.pitch = 0; surroundings(); ui(); }
async function visit(l, a = ARRIVE[l]) {   // walk to the elevator, ride it, step out
  if (!renderer.xr.isPresenting) stand(); const trip = ++me.trip, live = () => trip === me.trip, until = async f => { for (let i = 0; i < 400 && live() && !f(); i++) await wait(50); return live() && f(); }; audio();
  if (renderer.xr.isPresenting) { if (cab.phase === 'open') { me.l = l; me.inCab = false; cab.l = cab.to = l; cab.y = LEVEL[l]; G.CAB.position.y = cab.y; setDoors(); place(...a.at, facing(...a.at, ...a.look)); surroundings(); ui(); } return; }
  if (still) { arriveAt(l, a); return; }
  const walk = (x, y) => new Promise(done => { let ok = walkTo(x, y, () => done(true)); if (!ok) done(false); else { const t = setInterval(() => { if (!live() || !me.path) { clearInterval(t); done(live()); } }, 60); } });
  if (l !== me.l || me.inCab) {
    if (!me.inCab) { me.waiting = true; const door = me.l === 0 ? [0, -3.55] : [0, me.l === 1 ? .25 : .1]; if (cab.phase === 'open' && cab.l !== me.l) sendCab(me.l); await walk(...door); if (!live()) return; if (!await until(() => cab.phase === 'open' && cab.l === me.l)) return; await walk(SHAFT.x, SHAFT.y); if (!live() || !me.inCab) return; }
    if (!await until(() => cab.phase === 'open')) return; me.turn = l === 0 ? Math.PI : 0; if (cab.l !== l) { sendCab(l); if (!await until(() => cab.phase === 'open' && cab.l === l)) return; }
  }
  if (!await walk(...a.at)) return; me.turn = facing(...a.at, ...a.look);
}
function move(dx, dy) {   // slide along whatever is in the way
  if (me.seat || scope) stand(); me.path = null; me.turn = undefined; me.trip++; const n = Math.ceil(Math.hypot(dx, dy) / .08); dx /= n; dy /= n;
  for (let i = 0; i < n; i++) for (const [a, b] of [[dx, dy], [dx, 0], [0, dy]]) { const f = floorAt(me.x + a, me.y + b); if (f !== null && Math.abs(f - me.h) < .27) { me.x += a; me.y += b; me.h = f; me.inCab = inShaft(me.x, me.y) < 1.0; break; } }
}

// ---------- pointing: something to press, a seat, or the floor
const hit = { ok: false, x: 0, y: 0, h: 0, seat: null, hot: null }, tmp = new THREE.Vector3(), PM = new THREE.Matrix4(), PA = new THREE.Vector3(), PB = new THREE.Vector3(), RAY = new THREE.Ray();
function cabButton(o, d, reach = 3) { if (!me.inCab) return null; const m = plates.cabMesh; m.updateWorldMatrix(true, false); PM.copy(m.matrixWorld).invert(); PA.copy(o).applyMatrix4(PM); PB.copy(d).transformDirection(PM); if (PA.z < 0 || PB.z > -.02) return null; const k = -PA.z / PB.z, x = PA.x + PB.x * k, y = PA.y + PB.y * k; if (k > reach || Math.abs(x) > .13 || Math.abs(y) > .31) return null; return 2 - clamp(Math.floor((.29 - y) / .194), 0, 2); }
function hotAt(o, d, reach = 5) {
  RAY.set(o, d); let best = null, bd = reach; for (const h of hots) { if (h.l !== me.l || mac.status !== 'idle' && /^(conf|boss)$/.test(h.id)) continue; const p = RAY.intersectBox(h.box, tmp); if (!p) continue; const k = p.distanceTo(o); if (k < bd) { bd = k; best = h; } }
  if (best) for (let k = .15; k < bd - (best.id === 'tap' ? 1 : .25); k += .1) { const x = o.x + d.x * k, y = -(o.z + d.z * k), t = rawAt(x, y); if (t !== null && t >= 2.05 && o.y + d.y * k < LEVEL[me.l] + 2.6) return null; }   // a wall is in the way
  return best;
}
function trace(o, d, arc, trail) {
  hit.ok = false; hit.seat = hit.hot = null; hit.cab = null; const p = o.clone(), v = d.clone().multiplyScalar(arc ? 6.5 : 1), dt = arc ? .012 : .06, z = base(); trail?.push(p.clone());
  for (let i = 0; i < (arc ? 160 : 420); i++) {
    p.addScaledVector(v, dt); if (arc) v.y -= 9.8 * dt; if (trail && i % 6 === 5) trail.push(p.clone()); const x = p.x, y = -p.z, top = rawAt(x, y); if (p.y < z - .4) return hit; if (top === null || p.y - z > top) continue;
    hit.x = x; hit.y = y; hit.h = z + top; trail?.push(p.clone()); let near = .55; if (top > .25) for (const s of seats) { if (s.l !== me.l) continue; const l = Math.hypot(s.x - x, s.y - y); if (l < near && Math.abs(s.z + .45 - z - top) < .65) { near = l; hit.seat = s; } }
    if (hit.seat) { hit.ok = true; hit.x = hit.seat.x; hit.y = hit.seat.y; hit.h = hit.seat.z + .5; return hit; }
    const q = nearestFloor(x, y, .5); if (q && top < 1.5) { [hit.x, hit.y] = q; hit.h = z + floorAt(...q); hit.ok = true; } return hit;
  }
  return hit;
}
const marker = new THREE.Mesh(new THREE.RingGeometry(.2, .26, 40).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ color: '#f0a94a', transparent: true, opacity: .95, depthTest: false, toneMapped: false })); marker.visible = false; marker.renderOrder = 9; scene.add(marker);
function mark(on) { marker.visible = on; if (on) marker.position.set(hit.x, hit.h + .03, -hit.y); }
const tip = new THREE.Sprite(new THREE.SpriteMaterial({ map: canvasTexture(640, 96), depthTest: false, transparent: true, toneMapped: false })); tip.visible = false; tip.renderOrder = 10; scene.add(tip); let tipText = '';
function showTip(h, dist = 2) { if (!h) { tip.visible = false; return; } const s = h.lamp ? `Turn the lamp ${L.lampOn(h.lamp) ? 'off' : 'on'}` : (LABEL[h.id]?.() || h.label); if (s !== tipText) { tipText = s; const c = tip.material.map.image.getContext('2d'); c.clearRect(0, 0, 640, 96); c.font = '600 44px ' + TEXT; const w = c.measureText(s).width + 56; c.fillStyle = '#231a14ee'; c.beginPath(); c.roundRect(320 - w / 2, 8, w, 80, 16); c.fill(); c.fillStyle = '#f4e9d8'; c.textAlign = 'center'; c.textBaseline = 'middle'; c.fillText(s, 320, 50); tip.material.map.needsUpdate = true; } h.box.getCenter(tip.position); tip.position.y = Math.min(h.box.max.y + .12, base() + 2.4); camera.getWorldPosition(tmp); const k = Math.max(.6, tmp.distanceTo(tip.position)) * .3; tip.scale.set(k, k * .15, 1); tip.visible = true; }

// ---------- mouse, touch and keys
const keys = new Set(), ray = new THREE.Raycaster(), ndc = new THREE.Vector2(); let drag = null;
function aim(e) { const b = canvas.getBoundingClientRect(); ndc.set((e.clientX - b.left) / b.width * 2 - 1, 1 - (e.clientY - b.top) / b.height * 2); ray.setFromCamera(ndc, camera); const { origin: o, direction: d } = ray.ray, c = cabButton(o, d); if (plates.hover !== c) { plates.hover = c; drawCabPanel(); } if (c !== null) { trace(o, d, false); hit.ok = false; hit.seat = null; hit.cab = c; hit.panel = null; washOver(null); return hit; } const q = panelAt(o, d); washOver(q); hit.panel = q; if (q) { hit.ok = false; hit.seat = hit.hot = hit.cab = null; return hit; } const h = hotAt(o, d); trace(o, d, false); if (h) { hit.ok = false; hit.seat = null; hit.hot = h; } return hit; }
canvas.addEventListener('pointerdown', e => { if (drag) return; canvas.focus(); drag = { id: e.pointerId, x: e.clientX, y: e.clientY, far: 0 }; try { canvas.setPointerCapture(e.pointerId); } catch {} });
canvas.addEventListener('pointermove', e => {
  if (!grid || renderer.xr.isPresenting) return;
  if (!drag) { if (e.pointerType === 'mouse' && !scope) { const h = aim(e); mark(h.ok); showTip(h.hot); canvas.classList.toggle('over', h.ok || !!h.hot || h.cab !== null || !!h.panel?.row); } return; }
  if (e.pointerId !== drag.id) return; const dx = e.clientX - drag.x, dy = e.clientY - drag.y; drag.x = e.clientX; drag.y = e.clientY; drag.far += Math.hypot(dx, dy);
  if (drag.far > 6) { me.turn = undefined; const k = (scope ? .16 : 1.9) / canvas.clientHeight; me.yaw += dx * k; me.pitch = clamp(me.pitch + dy * k, -1.3, 1.3); if (scope) { me.yaw = clamp(me.yaw, -.1, .26); me.pitch = clamp(me.pitch, -.01, .13); } mark(false); showTip(null); }
});
function press(h) { if (h.panel) { h.panel.row?.go(); washOver(null); return true; } stereo.deaf(); if (h.cab !== null) { sendCab(h.cab); return true; } if (h.hot) { showTip(null); act(h.hot); return true; } return false; }
function drop(e) { if (!drag || e.pointerId !== drag.id) return; const tap_ = e.type === 'pointerup' && drag.far <= 6; drag = null; if (!tap_ || !grid || scope) return; audio(); const h = aim(e); if (press(h) || !h.ok) return; me.trip++; if (h.seat) { const s = h.seat; walkTo(s.x, s.y, () => sit(s)); } else walkTo(h.x, h.y); }
canvas.addEventListener('pointerup', drop); canvas.addEventListener('pointercancel', drop); canvas.addEventListener('pointerleave', () => { mark(false); showTip(null); washOver(null); });
const MOVES = { KeyW: 'f', ArrowUp: 'f', KeyS: 'b', ArrowDown: 'b', KeyA: 'l', KeyD: 'r', ArrowLeft: 'tl', ArrowRight: 'tr', KeyQ: 'tl', KeyE: 'tr', ShiftLeft: 'run', ShiftRight: 'run' };
addEventListener('keydown', e => { if (!grid || e.metaKey || e.ctrlKey || e.altKey || !$('start').hidden) return; if (stereo.typed(e.key)) { e.preventDefault(); return; } const m = MOVES[e.code]; if (m) { keys.add(m); if (e.code.startsWith('Arrow')) e.preventDefault(); } if (e.repeat) return; if (e.code === 'KeyN') board.step(1); if (e.code === 'KeyP') board.step(-1); if (e.code === 'Escape') stand(); if (/^Digit[123]$/.test(e.code)) { if (me.inCab) sendCab(e.code[5] - 1); else visit(e.code[5] - 1); } });
addEventListener('keyup', e => keys.delete(MOVES[e.code])); addEventListener('blur', () => keys.clear());

// ---------- buttons under the view
const meeting = () => me.l === 1 && me.x > 5 && me.y > 2.5, inTap = () => me.l === 0 && me.x > 3.6 && me.y > .5, nearScreen = () => meeting() || me.l === 2 && me.x > 2.5 && me.y < -3;
function ui() {
  for (const el of document.querySelectorAll('[data-floor]')) el.setAttribute('aria-current', +el.dataset.floor === me.l && !meeting() && !inTap()); $('meet').setAttribute('aria-current', meeting()); $('taps').setAttribute('aria-current', inTap()); $('light').textContent = 'Outside: ' + SKIES[L.state.sky].toLowerCase(); $('lamps').textContent = 'Lights: ' + L.state.setting.toLowerCase();
  const sl = nearScreen(); $('stand').hidden = !me.seat; $('stand').textContent = me.seat?.up ? 'Step away' : 'Stand up'; $('desk').hidden = !atDeskNow(); if (riser) $('desk').textContent = riser.up ? 'Lower the desk' : 'Raise the desk'; $('unscope').hidden = !scope; $('slides').hidden = !sl; $('tools').hidden = !me.seat && !sl && !scope;
}
for (const el of document.querySelectorAll('[data-floor]')) el.onclick = () => { visit(+el.dataset.floor); canvas.focus(); };
$('meet').onclick = () => { visit(1, MEETING); canvas.focus(); };
$('taps').onclick = () => { visit(0, TAPROOM); canvas.focus(); };
$('light').onclick = () => { setSky((L.state.sky + 1) % 3); canvas.focus(); }; $('lamps').onclick = () => { setLights(SETTINGS[(SETTINGS.indexOf(L.state.setting) + 1) % 3]); canvas.focus(); }; $('stand').onclick = $('unscope').onclick = () => { stand(); canvas.focus(); };
$('desk').onclick = () => { audio(); riser.go(riser.up ? 'sit' : 'stand'); canvas.focus(); };
$('next').onclick = () => board.step(1); $('prev').onclick = () => board.step(-1); $('load').onclick = () => $('file').click();
$('file').onchange = async e => { const pics = []; for (const f of [...e.target.files].sort((a, b) => a.name.localeCompare(b.name, undefined, { numeric: true }))) try { pics.push(await createImageBitmap(f)); } catch {} e.target.value = ''; if (!pics.length) { $('load').textContent = 'Those files are not pictures'; setTimeout(() => { $('load').textContent = 'Use my pictures'; }, 3000); return; } board.use(pics.map(shownPic)); };
$('hide').onclick = () => { $('help').hidden = true; $('show').hidden = false; canvas.focus(); }; $('show').onclick = () => { $('help').hidden = false; $('show').hidden = true; };
$('how').textContent = matchMedia('(pointer: coarse)').matches ? 'Tap the floor to walk there, tap a chair to sit. Drag to look around. Tap things to use them.' : 'Click the floor to walk there, or use W A S D. Click a chair to sit. Drag to look around. Many things work when you click them.';
$('go').onclick = () => { audio(); $('start').style.opacity = 0; setTimeout(() => { $('start').hidden = true; }, still ? 0 : 500); $('rooms').hidden = $('help').hidden = false; ui(); canvas.focus(); setTimeout(() => { nightLoad(); signLoad(); }, 1500); asked?.(); };

let asked = null;   // the page was opened with an invitation
// ---------- headset
const hands = []; let arrive = null;
function place(x, y, yaw) { const f = floorAt(x, y) ?? 0; if (yaw !== undefined) { const e = new THREE.Euler().setFromQuaternion(camera.quaternion, 'YXZ'); rig.rotation.y = yaw - e.y; } const c = camera.position.clone().applyAxisAngle(THREE.Object3D.DEFAULT_UP, rig.rotation.y); rig.position.x = x - c.x; rig.position.z = -y - c.z; me.x = x; me.y = y; me.h = f; me.seat = null; me.inCab = inShaft(x, y) < 1.0; rig.position.y = base() + f; }
function placeSeat(s) { place(s.x, s.y, s.yaw); me.inCab = false; me.seat = s; me.h = s.z - LEVEL[s.l]; const own = camera.position.y, desk = s === riser.spot || s === riser.seat; rig.position.y = s.z + (desk && (s.up ? own > 1.4 : own > .95 && own < 1.4) ? 0 : (s.up ? EYE : SIT_EYE) - own); }   // at the desk you are as high as you really are, so that it can match your own
// Getting about works as in BC's other VR places: push either thumbstick to 12 o'clock to throw an arc, let go to jump there; either stick to the side turns you 30 degrees.
// Or point and pull the trigger (or pinch), at the floor, a seat, or anything that works.
const O = new THREE.Vector3(), D = new THREE.Vector3(), Q = new THREE.Quaternion(), GOLD = new THREE.Color(0xf0d396), NO = new THREE.Color(0xc8563f), STEP = new THREE.Matrix4();
const point = h => { h.c.getWorldPosition(O); D.set(0, 0, -1).applyQuaternion(h.c.getWorldQuaternion(Q)); };
const dots = new THREE.InstancedMesh(new THREE.SphereGeometry(.0085, 8, 6), new THREE.MeshBasicMaterial({ color: '#fff', transparent: true, opacity: .85, toneMapped: false }), 40); dots.frustumCulled = false; dots.visible = false; dots.renderOrder = 9; scene.add(dots);
function setupHands() {
  for (let i = 0; i < 2; i++) {
    const c = renderer.xr.getController(i), gold = new THREE.MeshBasicMaterial({ color: GOLD, transparent: true, opacity: .7, toneMapped: false }), line = new THREE.Mesh(new THREE.CylinderGeometry(.0016, .0016, 1, 6).rotateX(-Math.PI / 2).translate(0, 0, -.5), gold), dot = new THREE.Mesh(new THREE.SphereGeometry(.009, 12, 8), new THREE.MeshBasicMaterial({ color: GOLD, toneMapped: false })); line.visible = dot.visible = false; line.renderOrder = dot.renderOrder = 9;
    c.add(new THREE.Mesh(new THREE.CapsuleGeometry(.018, .09, 4, 10).rotateX(Math.PI / 2), new THREE.MeshBasicMaterial({ color: '#efe4cf' })), line); scene.add(dot); rig.add(c); const h = { c, line, dot, src: null, arc: null, turned: false, found: null, body: c.children[0], typing: false, still: 0, was: new THREE.Vector3(), aim: new THREE.Quaternion() }; hands.push(h);
    c.addEventListener('connected', e => { h.src = e.data; }); c.addEventListener('disconnected', () => { h.src = null; h.arc = null; h.found = null; line.visible = dot.visible = false; });
    c.addEventListener('selectend', () => { realDesk.drop(c); });
    c.addEventListener('selectstart', () => { audio(); if (h.arc) return; if (h.typing) return; const f = find(h); if (!f) return; if (f.tray) { realDesk.take(c, f.tray); return; } if (f.panel) { h.src?.gamepad?.hapticActuators?.[0]?.pulse?.(.2, 15); f.panel.row?.go(); return; } stereo.deaf(); if (f.cab !== undefined) sendCab(f.cab); else if (f.hot) act(f.hot); else if (f.to) jump(f.to); });
  }
}
function find(h) {   // what this hand points at, along a straight line
  point(h); if (realDesk.open) { PR.set(O, D); PR.far = 6; const q = PR.intersectObjects(DESK.hits.filter(m => m.visible), false)[0], p = q && panelAt(O, D); if (q && !(p && p.far < q.distance)) return q.object.userData.kind === 'pane' ? null : { tray: q, far: q.distance, at: q.point }; }
  const b = cabButton(O, D); if (b !== null) return { cab: b, far: .6 }; const p = panelAt(O, D); if (p) return { panel: p, far: p.far, at: p.at }; const q = hotAt(O, D, 4); if (q) return { hot: q, far: O.distanceTo(q.box.clampPoint(O, new THREE.Vector3())) };
  trace(O, D, false); if (!hit.ok) return null; const at = v3(hit.x, hit.y, hit.h + .03); return { to: { x: hit.x, y: hit.y, h: hit.h, seat: hit.seat }, at, far: O.distanceTo(at) };
}
const jump = to => { if (to.seat && taken(to.seat)) return; if (to.seat) placeSeat(to.seat); else place(to.x, to.y); if (realDesk.open && me.seat !== deskSeat()) { realDesk.shut(); mac.draw(); } ui(); };
function turnBy(a) { camera.getWorldPosition(O); rig.rotation.y += a; const c = camera.position.clone().applyAxisAngle(THREE.Object3D.DEFAULT_UP, rig.rotation.y); rig.position.x = O.x - c.x; rig.position.z = O.z - c.z; rig.updateMatrixWorld(true); }
function throwArc(h) {   // the way a ball would go if you tossed it from your hand
  point(h); const path = []; trace(O, D, true, path); return { path, to: hit.ok ? { x: hit.x, y: hit.y, h: hit.h, seat: hit.seat } : null };
}
// While the window is open: a hand over it is typing, not pointing, and a controller you have put down stops pointing after four seconds, until you pick it up or touch a button on it.
function rests(h) {
  h.c.getWorldPosition(O); const now = performance.now(); h.c.getWorldQuaternion(Q); if (O.distanceTo(h.was) > .02 || Q.angleTo(h.aim) > .06 || h.src?.gamepad?.buttons.some(b => b.touched || b.pressed)) { h.was.copy(O); h.aim.copy(Q); h.still = now; }
  const low = !!h.src?.hand && camera.getWorldPosition(D).y - O.y > .38; h.typing = realDesk.open && realDesk.pulling !== h.c && (realDesk.over(O) || low || now - h.still > 4000); h.body.visible = !h.typing;
}
function headset(dt) {
  camera.getWorldPosition(O); if (!me.seat) { me.x = O.x; me.y = -O.z; const r = inShaft(me.x, me.y); me.inCab = r < 1.0 && (cab.phase !== 'open' ? me.inCab : cab.l === me.l); }
  for (const h of hands) {
    const a = h.src?.gamepad?.axes; if (!a || a.length < 4) { h.arc = null; continue; } const x = a[2], y = a[3], far = Math.hypot(x, y);
    if (h.arc) { if (far < .45) { const to = h.arc.to; h.arc = null; h.turned = false; if (to) jump(to); } else h.arc = throwArc(h); continue; }
    if (far < .4) h.turned = false; if (h.turned) continue; if (Math.abs(x) > .7 && Math.abs(x) > Math.abs(y)) { turnBy(-Math.sign(x) * Math.PI / 6); h.turned = true; } else if (y < -.65 && Math.abs(x) < -y * .7) { h.turned = true; h.arc = throwArc(h); }
  }
  const arc = hands.find(h => h.arc)?.arc; dots.visible = !!arc; if (arc) { arc.path.slice(0, 40).forEach((p, i) => dots.setMatrixAt(i, STEP.makeTranslation(p.x, p.y, p.z))); dots.count = Math.min(40, arc.path.length); dots.instanceMatrix.needsUpdate = true; dots.material.color.copy(arc.to ? GOLD : NO); }
  let near = null, cb = null, over = null, to = arc?.to; for (const h of hands) {
    rests(h); const pulling = realDesk.pulling === h.c; if (pulling) { point(h); PR.set(O, D); realDesk.slide(PR); }
    const f = h.found = h.src && !h.arc && !h.typing ? find(h) : null; h.line.visible = !!f; h.dot.visible = !!f?.at; if (!f) continue; h.line.scale.z = Math.min(f.far, 8); if (f.at) { h.dot.position.copy(f.at); h.dot.scale.setScalar(f.panel ? 1.7 : 1); } if (f.cab !== undefined) cb = f.cab; near ||= f.hot; if (f.panel?.row) over ||= f.panel; if (!arc) to ||= f.to;
  }
  if (plates.hover !== cb) { plates.hover = cb; drawCabPanel(); } showTip(near); washOver(over); marker.visible = !!to; if (to) marker.position.copy(v3(to.x, to.y, to.h + .03));
  if (!me.seat) { me.h = floorAt(me.x, me.y) ?? me.h; const y = base() + me.h; rig.position.y = me.inCab ? y : rig.position.y + (y - rig.position.y) * Math.min(1, dt * 12); }
}

// How sharp the picture is in the headset. It is always drawn evenly, never coarser toward the sides: that is what made edges look like steps. If the headset can't keep up, the whole picture gets a little smaller, but never under what the headset asks for.
const MADE = 1.4, sharp = { made: MADE, least: 1 / MADE, now: 1, from: 0, stuck: 0, first: 0, sum: 0, n: 0, good: 0, fps: 0, want: 72 };
function calm(s) {   // 72 pictures a second leaves the most time for each one
  sharp.want = s.frameRate || 72; if (s.supportedFrameRates && [...s.supportedFrameRates].includes(72)) s.updateTargetFrameRate?.(72).then(() => { sharp.want = s.frameRate || 72; }).catch(() => {});
}
function keepUp(dt) {
  const s = renderer.xr.getSession(), pose = renderer.xr.getFrame()?.getViewerPose?.(renderer.xr.getReferenceSpace()); if (pose) for (const v of pose.views) v.requestViewportScale?.(sharp.now);
  if (dt > .09 || s.visibilityState !== 'visible' || L.changing || seen.length) { sharp.sum = sharp.n = 0; return; } sharp.sum += dt; if (++sharp.n < 100) return; const was = sharp.fps, want = s.frameRate || sharp.want; sharp.want = want; sharp.fps = sharp.n / sharp.sum; sharp.sum = sharp.n = 0;
  if (sharp.first < 1) { sharp.first++; return; }   // the first moments always stutter
  if (sharp.fps < want * .92) {
    sharp.good = 0; if (sharp.stuck < 0 || sharp.now <= sharp.least) { drawLights(); return; } if (!sharp.from) sharp.from = sharp.fps;
    if (++sharp.stuck > 3 && sharp.fps < sharp.from * 1.04) { sharp.now = 1; sharp.stuck = -1; }   // a smaller picture is no quicker, so it may as well be sharp
    else sharp.now = Math.max(sharp.least, sharp.now - .08);
  } else { sharp.from = 0; if (sharp.stuck > 0) sharp.stuck = 0; if (++sharp.good > 12 && sharp.now < 1) { sharp.now = Math.min(1, sharp.now + .03); sharp.good = 0; } }
  if (was.toFixed() !== sharp.fps.toFixed()) drawLights();
}
async function headsetButton() {
  const can = async k => { try { return !!await navigator.xr?.isSessionSupported(k); } catch { return false; } };
  if (!await can('immersive-vr')) return; keys_.mixed = await can('immersive-ar'); $('vr').hidden = false; $('how').textContent += ' In a headset, push either thumbstick forward to aim and let go to jump there, or push it sideways to turn. Or point and pull the trigger to go, sit or press.';
  $('vr').onclick = () => enter(false); $('atdesk').onclick = () => enter(true);
}
async function enter(atDesk) {   // atDesk: a mixed reality visit in your chair, with the window in the desk onto your real one
  try {
    const s = await navigator.xr.requestSession(atDesk ? 'immersive-ar' : 'immersive-vr', { optionalFeatures: atDesk ? ['local-floor', 'hand-tracking'] : ['local-floor', 'bounded-floor', 'hand-tracking'] }); if (scope) lookThrough(false); audio(); $('start').hidden = true;
    const spot = { ...me }; me.path = null; me.seat = null; Object.assign(sharp, { now: 1, from: 0, stuck: 0, first: 0, sum: 0, n: 0, good: 0, fps: 0 }); L.finish(); while (seen.length) runMirrors(); renderer.xr.setFramebufferScaleFactor(sharp.made); renderer.xr.setFoveation(0); if (atDesk) { me.l = 2; me.inCab = false; surroundings(); realDesk.begin(); $('atdesk').hidden = true; }
    await renderer.xr.setSession(s); renderer.xr.setFoveation(0); calm(s); let n = 0; const land = () => { n = 0; arrive = () => { if (++n > 3) { arrive = null; if (atDesk) { placeSeat(deskSeat()); realDesk.settled(); ui(); } else place(spot.x, spot.y, spot.yaw); mac.draw(); } }; }; land();
    if (atDesk) renderer.xr.getReferenceSpace()?.addEventListener?.('reset', () => { if (me.seat === deskSeat()) land(); });   // you held the Meta button to face forward again
    s.addEventListener('end', () => { arrive = null; realDesk.end(); for (const h of hands) { h.arc = h.found = null; h.typing = false; h.line.visible = h.dot.visible = false; } dots.visible = false; mark(false); showTip(null); washOver(null); rig.rotation.set(0, 0, 0); const p = nearestFloor(me.x, me.y, 3) || ARRIVE[me.l].at; [me.x, me.y] = p; me.seat = null; me.pitch = 0; setH(); ui(); mac.draw(); });
  } catch (e) { if (atDesk) $('atdesk').hidden = false; else { $('vr').textContent = 'VR is blocked on this page'; $('vr').disabled = true; } console.warn(e); }
}

// ---------- every frame
let last = 0, shown = '', height = 0, slidesNear = -1; const wrap = a => Math.atan2(Math.sin(a), Math.cos(a));
function frame(now) {
  const dt = Math.min(.1, (now - last) / 1000), prev = last; last = now; if (!still) U.t.value = now / 1000; runCab(dt); runExtras(dt, now); neon(now);
  if (renderer.xr.isPresenting) { if (arrive) arrive(); else headset(dt); realDesk.tick(); keepUp((now - prev) / 1000); }
  else {
    const on = k => keys.has(k) ? 1 : 0, f = on('f') - on('b'), s = on('r') - on('l'), t = on('tl') - on('tr'); if (t) { me.turn = undefined; me.yaw += t * 1.7 * dt; }
    if (f || s) { const v = (on('run') ? RUN : WALK) * dt / Math.hypot(f, s), c = Math.cos(me.yaw), q = Math.sin(me.yaw); move((-q * f + c * s) * v, (c * f + q * s) * v); }
    else if (me.path) {
      const p = me.path; let go = p.speed * dt, want = null; while (go > 0 && p.pts.length) { const [x, y] = p.pts[0], l = Math.hypot(x - me.x, y - me.y); if (l > .3) want ??= facing(me.x, me.y, x, y); if (l <= go) { me.x = x; me.y = y; go -= l; p.pts.shift(); } else { me.x += (x - me.x) / l * go; me.y += (y - me.y) / l * go; go = 0; } }
      setH(); if (want !== null && !drag) me.yaw += wrap(want - me.yaw) * Math.min(1, dt * 3.5); if (!p.pts.length) { me.path = null; p.then?.(); }
    } else if (me.turn !== undefined) { const d = wrap(me.turn - me.yaw); me.yaw += d * Math.min(1, dt * 3); me.pitch *= 1 - Math.min(1, dt * 4); if (Math.abs(d) < .01) me.turn = undefined; }
    if (!scope) { const eye = base() + me.h + (me.seat ? atDeskNow() && (riser.up ? me.seat.up : riser.moving) ? SIT_EYE + (EYE - SIT_EYE) * riser.k : SIT_EYE : EYE); height = still || !height || me.inCab && cab.phase !== 'open' || Math.abs(eye - height) > 2.5 ? eye : height + (eye - height) * Math.min(1, dt * 9); }
    rig.position.set(me.x, 0, -me.y); camera.position.set(0, height, 0); camera.rotation.set(me.pitch, me.yaw, 0, 'YXZ');
    const r = canvas.clientWidth, h = canvas.clientHeight, key = r + 'x' + h; if (key !== shown && r && h) { shown = key; renderer.setSize(r, h, false); camera.aspect = r / h; camera.fov = scope ? 8.5 : r < h ? 82 : 68; camera.updateProjectionMatrix(); }
  }
  camera.updateMatrixWorld();
  const n = nearScreen() + 2 * inTap(); if (n !== slidesNear) { slidesNear = n; ui(); } renderer.render(scene, camera);
}

try {
  poster = await createImageBitmap(await load('poster.jpg')).catch(() => null);
  await Promise.all([build(), Promise.race([Promise.all([document.fonts.load('600 40px "Zilla Slab"'), document.fonts.load('400 40px "Public Sans"'), document.fonts.load('600 40px "Public Sans"')]), wait(2500)]).catch(() => {})]);
  city(); screens(); asked = crew.wire(); elevatorDoors(); extras(); setupHands(); headsetButton(); $('msg').textContent = 'Polishing the copper'; await wait(30);
  LU.sun.value.copy(SUN); L.onChange(n => { U.dusk.value = n.dusk; U.dark.value = n.dark; artLevel(n); D3.signs.light(n); }); L.begin(); for (let k = 0; k < 2; k++) { mirrors(); while (seen.length) runMirrors(); } surroundings();
  renderer.setAnimationLoop(frame); $('bar').hidden = true; $('go').hidden = false; $('msg').textContent = 'Three floors in an old brewery, with a glass elevator through the copper vats and Minneapolis across the river.'; $('go').focus();
  window.house = { me, cab, book, fire, visit, sit, sendCab, setNight, ACT, get seats() { return seats; }, get hots() { return hots; }, get night() { return night; }, get scope() { return scope; }, H, G, U, THREE, walkTo, renderer, scene, rig, camera, floorAt, route, frame, runOnly: d => { runExtras(d, 0); }, cabRun: d => runCab(d), signs_: signLoad, surroundings, L, LU, setSky, setLights, mirrors, settle() { L.finish(); while (seen.length) runMirrors(); }, act, hotAt, cabButton, board, mac, stereo, panels, panelAt, crew, falls, hands, sharp, realDesk, get riser() { return riser; }, deskSeat, keys_, D3 };   // handy in the console and for tests
} catch (e) { console.error(e); $('bar').hidden = true; $('msg').textContent = 'Own Your Media HQ did not load. Reload the page to try again. (' + e.message + ')'; }
