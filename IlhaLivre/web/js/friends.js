// The other players of a room as one sees them: walking, driving, shooting, with their own police behind them. Also the page to open or join a room.
import * as T from 'three';
import * as W from './world.js';
import * as P from './physics.js';
import * as M from './models.js';
import * as X from './textures.js';
import * as A from './audio.js';
import * as Net from './net.js';
import * as Police from './police.js';
import * as Bank from './bank.js';
import { SPECS } from './specs.js';
import { GUNS, model } from './guns.js';
import { makePerson, cadence, PLAYER } from './people.js';

const $ = id => document.getElementById(id), COLORS = [0xe8772e, 0x3aa0ee, 0x7ed957, 0xe85a9b], LATE = 0.13, num = (v, lim = 2000) => Number.isFinite(v) ? Math.max(-lim, Math.min(lim, v)) : 0, hex = c => `#${c.toString(16).padStart(6, '0')}`;
const them = new Map(); let G, clock = 0, tick = 0, fits = '';
export const colorOf = n => COLORS[n % 4], list = () => [...them.values()].filter(f => f.now).map(f => ({ x: f.p[0], z: f.p[2], color: hex(colorOf(f.n)), name: f.name, car: f.now.car, v: f.v, speed: f.speed, y: f.p[1], n: f.n }));

function meet(n)
{
	const p = Net.players.get(n); if (!p) return null; let f = them.get(n); if (f) return f;
	f = { n, name: p.name, p: [0, -99, 0], v: [0, 0, 0], q: new T.Quaternion(), speed: 0, buf: [], cars: {}, ph: 0, gun: 'mao', aim: 0, cops: [] }; f.m = makePerson({ ...PLAYER, shirt: colorOf(n) }); f.m.visible = false; G.scene.add(f.m); f.pack = Bank.sack(); f.pack.position.set(0, 0.62, -0.27); f.pack.rotation.y = Math.PI; f.pack.visible = false; f.m.rig.body.add(f.pack);
	const map = new T.CanvasTexture(X.canvas(256, 64, (g, w, h) => { g.font = '700 42px "Barlow Condensed", sans-serif-condensed, sans-serif'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.lineWidth = 9; g.lineJoin = 'round'; g.strokeStyle = '#0a1418'; g.strokeText(f.name, w / 2, h / 2); g.fillStyle = '#fff'; g.fillText(f.name, w / 2, h / 2); })); map.colorSpace = T.SRGBColorSpace; f.tag = new T.Sprite(new T.SpriteMaterial({ map, transparent: true, depthTest: false, depthWrite: false, toneMapped: false, fog: false })); f.tag.renderOrder = 20; G.scene.add(f.tag);
	f.body = P.addKinematic(P.boxShape(0.9, 0.55, 2.1), [950 + n * 6, -70, 900], [0, 0, 0, 1], { mass: 1300, friction: 0.5 }); P.tag(f.body.body, { kind: 'traffic', o: { b: f.body, m: f.m } }); them.set(n, f); return f;
}
function part(n) { const f = them.get(n); if (!f) return; them.delete(n); G.scene.remove(f.m, f.tag); for (const k in f.cars) G.scene.remove(f.cars[k]); f.cops.forEach(c => { G.scene.remove(c.car); G.scene.remove(c.cop); }); f.tag.material.map.dispose(); f.body.teleport([950 + n * 6, -70, 900], [0, 0, 0, 1]); }

// s: [x, y, z, qx, qy, qz, qw, speed, bits, car, colour, gun, pitch, steer, police]
function hear(n, s)
{
	const f = meet(n); if (!f || !Array.isArray(s)) return; const car = typeof s[9] === 'string' && s[9] in SPECS ? s[9] : null, q = new T.Quaternion(num(s[3], 1), num(s[4], 1), num(s[5], 1), num(s[6], 1)); if (q.lengthSq() < 0.1) q.set(0, 0, 0, 1); q.normalize();
	const o = { t: clock, p: [num(s[0]), num(s[1]), num(s[2])], q, speed: num(s[7], 90), bits: s[8] | 0, car, color: num(s[10], 0xffffff) & 0xffffff, gun: s[11] in GUNS ? s[11] : 'mao', pitch: num(s[12], 1.5), steer: num(s[13], 1), cops: Array.isArray(s[14]) ? s[14].slice(0, 2) : [] };
	const l = f.buf.at(-1); if (l && (l.car !== o.car || Math.hypot(o.p[0] - l.p[0], o.p[2] - l.p[2]) > 40)) f.buf.length = 0; f.buf.push(o); if (f.buf.length > 12) f.buf.shift(); f.now = o;
}
function event(n, k, v, name)
{
	const f = them.get(n); if (k === 'shot') { if (f && Array.isArray(v) && f.gun !== 'mao' && !f.now?.car) { A.play(`gun${f.gun}`, 0.9, { p: f.p, reach: 14 }); f.aim = 1.6; f.flash = 0.05; const a = new T.Vector3(f.p[0], f.p[1] + 1.05, f.p[2]), b = new T.Vector3(num(v[0]), num(v[1]), num(v[2])); G.trace(a, b); } return; }
	if (k === 'fit') { if (f && typeof v === 'object' && v) { f.fit = {}; for (const i of ['fender', 'front', 'side', 'rear', 'wing', 'wheel', 'low', 'art']) f.fit[i] = Math.max(0, Math.min(6, v[i] | 0)); for (const i of ['rim', 'lamp', 'ink']) f.fit[i] = num(v[i], 0xffffff) & 0xffffff; f.fitted = null; } return; }
	if (/^(alarm|fuse|bag)$/.test(k)) G.heist(k, name, Math.max(0, Math.min(5, v | 0)));
}

export function init(deps)
{
	G = deps; Net.listen({ state: hear, event, left: part, lost: () => { G.toast('A sala fechou', 'Quem criou a sala saiu, ou a internet caiu.', 3500); page(); }, change: (name, came) => { if (name) { G.toast(came ? `${name} entrou` : `${name} saiu`, '', 2200); if (came) { fits = ''; A.sfx.check(); } } page(); } }); bind();
}

// ---- Every frame ----------------------------------------------------------------------------
const near = new T.Vector3(), q0 = new T.Quaternion();
export function step(dt)
{
	for (const f of them.values()) { if (f.now?.car && f.p[1] > -50) { const y = f.p[1] + 0.1; if (f.solid) f.body.moveKinematic([f.p[0], y, f.p[2]], f.q.toArray(), dt); else { f.solid = true; f.body.teleport([f.p[0], y, f.p[2]], f.q.toArray()); } } else if (f.solid) { f.solid = false; f.body.teleport([950 + f.n * 6, -70, 900], [0, 0, 0, 1]); } }
}
export function update(dt, camera, me)
{
	clock += dt; if (!Net.status().online) return; tick -= dt; if (tick <= 0) { tick = 1 / 14; tell(me); }
	for (const f of them.values())
	{
		if (!f.now) continue; const at = clock - LATE, B = f.buf; let a = B[0], b = B[0]; for (let i = 0; i < B.length; ++i) { if (B[i].t <= at) a = B[i]; if (B[i].t >= at) { b = B[i]; break; } b = B[i]; } if (b.t < a.t) b = a; const w = b === a ? 0 : Math.min(1, (at - a.t) / (b.t - a.t)), was = [...f.p];
		f.p = a.p.map((v, i) => v + (b.p[i] - v) * w); f.q.copy(a.q).slerp(b.q, w); const o = f.now, late = Math.min(0.3, at - b.t); if (a === b && late > 0 && o.car) { const h = new T.Vector3(0, 0, 1).applyQuaternion(f.q); f.p[0] += h.x * o.speed * late; f.p[2] += h.z * o.speed * late; } f.v = f.p.map((v, i) => Math.max(-90, Math.min(90, (v - was[i]) / Math.max(dt, 0.004)))); f.speed = o.speed; f.gun = o.gun;
		for (const k in f.cars) f.cars[k].visible = k === o.car; const far = Math.hypot(f.p[0] - camera.position.x, f.p[2] - camera.position.z); f.m.visible = !o.car && far < 300;
		if (o.car)
		{
			let c = f.cars[o.car]; if (!c) { c = f.cars[o.car] = M.makeCar(o.car, o.color, { ...PLAYER, shirt: colorOf(f.n) }); G.scene.add(c); f.fitted = null; } if (f.fitted !== o.car) { f.fitted = o.car; c.paint?.color.set(o.color); if (f.fit) c.fit?.(f.fit); }
			c.visible = far < 500; c.detail?.(far); c.position.set(...f.p); c.quaternion.copy(f.q); f.spin = (f.spin ?? 0) + o.speed * dt / SPECS[o.car].radius; c.wheels.forEach((q, i) => { q.rotation.set(f.spin, i < (SPECS[o.car].moto ? 1 : 2) ? -o.steer * 0.45 : 0, 0); }); if (c.fork) c.fork.rotation.y = -o.steer * 0.4; if (c.stand) c.stand.visible = false; c.sync?.();
		}
		else if (f.m.visible)
		{
			f.ph += dt * 6.28319 * (o.bits & 2 ? 0.7 : cadence(o.speed)); f.m.position.set(...f.p); f.m.quaternion.copy(f.q); f.m.pose(f.ph, o.speed, !!(o.bits & 1), !!(o.bits & 2)); hold(f, dt, o);
		}
		f.pack.visible = !!(o.bits & 8); f.tag.visible = far < 260; f.tag.position.set(f.p[0], f.p[1] + (o.car ? 1.75 : 2.15), f.p[2]); const k = Math.max(0.5, far * 0.055) * 1.6; f.tag.scale.set(k, k / 4, 1); f.tag.position.y += k * 0.08;
		// The police that are after them
		o.cops.forEach((d, i) => { if (!Array.isArray(d) || !Array.isArray(d[0]) || !Array.isArray(d[1])) return; let c = f.cops[i]; if (!c) { c = f.cops[i] = { car: Police.patrol(), cop: makePerson({ look: 'cop', shirt: 0x23264a, pants: 0x23264a }), ph: 0 }; G.scene.add(c.car, c.cop); c.car.position.set(...d[0].map(v => num(v))); } const e = 1 - Math.exp(-dt * 9); near.set(...d[0].slice(0, 3).map(v => num(v))); if (near.distanceTo(c.car.position) > 25) c.car.position.copy(near); else { const l = near.distanceTo(c.car.position); c.car.position.lerp(near, e); c.car.wheels.forEach(q => q.rotation.x += l * e / 0.33); } q0.set(...d[1].slice(0, 4).map(v => num(v, 1))).normalize(); c.car.quaternion.slerp(q0, e); c.car.detail(far); c.car.sync?.();
			const r = Array.isArray(d[2]) ? d[2] : null; c.cop.visible = !!r; if (r) { near.set(num(r[0]), num(r[1]), num(r[2])); const go = near.distanceTo(c.cop.position); if (go > 12) c.cop.position.copy(near); else c.cop.position.lerp(near, e); const s = go > 0.12 ? 6 : 0; c.ph += dt * 6.28 * cadence(s); c.cop.rotation.y = num(r[3], 7); c.cop.pose(c.ph, s, false, false); if (r[4]) Police.sit(c.cop); } }); f.cops.forEach((c, i) => { c.car.visible = i < o.cops.length; if (!c.car.visible) c.cop.visible = false; });
	}
}
// Weapon in the right hand, raised for a moment after a shot
function hold(f, dt, o)
{
	f.aim = Math.max(0, f.aim - dt); f.up = (f.up ?? 0) + ((f.aim > 0 || o.bits & 4 ? 1 : 0) - (f.up ?? 0)) * Math.min(1, dt * 12); if (f.held !== o.gun) { f.held = o.gun; f.gunMesh?.removeFromParent(); f.gunMesh = null; if (o.gun !== 'mao') { f.gunMesh = model(o.gun).clone(); f.gunMesh.rotation.set(0, -Math.PI / 2, 0); f.gunMesh.scale.setScalar(GUNS[o.gun].pistol ? 1.32 : 1.12); f.m.rig.body.add(f.gunMesh); } }
	if (!f.gunMesh || o.bits & 2) { if (f.gunMesh) f.gunMesh.visible = false; return; } f.gunMesh.visible = true; const u = f.up, r = f.m.rig, pistol = GUNS[o.gun].pistol; f.gunMesh.position.set(-0.1, 0.72 + 0.36 * u, 0.3 + 0.08 * u); f.gunMesh.rotation.set(0, -Math.PI / 2, -0.5 * (1 - u) - o.pitch * u); const P1 = f.gunMesh.position;
	r.arms.forEach((a, i) => { const z = P1.z + (i && !pistol ? 0.22 : 0), dx = P1.x - a.position.x, dy = P1.y - 0.05 - a.position.y, l = Math.hypot(dx, dy, z), bend = Math.PI - Math.acos(Math.max(-1, Math.min(1, (r.upper ** 2 + r.lower ** 2 - Math.min(l, 0.42) ** 2) / (2 * r.upper * r.lower)))); a.low.rotation.set(-bend, 0, 0); a.rotation.set(-Math.atan2(z, -dy) + bend * 0.5, 0, Math.asin(Math.max(-0.9, Math.min(0.9, dx / Math.max(l, 0.2))))); });
}
const r2 = v => Math.round(v * 100) / 100, r3 = v => Math.round(v * 1000) / 1000;
function tell(me)
{
	const s = me(); if (!s || !Net.players.size) return; const cops = Police.state().slice(0, 2).map(c => [c[0].map(r2), c[1].map(r3), c[2] ? c[2].map(r2) : 0]); Net.send('s', { s: [...s.p.map(r2), ...s.q.map(r3), r2(s.speed), s.bits, s.car ?? 0, s.color ?? 0, s.gun, r2(s.pitch), r2(s.steer), cops] });
	const now = JSON.stringify([s.car, s.fit, s.color]); if (now !== fits) { fits = now; if (s.fit) Net.send('e', { k: 'fit', v: s.fit }); }
}
export const say = (k, v) => Net.send('e', { k, v });

// ---- The page -------------------------------------------------------------------------------
let busy = false; const note = (t, bad) => { const e = $('netNote'); e.textContent = t; e.classList.toggle('bad', !!bad); };
function bind()
{
	const who = $('netName'); who.value = G.save.name ?? ''; who.onchange = () => { G.save.name = who.value.trim().slice(0, 14); G.store(); };
	const run = async (label, fn) => { if (busy) return; busy = true; who.onchange(); note(label); page(); try { await fn(); note(''); } catch (e) { note(e.message, true); } busy = false; page(); };
	$('netOpen').onclick = () => run('Abrindo a sala…', () => Net.open(who.value)); $('netJoin').onclick = () => run('Procurando a sala…', () => Net.join($('netCode').value, who.value)); $('netCode').onkeydown = e => { if (e.key === 'Enter') $('netJoin').click(); };
	$('netCode').oninput = e => { e.target.value = e.target.value.toUpperCase().replace(/[^A-Z]/g, '').slice(0, 4); }; $('netLeave').onclick = () => { Net.leave(); note('Você saiu da sala.'); }; page();
}
export function page()
{
	const s = Net.status(); $('netOff').hidden = s.online; $('netOn').hidden = !s.online; for (const i of ['netOpen', 'netJoin']) $(i).disabled = busy; if (!s.online) return; $('netShow').textContent = s.code; const box = $('netList'); box.textContent = '';
	const row = (name, n, go) => { const d = document.createElement('div'), i = document.createElement('i'), b = document.createElement('b'); i.style.background = hex(colorOf(n)); b.textContent = name; d.append(i, b); if (go) { const k = document.createElement('button'); k.textContent = 'Ir até lá'; k.onclick = go; d.append(k); } box.append(d); };
	row(`${G.save.name || 'Jogador'} (você)`, s.id); for (const [n, p] of Net.players) row(p.name, n, G.playing() ? () => { const f = them.get(n); if (f?.now) G.visit(f.p); } : null); for (let i = s.count; i < 4; ++i) { const d = document.createElement('div'); d.className = 'free'; d.textContent = 'Lugar vago'; box.append(d); }
}
