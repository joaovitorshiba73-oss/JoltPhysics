// Buildings with relief: facades, cornices, balconies, awnings, roofs, pavements and street furniture.
import * as T from 'three';
import * as W from './world.js';
import * as M from './models.js';
import * as X from './textures.js';
import { pbr } from './materials.js';

export const facadeMats = [], signMats = [], bulbs = [];
const v = (x, y, z) => new T.Vector3(x, y, z);

function facadeMaterial(set, kind)
{
	const shop = kind === 3;
	const m = new T.MeshStandardMaterial({ ...set, vertexColors: true, emissive: 0xffffff, emissiveIntensity: 0, roughness: 1, metalness: 0, envMapIntensity: 1.6 });
	m.onBeforeCompile = s =>
	{
		s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nattribute vec3 aoH; varying vec3 vH;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvH = aoH;');
		s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nvarying vec3 vH;')
			.replace('#include <map_fragment>', 'vec4 tx = texture2D(map, vMapUv); diffuseColor.rgb *= tx.rgb;')
			.replace('#include <color_fragment>', 'float occ = mix(0.42, 1.0, smoothstep(-0.2, 2.4, vH.x)) * mix(0.55, 1.0, smoothstep(0.0, 1.3, vH.y)); diffuseColor.rgb *= mix(vec3(1.0), vColor.rgb, tx.a) * mix(vec3(0.62, 0.55, 0.46), vec3(1.0), smoothstep(-0.1, 0.9, vH.x + tx.g * 0.4));')
			// Every window draws its own lot from the seed of its wall, so the same ones light up each time
			.replace('#include <emissivemap_fragment>', `vec2 room = floor(vMapUv * ${shop ? 'vec2(4.0, 1.0)' : '4.0'} + 1e-3); uvec3 z = uvec3(ivec3(int(room.x), int(room.y), int(vH.z + 0.5))) * uvec3(1597334677u, 3812015801u, 2798796415u); uint k = z.x ^ z.y ^ z.z; k = (k ^ (k >> 15)) * 2246822519u; k ^= k >> 13;
				float lot = float(k & 1023u) / 1023.0, mood = float((k >> 10) & 1023u) / 1023.0; vec4 em = texture2D(emissiveMap, vEmissiveMapUv); float band = step(0.76, fract(vMapUv.y));
				totalEmissiveRadiance *= em.rgb * ${shop ? 'mix(step(lot, 0.8), 1.0, band)' : 'step(lot, 0.36)'} * mix(vec3(0.55, 0.42, 0.3), vec3(1.15, 1.1, 1.0), mood);`)
			.replace('#include <aomap_fragment>', 'reflectedLight.indirectDiffuse *= occ; reflectedLight.directDiffuse *= mix(1.0, occ, 0.4); reflectedLight.indirectSpecular *= occ;');
	};
	facadeMats.push(m); return pbr(m, shop ? 'shop' : 'facade', { strength: 0.8 });
}

export function build(scene, landmarks, terrainMat)
{
	let walls = 0;
	const R = W.rng(31), sets = X.facades().map((s, i) => facadeMaterial(s, i)), tiles = X.roofTiles(), roofMat = pbr(new T.MeshStandardMaterial({ ...tiles, vertexColors: true, roughness: 0.82 }), 'roof', { strength: 0.5 }), cells = new Map();
	const cell = b => { const k = Math.abs(b.x - W.TOWN.x) < 160 && Math.abs(b.z - W.TOWN.z) < 150 ? `${b.x < W.TOWN.x},${b.z < W.TOWN.z}` : `${Math.round(b.x / 200)};${Math.round(b.z / 200)}`; if (!cells.has(k)) cells.set(k, { walls: sets.map(() => new M.Builder()), roof: new M.Builder(), props: new M.Builder() }); return cells.get(k); };
	for (const b of W.buildings)
	{
		if (b.bank) continue; const g = cell(b), { props } = g, c = Math.cos(b.r), s = Math.sin(b.r), P = (x, y, z) => v(b.x + x * c + z * s, b.y + y, b.z - x * s + z * c), hw = b.w / 2, hd = b.d / 2;
		const box = (w, h, d, x, y, z, col, rx = 0) => { const p = P(x, y, z); props.box(w, h, d, p.x, p.y, p.z, col, b.r, rx); };
		const style = b.church || b.roof === 'hip' ? 0 : b.h > 13 ? (R() < 0.55 ? 1 : 2) : b.h > 9 ? (R() < 0.5 ? 2 : 0) : R() < 0.5 ? 0 : 2, base = b.base ?? 0, split = b.shop ? 3.2 : base, off = Math.floor(R() * 4) / 4, TRIM = 0xefe8da;
		[[-hw, hd, hw, hd, b.w, 0], [hw, hd, hw, -hd, b.d, 1], [hw, -hd, -hw, -hd, b.w, 2], [-hw, -hd, -hw, hd, b.d, 3]].forEach(([x0, z0, x1, z1, len, side]) =>
		{
			const n = Math.max(1, Math.round(len / 3.4)), u = n / 4, floors = Math.max(1, Math.round((b.h - split) / 3.2)), wall = (B, y0, y1, v1) => { B.base = [b.y + base, b.y + b.h]; B.seed = ++walls; B.quad(P(x0, y0, z0), P(x1, y0, z1), P(x1, y1, z1), P(x0, y1, z0), b.color, [off, 0, off + u, v1]); B.base = null; };
			if (b.shop) wall(g.walls[3], 0, Math.min(3.2, b.h), 1);
			if (b.h > split + 0.1) wall(g.walls[style], split, b.h, floors / 4);
			// Relief along this side. (ox, oz) points out of the wall.
			const ox = Math.sign(side === 1 ? 1 : side === 3 ? -1 : 0), oz = side === 0 ? 1 : side === 2 ? -1 : 0, along = (t, out) => [x0 + (x1 - x0) * t + ox * out, z0 + (z1 - z0) * t + oz * out], piece = (w, h, d, t, y, out, col, rx = 0) => { const [x, z] = along(t, out); ox ? box(d, h, w, x, y, z, col) : box(w, h, d, x, y, z, col, rx * oz); };
			if (b.h > split + 0.1) for (let f = 0; f < floors; ++f) for (let i = 0; i < n; ++i)
			{
				const t = (i + 0.5) / n, y = split + f * (b.h - split) / floors, front = b.face && oz === b.face, w = len / n;
				if (style === 0) piece(w * 0.66, 0.1, 0.24, t, y + 0.52, 0.1, TRIM);
				else if (style === 2) { piece(w * 0.72, 0.08, 0.2, t, y + 0.68, 0.08, 0xd9d4c8); if (!front && (i * 7 + f * 3 + n) % 5 === 0) piece(0.85, 0.55, 0.36, t, y + 0.3, 0.2, 0xe6e8e6); }
				if (front && style && (i % 2 === 0 || style === 1)) { piece(w * 0.92, 0.14, 1.3, t, y + 0.04, 0.62, 0xe9e4d8); piece(w * 0.92, 0.06, 0.06, t, y + 1.08, 1.22, 0x3c464b); if (style === 1) piece(w * 0.88, 0.8, 0.04, t, y + 0.6, 1.22, 0x9fc3c9); else for (let k = -4; k <= 4; ++k) piece(0.035, 0.95, 0.035, t + k * 0.11 / n, y + 0.6, 1.22, 0x3c464b); if ((i + f) % 4 === 1) { const [px, pz] = along(t + 0.3 / n, 0.95); const p = P(px, y + 0.4, pz); props.ball(0.24, p.x, p.y + 0.15, p.z, 0x4f9440).cyl(0.17, 0.13, 0.3, p.x, p.y - 0.12, p.z, 0xb5653f, 8); } }
			}
			if (b.shop)
			{
				piece(len + 0.2, 0.2, 0.3, 0.5, 3.2, 0.08, TRIM); piece(len + 0.05, 0.38, 0.1, 0.5, 0.2, 0.03, 0x8f8576);
				if (b.face && oz === b.face) for (let i = 0; i < n; ++i) { const K = [[0xc93d2a, 0xf7f1e4], [0x1f7f7a, 0xf7f1e4], [0xd99a1c, 0xf7f1e4], [0x2b56b0, 0xf7f1e4]][(i + off * 4) % 4]; for (let k = 0; k < 7; ++k) piece(len / n * 0.115, 0.05, 1.25, (i + 0.13 + k * 0.123) / n, 2.2, 0.6, K[k % 2], 0.38); }
			}
		});
		if (base) box(b.w + 0.25, base + 0.3, b.d + 0.25, 0, (base + 0.3) / 2, 0, 0x8f8576);
		if (!b.church) for (const [x, z] of [[-hw, -hd], [hw, -hd], [hw, hd], [-hw, hd]]) box(0.34, b.h - base, 0.34, x, (b.h + base) / 2, z, style === 1 ? 0xd6d1c5 : TRIM);
		if (b.roof === 'hip')
		{
			const o = 0.75, rh = Math.min(b.w, b.d) * 0.3, deep = b.d > b.w, A = [P(-hw - o, b.h, hd + o), P(hw + o, b.h, hd + o), P(hw + o, b.h, -hd - o), P(-hw - o, b.h, -hd - o)], k = deep ? [P(0, b.h + rh, hd - hw), P(0, b.h + rh, hw - hd)] : [P(hd - hw, b.h + rh, 0), P(hw - hd, b.h + rh, 0)];
			const slope = (e0, e1, t1, t0) => { const e = v(0, 0, 0).subVectors(e1, e0), l = e.length(), run = Math.hypot(Math.min(hw, hd) + o, rh); e.divideScalar(l); const U = p => v(0, 0, 0).subVectors(p, e0).dot(e) / 2.6; g.roof.poly([e0, e1, t1, t0], [[0, 0], [l / 2.6, 0], [U(t1), run / 2.6], [U(t0), run / 2.6]], 0xffffff); };
			if (deep) { slope(A[0], A[1], k[0], k[0]); slope(A[1], A[2], k[1], k[0]); slope(A[2], A[3], k[1], k[1]); slope(A[3], A[0], k[0], k[1]); } else { slope(A[0], A[1], k[1], k[0]); slope(A[1], A[2], k[1], k[1]); slope(A[2], A[3], k[0], k[1]); slope(A[3], A[0], k[0], k[0]); }
			props.quad(A[3], A[2], A[1], A[0], 0xb9ab95); box(b.w + 1.5, 0.16, 0.1, 0, b.h, hd + o, 0xe8dfcf); box(b.w + 1.5, 0.16, 0.1, 0, b.h, -hd - o, 0xe8dfcf); box(0.1, 0.16, b.d + 1.5, hw + o, b.h, 0, 0xe8dfcf); box(0.1, 0.16, b.d + 1.5, -hw - o, b.h, 0, 0xe8dfcf);
			const len = k[0].distanceTo(k[1]); if (len > 0.5) box(deep ? 0.3 : len, 0.2, deep ? len : 0.3, 0, b.h + rh + 0.02, 0, 0xa9533a); if (!b.church && b.w > 7) box(0.8, 1.5, 0.8, hw * 0.45, b.h + rh * 0.75, -hd * 0.3, 0xc9b79f);
		}
		else
		{
			box(b.w, 0.12, b.d, 0, b.h + 0.02, 0, 0x9d968a); for (const k of [-1, 1]) { box(b.w + 0.36, 0.95, 0.24, 0, b.h + 0.32, k * hd, TRIM); box(0.24, 0.95, b.d + 0.36, k * hw, b.h + 0.32, 0, TRIM); box(b.w + 0.7, 0.16, 0.5, 0, b.h + 0.84, k * hd, 0xfaf6ec); box(0.5, 0.16, b.d + 0.7, k * hw, b.h + 0.84, 0, 0xfaf6ec); box(b.w + 0.5, 0.14, 0.42, 0, b.h - 0.12, k * hd, 0xe0d8c8); }
			if (b.h > 9) { box(3, 2.6, 3.2, hw * 0.35, b.h + 1.3, 0, 0xd8d0c0); box(3.3, 0.18, 3.5, hw * 0.35, b.h + 2.65, 0, 0xb9b1a2); box(0.9, 1.9, 0.08, hw * 0.35, b.h + 1, 1.62, 0x5b6d74); }
			for (let i = 0; i < 3; ++i) { const p = P((R() - 0.5) * b.w * 0.65, b.h, (R() - 0.5) * b.d * 0.65); if (i === 0) props.cyl(0.95, 0.85, 1.3, p.x, p.y + 0.95, p.z, 0x3a76b0, 14).cyl(1, 1, 0.12, p.x, p.y + 1.62, p.z, 0x2f659a, 14); else { props.box(1.1, 0.75, 0.8, p.x, p.y + 0.42, p.z, 0xdfe2e0, b.r).cyl(0.28, 0.28, 0.05, p.x, p.y + 0.82, p.z, 0x4a5257, 10); } }
			if (R() < 0.6) { const p = P(-hw * 0.6, b.h, hd * 0.4); props.cyl(0.03, 0.03, 3, p.x, p.y + 1.5, p.z, 0x4a5257, 5); for (let i = 0; i < 4; ++i) props.box(1.1 - i * 0.2, 0.03, 0.03, p.x, p.y + 2 + i * 0.28, p.z, 0x4a5257, 0.6); }
		}
		if (b.sign)
		{
			const board = (back, ink) => { const c = new T.CanvasTexture(X.canvas(1024, 192, (g2, w, h) => { g2.scale(2, 2); w /= 2; h /= 2; g2.fillStyle = back; g2.fillRect(0, 0, w, h); g2.strokeStyle = g2.fillStyle = ink; g2.lineWidth = 5; g2.strokeRect(7, 7, w - 14, h - 14); g2.font = '800 70px "Barlow Condensed", sans-serif-condensed, sans-serif'; g2.textAlign = 'center'; g2.textBaseline = 'middle'; g2.fillText(b.sign, w / 2, h / 2 + 4); })); c.colorSpace = T.SRGBColorSpace; c.anisotropy = 8; return c; }, red = b.sign === 'OFICINA';
			const mat = new T.MeshStandardMaterial({ map: board(red ? '#c8371e' : '#14506b', '#fff'), roughness: 0.32, emissive: 0xffffff, emissiveMap: board(red ? '#5a1408' : '#06283a', '#fff0d8'), emissiveIntensity: 0.25 }); signMats.push(mat);		// Dark board, bright letters: readable at any hour
			const m = new T.Mesh(new T.PlaneGeometry(9, 1.7), mat); m.position.set(b.x, b.y + b.h + 1.7, b.z + b.face * (hd + 0.42)); if (b.face < 0) m.rotation.y = Math.PI; scene.add(m); box(9.3, 2, 0.25, 0, b.h + 1.7, b.face * (hd + 0.27), 0x2c2f31);
		}
		if (b.church)
		{
			const W0 = 0xfffaf0, G = 0xd9a441; for (const k of [-1, 1]) { const x = b.x + k * 5.6, z = b.z + hd - 0.6; props.box(3.2, 14, 3.2, x, b.y + 7, z, W0); for (const y of [3.4, 9.4, 14]) props.box(3.6, 0.32, 3.6, x, b.y + y, z, G); for (const [a, d] of [[-1.5, -1.5], [1.5, -1.5], [1.5, 1.5], [-1.5, 1.5]]) props.box(0.34, 14, 0.34, x + a, b.y + 7, z + d, 0xf1e6cf); props.add(new T.SphereGeometry(1.65, 16, 10, 0, 6.3, 0, 1.6), 0x2f7f86, M.at(x, b.y + 14.1, z)).cyl(0.06, 0.06, 1.8, x, b.y + 16.4, z, G, 6).box(0.8, 0.09, 0.09, x, b.y + 16.8, z, G); for (const [a, d, w, l] of [[0, 1.62, 1.2, 0.1], [k * 1.62, 0, 0.1, 1.2]]) props.box(w, 2, l, x + a, b.y + 11.6, z + d, 0x2b3a42).box(w + (w > 1 ? 0.4 : 0.05), 0.2, l + (l > 1 ? 0.4 : 0.05), x + a, b.y + 10.5, z + d, G); }
			const z = b.z + hd; props.box(8.2, 0.4, 0.5, b.x, b.y + 5, z + 0.15, G).box(2.6, 3.9, 0.3, b.x, b.y + 2, z + 0.1, 0x6b3f25).box(3.4, 0.35, 0.6, b.x, b.y + 4.1, z + 0.2, G).cyl(1.15, 1.15, 0.3, b.x, b.y + 6.8, z + 0.12, G, 20, Math.PI / 2).cyl(0.9, 0.9, 0.4, b.x, b.y + 6.8, z + 0.12, 0x3a7ca5, 20, Math.PI / 2).add(new T.CylinderGeometry(3.9, 3.9, 0.5, 3), W0, M.at(b.x, b.y + 9.4, z - 0.1, -Math.PI / 2, 0, 0)).box(0.22, 2, 0.22, b.x, b.y + 13.6, z, G).box(1.1, 0.22, 0.22, b.x, b.y + 13.9, z, G); for (let i = 0; i < 3; ++i) props.box(5.4 - i * 0.7, 0.16, 0.5, b.x, b.y + 0.2 + i * 0.12, z + 1.4 - i * 0.45, 0xd8cfbf);
		}
	}

	const { props } = cell({ x: W.TOWN.x - 1, z: W.TOWN.z + 60 }), y = W.PAVE_Y, sq = { x: W.TOWN.x - 35, z: W.TOWN.z - 17.5 };
	props.cyl(3, 3.2, 0.7, sq.x, y + 0.35, sq.z, 0xd8cfbf, 24).cyl(3.15, 3.15, 0.12, sq.x, y + 0.72, sq.z, 0xe9e1d2, 24).cyl(2.6, 2.6, 0.1, sq.x, y + 0.75, sq.z, 0x46b5c4, 24).cyl(0.3, 0.5, 2, sq.x, y + 1.2, sq.z, 0xd8cfbf, 12).cyl(1.1, 0.4, 0.4, sq.x, y + 2.2, sq.z, 0xe9e1d2, 18);
	const bench = (x, z, r) => { for (let i = 0; i < 4; ++i) { const d = -0.2 + i * 0.13; props.box(1.9, 0.05, 0.1, x + Math.sin(r) * d, y + 0.48, z + Math.cos(r) * d, 0x9a6a42, r); } for (let i = 0; i < 2; ++i) props.box(1.9, 0.11, 0.04, x - Math.sin(r) * 0.27, y + 0.68 + i * 0.17, z - Math.cos(r) * 0.27, 0x9a6a42, r); for (const k of [-0.75, 0.75]) props.box(0.07, 0.46, 0.45, x + Math.cos(r) * k, y + 0.23, z - Math.sin(r) * k, 0x2f383d, r); };
	bench(sq.x - 7, sq.z, Math.PI / 2); bench(sq.x + 7, sq.z, -Math.PI / 2); bench(sq.x - 4, sq.z + 7, Math.PI); bench(sq.x + 4, sq.z + 7, Math.PI); for (let i = 0; i < 11; ++i) bench(-68 + i * 25.6, 641.5, 0);
	const pot = (x, z) => { props.box(1.2, 0.55, 1.2, x, y + 0.27, z, 0xcfc6b6).box(1.05, 0.05, 1.05, x, y + 0.56, z, 0x4b3a2c); for (let i = 0; i < 5; ++i) props.ball(0.3, x + Math.cos(i * 1.3) * 0.3, y + 0.78, z + Math.sin(i * 1.3) * 0.3, i % 2 ? 0x4f9440 : 0x67ab4b, 1, 0.85); for (let i = 0; i < 6; ++i) props.ball(0.07, x + Math.cos(i) * 0.38, y + 1.02, z + Math.sin(i) * 0.38, i % 2 ? 0xff5a7a : 0xffd23f); };
	for (const [a, b] of [[-14, -2], [14, -2], [-14, 10], [14, 10]]) pot(sq.x + a, sq.z + b); for (let a = 0; a < 4; ++a) for (let b = 0; b < 4; ++b) if (a !== 1 || b !== 1) { const x = W.TOWN.x + (a - 1.5) * 70, z = W.TOWN.z + (b - 1.5) * 65; props.cyl(0.24, 0.2, 0.8, x + 27.6, y + 0.4, z + 24.4, 0x2f7f5a, 12).cyl(0.27, 0.27, 0.08, x + 27.6, y + 0.84, z + 24.4, 0x24513f, 12); }
	// Utility poles and sagging wires along two streets
	for (const px of [W.TOWN.x - 70 + 6, W.TOWN.x + 70 + 6]) for (let i = 0; i < 8; ++i)
	{
		const z = W.TOWN.z - 122 + i * 34.5; if (Math.abs(((z - W.TOWN.z + 195) % 65) - 0) < 7 || Math.abs(((z - W.TOWN.z + 195) % 65) - 65) < 7) continue;
		props.cyl(0.13, 0.17, 8.6, px, y + 4.3, z, 0x9c958a, 8).box(1.8, 0.12, 0.12, px, y + 8.1, z, 0x6e5238).cyl(0.26, 0.26, 0.8, px + 0.35, y + 6.9, z, 0x77807f, 10); W.poles.push([px, z]);
	}
	for (let i = 1; i < W.poles.length; ++i) { const [ax, az] = W.poles[i - 1], [bx, bz] = W.poles[i]; if (ax !== bx) continue; for (const k of [-0.75, 0, 0.75]) for (let s = 0; s < 6; ++s) { const h = t => 8.2 - Math.sin(t * Math.PI) * 0.8, t0 = s / 6, t1 = (s + 1) / 6, l = (bz - az) / 6, dy = h(t1) - h(t0); props.box(0.035, 0.035, Math.hypot(l, dy), ax + k, y + (h(t0) + h(t1)) / 2, az + (bz - az) * (t0 + t1) / 2, 0x23282a, 0, -Math.atan2(dy, l)); } }

	const K = [0xff5a3c, 0xffd23f, 0x20a39e, 0xffffff, 0xe85a9b];
	for (let i = 0; i < 22; ++i) { const x = -70 + i * 12 + R() * 5, z = 656 + R() * 7, h = W.heightAt(x, z); if (Math.abs(x - 128) < 14) continue; props.cyl(0.04, 0.04, 2.3, x, h + 1.1, z, 0xf2f2f2, 6); for (let k = 0; k < 8; ++k) props.add(new T.ConeGeometry(1.55, 0.6, 4, 1, true, k * Math.PI / 4, Math.PI / 4), k % 2 ? 0xffffff : K[i % 5], M.at(x, h + 2.4, z)); props.box(0.7, 0.08, 1.7, x + 1.4, h + 0.35, z, K[(i + 2) % 5]).box(0.7, 0.08, 0.8, x + 1.4, h + 0.55, z - 1.1, K[(i + 2) % 5], 0, -0.7); }
	for (const x of [-20, 95, 170]) { const h = W.heightAt(x, 646); props.box(5, 1.1, 4, x, h + 0.55, 646, 0xd9b98a).box(5.4, 0.12, 4.4, x, h + 1.16, 646, 0x8a5a36).box(4.6, 1.3, 0.1, x, h + 1.8, 644.2, 0x2d6f74); for (const [a, b] of [[-2.4, -1.9], [2.4, -1.9], [2.4, 1.9], [-2.4, 1.9]]) props.cyl(0.09, 0.1, 2.8, x + a, h + 1.4, 646 + b, 0x6e4a2c, 7); for (let i = 0; i < 3; ++i) props.add(new T.ConeGeometry(4.7 - i * 1.1, 1, 9), i % 2 ? 0xc99c5c : 0xb58746, M.at(x, h + 3.1 + i * 0.5, 646, 0, i)); for (let i = 0; i < 4; ++i) props.cyl(0.2, 0.2, 0.08, x - 1.8 + i * 1.2, h + 0.75, 648.7, 0xff5a3c, 10).cyl(0.04, 0.04, 0.75, x - 1.8 + i * 1.2, h + 0.37, 648.7, 0x4a5257, 6); }
	for (let i = 0; i < 14; ++i) { const z = 668 + i * 5; for (let k = 0; k < 9; ++k) props.box(5, 0.12, 0.5, 225, 2.67, z - 2.2 + k * 0.555, (k + i) % 3 ? 0x9b6f47 : 0xaa7d53); for (const k of [-2.2, 2.2]) props.cyl(0.16, 0.16, 9, 225 + k, -1.6, z, 0x5e4630, 7).box(0.1, 0.9, 0.1, 225 + k, 3.1, z, 0x6e5238).box(0.08, 0.08, 5, 225 + k, 3.55, z, 0x6e5238).box(0.05, 0.05, 5, 225 + k, 3.2, z, 0x6e5238); props.box(4.6, 0.2, 0.2, 225, 2.45, z, 0x5e4630); }
	// Strings of light bulbs: along the seafront and across the church square
	const B = bulbs, swag = (a, c, n, sag) => { let was = null; for (let i = 0; i <= n; ++i) { const t = i / n, p = v(a[0] + (c[0] - a[0]) * t, a[1] + (c[1] - a[1]) * t - Math.sin(t * Math.PI) * sag, a[2] + (c[2] - a[2]) * t); if (was) { const d = v(p.x - was.x, p.y - was.y, p.z - was.z), l = d.length(); props.box(0.02, 0.02, l, (was.x + p.x) / 2, (was.y + p.y) / 2, (was.z + p.z) / 2, 0x23282a, Math.atan2(d.x, d.z), -Math.asin(d.y / l)); } if (i && i < n) { B.push([p.x, p.y - 0.11, p.z]); props.cyl(0.022, 0.022, 0.06, p.x, p.y - 0.035, p.z, 0x23282a, 5); } was = p; } };
	const mast = (x, z, h) => { props.cyl(0.05, 0.07, h, x, y + h / 2, z, 0x39444a, 8).ball(0.08, x, y + h + 0.04, z, 0xd9a441); W.poles.push([x, z, h]); };
	const tops = Array.from({ length: 15 }, (_, i) => [-74 + i * 19, y + 4.1, 639.2]); tops.forEach(([x, , z]) => mast(x, z, 4.2)); for (let i = 1; i < tops.length; ++i) swag(tops[i - 1], tops[i], 13, 0.95);
	const ring = [[-12, -11], [12, -11], [12, 11], [-12, 11]].map(([a, b]) => [sq.x + a, y + 5, sq.z + b]), hub = [sq.x, y + 5.9, sq.z]; ring.forEach(([x, , z]) => mast(x, z, 5.1)); props.cyl(0.05, 0.06, 4, sq.x, y + 4, sq.z, 0x39444a, 8); ring.forEach((p, i) => { swag(p, ring[(i + 1) % 4], 13, 1.1); swag(p, hub, 9, 0.7); });
	landmarks(props);

	const bulb = new T.InstancedMesh(new T.SphereGeometry(0.065, 7, 5), M.bulbMat, B.length); B.forEach((p, i) => bulb.setMatrixAt(i, M.at(...p))); bulb.computeBoundingSphere(); scene.add(bulb);
	// Raised pavements share the ground material so that the stones line up
	const slab = new M.Builder(); for (let a = 0; a < 4; ++a) for (let b = 0; b < 4; ++b) slab.box(2 * W.SLAB[0], 0.6, 2 * W.SLAB[1], W.TOWN.x + (a - 1.5) * 70, W.PAVE_Y - 0.3, W.TOWN.z + (b - 1.5) * 65, 0xffffff);
	scene.add(M.mesh(slab.build(), terrainMat, false, true));
	for (const g of cells.values()) { g.walls.forEach((b, i) => { if (b.p.length) scene.add(M.mesh(b.build(), sets[i], true, true)); }); if (g.roof.p.length) scene.add(M.mesh(g.roof.build(), roofMat, true, true)); if (g.props.p.length) scene.add(M.mesh(g.props.build(), M.propMat, true, true)); }
}
