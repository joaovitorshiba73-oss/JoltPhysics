// Puts many shapes into one geometry with a material number per part. Shared by the car generator in tools/ and by the game.
import * as T from 'three';
import { SURFACES } from './materials.js';

export const V = (x, y, z) => new T.Vector3(x, y, z), UP = V(0, 1, 0), HALF_PI = Math.PI / 2, one = V(1, 1, 1);
export const place = (x, y, z, rx = 0, ry = 0, rz = 0, s = one) => new T.Matrix4().compose(V(x, y, z), new T.Quaternion().setFromEuler(new T.Euler(rx, ry, rz)), s);
export const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
export const GROUPS = ['paint', 'parts', 'glass', 'head', 'tail', 'paint2'];

// A look is [group, colour, surface]
export class Kit
{
	constructor() { this.lists = GROUPS.map(() => ({ p: [], n: [], c: [], s: [], b: [] })); this.colors = new Map(); }
	vertex(l, look, x, y, z, nx, ny, nz, bone) { let c = this.colors.get(look[1]); if (!c) this.colors.set(look[1], c = new T.Color(look[1])); l.p.push(x, y, z); l.n.push(nx, ny, nz); l.c.push(c.r, c.g, c.b); l.s.push(...SURFACES[look[2] ?? 'plastic']); l.b.push(bone); }
	add(look, geo, matrix = null, bone = 0) { const g = geo.index ? geo.toNonIndexed() : geo.clone(), l = this.lists[GROUPS.indexOf(look[0])]; if (matrix) g.applyMatrix4(matrix); const p = g.attributes.position, n = g.attributes.normal, turned = matrix && matrix.determinant() < 0; for (let i = 0; i < p.count; ++i) { const j = turned ? i - i % 3 + 2 - i % 3 : i; this.vertex(l, look, p.getX(j), p.getY(j), p.getZ(j), n.getX(j), n.getY(j), n.getZ(j), bone); } return this; }
	shell(s) { for (const [a, b, c, look] of s.tris) for (const v of [a, b, c]) this.vertex(this.lists[GROUPS.indexOf(look[0])], look, ...v, 0); return this; }
	box(look, w, h, d, x, y, z, rx = 0, ry = 0, rz = 0, r = 0.02) { return this.add(look, softBox(w, h, d, Math.min(r, w / 2.1, h / 2.1, d / 2.1)), place(x, y, z, rx, ry, rz)); }
	rod(look, a, b, r, seg = 10) { const p = V(...a), q = V(...b), d = q.clone().sub(p); return this.add(look, new T.CapsuleGeometry(r, d.length(), 3, seg), new T.Matrix4().compose(p.add(q).multiplyScalar(0.5), new T.Quaternion().setFromUnitVectors(UP, d.normalize()), one)); }
	tube(look, pts, r, seg = 24, round = 10) { return this.add(look, new T.TubeGeometry(new T.CatmullRomCurve3(pts.map(p => V(...p))), seg, r, round)); }
	// Indexed, with equal vertices shared. One group per material number.
	build()
	{
		const at = new Map(), p = [], n = [], c = [], s = [], si = [], sw = [], index = [], g = new T.BufferGeometry(), q = (v, k) => Math.round(v * k);
		this.lists.forEach((l, m) =>
		{
			const start = index.length;
			for (let i = 0; i < l.b.length; ++i)
			{
				const a = i * 3, key = `${m},${q(l.p[a], 4e3)},${q(l.p[a + 1], 4e3)},${q(l.p[a + 2], 4e3)},${q(l.n[a], 40)},${q(l.n[a + 1], 40)},${q(l.n[a + 2], 40)},${q(l.c[a], 200)},${q(l.c[a + 1], 200)},${q(l.s[a], 99)},${l.b[i]}`; let k = at.get(key);
				if (k === undefined) { k = p.length / 3; at.set(key, k); p.push(l.p[a], l.p[a + 1], l.p[a + 2]); n.push(l.n[a], l.n[a + 1], l.n[a + 2]); c.push(l.c[a], l.c[a + 1], l.c[a + 2]); s.push(l.s[a], l.s[a + 1], l.s[a + 2]); si.push(l.b[i], 0, 0, 0); sw.push(1, 0, 0, 0); } index.push(k);
			}
			if (index.length > start) g.addGroup(start, index.length - start, m);
		});
		const f = (name, a, k) => g.setAttribute(name, new T.Float32BufferAttribute(a, k)); f('position', p, 3); f('normal', n, 3); f('color', c, 3); f('surf', s, 3); f('skinWeight', sw, 4); g.setAttribute('skinIndex', new T.Uint16BufferAttribute(si, 4)); g.setIndex(index); return g;
	}
}
const boxes = new Map();
export function softBox(w, h, d, r)
{
	const key = `${w},${h},${d},${r}`; if (boxes.has(key)) return boxes.get(key);
	const g = new T.BoxGeometry(1, 1, 1, 3, 3, 3).toNonIndexed(), p = g.attributes.position, n = g.attributes.normal, v = V(0, 0, 0), c = V(0, 0, 0), step = (t, l) => Math.abs(t) > 0.4 ? Math.sign(t) * l / 2 : Math.sign(t) * (l / 2 - r);
	for (let i = 0; i < p.count; ++i) { v.set(step(p.getX(i), w), step(p.getY(i), h), step(p.getZ(i), d)); c.set(clamp(v.x, r - w / 2, w / 2 - r), clamp(v.y, r - h / 2, h / 2 - r), clamp(v.z, r - d / 2, d / 2 - r)); v.sub(c); if (v.lengthSq() < 1e-12) v.fromBufferAttribute(n, i); v.normalize(); n.setXYZ(i, v.x, v.y, v.z); p.setXYZ(i, c.x + v.x * r, c.y + v.y * r, c.z + v.z * r); }
	boxes.set(key, g); return g;
}
export const lathe = (pts, seg = 36) => new T.LatheGeometry(pts.map(([x, r]) => new T.Vector2(r, x)), seg).rotateZ(-HALF_PI);		// Turned around the axle, points from +x to -x wind outwards
