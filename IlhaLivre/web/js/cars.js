// The road cars in the game. Their shapes come from tools/cars.js and are packed by tools/bake_cars.js, this unpacks them and puts them on wheels.
import * as T from 'three';
import { MeshoptDecoder } from '../vendor/meshopt_decoder.js';
import { SPECS, groundOf } from './specs.js';
import { Kit, V, place } from './kit.js';
import { coat } from './materials.js';
import { seated } from './people.js';
import { makeKit, makeWheel, wheelSpace, wheelWidth } from './bodykit.js';

let baked; const cache = {};
export async function load() { baked = (await import('../vendor/cars.js')).default; await MeshoptDecoder.ready; }
export const isCar = type => type in baked;
const bytes = text => Uint8Array.from(atob(text), c => c.charCodeAt(0));

// Three levels of detail that share one set of vertices
function levels(type)
{
	if (cache[type]) return cache[type];
	const { n, v, levels, pipes, seat, shape } = baked[type], raw = new Uint8Array(n * 16); MeshoptDecoder.decodeVertexBuffer(raw, n, 16, bytes(v));
	const d = new DataView(raw.buffer), f = k => new Float32Array(n * k), p = f(3), c = f(3), s = f(3), w = f(4), m = new Int8Array(n * 3), b = new Uint16Array(n * 4);
	for (let i = 0, o = 0; i < n; ++i, o += 16)
	{
		for (let a = 0; a < 3; ++a) { p[i * 3 + a] = d.getInt16(o + a * 2, true) / 8192; m[i * 3 + a] = d.getInt8(o + 8 + a); c[i * 3 + a] = (d.getUint8(o + 12 + a) / 255) ** 2; }
		const k = d.getUint8(o + 15); s[i * 3] = d.getUint8(o + 11) / 255; s[i * 3 + 1] = (k >> 2) / 50; s[i * 3 + 2] = k & 3; b[i * 4] = d.getUint8(o + 6); w[i * 4] = 1;
	}
	const A = { position: new T.BufferAttribute(p, 3), normal: new T.BufferAttribute(m, 3, true), color: new T.BufferAttribute(c, 3), surf: new T.BufferAttribute(s, 3), skinIndex: new T.BufferAttribute(b, 4), skinWeight: new T.BufferAttribute(w, 4) };
	return cache[type] = { pipes, seat, shape, geos: levels.map(l =>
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
	fitting(o, type, mesh, root, mats, paint); return o;
}

// ---- Body kits ------------------------------------------------------------------------------
export const shapeOf = type => type in baked ? levels(type).shape : null;
// The same car without its own wheels, for when others are fitted
function bare(type)
{
	const c = levels(type); if (c.bare) return c.bare;
	return c.bare = c.geos.map(g => { const bone = g.attributes.skinIndex.array, from = g.index.array, out = [], n = new T.BufferGeometry(); for (const k in g.attributes) n.setAttribute(k, g.attributes[k]); for (const q of g.groups) { const start = out.length; for (let i = q.start; i < q.start + q.count; i += 3) if (!bone[from[i] * 4]) out.push(from[i], from[i + 1], from[i + 2]); if (out.length > start) n.addGroup(start, out.length - start, q.materialIndex); } n.setIndex(new T.BufferAttribute(new from.constructor(out), 1)); return n; });
}
const DROP = [0, 0.03, 0.055, -0.05], lampColors = new Map();
export const lampMats = lampColors;		// Coloured head lamps, scene.js lights them at night
function lampOf(color, plain) { if (!color) return plain; let m = lampColors.get(color); if (!m) { m = plain.clone(); m.color.set(color).lerp(new T.Color(0xffffff), 0.1); m.emissive.set(color); lampColors.set(color, m); } return m; }
function fitting(o, type, mesh, root, mats, paint)
{
	const { geos, shape } = levels(type), s = SPECS[type], G = groundOf(s), art = paint.userData.art; let kit = null, rims = [], key = '';
	art.uSpan.value.set(shape.F, shape.B); art.uDoor.value.set((s.axle[0] + s.axle[1]) / 2 + 0.08, G + (shape.deck[20] + shape.floor[20]) / 2 + 0.03);
	o.drop = 0;
	o.fit = on =>
	{
		art.uArt.value = on.art ?? 0; art.uInk.value.set(on.ink ?? 0x101214); mesh.material[3] = lampOf(on.lamp, mats.head); if (kit) kit.material = mesh.material;
		const now = JSON.stringify([on.fender, on.front, on.side, on.rear, on.wing, on.wheel, on.rim, on.low]); if (now === key) return; key = now;
		if (kit) { kit.geometry.dispose(); o.remove(kit); kit = null; } if (rims.length) { rims[0].geometry.dispose(); rims.forEach(r => r.removeFromParent()); rims = []; }
		if (on.fender || on.front || on.side || on.rear || on.wing) { kit = new T.Mesh(makeKit(type, shape, on), mesh.material); kit.castShadow = true; kit.renderOrder = 2; o.add(kit); }
		if (on.wheel) { const g = makeWheel(s.radius, shape.wheel[0], wheelWidth(shape, on), on.wheel, on.rim ?? 0); rims = o.wheels.map((b, i) => { const r = new T.Mesh(g, mesh.material); r.rotation.y = i % 2 ? Math.PI : 0; r.castShadow = true; b.add(r); return r; }); }
		const was = o.drop; o.drop = DROP[on.low ?? 0]; root.position.y = o.driver.position.y = -o.drop; if (kit) kit.position.y = -o.drop; o.wheels.forEach((b, i) => { b.position.y += o.drop - was; b.position.x = (i % 2 ? -1 : 1) * (s.track / 2 + wheelSpace(on)); });
	};
	const plain = o.detail; o.detail = far => { plain(far); const close = far < 90; if (kit) kit.visible = close; if (!rims.length) return; rims.forEach(r => r.visible = close); if (close) { const g = bare(type)[geos.indexOf(mesh.geometry)]; mesh.geometry = g; } };
}
