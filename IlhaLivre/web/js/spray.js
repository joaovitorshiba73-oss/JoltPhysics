// Water thrown up by tyres. The processor only notes where and when a wheel touched the road. Every drop works out its own
// place in the vertex shader from the time since then: it leaves the contact point, rises in an arc and falls back.
import * as T from 'three';
import { uniforms } from './scene.js';

const RECORDS = 260, DROPS = 40, G = 9.8;		// One record is one wheel at one moment
let geo, mesh, mist, from, move, cursor = 0, clock = 0, mistFrom, mistMove;
const u = { uTime: { value: 0 }, uPixel: { value: 0.002 }, uShare: { value: 1 }, uSun: uniforms.uSun, uSunColor: uniforms.uSunColor, uHorizon: uniforms.uHorizon, uTop: uniforms.uTop, uNight: uniforms.uNight, uNoise: uniforms.uNoise };

export function init(scene)
{
	geo = new T.InstancedBufferGeometry(); geo.instanceCount = RECORDS * DROPS;
	geo.setAttribute('position', new T.Float32BufferAttribute([-1, 0, 0, 1, 0, 0, 1, 1, 0, -1, 1, 0], 3)); geo.setIndex([0, 1, 2, 0, 2, 3]);
	from = new T.InstancedBufferAttribute(new Float32Array(RECORDS * 4).fill(-99), 4, false, DROPS); move = new T.InstancedBufferAttribute(new Float32Array(RECORDS * 4), 4, false, DROPS);
	for (const a of [from, move]) a.setUsage(T.DynamicDrawUsage); geo.setAttribute('aFrom', from); geo.setAttribute('aMove', move);		// Contact point and time, velocity of the vehicle and strength
	mesh = new T.Mesh(geo, new T.ShaderMaterial({ uniforms: u, transparent: true, depthWrite: false, side: T.DoubleSide,
		vertexShader: `attribute vec4 aFrom, aMove; uniform float uTime, uPixel, uShare; varying float vA, vT; varying vec3 vW;
			vec4 hash(uint n) { uvec4 v = uvec4(n, n * 747796405u + 2891336453u, n ^ 3266489917u, n * 668265263u); v = v * 1664525u + 1013904223u; v.x += v.y * v.w; v.y += v.z * v.x; v.z += v.x * v.y; v.w += v.y * v.z; v ^= v >> 16; v.x += v.y * v.w; v.y += v.z * v.x; v.z += v.x * v.y; v.w += v.y * v.z; return vec4(v & 65535u) / 65535.0; }
			void main() {
				uint id = uint(gl_InstanceID); vec4 h = hash(id), k = hash(id + 7919u); float s = length(aMove.xz), power = aMove.w;
				float t = uTime - aFrom.w - h.x * 0.03, a = mix(0.35, 1.15, h.y);		// Angle on the tyre at which the drop comes loose
				vec3 along = vec3(aMove.x, 0.0, aMove.z) / max(s, 0.01), side = vec3(along.z, 0.0, -along.x);
				float throwing = (1.6 + min(s, 26.0) * 0.17) * (0.45 + 0.75 * k.w) * (0.7 + 0.5 * power);
				vec3 v0 = along * s * (1.0 - cos(a)) * 0.9 + vec3(0.0, throwing * sin(a) + 0.5, 0.0) + side * (h.z - 0.5) * (0.7 + 0.09 * s) * (1.0 + power);
				vec3 p = aFrom.xyz + side * (h.w - 0.5) * 0.16 + vec3(v0.x * t, v0.y * t - ${(G / 2).toFixed(2)} * t * t, v0.z * t), v = v0 - vec3(0.0, ${G.toFixed(1)} * t, 0.0);
				float life = 2.0 * v0.y / ${G.toFixed(1)}, on = step(0.0, t) * step(t, life) * step(k.x, power * uShare) * step(1.0, s);
				vec4 c = viewMatrix * vec4(p, 1.0); vec3 dir = mat3(viewMatrix) * v; float dist = max(-c.z, 0.1), px = dist * uPixel;
				float wide = mix(0.0035, 0.009, k.y * k.y), w = max(wide, px * 0.7); vec2 d = length(dir.xy) > 1e-4 ? normalize(dir.xy) : vec2(0.0, 1.0);
				float len = max(length(dir.xy) * mix(0.014, 0.034, k.z), w * 2.0); c.xy += vec2(-d.y, d.x) * position.x * w - d * (position.y) * len;		// Stretched along the way it flies
				vA = on * min(1.0, wide / w * 2.2) * smoothstep(0.0, 0.03, t) * (1.0 - 0.6 * smoothstep(0.7, 1.0, t / max(life, 0.01))) * smoothstep(60.0, 30.0, dist); vT = position.y; vW = p;
				gl_Position = on > 0.5 ? projectionMatrix * c : vec4(2.0, 2.0, 2.0, 1.0);
			}`,
		fragmentShader: `varying float vA, vT; varying vec3 vW; uniform vec3 uSun, uSunColor, uHorizon, uTop; uniform float uNight;
			void main() {
				vec3 v = normalize(vW - cameraPosition); float s = max(dot(v, uSun), 0.0);
				vec3 c = mix(uHorizon, uTop, 0.4) * 0.8 + uSunColor * (0.4 + 2.6 * pow(s, 8.0));		// Drops light up against the sun
				gl_FragColor = vec4(c + 0.03, vA * smoothstep(0.0, 0.25, vT) * (1.0 - vT * 0.6) * 0.95);
				#include <tonemapping_fragment>
				#include <colorspace_fragment>
			}` }));
	mesh.frustumCulled = false; mesh.renderOrder = 4; scene.add(mesh);
	// Fine water behind the tyres: soft puffs that rise, grow and vanish. They thin out close to the camera so that the view stays clear.
	const g = new T.InstancedBufferGeometry(); g.instanceCount = RECORDS; g.setAttribute('position', new T.Float32BufferAttribute([-1, -1, 0, 1, -1, 0, 1, 1, 0, -1, 1, 0], 3)); g.setIndex([0, 1, 2, 0, 2, 3]);
	mistFrom = new T.InstancedBufferAttribute(from.array, 4); mistMove = new T.InstancedBufferAttribute(move.array, 4); g.setAttribute('aFrom', mistFrom); g.setAttribute('aMove', mistMove);
	mist = new T.Mesh(g, new T.ShaderMaterial({ uniforms: u, transparent: true, depthWrite: false,
		vertexShader: `attribute vec4 aFrom, aMove; uniform float uTime, uShare; varying float vA, vL; varying vec2 vQ; varying vec3 vW;
			void main() {
				float r = fract(sin(float(gl_InstanceID) * 12.9898) * 43758.5453), r2 = fract(r * 57.31), s = length(aMove.xz), life = 0.55 + 0.45 * r, t = (uTime - aFrom.w) / life, power = aMove.w; vec3 along = vec3(aMove.x, 0.0, aMove.z) / max(s, 0.01);
				vec3 p = aFrom.xyz - along * 0.3 + aMove.xyz * vec3(0.35, 0.0, 0.35) * t * life * (1.0 - 0.4 * t) + vec3(along.z, 0.0, -along.x) * (r2 - 0.5) * (0.2 + t * 0.7); p.y += 0.06 + (0.5 + 0.03 * s) * t * (1.3 - 0.5 * t) * (0.6 + 0.6 * r);
				float size = mix(0.08, 0.3 + 0.022 * min(s, 30.0), sqrt(clamp(t, 0.0, 1.0))); vec4 c = viewMatrix * vec4(p, 1.0); float dist = -c.z, a = r * 6.283 + t * (r2 - 0.5) * 2.0; c.xy += mat2(cos(a), sin(a), -sin(a), cos(a)) * position.xy * size;
				bool on = t >= 0.0 && t < 1.0 && s > 3.0 && dist > 0.6 && r2 < 0.45 + uShare * 0.5; vA = smoothstep(0.0, 0.12, t) * (1.0 - t) * sqrt(power) * smoothstep(3.0, 18.0, s) * smoothstep(1.2, 6.0, dist) * 0.6; vQ = position.xy; vW = p; vL = r;
				gl_Position = on ? projectionMatrix * c : vec4(2.0, 2.0, 2.0, 1.0);
			}`,
		fragmentShader: `varying float vA, vL; varying vec2 vQ; varying vec3 vW; uniform vec3 uSun, uSunColor, uHorizon, uTop; uniform sampler2D uNoise;
			void main() {
				float n = texture2D(uNoise, vQ * 0.16 + vL * 7.0).r, d = length(vQ), a = vA * smoothstep(1.0, 0.15, d + (n - 0.5) * 0.9); if (a < 0.003) discard;
				float s = max(dot(normalize(vW - cameraPosition), uSun), 0.0); vec3 c = mix(uHorizon, uTop, 0.5) * 1.0 + uSunColor * (0.16 + 0.6 * pow(s, 6.0)) + 0.02; gl_FragColor = vec4(c, a);
				#include <tonemapping_fragment>
				#include <colorspace_fragment>
			}` })); mist.frustumCulled = false; mist.renderOrder = 4; scene.add(mist);
}

// power: 0..1 share of the drops, more in puddles than on damp road
export function emit(x, y, z, vx, vz, power)
{
	const i = cursor; cursor = (cursor + 1) % RECORDS; from.array.set([x, y + 0.02, z, clock], i * 4); move.array.set([vx, 0, vz, power], i * 4); from.needsUpdate = move.needsUpdate = mistFrom.needsUpdate = mistMove.needsUpdate = true;
}
export function update(dt, camera, height, share = 1) { clock += dt; u.uTime.value = clock; u.uShare.value = share; u.uPixel.value = 2 * Math.tan(camera.fov * Math.PI / 360) / camera.zoom / height; mesh.visible = mist.visible = share > 0; }
