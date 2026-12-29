// Generates the island: heights, roads, town plan, vegetation and points of interest.
// Pure data and deterministic: the renderer and the physics engine read the same arrays.

export const N = 512;					// Height samples per side
export const CELL = 4;					// Meters between samples
export const HALF = N * CELL / 2;		// The world runs from -HALF to HALF
export const ROAD_HALF = 5;				// Half of the road width in meters
export const ROAD_TEX = 2048;			// Road texture resolution (1 meter per pixel)

export const clamp = (v, a, b) => v < a ? a : v > b ? b : v;
export const lerp = (a, b, t) => a + (b - a) * t;
export const smooth = (a, b, v) => { const t = clamp((v - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); };

export function rng(seed)
{
	let s = seed >>> 0;
	return () =>
	{
		s = (s + 0x6D2B79F5) >>> 0;
		let t = Math.imul(s ^ (s >>> 15), 1 | s);
		t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
		return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
	};
}

function hash(x, y)
{
	let h = Math.imul(x, 374761393) + Math.imul(y, 668265263) | 0;
	h = Math.imul(h ^ (h >>> 13), 1274126177);
	return ((h ^ (h >>> 16)) >>> 0) / 4294967296;
}

function noise(x, y)
{
	const ix = Math.floor(x), iy = Math.floor(y);
	let fx = x - ix, fy = y - iy;
	fx = fx * fx * (3 - 2 * fx); fy = fy * fy * (3 - 2 * fy);
	return lerp(lerp(hash(ix, iy), hash(ix + 1, iy), fx), lerp(hash(ix, iy + 1), hash(ix + 1, iy + 1), fx), fy);
}

export function fbm(x, y, octaves = 4)
{
	let v = 0, a = 0.5, n = 0;
	for (let i = 0; i < octaves; ++i) { v += a * noise(x, y); n += a; a *= 0.5; x = x * 2.03 + 17.1; y = y * 2.03 + 9.7; }
	return v / n;
}

// Town plan: five streets by five avenues
export const TOWN = { x: 60, z: 500, h: 7, dx: 70, dz: 65 };
const TOWN_X = [-2, -1, 0, 1, 2].map(i => TOWN.x + i * TOWN.dx);
const TOWN_Z = [-2, -1, 0, 1, 2].map(i => TOWN.z + i * TOWN.dz);
export const AIRFIELD = { x: -590, z: 60, h: 9 };
export const VILLAGE = { x: -215, z: -285 };
export const LIGHTHOUSE = { x: 775, z: -15 };

const gauss = (x, z, cx, cz, r) => Math.exp(-((x - cx) ** 2 + (z - cz) ** 2) / (2 * r * r));
const boxBlend = (x, z, cx, cz, hx, hz, fade) => 1 - smooth(0, fade, Math.hypot(Math.max(0, Math.abs(x - cx) - hx), Math.max(0, Math.abs(z - cz) - hz)));

function naturalHeight(x, z)
{
	const r = Math.hypot(x * 0.97, z * 1.04) / 930 + (fbm(x / 230 + 5, z / 230 + 3) - 0.5) * 0.34;
	const mask = Math.max(1 - smooth(0.66, 1.02, r), 0.92 * gauss(x, z, 750, -20, 75));
	let h = -16 + 23 * mask;
	const inland = 1 - smooth(0.45, 0.78, r);
	h += inland * Math.pow(fbm(x / 170, z / 170, 5), 1.7) * 62;
	const ridge = 1 - Math.abs(fbm(x / 140 + 40, z / 140, 4) * 2 - 1);
	h += gauss(x, z, -190, -290, 175) * 165 * (0.62 + 0.5 * ridge);
	h += gauss(x, z, 300, 60, 110) * 48 * (0.5 + ridge * 0.6);
	h = lerp(h, 3, 0.9 * boxBlend(x, z, -60, -655, 110, 6, 70));					// Praia do Norte
	h = lerp(h, 74, boxBlend(x, z, VILLAGE.x, VILLAGE.z, 45, 34, 75));		// Village plateau
	h = lerp(h, AIRFIELD.h, boxBlend(x, z, AIRFIELD.x, AIRFIELD.z, 42, 215, 120));
	h = lerp(h, TOWN.h, boxBlend(x, z, TOWN.x, TOWN.z, 172, 150, lerp(150, 42, smooth(380, 600, z))));
	h = lerp(h, 8, boxBlend(x, z, LIGHTHOUSE.x, LIGHTHOUSE.z, 14, 14, 30));
	return h;
}

export const heights = new Float32Array(N * N);
const idx = (i, j) => j * N + i;

// Height with the same triangle split as Jolt's HeightFieldShape
export function heightAt(x, z)
{
	const gx = clamp((x + HALF) / CELL, 0, N - 1.001), gz = clamp((z + HALF) / CELL, 0, N - 1.001);
	const i = Math.floor(gx), j = Math.floor(gz), fx = gx - i, fz = gz - j;
	const a = heights[idx(i, j)], b = heights[idx(i + 1, j)], c = heights[idx(i, j + 1)], d = heights[idx(i + 1, j + 1)];
	return fx > fz ? a + (b - a) * fx + (d - b) * fz : a + (d - c) * fx + (c - a) * fz;
}

export function normalAt(x, z, e = 3)
{
	const nx = heightAt(x - e, z) - heightAt(x + e, z), nz = heightAt(x, z - e) - heightAt(x, z + e), l = Math.hypot(nx, 2 * e, nz);
	return [nx / l, 2 * e / l, nz / l];
}

// Centripetal-ish spline resampled every 4 meters
function spline(points, closed)
{
	const out = [], n = points.length, get = i => closed ? points[(i + n) % n] : points[clamp(i, 0, n - 1)];
	for (let i = 0; i < (closed ? n : n - 1); ++i)
	{
		const [p0, p1, p2, p3] = [get(i - 1), get(i), get(i + 1), get(i + 2)];
		for (let s = 0; s < 40; ++s)
		{
			const t = s / 40, t2 = t * t, t3 = t2 * t;
			out.push([0, 1].map(k => 0.5 * (2 * p1[k] + (p2[k] - p0[k]) * t + (2 * p0[k] - 5 * p1[k] + 4 * p2[k] - p3[k]) * t2 + (3 * p1[k] - p0[k] - 3 * p2[k] + p3[k]) * t3)));
		}
	}
	out.push(closed ? points[0].slice() : points[n - 1].slice());
	const res = [out[0]];
	let left = 4;
	for (let i = 1; i < out.length; ++i)
	{
		let a = out[i - 1]; const b = out[i];
		let d = Math.hypot(b[0] - a[0], b[1] - a[1]);
		while (d >= left) { const t = left / d; a = [lerp(a[0], b[0], t), lerp(a[1], b[1], t)]; res.push(a); d -= left; left = 4; }
		left -= d;
	}
	const last = out[out.length - 1], tail = res[res.length - 1];
	if (Math.hypot(last[0] - tail[0], last[1] - tail[1]) < 2) res[res.length - 1] = last; else res.push(last);
	return res;
}

export const roads = [];	// { name, closed, p: [[x, z, h], ...] }

function gradeProfile(p, closed, startH, endH)
{
	const n = p.length;
	let h = p.map(([x, z]) => Math.max(5, heightAt(x, z)));
	const at = i => closed ? h[(i + n - 1) % (n - 1)] : h[clamp(i, 0, n - 1)];
	for (let pass = 0; pass < 60; ++pass)
	{
		h = h.map((v, i) => (at(i - 2) + at(i - 1) + v + at(i + 1) + at(i + 2)) / 5);
		if (closed) h[n - 1] = h[0];
		if (startH !== undefined) h[0] = startH;
		if (endH !== undefined) h[n - 1] = endH;
	}
	const grade = 0.15 * 4;
	for (let pass = 0; pass < 1500; ++pass)
		for (let i = 1; i < n; ++i)
		{
			const d = h[i] - h[i - 1];
			if (Math.abs(d) > grade)
			{
				const e = (Math.abs(d) - grade) / 2 * Math.sign(d);
				const fix0 = i === 1 && startH !== undefined, fix1 = i === n - 1 && endH !== undefined;
				if (!fix0) h[i - 1] += fix1 ? 2 * e : e;
				if (!fix1) h[i] -= fix0 ? 2 * e : e;
			}
		}
	if (closed) h[n - 1] = h[0];
	p.forEach((q, i) => q[2] = h[i]);
}

// Visits grid points near a segment: fn(index, distance, height, signed distance, length along)
function rasterize(p, radius, size, cell, fn)
{
	let along = 0;
	for (let s = 1; s < p.length; ++s)
	{
		const a = p[s - 1], b = p[s], dx = b[0] - a[0], dz = b[1] - a[1], l2 = dx * dx + dz * dz || 1e-6, l = Math.sqrt(l2);
		const x0 = Math.max(0, Math.ceil((Math.min(a[0], b[0]) - radius + HALF) / cell)), x1 = Math.min(size - 1, Math.floor((Math.max(a[0], b[0]) + radius + HALF) / cell));
		const z0 = Math.max(0, Math.ceil((Math.min(a[1], b[1]) - radius + HALF) / cell)), z1 = Math.min(size - 1, Math.floor((Math.max(a[1], b[1]) + radius + HALF) / cell));
		for (let j = z0; j <= z1; ++j)
			for (let i = x0; i <= x1; ++i)
			{
				const px = i * cell - HALF - a[0], pz = j * cell - HALF - a[1], t = clamp((px * dx + pz * dz) / l2, 0, 1);
				const d = Math.hypot(px - dx * t, pz - dz * t);
				if (d <= radius) fn(j * size + i, d, lerp(a[2], b[2], t), Math.sign(px * dz - pz * dx) * d, along + t * l);
			}
		along += l;
	}
}

export const roadDist = new Float32Array(N * N).fill(99);
const carveW = new Float32Array(N * N), carveH = new Float32Array(N * N);
let natural;

function carve(p)
{
	const dist = new Map();
	rasterize(p, 34, N, CELL, (i, d, h) => { const e = dist.get(i); if (!e || d < e[0]) dist.set(i, [d, h]); });
	for (const [i, [d, h]] of dist)
	{
		const w = 1 / (d + 1.5) ** 4;
		carveW[i] += w; carveH[i] += w * h;
		roadDist[i] = Math.min(roadDist[i], d);
		heights[i] = lerp(carveH[i] / carveW[i], natural[i], smooth(8.5, 32, roadDist[i]));
	}
}

function addRoad(name, points, { closed = false, startH, endH, flat } = {})
{
	const p = spline(points, closed);
	if (flat !== undefined) p.forEach(q => q[2] = flat); else gradeProfile(p, closed, startH, endH);
	roads.push({ name, closed, p });
	carve(p);
	return p;
}

function nearestOn(p, x, z) { return p.reduce((a, q) => Math.hypot(q[0] - x, q[1] - z) < Math.hypot(a[0] - x, a[1] - z) ? q : a); }

export const roadTex = new Uint8Array(ROAD_TEX * ROAD_TEX * 4);
export const trees = [];		// { x, y, z, s, r, type }, type: 0 palm, 1 broadleaf, 2 araucaria
export const buildings = [];	// { x, z, y, w, d, h, r, color, roof, shop }
export const lamps = [];
export const kites = [];
export const spawns = [];		// Parked vehicles
export const ramps = [];
export const landmarks = [
	{ name: 'Porto Sol', x: TOWN.x, z: TOWN.z, r: 150 },
	{ name: 'Serra Alta', x: VILLAGE.x, z: VILLAGE.z, r: 60 },
	{ name: 'Farol da Ponta', x: LIGHTHOUSE.x, z: LIGHTHOUSE.z, r: 60 },
	{ name: 'Aeródromo Velho', x: AIRFIELD.x, z: AIRFIELD.z, r: 110 },
	{ name: 'Usina do Vento', x: 300, z: 60, r: 80 },
	{ name: 'Praia do Norte', x: -60, z: -650, r: 90 },
	{ name: 'Pico da Antena', x: -170, z: -205, r: 45 },
	{ name: 'Mirante do Leste', x: 505, z: -330, r: 70 },
];
export const DELIVERY = { x: TOWN.x + 35, z: TOWN.z - 65 - 9 };		// Overwritten once blocks are laid out
export const GARAGE = { x: TOWN.x - 35, z: TOWN.z + 9 };
export let races = [];

export function generate()
{
	for (let j = 0; j < N; ++j) for (let i = 0; i < N; ++i) heights[idx(i, j)] = naturalHeight(i * CELL - HALF, j * CELL - HALF);
	natural = heights.slice();

	// Roads
	const ring = addRoad('Anel da Ilha', [[60, 300], [230, 290], [400, 285], [510, 170], [590, -60], [500, -310], [300, -500], [60, -570], [-160, -585], [-370, -500], [-500, -340], [-485, -150], [-455, 60], [-420, 240], [-280, 320], [-110, 285]], { closed: true });
	for (const x of TOWN_X) addRoad('Rua', [[x, TOWN_Z[0]], [x, TOWN_Z[4]]], { flat: TOWN.h });
	for (const z of TOWN_Z) addRoad('Avenida', [[TOWN_X[0], z], [TOWN_X[4], z]], { flat: TOWN.h });
	addRoad('Acesso', [[60, 300], [60, TOWN_Z[0]]], { startH: ring[0][2], endH: TOWN.h });
	const e0 = nearestOn(ring, 60, -570);
	const s0 = nearestOn(ring, -110, 285);
	const serra = addRoad('Estrada da Serra', [[s0[0], s0[1]], [-120, 190], [-30, 110], [-110, 30], [-250, 40], [-330, -30], [-290, -130], [-330, -230], [-215, -262], [-90, -290], [-30, -390], [20, -480], [e0[0], e0[1]]], { startH: s0[2], endH: e0[2] });
	const f0 = nearestOn(ring, 590, -60);
	addRoad('Estrada do Farol', [[f0[0], f0[1]], [660, -40], [752, -18]], { startH: f0[2], endH: 8 });
	const a0 = nearestOn(ring, -455, 60);
	addRoad('Acesso Aeródromo', [[a0[0], a0[1]], [-520, 70], [-575, 60]], { startH: a0[2], endH: AIRFIELD.h });

	// Road texture: signed distance, distance, dash wave, paved area
	const best = new Float32Array(ROAD_TEX * ROAD_TEX).fill(99);
	for (let i = 0; i < best.length; ++i) { roadTex[i * 4] = 255; roadTex[i * 4 + 1] = 255; }
	for (const { p } of roads)
		rasterize(p, 11, ROAD_TEX, 1, (i, d, h, sd, along) =>
		{
			if (d >= best[i]) return;
			best[i] = d;
			roadTex[i * 4] = clamp(128 + sd * 11.5, 0, 255);
			roadTex[i * 4 + 1] = clamp(d * 23, 0, 255);
			roadTex[i * 4 + 2] = Math.abs((along / 9) % 2 - 1) * 255;
		});
	const paint = (cx, cz, hx, hz, v) =>
	{
		for (let z = Math.round(cz - hz); z <= cz + hz; ++z) for (let x = Math.round(cx - hx); x <= cx + hx; ++x) roadTex[((z + HALF) * ROAD_TEX + x + HALF) * 4 + 3] = v;
	};
	paint(TOWN.x, TOWN.z, 147, 137, 128);
	paint(AIRFIELD.x, AIRFIELD.z, 16, 205, 255);
	paint(LIGHTHOUSE.x, LIGHTHOUSE.z, 13, 13, 128);
	paint(VILLAGE.x, VILLAGE.z + 5, 26, 15, 128);

	layoutTown();
	plantTrees();

	const every = (p, n, from = 0, to = p.length) => { const c = []; for (let i = from; i < to; i += n) c.push([p[i][0], p[i][1]]); return c; };
	const gx = TOWN_X, gz = TOWN_Z;
	races = [
		{ id: 'porto', name: 'Circuito do Porto', gold: 66, silver: 78, bronze: 100, prize: 400, start: [gx[0], gz[4]], dir: [1, 0], points: [[gx[2], gz[4]], [gx[4], gz[4]], [gx[4], gz[2]], [gx[3], gz[2]], [gx[3], gz[0]], [gx[1], gz[0]], [gx[1], gz[1]], [gx[0], gz[1]], [gx[0], gz[3]], [gx[0], gz[4]]] },
		{ id: 'serra', name: 'Subida da Serra', gold: 70, silver: 84, bronze: 110, prize: 600, start: [serra[6][0], serra[6][1]], dir: [serra[8][0] - serra[6][0], serra[8][1] - serra[6][1]], points: every(serra, 20, 26, serra.length - 12) },
		{ id: 'anel', name: 'Volta da Ilha', gold: 112, silver: 135, bronze: 170, prize: 1000, start: [ring[14][0], ring[14][1]], dir: [ring[16][0] - ring[14][0], ring[16][1] - ring[14][1]], points: [...every(ring, 36, 50), [ring[14][0], ring[14][1]]] },
	];

	const R = rng(77);
	const spots = [[60, 330], [775, 5], [-215, -240], [-590, -130], [-590, 250], [300, 85], [-170, -190], [60, 655], [505, -345], [-60, -625], [-120, 200], [25, 500 - 32], [200, 640], [640, -80], [-330, -60]];
	while (spots.length < 30)
	{
		const x = (R() * 2 - 1) * 720, z = (R() * 2 - 1) * 650;
		if (heightAt(x, z) > 3 && normalAt(x, z)[1] > 0.86 && spots.every(s => Math.hypot(s[0] - x, s[1] - z) > 95) && !(Math.abs(x - TOWN.x) < 165 && Math.abs(z - TOWN.z) < 150)) spots.push([x, z]);
	}
	spots.forEach(([x, z]) => kites.push({ x, z, y: heightAt(x, z) + 1.7 }));

	spawns.push(
		{ type: 'jipe', x: TOWN.x + 6, z: 628, r: Math.PI / 2 }, { type: 'moto', x: TOWN.x - 5, z: 637, r: -Math.PI / 2 }, { type: 'moto', x: AIRFIELD.x + 8, z: AIRFIELD.z - 142, r: 0 }, { type: 'besouro', x: GARAGE.x + 16, z: gz[2] + 7, r: Math.PI / 2 },
		{ type: 'picape', x: gx[3] + 7, z: gz[1] + 25, r: 0 }, { type: 'raio', x: gx[4] - 20, z: gz[4] + 7, r: -Math.PI / 2 }, { type: 'vento', x: AIRFIELD.x + 4, z: AIRFIELD.z - 150, r: 0 }, { type: 'serrano', x: VILLAGE.x + 14, z: VILLAGE.z + 6, r: 0.4 },
		{ type: 'perua', x: LIGHTHOUSE.x - 17, z: LIGHTHOUSE.z + 6, r: 1.2 }, { type: 'pulga', x: -60, z: -602, r: 1.6 }, { type: 'trovao', x: gx[1] + 7, z: gz[3] + 32, r: Math.PI }, { type: 'farol', x: gx[2] + 7, z: gz[2] + 30, r: 0 },
		{ type: 'faisca', x: gx[3] - 30, z: gz[3] + 7, r: Math.PI / 2 }, { type: 'cascalho', x: AIRFIELD.x - 5, z: AIRFIELD.z - 150, r: 0 }, { type: 'marimbondo', x: gx[2] + 7, z: gz[2] + 46, r: 0 }, { type: 'minuano', x: AIRFIELD.x + 13, z: AIRFIELD.z - 152, r: 0 });

	ramps.push({ x: AIRFIELD.x, z: AIRFIELD.z + 30, r: 0, w: 8, l: 13, a: 0.27 }, { x: AIRFIELD.x, z: AIRFIELD.z + 92, r: Math.PI, w: 8, l: 13, a: 0.27 },
		{ x: 128, z: 646, r: -Math.PI / 2, w: 7, l: 10, a: 0.25 }, { x: 330, z: 105, r: 0.3, w: 7, l: 11, a: 0.24 }, { x: -40, z: -622, r: Math.PI / 2, w: 7, l: 10, a: 0.25 });
	for (const p of ramps)		// Pitch the ramp up around its low edge, then turn it to face its heading
	{
		const s = Math.sin(-p.a / 2), c = Math.cos(p.a / 2), sy = Math.sin(p.r / 2), cy = Math.cos(p.r / 2);
		p.quat = [s * cy, c * sy, -s * sy, c * cy];
		p.pos = [p.x, heightAt(p.x, p.z) + p.l / 2 * Math.sin(p.a) - 0.12, p.z];
	}
}

const WALLS = [0xf4efe2, 0xf2c14e, 0xe8825d, 0x7fb7be, 0xf7d9c4, 0x8fbf9f, 0xd96c6c, 0xa9c7e8, 0xffffff, 0xe9b7ce];

function layoutTown()
{
	const R = rng(4242), pick = a => a[Math.floor(R() * a.length)];
	for (let bx = 0; bx < 4; ++bx)
		for (let bz = 0; bz < 4; ++bz)
		{
			const cx = (TOWN_X[bx] + TOWN_X[bx + 1]) / 2, cz = (TOWN_Z[bz] + TOWN_Z[bz + 1]) / 2;
			if (bx === 1 && bz === 1)		// Main square with the church
			{
				buildings.push({ x: cx, z: cz - 12, y: TOWN.h, w: 11, d: 20, h: 8.5, r: 0, color: 0xfffaf0, roof: 'hip', church: true });
				for (const [a, b] of [[-19, 14], [19, 14], [-20, -4], [20, -4], [-10, 20], [10, 20]]) trees.push({ x: cx + a, z: cz + b, y: TOWN.h, s: 0.9, r: a, type: 0 });
				continue;
			}
			const beach = bz === 3, cols = beach ? 2 : 3;
			for (let i = 0; i < cols; ++i)
				for (let j = 0; j < 2; ++j)
				{
					const cw = 56 / cols, x = cx - 28 + cw * (i + 0.5), z = cz + (j ? 13 : -13);
					const bank = bx === 2 && bz === 2 && j === 0 && i === 1, garage = bx === 1 && bz === 2 && j === 0 && i === 1, post = bx === 2 && bz === 1 && j === 0 && i === 1;
					const w = garage || post ? 15 : cw - 1.5 - R() * 3, d = 20 + R() * 3;
					const floors = garage || post ? 1 : beach && j ? 5 + Math.floor(R() * 5) : R() < 0.55 ? 1 + Math.floor(R() * 2) : 3 + Math.floor(R() * 3);
					const face = j ? 1 : -1;
					buildings.push({ x, z: z + face * (25.5 - 13 - d / 2), y: TOWN.h, w, d, h: (garage || post ? 1.4 : 1) * 3.2 * floors, r: 0, color: garage ? 0xe8825d : post ? 0xf2c14e : pick(WALLS), roof: !garage && !post && floors < 3 && R() < 0.75 ? 'hip' : 'flat', shop: true, sign: garage ? 'OFICINA' : post ? 'ENTREGAS' : null, face });
					if (bank) Object.assign(buildings.at(-1), { w: 16, d: 22, h: 6.1, z: cz - 14.5, roof: 'flat', shop: false, bank: true });
					if (garage) { GARAGE.x = x; GARAGE.z = cz - 32.5 + 7.5 - 1; }
					if (post) { DELIVERY.x = x; DELIVERY.z = cz - 32.5 + 7.5 - 1; }
				}
		}
	// Street lamps on the corners and along the beach
	for (const x of TOWN_X) for (const z of TOWN_Z) lamps.push([x + 6.6, z + 6.6], [x - 6.6, z - 6.6]);
	for (let x = TOWN_X[0]; x < TOWN_X[4]; x += 23) trees.push({ x: x + 12, z: TOWN_Z[4] + 8.5, y: heightAt(x + 12, TOWN_Z[4] + 8.5), s: 1 + R() * 0.3, r: x, type: 0 });

	// Mountain village, lighthouse keeper's house and hangars
	const v = (x, z, w, d, h, r, color, roof) =>	// Level the floor on sloping ground with a stone foundation
	{
		const c = Math.cos(r), s = Math.sin(r), hs = [[-1, -1], [1, -1], [1, 1], [-1, 1], [0, 0]].map(([a, b]) => heightAt(x + a * w / 2 * c + b * d / 2 * s, z - a * w / 2 * s + b * d / 2 * c)), y = Math.min(...hs) - 0.4, base = Math.max(...hs) + 0.15 - y;
		buildings.push({ x, z, y, w, d, h: h + base, base, r, color, roof });
	};
	for (const [a, b, r] of [[-40, 14, 0.1], [-22, -10, 0], [-2, -14, 0], [19, -12, -0.1], [38, -8, -0.3], [-42, -8, 0.3]]) v(VILLAGE.x + a, VILLAGE.z + b, 10, 8, 3.4, r, pick(WALLS), 'hip');
	v(LIGHTHOUSE.x - 4, LIGHTHOUSE.z + 24, 9, 7, 3.4, 0, 0xffffff, 'hip');
	v(AIRFIELD.x - 32, AIRFIELD.z - 60, 20, 28, 9, 0, 0xb9c4c9, 'hip');
	v(AIRFIELD.x - 32, AIRFIELD.z - 20, 20, 28, 9, 0, 0xc98f6b, 'hip');
	v(AIRFIELD.x - 30, AIRFIELD.z + 25, 8, 8, 12, 0, 0xf4efe2, 'flat');
}

function plantTrees()
{
	const R = rng(99), step = 13;
	for (let z = -900; z < 900; z += step)
		for (let x = -950; x < 950; x += step)
		{
			const px = x + (R() - 0.5) * step * 0.9, pz = z + (R() - 0.5) * step * 0.9, a = R(), s = 0.75 + R() * 0.6, r = R() * 6.28;
			const h = heightAt(px, pz);
			if (h < 2.4) continue;
			if (Math.abs(px - TOWN.x) < 158 && Math.abs(pz - TOWN.z) < 146) continue;
			if (Math.abs(px - AIRFIELD.x) < 48 && Math.abs(pz - AIRFIELD.z) < 222) continue;
			if (Math.hypot(px - LIGHTHOUSE.x, pz - LIGHTHOUSE.z) < 34 || (Math.abs(px - VILLAGE.x) < 55 && Math.abs(pz - VILLAGE.z) < 32)) continue;
			if (Math.hypot(px - 300, pz - 60) < 55) continue;
			const gi = idx(Math.round((px + HALF) / CELL), Math.round((pz + HALF) / CELL));
			if (roadDist[gi] < 11 || normalAt(px, pz)[1] < 0.8) continue;
			const forest = fbm(px / 95 + 11, pz / 95 + 60, 3);
			if (h < 6.5) { if (a < 0.24) trees.push({ x: px, y: h - 0.15, z: pz, s, r, type: 0 }); }
			else if (h > 62) { if (a < smooth(0.4, 0.6, forest) * 0.75 + 0.05) trees.push({ x: px, y: h - 0.2, z: pz, s, r, type: 2 }); }
			else if (a < smooth(0.46, 0.62, forest) * 0.85 + 0.03) trees.push({ x: px, y: h - 0.2, z: pz, s, r, type: a < 0.05 ? 0 : 1 });
		}
}
// Raised pavements of the 4 x 4 town blocks
export const PAVE_Y = TOWN.h + 0.14, SLAB = [29.9, 27.4], poles = [];
export function groundAt(x, z)
{
	const u = ((x - TOWN.x) % 70 + 105) % 70 - 35, v = ((z - TOWN.z) % 65 + 97.5) % 65 - 32.5;	// Relative to the nearest street crossing
	const bx = Math.abs(Math.abs(u) - 35), bz = Math.abs(Math.abs(v) - 32.5);
	return Math.abs(x - TOWN.x) < 140 && Math.abs(z - TOWN.z) < 130 && bx < SLAB[0] && bz < SLAB[1] ? PAVE_Y : heightAt(x, z);
}
// 0 asphalt, 1 pavement, 2 grass, 3 sand
export function surfaceAt(x, z)
{
	const o = (clamp(Math.round(z + HALF), 0, ROAD_TEX - 1) * ROAD_TEX + clamp(Math.round(x + HALF), 0, ROAD_TEX - 1)) * 4;
	return roadTex[o + 1] < 118 || roadTex[o + 3] > 200 ? 0 : roadTex[o + 3] > 90 ? 1 : heightAt(x, z) < 4 ? 3 : 2;
}
export const TURBINES = [[270, 40], [312, 85], [335, 30]];
