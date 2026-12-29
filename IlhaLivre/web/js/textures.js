// Procedural textures: tiling ground details, facades with relief, roof tiles, leaves and occlusion maps.
import * as T from 'three';
import * as W from './world.js';

const { clamp, lerp } = W;
export function canvas(w, h, fn) { const c = document.createElement('canvas'); c.width = w; c.height = h; const g = c.getContext('2d', { willReadFrequently: true }); fn?.(g, w, h); return c; }
export const ctxOf = c => c.getContext('2d', { willReadFrequently: true });

// Tiling fractal noise as a size x size array of 0..1
export function tileNoise(size, freq, octaves, seed)
{
	const out = new Float32Array(size * size), R = W.rng(seed); let a = 1, sum = 0;
	for (let o = 0; o < octaves; ++o, freq *= 2, a *= 0.55)
	{
		const g = Float32Array.from({ length: freq * freq }, R), s = freq / size; sum += a;
		for (let y = 0; y < size; ++y)
		{
			const v = y * s, j = Math.floor(v), fy = v - j, b = fy * fy * (3 - 2 * fy), r0 = (j % freq) * freq, r1 = ((j + 1) % freq) * freq;
			for (let x = 0; x < size; ++x)
			{
				const u = x * s, i = Math.floor(u), fx = u - i, t = fx * fx * (3 - 2 * fx), i1 = (i + 1) % freq;
				out[y * size + x] += a * lerp(lerp(g[r0 + i], g[r0 + i1], t), lerp(g[r1 + i], g[r1 + i1], t), b);
			}
		}
	}
	for (let i = 0; i < out.length; ++i) out[i] = clamp((out[i] / sum - 0.5) * 1.5 + 0.5, 0, 1);
	return out;
}

function setup(t, { srgb = false, aniso = 4 } = {})
{
	t.wrapS = t.wrapT = T.RepeatWrapping; t.magFilter = T.LinearFilter; t.minFilter = T.LinearMipmapLinearFilter; t.generateMipmaps = true; t.anisotropy = aniso;
	if (srgb) t.colorSpace = T.SRGBColorSpace; t.needsUpdate = true; return t;
}

// Five ground layers. RGB modulates the base colour (0.5 is neutral), alpha is the height used for relief.
export function groundDetail()
{
	const S = 512, L = 5, d = new Uint8Array(S * S * 4 * L), n1 = tileNoise(S, 8, 5, 1), n2 = tileNoise(S, 32, 4, 2), n3 = tileNoise(S, 4, 4, 3), grain = tileNoise(S, 128, 2, 4), R = W.rng(6);
	const put = (l, fn) => { for (let y = 0; y < S; ++y) for (let x = 0; x < S; ++x) { const i = y * S + x, o = (l * S * S + i) * 4, [r, g, b, h] = fn(i, x, y); d[o] = clamp(r, 0, 1) * 255; d[o + 1] = clamp(g, 0, 1) * 255; d[o + 2] = clamp(b, 0, 1) * 255; d[o + 3] = clamp(h, 0, 1) * 255; } };
	const wrapDraw = (g, x, y, r, fn) => { for (const a of [-S, 0, S]) for (const b of [-S, 0, S]) if (x + a > -r && x + a < S + r && y + b > -r && y + b < S + r) { g.save(); g.translate(x + a, y + b); fn(); g.restore(); } };

	const gr = canvas(S, S, g =>
	{
		g.fillStyle = 'rgb(70,70,60)'; g.fillRect(0, 0, S, S); g.lineCap = 'round';
		for (let i = 0; i < 7000; ++i)
		{
			const l = 60 + i / 7000 * 110 + R() * 40, a = R() * 6.28, len = 9 + R() * 17, c = Math.cos(a) * len, s = Math.sin(a) * len, k = (R() - 0.5) * 8; g.strokeStyle = `rgb(${l + R() * 26 - 6},${l},${l * 0.78})`; g.lineWidth = 1.1 + R() * 1.5;
			wrapDraw(g, R() * S, R() * S, 28, () => { g.beginPath(); g.moveTo(0, 0); g.quadraticCurveTo(c / 2 + k, s / 2 - k, c, s); g.stroke(); });
		}
	});
	const gp = ctxOf(gr).getImageData(0, 0, S, S).data;
	put(0, i => { const m = 0.82 + n1[i] * 0.36; return [gp[i * 4] / 255 * m, gp[i * 4 + 1] / 255 * m, gp[i * 4 + 2] / 255 * m * 1.15, gp[i * 4 + 1] / 220]; });
	put(1, (i, x, y) => { const w = Math.sin((y / S * 14 + (n3[i] - 0.5) * 2.2) * Math.PI * 2) * 0.5 + 0.5, v = 0.42 + w * 0.08 + (grain[i] - 0.5) * 0.2 + (n1[i] - 0.5) * 0.12, sh = grain[i] > 0.93 ? 0.2 : 0; return [v + sh, v + sh, v + sh * 1.1, w * 0.6 + grain[i] * 0.25 + n1[i] * 0.2]; });
	put(2, (i, x, y) => { const ridge = 1 - Math.abs(n1[i] * 2 - 1), crack = Math.pow(1 - Math.abs(n3[i] * 2 - 1), 14), strata = Math.sin((y / S * 9 + n3[i] * 2.5) * Math.PI * 2) * 0.5 + 0.5, h = ridge * 0.45 + strata * 0.25 + n2[i] * 0.3 - crack * 0.5, v = 0.2 + h * 0.52; return [v * 1.03, v, v * 0.96, h]; });
	const cr = canvas(S, S, g => { g.fillStyle = '#fff'; g.fillRect(0, 0, S, S); g.strokeStyle = '#000'; for (let i = 0; i < 7; ++i) { let a = R() * 6.28; const p = [[0, 0]]; for (let s = 0; s < 26; ++s) { a += (R() - 0.5) * 1.1; const q = p[p.length - 1]; p.push([q[0] + Math.cos(a) * 9, q[1] + Math.sin(a) * 9]); } g.lineWidth = 1.2 + R(); wrapDraw(g, R() * S, R() * S, 240, () => { g.beginPath(); p.forEach(q => g.lineTo(q[0], q[1])); g.stroke(); }); } });
	const cp = ctxOf(cr).getImageData(0, 0, S, S).data;
	put(3, i => { const st = grain[i] > 0.72 ? 0.16 : 0, c = 1 - cp[i * 4] / 255, v = 0.42 + (grain[i] - 0.5) * 0.3 + st + (n1[i] - 0.5) * 0.2 - c * 0.26; return [v, v, v * 1.02, 0.5 + (grain[i] - 0.5) * 0.7 - c * 0.5]; });
	const jit = Float32Array.from({ length: 512 }, R);	// Small paving stones in a running bond
	put(4, (i, x, y) => { const row = Math.floor(y / 32), xx = (x + (row % 2) * 32) % S, col = Math.floor(xx / 64), k = jit[(row * 8 + col) % 512], ex = Math.min(xx % 64, 64 - xx % 64), ey = Math.min(y % 32, 32 - y % 32), e = clamp((Math.min(ex, ey) - 0.8 - n2[i] * 1.6) / 2.6, 0, 1), v = (0.4 + k * 0.17 + (grain[i] - 0.5) * 0.12 + (n1[i] - 0.5) * 0.1) * (0.5 + 0.5 * e); return [v * (1.02 - k * 0.03), v, v * (0.96 + k * 0.05), e * 0.75 + grain[i] * 0.15 + k * 0.1]; });
	const t = new T.DataArrayTexture(d, S, S, L); t.format = T.RGBAFormat; t.type = T.UnsignedByteType;
	return setup(t, { aniso: 8 });
}

export function normalFrom(h, w, hh, strength)
{
	const d = new Uint8Array(w * hh * 4);
	for (let y = 0; y < hh; ++y) for (let x = 0; x < w; ++x)
	{
		const at = (a, b) => h[((b + hh) % hh) * w + (a + w) % w], dx = (at(x - 1, y) - at(x + 1, y)) * strength, dy = (at(x, y - 1) - at(x, y + 1)) * strength, l = Math.hypot(dx, dy, 1), o = (y * w + x) * 4;
		d[o] = (dx / l * 0.5 + 0.5) * 255; d[o + 1] = (dy / l * 0.5 + 0.5) * 255; d[o + 2] = (1 / l * 0.5 + 0.5) * 255; d[o + 3] = 255;
	}
	return d;
}

// Paints colour, tint mask, height, roughness and night light at the same time
class Layers
{
	constructor(w, h) { this.w = w; this.h = h; this.g = Object.fromEntries(['c', 'm', 'z', 'r', 'n'].map(k => [k, ctxOf(canvas(w, h))])); this.rect(0, 0, w, h, { c: '#f4f2ec', m: 1, z: 0.5, r: 0.88, n: '#000' }); }
	each(o, fn) { for (const k in this.g) if (o[k] !== undefined) { const g = this.g[k], v = o[k]; g.fillStyle = g.strokeStyle = typeof v === 'string' ? v : `rgb(${v * 255 | 0},${v * 255 | 0},${v * 255 | 0})`; fn(g); } return this; }
	rect(x, y, w, h, o) { return this.each(o, g => g.fillRect(x, y, w, h)); }
	path(o, fn) { return this.each(o, g => { g.beginPath(); fn(g); g.fill(); }); }
	soft(x, y, w, h, alpha, down = true) { const g = this.g.c, l = g.createLinearGradient(0, y, 0, y + h); l.addColorStop(down ? 0 : 1, `rgba(38,30,24,${alpha})`); l.addColorStop(down ? 1 : 0, 'rgba(38,30,24,0)'); g.fillStyle = l; g.fillRect(x, y, w, h); }
	build(seed, strength = 5)
	{
		const { w, h } = this, get = k => this.g[k].getImageData(0, 0, w, h).data, c = get('c'), m = get('m'), z = get('z'), r = get('r'), n = get('n'), N = tileNoise(w, 6, 6, seed), F = tileNoise(w, 96, 2, seed + 1);
		const col = new Uint8Array(w * h * 4), orm = new Uint8Array(w * h * 4), night = new Uint8Array(w * h * 4), hh = new Float32Array(w * h);
		for (let y = 0; y < h; ++y) for (let x = 0; x < w; ++x)		// Flip rows so that v points up
		{
			const s = (y * w + x) * 4, i = (h - 1 - y) * w + x, o = i * 4, k = (y % w) * w + x, wall = m[s] / 255, q = lerp(1, 0.8 + N[k] * 0.22 + F[k] * 0.1, wall);
			for (let a = 0; a < 3; ++a) { col[o + a] = Math.min(255, c[s + a] * q); night[o + a] = n[s + a]; }
			col[o + 3] = m[s]; night[o + 3] = 255; orm[o] = 255; orm[o + 1] = clamp(r[s] + (F[k] - 0.5) * 30 * wall, 0, 255); orm[o + 2] = 0; orm[o + 3] = 255; hh[i] = z[s] / 255 + (F[k] * 0.035 + N[k] * 0.03) * wall;
		}
		const tex = (d, srgb) => setup(new T.DataTexture(d, w, h, T.RGBAFormat), { srgb });
		return { map: tex(col, true), normalMap: tex(normalFrom(hh, w, h, strength), false), roughnessMap: tex(orm, false), emissiveMap: tex(night, true) };
	}
}

const GLASS = ['#31505e', '#2a4552', '#3b5c68', '#263e4a'], LIT = ['#ffc873', '#ffdca0', '#ffb861', '#e9efff'];
function pane(L, x, y, w, h, i, lit, cols = 2, rows = 2, frame = '#f7f5ef', fr = 5)
{
	L.rect(x - fr - 5, y - fr - 5, w + 2 * fr + 10, h + 2 * fr + 10, { c: '#d8d2c6', m: 0.35, z: 0.66, r: 0.8 }).rect(x - fr, y - fr, w + 2 * fr, h + 2 * fr, { c: frame, m: 0, z: 0.42, r: 0.5 }).rect(x, y, w, h, { c: GLASS[i % 4], m: 0, z: 0.16, r: 0.07, n: LIT[i % 4] });
	if (i % 3) { const k = i % 2 ? 0.34 : 0.22; for (const s of [0, 1]) L.rect(x + (s ? w * (1 - k) : 0), y, w * k, h, { c: ['#b9ad98', '#8fa3a0', '#a98f86'][i % 3], r: 0.5, n: ['#a8753c', '#8a7a5c', '#a0643a'][i % 3] }); }	// Curtains
	const g = L.g.c, l = g.createLinearGradient(x, y, x + w, y + h); l.addColorStop(0, 'rgba(210,235,245,.34)'); l.addColorStop(0.45, 'rgba(210,235,245,.03)'); g.fillStyle = l; g.fillRect(x, y, w, h);
	for (let c = 1; c < cols; ++c) L.rect(x + w * c / cols - 2.5, y, 5, h, { c: frame, z: 0.4, r: 0.5, n: '#000' }); for (let r = 1; r < rows; ++r) L.rect(x, y + h * r / rows - 2, w, 4, { c: frame, z: 0.4, r: 0.5, n: '#000' });
	L.soft(x, y, w, 26, 0.5);
}

export function facades()
{
	const R = W.rng(71), S = 1024, K = 256, sets = [];
	const cells = fn => { const L = new Layers(S, S); for (let i = 0; i < 16; ++i) fn(L, (i % 4) * K, (i >> 2) * K, i, true); return L; };
	const SH = ['#2f6f73', '#7a3f2c', '#3e6a48', '#3a5a86'];
	sets.push(cells((L, x, y, i, lit) =>	// Colonial: wooden shutters, moulding between floors
	{
		L.rect(x, y, K, 16, { c: '#fffdf6', m: 0.15, z: 0.85, r: 0.8 }).soft(x, y + 16, K, 26, 0.32); L.rect(x, y + K - 5, K, 5, { c: '#d9d3c6', m: 0.5, z: 0.62 });
		pane(L, x + 88, y + 70, 80, 124, i, lit, 2, 3);
		for (const s of [0, 1]) { const sx = x + (s ? 180 : 36), c = SH[Math.floor(i / 4)]; L.rect(sx, y + 62, 40, 140, { c, m: 0, z: 0.72, r: 0.65 }); for (let k = 0; k < 13; ++k) L.rect(sx + 5, y + 69 + k * 10, 30, 5, { c: 'rgba(0,0,0,.34)', z: 0.56 }).rect(sx + 5, y + 67 + k * 10, 30, 2, { c: 'rgba(255,255,255,.2)' }); }
		L.rect(x + 28, y + 205, 200, 12, { c: '#ece6d9', m: 0.1, z: 0.95, r: 0.85 }).soft(x + 28, y + 217, 200, 32, 0.4);
	}).build(11));
	sets.push(cells((L, x, y, i, lit) =>	// Modern: full height glazing, concrete slab, panel joints
	{
		L.rect(x, y, K, 26, { c: '#e2ded4', m: 0.2, z: 0.9, r: 0.92 }).soft(x, y + 26, K, 36, 0.45); pane(L, x + 26, y + 56, 204, 176, i, lit, 4, 1, '#4a5257', 6);
		L.rect(x, y, 5, K, { z: 0.36 }); L.g.c.fillStyle = 'rgba(40,34,28,.28)'; L.g.c.fillRect(x, y, 4, K); L.rect(x + 18, y + 240, 220, 8, { c: '#b9b4a8', m: 0.1, z: 0.8 });
	}).build(21));
	sets.push(cells((L, x, y, i, lit) =>	// Ceramic tile cladding with wide sliding windows
	{
		for (let a = 0; a < 16; ++a) for (let b = 0; b < 16; ++b) { const v = 0.85 + R() * 0.15; L.rect(x + a * 16 + 1, y + b * 16 + 1, 14, 14, { c: `rgb(${250 * v | 0},${248 * v | 0},${244 * v | 0})`, z: 0.62, r: 0.36 }); }
		pane(L, x + 44, y + 76, 168, 106, i, lit, 2, 1, '#e9ecec', 5); L.rect(x + 32, y + 192, 192, 12, { c: '#c9c4b8', m: 0, z: 0.95, r: 0.8 }).soft(x + 32, y + 204, 192, 36, 0.4); L.rect(x, y, K, 10, { c: '#e8e4da', m: 0.2, z: 0.85 }).soft(x, y + 10, K, 24, 0.3);
	}).build(31));

	const L = new Layers(S, K), AW = ['#c93d2a', '#1f7f7a', '#d99a1c', '#2b56b0'], NAMES = ['PADARIA', 'FARMÁCIA', 'SURF', 'MERCADO'];
	for (let i = 0; i < 4; ++i)
	{
		const x = i * K; L.rect(x, 0, K, 14, { c: '#efe9dc', m: 0.2, z: 0.9 }).soft(x, 14, K, 16, 0.4); L.rect(x + 14, 24, 228, 34, { c: AW[i], m: 0, z: 0.8, r: 0.5, n: ['#3a0f08', '#062422', '#3a2604', '#0a1838'][i] });
		const g = L.g.c; g.fillStyle = '#fffaf0'; g.font = '800 30px "Barlow Condensed","Roboto Condensed",sans-serif'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText(NAMES[i], x + 128, 43); { const q = L.g.n; q.fillStyle = '#ffe9c4'; q.font = g.font; q.textAlign = 'center'; q.textBaseline = 'middle'; q.fillText(NAMES[i], x + 128, 43); }		// The letters glow, their board only a little
		pane(L, x + 20, 104, 128, 106, i + 1, true, 1, 1, '#30383c', 5);
		{	// Lit from above, with goods on shelves in front of the light
			const q = L.g.n, l = q.createLinearGradient(0, 104, 0, 210), warm = [[255, 205, 130], [215, 235, 255], [255, 214, 150], [255, 226, 170]][i]; l.addColorStop(0, `rgb(${warm})`); l.addColorStop(0.5, `rgb(${warm.map(v => v * 0.72 | 0)})`); l.addColorStop(1, `rgb(${warm.map(v => v * 0.4 | 0)})`); q.fillStyle = l; q.fillRect(x + 20, 104, 128, 106);
			for (let s = 0; s < 3; ++s) { const y = 143 + s * 29; L.rect(x + 20, y, 128, 4, { n: '#2a1a0e' }); for (let k = 0; k < 11; ++k) { const w = 5 + R() * 5, h = 8 + R() * 14, c = `hsl(${R() * 360 | 0} 45% ${22 + R() * 25 | 0}%)`; L.rect(x + 23 + k * 11.3, y - h, w, h, { n: c, c }); } }
			L.rect(x + 82, 104, 4, 106, { c: '#30383c', n: '#000' });
		} L.rect(x + 14, 218, 140, 38, { c: '#a89d8b', m: 0.3, z: 0.66 });
		L.rect(x + 170, 92, 66, 164, { c: '#4d3323', m: 0, z: 0.7, r: 0.6 }).rect(x + 176, 98, 54, 158, { c: '#7a4e33', z: 0.4, r: 0.5 }).rect(x + 183, 106, 40, 62, { c: '#2d4854', z: 0.2, r: 0.08, n: '#e0a860' }).rect(x + 183, 182, 40, 58, { c: '#6a4129', z: 0.3 }).rect(x + 222, 176, 5, 14, { c: '#e6c46a', z: 0.7, r: 0.3 });
		L.soft(x, 226, K, 30, 0.45, false);
	}
	sets.push(L.build(41, 5));
	return sets;
}

export function roofTiles()
{
	const S = 256, c = new Uint8Array(S * S * 4), h = new Float32Array(S * S), n = tileNoise(S, 8, 5, 51), f = tileNoise(S, 64, 2, 52), R = W.rng(9), J = Float32Array.from({ length: 64 }, R);
	for (let y = 0; y < S; ++y) for (let x = 0; x < S; ++x)
	{
		const i = y * S + x, u = (x % 32) / 32, v = (y % 32) / 32, k = J[(y >> 5) * 8 + (x >> 5)], round = Math.sin(u * Math.PI), lap = 1 - v, z = round * 0.7 + lap * 0.3, s = (0.5 + z * 0.55) * (0.74 + k * 0.32) * (0.72 + n[i] * 0.4 + f[i] * 0.12) * (v > 0.93 ? 0.55 : 1), moss = clamp((n[i] - 0.68) * 3, 0, 0.6);
		c.set([lerp(214, 120, moss) * s, lerp(112, 118, moss) * s, lerp(74, 78, moss) * s, 255], i * 4); h[i] = z;
	}
	return { map: setup(new T.DataTexture(c, S, S, T.RGBAFormat), { srgb: true }), normalMap: setup(new T.DataTexture(normalFrom(h, S, S, 3), S, S, T.RGBAFormat)) };
}

// Atlas: broad leaves (0,0.5), palm frond (0.5,0.5), needles (0,0) and opaque bark (0.5,0)
export function leafAtlas()
{
	const S = 1024, H = S / 2, R = W.rng(61);
	const c = canvas(S, S, g =>
	{
		const leaf = (x, y, a, l, w, col) => { g.save(); g.translate(x, y); g.rotate(a); g.fillStyle = col; g.beginPath(); g.moveTo(0, 0); g.quadraticCurveTo(l * 0.45, -w, l, 0); g.quadraticCurveTo(l * 0.45, w, 0, 0); g.fill(); g.strokeStyle = 'rgba(255,255,220,.22)'; g.lineWidth = 1.5; g.beginPath(); g.moveTo(0, 0); g.lineTo(l * 0.9, 0); g.stroke(); g.restore(); };
		const tone = (v, warm = 0) => `rgb(${172 * v + warm | 0},${204 * v | 0},${122 * v | 0})`;
		for (let i = 0; i < 420; ++i) { const a = R() * 6.28, r = Math.sqrt(R()) * 185, v = 0.5 + i / 420 * 0.6 + R() * 0.12; leaf(H / 2 + Math.cos(a) * r, H / 2 + Math.sin(a) * r, a + (R() - 0.5) * 1.6, 30 + R() * 18, 9 + R() * 5, tone(v, R() * 24)); }
		for (let i = 0; i < 900; ++i) { const a = R() * 6.28, r = Math.sqrt(R()) * 190, v = 0.45 + i / 900 * 0.5; g.strokeStyle = tone(v * 0.95); g.lineWidth = 4; const x = H / 2 + Math.cos(a) * r, y = H * 1.5 + Math.sin(a) * r * 0.9; g.beginPath(); g.moveTo(x, y); g.lineTo(x + Math.cos(a + R() - 0.5) * 44, y + Math.sin(a + R() - 0.5) * 38); g.stroke(); }
		g.fillStyle = '#cfcac2'; g.fillRect(H, H, H, H); for (let i = 0; i < 900; ++i) { const v = 120 + R() * 125; g.fillStyle = `rgba(${v},${v * 0.96},${v * 0.9},.6)`; g.fillRect(H + R() * H, H + R() * H, 3 + R() * 6, 24 + R() * 80); }
	});
	const im = ctxOf(c).getImageData(0, 0, S, S), d = im.data; for (let i = 0; i < d.length; i += 4) if (d[i + 3] < 12) { d[i] = 78; d[i + 1] = 112; d[i + 2] = 54; }	// Avoid dark fringes in the mips
	const px = new Uint8Array(S * S * 4); for (let y = 0; y < S; ++y) px.set(d.subarray(y * S * 4, (y + 1) * S * 4), (S - 1 - y) * S * 4);
	const t = setup(new T.DataTexture(px, S, S, T.RGBAFormat), { srgb: true }); t.wrapS = t.wrapT = T.ClampToEdgeWrapping; return t;
}

// Darkening of the ground around everything that stands on it
export const AO_TOWN = 340;
export function occlusion()
{
	const make = (cx, cz, size, px, blur) => canvas(px, px, (g) =>
	{
		const k = px / size, X = v => (v - cx + size / 2) * k, Z = v => (v - cz + size / 2) * k; g.fillStyle = '#fff'; g.fillRect(0, 0, px, px);
		for (const t of W.trees) { const x = X(t.x), y = Z(t.z), r = (t.type === 1 ? 3.1 : 1.9) * t.s * k; if (x < -20 || y < -20 || x > px + 20 || y > px + 20) continue; const l = g.createRadialGradient(x, y, 0, x, y, r); l.addColorStop(0, 'rgba(0,0,0,.62)'); l.addColorStop(0.35, 'rgba(0,0,0,.34)'); l.addColorStop(1, 'rgba(0,0,0,0)'); g.fillStyle = l; g.fillRect(x - r, y - r, 2 * r, 2 * r); }
		g.filter = `blur(${blur}px)`; g.fillStyle = 'rgba(0,0,0,.85)'; for (const b of W.buildings) { g.save(); g.translate(X(b.x), Z(b.z)); g.rotate(-b.r); g.fillRect(-b.w / 2 * k - blur * 0.5, -b.d / 2 * k - blur * 0.5, b.w * k + blur, b.d * k + blur); g.restore(); } g.filter = 'none';
	});
	const tex = c => { const t = new T.CanvasTexture(c); t.dark = c.getContext('2d').getImageData(0, 0, c.width, c.height); t.flipY = false; t.generateMipmaps = true; t.minFilter = T.LinearMipmapLinearFilter; return t; };
	return [tex(make(0, 0, 2 * W.HALF, 1024, 1)), tex(make(W.TOWN.x, W.TOWN.z, AO_TOWN, 1024, 5))];
}
// Writes the light that the street lamps cast on the ground to the green channel of the town texture
export function lampLight(t, lamps)
{
	const c = t.image, s = c.width, k = s / AO_TOWN, sum = new Float32Array(s * s), H = 5.2, R = 17;
	for (const l of lamps) if (l) { const x = (l[0] - W.TOWN.x) * k + s / 2, z = (l[1] - W.TOWN.z) * k + s / 2, r = R * k; for (let j = Math.max(0, Math.ceil(z - r)); j < Math.min(s, z + r); ++j) for (let i = Math.max(0, Math.ceil(x - r)); i < Math.min(s, x + r); ++i) { const d = Math.hypot(i - x, j - z) / k; if (d < R) sum[j * s + i] += (H * H / (d * d + H * H)) ** 1.5 * (1 - d / R); } }
	for (let i = 0; i < s * s; ++i) t.dark.data[i * 4 + 1] = Math.min(1, Math.sqrt(sum[i])) * 255;
	c.getContext('2d').putImageData(t.dark, 0, 0); t.needsUpdate = true;
}

// One coconut palm frond, base at v = 0 and tip at v = 1. The alpha map cuts thin leaflets of uneven length out of the strip.
export const FROND_CUT = 0.42;
export function palmFrond()
{
	const w = 512, h = 1024, R = W.rng(83), leaflets = [];
	for (let i = 0; i < 62; ++i) for (const s of [-1, 1])
	{
		const t = 0.11 + 0.87 * (i + R() * 0.6) / 62, profile = Math.pow(Math.sin(Math.PI * Math.min(1, 0.13 + t * 0.8)), 0.65);
		leaflets.push({ t, s, l: 256 * profile * (0.72 + R() * 0.34) * (R() < 0.05 ? 0.5 : 1), a: 0.42 + t * 0.6 + (R() - 0.5) * 0.14, bend: 0.1 + R() * 0.16, w: 5.6 + R() * 2.2, tone: 0.72 + R() * 0.36, dry: R() < 0.07 ? 1 : R() * 0.25 });
	}
	const draw = (g, thick, fill) =>
	{
		for (const o of leaflets)
		{
			const x = w / 2, y = h * (1 - o.t), dx = Math.cos(o.a) * o.s, dy = -Math.sin(o.a), mx = x + dx * o.l * 0.5, my = y + dy * o.l * 0.5 - o.l * o.bend * 0.35, ex = x + dx * o.l, ey = y + dy * o.l + o.l * o.bend * 0.3, k = o.w * thick;
			g.fillStyle = fill(o, x, y, ex, ey); g.beginPath(); g.moveTo(x, y - k * 0.5); g.quadraticCurveTo(mx + dy * k, my - Math.abs(dx) * k, ex, ey); g.quadraticCurveTo(mx - dy * k, my + Math.abs(dx) * k, x, y + k * 0.5); g.fill();
		}
	};
	const rib = (g, k, c) => { g.fillStyle = c; g.beginPath(); g.moveTo(w / 2 - 11 * k, h); g.lineTo(w / 2 - 2 * k, 14); g.lineTo(w / 2 + 2 * k, 14); g.lineTo(w / 2 + 11 * k, h); g.fill(); };
	// Colour runs past the outline so that no background bleeds in at the edges
	const colour = canvas(w, h, g =>
	{
		g.fillStyle = 'rgb(96,132,62)'; g.fillRect(0, 0, w, h);
		draw(g, 2.6, (o, x, y, ex, ey) => { const q = g.createLinearGradient(x, y, ex, ey), c = (v, d) => `rgb(${(104 + 84 * d) * v | 0},${(146 + 8 * d) * v | 0},${(64 + 14 * d) * v | 0})`; q.addColorStop(0, c(o.tone * 0.85, o.dry * 0.4)); q.addColorStop(0.75, c(o.tone * 1.12, o.dry)); q.addColorStop(1, c(o.tone * 1.15, Math.min(1, o.dry + 0.5))); return q; });
		rib(g, 1.5, '#b9ad62');
	});
	const mask = canvas(w, h, g => { g.fillStyle = '#000'; g.fillRect(0, 0, w, h); draw(g, 1, () => '#fff'); rib(g, 1, '#fff'); });
	const flip = (data, step) => { const out = new Uint8Array(w * h * step); for (let y = 0; y < h; ++y) for (let x = 0; x < w; ++x) for (let c = 0; c < step; ++c) out[((h - 1 - y) * w + x) * step + c] = data[(y * w + x) * 4 + c]; return out; };
	const map = setup(new T.DataTexture(flip(ctxOf(colour).getImageData(0, 0, w, h).data, 4), w, h, T.RGBAFormat), { srgb: true }); map.wrapS = map.wrapT = T.ClampToEdgeWrapping;

	// Plain mips would make the thin leaflets vanish in the distance. Each level is scaled to keep the same share of kept pixels.
	const kept = (a, k) => { let n = 0; for (let i = 0; i < a.length; i += 2) if (a[i] * k > FROND_CUT * 255) ++n; return n / a.length; };
	let level = flip(ctxOf(mask).getImageData(0, 0, w, h).data, 2), mw = w, mh = h; const share = kept(level, 1), mips = [{ data: level, width: w, height: h }]; let plain = Float32Array.from(level);
	while (mw > 1 || mh > 1)
	{
		const nw = Math.max(1, mw >> 1), nh = Math.max(1, mh >> 1), next = new Float32Array(nw * nh * 2);
		for (let y = 0; y < nh; ++y) for (let x = 0; x < nw; ++x) { let v = 0; for (const [a, b] of [[0, 0], [1, 0], [0, 1], [1, 1]]) v += plain[(Math.min(mh - 1, y * 2 + b) * mw + Math.min(mw - 1, x * 2 + a)) * 2]; next[(y * nw + x) * 2] = next[(y * nw + x) * 2 + 1] = v / 4; }
		let lo = 0.2, hi = 6; for (let i = 0; i < 12; ++i) { const k = (lo + hi) / 2; if (kept(next, k) < share) lo = k; else hi = k; }
		mips.push({ data: Uint8Array.from(next, v => Math.min(255, v * hi)), width: nw, height: nh }); plain = next; mw = nw; mh = nh;
	}
	const alphaMap = new T.DataTexture(level, w, h, T.RGFormat); alphaMap.mipmaps = mips; alphaMap.generateMipmaps = false; alphaMap.unpackAlignment = 1; alphaMap.magFilter = T.LinearFilter; alphaMap.minFilter = T.LinearMipmapLinearFilter; alphaMap.anisotropy = 4; alphaMap.needsUpdate = true;
	return { map, alphaMap };
}
