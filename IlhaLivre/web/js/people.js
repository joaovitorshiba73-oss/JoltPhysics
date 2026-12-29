// The velvet people: a round headed mannequin that is dressed as the player, a police officer or someone from the town.
import * as T from 'three';
import { Builder, at, mesh } from './models.js';

const v3 = (x, y, z) => new T.Vector3(x, y, z), R = 0.3, CREAM = 0xecbf96, INK = 0x26242c, ORANGE = 0xf07a1c, NAVY = 0x25274f, GOLD = 0xf2b233, SHIRT = 0xd9d5d1;
// Fineness of the meshes: the player is seen up close, the town is not
let fine = 1; const cut = (n, min) => Math.max(min, Math.round(n * fine));
export const BODY = { head: 1.42, x: 0.2, y: 1.06, upper: 0.22, lower: 0.215 };		// Shoulders and the two halves of an arm
const THIGH = 0.25, SHIN = 0.2, ANKLE = 0.11, clamp = (v, a, b) => Math.max(a, Math.min(b, v)), smooth = v => { const k = clamp(v, 0, 1); return k * k * (3 - 2 * k); };
// Turns of the walk in a second, each of them two steps
export const cadence = speed => 0.9 + 2.3 * (1 - Math.exp(-speed / 3.2));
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
export function headOf(b, { skin = CREAM, look = 'town', hair = 0x3a2416, hat = null, style = 0, extra = [], accent = 0xe9e2da } = {})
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
	else if (hat !== null && style === 2) { /* The hat is one of the extras */ }
	else if (hat !== null)
	{
		if (style % 2) { dome(a => 1.17 + 0.3 * (1 - Math.cos(a)) / 2, 0.322, hat); const brim = (a, t) => { const r = 0.31 + 0.15 * t * Math.cos(a * 1.1); return [r * Math.sin(a), 0.13 - 0.035 * t * Math.cos(a), r * Math.cos(a)]; }; sheet(b, brim, -1.1, 1.1, 24, 4, hat); sheet(b, (a, t) => { const p = brim(-a, t); p[1] -= 0.012; return p; }, -1.1, 1.1, 24, 4, hat); cord(b, a => brim(a, 1), -1.1, 1.1, 22, 0.01, hat); }
		else { dome(a => 1.2 + 0.4 * (1 - Math.cos(a)) / 2, 0.325, hat); cord(b, a => onHead(0.33, 1.16 + 0.4 * (1 - Math.cos(a)) / 2, a), -Math.PI, Math.PI, 40, 0.032, 0xe9e2da, true); ell(b, 0, 0.345, 0, 0.06, 0.055, 0.06, 0xe9e2da); }
	}
	else
	{
		dome(a => 0.98 + 0.13 * Math.cos(a * 5) * Math.max(0, Math.cos(a)) + 0.95 * ((1 - Math.cos(a)) / 2) ** 0.75, 0.322, hair); if (style % 3 === 1) ell(b, 0, 0.27, -0.2, 0.12, 0.11, 0.12, hair); if (style % 3 === 2) for (const s of [-1, 1]) ell(b, s * 0.27, 0.13, -0.14, 0.1, 0.1, 0.1, hair);
	}
	return worn(b, extra, accent, hair, hat);
}
// What people carry on the head
function worn(b, extra, accent, hair, hat)
{
	const has = k => extra.includes(k); b.as('velvet');
	if (has('beard')) { const f = (a, t) => { const y = -0.07 - 0.17 * t - 0.05 * (1 - Math.abs(a) / 1.25), r = Math.sqrt(Math.max(0.01, 0.315 ** 2 - y * y)) + 0.012 * Math.sin(t * Math.PI); return [r * Math.sin(a), y - 0.03 * Math.cos(a * 1.3) * (1 - t), r * Math.cos(a)]; }; sheet(b, f, -1.25, 1.25, 30, 8, hair); cord(b, a => f(a, 0), -1.25, 1.25, 26, 0.012, hair); cord(b, a => f(a, 1), -1.25, 1.25, 26, 0.014, hair); }
	if (has('glasses') || has('shades')) { const dark = has('shades'); b.as(dark ? 'ceramic' : 'plastic'); for (const s of [-1, 1]) { if (dark) ell(b, s * 0.108, 0.02, 0.287, 0.066, 0.052, 0.022, 0x101014, 0, s * 0.37); else b.add(new T.TorusGeometry(0.066, 0.009, 6, 22), 0x26242c, at(s * 0.108, 0.02, 0.294, 0, s * 0.37)); b.rod(v3(s * 0.165, 0.035, 0.27), v3(s * 0.302, 0.05, 0.02), 0.008, 0x26242c); } b.rod(v3(-0.045, 0.035, 0.31), v3(0.045, 0.035, 0.31), 0.008, 0x26242c).as('velvet'); }
	if (has('long')) { const f = (a, t) => { const y = 0.08 - 0.42 * t, r = 0.318 - 0.03 * t + 0.012 * Math.sin(a * 9) * t; return [r * Math.sin(a), y, r * Math.cos(a)]; }; sheet(b, f, 1.35, 4.93, 34, 8, hair); sheet(b, (a, t) => f(6.28319 - a, t), 1.35, 4.93, 34, 8, hair); cord(b, a => f(a, 1), 1.35, 4.93, 26, 0.02, hair); }
	if (has('mohawk')) for (let i = 0; i < 7; ++i) { const a = -0.75 + i * 0.36; ell(b, 0, 0.32 * Math.cos(a), -0.32 * Math.sin(a), 0.035, 0.085, 0.07, hair, -a); }
	if (has('afro')) for (let i = 0; i < 26; ++i) { const t = 0.2 + (i % 13) / 13 * 1.25, a = i * 2.4; if (Math.cos(a) > 0.35 && t > 0.95) continue; ell(b, ...onHead(0.36, t, a), 0.125, 0.125, 0.125, hair, 0, 0, 0, 10); }
	if (has('phones')) { b.as('plastic').add(new T.TorusGeometry(0.335, 0.016, 8, 26, Math.PI), 0x202027, at(0, 0.01, 0)); for (const s of [-1, 1]) { ell(b, s * 0.318, 0, 0, 0.042, 0.085, 0.085, accent); } b.as('velvet'); }
	if (has('scarf')) { sheet(b, (a, t) => onHead(0.335, 0.001 + (1.02 + 0.55 * (1 - Math.cos(a)) / 2) * t, a), -Math.PI, Math.PI, 40, 12, accent); ringOf(b, 0.2, 0.07, 0.29, accent); ell(b, 0, 0.36, 0, 0.13, 0.08, 0.13, accent); }
	if (has('straw') || has('bucket')) { const wide = has('straw') ? 0.5 : 0.41; turned(b, has('straw') ? [[0.3, 0.1], [0.4, 0.085], [wide, 0.1], [wide, 0.115], [0.4, 0.105], [0.315, 0.13], [0.3, 0.29], [0.22, 0.35], [0.001, 0.355]] : [[wide, 0.05], [wide, 0.062], [0.33, 0.145], [0.31, 0.29], [0.22, 0.335], [0.001, 0.34]], hat, null, 40); ringOf(b, 0.318, 0.02, 0.15, accent); }
	if (has('helmet')) { b.as('plastic'); turned(b, [[0.335, 0.08], [0.375, 0.085], [0.375, 0.1], [0.34, 0.11], [0.32, 0.22], [0.2, 0.335], [0.001, 0.36]], hat, null, 40); ell(b, 0, 0.1, 0.33, 0.2, 0.012, 0.12, hat); pad(b, 0.05, 0.03, 0.5, 0, 0.345, -0.02, hat); b.as('velvet'); }
	if (has('chef')) { ringOf(b, 0.3, 0.03, 0.15, hat); turned(b, [[0.31, 0.12], [0.31, 0.3], [0.38, 0.38], [0.39, 0.46], [0.3, 0.52], [0.001, 0.53]], hat, null, 34); }
	return b;
}

// ---- Body ------------------------------------------------------------------------------------
function torsoOf(b, { shirt, pants, skin, look, extra = [], accent = 0xe9e2da })
{
	const flat = v3(1, 1, 0.8), m = at(0, 0, 0).scale(flat), cop = look === 'cop'; b.as('velvet'); turned(b, [[0.001, 0.5], [0.12, 0.505], [0.19, 0.56], [0.2, 0.63], [0.19, 0.7]], pants, m);
	turned(b, cop ? [[0.196, 0.66], [0.204, 0.72], [0.2, 0.86], [0.19, 0.98], [0.15, 1.08], [0.08, 1.13], [0.001, 1.14]] : [[0.222, 0.6], [0.224, 0.64], [0.212, 0.76], [0.2, 0.9], [0.184, 1], [0.145, 1.08], [0.08, 1.13], [0.001, 1.14]], shirt, m, 32); b.cyl(0.075, 0.085, 0.1, 0, 1.13, 0, skin, 18);
	if (!cop) { ringOf(b, 0.219, 0.012, 0.61, shirt, m); ringOf(b, 0.2165, 0.004, 0.65, new T.Color(shirt).multiplyScalar(0.72).getHex(), m); ringOf(b, 0.1, 0.012, 1.12, shirt, m); if (look === 'player') cross(b, 0.085, 0.085, 0.93, 0.153, 0x3a3842, -0.12, 0.42); dressed(b, extra, accent, shirt, pants, m); return; }
	const dark = 0x1b1d3e, belt = 0x17171d; b.add(new T.CylinderGeometry(0.004, 0.004, 0.36, 6), dark, at(0, 0.89, 0.163, -0.07)); for (let i = 0; i < 4; ++i) ell(b, 0.014, 0.76 + i * 0.085, 0.167 - i * 0.005, 0.009, 0.009, 0.005, 0x3f4279, 0, 0, 0, 8);
	for (const s of [-1, 1]) { pad(b, 0.085, 0.09, 0.022, s * 0.095, 0.885, 0.143, NAVY, -0.08, s * 0.5); pad(b, 0.092, 0.034, 0.028, s * 0.095, 0.922, 0.143, 0x2c2f5e, -0.08, s * 0.5); ell(b, s * 0.1, 0.915, 0.16, 0.007, 0.007, 0.005, 0x4a4e8a, 0, 0, 0, 8); pad(b, 0.09, 0.05, 0.02, s * 0.052, 1.105, 0.085, 0x2c2f5e, -0.7, s * 0.35, s * -0.45); }
	b.as('enamel'); shield(b, 0.092, 0.095, 0.985, 0.135, -0.22, 0.5); b.as('steel'); pad(b, 0.07, 0.018, 0.01, -0.095, 0.95, 0.14, 0x9aa0a8, -0.1, -0.5); b.as('leather'); turned(b, [[0.208, 0.655], [0.216, 0.665], [0.216, 0.705], [0.208, 0.715]], belt, m, 32); for (const [a, h] of [[0.75, 0.09], [2.2, 0.1], [-2.2, 0.1], [-1.35, 0.1]]) pad(b, 0.06, h, 0.045, 0.222 * Math.sin(a), 0.672, 0.182 * Math.cos(a), belt, 0, a);
	b.as('plastic'); pad(b, 0.055, 0.085, 0.035, -0.135, 1.06, 0.1, belt, -0.3, -0.5); b.rod(v3(-0.15, 1.1, 0.1), v3(-0.16, 1.17, 0.085), 0.006, belt); b.as('steel'); for (const [w, h, d, c] of [[0.075, 0.055, 0.02, 0xd4d8dc], [0.045, 0.028, 0.024, belt]]) pad(b, w, h, d, 0, 0.685, 0.177, c); b.add(new T.TorusGeometry(0.036, 0.009, 8, 22), 0xc4c9ce, at(-0.105, 0.6, 0.168, -0.1, -0.5)).add(new T.TorusGeometry(0.013, 0.004, 6, 14), 0xc4c9ce, at(-0.105, 0.65, 0.17, 0, 0.6)); b.as('velvet');
}
// Clothes over the shirt. The chest is an egg: r(y) wide, 0.8 of that deep.
function dressed(b, extra, accent, shirt, pants, m)
{
	const has = k => extra.includes(k), SHAPE = [[0.5, 0.222], [0.6, 0.223], [0.64, 0.2245], [0.76, 0.2125], [0.9, 0.2005], [1, 0.1855], [1.08, 0.148], [1.13, 0.085]], wide = y => { let i = 1; while (i < SHAPE.length - 1 && SHAPE[i][0] < y) ++i; const [a, r] = SHAPE[i - 1], [c, q] = SHAPE[i]; return r + (q - r) * clamp((y - a) / (c - a), 0, 1) + 0.004; }, on = (a, y, out = 0) => { const r = wide(y) + out; return [r * Math.sin(a), y, 0.8 * r * Math.cos(a)]; }, patch = (a0, a1, y0, y1, color, out = 0.006) => { sheet(b, (a, t) => on(a, y1 + (y0 - y1) * t, out), a0, a1, Math.max(6, Math.round((a1 - a0) * 9)), 8, color); };
	if (has('stripes')) for (const y of [0.7, 0.79, 0.88, 0.97]) { const w = 0.036; patch(-Math.PI, Math.PI, y, y + w, accent, 0.003); }
	if (has('checks')) { for (const y of [0.68, 0.8, 0.92]) patch(-Math.PI, Math.PI, y, y + 0.035, accent, 0.003); for (let i = 0; i < 8; ++i) patch(i * 0.785 - 0.08, i * 0.785 + 0.08, 0.62, 1.04, accent, 0.0035); }
	if (has('flowers')) for (let i = 0; i < 22; ++i) { const a = i * 2.4, y = 0.68 + (i * 7 % 22) / 22 * 0.32; for (let k = 0; k < 5; ++k) { const p = on(a + Math.cos(k * 1.257) * 0.075, y + Math.sin(k * 1.257) * 0.016, 0.003); ell(b, ...p, 0.012, 0.012, 0.005, i % 2 ? accent : 0xffffff, 0, a, 0, 8); } }
	if (has('number')) { const bar = (x, y, w, h) => pad(b, w, h, 0.012, x, y, 0.8 * wide(y) + 0.004, accent, -0.08); bar(0.012, 0.9, 0.028, 0.15); bar(-0.014, 0.955, 0.04, 0.026); bar(0.012, 0.832, 0.08, 0.026); for (const y of [0.62]) patch(-Math.PI, Math.PI, y, y + 0.03, accent, 0.004); }
	if (has('apron')) { patch(-1, 1, 0.52, 0.98, accent, 0.016); for (const s of [-1, 1]) cord(b, t => on(s * (0.7 - t * 0.2), 0.98 + 0.11 * t, 0.014), 0, 1, 6, 0.01, accent); }
	if (has('overall')) { patch(-Math.PI, Math.PI, 0.6, 0.78, accent, 0.01); patch(-0.85, 0.85, 0.76, 0.98, accent, 0.012); for (const s of [-1, 1]) { cord(b, t => { const q = s * (0.62 + t * 1.9), y = 0.97 + Math.sin(t * Math.PI) * 0.09; return on(q, y, 0.014); }, 0, 1, 10, 0.016, accent); ell(b, ...on(s * 0.6, 0.955, 0.02), 0.014, 0.014, 0.008, GOLD); } }
	if (has('vest')) { patch(0.28, 6.0, 0.64, 1.03, accent, 0.013); for (const y of [0.72, 0.86]) patch(0.28, 6.0, y, y + 0.035, 0xdfe4e8, 0.016); }
	if (has('suit')) { b.as('velvet'); patch(-0.3, 0.3, 0.78, 1.08, 0xf4f1e6, 0.004); sheet(b, (a, t) => { const p = on(a * (0.35 + 0.65 * t), 1.06 - 0.3 * t, 0.012); return p; }, -0.12, 0.12, 4, 8, accent); for (const s of [-1, 1]) pad(b, 0.045, 0.24, 0.016, s * 0.062, 0.95, 0.152, shirt, -0.12, s * 0.3, s * 0.22); }
	if (has('coat')) { patch(0.22, 6.06, 0.5, 1.06, accent, 0.014); for (const s of [-1, 1]) pad(b, 0.07, 0.05, 0.012, s * 0.115, 0.68, 0.168, 0xe4e9ee, 0, s * 0.55); cord(b, t => on(-0.75 + t * 1.5, 1.05 - Math.sin(t * Math.PI) * 0.16, 0.022), 0, 1, 12, 0.008, 0x26242c); }
	if (has('buttons')) for (const s of [-1, 1]) for (let i = 0; i < 4; ++i) ell(b, ...on(s * 0.28, 0.74 + i * 0.075, 0.004), 0.013, 0.013, 0.008, accent, 0, 0, 0, 8);
	if (has('skirt')) { turned(b, [[0.2, 0.68], [0.235, 0.6], [0.285, 0.44], [0.31, 0.3], [0.3, 0.295], [0.18, 0.5]], pants === 0xe4ddd2 ? shirt : pants, m, 34); ringOf(b, 0.306, 0.014, 0.305, accent, m); }
	if (has('beads')) for (let i = 0; i < 14; ++i) { const a = i / 14 * 6.283, q = on(a, 1.055 - 0.05 * Math.max(0, Math.cos(a)), 0.012); ell(b, ...q, 0.016, 0.016, 0.016, i % 2 ? GOLD : 0xd13b3b, 0, 0, 0, 8); }
	if (has('camera')) { cord(b, t => on(-0.9 + t * 1.8, 1.07 - Math.sin(t * Math.PI) * 0.17, 0.015), 0, 1, 12, 0.008, 0x26242c); b.as('plastic'); pad(b, 0.1, 0.065, 0.045, 0, 0.87, 0.2, 0x26242c); b.add(new T.CylinderGeometry(0.024, 0.026, 0.04, 14), 0x3c3f46, at(0, 0.868, 0.235, Math.PI / 2)); b.as('velvet'); }
	if (has('pack')) { ell(b, 0, 0.86, -0.22, 0.15, 0.19, 0.095, accent); ell(b, 0, 0.79, -0.3, 0.1, 0.09, 0.04, new T.Color(accent).multiplyScalar(0.7).getHex()); for (const s of [-1, 1]) cord(b, t => on(s * (0.45 + t * 0.35), 1.06 - 0.3 * t, 0.014), 0, 1, 8, 0.02, accent); }
}
function armOf({ shirt, skin, look, extra = [], accent = 0 }, s)
{
	const a = new Builder().as('velvet'), c = new Builder().as('velvet'), cop = look === 'cop', L = BODY.upper, dark = cop ? 0x1b1b22 : INK, worn = cop || look === 'player';
	ell(a, 0, -0.005, 0, 0.082, 0.08, 0.082, shirt); turned(a, [[0.085, -0.15], [0.092, -0.12], [0.086, -0.06], [0.078, 0]], shirt); ringOf(a, 0.084, 0.013, -0.145, cop ? 0x2c2f5e : shirt); if (extra.some(k => k === 'suit' || k === 'coat' || k === 'checks' || k === 'buttons')) { const c1 = extra.includes('coat') ? accent : shirt; turned(a, [[0.074, -L - 0.03], [0.082, -0.1]], c1); turned(c, [[0.076, -0.17], [0.08, -0.1], [0.074, 0]], c1); ringOf(c, 0.076, 0.012, -0.165, c1); } turned(a, [[0.066, -L - 0.03], [0.066, -0.1]], skin); ell(a, 0, -L, 0, 0.066, 0.06, 0.066, skin); if (cop) { a.as('enamel'); for (const y of [-0.07, -0.1]) a.add(new T.TorusGeometry(0.0895, 0.0065, 6, 12, 1.1), GOLD, at(0, y, 0, Math.PI / 2, 0, s > 0 ? -0.55 : Math.PI - 0.55)); a.as('velvet'); }
	turned(c, [[0.066, -0.185], [0.07, -0.16], [0.07, -0.08], [0.066, 0]], skin); if (worn) turned(c, [[0.07, -0.128], [0.084, -0.124], [0.086, -0.07], [0.072, -0.064]], dark); const hand = cop ? dark : skin; const f = new Builder().as('velvet'); ell(f, 0, -0.005, 0.005, 0.083, 0.098, 0.088, hand); ell(f, s * -0.045, 0.005, 0.066, 0.032, 0.045, 0.034, hand, -0.35); return [a, c, f];
}
function legOf({ pants, skin, look, shoes = 0x3a3842, toe: accent = 0xe9e2da }, s)
{
	const a = new Builder().as('velvet'), c = new Builder().as('velvet'), f = new Builder().as('velvet'), cop = look === 'cop', long = cop || look === 'long', sole = cop ? 0x202027 : 0xe9e2da;
	turned(a, [[0.001, -0.29], [0.1, -0.286], [0.126, -0.265], [0.126, -0.2], [0.115, -0.08], [0.108, 0], [0.06, 0.07], [0.001, 0.08]], pants); if (!long) ringOf(a, 0.121, 0.01, -0.268, pants); if (look === 'player' || cop) { pad(a, 0.03, 0.105, 0.105, s * 0.122, -0.15, 0, pants); pad(a, 0.036, 0.036, 0.112, s * 0.124, -0.112, 0, new T.Color(pants).multiplyScalar(1.35).getHex()); }
	turned(c, [[0.072, -0.2], [0.07, -0.1], [0.075, 0]], long ? pants : skin); if (long) turned(c, [[0.1, -0.16], [0.116, -0.13], [0.115, -0.06], [0.09, 0]], pants);
	const y = -ANKLE, shoe = cop ? 0x23232b : shoes; turned(f, [[0.088, y + 0.03], [0.09, y + 0.1], [0.085, y + 0.155], [0.07, y + 0.158]], shoe); ringOf(f, 0.08, 0.014, y + 0.15, cop ? 0x2c2c35 : accent); ell(f, 0, y + 0.062, 0.065, 0.1, 0.07, 0.125, cop ? shoe : accent); ell(f, 0, y + 0.066, -0.01, 0.099, 0.066, 0.1, shoe); if (!cop) { ell(f, 0, y + 0.066, 0.022, 0.106, 0.077, 0.036, look === 'player' ? ORANGE : shoe, 0.35); for (const k of [0, 1]) ell(f, 0, y + 0.128 + k * 0.022, 0.078 - k * 0.028, 0.045, 0.014, 0.02, accent, -0.5, 0, 0, 10); } else for (const k of [0, 1, 2]) ell(f, 0, y + 0.108 + k * 0.024, 0.098 - k * 0.022, 0.05, 0.012, 0.018, 0x34343e, -0.5, 0, 0, 10);
	const flat = at(0, y, 0.035).scale(v3(1, 1, 1.42)); turned(f, [[0.001, 0], [0.1, 0], [0.107, 0.008], [0.107, 0.036], [0.1, 0.043], [0.001, 0.044]], sole, flat); return [a, c, f];
}

export function makePerson(o = {})
{
	const look = { skin: CREAM, shirt: SHIRT, pants: INK, look: 'town', ...o }, g = new T.Group(), body = new T.Group(), torso = new Builder(), h = new T.Group(); fine = look.look === 'player' ? 0.85 : look.look === 'cop' ? 0.6 : 0.45; torsoOf(torso, look); const trunk = mesh(torso.build()); h.position.y = BODY.head; h.add(mesh(headOf(new Builder(), look).build()));
	const widen = q => { for (let i = 0; i < q.p.length; i += 3) { q.p[i] *= 1.17; q.p[i + 2] *= 1.17; } return mesh(q.build()); };
	const limb = ([a, c, f], l, at = SHIN) => { const top = new T.Group(), low = new T.Group(); low.position.y = -l; low.add(widen(c)); top.add(widen(a), low); top.low = low; if (f) { const foot = new T.Group(); foot.position.y = -at; foot.add(widen(f)); low.add(foot); top.foot = foot; } return top; }, legs = [-1, 1].map(s => limb(legOf(look, s), THIGH)), arms = [-1, 1].map(s => limb(armOf(look, s), BODY.upper, BODY.lower));
	const root = new T.Group(); body.add(trunk, h, ...arms); root.add(body, ...legs); g.add(root); g.rig = { ...BODY, body, torso: trunk, head: h, arms, legs };
	const own = Math.random() * 60, m = { at: performance.now(), sp: 0, air: 0, land: 0, yaw: 0, lean: 0, push: 0 };
	// phase: radians, one turn for two steps. The feet stay where they touch the ground and the rest of the body follows from that.
	g.pose = (phase, speed, air, swim) =>
	{
		const now = performance.now(), dt = g.still ? 1 : Math.min(0.1, (now - m.at) / 1000), k = r => 1 - Math.exp(-dt * r), was = m.sp; m.at = now; m.sp += (speed - m.sp) * k(10); if (!air && m.air > 0.6) m.land = 1; m.air += ((air ? 1 : 0) - m.air) * k(air ? 12 : 16); m.land *= Math.exp(-dt * 7);
		const spin = Math.atan2(Math.sin(g.rotation.y - m.yaw), Math.cos(g.rotation.y - m.yaw)); m.yaw = g.rotation.y; m.lean += (clamp(-spin / Math.max(dt, 0.004) * m.sp * 0.012, -0.22, 0.22) * (g.still ? 0 : 1) - m.lean) * k(7); m.push += (clamp((m.sp - was) / Math.max(dt, 0.004) * 0.012, -0.12, 0.14) * (g.still ? 0 : 1) - m.push) * k(8);
		const s = m.sp, go = Math.min(1, s / 0.9), run = smooth((s - 2.4) / 3.2), t = now / 1000 + own, idle = 1 - go, duty = 0.62 - 0.25 * run, half = Math.min(0.24 + 0.1 * run, s * duty / cadence(s) / 2), p = phase / 6.28319, wave = Math.cos(phase), mid = Math.cos(2 * (phase - Math.PI * duty)), ground = 1 - m.air;
		const hip = 0.553 - (0.032 + 0.03 * run) * go - m.land * 0.1 + ((1 - run) * 0.014 - run * 0.034) * mid * go * ground + 0.03 * run, twist = wave * (0.16 + 0.12 * run) * go * ground, side = -Math.sin(phase - Math.PI * duty + 1.57) * 0.02 * go * (1 - run * 0.5) + Math.sin(t * 0.7) * 0.012 * idle;
		legs.forEach((l, i) =>
		{
			let q = p + i * 0.5; q -= Math.floor(q); let z, y, tip; const off = 0.65 + 0.35 * run;		// How far the heel comes up before the foot leaves
			if (q < duty) { const u = q / duty, e = smooth((u - 0.6) / 0.4) * off * go, f = (1 - smooth(u / 0.22)) * (0.3 - 0.2 * run) * go; z = half * (1 - 2 * u); tip = e - f; y = ANKLE + Math.sin(e) * 0.11 + f * 0.04; z += (1 - Math.cos(e)) * 0.06; }
			else { const w = (q - duty) / (1 - duty), u = smooth(w); z = -half + 2 * half * u + Math.sin(w * Math.PI) * 0.03 * go; y = ANKLE + (Math.sin(off * go) * 0.11 * (1 - w) + (0.3 - 0.2 * run) * go * 0.04 * w) + Math.sin(Math.PI * w ** 0.75) * (0.055 + 0.15 * run) * go; tip = go * (off * (1 - w) ** 1.4 * (1 + run * 0.8 * Math.sin(w * Math.PI)) - (0.3 - 0.2 * run) * smooth((w - 0.45) / 0.55)); }
			z += (i ? 0.03 : -0.03) * idle; const sx = i ? 1 : -1; if (m.air > 0.01) { z += ((i ? -0.13 : 0.15) - z) * m.air; y += ((i ? 0.2 : 0.3) - y) * m.air; tip += (0.55 - tip) * m.air; }
			const x = sx * 0.122, hz = -x * Math.sin(twist); l.position.set(x * Math.cos(twist) + side, hip, hz); const dz = z - hz, dy = hip - y, d = clamp(Math.hypot(dz, dy), 0.14, THIGH + SHIN - 0.003), knee = Math.acos(clamp((THIGH * THIGH + SHIN * SHIN - d * d) / (2 * THIGH * SHIN), -1, 1)), rise = Math.acos(clamp((THIGH * THIGH + d * d - SHIN * SHIN) / (2 * THIGH * d), -1, 1));
			const up = -(Math.atan2(dz, dy) + rise); l.rotation.set(up, sx * 0.09 * idle, sx * 0.045 - side * 0.8); l.low.rotation.x = Math.PI - knee; l.foot.rotation.x = tip - up - (Math.PI - knee);
		});
		// Shoulders turn against the hips, and the arms swing with them
		const breath = Math.sin(t * 1.9) * 0.006 * (1 - run * 0.4), turn = -twist * 0.85 + Math.sin(t * 0.45) * 0.04 * idle, lean = (0.03 * go + 0.17 * run + m.push) * ground + m.land * 0.22; body.rotation.set(lean, 0, 0); body.position.set(side * 0.7, hip - 0.553 + breath * 0.3, -0.553 * Math.sin(lean)); trunk.rotation.set(0, turn, -side * 1.4); trunk.scale.set(1 + breath * 0.8, 1, 1 + breath * 2.4);
		arms.forEach((l, i) => { const sx = i ? 1 : -1, swing = -sx * Math.cos(phase - 0.25) * (0.42 + 0.38 * run) * go; l.position.set(sx * BODY.x * Math.cos(turn), BODY.y + breath, -sx * BODY.x * Math.sin(turn)); l.rotation.set(swing + 0.05 * idle + 0.12 * run - m.air * (0.5 + 0.4 * i), sx * -0.1 * run, sx * (0.3 - 0.1 * run + Math.sin(t * 1.9) * 0.012 + m.air * 0.55)); l.low.rotation.set(-(0.22 + 1.12 * run + 0.25 * go * (1 - run) * Math.max(0, -swing * 2) + m.air * 0.4 + 0.16 * run * -swing), 0, 0); });
		h.position.set(0, BODY.head + breath, lean * 0.03); h.rotation.set(-lean * 0.75, -turn * 0.6 + Math.sin(t * 0.37) * Math.sin(t * 0.91) * 0.35 * idle, side * 0.8);
		root.rotation.set(0, 0, m.lean); root.position.y = 0;
		if (swim) { const c = Math.sin(phase); root.rotation.set(1.2, 0, c * 0.12); root.position.y = 0.75; body.rotation.set(0, 0, 0); body.position.set(0, 0, 0); arms.forEach((a, i) => { a.rotation.set(-phase * 0.6 + i * Math.PI, 0, (i ? 1 : -1) * 0.25); a.low.rotation.x = -0.25; }); legs.forEach((l, i) => { const f = Math.sin(phase * 2.4 + i * Math.PI); l.rotation.set(f * 0.3, 0, 0); l.low.rotation.x = 0.25 - f * 0.2; l.foot.rotation.x = 0.8; }); h.rotation.set(-0.8, 0, 0); }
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
const DARK = 0x6a4430, BROWN = 0x8a5a3c, TAN = 0xb8825a, FAIR = 0xd9b08a;
// The people of Porto Sol. size: [width, height]. extra: what they wear on top.
const FOLK = [
	{ skin: TAN, shirt: 0xf2b233, pants: 0x3f5470, hat: 0xe3c27a, style: 2, size: [1.06, 0.98], shoes: 0x7a5a3a, extra: ['straw', 'beard', 'apron'], accent: 0x4a68a8 },		// Fishmonger
	{ skin: FAIR, shirt: 0x31b0c4, pants: 0xe4574a, hair: 0xe0b65a, style: 0, size: [0.95, 1.05], shoes: 0xf4f1e6, extra: ['long', 'shades', 'stripes'], accent: 0xfdf4d8 },		// Surfer
	{ skin: BROWN, shirt: 0x2c3446, pants: 0x2c3446, hair: 0x17110e, style: 0, size: [0.98, 1.06], look: 'long', shoes: 0x17171c, extra: ['suit', 'glasses'], accent: 0xc23b3b },		// Office worker
	{ skin: DARK, shirt: 0xf4f1e6, pants: 0xe4ddd2, hair: 0x15100d, style: 1, size: [1.12, 0.95], shoes: 0xc9739a, extra: ['skirt', 'scarf', 'beads'], accent: 0xf4f1e6 },		// Baiana
	{ skin: CREAM, shirt: 0xe0503f, pants: 0xc9b48a, hair: 0x9a9a98, style: 0, size: [1.1, 0.97], shoes: 0xe9e2da, hat: 0xf2ead2, extra: ['bucket', 'flowers', 'camera'], accent: 0xffd23f },		// Tourist
	{ skin: DARK, shirt: 0xf5d327, pants: 0x2456a8, hair: 0x15100d, style: 0, size: [0.96, 1.04], shoes: 0x2f9a58, extra: ['number', 'mohawk'], accent: 0x1f8a4b },		// Football player
	{ skin: FAIR, shirt: 0xf28b2c, pants: 0x34404f, hat: 0xf5d327, style: 2, size: [1.06, 1.02], look: 'long', shoes: 0x5a4028, extra: ['helmet', 'vest', 'beard'], accent: 0xe8f06a },		// Builder
	{ skin: CREAM, shirt: 0xb48ad0, pants: 0x6a4f80, hair: 0xdadada, style: 1, size: [1.02, 0.9], shoes: 0x7a4a6a, extra: ['skirt', 'glasses', 'beads'], accent: 0xf0e3f7 },		// Grandmother
	{ skin: TAN, shirt: 0x54606e, pants: 0x26242c, hair: 0x201612, style: 2, size: [0.9, 0.93], shoes: 0xe04848, extra: ['pack', 'phones'], accent: 0xe04848 },		// Student
	{ skin: BROWN, shirt: 0xffffff, pants: 0x3a3f48, hat: 0xffffff, style: 2, size: [1.14, 1], look: 'long', shoes: 0x202027, extra: ['chef', 'buttons', 'beard'], accent: 0xc23b3b },		// Cook
	{ skin: DARK, shirt: 0xe0478a, pants: 0x202027, hair: 0x1a1210, style: 0, size: [0.93, 1.03], look: 'long', shoes: 0xffffff, extra: ['afro', 'stripes'], accent: 0x202027 },		// Dancer
	{ skin: FAIR, shirt: 0x3f7d4a, pants: 0x7a6a52, hat: 0x3f7d4a, style: 1, size: [1, 0.99], look: 'long', shoes: 0x4a3524, extra: ['overall', 'beard'], accent: 0x55759a },		// Gardener
	{ skin: CREAM, shirt: 0x202027, pants: 0x2b2b33, hair: 0xb03030, style: 0, size: [0.92, 1.04], look: 'long', shoes: 0x202027, extra: ['long', 'mohawk', 'number'], accent: 0xe9e2da },		// Rocker
	{ skin: TAN, shirt: 0x7fc4e8, pants: 0xf4f1e6, hair: 0x3a2416, style: 1, size: [0.95, 0.96], look: 'long', shoes: 0xf4f1e6, extra: ['coat', 'glasses'], accent: 0xf6f8fa },		// Doctor
	{ skin: BROWN, shirt: 0xd9d5d1, pants: 0x5b8a3c, hat: 0xd13b3b, style: 1, size: [0.88, 0.9], shoes: 0x2b59c3, extra: ['stripes', 'pack'], accent: 0xd13b3b },		// Kid
	{ skin: FAIR, shirt: 0x8a2f2f, pants: 0x3f5470, hair: 0x5a3a20, style: 0, size: [1.08, 1.05], look: 'long', shoes: 0x4a3524, extra: ['checks', 'beard', 'long'], accent: 0x221416 },		// Woodcutter
];
// Someone of the town: by number, all of them different, or by chance
export const townLook = r => ({ look: 'town', ...FOLK[typeof r === 'number' ? r % FOLK.length : Math.floor(r() * FOLK.length)] });
