// Renderer side of the world: terrain, sea, sky, town, landmarks and day/night cycle.
import * as T from 'three';
import * as W from './world.js';
import * as M from './models.js';
import * as X from './textures.js';
import * as Town from './town.js';
import { mirror, pbr } from './materials.js';
import { lampMats } from './cars.js';

const { N, CELL, HALF, heights, clamp, lerp, smooth, heightAt } = W;
export const scene = new T.Scene();
export const uniforms = { uTime: { value: 0 }, uNoise: { value: null }, uRoad: { value: null }, uHeight: { value: null }, uSun: { value: new T.Vector3(0, 1, 0) }, uSunColor: { value: new T.Color() }, uTop: { value: new T.Color() }, uHorizon: { value: new T.Color() }, uNight: { value: 0 }, uDetail: { value: null }, uAoWorld: { value: null }, uAoTown: { value: null }, uPlanar: { value: null }, uPlanarSoft: { value: null }, uPlanarM: { value: new T.Matrix4() }, uPlane: { value: new T.Vector4(0, 1, 0, 0) }, uPlanarOn: { value: 0 }, uLights: { value: 0 }, uSpots: { value: Array.from({ length: 4 }, () => new T.Vector4(0, -999, 0, 1)) }, uSpotColors: { value: Array.from({ length: 4 }, () => new T.Color(0, 0, 0)) }, uEnvB: mirror.uEnvB, uRain: mirror.uRain };
export const sun = new T.DirectionalLight(0xffffff, 3);		// All other light comes from the sky itself, see updateEnv
// Soft shadow edges from a tent filter over 3 x 3 texels. It is tied to the texels of the map instead of to noise on the screen, so edges do not sparkle in motion.
// Shadows fade out towards the border of the map.
{
	const C = T.ShaderChunk, a = C.shadowmap_pars_fragment.indexOf('vec2 texelSize = vec2( 1.0 ) / shadowMapSize;'), end = ') * 0.2;', b = C.shadowmap_pars_fragment.indexOf(end, a);
	if (a > 0 && b > a) C.shadowmap_pars_fragment = `${C.shadowmap_pars_fragment.slice(0, a)}
		vec2 tx = 1.0 / shadowMapSize, st = shadowCoord.xy * shadowMapSize, bs = floor(st + 0.5), fr = st + 0.5 - bs; bs = (bs - 0.5) * tx;
		vec2 w0 = 3.0 - 2.0 * fr, w1 = 1.0 + 2.0 * fr, o0 = ((2.0 - fr) / w0 - 1.0) * tx, o1 = (fr / w1 + 1.0) * tx; float sz = shadowCoord.z;
		shadow = (w0.x * w0.y * texture(shadowMap, vec3(bs + o0, sz)) + w1.x * w0.y * texture(shadowMap, vec3(bs + vec2(o1.x, o0.y), sz))
			+ w0.x * w1.y * texture(shadowMap, vec3(bs + vec2(o0.x, o1.y), sz)) + w1.x * w1.y * texture(shadowMap, vec3(bs + o1, sz))) / 16.0;
		vec2 rim = abs(shadowCoord.xy - 0.5); shadow = mix(shadow, 1.0, smoothstep(0.43, 0.495, max(rim.x, rim.y)));${C.shadowmap_pars_fragment.slice(b + end.length)}`;
}

const chunks = [], treeCells = [], spinning = [];
let sky, water, beam, glow, grass, noise, groundMat, posts, bulbs, envScene, pmrem, envRT, envHour = -9, skyPlain;

function dataTexture(data, size, format, type, mip, wrap)
{
	const t = new T.DataTexture(data, size, size, format, type);
	t.magFilter = T.LinearFilter; t.minFilter = mip ? T.LinearMipmapLinearFilter : T.LinearFilter; t.generateMipmaps = mip;
	t.wrapS = t.wrapT = wrap ? T.RepeatWrapping : T.ClampToEdgeWrapping; t.anisotropy = mip ? 4 : 1; t.needsUpdate = true;
	return t;
}

function textures()
{
	// Tiling noise in four channels
	const s = 256, d = new Uint8Array(s * s * 4), R = W.rng(5), lattice = f => { const g = Float32Array.from({ length: f * f }, R); return (x, y) => { x *= f / s; y *= f / s; const i = Math.floor(x), j = Math.floor(y), u = x - i, v = y - j, a = u * u * (3 - 2 * u), b = v * v * (3 - 2 * v), G = (p, q) => g[(q % f) * f + p % f]; return lerp(lerp(G(i, j), G(i + 1, j), a), lerp(G(i, j + 1), G(i + 1, j + 1), a), b); }; };
	for (let c = 0; c < 4; ++c) { const L = [8, 16, 32, 64, 128].map(lattice); for (let y = 0; y < s; ++y) for (let x = 0; x < s; ++x) { let v = 0, a = 0.5; for (const l of L) { v += a * l(x, y); a *= 0.55; } d[(y * s + x) * 4 + c] = clamp((v / 1.06 - 0.5) * 1.6 + 0.5, 0, 1) * 255; } }
	noise = d; uniforms.uNoise.value = dataTexture(d, s, T.RGBAFormat, T.UnsignedByteType, true, true);
	uniforms.uRoad.value = dataTexture(W.roadTex, W.ROAD_TEX, T.RGBAFormat, T.UnsignedByteType, true, false);
	const h = new Uint8Array(N * N); for (let i = 0; i < h.length; ++i) h[i] = clamp((heights[i] + 16) / 24, 0, 1) * 255;
	const ht = dataTexture(h, N, T.RedFormat, T.UnsignedByteType, false, false); ht.unpackAlignment = 1; uniforms.uHeight.value = ht;
	uniforms.uDetail.value = X.groundDetail(); [uniforms.uAoWorld.value, uniforms.uAoTown.value] = X.occlusion();
}

function terrain()
{
	const mat = groundMat = new T.MeshStandardMaterial({ metalness: 0 });
	mat.onBeforeCompile = s =>
	{
		Object.assign(s.uniforms, uniforms);
		s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vW; varying vec3 vN;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvW = position; vN = normal;');
		s.fragmentShader = s.fragmentShader.replace('#include <common>', `#include <common>
			precision highp sampler2DArray;
			varying vec3 vW; varying vec3 vN; uniform sampler2D uNoise, uRoad, uAoWorld, uAoTown; uniform sampler2DArray uDetail;
			uniform sampler2D uPlanar, uPlanarSoft; uniform samplerCube uEnvB; uniform mat4 uPlanarM; uniform vec4 uPlane, uSpots[4]; uniform vec3 uSpotColors[4]; uniform float uPlanarOn, uLights, uTime, uRain; float gWet, gPuddle, gLamp;
			// Rings of falling drops. Every cell has one that spreads, fades, and comes back somewhere else.
			vec2 rings(vec2 p, float size, float seed) {
				vec2 q = p / size, c = floor(q); float h = fract(sin(dot(c, vec2(127.1, 311.7)) + seed) * 43758.5453), t = uTime * 1.5 + h * 7.0, n = floor(t); t -= n;
				vec2 at = fract(sin(vec2(dot(c, vec2(269.5, 183.3)), dot(c, vec2(419.2, 371.9))) + mod(n, 61.0) * 7.13 + seed) * 43758.5453) * 0.4 + 0.3, o = fract(q) - at; float l = length(o), w = (l - t * 0.3) / 0.045;
				return o / max(l, 1e-3) * sin(w * 3.0) * exp(-w * w) * (1.0 - t) * (1.0 - t);
			}
			float gHeight, gNear, gOcc, gRough;
			vec3 C(float r, float g, float b) { return pow(vec3(r, g, b) / 255.0, vec3(2.2)); }
			vec4 D(float layer, vec2 uv, float far) { vec4 a = texture(uDetail, vec3(uv, layer)), b = texture(uDetail, vec3(uv.yx * 0.19 + 0.37, layer)); return mix(a, b, 0.25 + 0.5 * far); }
			vec3 tint(vec3 c, vec4 d, float k) { return c * mix(vec3(1.0), d.rgb * 2.0, k); }`)
			.replace('#include <color_fragment>', `
			float dist = length(vViewPosition), far = smoothstep(18.0, 90.0, dist); gNear = (1.0 - smoothstep(20.0, 60.0, dist)) * smoothstep(0.12, 0.55, dot(normalize(vViewPosition), normalize(vNormal)));
			vec3 n1 = texture2D(uNoise, vW.xz / 7.0).rgb, n2 = texture2D(uNoise, vW.zx / 83.0).rgb, nn = normalize(vN);
			float up = nn.y, det = n1.r * 0.6 + n2.g * 0.4;
			vec4 dG = D(0.0, vW.xz / 2.6, far), dS = D(1.0, vW.xz / 3.4, far), dA = D(3.0, vW.xz / 3.1, far), dP = D(4.0, vW.xz / 2.4, far * 0.4);
			vec3 w = pow(abs(nn), vec3(4.0)); w /= w.x + w.y + w.z; vec4 dR = D(2.0, vW.zy / 11.0, far) * w.x + D(2.0, vW.xy / 11.0, far) * w.z + D(2.0, vW.xz / 11.0, far) * w.y;
			vec3 grassC = mix(C(112., 136., 68.), C(152., 162., 88.), smoothstep(0.3, 0.7, n2.r));
			grassC = mix(grassC, C(186., 172., 100.), smoothstep(0.55, 0.85, n2.b) * 0.65);
			grassC = tint(mix(grassC, C(96., 120., 76.), smoothstep(55.0, 95.0, vW.y)) * (0.8 + 0.4 * n1.r), dG, 0.9);
			vec3 sandC = C(240., 214., 162.) * (0.9 + 0.2 * n1.g);
			sandC = tint(mix(sandC, C(172., 138., 92.), 1.0 - smoothstep(-0.4, 0.75, vW.y + n2.r * 0.4)), dS, 0.85);
			vec3 rockC = tint(mix(C(132., 112., 96.), C(174., 152., 130.), n1.b), dR, 1.0); rockC *= 0.72 + 0.56 * smoothstep(0.2, 0.75, dR.a);
			float mg = smoothstep(3.0, 4.6, vW.y + (det - 0.5) * 3.0 + (dG.a - 0.5) * 0.8), mr = 1.0 - smoothstep(0.7, 0.82, up + (det - 0.5) * 0.16 - (dR.a - 0.5) * 0.12);
			vec3 col = mix(mix(sandC, grassC, mg), rockC, mr); gHeight = mix(mix(dS.a * 0.03, dG.a * 0.035, mg), dR.a * 0.9, mr);
			float wet = 1.0 - smoothstep(-0.3, 0.7, vW.y + n2.r * 0.4); gRough = mix(mix(mix(0.95, 0.24, wet), 0.93, mg), 0.84 - 0.16 * dR.a, mr);
			vec4 rd = texture2D(uRoad, (vW.xz + ${HALF.toFixed(1)} + 0.5) / ${(2 * HALF).toFixed(1)});
			float sd = (rd.r * 255.0 - 128.0) / 11.5, d = rd.g * 255.0 / 23.0, aa = max(fwidth(vW.x) + fwidth(vW.z), 0.04) * 0.7;
			float pave = smoothstep(0.35, 0.45, rd.a) * (1.0 - smoothstep(0.62, 0.72, rd.a));
			vec3 paveC = tint(C(202., 192., 176.) * (0.9 + 0.14 * n1.r), dP, 0.95);
			vec2 bw = vW.xz - vec2(60.0, 641.0); float walk = step(-6.0, bw.y) * step(bw.y, 5.0) * step(abs(bw.x), 147.0);		// Seafront promenade with the wave mosaic
			float wv = fract((bw.y + sin(bw.x * 1.047) * 0.62) / 2.2), wa = clamp(aa / 1.1, 0.02, 0.5), mosaic = smoothstep(0.5 - wa, 0.5 + wa, wv) * (1.0 - smoothstep(1.0 - wa, 1.0, wv));
			paveC = mix(paveC, tint(mix(C(226., 220., 206.), C(52., 54., 58.), mosaic), D(4.0, vW.xz / 0.9, far * 0.6), 0.9), walk); pave = max(pave, walk);
			paveC = mix(paveC, C(188., 182., 170.) * (0.85 + 0.2 * n1.g), smoothstep(0.55, 0.35, up));
			col = mix(col, paveC, pave); gHeight = mix(gHeight, dP.a * 0.02, pave); gRough = mix(gRough, mix(0.8, 0.5, walk) + (n1.r - 0.5) * 0.3 - (dP.a - 0.5) * 0.15, pave);
			vec3 asph = tint(C(101., 100., 99.) * (0.86 + 0.26 * n1.b), dA, 0.95); asph *= 1.0 - 0.2 * smoothstep(0.55, 0.75, n2.g) * step(0.45, n1.g);
			float run = smoothstep(0.85, 0.95, rd.a), wear = 0.72 + 0.28 * smoothstep(0.3, 0.55, n1.r + dA.a * 0.2);
			col = mix(col, asph * 1.1, run);
			float rx = abs(vW.x + 590.0), rl = 1.0 - smoothstep(0.25 - aa, 0.25 + aa, rx); rl *= step(0.5, fract(vW.z / 24.0));
			col = mix(col, vec3(0.75), run * max(rl, 1.0 - smoothstep(0.2, 0.2 + aa, abs(rx - 14.5))) * wear);
			float shoulder = (1.0 - smoothstep(5.2, 6.6, d + n1.r)) * step(rd.a, 0.4); col = mix(col, tint(C(160., 132., 98.) * (0.8 + 0.4 * n1.g), dS, 0.9), shoulder);
			float road = (1.0 - smoothstep(5.0 - aa, 5.0 + aa, d)) * smoothstep(0.3, 0.6, up);
			float edge = 1.0 - smoothstep(0.08, 0.08 + aa, abs(d - 4.55)), mid = (1.0 - smoothstep(0.09, 0.09 + aa, abs(sd))) * step(d, 2.0) * smoothstep(0.42, 0.5, rd.b);
			float tyre = (exp(-pow((abs(abs(sd) - 2.3) - 0.8) * 2.6, 2.0))) * 0.12 + smoothstep(4.6, 5.0, d) * 0.3;
			vec3 roadC = asph * (1.0 - tyre); roadC = mix(roadC, vec3(0.7), edge * 0.8 * wear); roadC = mix(roadC, C(240., 184., 44.), mid * wear);
			col = mix(col, roadC, road); gHeight = mix(gHeight, dA.a * 0.014, max(road, run));
			float polish = exp(-pow((abs(abs(sd) - 2.3) - 0.8) * 2.0, 2.0)), oldPatch = smoothstep(0.55, 0.75, n2.g) * step(0.45, n1.g);		// Tyres polish the wheel tracks, repairs are smoother tar
			gRough = mix(gRough, 0.84 + (n1.b - 0.5) * 0.24 + (dA.a - 0.5) * 0.2 - polish * 0.2 * road - oldPatch * 0.18 - max(edge * 0.8, mid) * wear * 0.2 * road, max(road, run)); gRough = clamp(gRough, 0.15, 1.0);
			vec2 at = (vW.xz - vec2(${W.TOWN.x.toFixed(1)}, ${W.TOWN.z.toFixed(1)})) / ${X.AO_TOWN.toFixed(1)} + 0.5; float inT = step(0.0, min(at.x, at.y)) * step(max(at.x, at.y), 1.0);
			gOcc = mix(texture2D(uAoWorld, (vW.xz + ${HALF.toFixed(1)}) / ${(2 * HALF).toFixed(1)}).r, texture2D(uAoTown, at).r, inT) * mix(1.0, 0.7 + 0.45 * dG.a, mg * (1.0 - max(max(road, run), pave)) * (1.0 - far));
			// Rain is still drying: the asphalt is damp all over and water stands in the hollows. The noise is shared with puddleAt().
			gWet = max(road, run) * smoothstep(0.9, 0.97, up); float hollow = texture2D(uNoise, vW.xz / 23.0).a * 0.62 + texture2D(uNoise, vW.xz / 7.0).a * 0.38;
			hollow += (dA.a - 0.5) * 0.035 * (1.0 - far) + polish * 0.018 + smoothstep(3.6, 4.7, d) * 0.03 * road; gPuddle = smoothstep(0.575, 0.592 + 0.02 * far, hollow) * gWet * smoothstep(0.975, 0.99, up);
			col *= mix(1.0, mix(0.5, 0.36, gPuddle), gWet); gRough = mix(gRough, mix(max(0.46, gRough - 0.3), 0.12, gPuddle), gWet); gHeight = mix(gHeight * mix(1.0, 0.55, gWet), 0.0, gPuddle);		// Water levels the grain
			gLamp = inT * texture2D(uAoTown, at).g;
			diffuseColor.rgb = col;`)
			.replace('#include <roughnessmap_fragment>', 'float roughnessFactor = gRough;')
			.replace('#include <normal_fragment_maps>', `
			vec3 sx = dFdx(-vViewPosition), sy = dFdy(-vViewPosition), r1 = cross(sy, normal), r2 = cross(normal, sx); float dt0 = dot(sx, r1);
			vec2 dh = clamp(vec2(dFdx(gHeight), dFdy(gHeight)), -0.05, 0.05) * gNear; vec3 sg = (dh.x * r1 + dh.y * r2) * sign(dt0) / max(abs(dt0), 1e-9); normal = normalize(normal - sg * min(1.0, 0.55 / max(length(sg), 1e-5)));`)
			.replace('#include <aomap_fragment>', `reflectedLight.indirectDiffuse *= gOcc; reflectedLight.directDiffuse *= mix(1.0, gOcc, 0.35); reflectedLight.indirectSpecular *= gOcc;
			// Street lamps, tail lights and the like brighten the ground around them
			vec3 near = vec3(1.0, 0.72, 0.4) * gLamp * gLamp * 5.0 * uLights; for (int i = 0; i < 4; ++i) { vec3 o = uSpots[i].xyz - vW; near += uSpotColors[i] * max(o.y, 0.0) / (sqrt(dot(o, o)) * (0.25 + dot(o, o))) * smoothstep(uSpots[i].w, 0.0, length(o)); }
			reflectedLight.directDiffuse += near * diffuseColor.rgb;
			if (gWet > 0.01) {
				vec3 up = normalize(uPlane.xyz), toCam = normalize(cameraPosition - vW), rip = vec3(texture2D(uNoise, vW.xz / 1.7 + uTime * 0.03).rg - texture2D(uNoise, vW.zx / 2.3 - uTime * 0.025).rg, 0.0);
				float close = uRain * gPuddle * (1.0 - smoothstep(12.0, 28.0, dist)); if (close > 0.01) rip.xy = rip.xy * 0.5 + (rings(vW.xz, 0.3, 0.0) + rings(vW.zx + 5.3, 0.43, 3.1).yx) * close * 4.5;
				float off = dot(uPlane, vec4(vW, 1.0)), fres = 0.02 + 0.98 * pow(1.0 - saturate(dot(up, toCam)), 5.0); vec4 q = uPlanarM * vec4(vW - uPlane.xyz * off, 1.0); vec2 m = q.xy / q.w;
				float ok = uPlanarOn * (1.0 - smoothstep(0.25, 1.1, abs(off))) * step(0.0, q.w) * smoothstep(0.0, 0.006, min(min(m.x, m.y), min(1.0 - m.x, 1.0 - m.y))); m = clamp(m, 0.002, 0.998);
				vec3 mir = reflect(-toCam, normalize(up + rip.xzy * 0.05)); mir.y = abs(mir.y); vec3 cube = min(textureLod(uEnvB, mir, 1.5).rgb, vec3(6.0));
				vec2 grit = (vec2(dA.a, dA.r) - 0.5) * 0.05 * gNear;
				vec3 sharp = mix(cube, texture2D(uPlanar, m + rip.xy * 0.007).rgb, ok), soft = mix(min(textureLod(uEnvB, mir, 4.0).rgb, vec3(2.0)), texture2D(uPlanarSoft, m + grit).rgb, ok);
				vec3 damp = soft * (0.05 + 0.5 * fres) * (0.55 + 0.5 * dA.a);
				reflectedLight.indirectSpecular = mix(reflectedLight.indirectSpecular, mix(damp, sharp * min(1.0, fres * 1.25 + 0.03) * (1.0 + clamp(dot(rip.xy, vec2(0.8, 0.6)) * close * 0.9, -0.7, 2.0)), gPuddle), gWet); reflectedLight.directSpecular *= mix(1.0, 0.12, gPuddle);
			}`);
	};
	const Q = 32, S = Q + 1, count = Math.ceil((N - 1) / Q);
	const makeIndex = step =>
	{
		const ix = [], n = Q / step, v = (i, j) => j * step * S + i * step, skirt = S * S;
		for (let j = 0; j < n; ++j) for (let i = 0; i < n; ++i) ix.push(v(i, j), v(i, j + 1), v(i + 1, j + 1), v(i, j), v(i + 1, j + 1), v(i + 1, j));
		const ring = [];
		for (let i = 0; i < Q; i += step) ring.push([i, 0, 0, i]); for (let i = 0; i < Q; i += step) ring.push([Q, i, 1, i]);
		for (let i = Q; i > 0; i -= step) ring.push([i, Q, 2, i]); for (let i = Q; i > 0; i -= step) ring.push([0, i, 3, i]);
		ring.forEach((a, k) =>
		{
			const b = ring[(k + 1) % ring.length], ta = a[1] * S + a[0], tb = b[1] * S + b[0], ba = skirt + a[2] * S + a[3], side = a[2], bi = side === 0 || side === 2 ? b[0] : b[1], bb = skirt + side * S + bi;
			ix.push(ta, tb, bb, ta, bb, ba);
		});
		return new T.BufferAttribute(new Uint16Array(ix), 1);
	};
	const lods = [1, 2, 4].map(makeIndex);
	for (let cj = 0; cj < count; ++cj) for (let ci = 0; ci < count; ++ci)
	{
		const pos = new Float32Array((S * S + 4 * S) * 3), nor = new Float32Array(pos.length);
		let max = -99, k = 0;
		const put = (i, j, drop) =>
		{
			const gi = Math.min(N - 1, ci * Q + i), gj = Math.min(N - 1, cj * Q + j), x = gi * CELL - HALF, z = gj * CELL - HALF, h = heights[gj * N + gi], n = W.normalAt(x, z, 4);
			max = Math.max(max, h); pos.set([x, h - drop, z], k); nor.set(n, k); k += 3;
		};
		for (let j = 0; j < S; ++j) for (let i = 0; i < S; ++i) put(i, j, 0);
		for (let i = 0; i < S; ++i) put(i, 0, 7); for (let i = 0; i < S; ++i) put(Q, i, 7); for (let i = 0; i < S; ++i) put(i, Q, 7); for (let i = 0; i < S; ++i) put(0, i, 7);
		if (max < -9) continue;
		const geos = lods.map(ix => { const g = new T.BufferGeometry(); g.setAttribute('position', posAttr(pos)); g.setAttribute('normal', posAttr(nor)); g.setIndex(ix); g.computeBoundingSphere(); return g; });
		function posAttr(a) { return a.attr ??= new T.BufferAttribute(a, 3); }
		const m = new T.Mesh(geos[0], mat); m.receiveShadow = true; m.matrixAutoUpdate = false;
		scene.add(m); chunks.push({ m, geos, c: geos[0].boundingSphere.center });
	}
}

const skyChunk = `uniform vec3 uTop, uHorizon, uSun, uSunColor; uniform float uNight, uTime; uniform sampler2D uNoise;
	vec3 skyColor(vec3 d) { float h = max(d.y, 0.0); float s = max(dot(d, uSun), 0.0), low = smoothstep(0.42, 0.16, uSun.y) * (1.0 - uNight * 0.7), side = 0.5 + 0.5 * dot(normalize(d.xz + 1e-4), normalize(uSun.xz));
		vec3 rim = mix(uHorizon, uHorizon * vec3(0.72, 0.68, 0.86), low * (1.0 - side)), c = mix(rim, uTop, 1.0 - pow(1.0 - h, mix(3.2, 4.2, low)));		// Away from a low sun the horizon cools down to mauve
		return c + uSunColor * (pow(s, 5.0) * mix(0.1, 0.13, low) + pow(s, 70.0) * mix(0.3, 0.6, low)); }`;

function skyAndSea()
{
	sky = new T.Mesh(new T.SphereGeometry(1900, 24, 16), new T.ShaderMaterial({
		uniforms, side: T.BackSide, depthWrite: false, fog: false,
		vertexShader: 'varying vec3 vD; void main() { vD = position; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
		fragmentShader: `varying vec3 vD; ${skyChunk}
			void main() {
				vec3 d = normalize(vD), c = skyColor(d);
				c += uSunColor * smoothstep(0.99945, 0.99965, dot(d, uSun)) * 90.0;		// Far brighter than white, bloom turns it into a light source
				float moon = smoothstep(0.9993, 0.9996, dot(d, normalize(vec3(-uSun.x, max(-uSun.y, 0.25), -uSun.z)))); c += vec3(0.9, 0.95, 1.0) * moon * uNight;
				if (d.y > 0.02) {
					vec2 p = d.xz / (d.y + 0.12);
					float n = texture2D(uNoise, p * 0.09 + uTime * 0.0006).r * 0.65 + texture2D(uNoise, p * 0.31 - uTime * 0.0009).g * 0.35;
					float a = smoothstep(0.53, 0.75, n) * smoothstep(0.02, 0.2, d.y);
					float low = smoothstep(0.42, 0.16, uSun.y); vec3 cloud = mix(uHorizon * 1.05 + uSunColor * 0.12, uTop * 0.7, uNight); cloud = mix(cloud, mix(uHorizon * vec3(1.0, 0.62, 0.72), uTop * 1.15, smoothstep(0.45, 0.8, n)) + uSunColor * 0.25 * pow(max(dot(d, uSun), 0.0), 8.0), low * (1.0 - uNight));
					c = mix(c, cloud, a * 0.8 * (1.0 - 0.6 * smoothstep(0.9985, 0.9996, dot(d, uSun))));
					float st = step(0.9965, fract(sin(dot(floor(d * 210.0), vec3(12.99, 78.23, 37.7))) * 43758.5)); c += st * uNight * (1.0 - a) * 0.8;
				}
				gl_FragColor = vec4(c, 1.0);
				#include <tonemapping_fragment>
				#include <colorspace_fragment>
			}` }));
	sky.renderOrder = -2; sky.frustumCulled = false; scene.add(sky);

	const g = new T.PlaneGeometry(5200, 5200, 1, 1).rotateX(-Math.PI / 2);
	water = new T.Mesh(g, new T.ShaderMaterial({
		uniforms: { ...uniforms, uFog: { value: 0.0011 } }, transparent: true,
		vertexShader: 'varying vec3 vP; void main() { vec4 w = modelMatrix * vec4(position, 1.0); vP = w.xyz; gl_Position = projectionMatrix * viewMatrix * w; }',
		fragmentShader: `varying vec3 vP; uniform sampler2D uHeight; uniform float uFog; ${skyChunk}
			void main() {
				vec2 uv = (vP.xz + ${HALF.toFixed(1)} + 2.0) / ${(2 * HALF).toFixed(1)};
				float inside = step(0.0, uv.x) * step(uv.x, 1.0) * step(0.0, uv.y) * step(uv.y, 1.0);
				float depth = mix(16.0, 16.0 - texture2D(uHeight, uv).r * 24.0, inside), dist = length(vP - cameraPosition);
				vec2 a = texture2D(uNoise, vP.xz / 19.0 + uTime * vec2(0.012, 0.007)).rg + texture2D(uNoise, vP.xz / 47.0 - uTime * vec2(0.006, 0.009)).ba - 1.0;
				vec3 n = normalize(vec3(a.x, 2.4 + dist * 0.012, a.y)), v = normalize(cameraPosition - vP);
				float day = clamp(uSun.y * 3.0 + 0.25, 0.06, 1.0), f = 0.04 + 0.75 * pow(1.0 - max(dot(n, v), 0.0), 4.0);
				vec3 deep = mix(vec3(0.03, 0.42, 0.45), vec3(0.008, 0.11, 0.24), smoothstep(1.0, 12.0, depth)) * day;
				vec3 r = reflect(-v, n); r.y = abs(r.y);
				vec3 c = mix(deep, skyColor(r), f) + uSunColor * pow(max(dot(r, uSun), 0.0), 220.0) * 1.6;
				float wave = sin(depth * 5.0 + uTime * 1.3 + a.x * 5.0) * 0.5 + 0.5;
				float foam = smoothstep(0.9, 0.05, depth) * smoothstep(0.35, 0.8, wave + a.y * 0.6) + smoothstep(0.22, 0.0, depth);
				c = mix(c, vec3(0.95) * day, clamp(foam, 0.0, 1.0) * 0.85);
				float fog = 1.0 - exp(-uFog * uFog * dist * dist);
				gl_FragColor = vec4(mix(c, uHorizon, fog), max(max(smoothstep(-0.1, 2.6, depth), foam * 0.8), fog));
				#include <tonemapping_fragment>
				#include <colorspace_fragment>
			}` }));
	water.renderOrder = 1; scene.add(water);
	const em = sky.material.clone(); em.uniforms = uniforms; em.fragmentShader = em.fragmentShader.replace('gl_FragColor = vec4(c, 1.0);', 'if (vD.y < 0.0) c = mix(uHorizon, uHorizon * vec3(0.32, 0.34, 0.26), smoothstep(0.0, 0.12, -d.y)); gl_FragColor = vec4(min(c, vec3(8.0)), 1.0);');		// The directional light already stands for the disc
	skyPlain = em; envScene = new T.Scene(); const es = new T.Mesh(new T.SphereGeometry(50, 32, 20), em); envScene.add(es);
}

function town()
{
	Town.build(scene, landmarks, groundMat);
	// Lamps
	const post = new M.Builder().cyl(0.06, 0.1, 5.4, 0, 2.7, 0, 0x39444a, 8).box(0.08, 0.08, 1, 0, 5.4, 0.4, 0x39444a).build(), bulb = new M.Builder().box(0.3, 0.12, 0.6, 0, 5.34, 0.8).build();
	posts = new T.InstancedMesh(post, M.propMat, W.lamps.length); bulbs = new T.InstancedMesh(bulb, M.lampMat, W.lamps.length); const gp = []; lampParts = [post, bulb];
	W.lamps.forEach(([x, z], i) => { const m = M.at(x, W.PAVE_Y, z, 0, i % 2 ? Math.PI / 4 : Math.PI * 1.25, 0); posts.setMatrixAt(i, m); bulbs.setMatrixAt(i, m); const p = new T.Vector3(0, 5.2, 0.8).applyMatrix4(m); gp.push(p.x, p.y, p.z); });
	posts.castShadow = true; scene.add(posts, bulbs);
	const gg = new T.BufferGeometry(); gg.setAttribute('position', new T.Float32BufferAttribute(gp, 3));
	const spot = new T.CanvasTexture(X.canvas(64, 64, g => { const r = g.createRadialGradient(32, 32, 0, 32, 32, 32); r.addColorStop(0, 'rgba(255,225,160,1)'); r.addColorStop(0.25, 'rgba(255,200,110,.4)'); r.addColorStop(1, 'rgba(255,180,80,0)'); g.fillStyle = r; g.fillRect(0, 0, 64, 64); }));
	glow = new T.Points(gg, new T.PointsMaterial({ map: spot, size: 4.5, transparent: true, blending: T.AdditiveBlending, depthWrite: false, fog: false })); scene.add(glow); lampSpots = W.lamps.map((l, i) => [gp[i * 3], gp[i * 3 + 2]]); X.lampLight(uniforms.uAoTown.value, lampSpots);

	for (const r of W.ramps)
	{
		const g = new M.Builder().box(r.w, 0.35, r.l, 0, 0, 0, 0xf2f2f2); for (let i = 0; i < 4; ++i) g.box(r.w * 0.98, 0.02, r.l / 9, 0, 0.18, -r.l / 2 + (i + 0.5) * r.l / 4, 0xff5a3c); for (const k of [-1, 1]) g.box(0.3, 2.6, 0.3, k * (r.w / 2 - 0.3), -1.4, r.l / 2 - 0.4, 0x4a5257);
		const m = M.mesh(g.build(), M.propMat, true, true); m.position.set(...r.pos); m.quaternion.set(...r.quat); scene.add(m);
	}
}

function landmarks(props)
{
	const L = W.LIGHTHOUSE, y = heightAt(L.x, L.z);
	for (let i = 0; i < 6; ++i) props.cyl(2.7 - (i + 1) * 0.2, 2.7 - i * 0.2, 3.4, L.x, y + 1.7 + i * 3.4, L.z, i % 2 ? 0xd9412f : 0xffffff, 18);
	props.cyl(2.4, 2.4, 0.3, L.x, y + 20.5, L.z, 0x2c3438, 18).cyl(1.2, 1.2, 2, L.x, y + 21.6, L.z, 0xbfe6ef, 12).add(new T.ConeGeometry(1.8, 1.4, 14), 0xd9412f, M.at(L.x, y + 23.3, L.z)).box(1.2, 2.2, 0.3, L.x, y + 1.1, L.z + 2.6, 0x6b4327);
	const bg = new T.ConeGeometry(9, 130, 16, 1, true).translate(0, -65, 0).rotateX(-Math.PI / 2);
	const bc = new Float32Array(bg.attributes.position.count * 4); for (let i = 0; i < bc.length / 4; ++i) bc.set([1, 1, 1, Math.max(0, 1 + bg.attributes.position.getZ(i) / 130 * Math.sign(bg.attributes.position.getZ(i)) * -1)], i * 4); bg.setAttribute('color', new T.BufferAttribute(bc, 4));
	beam = new T.Group(); for (const r of [0, Math.PI]) { const m = new T.Mesh(bg, new T.MeshBasicMaterial({ color: 0xfff0c0, vertexColors: true, transparent: true, opacity: 0, blending: T.AdditiveBlending, depthWrite: false, side: T.DoubleSide, fog: false })); m.rotation.y = r; beam.add(m); }
	beam.position.set(L.x, y + 21.6, L.z); scene.add(beam);

	// Wind turbines
	const blade = new M.Builder(); for (let i = 0; i < 3; ++i) { const a = i * Math.PI * 2 / 3; blade.box(0.9, 13, 0.15, Math.sin(a) * -6.8, Math.cos(a) * 6.8, 0, 0xf7f7f7, 0, 0, a); } blade.ball(0.8, 0, 0, 0.2, 0xe4e7e9);
	const bg2 = blade.build();
	W.TURBINES.forEach(([x, z]) => { const h = heightAt(x, z); props.cyl(0.45, 0.95, 27, x, h + 13, z, 0xf2f4f5, 12).box(1.3, 1.3, 3, x, h + 26.8, z, 0xe4e7e9); const m = M.mesh(bg2); m.position.set(x, h + 26.8, z + 1.8); m.rotation.z = x; scene.add(m); spinning.push(m); });

	// Antenna on the summit
	const A = W.landmarks[6], ay = heightAt(A.x, A.z);
	for (let i = 0; i < 12; ++i) { const w = 2.4 - i * 0.17; for (const [a, b] of [[-1, -1], [1, -1], [1, 1], [-1, 1]]) props.box(0.14, 2.6, 0.14, A.x + a * w / 2, ay + i * 2.5 + 1.2, A.z + b * w / 2, i % 2 ? 0xffffff : 0xd9412f); props.box(w, 0.1, 0.1, A.x, ay + i * 2.5, A.z + w / 2, 0xcccccc).box(w, 0.1, 0.1, A.x, ay + i * 2.5, A.z - w / 2, 0xcccccc).box(0.1, 0.1, w, A.x + w / 2, ay + i * 2.5, A.z, 0xcccccc).box(0.1, 0.1, w, A.x - w / 2, ay + i * 2.5, A.z, 0xcccccc); }
	// Lookout deck in the east, wrecked plane at the airfield
	const D = W.landmarks[7], dy = heightAt(D.x, D.z); props.box(8, 0.3, 6, D.x, dy + 1, D.z, 0xa77a50); for (const k of [-3.8, 3.8]) props.box(0.15, 3, 0.15, D.x + k, dy + 2.2, D.z + 2.8, 0x6e5238).box(0.15, 3, 0.15, D.x + k, dy + 2.2, D.z - 2.8, 0x6e5238); props.box(9, 0.2, 7, D.x, dy + 3.8, D.z, 0xb5532f);
	const px = W.AIRFIELD.x + 28, pz = W.AIRFIELD.z - 40, py = W.AIRFIELD.h + 1.5;
	props.cyl(1.1, 1.1, 9, px, py, pz, 0xf4f1e6, 14, Math.PI / 2).add(new T.ConeGeometry(1.1, 2.4, 14), 0xd9412f, M.at(px, py, pz + 5.7, Math.PI / 2)).add(new T.ConeGeometry(1.1, 4, 14), 0xf4f1e6, M.at(px, py, pz - 6.5, -Math.PI / 2)).box(15, 0.2, 2.1, px, py + 0.5, pz + 0.8, 0xe9e5d8).box(5, 0.15, 1.3, px, py + 0.4, pz - 7.3, 0xe9e5d8).box(0.15, 2.4, 1.6, px, py + 1.4, pz - 7.4, 0xd9412f).box(1.4, 0.6, 1, px, py + 0.9, pz + 3.4, 0x22343d);
}

function vegetation()
{
	// Everything sways with its height. Fronds also lift and drop towards the tip, and their leaflets flutter.
	const SWAY = '#include <begin_vertex>\n#ifdef USE_INSTANCING\nfloat ph = instanceMatrix[3].x * 0.13 + instanceMatrix[3].z * 0.09; float bend = position.y * position.y * 0.0016; transformed.x += sin(uTime * 1.3 + ph + position.x * 0.4) * bend; transformed.z += cos(uTime * 1.1 + ph + position.z * 0.4) * bend;\n#endif';
	const FLEX = `
		float tip = uv.y * uv.y, gust = 0.6 + 0.4 * sin(uTime * 0.37 + ph * 0.6), own = ph + atan(position.z, position.x) * 2.0;
		transformed.y += (sin(uTime * 1.9 + own) * 0.2 - 0.05) * tip * gust; transformed.xz += vec2(sin(uTime * 1.5 + own), cos(uTime * 1.7 + own * 1.3)) * 0.17 * tip * gust;
		transformed.y += sin(uTime * 6.3 + own * 3.0 + uv.y * 17.0) * 0.045 * abs(uv.x * 2.0 - 1.0) * (0.3 + uv.y) * gust;`;
	const wind = (m, name, flex = false) => { m.customProgramCacheKey = () => `wind-${name}`; m.onBeforeCompile = s => { s.uniforms.uTime = uniforms.uTime; s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nuniform float uTime;').replace('#include <begin_vertex>', flex ? SWAY.replace('\n#endif', `${FLEX}\n#endif`) : SWAY); s.fragmentShader = s.fragmentShader.replace('#include <aomap_fragment>', '#include <aomap_fragment>\nreflectedLight.directSpecular *= 0.22; reflectedLight.indirectSpecular *= 0.4;'); }; return m; };	// Small leaves shade each other, which breaks up the glare
	// Sunlight that falls on the far side of a leaf comes through it, warmer and yellower
	const glow = (m, amount) => { const f = m.onBeforeCompile; m.onBeforeCompile = s => { f(s); s.fragmentShader = s.fragmentShader.replace('#include <lights_physical_pars_fragment>', `#include <lights_physical_pars_fragment>
		float gThin = 0.0;
		void RE_Direct_Leaf(const in IncidentLight directLight, const in vec3 geometryPosition, const in vec3 geometryNormal, const in vec3 geometryViewDir, const in vec3 geometryClearcoatNormal, const in PhysicalMaterial material, inout ReflectedLight reflectedLight) {
			RE_Direct_Physical(directLight, geometryPosition, geometryNormal, geometryViewDir, geometryClearcoatNormal, material, reflectedLight);
			float through = saturate(dot(-geometryNormal, directLight.direction)) * (0.75 + 0.8 * pow(saturate(dot(geometryViewDir, -directLight.direction)), 4.0));
			reflectedLight.directDiffuse += through * gThin * directLight.color * BRDF_Lambert(material.diffuseColor * vec3(1.35, 1.2, 0.5));
		}
		#undef RE_Direct
		#define RE_Direct RE_Direct_Leaf`).replace('#include <lights_physical_fragment>', `#include <lights_physical_fragment>\ngThin = ${amount};`); }; return m; };
	const leaves = m => { const f = m.onBeforeCompile; m.onBeforeCompile = s => { f(s); s.fragmentShader = s.fragmentShader.replace('#include <normal_fragment_begin>', '#include <normal_fragment_begin>\nnormal = normalize(normalize(vNormal) + (viewMatrix * vec4(0.0, 0.75, 0.0, 0.0)).xyz);'); }; return m; };
	const frond = X.palmFrond(), cut = { alphaMap: frond.alphaMap, alphaTest: X.FROND_CUT, side: T.DoubleSide };		// Empty pixels are discarded, so fronds need no sorting
	const frondGeo = M.frondGeometry(), frondMat = glow(wind(new T.MeshStandardMaterial({ ...cut, map: frond.map, vertexColors: true, roughness: 0.5, alphaToCoverage: true }), 'frond', true), '0.7'), frondShadow = wind(new T.MeshDepthMaterial(cut), 'frond-shadow', true);
	const geos = M.treeGeometries(), mat = glow(leaves(wind(new T.MeshStandardMaterial({ vertexColors: true, side: T.DoubleSide, map: X.leafAtlas(), alphaTest: 0.36, roughness: 0.88 }), 'tree')), 'vMapUv.x < 0.5 || vMapUv.y > 0.5 ? 0.14 : 0.0'), cells = new Map(), size = 170, c = new T.Color(), R = W.rng(8);
	const treeShadow = wind(new T.MeshDepthMaterial({ map: mat.map, alphaTest: 0.36, side: T.DoubleSide }), 'tree-shadow');		// The same cut-outs and the same wind as on screen
	for (const t of W.trees) { const k = `${Math.floor(t.x / size)},${Math.floor(t.z / size)},${t.type}`; if (!cells.has(k)) cells.set(k, []); cells.get(k).push(t); }
	for (const list of cells.values())
	{
		const m = new T.InstancedMesh(geos[list[0].type], mat, list.length); let cx = 0, cz = 0;
		list.forEach((t, i) => { m.setMatrixAt(i, M.at(t.x, t.y, t.z, 0, t.r, 0).scale(new T.Vector3(t.s, t.s, t.s))); const k = 0.82 + R() * 0.3; m.setColorAt(i, c.setRGB(k * (0.95 + R() * 0.2), k, k * 0.92)); cx += t.x / list.length; cz += t.z / list.length; });
		m.castShadow = true; m.customDepthMaterial = treeShadow; m.computeBoundingSphere(); scene.add(m); treeCells.push({ m, x: cx, z: cz });
		if (list[0].type === 0) { const f = new T.InstancedMesh(frondGeo, frondMat, list.length); f.instanceMatrix = m.instanceMatrix; f.instanceColor = m.instanceColor; f.customDepthMaterial = frondShadow; f.castShadow = true; f.computeBoundingSphere(); scene.add(f); treeCells.push({ m: f, x: cx, z: cz }); }
	}
	const b = new M.Builder(), v = (x, y, z) => new T.Vector3(x, y, z);
	for (let i = 0; i < 5; ++i) { const a = i * 1.3, r = 0.08 + i * 0.05, x = Math.cos(a) * r, z = Math.sin(a) * r, w = 0.05, t = v(x * 2.6, 0.26 + (i % 3) * 0.09, z * 2.6), l = v(x - w * Math.sin(a), -0.05, z + w * Math.cos(a)), r2 = v(x + w * Math.sin(a), -0.05, z - w * Math.cos(a)), k = i % 2 ? 0xa9b868 : 0x93a85a; b.quad(l, r2, t, t, k).quad(r2, l, t, t, k); const dark = b.c.length - 36; for (let q = 0; q < 12; ++q) if (b.p[(dark / 3 + q) * 3 + 1] < 0) for (let h = 0; h < 3; ++h) b.c[dark + q * 3 + h] *= 0.7; }
	const gg = b.build(), n = gg.attributes.normal; for (let i = 0; i < n.count; ++i) n.setXYZ(i, 0, 1, 0);
	grass = new T.InstancedMesh(gg, wind(new T.MeshStandardMaterial({ vertexColors: true, roughness: 0.8 }), 'grass'), 2600); grass.frustumCulled = false; grass.receiveShadow = true; scene.add(grass);
}

let lampParts, lampSpots;
// Takes a street lamp out of the instanced set and returns a loose copy with its origin in the middle of the pole
export function breakLamp(i)
{
	const m = new T.Matrix4(), hide = new T.Matrix4().makeScale(0, 0, 0), g = new T.Group(); posts.getMatrixAt(i, m); for (const o of [posts, bulbs]) { o.setMatrixAt(i, hide); o.instanceMatrix.needsUpdate = true; }
	glow.geometry.attributes.position.setY(i, -500); glow.geometry.attributes.position.needsUpdate = true; lampSpots[i] = null; X.lampLight(uniforms.uAoTown.value, lampSpots);
	const q = new T.Quaternion(), p = new T.Vector3(); m.decompose(p, q, new T.Vector3()); const a = M.mesh(lampParts[0]), b = M.mesh(lampParts[1], M.propMat, false); a.position.y = b.position.y = -2.7; g.add(a, b); scene.add(g);
	return { mesh: g, pos: [p.x, p.y + 2.72, p.z], quat: q.toArray() };
}

let grassKey = '';
function updateGrass(x, z, on)
{
	grass.visible = on; if (!on) return;
	const s = 1.7, gx = Math.round(x / 6) * 6, gz = Math.round(z / 6) * 6, key = `${gx},${gz}`;
	if (key === grassKey) return; grassKey = key;
	let k = 0; const m = new T.Matrix4(), e = new T.Euler(), q = new T.Quaternion(), p = new T.Vector3(), sc = new T.Vector3(), R0 = 46, i0 = Math.floor((gx - R0) / s), i1 = Math.floor((gx + R0) / s), j0 = Math.floor((gz - R0) / s), j1 = Math.floor((gz + R0) / s);
	for (let j = j0; j <= j1 && k < 2600; ++j) for (let i = i0; i <= i1 && k < 2600; ++i)
	{
		const r = Math.abs(Math.sin(i * 127.1 + j * 311.7) * 43758.5453) % 1, r2 = (r * 7919) % 1, px = (i + r) * s, pz = (j + r2) * s, d = Math.hypot(px - gx, pz - gz);
		if (d > R0 || r2 > 1.15 - d / R0) continue;
		const h = heightAt(px, pz); if (h < 5 || (Math.abs(px - 60) < 148 && pz > 634 && pz < 646.4)) continue;
		const o = (Math.round(pz + HALF) * W.ROAD_TEX + Math.round(px + HALF)) * 4; if (W.roadTex[o + 1] < 175 || W.roadTex[o + 3] > 90 || W.normalAt(px, pz)[1] < 0.84) continue;
		const g = (0.8 + r * 0.9) * smooth(R0, R0 * 0.6, d); q.setFromEuler(e.set(0, r2 * 6.28, 0)); grass.setMatrixAt(k++, m.compose(p.set(px, h, pz), q, sc.set(g, g * 0.8, g)));
	}
	grass.count = k; grass.instanceMatrix.needsUpdate = true;
}

const C = h => new T.Color(h);
const PAL = [	// sun elevation, zenith, horizon, sun colour, sun power, strength of the light from the sky
	[-0.25, C(0x07142b), C(0x1b3350), C(0x9db8ff), 1.3, 7], [-0.06, C(0x2a2c62), C(0xb0584e), C(0xff8a55), 0.9, 1.9],
	[0.05, C(0x645799), C(0xff7a3a), C(0xff8a42), 2.6, 0.95], [0.17, C(0x8a7fba), C(0xff9348), C(0xffa055), 3.6, 0.95], [0.42, C(0x3f86cc), C(0xe6dfd0), C(0xffe6bd), 3.3, 1.25], [1, C(0x1f78cf), C(0xbde6f5), C(0xfff6e4), 3.2, 1.5]];
export const SUNSET = 17.35;		// Hour with the sun just above the palms
export const env = { hour: 9, night: 0, lights: 0 };
const moonDir = new T.Vector3(), lightDir = new T.Vector3(), snap = new T.Vector3(), lookM = new T.Matrix4(), inv = new T.Matrix4(), zero = new T.Vector3(), upV = new T.Vector3(0, 1, 0);

export function setTime(hour)
{
	env.hour = hour;
	const a = (hour - 6) / 12 * Math.PI, d = uniforms.uSun.value.set(Math.cos(a), Math.sin(a), 0.42).normalize(), y = d.y;
	let i = 0; while (i < PAL.length - 2 && y > PAL[i + 1][0]) ++i;
	const A = PAL[i], B = PAL[i + 1], t = clamp((y - A[0]) / (B[0] - A[0]), 0, 1), u = uniforms;
	u.uTop.value.lerpColors(A[1], B[1], t); u.uHorizon.value.lerpColors(A[2], B[2], t); u.uSunColor.value.lerpColors(A[3], B[3], t).multiplyScalar(smooth(-0.2, 0.05, y));
	env.night = u.uNight.value = 1 - smooth(-0.12, 0.12, y);
	sun.color.lerpColors(A[3], B[3], t); sun.intensity = lerp(A[4], B[4], t) * (0.12 + 0.88 * smooth(0, 0.07, Math.abs(y + 0.03)));
	lightDir.copy(y > -0.03 ? d : moonDir.set(-d.x, Math.max(0.35, -d.y), -d.z)); lightDir.y = Math.max(lightDir.y, 0.1); lightDir.normalize();
	scene.environmentIntensity = lerp(A[5], B[5], t); env.lights = u.uLights.value = 1 - smooth(0.2, 0.36, y);		// Lamps go on before the sun is down
	scene.fog.color.copy(u.uHorizon.value);
	const L = env.lights; Town.facadeMats.forEach(m => m.emissiveIntensity = L * 2.1); Town.signMats.forEach(m => m.emissiveIntensity = 0.2 + L * 1.5); M.lampMat.emissiveIntensity = L * 9; M.bulbMat.emissiveIntensity = L * 5; glow.material.opacity = 0.12 * L + 0.2 * env.night; glow.visible = L > 0.02;
	M.headMat.emissiveIntensity = 0.15 + L * 8; lampMats.forEach(m => m.emissiveIntensity = 0.3 + L * 2.6); M.tailMat.emissiveIntensity = 0.15 + L * 3.5;
	beam.children.forEach(m => m.material.opacity = env.night * 0.13); beam.visible = env.night > 0.02;
}

// Image based lighting: the visible sky, clouds included, lights the whole scene. Refreshed when it has changed enough.
export function updateEnv(renderer)
{
	if (Math.abs(env.hour - envHour) < 0.2) return; envHour = env.hour; pmrem ??= new T.PMREMGenerator(renderer);
	const old = envRT; envRT = pmrem.fromScene(envScene, 0, 0.1, 200); scene.environment = envRT.texture; old?.dispose();
}

// Captures what surrounds the player into a small cube map, one side at a time, for smooth surfaces to reflect.
// The lightest quality setting reflects the sky alone.
const cubes = [], shot = { face: -1, at: new T.Vector3(1e9, 0, 0), hour: -9, sky: false, tick: 0 }; let cubeCam;
function shootFace(renderer, hidden)
{
	const target = cubes[1], tex = target.texture, i = shot.face, was = renderer.getRenderTarget(), auto = renderer.shadowMap.autoUpdate, seen = hidden.map(o => o.visible), mat = sky.material;
	if (shot.sky) cubeCam.position.set(0, 0, 0); else { cubeCam.position.copy(shot.at); hidden.forEach(o => o.visible = false); sky.position.copy(shot.at); sky.scale.setScalar(0.2); sky.material = skyPlain; renderer.shadowMap.autoUpdate = false; }
	const planar = uniforms.uPlanarOn.value; uniforms.uPlanarOn.value = 0; cubeCam.updateMatrixWorld(); tex.generateMipmaps = i === 5; renderer.setRenderTarget(target, i); renderer.clear(); renderer.render(shot.sky ? envScene : scene, cubeCam.children[i]); tex.generateMipmaps = true; uniforms.uPlanarOn.value = planar;
	renderer.setRenderTarget(was); renderer.shadowMap.autoUpdate = auto; sky.scale.setScalar(1); sky.material = mat; if (!shot.sky) hidden.forEach((o, k) => o.visible = seen[k]);
	if (++shot.face === 6) { shot.face = -1; cubes.reverse(); mirror.uEnvB.value = cubes[0].texture; mirror.uEnvMix.value = 0; }
}
export function updateMirror(renderer, dt, focus, hidden)
{
	const first = !cubes.length, only = quality.mirror === 0;
	if (first)
	{
		for (let i = 0; i < 2; ++i) cubes.push(new T.WebGLCubeRenderTarget(128, { type: T.HalfFloatType, generateMipmaps: true, minFilter: T.LinearMipmapLinearFilter }));
		cubeCam = new T.CubeCamera(0.4, 450, cubes[0]); cubeCam.coordinateSystem = renderer.coordinateSystem; cubeCam.updateCoordinateSystem();
	}
	if (mirror.uEnvMix.value < 1) { mirror.uEnvMix.value = Math.min(1, mirror.uEnvMix.value + dt * 6); if (mirror.uEnvMix.value === 1) mirror.uEnvA.value = mirror.uEnvB.value; return; }	// The old capture is free again once the blend is done
	if (shot.face < 0 && (first || only !== shot.sky || Math.abs(env.hour - shot.hour) > 0.2 || (!only && Math.hypot(focus.x - shot.at.x, focus.y + 0.6 - shot.at.y, focus.z - shot.at.z) > quality.mirror)))
	{ shot.face = 0; shot.sky = only; shot.hour = env.hour; shot.at.set(focus.x, focus.y + 0.6, focus.z); }
	if (shot.face < 0) return;
	if (first) { while (shot.face >= 0) shootFace(renderer, hidden); mirror.uEnvA.value = mirror.uEnvB.value; mirror.uEnvMix.value = 1; }
	else if (++shot.tick % quality.mirrorEvery === 0) shootFace(renderer, hidden);
}
// Draws the sky dome closer in for a camera with a short reach. Returns the way back.
export function skyFor(p, scale) { const at = sky.position.clone(); sky.position.copy(p); sky.scale.setScalar(scale); return () => { sky.position.copy(at); sky.scale.setScalar(1); }; }
// How far a point on the road is inside a puddle, 0 to 1. The same noise as in the ground shader.
export function puddleAt(x, z)
{
	const at = s => { const a = x / s * 256 - 0.5, b = z / s * 256 - 0.5, i = Math.floor(a), j = Math.floor(b), u = a - i, v = b - j, g = (p, q) => noise[(((j + q) & 255) * 256 + ((i + p) & 255)) * 4 + 3] / 255; return lerp(lerp(g(0, 0), g(1, 0), u), lerp(g(0, 1), g(1, 1), u), v); };
	return smooth(0.565, 0.6, at(23) * 0.62 + at(7) * 0.38);
}
export const mirrorHidden = () => [grass, glow, beam, ...hiddenInMirror];
export const hiddenInMirror = [];

export const quality = { mirror: 6, mirrorEvery: 2, trees: 480, grass: true, lod: 1, shadow: 1024, range: 58 };
let tick = 0;
// Fits the shadow camera around the part of the view that is close enough to receive shadows.
// Its size only depends on the lens, and it moves in whole texels along a fixed grid, so that shadows hold still while the camera travels or turns.
const shadowDir = new T.Vector3(), centre = new T.Vector3(), ahead = new T.Vector3();
export const shadowFit = { distance: 0, texel: 0 };
function fitShadow(focus, camera)
{
	const cam = sun.shadow.camera, R = quality.range; if (cam.right !== R) { cam.left = cam.bottom = -R; cam.right = cam.top = R; cam.updateProjectionMatrix(); }
	const th = Math.tan(camera.fov * Math.PI / 360), half = Math.atan(th * Math.hypot(1, camera.aspect)), wide = half > Math.PI / 4;
	const radius = wide ? Math.sin(half) : 0.5 / Math.cos(half), offset = wide ? Math.cos(half) : radius, D = R / radius;		// Smallest circle around a view cone of length 1, scaled to the map
	camera.getWorldDirection(ahead).setY(0); if (ahead.lengthSq() < 1e-4) ahead.set(0, 0, 1); ahead.normalize();
	centre.copy(camera.position).addScaledVector(ahead, offset * D); centre.y = focus.y; centre.lerp(focus, smooth(12, 30, camera.position.y - focus.y));		// Seen from high up, look after the surroundings of the focus instead
	if (shadowDir.dot(lightDir) < 0.999992) shadowDir.copy(lightDir);		// The sun advances in steps of a quarter degree, otherwise edges would crawl all day
	const texel = 2 * R / sun.shadow.mapSize.x; lookM.lookAt(shadowDir, zero, upV); inv.copy(lookM).invert();
	snap.copy(centre).applyMatrix4(inv); snap.x = Math.round(snap.x / texel) * texel; snap.y = Math.round(snap.y / texel) * texel; snap.applyMatrix4(lookM);
	sun.target.position.copy(snap); sun.position.copy(snap).addScaledVector(shadowDir, 240); sun.target.updateMatrixWorld(); shadowFit.distance = D; shadowFit.texel = texel;
}

export function update(dt, focus, camera)
{
	uniforms.uTime.value += dt; mirror.uClock.value = uniforms.uTime.value % 600;
	sky.position.copy(camera.position); water.position.set(Math.round(camera.position.x / 100) * 100, 0, Math.round(camera.position.z / 100) * 100);
	spinning.forEach(m => m.rotation.z += dt * 0.9); beam.rotation.y += dt * 0.6;
	fitShadow(focus, camera);
	if (tick++ % 8 === 0)
	{
		const p = camera.position;
		for (const c of chunks) { const d = c.c.distanceTo(p) * quality.lod; c.m.geometry = c.geos[d < 330 ? 0 : d < 700 ? 1 : 2]; }
		for (const c of treeCells) c.m.visible = Math.hypot(c.x - p.x, c.z - p.z) < quality.trees + 100;
		updateGrass(focus.x, focus.z, quality.grass);
	}
}

export function build()
{
	scene.fog = new T.FogExp2(0xffffff, 0.0011);
	sun.castShadow = true; const s = sun.shadow; s.mapSize.set(quality.shadow, quality.shadow); Object.assign(s.camera, { near: 1, far: 480 }); s.bias = -0.00035; s.normalBias = 0.06;
	scene.add(sun, sun.target);
	textures(); terrain(); skyAndSea(); town(); vegetation(); setTime(SUNSET);
}
