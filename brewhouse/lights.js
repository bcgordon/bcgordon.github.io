import * as THREE from 'three';
// The light in the building. It was worked out ahead of time in Blender (bakeb.py), once for each kind of lamp, and is added up here whenever somebody changes a setting or presses a lamp.
// Every wall and floor then needs only one light picture and one plain color picture, which is what lets a headset draw it at full sharpness.

const GROUPS = ['spot', 'pend', 'lamp', 'acc', 'fire'];   // ceiling spots, hanging lamps, floor and table lamps, built-in lights, the fire
export const SETTINGS = ['Bright', 'Soft', 'Low'], SKIES = ['Morning', 'Evening', 'Night'];
//                 spots pendants lamps built-in fire   exposure
const INDOORS = {
  Bright: [[.45, .75, 1.0, .7, 1.0], [1.15, 1.6, 1.8, 1.8, 1.5], [1.15, 1.6, 1.8, 1.8, 1.5]],
  Soft: [[.06, .32, 1.1, .7, 1.0], [.14, .74, 2.6, 1.5, 1.9], [.10, .62, 2.6, 1.5, 1.9]],
  Low: [[0, .08, .6, .4, 1.0], [.04, .20, 1.5, 1.0, 1.7], [.04, .20, 1.5, 1.0, 1.7]],
};
const OUTSIDE = [{ day: 2.1, sky: 0 }, { day: 0, sky: 1.7 }, { day: 0, sky: .22 }];
const EXPOSURE = { Bright: [1.9, 2.4, 2.4], Soft: [1.95, 2.7, 2.8], Low: [2.0, 3.3, 3.5] };
const TINT = { spot: [1, .84, .66], pend: [1, .78, .55], lamp: [1, .74, .49], acc: [1, .70, .45], fire: [1, .45, .17], sky: [.40, .52, 1] };
const TOP = 6;   // the brightest a stored light can be

export const U = { sun: { value: new THREE.Vector3() }, env: { value: null }, eyeAt: { value: new THREE.Vector3() }, room: { value: [new THREE.Vector3(), new THREE.Vector3()] }, dayW: { value: 2.1 }, wa: { value: [0, 1, 2].map(() => new THREE.Vector3()) }, wb: { value: [0, 1, 2].map(() => new THREE.Vector3()) }, rDay: { value: 3 }, rA: { value: new THREE.Vector3() }, rB: { value: new THREE.Vector3() }, boost: { value: 1 } };

// ---------- one shader for everything the building is made of
const VERT = /* glsl */`
  varying vec2 vUv; varying vec3 vN, vW;
  #ifdef PICTURE_LIGHT
    attribute vec2 luv; varying vec2 vL;
  #elif defined( POINT_LIGHT )
    attribute vec3 tint, day, la, lb; uniform float dayW, rDay; uniform vec3 wa[3], wb[3], rA, rB; varying vec3 vC, vT;
  #endif
  #ifdef RELIEF
    uniform vec3 sun; varying vec4 vS;
  #endif
  uniform float size;
  void main() {
    vUv = uv / size; vec4 p = modelMatrix * vec4( position, 1. ); vW = p.xyz; vN = normalize( mat3( modelMatrix ) * normal );
    #ifdef PICTURE_LIGHT
      vL = luv;
    #elif defined( POINT_LIGHT )
      vec3 a = pow( la, vec3( 2.2 ) ) * rA, b = pow( lb, vec3( 2.2 ) ) * rB; vC = pow( day, vec3( 2.2 ) ) * rDay * dayW + a.x * wa[0] + a.y * wa[1] + a.z * wa[2] + b.x * wb[0] + b.y * wb[1] + b.z * wb[2]; vT = pow( tint, vec3( 2.2 ) );
      #ifdef METAL
        vT = vec3( 1. );
      #endif
    #endif
    #ifdef RELIEF   // which way the picture's own left-right and up-down point on this face, and how far the sun and the room light lean along them
      vec3 n = abs( normal ), T = n.x > n.y && n.x > n.z ? vec3( 0., 0., -1. ) : vec3( 1., 0., 0. ), B = n.y > n.x && n.y > n.z ? vec3( 0., 0., -1. ) : vec3( 0., 1., 0. ), R = vec3( .35, .85, .4 );
      float f = max( dot( vN, sun ), .3 ); vS = vec4( dot( T, sun ) / f, dot( B, sun ) / f, dot( T, R ), dot( B, R ) );
    #endif
    gl_Position = projectionMatrix * viewMatrix * p;
  }`;
const FRAG = /* glsl */`
  varying vec2 vUv; varying vec3 vN, vW; uniform vec3 color, glow; uniform samplerCube env; uniform float rough, bump, dayW, shine;
  #ifdef MAP
    uniform sampler2D map;
  #endif
  #ifdef PICTURE_LIGHT
    uniform sampler2D light; varying vec2 vL;
  #elif defined( POINT_LIGHT )
    varying vec3 vC, vT;
  #endif
  #if defined( RELIEF ) || defined( SCAN ) || defined( FLOOR )
    uniform sampler2D bumps;
  #endif
  #ifdef RELIEF
    varying vec4 vS;
  #endif
  #ifdef ARM
    uniform sampler2D arm;
  #endif
  #ifdef FLOOR
    uniform vec3 eyeAt, room[2];
  #endif
  void main() {
    vec3 c = color, N = normalize( vN ), V = normalize( cameraPosition - vW );
    #ifdef TWO_SIDES
      if ( ! gl_FrontFacing ) N = -N;
    #endif
    #ifdef MAP
      vec4 t = texture2D( map, vUv );
      #ifdef CUT
        float edge = ( t.a - .45 ) / max( fwidth( t.a ), .0001 ) + .5; if ( edge <= 0. ) discard; float solid = min( edge, 1. );
      #endif
      c *= t.rgb;
    #endif
    #ifdef PICTURE_LIGHT
      vec3 l = texture2D( light, vL ).rgb; l *= l * ${TOP.toFixed(1)};
    #elif defined( POINT_LIGHT )
      vec3 l = vC; c *= vT;
    #else
      vec3 l = textureLod( env, N, 5. ).rgb * .9;
    #endif
    float level = dot( l, vec3( .3, .6, .1 ) ), ro = rough, me = 0.;
    #ifdef RELIEF
      vec2 b = ( texture2D( bumps, vUv ).xy * 2. - 1. ) * bump; float sunny = smoothstep( .9, 2., level ) * min( dayW, 1. ); l *= clamp( 1. + mix( dot( b, vS.zw ) * .75, dot( b, vS.xy ), sunny * .8 ), .35, 1.7 );
    #endif
    #ifdef SCAN   // a scanned thing: its own fine bumps lean the surface
      vec3 g = texture2D( bumps, vUv ).xyz * 2. - 1., px = dFdx( vW ), py = dFdy( vW ), N0 = N; vec2 ux = dFdx( vUv ), uy = dFdy( vUv ); vec3 q1 = cross( py, N ), q0 = cross( N, px ), T = q1 * ux.x + q0 * uy.x, B = q1 * ux.y + q0 * uy.y; float d = max( dot( T, T ), dot( B, B ) );
      N = normalize( ( T * g.x + B * g.y ) * ( d > 0. ? inversesqrt( d ) : 0. ) + N * g.z ); l *= clamp( 1. + .6 * ( N.y - N0.y ) + .5 * dot( N - N0, V ), .4, 1.6 );
    #endif
    #ifdef ARM
      vec3 a = texture2D( arm, vUv ).rgb; ro = a.g; me = a.b * shine;
    #endif
    #ifdef METAL
      me = 1.;
    #endif
    vec3 o = c * l * ( 1. - me ) + glow;
    #ifdef SHINY
      vec3 r = reflect( -V, N ); float f = pow( 1. - max( dot( N, V ), 0. ), 5. ), dark = clamp( .2 + level * 1.4, .2, 1. );
      #ifdef FLOOR   // the room, seen from where its reflection was taken, put back where it really is
        vec2 fb = ( texture2D( bumps, vUv ).xy * 2. - 1. ) * bump * .3; r = normalize( r + vec3( fb.x, 0., -fb.y ) ); vec3 far = max( ( room[0] - vW ) / r, ( room[1] - vW ) / r ); r = vW + r * min( far.x, min( far.y, far.z ) ) - eyeAt;
      #endif
      vec3 e = textureLod( env, r, sqrt( ro ) * 6.4 ).rgb; o += e * mix( vec3( ( .04 + .75 * f * ( 1. - ro * .7 ) ) * dark ), c * ( 1.35 + .35 * dark ), me );
    #endif
    gl_FragColor = vec4( o, 1. );
    #include <tonemapping_fragment>
    #include <colorspace_fragment>
    #ifdef CUT
      gl_FragColor.a = solid;
    #endif
  }`;
const none = new THREE.Texture();
export function surface(o) {   // o: map, size, color, light ('picture', 'points' or none), relief, bumps, bump, scan, arm, metal, rough, floor, cut, two, glow
  const D = {}, on = (k, v) => { if (v) D[k] = ''; }; on('MAP', o.map); on('PICTURE_LIGHT', o.light === 'picture'); on('POINT_LIGHT', o.light === 'points'); on('RELIEF', o.relief); on('SCAN', o.scan); on('ARM', o.arm); on('METAL', o.metal); on('FLOOR', o.floor); on('CUT', o.cut); on('TWO_SIDES', o.two); on('SHINY', o.metal || o.floor || o.arm || o.rough < .62);
  const m = new THREE.ShaderMaterial({ defines: D, vertexShader: VERT, fragmentShader: FRAG, side: o.two ? THREE.DoubleSide : THREE.FrontSide, uniforms: { ...U, room: U.room, color: { value: new THREE.Color(o.color ?? '#fff').multiplyScalar(o.k ?? 1) }, glow: { value: new THREE.Color(o.glow ?? '#000').multiplyScalar(o.glowK ?? 1) }, map: { value: o.map || none }, bumps: { value: o.bumps || none }, arm: { value: o.arm || none }, light: { value: o.lightMap || none }, size: { value: o.size || 1 }, rough: { value: o.rough ?? .6 }, bump: { value: o.bump ?? 1 }, shine: { value: o.shine ?? 0 } } });
  if (o.cut) { m.alphaToCoverage = true; m.blending = THREE.CustomBlending; m.blendSrc = m.blendSrcAlpha = m.blendDstAlpha = THREE.OneFactor; m.blendDst = THREE.ZeroFactor; }   // or your real room would show round their edges
  return m;
}
export function glass() {   // reflections only, laid over what is behind
  return new THREE.ShaderMaterial({ side: THREE.DoubleSide, transparent: true, depthWrite: false, premultipliedAlpha: true, blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor, uniforms: { env: U.env },
    vertexShader: 'varying vec3 vN, vW; void main(){ vec4 p=modelMatrix*vec4(position,1.); vW=p.xyz; vN=mat3(modelMatrix)*normal; gl_Position=projectionMatrix*viewMatrix*p; }',
    fragmentShader: 'varying vec3 vN, vW; uniform samplerCube env; void main(){ vec3 V=normalize(cameraPosition-vW), N=normalize(vN); if(dot(N,V)<0.) N=-N; float f=pow(1.-dot(N,V),5.); gl_FragColor=vec4(textureLod(env,reflect(-V,N),1.3).rgb*(.035+.6*f),1.);\n#include <tonemapping_fragment>\n#include <colorspace_fragment>\ngl_FragColor.a=.05; }' });
}

// ---------- adding the lamps up
export function lighting(renderer, H, LEVEL) {
  U.rDay.value = H.range.day[0]; U.rA.value.fromArray(H.range.la); U.rB.value.fromArray(H.range.lb);
  const floorOf = h => h > LEVEL[2] - .3 ? 2 : h > LEVEL[1] - .3 ? 1 : 0, lamps = H.lamps.map(l => ({ x: l.at[0], y: l.at[1], h: l.at[2], power: l.power, g: GROUPS.indexOf(l.g), fix: l.fix, l: floorOf(l.at[2]) }));
  const levels = new Map(lamps.filter(l => l.fix >= 0).map(l => [l.fix, 1])), levelOf = l => levels.get(l.fix) ?? 1;
  const state = { setting: 'Soft', sky: 0, w: null, exposure: 1, dusk: 0, dark: 0 }, want = () => { const i = INDOORS[state.setting][state.sky], o = OUTSIDE[state.sky]; return { w: [...i, o.sky, o.day], exposure: EXPOSURE[state.setting][state.sky], dusk: +(state.sky > 0), dark: +(state.sky > 1) }; };
  let now = want(), from = null, t = 1, fireK = 1, stale = new Set(), queue = [], slot = 0; const pictures = {}, points = [[], [], []], bulbs = [], listeners = [];
  // a small table of the lamps you can press, for the shader that adds them up
  const press = lamps.filter(l => l.fix >= 0), N = press.length, table = new Float32Array(N * 8), list = new THREE.DataTexture(table, N * 2, 1, THREE.RGBAFormat, THREE.FloatType), fill = () => { press.forEach((l, i) => table.set([l.x, l.h, -l.y, l.power, l.g, levelOf(l), l.l, 0], i * 8)); list.needsUpdate = true; }; fill();
  const cam = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1), quad = new THREE.Mesh(new THREE.PlaneGeometry(2, 2)), stage = new THREE.Scene(); quad.frustumCulled = false; stage.add(quad);
  const FLAT = 'varying vec2 u; void main(){ u=uv; gl_Position=vec4(position.xy,0.,1.); }';
  const add = new THREE.ShaderMaterial({ depthTest: false, depthWrite: false, toneMapped: false, vertexShader: FLAT, uniforms: { dayPic: { value: null }, aPic: { value: null }, bPic: { value: null }, where: { value: null }, list: { value: list }, some: { value: 0 }, dayW: U.dayW, rDay: U.rDay, rA: U.rA, rB: U.rB, wa: U.wa, wb: U.wb },
    fragmentShader: `precision highp float; precision highp sampler2D; varying vec2 u; uniform sampler2D dayPic,aPic,bPic,where,list; uniform float dayW,rDay,some; uniform vec3 rA,rB,wa[3],wb[3];
      void main(){ vec3 d=pow(texture2D(dayPic,u).rgb,vec3(2.2))*rDay, a=pow(texture2D(aPic,u).rgb,vec3(2.2))*rA, b=pow(texture2D(bPic,u).rgb,vec3(2.2))*rB;
        if(some>.5){ vec4 p=texture2D(where,u); float fl=p.y>${(LEVEL[2] - .3).toFixed(2)}?2.:p.y>${(LEVEL[1] - .3).toFixed(2)}?1.:0.; vec2 sum=vec2(1e-5), lit=vec2(1e-5); for(int i=0;i<${N};i++){ vec4 l=texelFetch(list,ivec2(i*2,0),0), m=texelFetch(list,ivec2(i*2+1,0),0); vec3 v=l.xyz-p.xyz; float k=l.w/(dot(v,v)+.05)*(m.z==fl?1.:.02); vec2 g=m.x<1.5?vec2(k,0.):vec2(0.,k); sum+=g; lit+=g*m.y; } a.yz*=lit/sum; }
        gl_FragColor=vec4(sqrt(clamp((d*dayW+a.x*wa[0]+a.y*wa[1]+a.z*wa[2]+b.x*wb[0]+b.y*wb[1]+b.z*wb[2])/${TOP.toFixed(1)},0.,1.)),1.); }` });
  function draw(target, material, scene = stage) { const was = renderer.getRenderTarget(), xr = renderer.xr.enabled, face = renderer.getActiveCubeFace(), auto = renderer.autoClear; if (scene === stage) quad.material = material; renderer.xr.enabled = false; renderer.autoClear = true; renderer.setRenderTarget(target); renderer.render(scene, cam); renderer.setRenderTarget(was, face); renderer.xr.enabled = xr; renderer.autoClear = auto; }
  // a light picture for one part of the building: its three stored pictures, and one that says where in the building each point of it is
  function picture(key, day, a, b) {
    const n = day.image.width, target = new THREE.WebGLRenderTarget(n, n, { type: THREE.UnsignedInt2101010RevType, format: THREE.RGBAFormat, generateMipmaps: true, minFilter: THREE.LinearMipmapLinearFilter, magFilter: THREE.LinearFilter, anisotropy: 8, depthBuffer: false }); pictures[key] = { target, day, a, b, where: null, meshes: [] }; for (const t of [day, a, b]) { t.colorSpace = THREE.NoColorSpace; t.generateMipmaps = false; t.minFilter = THREE.LinearFilter; t.needsUpdate = true; } return target.texture;
  }
  function places(p) {
    const make = () => new THREE.WebGLRenderTarget(1024, 1024, { type: THREE.HalfFloatType, minFilter: THREE.NearestFilter, magFilter: THREE.NearestFilter, depthBuffer: false }); let A = make(), B = make(); const s = new THREE.Scene(), m = new THREE.ShaderMaterial({ side: THREE.DoubleSide, depthTest: false, toneMapped: false, vertexShader: 'attribute vec2 luv; varying vec3 w; void main(){ w=position; gl_Position=vec4(luv*2.-1.,0.,1.); }', fragmentShader: 'varying vec3 w; void main(){ gl_FragColor=vec4(w,1.); }' });
    for (const g of p.meshes) { const q = new THREE.Mesh(g, m); q.frustumCulled = false; s.add(q); } const c = renderer.getClearColor(new THREE.Color()), al = renderer.getClearAlpha(); renderer.setClearColor(0, 0); draw(A, null, s);
    const grow = new THREE.ShaderMaterial({ depthTest: false, toneMapped: false, vertexShader: FLAT, uniforms: { t: { value: null } }, fragmentShader: 'varying vec2 u; uniform sampler2D t; void main(){ ivec2 p=ivec2(gl_FragCoord.xy); vec4 c=texelFetch(t,p,0); if(c.a<.5) for(int j=-1;j<2;j++) for(int i=-1;i<2;i++){ vec4 q=texelFetch(t,clamp(p+ivec2(i,j),ivec2(0),ivec2(1023)),0); if(q.a>.5){ c=q; break; } } gl_FragColor=c; }' });
    for (let i = 0; i < 6; i++) { grow.uniforms.t.value = A.texture; draw(B, grow); [A, B] = [B, A]; } B.dispose(); renderer.setClearColor(c, al); p.where = A.texture;
  }
  const some = () => [...levels.values()].some(v => v !== 1);
  function compose(key) { const p = pictures[key], u = add.uniforms; u.some.value = +some(); if (some() && !p.where) places(p); u.dayPic.value = p.day; u.aPic.value = p.a; u.bPic.value = p.b; u.where.value = p.where; draw(p.target, add); stale.delete(key); }
  const PAIR = [['spot', 'pend', 'lamp'], ['acc', 'fire', 'sky']];
  function apply() {   // hand the numbers over
    const v = i => i === 4 ? now.w[4] * fireK : now.w[i]; PAIR.forEach((row, j) => row.forEach((k, i) => (j ? U.wb : U.wa).value[i].fromArray(TINT[k]).multiplyScalar(v(j * 3 + i)))); U.dayW.value = now.w[6]; for (const k in pictures) stale.add(k);
    for (const b of bulbs) shineBulb(b); for (const f of listeners) f(now);
  }
  // the lamps themselves: how bright a bulb or a shade looks
  function shineBulb({ g, who, base }) { const c = g.attributes.color, a = c.array; for (let i = 0; i < who.length; i++) { const l = who[i] < 0 ? null : lamps[who[i]], w = l ? now.w[l.g] * levelOf(l) : now.w[3], k = .10 + (.55 + .35 * now.dusk) * Math.min(1.35, Math.sqrt(w)); for (let j = 0; j < 3; j++) a[i * 3 + j] = base[j] * k * (j === 2 ? .68 : j === 1 ? .9 : 1); } c.needsUpdate = true; }
  function bulb(g, hex, street) {   // each point of it belongs to the nearest lamp
    const p = g.attributes.position.array, n = p.length / 3, who = new Int16Array(n).fill(-1), c = new THREE.Color(hex); if (!street) { let last = -1; for (let i = 0; i < n; i++) { const x = p[i * 3], y = -p[i * 3 + 2], h = p[i * 3 + 1], far = l => (l.x - x) ** 2 + (l.y - y) ** 2 + (l.h - h) ** 2; let best = last, d = last < 0 ? 1.4 : Math.min(1.4, far(lamps[last])); if (d > .03) lamps.forEach((l, k) => { const q = far(l); if (q < d) { d = q; best = k; } }); who[i] = d < 1.4 ? best : -1; last = best; } }
    g.setAttribute('color', new THREE.BufferAttribute(new Float32Array(p.length), 3)); const b = { g, who, base: hex === '#ff6a3d' ? [2.6, .9, .5] : c.toArray() }; bulbs.push(b); return b;
  }
  // furniture carries its light in its points, so turning one lamp off means going over them, a few at a time
  function* redo(l) {
    const off = some(), mine = press.filter(p => p.l === l); for (const m of points[l]) { const at = m.attributes.la, p = m.attributes.position.array, a = at.array, k = at.itemSize; m.userData.la ||= a.slice(); const o = m.userData.la;
      for (let i = 0, n = p.length / 3; i < n; i++) { if (!(i & 4095) && i) yield; let s1 = 1e-5, s2 = 1e-5, t1 = 1e-5, t2 = 1e-5; if (off) for (const q of mine) { const x = p[i * 3] - q.x, h = p[i * 3 + 1] - q.h, y = p[i * 3 + 2] + q.y, v = q.power / (x * x + y * y + h * h + .05), e = levelOf(q); if (q.g === 1) { s1 += v; t1 += v * e; } else { s2 += v; t2 += v * e; } } a[i * k + 1] = o[i * k + 1] * (t1 / s1) ** .4545; a[i * k + 2] = o[i * k + 2] * (t2 / s2) ** .4545; } at.needsUpdate = true; yield; }
  }
  const L = {
    state, lamps, levels, pictures, picture, bulb, get now() { return now; }, onChange(f) { listeners.push(f); },
    add(p, g, l) { if (p.kind === 'lm') pictures[p.group].meshes.push(g); else if (p.kind === 'vl' && l >= 0) points[l].push(g); },
    begin() { now = want(); apply(); this.finish(); },
    finish() { if (t < 1) { t = 1; now = want(); apply(); } for (const it of queue) while (!it.next().done); queue = []; for (const k of [...stale]) compose(k); },
    set(o, quick) { Object.assign(state, o); from = structuredClone(now); t = quick ? 1 : 0; if (quick) { now = want(); apply(); } },
    get changing() { return t < 1 || stale.size > 0 || queue.length > 0; },
    fire(k) { if (Math.abs(k - fireK) < .02 && !(k !== fireK && (k === 0 || k === 1))) return; fireK = k; apply(); },
    lampOn: fix => (levels.get(fix) ?? 1) > 0,
    pressLamp(fix, on = !this.lampOn(fix)) { levels.set(fix, +on); fill(); const l = press.find(p => p.fix === fix).l; for (const b of bulbs) shineBulb(b); stale.add('SH'); stale.add('L' + (l + 1)); queue = [...queue.filter(q => q.l !== l), Object.assign(redo(l), { l })]; },
    allOn() { const f = [...levels].filter(([, v]) => v !== 1).map(([k]) => k); for (const k of f) this.pressLamp(k, true); },
    tick(dt, floor) {   // a little each frame, so nothing stutters
      if (t < 1) { t = Math.min(1, t + dt / (from && Math.abs(from.dusk - want().dusk) + Math.abs(from.dark - want().dark) > .01 ? 2.8 : 1.1)); const k = t * t * (3 - 2 * t), w = want(), m = (a, b) => a + (b - a) * k; now = { w: w.w.map((v, i) => m(from.w[i], v)), exposure: m(from.exposure, w.exposure), dusk: m(from.dusk, w.dusk), dark: m(from.dark, w.dark) }; apply(); }
      if (queue.length) { const end = performance.now() + 3; let r; do { r = queue[0].next(); } while (!r.done && performance.now() < end); if (r.done) queue.shift(); }
      const order = ['L' + (floor + 1), 'SH', 'L1', 'L2', 'L3'].filter(k => stale.has(k)); if (order.length) { slot ^= 1; compose(t < 1 && order.length > 1 && order[1] === 'SH' ? order[slot] : order[0]); }
    },
  };
  return L;
}
