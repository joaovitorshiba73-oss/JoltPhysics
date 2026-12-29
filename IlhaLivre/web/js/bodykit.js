// Parts that are bolted onto a road car: fender flares, splitters, skirts, diffusers, wings and wheels. They are shaped along the
// outlines that tools/cars.js measured, so that the same part fits every car. Heights are above the road, z runs forwards.
import * as T from 'three';
import { Kit, V, place, lathe, clamp, HALF_PI, softBox } from './kit.js';
import { SPECS, groundOf } from './specs.js';

const PAINT = ['paint', 0xffffff, 'enamel'], BLACK = ['parts', 0x0a0b0c, 'plastic'], CARBON = ['parts', 0x15171a, 'enamel'], STEEL = ['parts', 0x9da2a6, 'steel'], CHROME = ['parts', 0xeef0f2, 'chrome'], RUBBER = ['parts', 0x161617, 'rubber'], TAIL = ['tail', 0xffffff, 'glazing'];
export const RIMS = [['Branca', 0xf2f3f4, 'enamel'], ['Cromada', 0xeef0f2, 'chrome'], ['Preta', 0x111315, 'enamel'], ['Dourada', 0xc9982e, 'alloy'], ['Grafite', 0x55595f, 'alloy'], ['Laranja', 0xe8591c, 'enamel'], ['Azul', 0x1f55b5, 'enamel']];
const WIDER = [0, 0.03, 0.085, 0.065], SPACER = [0, 0.02, 0.075, 0.05];
const smooth = (a, b, v) => { const t = clamp((v - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); };

// Closed rings joined into a skin. Edges listed in soft are shaded round, the others stay sharp. The outside is found from the volume.
function skin(kit, look, rings, soft = [])
{
	const m = rings[0].length, n = rings.length, sub = (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]], cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
	const faces = (list, a, b, c, d) => list.push([a, b, c], [a, c, d]);
	const strips = []; for (let j = 0; j < m; ++j) { const last = strips.at(-1); if (last && soft.includes(j)) last.push(j); else strips.push([j]); }
	const out = []; let volume = 0;
	for (const strip of strips)
	{
		const cols = [...strip, (strip.at(-1) + 1) % m], w = cols.length, p = rings.flatMap(r => cols.map(j => r[j])), t = []; for (let i = 0; i < n - 1; ++i) for (let j = 0; j < w - 1; ++j) faces(t, i * w + j, i * w + j + 1, (i + 1) * w + j + 1, (i + 1) * w + j); out.push([p, t]);
	}
	for (const [r, turn] of [[rings[0], true], [rings[n - 1], false]]) { const c = [0, 1, 2].map(a => r.reduce((o, p) => o + p[a], 0) / m), t = []; for (let j = 0; j < m; ++j) t.push(turn ? [m, (j + 1) % m, j] : [m, j, (j + 1) % m]); out.push([[...r, c], t]); }
	for (const [p, t] of out) for (const [a, b, c] of t) { const q = cross(p[b], p[c]); volume += p[a][0] * q[0] + p[a][1] * q[1] + p[a][2] * q[2]; }
	for (const [p, t] of out)
	{
		const N = p.map(() => [0, 0, 0]), index = []; for (const f of t) { const [a, b, c] = volume < 0 ? [f[0], f[2], f[1]] : f, q = cross(sub(p[b], p[a]), sub(p[c], p[a])); for (const i of [a, b, c]) for (let k = 0; k < 3; ++k) N[i][k] += q[k]; index.push(a, b, c); }
		const g = new T.BufferGeometry(); g.setAttribute('position', new T.Float32BufferAttribute(p.flat(), 3)); g.setAttribute('normal', new T.Float32BufferAttribute(N.flatMap(v => { const l = Math.hypot(...v) || 1; return v.map(x => x / l); }), 3)); g.setIndex(index); kit.add(look, g);
	}
}

export function makeKit(type, shape, on)
{
	const kit = new Kit(), s = SPECS[type], { F, B, R, arch, round, bow, crown, hatch, lip, roofW } = shape, G = groundOf(s), wide = WIDER[on.fender] ?? 0, sides = [1, -1];
	const at = name => z => { const l = shape[name], t = clamp((z - B) / (F - B), 0, 1) * (l.length - 1), i = Math.min(l.length - 2, Math.floor(t)); return l[i] + (l[i + 1] - l[i]) * (t - i); }, deck = at('deck'), floor = at('floor'), plan = at('plan'), low = at('low');

	// ---- Fender flares, arched over the wheels
	if (wide) for (let k = 0; k < 2; ++k) for (const m of sides)
	{
		const a = s.axle[k], [far, near] = shape.arches[k], [t0, t1] = shape.turn[k], edge = Math.max(...near) + wide, rings = [];
		for (let i = 0; i <= 28; ++i)
		{
			const q = -t0 + (Math.PI + t0 + t1) * i / 28, c = Math.cos(q), n = Math.sin(q), P = (r, x) => [m * x, Math.max(0.06, R + n * r), a + c * r], x1 = far[i], ends = 0.55 + 0.45 * smooth(0, 0.3, Math.min(i, 28 - i) / 28), x0 = near[i] + (edge - near[i]) * ends, ring = [P(arch + 0.13, x1 - 0.05), P(arch + 0.125, x1 + 0.006)];
			for (const t of [0.25, 0.5, 0.75, 1]) { const e = Math.sin(t * HALF_PI); ring.push(P(arch + 0.125 - 0.115 * t ** 1.5, x1 + (x0 - x1) * e)); }
			ring.push(P(arch - 0.004, x0 - 0.006), P(arch - 0.004, Math.min(near[i], x0) - 0.09), P(arch + 0.05, x1 - 0.09)); rings.push(ring);
			if (on.fender > 1 && i % 3 === 2) kit.add(STEEL, new T.SphereGeometry(0.011, 8, 6), place(...P(arch + 0.108, x1 + (x0 - x1) * 0.32 + 0.004)));
		}
		skin(kit, on.fender === 3 ? BLACK : PAINT, rings, [2, 3, 4, 5]);
	}

	// ---- Outline of the bumper, from behind one front wheel around the nose to the other side. e: 1 front, -1 rear
	const outline = (e, from) =>
	{
		const tip = e > 0 ? F : B, b = bow[e > 0 ? 0 : 1], half = [], reach = 0.9;
		for (let i = 0; i <= 14; ++i) { const z = from + (tip - e * round - from) * i / 14; half.push([low(z), z - e * b * bend(z, tip, e, reach)]); }
		for (const u of [0.55, 0.25, 0.08]) { const z = tip - e * round * u, d = round * u, cut = round - Math.sqrt(Math.max(0, round * round - (round - d) ** 2)); half.push([low(z) - cut, z - e * b * bend(z, tip, e, reach)]); }
		const w = low(tip) - round; for (let i = 0; i <= 8; ++i) { const x = w * (1 - i / 8); half.push([x, tip - e * b * (x / (w + round)) ** 2]); }
		const all = [...half, ...half.slice(0, -1).reverse().map(([x, z]) => [-x, z])];
		return all.map(([x, z], i) => { const [ax, az] = all[Math.max(0, i - 1)], [bx, bz] = all[Math.min(all.length - 1, i + 1)], l = Math.hypot(bx - ax, bz - az) || 1; let nx = (bz - az) / l, nz = -(bx - ax) / l; if (nx * x + nz * (z - (tip - e * 0.7)) < 0) { nx = -nx; nz = -nz; } return { x, z, nx, nz, y: floor(clamp(z, B, F)) }; });
	};
	const bend = (z, tip, e, reach) => smooth(0, 1, (e * (z - tip) + reach) / reach);
	const run = (look, path, section) => skin(kit, look, path.map((p, i) => section(p, i / (path.length - 1)).map(([o, y]) => [p.x + p.nx * o, y, p.z + p.nz * o])));
	const front = s.axle[0] + arch + 0.04, back = s.axle[1] - arch - 0.04;

	// ---- Front
	if (on.front)
	{
		const path = outline(1, front), swell = t => wide * 0.75 * (1 - smooth(0, 0.22, Math.min(t, 1 - t))), y = floor(F - 0.12);
		run(PAINT, path, (p, t) => [[-0.03, p.y + 0.1], [0.012 + swell(t), p.y + 0.07], [0.022 + swell(t), y - 0.045], [-0.05, y - 0.045]]);
		if (on.front > 1)
		{
			run(CARBON, path, (p, t) => { const o = 0.05 + 0.06 * smooth(0.1, 0.4, Math.min(t, 1 - t)) + swell(t); return [[-0.2, y - 0.043], [o, y - 0.043], [o, y - 0.062], [-0.2, y - 0.062]]; });
			const side = path[Math.round(path.length * 0.24)]; for (const m of sides)
			{
				for (const i of [0, 1]) { const p = path[8 + i * 3]; kit.box(CARBON, 0.15, 0.009, 0.24, m * (p.x + 0.045 + swell(0.12) * 0.6), y + 0.1 + i * 0.075, p.z, -0.26, m * 0.12, m * -0.1, 0.003); }
				kit.box(CARBON, 0.012, 0.13, 0.26, m * (side.x + side.nx * 0.09), y + 0.01, side.z + side.nz * 0.05 - 0.08, 0, m * 0.35, 0, 0.004);
				const x = m * plan(F) * 0.45, z = F - bow[0] * (x / plan(F)) ** 2; kit.rod(STEEL, [x, y + 0.13, z - 0.005], [x * 1.04, y - 0.045, z + 0.075], 0.007, 8);
			}
		}
	}

	// ---- Skirts between the wheels
	if (on.side) for (const m of sides)
	{
		const z0 = s.axle[1] + arch + 0.05, z1 = s.axle[0] - arch - 0.05, rings = [], blade = []; for (let i = 0; i <= 16; ++i)
		{
			const t = i / 16, z = z0 + (z1 - z0) * t, x = low(z), y = floor(z), o = 0.03 + wide * (0.75 * (1 - smooth(0, 0.35, t)) + 0.6 * smooth(0.72, 1, t));
			rings.push([[m * (x - 0.05), y + 0.12, z], [m * (x + 0.012 + o * 0.3), y + 0.1, z], [m * (x + o), y + 0.045, z], [m * (x + o), y - 0.05, z], [m * (x - 0.08), y - 0.05, z]]); blade.push([[m * (x - 0.05), y - 0.048, z], [m * (x + o + 0.06), y - 0.048, z], [m * (x + o + 0.06), y - 0.066, z], [m * (x - 0.05), y - 0.066, z]]);
		}
		skin(kit, on.side > 1 ? PAINT : BLACK, rings, [2]); if (on.side > 1) { skin(kit, CARBON, blade); const x = low(z0 + 0.12) + wide * 0.7 + 0.085; kit.box(CARBON, 0.012, 0.15, 0.24, m * x, floor(z0) + 0.01, z0 + 0.13, -0.2, 0, 0, 0.004); }
	}

	// ---- Tail
	if (on.rear)
	{
		const path = outline(-1, back), y = floor(B + 0.1), w = plan(B) * 0.78; run(PAINT, path, (p, t) => { const o = wide * 0.75 * (1 - smooth(0, 0.22, Math.min(t, 1 - t))), h = Math.min(t, 1 - t) < 0.22 ? 0.07 : 0.02; return [[-0.03, y + 0.09], [0.012 + o, y + 0.06], [0.018 + o, y - h], [-0.05, y - h]]; });
		const fins = on.rear > 1 ? 7 : 5, deep = on.rear > 1 ? 0.17 : 0.1, L = on.rear > 1 ? 0.62 : 0.42; kit.box(CARBON, w * 2, 0.014, L, 0, y - 0.04, B + L / 2 - 0.05, 0.2, 0, 0, 0.004);
		for (let i = 0; i < fins; ++i) kit.box(CARBON, 0.012, deep, L, (i - (fins - 1) / 2) * w * 2 / (fins - 0.6), y - 0.04 - deep * 0.3, B + L / 2 - (on.rear > 1 ? 0.1 : 0.05), 0.12, 0, 0, 0.004);
		if (on.rear > 1) for (const m of sides) kit.box(TAIL, 0.03, 0.06, 0.02, m * w * 0.96, y + 0.1, B + bow[1] * 0.5 - 0.015, 0, 0, 0, 0.006);
	}

	// ---- Wings
	const foil = (y, z, w, chord, tilt, look, droop = 0) =>
	{
		const sec = [], N = 12; for (let i = 0; i <= N; ++i) { const t = 0.5 - 0.5 * Math.cos(i / N * Math.PI); sec.push([t, 0.13 * Math.sqrt(t) * (1 - t) - 0.26 * t * (1 - t)]); } for (let i = N - 1; i > 0; --i) { const t = 0.5 - 0.5 * Math.cos(i / N * Math.PI); sec.push([t, -0.07 * Math.sqrt(t) * (1 - t) - 0.26 * t * (1 - t)]); }
		const rings = []; for (let k = 0; k <= 14; ++k) { const u = k / 7 - 1, c = Math.cos(tilt), n = Math.sin(tilt), y0 = y - droop * smooth(0.45, 1, Math.abs(u)); rings.push(sec.map(([a, b]) => [w * u, y0 + (b * c + a * n) * chord, z + chord / 2 - (a * c - b * n) * chord])); }
		skin(kit, look, rings, sec.map((_, i) => i).filter(i => i && i !== N));
	};
	if (on.wing && hatch)
	{
		const [z, y] = lip, w = roofW * 0.92; if (on.wing === 1) foil(y + 0.045, z - 0.08, w, 0.3, 0.06, PAINT, 0.03);
		else { foil(y + 0.15, z - 0.16, w, 0.3, 0.16, on.wing === 3 ? CARBON : PAINT); if (on.wing === 3) foil(y + 0.235, z - 0.27, w * 0.97, 0.15, 0.4, CARBON); for (const m of sides) kit.box(on.wing === 3 ? PAINT : CARBON, 0.014, 0.2, 0.36, m * (w + 0.004), y + 0.14, z - 0.17, 0, 0, 0, 0.004).box(CARBON, 0.02, 0.17, 0.13, m * w * 0.5, y + 0.055, z - 0.08, 0.25, 0, 0, 0.006); }
	}
	else if (on.wing === 1)
	{
		const w = plan(B + 0.25) * 0.86, rings = []; for (let i = 0; i <= 20; ++i) { const x = w * (i / 10 - 1), f = 1 - smooth(0.72, 1, Math.abs(x / w)), z = B + 0.02 + bow[1] * (x / w) ** 2 * 0.7, Y = q => deck(q) - crown * (x / w) ** 2, y0 = Y(B + 0.42), tip = Math.max(Y(B + 0.3), Y(B + 0.42)) + 0.02 + 0.09 * f; rings.push([[x, y0 - 0.05, z + 0.42], [x, y0 + 0.004, z + 0.4], [x, y0 + 0.022 + 0.02 * f, z + 0.24], [x, tip - 0.016, z + 0.06], [x, tip, z - 0.03], [x, tip - 0.018, z - 0.035], [x, Y(B + 0.12) - 0.04, z + 0.07]]); }
		skin(kit, PAINT, rings, [2, 3]);
	}
	else if (on.wing)
	{
		const big = on.wing === 3, zb = B + 0.2, yb = deck(B + 0.38), y = yb + (big ? 0.36 : 0.19), w = Math.min(0.92, plan(B + 0.5) * (big ? 0.98 : 0.88)), z = B + (big ? 0.06 : 0.14); foil(y, z, w, big ? 0.33 : 0.25, 0.14, big ? CARBON : PAINT); if (big) foil(y + 0.095, z - 0.17, w * 0.985, 0.13, 0.42, CARBON);
		for (const m of sides)
		{
			kit.box(big ? PAINT : CARBON, 0.014, big ? 0.24 : 0.14, big ? 0.44 : 0.29, m * (w + 0.005), y + 0.02, z - 0.03, 0, 0, 0, 0.005); const x = m * w * 0.52, rings = [];
			for (let i = 0; i <= 8; ++i) { const t = i / 8, h = yb - 0.05 + (y + 0.0 - yb + 0.04) * t, c = B + 0.42 + (z - B - 0.36) * t ** 1.5, l = 0.13 - 0.035 * t; rings.push([[x - 0.009, h, c - l], [x + 0.009, h, c - l], [x + 0.009, h, c + l], [x - 0.009, h, c + l]]); } skin(kit, CARBON, rings);
		}
	}
	const g = kit.build(); g.translate(0, G, 0); g.deleteAttribute('skinIndex'); g.deleteAttribute('skinWeight'); return g;
}

// ---- Wheels ---------------------------------------------------------------------------------
// style: 1 five spokes, 2 mesh, 3 covered fan, 4 six thick spokes. The face sits deep inside a polished lip. +x points outwards.
export function makeWheel(R, rim, width, style, color)
{
	const kit = new Kit(), r = Math.min(R - 0.055, rim + 0.018), h = width / 2, face = ['parts', ...RIMS[color].slice(1)], c = Math.min(0.03, (R - r) * 0.45), deep = h - 0.085;
	const side = [[h * 0.86, r - 0.002], [h * 0.95, r + 0.008], [h, r + (R - r) * 0.5]]; for (let i = 0; i <= 5; ++i) { const a = i / 5 * HALF_PI; side.push([h - c + c * Math.cos(a) - 0.003, R - c + c * Math.sin(a)]); }
	const tread = []; for (const x of [0.55, 0.18, -0.18, -0.55]) tread.push([(x + 0.05) * h, R], [(x + 0.035) * h, R - 0.007], [(x - 0.035) * h, R - 0.007], [(x - 0.05) * h, R]); kit.add(RUBBER, lathe([...side, ...tread, ...side.map(([x, y]) => [-x, y]).reverse()].reverse(), 44));
	// Lip and barrel
	kit.add(style === 3 ? face : CHROME, lathe([[deep - 0.01, r - 0.03], [h * 0.8, r - 0.022], [h * 0.93, r - 0.012], [h * 0.95, r + 0.002], [h * 0.86, r + 0.004]].reverse(), 44)); kit.add(['parts', 0x3a3d41, 'steel'], lathe([[-h * 0.9, r - 0.014], [deep, r - 0.028]], 36)).add(['parts', 0x232629, 'steel'], new T.CircleGeometry(r - 0.012, 30), place(-h * 0.6, 0, 0, 0, HALF_PI));
	kit.add(STEEL, new T.CylinderGeometry(r * 0.8, r * 0.8, 0.022, 32), place(deep - 0.1, 0, 0, 0, 0, HALF_PI)).box(['parts', 0xb3261e, 'enamel'], 0.07, 0.07, r * 0.7, deep - 0.1, r * 0.66, 0, 0, 0, 0, 0.02);
	const spoke = (n, wide, thick, taper, twist = 0) => { for (let i = 0; i < n; ++i) { const b = softBox(thick, r - 0.03, wide, Math.min(thick, wide) * 0.3).clone(), p = b.attributes.position; for (let k = 0; k < p.count; ++k) { const y = p.getY(k) / (r - 0.03) + 0.5; p.setZ(k, p.getZ(k) * (1 - (1 - taper) * y) + twist * y); p.setX(k, p.getX(k) + 0.045 * (y - 1) * -0.6); } kit.add(face, b, new T.Matrix4().makeRotationX(i / n * Math.PI * 2).multiply(place(deep - 0.03, (r - 0.03) / 2, 0))); } };
	if (style === 1) spoke(5, 0.105, 0.045, 0.72); if (style === 4) spoke(6, 0.075, 0.05, 0.85); if (style === 2) { spoke(12, 0.02, 0.028, 1, 0.07); spoke(12, 0.02, 0.028, 1, -0.07); }
	if (style === 3) { kit.add(face, lathe([[deep + 0.035, 0.001], [deep + 0.03, r * 0.35], [deep + 0.012, r * 0.72], [deep - 0.004, r - 0.024]].reverse(), 44)); for (let i = 0; i < 20; ++i) kit.add(BLACK, softBox(0.012, r * 0.26, 0.016, 0.005), new T.Matrix4().makeRotationX(i / 20 * Math.PI * 2).multiply(place(deep + 0.011, r * 0.8, 0, 0.32, 0, 0.08))); }
	kit.add(style === 3 ? BLACK : face, lathe([[deep + 0.028, 0.001], [deep + 0.026, 0.035], [deep + 0.012, 0.055], [deep - 0.03, 0.06]].reverse(), 24)); for (let i = 0; i < 5; ++i) { const a = i / 5 * Math.PI * 2; kit.add(CHROME, new T.CylinderGeometry(0.008, 0.008, 0.02, 6), place(deep + 0.004, Math.cos(a) * 0.075, Math.sin(a) * 0.075, 0, 0, HALF_PI)); }
	const g = kit.build(); g.deleteAttribute('skinIndex'); g.deleteAttribute('skinWeight'); return g;
}
export const wheelSpace = on => SPACER[on.fender] ?? 0;
export const wheelWidth = (shape, on) => shape.wheel[1] + (WIDER[on.fender] ?? 0) * 0.75 + 0.02;
