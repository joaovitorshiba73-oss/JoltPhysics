// The bank in Porto Sol: a front with columns, a hall one can walk into and a vault behind a steel door.
// Lamps inside are worked out in the shader instead of with real lights, which would cost time everywhere on the island.
import * as T from 'three';
import * as W from './world.js';
import * as P from './physics.js';
import * as M from './models.js';
import * as X from './textures.js';
import * as A from './audio.js';
import * as FX from './effects.js';
import { makePerson, townLook } from './people.js';

const V = (x, y, z) => new T.Vector3(x, y, z);
const HALL = [[-4, -8.3], [4, -8.3], [-4, -4.6], [4, -4.6], [-4, -0.9], [4, -0.9]], VAULT_Z = 4, TOP = 5.6, LOW = 3.7;		// Lamps, the wall in front of the vault and both ceilings
export let at = { x: 0, y: 0, z: 0 };		// Middle of the building, y is the floor
export const door = { x: 0, z: 0, open: false }, bags = [], staff = [];
const uniforms = { uBank: { value: V(0, 0, 0) }, uAlarm: { value: 0 }, uClock: { value: 0 } }; let group, slab, plate;

// Is this point inside, and how far in: 0 outside, 1 hall, 2 vault
export function inside(x, z) { const a = Math.abs(x - at.x), b = z - at.z; return a > 7.9 || b < -11 || b > 10.8 ? 0 : b > VAULT_Z + 0.2 ? 2 : 1; }

function indoor(floor)
{
	const m = new T.MeshStandardMaterial({ vertexColors: true, roughness: 0.6, metalness: 0 }); m.customProgramCacheKey = () => `bank-${floor}`;
	m.onBeforeCompile = s =>
	{
		Object.assign(s.uniforms, uniforms);
		s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nattribute vec3 surf; varying vec3 vP, vQ, vF;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvP = (modelMatrix * vec4(position, 1.0)).xyz; vQ = mat3(modelMatrix) * normal; vF = surf;');
		s.fragmentShader = s.fragmentShader.replace('#include <common>', `#include <common>
			varying vec3 vP, vQ, vF; uniform vec3 uBank; uniform float uAlarm, uClock; const vec2 LAMP[6] = vec2[6](${HALL.map(l => `vec2(${l.map(v => v.toFixed(2)).join()})`).join()});
			float pane(vec2 p, float soft) { vec2 d = abs(p) - vec2(1.3, 0.34); return 1.0 - smoothstep(-soft, soft, length(max(d, 0.0)) + min(max(d.x, d.y), 0.0)); }
			float speck(vec2 p) { return fract(sin(dot(floor(p), vec2(12.9898, 78.233))) * 43758.5453); }
			float veins(vec2 p) { float v = 0.0; for (int i = 0; i < 4; ++i) { p = mat2(0.8, 0.6, -0.6, 0.8) * p * 1.9 + 1.7; v += abs(sin(p.x + 1.6 * sin(p.y * 0.8 + float(i)))) / float(i + 2); } return v; }`)
			.replace('#include <color_fragment>', `#include <color_fragment>
				vec3 q = vP - uBank, n0 = normalize(vQ); float shine = 1.0 - vF.x;
				${floor ? 'vec2 k = mat2(0.7071, 0.7071, -0.7071, 0.7071) * q.xz / 1.05; vec2 c = floor(k); float odd = mod(c.x + c.y, 2.0), v = veins(q.xz * 1.3 + c * 3.1); diffuseColor.rgb = mix(vec3(0.74, 0.69, 0.6), vec3(0.09, 0.12, 0.13), odd) * (0.72 + 0.4 * v); vec2 e = abs(fract(k) - 0.5); diffuseColor.rgb *= 1.0 - 0.5 * smoothstep(0.488, 0.497, max(e.x, e.y)); shine = 0.86;' : ''}`)
			.replace('#include <aomap_fragment>', `
				bool vault = q.z > ${(VAULT_Z + 0.15).toFixed(2)}; float lit = vault ? 0.16 : 0.3; vec3 eye = normalize(cameraPosition - vP), r = reflect(-eye, n0); float high = vault ? ${LOW.toFixed(2)} : ${TOP.toFixed(2)}, up = max(r.y, 0.02), glow = 0.0; vec3 hit = q + r * (high - q.y) / up; float soft = 0.05 + (1.0 - shine) * length(hit - q) * 0.45;
				if (vault) { vec3 l = vec3(0.0, high, 7.4) - q; float d = dot(l, l); lit += 5.5 * max(dot(n0, l) / sqrt(d), 0.0) * l.y / sqrt(d) / (d + 1.2); glow = pane(hit.xz - vec2(0.0, 7.4), soft); }
				else for (int i = 0; i < 6; ++i) { vec3 l = vec3(LAMP[i].x, high, LAMP[i].y) - q; float d = dot(l, l); lit += 5.2 * max(dot(n0, l) / sqrt(d), 0.0) * max(l.y, 0.0) / sqrt(d) / (d + 1.5); glow += pane(hit.xz - LAMP[i], soft); }
				lit *= mix(0.72, 1.0, smoothstep(0.0, 0.7, q.y)) * (n0.y > 0.5 ? 1.0 : mix(1.0, 0.8, smoothstep(high - 0.8, high, q.y)));
				vec3 warm = vault ? vec3(0.86, 0.95, 1.05) : vec3(1.12, 0.96, 0.76), red = vec3(1.0, 0.06, 0.03) * uAlarm * (0.12 + 0.5 * pow(0.5 + 0.5 * sin(uClock * 7.0), 2.0)); float fresnel = 0.05 + 0.75 * pow(1.0 - max(dot(eye, n0), 0.0), 5.0);
				reflectedLight.indirectDiffuse = diffuseColor.rgb * (lit * warm + red) * 1.05; reflectedLight.indirectSpecular = (r.y > 0.0 ? glow * 3.4 + 0.32 : 0.16) * warm * mix(vec3(fresnel * shine), diffuseColor.rgb, vF.y) * (0.25 + shine);`)
			.replace('#include <roughnessmap_fragment>', 'float roughnessFactor = clamp(vF.x, 0.2, 1.0);').replace('#include <metalnessmap_fragment>', 'float metalnessFactor = 0.0;');
	};
	return m;
}

const STONE = 0xe9dfcb, TRIM = 0xf7f1e2, GOLD = 0xd9a63c, WOOD = 0x5f3821, STEEL = 0x8d969c, GREEN = 0x1c4a3f, DARK = 0x22292d;
export function build(scene)
{
	const b = W.buildings.find(o => o.bank); at = { x: b.x, y: W.PAVE_Y + 0.015, z: b.z }; door.x = b.x; door.z = b.z + VAULT_Z; uniforms.uBank.value.set(at.x, at.y, at.z); group = new T.Group(); group.position.set(at.x, at.y, at.z); scene.add(group);
	const out = new M.Builder(), room = new M.Builder(), glass = new M.Builder(), H = 6.1, F = -11, B = 11;
	// Outside
	out.as('stone'); const front = (x0, x1, y0, y1) => out.box(x1 - x0, y1 - y0, 0.3, (x0 + x1) / 2, (y0 + y1) / 2, F + 0.15, STONE);
	for (const s of [-1, 1]) { const f = (a, c, y0, y1) => front(Math.min(s * a, s * c), Math.max(s * a, s * c), y0, y1); f(1.7, 2.7, 0, H); f(2.7, 6.5, 0, 0.8); f(2.7, 6.5, 3.7, H); f(6.5, 8, 0, H); out.box(0.3, H, B - F, s * 7.85, H / 2, 0, STONE); out.box(4.1, 0.16, 0.5, s * 4.6, 0.8, F, TRIM).box(4.1, 0.24, 0.46, s * 4.6, 3.8, F, TRIM); glass.box(3.8, 2.9, 0.04, s * 4.6, 2.25, F + 0.18, 0xffffff); for (const k of [-0.95, 0.95]) out.box(0.07, 2.9, 0.1, s * 4.6 + k, 2.25, F + 0.14, DARK); out.box(3.8, 0.07, 0.1, s * 4.6, 2.9, F + 0.14, DARK); }
	front(-1.7, 1.7, 3.3, H); out.box(16, H, 0.3, 0, H / 2, B - 0.15, STONE).box(16.4, 0.5, B - F + 0.4, 0, H + 0.1, 0, 0x9d968a); out.box(3.8, 0.3, 0.5, 0, 3.4, F, TRIM); for (const s of [-1, 1]) out.box(0.3, 3.3, 0.5, s * 1.8, 1.65, F, TRIM);
	for (const x of [-7.3, -2.25, 2.25, 7.3]) { out.box(1, 0.34, 0.8, x, 0.17, F - 0.1, TRIM).cyl(0.33, 0.39, 4.4, x, 2.55, F - 0.12, TRIM, 20).cyl(0.42, 0.42, 0.1, x, 0.4, F - 0.12, TRIM, 20).cyl(0.45, 0.34, 0.24, x, 4.85, F - 0.12, TRIM, 20).box(1, 0.16, 0.9, x, 5.02, F - 0.1, TRIM); for (let i = 0; i < 7; ++i) { const a = -Math.PI + i * Math.PI / 6; out.cyl(0.035, 0.035, 4.2, x + Math.cos(a) * 0.36, 2.55, F - 0.12 + Math.sin(a) * 0.36, 0xd8ceb8, 5); } }
	out.box(16.6, 1.15, 1, 0, 5.65, F - 0.06, TRIM).box(17, 0.2, 1.3, 0, 6.32, F - 0.08, TRIM); for (let i = 0; i < 38; ++i) out.box(0.2, 0.17, 0.2, -7.9 + i * 0.427, 6.13, F - 0.56, TRIM);
	{ const t = new T.Shape(); t.moveTo(-8.4, 0); t.lineTo(8.4, 0); t.lineTo(0, 2.5); t.closePath(); out.add(new T.ExtrudeGeometry(t, { depth: 0.9, bevelEnabled: false }), STONE, M.at(0, 6.42, F - 0.5)); for (const s of [-1, 1]) out.box(8.95, 0.24, 1.3, s * 4.25, 7.72, F - 0.1, TRIM, 0, 0, -s * 0.29); out.as('brass').cyl(0.62, 0.62, 0.14, 0, 7.3, F - 0.56, GOLD, 28, Math.PI / 2).as('stone').box(16.2, 0.8, 0.26, 0, H + 0.6, B - 0.1, TRIM); for (const s of [-1, 1]) out.box(0.26, 0.8, B - F, s * 7.95, H + 0.6, 0, TRIM); }
	// Doors, standing open
	out.as('brass'); for (const s of [-1, 1]) { out.box(0.08, 3.1, 0.1, s * 1.62, 1.6, F + 0.35, GOLD).box(0.06, 0.12, 1.5, s * 1.62, 0.12, F + 1.05, GOLD).box(0.06, 0.12, 1.5, s * 1.62, 3.05, F + 1.05, GOLD).box(0.08, 3.1, 0.1, s * 1.62, 1.6, F + 1.8, GOLD).cyl(0.022, 0.022, 0.8, s * 1.54, 1.2, F + 1.65, GOLD, 8); glass.box(0.03, 2.9, 1.4, s * 1.62, 1.6, F + 1.05, 0xffffff); }
	const outer = M.mesh(out.build(), M.propMat, true, true), panes = M.mesh(glass.build(), M.glassMat, false); panes.renderOrder = 3; group.add(outer, panes);
	const board = (back, ink) => { const c = new T.CanvasTexture(X.canvas(2048, 176, (g, w, h) => { g.fillStyle = back; g.fillRect(0, 0, w, h); g.fillStyle = ink; g.font = '800 142px "Barlow Condensed", sans-serif-condensed, sans-serif'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.letterSpacing = '26px'; g.fillText('BANCO DA ILHA', w / 2 + 13, h / 2 + 8); })); c.colorSpace = T.SRGBColorSpace; c.anisotropy = 8; return c; };
	const sign = new T.Mesh(new T.PlaneGeometry(9.6, 0.82), new T.MeshStandardMaterial({ map: board('#12352d', '#f3c65a'), emissive: 0xffffff, emissiveMap: board('#030a08', '#f6bf4e'), emissiveIntensity: 0.55, roughness: 0.4 })); sign.position.set(0, 5.66, F - 0.575); sign.rotation.y = Math.PI; group.add(sign);

	// Inside
	const wall = (w, h, d, x, y, z, c = 0xe8dcc2) => room.as('plaster').box(w, h, d, x, y, z, c), dado = (w, d, x, z) => { room.as('wood').box(w, 1.05, d, x, 0.52, z, WOOD).box(w + 0.02, 0.08, d + 0.05, x, 1.08, z, 0x7a4a2c); };
	for (const s of [-1, 1]) { wall(0.06, TOP, 15, s * 7.67, TOP / 2, -3.4); dado(0.08, 14.9, s * 7.62, -3.4); for (let i = 0; i < 4; ++i) room.as('plaster').box(0.24, TOP, 0.5, s * 7.56, TOP / 2, -9.6 + i * 4.2, 0xf6eedb); for (const [a, c, y0, y1] of [[1.7, 2.7, 0, TOP], [2.7, 6.5, 0, 0.8], [2.7, 6.5, 3.7, TOP], [6.5, 7.7, 0, TOP]]) wall(c - a, y1 - y0, 0.05, s * (a + c) / 2, (y0 + y1) / 2, F + 0.33); }
	wall(3.4, TOP - 3.3, 0.05, 0, (TOP + 3.3) / 2, F + 0.33); room.as('plaster').box(15.6, 0.1, 15.2, 0, TOP + 0.05, -3.4, 0xf3ead6); for (const [x, z] of HALL) room.as('brass').box(2.9, 0.1, 0.98, x, TOP - 0.02, z, GOLD);
	for (const s of [-1, 1]) wall(6.5, TOP, 0.4, s * 4.45, TOP / 2, VAULT_Z); wall(2.4, TOP - 2.75, 0.4, 0, (TOP + 2.75) / 2, VAULT_Z); room.as('steel'); for (const s of [-1, 1]) room.box(0.34, 2.95, 0.62, s * 1.34, 1.47, VAULT_Z, STEEL); room.box(3.02, 0.34, 0.62, 0, 2.9, VAULT_Z, STEEL); for (let i = 0; i < 9; ++i) for (const s of [-1, 1]) room.cyl(0.045, 0.045, 0.06, s * 1.34, 0.25 + i * 0.31, VAULT_Z - 0.33, 0x5d666b, 8, Math.PI / 2);
	room.as('brass').cyl(0.85, 0.85, 0.06, 0, 4.35, VAULT_Z - 0.22, GOLD, 32, Math.PI / 2).as('plaster').cyl(0.76, 0.76, 0.08, 0, 4.35, VAULT_Z - 0.22, 0xf7f1e2, 32, Math.PI / 2).as('painted').box(0.05, 0.5, 0.04, 0, 4.55, VAULT_Z - 0.28, DARK).box(0.36, 0.05, 0.04, 0.16, 4.35, VAULT_Z - 0.28, DARK);		// Clock
	for (const s of [-1, 1])		// Counters with glass, a walkway in the middle
	{
		room.as('wood').box(5.2, 1.1, 0.75, s * 5.05, 0.55, 0.4, WOOD).as('stone').box(5.35, 0.09, 0.95, s * 5.02, 1.14, 0.38, 0x24332f).as('brass').box(5.2, 0.05, 0.05, s * 5.05, 2.35, 0.3, GOLD); for (let i = 0; i < 4; ++i) room.box(0.05, 1.2, 0.05, s * (2.5 + i * 1.7), 1.75, 0.3, GOLD); for (let i = 0; i < 3; ++i) room.as('wood').box(1.45, 0.78, 0.04, s * (3.35 + i * 1.7), 0.55, 0.01, 0x74452a).as('painted').box(0.42, 0.3, 0.05, s * (3.35 + i * 1.7), 1.38, 0.62, DARK, s * 0.2).box(0.5, 0.03, 0.18, s * (3.35 + i * 1.7), 1.2, 0.5, 0x3a4449);
		room.as('leather').box(2.4, 0.42, 0.75, s * 6.2, 0.24, -9.7, GREEN).box(2.4, 0.5, 0.16, s * 6.2, 0.68, -10.02, GREEN); for (const k of [-1.12, 1.12]) room.box(0.16, 0.6, 0.75, s * 6.2 + k, 0.32, -9.7, GREEN); room.as('ceramic').cyl(0.3, 0.22, 0.6, s * 7.05, 0.3, -5.6, 0xf2ece0, 16).as('leaf'); for (let i = 0; i < 9; ++i) { const a = i * 2.4; room.box(0.14, 1.1, 0.02, s * 7.05 + Math.cos(a) * 0.18, 1.05, -5.6 + Math.sin(a) * 0.18, i % 2 ? 0x3f7f3a : 0x5a9a48, a, 0.25, 0.2); }
		for (let i = 0; i < 4; ++i) { room.as('brass').cyl(0.16, 0.18, 0.04, s * 1.15, 0.02, -6.6 + i * 1.7, GOLD, 16).cyl(0.03, 0.03, 0.95, s * 1.15, 0.5, -6.6 + i * 1.7, GOLD, 10).ball(0.05, s * 1.15, 1, -6.6 + i * 1.7, GOLD); if (i) for (let k = 0; k < 8; ++k) { const t = (k + 0.5) / 8, y = h => 0.93 - Math.sin(h * Math.PI) * 0.2; room.as('velvet').box(0.045, 0.05, 0.225, s * 1.15, y(t), -8.3 + (i + t) * 1.7, 0x8a1f1f, 0, -Math.atan2(y(t + 0.06) - y(t - 0.06), 0.2)); } }
	}
	// Vault: deposit boxes, shelves with gold, tables
	const steel = (w, h, d, x, y, z, c = STEEL) => room.as('steel').box(w, h, d, x, y, z, c); steel(11, 0.1, 6.6, 0, LOW + 0.05, 7.5, 0x6d767b); for (const s of [-1, 1]) steel(0.2, LOW, 6.6, s * 5.4, LOW / 2, 7.5, 0x727b80); steel(11, LOW, 0.2, 0, LOW / 2, 10.7, 0x727b80); for (const s of [-1, 1]) steel(4.3, LOW, 0.08, s * 3.4, LOW / 2, VAULT_Z + 0.24, 0x727b80); steel(2.7, LOW - 2.9, 0.08, 0, (LOW + 2.9) / 2, VAULT_Z + 0.24, 0x727b80); room.as('painted').box(2.7, 0.03, 0.8, 0, LOW - 0.02, 7.4, 0xffffff);
	for (let i = 0; i < 14; ++i) for (let j = 0; j < 7; ++j) { const x = -4.55 + i * 0.7, y = 0.42 + j * 0.46; room.as('alloy').box(0.64, 0.4, 0.06, x, y, 10.57, (i * 5 + j * 3) % 7 ? 0xa9b1b6 : 0x98a1a7).as('brass').cyl(0.035, 0.035, 0.05, x + 0.18, y, 10.52, GOLD, 8, Math.PI / 2); }
	for (const s of [-1, 1]) { for (const y of [0.5, 1.25, 2]) { steel(0.75, 0.05, 4.4, s * 4.85, y, 7.7, 0x59636a); for (let i = 0; i < 6; ++i) { const n = 3 - (i + Math.round(y * 2)) % 3; for (let k = 0; k < n; ++k) for (let a = 0; a < 3 - k; ++a) room.as('brass').box(0.42, 0.09, 0.14, s * 4.82, y + 0.075 + k * 0.095, 6 + i * 0.68 + (a - (2 - k) / 2) * 0.16, 0xf0b93a); } } for (const z of [5.55, 9.85]) steel(0.7, 2.3, 0.06, s * 4.85, 1.15, z, 0x59636a); }
	steel(2.6, 0.08, 1.1, 0, 0.92, 8.6, 0xb4bcc0); for (const [x, z] of [[-1.2, 8.15], [1.2, 8.15], [-1.2, 9.05], [1.2, 9.05]]) steel(0.07, 0.9, 0.07, x, 0.45, z, 0x6a7378);
	const inner = M.mesh(room.build(), indoor(false), false, true); group.add(inner); const lampMat = new T.MeshBasicMaterial({ color: 0xfff0d2 }); lampMat.color.multiplyScalar(2.6); const lamps = new M.Builder(); for (const [x, z] of HALL) lamps.box(2.6, 0.05, 0.68, x, TOP - 0.07, z); lamps.box(2.6, 0.04, 0.68, 0, LOW - 0.05, 7.4); group.add(new T.Mesh(lamps.build(), lampMat));
	const ground = new M.Builder(); ground.box(15.6, 0.02, 21.9, 0, 0.001, -0.02, 0xffffff); group.add(M.mesh(ground.build(), indoor(true), false, true));
	const beacons = new M.Builder(); for (const [x, y, z] of [[-1.9, 3.1, VAULT_Z - 0.4], [1.9, 3.1, VAULT_Z - 0.4]]) beacons.cyl(0.13, 0.16, 0.24, x, y, z, 0xffffff, 14); beacons.cyl(0.13, 0.16, 0.26, 0, 3.72, F - 0.42, 0xffffff, 14); build.lamp = new T.MeshStandardMaterial({ color: 0x8a1410, emissive: 0xff1a0a, emissiveIntensity: 0.1, roughness: 0.25 }); group.add(new T.Mesh(beacons.build(), build.lamp));

	// Steel door with a spoked wheel. A dynamic body that is held in place until it is blown off.
	const d = new M.Builder().as('steel').box(2.36, 2.72, 0.34, 0, 0, 0, 0x9aa3a8).box(2.1, 2.46, 0.06, 0, 0, -0.19, 0xb3bbbf); d.as('alloy').cyl(0.86, 0.86, 0.12, 0, 0.05, -0.22, 0x7d868b, 40, Math.PI / 2).cyl(0.7, 0.7, 0.1, 0, 0.05, -0.28, 0xc2c9cc, 40, Math.PI / 2); for (let i = 0; i < 12; ++i) { const a = i * Math.PI / 6; d.as('brass').cyl(0.035, 0.035, 0.05, Math.cos(a) * 0.78, 0.05 + Math.sin(a) * 0.78, -0.29, GOLD, 8, Math.PI / 2); }
	d.as('chrome').add(new T.TorusGeometry(0.4, 0.035, 10, 40), 0xe5eaec, M.at(0, 0.05, -0.5)).cyl(0.09, 0.09, 0.3, 0, 0.05, -0.42, 0xd5dadd, 16, Math.PI / 2); for (let i = 0; i < 5; ++i) d.box(0.04, 0.78, 0.04, 0, 0.05, -0.5, 0xe5eaec, 0, 0, i * Math.PI / 5); for (const y of [-0.9, 0, 0.9]) for (const s of [-1, 1]) d.cyl(0.07, 0.07, 0.12, s * 1.2, y, 0, 0xcfd6d9, 12, 0, Math.PI / 2);
	const dm = M.mesh(d.build(), indoor(false), true, true); scene.add(dm); door.mesh = dm;
	// Money bags
	const s = new M.Builder().as('canvas').add(new T.SphereGeometry(0.26, 20, 14), 0xc9ab74, M.at(0, 0.21, 0).scale(V(1, 0.86, 0.9))).cyl(0.07, 0.12, 0.12, 0, 0.45, 0, 0xc9ab74, 12).cyl(0.13, 0.07, 0.09, 0, 0.55, 0, 0xd6ba86, 12).as('cloth').cyl(0.085, 0.085, 0.04, 0, 0.49, 0, 0x7a2f1c, 12); s.as('painted').box(0.03, 0.2, 0.012, 0, 0.24, -0.236, 0x1d5b34); for (const [y, z] of [[0.31, 0], [0.24, 0], [0.17, 0]]) s.box(0.13, 0.026, 0.014, 0, y, -0.236 + z, 0x1d5b34); for (const [x, y] of [[-0.052, 0.275], [0.052, 0.205]]) s.box(0.026, 0.09, 0.014, x, y, -0.236, 0x1d5b34);
	build.sack = s.build(); const lit = indoor(false); for (const [x, y, z] of [[-0.8, 0.96, 8.6], [0, 0.96, 8.6], [0.8, 0.96, 8.6], [-3.6, 0, 7], [3.6, 0, 6.6], [3.3, 0, 9.4]]) { const m = M.mesh(build.sack, lit, false, true); m.position.set(x, y, z); m.rotation.y = (x * 7 + z) % 1 - 0.5; group.add(m); bags.push({ m, x: at.x + x, z: at.z + z, taken: false }); }
	// Two tellers and three customers
	for (const [i, x, z, r] of [[2, -5, 1.7, Math.PI], [9, 5, 1.7, Math.PI], [5, -3.4, -0.7, 0], [11, -0.2, -2.2, 0.1], [14, 6, -8.9, -0.4]]) { const m = makePerson(townLook(i)); m.position.set(x, 0, z); m.rotation.y = r; group.add(m); staff.push({ m, r, x, z, up: 0 }); }
}
export const sack = () => new T.Mesh(build.sack, M.propMat);		// The one on the robber's back

export function solids()
{
	const box = (w, h, d, x, y, z) => P.addStatic(P.boxShape(w / 2, h / 2, d / 2), [at.x + x, at.y + y, at.z + z]); for (const s of [-1, 1]) { box(1, 6.1, 0.4, s * 2.2, 3.05, -10.85); box(5.3, 6.1, 0.4, s * 5.35, 3.05, -10.85); box(0.4, 6.1, 22, s * 7.85, 3.05, 0); box(5.3, 2.4, 0.9, s * 5.05, 1.2, 0.4); box(0.1, 3, 1.5, s * 1.62, 1.5, -9.95); box(0.12, 1, 5.4, s * 1.15, 0.5, -4.05); box(6.5, 6.1, 0.6, s * 4.45, 3.05, VAULT_Z); box(0.4, 3.8, 6.6, s * 5.4, 1.9, 7.5); box(0.8, 2.3, 4.4, s * 4.85, 1.15, 7.7); box(2.5, 0.9, 0.8, s * 6.2, 0.45, -9.75); box(0.8, 5, 0.6, s * 2.25, 2.5, -11.1); box(0.8, 5, 0.6, s * 7.3, 2.5, -11.1); }
	box(3.4, 2.8, 0.4, 0, 4.7, -10.85); box(16.4, 0.5, 22.4, 0, 6.2, 0); box(16, 6.1, 0.4, 0, 3.05, 10.85); box(2.4, 3.3, 0.6, 0, 4.4, VAULT_Z); box(11, 0.1, 6.6, 0, LOW + 0.05, 7.5); box(2.6, 0.95, 1.1, 0, 0.48, 8.6);
	slab = P.addDynamic(P.boxShape(1.18, 1.36, 0.2), home(), [0, 0, 0, 1], { mass: 350, friction: 0.7, angularDamping: 0.3 }); slab.setDynamic(false); plate = { b: slab, m: door.mesh, kind: 'pole' }; P.tag(slab.body, { kind: 'metal', o: plate }); return plate;
}
const home = () => [at.x, at.y + 1.38, at.z + VAULT_Z - 0.05];

export function blast()
{
	if (door.open) return; door.open = true; slab.setDynamic(true); slab.push([at.x + 0.3, at.y + 0.9, at.z + VAULT_Z + 0.1], (Math.random() - 0.5) * 300, 1100, -2500);
	const [x, y, z] = [at.x, at.y + 1.3, at.z + VAULT_Z - 0.3]; for (let i = 0; i < 34; ++i) { const a = Math.random() * 6.28, r = Math.random() * 3.4; FX.puff(x + Math.cos(a) * 0.5, y + Math.sin(a) * 0.8, z, Math.cos(a) * r, Math.sin(a) * r * 0.6 + 0.8, -1 - Math.random() * 5, 0.5 + Math.random() * 0.5, 1.2 + Math.random() * 1.6, 0.55, i % 3 ? [0.32, 0.3, 0.28] : [0.6, 0.55, 0.5]); }
	for (let i = 0; i < 16; ++i) { const a = Math.random() * 6.28, r = 1 + Math.random() * 3; FX.puff(x, y, z, Math.cos(a) * r, Math.sin(a) * r, -2 - Math.random() * 4, 0.5, 0.2 + Math.random() * 0.2, 0.95, i % 2 ? [8, 3, 0.5] : [6, 5, 2]); } A.play('blast', 1.2, { p: [x, y, z], reach: 40 }); A.play('crash', 0.7, { p: [x, y, z], late: 0.5 }); A.play('steel', 0.6, { p: [x, y, z], late: 0.75, rate: 0.5 });
}
export function take(i) { const b = bags[i]; if (!b || b.taken) return false; b.taken = true; b.m.visible = false; return true; }
export function reset() { for (const b of bags) { b.taken = false; b.m.visible = true; } if (door.open) { door.open = false; slab.setDynamic(false); slab.teleport(home(), [0, 0, 0, 1]); } alarm(false); }
let ringing = false; export const alarm = on => { ringing = on; }; export const ringingNow = () => ringing;

export function update(dt, eye)
{
	const far = Math.hypot(eye.x - at.x, eye.z - at.z), near = far < 60; uniforms.uClock.value += dt; uniforms.uAlarm.value += ((ringing ? 1 : 0) - uniforms.uAlarm.value) * Math.min(1, dt * 5); build.lamp.emissiveIntensity = ringing ? 0.4 + 7 * Math.max(0, Math.sin(uniforms.uClock.value * 7)) : 0.1;
	for (const o of staff)
	{
		o.m.visible = near; if (!near) continue; o.up += ((ringing ? 1 : 0) - o.up) * Math.min(1, dt * 6); o.m.pose(0, 0, false, false); if (o.up < 0.01) continue;
		o.m.rig.arms.forEach((a, i) => { const k = i ? 1 : -1; a.rotation.x += (0.1 - a.rotation.x) * o.up; a.rotation.z += (k * (2.7 + Math.sin(uniforms.uClock.value * 9 + o.x) * 0.05) - a.rotation.z) * o.up; a.low.rotation.x *= 1 - o.up * 0.7; }); o.m.position.y = -0.02 * o.up;
	}
}
