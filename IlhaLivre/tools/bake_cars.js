// Runs the car generator once, while the game is put together. Each car is reduced to three levels of detail with meshoptimizer, packed into
// 16 bytes per vertex, compressed, and written as a module that the page can import. Loading takes milliseconds instead of seconds.
import { writeFileSync } from 'node:fs';
import { MeshoptSimplifier as S } from 'meshoptimizer/simplifier';
import { MeshoptEncoder as E } from 'meshoptimizer/encoder';
import { carGeometry, TYPES } from './cars.js';

await S.ready; await E.ready;
// Share of the triangles to keep and the largest error in metres
const LEVELS = [[0.3, 0.0016], [0.07, 0.012], [0.018, 0.05]], cars = {};
const base64 = a => Buffer.from(a.buffer, a.byteOffset, a.byteLength).toString('base64');
for (const type of TYPES)
{
	const { full: g, pipes, seat, shape } = carGeometry(type), pos = g.attributes.position.array, all = g.index.array, levels = [], used = new Map(), order = [], remap = i => { let k = used.get(i); if (k === undefined) used.set(i, k = order.push(i) - 1); return k; }, scale = S.getScale(pos, 3);
	for (const [share, error] of LEVELS)
	{
		const index = [], groups = [];
		for (const o of g.groups)
		{
			const part = Uint32Array.from(all.subarray(o.start, o.start + o.count)), target = Math.max(36, Math.floor(o.count / 3 * share) * 3), [r] = S.simplify(part, pos, 3, target, error / scale, ['Sparse', ...(share < 0.2 ? ['Prune'] : [])]);
			if (r.length) { groups.push([index.length, r.length, o.materialIndex]); for (const i of r) index.push(remap(i)); }
		}
		levels.push({ groups, index });
	}
	const n = order.length, bytes = new Uint8Array(n * 16), v = new DataView(bytes.buffer), A = g.attributes, q8 = x => Math.max(-127, Math.min(127, Math.round(x * 127)));
	order.forEach((i, k) =>
	{
		const o = k * 16; for (let a = 0; a < 3; ++a) { v.setInt16(o + a * 2, Math.round(pos[i * 3 + a] * 8192), true); v.setInt8(o + 8 + a, q8(A.normal.array[i * 3 + a])); v.setUint8(o + 12 + a, Math.round(Math.sqrt(A.color.array[i * 3 + a]) * 255)); }
		v.setUint8(o + 6, A.skinIndex.array[i * 4]); v.setUint8(o + 11, Math.round(A.surf.array[i * 3] * 255)); v.setUint8(o + 15, Math.round(A.surf.array[i * 3 + 1] * 50) * 4 + A.surf.array[i * 3 + 2]);
	});
	cars[type] = { n, v: base64(E.encodeVertexBuffer(bytes, n, 16)), levels: levels.map(l => ({ groups: l.groups, count: l.index.length, i: base64(E.encodeIndexBuffer(new Uint8Array(Uint32Array.from(l.index).buffer), l.index.length, 4)) })), pipes, seat, shape };
	console.log(type.padEnd(9), `${all.length / 3} triangles, kept ${levels.map(l => l.index.length / 3).join(' / ')}, ${n} vertices`);
}
const out = `export default ${JSON.stringify(cars)};\n`; writeFileSync(new URL('../web/vendor/cars.js', import.meta.url), out); console.log(`web/vendor/cars.js ${(out.length / 1e6).toFixed(2)} MB`);
