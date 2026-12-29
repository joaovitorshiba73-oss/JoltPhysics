// Screen space ambient occlusion, bloom and colour grading. Everything but the final pass runs at reduced resolution.
import * as T from 'three';

const quad = new T.Mesh(new T.BufferGeometry(), null), cam = new T.OrthographicCamera(-1, 1, 1, -1, 0, 1), scene = new T.Scene();
quad.geometry.setAttribute('position', new T.Float32BufferAttribute([-1, -1, 0, 3, -1, 0, -1, 3, 0], 3)); quad.frustumCulled = false; scene.add(quad);
const VS = 'varying vec2 vUv; void main() { vUv = position.xy * 0.5 + 0.5; gl_Position = vec4(position.xy, 0.0, 1.0); }';
const pass = (uniforms, fragmentShader, toneMapped = false) => new T.ShaderMaterial({ uniforms, vertexShader: VS, fragmentShader, depthTest: false, depthWrite: false, toneMapped });
const u = v => ({ value: v });
let main, ao, aoBlur, b1, b2, b3, b4, samples = -1;

const DEPTH = `uniform highp sampler2D tDepth; uniform vec4 uProj; uniform vec2 uNF;
	float viewZ(vec2 uv) { float d = texture2D(tDepth, uv).r; return uNF.x * uNF.y / (uNF.y - d * (uNF.y - uNF.x)); }
	vec3 viewPos(vec2 uv) { float z = viewZ(uv); return vec3((uv * 2.0 - 1.0) * uProj.xy * z, -z); }`;
const shared = { tDepth: u(null), uProj: u(new T.Vector4()), uNF: u(new T.Vector2()), uTexel: u(new T.Vector2()) };

const aoMat = pass({ ...shared }, `varying vec2 vUv; uniform vec2 uTexel; ${DEPTH}
	void main() {
		vec3 p = viewPos(vUv); float dist = -p.z;
		if (dist > 150.0) { gl_FragColor = vec4(1.0); return; }
		vec3 r = viewPos(vUv + vec2(uTexel.x, 0.0)) - p, l = p - viewPos(vUv - vec2(uTexel.x, 0.0)), t = viewPos(vUv + vec2(0.0, uTexel.y)) - p, b = p - viewPos(vUv - vec2(0.0, uTexel.y));
		vec3 n = normalize(cross(abs(r.z) < abs(l.z) ? r : l, abs(t.z) < abs(b.z) ? t : b));
		float radius = 1.0 + dist * 0.03, rot = 6.2832 * fract(52.9829189 * fract(dot(gl_FragCoord.xy, vec2(0.06711056, 0.00583715)))), occ = 0.0;
		vec2 scale = min(radius / (uProj.xy * dist) * 0.5, vec2(0.16));
		for (int i = 0; i < 10; ++i) {
			float a = (float(i) + 0.5) / 10.0, th = float(i) * 2.39996 + rot;
			vec3 v = viewPos(vUv + vec2(cos(th), sin(th)) * scale * a) - p; float d2 = dot(v, v), f = max(0.0, 1.0 - d2 / (radius * radius));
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
const brightMat = pass({ tMap: u(null), uTexel: shared.uTexel }, `varying vec2 vUv; uniform sampler2D tMap; uniform vec2 uTexel;
	void main() { vec3 c = vec3(0.0); for (int i = 0; i < 4; ++i) c += min(texture2D(tMap, vUv + (vec2(float(i % 2), float(i / 2)) - 0.5) * uTexel * 2.0).rgb, vec3(12.0)); c *= 0.25; float l = max(c.r, max(c.g, c.b)); gl_FragColor = vec4(c * smoothstep(1.3, 3.2, l), 1.0); }`);
const gaussMat = pass({ tMap: u(null), uDir: u(new T.Vector2()) }, `varying vec2 vUv; uniform sampler2D tMap; uniform vec2 uDir;
	void main() { vec3 c = texture2D(tMap, vUv).rgb * 0.227; c += (texture2D(tMap, vUv + uDir * 1.385).rgb + texture2D(tMap, vUv - uDir * 1.385).rgb) * 0.316; c += (texture2D(tMap, vUv + uDir * 3.231).rgb + texture2D(tMap, vUv - uDir * 3.231).rgb) * 0.0703; gl_FragColor = vec4(c, 1.0); }`);
export const finalMat = pass({ tMap: u(null), tAO: u(null), tB1: u(null), tB2: u(null), uShow: u(0) }, `varying vec2 vUv; uniform sampler2D tMap, tAO, tB1, tB2; uniform float uShow;
	void main() {
		vec3 c = texture2D(tMap, vUv).rgb; float ao = texture2D(tAO, vUv).r, l = dot(c, vec3(0.3, 0.6, 0.1));
		c *= mix(vec3(ao), vec3(1.0), smoothstep(0.7, 2.5, l) * 0.6); c += texture2D(tB1, vUv).rgb * 0.16 + texture2D(tB2, vUv).rgb * 0.2;
		vec2 q = vUv - 0.5; c *= 1.0 - dot(q, q) * 0.32; c = mix(vec3(dot(c, vec3(0.3, 0.6, 0.1))), c, 1.03);
		if (uShow > 0.5) c = vec3(ao);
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
	ao = target(w / 2, h / 2, T.UnsignedByteType); aoBlur = target(w / 2, h / 2, T.UnsignedByteType); b1 = target(w / 4, h / 4, T.HalfFloatType); b2 = target(w / 4, h / 4, T.HalfFloatType); b3 = target(w / 10, h / 10, T.HalfFloatType); b4 = target(w / 10, h / 10, T.HalfFloatType);
}
export function dispose() { main?.depthTexture?.dispose(); for (const t of [main, ao, aoBlur, b1, b2, b3, b4]) t?.dispose(); main = null; samples = -1; }

export function render(renderer, world, camera)
{
	const run = (m, t) => { quad.material = m; renderer.setRenderTarget(t); renderer.render(scene, cam); };
	renderer.setRenderTarget(main); renderer.render(world, camera); const shadow = renderer.shadowMap.autoUpdate; renderer.shadowMap.autoUpdate = false;
	const f = Math.tan(camera.fov * Math.PI / 360); shared.tDepth.value = main.depthTexture; shared.uProj.value.set(f * camera.aspect, f, 0, 0); shared.uNF.value.set(camera.near, camera.far); shared.uTexel.value.set(1 / ao.width, 1 / ao.height);
	run(aoMat, ao); blurMat.uniforms.tMap.value = ao.texture; run(blurMat, aoBlur);
	brightMat.uniforms.tMap.value = main.texture; run(brightMat, b1);
	const g = gaussMat.uniforms, blur = (src, dst, x, y) => { g.tMap.value = src.texture; g.uDir.value.set(x / dst.width, y / dst.height); run(gaussMat, dst); };
	blur(b1, b2, 1, 0); blur(b2, b1, 0, 1); blur(b1, b3, 1, 0); blur(b3, b4, 0, 1); blur(b4, b3, 1.8, 0); blur(b3, b4, 0, 1.8);
	const o = finalMat.uniforms; o.tMap.value = main.texture; o.tAO.value = aoBlur.texture; o.tB1.value = b1.texture; o.tB2.value = b4.texture; run(finalMat, null); renderer.shadowMap.autoUpdate = shadow;
}
