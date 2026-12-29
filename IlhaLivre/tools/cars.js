// Road cars. The bodywork is lofted from cross sections, and every panel is then cut out of that same surface: wheel arches, windows, lamps,
// grilles, door gaps. So glass and lamps follow the curve of the body exactly. All of it ends up in one mesh with a material number per part.
import * as T from 'three';
import { SPECS, groundOf } from '../web/js/specs.js';
import { Kit, V, HALF_PI, place, clamp, softBox, lathe } from '../web/js/kit.js';

const smooth = (a, b, v) => { const t = clamp((v - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); };

// Smooth curve through [z, value] points that never overshoots
function curve(pts)
{
	const p = [...pts].sort((a, b) => a[0] - b[0]), n = p.length, d = [], m = [];
	for (let i = 0; i < n - 1; ++i) d.push((p[i + 1][1] - p[i][1]) / (p[i + 1][0] - p[i][0]));
	for (let i = 0; i < n; ++i) m.push(i === 0 ? d[0] : i === n - 1 ? d[n - 2] : d[i - 1] * d[i] <= 0 ? 0 : 2 / (1 / d[i - 1] + 1 / d[i]));
	return z => { if (n === 1 || z <= p[0][0]) return p[0][1]; if (z >= p[n - 1][0]) return p[n - 1][1]; let i = 0; while (z > p[i + 1][0]) ++i; const h = p[i + 1][0] - p[i][0], t = (z - p[i][0]) / h, t2 = t * t, t3 = t2 * t; return (2 * t3 - 3 * t2 + 1) * p[i][1] + (t3 - 2 * t2 + t) * h * m[i] + (3 * t2 - 2 * t3) * p[i + 1][1] + (t3 - t2) * h * m[i + 1]; };
}
// Signed distance to a polygon with rounded corners, negative inside
function poly(pts, r = 0)
{
	return (x, y) =>
	{
		let d = 1e9, s = 1;
		for (let i = 0, j = pts.length - 1; i < pts.length; j = i++)
		{
			const [ax, ay] = pts[i], [bx, by] = pts[j], ex = bx - ax, ey = by - ay, wx = x - ax, wy = y - ay, t = clamp((wx * ex + wy * ey) / (ex * ex + ey * ey || 1), 0, 1), dx = wx - ex * t, dy = wy - ey * t; d = Math.min(d, dx * dx + dy * dy);
			const c = y >= ay, e = y < by, f = ex * wy > ey * wx; if ((c && e && f) || (!c && !e && !f)) s = -s;
		}
		return s * Math.sqrt(d) - r;
	};
}
const slab = (cx, cy, w, h, r = 0.02, lean = 0) => (x, y) => { const px = Math.abs(x - cx - (y - cy) * lean) - w + r, py = Math.abs(y - cy) - h + r; return Math.hypot(Math.max(px, 0), Math.max(py, 0)) + Math.min(Math.max(px, py), 0) - r; };
const disc = (cx, cy, r) => (x, y) => Math.hypot(x - cx, y - cy) - r;

// ---- Surfaces that can be cut ---------------------------------------------------------------
// Triangles of vertices [x, y, z, nx, ny, nz] with a part name each
class Shell
{
	constructor() { this.tris = []; }
	grid(rows, look, caps = false)
	{
		const m = rows[0].length, p = [], idx = []; for (const r of rows) for (const v of r) p.push(v[0], v[1], v[2]);
		for (let i = 1; i < rows.length; ++i) for (let k = 1; k < m; ++k) { const a = (i - 1) * m + k - 1, b = a + 1, c = i * m + k, d = c - 1; idx.push(a, c, b, a, d, c); }
		if (caps) for (const [r, s] of [[0, 0], [rows.length - 1, 1]]) { const c = p.length / 3, row = rows[r]; let x = 0, y = 0, z = 0; for (const v of row) { x += v[0]; y += v[1]; z += v[2]; } p.push(x / m, y / m, z / m); for (let k = 1; k < m; ++k) { const a = r * m + k - 1, b = a + 1; s ? idx.push(c, b, a) : idx.push(c, a, b); } }
		const g = new T.BufferGeometry(); g.setAttribute('position', new T.Float32BufferAttribute(p, 3)); g.setIndex(idx); g.computeVertexNormals(); const n = g.attributes.normal.array, vs = [];
		for (let i = 0; i < p.length; i += 3) vs.push([p[i], p[i + 1], p[i + 2], n[i], n[i + 1], n[i + 2]]);
		for (let i = 0; i < idx.length; i += 3) { const a = vs[idx[i]], b = vs[idx[i + 1]], c = vs[idx[i + 2]]; if (a[0] === b[0] && a[1] === b[1] && a[2] === b[2]) continue; this.tris.push([a, b, c, look]); }
		return this;
	}
	mix(a, b, t) { const o = a.map((v, i) => v + (b[i] - v) * t), l = Math.hypot(o[3], o[4], o[5]) || 1; o[3] /= l; o[4] /= l; o[5] /= l; return o; }
	// Halves the edges near a small shape, so that it cannot slip through the grid. Decided per edge: neighbours always agree.
	refine(f, where, size)
	{
		const cut = (a, b) => { const l = Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]); return l > size && Math.abs(f((a[0] + b[0]) / 2, (a[1] + b[1]) / 2, (a[2] + b[2]) / 2)) < l * 0.8; };
		for (let pass = 0; pass < 3; ++pass)
		{
			const out = []; let any = false;
			for (const t of this.tris)
			{
				if (!where(t)) { out.push(t); continue; }
				const [a, b, c, look] = t, ab = cut(a, b) && this.mix(a, b, 0.5), bc = cut(b, c) && this.mix(b, c, 0.5), ca = cut(c, a) && this.mix(c, a, 0.5), k = !!ab + !!bc + !!ca; if (!k) { out.push(t); continue; } any = true;
				if (k === 3) out.push([a, ab, ca, look], [ab, b, bc, look], [ca, bc, c, look], [ab, bc, ca, look]);
				else if (k === 1) { const [p, q, r, m] = ab ? [a, b, c, ab] : bc ? [b, c, a, bc] : [c, a, b, ca]; out.push([p, m, r, look], [m, q, r, look]); }
				else { const [p, q, r, m, n] = !ca ? [a, b, c, ab, bc] : !ab ? [b, c, a, bc, ca] : [c, a, b, ca, ab]; out.push([m, q, n, look], [p, m, n, look], [p, n, r, look]); }
			}
			this.tris = out; if (!any) break;
		}
	}
	// Cuts along f = 0. Pieces on the negative side get the new look, or vanish when it is null.
	cut(f, look, where = () => true, keep = null)
	{
		const out = [], put = (a, b, c, l) => { if (l) out.push([a, b, c, l]); }, val = v => { const d = f(v[0], v[1], v[2]); return Math.abs(d) < 1e-6 ? 1e-6 : d; };
		for (const t of this.tris)
		{
			if (!where(t) || (keep && !keep(t[3]))) { out.push(t); continue; }
			const [a, b, c, own] = t, da = val(a), db = val(b), dc = val(c), inside = look === undefined ? own : look, k = (da < 0) + (db < 0) + (dc < 0);
			if (k === 0) { out.push(t); continue; } if (k === 3) { put(a, b, c, inside); continue; }
			const lone = k === 1 ? (da < 0 ? 0 : db < 0 ? 1 : 2) : (da >= 0 ? 0 : db >= 0 ? 1 : 2), v = [a, b, c], d = [da, db, dc], p = v[lone], q = v[(lone + 1) % 3], r = v[(lone + 2) % 3], dp = d[lone], dq = d[(lone + 1) % 3], dr = d[(lone + 2) % 3], m = this.mix(p, q, dp / (dp - dq)), n = this.mix(p, r, dp / (dp - dr)), tip = k === 1 ? inside : own, rest = k === 1 ? own : inside;
			put(p, m, n, tip); put(m, q, r, rest); put(m, r, n, rest);
		}
		this.tris = out; return this;
	}
	// A line of the given half width along the edge of a shape
	seam(f, w, look, where, keep) { this.cut((x, y, z) => f(x, y, z) - w, undefined, where, keep); this.cut((x, y, z) => f(x, y, z) + w, undefined, where, keep); const mid = t => f((t[0][0] + t[1][0] + t[2][0]) / 3, (t[0][1] + t[1][1] + t[2][1]) / 3, (t[0][2] + t[1][2] + t[2][2]) / 3); for (const t of this.tris) if (where(t) && (!keep || keep(t[3])) && Math.abs(mid(t)) < w) t[3] = look; return this; }
}

// ---- Looks ----------------------------------------------------------------------------------
const PAINT = ['paint', 0xffffff, 'enamel'], DARK = ['paint', 0x08090a, 'enamel'], WHITE = ['paint2', 0xffffff, 'enamel'], TRIM = ['parts', 0x141618, 'plastic'], GAP = ['parts', 0x030303, 'rubber'], CHROME = ['parts', 0xeef0f2, 'chrome'], ALLOY = ['parts', 0xb4babf, 'alloy'], STEEL = ['parts', 0x55595d, 'steel'], RUBBER = ['parts', 0x161617, 'rubber'], BLACK = ['parts', 0x060707, 'plastic'];
const GLASS = ['glass', 0xffffff, 'glazing'], HEAD = ['head', 0xffffff, 'glazing'], TAIL = ['tail', 0xffffff, 'glazing'], AMBER = ['parts', 0xe07a10, 'glazing'], LENS = ['parts', 0x9fb0b8, 'chrome'], PLATE = ['parts', 0xe8ecee, 'plastic'], LEATHER = ['parts', 0x4a2c1c, 'leather'], CLOTH = ['parts', 0x26282b, 'cloth'];

// ---- Designs --------------------------------------------------------------------------------
// Heights are above the road, z runs forwards, x is half of the width. deck: middle of bonnet and boot. floor: underside. plan: half width.
// cabin: roof line from the bottom of the windscreen to the bottom of the rear window. windows: [front, back] of each side pane.
const D = {
	jipe: {
		deck: [[1.86, 0.92], [1.8, 1.0], [1.6, 1.06], [0.5, 1.12], [-1.86, 1.1]], floor: [[1.86, 0.5], [1.3, 0.46], [-1.3, 0.46], [-1.86, 0.52]], plan: [[1.86, 0.74], [1.5, 0.79], [0.4, 0.84], [-1.86, 0.82]], crown: 0.035, shoulder: 0.05, round: 0.05, bow: [0.03, 0.02], side: [0.02, 0.03, 0.012],
		cabin: [[0.7, 1.04], [0.44, 1.76], [0.28, 1.86], [-0.7, 1.9], [-1.7, 1.86], [-1.8, 1.78], [-1.87, 1.04]], cw: [0.8, 0.72], pane: [0.05, 0.06], windows: [[0.62, -0.3], [-0.4, -1.02], [-1.12, -1.72]], doors: [[0.5, -0.34], [-0.36, -1.0]], flare: 0.075, clad: 0.1, arch: 0.09,
		wheel: { rim: 0.24, w: 0.27, style: 'five', knob: true }, lamps: 'round', lamp: [0.52, 0.83, 0.095], grille: [[-0.36, 0.72], [0.36, 0.72], [0.36, 0.93], [-0.36, 0.93]], slats: 5, bumper: 'steel', tails: [0.7, 0.86, 0.05, 0.11], extras: ['rack', 'spare', 'bull', 'snorkel'], pipes: [[-0.5, 0.4]] },
	besouro: {
		deck: [[1.78, 0.46], [1.72, 0.62], [1.5, 0.78], [1.1, 0.9], [0.75, 0.95], [-1.0, 0.98], [-1.45, 0.86], [-1.78, 0.62], [-1.86, 0.44]], floor: [[1.78, 0.34], [1.2, 0.27], [-1.2, 0.27], [-1.86, 0.36]], plan: [[1.78, 0.42], [1.6, 0.55], [1.1, 0.64], [0.5, 0.67], [-0.7, 0.68], [-1.3, 0.56], [-1.86, 0.32]], crown: 0.14, shoulder: 0.12, round: 0.12, bow: [0.1, 0.1], side: [0.05, 0.05, 0],
		cabin: [[0.86, 0.88], [0.6, 1.24], [0.35, 1.42], [-0.05, 1.5], [-0.55, 1.46], [-1.0, 1.28], [-1.4, 0.98], [-1.55, 0.8]], cw: [0.64, 0.5], pane: [0.075, 0.05], windows: [[0.72, -0.34], [-0.44, -0.98]], doors: [[0.62, -0.38]], flare: 0, arch: 0.05, fenders: true,
		wheel: { rim: 0.2, w: 0.17, style: 'cap' }, lamps: 'none', bumper: 'chrome', extras: ['boards', 'vents'], pipes: [[0.16, 0.3], [-0.16, 0.3]], tails: null },
	picape: {
		deck: [[2.52, 0.92], [2.44, 1.02], [2.2, 1.09], [1.2, 1.17], [-0.8, 1.15], [-2.5, 1.13]], floor: [[2.52, 0.5], [1.9, 0.42], [-1.9, 0.44], [-2.5, 0.54]], plan: [[2.52, 0.84], [2.1, 0.92], [-2.5, 0.92]], crown: 0.045, shoulder: 0.06, round: 0.07, bow: [0.12, 0.02], side: [0.03, 0.05, 0.02],
		cabin: [[1.42, 1.08], [0.82, 1.62], [0.55, 1.76], [0, 1.8], [-0.62, 1.76], [-0.78, 1.68], [-0.88, 1.06]], cw: [0.85, 0.68], pane: [0.055, 0.035], windows: [[1.28, 0.2], [0.1, -0.7]], doors: [[1.12, 0.14], [0.12, -0.74]], flare: 0.05, clad: 0.06, arch: 0.08, bed: [-0.98, -2.42],
		wheel: { rim: 0.26, w: 0.27, style: 'six' }, lamps: 'box', lamp: [0.72, 0.86, 0.13, 0.075], grille: [[-0.52, 0.66], [0.52, 0.66], [0.54, 0.94], [-0.54, 0.94]], slats: 4, bright: true, bumper: 'chrome', tails: [0.86, 0.9, 0.05, 0.16], extras: ['rollbar', 'cargo'], pipes: [[-0.62, 0.4]] },
	vento: {
		deck: [[2.28, 0.4], [2.2, 0.5], [1.9, 0.62], [1.2, 0.78], [0, 0.88], [-1.3, 0.94], [-2.0, 0.92], [-2.2, 0.84]], floor: [[2.28, 0.17], [1.4, 0.13], [-1.6, 0.13], [-2.2, 0.32]], plan: [[2.28, 0.74], [2.0, 0.94], [1.35, 1.0], [0.4, 0.9], [-0.5, 0.95], [-1.3, 1.0], [-2.2, 0.92]], crown: 0.06, shoulder: 0.1, round: 0.07, bow: [0.32, 0.12], side: [0.05, 0.09, 0.05],
		cabin: [[1.38, 0.68], [0.8, 0.97], [0.3, 1.13], [-0.1, 1.17], [-0.5, 1.14], [-1.2, 1.0], [-1.85, 0.84]], cw: [0.8, 0.5], pane: [0.06, 0.04], windows: [[1.12, -0.5], [-0.6, -0.95]], doors: [[0.92, -0.52]], flare: 0.03, arch: 0.045, humps: [0.07, 0.07],
		wheel: { rim: 0.265, w: 0.3, style: 'split', color: 0x2a2d31 }, lamps: 'slim', lamp: [[0.52, 0.55], [0.86, 0.68], [0.82, 0.73], [0.5, 0.605]], mouth: [[-0.6, 0.22], [0.6, 0.22], [0.5, 0.36], [-0.5, 0.36]], tailbar: [0.78, 0.76, 0.022], extras: ['scoops', 'splitter', 'diffuser', 'spoiler', 'skirts'], pipes: [[0.1, 0.4], [-0.1, 0.4]], pipe: 0.055 },
	trovao: {
		deck: [[2.42, 0.76], [2.36, 0.86], [2.1, 0.93], [0.9, 1.0], [-1.0, 1.0], [-1.6, 1.0], [-2.36, 1.0], [-2.44, 0.88]], floor: [[2.42, 0.36], [1.9, 0.24], [-1.8, 0.24], [-2.44, 0.4]], plan: [[2.42, 0.82], [2.0, 0.95], [1.4, 0.97], [0.5, 0.92], [-1.4, 0.97], [-2.44, 0.88]], crown: 0.05, shoulder: 0.07, round: 0.06, bow: [0.09, 0.06], side: [0.05, 0.06, 0.04],
		cabin: [[1.02, 0.92], [0.5, 1.2], [0.1, 1.35], [-0.4, 1.38], [-0.9, 1.32], [-1.5, 1.12], [-2.0, 0.92]], cw: [0.8, 0.6], pane: [0.06, 0.05], windows: [[0.86, -0.46], [-0.56, -1.0]], doors: [[0.72, -0.5]], flare: 0.03, arch: 0.05, humps: [0.02, 0.05],
		wheel: { rim: 0.225, w: 0.29, style: 'fat', color: 0x4a4e52 }, lamps: 'round', lamp: [0.68, 0.72, 0.075], twin: 0.19, grille: [[-0.82, 0.6], [0.82, 0.6], [0.8, 0.84], [-0.8, 0.84]], slats: 7, bumper: 'chrome', tails: [0.6, 0.78, 0.25, 0.06], extras: ['stripes', 'scoop', 'duck'], pipes: [[0.55, 0.3], [-0.55, 0.3]], pipe: 0.045 },
	farol: {
		deck: [[2.3, 0.68], [2.22, 0.78], [1.95, 0.88], [1.1, 0.99], [-1.2, 1.02], [-1.8, 1.05], [-2.2, 1.04], [-2.32, 0.92]], floor: [[2.3, 0.3], [1.8, 0.21], [-1.7, 0.21], [-2.32, 0.36]], plan: [[2.3, 0.74], [1.95, 0.88], [1.3, 0.915], [-1.4, 0.9], [-2.32, 0.8]], crown: 0.05, shoulder: 0.09, round: 0.1, bow: [0.2, 0.12], side: [0.04, 0.05, 0.03],
		cabin: [[1.3, 0.91], [0.6, 1.3], [0.2, 1.42], [-0.3, 1.46], [-0.9, 1.41], [-1.4, 1.22], [-1.88, 0.95]], cw: [0.79, 0.58], pane: [0.055, 0.035], windows: [[1.12, 0.02], [-0.07, -0.95], [-1.03, -1.45]], doors: [[0.95, -0.02], [-0.04, -1.0]], flare: 0.02, arch: 0.045,
		wheel: { rim: 0.225, w: 0.21, style: 'ten' }, lamps: 'box', lamp: [0.68, 0.71, 0.17, 0.06], grille: [[-0.4, 0.58], [0.4, 0.58], [0.45, 0.76], [-0.45, 0.76]], slats: 4, bright: true, mouth: [[-0.55, 0.33], [0.55, 0.33], [0.5, 0.46], [-0.5, 0.46]], tails: [0.68, 0.85, 0.17, 0.065], extras: ['strips'], pipes: [[-0.55, 0.3]] },
	pulga: {
		deck: [[1.76, 0.68], [1.7, 0.78], [1.48, 0.88], [0.95, 1.0], [-1.0, 1.03], [-1.76, 1.02], [-1.8, 0.9]], floor: [[1.76, 0.3], [1.4, 0.21], [-1.4, 0.21], [-1.8, 0.34]], plan: [[1.76, 0.62], [1.5, 0.76], [0.9, 0.81], [-1.2, 0.82], [-1.8, 0.75]], crown: 0.06, shoulder: 0.09, round: 0.11, bow: [0.16, 0.08], side: [0.04, 0.05, 0.02],
		cabin: [[1.2, 0.92], [0.6, 1.32], [0.3, 1.45], [-0.2, 1.51], [-1.2, 1.46], [-1.5, 1.38], [-1.78, 0.95]], cw: [0.73, 0.58], pane: [0.055, 0.035], windows: [[1.02, 0.0], [-0.09, -0.86], [-0.95, -1.36]], doors: [[0.86, -0.04], [-0.06, -0.92]], flare: 0.02, arch: 0.045,
		wheel: { rim: 0.19, w: 0.18, style: 'cover' }, lamps: 'box', lamp: [0.57, 0.72, 0.12, 0.085], grille: [[-0.3, 0.64], [0.3, 0.64], [0.32, 0.7], [-0.32, 0.7]], slats: 1, mouth: [[-0.42, 0.34], [0.42, 0.34], [0.38, 0.48], [-0.38, 0.48]], tails: [0.7, 0.95, 0.06, 0.14], extras: ['antenna', 'strips'], pipes: [[0.5, 0.27]] },
	serrano: {
		deck: [[2.32, 0.86], [2.24, 0.98], [2.0, 1.07], [1.15, 1.16], [-2.3, 1.16], [-2.38, 1.0]], floor: [[2.32, 0.42], [1.8, 0.3], [-1.8, 0.3], [-2.38, 0.46]], plan: [[2.32, 0.78], [2.0, 0.94], [-1.8, 0.95], [-2.38, 0.86]], crown: 0.05, shoulder: 0.08, round: 0.1, bow: [0.16, 0.08], side: [0.04, 0.06, 0.035],
		cabin: [[1.38, 1.08], [0.72, 1.56], [0.35, 1.7], [-0.3, 1.76], [-1.5, 1.72], [-2.0, 1.64], [-2.34, 1.08]], cw: [0.84, 0.66], pane: [0.055, 0.035], windows: [[1.2, 0.1], [0.0, -0.95], [-1.05, -1.9]], doors: [[1.0, 0.04], [0.02, -1.0]], flare: 0.035, clad: 0.1, arch: 0.06,
		wheel: { rim: 0.265, w: 0.25, style: 'split', color: 0x9aa0a5 }, lamps: 'slim', lamp: [[0.48, 0.86], [0.88, 0.88], [0.9, 0.97], [0.5, 0.93]], grille: [[-0.42, 0.62], [0.42, 0.62], [0.46, 0.92], [-0.46, 0.92]], slats: 5, bright: true, mouth: [[-0.6, 0.45], [0.6, 0.45], [0.55, 0.54], [-0.55, 0.54]], tailbar: [0.84, 1.0, 0.035], extras: ['rails', 'strips'], pipes: [[0.6, 0.38], [-0.6, 0.38]], pipe: 0.045 },
	cascalho: {
		deck: [[1.98, 0.66], [1.92, 0.78], [1.68, 0.88], [1.0, 0.98], [-1.0, 1.02], [-1.95, 1.0], [-2.0, 0.88]], floor: [[1.98, 0.28], [1.6, 0.22], [-1.6, 0.22], [-2.0, 0.36]], plan: [[1.98, 0.74], [1.7, 0.89], [1.25, 0.93], [0, 0.86], [-1.3, 0.92], [-2.0, 0.82]], crown: 0.05, shoulder: 0.08, round: 0.08, bow: [0.16, 0.08], side: [0.04, 0.05, 0.03],
		cabin: [[1.24, 0.9], [0.62, 1.26], [0.25, 1.4], [-0.3, 1.44], [-1.2, 1.38], [-1.5, 1.32], [-1.92, 0.94]], cw: [0.77, 0.58], pane: [0.055, 0.035], windows: [[1.06, 0.0], [-0.09, -0.92], [-1.0, -1.42]], doors: [[0.9, -0.04], [-0.06, -0.96]], flare: 0.07, arch: 0.07,
		wheel: { rim: 0.235, w: 0.24, style: 'ten', color: 0xd9b13a }, lamps: 'box', lamp: [0.64, 0.73, 0.15, 0.07], grille: [[-0.36, 0.62], [0.36, 0.62], [0.4, 0.75], [-0.4, 0.75]], slats: 3, mouth: [[-0.62, 0.32], [0.62, 0.32], [0.56, 0.5], [-0.56, 0.5]], tails: [0.72, 0.86, 0.1, 0.08], extras: ['bigwing', 'pods', 'flaps', 'livery', 'vent', 'splitter'], pipes: [[-0.52, 0.3]], pipe: 0.055 },
	perua: {
		deck: [[2.06, 1.0], [2.0, 1.12], [1.5, 1.14], [-2.0, 1.14], [-2.14, 1.0]], floor: [[2.06, 0.38], [1.6, 0.3], [-1.6, 0.3], [-2.14, 0.38]], plan: [[2.06, 0.76], [1.7, 0.84], [-1.9, 0.85], [-2.14, 0.78]], crown: 0.03, shoulder: 0.05, round: 0.17, bow: [0.16, 0.06], side: [0.03, 0.03, 0],
		cabin: [[2.0, 1.04], [1.8, 1.62], [1.6, 1.84], [1.1, 1.95], [-1.5, 1.95], [-1.9, 1.84], [-2.12, 1.04]], cw: [0.81, 0.68], pane: [0.075, 0.06], windows: [[1.84, 0.95], [0.83, 0.08], [-0.04, -0.8], [-0.92, -1.7]], doors: [[1.6, 0.89], [0.86, -0.86]], flare: 0.012, arch: 0.045, twoTone: true,
		wheel: { rim: 0.2, w: 0.18, style: 'cap' }, lamps: 'round', lamp: [0.58, 0.78, 0.1], bumper: 'chrome', tails: [0.72, 0.74, 0.045, 0.1], extras: ['badge', 'rails', 'board'], pipes: [[-0.45, 0.33]] },
	faisca: {
		deck: [[2.32, 0.62], [2.24, 0.72], [1.95, 0.82], [1.2, 0.93], [-1.2, 1.0], [-2.1, 1.02], [-2.32, 0.92]], floor: [[2.32, 0.24], [1.7, 0.16], [-1.7, 0.16], [-2.32, 0.34]], plan: [[2.32, 0.72], [1.95, 0.91], [1.4, 0.945], [-1.4, 0.94], [-2.32, 0.82]], crown: 0.07, shoulder: 0.11, round: 0.12, bow: [0.26, 0.16], side: [0.05, 0.06, 0.035],
		cabin: [[1.52, 0.85], [0.8, 1.2], [0.3, 1.36], [-0.2, 1.4], [-0.9, 1.34], [-1.6, 1.14], [-2.1, 0.96]], cw: [0.8, 0.54], pane: [0.05, 0.03], windows: [[1.28, 0.04], [-0.05, -1.35]], doors: [[1.05, 0.0], [-0.02, -1.02]], flare: 0.02, arch: 0.04, glassRoof: true,
		wheel: { rim: 0.26, w: 0.24, style: 'blade', color: 0x24272b }, lamps: 'slim', lamp: [[0.44, 0.63], [0.84, 0.69], [0.84, 0.73], [0.46, 0.665]], mouth: [[-0.5, 0.27], [0.5, 0.27], [0.46, 0.34], [-0.46, 0.34]], tailbar: [0.8, 0.86, 0.018], extras: ['skirts'], pipes: [] },
	marimbondo: {
		deck: [[2.12, 0.46], [2.06, 0.55], [1.85, 0.64], [1.3, 0.77], [0.9, 0.85], [-0.9, 0.93], [-1.4, 0.92], [-1.85, 0.8], [-2.08, 0.67], [-2.14, 0.56]], floor: [[2.12, 0.24], [1.6, 0.17], [-1.5, 0.17], [-2.14, 0.32]], plan: [[2.12, 0.7], [1.8, 0.84], [1.2, 0.885], [0.3, 0.86], [-0.6, 0.89], [-1.2, 0.93], [-1.8, 0.87], [-2.14, 0.76]], crown: 0.07, shoulder: 0.13, round: 0.09, bow: [0.24, 0.2], side: [0.05, 0.08, 0.03],
		cabin: [[1.02, 0.84], [0.55, 1.14], [0.22, 1.27], [-0.2, 1.31], [-0.65, 1.25], [-1.2, 1.08], [-1.8, 0.8]], cw: [0.76, 0.52], pane: [0.05, 0.04], windows: [[0.86, -0.3], [-0.38, -0.98]], doors: [[0.72, -0.4]], flare: 0.03, arch: 0.045, humps: [0.14, 0.05],
		wheel: { rim: 0.225, w: 0.25, style: 'five', color: 0xc4cace }, lamps: 'round', lamp: [0.585, 0.665, 0.1], mouth: [[-0.5, 0.27], [0.5, 0.27], [0.46, 0.37], [-0.46, 0.37]], tailbar: [0.7, 0.645, 0.034], extras: ['lid', 'signals', 'skirts'], pipes: [[0.42, 0.28], [-0.42, 0.28]], pipe: 0.045 },
	minuano: {
		deck: [[2.24, 0.36], [2.16, 0.46], [1.95, 0.6], [1.62, 0.765], [1.4, 0.81], [0.9, 0.845], [0, 0.87], [-0.9, 0.95], [-1.5, 0.96], [-2.0, 0.88], [-2.2, 0.8]], floor: [[2.24, 0.15], [1.4, 0.12], [-1.6, 0.12], [-2.2, 0.34]], plan: [[2.24, 0.76], [2.02, 0.92], [1.4, 1.0], [0.4, 0.9], [-0.4, 0.94], [-1.3, 1.02], [-2.2, 0.9]], crown: 0.06, shoulder: 0.1, round: 0.07, bow: [0.22, 0.14], side: [0.06, 0.1, 0.06],
		cabin: [[1.3, 0.71], [0.75, 0.98], [0.32, 1.11], [-0.05, 1.14], [-0.4, 1.12], [-1.0, 1.02], [-1.7, 0.87]], cw: [0.76, 0.46], pane: [0.055, 0.04], windows: [[1.06, -0.32]], doors: [[0.94, -0.42]], flare: 0.03, arch: 0.045, humps: [0.13, 0.08], blackTop: true, carbon: true,
		wheel: { rim: 0.272, w: 0.31, style: 'split', color: 0x1b1d20, ring: 0xd01f1c }, lamps: 'slim', lamp: [[0.6, 0.5], [0.8, 0.56], [0.79, 0.655], [0.61, 0.6]], mouth: [[-0.5, 0.2], [0.5, 0.2], [0.42, 0.33], [-0.42, 0.33]], tails: [0.76, 0.7, 0.042, 0.042], extras: ['trio', 'airbox', 'tallwing', 'quad', 'splitter', 'diffuser', 'skirts'], pipes: [[0.068, 0.6], [-0.068, 0.6], [0.068, 0.47], [-0.068, 0.47]], pipe: 0.052 },
};
export const TYPES = Object.keys(D);

// ---- Building a car -------------------------------------------------------------------------
const cache = {};
export function carGeometry(type)
{
	if (cache[type]) return cache[type];
	const d = D[type], s = SPECS[type], G = groundOf(s), kit = new Kit(), body = new Shell(), R = s.radius, sides = [1, -1];
	const deck = curve(d.deck), floor = curve(d.floor), plan = curve(d.plan), roof = curve(d.cabin), F = d.deck[0][0], B = d.deck.at(-1)[0], [lo, hi, scal] = d.side, arch = R + d.arch, RS = d.shoulder;
	const near = (z, y) => Math.min(...s.axle.map(a => Math.hypot(z - a, y - R)));
	// Side of the body at a height, as half width
	const sideX = (z, y) => { const b = floor(z), t = clamp((y - b) / (deck(z) - d.crown - b), 0, 1), w = plan(z); return w - lo * Math.max(0, (0.45 - t) / 0.45) ** 2 - hi * Math.max(0, (t - 0.5) / 0.5) ** 2 - scal * Math.sin(clamp((t - 0.12) / 0.42, 0, 1) * Math.PI) ** 2 + d.flare * smooth(arch + 0.16, arch + 0.01, near(z, y)); };
	const section = z =>
	{
		const top = deck(z), bot = floor(z), sh = top - d.crown, out = [], rb = 0.06, y0 = bot + rb, y1 = sh - RS, x0 = sideX(z, y0), x1 = sideX(z, y1);
		for (const k of [0, 0.35, 0.7, 1]) out.push([(x0 - rb) * k, bot]); for (const a of [0.35, 0.7]) out.push([x0 - rb + rb * Math.sin(a * HALF_PI), bot + rb - rb * Math.cos(a * HALF_PI)]);
		for (let i = 0; i <= 11; ++i) { const y = y0 + (y1 - y0) * i / 11; out.push([sideX(z, y), y]); }
		for (const a of [0.25, 0.5, 0.75]) out.push([x1 - RS + RS * Math.cos(a * HALF_PI), y1 + RS * Math.sin(a * HALF_PI)]);
		const hump = x => d.humps ? s.axle.reduce((o, a, i) => o + d.humps[i] * Math.exp(-(((x - s.track / 2) / 0.17) ** 2) - ((z - a) / 0.42) ** 2), 0) : 0;
		for (let i = 0; i <= 8; ++i) { const x = (x1 - RS) * (1 - i / 8); out.push([x, sh + d.crown * (1 - (x / (x1 - RS)) ** 2) + hump(x)]); }
		return out;
	};
	// The end faces are rounded off, and curved in plan
	const loft = (F, B, step, r, section, bow, reach) =>
	{
		const zs = []; for (const a of [0, 0.03, 0.12, 0.27, 0.48, 0.73]) zs.push(F - r * a); const n = Math.ceil((F - B - 2 * r) / step); for (let i = 0; i <= n; ++i) zs.push(F - r - (F - B - 2 * r) * i / n); for (const a of [0.73, 0.48, 0.27, 0.12, 0.03, 0]) zs.push(B + r * a);
		return zs.map(z =>
		{
			const e = Math.min(F - z, z - B), k = e < r ? r - Math.sqrt(Math.max(0, r * r - (r - e) ** 2)) : 0, half = section(z), ys = half.map(p => p[1]), my = (Math.max(...ys) + Math.min(...ys)) / 2, hy = (Math.max(...ys) - Math.min(...ys)) / 2, hx = Math.max(...half.map(p => p[0]));
			const pt = ([x, y], m) => { const X = x * (1 - k / hx), q = (x / hx) ** 2, f = bow[0] * q * smooth(F - reach, F, z), g = bow[1] * q * smooth(B + reach, B, z); return [m * X, my + (y - my) * (1 - k / Math.max(hy, k + 0.001)), z - f + g]; };
			return [...half.map(p => pt(p, 1)), ...half.slice(1, -1).reverse().map(p => pt(p, -1)), pt(half[0], 1)];
		});
	};
	body.grid(loft(F, B, 0.062, d.round, section, d.bow, 0.9), PAINT, true);
	// Upper body: straight sides that lean in, everything else follows the roof line
	const cab = new Shell(), CF = d.cabin[0][0], CB = d.cabin.at(-1)[0], [c0, c1] = d.cw, H = Math.max(...d.cabin.map(p => p[1])), base = z => deck(z) - d.crown - 0.05, low = Math.min(base(CF), base(CB)), lean = y => c0 + (c1 - c0) * clamp((y - low) / (H - low), 0, 1), fit = z => Math.min(1, (plan(z) - 0.04) / c0), CZ = (CF + CB) / 2;
	const cabSection = z =>
	{
		const top = Math.max(roof(z), base(z) + 0.004), b = Math.min(base(z), top - 0.004), h = top - b, r = Math.min(0.13, h * 0.6), out = [[0, b], [lean(b) * fit(z), b]], cr = Math.min(0.035, h * 0.2), y1 = top - cr - r, w = lean(y1) * fit(z);
		for (let i = 1; i <= 8; ++i) { const y = b + (y1 - b) * i / 8; out.push([lean(y) * fit(z), y]); } for (const a of [0.2, 0.4, 0.6, 0.8]) out.push([w - r + r * Math.cos(a * HALF_PI), y1 + r * Math.sin(a * HALF_PI)]);
		for (let i = 0; i <= 8; ++i) { const x = (w - r) * (1 - i / 8); out.push([x, top - cr * (x / (w - r)) ** 2]); } return out;
	};
	const cbow = [Math.min(0.2, (CF - CZ) * 0.22), Math.min(0.12, (CZ - CB) * 0.12)]; cab.grid(loft(CF, CB, 0.05, 0.001, cabSection, cbow, (CF - CB) * 0.45), d.twoTone ? WHITE : d.blackTop ? ['paint2', 0x101114, 'enamel'] : PAINT);

	// Panels cut from the upper body
	const facing = (axis, k) => t => (t[0][axis] + t[1][axis] + t[2][axis]) / 3 * Math.sign(k) > Math.abs(k), isPaint = l => l[0] === 'paint' || l[0] === 'paint2', [mr, mb] = d.pane;
	const under = (z, m) => { let y = 9; for (let i = -3; i <= 3; ++i) y = Math.min(y, roof(z + i / 3 * m) - Math.sqrt(1 - (i / 3) ** 2) * m); return y; }, sill = z => deck(z) - d.crown + mb;
	for (const [a, b] of d.windows) { const f = (x, y, z) => Math.max(sill(z) - y, y - under(z, mr + 0.05), b - z, z - a), side = t => Math.abs(t[0][3] + t[1][3] + t[2][3]) > 1.7; cab.cut((x, y, z) => f(x, y, z) - 0.014, d.bumper === 'chrome' ? CHROME : BLACK, side); cab.cut(f, GLASS, side); }
	const screen = k => (x, y, z) => Math.max(Math.abs(x) - (lean(y) * fit(z) - mr - 0.05), sill(z) + 0.01 - y, y - (H - mr - 0.045)) * k;
	for (const k of [0.16, -0.16]) { const face = facing(5, k), w = t => face(t) && (t[0][4] + t[1][4] + t[2][4]) / 3 < 0.95 && (k > 0 ? t[0][2] > CZ : t[0][2] < CZ), f = screen(1); if (type === 'jipe' && k < 0) continue; cab.cut((x, y, z) => f(x, y, z) - 0.018, BLACK, w); cab.cut(f, GLASS, w); }
	if (type === 'jipe') { const f = (x, y) => slab(0, 1.48, 0.5, 0.22, 0.05)(x, y), w = facing(5, -0.5); cab.cut((x, y, z) => f(x, y) - 0.02, BLACK, w); cab.cut(f, GLASS, w); }
	if (d.glassRoof) { const f = (x, y, z) => Math.max(Math.abs(x) - c1 + 0.09, z - 0.3, -0.95 - z); cab.cut(f, GLASS, facing(4, 0.8)); }
	if (type === 'vento') for (let i = 0; i < 5; ++i) { const z = -0.95 - i * 0.16; cab.refine((x, y, q) => Math.max(Math.abs(x) - 0.36, Math.abs(q - z) - 0.03), facing(4, 0.6), 0.03); cab.cut((x, y, q) => Math.max(Math.abs(x) - 0.36 + i * 0.03, Math.abs(q - z) - 0.03), BLACK, facing(4, 0.6)); }		// Engine cover louvres

	// Panels cut from the lower body
	const F2 = facing(5, 0.12), R2 = facing(5, -0.12), SIDE = t => Math.abs(t[0][3] + t[1][3] + t[2][3]) > 1.2, front = t => t[0][2] > F - 0.75 && F2(t), rear = t => t[0][2] < B + 0.6 && R2(t);
	const stamp = (f, look, where, size = 0.035) => { body.refine(f, where, size); body.cut(f, look, where); }, xy = f => (x, y) => f(Math.abs(x), y), mid = f => (x, y) => f(x, y);
	body.cut((x, y, z) => Math.max(Math.abs(x) - (c0 * fit(z) - 0.035), z - (CF - 0.32), CB + 0.16 - z), null, facing(4, 0.6));		// Open below the cabin
	if (d.bed) body.cut((x, y, z) => Math.max(Math.abs(x) - 0.8, z - d.bed[0], d.bed[1] - z), null, facing(4, 0.6));
	body.cut((x, y, z) => y - floor(z) - 0.03, BLACK, facing(4, -0.5));
	if (d.clad) body.cut((x, y, z) => Math.min(y - floor(z) - d.clad - 0.06, near(z, y) - arch - 0.055), TRIM, SIDE);
	for (const a of s.axle) { const f = (x, y, z) => Math.max(Math.hypot(z - a, y - R) - arch, s.track / 2 - 0.26 - Math.abs(x)); body.refine(f, t => Math.abs(t[0][0]) > 0.4 && Math.abs(t[0][2] - a) < arch + 0.2, 0.04); body.cut(f, null); }
	if (type === 'trovao' || type === 'cascalho') for (const m of [1, -1]) { const f = x => Math.abs(x - m * (type === 'trovao' ? 0.17 : 0.3)) - (type === 'trovao' ? 0.105 : 0.05), w = t => t[0][4] + t[1][4] + t[2][4] > 1.3 || t[0][2] < B + 0.1; if (type === 'trovao') { body.cut(f, DARK, w, isPaint); cab.cut(f, DARK, w, isPaint); } }
	if (d.extras.includes('livery')) { const f = (x, y, z) => Math.max(poly([[1.0, 0.3], [0.45, 0.3], [-1.0, 0.92], [-0.4, 0.92]])(z, y)); body.refine(f, SIDE, 0.04); body.cut(f, DARK, SIDE, isPaint); { const g = poly([[0.34, 0.3], [-1.11, 0.92], [-1.12, 0.92], [0.33, 0.3]]); body.refine((x, y, z) => g(z, y), SIDE, 0.04); } body.cut((x, y, z) => poly([[0.4, 0.3], [0.28, 0.3], [-1.17, 0.92], [-1.05, 0.92]])(z, y), ['parts', 0xe8502a, 'enamel'], SIDE, isPaint); body.cut((x, y, z) => disc(0.42, 0.68, 0.2)(z, y), PLATE, SIDE, l => l[0] !== 'glass'); }
	if (d.twoTone) { body.cut((x, y, z) => Math.max(1.02 - y, z - F), WHITE, () => true, isPaint); body.refine((x, y) => 1.02 - (1.02 - 0.52) * (1 - Math.abs(x) / 0.62) - y, front, 0.03); body.cut((x, y) => 0.5 + Math.abs(x) * 0.85 - y, WHITE, front, isPaint); body.seam((x, y) => 1.02 - y, 0.012, CHROME, SIDE); }
	// Bare carbon along the sill, in an arc behind the door and around the nose
	if (d.carbon) { const [a, b] = s.axle, f = (x, y, z) => { const r = Math.hypot(z - b, y - R + 0.06); return Math.min(Math.max(y - 0.35 - 0.05 * Math.cos((z - 0.1) * 1.6), z - a, b - z), Math.max(Math.abs(r - 0.68 + 0.05 * (y - R)) - 0.075, b + 0.12 - z), y - floor(z) - 0.075); }; const w = t => Math.abs(t[0][0] + t[1][0] + t[2][0]) > 1.2; body.refine(f, w, 0.035); body.cut(f, ['parts', 0x121316, 'enamel'], w, isPaint); }
	// Gaps around doors, bonnet and boot
	const gap = 0.0045; for (const [a, b] of d.doors) { body.seam((x, y, z) => door(z, y, a, b), gap, GAP, SIDE); }
	function slabMax(z, y, a, b, t, top) { return Math.max(b - z, z - a, t - y, y - top); }
	function door(z, y, a, b) { return Math.max(slabMax(z, y, a, b, floor(z) + 0.11, 3), arch + 0.045 - near(z, y)); }
	const top = facing(4, 0.45), bonnet = (x, y, z) => Math.max(Math.abs(x) - plan(z) + RS + (type === 'perua' ? -1 : 0.09), CF - 0.1 - z, z - (F - 0.2 - d.bow[0] * (x / plan(z)) ** 2)); if (type !== 'perua') body.seam(bonnet, gap, GAP, top, isPaint);
	if (CB > B + 0.35 && !d.bed) body.seam((x, y, z) => Math.max(Math.abs(x) - plan(Math.max(z, B + 0.5)) + RS + 0.1, z - CB + 0.02, floor(B) + 0.16 - y), gap, GAP, t => t[0][2] < CB + 0.1 && (top(t) || rear(t)), isPaint);
	else if (!d.twoTone) { const f = (x, y) => Math.max(Math.abs(x) - plan(B) + 0.14, floor(B) + 0.24 - y); body.refine(f, rear, 0.045); body.seam(f, gap, GAP, rear, isPaint); }
	{ const z = s.axle[1] - 0.05, y = deck(z) - d.crown - 0.2, f = (x, h, q) => disc(z, y, 0.07)(q, h) ; if (type !== 'besouro') { const w = t => SIDE(t) && t[0][0] < 0; body.refine(f, w, 0.03); body.seam(f, 0.003, GAP, w); } }		// Fuel cap
	// Front: grille with slats, lower intake, lamps
	if (d.grille) { const f = poly(d.grille, 0.02), y0 = d.grille[0][1], y1 = d.grille[2][1], n = d.slats, h = (y1 - y0) / n; stamp((x, y) => f(x, y) - 0.016, d.bright ? CHROME : TRIM, front); stamp(mid(f), BLACK, front, 0.03); for (let i = 1; i < n; ++i) body.cut((x, y) => Math.max(f(x, y) + 0.01, Math.abs(y - y0 - h * i) - h * 0.17), d.bright ? CHROME : TRIM, front); }
	if (d.mouth) { const f = poly(d.mouth, 0.025); stamp(mid(f), BLACK, front); const y0 = d.mouth[0][1], h = d.mouth[2][1] - y0; for (let i = 1; i < 4; ++i) body.cut((x, y) => Math.max(f(x, y) + 0.005, Math.abs(y - y0 - h * i / 4) - 0.006), TRIM, front); }
	if (d.lamps === 'slim') { const f = poly(d.lamp, 0.012), g = poly(d.lamp, -0.012); stamp((x, y) => f(Math.abs(x), y), BLACK, front); body.refine((x, y) => g(Math.abs(x), y), front, 0.02); body.cut((x, y) => { const X = Math.abs(x); return Math.max(g(X, y), -(g(X, y) + 0.016)); }, HEAD, front); for (const k of [0.33, 0.6]) { const [a, b, c, e] = d.lamp, cx = a[0] + (b[0] - a[0]) * k, cy = (a[1] + (b[1] - a[1]) * k + e[1] + (c[1] - e[1]) * k) / 2; stamp((x, y) => disc(cx, cy, 0.024)(Math.abs(x), y), HEAD, front, 0.015); } }
	if (d.lamps === 'box') { const [x, y, w, h] = d.lamp, f = slab(x, y, w, h, 0.03, 0.25); stamp((a, b) => f(Math.abs(a), b) - 0.012, BLACK, front); stamp((a, b) => f(Math.abs(a), b), LENS, front, 0.025); for (const k of [-0.36, 0.3]) { stamp((a, b) => disc(x + w * k, y, h * 0.74)(Math.abs(a), b), CHROME, front, 0.02); stamp((a, b) => disc(x + w * k, y, h * 0.56)(Math.abs(a), b), HEAD, front, 0.02); } body.cut((a, b) => Math.max(f(Math.abs(a), b), x + w * 0.74 - Math.abs(a)), AMBER, front); }
	const lift = (x, y, e = 1) => { let z = e > 0 ? -9 : 9; for (const t of body.tris) { if (e * t[0][2] < 0) continue; const [a, b, c] = t, D2 = (b[1] - c[1]) * (a[0] - c[0]) + (c[0] - b[0]) * (a[1] - c[1]); if (Math.abs(D2) < 1e-9) continue; const u = ((b[1] - c[1]) * (x - c[0]) + (c[0] - b[0]) * (y - c[1])) / D2, v = ((c[1] - a[1]) * (x - c[0]) + (a[0] - c[0]) * (y - c[1])) / D2; if (u < -0.001 || v < -0.001 || u + v > 1.001) continue; const q = u * a[2] + v * b[2] + (1 - u - v) * c[2]; z = e > 0 ? Math.max(z, q) : Math.min(z, q); } return Math.abs(z) > 8 ? (e > 0 ? F : B) : z; };		// Surface behind a point, seen from the front or the back
	const lampRound = (x, y, z, r) => { kit.add(CHROME, new T.TorusGeometry(r, r * 0.16, 10, 28), place(x, y, z + 0.012)).add(LENS, new T.CylinderGeometry(r * 0.98, r * 0.6, 0.05, 26), place(x, y, z - 0.02, HALF_PI)).add(HEAD, new T.SphereGeometry(r * 1.02, 24, 8, 0, Math.PI * 2, 0, 1.15), place(x, y, z - r * 0.38, HALF_PI)); };
	if (d.lamps === 'round') for (const m of sides) for (const o of d.twin ? [0, -d.twin] : [0]) { const [x, y, r] = d.lamp; lampRound(m * (x + o), y, lift(m * (x + o), y) + 0.012, r); }
	// Rear: lamps, plate
	const has2 = n => d.extras.includes(n), pair = (f, look, size = 0.03) => stamp((x, y) => f(Math.abs(x), y), look, rear, size);
	if (d.tails) { const [x, y, w, h] = d.tails, f = slab(x, y, w, h, Math.min(w, h) * 0.5); pair((a, b) => f(a, b) - 0.01, BLACK); pair(f, TAIL); if (type !== 'trovao') { const tall = h > w; body.cut((a, b) => Math.max(f(Math.abs(a), b), tall ? Math.abs(b - y + h * 0.12) - h * 0.2 : Math.abs(Math.abs(a) - x + w * 0.35) - w * 0.2), ['parts', 0xd8dde0, 'glazing'], rear); body.cut((a, b) => Math.max(f(Math.abs(a), b), tall ? Math.abs(b - y - h * 0.68) - h * 0.32 : Math.abs(Math.abs(a) - x - w * 0.75) - w * 0.25), AMBER, rear); } else for (const q of [-0.33, 0.33]) body.cut((a, b) => Math.max(f(Math.abs(a), b), Math.abs(Math.abs(a) - x - w * q) - 0.012), BLACK, rear); }
	if (has2('trio')) for (const [x, y] of [[0.64, 0.7], [0.7, 0.6]]) { const f = disc(x, y, 0.042); pair((a, b) => f(a, b) - 0.01, BLACK); pair(f, TAIL); }
	if (d.tailbar) { const [w, y, h] = d.tailbar, f = slab(0, y, w, h, h); pair((a, b) => f(a, b) - 0.022, BLACK); pair(f, TAIL, 0.02); pair(slab(w - 0.1, y, 0.11, h * 1.9, h), TAIL, 0.02); }
	const py = type === 'besouro' ? 0.62 : d.bed ? 0.72 : type === 'vento' ? 0.6 : type === 'minuano' ? 0.75 : floor(B) + 0.27, plateAt = (y, e) => { const z = lift(0, y, e); kit.box(TRIM, 0.43, 0.15, 0.012, 0, y, z + e * 0.004, 0, 0, 0, 0.004).box(PLATE, 0.4, 0.125, 0.012, 0, y, z + e * 0.01, 0, 0, 0, 0.003).box(['parts', 0x1c3f94, 'plastic'], 0.4, 0.028, 0.012, 0, y + 0.049, z + e * 0.0108, 0, 0, 0, 0.003); for (let i = 0; i < 7; ++i) kit.box(['parts', 0x111111, 'plastic'], 0.026, 0.055, 0.012, (i - 3) * 0.047, y - 0.014, z + e * 0.0112, 0, 0, 0, 0.003); }; plateAt(py, -1); if (type !== 'jipe') plateAt(d.mouth ? d.mouth[0][1] + 0.07 : type === 'picape' ? 0.58 : 0.5, 1); else plateAt(0.6, 1);

	kit.shell(body).shell(cab);
	details(type, d, s, kit, { F, B, G, R, arch, sides, deck, floor, plan, sideX, roof, lift, lean, H, CF, CB, c0, c1, lampRound, base });
	const g = kit.build(); g.translate(0, G, 0);
	// Measures for the body kits of the game: outlines sampled from tail to nose, and the side around every wheel arch
	const N = 40, r3 = v => Math.round(v * 1e3) / 1e3, sample = f => Array.from({ length: N + 1 }, (_, i) => r3(f(B + (F - B) * i / N))), turn = s.axle.map(a => [1, -1].map(e => Math.asin(clamp((R - floor(a + e * arch)) / (arch + 0.02), 0, 0.9))));
	const rim = (a, k, r) => Array.from({ length: 29 }, (_, i) => { const q = -turn[k][0] + (Math.PI + turn[k][0] + turn[k][1]) * i / 28; return r3(d.fenders ? s.track / 2 + (r > 0.05 ? -0.02 : 0.155) : sideX(clamp(a + Math.cos(q) * (arch + r), B, F), R + Math.sin(q) * (arch + r))); });
	let lip = CB; while (roof(lip) < H - 0.1) lip += 0.02;
	const shape = { F, B, R, H, CB, arch: r3(arch), round: d.round, bow: d.bow, crown: d.crown, hatch: lip < B + 0.75, lip: [r3(lip), r3(roof(lip))], roofW: c1, deck: sample(deck), floor: sample(floor), plan: sample(plan), low: sample(z => sideX(z, floor(z) + 0.09)), turn, arches: s.axle.map((a, k) => [rim(a, k, 0.15), rim(a, k, 0.02)]), wheel: [d.wheel.rim, d.wheel.w] };
	return cache[type] = { shape, full: g, pipes: d.pipes.map(([x, y]) => [x, y + G, B - 0.06]), seat: seatOf(d, G) };
}
const seatOf = (d, G) => { const w = d.windows[0], z = d.bed ? 0.1 : (w[0] + w[1]) / 2 - 0.42 * (w[0] - w[1]) / 1.1; return [Math.min(0.37, d.cw[0] - 0.42), Math.max(...d.cabin.map(p => p[1])) + G - 0.2, z]; };

// ---- Everything that is bolted on -----------------------------------------------------------
function details(type, d, s, kit, o)
{
	const { F, B, R, arch, sides, deck, floor, plan, sideX, lift, H, CF, CB, c0, c1 } = o, has = n => d.extras.includes(n), chrome = d.bumper === 'chrome' ? CHROME : TRIM;
	// Wheel wells
	for (const a of s.axle) for (const m of sides) { const from = s.track / 2 - 0.27, to = d.fenders ? s.track / 2 : plan(a) + d.flare * 0.6 - 0.05, g = new T.CylinderGeometry(arch + 0.012, arch + 0.012, to - from, 26, 1, true, -Math.PI - 0.25, Math.PI + 0.5), x = m * (from + to) / 2; g.scale(-1, 1, 1); kit.add(BLACK, g, place(x, R, a, 0, 0, HALF_PI)); kit.add(BLACK, new T.CircleGeometry(arch + 0.012, 26, -0.25, Math.PI + 0.5), place(m * (s.track / 2 - 0.26), R, a, 0, m * HALF_PI)); }
	// Round fenders of the classic
	if (d.fenders) for (const [i, a] of s.axle.entries()) for (const m of sides)
	{
		const rows = [], x0 = i ? 0.4 : 0.34, x1 = s.track / 2 + 0.13, A0 = i ? -0.25 : 0.06, A1 = Math.PI + (i ? 0.12 : 0.28);
		for (let k = 0; k <= 26; ++k) { const q = A0 + (A1 - A0) * k / 26, c = Math.cos(q), n = Math.sin(q), row = [], out = 0.14 + 0.05 * Math.max(0, (i ? -1 : 1) * c); for (let j = 0; j <= 10; ++j) { const t = j / 10, w = Math.sin(Math.min(1, t * 1.08) * HALF_PI), rad = arch + out * Math.sqrt(Math.max(0, 1 - w ** 2.6)) + (1 - t) * 0.03; row.push([m * (x0 + (x1 - x0) * Math.sin(t * HALF_PI) ** 0.9), R + n * rad, a + c * rad * (i ? 1.06 : 1.06)]); } rows.push(m > 0 ? row.reverse() : row); }
		const f = new Shell().grid(rows, PAINT); kit.shell(f).add(PAINT, new T.CircleGeometry(arch + 0.13, 26, -0.1, Math.PI + 0.2), place(m * (x0 + 0.05), R, a, 0, -m * HALF_PI)); const y = i ? 0.74 : 0.74, z = a + (i ? -1 : 1) * (arch + 0.075);
		if (!i) o.lampRound(m * 0.62, y - 0.02, z + 0.035, 0.092); else kit.add(CHROME, new T.SphereGeometry(0.075, 20, 12), place(m * 0.62, y - 0.02, z + 0.03, 0, 0, 0, V(0.85, 1.35, 0.6))).add(TAIL, new T.SphereGeometry(0.066, 20, 12), place(m * 0.62, y - 0.02, z + 0.012, 0, 0, 0, V(0.85, 1.35, 0.7)));
		kit.add(CHROME, new T.SphereGeometry(0.03, 12, 8), place(m * 0.62, i ? 0.6 : 0.9, i ? z + 0.02 : a + 0.12, 0, 0, 0, V(1, 0.8, 1.8)));
	}
	// Bumpers
	if (d.bumper) for (const [z0, e] of [[F, 1], [B, -1]]) { const y = type === 'perua' ? 0.47 : type === 'jipe' ? 0.58 : type === 'picape' ? 0.52 : 0.45, w = type === 'besouro' ? 0.74 : plan(z0) + 0.03, z = z0 + e * (type === 'besouro' ? 0.13 : 0.07), h = type === 'picape' || type === 'jipe' ? 0.085 : 0.05, pts = []; for (let i = -6; i <= 6; ++i) { const t = i / 6; pts.push(V(t * w, y, z - e * 0.2 * Math.abs(t) ** 3)); } kit.add(type === 'jipe' ? TRIM : CHROME, squash(pts, h, 0.032)); for (const m of sides) kit.add(type === 'jipe' ? TRIM : CHROME, new T.SphereGeometry(1, 12, 10), new T.Matrix4().compose(pts[m > 0 ? 12 : 0], new T.Quaternion(), V(0.034, h, 0.04))); for (const m of sides) if (type !== 'jipe') kit.box(type === 'picape' ? TRIM : CHROME, 0.05, h * 2.6, 0.05, m * w * 0.45, y, z + e * 0.02, 0, 0, 0, 0.02); }
	// Mirrors, handles, wipers
	for (const m of sides)
	{
		const z = d.windows[0][0] - 0.13, y = deck(z) - d.crown + 0.12, x = o.lean(y) * Math.min(1, (plan(z) - 0.04) / c0), look = d.bumper === 'chrome' ? CHROME : PAINT; kit.rod(TRIM, [m * (x - 0.01), y - 0.05, z], [m * (x + 0.12), y, z], 0.013).add(look, new T.SphereGeometry(0.1, 18, 12), place(m * (x + 0.17), y + 0.01, z + 0.01, 0, m * -0.1, 0, V(1.0, 0.62, 0.62))).add(['parts', 0xf0f4f6, 'chrome'], new T.CircleGeometry(0.085, 20), place(m * (x + 0.165), y + 0.01, z - 0.047, 0, Math.PI + m * 0.12, 0, V(1, 0.6, 1)));
		for (const [, b] of d.doors) { const hz = b + 0.17, hy = deck(hz) - d.crown - 0.13, hx = sideX(hz, hy); kit.box(chrome === CHROME ? CHROME : has('livery') || type === 'vento' ? TRIM : PAINT, 0.028, 0.026, 0.17, m * (hx + 0.022), hy, hz, 0, 0, 0, 0.011).box(BLACK, 0.012, 0.045, 0.12, m * (hx + 0.001), hy, hz, 0, 0, 0, 0.005); }
		if (type !== 'vento') kit.rod(BLACK, [m * 0.12 + 0.12, deck(CF) + 0.012, CF - 0.02], [m * 0.12 + 0.5, deck(CF) + 0.075, CF - 0.17], 0.008);
	}
	// Exhaust: pipes with a dark bore
	const pr = d.pipe ?? 0.034; for (const [x, y] of d.pipes) { const z = B - 0.05; kit.add(CHROME, new T.CylinderGeometry(pr, pr, 0.24, 22, 1, true), place(x, y, z + 0.09, HALF_PI)).add(CHROME, new T.TorusGeometry(pr, pr * 0.13, 8, 24), place(x, y, z - 0.03)).add(BLACK, new T.CircleGeometry(pr * 0.98, 20), place(x, y, z - 0.012, 0, Math.PI)); if (type !== 'vento') kit.add(STEEL, new T.CapsuleGeometry(0.085, 0.4, 5, 14), place(x * 0.8, y + 0.02, B + 0.52, HALF_PI, 0, 0, V(1.3, 1, 0.8))); }
	kit.box(BLACK, plan(0) * 1.5, 0.06, F - B - 1.1, 0, floor(0) + 0.05, 0);
	inside(type, d, s, kit, o);
	const at = (x, y) => lift(x, y);
	if (has('rack') || has('rails') || has('board')) { const z0 = CF - (type === 'jipe' ? 0.5 : 0.9), z1 = CB + 0.35, w = c1 - 0.06, y = H + 0.05; for (const m of sides) { kit.tube(type === 'jipe' ? TRIM : ALLOY, [[m * w, H - 0.07, z0], [m * w, y - 0.005, z0 - 0.09], [m * w, y, (z0 + z1) / 2], [m * w, y, z1 + 0.12], [m * w, H - 0.06, z1]], 0.017); } if (type !== 'serrano') for (let i = 0; i < 4; ++i) { const z = z0 - 0.15 + (z1 - z0 + 0.3) * i / 3; kit.rod(type === 'jipe' ? TRIM : ALLOY, [-w, y + 0.01, z], [w, y + 0.01, z], 0.014); } }
	if (has('rack')) { kit.box(['parts', 0x8a5a36, 'leather'], 0.8, 0.22, 0.55, -0.1, H + 0.18, -0.95, 0, 0, 0, 0.05).box(['parts', 0x4d6b3c, 'cloth'], 0.5, 0.18, 0.4, 0.12, H + 0.16, -0.35, 0, 0.2, 0, 0.07); for (const x of [-0.45, -0.15, 0.15, 0.45]) { kit.add(TRIM, new T.CylinderGeometry(0.075, 0.06, 0.07, 18), place(x, H + 0.04, CF - 0.42, HALF_PI)).add(HEAD, new T.CircleGeometry(0.064, 18), place(x, H + 0.04, CF - 0.382)); } }
	if (has('board')) kit.add(['parts', 0xf4e9d0, 'enamel'], new T.SphereGeometry(1, 26, 14), place(0.12, H + 0.13, -0.1, 0, 0.05, 0, V(0.25, 0.035, 1.15))).add(['parts', 0xe8502a, 'enamel'], new T.SphereGeometry(1, 26, 12), place(0.12, H + 0.133, -0.1, 0, 0.05, 0, V(0.05, 0.036, 1.12)));
	if (has('spare')) { wheel(kit, s.radius * 0.97, d.wheel, new T.Matrix4().multiplyMatrices(place(0.08, 0.98, B - 0.13), place(0, 0, 0, 0, HALF_PI, 0)), 0); }
	if (has('bull')) { for (const m of sides) kit.tube(TRIM, [[m * 0.36, 0.55, F + 0.08], [m * 0.37, 0.8, F + 0.17], [m * 0.32, 0.99, F + 0.13]], 0.026); kit.rod(TRIM, [-0.32, 0.99, F + 0.13], [0.32, 0.99, F + 0.13], 0.026).rod(TRIM, [-0.36, 0.76, F + 0.16], [0.36, 0.76, F + 0.16], 0.02).add(STEEL, new T.CylinderGeometry(0.055, 0.055, 0.32, 16), place(0, 0.6, F + 0.12, 0, 0, HALF_PI)); }
	if (has('snorkel')) kit.tube(BLACK, [[-0.86, 0.98, 0.95], [-0.89, 1.08, 0.7], [-0.83, 1.5, 0.56], [-0.78, 1.86, 0.44]], 0.035).box(BLACK, 0.09, 0.13, 0.1, -0.78, 1.92, 0.47);
	if (has('boards')) for (const m of sides) kit.box(TRIM, 0.17, 0.035, 1.35, m * 0.74, 0.28, 0.02, 0, 0, 0, 0.012).box(CHROME, 0.012, 0.03, 1.35, m * 0.828, 0.285, 0.02, 0, 0, 0, 0.005);
	if (has('vents')) for (let i = 0; i < 8; ++i) kit.box(BLACK, 0.034, 0.004, 0.13, (i - 3.5) * 0.065, deck(-1.5) - 0.015, -1.5, -0.62, 0, 0, 0.002);
	if (has('rollbar')) { kit.tube(CHROME, [[-0.8, 1.1, -1.05], [-0.74, 1.68, -1.02], [-0.6, 1.76, -1.02], [0.6, 1.76, -1.02], [0.74, 1.68, -1.02], [0.8, 1.1, -1.05]], 0.03, 40); for (const m of sides) kit.rod(CHROME, [m * 0.72, 1.62, -1.03], [m * 0.8, 1.14, -1.6], 0.024); }
	if (d.bed) { const [a, b] = d.bed, L = a - b, z = (a + b) / 2, Y = 0.72; kit.box(BLACK, 1.62, 0.04, L, 0, Y, z).box(BLACK, 0.02, 0.42, L, -0.8, 0.92, z).box(BLACK, 0.02, 0.42, L, 0.8, 0.92, z).box(BLACK, 1.62, 0.42, 0.02, 0, 0.92, a).box(BLACK, 1.62, 0.42, 0.02, 0, 0.92, b); for (let i = 0; i < 9; ++i) kit.box(TRIM, 0.05, 0.02, L - 0.05, (i - 4) * 0.17, Y + 0.025, z); }
	if (has('cargo')) kit.box(['parts', 0xb98046, 'wood'], 0.55, 0.4, 0.55, -0.42, 0.95, -2.0, 0, 0.1).box(['parts', 0xcf9a5b, 'wood'], 0.5, 0.34, 0.5, 0.38, 0.92, -1.6, 0, -0.15).add(['parts', 0x2a7f9e, 'plastic'], new T.CylinderGeometry(0.17, 0.17, 0.5, 18), place(0.35, 1.0, -2.12));
	if (has('airbox')) { const C = ['paint2', 0x101114, 'enamel'], rows = []; for (let i = 0; i <= 14; ++i) { const t = i / 14, z = -0.3 - t * 1.25, w = 0.2 * (1 - 0.5 * t), top = Math.max(o.roof(z), deck(z)) + 0.105 * (1 - t) ** 0.7, low = Math.max(o.roof(z), deck(z)) - 0.05, row = []; for (let k = 0; k <= 12; ++k) { const a = k / 12 * Math.PI; row.push([Math.cos(a) * w, low + (top - low) * Math.sin(a) ** 0.6, z]); } rows.push(row); } kit.shell(new Shell().grid(rows, C)).shell(new Shell().grid(rows.map(r => [...r].reverse()), C)); const z = -0.302, y = o.roof(z); kit.add(BLACK, new T.SphereGeometry(1, 20, 12), place(0, y + 0.02, z - 0.04, 0, 0, 0, V(0.185, 0.075, 0.03))); }
	if (has('quad')) kit.add(CHROME, new T.TorusGeometry(0.148, 0.011, 10, 36), place(0, 0.535, B - 0.06)).add(BLACK, new T.CircleGeometry(0.148, 30), place(0, 0.535, B - 0.045, 0, Math.PI)).add(BLACK, new T.CylinderGeometry(0.148, 0.148, 0.14, 30, 1, true), place(0, 0.535, B + 0.02, HALF_PI));
	if (has('lid')) { const tilt = z => Math.atan2(deck(z + 0.05) - deck(z - 0.05), 0.1); for (let i = 0; i < 7; ++i) { const z = -1.63 - i * 0.036; kit.box(BLACK, 0.62 - i * 0.012, 0.012, 0.017, 0, Math.max(deck(z), o.roof(z)) + 0.002, z, -tilt(z), 0, 0, 0.004); } }
	if (has('signals')) for (const m of sides) { const [lx, ly, lr] = d.lamp, lz = lift(m * lx, ly); kit.add(PAINT, new T.SphereGeometry(1, 26, 18), place(m * lx, ly - 0.005, lz - 0.2, 0.05, 0, 0, V(lr * 1.22, lr * 1.2, 0.225))); const x = m * 0.62, z = lift(x, 0.43); kit.box(AMBER, 0.17, 0.06, 0.03, x, 0.44, z + 0.004, 0, m * 0.42, 0, 0.012); }
	if (has('scoop')) kit.box(DARK, 0.5, 0.09, 0.62, 0, deck(1.35) + 0.015, 1.35, 0.05, 0, 0, 0.04).box(BLACK, 0.42, 0.05, 0.02, 0, deck(1.66) + 0.03, 1.655);
	if (has('duck')) kit.box(PAINT, 1.6, 0.035, 0.24, 0, deck(-2.2) + 0.045, -2.33, 0.28, 0, 0, 0.016);
	if (has('vent')) for (const m of sides) for (let i = 0; i < 4; ++i) kit.box(BLACK, 0.2, 0.012, 0.03, m * 0.2, deck(1.35 - i * 0.07) - 0.002, 1.35 - i * 0.07, 0.14, 0, 0, 0.005);
	if (has('splitter')) { const w = plan(F - 0.5) * 0.98; kit.box(BLACK, w * 1.75, 0.025, 0.5, 0, floor(F) - 0.02, F - 0.32 - d.bow[0] * 0.3, 0, 0, 0, 0.01); for (const m of sides) kit.box(BLACK, 0.02, 0.09, 0.3, m * w * 0.88, floor(F) + 0.01, F - 0.42 - d.bow[0] * 0.5); }
	if (has('skirts')) for (const m of sides) kit.box(BLACK, 0.05, 0.05, s.axle[0] - s.axle[1] - 2 * arch - 0.06, m * (plan(0) - 0.02), floor(0) + 0.02, (s.axle[0] + s.axle[1]) / 2, 0, 0, 0, 0.02);
	if (has('scoops')) for (const m of sides) { const z = -0.72, y = 0.62, x = sideX(z, y); kit.add(BLACK, new T.SphereGeometry(1, 18, 12), place(m * (x - 0.03), y, z, 0, 0, 0.0, V(0.045, 0.13, 0.2))).box(PAINT, 0.025, 0.05, 0.42, m * (x + 0.015), y + 0.13, z + 0.02, -0.12, 0, 0, 0.012).box(BLACK, 0.012, 0.018, 0.3, m * (x + 0.018), y, z, 0, 0, 0, 0.005); }
	if (has('diffuser')) { kit.box(BLACK, 1.35, 0.02, 0.36, 0, 0.3, B + 0.22, -0.35); for (let i = -3; i <= 3; ++i) kit.box(BLACK, 0.014, 0.12, 0.34, i * 0.19, 0.27, B + 0.22, -0.3, 0, 0, 0.005); }
	const blade = (y, z, w, chord, tilt, look) => { const N = 10, sec = []; for (let i = 0; i <= N; ++i) { const t = 0.5 - 0.5 * Math.cos(i / N * Math.PI); sec.push([t, 0.07 * Math.sqrt(t) * (1 - t) * 1.6 - 0.22 * t * (1 - t)]); } for (let i = N - 1; i > 0; --i) { const t = 0.5 - 0.5 * Math.cos(i / N * Math.PI); sec.push([t, -0.05 * Math.sqrt(t) * (1 - t) - 0.22 * t * (1 - t)]); } const rows = []; for (let k = 0; k <= 12; ++k) { const x = w * (1 - k / 6), c = Math.cos(tilt), n = Math.sin(tilt), row = sec.map(([a, b]) => [x, y + (b * c + a * n) * chord, z + chord / 2 - (a * c - b * n) * chord]); rows.push([...row, row[0]]); } kit.shell(new Shell().grid(rows, look, true)); };
	if (has('spoiler')) { blade(1.06, B + 0.18, 0.82, 0.26, 0.12, BLACK); for (const m of sides) kit.box(BLACK, 0.025, 0.16, 0.14, m * 0.5, 0.98, B + 0.22, 0.2); }
	if (has('tallwing')) { blade(1.2, B + 0.12, 0.9, 0.34, 0.16, ['parts', 0x121316, 'enamel']); for (const m of sides) { kit.box(PAINT, 0.014, 0.13, 0.3, m * 0.905, 1.185, B + 0.12, 0, 0, 0, 0.006); kit.box(BLACK, 0.022, 0.36, 0.13, m * 0.42, 1.03, B + 0.28, -0.42, 0, 0, 0.006); } }
	if (has('bigwing')) { blade(1.52, B + 0.28, 0.74, 0.3, 0.2, DARK); blade(1.36, B + 0.33, 0.7, 0.18, 0.1, DARK); for (const m of sides) kit.box(DARK, 0.014, 0.24, 0.32, m * 0.745, 1.45, B + 0.27, 0, 0, 0, 0.008).box(BLACK, 0.025, 0.22, 0.12, m * 0.42, 1.3, B + 0.42, -0.4); }
	if (has('pods')) { for (const x of [-0.42, -0.16, 0.16, 0.42]) { const z = F + 0.03 - d.bow[0] * (x / 0.9) ** 2, y = 0.72; kit.add(BLACK, new T.CylinderGeometry(0.095, 0.075, 0.1, 22), place(x, y, z, HALF_PI)).add(CHROME, new T.TorusGeometry(0.092, 0.008, 8, 26), place(x, y, z + 0.05)).add(HEAD, new T.CircleGeometry(0.086, 22), place(x, y, z + 0.052)); } kit.rod(TRIM, [-0.55, 0.61, F], [0.55, 0.61, F], 0.014).box(PAINT, 0.24, 0.06, 0.32, 0, H + 0.02, 0.0, -0.06, 0, 0, 0.025).box(BLACK, 0.2, 0.035, 0.02, 0, H + 0.025, 0.162); }
	if (has('flaps')) for (const a of s.axle) for (const m of sides) kit.box(['parts', 0xc8371e, 'plastic'], 0.28, 0.3, 0.012, m * (s.track / 2 + 0.02), 0.26, a - R - 0.1, 0.1, 0, 0, 0.005);
	if (has('strips')) for (const m of sides) { const z = (s.axle[0] + s.axle[1]) / 2, y = floor(0) + 0.3; kit.box(d.bright ? CHROME : TRIM, 0.016, 0.035, s.axle[0] - s.axle[1] - 2 * arch - 0.12, m * (sideX(z, y) + 0.004), y, z, 0, 0, 0, 0.007); }
	if (has('antenna')) kit.rod(BLACK, [0, H - 0.01, -0.9], [0, H + 0.32, -1.12], 0.005, 6).add(BLACK, new T.SphereGeometry(0.022, 10, 8), place(0, H, -0.9));
	if (has('badge')) { const z = at(0, 0.8) + 0.008; kit.add(CHROME, new T.TorusGeometry(0.13, 0.014, 8, 34), place(0, 0.83, z)); kit.add(CHROME, new T.SphereGeometry(0.045, 16, 10), place(0, 0.86, z, 0, 0, 0, V(1, 1, 0.35))); for (const y of [0.8, 0.765]) kit.rod(CHROME, [-0.085 + (0.8 - y) * 0.6, y, z], [0.085 - (0.8 - y) * 0.6, y, z], 0.008, 6); }
	const w = d.wheel; for (let i = 0; i < 4; ++i) { const m = i % 2 ? -1 : 1, M = place(m * s.track / 2, R, s.axle[i >> 1]); if (m < 0) M.multiply(place(0, 0, 0, 0, Math.PI, 0)); wheel(kit, R, w, M, 1 + i); }
}
// Flat bar along a curve
function squash(pts, h, t) { const c = new T.CatmullRomCurve3(pts), rows = []; for (let i = 0; i <= 30; ++i) { const p = c.getPoint(i / 30), d = c.getTangent(i / 30), n = V(d.z, 0, -d.x).normalize(), row = []; for (let k = 0; k <= 14; ++k) { const a = -k / 14 * Math.PI * 2, x = Math.sign(Math.cos(a)) * Math.abs(Math.cos(a)) ** 0.7 * t, y = Math.sign(Math.sin(a)) * Math.abs(Math.sin(a)) ** 0.7 * h; row.push([p.x + n.x * x, p.y + y, p.z + n.z * x]); } rows.push(row); } const s = new Shell().grid(rows, CHROME), g = new T.BufferGeometry(), P = [], N = []; for (const t2 of s.tris) for (const v of t2.slice(0, 3)) { P.push(v[0], v[1], v[2]); N.push(v[3], v[4], v[5]); } g.setAttribute('position', new T.Float32BufferAttribute(P, 3)); g.setAttribute('normal', new T.Float32BufferAttribute(N, 3)); return g; }

// Seats, dashboard, wheel
function inside(type, d, s, kit, o)
{
	const [sx, top, z] = seatOf(d, 0), floorY = o.floor(0) + 0.12, y = Math.max(floorY + 0.2, top - 0.98), W = d.cw[0] - 0.07, seat = type === 'vento' || type === 'cascalho' || type === 'marimbondo' || type === 'minuano' ? ['parts', 0x7a1f16, 'cloth'] : type === 'faisca' ? ['parts', 0xd9d4c8, 'leather'] : type === 'pulga' ? CLOTH : LEATHER;
	const chair = (x, zz, w = 0.46) => kit.box(seat, w, 0.15, 0.5, x, y, zz, -0.1, 0, 0, 0.06).box(seat, w, Math.max(0.35, top - y - 0.2), 0.14, x, y + (top - y - 0.12) / 2, zz - 0.29, -0.2, 0, 0, 0.06).box(seat, 0.24, 0.14, 0.09, x, top - 0.02, zz - 0.4, -0.15, 0, 0, 0.04);
	for (const x of [-sx, sx]) chair(x, z); const last = d.windows.at(-1)[1]; if (type !== 'vento' && type !== 'cascalho' && type !== 'minuano' && type !== 'marimbondo') { for (let q = z - 0.95; q > last + (type === 'perua' ? 0.1 : -0.15) && q > o.CB + 0.45; q -= 0.9) chair(0, q, W * 1.75); }
	const dz = Math.min(z + 0.86, o.CF - 0.28), dy = Math.min(o.deck(dz) - d.crown + 0.0, top - 0.32); kit.box(BLACK, W * 1.92, 0.16, 0.34, 0, dy, dz, 0.1, 0, 0, 0.05).box(TRIM, 0.34, 0.09, 0.14, sx, dy + 0.09, dz - 0.08, 0, 0, 0, 0.035).box(TRIM, 0.22, 0.3, 0.7, 0, y - 0.02, z + 0.35, 0, 0, 0, 0.05).box(['head', 0xffffff, 'glazing'], 0.13, 0.012, 0.012, sx, dy + 0.085, dz - 0.153, 0, 0, 0, 0.004);
	kit.add(BLACK, new T.TorusGeometry(0.175, 0.017, 9, 30), place(sx, dy + 0.02, dz - 0.32, 0.42)).box(TRIM, 0.33, 0.035, 0.02, sx, dy + 0.02, dz - 0.32, 0.42).box(TRIM, 0.09, 0.09, 0.035, sx, dy + 0.02, dz - 0.325, 0.42).rod(BLACK, [sx, dy + 0.01, dz - 0.31], [sx, dy - 0.05, dz - 0.1], 0.022);
	if (type === 'cascalho') { kit.tube(ALLOY, [[-0.62, floorY, z - 0.5], [-0.56, top + 0.08, z - 0.5], [0, top + 0.12, z - 0.5], [0.56, top + 0.08, z - 0.5], [0.62, floorY, z - 0.5]], 0.02, 30); kit.rod(ALLOY, [-0.58, floorY + 0.1, z - 0.5], [0.55, top + 0.04, z - 0.5], 0.018); }
}

// ---- Wheels ---------------------------------------------------------------------------------
function wheel(kit, R, w, M, bone)
{
	const h = w.w / 2, r = w.rim, c = Math.min(0.045, (R - r) * 0.5), face = ['parts', w.color ?? 0xc4cace, 'alloy'], put = (look, g, m = null) => kit.add(look, m ? g.applyMatrix4(m) : g, M, bone);
	// Tyre: bulging side wall, round shoulder, grooves
	const side = [[h * 0.82, r - 0.004], [h * 0.93, r + 0.008], [h, r + (R - r) * 0.45]]; for (let i = 0; i <= 5; ++i) { const a = i / 5 * HALF_PI; side.push([h - c + c * Math.cos(a) - 0.004, R - c + c * Math.sin(a)]); }
	const g = w.knob ? 0.016 : 0.008, tread = []; for (const x of [0.5, 0, -0.5]) tread.push([(x + 0.09) * h, R], [(x + 0.07) * h, R - g], [(x - 0.07) * h, R - g], [(x - 0.09) * h, R]);
	put(RUBBER, lathe([...side, ...tread, ...side.map(([x, y]) => [-x, y]).reverse()].reverse(), 40));
	if (w.knob) for (let i = 0; i < 24; ++i) for (const x of [-1, 1]) { const a = (i + (x > 0 ? 0.5 : 0)) / 24 * Math.PI * 2; put(RUBBER, new T.BoxGeometry(h * 0.6, 0.022, 0.05), new T.Matrix4().makeRotationX(a).multiply(place(x * h * 0.74, R - 0.002, 0, 0, x * 0.3))); }
	// Rim barrel and brake disc
	put(w.style === 'steel' ? STEEL : face, lathe([[h * 0.8, r - 0.022], [h * 0.9, r - 0.008], [h * 0.88, r + 0.004], [h * 0.8, r + 0.004]].reverse(), 40)); put(STEEL, lathe([[-h * 0.85, r - 0.012], [h * 0.82, r - 0.02]], 40)); put(STEEL, new T.CircleGeometry(r - 0.01, 30), place(-h * 0.55, 0, 0, 0, HALF_PI));
	put(['parts', 0x9da2a6, 'steel'], new T.CylinderGeometry(r * 0.78, r * 0.78, 0.022, 32), place(h * 0.12, 0, 0, 0, 0, HALF_PI)); put(STEEL, new T.CylinderGeometry(r * 0.36, r * 0.36, 0.05, 20), place(h * 0.2, 0, 0, 0, 0, HALF_PI));
	if (w.ring) { put(['parts', w.ring, 'enamel'], new T.TorusGeometry(r - 0.004, 0.0085, 8, 44), place(h * 0.9, 0, 0, 0, HALF_PI)); put(['parts', 0xc21d18, 'enamel'], softBox(0.07, 0.085, 0.2, 0.02).clone(), place(h * 0.12, r * 0.6, r * 0.28, -0.4)); }
	const spoke = (n, wide, thick, out, twist = 0, taper = 0.7) => { for (let i = 0; i < n; ++i) { const a = i / n * Math.PI * 2, b = softBox(thick, r - 0.03, wide, Math.min(thick, wide) * 0.3).clone(), p = b.attributes.position; for (let k = 0; k < p.count; ++k) { const y = p.getY(k) / (r - 0.03) + 0.5; p.setZ(k, p.getZ(k) * (1 - (1 - taper) * y) + twist * y * y); p.setX(k, p.getX(k) + 0.02 * y * y); } put(face, b, new T.Matrix4().makeRotationX(a).multiply(place(h * out, (r - 0.03) / 2, 0))); } };
	const hub = (rad, look, x = 0.82) => put(look, lathe([[h * x + 0.012, 0.001], [h * x + 0.01, rad * 0.7], [h * x, rad], [h * x - 0.04, rad * 1.05]].reverse(), 24)), nuts = (n, rad, x = 0.8) => { for (let i = 0; i < n; ++i) { const a = i / n * Math.PI * 2; put(CHROME, new T.CylinderGeometry(0.009, 0.009, 0.02, 6), place(h * x, Math.cos(a) * rad, Math.sin(a) * rad, 0, 0, HALF_PI)); } };
	if (w.style === 'five') { spoke(5, 0.1, 0.05, 0.62); hub(0.055, BLACK); nuts(5, 0.075); }
	if (w.style === 'six') { spoke(6, 0.085, 0.05, 0.6); hub(0.055, CHROME); nuts(6, 0.078, 0.78); }
	if (w.style === 'fat') { spoke(5, 0.12, 0.05, 0.55, 0, 0.55); hub(0.045, CHROME); nuts(5, 0.066, 0.76); put(CHROME, new T.TorusGeometry(r - 0.012, 0.012, 8, 40), place(h * 0.86, 0, 0, 0, HALF_PI)); }
	if (w.style === 'ten') { spoke(10, 0.03, 0.04, 0.62, 0, 1.1); hub(0.045, face); nuts(5, 0.06); }
	if (w.style === 'split') { for (const t of [0.05, -0.05]) spoke(5, 0.034, 0.045, 0.64, t, 1); hub(0.045, BLACK); nuts(5, 0.055); }
	if (w.style === 'blade') { spoke(7, 0.09, 0.03, 0.68, 0.06, 1.25); hub(0.05, ['parts', 0x9aa0a5, 'alloy']); }
	if (w.style === 'cap') { put(['parts', 0xe9e4d4, 'enamel'], lathe([[h * 0.45, 0.06], [h * 0.5, r * 0.62], [h * 0.72, r * 0.86], [h * 0.84, r - 0.012]].reverse(), 36)); put(CHROME, new T.SphereGeometry(r * 0.56, 26, 10, 0, Math.PI * 2, 0, HALF_PI), place(h * 0.55, 0, 0, 0, 0, -HALF_PI, V(1, 0.36, 1))); }
	if (w.style === 'cover') { put(['parts', 0xaab0b5, 'alloy'], lathe([[h * 0.86, 0.001], [h * 0.84, r * 0.3], [h * 0.78, r * 0.6], [h * 0.84, r - 0.01]].reverse(), 36)); for (let i = 0; i < 9; ++i) { const a = i / 9 * Math.PI * 2; put(BLACK, softBox(0.02, r * 0.3, 0.035, 0.009).clone(), new T.Matrix4().makeRotationX(a).multiply(place(h * 0.78, r * 0.68, 0))); } hub(0.03, CHROME, 0.84); }
}
