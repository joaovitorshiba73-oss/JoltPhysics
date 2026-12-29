// The road cars in the game. Their shapes come from tools/cars.js and are packed by tools/bake_cars.js, this unpacks them and puts them on wheels.
import * as T from 'three';
import { MeshoptDecoder } from '../vendor/meshopt_decoder.js';
import { SPECS, groundOf } from './specs.js';
import { Kit, V, place } from './kit.js';
import { coat } from './materials.js';
import { seated } from './people.js';

let baked; const cache = {};
export async function load() { baked = (await import('../vendor/cars.js')).default; await MeshoptDecoder.ready; }
export const isCar = type => type in baked;
const bytes = text => Uint8Array.from(atob(text), c => c.charCodeAt(0));

// Three levels of detail that share one set of vertices
function levels(type)
{
	if (cache[type]) return cache[type];
	const { n, v, levels, pipes, seat } = baked[type], raw = new Uint8Array(n * 16); MeshoptDecoder.decodeVertexBuffer(raw, n, 16, bytes(v));
	const d = new DataView(raw.buffer), f = k => new Float32Array(n * k), p = f(3), c = f(3), s = f(3), w = f(4), m = new Int8Array(n * 3), b = new Uint16Array(n * 4);
	for (let i = 0, o = 0; i < n; ++i, o += 16)
	{
		for (let a = 0; a < 3; ++a) { p[i * 3 + a] = d.getInt16(o + a * 2, true) / 8192; m[i * 3 + a] = d.getInt8(o + 8 + a); c[i * 3 + a] = (d.getUint8(o + 12 + a) / 255) ** 2; }
		const k = d.getUint8(o + 15); s[i * 3] = d.getUint8(o + 11) / 255; s[i * 3 + 1] = (k >> 2) / 50; s[i * 3 + 2] = k & 3; b[i * 4] = d.getUint8(o + 6); w[i * 4] = 1;
	}
	const A = { position: new T.BufferAttribute(p, 3), normal: new T.BufferAttribute(m, 3, true), color: new T.BufferAttribute(c, 3), surf: new T.BufferAttribute(s, 3), skinIndex: new T.BufferAttribute(b, 4), skinWeight: new T.BufferAttribute(w, 4) };
	return cache[type] = { pipes, seat, geos: levels.map(l =>
	{
		const g = new T.BufferGeometry(), out = new Uint8Array(l.count * 4); MeshoptDecoder.decodeIndexBuffer(out, l.count, 4, bytes(l.i)); g.setIndex(new T.BufferAttribute(n < 65536 ? new Uint16Array(new Uint32Array(out.buffer)) : new Uint32Array(out.buffer), 1));
		for (const k in A) g.setAttribute(k, A[k]); for (const q of l.groups) g.addGroup(...q); return g;
	}) };
}

const REACH = [16, 48];		// Metres up to which the first and second level are used
export function makeRoadCar(type, color, look, mats)
{
	const { geos, pipes, seat } = levels(type), s = SPECS[type], o = new T.Group(), paint = coat(color), G = groundOf(s), mesh = new T.SkinnedMesh(geos[1], [paint, mats.parts, mats.glass, mats.head, mats.tail, mats.white ??= coat(0xf1ecdd)]), root = new T.Bone();
	o.wheels = [0, 1, 2, 3].map(i => { const b = new T.Bone(); b.rotation.order = 'YXZ'; b.position.set((i % 2 ? -1 : 1) * s.track / 2, G + s.radius, s.axle[i >> 1]); root.add(b); return b; });
	mesh.add(root); root.updateMatrixWorld(true); mesh.bind(new T.Skeleton([root, ...o.wheels]), new T.Matrix4()); mesh.boundingSphere = new T.Sphere(V(0, 0.2, 0), 3.2); mesh.boundingBox = new T.Box3(V(-1.2, -1, -2.9), V(1.2, 1.5, 2.9)); mesh.castShadow = true; mesh.renderOrder = 2;
	o.add(mesh); o.driver = new T.Mesh(seated(seat, look), mats.parts); o.add(o.driver); o.paint = paint; o.pipes = pipes;
	o.detail = far => { const g = geos[far < REACH[0] ? 0 : far < REACH[1] ? 1 : 2]; if (mesh.geometry !== g) mesh.geometry = g; };
	return o;
}
