// Engine sounds, made from how an engine works. Every cylinder releases a pressure pulse at its own crank angle. The pulses run through the
// exhaust pipes, which echo them back, then through the silencer. Valves, injectors, intake air, turbo and gears are added on top.
// The result is a set of seamless loops at several engine speeds, with and without throttle, that the mixer blends while driving.
export const RATE = 32000;

// fire: crank angles in degrees. bank: which pipe a cylinder uses. pipe: lengths in metres. mute: silencer cut-off in Hz. rough: uneven combustion.
export const ENGINES = {
	jipe: { fire: [0, 180, 360, 540], pipe: [2.6], mute: 950, idle: 760, red: 4300, rough: 0.16, knock: 0.75, ticks: 0.3, intake: 0.5, echo: 0.6, drive: 1.6, vol: 1, horn: [330, 392] },
	besouro: { fire: [0, 180, 360, 540], bank: [0, 1, 0, 1], pipe: [0.75, 1.25], mute: 1700, idle: 820, red: 4700, rough: 0.2, ticks: 0.75, intake: 0.35, fan: [11.3, 0.07], echo: 0.72, drive: 1.5, vol: 0.85, horn: [415] },
	picape: { fire: [0, 180, 360, 540], pipe: [3.4], mute: 700, idle: 680, red: 3900, rough: 0.12, knock: 1, ticks: 0.2, intake: 0.6, turbo: [21, 0.16], echo: 0.55, drive: 1.9, vol: 1.05, horn: [277, 349] },
	raio: { fire: [0, 72, 144, 216, 288, 360, 432, 504, 576, 648], bank: [0, 1, 0, 1, 0, 1, 0, 1, 0, 1], pipe: [0.55, 0.6], mute: 9000, idle: 3600, red: 14500, rough: 0.07, ticks: 0.12, intake: 0.9, gear: [6.7, 0.1], echo: 0.78, drive: 2.6, vol: 0.95, pops: 0.5, horn: [520] },
	vento: { fire: [0, 60, 120, 180, 240, 300, 360, 420, 480, 540, 600, 660], bank: [0, 1, 0, 1, 0, 1, 0, 1, 0, 1, 0, 1], pipe: [0.85, 0.92], mute: 4800, idle: 950, red: 8800, rough: 0.07, ticks: 0.2, intake: 0.9, echo: 0.76, drive: 2.2, vol: 1, pops: 0.45, horn: [440, 554] },
	trovao: { fire: [0, 90, 180, 270, 360, 450, 540, 630], bank: [0, 1, 1, 0, 1, 0, 0, 1], pipe: [1.5, 1.62], mute: 1900, idle: 640, red: 6000, rough: 0.15, ticks: 0.15, intake: 0.7, echo: 0.72, drive: 2.4, vol: 1.15, pops: 0.35, horn: [349, 440] },
	farol: { fire: [0, 180, 360, 540], pipe: [2.9], mute: 800, idle: 740, red: 6500, rough: 0.05, ticks: 0.14, intake: 0.45, echo: 0.5, drive: 1.1, vol: 0.7, horn: [392, 494] },
	pulga: { fire: [0, 240, 480], pipe: [2.1], mute: 1250, idle: 860, red: 6300, rough: 0.12, ticks: 0.3, intake: 0.5, echo: 0.62, drive: 1.4, vol: 0.75, horn: [466] },
	serrano: { fire: [0, 120, 240, 360, 480, 600], bank: [0, 1, 0, 1, 0, 1], pipe: [2.3, 2.5], mute: 1100, idle: 680, red: 6300, rough: 0.06, ticks: 0.12, intake: 0.6, echo: 0.6, drive: 1.6, vol: 0.85, horn: [311, 392] },
	cascalho: { fire: [0, 180, 360, 540], pipe: [1.25], mute: 3600, idle: 1300, red: 7800, rough: 0.2, ticks: 0.3, intake: 0.8, turbo: [16, 0.2], gear: [5.3, 0.05], echo: 0.76, drive: 2.7, vol: 1.05, pops: 1, horn: [494, 622] },
	perua: { fire: [0, 180, 360, 540], bank: [0, 1, 1, 0], pipe: [1.0, 1.7], mute: 1000, idle: 780, red: 4500, rough: 0.24, ticks: 0.6, intake: 0.3, fan: [9.7, 0.09], gear: [3.9, 0.035], echo: 0.68, drive: 1.4, vol: 0.85, horn: [370] },
	minuano: { fire: [0, 60, 120, 180, 240, 300, 360, 420, 480, 540, 600, 660], bank: [0, 1, 0, 1, 0, 1, 0, 1, 0, 1, 0, 1], pipe: [0.62, 0.71], mute: 6400, idle: 1050, red: 8300, rough: 0.1, ticks: 0.22, intake: 1.1, gear: [4.7, 0.06], echo: 0.8, drive: 2.6, vol: 1.05, pops: 0.8, horn: [494, 659] },
	marimbondo: { fire: [0, 120, 240, 360, 480, 600], bank: [0, 0, 0, 1, 1, 1], pipe: [0.95, 1.08], mute: 3900, idle: 900, red: 8000, rough: 0.13, ticks: 0.6, intake: 0.85, fan: [10.3, 0.08], turbo: [18, 0.09], echo: 0.77, drive: 2.3, vol: 1, pops: 0.6, horn: [466, 587] },
	faisca: { electric: true, idle: 300, red: 12000, vol: 0.55, horn: [523, 659] },
	moto: { fire: [0, 180], pipe: [0.95], mute: 3200, idle: 1300, red: 10500, rough: 0.12, ticks: 0.4, intake: 0.6, echo: 0.72, drive: 2, vol: 0.85, pops: 0.25, horn: [587] },
};

let seed = 1; const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647, gauss = () => rnd() + rnd() + rnd() - 1.5;
export const reseed = n => { seed = n; };
// One pole filters over a loop. They run twice, so that the end meets the start.
const lowpass = (a, f) => { const k = 1 - Math.exp(-2 * Math.PI * f / RATE), n = a.length, o = new Float32Array(n); let y = 0; for (let i = 0; i < 2 * n; ++i) { y += k * (a[i % n] - y); o[i % n] = y; } return o; };
const highpass = (a, f) => { const l = lowpass(a, f); return l.map((v, i) => a[i] - v); };
const noise = n => { const a = new Float32Array(n); for (let i = 0; i < n; ++i) a[i] = rnd() * 2 - 1; return a; };

// A loop at one engine speed. load: 0 off the throttle, 1 full throttle.
export function engineLoop(type, rpm, load)
{
	const e = ENGINES[type], turn = 60 / rpm; reseed(type.length * 977 + Math.round(rpm) + load * 13);
	if (e.electric) return motorLoop(rpm, load);
	const cycle = 2 * turn, count = Math.max(4, Math.round((rpm < 1500 ? 1.7 : 1) / cycle)), n = Math.round(count * cycle * RATE), per = n / count, out = new Float32Array(n), hiss = noise(n), banks = e.pipe.map(() => new Float32Array(n)), ticks = new Float32Array(n), knock = new Float32Array(n), breath = new Float32Array(n);
	const rise = 0.00022 + 0.12 / rpm, fall = 0.0011 + 2.1 / rpm, k = e.fire.length, uneven = e.rough * (load ? 0.75 : 1.5), body = e.fire.map(() => 1 + gauss() * e.rough * 0.7);
	for (let c = 0; c < count; ++c) for (let i = 0; i < k; ++i)
	{
		const at = (c + e.fire[i] / 720) * per + gauss() * e.rough * 0.0025 * per, a = body[i] * (1 + gauss() * uneven) * (load ? 1 : 0.42), b = banks[e.bank?.[i] ?? 0], len = Math.min(n, Math.ceil(fall * 6 * RATE));
		for (let j = 0; j < len; ++j) { const t = j / RATE, q = ((Math.floor(at) + j) % n + n) % n, p = (1 - Math.exp(-t / rise)) * Math.exp(-t / fall); b[q] += a * p * (1 + hiss[q] * (load ? 0.4 : 0.15)); breath[q] += p * a; }
		if (e.knock) { const f1 = 1650 + 220 * gauss(), f2 = 2900 + 300 * gauss(), g = e.knock * (0.7 + 0.6 * rnd()) * (load ? 0.9 : 1); for (let j = 0; j < 260; ++j) { const t = j / RATE; knock[(((Math.floor(at) - 40 + j) % n) + n) % n] += g * Math.exp(-t * 900) * (Math.sin(6.283 * f1 * t) + 0.6 * Math.sin(6.283 * f2 * t)); } }
		for (const o of [0.18, 0.43]) { const g = e.ticks * (0.5 + rnd()), f = 2600 + 2400 * rnd(), s = Math.floor(at + o * per / Math.max(2, k / 2)); for (let j = 0; j < 90; ++j) { const t = j / RATE; ticks[(s + j) % n] += g * Math.exp(-t * 2600) * Math.sin(6.283 * f * t); } }
	}
	// Pipes: the open end sends every pulse back upside down
	banks.forEach((x, b) =>
	{
		const delay = Math.max(2, Math.round(2 * e.pipe[b] / 510 * RATE)), y = new Float32Array(n), keep = Math.exp(-2 * Math.PI * Math.min(9000, e.mute * 2.2) / RATE); let l = 0;
		for (let i = 0; i < 4 * n; ++i) { const q = i % n, back = y[((q - delay) % n + n) % n]; l = back + (l - back) * keep; y[q] = x[q] - e.echo * l; } for (let i = 0; i < n; ++i) out[i] += y[i];
	});
	let s = highpass(lowpass(out, e.mute * (load ? 1.35 : 0.75)), 28); s = highpass(lowpass(s, e.mute * 2.5), 28); let peak = 0; for (const v of s) peak = Math.max(peak, Math.abs(v));
	const drive = e.drive * (load ? 1 : 0.55), air = lowpass(highpass(hiss, 350), 1500 + rpm * 0.25), rough = lowpass(noise(n), 2400), w = 2 * Math.PI * 2 * count / n;		// w: crank turns
	for (let i = 0; i < n; ++i)
	{
		let v = Math.tanh(s[i] / peak * drive) / Math.tanh(drive); v += e.intake * (load ? 0.3 : 0.06) * air[i] * (0.4 + Math.min(1.4, breath[i])) + ticks[i] * 0.09 + knock[i] * 0.075 + rough[i] * 0.03;
		for (const x of [e.turbo, e.gear, e.fan]) if (x) { const m = Math.round(x[0] * count * 2) / (count * 2), g = x[1] * (x === e.fan ? 0.8 : load ? 1 : 0.35); v += g * (Math.sin(w * m * i) + 0.35 * Math.sin(w * m * 2 * i)) + (x === e.turbo ? g * 0.5 * air[i] : 0); }
		out[i] = v;
	}
	return level(out, load ? 0.24 : 0.15);
}
// Electric: magnetic whine from the poles, inverter tone, and reduction gears
function motorLoop(rpm, load)
{
	const turns = Math.max(8, Math.round(rpm / 60)), n = Math.round(turns * 60 / rpm * RATE), w = 2 * Math.PI * turns / n, out = new Float32Array(n), hiss = lowpass(highpass(noise(n), 300), 900), g = load ? 1 : 0.45, whine = Math.round(9.4 * turns) / turns;
	for (let i = 0; i < n; ++i) { const a = w * i; out[i] = g * (0.5 * Math.sin(8 * a) + 0.22 * Math.sin(24 * a + 0.4 * Math.sin(a)) + 0.12 * Math.sin(48 * a)) + 0.28 * Math.sin(whine * a + 0.3 * Math.sin(2 * a)) + 0.35 * Math.sin(4 * a) + hiss[i] * 0.5; }
	return level(out, load ? 0.16 : 0.09);
}
function level(a, rms) { let s = 0; for (const v of a) s += v * v; const k = rms / Math.sqrt(s / a.length || 1); for (let i = 0; i < a.length; ++i) a[i] = Math.max(-1, Math.min(1, a[i] * k)); return a; }
export const speeds = type => { const { idle, red } = ENGINES[type], n = 6; return Array.from({ length: n }, (_, i) => idle * (red / idle) ** (i / (n - 1))); };

// ---- Everything else ------------------------------------------------------------------------
// One-shot sounds: a list of decaying tones plus shaped noise
const shot = (seconds, fn) => { const a = new Float32Array(Math.round(seconds * RATE)); fn(a); const f = Math.min(200, a.length >> 2); for (let i = 0; i < f; ++i) a[a.length - 1 - i] *= i / f; return a; };
const ping = (a, at, f, decay, amp, bend = 0) => { const s = Math.floor(at * RATE), n = Math.min(a.length - s, Math.ceil(7 * RATE / decay)); let ph = rnd() * 6.283; for (let i = 0; i < n; ++i) { const t = i / RATE; ph += 6.283 * f * (1 + bend * Math.exp(-t * 30)) / RATE; a[s + i] += amp * Math.exp(-t * decay) * Math.min(1, i / 12) * Math.sin(ph); } };
const burst = (a, at, attack, decay, amp, low, high) => { const s = Math.floor(at * RATE), n = Math.min(a.length - s, Math.ceil((attack + 7 / decay) * RATE)); if (n < 2) return; const x = lowpass(highpass(noise(n), high), low); for (let i = 0; i < n; ++i) { const t = i / RATE; a[s + i] += amp * x[i] * (t < attack ? t / attack : Math.exp(-(t - attack) * decay)); } };
const norm = (a, peak = 0.9) => { let m = 0; for (const v of a) m = Math.max(m, Math.abs(v)); for (let i = 0; i < a.length; ++i) a[i] *= peak / (m || 1); return a; };

const gunshot = (v, g) => shot(g.len, a => { burst(a, 0, 0.0003, 150, 1.5, g.crack, 900); burst(a, 0, 0.0008, 30, 2.2, g.body * (1 + v * 0.06), 70); ping(a, 0, g.boom, 17, g.low, 1.6); burst(a, 0.012, 0.012, g.tail, 0.5, g.body * 0.6, 60); burst(a, 0.09 + v * 0.008, 0.02, g.tail * 0.8, 0.16, g.body * 0.45, 90); for (let i = 0; i < a.length; ++i) a[i] = Math.tanh(a[i] * 2.4); });

export const SHOTS = {
	bump: v => shot(0.35, a => { ping(a, 0, 62 + v * 9, 22, 1, 0.8); burst(a, 0, 0.002, 45, 0.6, 700, 60); ping(a, 0.02, 240 + 60 * v, 40, 0.18); }),
	crash: v => shot(1.1, a => { ping(a, 0, 52 + v * 6, 13, 1, 1.4); burst(a, 0, 0.002, 16, 1.5, 2600, 120); burst(a, 0.04 + 0.02 * v, 0.004, 9, 0.8, 5200, 700); for (let i = 0; i < 26; ++i) ping(a, rnd() ** 2 * 0.22, 170 * 2 ** (rnd() * 4), 14 + rnd() * 34, 0.16 * rnd()); for (let i = 0; i < 9; ++i) burst(a, 0.05 + rnd() * 0.5, 0.001, 70, 0.35 * rnd(), 4500, 900); }),
	glass: v => shot(1.3, a => { burst(a, 0, 0.001, 38, 0.8, 12000, 2500); for (let i = 0; i < 60; ++i) ping(a, 0.01 + rnd() ** 1.7 * 0.9, 2600 * 2 ** (rnd() * 1.9), 40 + rnd() * 70, 0.22 * rnd()); void v; }),
	pole: v => shot(1.8, a => { burst(a, 0, 0.001, 40, 1, 3000, 200); [1, 2.76, 5.4, 8.93, 13.3].forEach((m, i) => ping(a, 0, (148 + v * 17) * m, 2.6 + i * 1.7, 0.7 / (i + 1))); ping(a, 0, 70, 20, 0.8); }),
	wood: v => shot(0.4, a => { for (const f of [190, 330, 540, 910]) ping(a, 0, f * (1 + v * 0.07), 38 + f * 0.03, 0.5); burst(a, 0, 0.001, 60, 0.9, 1800, 150); burst(a, 0.05, 0.001, 50, 0.3, 2500, 400); }),
	drum: v => shot(0.9, a => { [1, 1.59, 2.3, 3.1, 4.2].forEach((m, i) => ping(a, 0, (112 + v * 11) * m, 7 + i * 4, 0.6 / (i + 1))); burst(a, 0, 0.001, 50, 0.6, 3500, 250); }),
	cone: v => shot(0.22, a => { ping(a, 0, 260 + v * 40, 42, 0.8, 0.5); burst(a, 0, 0.001, 65, 0.6, 2600, 300); }),
	ball: v => shot(0.3, a => { ping(a, 0, 150 + v * 15, 20, 1, 0.7); ping(a, 0, 410, 40, 0.3); }),
	splash: v => shot(1.4, a => { burst(a, 0, 0.02, 5, 1, 2600, 180); burst(a, 0.06, 0.05, 3.6, 0.6, 7000, 1400); for (let i = 0; i < 26; ++i) ping(a, 0.1 + rnd() * 0.8, 500 + rnd() * 1500, 45, 0.09, -0.35); void v; }),
	puddle: v => shot(0.45, a => { burst(a, 0, 0.012, 13, 1, 5200, 500); burst(a, 0.03, 0.03, 10, 0.5, 9000, 2500); void v; }),
	pop: v => shot(0.3, a => { burst(a, 0, 0.0006, 42, 1.6, 3200, 60); ping(a, 0, 88 + v * 13, 30, 1, 1.2); burst(a, 0.03 + v * 0.012, 0.0006, 55, 0.7, 2600, 100); }),
	blowoff: v => shot(0.55, a => { const x = lowpass(highpass(noise(a.length), 1100), 6500); for (let i = 0; i < a.length; ++i) { const t = i / RATE; a[i] += x[i] * Math.min(1, t / 0.012) * Math.exp(-t * 8.5) * (0.65 + 0.35 * Math.sin(6.283 * (34 + v * 5) * t * (1 - t * 0.5))); } ping(a, 0, 2300, 9, 0.08, -0.2); }),
	shift: v => shot(0.14, a => { ping(a, 0, 165 + v * 20, 55, 0.7); burst(a, 0, 0.001, 90, 0.7, 2200, 200); burst(a, 0.045, 0.001, 110, 0.4, 3000, 500); }),
	door: v => shot(0.42, a => { burst(a, 0, 0.001, 120, 0.4, 4000, 900); ping(a, 0.07, 82 + v * 6, 24, 1, 0.5); burst(a, 0.07, 0.002, 38, 0.8, 900, 60); burst(a, 0.085, 0.001, 130, 0.35, 3800, 700); }),
	ratchet: () => shot(0.34, a => { for (let i = 0; i < 7; ++i) { ping(a, i * 0.036, 1500 + i * 60, 190, 0.6); burst(a, i * 0.036, 0.0005, 260, 0.8, 6000, 900); } }),
	latch: () => shot(0.1, a => { burst(a, 0, 0.0005, 150, 1, 5000, 700); ping(a, 0.02, 900, 120, 0.5); }),
	stepHard: v => shot(0.13, a => { burst(a, 0, 0.002, 70, 1, 1900 + v * 200, 160); burst(a, 0.03, 0.002, 95, 0.5, 4200, 900); }),
	stepSoft: v => shot(0.22, a => { burst(a, 0, 0.018, 34, 1, 3200 + v * 300, 500); for (let i = 0; i < 12; ++i) burst(a, rnd() * 0.09, 0.0008, 300, 0.4 * rnd(), 7000, 1500); }),
	stepWet: v => shot(0.24, a => { burst(a, 0, 0.004, 48, 0.8, 1700, 150); burst(a, 0.012, 0.012, 24, 0.8, 7500, 1700); ping(a, 0.03, 700 + v * 130, 60, 0.16, -0.4); }),
	stroke: v => shot(0.8, a => { burst(a, 0, 0.12, 7, 1, 2300, 220); for (let i = 0; i < 9; ++i) ping(a, 0.1 + rnd() * 0.4, 350 + rnd() * 700, 38, 0.14, -0.4); void v; }),
	bird: v => shot(0.9, a => { const n = 2 + v, f = [3100, 4200, 2600, 3700][v % 4]; for (let i = 0; i < n; ++i) { const s = Math.floor(i * 0.17 * RATE), L = Math.floor((0.08 + 0.03 * (v % 3)) * RATE); let ph = 0; for (let j = 0; j < L && s + j < a.length; ++j) { const t = j / L; ph += 6.283 * f * (1 + 0.22 * Math.sin(t * Math.PI * (2 + v % 3)) - 0.12 * t) / RATE; a[s + j] += Math.sin(Math.PI * t) ** 2 * Math.sin(ph); } } }),
	gull: v => shot(1.5, a => { for (let i = 0; i < 2 + v % 2; ++i) { const s = Math.floor(i * 0.42 * RATE), L = Math.floor(0.34 * RATE); let ph = 0; for (let j = 0; j < L && s + j < a.length; ++j) { const t = j / L; ph += 6.283 * (1500 - 620 * t + 260 * Math.sin(t * 3.1)) * (1 + v * 0.04) / RATE; a[s + j] += Math.sin(Math.PI * t) * (Math.sin(ph) + 0.5 * Math.sin(2 * ph) + 0.35 * Math.sin(3 * ph)) * 0.5; } } }),
	// Weapons, each with its own weight, brightness and tail
	gunzebra: v => gunshot(v, { boom: 62, body: 1500, crack: 7500, tail: 7, len: 1.1, low: 1.3 }), guncompacta: v => gunshot(v, { boom: 118, body: 2900, crack: 9500, tail: 13, len: 0.6, low: 0.6 }), guncaveira: v => gunshot(v, { boom: 132, body: 2500, crack: 8200, tail: 17, len: 0.42, low: 0.5 }),
	gunasa: v => gunshot(v, { boom: 92, body: 2300, crack: 11000, tail: 9, len: 0.85, low: 0.8 }), gunvioleta: v => gunshot(v, { boom: 101, body: 3100, crack: 12500, tail: 10, len: 0.8, low: 0.7 }), gunaco: v => gunshot(v, { boom: 70, body: 1700, crack: 8600, tail: 8, len: 1, low: 1.15 }), guntrovoada: v => gunshot(v, { boom: 43, body: 1150, crack: 13000, tail: 2.6, len: 2.3, low: 1.7 }),
	guntigre: v => shot(0.32, a => { burst(a, 0, 0.0015, 40, 1, 1500 + v * 150, 180); ping(a, 0, 128, 45, 0.5, 0.6); burst(a, 0.028, 0.0005, 190, 0.5, 6500, 1500); ping(a, 0.03, 2300 + v * 130, 120, 0.12); }), gunsussurro: v => shot(0.26, a => { burst(a, 0, 0.002, 55, 1, 1050 + v * 120, 140); burst(a, 0.034, 0.0005, 230, 0.55, 7500, 2000); ping(a, 0.036, 2900 + v * 170, 140, 0.14); }),
	dry: () => shot(0.08, a => { burst(a, 0, 0.0004, 240, 1, 7000, 1500); ping(a, 0, 1900, 210, 0.4); }), magOut: () => shot(0.22, a => { burst(a, 0, 0.0006, 170, 0.7, 5000, 900); burst(a, 0.03, 0.03, 36, 0.35, 3800, 900); ping(a, 0.02, 620, 80, 0.3); }), magIn: () => shot(0.24, a => { burst(a, 0, 0.02, 60, 0.3, 3600, 700); burst(a, 0.06, 0.0006, 85, 1, 3200, 300); ping(a, 0.06, 410, 60, 0.6); ping(a, 0.06, 1500, 100, 0.2); }), slideAct: () => shot(0.3, a => { burst(a, 0, 0.0006, 110, 0.8, 6000, 1100); ping(a, 0, 1300, 90, 0.25); burst(a, 0.12, 0.0006, 75, 1, 5200, 500); ping(a, 0.12, 760, 60, 0.4); }),
	casing: v => shot(0.42, a => { [0, 0.11, 0.18, 0.22].forEach((t, i) => { ping(a, t, 4300 + v * 600 + i * 90, 42, 0.6 / (i + 1)); ping(a, t, 6900 + v * 500, 60, 0.3 / (i + 1)); }); }), ricochet: v => shot(0.6, a => { ping(a, 0, 2700 + v * 500, 9, 0.5, 0.5); ping(a, 0, 4100 + v * 300, 14, 0.2, 0.7); burst(a, 0, 0.0004, 130, 1, 9000, 1600); }), steel: v => shot(0.9, a => { [1, 2.32, 3.9, 5.7].forEach((m, i) => ping(a, 0, (940 + v * 45) * m, 6 + i * 6, 0.6 / (i + 1))); burst(a, 0, 0.0004, 100, 0.8, 8000, 1200); }), dirt: v => shot(0.2, a => { burst(a, 0, 0.001, 52, 1, 1500 + v * 300, 120); burst(a, 0.02, 0.01, 40, 0.3, 5000, 1500); }),
	starter: () => shot(0.75, a => { const n = Math.floor(0.62 * RATE), x = lowpass(highpass(noise(n), 300), 2600); let ph = 0; for (let i = 0; i < n; ++i) { const t = i / RATE, chug = 0.55 + 0.45 * Math.sin(6.283 * 10.5 * t), f = 470 * (0.8 + 0.2 * chug); ph += 6.283 * f / RATE; a[i] = Math.min(1, t * 40) * chug * (0.35 * Math.sin(ph) + 0.25 * Math.sin(2.02 * ph) + 0.16 * Math.sin(5.03 * ph) + x[i] * 0.8); } burst(a, 0.6, 0.001, 24, 1, 700, 50); }),
	chime: () => shot(1.2, a => { [[523, 0], [784, 0.12], [1046, 0.24]].forEach(([f, t]) => { ping(a, t, f, 5, 0.5); ping(a, t, f * 2, 9, 0.15); }); }),
	blast: () => shot(2.6, a => { ping(a, 0, 38, 4.5, 1.5, 1.6); burst(a, 0, 0.001, 9, 2, 1800, 30); burst(a, 0, 0.0008, 45, 1.4, 9000, 700); burst(a, 0.05, 0.02, 2.6, 1, 420, 30); for (let i = 0; i < 40; ++i) burst(a, 0.25 + rnd() * 1.4, 0.0008, 120, 0.16 * rnd(), 5200, 700); }),
	thunder: v => shot(4.2, a => { const x = lowpass(noise(a.length), 170), y = lowpass(noise(a.length), 3); for (let i = 0; i < a.length; ++i) { const t = i / RATE; a[i] = x[i] * Math.min(1, t / 0.12) * Math.exp(-t * 0.95) * (0.5 + 14 * Math.abs(y[i])); } void v; }),
};
export const shotOf = (name, v) => { reseed(name.length * 131 + v * 7919 + name.charCodeAt(0)); return norm(SHOTS[name](v)); };

// Loops for contact with the ground, weather and places
const grains = (n, rate, low, high, amp = 1) => { const a = new Float32Array(n); for (let k = 0; k < rate * n / RATE; ++k) { const s = Math.floor(rnd() * n), f = low * (high / low) ** rnd(), d = f * (0.25 + rnd() * 0.3), g = amp * rnd() ** 2; for (let j = 0; j < 7 * RATE / d; ++j) { const t = j / RATE; a[(s + j) % n] += g * Math.exp(-t * d) * Math.sin(6.283 * f * t); } } return a; };
const add = (...l) => l[0].map((_, i) => l.reduce((s, a) => s + a[i], 0)), scale = (a, k) => a.map(v => v * k);
const smoothstep = (a, b, v) => { const t = Math.max(0, Math.min(1, (v - a) / (b - a))); return t * t * (3 - 2 * t); };
const swell = (a, turns, depth) => a.map((v, i) => v * (1 - depth + depth * (0.5 - 0.5 * Math.cos(i / a.length * 6.283 * turns))));
const LOOPS = {
	asphalt: n => add(scale(lowpass(highpass(noise(n), 90), 420), 2.2), scale(lowpass(highpass(noise(n), 500), 1100), 0.6)),
	wet: n => add(lowpass(highpass(noise(n), 2200), 7500), scale(grains(n, 500, 1500, 6000), 0.35)),
	stones: n => add(scale(lowpass(highpass(noise(n), 60), 260), 2), grains(n, 90, 170, 900, 1.4)),
	dirt: n => add(scale(lowpass(highpass(noise(n), 70), 500), 1.4), grains(n, 420, 700, 5000, 0.9), grains(n, 26, 180, 600, 1.4)),
	sand: n => add(lowpass(highpass(noise(n), 500), 3000), scale(grains(n, 700, 2500, 7000), 0.3)),
	squeal: n => { const a = new Float32Array(n), w = 6.283 / RATE, m = [860, 1130, 1490].map(f => Math.round(f * n / RATE) * RATE / n); let l = lowpass(noise(n), 60); const ph = m.map(() => rnd() * 6); for (let i = 0; i < n; ++i) { m.forEach((f, k) => { a[i] += (0.5 - 0.13 * k) * Math.sin(w * f * i + ph[k] + 26 * l[i]); }); a[i] = Math.tanh(a[i] * 1.6); } return add(a, scale(lowpass(highpass(noise(n), 700), 2600), 1.3)); },
	slide: n => add(scale(lowpass(highpass(noise(n), 160), 1500), 1.5), grains(n, 900, 500, 3500, 0.9)),
	scrape: n => { const a = add(lowpass(highpass(noise(n), 900), 5200), scale(grains(n, 260, 700, 4200), 0.9)), l = lowpass(noise(n), 14); return a.map((v, i) => v * (0.5 + 9 * Math.abs(l[i]))); },
	wind: n => add(scale(lowpass(highpass(noise(n), 140), 620), 1.5), scale(lowpass(highpass(noise(n), 700), 2200), 0.5)),
	// Separate waves: a low roll, the break, foam that runs out, then near silence. A steady hiss would pass for rain.
	sea: n => { const low = lowpass(noise(n), 260), mid = lowpass(highpass(noise(n), 200), 900), foam = lowpass(highpass(noise(n), 900), 2600), a = new Float32Array(n); for (let i = 0; i < n; ++i) { const t = i / n * 2 % 1, k = i / n < 0.5 ? 1 : 0.7, rise = smoothstep(0, 0.3, t), fall = 1 - smoothstep(0.34, 0.8, t); a[i] = k * (low[i] * (0.25 + 2 * rise * fall) + mid[i] * 1.3 * rise ** 2 * fall + foam[i] * 0.8 * smoothstep(0.2, 0.36, t) * (1 - smoothstep(0.36, 0.92, t)) ** 2); } return a; },
	rain: n => add(lowpass(highpass(noise(n), 1400), 8000), scale(grains(n, 380, 1200, 6500), 0.7)),
	roof: n => add(grains(n, 95, 260, 1300, 1.4), scale(lowpass(highpass(noise(n), 300), 1800), 0.3)),
	crickets: n => { const a = new Float32Array(n), w = 6.283 / RATE; for (const [f, r, o, g] of [[4300, 3, 0, 1], [4720, 2, 0.3, 0.7], [3900, 4, 0.6, 0.5]]) for (let i = 0; i < n; ++i) { const t = (i / n * r + o) % 1, on = t < 0.3 ? Math.max(0, Math.sin(t / 0.3 * Math.PI * 9)) : 0; a[i] += g * on * Math.sin(w * f * i); } return a; },
	town: n => add(scale(lowpass(noise(n), 110), 3), scale(swell(lowpass(highpass(noise(n), 120), 260), 2, 0.7), 0.8)),
	turbine: n => swell(lowpass(highpass(noise(n), 90), 520), 3, 0.9),
	// Two seconds: the siren rises and falls once, the bell of the bank is a hammer on steel
	siren: n => { const a = new Float32Array(n); let ph = 0; for (let i = 0; i < n; ++i) { const t = i / n, f = 640 + 520 * (0.5 - 0.5 * Math.cos(t * 6.283)); ph += f / RATE; a[i] = Math.sin(6.283 * ph) + 0.45 * Math.sin(12.566 * ph) + 0.3 * Math.sin(18.85 * ph); } const turns = Math.round(ph), k = turns / ph; ph = 0; for (let i = 0; i < n; ++i) { const t = i / n, f = (640 + 520 * (0.5 - 0.5 * Math.cos(t * 6.283))) * k; ph += f / RATE; a[i] = Math.tanh(1.4 * (Math.sin(6.283 * ph) + 0.45 * Math.sin(12.566 * ph) + 0.3 * Math.sin(18.85 * ph))); } return a; },
	alarm: n => { const a = new Float32Array(n), per = RATE / 16; for (let i = 0; i < n; ++i) { let v = 0; for (let b = 0; b < 3; ++b) { const s = (i % per + b * per) / RATE; for (const [f, g, d] of [[1480, 1, 14], [2310, 0.7, 19], [3920, 0.5, 26], [5630, 0.25, 34]]) v += g * Math.exp(-s * d) * Math.sin(6.283 * f * s); } a[i] = v; } return a; },
	nitro: n => add(lowpass(highpass(noise(n), 1500), 9000), scale(lowpass(noise(n), 240), 1.6)),
	brake: n => { const a = new Float32Array(n), w = 6.283 / RATE, l = lowpass(noise(n), 25); [2350, 2410, 4730].forEach((f, k) => { const q = Math.round(f * n / RATE) * RATE / n; for (let i = 0; i < n; ++i) a[i] += (k > 1 ? 0.3 : 0.6) * Math.sin(w * q * i + 9 * l[i]); }); return a; },
};
export const LOOP_NAMES = Object.keys(LOOPS);
export const loopOf = name => { reseed(name.length * 313 + name.charCodeAt(1)); const n = RATE * (name === 'sea' ? 14 : name === 'town' || name === 'wind' ? 5 : name === 'crickets' || name === 'turbine' ? 4 : 2); return level(LOOPS[name](n), 0.2); };
