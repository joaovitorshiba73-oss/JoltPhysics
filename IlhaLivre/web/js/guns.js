// The weapons: models, painted finishes and what each one does. x points along the barrel, y is up and the origin is the right hand.
import * as T from 'three';
import { Builder, at, propMat, mesh } from './models.js';
import { pbr } from './materials.js';
import { tileNoise } from './textures.js';

const DARK = 0x1b1e21, GREY = 0x34393d, STEEL = 0x6d7377, WOOD = 0x6a3216;
// slot: place on the wheel. rate: shots a minute. kick: degrees the view climbs. zoom: field of view while aiming
export const GUNS = {
	zebra: { name: 'Pistola Zebra', about: 'Calibre pesado', slot: 0, pistol: true, rate: 210, dmg: 48, spread: 0.012, kick: 2.6, mag: 7, reload: 1.6, zoom: 46 },
	caveira: { name: 'Submetralhadora Caveira', about: 'Leve e muito rápida', slot: 1, auto: true, rate: 900, dmg: 15, spread: 0.02, kick: 0.5, mag: 40, reload: 2, zoom: 46 },
	asa: { name: 'Fuzil Asa Negra', about: 'Curto, com luneta', slot: 2, auto: true, rate: 680, dmg: 27, spread: 0.009, kick: 0.62, mag: 30, reload: 2.6, zoom: 28 },
	violeta: { name: 'Fuzil Violeta', about: 'Preciso, com mira óptica', slot: 3, auto: true, rate: 640, dmg: 29, spread: 0.009, kick: 0.68, mag: 30, reload: 2.4, zoom: 32 },
	mao: { name: 'Mãos livres', about: 'Guarda a arma', slot: 4 },
	aco: { name: 'Fuzil Aço Azul', about: 'Forte, dá mais coice', slot: 5, auto: true, rate: 600, dmg: 36, spread: 0.013, kick: 1.05, mag: 30, reload: 2.4, zoom: 44 },
	tigre: { name: 'Fuzil Tigre', about: 'Com silenciador', slot: 6, auto: true, rate: 700, dmg: 28, spread: 0.008, kick: 0.55, mag: 25, reload: 2.5, zoom: 44, quiet: true },
	trovoada: { name: 'Sniper Trovoada', about: 'Um tiro por vez, muito longe', slot: 7, rate: 46, dmg: 110, spread: 0.03, kick: 4.2, mag: 5, reload: 3.1, zoom: 13, scope: true },
	compacta: { name: 'Pistola Compacta', about: 'Pente grande', slot: 0, pistol: true, rate: 400, dmg: 20, spread: 0.014, kick: 0.95, mag: 20, reload: 1.4, zoom: 48 },
	sussurro: { name: 'Pistola Sussurro', about: 'Com silenciador', slot: 0, pistol: true, rate: 350, dmg: 24, spread: 0.01, kick: 0.85, mag: 12, reload: 1.5, zoom: 48, quiet: true },
};

// ---- Finishes, one metre by half a metre ------------------------------------------------------
const W = 1024, H = 512, TAU = Math.PI * 2;
function canvas(seed, base, draw)
{
	const c = document.createElement('canvas'); c.width = W; c.height = H; const g = c.getContext('2d'); let s = seed; const R = () => (s = (s * 16807) % 2147483647) / 2147483647; g.fillStyle = base; g.fillRect(0, 0, W, H); g.lineCap = g.lineJoin = 'round'; draw(g, R);
	g.globalAlpha = 0.3; for (let i = 0; i < 260; ++i) { g.fillStyle = R() < 0.6 ? '#15171a' : '#b9bdc0'; g.fillRect(R() * W, R() * H, 1 + R() * 7, 1 + R() * 1.6); }		// Scratches from use
	const t = new T.CanvasTexture(c); t.colorSpace = T.SRGBColorSpace; t.wrapS = t.wrapT = T.RepeatWrapping; t.repeat.set(1.8, 1.8); t.anisotropy = 4; return t;
}
const noisy = (g, freq, seed, pick) => { const n = 512, a = tileNoise(n, freq, 5, seed), b = tileNoise(n, freq * 2, 4, seed + 9), c = document.createElement('canvas'); c.width = c.height = n; const x = c.getContext('2d'), im = x.createImageData(n, n); for (let i = 0; i < n * n; ++i) im.data.set([...pick(a[i], b[i]), 255], i * 4); x.putImageData(im, 0, 0); g.drawImage(c, 0, 0, W / 2, H); g.drawImage(c, W / 2, 0, W / 2, H); };
const mix = (stops, v) => { let i = 0; while (i < stops.length - 2 && v > stops[i + 1][0]) ++i; const [a, p] = stops[i], [b, q] = stops[i + 1], t = Math.max(0, Math.min(1, (v - a) / (b - a))); return p.map((c, k) => c + (q[k] - c) * t); };
function bolt(g, R, x, y, dx, dy, w, n) { g.lineWidth = w; g.beginPath(); g.moveTo(x, y); for (let i = 0; i < n; ++i) { x += dx * (0.5 + R()); y += dy * (0.5 + R()) + (R() - 0.5) * 44; g.lineTo(x, y); if (w > 1.5 && R() < 0.4) { g.stroke(); bolt(g, R, x, y, dx * 0.7, (R() - 0.5) * 50, w * 0.5, 4); g.lineWidth = w; g.beginPath(); g.moveTo(x, y); } } g.stroke(); }
const slash = (g, x, y, l, w, a) => { g.save(); g.translate(x, y); g.rotate(a); g.beginPath(); g.moveTo(-l, 0); g.quadraticCurveTo(0, -w, l, w * 0.4); g.quadraticCurveTo(0, w, -l, 0); g.fill(); g.restore(); };
const SKINS = {
	trovoada: () => canvas(11, '#5a12a0', (g, R) => { noisy(g, 5, 31, (a, b) => mix([[0.25, [44, 8, 84]], [0.5, [104, 26, 176]], [0.75, [168, 62, 226]]], a * 0.8 + b * 0.2)); g.shadowColor = '#e08cff'; g.shadowBlur = 22; g.strokeStyle = '#fbeaff'; for (let i = 0; i < 9; ++i) bolt(g, R, R() * W, R() * H, 42, (R() - 0.5) * 22, 4.5, 10); }),
	aco: () => canvas(12, '#7aa6c8', g => noisy(g, 6, 47, (a, b) => mix([[0.28, [32, 52, 138]], [0.4, [62, 136, 206]], [0.5, [158, 206, 222]], [0.57, [196, 178, 108]], [0.66, [138, 84, 150]], [0.8, [58, 74, 160]]], a * 0.72 + b * 0.28))),
	zebra: () => canvas(13, '#e4ddcf', (g, R) => { g.fillStyle = '#17171a'; for (let i = 0; i < 90; ++i) slash(g, R() * W, R() * H, 40 + R() * 50, 11 + R() * 9, 0.9 + (R() - 0.5) * 0.5); }),
	tigre: () => canvas(14, '#8f9498', (g, R) => { noisy(g, 8, 53, a => mix([[0.3, [104, 108, 112]], [0.7, [188, 192, 194]]], a)); g.fillStyle = '#131517'; for (let i = 0; i < 210; ++i) slash(g, R() * W, R() * H, 20 + R() * 46, 4 + R() * 9, 2.2 + (R() - 0.5) * 0.9); }),
	sussurro: () => canvas(15, '#7c8185', (g, R) => { g.fillStyle = '#17191b'; for (let i = 0; i < 230; ++i) slash(g, R() * W, R() * H, 16 + R() * 34, 5 + R() * 9, 0.6 + (R() - 0.5) * 1.1); }),
	compacta: () => canvas(16, '#4a4e52', (g, R) => { noisy(g, 9, 61, a => mix([[0.3, [58, 61, 65]], [0.7, [128, 132, 136]]], a)); g.strokeStyle = '#e6e8ea'; for (let i = 0; i < 70; ++i) { const x = R() * W, y = R() * H; g.lineWidth = 1 + R() * 3; g.beginPath(); g.moveTo(x, y); g.bezierCurveTo(x + 24, y - 24, x + 44, y + 18, x + 74, y - 8); g.stroke(); } }),
	caveira: () => canvas(17, '#3b3e40', (g, R) => { noisy(g, 9, 67, a => mix([[0.3, [34, 36, 38]], [0.7, [82, 85, 88]]], a)); for (let i = 0; i < 120; ++i) { const s = 10 + R() * 13; g.save(); g.translate(R() * W, R() * H); g.rotate((R() - 0.5) * 1.6); g.fillStyle = `hsl(200 4% ${40 + R() * 28}%)`; g.beginPath(); g.arc(0, 0, s, 0, TAU); g.fill(); g.fillRect(-s * 0.55, s * 0.5, s * 1.1, s * 0.9); g.fillStyle = '#17191b'; g.beginPath(); g.arc(-s * 0.4, s * 0.1, s * 0.28, 0, TAU); g.arc(s * 0.4, s * 0.1, s * 0.28, 0, TAU); g.fill(); for (const k of [-0.25, 0, 0.25]) g.fillRect(k * s - 1, s * 0.8, 2, s * 0.6); g.restore(); } }),
	asa: () => canvas(18, '#16181a', (g, R) => { g.strokeStyle = '#dfe2e4'; for (let i = 0; i < 60; ++i) { const x = R() * W, y = R() * H, l = 60 + R() * 90; for (let k = 0; k < 4; ++k) { g.lineWidth = 3.4 - k * 0.7; g.beginPath(); g.moveTo(x, y + k * 5); g.quadraticCurveTo(x - l * 0.5, y - 26 + k * 9, x - l, y + 12 + k * 13); g.stroke(); } } }),
	violeta: () => canvas(19, '#4b1c7c', g => noisy(g, 7, 73, a => mix([[0.3, [54, 18, 96]], [0.7, [104, 46, 156]]], a))),
};
const skinMats = {}; const skin = id => skinMats[id] ??= pbr(new T.MeshPhysicalMaterial({ map: SKINS[id](), roughness: 0.36, metalness: 0.5, clearcoat: 0.7, clearcoatRoughness: 0.12 }), 'skin', { wear: true, strength: 0.9 });

// ---- Shapes ----------------------------------------------------------------------------------
const pts = s => s.split(' ').map(p => p.split(',').map(Number));
class Gun
{
	constructor() { this.b = new Builder().as('steel'); this.s = new Builder().as('steel'); this.mb = new Builder().as('steel'); this.ms = new Builder().as('steel'); }
	// Side view given in centimetres, pushed out to the given width with a small bevel
	side(to, outline, w, color = 0xffffff, bevel = 0.25)
	{
		const p = typeof outline === 'string' ? pts(outline) : outline, s = new T.Shape(p.map(([x, y]) => new T.Vector2(x, y))), g = new T.ExtrudeGeometry(s, { depth: w - bevel * 2, bevelThickness: bevel, bevelSize: bevel, bevelOffset: -bevel, bevelSegments: 2, curveSegments: 6 });
		to.add(g, color, new T.Matrix4().makeScale(0.01, 0.01, 0.01).multiply(at(0, 0, bevel - w / 2))); return this;
	}
	tube(to, x0, x1, y, r, color, r1 = r, seg = 16) { to.add(new T.CylinderGeometry(r * 0.01, r1 * 0.01, (x1 - x0) * 0.01, seg), color, at((x0 + x1) * 0.005, y * 0.01, 0, 0, 0, Math.PI / 2)); return this; }
	box(to, x0, x1, y0, y1, w, color, z = 0) { to.add(new T.BoxGeometry((x1 - x0) * 0.01, (y1 - y0) * 0.01, w * 0.01), color, at((x0 + x1) * 0.005, (y0 + y1) * 0.005, z * 0.01)); return this; }
	guard(x0, x1, y) { const g = new T.TubeGeometry(new T.CatmullRomCurve3([[x0, y], [x0 + 0.6, y - 2.6], [x1 - 1, y - 2.8], [x1, y]].map(([x, v]) => new T.Vector3(x * 0.01, v * 0.01, 0))), 14, 0.0025, 6); this.b.add(g, DARK); this.box(this.b, x0 + 2, x0 + 2.6, y - 2.2, y, 0.6, STEEL); return this; }
	rail(x0, x1, y) { this.box(this.b, x0, x1, y, y + 0.5, 1.8, DARK); for (let x = x0 + 0.4; x < x1 - 0.4; x += 1.2) this.box(this.b, x, x + 0.6, y + 0.5, y + 0.8, 2, DARK); return this; }
	scope(x0, x1, y, r, to = this.b)
	{
		const l = x1 - x0; this.tube(to, x0 + l * 0.2, x1 - l * 0.25, y, r * 0.68, DARK).tube(to, x1 - l * 0.3, x1, y, r * 1.05, DARK, r * 0.68, 20).tube(to, x0, x0 + l * 0.22, y, r * 0.68, DARK, r * 0.95, 20).tube(to, x0 + l * 0.44, x0 + l * 0.56, y, r * 0.95, GREY);
		this.b.add(new T.CylinderGeometry(r * 0.004, r * 0.004, r * 0.02, 12), GREY, at((x0 + l / 2) * 0.01, (y + r) * 0.01, 0)); this.b.as('glazing'); this.tube(this.b, x1 - 0.1, x1 + 0.05, y, r * 0.96, 0x24405c).tube(this.b, x0 - 0.05, x0 + 0.1, y, r * 0.86, 0x16222c); this.b.as('steel');
		for (const k of [0.32, 0.68]) this.box(this.b, x0 + l * k - 0.8, x0 + l * k + 0.8, y - r * 1.4, y, 1.6, DARK); return this;
	}
	grip(color, to = this.b, surface = 'plastic') { to.as(surface); this.side(to, '-2.8,3 2.2,3 1.6,-1 -0.4,-8 -4.6,-7.4 -3.2,-1', 3, color, 0.6); to.as('steel'); return this; }
	// Curved magazine: starts at x, y and bends forward
	curve(to, x, y, l, w, bend, lean, color) { const f = [], r = []; for (let i = 0; i <= 8; ++i) { const t = i / 8, a = lean + bend * t, cx = x + Math.sin(lean + bend * t * 0.5) * l * t, cy = y - Math.cos(lean + bend * t * 0.5) * l * t; f.push([cx + Math.cos(a) * w / 2, cy + Math.sin(a) * w / 2]); r.push([cx - Math.cos(a) * w / 2, cy - Math.sin(a) * w / 2]); } return this.side(to, [...f, ...r.reverse()], 2.2, color, 0.3); }
	sights(x0, x1, y) { return this.box(this.b, x0, x0 + 0.8, y, y + 1.3, 1.6, DARK).box(this.b, x1, x1 + 0.6, y, y + 1.5, 0.5, DARK); }
	pistol({ l, h = 3, back = -4.4, frame = GREY, gripTo = this.b })
	{
		this.side(this.s, `${back},4.2 ${back + 0.7},${4.2 + h} ${l},${4.2 + h} ${l},4.2`, 2.8, 0xffffff, 0.35); for (let i = 0; i < 6; ++i) this.box(this.b, back + 1.2 + i * 0.6, back + 1.5 + i * 0.6, 4.8, 3.6 + h, 2.86, DARK);
		this.side(this.b, `${back + 0.4},4.2 ${l - 0.6},4.2 ${l - 0.8},2.6 5.4,2.2 2,1.6 ${back + 0.8},2`, 2.5, frame, 0.3); gripTo.as('plastic'); this.side(gripTo, '-4,2.4 2.2,2.6 1.2,-2 0,-8.2 -5,-7.4 -3.6,-1', 2.9, gripTo === this.s ? 0xffffff : frame, 0.6); gripTo.as('steel');
		this.guard(2, 7, 2.4).tube(this.b, l - 0.1, l + 0.12, 4 + h * 0.62, 0.62, DARK).box(this.b, 0.2, 2.6, 4 + h - 1, 4.3 + h - 0.3, 2.9, DARK).sights(back + 1, l - 1.4, 4.1 + h - 0.2); this.side(this.mb, '-3.4,0 0.6,0.4 -0.2,-9 -4.9,-8.2', 2, DARK, 0.2); return this;
	}
	done(id, muzzle, fore, mag)
	{
		const g = new T.Group(), clip = new T.Group(), put = (b, m, to) => { if (!b.p.length) return; const k = b.build(); if (m !== propMat) { const p = k.attributes.position, u = k.attributes.uv, n = k.attributes.normal; for (let i = 0; i < p.count; ++i) u.setXY(i, p.getX(i) + (Math.abs(n.getX(i)) > 0.7 ? p.getZ(i) : 0) + 0.4, (p.getY(i) + (Math.abs(n.getX(i)) > 0.7 ? 0 : p.getZ(i))) * 2 + 0.3); } to.add(mesh(k, m)); };
		put(this.b, propMat, g); put(this.s, skin(id), g); put(this.mb, propMat, clip); put(this.ms, skin(id), clip); g.add(clip); return Object.assign(g, { clip, muzzle: new T.Vector3(muzzle[0] * 0.01, muzzle[1] * 0.01, 0), fore: new T.Vector3(fore[0] * 0.01, fore[1] * 0.01, 0), magAt: new T.Vector3(mag[0] * 0.01, mag[1] * 0.01, 0) });
	}
}
const BUILD = {
	zebra: g => g.pistol({ l: 18, h: 3.8, back: -5, gripTo: g.s }).box(g.s, 5, 17.6, 2.6, 4.2, 2.4, 0xffffff).done('zebra', [18.4, 6.6], [-1, -3], [-2, -8]),
	compacta: g => g.pistol({ l: 12.6, h: 2.8, frame: DARK }).done('compacta', [13, 5.8], [-1, -3], [-2, -8]),
	sussurro: g => g.pistol({ l: 14.6, h: 2.9, gripTo: g.s }).tube(g.s, 14.8, 33, 5.8, 1.7, 0xffffff, 1.7, 22).tube(g.b, 32.9, 33.15, 5.8, 0.7, 0x050505).done('sussurro', [33.4, 5.8], [-1, -3], [-2, -8]),
	caveira: g => { g.side(g.s, '-8,3 -8,9 21,9 22,7.4 21,3.6 10,3 6,2.4 -3,2.4', 4.4, 0xffffff, 0.5).side(g.s, '-3.6,3 2.6,3 1.8,-8 -4,-7.4', 3.4, 0xffffff, 0.5).guard(2.4, 8, 2.8).rail(-6, 19, 9).tube(g.b, 21, 26, 6.6, 0.9, DARK).side(g.b, '-8,8 -20,7.6 -20,8.6 -8,8.8', 1.2, GREY, 0.2).side(g.b, '-20,9.4 -21.6,9.4 -21.6,-1 -20,0', 3.4, DARK, 0.4).side(g.s, '13,3.4 16.4,3.4 15.8,-5 12.8,-5', 2.8, 0xffffff, 0.5).sights(-4, 16, 9.8); g.ms.as('plastic'); g.mb.as('plastic'); g.side(g.mb, '-3,-7 1.4,-7.4 0.8,-19 -3.6,-18.6', 2.2, 0x432a6e, 0.3); return g.done('caveira', [26.4, 6.6], [14.4, 0], [-1, -12]); },
	asa: g => { g.side(g.b, '-12,3 -6,3 8,3 20,4 21,7 10,9.4 -10,9.4 -16,8', 4.4, 0x24282b, 0.6).side(g.s, '-9,9 -14,9.6 -34,8.4 -37,7.6 -37,-3.4 -34,-4 -26,1.6 -12,2.4', 4.2, 0xffffff, 0.8).grip(0x24282b).side(g.b, '-3.6,-6.6 9.6,-3 10,3 8.4,3 8,-2 -2,-5.4', 1.4, 0x24282b, 0.3).tube(g.b, 20, 44, 6.2, 0.95, GREY).tube(g.b, 41, 47, 6.2, 1.3, DARK).tube(g.b, 20, 27, 6.2, 1.5, GREY).side(g.b, '15,4 18.4,4 17.6,-7 14.8,-7', 2.8, DARK, 0.6).side(g.b, '-6,9 8,9 6,12 -4,12', 1.4, DARK, 0.3).scope(-8, 12, 13.4, 2.1); g.mb.as('glazing'); g.curve(g.mb, -19, 2, 18, 6, 0.32, 0.12, 0x5c6468); return g.done('asa', [47.4, 6.2], [16.4, -1], [-18, -8]); },
	violeta: g => { g.side(g.b, '-13,3 -13,8.6 12,9 12,3 6,2.4 -4,2.4', 4, 0x2c3134, 0.4).side(g.s, '12,3.4 12,9.4 33,8.8 34,4 30,3', 4.6, 0xffffff, 0.8); for (let x = 15; x < 32; x += 3) g.box(g.b, x, x + 1.4, 7.4, 7.9, 4.7, DARK); g.grip(0xffffff, g.s).guard(2.2, 8.4, 2.6).rail(-10, 10, 9).scope(-7, 8, 11.9, 1.7).side(g.s, '-13,8 -33,8.6 -34,-4 -31.6,-4.6 -28,3 -13,3.6', 2.8, 0xffffff, 0.6).box(g.b, -35, -34, -4.6, 8.8, 3.4, DARK).side(g.b, '-29,6.4 -18,6.4 -18,4.8 -27.6,4.4', 2.9, DARK, 0.1).tube(g.b, 34, 50, 6, 0.8, GREY).tube(g.b, 48, 55, 6, 1.15, DARK).side(g.b, '38,6 40,6 39.4,11 38.6,11', 1, DARK, 0.15); g.mb.as('glazing'); g.curve(g.mb, 10, 3, 17, 6, 0.4, 0.1, 0x565d61); return g.done('violeta', [55.4, 6], [23, 3], [12, -7]); },
	aco: g => { g.side(g.s, '-15,3 -15,7.4 -12,9.4 10,9.4 12,8 12,3.2 4,2.6', 3.6, 0xffffff, 0.35); const w = g.b; w.as('wood'); g.side(w, '-15,7.4 -14,3.4 -37,-3.8 -39.2,-3.4 -39.4,6.2 -37,7.2', 3.5, WOOD, 0.9).side(w, '12,3.6 12,7 30,7 30,3.8 21,2.6', 4.2, WOOD, 1).side(w, '13,7.6 13,10 29,9.6 29,7.6', 3, 0x74391a, 0.8).grip(0x3d1713, w, 'wood'); w.as('steel'); g.box(w, -40, -39.2, -3.4, 6.2, 3.4, 0x6c5a2a).tube(w, 12, 50, 5.6, 0.75, STEEL).tube(w, 29, 38, 8.6, 0.8, STEEL).tube(g.s, 47, 51.5, 5.6, 1.1, 0xffffff).side(w, '42,5 45,5 44.4,11 42.8,11', 1.3, STEEL, 0.15).side(w, '10,9 14,9 13,10.8 10.6,10.6', 1.8, STEEL, 0.15).guard(2, 7.6, 2.8).box(g.b, -6, -3, 7, 7.6, 4.6, STEEL, 0.6); g.curve(g.ms, 9, 3.4, 21, 5.6, 0.85, 0.12, 0xffffff); return g.done('aco', [52, 5.6], [21, 4], [12, -8]); },
	tigre: g => { g.side(g.s, '-13,3 -13,8.6 10,8.6 10,2.6 4,2.6', 3.6, 0xffffff, 0.35).side(g.s, '-12,8.6 -9.6,12.8 5,12.8 7,8.6 5.4,8.6 4,11.6 -8.6,11.6 -10.4,8.6', 1.5, 0xffffff, 0.2).tube(g.s, 10, 31, 6.4, 2.5, 0xffffff, 2.2, 20); for (let x = 11; x < 31; x += 1.8) g.tube(g.b, x, x + 0.5, 6.4, 2.58, DARK, 2.55, 20); g.tube(g.b, 31, 42, 6.4, 0.75, GREY).side(g.b, '31.6,7 36,7 34.4,13 33.4,13', 1.3, DARK, 0.2).tube(g.s, 42, 64, 6.4, 1.8, 0xffffff, 1.8, 22).tube(g.b, 63.9, 64.15, 6.4, 0.7, 0x050505).grip(0xffffff, g.s).guard(2.2, 8.2, 2.7).tube(g.b, -26, -13, 6.6, 1.4, DARK).side(g.s, '-20,8.6 -31,8.6 -32,-3 -29.6,-3.4 -27,2.6 -20,4.6', 3, 0xffffff, 0.5); g.curve(g.ms, 7, 3, 17, 5.8, 0.22, 0.1, 0xffffff); return g.done('tigre', [64.4, 6.4], [21, 4], [8, -7]); },
	trovoada: g => { g.side(g.s, '-10,6.4 34,7.4 35,4.6 10,2.4 4,1 1.8,-1 1,-8 -4,-8.4 -6,-3 -14,-3.8 -20,-4 -34,-6 -34,7 -20,8.4 -14,6 -11,2 -8,2', 4.2, 0xffffff, 0.8).box(g.b, -36.4, -34, -6, 7.2, 4, 0x6d7276).box(g.b, -37.4, -36.4, -6, 7.2, 4, DARK).tube(g.b, -12, 14, 8, 1.75, GREY).tube(g.b, 14, 72, 8, 1.05, GREY, 1.3).tube(g.b, 72, 79, 8, 1.6, DARK).box(g.b, 73.4, 74.2, 7.4, 8.6, 3.4, 0x050505).box(g.b, 75.6, 76.4, 7.4, 8.6, 3.4, 0x050505).rail(-8, 12, 9.6).scope(-14, 18, 13.7, 2.7).guard(2.6, 9, 2).tube(g.b, 34, 56, 4.4, 0.45, DARK).tube(g.b, 34, 56, 3.6, 0.45, DARK).box(g.b, 32, 36, 3, 5.4, 2, DARK); g.b.add(new T.CapsuleGeometry(0.0045, 0.05, 3, 8), STEEL, at(-0.06, 0.066, -0.035, 1.1, 0, 0)).add(new T.SphereGeometry(0.011, 10, 8), DARK, at(-0.06, 0.052, -0.062)); g.side(g.mb, '10,3 18,3.6 17.4,-3.6 10,-4', 2.6, DARK, 0.3); return g.done('trovoada', [79.4, 8], [25, 4], [14, -3]); },
};
const made = {};
export const model = id => made[id] ??= BUILD[id](new Gun());

// Photographs every weapon once for the wheel
export function icons(renderer)
{
	const w = 480, h = 200, out = {}, target = new T.WebGLRenderTarget(w, h, { samples: 4 }), scene = new T.Scene(), cam = new T.OrthographicCamera(-0.5, 0.5, 0.21, -0.21, 0.1, 5), px = new Uint8Array(w * h * 4), curve = Uint8ClampedArray.from({ length: 256 }, (_, i) => 255 * Math.min(1, (i / 255 * 1.15)) ** 0.4545), old = renderer.getRenderTarget(), color = renderer.getClearColor(new T.Color()), alpha = renderer.getClearAlpha(), auto = renderer.shadowMap.autoUpdate;
	const key = new T.DirectionalLight(0xffffff, 2), rim = new T.DirectionalLight(0xffffff, 1.4); key.position.set(-0.4, 1, 1.6); rim.position.set(0.8, 0.2, 1); scene.add(key, rim, new T.AmbientLight(0xffffff, 0.75)); cam.position.z = 2; renderer.shadowMap.autoUpdate = false; renderer.setClearColor(0, 0);
	for (const id in BUILD)
	{
		const m = model(id), b = new T.Box3().setFromObject(m), c = b.getCenter(new T.Vector3()), s = b.getSize(new T.Vector3()), k = Math.max(s.x, s.y * w / h, 0.36) * 0.54; cam.left = -k; cam.right = k; cam.top = k * h / w; cam.bottom = -k * h / w; cam.updateProjectionMatrix(); cam.position.x = c.x; cam.position.y = c.y; scene.add(m); renderer.setRenderTarget(target); renderer.clear(); renderer.render(scene, cam); renderer.readRenderTargetPixels(target, 0, 0, w, h, px); scene.remove(m);
		const o = document.createElement('canvas'); o.width = w; o.height = h; const g = o.getContext('2d'), im = g.createImageData(w, h); for (let y = 0; y < h; ++y) for (let x = 0; x < w; ++x) { const i = ((h - 1 - y) * w + x) * 4, j = (y * w + x) * 4; for (let q = 0; q < 3; ++q) im.data[j + q] = curve[px[i + q]]; im.data[j + 3] = px[i + 3]; } g.putImageData(im, 0, 0); out[id] = o.toDataURL();
	}
	renderer.setRenderTarget(old); renderer.setClearColor(color, alpha); renderer.shadowMap.autoUpdate = auto; target.dispose(); return out;
}
