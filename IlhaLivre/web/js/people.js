// The velvet people: a round headed mannequin that is dressed as the player, a police officer or someone from the town.
import * as T from 'three';
import { Builder, at, mesh } from './models.js';

const v3 = (x, y, z) => new T.Vector3(x, y, z), R = 0.3, CREAM = 0xecbf96, INK = 0x26242c, ORANGE = 0xf07a1c, NAVY = 0x25274f, GOLD = 0xf2b233, SHIRT = 0xd9d5d1;
// Fineness of the meshes: the player is seen up close, the town is not
let fine = 1; const cut = (n, min) => Math.max(min, Math.round(n * fine));
export const BODY = { head: 1.42, x: 0.2, y: 1.06, upper: 0.2, lower: 0.2 };		// Shoulders and the two halves of an arm
export const PLAYER = { skin: CREAM, shirt: SHIRT, pants: INK, look: 'player' }, COP = { skin: CREAM, shirt: NAVY, pants: NAVY, look: 'cop' };

// ---- Shapes ----------------------------------------------------------------------------------
const turned = (b, pts, color, m = null, seg = 26) => b.add(new T.LatheGeometry(new T.SplineCurve(pts.map(([r, y]) => new T.Vector2(r, y))).getPoints(cut(pts.length * 4, pts.length + 1)).map(p => p.set(Math.max(0, p.x), p.y)), cut(seg, 12)), color, m);
const ell = (b, x, y, z, rx, ry, rz, color, ax = 0, ay = 0, az = 0, seg = 18) => b.add(new T.SphereGeometry(1, cut(seg, 8), cut(seg * 0.7, 6)), color, at(x, y, z, ax, ay, az).scale(v3(rx, ry, rz)));
const ringOf = (b, r, tube, y, color, m = null, sz = 1) => b.add(new T.TorusGeometry(r, tube, cut(8, 4), cut(28, 14)), color, (m ?? new T.Matrix4()).clone().multiply(at(0, y, 0, Math.PI / 2)).scale(v3(1, sz, 1)));
// Rounded slab
function pad(b, w, h, d, x, y, z, color, ax = 0, ay = 0, az = 0, r = 0.012) { const s = new T.Shape(), a = w / 2, c = h / 2; s.moveTo(-a + r, -c); s.lineTo(a - r, -c); s.quadraticCurveTo(a, -c, a, -c + r); s.lineTo(a, c - r); s.quadraticCurveTo(a, c, a - r, c); s.lineTo(-a + r, c); s.quadraticCurveTo(-a, c, -a, c - r); s.lineTo(-a, -c + r); s.quadraticCurveTo(-a, -c, -a + r, -c); const e = Math.min(d * 0.35, 0.012); return b.add(new T.ExtrudeGeometry(s, { depth: d - 2 * e, bevelThickness: e, bevelSize: e, bevelOffset: -e, bevelSegments: 2, curveSegments: 3 }), color, at(x, y, z, ax, ay, az).multiply(at(0, 0, e - d / 2))); }
// Surface over f(angle from the front, 0..1 downwards)
function sheet(b, f, a0, a1, nu, nv, color)
{
	nu = cut(nu, 4); nv = cut(nv, 2); 	const p = [], idx = []; for (let j = 0; j <= nv; ++j) for (let i = 0; i <= nu; ++i) p.push(...f(a0 + (a1 - a0) * i / nu, j / nv)); for (let j = 0; j < nv; ++j) for (let i = 0; i < nu; ++i) { const k = j * (nu + 1) + i; idx.push(k, k + nu + 1, k + 1, k + 1, k + nu + 1, k + nu + 2); }
	const g = new T.BufferGeometry(); g.setAttribute('position', new T.Float32BufferAttribute(p, 3)); g.setIndex(idx); g.computeVertexNormals(); if (a1 - a0 > 6.28) { const n = g.attributes.normal; for (let j = 0; j <= nv; ++j) { const a = j * (nu + 1), c = a + nu, q = v3(n.getX(a) + n.getX(c), n.getY(a) + n.getY(c), n.getZ(a) + n.getZ(c)).normalize(); n.setXYZ(a, q.x, q.y, q.z); n.setXYZ(c, q.x, q.y, q.z); } } return b.add(g, color);
}
const cord = (b, f, a0, a1, n, r, color, closed = false) => { n = cut(n, 6); return b.add(new T.TubeGeometry(new T.CatmullRomCurve3(Array.from({ length: n + (closed ? 0 : 1) }, (_, i) => v3(...f(a0 + (a1 - a0) * i / n))), closed), cut(n * 2, n), r, cut(6, 4), closed), color); };
const onHead = (r, t, a) => [r * Math.sin(t) * Math.sin(a), r * Math.cos(t), r * Math.sin(t) * Math.cos(a)];
const cross = (b, s, x, y, z, color, ax = 0, ay = 0) => { for (const k of [-1, 1]) pad(b, s, s * 0.27, 0.014, x, y, z, color, ax, ay, k * Math.PI / 4, 0.004); };
function shield(b, s, x, y, z, ax = 0, ay = 0) { for (const [k, d, c] of [[1, 0.016, 0xc98a1c], [0.78, 0.022, GOLD]]) { const h = new T.Shape(), w = s * k; h.moveTo(0, w * 0.62); h.lineTo(w * 0.5, w * 0.42); h.lineTo(w * 0.46, -w * 0.15); h.quadraticCurveTo(w * 0.3, -w * 0.5, 0, -w * 0.68); h.quadraticCurveTo(-w * 0.3, -w * 0.5, -w * 0.46, -w * 0.15); h.lineTo(-w * 0.5, w * 0.42); h.closePath(); b.add(new T.ExtrudeGeometry(h, { depth: d, bevelThickness: 0.003, bevelSize: 0.003, bevelSegments: 1 }), c, at(x, y, z, ax, ay)); } }

// ---- Head, around its own centre -------------------------------------------------------------
export function headOf(b, { skin = CREAM, look = 'town', hair = 0x3a2416, hat = null, style = 0 } = {})
{
	b.as('velvet').add(new T.SphereGeometry(R, cut(32, 18), cut(24, 13)), skin, at(0, 0, 0).scale(v3(1, 0.98, 0.97))); b.as('ceramic'); for (const s of [-1, 1]) b.add(new T.CapsuleGeometry(0.031, 0.08, 6, 14), 0x17141a, at(s * 0.105, 0.02, 0.268, -0.02, s * 0.37, 0).scale(v3(1, 1, 0.5))); b.as('velvet');
	const dome = (edge, r, color, n = 48) => { sheet(b, (a, t) => onHead(r, Math.max(0.001, edge(a) * t), a), -Math.PI, Math.PI, n, 14, color); cord(b, a => onHead(r - 0.004, edge(a), a), -Math.PI, Math.PI, 56, 0.013, color, true); };
	if (look === 'player')
	{
		const edge = a => { const k = Math.abs(a) / 0.56, e = 1.2 + 0.5 * (1 - Math.cos(a)) / 2; return k < 1 ? 0.6 + (e - 0.6) * (1 - Math.sqrt(1 - k * k)) : e; }; dome(edge, 0.324, INK, 96);		// Cap worn backwards
		for (const a of [0.9, 2.1, -0.9, -2.1, Math.PI]) cord(b, t => onHead(0.325, t, a), 0.05, edge(a) - 0.05, 12, 0.003, 0x1b1a20); ell(b, 0, 0.325, 0, 0.022, 0.012, 0.022, INK);
		const strap = (a, t) => { const p = onHead(0.329 + 0.008 * Math.sin(t * Math.PI), 0.97 + 0.25 * t, a); return p; }; sheet(b, strap, -0.66, 0.66, 22, 6, ORANGE); for (const t of [0, 1]) cord(b, a => strap(a, t), -0.66, 0.66, 18, 0.006, ORANGE); for (const a of [-0.3, 0, 0.3]) { const p = strap(a, 0.5); ell(b, ...p, 0.012, 0.012, 0.006, 0x8f430c, -0.45, a, 0, 10); }
		ell(b, 0, -0.085, -0.37, 0.2, 0.022, 0.15, INK, -0.5).as('velvet'); ell(b, 0, -0.098, -0.366, 0.188, 0.02, 0.14, ORANGE, -0.5);
		// Neckerchief over the lower half of the face, with its point on the chest
		const cloth = (a, t) => { const f = Math.abs(a), y0 = -0.05 - 0.035 * (1 - Math.cos(a)), y1 = -0.23 - 0.2 * Math.max(0, 1 - f / 0.95) ** 1.1, y = y0 + (y1 - y0) * t, r = (y > -0.17 ? Math.sqrt(0.321 ** 2 - y * y) : 0.272 - (-0.17 - y) * 0.32) + 0.006 * Math.sin(a * 8 + t * 5) * Math.sin(t * Math.PI); return [r * Math.sin(a), y, r * Math.cos(a)]; };
		sheet(b, cloth, -Math.PI, Math.PI, 72, 14, ORANGE); for (const t of [0, 1]) cord(b, a => cloth(a, t), -Math.PI, Math.PI, 72, 0.008, ORANGE, true); cord(b, a => cloth(a, 0.28 + 0.1 * Math.cos(a * 2)), 0.5, 2.8, 24, 0.006, 0xd9680f); cord(b, a => cloth(a, 0.3 + 0.1 * Math.cos(a * 2)), -2.8, -0.5, 24, 0.006, 0xd9680f); cross(b, 0.135, 0, -0.185, 0.281, 0xe9e2da, 0.22);
		const [kx, ky, kz] = [-0.15, -0.13, -0.29]; ell(b, kx, ky, kz, 0.045, 0.045, 0.04, ORANGE); for (const [dx, dy, dz, l, az] of [[-0.09, -0.06, -0.06, 0.11, 0.55], [0.02, -0.12, -0.06, 0.12, 1.35]]) { ell(b, kx + dx, ky + dy, kz + dz, l, 0.042, 0.016, ORANGE, 0.2, -0.3, az); ell(b, kx + dx * 1.05, ky + dy * 1.05, kz + dz - 0.011, l * 0.7, 0.008, 0.008, 0xd9680f, 0.2, -0.3, az, 10); }
	}
	else if (look === 'cop')
	{
		const m = at(0, 0, 0, -0.13), put = (g, c, x) => b.add(g, c, m.clone().multiply(x)); turned(b, [[0.296, 0.1], [0.306, 0.13], [0.306, 0.18]], 0x1a1a24, m, 40); turned(b, [[0.304, 0.175], [0.35, 0.205], [0.405, 0.262], [0.408, 0.29], [0.37, 0.325], [0.2, 0.36], [0.001, 0.366]], NAVY, m, 44); ringOf(b, 0.402, 0.009, 0.277, 0x1c1e3f, m); ringOf(b, 0.306, 0.008, 0.178, 0x111118, m);
		b.as('leather'); const visor = (a, t) => { const r = 0.3 + 0.165 * t * Math.cos(a * 0.95), p = v3(r * Math.sin(a), 0.115 - 0.075 * t * Math.cos(a), r * Math.cos(a)).applyMatrix4(m); return [p.x, p.y, p.z]; }; sheet(b, visor, -1.3, 1.3, 30, 5, 0x15151b); sheet(b, (a, t) => { const p = visor(-a, t); p[1] -= 0.008; return p; }, -1.3, 1.3, 30, 5, 0x15151b); cord(b, a => visor(a, 1), -1.3, 1.3, 26, 0.009, 0x15151b); b.as('enamel'); shield(b, 0.15, 0, 0.29, 0.362, -0.5); for (const s of [-1, 1]) put(new T.SphereGeometry(0.02, 12, 8), GOLD, at(s * 0.29, 0.14, 0.11).scale(v3(0.6, 1, 1))); b.as('velvet');
	}
	else if (hat !== null)
	{
		if (style % 2) { dome(a => 1.17 + 0.3 * (1 - Math.cos(a)) / 2, 0.322, hat); const brim = (a, t) => { const r = 0.31 + 0.15 * t * Math.cos(a * 1.1); return [r * Math.sin(a), 0.13 - 0.035 * t * Math.cos(a), r * Math.cos(a)]; }; sheet(b, brim, -1.1, 1.1, 24, 4, hat); sheet(b, (a, t) => { const p = brim(-a, t); p[1] -= 0.012; return p; }, -1.1, 1.1, 24, 4, hat); cord(b, a => brim(a, 1), -1.1, 1.1, 22, 0.01, hat); }
		else { dome(a => 1.2 + 0.4 * (1 - Math.cos(a)) / 2, 0.325, hat); cord(b, a => onHead(0.33, 1.16 + 0.4 * (1 - Math.cos(a)) / 2, a), -Math.PI, Math.PI, 40, 0.032, 0xe9e2da, true); ell(b, 0, 0.345, 0, 0.06, 0.055, 0.06, 0xe9e2da); }
	}
	else
	{
		dome(a => 0.98 + 0.13 * Math.cos(a * 5) * Math.max(0, Math.cos(a)) + 0.95 * ((1 - Math.cos(a)) / 2) ** 0.75, 0.322, hair); if (style % 3 === 1) ell(b, 0, 0.27, -0.2, 0.12, 0.11, 0.12, hair); if (style % 3 === 2) for (const s of [-1, 1]) ell(b, s * 0.27, 0.13, -0.14, 0.1, 0.1, 0.1, hair);
	}
	return b;
}

// ---- Body ------------------------------------------------------------------------------------
function torsoOf(b, { shirt, pants, skin, look })
{
	const flat = v3(1, 1, 0.8), m = at(0, 0, 0).scale(flat), cop = look === 'cop'; b.as('velvet'); turned(b, [[0.001, 0.5], [0.12, 0.505], [0.19, 0.56], [0.2, 0.63], [0.19, 0.7]], pants, m);
	turned(b, cop ? [[0.196, 0.66], [0.204, 0.72], [0.2, 0.86], [0.19, 0.98], [0.15, 1.08], [0.08, 1.13], [0.001, 1.14]] : [[0.222, 0.6], [0.224, 0.64], [0.212, 0.76], [0.2, 0.9], [0.184, 1], [0.145, 1.08], [0.08, 1.13], [0.001, 1.14]], shirt, m, 32); b.cyl(0.075, 0.085, 0.1, 0, 1.13, 0, skin, 18);
	if (!cop) { ringOf(b, 0.219, 0.012, 0.61, shirt, m); ringOf(b, 0.2165, 0.004, 0.65, new T.Color(shirt).multiplyScalar(0.72).getHex(), m); ringOf(b, 0.1, 0.012, 1.12, shirt, m); if (look === 'player') cross(b, 0.085, 0.085, 0.93, 0.153, 0x3a3842, -0.12, 0.42); return; }
	const dark = 0x1b1d3e, belt = 0x17171d; b.add(new T.CylinderGeometry(0.004, 0.004, 0.36, 6), dark, at(0, 0.89, 0.163, -0.07)); for (let i = 0; i < 4; ++i) ell(b, 0.014, 0.76 + i * 0.085, 0.167 - i * 0.005, 0.009, 0.009, 0.005, 0x3f4279, 0, 0, 0, 8);
	for (const s of [-1, 1]) { pad(b, 0.085, 0.09, 0.022, s * 0.095, 0.885, 0.143, NAVY, -0.08, s * 0.5); pad(b, 0.092, 0.034, 0.028, s * 0.095, 0.922, 0.143, 0x2c2f5e, -0.08, s * 0.5); ell(b, s * 0.1, 0.915, 0.16, 0.007, 0.007, 0.005, 0x4a4e8a, 0, 0, 0, 8); pad(b, 0.09, 0.05, 0.02, s * 0.052, 1.105, 0.085, 0x2c2f5e, -0.7, s * 0.35, s * -0.45); }
	b.as('enamel'); shield(b, 0.092, 0.095, 0.985, 0.135, -0.22, 0.5); b.as('steel'); pad(b, 0.07, 0.018, 0.01, -0.095, 0.95, 0.14, 0x9aa0a8, -0.1, -0.5); b.as('leather'); turned(b, [[0.208, 0.655], [0.216, 0.665], [0.216, 0.705], [0.208, 0.715]], belt, m, 32); for (const [a, h] of [[0.75, 0.09], [2.2, 0.1], [-2.2, 0.1], [-1.35, 0.1]]) pad(b, 0.06, h, 0.045, 0.222 * Math.sin(a), 0.672, 0.182 * Math.cos(a), belt, 0, a);
	b.as('plastic'); pad(b, 0.055, 0.085, 0.035, -0.135, 1.06, 0.1, belt, -0.3, -0.5); b.rod(v3(-0.15, 1.1, 0.1), v3(-0.16, 1.17, 0.085), 0.006, belt); b.as('steel'); for (const [w, h, d, c] of [[0.075, 0.055, 0.02, 0xd4d8dc], [0.045, 0.028, 0.024, belt]]) pad(b, w, h, d, 0, 0.685, 0.177, c); b.add(new T.TorusGeometry(0.036, 0.009, 8, 22), 0xc4c9ce, at(-0.105, 0.6, 0.168, -0.1, -0.5)).add(new T.TorusGeometry(0.013, 0.004, 6, 14), 0xc4c9ce, at(-0.105, 0.65, 0.17, 0, 0.6)); b.as('velvet');
}
function armOf({ shirt, skin, look }, s)
{
	const a = new Builder().as('velvet'), c = new Builder().as('velvet'), cop = look === 'cop', L = BODY.upper, dark = cop ? 0x1b1b22 : INK, worn = cop || look === 'player';
	ell(a, 0, -0.005, 0, 0.082, 0.08, 0.082, shirt); turned(a, [[0.085, -0.15], [0.092, -0.12], [0.086, -0.06], [0.078, 0]], shirt); ringOf(a, 0.084, 0.013, -0.145, cop ? 0x2c2f5e : shirt); turned(a, [[0.066, -L - 0.03], [0.066, -0.1]], skin); ell(a, 0, -L, 0, 0.066, 0.06, 0.066, skin); if (cop) { a.as('enamel'); for (const y of [-0.07, -0.1]) a.add(new T.TorusGeometry(0.0895, 0.0065, 6, 12, 1.1), GOLD, at(0, y, 0, Math.PI / 2, 0, s > 0 ? -0.55 : Math.PI - 0.55)); a.as('velvet'); }
	turned(c, [[0.07, -0.16], [0.07, -0.08], [0.066, 0]], skin); if (worn) turned(c, [[0.07, -0.128], [0.084, -0.124], [0.086, -0.07], [0.072, -0.064]], dark); const hand = cop ? dark : skin; ell(c, 0, -BODY.lower - 0.005, 0.005, 0.083, 0.098, 0.088, hand); ell(c, s * -0.045, -BODY.lower + 0.005, 0.066, 0.032, 0.045, 0.034, hand, -0.35); return [a, c];
}
function legOf({ pants, skin, look, shoes = 0x3a3842, accent = 0xe9e2da }, s)
{
	const a = new Builder().as('velvet'), c = new Builder().as('velvet'), cop = look === 'cop', long = cop || look === 'long', sole = cop ? 0x202027 : 0xe9e2da;
	turned(a, [[0.001, -0.29], [0.1, -0.286], [0.126, -0.265], [0.126, -0.2], [0.115, -0.08], [0.108, 0], [0.06, 0.07], [0.001, 0.08]], pants); if (!long) ringOf(a, 0.121, 0.01, -0.268, pants); if (look === 'player' || cop) { pad(a, 0.03, 0.105, 0.105, s * 0.122, -0.15, 0, pants); pad(a, 0.036, 0.036, 0.112, s * 0.124, -0.112, 0, new T.Color(pants).multiplyScalar(1.35).getHex()); }
	turned(c, [[0.072, -0.2], [0.07, -0.1], [0.075, 0]], long ? pants : skin); if (long) turned(c, [[0.1, -0.16], [0.116, -0.13], [0.115, -0.06], [0.09, 0]], pants);
	const y = -0.31, shoe = cop ? 0x23232b : shoes; turned(c, [[0.088, y + 0.03], [0.09, y + 0.1], [0.085, y + 0.155], [0.07, y + 0.158]], shoe); ringOf(c, 0.08, 0.014, y + 0.15, cop ? 0x2c2c35 : accent); ell(c, 0, y + 0.062, 0.065, 0.1, 0.07, 0.125, cop ? shoe : accent); ell(c, 0, y + 0.066, -0.01, 0.099, 0.066, 0.1, shoe); if (!cop) { ell(c, 0, y + 0.066, 0.022, 0.106, 0.077, 0.036, look === 'player' ? ORANGE : shoe, 0.35); for (const k of [0, 1]) ell(c, 0, y + 0.128 + k * 0.022, 0.078 - k * 0.028, 0.045, 0.014, 0.02, accent, -0.5, 0, 0, 10); } else for (const k of [0, 1, 2]) ell(c, 0, y + 0.108 + k * 0.024, 0.098 - k * 0.022, 0.05, 0.012, 0.018, 0x34343e, -0.5, 0, 0, 10);
	const flat = at(0, y, 0.035).scale(v3(1, 1, 1.42)); turned(c, [[0.001, 0], [0.1, 0], [0.107, 0.008], [0.107, 0.036], [0.1, 0.043], [0.001, 0.044]], sole, flat); return [a, c];
}

export function makePerson(o = {})
{
	const look = { skin: CREAM, shirt: SHIRT, pants: INK, look: 'town', ...o }, g = new T.Group(), body = new T.Group(), torso = new Builder(), h = new T.Group(); fine = look.look === 'player' ? 0.85 : look.look === 'cop' ? 0.6 : 0.45; torsoOf(torso, look); const trunk = mesh(torso.build()); h.position.y = BODY.head; h.add(mesh(headOf(new Builder(), look).build()));
	const limb = ([a, c], l) => { const top = new T.Group(), low = new T.Group(); for (const q of [a, c]) for (let i = 0; i < q.p.length; i += 3) { q.p[i] *= 1.17; q.p[i + 2] *= 1.17; } low.position.y = -l; low.add(mesh(c.build())); top.add(mesh(a.build()), low); top.low = low; return top; }, legs = [-1, 1].map(s => { const l = limb(legOf(look, s), 0.25); l.position.set(s * 0.122, 0.56, 0); return l; }), arms = [-1, 1].map(s => limb(armOf(look, s), BODY.upper));
	body.add(trunk, h, ...arms, ...legs); g.add(body); g.rig = { ...BODY, body, torso: trunk, head: h, arms };
	g.pose = (phase, speed, air, swim) =>
	{
		const k = Math.min(1, speed / 6), s = Math.sin(phase), amp = 0.3 * Math.min(1, speed) + 0.6 * k, breath = Math.sin(performance.now() / 700) * 0.006 * (1 - k); trunk.rotation.y = 0;
		arms.forEach((l, i) => { l.position.set(i ? BODY.x : -BODY.x, BODY.y, 0); l.rotation.set((i ? s : -s) * amp, 0, (i ? 1 : -1) * (0.4 - 0.12 * k)); l.low.rotation.x = -0.12 - k * 1; }); legs.forEach((l, i) => { l.rotation.set((i ? -s : s) * amp, 0, (i ? 1 : -1) * 0.05); l.low.rotation.x = Math.max(0, i ? Math.cos(phase) : -Math.cos(phase)) * amp * 1.4; });
		h.position.y = BODY.head + breath; h.rotation.z = s * 0.035 * Math.min(1, speed); body.position.y = Math.abs(Math.cos(phase)) * 0.05 * amp; body.rotation.x = k * 0.12;
		if (air) { legs[0].rotation.x = -0.75; legs[0].low.rotation.x = 1; legs[1].rotation.x = 0.25; legs[1].low.rotation.x = 0.6; arms.forEach((a, i) => { a.rotation.x = i ? -1.6 : -0.8; }); }
		if (swim) { body.rotation.x = 1.2; body.position.y = 0.75; arms.forEach((a, i) => { a.rotation.x = -phase * 0.6 + i * Math.PI; a.low.rotation.x = 0; }); }
	};
	g.pose(0, 0, false, false); return g;
}

// Someone sitting in a car. The seat gives the middle and the room above it.
export function seated([sx, top, z], o = {})
{
	fine = 0.45; const look = { skin: CREAM, shirt: SHIRT, pants: INK, look: 'town', ...o }, b = new Builder().as('velvet'), y = top - 0.92, head = headOf(new Builder(), look), m = at(sx, y + 0.79, z - 0.08).scale(v3(0.6, 0.58, 0.6));
	ell(b, sx, y + 0.42, z - 0.14, 0.18, 0.25, 0.14, look.shirt); for (const s of [-1, 1]) { b.rod(v3(sx + s * 0.18, y + 0.56, z - 0.12), v3(sx + s * 0.23, y + 0.42, z + 0.1), 0.06, look.shirt).rod(v3(sx + s * 0.23, y + 0.42, z + 0.1), v3(sx + s * 0.16, y + 0.5, z + 0.36), 0.045, look.skin).ball(0.06, sx + s * 0.15, y + 0.52, z + 0.41, look.skin).rod(v3(sx + s * 0.1, y + 0.2, z - 0.05), v3(sx + s * 0.13, y + 0.22, z + 0.36), 0.08, look.pants); }
	return joined(b, head, m);
}
export function joined(b, part, m) { const g = part.build().applyMatrix4(m), take = (l, a) => { for (const v of a.array) l.push(v); }; take(b.p, g.attributes.position); take(b.n, g.attributes.normal); take(b.c, g.attributes.color); take(b.uv, g.attributes.uv); take(b.s, g.attributes.surf); return b.build(); }
export const townLook = r => { const pick = a => a[Math.floor(r() * a.length)], shirts = [0xd9674a, 0x3d8f8a, 0xe4ddd2, 0xe2b548, 0x4a68a8, 0xc9739a, 0x7d9a58, 0x8a74b5]; return { skin: pick([CREAM, 0xd9b08a, 0xb8825a, 0x8a5a3c, 0x6a4430]), shirt: pick(shirts), pants: pick([INK, 0x3f5470, 0x7a6a52, 0x55606a]), hair: pick([0x2a1a12, 0x4a2c18, 0x8a8a8a, 0x8a4a22, 0xc99a4a]), hat: r() < 0.4 ? pick(shirts) : null, style: Math.floor(r() * 6), look: r() < 0.4 ? 'long' : 'town', shoes: pick(shirts) }; };
