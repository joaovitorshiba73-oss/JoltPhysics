// Smoke, dust, splashes and skid marks.
import * as T from 'three';

const N = 220, SKID = 700;
let points, geo, life, cursor = 0, skid, sPos, sCol, sCursor = 0;
const vel = new Float32Array(N * 3), last = [null, null, null, null];

export function init(scene)
{
	geo = new T.BufferGeometry(); life = new Float32Array(N * 4);
	geo.setAttribute('position', new T.BufferAttribute(new Float32Array(N * 3), 3)); geo.setAttribute('aLife', new T.BufferAttribute(life, 4)); geo.setAttribute('aColor', new T.BufferAttribute(new Float32Array(N * 3), 3));
	points = new T.Points(geo, new T.ShaderMaterial({ transparent: true, depthWrite: false, uniforms: { uScale: { value: 600 }, uLight: { value: 1 } },
		vertexShader: 'attribute vec4 aLife; attribute vec3 aColor; varying vec4 vC; uniform float uScale; void main() { float t = aLife.x / max(aLife.y, 0.001); vC = vec4(aColor, t <= 0.0 ? 0.0 : aLife.w * t * smoothstep(1.0, 0.85, t)); vec4 p = modelViewMatrix * vec4(position, 1.0); gl_Position = projectionMatrix * p; gl_PointSize = t <= 0.0 ? 0.0 : min(aLife.z * (1.0 + (1.0 - t) * 2.4) * uScale / -p.z, 260.0); }',
		fragmentShader: 'varying vec4 vC; uniform float uLight; void main() { vec2 q = gl_PointCoord - 0.5; float a = smoothstep(0.5, 0.08, length(q)) * vC.a; if (a < 0.004) discard; gl_FragColor = vec4(vC.rgb * uLight * (1.0 - q.y * 0.3), a);\n#include <tonemapping_fragment>\n#include <colorspace_fragment>\n}' }));
	points.frustumCulled = false; points.renderOrder = 5; scene.add(points);
	const g = new T.BufferGeometry(); sPos = new Float32Array(SKID * 18); sCol = new Float32Array(SKID * 24); g.setAttribute('position', new T.BufferAttribute(sPos, 3)); g.setAttribute('color', new T.BufferAttribute(sCol, 4));
	skid = new T.Mesh(g, new T.MeshBasicMaterial({ vertexColors: true, transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -3, polygonOffsetUnits: -3 })); skid.frustumCulled = false; skid.renderOrder = 1; scene.add(skid);
}

export function puff(x, y, z, vx, vy, vz, size, time, alpha, color)
{
	const i = cursor; cursor = (cursor + 1) % N; geo.attributes.position.setXYZ(i, x, y, z); vel.set([vx, vy, vz], i * 3); life.set([time, time, size, alpha], i * 4); geo.attributes.aColor.setXYZ(i, ...color);
}
export function burst(x, y, z, n, color, power = 2, size = 0.35) { for (let i = 0; i < n; ++i) { const a = Math.random() * 6.28, r = Math.random() * power; puff(x, y, z, Math.cos(a) * r, power * (0.4 + Math.random() * 0.7), Math.sin(a) * r, size, 0.6 + Math.random() * 0.6, 0.5, color); } }

// Adds a strip between the previous and the current contact of a wheel; pass null to lift it
export function mark(wheel, p, side, alpha, color)
{
	const o = last[wheel]; if (!p) { last[wheel] = null; return; }
	const w = 0.11, a = [p[0] - side[0] * w, p[1] + 0.025, p[2] - side[1] * w], b = [p[0] + side[0] * w, p[1] + 0.025, p[2] + side[1] * w];
	if (o) { const d = Math.hypot(p[0] - o.p[0], p[2] - o.p[2]); if (d < 0.3) return; if (d < 3) { const s = sCursor; sCursor = (sCursor + 1) % SKID; sPos.set([...o.a, ...a, ...b, ...o.a, ...b, ...o.b], s * 18); for (let k = 0; k < 6; ++k) sCol.set([...color, k === 0 || k === 3 || k === 5 ? o.alpha : alpha], s * 24 + k * 4); skid.geometry.attributes.position.needsUpdate = skid.geometry.attributes.color.needsUpdate = true; } }
	last[wheel] = { p: [...p], a, b, alpha };
}

export function update(dt, height, light)
{
	const p = geo.attributes.position.array;
	for (let i = 0; i < N; ++i) { if (life[i * 4] <= 0) continue; life[i * 4] -= dt; const k = Math.exp(-dt * 1.6); for (let a = 0; a < 3; ++a) { p[i * 3 + a] += vel[i * 3 + a] * dt; vel[i * 3 + a] *= k; } }
	geo.attributes.position.needsUpdate = geo.attributes.aLife.needsUpdate = geo.attributes.aColor.needsUpdate = true; points.material.uniforms.uScale.value = height; points.material.uniforms.uLight.value = light;
}
