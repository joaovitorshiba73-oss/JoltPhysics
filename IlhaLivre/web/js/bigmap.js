// The map that fills the screen: drag to move, pinch or wheel to come closer, tap to mark a place.
import * as W from './world.js';

const $ = id => document.getElementById(id), clamp = (v, a, b) => Math.max(a, Math.min(b, v)), FONT = '"Barlow Condensed","Roboto Condensed",sans-serif';
const ICONS = { aim: 'M0-6A6 6 0 1 0 .1-6M0-3A3 3 0 1 0 .1-3', box: 'M-6-3 0-6 6-3V4L0 7-6 4ZM-6-3 0 0 6-3M0 0V7', wrench: 'M-7 5 0-2A4.6 4.6 0 0 1 5-7L3-4 4-2 6-1 8-4A4.6 4.6 0 0 1 2 1L-4 8Z', flag: 'M-4 7V-6H6L3-2 6 2H-4', vault: 'M-7-3 0-7 7-3ZM-5-2V4M0-2V4M5-2V4M-7 6H7', car: 'M-6 3V-1L-4-5H4L6-1V3ZM-6-1H6M-4 3V5M4 3V5' }, paths = {};
const TINT = { aim: '#ff7a5c', box: '#ffd23f', wrench: '#8ff0c0', flag: '#7fd0f5', vault: '#ffb52e', car: '#ffffff' };
let o, x = 0, z = 0, k = 0.3, c, g, wide = 1, high = 1, moved = false; const fingers = new Map();

// deps: image() terrain, me() [x, z, heading], cars() and spots() to show, mark() and setMark([x, z] | null), tap()
export function init(deps)
{
	o = deps; c = $('bigmap'); g = c.getContext('2d'); new ResizeObserver(size).observe(c);
	c.addEventListener('pointerdown', e => { c.setPointerCapture(e.pointerId); if (!fingers.size) moved = false; fingers.set(e.pointerId, [e.offsetX, e.offsetY]); });
	c.addEventListener('pointermove', e =>
	{
		const p = fingers.get(e.pointerId); if (!p) return; const other = [...fingers].find(f => f[0] !== e.pointerId)?.[1], dx = e.offsetX - p[0], dy = e.offsetY - p[1]; if (!moved && Math.hypot(dx, dy) < 7) return; moved = true;
		if (other) { const a = Math.hypot(p[0] - other[0], p[1] - other[1]), b = Math.hypot(e.offsetX - other[0], e.offsetY - other[1]); zoom(b / Math.max(20, a), (e.offsetX + other[0]) / 2, (e.offsetY + other[1]) / 2); x -= dx / 2 / k; z -= dy / 2 / k; } else { x -= dx / k; z -= dy / k; }
		p[0] = e.offsetX; p[1] = e.offsetY; draw();
	});
	const up = e => { if (!fingers.delete(e.pointerId) || e.type !== 'pointerup' || moved || fingers.size) return; const at = [x + (e.offsetX - wide / 2) / k, z + (e.offsetY - high / 2) / k], m = o.mark(), near = m && Math.hypot(m[0] - at[0], m[1] - at[1]) * k < 24; o.setMark(near ? null : at); o.tap(); draw(); };
	for (const t of ['pointerup', 'pointercancel']) c.addEventListener(t, up); c.addEventListener('wheel', e => { zoom(Math.exp(-e.deltaY * 0.0014), e.offsetX, e.offsetY); draw(); e.preventDefault(); }, { passive: false });
	$('mapIn').onclick = () => { zoom(1.6, wide / 2, high / 2); draw(); }; $('mapOut').onclick = () => { zoom(1 / 1.6, wide / 2, high / 2); draw(); }; $('mapMe').onclick = () => { [x, z] = o.me(); k = Math.max(k, 0.9); draw(); };
}
const least = () => high / (2 * W.HALF) * 0.98;
function zoom(f, sx, sy) { const n = clamp(k * f, least(), 4), ax = x + (sx - wide / 2) / k, az = z + (sy - high / 2) / k; k = n; x = ax - (sx - wide / 2) / k; z = az - (sy - high / 2) / k; }
function size() { const r = c.getBoundingClientRect(); if (!r.width) return; const d = Math.min(2, devicePixelRatio || 1); wide = r.width; high = r.height; c.width = wide * d; c.height = high * d; g.setTransform(d, 0, 0, d, 0, 0); k = Math.max(k, least()); draw(); }
export function open() { [x, z] = o.me(); k = Math.max(least(), 0.62); size(); }

function badge(sx, sy, r, back, icon, front) { g.beginPath(); g.arc(sx, sy, r, 0, 7); g.fillStyle = back; g.fill(); g.lineWidth = 1.5; g.strokeStyle = '#ffffff'; g.stroke(); const d = paths[icon] ??= new Path2D(ICONS[icon]); g.save(); g.translate(sx, sy); g.scale(r / 11, r / 11); g.strokeStyle = front; g.lineWidth = 1.7; g.lineCap = g.lineJoin = 'round'; g.stroke(d); g.restore(); }
function draw()
{
	const H = W.HALF, lx = Math.max(0, H - wide / 2 / k), lz = Math.max(0, H - high / 2 / k); x = clamp(x, -lx, lx); z = clamp(z, -lz, lz); const X = v => wide / 2 + (v - x) * k, Z = v => high / 2 + (v - z) * k, S = 2 * H * k;
	g.fillStyle = '#134a60'; g.fillRect(0, 0, wide, high); g.imageSmoothingQuality = 'high'; g.drawImage(o.image(), X(-H), Z(-H), S, S); g.fillStyle = '#0b1d2a66'; g.fillRect(0, 0, wide, high);
	const T = W.TOWN, A = W.AIRFIELD; g.fillStyle = '#d9cfb8'; g.fillRect(X(T.x - 147), Z(T.z - 137), 294 * k, 274 * k); g.fillStyle = '#6d757b'; g.fillRect(X(A.x - 16), Z(A.z - 205), 32 * k, 410 * k);
	if (k > 0.35) { g.fillStyle = '#a9634c'; for (const b of W.buildings) { const bx = X(b.x - b.w / 2), bz = Z(b.z - b.d / 2); if (bx > wide || bz > high || bx + b.w * k < 0 || bz + b.d * k < 0) continue; g.fillRect(bx, bz, b.w * k, b.d * k); } }
	g.lineJoin = g.lineCap = 'round'; for (const [w, s, extra] of [[9, '#1d2b33', 2.4], [9, '#f3efe2', 0]]) { g.lineWidth = Math.max(2.2, w * k) + extra; g.strokeStyle = s; for (const r of W.roads) { g.beginPath(); r.p.forEach((p, i) => g[i ? 'lineTo' : 'moveTo'](X(p[0]), Z(p[1]))); g.stroke(); } }
	const m = o.mark(), [mx, mz, face] = o.me(); if (m) { g.setLineDash([7, 7]); g.lineWidth = 2.5; g.strokeStyle = '#ff5a3c'; g.beginPath(); g.moveTo(X(mx), Z(mz)); g.lineTo(X(m[0]), Z(m[1])); g.stroke(); g.setLineDash([]); }
	for (const v of o.cars()) { g.beginPath(); g.arc(X(v.x), Z(v.z), 5, 0, 7); g.fillStyle = v.color; g.fill(); g.lineWidth = 1.5; g.strokeStyle = '#fff'; g.stroke(); if (k > 1.1) label(v.name, X(v.x), Z(v.z) + 17, 13, '#dce9ef'); }
	for (const f of o.friends()) { g.beginPath(); g.arc(X(f.x), Z(f.z), 8, 0, 7); g.fillStyle = f.color; g.fill(); g.lineWidth = 2.5; g.strokeStyle = '#fff'; g.stroke(); label(f.name, X(f.x), Z(f.z) - 17, 16, '#ffffff'); }
	W.landmarks.forEach(l => label(l.name.toUpperCase(), X(l.x), Z(l.z) - (l.name === 'Porto Sol' ? Math.min(150 * k, 80) : 16), k > 0.55 ? 19 : 15, '#ffffff'));
	for (const s of o.spots()) { badge(X(s.x), Z(s.z), 12, '#10191ef0', s.icon ?? 'flag', TINT[s.icon] ?? '#fff'); if (k > 0.5 && s.name) label(s.name, X(s.x), Z(s.z) + 27, 14, '#ffe9b0'); }
	if (m) { g.save(); g.translate(X(m[0]), Z(m[1])); g.beginPath(); g.moveTo(0, 0); g.bezierCurveTo(-13, -15, -11, -30, 0, -30); g.bezierCurveTo(11, -30, 13, -15, 0, 0); g.fillStyle = '#ff5a3c'; g.fill(); g.lineWidth = 2; g.strokeStyle = '#fff'; g.stroke(); g.beginPath(); g.arc(0, -19, 4, 0, 7); g.fillStyle = '#fff'; g.fill(); g.restore(); }
	g.save(); g.translate(X(mx), Z(mz)); g.beginPath(); g.arc(0, 0, 19, 0, 7); g.fillStyle = '#ffd23f40'; g.fill(); g.rotate(Math.PI - face); g.beginPath(); g.moveTo(0, -13); g.lineTo(9.5, 10); g.lineTo(0, 5); g.lineTo(-9.5, 10); g.closePath(); g.fillStyle = '#ffd23f'; g.fill(); g.lineWidth = 2; g.strokeStyle = '#10191e'; g.stroke(); g.restore();
	$('mapNote').textContent = m ? `Destino a ${far(Math.hypot(m[0] - mx, m[1] - mz))}. Toque nele para apagar.` : 'Toque no mapa para marcar um destino';
}
const far = d => d < 950 ? `${Math.round(d / 10) * 10} m` : `${(d / 1000).toFixed(1).replace('.', ',')} km`;
function label(t, sx, sy, px, color) { if (sx < -90 || sy < -20 || sx > wide + 90 || sy > high + 20) return; g.font = `700 ${px}px ${FONT}`; g.textAlign = 'center'; g.lineWidth = 4; g.strokeStyle = '#0b1418e0'; g.strokeText(t, sx, sy); g.fillStyle = color; g.fillText(t, sx, sy); }
