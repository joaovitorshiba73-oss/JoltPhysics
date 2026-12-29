// All sound is synthesized: engine, wind, sea, effects and a small samba-canção radio loop.
let ctx, master, engine, engine2, engineGain, engineFilter, windGain, seaGain, radioGain, skidGain, next = 0, beat = 0;
export let radioOn = true;

export function start()
{
	if (ctx) { ctx.resume(); return; }
	const A = window.AudioContext || window.webkitAudioContext; if (!A) return;
	ctx = new A();
	master = ctx.createGain(); master.gain.value = 0.7; master.connect(ctx.destination);
	const gain = (v, to = master) => { const g = ctx.createGain(); g.gain.value = v; g.connect(to); return g; };
	engineGain = gain(0); engineFilter = ctx.createBiquadFilter(); engineFilter.type = 'lowpass'; engineFilter.connect(engineGain);
	const osc = type => { const o = ctx.createOscillator(); o.type = type; o.connect(engineFilter); o.start(); return o; };
	engine = osc('sawtooth'); engine2 = osc('square');
	const buf = ctx.createBuffer(1, ctx.sampleRate * 2, ctx.sampleRate), d = buf.getChannelData(0); let last = 0;
	for (let i = 0; i < d.length; ++i) { last = last * 0.96 + (Math.random() * 2 - 1) * 0.12; d[i] = last; }
	const noise = (freq, type) => { const s = ctx.createBufferSource(), f = ctx.createBiquadFilter(), g = gain(0); s.buffer = buf; s.loop = true; f.type = type; f.frequency.value = freq; s.connect(f); f.connect(g); s.start(); return g; };
	windGain = noise(700, 'bandpass'); seaGain = noise(420, 'lowpass'); skidGain = noise(1900, 'bandpass');
	radioGain = gain(0); start.noise = buf;
}
export function setVolume(on) { if (ctx) master.gain.setTargetAtTime(on ? 0.7 : 0, ctx.currentTime, 0.05); }
export function setRadio(on) { radioOn = on; }

function pluck(freq, t, len, vol, type = 'triangle', to = master)
{
	const o = ctx.createOscillator(), g = ctx.createGain(); o.type = type; o.frequency.value = freq;
	g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(vol, t + 0.008); g.gain.exponentialRampToValueAtTime(0.0006, t + len);
	o.connect(g); g.connect(to); o.start(t); o.stop(t + len);
}
function tick(t, vol, freq) { const s = ctx.createBufferSource(), f = ctx.createBiquadFilter(), g = ctx.createGain(); s.buffer = start.noise; f.type = 'highpass'; f.frequency.value = freq; g.gain.setValueAtTime(vol, t); g.gain.exponentialRampToValueAtTime(0.001, t + 0.06); s.connect(f); f.connect(g); g.connect(radioGain); s.start(t, Math.random()); s.stop(t + 0.07); }

const NOTE = n => 440 * 2 ** ((n - 69) / 12);
const CHORDS = [[45, 60, 64, 67, 71], [50, 60, 65, 69, 72], [43, 59, 65, 69, 74], [48, 59, 64, 67, 74], [53, 60, 64, 69, 72], [47, 57, 62, 65, 69], [52, 56, 62, 68, 71], [45, 60, 64, 67, 71]];
const COMP = [1, 0, 0, 1, 0, 0, 1, 0, 0, 1, 0, 0, 1, 0, 0, 0], LEAD = [76, 0, 74, 72, 0, 71, 0, 72, 0, 74, 0, 0, 69, 0, 0, 0, 77, 0, 76, 74, 0, 72, 0, 74, 0, 76, 0, 0, 71, 0, 67, 0];

export function update(s)
{
	if (!ctx || ctx.state !== 'running') return;
	const t = ctx.currentTime, set = (p, v, k = 0.06) => p.setTargetAtTime(v, t, k);
	const f = s.car ? 28 + s.rpm / 6500 * 105 : 28;
	set(engine.frequency, f); set(engine2.frequency, f * 0.5); set(engineFilter.frequency, 180 + f * 6 + s.throttle * 500);
	set(engineGain.gain, s.car ? 0.05 + s.throttle * 0.06 : 0); set(windGain.gain, Math.min(0.9, s.speed * s.speed * 0.0006 + s.altitude * 0.001)); set(seaGain.gain, s.sea * (0.55 + 0.25 * Math.sin(t * 0.7)), 0.3); set(skidGain.gain, s.skid * 0.5);
	set(radioGain.gain, radioOn && s.car ? 0.5 : 0, 0.2);
	if (!radioOn || !s.car) { next = 0; return; }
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
const seq = (notes, gap, type, vol) => { if (ctx) notes.forEach((n, i) => pluck(NOTE(n), ctx.currentTime + i * gap, 0.35, vol, type)); };
export const sfx = { pick: () => seq([76, 81, 88], 0.07, 'triangle', 0.25), win: () => seq([67, 72, 76, 79, 84], 0.1, 'triangle', 0.25), fail: () => seq([60, 56, 51], 0.16, 'sawtooth', 0.08), tap: () => seq([84], 0, 'triangle', 0.12), check: () => seq([79, 84], 0.07, 'square', 0.06), go: () => seq([72], 0, 'square', 0.08), hit: v => { if (ctx) pluck(70, ctx.currentTime, 0.18, Math.min(0.5, v), 'triangle'); } };
