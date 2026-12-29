// The open wheel racing car. One mesh made in code: every part is appended to the same geometry together with the number of its material.
// Bones carry the wheels, so that they can steer, spin and move with the suspension without splitting the mesh.
import * as T from 'three';
import { SPECS } from './specs.js';
import { pbr, coat } from './materials.js';

const V = (x, y, z) => new T.Vector3(x, y, z), GROUND = -0.6, FLOOR = GROUND + 0.09, up = V(0, 1, 0);
const PARTS = ['paint', 'trim', 'carbon', 'rubber', 'band', 'exhaust', 'alloy', 'mirror', 'helmet', 'visor', 'suit', 'head', 'tail'];
const move = (x, y, z, rx = 0, ry = 0, rz = 0, s = V(1, 1, 1)) => new T.Matrix4().compose(V(x, y, z), new T.Quaternion().setFromEuler(new T.Euler(rx, ry, rz)), s);

// Collects parts by material number and writes them out as one geometry with groups
class Parts
{
	constructor() { this.lists = PARTS.map(() => ({ p: [], n: [], b: [] })); }
	// bone: a number, or a function of the position for parts that reach from the body to a wheel
	add(name, geo, bone = 0, matrix = null)
	{
		const g = geo.index ? geo.toNonIndexed() : geo.clone(), l = this.lists[PARTS.indexOf(name)]; if (matrix) g.applyMatrix4(matrix);
		const p = g.attributes.position, n = g.attributes.normal; for (let i = 0; i < p.count; ++i) { l.p.push(p.getX(i), p.getY(i), p.getZ(i)); l.n.push(n.getX(i), n.getY(i), n.getZ(i)); l.b.push(typeof bone === 'function' ? bone(p.getX(i), p.getY(i), p.getZ(i)) : bone); }
		return this;
	}
	build()
	{
		const g = new T.BufferGeometry(), p = [], n = [], si = [], sw = []; let start = 0;
		this.lists.forEach((l, material) => { const count = l.b.length; if (count) g.addGroup(start, count, material); start += count; for (const v of l.p) p.push(v); for (const v of l.n) n.push(v); for (const b of l.b) { si.push(b, 0, 0, 0); sw.push(1, 0, 0, 0); } });
		g.setAttribute('position', new T.Float32BufferAttribute(p, 3)); g.setAttribute('normal', new T.Float32BufferAttribute(n, 3)); g.setAttribute('color', new T.Float32BufferAttribute(new Float32Array(p.length).fill(1), 3));
		g.setAttribute('skinIndex', new T.Uint16BufferAttribute(si, 4)); g.setAttribute('skinWeight', new T.Float32BufferAttribute(sw, 4)); return g;
	}
}

// Surface through rings of points. Shading is smooth, except across edges sharper than the limit.
function surface(rings, { flip = false, caps = true, limit = 0.6 } = {})
{
	const p = [], tri = (a, b, c) => { if (!flip) [b, c] = [c, b]; p.push(a.x, a.y, a.z, b.x, b.y, b.z, c.x, c.y, c.z); };
	for (let i = 1; i < rings.length; ++i) for (let k = 0, m = rings[i].length; k < m; ++k) { const a = rings[i - 1][k], b = rings[i - 1][(k + 1) % m], c = rings[i][(k + 1) % m], d = rings[i][k]; tri(a, b, c); tri(a, c, d); }
	if (caps) for (const [r, s] of [[rings[0], 1], [rings.at(-1), 0]].slice(caps === 'end' ? 1 : 0)) { const c = r.reduce((a, v) => a.add(v), V(0, 0, 0)).divideScalar(r.length); for (let k = 0; k < r.length; ++k) { const a = r[k], b = r[(k + 1) % r.length]; s ? tri(c, b, a) : tri(c, a, b); } }
	const g = new T.BufferGeometry(); g.setAttribute('position', new T.Float32BufferAttribute(p, 3));
	const faces = [], at = new Map(), n = new Float32Array(p.length), key = i => `${Math.round(p[i * 3] * 1e4)},${Math.round(p[i * 3 + 1] * 1e4)},${Math.round(p[i * 3 + 2] * 1e4)}`;
	for (let i = 0; i < p.length; i += 9) { const a = V(...p.slice(i, i + 3)), f = V(...p.slice(i + 3, i + 6)).sub(a).cross(V(...p.slice(i + 6, i + 9)).sub(a)), area = f.length(); faces.push({ area, n: f.normalize() }); for (let k = 0; k < 3; ++k) { const q = key(i / 3 + k); at.has(q) ? at.get(q).push(i / 9) : at.set(q, [i / 9]); } }
	for (let i = 0; i < p.length / 3; ++i) { const own = faces[Math.floor(i / 3)].n, s = V(0, 0, 0); for (const f of at.get(key(i))) if (faces[f].n.dot(own) > limit) s.addScaledVector(faces[f].n, faces[f].area); (s.lengthSq() > 0 ? s.normalize() : s.copy(own)).toArray(n, i * 3); }
	g.setAttribute('normal', new T.BufferAttribute(n, 3)); return g;
}

// Body from cross sections along its length: [z, centre x, half width, bottom, top, squareness]
function loft(sections, { steps = 5, points = 32, shape = null, ...o } = {})
{
	const rings = [], cr = (a, b, c, d, t) => 0.5 * (2 * b + (c - a) * t + (2 * a - 5 * b + 4 * c - d) * t * t + (3 * b - a - 3 * c + d) * t * t * t), S = i => sections[Math.max(0, Math.min(sections.length - 1, i))];
	for (let i = 0; i < sections.length - 1; ++i) for (let k = 0; k < steps + (i === sections.length - 2 ? 1 : 0); ++k)
	{
		const t = k / steps, [z, cx, hw, bot, top, e] = S(i).map((_, j) => j === 0 ? S(i)[0] + (S(i + 1)[0] - S(i)[0]) * t : cr(S(i - 1)[j], S(i)[j], S(i + 1)[j], S(i + 2)[j], t)), ring = [];
		for (let q = 0; q < points; ++q) { const a = q / points * Math.PI * 2, c = Math.cos(a), s = Math.sin(a), v = V(cx + Math.sign(c) * Math.abs(c) ** (2 / e) * hw, (bot + top) / 2 + Math.sign(s) * Math.abs(s) ** (2 / e) * (top - bot) / 2, z); ring.push(shape ? shape(v, z) : v); }
		rings.push(ring);
	}
	return surface(rings, o);
}

// Wing with a curved profile: thick rounded nose, thin tail, arched downwards. at(t) gives [x, y, z, chord, angle] for t from -1 to 1.
function wing(at, { arch = 0.12, thick = 0.13, stations = 20, flip = false } = {})
{
	const N = 9, half = (x, s) => { const h = thick * 5 * (0.2969 * Math.sqrt(x) - 0.126 * x - 0.3516 * x * x + 0.2843 * x ** 3 - 0.1036 * x ** 4); return -arch * 4 * x * (1 - x) + s * h; }, rings = [];
	const outline = []; for (let i = 0; i <= N; ++i) { const x = 0.5 - 0.5 * Math.cos(i / N * Math.PI); outline.push([x, half(x, 1)]); } for (let i = N - 1; i > 0; --i) { const x = 0.5 - 0.5 * Math.cos(i / N * Math.PI); outline.push([x, half(x, -1)]); }
	for (let k = 0; k <= stations; ++k) { const [x, y, z, chord, angle] = at(k / stations * 2 - 1), c = Math.cos(angle), s = Math.sin(angle); rings.push(outline.map(([a, b]) => V(x, y + (b * c + a * s) * chord, z - (a * c - b * s) * chord))); }		// The leading edge points forwards, +z
	return surface(rings, { flip, limit: 0.5 });
}

// Upright plate from an outline of [z, y], used for end plates and fins
function plate(points, x, thick, lean = 0)
{
	const s = new T.Shape(points.map(([z, y]) => new T.Vector2(z, y))), g = new T.ExtrudeGeometry(s, { depth: thick, bevelEnabled: true, bevelThickness: 0.004, bevelSize: 0.004, bevelSegments: 1, curveSegments: 6 });
	return g.translate(0, 0, -thick / 2).rotateY(-Math.PI / 2).rotateZ(lean).translate(x, 0, 0);
}

const lathe = (profile, seg = 44) => { const g = new T.LatheGeometry(profile.map(([x, r]) => new T.Vector2(r, x)), seg); return g.rotateZ(-Math.PI / 2); };		// Turned around the axle, x along it
// Blade shaped arm between two points
function arm(a, b, w = 0.034, h = 0.012) { const d = V(0, 0, 0).subVectors(b, a), l = d.length(), g = new T.CylinderGeometry(1, 1, l, 10, 1); g.scale(h, 1, w); const m = new T.Matrix4(), y = d.normalize(), z = V(0, 0, 1).addScaledVector(y, -y.z).normalize(), x = V(0, 0, 0).crossVectors(y, z); m.makeBasis(x, y, z).setPosition(a.clone().add(b).multiplyScalar(0.5)); return g.applyMatrix4(m); }
const tube = (pts, r, seg = 40, round = 12) => new T.TubeGeometry(new T.CatmullRomCurve3(pts.map(p => V(...p))), seg, r, round);

let shared;
function geometry()
{
	if (shared) return shared;
	const g = new Parts(), s = SPECS.raio, R = s.radius, sides = [1, -1];
	// Survival cell with the needle nose. Around the driver the top opens into a cockpit.
	const open = (v, z) => { const k = Math.min(1, Math.max(0, (0.42 - z) / 0.1), Math.max(0, (z + 0.6) / 0.1)), w = 0.215; if (k > 0 && v.y > -0.1 && Math.abs(v.x) < w) v.y += (-0.3 - v.y) * k; return v; };
	g.add('paint', loft([[2.5, 0, 0.05, -0.37, -0.31, 2], [2.42, 0, 0.09, -0.39, -0.26, 2.2], [2.1, 0, 0.125, -0.41, -0.17, 2.5], [1.6, 0, 0.17, -0.44, -0.05, 2.8], [1.1, 0, 0.23, -0.47, 0.05, 3], [0.6, 0, 0.3, -0.48, 0.12, 3.2], [0.42, 0, 0.32, -0.485, 0.135, 3.2], [0.1, 0, 0.335, -0.49, 0.14, 3.2], [-0.3, 0, 0.34, -0.49, 0.15, 3.2], [-0.6, 0, 0.33, -0.49, 0.16, 3.2], [-1.05, 0, 0.26, -0.48, 0.08, 2.8], [-1.55, 0, 0.15, -0.44, -0.02, 2.4], [-2.0, 0, 0.08, -0.36, -0.1, 2.2]], { steps: 7, points: 44, shape: open }));
	// Air box and engine cover
	const cover = [[-0.6, 0, 0.105, 0.24, 0.51, 2.2], [-0.66, 0, 0.13, 0.05, 0.53, 2.3], [-0.95, 0, 0.15, -0.05, 0.48, 2.2], [-1.35, 0, 0.12, -0.12, 0.31, 2.1], [-1.75, 0, 0.07, -0.14, 0.13, 2], [-2.08, 0, 0.035, -0.1, 0.0, 2]];
	g.add('paint', loft(cover, { caps: false })).add('carbon', loft([[-0.6, 0, 0.1, 0.245, 0.505, 2.2], [-0.72, 0, 0.075, 0.28, 0.47, 2.1], [-0.85, 0, 0.05, 0.31, 0.44, 2]], { flip: true, caps: 'end' })).add('trim', plate([[-0.95, 0.4], [-1.75, 0.08], [-2.05, 0.02], [-2.0, 0.27], [-1.62, 0.31]], 0, 0.006));		// Shark fin
	// Side pods: rounded lip, dark duct behind it, tail that hugs the gearbox
	for (const k of sides)
	{
		const S = (z, x, hw, b, t, e = 3) => [z, x * k, hw, b, t, e];
		g.add('paint', loft([S(0.4, 0.53, 0.17, -0.3, -0.03), S(0.42, 0.53, 0.19, -0.325, -0.005), S(0.36, 0.53, 0.215, -0.36, 0.02), S(0.05, 0.53, 0.235, -0.44, 0.045), S(-0.45, 0.48, 0.23, -0.47, 0.01, 2.7), S(-0.95, 0.36, 0.17, -0.47, -0.09, 2.4), S(-1.4, 0.24, 0.09, -0.45, -0.21, 2.2), S(-1.7, 0.17, 0.04, -0.42, -0.3, 2)], { caps: false }));
		g.add('carbon', loft([S(0.402, 0.53, 0.17, -0.3, -0.03), S(0.2, 0.52, 0.15, -0.3, -0.06), S(-0.05, 0.5, 0.11, -0.28, -0.1)], { flip: true, caps: 'end' })); for (let i = -1; i <= 1; ++i) g.add('carbon', new T.BoxGeometry(0.006, 0.25, 0.12), 0, move(k * (0.53 + i * 0.08), -0.165, 0.3));
		g.add('carbon', plate([[0.62, -0.48], [0.95, -0.49], [0.88, -0.3], [0.7, -0.14], [0.56, -0.12]], k * 0.45, 0.006, k * 0.12)).add('carbon', plate([[0.45, -0.49], [0.72, -0.49], [0.66, -0.26], [0.5, -0.2]], k * 0.62, 0.006, k * 0.1));		// Barge boards
		// Mirror pods
		g.add('paint', new T.SphereGeometry(0.07, 18, 12), 0, move(k * 0.53, 0.2, 0.36, 0, 0, 0, V(1.05, 0.55, 0.6))).add('mirror', new T.CircleGeometry(0.056, 20), 0, move(k * 0.53, 0.2, 0.317, 0, Math.PI, 0, V(1.05, 0.55, 1))).add('carbon', arm(V(k * 0.3, 0.1, 0.36), V(k * 0.48, 0.19, 0.37), 0.02, 0.007));
	}
	// Floor, plank and diffuser with its blades
	const f = new T.Shape(); [[0, 0.95], [0.26, 0.95], [0.36, 0.72], [0.7, 0.52], [0.74, 0.3], [0.74, -0.7], [0.6, -0.98], [0.56, -1.65], [0, -1.65]].forEach(([x, z], i) => i ? f.lineTo(x, z) : f.moveTo(x, z)); [[-0.56, -1.65], [-0.6, -0.98], [-0.74, -0.7], [-0.74, 0.3], [-0.7, 0.52], [-0.36, 0.72], [-0.26, 0.95]].forEach(([x, z]) => f.lineTo(x, z));
	g.add('carbon', new T.ExtrudeGeometry(f, { depth: 0.014, bevelEnabled: true, bevelSize: 0.006, bevelThickness: 0.006, bevelSegments: 1 }).rotateX(Math.PI / 2).translate(0, FLOOR + 0.02, 0));
	const rise = t => FLOOR + 0.012 + 0.23 * t ** 1.7, ramp = []; for (let i = 0; i <= 10; ++i) { const t = i / 10, z = -1.62 - 0.62 * t, w = 0.52 - 0.04 * t; ramp.push([V(-w, rise(t) + 0.012, z), V(w, rise(t) + 0.012, z), V(w, rise(t), z), V(-w, rise(t), z)]); } g.add('carbon', surface(ramp, { flip: true }));
	for (let i = -3; i <= 3; ++i) { const top = Array.from({ length: 7 }, (_, j) => [-1.62 - 0.62 * j / 6, rise(j / 6)]); g.add('carbon', plate([...top, [-2.24, rise(1) - (Math.abs(i) === 3 ? 0.24 : 0.13)], [-1.62, FLOOR - 0.005]], i * 0.155, 0.007, 0)); }
	// Front wing: main plane and two flaps, bent up towards the tips
	const bow = t => 0.05 * Math.abs(t) ** 3; g.add('trim', wing(t => [t * 0.86, GROUND + 0.12 + bow(t), 2.62 - 0.14 * Math.abs(t) ** 2, 0.27, 0.06]));
	for (const k of sides) { g.add('paint', wing(t => { const u = (t + 1) / 2; return [k * (0.15 + u * 0.7), GROUND + 0.165 + bow(u), 2.385 - 0.12 * u, 0.17, 0.32]; }, { stations: 10, flip: k < 0 })).add('carbon', wing(t => { const u = (t + 1) / 2; return [k * (0.17 + u * 0.67), GROUND + 0.23 + bow(u), 2.25 - 0.1 * u, 0.13, 0.55]; }, { stations: 10, flip: k < 0 }));
		g.add('trim', plate([[2.6, GROUND + 0.07], [2.62, GROUND + 0.17], [2.45, GROUND + 0.3], [2.1, GROUND + 0.36], [2.04, GROUND + 0.3], [2.06, GROUND + 0.07]], k * 0.865, 0.01, k * -0.05)).add('carbon', plate([[2.58, GROUND + 0.14], [2.55, -0.34], [2.36, -0.36], [2.38, GROUND + 0.13]], k * 0.065, 0.01));
		g.add('head', new T.SphereGeometry(0.035, 14, 10), 0, move(k * 0.865, GROUND + 0.27, 2.46, 0, 0, 0, V(0.7, 0.8, 1))); }
	// Rear wing, beam wing and pylon
	g.add('trim', wing(t => [t * 0.5, 0.36 + 0.03 * (1 - t * t) * -1, -1.98, 0.29, 0.14], { arch: 0.14 })).add('paint', wing(t => [t * 0.5, 0.43 + 0.02 * (1 - t * t) * -1, -2.25, 0.15, 0.62])).add('carbon', wing(t => [t * 0.48, -0.08, -2.05, 0.18, 0.3]));
	for (const k of sides) g.add('trim', plate([[-1.9, 0.5], [-1.88, 0.3], [-2.0, 0.05], [-2.03, -0.18], [-2.2, -0.2], [-2.3, 0.08], [-2.42, 0.28], [-2.42, 0.56], [-2.3, 0.58]], k * 0.51, 0.01)).add('carbon', arm(V(k * 0.05, -0.1, -1.85), V(k * 0.05, 0.36, -2.1), 0.07, 0.009));
	// Exhaust, gearbox and the red rain light
	g.add('exhaust', lathe([[-0.17, 0.05], [0.13, 0.062], [0.17, 0.066], [0.172, 0.06], [0.12, 0.054], [-0.1, 0.046]], 28).rotateY(Math.PI / 2).translate(0, -0.02, -2.12)); for (const k of sides) g.add('exhaust', tube([[k * 0.09, -0.08, -1.85], [k * 0.095, -0.065, -2.0], [k * 0.09, -0.04, -2.17]], 0.02, 16));
	g.add('carbon', loft([[-1.7, 0, 0.12, -0.43, -0.1, 2.6], [-2.05, 0, 0.09, -0.4, -0.16, 2.6], [-2.24, 0, 0.055, -0.36, -0.2, 2.6]])).add('tail', new T.BoxGeometry(0.075, 0.12, 0.03, 2, 2, 2), 0, move(0, -0.28, -2.25)); for (const k of sides) g.add('tail', new T.BoxGeometry(0.014, 0.17, 0.025), 0, move(k * 0.51, 0.4, -2.42));
	// Protection arc around the head
	g.add('carbon', tube([[-0.31, 0.13, -0.56], [-0.31, 0.3, -0.5], [-0.29, 0.42, -0.28], [-0.2, 0.455, 0.08], [0, 0.46, 0.24], [0.2, 0.455, 0.08], [0.29, 0.42, -0.28], [0.31, 0.3, -0.5], [0.31, 0.13, -0.56]], 0.027, 60, 14)).add('carbon', tube([[0, 0.45, 0.235], [0, 0.33, 0.33], [0, 0.1, 0.47]], 0.02, 14));
	for (const k of sides) g.add('carbon', new T.PlaneGeometry(0.84, 0.4), 0, move(k * 0.2, -0.1, -0.09, 0, Math.PI / 2)).add('carbon', new T.PlaneGeometry(0.4, 0.4), 0, move(0, -0.1, k * 0.42 - 0.09)); g.add('carbon', new T.PlaneGeometry(0.4, 0.84), 0, move(0, -0.285, -0.09, -Math.PI / 2));		// Dark lining
	// Cockpit: collar, seat, steering wheel, and the driver
	g.add('rubber', tube([[-0.23, 0.17, -0.02], [-0.25, 0.17, -0.3], [-0.16, 0.18, -0.5], [0.16, 0.18, -0.5], [0.25, 0.17, -0.3], [0.23, 0.17, -0.02]], 0.035, 34)).add('carbon', new T.BoxGeometry(0.26, 0.13, 0.03), 0, move(0, 0.06, 0.2, -0.4)).add('rubber', new T.CapsuleGeometry(0.02, 0.1, 4, 8), 0, move(-0.13, 0.06, 0.2, -0.4)).add('rubber', new T.CapsuleGeometry(0.02, 0.1, 4, 8), 0, move(0.13, 0.06, 0.2, -0.4));
	g.add('suit', new T.CapsuleGeometry(0.16, 0.26, 6, 18), 0, move(0, -0.06, -0.33, -0.35, 0, 0, V(1.2, 1, 0.8))); for (const k of sides) { const rod = (a, b, r) => { const d = V(0, 0, 0).subVectors(b, a), l = d.length(); return new T.CapsuleGeometry(r, l, 4, 12).applyMatrix4(new T.Matrix4().compose(a.clone().add(b).multiplyScalar(0.5), new T.Quaternion().setFromUnitVectors(up, d.normalize()), V(1, 1, 1))); }; g.add('suit', rod(V(k * 0.18, 0.05, -0.27), V(k * 0.2, -0.05, 0.02), 0.045)).add('suit', rod(V(k * 0.2, -0.05, 0.02), V(k * 0.13, 0.05, 0.17), 0.036)); }
	const HY = 0.27, HZ = -0.24, HS = V(0.92, 1.02, 1.1); g.add('helmet', new T.SphereGeometry(0.135, 34, 24, 0, Math.PI * 2, 0, 2.6), 0, move(0, HY, HZ, 0, 0, 0, HS)).add('helmet', new T.SphereGeometry(0.075, 22, 14), 0, move(0, HY - 0.075, HZ + 0.095, 0, 0, 0, V(1.05, 0.62, 0.72))).add('visor', new T.SphereGeometry(0.1385, 28, 12, Math.PI / 2 - 1.1, 2.2, 1.15, 0.5), 0, move(0, HY, HZ, 0, Math.PI * 0, 0, HS));
	// Wheels and suspension. The arms follow the hub on one end and stay on the body at the other.
	[0, 1, 2, 3].forEach(i =>
	{
		const front = i < 2, k = i % 2 ? -1 : 1, z = s.axle[i >> 1], y = GROUND + R, w = front ? 0.27 : 0.36, x = k * s.track / 2, bone = 1 + i, hub = 5 + i, put = move(x, y, z), h = w / 2, m = k > 0 ? put : put.clone().multiply(new T.Matrix4().makeRotationY(Math.PI));
		const tyre = [[-h * 0.8, 0.215], [-h * 0.98, 0.24], [-h, 0.275]]; for (let a = 0; a <= 6; ++a) { const q = a / 6 * Math.PI / 2; tyre.push([-h + 0.055 * (1 - Math.cos(q)), R - 0.055 + 0.055 * Math.sin(q)]); } const full = [...tyre, ...tyre.map(([a, b]) => [-a, b]).reverse()];		// Round shoulders
		g.add('rubber', lathe(full.map(([a, b]) => [a, b])), bone, m); for (const e of sides) g.add('band', lathe([[e * (h + 0.0015), 0.262], [e * (h + 0.003), 0.268], [e * (h + 0.003), 0.284], [e * (h + 0.0015), 0.29]].sort((a, b) => e * (b[1] - a[1]) * -1)), bone, m);
		g.add('alloy', lathe([[-h * 0.8, 0.16], [-h * 0.82, 0.215], [-h * 0.7, 0.222], [h * 0.7, 0.222], [h * 0.82, 0.218], [h * 0.8, 0.205], [h * 0.5, 0.2]], 40), bone, m);
		for (let a = 0; a < 10; ++a) { const q = a / 10 * Math.PI * 2; g.add('alloy', arm(V(h * 0.62, Math.cos(q) * 0.03, Math.sin(q) * 0.03), V(h * 0.72, Math.cos(q + 0.16) * 0.205, Math.sin(q + 0.16) * 0.205), 0.02, 0.014), bone, m); } g.add('exhaust', new T.CylinderGeometry(0.028, 0.034, 0.05, 8), bone, m.clone().multiply(move(h * 0.68, 0, 0, 0, 0, Math.PI / 2))).add('carbon', lathe([[-h * 0.6, 0.02], [-h * 0.6, 0.19], [h * 0.2, 0.19], [h * 0.2, 0.02]], 30), bone, m);
		const near = k * (s.track / 2 - h - 0.0), half = k * (front ? 0.36 : 0.32), to = px => Math.abs(px) > Math.abs(half) ? hub : 0, inn = (a, b, c) => V(k * a, b, c), out = (b, c) => V(near, y + b, z + c), A = (a, b, ...o) => g.add('carbon', arm(a, b, ...o), to);
		if (front) { A(inn(0.16, -0.1, z + 0.3), out(0.13, 0)); A(inn(0.2, -0.08, z - 0.28), out(0.13, 0)); A(inn(0.15, -0.38, z + 0.26), out(-0.12, 0)); A(inn(0.19, -0.4, z - 0.3), out(-0.12, 0)); A(inn(0.18, -0.03, z - 0.05), out(-0.1, 0), 0.022, 0.012); A(inn(0.16, -0.14, z + 0.12), out(0.02, 0.12), 0.024, 0.009); }
		else { A(inn(0.2, -0.05, z + 0.32), out(0.13, 0)); A(inn(0.12, -0.08, z - 0.25), out(0.13, 0)); A(inn(0.22, -0.4, z + 0.34), out(-0.12, 0)); A(inn(0.12, -0.38, z - 0.28), out(-0.12, 0)); A(inn(0.17, -0.02, z + 0.08), out(-0.1, 0), 0.022, 0.012); A(inn(0.1, -0.24, z), out(0, 0), 0.05, 0.024); }
	});
	return shared = g.build();
}

// Carbon fibre: nearly black, the 2 x 2 twill only shows from close by
function carbonMaterial()
{
	const m = new T.MeshPhysicalMaterial({ color: 0x0b0c0e, roughness: 0.42, metalness: 0.1, clearcoat: 0.7, clearcoatRoughness: 0.12, vertexColors: true, side: T.DoubleSide });
	m.onBeforeCompile = s => { s.fragmentShader = s.fragmentShader.replace('#include <normal_fragment_maps>', `
		vec3 an = abs(vON); vec2 tq = (an.x > max(an.y, an.z) ? vO.zy : an.y > an.z ? vO.xz : vO.xy) / 0.011; float shown = (1.0 - smoothstep(1.8, 5.0, length(vViewPosition))) * (1.0 - smoothstep(0.2, 0.7, fwidth(tq.x) + fwidth(tq.y)));
		float warp = step(1.5, mod(floor(tq.x) + floor(tq.y), 4.0)); vec2 th = fract(tq) - 0.5; float thread = warp > 0.5 ? th.x : th.y;
		diffuseColor.rgb *= mix(1.0, mix(0.7, 7.0, warp) * (1.0 - 1.6 * thread * thread), shown); roughnessFactor = mix(roughnessFactor, warp > 0.5 ? 0.26 : 0.55, shown); normal = normalize(normal + (warp > 0.5 ? vec3(thread, 0.0, 0.0) : vec3(0.0, thread, 0.0)) * 0.5 * shown);`); };
	return pbr(m, 'carbon', { wear: true, strength: 1 });
}

let common;
export function makeFormula(color, { shirt = 0xffd23f, cap = 0xff5a3c } = {}, { headMat, tailMat })
{
	common ??= {
		trim: coat(0xf4f1e6), carbon: carbonMaterial(),
		rubber: pbr(new T.MeshStandardMaterial({ color: 0x17171a, roughness: 0.93, vertexColors: true }), 'tyre', { wear: true, strength: 0.6 }), band: new T.MeshStandardMaterial({ color: 0xffc21a, roughness: 0.8, side: T.DoubleSide }),
		exhaust: pbr(new T.MeshStandardMaterial({ color: 0xcfc6bd, roughness: 0.1, metalness: 1, side: T.DoubleSide, vertexColors: true }), 'exhaust', { wear: true, strength: 1 }), alloy: pbr(new T.MeshStandardMaterial({ color: 0x8d9196, roughness: 0.28, metalness: 1, side: T.DoubleSide, vertexColors: true }), 'alloy', { wear: true, strength: 1 }),
		mirror: pbr(new T.MeshStandardMaterial({ color: 0xf0f2f4, roughness: 0.03, metalness: 1 }), 'mirror', { strength: 1 }), head: headMat, tail: tailMat,
	};
	const own = { ...common, paint: coat(color), helmet: coat(cap), visor: pbr(new T.MeshStandardMaterial({ color: 0x0c1216, roughness: 0.05, metalness: 0.4 }), 'visor', { strength: 1 }), suit: new T.MeshStandardMaterial({ color: shirt, roughness: 0.92 }) };
	const o = new T.Group(), mesh = new T.SkinnedMesh(geometry(), PARTS.map(p => own[p])), s = SPECS.raio, root = new T.Bone(), bone = i => { const b = new T.Bone(); b.rotation.order = 'YXZ'; b.position.set((i % 2 ? -1 : 1) * s.track / 2, GROUND + s.radius, s.axle[i >> 1]); root.add(b); return b; };
	o.wheels = [0, 1, 2, 3].map(bone); const hubs = [0, 1, 2, 3].map(bone); mesh.add(root); root.updateMatrixWorld(true); mesh.bind(new T.Skeleton([root, ...o.wheels, ...hubs]), new T.Matrix4()); mesh.boundingSphere = new T.Sphere(V(0, 0, 0), 3.2); mesh.boundingBox = new T.Box3(V(-1.2, -0.8, -2.8), V(1.2, 0.8, 2.9)); mesh.castShadow = true; o.add(mesh);
	const person = [own.helmet, own.visor, own.suit]; o.driver = { get visible() { return person[0].visible; }, set visible(v) { person.forEach(m => m.visible = v); } };
	o.sync = () => hubs.forEach((h, i) => { h.position.y = o.wheels[i].position.y; h.rotation.y = o.wheels[i].rotation.y * 0.5; }); o.paint = own.paint; return o;
}
