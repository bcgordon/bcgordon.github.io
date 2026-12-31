import * as THREE from 'three';
// The Own Your Media signs: raised letters over the front door and upstairs, and the club's two round seals as lit signs on the walls.
// signs.json holds the outlines of the letters, measured in capital letters, each word centred on nothing. Every sign says where its middle is, in metres, z up; yaw 0 faces the street.
export const PAPER = '#f4e9d8', RED = '#c8442b', GOLD = '#d9a441';
const outlines = list => list.map(([edge, ...holes]) => { const s = new THREE.Shape(edge.map(p => new THREE.Vector2(...p))); s.holes = holes.map(h => new THREE.Path(h.map(p => new THREE.Vector2(...p)))); return s; });
export function signs({ data, seals, G, v3, surface }) {
  const lit = [], glowing = (color, k = 1) => { const m = new THREE.MeshBasicMaterial({ color }); m.userData.full = m.color.clone().multiplyScalar(k); lit.push(m); return m; };
  const side = surface({ color: '#8a6a34', metal: true, rough: .35 }), dark = surface({ color: '#1c1613', rough: .5, glow: '#1c1613', glowK: .35 }), brass = surface({ color: '#c79a4b', metal: true, rough: .3 });
  const face = { paper: glowing('#fff0d2', 1.25), red: glowing('#c42d16', .95) };
  // cap: how tall a capital is; deep: how far the letters stand out
  function word(parts, { cap, deep, at, yaw = 0, to }) {
    const g = new THREE.Group(); for (const [key, mat] of parts) { const m = new THREE.Mesh(new THREE.ExtrudeGeometry(outlines(data[key]), { depth: deep / cap, bevelEnabled: false, curveSegments: 1 }), [mat, side]); g.add(m); }
    g.scale.setScalar(cap); g.position.copy(v3(...at)); g.rotation.y = yaw; to.add(g); return g;
  }
  function seal(map, { r, at, yaw = 0, to }) {   // a round light box: the club's sticker with a lamp behind it
    const g = new THREE.Group(), rim = new THREE.Mesh(new THREE.CylinderGeometry(r + .022, r + .022, .09, 72, 1, true).rotateX(Math.PI / 2), brass), lip = new THREE.Mesh(new THREE.RingGeometry(r - .004, r + .022, 72), brass), m = glowing('#fff', .92), pic = new THREE.Mesh(new THREE.CircleGeometry(r, 72), m); m.map = map; rim.position.z = .045; lip.position.z = .09; pic.position.z = .086; g.add(rim, lip, pic); g.position.copy(v3(...at)); g.rotation.y = yaw; to.add(g); return g;
  }
  // over the front door, where the old name was
  const door = word([['hq', face.paper]], { cap: .158, deep: .045, at: [0, -4.24, 2.845], to: G.L1 });
  const bar = new THREE.Mesh(new THREE.BoxGeometry(2.72, .035, .05), dark); bar.position.copy(v3(0, -4.265, 2.715)); G.L1.add(bar);
  const lobby = seal(seals.ring, { r: .56, at: [-9.92, -4.05, 3.3], yaw: Math.PI / 2, to: G.L1 }), taps = seal(seals.stripe, { r: .4, at: [9.93, 4, 2.86], yaw: -Math.PI / 2, to: G.L1 });
  const brick = word([['oym', face.paper], ['dot', face.red]], { cap: .5, deep: .06, at: [6.5, 2.365, 6.72], to: G.L2 });
  const cap = .13, media = word([['media', face.paper]], { cap, deep: .03, at: [-2.24, 5.035, 12.31], to: G.L3 }), outside = word([['outside', face.red]], { cap, deep: .03, at: [2.31, 5.035, 12.31], to: G.L3 });   // along the tie beam in the office
  return { door, lobby, taps, brick, media, outside, light(n) { const k = 1 - .3 * n.dusk - .12 * n.dark; for (const m of lit) m.color.copy(m.userData.full).multiplyScalar(k); } };
}
// takes the old lit letters over the front door out of the model
export function withoutOldName(group) {
  for (const m of group.children) {
    if (!m.name.includes('glow|#ffdca8')) continue; const p = m.geometry.attributes.position, i = m.geometry.index, keep = []; const old = k => Math.abs(p.getX(k)) < 1.6 && p.getY(k) > 2.5 && p.getY(k) < 3.25 && Math.abs(p.getZ(k) - 4.26) < .2;
    for (let k = 0; k < i.count; k += 3) if (!old(i.getX(k))) keep.push(i.getX(k), i.getX(k + 1), i.getX(k + 2)); const gone = i.count - keep.length; m.geometry.setIndex(keep); return gone / 3;
  }
  return 0;
}
