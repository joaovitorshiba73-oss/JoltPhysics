// The picture is drawn in high dynamic range. Ambient occlusion, sunbeams, bloom and grading follow; everything but the final pass runs at reduced resolution.
import * as T from 'three';
import { sun, uniforms as world_, env } from './scene.js';

const quad = new T.Mesh(new T.BufferGeometry(), null), cam = new T.OrthographicCamera(-1, 1, 1, -1, 0, 1), scene = new T.Scene();
quad.geometry.setAttribute('position', new T.Float32BufferAttribute([-1, -1, 0, 3, -1, 0, -1, 3, 0], 3)); quad.frustumCulled = false; scene.add(quad);
const VS = 'varying vec2 vUv; void main() { vUv = position.xy * 0.5 + 0.5; gl_Position = vec4(position.xy, 0.0, 1.0); }';
const pass = (uniforms, fragmentShader, toneMapped = false) => new T.ShaderMaterial({ uniforms, vertexShader: VS, fragmentShader, depthTest: false, depthWrite: false, toneMapped });
const u = v => ({ value: v });
let main, ao, aoBlur, beams, beamsSoft, down = [], up = [], samples = -1;
export const settings = { steps: 12, beams: 4 };		// Samples along each ray, and the divisor of the resolution
// A pass for other modules
export function blit(uniforms, shader) { const material = pass(uniforms, shader); return { material, run(renderer, t) { const auto = renderer.shadowMap.autoUpdate; renderer.shadowMap.autoUpdate = false; quad.material = material; renderer.setRenderTarget(t); renderer.render(scene, cam); renderer.shadowMap.autoUpdate = auto; } }; }

const DEPTH = `uniform highp sampler2D tDepth; uniform vec4 uProj; uniform vec2 uNF;
	float viewZ(vec2 uv) { float d = texture2D(tDepth, uv).r; return uNF.x * uNF.y / (uNF.y - d * (uNF.y - uNF.x)); }
	vec3 viewPos(vec2 uv) { float z = viewZ(uv); return vec3((uv * 2.0 - 1.0) * uProj.xy * z, -z); }`;
const shared = { tDepth: u(null), uProj: u(new T.Vector4()), uNF: u(new T.Vector2()), uTexel: u(new T.Vector2()) };

const aoMat = pass({ ...shared }, `varying vec2 vUv; uniform vec2 uTexel; ${DEPTH}
	void main() {
		vec2 at = vUv + uTexel * 0.25;		// Middle of a depth pixel. The corner between four would round either way and draw lines.
		vec3 p = viewPos(at); float dist = -p.z;
		if (dist > 150.0) { gl_FragColor = vec4(1.0); return; }
		vec3 r = viewPos(at + vec2(uTexel.x, 0.0)) - p, l = p - viewPos(at - vec2(uTexel.x, 0.0)), t = viewPos(at + vec2(0.0, uTexel.y)) - p, b = p - viewPos(at - vec2(0.0, uTexel.y));
		vec3 n = normalize(cross(abs(r.z) < abs(l.z) ? r : l, abs(t.z) < abs(b.z) ? t : b));
		float radius = 1.0 + dist * 0.03, rot = 6.2832 * fract(52.9829189 * fract(dot(gl_FragCoord.xy, vec2(0.06711056, 0.00583715)))), occ = 0.0;
		vec2 scale = min(radius / (uProj.xy * dist) * 0.5, vec2(0.16));
		for (int i = 0; i < 10; ++i) {
			float a = (float(i) + 0.5) / 10.0, th = float(i) * 2.39996 + rot;
			vec3 v = viewPos(at + vec2(cos(th), sin(th)) * scale * a) - p; float d2 = dot(v, v), f = max(0.0, 1.0 - d2 / (radius * radius));
			occ += f * max(0.0, dot(v, n) - 0.0015 * dist - 0.015) / sqrt(d2 + 0.0001);
		}
		float k = clamp(1.0 - occ * 0.48, 0.0, 1.0);
		gl_FragColor = vec4(mix(k * k, 1.0, smoothstep(70.0, 150.0, dist)));
	}`);
const blurMat = pass({ ...shared, tMap: u(null) }, `varying vec2 vUv; uniform sampler2D tMap; uniform vec2 uTexel; ${DEPTH}
	void main() {
		float z = viewZ(vUv), s = 0.0, w = 0.0;
		for (int y = -1; y <= 2; ++y) for (int x = -1; x <= 2; ++x) { vec2 q = vUv + (vec2(float(x), float(y)) - 0.5) * uTexel; float k = max(0.001, 1.0 - abs(viewZ(q) - z) / (0.05 * z + 0.05)); s += texture2D(tMap, q).r * k; w += k; }
		gl_FragColor = vec4(s / w);
	}`);
// Sunbeams. Walks along the ray of every pixel and asks the shadow map at each step whether the sun reaches that point of the air.
const beamMat = pass({ ...shared, uShadow: u(null), uToShadow: u(new T.Matrix4()), uToWorld: u(new T.Matrix4()), uEye: u(new T.Vector3()), uSunDir: u(new T.Vector3()), uGlow: u(new T.Color()), uReach: u(80) }, `varying vec2 vUv; ${DEPTH}
	uniform highp sampler2DShadow uShadow; uniform mat4 uToShadow, uToWorld; uniform vec3 uEye, uSunDir, uGlow; uniform float uReach;
	void main() {
		vec3 p = viewPos(vUv), w = mat3(uToWorld) * p; float len = length(p), end = min(len, uReach); w /= len;
		vec3 a = (uToShadow * vec4(uEye, 1.0)).xyz, b = mat3(uToShadow) * w * end;		// The sun is an orthographic camera, so the ray stays straight in its map
		float jit = fract(52.9829189 * fract(dot(gl_FragCoord.xy, vec2(0.06711056, 0.00583715)))), lit = 0.0;
		for (int i = 0; i < STEPS; ++i) { vec3 s = a + b * (float(i) + jit) / float(STEPS); float edge = max(abs(s.x - 0.5), abs(s.y - 0.5)); lit += edge > 0.495 ? 1.0 : texture(uShadow, vec3(s.xy, s.z - 0.0006)); }
		float mu = dot(w, uSunDir), g = 0.72, phase = 0.025 + (1.0 - g * g) / (12.566 * pow(max(1.0 + g * g - 2.0 * g * mu, 1e-3), 1.5));		// Mostly scattered forwards: strongest when looking towards the sun
		gl_FragColor = vec4(uGlow * lit / float(STEPS) * end * 0.0042 * min(phase, 1.1), 1.0);
	}`); beamMat.defines = { STEPS: 12 };
const beamBlur = pass({ ...shared, tMap: u(null) }, `varying vec2 vUv; uniform sampler2D tMap; uniform vec2 uTexel; ${DEPTH}
	void main() {
		float z = viewZ(vUv), w = 0.0; vec3 s = vec3(0.0); vec2 t = 1.0 / vec2(textureSize(tMap, 0));
		for (int y = -2; y <= 2; ++y) for (int x = -2; x <= 2; ++x) { vec2 q = vUv + vec2(float(x), float(y)) * t; float k = max(0.01, 1.0 - abs(viewZ(q) - z) / (0.12 * z + 0.3)); s += texture2D(tMap, q).rgb * k; w += k; }
		gl_FragColor = vec4(s / w, 1.0);
	}`);
// Bloom: whatever exceeds the threshold is halved in size again and again, then added up from the widest blur to the finest
const brightMat = pass({ tMap: u(null), uPix: u(new T.Vector2()) }, `varying vec2 vUv; uniform sampler2D tMap; uniform vec2 uPix;
	void main() { vec3 c = vec3(0.0); float t = 0.0; for (int i = 0; i < 4; ++i) { vec3 s = min(texture2D(tMap, vUv + (vec2(float(i % 2), float(i / 2)) - 0.5) * uPix * 2.0).rgb, vec3(90.0)); float l = max(s.r, max(s.g, s.b)), w = 1.0 / (1.0 + l * 0.15); c += s * max(l - 1.25, 0.0) / max(l, 1e-4) * w; t += w; } gl_FragColor = vec4(c / t, 1.0); }`);
const downMat = pass({ tMap: u(null), uPix: u(new T.Vector2()) }, `varying vec2 vUv; uniform sampler2D tMap; uniform vec2 uPix;
	void main() { vec3 c = texture2D(tMap, vUv).rgb * 4.0; for (int i = 0; i < 4; ++i) c += texture2D(tMap, vUv + (vec2(float(i % 2), float(i / 2)) * 2.0 - 1.0) * uPix).rgb; gl_FragColor = vec4(c / 8.0, 1.0); }`);
const upMat = pass({ tMap: u(null), tNext: u(null), uPix: u(new T.Vector2()), uSpread: u(1) }, `varying vec2 vUv; uniform sampler2D tMap, tNext; uniform vec2 uPix; uniform float uSpread;
	void main() { vec3 c = vec3(0.0); for (int y = -1; y <= 1; ++y) for (int x = -1; x <= 1; ++x) c += texture2D(tMap, vUv + vec2(float(x), float(y)) * uPix).rgb * float((2 - abs(x)) * (2 - abs(y))); gl_FragColor = vec4(texture2D(tNext, vUv).rgb + c / 16.0 * uSpread, 1.0); }`);
export const finalMat = pass({ tMap: u(null), tAO: u(null), tBloom: u(null), tBeams: u(null), uShow: u(0) }, `varying vec2 vUv; uniform sampler2D tMap, tAO, tBloom, tBeams; uniform float uShow;
	void main() {
		vec3 c = texture2D(tMap, vUv).rgb; float ao = texture2D(tAO, vUv).r, l = dot(c, vec3(0.3, 0.6, 0.1));
		c *= mix(vec3(ao), vec3(1.0), smoothstep(0.7, 2.5, l) * 0.6); c += texture2D(tBeams, vUv).rgb; c += texture2D(tBloom, vUv).rgb * 0.05;		// All of this is light, so it is added before the filmic curve
		vec2 q = vUv - 0.5; c *= 1.0 - dot(q, q) * 0.32; c = mix(vec3(dot(c, vec3(0.3, 0.6, 0.1))), c, 1.03);
		if (uShow > 1.5) c = uShow > 2.5 ? texture2D(tBloom, vUv).rgb * 0.05 : texture2D(tBeams, vUv).rgb; else if (uShow > 0.5) c = vec3(ao);
		gl_FragColor = vec4(c, 1.0);
		#include <tonemapping_fragment>
		#include <colorspace_fragment>
		gl_FragColor.rgb += (fract(52.98 * fract(dot(gl_FragCoord.xy, vec2(0.0671, 0.00584)))) - 0.5) / 255.0;
	}`, true);

function target(w, h, type, o = {}) { return new T.WebGLRenderTarget(Math.max(1, Math.floor(w)), Math.max(1, Math.floor(h)), { type, depthBuffer: false, ...o }); }
export function resize(renderer, msaa)
{
	const s = renderer.getDrawingBufferSize(new T.Vector2()), w = s.x, h = s.y; if (main && main.width === w && main.height === h && samples === msaa) return; samples = msaa;
	dispose(); samples = msaa; main = target(w, h, T.HalfFloatType, { samples: msaa, depthBuffer: true, depthTexture: new T.DepthTexture(w, h, T.UnsignedIntType) });
	ao = target(w / 2, h / 2, T.UnsignedByteType); aoBlur = target(w / 2, h / 2, T.UnsignedByteType); beams = target(w / settings.beams, h / settings.beams, T.HalfFloatType); beamsSoft = target(w / settings.beams, h / settings.beams, T.HalfFloatType);
	for (let i = 0; i < 6; ++i) { const k = 4 << i; down.push(target(w / k, h / k, T.HalfFloatType)); if (i < 5) up.push(target(w / k, h / k, T.HalfFloatType)); }
}
export function dispose() { main?.depthTexture?.dispose(); for (const t of [main, ao, aoBlur, beams, beamsSoft, ...down, ...up]) t?.dispose(); down = []; up = []; main = null; samples = -1; }

export function render(renderer, world, camera)
{
	const run = (m, t) => { quad.material = m; renderer.setRenderTarget(t); renderer.render(scene, cam); };
	renderer.setRenderTarget(main); renderer.render(world, camera); const shadow = renderer.shadowMap.autoUpdate; renderer.shadowMap.autoUpdate = false;
	const f = Math.tan(camera.fov * Math.PI / 360); shared.tDepth.value = main.depthTexture; shared.uProj.value.set(f * camera.aspect, f, 0, 0); shared.uNF.value.set(camera.near, camera.far); shared.uTexel.value.set(1 / ao.width, 1 / ao.height);
	run(aoMat, ao); blurMat.uniforms.tMap.value = ao.texture; run(blurMat, aoBlur);
	const day = 1 - env.night, map = sun.shadow.map?.depthTexture, B = beamMat.uniforms;
	if (map && day > 0.05)
	{
		if (beamMat.defines.STEPS !== settings.steps) { beamMat.defines.STEPS = settings.steps; beamMat.needsUpdate = true; }
		B.uShadow.value = map; B.uToShadow.value.copy(sun.shadow.matrix); B.uToWorld.value.copy(camera.matrixWorld); B.uEye.value.setFromMatrixPosition(camera.matrixWorld); B.uSunDir.value.copy(world_.uSun.value); B.uGlow.value.copy(sun.color).multiplyScalar(sun.intensity * day * (1 - 0.72 * Math.min(1, Math.max(0, world_.uSun.value.y - 0.15) * 3)));
		run(beamMat, beams); beamBlur.uniforms.tMap.value = beams.texture; run(beamBlur, beamsSoft);
	}
	else { renderer.setRenderTarget(beamsSoft); renderer.clear(); }
	brightMat.uniforms.tMap.value = main.texture; brightMat.uniforms.uPix.value.set(1 / main.width, 1 / main.height); run(brightMat, down[0]);
	for (let i = 1; i < 6; ++i) { downMat.uniforms.tMap.value = down[i - 1].texture; downMat.uniforms.uPix.value.set(1 / down[i - 1].width, 1 / down[i - 1].height); run(downMat, down[i]); }
	for (let i = 4; i >= 0; --i) { const from = i === 4 ? down[5] : up[i + 1], U = upMat.uniforms; U.tMap.value = from.texture; U.tNext.value = down[i].texture; U.uPix.value.set(1 / from.width, 1 / from.height); U.uSpread.value = 1; run(upMat, up[i]); }
	const o = finalMat.uniforms; o.tMap.value = main.texture; o.tAO.value = aoBlur.texture; o.tBeams.value = beamsSoft.texture; o.tBloom.value = up[0].texture; run(finalMat, null); renderer.shadowMap.autoUpdate = shadow;
}
