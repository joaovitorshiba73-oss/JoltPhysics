// Instruments: rev counter with warning lights, a tilted see-through map, ring meters and the name of the street.
import * as W from './world.js';
import { ENGINES } from './engines.js';

const $ = id => document.getElementById(id), NS = 'http://www.w3.org/2000/svg', clamp = (v, a, b) => Math.max(a, Math.min(b, v));
const text = (e, v) => { if (e.textContent !== v) e.textContent = v; };
function svg(parent, tag, attrs, content) { const e = document.createElementNS(NS, tag); for (const k in attrs) e.setAttribute(k, attrs[k]); if (content !== undefined) e.textContent = content; parent.append(e); return e; }

// ---- Rev counter ----------------------------------------------------------------------------
const FROM = 216, SWEEP = 288, C = 100, angle = t => (FROM + SWEEP * t - 90) * Math.PI / 180;		// Degrees clockwise from the top
const arc = (r, a, b) => { const p = t => [C + r * Math.cos(angle(t)), C + r * Math.sin(angle(t))].map(v => v.toFixed(2)); return `M${p(a)}A${r} ${r} 0 ${(b - a) * SWEEP > 180 ? 1 : 0} 1 ${p(b)}`; };
let dial, needle, shown = 0, dialType = null, top = 8, blink = 0; const lamps = {};
const LAMPS = {		// Position around the dial and the drawing, 24 units wide
	beam: [20, 20, 'M12 5c6 0 9 3 9 7s-3 7-9 7zM9 6 3 8M9 10l-6 2M9 14l-6 2M9 18l-6 2'], engine: [180, 20, 'M6 9h3V6h6v3h3l2 3v5h-3l-2 2H9l-3-3zM3 10v6M22 11v6M9 6h6'],
	left: [-5, 100, 'M10 6 3 12l7 6v-3h11V9H10z'], right: [205, 100, 'M14 6l7 6-7 6v-3H3V9h11z'], skid: [20, 180, 'M7 9l2-4h6l2 4v5H7zM9 12h.1M15 12h.1M8 17c-3 1 1 3-2 4M16 17c-3 1 1 3-2 4'], abs: [180, 180, 'M12 5a7 7 0 1 0 .1 0M4 6a10 10 0 0 0 0 12M20 6a10 10 0 0 1 0 12M12 9v4M12 15.6v.1'], hand: [100, 212, 'M12 5a7 7 0 1 0 .1 0M4 6a10 10 0 0 0 0 12M20 6a10 10 0 0 1 0 12M10 16V9h2.5a2 2 0 0 1 0 4H10'],
};
function buildDial()
{
	dial = $('dial'); dial.textContent = ''; svg(dial, 'circle', { cx: C, cy: C, r: 84, class: 'face' }); svg(dial, 'path', { d: arc(80, 0, 1), class: 'rim' }); lamps.red = svg(dial, 'path', { class: 'red' }); lamps.marks = svg(dial, 'g', { class: 'marks' }); needle = svg(dial, 'path', { class: 'revs' });
	for (const k in LAMPS) { const [x, y, d] = LAMPS[k]; lamps[k] = svg(dial, 'path', { d, class: `lamp ${k}`, transform: `translate(${x - 14.4} ${y - 14.4}) scale(1.2)` }); }
	lamps.kmh = svg(dial, 'text', { x: C, y: 108, class: 'kmh', id: 'kmh' }, '0'); svg(dial, 'text', { x: C, y: 125, class: 'unit' }, 'km/h'); lamps.gear = svg(dial, 'text', { x: C, y: 152, class: 'gear' }, 'N'); lamps.unit = svg(dial, 'text', { x: C, y: 167, class: 'unit' }, 'RPM x1000');
}
function setDial(type)
{
	dialType = type; const e = ENGINES[type]; top = Math.ceil(e.red / 1000 + 0.4); const step = top > 11 ? 2 : 1; if (step === 2) top += top % 2; lamps.marks.textContent = ''; text(lamps.unit, e.electric ? 'MOTOR x1000' : 'RPM x1000');
	for (let i = 0; i <= top * 2 / step; ++i) { const t = i * step / 2 / top, a = angle(t), c = Math.cos(a), s = Math.sin(a), big = i % 2 === 0; svg(lamps.marks, 'path', { d: `M${C + c * 76} ${C + s * 76}L${C + c * (big ? 69 : 73)} ${C + s * (big ? 69 : 73)}` }); if (big) svg(lamps.marks, 'text', { x: C + c * 60, y: C + s * 60 + 4.5 }, String(i / 2 * step)); }
	lamps.red.setAttribute('d', arc(80, e.red / 1000 / top, 1));
}
const lit = (k, on) => { const l = lamps[k]; if (l.on !== !!on) { l.on = !!on; l.classList.toggle('on', l.on); } };
// c: { type, rev, speed (m/s), gear, beam, health, steer, slip, brake, hand }
export function drive(dt, c)
{
	if (dialType !== c.type) setDial(c.type); const e = ENGINES[c.type], rpm = e.electric ? 300 + 11700 * clamp(c.speed / 50, 0, 1) : e.idle + (e.red - e.idle) * clamp(c.rev, 0, 1); shown += (rpm - shown) * (1 - Math.exp(-dt * 14)); needle.setAttribute('d', arc(80, 0, clamp(shown / 1000 / top, 0.004, 1))); needle.classList.toggle('hot', shown > e.red * 0.93);
	text(lamps.kmh, String(Math.round(c.speed * 3.6))); text(lamps.gear, c.hand && c.speed < 0.3 ? 'P' : c.gear < 0 ? 'R' : c.speed < 0.3 && c.rev < 0.05 ? 'N' : e.electric ? 'D' : String(Math.max(1, c.gear)));
	blink = Math.abs(c.steer) > 0.5 && c.speed < 14 ? blink + dt : 0; const flash = blink > 0 && blink % 0.7 < 0.4; lit('left', flash && c.steer < 0); lit('right', flash && c.steer > 0); lit('beam', c.beam); lit('engine', c.health < 0.35); lit('skid', c.slip > 0.25); lit('abs', c.brake > 0.5 && c.speed > 4 && c.slip > 0.02); lit('hand', c.hand);
}
// Ring meters, 0..1
export function ring(id, v) { const e = $(id), n = Math.round(clamp(v, 0, 1) * 100); if (e.now === n) return; e.now = n; e.querySelector('.fill').setAttribute('stroke-dasharray', `${(n * 1.32).toFixed(1)} 200`); text(e.querySelector('b'), String(n)); e.classList.toggle('low', n < 35); }

// ---- Map ------------------------------------------------------------------------------------
const WIDE = 208, HIGH = 128, AX = WIDE / 2, AY = 98, PLANE = 340, OX = PLANE / 2, OY = 250, LENS = 260, TILT = 52 * Math.PI / 180, SHARP = 2; let base;
export function build()
{
	buildDial(); const n = 1024, k = 2 * W.HALF / n, q = v => (v + W.HALF) / k; base = document.createElement('canvas'); base.width = base.height = n; const g = base.getContext('2d'), m = 512, im = g.createImageData(m, m), s = 2 * W.HALF / m;
	for (let j = 0; j < m; ++j) for (let i = 0; i < m; ++i) { const h = W.heightAt(i * s - W.HALF, j * s - W.HALF), o = (j * m + i) * 4, a = clamp((h + 0.6) / 1.2, 0, 1), up = clamp(h / 150, 0, 1) * 60; im.data.set([48 - 10 * a + up, 116 - 66 * a + up, 146 - 90 * a + up, 150 + 20 * a], o); }
	const c = document.createElement('canvas'); c.width = c.height = m; c.getContext('2d').putImageData(im, 0, 0); g.drawImage(c, 0, 0, n, n);
	g.lineJoin = g.lineCap = 'round'; for (const [w, color] of [[9, '#10191dcc'], [5.5, '#dfe6e8']]) { g.lineWidth = w; g.strokeStyle = color; for (const r of W.roads) { g.beginPath(); r.p.forEach((p, i) => g[i ? 'lineTo' : 'moveTo'](q(p[0]), q(p[1]))); g.stroke(); } }
	g.lineWidth = 9; g.beginPath(); g.moveTo(q(W.AIRFIELD.x), q(W.AIRFIELD.z - 200)); g.lineTo(q(W.AIRFIELD.x), q(W.AIRFIELD.z + 200)); g.stroke(); g.fillStyle = '#9fb0b699'; for (const b of W.buildings) g.fillRect(q(b.x - b.w / 2), q(b.z - b.d / 2), b.w / k, b.d / k);
	for (const [id, w, h] of [['minimap', PLANE, PLANE], ['marks', WIDE, HIGH]]) { const e = $(id); e.width = w * SHARP; e.height = h * SHARP; }
}
const ICONS = { aim: 'M0-6A6 6 0 1 0 .1-6M0-3A3 3 0 1 0 .1-3', box: 'M-6-3 0-6 6-3V4L0 7-6 4ZM-6-3 0 0 6-3M0 0V7', wrench: 'M-7 5 0-2A4.6 4.6 0 0 1 5-7L3-4 4-2 6-1 8-4A4.6 4.6 0 0 1 2 1L-4 8Z', flag: 'M-4 7V-6H6L3-2 6 2H-4', pin: 'M0 7C-5 1-5-1-5-2a5 5 0 0 1 10 0C5-1 5 1 0 7Z' }, paths = {};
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
