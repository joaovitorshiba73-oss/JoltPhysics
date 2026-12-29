// Carrying, aiming and firing the weapons, the wheel that selects them and the shooting range.
import * as T from 'three';
import * as W from './world.js';
import * as P from './physics.js';
import * as FX from './effects.js';
import * as A from './audio.js';
import { GUNS, model, icons } from './guns.js';
import { Builder, mesh, propMat } from './models.js';
import { input, settings } from './input.js';

const $ = id => document.getElementById(id), { clamp, groundAt, heightAt } = W, rad = Math.PI / 180, V = (x, y, z) => new T.Vector3(x, y, z), show = (id, on) => { $(id).hidden = !on; }, text = (id, v) => { const e = $(id); if (e.textContent !== v) e.textContent = v; };
export const SPARE = 8;		// Full magazines carried for each weapon
let G, held = 'mao', gun = null, ready = 0, cool = 0, reload = 0, kick = 0, bloom = 0, aimT = 0, aimOn = false, armedT = 0, flashT = 0, fired = false, mirrored = false;
const carrier = new T.Group(), dir = V(0, 0, 1), right = V(1, 0, 0), t1 = V(0, 0, 0), t2 = V(0, 0, 0), t3 = V(0, 0, 0), q1 = new T.Quaternion(), m1 = new T.Matrix4(), m2 = new T.Matrix4();
let flash, tracers = [], shells, holes, holeAt = 0, loose = [], looseAt = 0, targets = [];
const shellState = Array.from({ length: 20 }, () => ({ p: V(0, -50, 0), v: V(0, 0, 0), r: 0, w: 0, t: 0 })); let shellAt = 0;
export const debug = { shots: 0, hits: [], get held() { return held; }, get ready() { return ready; }, get aim() { return aimT; }, targets };

export const armed = () => held !== 'mao' && !G.state.car && !G.player().swimming;
export const steady = () => armed() && (aimT > 0.5 || ready > 0);
export const slow = () => armed() ? aimT > 0.4 ? 0.42 : input.fire ? 0.62 : 1 : 1;
const ammo = id => G.save.ammo[id] ??= [GUNS[id].mag, GUNS[id].mag * SPARE];
export function refill() { for (const id in GUNS) if (id !== 'mao') G.save.ammo[id] = [GUNS[id].mag, GUNS[id].mag * SPARE]; hud(); }

export function init(game)
{
	G = game; G.hero.rig.body.add(carrier);
	const c = document.createElement('canvas'); c.width = c.height = 128; const g = c.getContext('2d'), glow = g.createRadialGradient(64, 64, 2, 64, 64, 60); glow.addColorStop(0, '#fff'); glow.addColorStop(0.25, '#ffe9a8'); glow.addColorStop(0.6, '#ff9a3266'); glow.addColorStop(1, '#ff6a0000'); g.fillStyle = glow; g.beginPath(); for (let i = 0; i < 18; ++i) { const a = i / 18 * 6.283, r = i % 2 ? 20 : 44 + i % 5 * 5; g.lineTo(64 + Math.cos(a) * r, 64 + Math.sin(a) * r); } g.fill();
	const fire = new T.MeshBasicMaterial({ map: new T.CanvasTexture(c), transparent: true, blending: T.AdditiveBlending, depthWrite: false, side: T.DoubleSide, toneMapped: false }); flash = new T.Group(); for (const r of [0, 1]) { const m = new T.Mesh(new T.PlaneGeometry(0.42, 0.2).translate(0.15, 0, 0), fire); m.rotation.x = r * Math.PI / 2; flash.add(m); } const star = new T.Mesh(new T.PlaneGeometry(0.26, 0.26).rotateY(Math.PI / 2), fire); flash.add(star); flash.visible = false; carrier.add(flash);
	const line = new T.MeshBasicMaterial({ color: 0xffdf9a, transparent: true, opacity: 0.7, blending: T.AdditiveBlending, depthWrite: false, toneMapped: false }), lg = new T.CylinderGeometry(0.012, 0.004, 1, 5).rotateX(Math.PI / 2); for (let i = 0; i < 6; ++i) { const m = new T.Mesh(lg, line); m.visible = false; m.life = 0; G.scene.add(m); tracers.push(m); }
	shells = new T.InstancedMesh(new Builder().as('brass').cyl(0.006, 0.006, 0.034, 0, 0, 0, 0xd9a441, 8).build(), propMat, shellState.length); shells.frustumCulled = false; G.scene.add(shells); hideAll(shells);
	const hc = document.createElement('canvas'); hc.width = hc.height = 64; const h = hc.getContext('2d'), hg = h.createRadialGradient(32, 32, 3, 32, 32, 30); hg.addColorStop(0, '#050505'); hg.addColorStop(0.24, '#0b0b0b'); hg.addColorStop(0.34, '#8d8a84cc'); hg.addColorStop(0.55, '#2a282566'); hg.addColorStop(1, '#0000'); h.fillStyle = hg; h.fillRect(0, 0, 64, 64);
	const hm = new T.MeshStandardMaterial({ map: new T.CanvasTexture(hc), transparent: true, depthWrite: false, roughness: 0.9, polygonOffset: true, polygonOffsetFactor: -4, polygonOffsetUnits: -4 }), pg = new T.PlaneGeometry(0.11, 0.11); holes = new T.InstancedMesh(pg, hm, 90); holes.frustumCulled = false; hideAll(holes); G.scene.add(holes); for (let i = 0; i < 18; ++i) loose.push(new T.Mesh(pg, hm));
	buildHands(); buildRange(); buildWheel(); equip(GUNS[G.save.gun] ? G.save.gun : 'mao', true);
}
function hideAll(m) { m1.makeScale(0, 0, 0); for (let i = 0; i < m.count; ++i) m.setMatrixAt(i, m1); m.instanceMatrix.needsUpdate = true; }

export function equip(id, quiet = false)
{
	if (gun) carrier.remove(gun); held = id; G.save.gun = id; reload = 0; aimOn = false; kick = bloom = 0; gun = id === 'mao' ? null : model(id); if (gun) { gun.rotation.set(0, 0, 0); carrier.add(gun); flash.position.copy(gun.muzzle); G.save.slots[GUNS[id].slot] = id; if (!quiet) { A.play('slideAct', 0.45, { rate: GUNS[id].pistol ? 1.25 : 1 }); ready = 1.2; } } hud();
}
function hud()
{
	const on = !!gun, a = on ? ammo(held) : null; for (const k of ['fire', 'aim', 'reload']) show(k, on); $('aim').classList.toggle('on', aimOn); $('weapon').querySelector('img').src = pictures[held] ?? ''; text('ammo', on ? String(a[0]) : ''); text('spare', on ? `/ ${a[1]}` : 'Armas'); $('weapon').classList.toggle('empty', on && a[0] === 0);
}

// ---- Every frame ------------------------------------------------------------------------------
export function update(dt)
{
	const on = armed(), g = GUNS[held], press = input.pressed; settings.armed = on && !G.state.wheel; if (G.state.wheel) input.fire = input.aim = 0; cool = Math.max(0, cool - dt); ready = Math.max(0, ready - dt); kick *= Math.exp(-dt * 11); bloom *= Math.exp(-dt * 5); flashT -= dt; if (flash) flash.visible = flashT > 0;
	if (press.delete('aim') && on) { aimOn = !aimOn; hud(); } if (!on) { aimOn = false; if (gun) $('aim').classList.remove('on'); }
	const want = on && (aimOn || input.aim) && reload <= 0; aimT += ((want ? 1 : 0) - aimT) * (1 - Math.exp(-dt * 13)); if (aimT < 0.01) aimT = 0; settings.zoom = 1 - 0.75 * aimT * (on ? 1 - g.zoom / 62 : 0);
	if (press.delete('reload') && on) startReload();
	if (reload > 0) { const b = reload; reload -= dt; const at = k => b > g.reload * (1 - k) && reload <= g.reload * (1 - k); if (at(0.14)) A.play('magOut', 0.6); if (at(0.6)) A.play('magIn', 0.7); if (at(0.84)) A.play('slideAct', 0.6, { rate: g.pistol ? 1.2 : 1 }); if (reload <= 0) { const a = ammo(held), n = Math.min(g.mag - a[0], a[1]); a[0] += n; a[1] -= n; hud(); } }
	if (on && input.fire) { ready = 2.2; if (reload <= 0 && cool <= 0 && (g.auto || !fired)) { if (ammo(held)[0] > 0) shootOnce(g); else if (!fired) { A.play('dry', 0.6); startReload(true); } } fired = true; } else fired = false;
	document.body.classList.toggle('armed', on); document.body.classList.toggle('scoped', on && !!g.scope && aimT > 0.82); $('sight').style.setProperty('--gap', `${(4 + bloom * 260 + (1 - aimT) * 5).toFixed(1)}px`);
	for (const t of tracers) if (t.visible && (t.life -= dt) < 0) t.visible = false;
	let any = false; shellState.forEach((s, i) => { if (s.t <= 0) return; any = true; s.t -= dt; s.v.y -= 9.8 * dt; s.p.addScaledVector(s.v, dt); s.r += s.w * dt; const y = groundAt(s.p.x, s.p.z) + 0.01; if (s.p.y < y) { s.p.y = y; s.v.multiplyScalar(0.4); s.v.y = Math.abs(s.v.y); s.w *= 0.4; } shells.setMatrixAt(i, m1.compose(s.p, q1.setFromEuler(new T.Euler(s.r, s.r * 0.7, 1.2)), t1.setScalar(s.t > 0 ? 1 : 0))); }); if (any) shells.instanceMatrix.needsUpdate = true;
	for (const o of targets) { o.a += ((o.up ? 0 : 1) - o.a) * (1 - Math.exp(-dt * (o.up ? 9 : 14))); o.m.rotation.x = o.a * 1.5; }
}
function startReload(auto) { const g = GUNS[held], a = ammo(held); if (reload > 0 || a[0] === g.mag) return; if (!a[1]) { G.toast('Sem munição', 'O treino de tiro, na praia, recarrega tudo de graça.', 2600); return; } reload = g.reload; ready = Math.max(ready, g.reload + 0.4); void auto; }

// ---- Camera: over the right shoulder ----------------------------------------------------------
export function view(dt, focus, cam, camera, shake)
{
	armedT += ((armed() ? 1 : 0) - armedT) * (1 - Math.exp(-dt * 9)); if (!armed()) return false; const g = GUNS[held], p = cam.pitch - 0.1 - kick * 0.4 * rad, cp = Math.cos(p); dir.set(Math.sin(cam.yaw) * cp, -Math.sin(p), Math.cos(cam.yaw) * cp); right.set(-Math.cos(cam.yaw), 0, Math.sin(cam.yaw));
	const scoped = g.scope && aimT > 0.82, side = (0.6 + 0.16 * aimT) * armedT, dist = scoped ? 0 : 3 - 0.75 * aimT, h = 1.52, wall = P.castRay(focus.x, focus.y + h, focus.z, right.x * (side + 0.2), 0, right.z * (side + 0.2)), s = Math.min(side, wall * (side + 0.2) - 0.2); t1.set(focus.x + right.x * s, focus.y + h, focus.z + right.z * s);
	const hit = dist ? P.castRay(t1.x, t1.y, t1.z, -dir.x * dist, -dir.y * dist, -dir.z * dist) : 1, d = Math.max(0, hit * dist - (hit < 1 ? 0.3 : 0)); cam.dist = d < cam.dist ? d : cam.dist + (d - cam.dist) * (1 - Math.exp(-dt * 9)); camera.position.copy(t1).addScaledVector(dir, -cam.dist); camera.position.y = Math.max(camera.position.y, heightAt(camera.position.x, camera.position.z) + 0.2, 0.2); if (shake) camera.position.y += shake;
	camera.lookAt(t2.copy(camera.position).add(dir)); const fov = 62 + (g.zoom - 62) * aimT; camera.fov = scoped ? g.zoom : g.scope ? 62 - 22 * aimT : fov; camera.updateProjectionMatrix(); G.hero.visible = !scoped && cam.dist > 0.7; return true;
}

// ---- Holding it -------------------------------------------------------------------------------
const twist = V(0, 0, 0), POLE = [V(-0.7, -1, -0.15).normalize(), V(0.6, -1, -0.1).normalize()], basis = (m, h, bend) => { const x = t2.copy(h).normalize(), y = t3.copy(bend).addScaledVector(x, -bend.dot(x)).normalize(); return m.makeBasis(x.clone(), y.clone(), x.clone().cross(y)); };
// Puts a hand on a point given in the frame of the body
function reach(arm, i, to)
{
	const { upper: L1, lower: L2 } = G.hero.rig, v = to.clone().sub(arm.position), d = clamp(v.length(), 0.12, L1 + L2 - 0.004), bend = Math.PI - Math.acos(clamp((L1 * L1 + L2 * L2 - d * d) / (2 * L1 * L2), -1, 1)); arm.low.rotation.x = -bend; const hand = twist.set(0, -L1 - L2 * Math.cos(bend), L2 * Math.sin(bend)).clone();
	basis(m1, hand, V(0, -1, 0).multiplyScalar(L1)); basis(m2, v, POLE[i]); arm.quaternion.setFromRotationMatrix(m2.multiply(m1.transpose()));
}
// Hands around the weapon, in the frame of the weapon: x along the barrel, z to the right
let fist, cup, wrap; const WRIST = { fist: V(-0.088, -0.05, 0.016), cup: V(-0.03, -0.062, -0.04), wrap: V(-0.082, -0.056, -0.05) };
function buildHands()
{
	const SKIN = 0xecbf96, finger = (b, r, ...p) => { b.add(new T.TubeGeometry(new T.CatmullRomCurve3(p.map(q => V(...q))), 14, r, 8), SKIN); for (const q of [p[0], p[p.length - 1]]) b.add(new T.SphereGeometry(r, 10, 8).translate(...q), SKIN); }, lump = (b, p, r) => b.add(new T.SphereGeometry(1, 18, 12).scale(...r).translate(...p), SKIN), make = fn => { const b = new Builder().as('velvet'); fn(b); const m = mesh(b.build()); carrier.add(m); return m; };
	const grip = (b, o, z) => { lump(b, [-0.05, -0.03, 0.012 * z], [0.03, 0.05, 0.034]); lump(b, [-0.072, -0.042, 0.016 * z], [0.036, 0.044, 0.036]); for (let i = 0; i < 3; ++i) { const y = -0.014 - i * 0.0245, x = -i * 0.007; finger(b, 0.0135, [-0.045 + x, y, (0.03 + o) * z], [-0.004 + x, y, (0.036 + o) * z], [0.032 + o + x, y, 0.017 * z], [0.032 + o + x, y, -0.014 * z], [0.004 + x, y, -(0.033 + o) * z]); } };
	fist = make(b => { grip(b, 0, 1); finger(b, 0.0125, [-0.04, 0.012, 0.03], [0.008, 0.02, 0.033], [0.044, 0.021, 0.026], [0.054, 0.014, 0.008]); finger(b, 0.0145, [-0.05, 0.006, 0.026], [-0.058, 0.026, 0.002], [-0.034, 0.03, -0.027], [0, 0.024, -0.031]); });
	wrap = make(b => { grip(b, 0.016, -1); finger(b, 0.0145, [-0.05, 0, -0.03], [-0.03, 0.02, -0.044], [0.015, 0.03, -0.034]); });
	cup = make(b => { lump(b, [-0.004, -0.026, -0.006], [0.054, 0.024, 0.038]); lump(b, [-0.02, -0.044, -0.026], [0.042, 0.034, 0.036]); for (let i = 0; i < 4; ++i) { const x = -0.034 + i * 0.0245; finger(b, 0.0135, [x, -0.028, 0], [x, -0.022, 0.028], [x + 0.002, 0.004, 0.038], [x + 0.004, 0.03, 0.033]); } finger(b, 0.0145, [-0.03, -0.024, -0.028], [-0.012, 0, -0.04], [0.012, 0.026, -0.034]); });
}
let up = 0;
export const still = on => { ready = on ? 9 : 0; aimT = on ? 1 : 0; };		// For looking at a pose
export function pose(dt, cam, speed)
{
	carrier.visible = armed() && !!gun; for (const l of G.hero.rig.arms) l.foot.visible = !carrier.visible; if (!carrier.visible) return; const g = GUNS[held], { torso, head, arms, body, x: wide, y: tall } = G.hero.rig, high = steady() || reload > 0; up += ((high ? 1 : 0) - up) * (1 - Math.exp(-dt * 12)); const u = up * up * (3 - 2 * up), pitch = clamp(cam.pitch - 0.1, -1, 0.9), a = (g.pistol ? -0.12 : -0.9) * u - 0.2 * (1 - u); body.rotation.x *= 1 - u;
	torso.rotation.y = a; arms.forEach((l, i) => { const x = i ? wide : -wide; l.position.set(x * Math.cos(a), tall, -x * Math.sin(a)); });
	// Aimed: along the view. Lowered: across the chest, or beside the leg for a pistol
	const r = reload > 0 ? 1 - reload / g.reload : 0, tilt = reload > 0 ? Math.sin(Math.min(1, r * 1.05) * Math.PI) : 0, bob = Math.sin(performance.now() / 900) * 0.004 * u + Math.min(1, speed / 6) * Math.sin(performance.now() / 95) * 0.008;
	const hi = g.pistol ? t1.set(-0.1, 1.06, 0.37) : t1.set(-0.235, 1.035, 0.25), lo = g.pistol ? V(-0.27, 0.74, 0.18) : V(-0.15, 0.86, 0.26), at = lo.lerp(hi, u); at.y += bob - Math.sin(pitch) * 0.12 * u; at.z -= kick * 0.012; carrier.position.copy(at);
	const y = (g.pistol ? -0.1 : 0.72) * (1 - u) + tilt * 0.35, p = (g.pistol ? 1.05 : 0.5) * (1 - u) + pitch * u - kick * rad * 1.6 - tilt * 0.28; carrier.rotation.set(0, 0, 0); carrier.quaternion.setFromEuler(new T.Euler(p, y, -tilt * 0.45, 'YXZ')).multiply(q1.setFromAxisAngle(t2.set(0, 1, 0), -Math.PI / 2)); carrier.scale.setScalar(g.pistol ? 1.32 : 1.12); carrier.updateMatrix();
	const out = r > 0.16 && r < 0.6; gun.clip.position.y = out ? -Math.sin((r - 0.16) / 0.44 * Math.PI) * 0.26 : 0; gun.clip.visible = !(r > 0.32 && r < 0.42); const swap = reload > 0 && r < 0.68, both = g.pistol && !swap; wrap.visible = both && u >= 0.5; cup.visible = !both; cup.position.copy(swap ? t1.copy(gun.magAt).add(gun.clip.position) : t1.copy(gun.fore).setX(Math.min(gun.fore.x, 0.175))); const grip = WRIST.fist.clone().applyMatrix4(carrier.matrix), left = (both ? WRIST.wrap.clone() : WRIST.cup.clone().add(cup.position)).applyMatrix4(carrier.matrix);
	reach(arms[0], 0, grip); if (g.pistol && u < 0.5) { arms[1].foot.visible = true; } else reach(arms[1], 1, left); head.rotation.x = pitch * 0.6 * u;
}
export function lower() { G.hero.rig.head.rotation.x = 0; }

// ---- Firing -----------------------------------------------------------------------------------
const METAL = [1, 0.78, 0.35], DUST = { town: [0.62, 0.6, 0.56], sand: [0.72, 0.6, 0.42], soil: [0.36, 0.27, 0.18], wood: [0.5, 0.34, 0.2], water: [0.85, 0.92, 0.95] };
function shootOnce(g)
{
	const a = ammo(held); --a[0]; cool = 60 / g.rate; ++debug.shots; G.hero.updateMatrixWorld(true); const m = gun.muzzle.clone().applyMatrix4(carrier.matrixWorld), camera = G.camera; hud();
	const wide = g.scope ? aimT > 0.82 ? 0.0002 : g.spread : g.spread * (1 - 0.72 * aimT) + bloom, moving = Math.min(1, Math.hypot(G.player().v[0], G.player().v[2]) / 7) * 0.01 * (1 - aimT * 0.5), s = Math.sqrt(Math.random()) * (wide + moving), w = Math.random() * 6.283, d = camera.getWorldDirection(V(0, 0, 0)); d.addScaledVector(t1.setFromMatrixColumn(camera.matrixWorld, 0), Math.cos(w) * s).addScaledVector(t2.setFromMatrixColumn(camera.matrixWorld, 1), Math.sin(w) * s).normalize();
	bloom = Math.min(0.03, bloom + g.kick * 0.0035); kick = Math.min(6, kick + g.kick); G.cam.pitch -= g.kick * rad * (0.38 - 0.1 * aimT); G.cam.yaw += (Math.random() - 0.5) * g.kick * rad * 0.35; G.shake(g.kick * 0.02);
	flash.visible = true; flashT = g.quiet ? 0 : 0.04; if (g.quiet) flash.visible = false; flash.rotation.x = Math.random() * 6; flash.scale.setScalar((g.scope ? 1.8 : g.dmg > 40 ? 1.4 : g.pistol ? 0.75 : 1) * (0.8 + Math.random() * 0.4)); if (!g.quiet) G.glare(m, d); FX.puff(m.x, m.y, m.z, d.x * 2, 0.5 + d.y, d.z * 2, 0.12, 0.5, g.quiet ? 0.12 : 0.25, [0.6, 0.6, 0.62]);
	A.play(`gun${held}`, g.quiet ? 0.55 : 1, { rate: 1 }); if (g.scope) A.play('slideAct', 0.55, { late: 0.55, rate: 0.85 }); eject(g.scope ? 0.6 : 0); G.scare(g.quiet ? 10 : 70); G.buzz(g.dmg > 40 ? 35 : 12);
	const far = 420, from = camera.position.clone().addScaledVector(d, G.cam.dist + 0.1); let h = P.shoot(from.x, from.y, from.z, d.x * far, d.y * far, d.z * far), t = h ? h.f * far : far; const sea = d.y < 0 && from.y > 0 ? -from.y / d.y : 1e9, plate = targets.map(o => [o, plateHit(o, from, d)]).filter(o => o[1] < Math.min(t, sea)).sort((x, y) => x[1] - y[1])[0];
	if (plate) t = plate[1]; const cop = G.police.aimAt(from, d); if (cop && cop[1] < Math.min(t, sea)) { const q = from.clone().addScaledVector(d, cop[1]); trace(m, q); G.shot(q.toArray()); debug.hits.push('police'); FX.burst(q.x, q.y, q.z, 5, [0.75, 0.75, 0.8], 1.5, 0.15); G.police.drop(cop[0]); G.police.raise(3, G.player().p); return; } const wet = !plate && sea < t; if (wet) t = sea; const at = from.clone().addScaledVector(d, Math.min(t, far)); trace(m, at); G.shot(at.toArray());
	debug.hits.push(plate ? 'target' : wet ? 'water' : h ? h.hit?.kind ?? 'world' : 'sky'); if (debug.hits.length > 60) debug.hits.shift(); if (plate) { strike(plate[0]); sparks(at, d, 5); return; } if (wet) { splash(at); return; } if (h) impact(g, h, at, d);
}
function splash(p) { for (let i = 0; i < 6; ++i) FX.puff(p.x, 0.05, p.z, (Math.random() - 0.5) * 0.8, 2 + Math.random() * 2.2, (Math.random() - 0.5) * 0.8, 0.2, 0.5, 0.5, DUST.water); A.play('puddle', 0.6, { p: p.toArray() }); }
function sparks(p, d, n) { for (let i = 0; i < n; ++i) FX.puff(p.x, p.y, p.z, -d.x * 3 + (Math.random() - 0.5) * 5, 1 + Math.random() * 3, -d.z * 3 + (Math.random() - 0.5) * 5, 0.035, 0.16 + Math.random() * 0.2, 1, METAL); }
function impact(g, h, at, d)
{
	const kind = h.hit?.kind, o = h.hit?.o, p = at.toArray(), n = V(...h.n), metal = /vehicle|traffic|metal|barrel|pole/.test(kind); if (n.dot(d) > 0) n.negate();
	if (metal) { sparks(at, d, 6); A.play(/vehicle|traffic/.test(kind) ? 'bump' : 'steel', 0.4, { p, rate: 1.7 }); if (Math.random() < 0.45) A.play('ricochet', 0.35, { p }); }
	else { const wood = /wood|crate/.test(kind), ground = !kind && Math.abs(at.y - heightAt(at.x, at.z)) < 0.3, c = wood ? DUST.wood : ground ? at.y < 6 ? DUST.sand : DUST.soil : DUST.town; for (let i = 0; i < 4; ++i) FX.puff(at.x, at.y, at.z, n.x * (1 + Math.random() * 1.4) + (Math.random() - 0.5), n.y * 1.8 + Math.random(), n.z * (1 + Math.random() * 1.4) + (Math.random() - 0.5), 0.1, 0.55, 0.55, c); A.play(wood ? 'wood' : ground ? 'dirt' : 'ricochet', wood ? 0.6 : 0.4, { p, rate: wood ? 1.5 : 1 }); }
	const power = Math.min(g.dmg, 60) * 0.35; if (o?.b && kind !== 'traffic') { o.quiet = 0.3; o.b.push(p, d.x * power, d.y * power + power * 0.15, d.z * power); } else if (kind === 'vehicle') { o.push(p, d.x * power * 4, d.y * power * 4, d.z * power * 4); o.health = Math.max(0, (o.health ?? 1) - g.dmg * 0.0016); if (G.police.cars.some(c => c.v === o)) G.police.raise(2, G.player().p); }
	if (kind === 'ball' || kind === 'cone') return; t1.copy(at).addScaledVector(n, 0.006); q1.setFromUnitVectors(V(0, 0, 1), n).multiply(new T.Quaternion().setFromAxisAngle(V(0, 0, 1), Math.random() * 6)); const size = 0.7 + Math.min(1, g.dmg / 60) * 0.7, holder = o?.mesh ?? o?.m;
	if (!holder) { holes.setMatrixAt(holeAt, m1.compose(t1, q1, t2.setScalar(size))); holes.instanceMatrix.needsUpdate = true; holeAt = (holeAt + 1) % holes.count; }
	else { const l = loose[looseAt]; looseAt = (looseAt + 1) % loose.length; holder.updateMatrixWorld(); m2.copy(holder.matrixWorld).invert().multiply(m1.compose(t1, q1, t2.setScalar(size * 0.7))).decompose(l.position, l.quaternion, l.scale); holder.add(l); }
}
export function trace(a, b) { const l = a.distanceTo(b); if (l < 6) return; const m = tracers.find(t => !t.visible); if (!m) return; const n = Math.min(l * 0.6, 26), k = Math.random() * (l - n) * 0.5; m.position.copy(a).lerp(b, (k + n / 2) / l); m.scale.set(1, 1, n); m.lookAt(b); m.visible = true; m.life = 0.035; }
function eject(late) { const s = shellState[shellAt], c = held; shellAt = (shellAt + 1) % shellState.length; const go = () => { if (held !== c) return; s.p.set(0, 0.07, 0.03).applyMatrix4(carrier.matrixWorld); s.v.copy(right).multiplyScalar(1.6 + Math.random()).add(t1.set(0, 1.8 + Math.random(), 0)); s.w = 14 + Math.random() * 14; s.t = 2.4; A.play('casing', 0.16, { late: 0.42 }); }; late ? setTimeout(go, late * 1000) : go(); }

// ---- Shooting range on the beach --------------------------------------------------------------
export const RANGE = { x: 120, z: 651 }; const SPOTS = [[108, 664], [116, 661], [124, 666], [132, 662], [111, 673], [120, 675], [129, 672], [137, 677], [104, 670]];
function buildRange()
{
	const make = i => { const b = new Builder().as('painted'); b.cyl(0.03, 0.03, 0.8, 0, 0.4, 0, 0x4a5257, 8).cyl(0.34, 0.34, 0.025, 0, 1.15, 0, 0xf4f1e6, 28, Math.PI / 2).cyl(0.24, 0.24, 0.027, 0, 1.15, -0.001, 0xd9412f, 28, Math.PI / 2).cyl(0.14, 0.14, 0.029, 0, 1.15, -0.002, 0xf4f1e6, 24, Math.PI / 2).cyl(0.06, 0.06, 0.031, 0, 1.15, -0.003, 0xd9412f, 18, Math.PI / 2); const m = mesh(make.g ??= b.build()), [x, z] = SPOTS[i]; m.position.set(x, groundAt(x, z), z); G.scene.add(m); return { m, up: true, a: 0, x, z, y: m.position.y + 1.15, d: Math.hypot(x - RANGE.x, z - RANGE.z) }; };
	SPOTS.forEach((_, i) => targets.push(make(i)));
}
// Distance along the ray to a standing plate
function plateHit(o, p, d) { if (!o.up || o.a > 0.5 || Math.abs(d.z) < 0.05) return 1e9; const t = (o.z - p.z) / d.z; if (t < 0) return 1e9; return Math.hypot(p.x + d.x * t - o.x, p.y + d.y * t - o.y) < 0.36 ? t : 1e9; }
function strike(o) { o.up = false; A.play('steel', 0.9, { p: [o.x, o.y, o.z], reach: 25 }); const m = G.state.mission; if (m?.type === 'range') { ++m.hits; m.pts += Math.round(10 + o.d); G.buzz(20); raise(1); } else setTimeout(() => { if (G.state.mission?.type !== 'range') o.up = true; }, 2500); }
function raise(n) { const l = targets.filter(o => !o.up && o.a > 0.6); for (; n > 0 && l.length; --n) { const o = l.splice(Math.floor(Math.random() * l.length), 1)[0]; setTimeout(() => { if (G.state.mission?.type === 'range') o.up = true; }, 220); } }
export function startRange()
{
	refill(); if (held === 'mao') equip('aco'); for (const o of targets) { o.up = false; o.a = 1; } G.state.mission = { type: 'range', left: 45, pts: 0, hits: 0 }; G.cam.yaw = 0; G.cam.pitch = 0.1; raise(3); G.toast('Treino de tiro', 'Derrube os alvos. Os mais longe valem mais.', 2600); A.sfx.go();
}
// Returns the result once it is over
export function range(dt, m, p) { m.left -= dt; G.goal(`Treino de tiro  ${Math.max(0, Math.ceil(m.left))} s`, `${m.hits} alvos, ${m.pts} pontos`); if (!m.over && (G.state.car || Math.hypot(p[0] - RANGE.x, p[2] - RANGE.z) > 45)) return { ok: false }; if (m.left <= 0) return { ok: true }; return null; }
export function resetRange() { for (const o of targets) o.up = true; }

// ---- The wheel --------------------------------------------------------------------------------
let pictures = {}; const NS = 'http://www.w3.org/2000/svg', el = (p, t, a) => { const e = document.createElementNS(NS, t); for (const k in a) e.setAttribute(k, a[k]); p.append(e); return e; }, slots = [];
const inSlot = s => Object.keys(GUNS).filter(id => GUNS[id].slot === s), chosen = s => G.save.slots[s] ?? inSlot(s)[0];
function buildWheel()
{
	const svg = $('ring'), at = (r, a) => [250 + r * Math.sin(a), 250 - r * Math.cos(a)].map(v => v.toFixed(1)).join(' ');
	for (let s = 0; s < 8; ++s)
	{
		const m = s * Math.PI / 4, a = m - Math.PI / 8 + 0.012, b = m + Math.PI / 8 - 0.012, g = el(svg, 'g', { class: 'slot', role: 'button', tabindex: 0 }); el(g, 'path', { d: `M${at(238, a)}A238 238 0 0 1 ${at(238, b)}L${at(140, b)}A140 140 0 0 0 ${at(140, a)}Z` }); const [x, y] = at(189, m).split(' ').map(Number); const img = el(g, 'image', { x: x - 66, y: y - 36, width: 132, height: 55 }), t = el(g, 'text', { x, y: y + 34 });
		slots.push({ g, img, t }); g.addEventListener('click', () => { const again = G.save.gun === chosen(s); if (!again) equip(chosen(s)); drawWheel(); if (inSlot(s).length < 2 || again) closeWheel(); }); g.addEventListener('keydown', e => { if (e.key === 'Enter') g.dispatchEvent(new Event('click')); });
	}
	bindButton(); $('prev').onclick = () => cycle(-1); $('next').onclick = () => cycle(1); $('useGun').onclick = closeWheel; $('wheel').addEventListener('click', e => { if (e.target === $('wheel')) closeWheel(); });
}
function cycle(n) { const l = inSlot(GUNS[held].slot); equip(l[(l.indexOf(held) + n + l.length) % l.length]); drawWheel(); }
function drawWheel()
{
	const g = GUNS[held], l = inSlot(g.slot); slots.forEach((o, s) => { const id = chosen(s); o.img.setAttribute('href', pictures[id]); o.g.setAttribute('aria-label', GUNS[id].name); o.g.classList.toggle('on', g.slot === s); const a = id === 'mao' ? null : ammo(id); o.t.textContent = a ? `${a[1]} / ${a[0]}` : ''; });
	text('gunName', g.name); text('gunAbout', g.about); $('prev').style.visibility = $('next').style.visibility = l.length > 1 ? '' : 'hidden'; text('gunCount', l.length > 1 ? `${l.indexOf(held) + 1} / ${l.length}` : '');
}
export function openWheel() { if (G.state.car) return; document.exitPointerLock?.(); G.state.wheel = true; drawWheel(); show('wheel', true); $('hud').classList.add('away'); A.sfx.tap(); }
export function closeWheel() { show('wheel', false); $('hud').classList.remove('away'); G.state.wheel = false; over = null; input.pressed.clear(); }
// The button opens the wheel at once. The finger may slide on to a weapon and let go there, or lift and tap one.
let finger = null, over = null;
function bindButton()
{
	const b = $('weapon'), under = e => { const s = document.elementFromPoint(e.clientX, e.clientY)?.closest?.('.slot'), i = slots.findIndex(o => o.g === s); return i < 0 ? null : i; };
	b.addEventListener('pointerdown', e => { finger = e.pointerId; openWheel(); e.preventDefault(); }); b.addEventListener('click', e => { if (e.detail === 0) openWheel(); });
	document.addEventListener('pointermove', e => { if (e.pointerId !== finger) return; const i = under(e); if (i === over) return; over = i; slots.forEach((o, k) => o.g.classList.toggle('over', k === i)); if (i !== null) { equip(chosen(i)); drawWheel(); } });
	const up = e => { if (e.pointerId !== finger) return; finger = null; slots.forEach(o => o.g.classList.remove('over')); if (over !== null) closeWheel(); }; document.addEventListener('pointerup', up); document.addEventListener('pointercancel', up);
}
export function paint(renderer) { pictures = icons(renderer); pictures.mao = 'data:image/svg+xml,' + encodeURIComponent('<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 132 55"><g fill="none" stroke="#fff" stroke-width="2.6" stroke-linejoin="round" stroke-linecap="round" transform="translate(42 4)"><path d="M8 26V13a4.500 4.500 0 0 1 9 0V9a4.500 4.500 0 0 1 9 0v1a4.500 4.500 0 0 1 9 0v3a4.200 4.200 0 0 1 8 1v16c0 9-6 15-16 15S12 42 9 35L4 28a4 4 0 0 1 6-5l7 6"/><path d="M17 12v10M26 11v11M35 13v9"/></g></svg>'); hud(); }
