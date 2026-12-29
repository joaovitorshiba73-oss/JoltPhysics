// Ilha Livre: game loop, player, vehicles, missions and interface.
import * as T from 'three';
import * as W from './world.js';
import * as P from './physics.js';
import * as S from './scene.js';
import * as M from './models.js';
import * as A from './audio.js';
import * as Post from './post.js';
import * as FX from './effects.js';
import * as Mirror from './reflection.js';
import * as Spray from './spray.js';
import * as Rain from './rain.js';
import { SPECS } from './specs.js';
import { load as loadCars } from './cars.js';
import * as Hud from './hud.js';
import * as Arms from './arms.js';
import * as Studio from './studio.js';
import * as Salon from './salon.js';
import * as BigMap from './bigmap.js';
import * as Bank from './bank.js';
import * as Police from './police.js';
import * as Heist from './heist.js';
import * as Friends from './friends.js';
import * as Net from './net.js';
import { makePerson, townLook, cadence, PLAYER, COP } from './people.js';
import { input, initInput, poll, settings as look } from './input.js';

const $ = id => document.getElementById(id), { heightAt, groundAt, clamp, lerp } = W;
const STEP = 1 / 60, DAY_SECONDS = 900, KEY = 'ilha-livre-1';
const show = (id, on) => { $(id).hidden = !on; };
const text = (id, v) => { const e = $(id); if (e.textContent !== v) e.textContent = v; };
const cash = v => `R$ ${Math.round(v).toLocaleString('pt-BR')}`;
const frames = () => new Promise(r => requestAnimationFrame(() => setTimeout(r, 0)));
const buzz = ms => { try { navigator.vibrate?.(ms); } catch { /* not available */ } };

// ---- Saved state ----------------------------------------------------------------------------
const save = { money: 0, motor: 0, nitro: 0, colors: {}, parts: {}, kites: [], best: {}, seen: [], jump: 0, deliveries: 0, hour: 9, pos: null, last: 'jipe', gfx: 1, fps: 1, clock: 0, rain: 1, sens: 1, steering: 0, km: {}, snd: true, radio: true, gun: 'mao', slots: {}, ammo: {}, range: 0, heists: 0, name: '' };
function loadSave()
{
	try { Object.assign(save, JSON.parse(localStorage.getItem(KEY) ?? '{}')); } catch { /* storage may be blocked */ }
	const h = window.claude?.hot?.data?.save; if (h) Object.assign(save, h);
}
function store()
{
	save.hour = S.env.hour; if (state.playing) save.pos = state.car ? [state.car.p[0] + 2.5, 0, state.car.p[2]] : [...player.p];
	try { localStorage.setItem(KEY, JSON.stringify(save)); } catch { /* storage may be blocked */ }
}

// ---- World state ----------------------------------------------------------------------------
const state = { playing: false, paused: true, car: null, mission: null, waypoint: null, air: 0, nitro: 1, near: null, shopCar: null, call: 0 };
const cam = { yaw: Math.PI, pitch: 0.28, dist: 5, idle: 9, pos: new T.Vector3(), look: new T.Vector3() };
let renderer, camera, player, hero, phase = 0, headlight, marker, checkpoint, arrow;
const lamps = [], vehicles = [], props = [], traffic = [], people = [], kiteMeshes = [];

function addVehicle(type, x, z, r)
{
	const spec = SPECS[type], v = new P.Vehicle(spec, [x, groundAt(x, z) - M.carGround(type) + 0.15, z], r);
	v.type = type; v.mesh = M.makeCar(type, colorOf(type), PLAYER); v.mesh.driver.visible = false; S.scene.add(v.mesh); v.park(); P.tag(v.body, { kind: 'vehicle', o: v }); vehicles.push(v); outfit(v);
	return v;
}

function populate()
{
	const flat = [0, 0, 0, 1];
	P.addTerrain();
	for (const b of W.buildings) if (!b.bank) P.addStatic(P.boxShape(b.w / 2, b.h / 2, b.d / 2), [b.x, b.y + b.h / 2, b.z], P.yaw(b.r));
	for (const b of W.buildings) if (b.shop && b.face) { const top = b.h > 9 ? b.h : 2.6; P.addStatic(P.boxShape(b.w / 2, (top - 1.98) / 2, 0.66), [b.x, b.y + (top + 1.98) / 2, b.z + b.face * (b.d / 2 + 0.64)]); }	// Awnings and balconies, also keeps the camera out
	for (const t of W.trees) P.tag(P.addStatic(P.cylinderShape(2, 0.26), [t.x, t.y + 2, t.z]), { kind: 'wood' });
	for (let a = 0; a < 4; ++a) for (let b = 0; b < 4; ++b) P.addStatic(P.boxShape(W.SLAB[0], 0.3, W.SLAB[1]), [W.TOWN.x + (a - 1.5) * 70, W.PAVE_Y - 0.3, W.TOWN.z + (b - 1.5) * 65], flat, { friction: 1 });
	W.lamps.forEach(([x, z], i) => lamps.push({ x, z, i, body: P.tag(P.addStatic(P.cylinderShape(2.7, 0.12), [x, W.PAVE_Y + 2.7, z]), { kind: 'metal' }) }));
	for (const [x, z, h] of W.poles) P.addStatic(P.cylinderShape((h ?? 8.6) / 2, h ? 0.08 : 0.17), [x, W.PAVE_Y + (h ?? 8.6) / 2, z]);
	for (const r of W.ramps) P.addStatic(P.boxShape(r.w / 2, 0.175, r.l / 2), r.pos, r.quat, { friction: 0.9 });
	const L = W.LIGHTHOUSE; P.addStatic(P.cylinderShape(10, 2.5), [L.x, heightAt(L.x, L.z) + 10, L.z]);
	for (const [x, z] of W.TURBINES) P.addStatic(P.cylinderShape(12, 0.9), [x, heightAt(x, z) + 12, z]);
	P.addStatic(P.boxShape(1.5, 1, 1.5), [W.TOWN.x - 35, W.TOWN.h, W.TOWN.z - 17.5]);
	P.addStatic(P.boxShape(2.5, 0.125, 35), [225, 2.6, 700.5]);
	P.addStatic(P.boxShape(1.1, 1.2, 6), [W.AIRFIELD.x + 28, W.AIRFIELD.h + 1.4, W.AIRFIELD.z - 40]);
	for (const x of [-20, 95, 170]) P.addStatic(P.boxShape(2.5, 1.3, 2), [x, heightAt(x, 646) + 1.3, 646]);
	const D = W.landmarks[7]; P.addStatic(P.boxShape(4, 0.15, 3), [D.x, heightAt(D.x, D.z) + 1, D.z]);
	const N = W.landmarks[6]; P.addStatic(P.boxShape(1, 14, 1), [N.x, heightAt(N.x, N.z) + 14, N.z]);

	const kinds = { crate: [M.crateGeometry(), P.boxShape(0.5, 0.5, 0.5), 25, 0.5], barrel: [M.barrelGeometry(), P.cylinderShape(0.5, 0.36), 30, 0.5], cone: [M.coneGeometry(), P.boxShape(0.2, 0.35, 0.2), 4, 0.35], ball: [M.ballGeometry(), P.sphereShape(0.45), 2, 0.45] };
	const prop = (kind, x, z, dy = 0) =>
	{
		const [g, shape, mass, h] = kinds[kind], m = M.mesh(g), b = P.addDynamic(shape, [x, groundAt(x, z) + h + dy, z], flat, { mass, restitution: kind === 'ball' ? 0.75 : 0.1, friction: 0.6, angularDamping: 0.3, linearDamping: kind === 'ball' ? 0.25 : 0.05 });
		S.scene.add(m); const o = { b, m, kind }; props.push(o); P.tag(b.body, { kind, o });
	};
	for (let i = 0; i < 10; ++i) prop('cone', W.AIRFIELD.x + (i % 2 ? 6 : -6), W.AIRFIELD.z - 110 + i * 9);
	for (let y = 0; y < 3; ++y) for (let i = 0; i < 4 - y; ++i) prop('crate', W.AIRFIELD.x - 1.7 + i * 1.08 + y * 0.54, W.AIRFIELD.z + 150, y * 1.01);
	for (let i = 0; i < 6; ++i) prop('barrel', W.AIRFIELD.x - 14 + (i % 3) * 0.85, W.AIRFIELD.z + Math.floor(i / 3) * 0.85);
	for (const [x, z] of [[40, 656], [75, 660], [23, 492]]) prop('ball', x, z);
	for (const [x, z] of [[W.DELIVERY.x + 5, W.DELIVERY.z - 1], [W.DELIVERY.x + 6.2, W.DELIVERY.z - 1], [-60, -640], [-57, -642]]) prop('crate', x, z);

	for (const s of W.spawns)
	{
		let { x, z, r } = s; const y = heightAt(x, z);
		if ([[2, 0], [-2, 0], [0, 2], [0, -2]].some(([a, b]) => Math.abs(heightAt(x + a, z + b) - y) > 0.7)) { const [rx, rz, a] = nearestRoad(x, z); r = a; x = rx - Math.cos(a) * 6; z = rz + Math.sin(a) * 6; }	// Too steep to park: use the roadside
		addVehicle(s.type, x, z, r);
	}
	W.kites.forEach((k, i) => { const m = M.mesh(kiteMeshes.geo ??= M.kiteGeometry()); m.position.set(k.x, k.y, k.z); m.visible = !save.kites.includes(i); S.scene.add(m); kiteMeshes.push(m); });

	const ring = W.roads[0].p, n = ring.length - 1, types = ['farol', 'perua', 'pulga', 'serrano', 'besouro', 'picape', 'faisca', 'trovao'], colors = [0xb9bec2, 0xd98a3c, 0xc8371e, 0xe8e6e0, 0xf2c14e, 0x3b6ea5, 0x1f8a5b, 0x23272a];
	types.forEach((type, i) =>
	{
		const s = SPECS[type], b = P.addKinematic(P.boxShape(s.box.w / 2, -M.carGround(type) - 0.03, s.box.l / 2 + 0.2), [ring[i * 9][0], 60 + i, ring[i * 9][1]], flat, { mass: s.mass, friction: 0.55, angularDamping: 0.4 }), m = M.makeCar(type, colors[i], townLook(i * 2 + 1));
		S.scene.add(m); P.tag(b.body, { kind: 'traffic', o: { b, m } }); traffic.push({ id: i, b, m, type, ground: M.carGround(type), s: n / types.length * i, dir: i % 2 ? 1 : -1, v: 0, max: 11 + i % 3 });
	});
	const R = W.rng(12);
	for (let i = 0; i < 20; ++i)
	{
		const cop = i > 15, b = cop ? [5, 7, 9, 14][i - 16] : i, look = cop ? COP : townLook(i), m = makePerson(look); if (look.size) m.scale.set(look.size[0], look.size[1], look.size[0]); S.scene.add(m); people.push({ m, cop, cx: W.TOWN.x + (b % 4 - 1.5) * 70, cz: W.TOWN.z + (Math.floor(b / 4) - 1.5) * 65, t: R(), dir: R() < 0.5 ? 1 : -1, v: 1.1 + R() * 0.7, off: 0, ph: R() * 6 });
	}
	props.push(Bank.solids()); P.optimize();
}

// ---- Interface helpers ----------------------------------------------------------------------
let toastTimer;
function toast(title, sub = '', ms = 2600) { const t = $('toast'); t.textContent = title; if (sub) { const s = document.createElement('small'); s.textContent = sub; t.append(s); } t.classList.add('on'); clearTimeout(toastTimer); toastTimer = setTimeout(() => t.classList.remove('on'), ms); }
function goal(title, sub = '') { show('goal', !!title); if (title) { text('goalText', title); text('goalSub', sub); } }
function earn(v) { save.money += v; text('money', cash(save.money)); store(); }
const time = s => `${Math.floor(s / 60)}:${(s % 60).toFixed(1).padStart(4, '0')}`;
const focusPos = () => state.car ? state.car.p : player.p;

// ---- Missions -------------------------------------------------------------------------------
const TARGETS = [['a vila de Serra Alta', W.VILLAGE.x - 2, W.VILLAGE.z + 9], ['o farol', W.LIGHTHOUSE.x - 9, W.LIGHTHOUSE.z + 8], ['o aeródromo', W.AIRFIELD.x - 12, W.AIRFIELD.z + 36], ['a Praia do Norte', -60, -592], ['o mirante', 497, -318], ['a pousada na orla', 165, 622], ['a praça da igreja', 25, 497], ['a usina eólica', 302, 100]];

function startDelivery()
{
	const options = TARGETS.filter(t => t[0] !== state.lastTarget), t = options[Math.floor(Math.random() * options.length)], d = Math.hypot(t[1] - W.DELIVERY.x, t[2] - W.DELIVERY.z);
	state.lastTarget = t[0];
	state.mission = { type: 'delivery', name: t[0], x: t[1], z: t[2], left: 30 + d / 8, pay: Math.round((60 + d * 0.32) / 10) * 10 };
	toast('Entrega aceita', `Leve o pacote para ${t[0]}. Vale ${cash(state.mission.pay)}.`, 3500); A.sfx.pick();
}
function startRace(r)
{
	const v = state.car, a = Math.atan2(r.dir[0], r.dir[1]), [x, z] = r.start;
	v.teleport([x, heightAt(x, z) - M.carGround(v.type) + 0.1, z], P.yaw(a)); cam.yaw = a; cam.idle = 9;
	state.mission = { type: 'race', r, i: 0, t: 0, wait: 3.2, last: 4 };
}
function endMission(ok, title, sub) { state.mission = null; goal(null); toast(title, sub, 4000); ok ? A.sfx.win() : A.sfx.fail(); buzz(ok ? 60 : 30); store(); }

function updateMission(dt)
{
	let target = Heist.update(dt); const m = state.mission, p = focusPos();
	if (m?.type === 'delivery')
	{
		m.left -= dt; const d = Math.hypot(m.x - p[0], m.z - p[2]); target = [m.x, m.z];
		goal(`Entrega para ${m.name}`, `${Math.max(0, Math.ceil(m.left))} s, faltam ${Math.round(d)} m`);
		if (d < 5) { const bonus = Math.round(m.left * 2); earn(m.pay + bonus); ++save.deliveries; endMission(true, `Entregue: ${cash(m.pay + bonus)}`, `${cash(bonus)} pela rapidez`); }
		else if (m.left <= 0) endMission(false, 'O tempo acabou', 'Volte ao posto de entregas para tentar outra.');
	}
	else if (m?.type === 'range')
	{
		const r = Arms.range(dt, m, p); if (r) { Arms.resetRange(); if (!r.ok) endMission(false, 'Treino encerrado', 'Você saiu do estande.'); else { const best = m.pts > (save.range ?? 0); if (best) save.range = m.pts; earn(m.pts); endMission(true, `${m.hits} alvos derrubados`, `${best && m.pts ? 'Novo recorde. ' : ''}Você ganhou ${cash(m.pts)}.`); } }
	}
	else if (m?.type === 'race')
	{
		if (!state.car) { endMission(false, 'Corrida cancelada', 'Você saiu do carro.'); return; }
		if (m.wait > 0)
		{
			m.wait -= dt; const n = Math.ceil(m.wait); if (n !== m.last) { m.last = n; text('count', n > 0 ? String(n) : ''); A.sfx.go(); }
			if (m.wait <= 0) { toast('Valendo!', '', 900); text('count', ''); }
		}
		else m.t += dt;
		const [x, z] = m.r.points[m.i]; target = [x, z];
		const medal = m.t < m.r.gold ? ['ouro', m.r.gold] : m.t < m.r.silver ? ['prata', m.r.silver] : m.t < m.r.bronze ? ['bronze', m.r.bronze] : null;
		goal(`${m.r.name}  ${time(m.t)}`, `Ponto ${m.i + 1} de ${m.r.points.length}${medal ? `, ${medal[0]} até ${time(medal[1])}` : ''}`);
		if (Math.hypot(x - p[0], z - p[2]) < 9)
		{
			if (++m.i < m.r.points.length) { A.sfx.check(); buzz(15); }
			else
			{
				const old = save.best[m.r.id], pay = !medal ? 50 : m.r.prize * { ouro: 1, prata: 0.6, bronze: 0.35 }[medal[0]] * (old ? 0.5 : 1);
				save.best[m.r.id] = Math.min(old ?? 1e9, m.t); earn(pay);
				endMission(true, medal ? `Medalha de ${medal[0]}` : 'Chegada', `${time(m.t)}${old && m.t < old ? ', novo recorde' : ''}. Você ganhou ${cash(pay)}.`);
			}
		}
	}
	else if (!m && state.waypoint)
	{
		const w = state.waypoint, d = Math.hypot(w[0] - p[0], w[1] - p[2]); target = w; goal('Destino marcado', `${Math.round(d)} m`);
		if (d < 12) { state.waypoint = null; goal(null); toast('Você chegou'); }
	}
	state.target = target;
	checkpoint.visible = !!target;
	if (target)
	{
		checkpoint.position.set(target[0], groundAt(target[0], target[1]) + 0.02, target[1]); checkpoint.scale.setScalar(m?.type === 'race' ? 1.5 : 1);
		arrow.position.set(target[0], checkpoint.position.y + 6 + Math.sin(performance.now() / 300) * 0.5, target[1]); arrow.rotation.y += dt * 2;
	}
	arrow.visible = !!target;
}

// Things the action button can do at the current position
const spots = [];
function buildSpots()
{
	spots.push({ x: W.DELIVERY.x, z: W.DELIVERY.z, r: 5, icon: 'box', name: 'Entregas', label: 'Pegar uma entrega', color: 0xffd23f, run: startDelivery });
	spots.push({ x: W.GARAGE.x, z: W.GARAGE.z, r: 6, icon: 'wrench', name: 'Oficina', label: 'Entrar na oficina', color: 0xff5a3c, car: true, need: 'Traga um carro para a oficina', run: openShop });
	for (const r of W.races) spots.push({ x: r.start[0], z: r.start[1], r: 7, icon: 'flag', name: r.name, label: `Correr: ${r.name}`, color: 0x20c5bd, car: true, need: `${r.name}: venha de carro`, run: () => startRace(r) });
	spots.push({ x: Arms.RANGE.x, z: Arms.RANGE.z, r: 4, icon: 'aim', name: 'Treino de tiro', label: 'Treino de tiro', color: 0xffffff, foot: true, need: 'Desça para treinar tiro', run: Arms.startRange }, Heist.spot);
	const g = new T.CylinderGeometry(1, 1, 1.6, 32, 1, true).translate(0, 0.8, 0), fade = new Float32Array(g.attributes.position.count * 4);
	for (let i = 0; i < fade.length / 4; ++i) fade.set([1, 1, 1, g.attributes.position.getY(i) < 0.1 ? 0.8 : 0], i * 4);
	g.setAttribute('color', new T.BufferAttribute(fade, 4));
	const mat = c => new T.MeshBasicMaterial({ color: c, vertexColors: true, transparent: true, side: T.DoubleSide, depthWrite: false, toneMapped: false });
	for (const s of spots) { s.m = new T.Mesh(g, mat(s.color)); s.m.position.set(s.x, groundAt(s.x, s.z) + (s === Heist.spot ? 0.05 : 0.02), s.z); s.m.scale.set(3, 1.4, 3); s.m.renderOrder = 2; S.scene.add(s.m); }
	checkpoint = new T.Mesh(g, mat(0xffe25a)); checkpoint.geometry = g.clone().scale(5, 9, 5); checkpoint.renderOrder = 2;
	arrow = new T.Mesh(new T.ConeGeometry(1, 2, 4).rotateX(Math.PI), new T.MeshBasicMaterial({ color: 0xff5a3c, toneMapped: false, fog: false })); S.scene.add(checkpoint, arrow);
}

function updateSpots()
{
	const p = focusPos(), busy = !!state.mission; state.near = null;
	for (const s of spots) { s.m.visible = !busy; if (!busy && Math.hypot(s.x - p[0], s.z - p[2]) < s.r) state.near = s; } if (busy) state.near = Heist.near(p);
	const n = state.near, b = $('action'), ok = n && (!n.car || state.car) && (!n.foot || !state.car);
	show('action', !!n || !!state.mission); b.disabled = !!n && !ok;
	text('action', n ? ok ? n.label : n.need : 'Desistir');
	if (!state.car) { const v = nearestVehicle(4.2); show('enter', !!v); }
}
const nearestVehicle = max => { let best = null, bd = max; for (const v of vehicles) { const d = Math.hypot(v.p[0] - player.p[0], v.p[1] - player.p[1], v.p[2] - player.p[2]); if (d < bd) { bd = d; best = v; } } return best; };

// ---- Garage ---------------------------------------------------------------------------------
const MOTOR = [1, 1.18, 1.38, 1.62], colorOf = type => save.colors[type] ?? Studio.SHOWN[type]?.color ?? SPECS[type].color;
const torque = () => MOTOR[save.motor];
// Puts the bought parts on a car, for the eye and for the physics
function outfit(v) { const on = Studio.fitOf(save, v.type); v.mesh.fit?.(on); if (v.spec.moto) return; v.spec = Studio.specOf(v.type, on); v.surface.fill(-1); }
const shop = {
	save, repaired: false, renderer: () => renderer, sound: name => { if (name === 'fit') { A.play('ratchet', 0.5); buzz(25); } else A.sfx.tap(); },
	changed(v, id) { vehicles.filter(k => k.type === v.type).forEach(k => { k.mesh.paint.color.set(colorOf(k.type)); outfit(k); }); if (id === 'motor') v.setTuning(torque()); if (id === 'nitro') state.nitro = 1; earn(0); store(); },
	driving: () => state.car, garage: () => openCars(), bring: type => callCar(type),
	done(v) { S.setTime(S.env.hour); outfit(v); show('hud', true); $('nitro').classList.toggle('off', !save.nitro); state.paused = false; input.pressed.clear(); },
};
function openShop() { if (!state.car) return; state.paused = true; state.shopCar = state.car; shop.repaired = (state.car.health ?? 1) < 0.99; state.car.health = 1; show('hud', false); Studio.enter(renderer, state.car); if (shop.repaired) A.play('ratchet', 0.5); }

// ---- Vehicles -------------------------------------------------------------------------------
function enter(v) { if (state.car) state.car.mesh.driver.visible = false; state.car = v; v.mesh.driver.visible = true; save.last = v.type; v.setTuning(torque()); hero.visible = false; document.body.classList.add('driving'); look.arrows = !+save.steering; show('speed', true); show('rings', true); $('nitro').classList.toggle('off', !save.nitro); cam.idle = 9; toast(SPECS[v.type].name, SPECS[v.type].about, 2200); A.engineOn(v.type); }
function exit()
{
	const v = state.car; if (Math.abs(v.forwardSpeed()) > 6) { toast('Pare antes de sair', '', 1200); return; }
	const [x, y, z, w] = v.q, rx = 1 - 2 * (y * y + z * z), rz = 2 * (x * z - w * y); let side = 1.9;
	if (P.castRay(v.p[0], v.p[1] + 0.4, v.p[2], rx * 2.6, 0, rz * 2.6) < 1) side = -1.9;
	const px = v.p[0] + rx * side, pz = v.p[2] + rz * side;
	v.park(); v.mesh.driver.visible = false; state.car = null; A.engineOff(v.type); player.setPosition([px, Math.max(groundAt(px, pz), v.p[1] - 1) + 0.25, pz]); hero.visible = true; hero.rotation.y = cam.yaw;
	document.body.classList.remove('driving'); look.arrows = false; show('speed', false); show('rings', false);
}
function nearestRoad(x, z)
{
	let best = null, bd = 1e9;
	for (const { p } of W.roads) for (let i = 1; i < p.length; ++i) { const d = Math.hypot(p[i][0] - x, p[i][1] - z); if (d < bd) { bd = d; best = [p[i][0], p[i][1], Math.atan2(p[i][0] - p[i - 1][0], p[i][1] - p[i - 1][1])]; } }
	return best;
}
function placeCar(v, x, z) { const [rx, rz, a] = nearestRoad(x, z); v.teleport([rx, heightAt(rx, rz) - M.carGround(v.type) + 0.3, rz], P.yaw(a)); if (state.car === v) { cam.yaw = a; cam.idle = 9; } }
// The garage. Choosing one while driving parks the current one and puts the player in the new one.
function openCars()
{
	if (state.mission?.type === 'race') { unstuck(); return; } state.paused = true; show('hud', false); Salon.enter(renderer, Object.keys(SPECS).map(t => vehicles.find(o => o.type === t)).filter(Boolean), state.car?.type ?? save.last);
}
function callCar(type)
{
	if (state.car)
	{
		const old = state.car, v = vehicles.find(o => o.type === type); if (!v || v === old) { unstuck(); return; } const [x, , z] = old.p, [rx, rz, a] = nearestRoad(x, z); old.park(); A.engineOff(old.type); placeCar(v, x, z);
		if (Math.hypot(rx - x, rz - z) < 9) old.teleport([rx + Math.cos(a) * 7, groundAt(rx + Math.cos(a) * 7, rz - Math.sin(a) * 7) - M.carGround(old.type) + 0.3, rz - Math.sin(a) * 7], P.yaw(a)); enter(v); cam.yaw = P.heading(v.q); return;
	}
	const v = vehicles.find(o => o.type === type) ?? vehicles[0]; v.health = 1; placeCar(v, player.p[0] + 3, player.p[2]); v.park();
	const d = Math.hypot(v.p[0] - player.p[0], v.p[2] - player.p[2]); toast(`${SPECS[v.type].name} chegou`, d > 25 ? `Está na estrada, a ${Math.round(d)} m` : '', 2200);
	if (d > 25 && !state.mission) state.waypoint = [v.p[0], v.p[2]];
}
// Caught: the loot is gone and the player starts again at the church square
function busted()
{
	const m = state.mission; if (m?.type === 'heist') Heist.lose(); else if (m) { text('count', ''); endMission(false, 'Missão encerrada', ''); } if (state.car) { state.car.setVelocity(0, 0, 0); state.car.read(); exit(); } const [x, z] = [26, 492]; player.setPosition([x, groundAt(x, z) + 0.2, z]); cam.yaw = 0; cam.idle = 0; hero.rotation.y = 0;
	toast('Preso!', m?.type === 'heist' ? 'A polícia ficou com o dinheiro do banco.' : 'Você foi solto na praça da igreja.', 4500); A.sfx.fail(); buzz(120); store();
}
function visit([x, y, z]) { if (state.car) placeCar(state.car, x + 6, z + 6); else player.setPosition([x + 1.5, Math.max(groundAt(x + 1.5, z + 1.5), Math.min(y, groundAt(x, z) + 1)) + 0.3, z + 1.5]); pause(false); }
// What the others get to know about this player
function report()
{
	const v = state.car, m = state.mission; if (v) return { p: v.p, q: v.q, speed: v.forwardSpeed(), bits: m?.type === 'heist' && m.loot ? 8 : 0, car: v.type, color: colorOf(v.type), fit: Studio.fitOf(save, v.type), gun: save.gun, pitch: 0, steer: input.x };
	return { p: player.p, q: P.yaw(hero.rotation.y), speed: Math.hypot(player.v[0], player.v[2]), bits: (!player.ground && !player.swimming ? 1 : 0) | (player.swimming ? 2 : 0) | (Arms.steady() ? 4 : 0) | (m?.type === 'heist' && m.loot ? 8 : 0), gun: save.gun, pitch: -cam.pitch, steer: 0 };
}
function unstuck() { if (state.car) placeCar(state.car, state.car.p[0], state.car.p[2]); else { const [x, z] = nearestRoad(player.p[0], player.p[2]); player.setPosition([x, heightAt(x, z) + 0.3, z]); } }

// ---- Simulation -----------------------------------------------------------------------------
const qe = new T.Euler(0, 0, 0, 'YXZ'), qq = new T.Quaternion();
let lastSpeed = 0;
function simulate(dt)
{
	const v = state.car, waiting = state.mission?.type === 'race' && state.mission.wait > 0; state.waiting = waiting;
	if (v)
	{
		A.horn(!!input.horn, v.type); let gas = input.gas - input.brake; if (waiting || state.wet > 0) gas = 0;
		for (let i = 0; i < v.wheelState.length; ++i) { const w = v.wheelState[i]; if (w.contact) v.setSurface(i, W.surfaceAt(w.p[0], w.p[2])); }
		v.resist(dt); hitLamps(v);
		v.drive(gas, input.x, input.hand || waiting, dt);
		const boost = input.nitro && save.nitro && state.nitro > 0 && !waiting && v.grounded();
		if (boost) { const [x, y, z, w] = v.q, f = SPECS[v.type].mass * (save.nitro > 1 ? 11 : 8) * dt; v.impulse(2 * (x * z + w * y) * f, 2 * (y * z - w * x) * f, (1 - 2 * (x * x + y * y)) * f); state.nitro = Math.max(0, state.nitro - dt / (save.nitro > 1 ? 4 : 2.5)); }
		else state.nitro = Math.min(1, state.nitro + dt / 14);
		state.boost = boost;
	}
	else
	{
		const c = Math.cos(cam.yaw), s = Math.sin(cam.yaw), speed = (player.swimming ? 3.2 : input.run ? 8.5 : 6.8) * Arms.slow();
		const jump = input.pressed.delete('jump') ? 7.6 : 0;
		player.save(); player.step((s * input.y - c * input.x) * speed, (c * input.y + s * input.x) * speed, jump, dt);
		const r = Math.hypot(player.p[0], player.p[2]); if (r > 985) player.setPosition([player.p[0] * 984 / r, player.p[1], player.p[2] * 984 / r]);
	}
	moveTraffic(dt); trafficSpray(dt); Police.step(dt, focusPos(), v, v ? v.velocity() : player.v, camera.position); Friends.step(dt);
	for (const p of props) if (p.b.p[1] < 0.6 && p.b.body.IsActive()) p.b.float(p.lift ?? 1.6, dt);
	for (const o of vehicles) if (o.p[1] < 0.3 && o.body.IsActive()) o.float(0.92, dt);
	P.step(dt); knocks();
	if (v)
	{
		v.readWheels(true); wheelEffects(v, dt); rattle(v, dt);
		if (v.grounded()) { if (state.air > 0.25) A.play('bump', Math.min(1.3, 0.35 + state.air), { p: v.p, rate: 0.85 }); if (state.air > 0.9) landed(state.air); state.air = 0; } else state.air += dt;
		const sp = Math.hypot(...v.velocity()), hit = lastSpeed - sp; if (hit > 3.5) { FX.burst(v.p[0], v.p[1], v.p[2], Math.min(14, hit * 1.5), [0.55, 0.5, 0.45], 2.5); state.shake = Math.min(0.5, hit * 0.035); A.crash(hit, v.p); v.health = Math.max(0, (v.health ?? 1) - clamp((hit - 3) * 0.025, 0, 0.35)); buzz(Math.min(80, hit * 8)); } lastSpeed = sp;
		state.flip = v.upY() < 0.35 && sp < 2.5 ? (state.flip ?? 0) + dt : 0;
		if (state.flip > 1.6) { placeCar(v, v.p[0], v.p[2]); state.flip = state.air = 0; toast(SPECS[v.type].moto ? 'Moto de pé' : 'Carro desvirado', '', 1500); }
		if (v.p[1] < -0.35) { if (!state.wet) FX.burst(v.p[0], 0.2, v.p[2], 16, [0.9, 0.95, 1], 4, 0.6), A.play('splash', 1, { p: v.p }); state.wet = (state.wet || 0) + dt; } else state.wet = 0;
		if (state.wet > 2.6) { state.wet = 0; placeCar(v, v.p[0], v.p[2]); toast(`${SPECS[v.type].moto ? 'Moto resgatada' : 'Carro resgatado'} do mar`, '', 2000); state.air = 0; }
	}
}
// Street lamps snap off when a car hits them fast enough
function hitLamps(v)
{
	const [vx, , vz] = v.velocity(), s = Math.hypot(vx, vz); if (s < 6) return;
	for (const l of lamps)
	{
		if (!l.body) continue; const dx = l.x - v.p[0], dz = l.z - v.p[2], a = (dx * vx + dz * vz) / s, b = Math.abs(dx * vz - dz * vx) / s;
		if (a < 0 || a > SPECS[v.type].box.l / 2 + 0.25 + s * STEP * 2 || b > (SPECS[v.type].moto ? 0.4 : 1.15)) continue;
		P.removeStatic(l.body); l.body = null; const o = S.breakLamp(l.i), t = P.addDynamic(P.cylinderShape(2.7, 0.1), o.pos, o.quat, { mass: 70, friction: 0.6, angularDamping: 0.2 });
		t.impulse(vx * 25, 90, vz * 25); { const k = { b: t, m: o.mesh, lift: 0.7, kind: 'pole' }; props.push(k); P.tag(t.body, { kind: 'pole', o: k }); } FX.burst(l.x, W.PAVE_Y + 0.4, l.z, 10, [1, 0.85, 0.5], 3, 0.15); A.play('pole', 0.8, { p: [l.x, 8, l.z] }); A.play('glass', 0.3, { p: [l.x, 11, l.z], late: 0.05 });
	}
}
const DUST = [[0.8, 0.8, 0.82], [0.75, 0.72, 0.66], [0.5, 0.42, 0.28], [0.86, 0.74, 0.52]];
let dustClock = 0;
function wheelEffects(v, dt)
{
	const [vx, vy, vz] = v.velocity(), [x, y, z, w] = v.q, fx = 2 * (x * z + w * y), fz = 1 - 2 * (x * x + y * y), forward = v.forwardSpeed(), side = Math.abs(vx * fz - vz * fx), speed = Math.hypot(vx, vz); dustClock += dt; state.slip = state.slide = 0;
	v.wheelState.forEach((o, i) =>
	{
		const kind = v.surface[i], slip = o.contact ? Math.max(side - 1.6, Math.abs(o.speed - forward) - 2.2, input.hand && i >= v.front ? speed - 2 : 0) : 0, hard = kind < 2; if (hard) state.slip = Math.max(state.slip, clamp(slip / 6, 0, 1)); else state.slide = Math.max(state.slide, clamp(slip / 7, 0, 1));
		if (slip > 0.4 && speed > 1.5) FX.mark(i, o.p, [vz / speed, -vx / speed], Math.min(hard ? 0.6 : 0.4, slip * 0.14), hard ? [0.01, 0.01, 0.012] : [0.09, 0.06, 0.03]); else FX.mark(i, null);
		if (dustClock > 0.035 && o.contact && (hard ? slip > 2 : speed > 5 || slip > 1.5)) FX.puff(o.p[0], o.p[1] + 0.15, o.p[2], vx * 0.18 + Math.random() - 0.5, 0.6 + Math.random() * 0.6, vz * 0.18 + Math.random() - 0.5, hard ? 0.4 : 0.5, hard ? 0.9 : 1.2, hard ? Math.min(0.1, slip * 0.02) : Math.min(0.34, 0.06 + speed * 0.012 + slip * 0.03), DUST[Math.max(0, kind)]);
	});
	if (dustClock > 0.035) dustClock = 0;
	if ((sprayClock += dt) > 0.016) { sprayClock = 0; v.wheelState.forEach((o, i) => { if (o.contact && v.surface[i] === 0 && speed > 2.5) Spray.emit(o.p[0], o.p[1], o.p[2], vx, vz, clamp(speed / 14, 0.15, 1) * (i < v.front ? 0.5 : 1) * (0.5 + 0.5 * S.puddleAt(o.p[0], o.p[2]))); }); }
}
let sprayClock = 0, wakeClock = 0;
// The same behind traffic close by, only weaker
function trafficSpray(dt)
{
	if ((wakeClock += dt) < 0.05) return; wakeClock = 0; const me = focusPos();
	for (const c of traffic)
	{
		if (c.x === undefined || c.crash > 0 || c.v < 3 || Math.hypot(c.x - me[0], c.z - me[2]) > 42) continue;
		const [x, y, z, w] = c.b.q, hx = 2 * (x * z + w * y), hz = 1 - 2 * (x * x + y * y), s = SPECS[c.type];
		for (const k of [-1, 1]) { const px = c.x + hx * s.axle[1] + hz * k * s.track / 2, pz = c.z + hz * s.axle[1] - hx * k * s.track / 2; Spray.emit(px, heightAt(px, pz), pz, hx * c.v, hz * c.v, 0.16 + 0.24 * S.puddleAt(px, pz)); }
	}
}
// ---- What can be heard ----------------------------------------------------------------------
const PIPES = { raio: [[0, -0.02, -2.32]], moto: [[0.17, -0.3, -0.75]] }, KNOCK = { crate: 'wood', barrel: 'drum', cone: 'cone', ball: 'ball', pole: 'drum' };
// Loose objects that suddenly change speed have hit something
function knocks()
{
	const me = focusPos();
	for (const o of props)
	{
		if (!o.b.body.IsActive()) { o.v = null; continue; } const n = o.b.velocity(), w = o.v; o.v = n; if (!w || (o.quiet = (o.quiet ?? 0) - STEP) > 0) continue;
		const j = Math.hypot(n[0] - w[0], n[1] - w[1], n[2] - w[2]); if (j < 1.4 || Math.hypot(o.b.p[0] - me[0], o.b.p[2] - me[2]) > 80) continue; o.quiet = 0.09; A.play(KNOCK[o.kind], Math.min(0.9, j * 0.09), { p: o.b.p, rate: 1.15 - Math.min(0.3, j * 0.02) });
	}
	for (const c of traffic) if (c.crash > 0) { const n = c.b.velocity(), w = c.pv; c.pv = n; if (w) { const j = Math.hypot(n[0] - w[0], n[1] - w[1], n[2] - w[2]); if (j > 3) A.crash(j, c.b.p); } } else c.pv = null;
}
// Suspension, puddles, and bodywork that drags along a wall or the ground
let rattled = 0, splashed = 0;
function rattle(v, dt)
{
	rattled -= dt; splashed -= dt; const s = Math.abs(v.forwardSpeed()), [x, y, z, w] = v.q, spec = SPECS[v.type]; let jolt = 0, puddle = 0;
	v.wheelState.forEach((o, i) => { if (o.last !== undefined && o.contact) jolt = Math.max(jolt, Math.abs(o.y - o.last) / dt); o.last = o.y; if (o.contact && v.surface[i] === 0) puddle = Math.max(puddle, S.puddleAt(o.p[0], o.p[2])); });
	if (jolt > 1.1 && rattled < 0) { rattled = 0.11; A.play('bump', Math.min(0.75, (jolt - 0.7) * 0.2), { p: v.p }); }
	if (puddle > 0.55 && !v.inPuddle && s > 4 && splashed < 0) { splashed = 0.25; A.play('puddle', Math.min(0.6, 0.1 + s * 0.02), { p: v.p, rate: 1.15 - s * 0.006 }); } v.inPuddle = puddle > 0.4;
	const rx = 1 - 2 * (y * y + z * z), rz = 2 * (x * z - w * y), reach = spec.box.w / 2 + 0.22; let touch = v.upY() < 0.45 && s + Math.abs(v.velocity()[1]) > 1 ? 1 : 0;
	if (!spec.moto && s > 2.5 && !touch) for (const k of [reach, -reach]) if (P.castRay(v.p[0], v.p[1], v.p[2], rx * k, 0, rz * k) < 1) touch = 1; state.scrape = touch ? clamp(s / 12, 0.25, 1) : Math.max(0, (state.scrape ?? 0) - dt * 6);
}
// 1 at the water, 0 from about 110 m inland
let shoreNow = 0, shoreAt = null;
function shore(p)
{
	if (shoreAt && Math.hypot(p[0] - shoreAt[0], p[2] - shoreAt[1]) < 4) return shoreNow; shoreAt = [p[0], p[2]]; let d = 110;
	for (let a = 0; a < 12; ++a) { const x = Math.cos(a * Math.PI / 6), z = Math.sin(a * Math.PI / 6); for (let r = 0; r < d; r += 6) if (heightAt(p[0] + x * r, p[2] + z * r) < 0) { d = r; break; } }
	return shoreNow = (1 - d / 110) ** 1.5;
}
const hearing = (x, z, reach) => { const d = Math.hypot(x - camera.position.x, z - camera.position.z); return Math.min(1, reach / (reach + d)) * clamp((230 - d) / 90, 0, 1); }, siren = () => Math.max(0, ...Police.active().filter(c => !c.leave).map(c => hearing(c.v.p[0], c.v.p[2], 14)));
let stride = 0, wasUp = true, wasSwim = false;
function listen(dt, p, v, speed, ground)
{
	const e = camera.matrixWorld.elements, vel = v ? v.velocity() : player.v, inTown = clamp(1.6 - Math.max(Math.abs(p[0] - W.TOWN.x) / 150, Math.abs(p[2] - W.TOWN.z) / 135) * 1.0, 0, 0.6) / 0.6, share = [0, 0, 0, 0]; let n = 0;
	if (v) v.wheelState.forEach((o, i) => { if (o.contact) ++share[Math.max(0, v.surface[i])]; ++n; });
	else if (state.playing)
	{
		const s = Math.hypot(player.v[0], player.v[2]), kind = W.surfaceAt(p[0], p[2]), step = kind > 1 ? 'stepSoft' : +save.rain || p[1] < 0.3 ? 'stepWet' : 'stepHard', beat = Math.floor(phase / Math.PI);
		if (beat !== stride) { stride = beat; if (player.swimming) { if (s > 0.5 && beat % 2) A.play('stroke', 0.3); } else if (player.ground && s > 0.8) A.play(step, 0.1 + s * 0.016, { rate: kind === 1 ? 1.1 : 1 }); }
		if (player.ground && !wasUp && !player.swimming) { A.play(step, 0.4); A.play('bump', 0.16); } if (!player.ground && wasUp && player.v[1] > 3) A.play(step, 0.2, { rate: 1.2 }); wasUp = player.ground; if (player.swimming && !wasSwim) A.play('splash', 0.6); wasSwim = player.swimming;
	}
	A.update(dt, {
		active: state.playing, ear: { x: camera.position.x, y: camera.position.y, z: camera.position.z, rx: e[0], rz: e[2], vx: vel[0], vz: vel[2] }, rain: +save.rain * (Bank.inside(camera.position.x, camera.position.z) ? 0.25 : 1), siren: siren(), alarm: Bank.ringingNow() ? hearing(Bank.at.x, Bank.at.z, 16) * (Bank.inside(p[0], p[2]) ? 0.7 : 1) : 0, night: S.env.night, town: inTown, trees: ground > 2, sea: shore(p) * clamp(1 - (p[1] - ground) / 60, 0, 1), altitude: Math.max(0, p[1] - 40), fall: v ? 0 : Math.abs(player.v[1]) > 9 ? Math.abs(player.v[1]) : 0,
		turbine: Math.max(...W.TURBINES.map(([x, z]) => clamp(1 - Math.hypot(x - p[0], z - p[2]) / 90, 0, 1) ** 2)),
		car: v ? { type: v.type, rev: v.rev(), gear: v.gear(), gas: input.gas || (input.brake && v.forwardSpeed() < 0.5 ? input.brake * 0.5 : 0), brake: v.forwardSpeed() > 0.5 ? input.brake : 0, hand: !!input.hand, nitro: !!state.boost, speed, free: state.waiting || !v.grounded(), ground: share.map(k => k / n), slip: v.grounded() ? [state.slip ?? 0, state.slide ?? 0] : [0, 0], scrape: state.scrape ?? 0 } : null,
		traffic: traffic.filter(c => c.x !== undefined && !(c.crash > 0)).map(c => { const [x, y, z, w] = c.b.q; return { id: c.id, type: c.type, x: c.x, y: c.b.p[1], z: c.z, vx: 2 * (x * z + w * y) * c.v, vz: (1 - 2 * (x * x + y * y)) * c.v, v: c.v }; }).concat(Police.active().map(c => { const [a, , b] = c.v.velocity(); return { id: `p${c.id}`, type: c.v.type, x: c.v.p[0], y: c.v.p[1], z: c.v.p[2], vx: a, vz: b, v: Math.hypot(a, b) }; }), Friends.list().filter(f => f.car).map(f => ({ id: `f${f.n}`, type: f.car, x: f.x, y: f.y, z: f.z, vx: f.v[0], vz: f.v[2], v: Math.abs(f.speed) }))),
	});
}
// Exhaust: haze while idling, soot from the diesels under load, flames with every backfire
let hazeClock = 0, smokeClock = 0; const out = new T.Vector3();
function exhaust(dt, v)
{
	const pops = A.events.splice(0); if (!v) return;
	if ((v.health ?? 1) < 0.35 && (smokeClock += dt) > 0.12) { smokeClock = 0; out.set(Math.random() * 0.5 - 0.25, 0.35, SPECS[v.type].axle[0] * (v.type === 'raio' ? -0.8 : 1)).applyMatrix4(v.mesh.matrixWorld); const [a, , b] = v.velocity(); FX.puff(out.x, out.y, out.z, a * 0.6, 1.3, b * 0.6, 0.7, 1.3, 0.3, [0.35, 0.36, 0.38]); }		// Damaged engine
	if (v.type === 'faisca') return; const m = v.mesh.matrixWorld, pipes = v.mesh.pipes ?? PIPES[v.type], [vx, vy, vz] = v.velocity(), [x, y, z, w] = v.q, bx = -2 * (x * z + w * y), bz = -(1 - 2 * (x * x + y * y)), diesel = v.type === 'jipe' || v.type === 'picape', gas = input.gas, s = Math.abs(v.forwardSpeed());
	const at = (p, back) => { out.set(p[0], p[1], p[2] - back).applyMatrix4(m); return out; };
	for (const k of pops) for (const p of pipes) for (let i = 0; i < 3; ++i) { at(p, 0.08 + i * 0.11 * k); FX.puff(out.x, out.y, out.z, vx + bx * 3, vy, vz + bz * 3, 0.32 - i * 0.07, 0.09 + 0.03 * i, 0.95, i ? [9, 3.2, 0.5] : [5, 5, 9]); }
	if ((hazeClock += dt) < (gas ? 0.05 : 0.11) || s > 22) return; hazeClock = 0; const p = pipes[Math.floor(Math.random() * pipes.length)]; at(p, 0.05); const k = diesel && gas > 0.4 && s < 14;
	FX.puff(out.x, out.y, out.z, vx * 0.5 + bx * (0.7 + gas * 1.6), 0.25 + vy * 0.5, vz * 0.5 + bz * (0.7 + gas * 1.6), k ? 0.42 : 0.26, k ? 1 : 0.8, k ? 0.32 : 0.085, k ? [0.05, 0.05, 0.055] : [0.72, 0.73, 0.76]);
}
// Red light from the tail lamps on the road: the player's vehicle first, then the closest traffic
const tailAt = new T.Vector3();
function lightSpots()
{
	const me = focusPos(), list = [], flash = Police.beacons(1 / 60); if (state.car) list.push([state.car.mesh, state.car.type]); for (const c of Police.active()) if (!c.leave && list.length < 3 && Math.hypot(c.v.p[0] - me[0], c.v.p[2] - me[2]) < 45) list.push([c.v.mesh, 'police']); for (const c of traffic.map(c => [c.m, c.type, Math.hypot((c.x ?? 1e4) - me[0], (c.z ?? 0) - me[2])]).sort((a, b) => a[2] - b[2])) if (c[2] < 60 && list.length < 4) list.push(c);
	for (let i = 0; i < 4; ++i)
	{
		const o = list[i], p = S.uniforms.uSpots.value[i], c = S.uniforms.uSpotColors.value[i]; if (o?.[1] === 'police') { tailAt.set(flash === 1 ? 1.6 : -1.6, 0.2, 0).applyMatrix4(o[0].matrixWorld); p.set(tailAt.x, tailAt.y, tailAt.z, 11); if (flash === 1) c.setRGB(5, 0.2, 0.1); else if (flash) c.setRGB(0.15, 0.5, 6); else c.setRGB(0, 0, 0); continue; } if (!o || !S.env.lights) { c.setRGB(0, 0, 0); p.set(0, -999, 0, 1); continue; }
		const moto = SPECS[o[1]].moto, brake = i === 0 && state.car && input.brake > 0.1 ? 2 : 1; tailAt.set(0, moto ? 0.1 : 0.1, moto ? -1.02 : -SPECS[o[1]].box.l / 2 - 0.35).applyMatrix4(o[0].matrixWorld); p.set(tailAt.x, tailAt.y, tailAt.z, 7); c.setRGB(2.6, 0.16, 0.07).multiplyScalar(S.env.lights * brake);
	}
}
function landed(t)
{
	const c = state.car; FX.burst(c.p[0], c.p[1] - 0.5, c.p[2], 12, DUST[Math.max(0, c.surface.at(-1))], 2.5, 0.5); state.shake = 0.3;
	if (state.car.upY() < 0.5) return;
	const pay = Math.round(t * 25), record = t > save.jump; if (record) save.jump = t; earn(pay);
	toast(`Salto de ${t.toFixed(1).replace('.', ',')} s`, `${cash(pay)}${record ? ', seu recorde' : ''}`, 2000); A.sfx.check(); buzz(40);
}

function moveTraffic(dt)
{
	const ring = W.roads[0].p, n = ring.length - 1, at = s => { s = ((s % n) + n) % n; const i = Math.floor(s), a = ring[i], b = ring[i + 1], f = s - i; return [lerp(a[0], b[0], f), lerp(a[1], b[1], f)]; }, me = focusPos();
	const mine = state.car, mv = mine ? mine.velocity() : null;
	for (const c of traffic)
	{
		if (c.crash > 0)	// Knocked loose: simulated freely until the player has left it behind
		{
			c.crash -= dt; c.x = c.b.p[0]; c.z = c.b.p[2]; if (c.crash <= 0) { if (Math.hypot(me[0] - c.x, me[2] - c.z) < 45 && !(c.crash < -20)) { c.crash = 1; continue; } c.b.setDynamic(false); c.v = 0; c.fresh = true; let bi = 0, bd = 1e9; ring.forEach((r, i) => { const d = Math.hypot(r[0] - c.x, r[1] - c.z); if (d < bd) { bd = d; bi = i; } }); c.s = Math.min(bi, n - 1); } else continue;
		}
		if (mine && c.x !== undefined)
		{
			const [qx, qy, qz, qw] = c.b.q, hx = 2 * (qx * qz + qw * qy), hz = 1 - 2 * (qx * qx + qy * qy), rx = mine.p[0] + mv[0] * dt * 3 - c.x, rz = mine.p[2] + mv[2] * dt * 3 - c.z, l = SPECS[c.type].box.l / 2 + SPECS[mine.type].box.l / 2 + 0.3;
			if (Math.abs(rx * hx + rz * hz) < l && Math.abs(rx * hz - rz * hx) < 2.1 && Math.hypot(mv[0] - hx * c.v, mv[2] - hz * c.v) > 3.5) { c.b.setDynamic(true); c.b.setVelocity(hx * c.v, 0, hz * c.v); c.crash = 9; A.crash(Math.hypot(mv[0] - hx * c.v, mv[2] - hz * c.v), c.b.p); setTimeout(() => A.beep(c.type, c.b.p), 1300); continue; }
		}
		const [x, z] = at(c.s), [ax, az] = at(c.s + c.dir * 1.2), dx = ax - x, dz = az - z, l = Math.hypot(dx, dz), fx = dx / l, fz = dz / l, px = x - fz * 2.4, pz = z + fx * 2.4;
		const blocked = (ox, oz, r) => { const a = (ox - px) * fx + (oz - pz) * fz, s = Math.abs((ox - px) * -fz + (oz - pz) * fx); return a > 0 && a < r && s < 2.3; };
		let want = c.max; if (blocked(me[0], me[2], 15)) want = 0; for (const o of traffic) if (o !== c && o.dir === c.dir && blocked(o.x ?? 0, o.z ?? 0, 13)) want = 0; for (const o of vehicles) if (blocked(o.p[0], o.p[2], 13)) want = 0; for (const o of Police.active()) if (blocked(o.v.p[0], o.v.p[2], 16)) want = 0;
		if (want === 0 && c.max > 0 && blocked(me[0], me[2], 9) && !c.horn) { c.horn = 3; if (Math.hypot(me[0] - px, me[2] - pz) < 30) A.beep(c.type, [c.x ?? px, 8, c.z ?? pz]); } c.horn = Math.max(0, (c.horn ?? 0) - dt);
		c.v += clamp(want - c.v, -14 * dt, 4 * dt); c.s += c.dir * c.v * dt / 4; c.x = px; c.z = pz; c.spin = (c.spin ?? 0) + c.v * dt / 0.38;
		const y0 = heightAt(px - fx * 1.3, pz - fz * 1.3), y1 = heightAt(px + fx * 1.3, pz + fz * 1.3); qe.set(-Math.atan2(y1 - y0, 2.6), Math.atan2(fx, fz), 0); qq.setFromEuler(qe);
		const pos = [px, (y0 + y1) / 2 - c.ground, pz], rot = [qq.x, qq.y, qq.z, qq.w]; if (c.fresh) { c.b.teleport(pos, rot); c.fresh = false; } else c.b.moveKinematic(pos, rot, dt);
	}
}

// Shots frighten whoever is near
function scare(r) { const p = focusPos(); if (r > 40 && !state.mission && !Police.chasing() && people.some(o => o.cop && Math.hypot(o.m.position.x - p[0], o.m.position.z - p[2]) < 28)) { Police.raise(1, p); toast('A polícia ouviu os tiros', 'Suma da vista deles.', 2600); } for (const o of people) if (Math.hypot(o.m.position.x - p[0], o.m.position.z - p[2]) < r) o.scare = 5 + Math.random() * 3; }
let glareT = 0;
function glare(p, d) { glareT = 0.045; headlight.position.copy(p); headlight.target.position.copy(p).addScaledVector(d, 10); headlight.target.updateMatrixWorld(); }
function movePeople(dt)
{
	const me = focusPos(), fast = state.car ? Math.abs(state.car.forwardSpeed()) : 0, hx = 28.8, hz = 26.4, per = 4 * (hx + hz);
	for (const o of people)
	{
		const far = Math.hypot(o.m.position.x - me[0], o.m.position.z - me[2]); o.m.visible = far < 110; const flee = (o.scare = Math.max(0, (o.scare ?? 0) - dt)) > 0; o.t = (o.t + o.dir * (flee ? o.cop ? 0 : 4.6 : o.v) * dt / per + 1) % 1; if (far > 130) { o.m.position.set(o.cx, 7, o.cz); continue; }
		let d = o.t * per, x, z, nx = 0, nz = 0;
		if (d < 2 * hx) { x = d - hx; z = -hz; nz = 1; } else if ((d -= 2 * hx) < 2 * hz) { x = hx; z = d - hz; nx = -1; } else if ((d -= 2 * hz) < 2 * hx) { x = hx - d; z = hz; nz = -1; } else { x = -hx; z = hz - (d - 2 * hx); nx = 1; }
		const danger = fast > 3 && far < 9; o.off += ((danger ? 2.4 : 0) - o.off) * Math.min(1, dt * (danger ? 9 : 1.5));
		const px = o.cx + x + nx * o.off, pz = o.cz + z + nz * o.off, vx = nz * o.dir * -1 * -1, vz = -nx * o.dir;
		const watch = flee && o.cop; const pace = watch ? 0 : flee ? 4.6 : danger ? o.v * 1.6 : o.v; o.ph += watch ? 0 : dt * 6.28319 * cadence(pace); o.m.position.set(px, groundAt(px, pz), pz); o.m.rotation.y = watch ? Math.atan2(me[0] - px, me[2] - pz) : Math.atan2(vx, vz); if (o.m.visible) o.m.pose(o.ph, pace, false, false);
	}
}

// ---- Camera ---------------------------------------------------------------------------------
const focus = new T.Vector3(), want = new T.Vector3(), tmp = new T.Object3D();
const TITLE = [120, 642];		// The promenade, with the sea behind
function updateCamera(dt, t)
{
	const v = state.car;
	if (!state.playing) { const a = Math.sin(performance.now() / 9000), [x, z] = TITLE, y = groundAt(x, z); camera.position.set(x + 1.9 + a * 0.5, y + 1.05 + Math.sin(performance.now() / 7000) * 0.12, z - 6.6); camera.lookAt(x + 1.5 + a * 0.12, y + 1.25, z); camera.fov = 46; camera.updateProjectionMatrix(); focus.set(x, y, z); return; }
	if (Math.abs(input.lookX) + Math.abs(input.lookY) > 0.0005) cam.idle = 0; else cam.idle += dt;
	cam.yaw -= input.lookX; cam.pitch = clamp(cam.pitch + input.lookY, Arms.armed() ? -0.95 : -0.25, 1.2); input.lookX = input.lookY = 0;
	let dist, height;
	if (v)
	{
		v.apply(tmp, t); focus.copy(tmp.position); const s = v.forwardSpeed();
		if (cam.idle > 1.2 && v.upY() > 0.3) { const [x, y, z, w] = v.q, a = Math.atan2(2 * (x * z + w * y), 1 - 2 * (x * x + y * y)) + (s < -2 ? Math.PI : 0); let d = a - cam.yaw; d = Math.atan2(Math.sin(d), Math.cos(d)); cam.yaw += d * (1 - Math.exp(-dt * (Math.abs(s) > 1 ? 4 : 1.2))); cam.pitch += (0.2 - cam.pitch) * (1 - Math.exp(-dt * 2)); }
		dist = (SPECS[v.type].moto ? 4.3 : 6.2) + Math.min(2.6, Math.abs(s) * 0.06); height = SPECS[v.type].moto ? 0.95 : 1.15;
	}
	else { focus.set(lerp(player.pp[0], player.p[0], t), lerp(player.pp[1], player.p[1], t), lerp(player.pp[2], player.p[2], t)); dist = 4.6; height = 1.55; if (cam.idle > 1.5 && input.y > 0.2 && !Arms.armed()) cam.yaw -= input.x * dt * 1.1; }
	if (Arms.view(dt, focus, cam, camera, state.shake > 0.01 ? Math.sin(performance.now() / 17) * (state.shake *= Math.exp(-dt * 7)) * 0.35 : 0)) return;
	const cp = Math.cos(cam.pitch), dx = -Math.sin(cam.yaw) * cp, dy = Math.sin(cam.pitch), dz = -Math.cos(cam.yaw) * cp;
	const hit = P.castRay(focus.x, focus.y + height, focus.z, dx * dist, dy * dist, dz * dist), d = hit < 1 ? Math.max(1.2, hit * dist - 0.35) : dist;
	cam.dist = d < cam.dist ? d : cam.dist + (d - cam.dist) * (1 - Math.exp(-dt * 4));
	want.set(focus.x + dx * cam.dist, focus.y + height + dy * cam.dist, focus.z + dz * cam.dist); want.y = Math.max(want.y, heightAt(want.x, want.z) + 0.45, 0.4);
	camera.position.copy(want); if (state.shake > 0.01) { state.shake *= Math.exp(-dt * 7); camera.position.y += Math.sin(performance.now() / 17) * state.shake * 0.35; camera.position.x += Math.sin(performance.now() / 23) * state.shake * 0.2; }
	camera.lookAt(focus.x, focus.y + height + 0.15, focus.z);
	const fov = 62 + (v ? Math.min(16, Math.abs(v.forwardSpeed()) * 0.28) + (state.boost ? 6 : 0) : 0); camera.fov += (fov - camera.fov) * Math.min(1, dt * 4); camera.updateProjectionMatrix();
}

// ---- Drawing the state ----------------------------------------------------------------------
let titled = null;
function present(dt, t)
{
	if (!state.playing) { const [x, z] = TITLE, v = vehicles.find(o => o.type === save.last && o.type !== 'moto') ?? vehicles.find(o => o.type === 'jipe'), y = groundAt(x, z); titled = v; hero.visible = true; hero.position.set(x + 0.55, y, z - 1.5); hero.rotation.y = Math.PI - 0.35; hero.pose(0, 0, false, false); v.mesh.visible = true; v.mesh.detail?.(5); v.mesh.position.set(x + 2.9, groundAt(x + 2.9, z + 0.6) - M.carGround(v.type), z + 0.6); v.mesh.rotation.set(0, Math.PI + 0.75, 0); v.mesh.sync?.(); return; }
	if (titled) { titled.settled = false; titled = null; }
	for (const v of vehicles)
	{
		const far = Math.hypot(v.p[0] - camera.position.x, v.p[2] - camera.position.z); v.mesh.visible = far < 500; if (far >= 500) continue; v.mesh.detail?.(far);
		v.apply(v.mesh, t); if (v !== state.car && !v.body.IsActive() && v.settled) continue; v.settled = v !== state.car && !v.body.IsActive(); if (v !== state.car) v.readWheels();
		v.wheelState.forEach((w, i) => { const m = v.mesh.wheels[i]; m.position.y += (w.y + (v.mesh.drop ?? 0) - m.position.y) * Math.min(1, dt * 25); m.rotation.set(w.spin, w.steer, 0); if (i === 0 && v.mesh.fork) v.mesh.fork.rotation.y = w.steer; }); v.mesh.sync?.(); if (v.mesh.stand) v.mesh.stand.visible = v !== state.car;
	}
	for (const c of traffic) { const near = Math.hypot((c.x ?? 0) - camera.position.x, (c.z ?? 0) - camera.position.z) < 450; c.m.visible = near; if (near) { c.m.detail?.(Math.hypot(c.x - camera.position.x, c.z - camera.position.z)); c.b.apply(c.m, t); c.m.wheels.forEach(w => w.rotation.x = c.spin); } }
	for (const p of props) p.b.apply(p.m, t); Police.present(dt, t, camera); Bank.update(dt, camera.position);
	const p = focusPos();
	kiteMeshes.forEach((m, i) => { if (!m.visible) return; m.rotation.y += dt * 1.4; m.position.y = W.kites[i].y + Math.sin(performance.now() / 500 + i) * 0.15; if (state.playing && Math.hypot(m.position.x - p[0], m.position.y - p[1] - 0.8, m.position.z - p[2]) < 2.6) { m.visible = false; save.kites.push(i); earn(75); const n = save.kites.length, all = W.kites.length; if (n === all) { earn(3000); toast('Todas as pipas da ilha', `Bônus de ${cash(3000)}`, 5000); A.sfx.win(); } else { toast(`Pipa ${n} de ${all}`, cash(75), 2000); A.sfx.pick(); } buzz(30); } });
	movePeople(dt);
	if (!state.car)
	{
		const s = Math.hypot(player.v[0], player.v[2]); phase += dt * (player.swimming ? 4 : 6.28319 * cadence(s));
		hero.position.copy(focus); if (Arms.steady()) { const a = cam.yaw - hero.rotation.y; hero.rotation.y += Math.atan2(Math.sin(a), Math.cos(a)) * (1 - Math.exp(-dt * 18)); } else if (s > 0.4) { const a = Math.atan2(player.v[0], player.v[2]) - hero.rotation.y; hero.rotation.y += Math.atan2(Math.sin(a), Math.cos(a)) * (1 - Math.exp(-dt * 12)); }
		hero.pose(phase, s, !player.ground && !player.swimming && player.p[1] - heightAt(player.p[0], player.p[2]) > 0.4, player.swimming); Arms.lower(); Arms.pose(dt, cam, s);
	}
	if (state.car) { state.car.mesh.updateMatrixWorld(); headlight.intensity = S.env.night * 260 + (S.env.lights - S.env.night) * 90; headlight.position.set(0, SPECS[state.car.type].moto ? 0.35 : 0.5, SPECS[state.car.type].moto ? 0.75 : 1.6).applyMatrix4(state.car.mesh.matrixWorld); headlight.target.position.set(0, -1.2, 22).applyMatrix4(state.car.mesh.matrixWorld); headlight.target.updateMatrixWorld(); } else if (glareT > 0) { glareT -= dt; headlight.intensity = 90; } else headlight.intensity = 0;
}

// ---- Maps -----------------------------------------------------------------------------------
let mapImage;
function drawMapImage()
{
	const n = 1024, c = document.createElement('canvas'); c.width = c.height = n; const g = c.getContext('2d'), im = g.createImageData(n, n), px = 2 * W.HALF / n;
	const mix = (a, b, t) => a.map((v, i) => lerp(v, b[i], t));
	for (let j = 0; j < n; ++j) for (let i = 0; i < n; ++i)
	{
		const x = i * px - W.HALF, z = j * px - W.HALF, h = heightAt(x, z); let k;
		if (h < 0) k = mix([124, 211, 214], [44, 140, 164], clamp(-h / 13, 0, 1)); else { k = h < 4 ? [247, 226, 172] : mix([146, 190, 104], [116, 128, 92], clamp((h - 8) / 130, 0, 1)); const s = clamp(1 + (heightAt(x + 4, z + 4) - heightAt(x - 4, z - 4)) * -0.035, 0.7, 1.25); k = k.map(v => v * s); }
		const o = (j * n + i) * 4; im.data[o] = k[0]; im.data[o + 1] = k[1]; im.data[o + 2] = k[2]; im.data[o + 3] = 255;
	}
	g.putImageData(im, 0, 0); const q = v => (v + W.HALF) / px;
	g.fillStyle = '#e9ddc6'; g.fillRect(q(W.TOWN.x - 147), q(W.TOWN.z - 137), 147, 137); g.fillStyle = '#7d8287'; g.fillRect(q(W.AIRFIELD.x - 16), q(W.AIRFIELD.z - 205), 16, 205);
	for (const [w, s] of [[8, '#8b7f6b'], [5, '#fffdf6']]) { g.lineWidth = w; g.strokeStyle = s; g.lineJoin = g.lineCap = 'round'; for (const r of W.roads) { g.beginPath(); r.p.forEach((p, i) => g[i ? 'lineTo' : 'moveTo'](q(p[0]), q(p[1]))); g.stroke(); } }
	g.fillStyle = '#c0573a'; for (const b of W.buildings) g.fillRect(q(b.x - b.w / 2), q(b.z - b.d / 2), b.w / px, b.d / px);
	mapImage = c;
}
function dot(g, x, z, r, color) { g.beginPath(); g.arc(x, z, r, 0, 7); g.fillStyle = color; g.fill(); g.lineWidth = r * 0.35; g.strokeStyle = '#fff'; g.stroke(); }
const hex = c => `#${c.toString(16).padStart(6, '0')}`;
function drawMini()
{
	const p = focusPos(), icons = vehicles.filter(o => o !== state.car).map(o => ({ x: o.p[0], z: o.p[2], color: '#7db7ff' })); kiteMeshes.forEach((k, i) => { if (k.visible && Math.hypot(W.kites[i].x - p[0], W.kites[i].z - p[2]) < 110) icons.push({ x: W.kites[i].x, z: W.kites[i].z, color: '#ff7db8' }); });
	for (const c of Police.active()) if (!c.leave) icons.push({ x: c.v.p[0], z: c.v.p[2], color: performance.now() % 500 < 250 ? '#ff3b30' : '#4f8dff' }); for (const f of Friends.list()) icons.push({ x: f.x, z: f.z, icon: 'pin', color: f.color, edge: true });
	if (!state.mission) for (const o of spots) icons.push({ x: o.x, z: o.z, icon: o.icon, color: '#fff', edge: true }); if (state.target) icons.push({ x: state.target[0], z: state.target[1], icon: 'pin', color: '#ff5a3c', edge: true });
	const face = state.car ? P.heading(state.car.q) : hero.rotation.y; Hud.map({ x: p[0], z: p[2], yaw: cam.yaw, heading: face, zoom: state.car ? 0.8 : 1.2, icons });
	const [road, cross, zone, limit] = Hud.street(p[0], p[2]); text('street', road); text('cross', cross && `/ ${cross}`); text('zone', zone); text('face', Hud.compass(face)); show('limit', !!state.car && limit > 0); text('limit', String(limit)); $('limit').classList.toggle('over', !!state.car && Math.abs(state.car.forwardSpeed()) * 3.6 > limit + 5);
}
const mapDeps = {
	image: () => mapImage, me: () => { const p = focusPos(); return [p[0], p[2], state.car ? P.heading(state.car.q) : hero.rotation.y]; }, tap: () => A.sfx.tap(), mark: () => state.waypoint, setMark: p => { state.waypoint = p && Math.hypot(...p) < W.HALF ? p : null; },
	cars: () => vehicles.filter(v => v !== state.car).map(v => ({ x: v.p[0], z: v.p[2], color: hex(colorOf(v.type)), name: SPECS[v.type].name })), friends: () => Friends.list(), spots: () => spots.map(s => ({ x: s.x, z: s.z, icon: s.icon, name: s.name ?? '' })),
};

// ---- Menus ----------------------------------------------------------------------------------
function pause(on, at = page)
{
	if (Studio.open || Salon.open) return; if (!state.playing) { show('pause', on); show('title', !on); if (on) tab(at === 'online' ? at : 'settings'); return; }
	if (state.wheel) Arms.closeWheel(); state.paused = on; show('pause', on); show('hud', !on); if (!on) { input.pressed.clear(); return; } store(); tab(at);
}
let page = 'map';
function tab(name)
{
	if (!state.playing && name !== 'online') name = 'settings'; if (state.playing) page = name; for (const b of document.querySelectorAll('[data-tab]')) { b.setAttribute('aria-selected', b.dataset.tab === name); b.hidden = !state.playing && !/settings|online/.test(b.dataset.tab); } for (const d of document.querySelectorAll('[data-page]')) d.hidden = d.dataset.page !== name;
	text('resume', state.playing ? 'Continuar' : 'Voltar'); if (name === 'map') BigMap.open(); if (name === 'progress') progress(); if (name === 'online') Friends.page();
}
function progress()
{
	const box = $('stats'); box.textContent = ''; const card = (cls, value, label, part) => { const d = document.createElement('div'), b = document.createElement('b'), s = document.createElement('span'); d.className = cls; b.textContent = value; s.textContent = label; d.append(b, s); if (part !== undefined) { const i = document.createElement('i'), u = document.createElement('u'); u.style.width = `${part * 100}%`; i.append(u); d.append(i); } box.append(d); };
	card('wide cash', cash(save.money), 'Dinheiro'); card('', `${save.kites.length} de ${W.kites.length}`, 'Pipas encontradas', save.kites.length / W.kites.length); card('', `${save.seen.length} de ${W.landmarks.length}`, 'Lugares descobertos', save.seen.length / W.landmarks.length);
	card('', String(save.deliveries), 'Entregas feitas'); card('', save.jump ? `${save.jump.toFixed(1).replace('.', ',')} s` : 'Nenhum', 'Maior salto'); card('', `${Math.round(Object.values(save.km).reduce((a, b) => a + b, 0) / 1000).toLocaleString('pt-BR')} km`, 'Rodados'); card('', String(save.range ?? 0), 'Recorde no treino de tiro'); card('', String(save.heists), 'Assaltos completos');
	for (const r of W.races) card('race', save.best[r.id] ? time(save.best[r.id]) : 'Não corrida', r.name);
}
const GFX = [{ scale: 1, trees: 260, grass: false, lod: 1.8, shadow: 1024, range: 44, msaa: 0, mirror: 0, mirrorEvery: 1, planar: 0, planarEvery: 1, beams: 0, steps: 0, spray: 0.5, rain: 0.45 }, { scale: 1.35, trees: 460, grass: true, lod: 1, shadow: 2048, range: 62, msaa: 2, mirror: 6, mirrorEvery: 2, planar: 0.4, planarEvery: 2, beams: 4, steps: 12, spray: 0.8, rain: 1 }, { scale: 2, trees: 720, grass: true, lod: 0.7, shadow: 3072, range: 82, msaa: 4, mirror: 3, mirrorEvery: 1, planar: 0.6, planarEvery: 1, beams: 3, steps: 20, spray: 1, rain: 1 }];
let dynamic = 1;
function resize() { const w = innerWidth, h = innerHeight; renderer.setPixelRatio(Math.min(devicePixelRatio, GFX[save.gfx].scale) * dynamic); renderer.setSize(w, h, false); GFX[save.gfx].msaa ? Post.resize(renderer, GFX[save.gfx].msaa) : Post.dispose(); camera.aspect = w / h; camera.updateProjectionMatrix(); }
function applyGfx() { const g = GFX[save.gfx]; Object.assign(S.quality, { trees: g.trees, grass: g.grass, lod: g.lod, range: g.range, mirror: g.mirror, mirrorEvery: g.mirrorEvery }); Object.assign(Mirror.settings, { scale: g.planar, every: g.planarEvery }); if (!g.planar) Mirror.dispose(); if (g.beams) Object.assign(Post.settings, { beams: g.beams, steps: g.steps }); if (S.sun.shadow.mapSize.x !== g.shadow) { S.sun.shadow.mapSize.set(g.shadow, g.shadow); S.sun.shadow.map?.dispose(); S.sun.shadow.map = null; } dynamic = 1; resize(); }

function bindMenus()
{
	const goFull = async quiet => { try { if (document.fullscreenElement) { await document.exitFullscreen(); return; } if (!document.documentElement.requestFullscreen) throw 0; await document.documentElement.requestFullscreen({ navigationUI: 'hide' }); await screen.orientation?.lock?.('landscape').catch(() => {}); } catch { if (!quiet) { text('resumeNote', ''); toast('Esta página não deixa abrir em tela cheia', 'No aplicativo instalado (APK) o jogo já abre em tela cheia.', 4000); if (!state.playing) text('load', 'Esta página não deixa abrir em tela cheia. No aplicativo instalado (APK) o jogo já abre assim.'), show('load', true); } } };
	$('play').onclick = () => { A.start(); A.setVolume(save.snd); if (matchMedia('(pointer:coarse)').matches && !window.IlhaApp) !document.fullscreenElement && goFull(true); state.playing = true; state.paused = false; document.body.classList.remove('menu'); show('title', false); show('hud', true); cam.idle = 0; toast('Bem-vindo à ilha', save.pos ? 'Seu progresso foi carregado.' : 'A moto vermelha logo à frente é sua. O jipe laranja está atrás de você. Siga os marcadores no mapa.', 5000); };
	$('full').onclick = () => goFull(); for (const b of document.querySelectorAll('[data-tab]')) b.onclick = () => { A.sfx.tap(); tab(b.dataset.tab); }; $('options').onclick = () => pause(true); $('online').onclick = () => pause(true, 'online'); $('fullPause').onclick = () => { if (document.fullscreenEnabled === false) pause(false); goFull(); }; show('fullPause', !window.IlhaApp); $('resume').onclick = () => pause(false); $('unstuck').onclick = () => { unstuck(); pause(false); };
	const bind = (id, key, fn) => { const e = $(id), c = e.type === 'checkbox'; c ? e.checked = save[key] : e.value = save[key]; e.oninput = () => { save[key] = c ? e.checked : +e.value; fn(); store(); }; fn(); };
	bind('gfx', 'gfx', applyGfx); bind('hours', 'clock', () => { if (!save.clock) S.setTime(S.SUNSET); }); bind('rain', 'rain', () => S.uniforms.uRain.value = +save.rain); bind('fps', 'fps', () => {}); bind('sens', 'sens', () => look.sens = save.sens); bind('steering', 'steering', () => { document.body.classList.toggle('stick', !!+save.steering); look.arrows = !!state.car && !+save.steering; }); bind('snd', 'snd', () => A.setVolume(save.snd)); bind('radio', 'radio', () => A.setRadio(save.radio));
	for (const s of document.querySelectorAll('#settings select')) { const d = document.createElement('div'); d.className = 'seg'; d.role = 'group'; const paint = () => [...d.children].forEach((b, i) => { b.classList.toggle('on', i === s.selectedIndex); b.ariaPressed = i === s.selectedIndex; }); [...s.options].forEach((o, i) => { const b = document.createElement('button'); b.type = 'button'; b.textContent = o.textContent; b.onclick = e => { e.preventDefault(); s.selectedIndex = i; s.oninput(); paint(); A.sfx.tap(); }; d.append(b); }); s.hidden = true; s.after(d); s.addEventListener('change', paint); paint(); }
	BigMap.init(mapDeps); Salon.init({ renderer: () => renderer, current: () => state.car?.type, colorOf, bring: type => { callCar(type); if (!state.car) { const v = vehicles.find(o => o.type === type); enter(v); cam.yaw = P.heading(v.q); state.waypoint = null; } }, play: () => A.sfx.tap(), done: () => { show('hud', true); state.paused = false; input.pressed.clear(); S.setTime(S.env.hour); } });
	addEventListener('resize', resize); document.addEventListener('visibilitychange', () => { if (document.hidden) { pause(true); A.setVolume(false); } else A.setVolume(save.snd); });
	window.ilhaBack = () => { if (Studio.open) Studio.goBack(); else if (Salon.open) Salon.goBack(); else if (!$('wheel').hidden) Arms.closeWheel(); else if (state.playing) pause(!state.paused); else if (!$('pause').hidden) pause(false); };	// Android back button
}

// ---- Main loop ------------------------------------------------------------------------------
let pace = 1, last = 0, acc = 0, frame = 0, slow = 0, avg = 16, hud = 0;
function loop(now)
{
	requestAnimationFrame(loop);
	if (++frame % save.fps) return;
	const raw = now - last; last = now; let dt = Math.min(0.1, raw / 1000);
	if (raw < 200) avg += (raw - avg) * 0.04;
	poll(dt);
	const press = input.pressed; if (state.playing) Friends.update(dt, camera, report);
	if (press.delete('map')) { if (state.playing && !state.paused && !state.wheel) pause(true, 'map'); else window.ilhaBack(); } if (press.delete('pause')) window.ilhaBack();
	if (Salon.open) { Salon.frame(dt, renderer); press.clear(); input.lookX = input.lookY = 0; A.update(dt, { active: false, town: 0 }); return; }
	if (Studio.open) { Studio.frame(dt, renderer); press.clear(); input.lookX = input.lookY = 0; A.update(dt, { active: false, town: 0 }); return; }
	if (state.paused && state.playing) { press.clear(); input.lookX = input.lookY = 0; A.update(dt, { active: false, town: 0 }); return; }
	pace += ((state.wheel && !Net.status().online ? 0.13 : 1) - pace) * (1 - Math.exp(-dt * 12)); if (state.wheel) input.lookX = input.lookY = 0; if (pace < 0.995) dt *= pace;		// Time runs slowly while a weapon is chosen
	if (state.playing)
	{
		if (press.delete('car')) { if (state.car) exit(); else { const v = nearestVehicle(4.2); if (v) enter(v); } }
		if (press.delete('action')) { const n = state.near; if (n && (!n.car || state.car) && (!n.foot || !state.car)) n.run(); else if (state.mission) { text('count', ''); Arms.resetRange(); if (state.mission.type === 'heist') Heist.abort(); endMission(false, 'Missão abandonada', ''); } }
		if (press.delete('tune') && state.car) { if (state.mission?.type === 'race') toast('Termine a corrida antes', '', 1400); else { openShop(); return; } }
		if (state.car && input.nitro && !save.nitro && !state.noNitro) { toast('Sem nitro', 'Compre na oficina', 1500); } state.noNitro = !!input.nitro;
		if (press.delete('call')) { openCars(); return; }
		if (press.delete('wheel') && !state.car) { if (state.wheel) Arms.closeWheel(); else Arms.openWheel(); }
		if (state.car) press.delete('jump');
	}
	acc = Math.min(acc + dt, STEP * 5);
	while (acc >= STEP) { state.playing ? simulate(STEP) : (moveTraffic(STEP), P.step(STEP)); acc -= STEP; }
	const t = acc / STEP; if (state.playing) Arms.update(dt);
	if (save.clock) S.setTime((S.env.hour + dt * 24 / DAY_SECONDS) % 24);
	updateCamera(dt, t); present(dt, t); state.call = Math.max(0, state.call - dt);
	if (state.playing && !state.paused)
	{
		updateMission(dt); hud -= dt;
		if (hud <= 0)
		{
			hud = 0.05; updateSpots(); drawMini(); const p = focusPos(); Police.wanted.max = Net.status().online ? 2 : 3; if (Police.cars.length < 3 && Math.hypot(p[0] - Bank.at.x, p[2] - Bank.at.z) < 60) Police.prepare(Police.cars.length + 1);
			if (state.car) { Hud.ring('nitroBar', save.nitro ? state.nitro : 0); Hud.ring('health', state.car.health ?? 1); }
			const h = S.env.hour; text('clock', `${String(Math.floor(h)).padStart(2, '0')}:${String(Math.floor(h % 1 * 6) * 10).padStart(2, '0')}`);
			const l = W.landmarks.findIndex(o => Math.hypot(o.x - p[0], o.z - p[2]) < o.r);
			if (l >= 0 && !save.seen.includes(l)) { save.seen.push(l); if (frame > 200) { earn(50); toast(W.landmarks[l].name, `Lugar descoberto, ${cash(50)}`, 3000); A.sfx.check(); } }
		}
	}
	const p = focusPos(), v = state.car, sp = v ? Math.hypot(...v.velocity()) : 0, ground = heightAt(p[0], p[2]);
	listen(dt, p, v, sp, ground); exhaust(dt, v);
	if (v && state.playing) Hud.drive(dt, { type: v.type, rev: state.waiting ? input.gas * 0.8 : v.rev(), speed: Math.abs(v.forwardSpeed()), gear: v.gear(), beam: S.env.lights > 0.2, health: v.health ?? 1, steer: input.x, slip: v.grounded() ? Math.max(state.slip ?? 0, state.slide ?? 0) : 0, brake: v.forwardSpeed() > 1 ? input.brake : 0, hand: !!input.hand || state.waiting, km: save.km[v.type] = (save.km[v.type] ?? 0) + Math.abs(v.forwardSpeed()) * dt });
	S.update(dt, focus, camera); S.updateEnv(renderer); S.updateMirror(renderer, dt, focus, [...S.mirrorHidden(), v ? v.mesh : hero]); FX.update(dt, renderer.domElement.height, 1 - S.env.night * 0.75); Spray.update(dt, camera, renderer.domElement.height, GFX[save.gfx].spray); Rain.update(dt, camera, renderer.domElement.height, v ? v.velocity() : state.playing ? player.v : [0, 0, 0], Bank.inside(camera.position.x, camera.position.z) ? 0 : +save.rain * GFX[save.gfx].rain); lightSpots(); Mirror.update(renderer, camera, focus);
	if (GFX[save.gfx].msaa) Post.render(renderer, S.scene, camera); else renderer.render(S.scene, camera);
	if (save.fps === 1 && ++slow > 90) { slow = 0; const d = clamp(dynamic * (avg > 21 ? 0.88 : avg < 14 ? 1.06 : 1), 0.55, 1); if (Math.abs(d - dynamic) > 0.02) { dynamic = d; resize(); } }
}

async function boot()
{
	const stage = async (t, w) => { text('load', t); $('bar').firstElementChild.style.width = w; await frames(); };
	loadSave(); await stage('Carregando a física', '15%');
	try
	{
		await Promise.all([P.init(), loadCars()]); await stage('Levantando a ilha', '40%'); W.generate();
		await stage('Plantando a mata', '60%'); await Promise.all(['700', '800'].map(w => document.fonts?.load(`${w} 32px "Barlow Condensed"`))).catch(() => {});
		renderer = new T.WebGLRenderer({ canvas: $('view'), antialias: true, powerPreference: 'high-performance' }); renderer.shadowMap.enabled = true; renderer.shadowMap.type = T.PCFShadowMap; renderer.toneMapping = T.ACESFilmicToneMapping; renderer.toneMappingExposure = 0.82;
		camera = new T.PerspectiveCamera(62, 1, 0.3, 2600);
		S.build(); Bank.build(S.scene); FX.init(S.scene); Spray.init(S.scene); Rain.init(S.scene); S.hiddenInMirror.push(Rain.mesh); await stage('Estacionando os carros', '80%'); populate(); buildSpots(); drawMapImage(); Hud.build();
		hero = makePerson(PLAYER); S.scene.add(hero); headlight = new T.SpotLight(0xfff1cf, 0, 70, 0.5, 0.6, 1.4); S.scene.add(headlight, headlight.target);
		const s = save.pos && heightAt(save.pos[0], save.pos[2]) > 0.3 ? save.pos : [W.TOWN.x + 3, 0, 636]; player = new P.Character([s[0], groundAt(s[0], s[2]) + 0.4, s[2]]); cam.yaw = save.pos ? 0 : -1.35; hero.rotation.y = cam.yaw; focus.set(...player.p);
		Arms.paint(renderer); Arms.init({ state, save, cam, camera, hero, scene: S.scene, player: () => player, toast, goal, buzz, scare, glare, police: Police, shot: at => Friends.say('shot', at.map(v => Math.round(v * 10) / 10)), shake: v => { state.shake = Math.max(state.shake ?? 0, v); } });
		Police.init({ scene: S.scene, taken: (x, z) => [...vehicles.map(o => o.p), ...traffic.map(o => [o.x ?? 1e4, 0, o.z ?? 0])].some(o => Math.hypot(o[0] - x, o[2] - z) < 9), others: () => [...vehicles.map(o => [o.p[0], o.p[2]]), ...traffic.map(o => [o.x ?? 1e4, o.z ?? 0])], sound: (n, p) => A.play(n, 0.7, { p }), escaped: () => { A.sfx.win(); if (state.mission?.type !== 'heist') toast('Você despistou a polícia', '', 2600); }, busted });
		Heist.init({ state, save, hero, pos: focusPos, toast, goal, count: t => text('count', t), net: Friends.say, shake: v => { state.shake = Math.max(state.shake ?? 0, v); }, buzz, scare, end: endMission, earn, cash });
		Friends.init({ scene: S.scene, save, store, toast, trace: Arms.trace, heist: Heist.remote, playing: () => state.playing, visit });
		S.setTime(save.clock ? save.hour : S.SUNSET); initInput($('touch')); bindMenus(); Studio.init(shop); text('money', cash(save.money));
		show('online', true); A.prepare([...new Set([save.last, 'moto', 'jipe', ...traffic.map(c => c.type), ...Object.keys(SPECS)])]); await stage('Pronto', '100%'); S.updateEnv(renderer); S.updateMirror(renderer, 0, focus, [...S.mirrorHidden(), hero]); renderer.compile(S.scene, camera);
	}
	catch (e) { console.error(e); text('load', `Não foi possível abrir o jogo: ${e.message ?? e}. Atualize o Chrome (ou o Android System WebView) e tente de novo.`); show('bar', false); return; }
	document.body.classList.replace('loading', 'menu'); show('load', false); show('bar', false); show('play', true); show('options', true); show('full', !window.IlhaApp); text('resumeNote', save.pos ? `${cash(save.money)}, ${save.kites.length} de ${W.kites.length} pipas` : ''); show('keys', matchMedia('(pointer:fine)').matches);
	const hot = window.claude?.hot; hot?.snapshot?.(() => { store(); return { save }; });
	setInterval(() => state.playing && !state.paused && store(), 10000); addEventListener('pagehide', store);
	window.game = { heroMesh: hero, Bank, Police, Heist, Friends, Net, Studio, A, Arms, people, exit, callCar, openCars, state, save, vehicles, camera, get player() { return player; }, cam, input, enter, startRace, startDelivery, setTime: S.setTime, spots, renderer, races: W.races, simulate, updateMission, traffic, lamps, props, W, P, S, FX, Post, Mirror, Spray, Rain, groundAt, enterShop: openShop, fps: () => 1000 / avg };
	last = performance.now(); requestAnimationFrame(loop);
}
const hotReady = window.claude?.hot?.ready;
hotReady ? hotReady.call(window.claude.hot, boot) : boot();
