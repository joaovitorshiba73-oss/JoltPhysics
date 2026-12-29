// The police: patrol cars with real physics that find their way along the roads, officers who get out and run, stars that say how badly
// they want the player, and the search that ends when nobody has seen the player for a while.
import * as T from 'three';
import * as W from './world.js';
import * as P from './physics.js';
import * as M from './models.js';
import * as X from './textures.js';
import * as FX from './effects.js';
import { SPECS } from './specs.js';
import * as Bank from './bank.js';
import { makePerson, cadence, COP } from './people.js';

const { heightAt, groundAt, clamp } = W, $ = id => document.getElementById(id), TYPE = 'farol', SEARCH = 13;
export const cars = [], wanted = { level: 0, seen: false, hide: 0, held: 0, last: [0, 0], max: 3 };
export const chasing = () => wanted.level > 0, active = () => cars.filter(c => c.on);
let G, scene, blink = 0;

// ---- The road network -----------------------------------------------------------------------
let nx, nz, links, field, heap = [];
function network()
{
	const pts = []; links = []; for (const { p } of W.roads) p.forEach((q, i) => { pts.push(q); links.push([]); if (i) { const a = pts.length - 1; links[a].push(a - 1); links[a - 1].push(a); } });
	nx = Float32Array.from(pts, q => q[0]); nz = Float32Array.from(pts, q => q[1]); field = new Float64Array(pts.length);
	for (let i = 0; i < pts.length; ++i) for (let j = i + 2; j < pts.length; ++j) if (Math.abs(nx[i] - nx[j]) < 4.6 && Math.hypot(nx[i] - nx[j], nz[i] - nz[j]) < 4.6 && !links[i].includes(j)) { links[i].push(j); links[j].push(i); }
}
function nearest(x, z) { let b = 0, d = 1e12; for (let i = 0; i < nx.length; ++i) { const u = nx[i] - x, v = nz[i] - z, q = u * u + v * v; if (q < d) { d = q; b = i; } } return b; }
// Way to go from every point of the network to (x, z)
function flood(x, z)
{
	field.fill(1e9); const s = nearest(x, z); field[s] = 0; heap = [[0, s]];
	while (heap.length)
	{
		const [d, i] = heap[0], tail = heap.pop(); if (heap.length) { let k = 0; heap[0] = tail; for (;;) { let c = 2 * k + 1; if (c >= heap.length) break; if (c + 1 < heap.length && heap[c + 1][0] < heap[c][0]) ++c; if (heap[c][0] >= heap[k][0]) break; [heap[c], heap[k]] = [heap[k], heap[c]]; k = c; } }
		if (d > field[i]) continue; for (const j of links[i]) { const e = d + Math.max(0.5, Math.hypot(nx[i] - nx[j], nz[i] - nz[j])); if (e >= field[j]) continue; field[j] = e; let k = heap.push([e, j]) - 1; while (k) { const u = (k - 1) >> 1; if (heap[u][0] <= heap[k][0]) break; [heap[u], heap[k]] = [heap[k], heap[u]]; k = u; } }
	}
}
const down = i => { let b = i; for (const j of links[i]) if (field[j] < field[b]) b = j; return b; };

// ---- Patrol cars ----------------------------------------------------------------------------
const lampRed = new T.MeshStandardMaterial({ color: 0x5a0c0c, emissive: 0xff1408, emissiveIntensity: 0, roughness: 0.2 }), lampBlue = new T.MeshStandardMaterial({ color: 0x0c1a5a, emissive: 0x1840ff, emissiveIntensity: 0, roughness: 0.2 }); let letters, bar;
export function patrol()
{
	const m = M.makeCar(TYPE, 0xf2f2ee, COP); m.fit({ art: 7, ink: 0x14306b }); m.detail(0);
	if (!bar) { const base = new M.Builder().as('plastic').box(1.16, 0.05, 0.26, 0, 0.02, 0, 0x16181a).box(0.16, 0.12, 0.24, 0, 0.1, 0, 0xd8dbdc).build(), side = k => new M.Builder().box(0.46, 0.115, 0.23, k * 0.32, 0.1, 0, 0xffffff).build(); bar = [base, side(1), side(-1)]; const c = new T.CanvasTexture(X.canvas(512, 128, (g, w, h) => { g.font = '800 118px "Barlow Condensed", sans-serif-condensed, sans-serif'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.letterSpacing = '8px'; g.fillStyle = '#fff'; g.fillText('POLÍCIA', w / 2 + 4, h / 2 + 8); })); c.colorSpace = T.SRGBColorSpace; c.anisotropy = 4; letters = new T.MeshStandardMaterial({ map: c, transparent: true, roughness: 0.4, polygonOffset: true, polygonOffsetFactor: -3, polygonOffsetUnits: -3 }); }
	const body = m.children[0], pos = body.geometry.attributes.position, top = (x0, x1, z0, z1) => { let y = -9; for (let i = 0; i < pos.count; ++i) { const x = pos.getX(i), z = pos.getZ(i); if (x > x0 && x < x1 && z > z0 && z < z1) y = Math.max(y, pos.getY(i)); } return y; }, wide = (y0, y1, z0, z1) => { let x = 0; for (let i = 0; i < pos.count; ++i) { const y = pos.getY(i), z = pos.getZ(i); if (y > y0 && y < y1 && z > z0 && z < z1) x = Math.max(x, pos.getX(i)); } return x; };
	const g = new T.Group(); g.position.set(0, top(-0.3, 0.3, -0.7, 0.1), -0.3); g.add(M.mesh(bar[0]), new T.Mesh(bar[1], lampRed), new T.Mesh(bar[2], lampBlue)); m.add(g);
	const deck = m.children[0].material[0].userData.art.uDoor.value, x = wide(deck.y - 0.1, deck.y + 0.1, deck.x - 0.5, deck.x + 0.5) + 0.006; for (const s of [-1, 1]) { const q = new T.Mesh(new T.PlaneGeometry(0.92, 0.21), letters); q.position.set(s * x, deck.y, deck.x); q.rotation.set(0, s * Math.PI / 2, 0); m.add(q); }
	return m;
}
function recruit()
{
	const spec = { ...SPECS[TYPE], top: 47, torque: 900, grip: SPECS[TYPE].grip * 1.1, down: SPECS[TYPE].down + 0.4 }, i = cars.length, v = new P.Vehicle(spec, [900 + i * 8, 40, 900], 0); v.type = TYPE; v.mesh = patrol(); scene.add(v.mesh); P.tag(v.body, { kind: 'vehicle', o: v });
	const cop = makePerson(COP); cop.visible = false; scene.add(cop); const c = { v, cop, on: false, out: null, stuck: 0, back: 0, next: 0, id: i, wail: i * 0.37, ph: 0 }; cars.push(c); rest(c); return c;
}
function rest(c) { c.on = false; c.out = null; c.cop.visible = false; c.v.mesh.visible = false; c.v.setDynamic(false); c.v.teleport([900 + c.id * 8, -60, 900], [0, 0, 0, 1]); }

export function init(deps) { G = deps; scene = deps.scene; network(); }
// Called early, so that the first alarm does not stall the game
export function prepare(n) { while (cars.length < n) recruit(); }

export function raise(level, at) { if (level <= wanted.level) return; if (!wanted.level) { wanted.hide = 0; wanted.held = 0; wanted.met = false; wanted.age = 0; } wanted.level = level; wanted.last = [at[0], at[2]]; wanted.dirty = true; show(); }
export function calm() { wanted.level = 0; wanted.seen = false; wanted.hide = wanted.held = 0; for (const c of cars) if (c.on) { c.leave = 10; c.out = null; c.cop.visible = false; } show(); }
function show() { const e = $('stars'); e.hidden = !wanted.level; [...e.children].forEach((s, i) => s.classList.toggle('on', i < wanted.level)); e.classList.toggle('lost', wanted.level > 0 && !wanted.seen); }

// Puts a car on a road out of sight, already on its way
function dispatch(c, p, eye)
{
	let best = -1, score = -1e9, tries = 0; const from = Math.floor(Math.random() * nx.length);
	for (let t = 0; t < nx.length && tries < 14; ++t)
	{
		const i = (from + t * 7) % nx.length, d = field[i]; if (d < 75 || d > 210) continue; ++tries; const x = nx[i], z = nz[i], r = Math.hypot(x - p[0], z - p[2]); if (r < 60) continue; if (cars.some(o => o !== c && o.on && Math.hypot(o.v.p[0] - x, o.v.p[2] - z) < 14) || G.taken(x, z)) continue;
		const y = groundAt(x, z) + 1.2, free = r < 140 && P.castRay(eye.x, eye.y, eye.z, x - eye.x, y - eye.y, z - eye.z) > 0.97; const s = -Math.abs(d - 110) - (free ? 400 : 0) + Math.random() * 30; if (s > score) { score = s; best = i; }
	}
	if (best < 0) return false; const to = down(down(best)), a = Math.atan2(nx[to] - nx[best], nz[to] - nz[best]), x = nx[best], z = nz[best]; c.v.setDynamic(true); c.v.teleport([x, heightAt(x, z) - M.carGround(TYPE) + 0.3, z], P.yaw(a)); c.v.setVelocity(Math.sin(a) * 9, 0, Math.cos(a) * 9); c.v.health = 1; c.on = true; c.leave = 0; c.stuck = c.back = c.flip = 0; c.out = null; c.v.mesh.visible = true; c.v.mesh.driver.visible = true; return true;
}

const clear = (a, b, h = 1.1) => P.castRay(a[0], a[1] + h, a[2], b[0] - a[0], b[1] - a[1], b[2] - a[2]) > 0.98;
let think = 0, tick = 0;
// p: the player, car: what the player drives, v: velocity of the player
export function step(dt, p, car, vel, eye)
{
	const on = wanted.level > 0, speed = Math.hypot(vel[0], vel[2]); if (!on && !cars.some(c => c.on)) return;
	think -= dt; if (think <= 0 || wanted.dirty)
	{
		think = 0.4; wanted.dirty = false; let seen = false; if (on) { for (const c of cars) if (c.on) { const q = c.out && c.out.state === 'run' ? c.out.p : c.v.p, d = Math.hypot(q[0] - p[0], q[2] - p[2]); if (d < 14 || d < (Bank.inside(p[0], p[2]) ? 30 : 75) && clear(q, p)) { seen = true; break; } } if (Bank.ringingNow() && Bank.inside(p[0], p[2])) seen = true; }
		if (seen || on && !wanted.met && wanted.age < 45) wanted.last = [p[0], p[2]]; if (seen !== wanted.seen) { wanted.seen = seen; show(); } flood(...wanted.last);
		const want = on ? Math.min(wanted.level, wanted.max) : 0; if (on && active().filter(c => !c.leave).length < want && (tick -= 0.4) <= 0) { const c = cars.find(o => !o.on) ?? (cars.length < want ? recruit() : null); if (c && dispatch(c, p, eye)) tick = 2.4; }
	}
	if (on) { wanted.age += dt; if (wanted.seen && active().length) wanted.met = true; wanted.hide = wanted.seen || !wanted.met && wanted.age < 45 ? 0 : wanted.hide + dt; if (wanted.hide > SEARCH && active().length) { calm(); G.escaped(); } }
	let held = false;
	for (const c of cars)
	{
		if (!c.on) continue; const v = c.v, q = v.p, d = Math.hypot(q[0] - p[0], q[2] - p[2]), s = v.forwardSpeed();
		if (c.leave) { c.leave -= dt; if (c.leave <= 0.1 || d > 130) { if (d > 70 || c.leave < -20) { rest(c); continue; } c.leave = Math.min(c.leave, -0.01); } }
		if (q[1] < -0.8 || d > 330 || (v.health ?? 1) < 0.02 && d > 40 || c.flip > 5 && d > 45) { rest(c); continue; }
		c.flip = v.upY() < 0.4 ? (c.flip ?? 0) + dt : 0; v.wheelState.forEach((w, i) => { if (w.contact) v.setSurface(i, W.surfaceAt(w.p[0], w.p[2])); }); v.resist(dt);
		officer(c, dt, p, car, d, on);
		if (c.out || c.flip > 1 || (v.health ?? 1) < 0.02) { v.drive(s > 1 ? -1 : 0, 0, true, dt); if (c.out && c.out.state === 'run' && !car && Math.hypot(c.out.p[0] - p[0], c.out.p[2] - p[2]) < 1.5 && Math.abs(c.out.p[1] - p[1]) < 1.6) held = true; continue; }
		if (on && wanted.seen && car && d < 6.6 && speed < 1.7) held = true;
		steer(c, dt, p, car, vel, d, s, on);
	}
	wanted.held = held ? wanted.held + dt : Math.max(0, wanted.held - dt * 1.5); const near = $('caught'); near.hidden = wanted.held < 0.1; near.firstElementChild.style.width = `${clamp(wanted.held / (car ? 2.4 : 1.1), 0, 1) * 100}%`; if (on && wanted.held > (car ? 2.4 : 1.1)) { near.hidden = true; calm(); for (const c of cars) if (c.on) rest(c); G.busted(); }
}
function steer(c, dt, p, car, vel, d, s, on)
{
	const v = c.v, q = v.p, face = P.heading(v.q); let tx, tz, want = 30, direct = false;
	if (on && !c.leave && wanted.seen && d < 48 && (d < 12 || clear(q, p, 0.3)))
	{
		direct = true; const lead = car ? clamp(d / 24, 0, 1.2) : 0; tx = p[0] + vel[0] * lead; tz = p[2] + vel[2] * lead; const sp = Math.hypot(vel[0], vel[2]); want = car ? Math.max(6, sp + clamp((d - 5) * 0.7, -2, 14)) : d < 9 ? 0 : clamp((d - 7) * 0.9, 3, 16);
	}
	else
	{
		let i = c.node ?? nearest(q[0], q[2]); if ((c.next -= dt) <= 0 || Math.hypot(nx[i] - q[0], nz[i] - q[2]) > 12) { c.next = 0.25; i = nearest(q[0], q[2]); } c.node = i; let n = 2 + Math.round(Math.max(0, s) * 0.15), at = i; const path = []; for (let k = 0; k < n + 9 + s * 0.5; ++k) { path.push(at); const j = c.leave ? away(at, path[path.length - 2] ?? -1) : down(at); if (j === at) break; at = j; }
		const t = path[Math.min(n, path.length - 1)], a = path[Math.min(n + 2, path.length - 1)], b = path[Math.min(n + 4 + Math.round(s * 0.28), path.length - 1)]; tx = nx[t]; tz = nz[t]; const h0 = Math.atan2(nx[a] - nx[i], nz[a] - nz[i]), h1 = Math.atan2(nx[b] - nx[a], nz[b] - nz[a]), bend = a === b || a === i ? 0 : Math.abs(Math.atan2(Math.sin(h1 - h0), Math.cos(h1 - h0))); want = c.leave ? 11 : bend > 0.9 ? 8.5 : bend > 0.5 ? 13 : bend > 0.22 ? 21 : 38;
		const hx = Math.sin(h0), hz = Math.cos(h0), lane = bend > 0.5 ? 0 : 1.7; tx -= hz * lane; tz += hx * lane; if (field[i] < 9 && !c.leave) want = wanted.seen ? 9 : 3;		// Keeps to the right
		for (const o of G.others()) { const u = o[0] - q[0], w = o[1] - q[2], f = u * Math.sin(face) + w * Math.cos(face), l = u * Math.cos(face) - w * Math.sin(face); if (f > 1 && f < 9 + s * 0.9 && Math.abs(l) < 2.1) { const k = l > 0 ? -1 : 1; tx += Math.cos(face) * k * 3.4; tz -= Math.sin(face) * k * 3.4; want = Math.min(want, 14); break; } }
	}
	if (c.leave && c.leave < 9.5 && d < 20) want = 14; let e = Math.atan2(tx - q[0], tz - q[2]) - face; e = Math.atan2(Math.sin(e), Math.cos(e)); let gas = s < want ? clamp((want - s) * 0.5, 0.25, 1) : s > want + 2 ? -clamp((s - want) * 0.25, 0.2, 1) : 0, turn = clamp(-e * 2.1, -1, 1); if (Math.abs(e) > 1.2 && s > 9) gas = -0.7;
	if (Math.abs(s) < 0.9 && want > 2 && c.back <= 0) { if ((c.stuck += dt) > 1) { c.back = 1.3; c.stuck = 0; c.tries = (c.tries ?? 0) + 1; } } else if (s > 5) { c.stuck = 0; c.tries = 0; } if (c.tries > 4 && d > 45) { rest(c); return; }
	if (c.back > 0) { c.back -= dt; gas = -0.9; turn = -turn || 0.6; } else if (Math.abs(e) > 2.2 && direct && d > 5 && Math.abs(s) < 7) { c.back = 0.9; }
	v.drive(gas, turn, false, dt);
}
const away = (i, from) => { let b = i, f = -1; for (const j of links[i]) if (j !== from && field[j] > f) { f = field[j]; b = j; } return b; };

// ---- On foot --------------------------------------------------------------------------------
function officer(c, dt, p, car, d, on)
{
	const v = c.v; let o = c.out;
	if (!o)
	{
		if (!on || c.leave || car || !wanted.seen || d > 19 || Math.abs(v.forwardSpeed()) > 2.2 || v.upY() < 0.5) return;
		const a = P.heading(v.q), x = v.p[0] + Math.cos(a) * 1.7, z = v.p[2] - Math.sin(a) * 1.7; c.out = { p: [x, groundAt(x, z), z], a, state: 'run', t: 0, v: 0, side: 0 }; v.mesh.driver.visible = false; G.sound('door', v.p); return;
	}
	const far = Math.hypot(o.p[0] - p[0], o.p[2] - p[2]); if (o.state === 'down') { if ((o.t -= dt) <= 0) o.state = 'run'; o.v = 0; return; }
	if (!on || car || far > 60) { const back = Math.hypot(v.p[0] - o.p[0], v.p[2] - o.p[2]); if (back < 2.6 || back > 40 || (o.t += dt) > 6) { c.out = null; c.cop.visible = false; v.mesh.driver.visible = true; return; } walk(o, v.p, dt); return; }
	o.t = 0; let to = [wanted.last[0], 0, wanted.last[1]]; if (wanted.seen) to = p; const here = Bank.inside(o.p[0], o.p[2]), there = Bank.inside(to[0], to[2]), B = Bank.at;		// Through the doors of the bank one after the other
	if (there && !here) to = Math.abs(o.p[0] - B.x) < 1.2 ? [B.x, 0, B.z - 9.5] : [B.x, 0, B.z - 13]; else if (here && !there) to = here === 2 ? [B.x, 0, B.z + 2] : [B.x, 0, B.z - 13.5]; else if (there === 2 && here === 1) to = Math.abs(o.p[0] - B.x) < 0.8 ? [B.x, 0, B.z + 5.4] : [B.x, 0, B.z - 1.4]; else if (here === 2 && there === 1) to = [B.x, 0, B.z + 1.5];
	walk(o, to, dt);
}
function walk(o, to, dt)
{
	const dx = to[0] - o.p[0], dz = to[2] - o.p[2], l = Math.hypot(dx, dz); if (l < 0.75) { o.v = 0; return; } let a = Math.atan2(dx, dz); const free = b => P.castRay(o.p[0], o.p[1] + 0.5, o.p[2], Math.sin(b) * 1.1, 0, Math.cos(b) * 1.1) === 1;
	if (!free(a)) for (const k of o.side ? [o.side, 2 * o.side, -o.side, 3 * o.side] : [0.6, -0.6, 1.2, -1.2, 1.9, -1.9]) if (free(a + k)) { a += k; o.side = Math.sign(k) * 0.6; break; } if (free(Math.atan2(dx, dz))) o.side = 0;
	const turn = Math.atan2(Math.sin(a - o.a), Math.cos(a - o.a)); o.a += turn * Math.min(1, dt * 9); o.v += (7.1 - o.v) * Math.min(1, dt * 4); o.p[0] += Math.sin(a) * o.v * dt; o.p[2] += Math.cos(a) * o.v * dt; const y = groundAt(o.p[0], o.p[2]); o.p[1] += (y - o.p[1]) * Math.min(1, dt * 14);
}
// Bullets: the distance to the first officer along the ray, and what happens to them
export function aimAt(from, dir)
{
	let best = null; for (const c of cars) if (c.on && c.out && c.out.state === 'run') { const q = c.out.p, x = q[0] - from.x, y = q[1] + 0.85 - from.y, z = q[2] - from.z, t = x * dir.x + y * dir.y + z * dir.z; if (t < 0.5) continue; const a = Math.hypot(x - dir.x * t, z - dir.z * t), b = Math.abs(y - dir.y * t); if (a < 0.34 && b < 0.9 && (!best || t < best[1])) best = [c, t]; } return best;
}
export function drop(c) { c.out.state = 'down'; c.out.t = 9; G.sound('bump', c.out.p); }

// ---- Drawing --------------------------------------------------------------------------------
export function beacons(dt) { blink += dt; const k = blink % 0.72, f = (a, b) => k > a && k < a + 0.07 || k > b && k < b + 0.07 ? 9 : 0.25; lampRed.emissiveIntensity = f(0, 0.14); lampBlue.emissiveIntensity = f(0.36, 0.5); return k < 0.24 ? 1 : k > 0.36 && k < 0.6 ? 2 : 0; }
export function present(dt, t, camera)
{
	for (const c of cars)
	{
		if (!c.on) continue; const v = c.v, m = v.mesh, far = Math.hypot(v.p[0] - camera.position.x, v.p[2] - camera.position.z); m.visible = far < 450; m.detail(far); v.apply(m, t); v.readWheels(true); v.wheelState.forEach((w, i) => { const q = m.wheels[i]; q.position.y += (w.y + (m.drop ?? 0) - q.position.y) * Math.min(1, dt * 25); q.rotation.set(w.spin, w.steer, 0); }); m.sync?.();
		if ((v.health ?? 1) < 0.35 && (c.smoke = (c.smoke ?? 0) + dt) > 0.12) { c.smoke = 0; const a = P.heading(v.q); FX.puff(v.p[0] + Math.sin(a) * 1.5, v.p[1] + 0.4, v.p[2] + Math.cos(a) * 1.5, 0, 1.4, 0, 0.6, 1.4, 0.35, [0.3, 0.31, 0.33]); }
		const o = c.out; c.cop.visible = !!o; if (!o) continue; c.ph += dt * 6.28319 * cadence(o.v); c.cop.position.set(...o.p); c.cop.rotation.set(0, o.a, 0); c.cop.pose(c.ph, o.v, false, false); if (o.state === 'down') sit(c.cop);
	}
}
// Sitting on the ground, dazed
export function sit(g) { const r = g.rig; r.legs.forEach((l, i) => { l.position.y = 0.16; l.rotation.set(-1.45, (i ? 1 : -1) * 0.25, 0); l.low.rotation.x = 0.15; l.foot.rotation.x = 0; }); r.body.position.y = -0.4; r.body.rotation.set(-0.12, 0, Math.sin(performance.now() / 260) * 0.05); r.head.rotation.x = 0.35; r.arms.forEach((a, i) => { a.rotation.set(0.6, 0, (i ? 1 : -1) * 0.45); a.low.rotation.x = -0.1; }); }
export const state = () => active().map(c => [c.v.p, c.v.q, c.out ? [...c.out.p, c.out.a, c.out.state === 'down' ? 1 : 0] : 0]);		// For the other players
