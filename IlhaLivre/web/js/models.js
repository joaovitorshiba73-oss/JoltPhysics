// Procedural models. Everything is built from code, there are no asset files.
import * as T from 'three';
import { SPECS } from './specs.js';

// Merges coloured primitives into one geometry so that a whole prop is a single draw call
export class Builder
{
	constructor() { this.p = []; this.n = []; this.c = []; this.uv = []; }
	add(geo, color = 0xffffff, matrix = null, jitter = null)
	{
		let g = geo.index ? geo.toNonIndexed() : geo.clone();
		if (jitter) { jitter(g.attributes.position); g.computeVertexNormals(); }
		if (matrix) g.applyMatrix4(matrix);
		const c = new T.Color(color), n = g.attributes.position.count;
		for (const v of g.attributes.position.array) this.p.push(v);
		for (const v of g.attributes.normal.array) this.n.push(v);
		for (let i = 0; i < n; ++i) { this.c.push(c.r, c.g, c.b); this.uv.push(g.attributes.uv ? g.attributes.uv.getX(i) : 0, g.attributes.uv ? g.attributes.uv.getY(i) : 0); }
		return this;
	}
	box(w, h, d, x, y, z, color, ry = 0, rx = 0, rz = 0) { return this.add(new T.BoxGeometry(w, h, d), color, at(x, y, z, rx, ry, rz)); }
	cyl(r0, r1, h, x, y, z, color, seg = 10, rx = 0, rz = 0) { return this.add(new T.CylinderGeometry(r0, r1, h, seg), color, at(x, y, z, rx, 0, rz)); }
	ball(r, x, y, z, color, sx = 1, sy = 1, sz = 1) { return this.add(new T.SphereGeometry(r, 12, 8), color, at(x, y, z).scale(new T.Vector3(sx, sy, sz))); }
	quad(a, b, c, d, color, uv = [0, 0, 1, 1])
	{
		const n = new T.Vector3().subVectors(b, a).cross(new T.Vector3().subVectors(c, a)).normalize(), k = new T.Color(color);
		for (const [v, s, t] of [[a, uv[0], uv[1]], [b, uv[2], uv[1]], [c, uv[2], uv[3]], [a, uv[0], uv[1]], [c, uv[2], uv[3]], [d, uv[0], uv[3]]])
		{ this.p.push(v.x, v.y, v.z); this.n.push(n.x, n.y, n.z); this.c.push(k.r, k.g, k.b); this.uv.push(s, t); }
		return this;
	}
	build()
	{
		const g = new T.BufferGeometry();
		g.setAttribute('position', new T.Float32BufferAttribute(this.p, 3)); g.setAttribute('normal', new T.Float32BufferAttribute(this.n, 3));
		g.setAttribute('color', new T.Float32BufferAttribute(this.c, 3)); g.setAttribute('uv', new T.Float32BufferAttribute(this.uv, 2));
		return g;
	}
}
const e = new T.Euler(), q = new T.Quaternion(), one = new T.Vector3(1, 1, 1);
export const at = (x, y, z, rx = 0, ry = 0, rz = 0) => new T.Matrix4().compose(new T.Vector3(x, y, z), q.setFromEuler(e.set(rx, ry, rz)), one);

export const propMat = new T.MeshLambertMaterial({ vertexColors: true });
export const glassMat = new T.MeshPhongMaterial({ color: 0x16262e, shininess: 90, specular: 0x9fc4d4 });
export const headMat = new T.MeshLambertMaterial({ color: 0xfff6d8, emissive: 0xfff0c0, emissiveIntensity: 0.15 });
export const tailMat = new T.MeshLambertMaterial({ color: 0xc81e1e, emissive: 0xff2010, emissiveIntensity: 0.15 });
export const lampMat = new T.MeshLambertMaterial({ color: 0xfff1c9, emissive: 0xffd98a, emissiveIntensity: 0 });
export const mesh = (g, m = propMat, cast = true, receive = false) => { const o = new T.Mesh(g, m); o.castShadow = cast; o.receiveShadow = receive; return o; };

// ---- Vehicles -------------------------------------------------------------------------------
// Side profiles as [z, y] outlines; "c" entries are quadratic curves: [cz, cy, z, y]
const PROFILES = {
	jipe: { ground: -0.85, w: 1.72, body: [[-1.84, -0.36], [-1.86, 0.34], [0.55, 0.38], [1.2, 0.36, 1.78, 0.28], [1.88, 0, 1.84, -0.36]], cab: [[-1.7, 0.32], [-1.66, 1.02], [0.12, 1.02], [0.56, 0.34]], roof: [-1.66, 0.12, 1.04], rack: true, spare: true },
	besouro: { ground: -0.7, w: 1.52, body: [[-1.9, -0.3], [-2.0, 0.22, -1.2, 0.5], [-0.2, 0.42, 0.7, 0.36], [1.75, 0.34, 1.9, -0.3]], cab: [[-1.45, 0.3], [-0.95, 0.98, -0.2, 0.96], [0.45, 0.92, 0.85, 0.3]], roof: [-0.72, 0.18, 0.95] },
	picape: { ground: -0.85, w: 1.86, body: [[-2.45, -0.36], [-2.47, 0.32], [0.9, 0.36], [1.7, 0.34, 2.38, 0.2], [2.48, -0.05, 2.44, -0.36]], cab: [[-0.72, 0.32], [-0.6, 0.98], [0.55, 0.98], [1.08, 0.34]], roof: [-0.6, 0.55, 1.0], bed: true },
	raio: { ground: -0.6, w: 1.84, body: [[-2.12, -0.32], [-2.16, 0.24], [-1.2, 0.3], [0.6, 0.24], [1.6, 0.14, 2.14, -0.08], [2.2, -0.2, 2.12, -0.34]], cab: [[-1.45, 0.22], [-0.8, 0.62, -0.2, 0.62], [0.35, 0.6, 1.0, 0.2]], roof: [-0.62, 0.02, 0.6], wing: true },
};

function extrude(points, width, bevel)
{
	const s = new T.Shape();
	points.forEach((p, i) => i === 0 ? s.moveTo(p[0], p[1]) : p.length === 4 ? s.quadraticCurveTo(p[0], p[1], p[2], p[3]) : s.lineTo(p[0], p[1]));
	const g = new T.ExtrudeGeometry(s, { depth: width - 2 * bevel, bevelEnabled: true, bevelThickness: bevel, bevelSize: bevel * 0.6, bevelSegments: 2, curveSegments: 7 });
	g.translate(0, 0, -(width - 2 * bevel) / 2);
	g.rotateY(-Math.PI / 2);		// Shape x becomes +z
	return g;
}

const wheelGeos = {};
function wheelGeometry(r)
{
	if (wheelGeos[r]) return wheelGeos[r];
	const b = new Builder(), h = Math.PI / 2;
	b.cyl(r, r, 0.26, 0, 0, 0, 0x1b1c1e, 20, 0, h).cyl(r * 0.62, r * 0.62, 0.275, 0, 0, 0, 0x55595e, 16, 0, h).cyl(r * 0.2, r * 0.2, 0.3, 0, 0, 0, 0xd9dde0, 10, 0, h);
	for (let i = 0; i < 5; ++i) { const a = i / 5 * Math.PI * 2; b.box(0.29, r * 0.55, 0.07, 0, Math.cos(a) * r * 0.33, Math.sin(a) * r * 0.33, 0xc9ced2, 0, a); }
	return wheelGeos[r] = b.build();
}

const carGeos = {};
function carGeometry(type)
{
	if (carGeos[type]) return carGeos[type];
	const f = PROFILES[type], s = SPECS[type], paint = new Builder(), det = new Builder(), glass = new Builder(), head = new Builder(), tail = new Builder();
	const W = f.w, zs = f.body.map(p => p[p.length - 2]), front = Math.max(...zs), back = Math.min(...zs);
	paint.add(extrude(f.body, W, 0.1));
	glass.add(extrude(f.cab, W - 0.2, 0.08));
	const [r0, r1, ry] = f.roof;
	paint.box(W - 0.26, 0.07, r1 - r0 + 0.12, 0, ry + 0.03, (r0 + r1) / 2);
	for (const x of [-1, 1])
	{
		if (!f.wing) paint.box(0.05, ry - 0.3, 0.1, x * (W / 2 - 0.09), (ry + 0.34) / 2, (r0 + r1) / 2 - 0.05);
		for (const z of s.axle) det.cyl(s.radius + 0.1, s.radius + 0.1, 0.34, x * (W / 2 - 0.155), f.ground + s.radius + 0.05, z, 0x101214, 18, 0, Math.PI / 2);
		head.cyl(0.13, 0.13, 0.08, x * (W / 2 - 0.28), 0.04, front + 0.02, 0xffffff, 12, Math.PI / 2);
		tail.box(0.26, 0.13, 0.06, x * (W / 2 - 0.25), 0.1, back - 0.04);
		det.box(0.16, 0.12, 0.08, x * (W / 2 + 0.06), 0.42, f.cab[f.cab.length - 1].at(-2) - 0.25, 0x202427);
		det.box(0.04, 0.04, 0.2, x * (W / 2 + 0.005), 0.18, -0.35, 0xd5d9dc);
	}
	det.box(W - 0.1, 0.16, 0.14, 0, -0.28, front + 0.02, 0x2a2e31).box(W - 0.1, 0.16, 0.14, 0, -0.28, back - 0.02, 0x2a2e31);
	det.box(0.5, 0.13, 0.03, 0, -0.14, front + 0.06, 0xe8ecee).box(0.5, 0.13, 0.03, 0, -0.06, back - 0.07, 0xe8ecee);
	if (type !== 'besouro') det.box(W * 0.45, 0.14, 0.05, 0, 0.03, front + 0.03, 0x15181a);
	if (f.rack)
	{
		for (const z of [-1.4, -0.75, -0.1]) det.box(W - 0.3, 0.05, 0.05, 0, 1.2, z, 0x25292c);
		for (const x of [-0.65, 0.65]) det.box(0.05, 0.05, 1.6, x, 1.2, -0.75, 0x25292c);
		det.box(0.8, 0.2, 0.6, 0, 1.32, -0.9, 0x8a5a36);
		det.box(1.3, 0.09, 0.1, 0, 0.12, 1.98, 0x25292c);
	}
	if (f.spare) det.cyl(0.38, 0.38, 0.2, 0, 0.3, -2.0, 0x1b1c1e, 18, Math.PI / 2).cyl(0.2, 0.2, 0.22, 0, 0.3, -2.0, 0xb9bec2, 12, Math.PI / 2);
	if (f.bed) { det.box(W - 0.34, 0.06, 1.5, 0, 0.4, -1.6, 0x1c2022); for (const x of [-1, 1]) paint.box(0.1, 0.16, 1.7, x * (W / 2 - 0.08), 0.44, -1.6); paint.box(W - 0.1, 0.16, 0.1, 0, 0.44, -2.44); det.box(0.6, 0.45, 0.6, -0.4, 0.62, -1.9, 0xb98046).box(0.5, 0.35, 0.5, 0.45, 0.57, -1.5, 0xcf9a5b); }
	if (f.wing) { paint.box(W - 0.1, 0.05, 0.34, 0, 0.56, -1.98); for (const x of [-0.6, 0.6]) det.box(0.06, 0.26, 0.2, x, 0.42, -1.95, 0x15181a); det.box(0.34, 0.012, 1.1, 0, 0.255, 1.0, 0xffffff, 0, 0.09); }
	return carGeos[type] = { paint: paint.build(), det: det.build(), glass: glass.build(), head: head.build(), tail: tail.build(), ground: f.ground };
}

export const carGround = type => PROFILES[type].ground;

export function makeCar(type, color)
{
	const g = carGeometry(type), s = SPECS[type], o = new T.Group();
	const paint = new T.MeshPhongMaterial({ color, shininess: 70, specular: 0x555555 });
	o.add(mesh(g.paint, paint), mesh(g.det), mesh(g.glass, glassMat), mesh(g.head, headMat, false), mesh(g.tail, tailMat, false));
	o.wheels = [0, 1, 2, 3].map(i =>
	{
		const w = mesh(wheelGeometry(s.radius));
		w.rotation.order = 'YXZ';
		w.position.set((i % 2 ? -1 : 1) * s.track / 2, g.ground + s.radius, s.axle[i >> 1]);
		o.add(w);
		return w;
	});
	o.paint = paint;
	return o;
}

// ---- People ---------------------------------------------------------------------------------
export function makePerson({ skin = 0x9a6440, shirt = 0xffd23f, pants = 0x2b59c3, hair = 0x24160f, cap = null, bag = false } = {})
{
	const g = new T.Group(), torso = new Builder(), head = new Builder();
	torso.add(new T.CapsuleGeometry(0.19, 0.3, 4, 12), shirt, at(0, 1.2, 0).scale(new T.Vector3(1.12, 1, 0.78)));
	torso.add(new T.CapsuleGeometry(0.17, 0.08, 4, 12), pants, at(0, 0.92, 0).scale(new T.Vector3(1.08, 1, 0.8)));
	torso.cyl(0.065, 0.07, 0.12, 0, 1.51, 0, skin);
	if (bag) torso.add(new T.CapsuleGeometry(0.16, 0.16, 4, 10), 0xe4572e, at(0, 1.24, -0.2).scale(new T.Vector3(1, 1, 0.7)));
	head.ball(0.135, 0, 0.12, 0, skin, 0.92, 1.12, 1).ball(0.145, 0, 0.16, -0.025, hair, 0.96, 1.02, 0.98);
	head.ball(0.022, -0.05, 0.12, 0.125, 0x16100c).ball(0.022, 0.05, 0.12, 0.125, 0x16100c).ball(0.025, 0, 0.085, 0.135, skin);
	if (cap !== null) head.ball(0.15, 0, 0.19, -0.01, cap, 1, 0.75, 1.04).box(0.2, 0.02, 0.15, 0, 0.2, 0.17, cap);
	const limb = (r, l, c1, r2, l2, c2, foot) =>
	{
		const top = new T.Group(), low = new T.Group(), a = new Builder(), b = new Builder();
		a.add(new T.CapsuleGeometry(r, l - r, 3, 8), c1, at(0, -l / 2, 0));
		b.add(new T.CapsuleGeometry(r2, l2 - r2, 3, 8), c2, at(0, -l2 / 2, 0));
		if (foot) b.add(new T.CapsuleGeometry(0.055, 0.13, 3, 8), 0xf4f4f4, at(0, -l2 - 0.02, 0.05, Math.PI / 2)); else b.ball(0.05, 0, -l2 - 0.03, 0, skin);
		low.position.y = -l; low.add(mesh(b.build())); top.add(mesh(a.build()), low); top.low = low;
		return top;
	};
	const legs = [-1, 1].map(s => { const l = limb(0.085, 0.42, pants, 0.062, 0.4, skin, true); l.position.set(s * 0.1, 0.9, 0); return l; });
	const arms = [-1, 1].map(s => { const l = limb(0.06, 0.28, shirt, 0.045, 0.25, skin, false); l.position.set(s * 0.26, 1.38, 0); l.rotation.z = s * 0.12; return l; });
	const h = new T.Group(); h.position.y = 1.56; h.add(mesh(head.build()));
	const body = new T.Group(); body.add(mesh(torso.build()), h, ...arms, ...legs);
	g.add(body);
	g.pose = (phase, speed, air, swim) =>
	{
		const k = Math.min(1, speed / 6), s = Math.sin(phase), amp = 0.25 * Math.min(1, speed) + 0.65 * k;
		legs.forEach((l, i) => { const d = i ? s : -s; l.rotation.x = -d * amp; l.low.rotation.x = Math.max(0, i ? Math.cos(phase) : -Math.cos(phase)) * amp * 1.5; });
		arms.forEach((l, i) => { const d = i ? -s : s; l.rotation.x = -d * amp; l.low.rotation.x = -0.15 - k * 1.1; });
		body.position.y = Math.abs(Math.cos(phase)) * 0.05 * amp - 0.02; body.rotation.x = k * 0.14;
		if (air) { legs[0].rotation.x = -0.8; legs[0].low.rotation.x = 1.1; legs[1].rotation.x = 0.2; legs[1].low.rotation.x = 0.7; arms.forEach((a, i) => a.rotation.x = i ? -1.6 : -0.8); }
		if (swim) { body.rotation.x = 1.2; body.position.y = 0.75; arms.forEach((a, i) => { a.rotation.x = -phase * 0.6 + i * Math.PI; a.low.rotation.x = 0; }); }
	};
	g.pose(0, 0, false, false);
	return g;
}

// ---- Vegetation -----------------------------------------------------------------------------
const wobble = amt => pos => { for (let i = 0; i < pos.count; ++i) { const x = pos.getX(i), y = pos.getY(i), z = pos.getZ(i), k = 1 + amt * Math.sin(x * 5.1 + z * 3.7) * Math.cos(y * 4.3 + x); pos.setXYZ(i, x * k, y * k, z * k); } };

function palmGeometry()
{
	const b = new Builder(), v = (x, y, z) => new T.Vector3(x, y, z);
	let x = 0, y = 0;
	for (let i = 0; i < 6; ++i) { const dx = 0.05 + i * 0.05; b.cyl(0.17 - i * 0.012, 0.2 - i * 0.012, 1.18, x + dx / 2, y + 0.55, 0, i % 2 ? 0x8d7151 : 0x9b7f5c, 6, 0, -dx * 0.9); x += dx; y += 1.1; }
	for (let i = 0; i < 9; ++i)
	{
		const a = i / 9 * Math.PI * 2 + 0.2, ca = Math.cos(a), sa = Math.sin(a), up = i % 2 ? 0.5 : 0.95;
		let prev = null;
		for (let s = 0; s <= 4; ++s)
		{
			const t = s / 4, r = t * 3.1, h = y + up * Math.sin(t * 2.0) * 1.1 - t * t * 1.9, w = 0.5 * Math.sin(Math.PI * (0.12 + t * 0.84));
			const c = v(x + ca * r, h, sa * r), l = v(c.x - sa * w, h - w * 0.55, c.z + ca * w), m = v(c.x + sa * w, h - w * 0.55, c.z - ca * w);
			if (prev) { const col = i % 2 ? 0x4c9a3f : 0x62b04a; b.quad(prev.l, l, c, prev.c, col).quad(prev.c, c, m, prev.m, col); }
			prev = { c, l, m };
		}
	}
	for (let i = 0; i < 3; ++i) b.ball(0.17, x + Math.cos(i * 2.1) * 0.24, y - 0.15, Math.sin(i * 2.1) * 0.24, 0x7a5a2c);
	return b.build();
}

function leafyGeometry()
{
	const b = new Builder();
	b.cyl(0.16, 0.28, 2.6, 0, 1.3, 0, 0x6b4a33, 6).cyl(0.08, 0.13, 1.5, 0.5, 2.7, 0, 0x6b4a33, 5, 0, -0.7);
	for (const [x, y, z, r, c] of [[0, 4.3, 0, 1.75, 0x4f9440], [1.25, 3.6, 0.4, 1.2, 0x43833a], [-1.1, 3.7, 0.7, 1.25, 0x5aa348], [0.1, 3.5, -1.2, 1.2, 0x3d7a37], [-0.2, 5.4, 0.2, 1.05, 0x69b352]])
		b.add(new T.IcosahedronGeometry(r, 1), c, at(x, y, z, x, y, 0).scale(new T.Vector3(1, 0.82, 1)), wobble(0.09));
	return b.build();
}

function araucariaGeometry()
{
	const b = new Builder();
	b.cyl(0.14, 0.3, 8, 0, 4, 0, 0x6f5341, 7);
	for (const [y, r, c] of [[5.4, 1.5, 0x2f6b45], [6.7, 2.2, 0x357850], [7.9, 2.7, 0x3f8658]])
		for (let i = 0; i < 8; ++i)
		{
			const a = i / 8 * Math.PI * 2 + y;
			b.cyl(0.03, 0.06, r, Math.cos(a) * r / 2, y + 0.18, Math.sin(a) * r / 2, 0x5b4636, 4, Math.sin(a) * 1.35, -Math.cos(a) * 1.35);
			b.add(new T.IcosahedronGeometry(0.62, 0), c, at(Math.cos(a) * r, y + 0.5, Math.sin(a) * r, a).scale(new T.Vector3(1.15, 0.6, 1.15)));
		}
	b.add(new T.IcosahedronGeometry(1, 1), 0x3f8658, at(0, 8.5, 0).scale(new T.Vector3(1.5, 0.5, 1.5)));
	return b.build();
}
export const treeGeometries = () => [palmGeometry(), leafyGeometry(), araucariaGeometry()];

// ---- Props ----------------------------------------------------------------------------------
export function kiteGeometry()
{
	const b = new Builder(), v = (x, y) => new T.Vector3(x, y, 0), c = v(0, 0.1), P = [v(0, 0.75), v(0.5, 0.1), v(0, -0.6), v(-0.5, 0.1)], K = [0xff5a3c, 0xffd23f, 0x20a39e, 0xffffff];
	P.forEach((p, i) => { const n = P[(i + 1) % 4]; b.quad(p, n, c, c, K[i]).quad(n, p, c, c, K[i]); });
	b.cyl(0.015, 0.015, 1.35, 0, 0.07, 0, 0x7a4b2a, 5).cyl(0.015, 0.015, 1, 0, 0.1, 0, 0x7a4b2a, 5, 0, Math.PI / 2);
	for (let i = 0; i < 4; ++i) b.box(0.16, 0.05, 0.02, i % 2 ? 0.05 : -0.05, -0.75 - i * 0.2, 0, K[i], 0, 0, i % 2 ? 0.5 : -0.5);
	return b.build();
}
export const crateGeometry = () => { const b = new Builder().box(1, 1, 1, 0, 0, 0, 0xc48a4d); for (const s of [-1, 1]) for (const y of [-0.42, 0.42]) b.box(1.04, 0.14, 0.05, 0, y, s * 0.5, 0x9a6531).box(0.05, 0.14, 1.04, s * 0.5, y, 0, 0x9a6531); return b.build(); };
export const barrelGeometry = () => new Builder().cyl(0.36, 0.36, 1, 0, 0, 0, 0x2a7f9e, 16).cyl(0.375, 0.375, 0.06, 0, 0.18, 0, 0xf4f4f4, 16).cyl(0.375, 0.375, 0.06, 0, -0.18, 0, 0xf4f4f4, 16).build();
export const coneGeometry = () => new Builder().cyl(0.04, 0.2, 0.66, 0, 0.02, 0, 0xff6a2b, 12).cyl(0.1, 0.145, 0.16, 0, 0.06, 0, 0xffffff, 12).box(0.5, 0.06, 0.5, 0, -0.32, 0, 0xe85a1f).build();
export function ballGeometry()
{
	const g = new T.SphereGeometry(0.45, 20, 14).toNonIndexed(), c = [], K = [0xffffff, 0xff5a3c, 0xffd23f, 0x20a39e, 0xffffff, 0x2b59c3].map(k => new T.Color(k));
	for (let i = 0; i < g.attributes.position.count; ++i) { const k = K[Math.min(5, Math.floor(g.attributes.uv.getX(i - i % 3) * 5.99))]; c.push(k.r, k.g, k.b); }
	g.setAttribute('color', new T.Float32BufferAttribute(c, 3));
	return g;
}
