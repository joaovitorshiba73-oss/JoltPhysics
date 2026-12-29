// Procedural models. Everything is built from code, there are no asset files.
import * as T from 'three';
import { SPECS } from './specs.js';
import { SURFACES, surfaceOf, pbr } from './materials.js';

// Merges coloured primitives into one geometry so that a whole prop is a single draw call
export class Builder
{
	constructor() { this.p = []; this.n = []; this.c = []; this.uv = []; this.h = []; this.base = null; this.rect = null; this.s = []; this.surface = null; }
	// Surface of the parts that follow, or null to go by their colour
	as(name) { this.surface = name ? SURFACES[name] : null; return this; }
	rod(p0, p1, r, color) { const d = new T.Vector3().subVectors(p1, p0); return this.add(new T.CapsuleGeometry(r, d.length(), 3, 8), color, new T.Matrix4().compose(p0.clone().add(p1).multiplyScalar(0.5), new T.Quaternion().setFromUnitVectors(new T.Vector3(0, 1, 0), d.normalize()), one)); }
	add(geo, color = 0xffffff, matrix = null, jitter = null)
	{
		let g = geo.index ? geo.toNonIndexed() : geo.clone();
		if (jitter) { jitter(g.attributes.position); g.computeVertexNormals(); }
		if (matrix) g.applyMatrix4(matrix);
		const c = new T.Color(color), n = g.attributes.position.count, f = this.surface ?? surfaceOf(color);
		for (const v of g.attributes.position.array) this.p.push(v);
		for (const v of g.attributes.normal.array) this.n.push(v);
		for (let i = 0; i < n; ++i) { this.c.push(c.r, c.g, c.b); this.s.push(...f); const a = g.attributes.uv ? g.attributes.uv.getX(i) : 0, b = g.attributes.uv ? g.attributes.uv.getY(i) : 0, r = this.rect; this.uv.push(r ? r[0] + a * (r[2] - r[0]) : a, r ? r[1] + b * (r[3] - r[1]) : b); }
		return this;
	}
	box(w, h, d, x, y, z, color, ry = 0, rx = 0, rz = 0) { return this.add(new T.BoxGeometry(w, h, d), color, at(x, y, z, rx, ry, rz)); }
	cyl(r0, r1, h, x, y, z, color, seg = 10, rx = 0, rz = 0) { return this.add(new T.CylinderGeometry(r0, r1, h, seg), color, at(x, y, z, rx, 0, rz)); }
	ball(r, x, y, z, color, sx = 1, sy = 1, sz = 1) { return this.add(new T.SphereGeometry(r, 12, 8), color, at(x, y, z).scale(new T.Vector3(sx, sy, sz))); }
	quad(a, b, c, d, color, uv = [0, 0, 1, 1])
	{
		const n = new T.Vector3().subVectors(b, a).cross(new T.Vector3().subVectors(c, a)).normalize(), k = new T.Color(color), f = this.surface ?? surfaceOf(color);
		for (const [v, s, t] of [[a, uv[0], uv[1]], [b, uv[2], uv[1]], [c, uv[2], uv[3]], [a, uv[0], uv[1]], [c, uv[2], uv[3]], [d, uv[0], uv[3]]])
		{ this.p.push(v.x, v.y, v.z); this.n.push(n.x, n.y, n.z); this.c.push(k.r, k.g, k.b); this.s.push(...f); this.uv.push(s, t); if (this.base) this.h.push(v.y - this.base[0], this.base[1] - v.y); }
		return this;
	}
	// Four corners with their own texture coordinates
	poly(p, uv, color)
	{
		const n = new T.Vector3().subVectors(p[1], p[0]).cross(new T.Vector3().subVectors(p[2], p[0])).normalize(), k = new T.Color(color);
		for (const i of [0, 1, 2, 0, 2, 3]) { this.p.push(p[i].x, p[i].y, p[i].z); this.n.push(n.x, n.y, n.z); this.c.push(k.r, k.g, k.b); this.uv.push(...uv[i]); }
		return this;
	}
	// Textured card with a free normal, used for foliage. Colours are given per bottom and top edge.
	card(c, right, up, n, low, high, r)
	{
		const a = new T.Color(low), b = new T.Color(high);
		for (const [s, t] of [[-1, -1], [1, -1], [1, 1], [-1, -1], [1, 1], [-1, 1]]) { const k = t < 0 ? a : b; this.p.push(c.x + right.x * s + up.x * t, c.y + right.y * s + up.y * t, c.z + right.z * s + up.z * t); this.n.push(n.x, n.y, n.z); this.c.push(k.r, k.g, k.b); this.uv.push(s < 0 ? r[0] : r[2], t < 0 ? r[1] : r[3]); }
		return this;
	}
	build()
	{
		const g = new T.BufferGeometry();
		g.setAttribute('position', new T.Float32BufferAttribute(this.p, 3)); g.setAttribute('normal', new T.Float32BufferAttribute(this.n, 3));
		g.setAttribute('color', new T.Float32BufferAttribute(this.c, 3)); g.setAttribute('uv', new T.Float32BufferAttribute(this.uv, 2));
		if (this.s.length === this.p.length) g.setAttribute('surf', new T.Float32BufferAttribute(this.s, 3));
		if (this.h.length) g.setAttribute('aoH', new T.Float32BufferAttribute(this.h, 2));
		return g;
	}
}
const e = new T.Euler(), q = new T.Quaternion(), one = new T.Vector3(1, 1, 1);
export const at = (x, y, z, rx = 0, ry = 0, rz = 0) => new T.Matrix4().compose(new T.Vector3(x, y, z), q.setFromEuler(e.set(rx, ry, rz)), one);

export const propMat = pbr(new T.MeshStandardMaterial({ vertexColors: true }), 'parts', { wear: true, parts: true });
export const glassMat = pbr(new T.MeshStandardMaterial({ color: 0x14201f, roughness: 0.04, metalness: 0.3, transparent: true, opacity: 0.42 }), 'glass', { wear: true, glass: true, strength: 1 });
export const headMat = new T.MeshStandardMaterial({ roughness: 0.12, color: 0xfff6d8, emissive: 0xfff0c0, emissiveIntensity: 0.15 });
export const tailMat = new T.MeshStandardMaterial({ roughness: 0.18, color: 0xc81e1e, emissive: 0xff2010, emissiveIntensity: 0.15 });
export const lampMat = new T.MeshStandardMaterial({ roughness: 0.3, color: 0xfff1c9, emissive: 0xffd98a, emissiveIntensity: 0 });
export const mesh = (g, m = propMat, cast = true, receive = false) => { const o = new T.Mesh(g, m); o.castShadow = cast; o.receiveShadow = receive; return o; };

// ---- Vehicles -------------------------------------------------------------------------------
// Side profiles as [z, y] outlines; "c" entries are quadratic curves: [cz, cy, z, y]
const PROFILES = {
	jipe: { ground: -0.85, w: 1.72, body: [[-1.84, -0.36], [-1.86, 0.34], [0.55, 0.38], [1.2, 0.36, 1.78, 0.28], [1.88, 0, 1.84, -0.36]], cab: [[-1.7, 0.32], [-1.66, 1.02], [0.12, 1.02], [0.56, 0.34]], roof: [-1.66, 0.12, 1.04], rack: true, spare: true },
	besouro: { ground: -0.7, w: 1.52, body: [[-1.9, -0.3], [-2.0, 0.22, -1.2, 0.5], [-0.2, 0.42, 0.7, 0.36], [1.75, 0.34, 1.9, -0.3]], cab: [[-1.45, 0.3], [-0.95, 0.98, -0.2, 0.96], [0.45, 0.92, 0.85, 0.3]], roof: [-0.72, 0.18, 0.95] },
	picape: { ground: -0.85, w: 1.86, body: [[-2.45, -0.36], [-2.47, 0.32], [0.9, 0.36], [1.7, 0.34, 2.38, 0.2], [2.48, -0.05, 2.44, -0.36]], cab: [[-0.72, 0.32], [-0.6, 0.98], [0.55, 0.98], [1.08, 0.34]], roof: [-0.6, 0.55, 1.0], bed: true },
	raio: { ground: -0.6, w: 1.84, body: [[-2.12, -0.32], [-2.16, 0.24], [-1.2, 0.3], [0.6, 0.27], [1.65, 0.25, 2.14, 0.0], [2.2, -0.2, 2.12, -0.34]], cab: [[-1.45, 0.22], [-0.8, 0.62, -0.2, 0.62], [0.35, 0.6, 1.0, 0.2]], roof: [-0.62, 0.02, 0.6], wing: true },
};

function extrude(points, width, bevel)
{
	const s = new T.Shape();
	points.forEach((p, i) => i === 0 ? s.moveTo(p[0], p[1]) : p.length === 4 ? s.quadraticCurveTo(p[0], p[1], p[2], p[3]) : s.lineTo(p[0], p[1]));
	const g = new T.ExtrudeGeometry(s, { depth: width - 2 * bevel, bevelEnabled: true, bevelThickness: bevel, bevelSize: bevel * 0.6, bevelSegments: 2, curveSegments: 7 });
	g.translate(0, 0, -(width - 2 * bevel) / 2);
	g.rotateY(-Math.PI / 2);		// Shape x becomes +z
	return smoothNormals(g);
}

// Rounds the shading across shallow angles and keeps the hard edges, so that reflections flow over the bodywork
function smoothNormals(g, limit = 0.8)
{
	const p = g.attributes.position, n = g.attributes.normal, at = new Map(), out = new Float32Array(n.array.length), flat = [], a = new T.Vector3(), b = new T.Vector3(), c = new T.Vector3();
	for (let i = 0; i < p.count; i += 3) { a.fromBufferAttribute(p, i); b.fromBufferAttribute(p, i + 1).sub(a); c.fromBufferAttribute(p, i + 2).sub(a); const f = b.clone().cross(c); flat.push({ area: f.length(), n: f.normalize() }); }
	const key = i => `${Math.round(p.getX(i) * 1e4)},${Math.round(p.getY(i) * 1e4)},${Math.round(p.getZ(i) * 1e4)}`;
	for (let i = 0; i < p.count; ++i) { const k = key(i); if (!at.has(k)) at.set(k, []); at.get(k).push(flat[Math.floor(i / 3)]); }
	for (let i = 0; i < p.count; ++i) { const own = flat[Math.floor(i / 3)].n; a.set(0, 0, 0); for (const f of at.get(key(i))) if (f.n.dot(own) > limit) a.addScaledVector(f.n, f.area); (a.lengthSq() > 0 ? a.normalize() : a.copy(own)).toArray(out, i * 3); }
	g.setAttribute('normal', new T.BufferAttribute(out, 3)); return g;
}

const wheelGeos = {};
function wheelGeometry(r)
{
	if (wheelGeos[r]) return wheelGeos[r];
	const b = new Builder(), h = Math.PI / 2;
	b.as('rubber').cyl(r - 0.012, r - 0.012, 0.25, 0, 0, 0, 0x1d1d1e, 24, 0, h);
	for (const x of [-0.085, 0, 0.085]) b.cyl(r, r, 0.062, x, 0, 0, 0x232324, 24, 0, h);	// Tread ribs
	b.as('steel').cyl(r * 0.62, r * 0.62, 0.275, 0, 0, 0, 0x6a6e72, 20, 0, h).as('chrome').cyl(r * 0.2, r * 0.2, 0.3, 0, 0, 0, 0xe8eaec, 12, 0, h).as('alloy');
	for (let i = 0; i < 5; ++i) { const a = i / 5 * Math.PI * 2; b.box(0.29, r * 0.55, 0.07, 0, Math.cos(a) * r * 0.33, Math.sin(a) * r * 0.33, 0xc9ced2, 0, a); }
	return wheelGeos[r] = b.build();
}

const carGeos = {}, CHROME = 0xeef0f2, SEAT = 0.37;
function carGeometry(type)
{
	if (carGeos[type]) return carGeos[type];
	const f = PROFILES[type], s = SPECS[type], paint = new Builder(), det = new Builder().as('plastic'), glass = new Builder(), head = new Builder(), tail = new Builder();
	const W = f.w, zs = f.body.map(p => p[p.length - 2]), front = Math.max(...zs), back = Math.min(...zs);
	paint.add(extrude(f.body, W, 0.1));
	glass.add(extrude(f.cab, W - 0.2, 0.08));
	const [r0, r1, ry] = f.roof;
	paint.box(W - 0.26, 0.07, r1 - r0 + 0.12, 0, ry + 0.03, (r0 + r1) / 2);
	for (const x of [-1, 1])
	{
		if (!f.wing) paint.box(0.05, ry - 0.3, 0.1, x * (W / 2 - 0.09), (ry + 0.34) / 2, (r0 + r1) / 2 - 0.05);
		for (const z of s.axle) det.cyl(s.radius + 0.07, s.radius + 0.07, 0.34, x * (W / 2 - 0.155), f.ground + s.radius + 0.02, z, 0x101214, 18, 0, Math.PI / 2);
		head.cyl(0.13, 0.13, 0.08, x * (W / 2 - 0.28), 0.04, front + 0.02, 0xffffff, 12, Math.PI / 2);
		tail.box(0.26, 0.13, 0.06, x * (W / 2 - 0.25), 0.1, back - 0.04);
		det.box(0.16, 0.12, 0.08, x * (W / 2 + 0.06), 0.42, f.cab[f.cab.length - 1].at(-2) - 0.25, 0x202427);
		det.as('chrome').box(0.04, 0.04, 0.2, x * (W / 2 + 0.005), 0.18, -0.35, CHROME).add(new T.TorusGeometry(0.135, 0.018, 6, 18), CHROME, at(x * (W / 2 - 0.28), 0.04, front + 0.06)).as('plastic');
		if (x > 0 || f.wing) det.as('chrome').cyl(0.05, 0.05, 0.5, x * (W / 2 - 0.42), -0.4, back + 0.08, CHROME, 14, Math.PI / 2).as('rubber').cyl(0.038, 0.038, 0.02, x * (W / 2 - 0.42), -0.4, back - 0.165, 0x070707, 12, Math.PI / 2).as('plastic');	// Exhaust
		for (const [z0, y0, z1, y1] of [[f.cab[0][0] + 0.04, 0.32, r0, ry], [r1, ry, f.cab.at(-1).at(-2) - 0.04, 0.32]]) paint.box(0.05, 0.06, Math.hypot(z1 - z0, y1 - y0), x * (W / 2 - 0.12), (y0 + y1) / 2, (z0 + z1) / 2, 0xffffff, 0, -Math.atan2(y1 - y0, z1 - z0));	// Window frames
	}
	const classic = type === 'besouro' || type === 'picape'; det.as(classic ? 'chrome' : 'plastic'); for (const z of [front + 0.02, back - 0.02]) det.box(W - 0.1, 0.16, 0.14, 0, -0.28, z, classic ? CHROME : 0x2a2e31);
	// Leather seats, dashboard and steering wheel
	const sz = r1 - 0.42, top = ry - 0.12; det.as('plastic').box(W - 0.34, 0.14, 0.26, 0, 0.38, sz + 0.82, 0x1c1e20);
	for (const x of [-SEAT, SEAT]) { det.as('leather').box(0.5, 0.14, 0.5, x, 0.33, sz, 0x6b3a22); const h = Math.max(0.1, top - 0.38); det.box(0.48, h, 0.12, x, 0.36 + h / 2, sz - 0.28, 0x6b3a22, 0, -0.12).box(0.26, 0.12, 0.09, x, top + 0.02, sz - 0.32, 0x5a2f1b); }
	if (r0 < sz - 0.95) det.box(W - 0.4, Math.max(0.1, top - 0.42), 0.14, 0, 0.36 + (top - 0.42) / 2, sz - 1.05, 0x6b3a22);
	det.as('chrome').add(new T.TorusGeometry(0.17, 0.017, 7, 24), CHROME, at(SEAT, ry - 0.46, sz + 0.5, 0.45)).box(0.32, 0.022, 0.02, SEAT, ry - 0.46, sz + 0.5, CHROME, 0, 0.45).as('plastic').rod(new T.Vector3(SEAT, ry - 0.46, sz + 0.5), new T.Vector3(SEAT, ry - 0.6, sz + 0.8), 0.022, 0x1c1e20);
	det.box(0.5, 0.13, 0.03, 0, -0.14, front + 0.06, 0xe8ecee).box(0.5, 0.13, 0.03, 0, -0.06, back - 0.07, 0xe8ecee);
	if (type !== 'besouro') det.box(W * 0.45, 0.14, 0.05, 0, 0.03, front + 0.03, 0x15181a);
	if (f.rack)
	{
		for (const z of [-1.4, -0.75, -0.1]) det.box(W - 0.3, 0.05, 0.05, 0, 1.2, z, 0x25292c);
		for (const x of [-0.65, 0.65]) det.box(0.05, 0.05, 1.6, x, 1.2, -0.75, 0x25292c);
		det.as('leather').box(0.8, 0.2, 0.6, 0, 1.32, -0.9, 0x8a5a36).as('plastic');
		det.box(1.3, 0.09, 0.1, 0, 0.12, 1.98, 0x25292c);
	}
	if (f.spare) det.as('rubber').cyl(0.38, 0.38, 0.2, 0, 0.3, -2.0, 0x1d1d1e, 22, Math.PI / 2).as('alloy').cyl(0.2, 0.2, 0.22, 0, 0.3, -2.0, 0xb9bec2, 12, Math.PI / 2).as('plastic');
	if (f.bed) { det.box(W - 0.34, 0.06, 1.5, 0, 0.4, -1.6, 0x1c2022); for (const x of [-1, 1]) paint.box(0.1, 0.16, 1.7, x * (W / 2 - 0.08), 0.44, -1.6); paint.box(W - 0.1, 0.16, 0.1, 0, 0.44, -2.44); det.as('wood').box(0.6, 0.45, 0.6, -0.4, 0.62, -1.9, 0xb98046).box(0.5, 0.35, 0.5, 0.45, 0.57, -1.5, 0xcf9a5b); }
	if (f.wing) { paint.box(W - 0.1, 0.05, 0.34, 0, 0.56, -1.98); for (const x of [-0.6, 0.6]) det.box(0.06, 0.26, 0.2, x, 0.42, -1.95, 0x15181a); det.box(0.34, 0.012, 1.1, 0, 0.255, 1.0, 0xffffff, 0, 0.09); }
	return carGeos[type] = { paint: paint.build(), det: det.build(), glass: glass.build(), head: head.build(), tail: tail.build(), ground: f.ground };
}

// Someone at the wheel, now that the windows can be seen through
function driverGeometry(type, { skin = 0x9a6440, shirt = 0xffd23f, hair = 0x24160f, cap = null } = {})
{
	const [, r1, ry] = PROFILES[type].roof, z = r1 - 0.5, y = ry - 1.04, v = (a, b, c) => new T.Vector3(SEAT + a, y + b, c), b = new Builder().as('cloth');
	b.add(new T.CapsuleGeometry(0.17, 0.2, 4, 12), shirt, at(SEAT, y + 0.47, z).scale(new T.Vector3(1.12, 1, 0.78)));
	for (const s of [-1, 1]) b.as('cloth').rod(v(s * 0.22, 0.6, z), v(s * 0.25, 0.42, z + 0.22), 0.052, shirt).as('skin').rod(v(s * 0.25, 0.42, z + 0.22), v(s * 0.16, 0.55, z + 0.52), 0.04, skin);
	b.cyl(0.055, 0.06, 0.1, SEAT, y + 0.7, z, skin).ball(0.11, SEAT, y + 0.8, z + 0.01, skin, 0.92, 1.1, 1).as('hair').ball(0.117, SEAT, y + 0.825, z - 0.015, hair, 0.96, 1, 0.98);
	if (cap !== null) b.as('cloth').ball(0.121, SEAT, y + 0.845, z, cap, 1, 0.75, 1.04).box(0.17, 0.018, 0.13, SEAT, y + 0.855, z + 0.14, cap);
	return b.build();
}

export const carGround = type => PROFILES[type].ground;

export function makeCar(type, color, driver)
{
	const g = carGeometry(type), s = SPECS[type], o = new T.Group();
	const paint = pbr(new T.MeshStandardMaterial({ color, roughness: 0.13, metalness: 0.25 }), 'paint', { wear: true, strength: 1 });
	o.add(mesh(g.paint, paint), mesh(g.det), mesh(g.glass, glassMat), mesh(g.head, headMat, false), mesh(g.tail, tailMat, false));
	o.children[2].renderOrder = 2; o.driver = mesh(driverGeometry(type, driver)); o.add(o.driver);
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
	const g = new T.Group(), torso = new Builder().as('cloth'), head = new Builder().as('skin');
	torso.add(new T.CapsuleGeometry(0.19, 0.3, 4, 12), shirt, at(0, 1.2, 0).scale(new T.Vector3(1.12, 1, 0.78)));
	torso.add(new T.CapsuleGeometry(0.17, 0.08, 4, 12), pants, at(0, 0.92, 0).scale(new T.Vector3(1.08, 1, 0.8)));
	torso.as('skin').cyl(0.065, 0.07, 0.12, 0, 1.51, 0, skin).as('cloth');
	if (bag) torso.add(new T.CapsuleGeometry(0.16, 0.16, 4, 10), 0xe4572e, at(0, 1.24, -0.2).scale(new T.Vector3(1, 1, 0.7))).as('leather').box(0.2, 0.03, 0.03, 0, 1.26, -0.32, 0x4a2a18);
	head.ball(0.135, 0, 0.12, 0, skin, 0.92, 1.12, 1).as('hair').ball(0.145, 0, 0.16, -0.025, hair, 0.96, 1.02, 0.98);
	head.as('ceramic').ball(0.022, -0.05, 0.12, 0.125, 0x16100c).ball(0.022, 0.05, 0.12, 0.125, 0x16100c).as('skin').ball(0.025, 0, 0.085, 0.135, skin).as('cloth');
	if (cap !== null) head.ball(0.15, 0, 0.19, -0.01, cap, 1, 0.75, 1.04).box(0.2, 0.02, 0.15, 0, 0.2, 0.17, cap);
	const limb = (r, l, c1, r2, l2, c2, foot) =>
	{
		const top = new T.Group(), low = new T.Group(), a = new Builder().as('cloth'), b = new Builder().as(c2 === skin ? 'skin' : 'cloth');
		a.add(new T.CapsuleGeometry(r, l - r, 3, 8), c1, at(0, -l / 2, 0));
		b.add(new T.CapsuleGeometry(r2, l2 - r2, 3, 8), c2, at(0, -l2 / 2, 0));
		if (foot) b.as('leather').add(new T.CapsuleGeometry(0.055, 0.13, 3, 8), 0xf4f4f4, at(0, -l2 - 0.02, 0.05, Math.PI / 2)); else b.ball(0.05, 0, -l2 - 0.03, 0, skin);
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
const LEAF = [0.004, 0.504, 0.496, 0.996], NEEDLE = [0.004, 0.004, 0.496, 0.496], BARK = [0.52, 0.02, 0.98, 0.48];
const shade = (hex, k) => new T.Color(hex).multiplyScalar(k);
const vec = (x, y, z) => new T.Vector3(x, y, z);

// Trunk and crown share the same origin. The crown is separate because its fronds have a material of their own.
const palmTop = () => { let x = 0, y = 0; for (let i = 0; i < 7; ++i) { x += 0.03 + i * 0.045; y += 0.95; } return [x, y]; };
function palmGeometry()
{
	const b = new Builder(), [tx, ty] = palmTop(); b.rect = BARK; let x = 0, y = 0;
	for (let i = 0; i < 7; ++i) { const dx = 0.03 + i * 0.045; b.cyl(0.15 - i * 0.009, 0.2 - i * 0.01, 1.02, x + dx / 2, y + 0.48, 0, shade(0xa88a66, 0.7 + i * 0.05), 7, 0, -dx); x += dx; y += 0.95; }
	b.ball(0.2, tx, ty + 0.04, 0, 0x8a7a48, 1, 1.3); for (let i = 0; i < 5; ++i) b.ball(0.15, tx + Math.cos(i * 1.26) * 0.25, ty - 0.17 - (i % 2) * 0.1, Math.sin(i * 1.26) * 0.25, i % 2 ? 0x7a5a2c : 0x7f8a3a);
	return b.build();
}

// Every frond is a curved strip, folded along its rib. The alpha map cuts the leaflets out of it.
export function frondGeometry()
{
	const p = [], n = [], uv = [], col = [], [tx, ty] = palmTop(), SEG = 8, a = vec(0, 0, 0), b = vec(0, 0, 0), c = vec(0, 0, 0);
	for (let i = 0; i < 17; ++i)
	{
		const old = i >= 15, az = i * 2.39996, young = 1 - Math.min(1, i / 14), rise = old ? -0.75 : 1.3 - (1 - young) * 1.15, bend = old ? 0.75 : 1.25 + (i % 3) * 0.22, len = (3.5 - young * 0.7) * (0.94 + (i % 4) * 0.05), out = vec(Math.cos(az), 0, Math.sin(az)), side = vec(-Math.sin(az), 0, Math.cos(az)), half = 0.8, rows = [];
		const pos = vec(tx, ty + 0.1, 0).addScaledVector(out, 0.1), tint = shade(old ? 0xc79a5c : 0xffffff, old ? 0.8 : 0.72 + (1 - Math.abs(young - 0.4)) * 0.34);
		for (let s = 0; s <= SEG; ++s)
		{
			const t = s / SEG, el = rise - bend * Math.pow(t, 1.25), up = out.clone().multiplyScalar(-Math.sin(el)).addScaledVector(vec(0, 1, 0), Math.cos(el)), fold = 0.3 + t * 0.5 + (old ? 0.35 : 0), roll = Math.sin(i * 1.7) * 0.35 * t;
			const row = [-1, 1].map(k => { const f = fold + roll * k, d = side.clone().multiplyScalar(k * Math.cos(f)).addScaledVector(up, -Math.sin(f)), q = up.clone().multiplyScalar(Math.cos(f)).addScaledVector(side, k * Math.sin(f)); return { edge: pos.clone().addScaledVector(d, half), n: q }; });
			rows.push({ c: pos.clone(), row, t }); pos.addScaledVector(out, Math.cos(el) * len / SEG).addScaledVector(vec(0, 1, 0), Math.sin(el) * len / SEG);
		}
		for (let s = 0; s < SEG; ++s) for (const k of [0, 1])
		{
			const A = rows[s], B = rows[s + 1], U = k, inner = r => [r.c, r.row[k].n, 0.5, r.t], outer = r => [r.row[k].edge, r.row[k].n, U, r.t];
			for (const tri of [[inner(A), outer(A), outer(B)], [inner(A), outer(B), inner(B)]])
			{
				a.copy(tri[0][0]); b.copy(tri[1][0]).sub(a); c.copy(tri[2][0]).sub(a); if (b.cross(c).dot(tri[0][1]) < 0) tri.reverse();	// The upper side is the front
				for (const [v, m, x, y] of tri) { p.push(v.x, v.y, v.z); n.push(m.x, m.y, m.z); uv.push(x, y); const d = 0.5 + 0.5 * Math.min(1, y * 2.6); col.push(tint.r * d, tint.g * d, tint.b * d); }
			}
		}
	}
	const g = new T.BufferGeometry(); for (const [k, d, s] of [['position', p, 3], ['normal', n, 3], ['uv', uv, 2], ['color', col, 3]]) g.setAttribute(k, new T.Float32BufferAttribute(d, s));
	return g;
}

// Foliage is lit as one round volume instead of as separate flat cards
function softNormals(b, centre, from)
{
	for (let i = 0; i < b.p.length; i += 3) if (b.uv[i / 3 * 2] < 0.5 || b.uv[i / 3 * 2 + 1] > 0.5) { const n = vec(b.p[i] - centre.x, b.p[i + 1] - centre.y, b.p[i + 2] - centre.z).normalize(); if (b.p[i + 1] > from - 3) { b.n[i] = n.x; b.n[i + 1] = n.y; b.n[i + 2] = n.z; } }
	return b.build();
}

function crown(b, blobs, count, size, rect, tint, seed)
{
	let s = seed; const R = () => (s = (s * 16807) % 2147483647) / 2147483647, low = Math.min(...blobs.map(o => o[1] - o[3])), top = Math.max(...blobs.map(o => o[1] + o[3]));
	for (const [x, y, z, r, flat] of blobs) for (let i = 0; i < count; ++i)
	{
		const cy = 1 - 2 * (i + 0.5) / count, sr = Math.sqrt(1 - cy * cy), a = i * 2.4 + seed, n = vec(Math.cos(a) * sr, cy, Math.sin(a) * sr), c = vec(x + n.x * r * 0.62, y + n.y * r * 0.62 * flat, z + n.z * r * 0.62);
		const right = vec(-Math.sin(a) + (R() - 0.5) * 0.7, (R() - 0.5) * 0.8, Math.cos(a) + (R() - 0.5) * 0.7).normalize(), up = vec(0, 0, 0).crossVectors(right, n).normalize(), k = r * size * (0.85 + R() * 0.3);
		if (up.y < 0) up.negate(); const li = v => shade(tint, 0.3 + 0.95 * Math.min(1, Math.max(0, (v - low) / (top - low))) + R() * 0.08); b.card(c, right.multiplyScalar(k), up.clone().multiplyScalar(k), n, li(c.y - k * 0.6), li(c.y + k * 0.6), rect);
	}
	return softNormals(b, vec(0, low - 0.4, 0), low);
}

function leafyGeometry()
{
	const b = new Builder(); b.rect = BARK;
	b.cyl(0.17, 0.32, 2.7, 0, 1.3, 0, 0x7d5c44, 8).cyl(0.09, 0.15, 1.9, 0.55, 3, 0, 0x7d5c44, 6, 0, -0.7).cyl(0.08, 0.14, 1.8, -0.45, 3, 0.3, 0x7d5c44, 6, 0.25, 0.65);
	return crown(b, [[0, 4.5, 0, 1.75, 0.85], [1.3, 3.8, 0.4, 1.3, 0.85], [-1.2, 3.9, 0.7, 1.3, 0.85], [0.1, 3.7, -1.3, 1.3, 0.85], [-0.2, 5.5, 0.1, 1.15, 0.85]], 13, 0.74, LEAF, 0xc9e8a4, 7);
}

function araucariaGeometry()
{
	const b = new Builder(); b.rect = BARK; b.cyl(0.14, 0.32, 8.2, 0, 4.1, 0, 0x7a5f4c, 8); const blobs = [];
	for (const [y, r, m] of [[5.6, 1.5, 5], [6.8, 2.2, 7], [7.9, 2.7, 9]]) for (let i = 0; i < m; ++i) { const a = i / m * Math.PI * 2 + y; b.cyl(0.03, 0.07, r, Math.cos(a) * r / 2, y + 0.1, Math.sin(a) * r / 2, 0x6b5442, 5, Math.sin(a) * 1.35, -Math.cos(a) * 1.35); blobs.push([Math.cos(a) * r, y + 0.45, Math.sin(a) * r, 0.85, 0.6]); }
	blobs.push([0, 8.5, 0, 1.2, 0.5]); return crown(b, blobs, 5, 0.85, NEEDLE, 0x9fd6b0, 5);
}
export const treeGeometries = () => [palmGeometry(), leafyGeometry(), araucariaGeometry()];

// ---- Props ----------------------------------------------------------------------------------
export function kiteGeometry()
{
	const b = new Builder().as('canvas'), v = (x, y) => new T.Vector3(x, y, 0), c = v(0, 0.1), P = [v(0, 0.75), v(0.5, 0.1), v(0, -0.6), v(-0.5, 0.1)], K = [0xff5a3c, 0xffd23f, 0x20a39e, 0xffffff];
	P.forEach((p, i) => { const n = P[(i + 1) % 4]; b.quad(p, n, c, c, K[i]).quad(n, p, c, c, K[i]); });
	b.cyl(0.015, 0.015, 1.35, 0, 0.07, 0, 0x7a4b2a, 5).cyl(0.015, 0.015, 1, 0, 0.1, 0, 0x7a4b2a, 5, 0, Math.PI / 2);
	for (let i = 0; i < 4; ++i) b.box(0.16, 0.05, 0.02, i % 2 ? 0.05 : -0.05, -0.75 - i * 0.2, 0, K[i], 0, 0, i % 2 ? 0.5 : -0.5);
	return b.build();
}
export const crateGeometry = () => { const b = new Builder().box(1, 1, 1, 0, 0, 0, 0xc48a4d); for (const s of [-1, 1]) for (const y of [-0.42, 0.42]) b.box(1.04, 0.14, 0.05, 0, y, s * 0.5, 0x9a6531).box(0.05, 0.14, 1.04, s * 0.5, y, 0, 0x9a6531); return b.build(); };
export const barrelGeometry = () => new Builder().as('enamel').cyl(0.36, 0.36, 1, 0, 0, 0, 0x2a7f9e, 16).cyl(0.375, 0.375, 0.06, 0, 0.18, 0, 0xf4f4f4, 16).cyl(0.375, 0.375, 0.06, 0, -0.18, 0, 0xf4f4f4, 16).build();
export const coneGeometry = () => new Builder().as('plastic').cyl(0.04, 0.2, 0.66, 0, 0.02, 0, 0xff6a2b, 12).cyl(0.1, 0.145, 0.16, 0, 0.06, 0, 0xffffff, 12).box(0.5, 0.06, 0.5, 0, -0.32, 0, 0xe85a1f).build();
export function ballGeometry()
{
	const g = new T.SphereGeometry(0.45, 24, 14).toNonIndexed(), c = [], K = [0xffffff, 0xff5a3c, 0xffd23f, 0x20a39e, 0xffffff, 0x2b59c3].map(k => new T.Color(k));
	for (let i = 0; i < g.attributes.position.count; ++i) { const k = K[Math.min(5, Math.floor([0, 1, 2].reduce((a, k) => a + g.attributes.uv.getX(i - i % 3 + k) / 3, 0) * 5.99))]; c.push(k.r, k.g, k.b); }
	g.setAttribute('color', new T.Float32BufferAttribute(c, 3));
	return g;
}
