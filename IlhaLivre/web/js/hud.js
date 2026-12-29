// Instruments: dashboard with warning lights, a tilted see-through map, ring meters and the name of the street.
import * as W from './world.js';
import { ENGINES } from './engines.js';

const $ = id => document.getElementById(id), NS = 'http://www.w3.org/2000/svg', clamp = (v, a, b) => Math.max(a, Math.min(b, v));
const text = (e, v) => { if (e.textContent !== v) e.textContent = v; };
function svg(parent, tag, attrs, content) { const e = document.createElementNS(NS, tag); for (const k in attrs) e.setAttribute(k, attrs[k]); if (content !== undefined) e.textContent = content; parent.append(e); return e; }

// ---- Dashboard ------------------------------------------------------------------------------
let dash, revs = [], digits = [], shown = 0, blink = 0, lastKm = -1; const lamps = {};
const LAMPS = {		// Middle of the drawing, its size, and the drawing itself, 24 units wide
	beam: [92, 26, 1, 'M13 5c6 0 8 3 8 7s-2 7-8 7zM10 6 3 7M10 10l-7 1M10 14l-7 1M10 18l-7 1'], skid: [310, 26, 1, 'M9 4l5-1 4 4-1 4-6 1-3-4zM11 12c-4 1-1 4-5 5M16 12c-4 2-1 5-5 7M18 13h.1M8 6l9 2'],
	engine: [88, 65, 0.85, 'M12 3a9 9 0 1 0 .1 0M12 7.5v5.5M12 16.4v.1'], hand: [310, 65, 0.8, 'M6 11h12v9H6zM8.5 11V8a3.5 3.5 0 0 1 7 0v3M12 14.5v2.5'], left: [28, 56, 1.35, 'M10.5 5 3 12l7.5 7v-4H21V9H10.5z'], right: [372, 56, 1.35, 'M13.5 5 21 12l-7.5 7v-4H3V9h10.5z'],
};
function buildDash()
{
	dash = $('dash'); dash.textContent = '';
	svg(dash, 'path', { class: 'wing', d: 'M64 30H40Q31 30 26 38L4 84Q2 90 9 90H64Z' }); svg(dash, 'path', { class: 'wing', d: 'M336 30H360Q369 30 374 38L396 84Q398 90 391 90H336Z' }); svg(dash, 'path', { class: 'body', d: 'M92 3H308Q318 3 322 12L346 84Q347 90 340 90H60Q53 90 54 84L78 12Q82 3 92 3Z' }); svg(dash, 'path', { class: 'edge', d: 'M74 47H326' });
	svg(dash, 'text', { x: 127, y: 22, class: 'unit' }, 'km/h'); lamps.unit = svg(dash, 'text', { x: 127, y: 37, class: 'mode' }, 'M/D'); lamps.dot = svg(dash, 'circle', { cx: 162, cy: 25, r: 13.5, class: 'shift' }); lamps.gear = svg(dash, 'text', { x: 162, y: 32.5, class: 'gear' }, 'N'); lamps.kmh = svg(dash, 'text', { x: 291, y: 37, class: 'kmh', id: 'kmh' }, '0');
	revs = Array.from({ length: 8 }, (_, i) => svg(dash, 'path', { d: `M188 ${41 - i * 4.4}h${17 + i * 0.6}`, class: 'rev' }));
	digits = Array.from({ length: 7 }, (_, i) => { svg(dash, 'rect', { x: 118 + i * 24, y: 54, width: 20, height: 23, rx: 2, class: 'cell' }); return svg(dash, 'text', { x: 128 + i * 24, y: 72, class: i === 6 ? 'digit tenth' : 'digit' }, '0'); });
	for (const k in LAMPS) { const [x, y, s, d] = LAMPS[k]; lamps[k] = svg(dash, 'path', { d, class: `lamp ${k}`, transform: `translate(${x - 12 * s} ${y - 12 * s}) scale(${s})` }); }
}
const lit = (k, on) => { const l = lamps[k]; if (l.on !== !!on) { l.on = !!on; l.classList.toggle('on', l.on); } };
// c: { type, rev, speed (m/s), gear, beam, health, steer, slip, brake, hand, km }
export function drive(dt, c)
{
	const e = ENGINES[c.type], rev = e.electric ? clamp(c.speed / 50, 0, 1) : clamp(c.rev, 0, 1); shown += (rev - shown) * (1 - Math.exp(-dt * 14)); const n = Math.round(clamp(0.1 + shown * 0.95, 0, 1) * 8); if (dash.now !== n) { dash.now = n; revs.forEach((r, i) => r.classList.toggle('on', i < n)); lamps.dot.classList.toggle('hot', n === 8); }
	text(lamps.kmh, String(Math.round(c.speed * 3.6))); text(lamps.unit, c.gear < 0 ? 'RÉ' : e.electric ? 'E/D' : 'M/D'); text(lamps.gear, c.hand && c.speed < 0.3 ? 'P' : c.gear < 0 ? 'R' : c.speed < 0.3 && c.rev < 0.05 ? 'N' : e.electric ? 'D' : String(Math.max(1, c.gear)));
	const km = Math.floor(c.km / 100); if (km !== lastKm) { lastKm = km; [...String(km % 1e7).padStart(7, '0')].forEach((d, i) => text(digits[i], d)); }
	blink = Math.abs(c.steer) > 0.5 && c.speed < 14 ? blink + dt : 0; const flash = blink > 0 && blink % 0.7 < 0.4; lit('left', flash && c.steer < 0); lit('right', flash && c.steer > 0); lit('beam', c.beam); lit('engine', c.health < 0.35); lit('skid', c.slip > 0.25); lit('hand', c.hand);
}
// Ring meters, 0..1
export function ring(id, v) { const e = $(id), n = Math.round(clamp(v, 0, 1) * 100); if (e.now === n) return; e.now = n; e.querySelector('.fill').setAttribute('stroke-dasharray', `${(n * 1.32).toFixed(1)} 200`); const b = e.querySelector('b'); if (b) text(b, String(n)); e.classList.toggle('low', n < 35); }

// ---- Map ------------------------------------------------------------------------------------
const WIDE = 208, HIGH = 128, AX = WIDE / 2, AY = 98, PLANE = 340, OX = PLANE / 2, OY = 250, LENS = 260, TILT = 52 * Math.PI / 180, SHARP = 2; let base;
export function build()
{
	buildDash(); const n = 1024, k = 2 * W.HALF / n, q = v => (v + W.HALF) / k; base = document.createElement('canvas'); base.width = base.height = n; const g = base.getContext('2d'), m = 512, im = g.createImageData(m, m), s = 2 * W.HALF / m;
	for (let j = 0; j < m; ++j) for (let i = 0; i < m; ++i) { const h = W.heightAt(i * s - W.HALF, j * s - W.HALF), o = (j * m + i) * 4, a = clamp((h + 0.6) / 1.2, 0, 1), up = clamp(h / 150, 0, 1) * 60; im.data.set([48 - 10 * a + up, 116 - 66 * a + up, 146 - 90 * a + up, 150 + 20 * a], o); }
	const c = document.createElement('canvas'); c.width = c.height = m; c.getContext('2d').putImageData(im, 0, 0); g.drawImage(c, 0, 0, n, n);
	g.lineJoin = g.lineCap = 'round'; for (const [w, color] of [[9, '#10191dcc'], [5.5, '#dfe6e8']]) { g.lineWidth = w; g.strokeStyle = color; for (const r of W.roads) { g.beginPath(); r.p.forEach((p, i) => g[i ? 'lineTo' : 'moveTo'](q(p[0]), q(p[1]))); g.stroke(); } }
	g.lineWidth = 9; g.beginPath(); g.moveTo(q(W.AIRFIELD.x), q(W.AIRFIELD.z - 200)); g.lineTo(q(W.AIRFIELD.x), q(W.AIRFIELD.z + 200)); g.stroke(); g.fillStyle = '#9fb0b699'; for (const b of W.buildings) g.fillRect(q(b.x - b.w / 2), q(b.z - b.d / 2), b.w / k, b.d / k);
	for (const [id, w, h] of [['minimap', PLANE, PLANE], ['marks', WIDE, HIGH]]) { const e = $(id); e.width = w * SHARP; e.height = h * SHARP; }
}
const ICONS = { aim: 'M0-6A6 6 0 1 0 .1-6M0-3A3 3 0 1 0 .1-3', box: 'M-6-3 0-6 6-3V4L0 7-6 4ZM-6-3 0 0 6-3M0 0V7', wrench: 'M-7 5 0-2A4.6 4.6 0 0 1 5-7L3-4 4-2 6-1 8-4A4.6 4.6 0 0 1 2 1L-4 8Z', flag: 'M-4 7V-6H6L3-2 6 2H-4', vault: 'M-7-3 0-7 7-3ZM-5-2H-3V4H-5ZM-1-2H1V4H-1ZM3-2H5V4H3ZM-7 5H7V7H-7Z', pin: 'M0 7C-5 1-5-1-5-2a5 5 0 0 1 10 0C5-1 5 1 0 7Z' }, paths = {};
// s: { x, z, yaw (camera), heading (player), zoom, icons: [{ x, z, icon, color, edge }] }
export function map(s)
{
	const g = $('minimap').getContext('2d'), turn = s.yaw - Math.PI, c = Math.cos(turn), n = Math.sin(turn); g.setTransform(1, 0, 0, 1, 0, 0); g.clearRect(0, 0, PLANE * SHARP, PLANE * SHARP); g.scale(SHARP, SHARP); g.translate(OX, OY); g.rotate(turn); g.scale(s.zoom, s.zoom); g.translate(-s.x, -s.z); g.drawImage(base, -W.HALF, -W.HALF, 2 * W.HALF, 2 * W.HALF);
	const f = $('marks').getContext('2d'); f.setTransform(SHARP, 0, 0, SHARP, 0, 0); f.clearRect(0, 0, WIDE, HIGH); f.lineCap = f.lineJoin = 'round';
	// The same lens as the tilted canvas below, so that the icons can stand upright
	const spot = (dx, dz, edge) => { let x = (dx * c - dz * n) * s.zoom, y = (dx * n + dz * c) * s.zoom; const l = Math.hypot(x, y); if (l > 210) { if (!edge) return null; x *= 210 / l; y *= 210 / l; } y = Math.min(y, 150); const k = LENS / (LENS - y * Math.sin(TILT)); let a = AX + x * k, b = AY + y * Math.cos(TILT) * k; if (!edge && (a < 14 || a > WIDE - 14 || b < 10 || b > HIGH - 6)) return null; return [clamp(a, 13, WIDE - 13), clamp(b, 13, HIGH - 11)]; };
	for (const i of s.icons)
	{
		const p = spot(i.x - s.x, i.z - s.z, i.edge); if (!p) continue; f.save(); f.translate(...p);
		if (i.icon) { const d = paths[i.icon] ??= new Path2D(ICONS[i.icon]); f.scale(1.15, 1.15); f.strokeStyle = '#0a1418'; f.lineWidth = 4.6; f.stroke(d); f.fillStyle = i.color; f.fill(d); f.strokeStyle = '#0a1418'; f.lineWidth = 1; f.stroke(d); }
		else { f.beginPath(); f.arc(0, 0, 3, 0, 7); f.fillStyle = i.color; f.fill(); f.lineWidth = 1; f.strokeStyle = '#0a1418'; f.stroke(); } f.restore();
	}
	const N = spot(0, -9e3, true); f.beginPath(); f.arc(N[0], N[1], 8, 0, 7); f.fillStyle = '#0a1418'; f.fill(); f.fillStyle = '#fff'; f.font = '700 12px "Barlow Condensed",sans-serif'; f.textAlign = 'center'; f.textBaseline = 'middle'; f.fillText('N', N[0], N[1] + 0.5);
	f.save(); f.translate(AX, AY); f.rotate(s.yaw - s.heading); f.beginPath(); f.moveTo(0, -9); f.lineTo(6.5, 7); f.lineTo(0, 3.5); f.lineTo(-6.5, 7); f.closePath(); f.fillStyle = '#fff'; f.fill(); f.lineWidth = 1.6; f.strokeStyle = '#0a1418'; f.stroke(); f.restore();
}

// ---- Where the player is --------------------------------------------------------------------
const LONG = ['Rua das Palmeiras', 'Rua do Coreto', 'Rua da Matriz', 'Rua do Mercado', 'Rua da Ladeira'], CROSS = ['Rua da Bica', 'Rua dos Pescadores', 'Rua da Igreja', 'Rua do Comércio', 'Avenida Beira-Mar'];
const REGIONS = [['Zona Norte', (x, z) => z < -430], ['Zona Oeste', x => x < -400], ['Zona Leste', x => x > 400], ['Zona Sul', (x, z) => z > 330], ['Serra', () => true]];
let where = ['', '', '', 0], asked = null;
export function street(x, z)
{
	if (asked && Math.hypot(x - asked[0], z - asked[1]) < 3) return where; asked = [x, z]; const T = W.TOWN, a = Math.abs(x - T.x) < 156 && Math.abs(z - T.z) < 146, found = [];
	if (a) { const u = (x - T.x) / T.dx + 2, v = (z - T.z) / T.dz + 2, i = clamp(Math.round(u), 0, 4), j = clamp(Math.round(v), 0, 4); found.push([Math.abs(u - i) * T.dx, LONG[i]], [Math.abs(v - j) * T.dz, CROSS[j]]); found.sort((p, q) => p[0] - q[0]); }
	else for (const r of W.roads) { if (r.name === 'Rua' || r.name === 'Avenida') continue; let d = 1e9; for (const p of r.p) d = Math.min(d, Math.hypot(p[0] - x, p[1] - z)); found.push([d, NAMES[r.name] ?? r.name]); } if (!a) found.sort((p, q) => p[0] - q[0]);
	const first = found[0] && found[0][0] < (a ? 40 : 25) ? found[0][1] : null, second = first && found.find(f => f[1] !== first && f[0] < 26)?.[1], l = W.landmarks.find(o => Math.hypot(o.x - x, o.z - z) < o.r)?.name, zone = REGIONS.find(r => r[1](x, z))[0], onRoad = found[0] && found[0][0] < 14;
	return where = [first ?? l ?? 'Fora da estrada', second ?? '', a ? 'Centro, Porto Sol' : l && first ? `${l}, Ilha Livre` : `${zone}, Ilha Livre`, a ? 60 : onRoad ? 80 : 0];
}
const NAMES = { Acesso: 'Estrada do Porto', 'Acesso Aeródromo': 'Estrada do Aeródromo' };
export const compass = yaw => ['S', 'SE', 'L', 'NE', 'N', 'NO', 'O', 'SO'][((Math.round(yaw / (Math.PI / 4)) % 8) + 8) % 8];
