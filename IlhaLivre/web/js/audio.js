// The mixer. engines.js makes the raw sounds, this decides what is heard, how loud and from where.
import { RATE, ENGINES, LOOP_NAMES, SHOTS, engineLoop, shotOf, loopOf, speeds } from './engines.js';

let ctx, master, game, ambient, ui, radioGain, echo, next = 0, beat = 0, noiseBuffer;
export let radioOn = true;
export const events = [];		// Things the picture has to show as well, such as a flame from the exhaust
export const debug = { voices: () => [mine, ...others].filter(Boolean).map(v => [v.type, v.f, v.rpm]), played: {}, loops: {}, get ready() { return [ready.size, jobs.length, worker ? 'worker' : 'main']; }, get ctx() { return ctx; }, get master() { return master; } };
const clamp = (v, a, b) => Math.max(a, Math.min(b, v)), smooth = (a, b, v) => { const t = clamp((v - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); };

// ---- Building sounds in the background ------------------------------------------------------
const ready = new Map(), wanted = new Set(); let jobs = [], busy = null, worker, ticket = 0;
const KINDS = { bump: 3, crash: 3, glass: 2, pole: 2, wood: 3, drum: 2, cone: 2, ball: 2, puddle: 3, pop: 4, blowoff: 2, shift: 3, stepHard: 4, stepSoft: 4, stepWet: 4, stroke: 2, bird: 4, gull: 2, gunzebra: 2, guncompacta: 2, guncaveira: 3, gunasa: 3, gunvioleta: 3, gunaco: 3, guntigre: 3, gunsussurro: 2, casing: 2, ricochet: 3, steel: 2, dirt: 2 };
const nameOf = j => j.join();
function want(job, first = false) { const k = nameOf(job); if (ready.has(k)) return; if (wanted.has(k)) { if (first) { const i = jobs.findIndex(j => nameOf(j) === k); if (i > 0) jobs.unshift(...jobs.splice(i, 1)); } return; } wanted.add(k); first ? jobs.unshift(job) : jobs.push(job); }
function done(data) { const a = busy, b = new AudioBuffer({ length: data.length, sampleRate: RATE }); b.copyToChannel(data, 0); ready.set(nameOf(a), b); busy = null; work(); }
function work()
{
	if (busy || !jobs.length || worker === undefined) return; busy = jobs.shift(); const [kind, a, b, c] = busy;
	if (worker) worker.postMessage([++ticket, ...busy]); else setTimeout(() => done(kind === 'engine' ? engineLoop(a, b, c) : kind === 'shot' ? shotOf(a, b) : loopOf(a)), 40);
}
const wantEngine = (type, first) => { const l = []; speeds(type).forEach(r => { for (const on of [1, 0]) l.push(['engine', type, r, on]); }); (first ? l.reverse() : l).forEach(j => want(j, first)); work(); };
// Called while the title is on screen. Types in order of importance.
export function prepare(types)
{
	if (!window.AudioBuffer) return; for (const n of ['door', 'latch', 'starter', 'bump', 'shift', 'crash', 'stepWet']) want(['shot', n, 0]); for (const n of LOOP_NAMES) want(['loop', n]); types.slice(0, 2).forEach(t => wantEngine(t)); for (const n in SHOTS) for (let v = 0; v < (KINDS[n] ?? 1); ++v) want(['shot', n, v]); types.slice(2).forEach(t => wantEngine(t));
	const local = () => { if (worker === null) return; worker = null; if (busy) { jobs.unshift(busy); busy = null; } work(); };
	try { const w = new Worker(new URL('./engines_worker.js', import.meta.url), { type: 'module' }); w.onmessage = ({ data: [id, s] }) => { if (worker === null) return; if (!id) { worker = w; work(); } else done(s); }; w.onerror = e => { e.preventDefault(); local(); }; let left = 4; const check = () => { if (worker === undefined) --left ? setTimeout(check, 2500) : local(); }; check(); } catch { local(); }
}

// ---- Set-up ---------------------------------------------------------------------------------
const gain = (v, to) => { const g = ctx.createGain(); g.gain.value = v; g.connect(to); return g; };
export function start()
{
	if (ctx) { ctx.resume(); return; }
	const A = window.AudioContext || window.webkitAudioContext; if (!A) return; ctx = new A({ latencyHint: 'interactive' });
	master = gain(0.8, ctx.destination); const press = ctx.createDynamicsCompressor(); press.threshold.value = -16; press.knee.value = 14; press.ratio.value = 5; press.attack.value = 0.004; press.release.value = 0.2; press.connect(master);
	game = gain(1, press); ambient = gain(1, press); ui = gain(0.8, press); radioGain = gain(0, press);
	// Echo between the buildings
	const n = Math.round(ctx.sampleRate * 0.9), ir = ctx.createBuffer(2, n, ctx.sampleRate); for (const c of [0, 1]) { const d = ir.getChannelData(c); let l = 0; for (let i = 0; i < n; ++i) { const t = i / ctx.sampleRate; l += 0.35 * ((Math.random() * 2 - 1) - l); d[i] = l * Math.exp(-t * 6.5) * (t < 0.018 ? 0 : 1); } for (const [t, a] of [[0.031, 0.8], [0.052, -0.6], [0.083, 0.5]]) d[Math.round((t + c * 0.004) * ctx.sampleRate)] += a; }
	const room = ctx.createConvolver(); room.buffer = ir; room.connect(press); echo = gain(0, room); game.connect(echo);
	noiseBuffer = ctx.createBuffer(1, ctx.sampleRate, ctx.sampleRate); const d = noiseBuffer.getChannelData(0); for (let i = 0; i < d.length; ++i) d[i] = Math.random() * 2 - 1;
}
export function setVolume(on) { if (ctx) master.gain.setTargetAtTime(on ? 0.8 : 0, ctx.currentTime, 0.05); }
export function setRadio(on) { radioOn = on; }
// Changes a value smoothly, and only when it matters
function set(param, v, k = 0.05) { if (Math.abs((param.now ?? param.value) - v) < 0.0015 * Math.max(1, Math.abs(v))) return; param.now = v; param.setTargetAtTime(v, ctx.currentTime, k); }
const loops = {};
function loop(name, v, rate = 1, k = 0.08)
{
	let l = loops[name]; debug.loops[name] = v; if (!l) { if (v < 0.002) return; const b = ready.get(`loop,${name}`); if (!b) { want(['loop', name], true); work(); return; } const s = ctx.createBufferSource(), g = gain(0, /wind|sea|rain|roof|crick|town|turbine/.test(name) ? ambient : game); s.buffer = b; s.loop = true; s.connect(g); s.start(0, Math.random() * b.duration); l = loops[name] = { s, g }; }
	set(l.g.gain, v, k); set(l.s.playbackRate, rate, k);
}

// ---- Where a sound comes from ---------------------------------------------------------------
const ear = { x: 0, y: 0, z: 0, rx: 1, rz: 0, vx: 0, vz: 0 };
function heard(x, y, z, reach = 7) { const dx = x - ear.x, dy = y - ear.y, dz = z - ear.z, d = Math.hypot(dx, dy, dz); return { d, gain: Math.min(1, reach / (reach + Math.max(0, d - 4))) * smooth(170, 90, d), pan: clamp((dx * ear.rx + dz * ear.rz) / Math.max(3, d), -1, 1) * 0.8 }; }
// Plays a one-shot. p: position in the world, or nothing for right here
export function play(name, vol = 1, { p, rate = 1, late = 0, reach, bus } = {})
{
	if (!ctx || ctx.state !== 'running' || vol < 0.004) return; const n = KINDS[name] ?? 1, k = `shot,${name},${Math.floor(Math.random() * n)}`; let b = ready.get(k); if (!b) { want(['shot', name, +k.split(',')[2]], true); work(); b = ready.get(`shot,${name},0`); if (!b) return; }
	const s = ctx.createBufferSource(), h = p ? heard(p[0], p[1], p[2], reach) : { gain: 1, pan: 0, d: 0 }, v = vol * h.gain; if (v < 0.004) return; debug.played[name] = (debug.played[name] ?? 0) + 1;
	s.buffer = b; s.playbackRate.value = rate * (0.94 + Math.random() * 0.12); let to = gain(v, bus ?? game); if (h.pan) { const q = ctx.createStereoPanner(); q.pan.value = h.pan; q.connect(to); to = q; } if (h.d > 25) { const f = ctx.createBiquadFilter(); f.type = 'lowpass'; f.frequency.value = 14000 / (1 + h.d / 30); f.connect(to); to = f; } s.connect(to); s.start(ctx.currentTime + late + h.d / 340);
}

// ---- Engines --------------------------------------------------------------------------------
class Voice
{
	// far: traffic uses fewer loops
	constructor(type, far)
	{
		this.type = type; this.e = ENGINES[type]; this.far = far; this.out = gain(0, game); this.pan = ctx.createStereoPanner(); this.pan.connect(this.out); this.filter = ctx.createBiquadFilter(); this.filter.type = 'lowpass'; this.filter.frequency.value = 12000; this.filter.connect(this.pan); this.f = 0; this.load = 0; this.rpm = this.e.idle; this.loops = null; this.born = ctx.currentTime; wantEngine(type, true);
	}
	// All loops start together. They then stay in step, because each one runs at the same engine speed.
	begin()
	{
		const list = []; speeds(this.type).forEach((r, i) => { if (!this.far || i < 5) for (const on of this.far ? [i > 1 ? 1 : 0] : [0, 1]) list.push([r, on, ready.get(`engine,${this.type},${r},${on}`)]); }); if (list.some(l => !l[2])) return false;
		const t = ctx.currentTime + 0.03; this.loops = list.map(([r, on, b]) => { const s = ctx.createBufferSource(), g = gain(0, this.filter), base = this.e.electric ? 60 * Math.max(8, Math.round(r / 60)) / b.duration : 120 * Math.max(4, Math.round((r < 1500 ? 1.7 : 1) * r / 120)) / b.duration; s.buffer = b; s.loop = true; s.connect(g); s.playbackRate.value = this.rpm / base; s.start(t); return { s, g, on, base }; }); this.steps = [...new Set(this.loops.map(l => l.base))]; return true;
	}
	update(rpm, load, vol, pan = 0, doppler = 1, bright = 12000)
	{
		this.rpm = rpm; this.load = load; set(this.out.gain, vol * this.e.vol, 0.06); set(this.pan.pan, pan, 0.1); set(this.filter.frequency, bright, 0.1); if (!this.loops && !this.begin()) return;
		const S = this.steps; let i = 0; while (i < S.length - 2 && rpm > S[i + 1]) ++i; const t = clamp(Math.log(rpm / S[i]) / Math.log(S[i + 1] / S[i]), 0, 1), a = Math.cos(t * Math.PI / 2), b = Math.sin(t * Math.PI / 2), on = Math.sin(load * Math.PI / 2), off = Math.cos(load * Math.PI / 2);
		for (const l of this.loops) { set(l.s.playbackRate, clamp(rpm / l.base * doppler, 0.05, 6), 0.03); set(l.g.gain, (l.base === S[i] ? a : l.base === S[i + 1] ? b : 0) * (this.far ? 1 : l.on ? on : off), 0.04); }
	}
	stop() { const t = ctx.currentTime; this.out.gain.setTargetAtTime(0, t, 0.09); for (const l of this.loops ?? []) l.s.stop(t + 0.7); setTimeout(() => this.out.disconnect(), 900); }
}
let mine = null, others = [], gear = 0, shiftCut = 0, lastGas = 0, crackle = 0, running = 0, was = {};
export function engineOn(type)
{
	if (!ctx) return; mine?.stop(); mine = new Voice(type); gear = 0; const moto = type === 'moto'; if (!moto) { play('door', 0.75); play('latch', 0.3, { late: 0.32 }); } else play('latch', 0.5); running = ctx.currentTime + (moto ? 0.55 : 1.05);
	if (type !== 'faisca') play('starter', 0.5, { late: moto ? 0.12 : 0.45, rate: { raio: 1.7, moto: 1.45, vento: 1.2, trovao: 0.85, picape: 0.8, jipe: 0.85, besouro: 0.95 }[type] ?? 1.05 }); else play('chime', 0.35, { late: 0.5 });
}
export function engineOff(type) { if (!ctx) return; mine?.stop(); mine = null; horn(false); if (type === 'moto') play('latch', 0.5, { late: 0.3 }); else { play('latch', 0.3, { late: 0.12 }); play('door', 0.8, { late: 0.4 }); } }
export const wantVoice = type => wantEngine(type, true);

let horns = null;
export function horn(on, type)
{
	if (!ctx || !!horns === on) return; const t = ctx.currentTime; if (!on) { horns.g.gain.setTargetAtTime(0, t, 0.02); horns.o.forEach(o => o.stop(t + 0.2)); horns = null; return; }
	horns = tone(type, 0.2, game);
}
function tone(type, vol, to) { const f = ctx.createBiquadFilter(), g = gain(0, to), t = ctx.currentTime; f.type = 'bandpass'; f.frequency.value = 1500; f.Q.value = 0.5; f.connect(g); g.gain.setTargetAtTime(vol, t, 0.012); return { g, o: ENGINES[type].horn.map(q => { const o = ctx.createOscillator(); o.type = 'sawtooth'; o.frequency.value = q; o.connect(f); o.start(t); return o; }) }; }
// Another driver: one or two impatient beeps
export function beep(type, p) { if (!ctx || ctx.state !== 'running') return; const h = heard(...p, 12); if (h.gain < 0.02) return; const q = ctx.createStereoPanner(); q.pan.value = h.pan; q.connect(game); debug.played.horn = (debug.played.horn ?? 0) + 1; const h2 = tone(type, 0.3 * h.gain, q), t = ctx.currentTime, twice = Math.random() < 0.6; h2.g.gain.setTargetAtTime(0, t + (twice ? 0.13 : 0.45), 0.02); if (twice) { h2.g.gain.setTargetAtTime(0.3 * h.gain, t + 0.24, 0.012); h2.g.gain.setTargetAtTime(0, t + 0.6, 0.02); } h2.o.forEach(o => o.stop(t + 0.9)); }

function pluck(freq, t, len, vol, type = 'triangle', to = ui)
{
	const o = ctx.createOscillator(), g = ctx.createGain(); o.type = type; o.frequency.value = freq;
	g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(vol, t + 0.008); g.gain.exponentialRampToValueAtTime(0.0006, t + len);
	o.connect(g); g.connect(to); o.start(t); o.stop(t + len);
}
function tick(t, vol, freq) { const s = ctx.createBufferSource(), f = ctx.createBiquadFilter(), g = ctx.createGain(); s.buffer = noiseBuffer; f.type = 'highpass'; f.frequency.value = freq; g.gain.setValueAtTime(vol, t); g.gain.exponentialRampToValueAtTime(0.001, t + 0.06); s.connect(f); f.connect(g); g.connect(radioGain); s.start(t, Math.random()); s.stop(t + 0.07); }

const NOTE = n => 440 * 2 ** ((n - 69) / 12);
const CHORDS = [[45, 60, 64, 67, 71], [50, 60, 65, 69, 72], [43, 59, 65, 69, 74], [48, 59, 64, 67, 74], [53, 60, 64, 69, 72], [47, 57, 62, 65, 69], [52, 56, 62, 68, 71], [45, 60, 64, 67, 71]];
const COMP = [1, 0, 0, 1, 0, 0, 1, 0, 0, 1, 0, 0, 1, 0, 0, 0], LEAD = [76, 0, 74, 72, 0, 71, 0, 72, 0, 74, 0, 0, 69, 0, 0, 0, 77, 0, 76, 74, 0, 72, 0, 74, 0, 76, 0, 0, 71, 0, 67, 0];

function music(car)
{
	const t = ctx.currentTime; set(radioGain.gain, radioOn && car ? 0.2 : 0, 0.2); if (!radioOn || !car) { next = 0; return; }
	if (next < t) next = t + 0.05;
	while (next < t + 0.25)
	{
		const step = beat % 16, bar = Math.floor(beat / 16), c = CHORDS[bar % 8];
		if (step === 0 || step === 8) pluck(NOTE(step ? c[0] + 7 : c[0]), next, 0.5, 0.3, 'triangle', radioGain);
		if (COMP[step]) c.slice(1).forEach((n, i) => pluck(NOTE(n), next + i * 0.006, 0.35, 0.07, 'triangle', radioGain));
		tick(next, step % 4 === 2 ? 0.22 : 0.1, 6000);
		const l = LEAD[(beat + (bar % 4 > 1 ? 16 : 0)) % 32]; if (l && bar % 8 > 1) pluck(NOTE(l), next, 0.55, 0.11, 'sine', radioGain);
		next += 60 / 104 / 4; ++beat;
	}
}

// ---- Every frame ----------------------------------------------------------------------------
// s.car: null, or { type, rev 0..1, gas, brake, hand, nitro, speed, forward, gear, free, ground: share of the wheels per surface, slip: [hard, loose], scrape }
// s.traffic: [{ id, type, x, y, z, vx, vz, v }]
let birdIn = 4, thunderIn = 25, gullIn = 6, fly = 0;
export function update(dt, s)
{
	if (!ctx || ctx.state !== 'running') return;
	const t = ctx.currentTime, on = s.active ? 1 : 0; set(game.gain, on, 0.06); set(ambient.gain, on, 0.12); Object.assign(ear, s.ear); set(echo.gain, 0.1 + 0.32 * s.town, 0.4); music(on && s.car); if (!on) { horn(false); return; }
	const c = s.car, wet = s.rain, v = c ? c.speed : 0;
	if (mine && c)
	{
		const e = mine.e, live = t >= running; fly += ((c.free ? c.gas * 0.8 : c.rev) - fly) * (1 - Math.exp(-dt * (c.free ? 5 : 11)));
		if (c.gear !== gear) { if (gear > 0 && c.gear > gear && live && !e.electric) { shiftCut = 0.16; play('shift', 0.28); if (e.turbo) play('blowoff', 0.3); if (e.pops && Math.random() < e.pops) backfire(0.6); } else if (live && !e.electric && c.gear > 0) play('shift', 0.16); gear = c.gear; }
		shiftCut = Math.max(0, shiftCut - dt); if (lastGas > 0.5 && c.gas < 0.1 && live) { if (e.turbo && fly > 0.35) play('blowoff', 0.42); if (e.pops && fly > 0.45) crackle = 0.9; } lastGas = c.gas;
		if ((crackle = Math.max(0, crackle - dt)) > 0 && Math.random() < dt * 11 * e.pops) backfire(0.35 + 0.5 * Math.random());
		const rpm = e.electric ? 300 + 11700 * clamp(v / 50, 0, 1) : e.idle * (1 + 0.012 * Math.sin(t * 7.3) + 0.008 * Math.sin(t * 17.1)) + (e.red - e.idle) * clamp(fly, 0, 1.03), load = shiftCut > 0 ? 0 : clamp(c.gas, 0, 1);
		mine.update(rpm, mine.load + (load - mine.load) * (1 - Math.exp(-dt * 14)), live ? (e.electric ? 0.12 + 0.75 * smooth(0, 6, v) : 0.6 + 0.35 * load + 0.2 * fly) : 0, 0, 1, 4500 + 9000 * load);
	}
	function backfire(k) { play('pop', k * 0.8); events.push(k); }
	// Tyres
	const G = c?.ground ?? [0, 0, 0, 0], roll = smooth(0.4, 24, v), r = 0.72 + v * 0.013; loop('asphalt', G[0] * roll * 0.42, r); loop('wet', (G[0] + G[1] * 0.5) * (0.1 + 0.9 * wet) * smooth(2, 26, v) * 0.36, 0.8 + v * 0.008); loop('stones', G[1] * smooth(0.4, 14, v) * 0.6, 0.6 + v * 0.03); loop('dirt', (G[2] * 0.55 + G[3] * 0.75) * smooth(0.4, 15, v), 0.7 + v * 0.018); loop('sand', (G[2] * 0.3 + G[3] * 0.45) * smooth(0.4, 17, v), 0.8 + v * 0.01);
	const [hard, loose] = c?.slip ?? [0, 0]; loop('squeal', hard * (0.42 - 0.2 * wet), 0.82 + 0.2 * hard + v * 0.004, 0.05); loop('slide', loose * 0.6 + hard * wet * 0.18, 0.8 + loose * 0.3, 0.05); loop('scrape', c ? c.scrape * 0.55 : 0, 0.8 + v * 0.015, 0.03); loop('nitro', c?.nitro ? 0.4 : 0, 1, 0.05);
	loop('brake', c && c.brake > 0.3 && /jipe|besouro|perua|picape/.test(c.type) ? smooth(0.5, 2, v) * smooth(8, 4, v) * 0.1 : 0, 0.9 + v * 0.02, 0.05);
	if (c && c.hand !== was.hand) play(c.hand ? 'ratchet' : 'latch', c.hand ? 0.22 : 0.18); was.hand = c?.hand;
	// Places and weather
	const air = Math.max(v, s.fall); loop('wind', Math.min(0.75, 0.05 + air * air * 0.00032 + s.altitude * 0.0016), 0.75 + air * 0.012, 0.3); loop('sea', s.sea * 0.6, 1, 0.5); loop('rain', wet * (c && c.type !== 'moto' && c.type !== 'raio' ? 0.16 : 0.26), 1, 0.4); loop('roof', c && c.type !== 'moto' && c.type !== 'raio' ? wet * 0.17 : 0, 1, 0.3); loop('crickets', s.night * (1 - s.town * 0.8) * (1 - 0.6 * wet) * (1 - roll) * 0.13, 1, 0.8); loop('town', s.town * 0.13, 1, 0.8); loop('siren', (s.siren ?? 0) * 0.26, 1, 0.15); loop('alarm', (s.alarm ?? 0) * 0.3, 1, 0.1); loop('turbine', s.turbine * 0.5, 1, 0.5);
	if ((birdIn -= dt) < 0) { birdIn = 1.5 + Math.random() * 6 * (1 + 2 * wet); if (s.night < 0.5 && s.trees) { const a = Math.random() * 6.28; play('bird', 0.13 * (1 - 0.5 * wet), { p: [ear.x + Math.cos(a) * 14, ear.y + 5, ear.z + Math.sin(a) * 14], bus: ambient, rate: 0.85 + Math.random() * 0.3 }); } }
	if ((gullIn -= dt) < 0) { gullIn = 7 + Math.random() * 16; if (s.sea > 0.3 && s.night < 0.6) play('gull', 0.16, { p: [ear.x + 30 * Math.random() - 15, ear.y + 14, ear.z + 22], bus: ambient }); }
	if ((thunderIn -= dt) < 0) { thunderIn = 35 + Math.random() * 60; if (wet > 0.5) play('thunder', 0.4 + 0.3 * Math.random(), { bus: ambient, rate: 0.75 + Math.random() * 0.4 }); }
	// Other cars: the three closest ones have a voice
	const near = s.traffic.map(o => ({ o, h: heard(o.x, o.y, o.z, 6) })).filter(q => q.h.d < 85).sort((a, b) => a.h.d - b.h.d).slice(0, 3);
	others = others.filter(x => { if (near.some(q => q.o.id === x.id)) return true; x.stop(); x.hiss?.s.stop(t + 0.6); return false; });
	for (const { o, h } of near)
	{
		let x = others.find(q => q.id === o.id); if (!x) { x = new Voice(o.type, true); x.id = o.id; x.g = 0; others.push(x); const b = ready.get('loop,wet'); if (b) { const q = ctx.createBufferSource(), g = gain(0, x.pan); q.buffer = b; q.loop = true; q.connect(g); q.start(0, Math.random()); x.hiss = { s: q, g }; } }
		const dx = o.x - ear.x, dz = o.z - ear.z, l = Math.max(1, h.d), away = ((o.vx - ear.vx) * dx + (o.vz - ear.vz) * dz) / l, gearAt = o.v / 4.2, rev = clamp(0.12 + (o.v < 0.3 ? -0.12 : 0.24 + 0.32 * (gearAt % 1)), 0, 1), e = x.e; x.g += (rev - x.g) * (1 - Math.exp(-dt * 4));
		x.update(e.electric ? 300 + o.v * 230 : e.idle + (e.red - e.idle) * x.g, 0.5, h.gain * 0.62, h.pan, clamp(340 / (340 + away), 0.8, 1.25), 11000 / (1 + h.d / 35)); if (x.hiss) set(x.hiss.g.gain, smooth(1, 14, o.v) * (0.03 + 0.42 * wet), 0.1);
	}
}
const seq = (notes, gap, type, vol) => { if (ctx) notes.forEach((n, i) => pluck(NOTE(n), ctx.currentTime + i * gap, 0.35, vol, type)); };

export const sfx = { pick: () => seq([76, 81, 88], 0.07, 'triangle', 0.25), win: () => seq([67, 72, 76, 79, 84], 0.1, 'triangle', 0.25), fail: () => seq([60, 56, 51], 0.16, 'sawtooth', 0.08), tap: () => seq([84], 0, 'triangle', 0.12), check: () => seq([79, 84], 0.07, 'square', 0.06), go: () => seq([72], 0, 'square', 0.08) };
// How hard the car was hit decides what breaks
let struck = 0;
export function crash(hit, p)
{
	if (!ctx || ctx.currentTime < struck) return; struck = ctx.currentTime + 0.14; const k = clamp(hit / 16, 0.15, 1);
	if (hit < 6) { play('bump', 0.5 + k, { p }); play('crash', 0.22 * k, { p, rate: 1.4 }); } else { play('crash', 0.55 + 0.55 * k, { p, rate: 1.1 - 0.25 * k }); play('bump', 0.8, { p }); } if (hit > 11) play('glass', 0.3 + 0.35 * k, { p, late: 0.03 }); if (hit > 17) play('cone', 0.4, { p, late: 0.45 });
}
