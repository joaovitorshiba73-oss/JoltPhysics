// Physically based surfaces. Every part has a base colour plus the roughness and metalness of what it is made of.
import * as T from 'three';
import { tileNoise } from './textures.js';

// Roughness, metalness, grain (0 none, 1 woven cloth, 2 leather, 3 rubber, 4 velvet)
export const SURFACES = {
	chrome: [0.07, 1, 0], alloy: [0.27, 1, 0], steel: [0.44, 1, 0], brass: [0.3, 1, 0], galvanised: [0.55, 0.85, 0],
	enamel: [0.3, 0, 0], painted: [0.55, 0, 0], plastic: [0.46, 0, 0], ceramic: [0.24, 0, 0], glazing: [0.06, 0.2, 0],
	rubber: [0.88, 0, 3], leather: [0.42, 0, 2], cloth: [0.94, 0, 1], canvas: [0.86, 0, 1], skin: [0.5, 0, 0], velvet: [0.9, 0, 4], hair: [0.62, 0, 0],
	wood: [0.74, 0, 0], thatch: [0.95, 0, 0], plaster: [0.9, 0, 0], stone: [0.8, 0, 0], leaf: [0.68, 0, 0], soil: [0.97, 0, 0],
};

// The set dressing uses one colour per material, so the colour tells what a part is made of
const PALETTE = {
	wood: [0x9a6a42, 0x9b6f47, 0xaa7d53, 0x5e4630, 0x6e5238, 0x6e4a2c, 0x8a5a36, 0xa77a50, 0x6b3f25, 0x6b4327, 0x7a4b2a, 0xc48a4d, 0x9a6531, 0xd9b98a],
	steel: [0x4a5257, 0x77807f], galvanised: [0xcccccc, 0xdfe2e0, 0xb9bec2], brass: [0xd9a441], painted: [0x3c464b, 0x2f383d, 0x39444a, 0x5b6d74, 0x2f7f5a, 0x24513f],
	enamel: [0xf4f1e6, 0xe9e5d8, 0xd9412f, 0xf2f4f5, 0xe4e7e9, 0xf7f7f7], glazing: [0x2b3a42, 0xbfe6ef, 0x9fc3c9, 0x22343d, 0x46b5c4, 0x3a7ca5], ceramic: [0x2f7f86],
	canvas: [0xc93d2a, 0xf7f1e4, 0x1f7f7a, 0xd99a1c, 0x2b56b0, 0xff5a3c, 0xffd23f, 0x20a39e, 0xe85a9b], plastic: [0x3a76b0, 0x2f659a, 0xe6e8e6, 0xf2f2f2], rubber: [0x23282a],
	stone: [0x8f8576, 0xd8cfbf, 0xe9e1d2, 0xcfc6b6, 0x9c958a, 0xe0d8c8, 0xfaf6ec], thatch: [0xc99c5c, 0xb58746], leaf: [0x4f9440, 0x67ab4b], soil: [0x4b3a2c, 0xb5653f, 0xa9533a, 0xb5532f],
	plaster: [0xefe8da, 0xe9e4d8, 0xd9d4c8, 0xd6d1c5, 0xb9ab95, 0xe8dfcf, 0xc9b79f, 0x9d968a, 0xd8d0c0, 0xb9b1a2, 0xfffaf0, 0xf1e6cf],
};
const byColor = new Map(Object.entries(PALETTE).flatMap(([name, list]) => list.map(c => [c, SURFACES[name]])));
export const surfaceOf = color => byColor.get(color) ?? SURFACES.painted;

// Two captures of the surroundings that are blended when a new one is ready (see scene.js)
export const mirror = { uEnvA: { value: null }, uEnvB: { value: null }, uEnvMix: { value: 1 }, uWear: { value: null }, uRain: { value: 1 }, uClock: { value: 0 } };

function wearTexture()
{
	const s = 256, d = new Uint8Array(s * s * 4), a = tileNoise(s, 4, 6, 71), b = tileNoise(s, 48, 3, 72);
	for (let i = 0; i < s * s; ++i) { d[i * 4] = a[i] * 255; d[i * 4 + 1] = b[i] * 255; d[i * 4 + 3] = 255; }
	const t = new T.DataTexture(d, s, s); t.wrapS = t.wrapT = T.RepeatWrapping; t.magFilter = T.LinearFilter; t.minFilter = T.LinearMipmapLinearFilter; t.generateMipmaps = true; t.anisotropy = 4; t.needsUpdate = true;
	return t;
}

// Adds local reflections to a standard material.
// wear: uneven roughness from noise. parts: roughness and metalness per vertex. glass: reflections stay visible on see-through panes.
export function pbr(m, name, { wear = false, parts = false, glass = false, drops = false, strength = 0.85 } = {})
{
	const before = m.onBeforeCompile, D = m.defines ??= {}; if (wear) D.WEAR = ''; if (parts) D.PARTS = ''; if (drops) D.DROPS = ''; if (glass) D.PANE = ''; D.MIRROR = strength.toFixed(2);
	m.customProgramCacheKey = () => `pbr-${name}`;
	m.onBeforeCompile = (s, r) =>
	{
		before?.call(m, s, r); mirror.uWear.value ??= wearTexture(); Object.assign(s.uniforms, mirror);
		s.vertexShader = s.vertexShader.replace('#include <common>', `#include <common>
			#ifdef WEAR
			varying vec3 vO, vON;
			#endif
			#ifdef PARTS
			attribute vec3 surf; varying vec3 vS;
			#endif`).replace('#include <begin_vertex>', `#include <begin_vertex>
			#ifdef WEAR
			vO = position; vON = normal;
			#ifdef USE_INSTANCING
			vO += instanceMatrix[3].xyz * 0.37;
			#endif
			#endif
			#ifdef PARTS
			vS = surf;
			#endif`);
		s.fragmentShader = s.fragmentShader.replace('#include <common>', `#include <common>
			uniform samplerCube uEnvA, uEnvB; uniform float uEnvMix;
			vec3 surroundings(vec3 v, vec3 n, float r) {
				vec3 d = inverseTransformDirection(normalize(mix(reflect(-v, n), n, r * r)), viewMatrix); float l = r * (1.7 - 0.7 * r) * 6.0;
				return min(mix(textureLod(uEnvA, d, l).rgb, textureLod(uEnvB, d, l).rgb, uEnvMix), vec3(10.0));
			}
			#ifdef WEAR
			varying vec3 vO, vON; uniform sampler2D uWear; vec2 wn; float grime;
			#endif
			#ifdef PARTS
			varying vec3 vS;
			#endif`)
			.replace('#include <lights_fragment_maps>', `#include <lights_fragment_maps>
radiance = surroundings(geometryViewDir, geometryNormal, material.roughness) * MIRROR;
			#ifdef USE_CLEARCOAT
			clearcoatRadiance = surroundings(geometryViewDir, geometryClearcoatNormal, material.clearcoatRoughness);		// The lacquer mirrors on its own, mostly at the edges through its Fresnel term
			#endif`);
		if (m.clearcoat) s.fragmentShader = s.fragmentShader.replace('#include <lights_physical_fragment>', '#include <lights_physical_fragment>\nmaterial.clearcoatF0 = vec3(0.065);');
		if (wear) s.fragmentShader = s.fragmentShader.replace('#include <color_fragment>', `#include <color_fragment>
			vec3 tw = pow(abs(normalize(vON)), vec3(4.0)); tw /= tw.x + tw.y + tw.z;
			wn = texture2D(uWear, vO.zy * 0.45).rg * tw.x + texture2D(uWear, vO.xz * 0.45).rg * tw.y + texture2D(uWear, vO.xy * 0.45).rg * tw.z;
			grime = smoothstep(0.5, 0.8, wn.r);
			diffuseColor.rgb *= 1.0 - 0.12 * grime + (wn.g - 0.5) * 0.1;`)
			.replace('#include <roughnessmap_fragment>', `
			#ifdef PARTS
			float base = vS.x > 0.0 ? vS.x : 0.5;
			#else
			float base = roughness;
			#endif
			float roughnessFactor = clamp(base * (0.8 + 0.4 * wn.g) + (wn.r - 0.5) * 0.16 * base + grime * 0.11, 0.04, 1.0);`)
			.replace('#include <metalnessmap_fragment>', `
			#ifdef PARTS
			float metalnessFactor = vS.y * (1.0 - 0.25 * grime);
			#else
			float metalnessFactor = metalness * (1.0 - 0.4 * grime);
			#endif`);
		// Rain on the lacquer: beads that sit still on top, and some that run down the sides
		if (drops) s.fragmentShader = s.fragmentShader.replace('#include <common>', `#include <common>
			uniform mat3 normalMatrix; uniform float uRain, uClock; float gBead;
			vec3 beads(vec2 p, float size, float slide) {
				vec2 q = p / size; float col = floor(q.x); q.y += slide * uClock * (0.4 + fract(sin(col * 12.9898) * 43758.5453)); vec2 c = floor(q), h = fract(sin(vec2(dot(c, vec2(127.1, 311.7)), dot(c, vec2(269.5, 183.3)))) * 43758.5453), o = fract(q) - 0.3 - 0.4 * h;
				o.y *= slide > 0.0 ? 0.6 : 1.0; float r = 0.1 + 0.2 * fract(h.x * 7.7), l = length(o); return step(0.45, fract(h.y * 5.3)) * step(l, r) * vec3(o / r, 1.0);
			}`)
			.replace('#include <clearcoat_normal_fragment_maps>', `#include <clearcoat_normal_fragment_maps>
			gBead = 0.0; float wet = uRain * (1.0 - smoothstep(2.0, 6.0, length(vViewPosition)));
			if (wet > 0.01) {
				vec3 an = abs(normalize(vON)); bool sx = an.x > max(an.y, an.z), sy = !sx && an.y > an.z; vec2 face = sx ? vO.zy : sy ? vO.xz : vO.xy; float slide = sy ? 0.0 : 1.2;
				vec3 b = beads(face, 0.028, 0.0), b2 = beads(face + 3.7, 0.055, slide); if (b2.z > 0.0) b = b2; b *= wet; vec3 tilt = sx ? vec3(0.0, b.y, b.x) : sy ? vec3(b.x, 0.0, b.y) : vec3(b.xy, 0.0);
				gBead = b.z; clearcoatNormal = normalize(clearcoatNormal + normalMatrix * tilt * 0.6);
				vec3 toEye = normalize(vViewPosition); clearcoatNormal = normalize(clearcoatNormal + toEye * max(0.0, 0.4 - dot(clearcoatNormal, toEye)));		// Never past the rim, that would turn black
			}`)
			.replace('#include <aomap_fragment>', '#include <aomap_fragment>\nclearcoatSpecularIndirect *= 1.0 + 1.6 * gBead;');
		if (parts) s.fragmentShader = s.fragmentShader.replace('#include <normal_fragment_maps>', `
			float gk = step(0.5, vS.z) * step(vS.z, 3.5) * (1.0 - smoothstep(5.0, 14.0, length(vViewPosition))), gs = vS.z > 1.5 ? 5.0 : 9.0;
			float gh = (texture2D(uWear, vO.zy * gs).g * tw.x + texture2D(uWear, vO.xz * gs).g * tw.y + texture2D(uWear, vO.xy * gs).g * tw.z) * 0.004;
			vec3 gx = dFdx(-vViewPosition), gy = dFdy(-vViewPosition), g1 = cross(gy, normal), g2 = cross(normal, gx); float gd = dot(gx, g1);
			vec3 gg = (dFdx(gh) * g1 + dFdy(gh) * g2) * sign(gd) / max(abs(gd), 1e-9); normal = normalize(normal - gg * gk * min(1.0, 0.5 / max(length(gg), 1e-5)));`)
			.replace('#include <aomap_fragment>', 'if (vS.z > 3.5) { float fz = pow(1.0 - saturate(dot(normal, normalize(vViewPosition))), 2.2); reflectedLight.indirectDiffuse *= 1.0 + 1.5 * fz; reflectedLight.directDiffuse *= 1.0 + 0.7 * fz; reflectedLight.indirectSpecular *= 0.35; }\nif (vS.z > 0.5 && vS.z < 1.5) { float fz = pow(1.0 - saturate(dot(normal, normalize(vViewPosition))), 3.0); reflectedLight.indirectDiffuse *= 1.0 + 0.6 * fz; }	// Light caught by the fibres of cloth');
		if (glass) s.fragmentShader = s.fragmentShader.replace('#include <opaque_fragment>', 'diffuseColor.a = clamp(diffuseColor.a + dot(reflectedLight.directSpecular + reflectedLight.indirectSpecular, vec3(0.5)), 0.0, 0.96);\n#include <opaque_fragment>');
	};
	return m;
}

// Lacquered paint: satin colour below, a smooth transparent layer on top
// A second colour can be sprayed over it in a pattern (uArt), measured on the car: uSpan is nose, tail, middle of the door, roof
const ART = `
	if (uArt > 0.5) {
		vec3 p = vO; float ax = abs(p.x), k = 0.0, side = step(0.45, abs(vON.x)), u = (p.x > 0.0 ? -1.0 : 1.0) * (p.z - uDoor.x), v = p.y - uDoor.y, t = (uSpan.x - p.z) / (uSpan.x - uSpan.y);
		if (uArt < 1.5) k = spray(abs(ax - 0.17) - 0.1);
		else if (uArt < 2.5) {
			float s = p.z + v * 0.75, back = uDoor.x - 0.62, r = length(vec2(u, v));
			k = spray(0.54 - ax) * spray(s - back) * spray(abs(fract((s - back) / 0.34) - 0.5) * 0.34 - 0.085 + 0.05 * clamp((back - s) / 1.6, 0.0, 1.0));
			k = max(k, spray(max(abs(abs(p.x + (p.z - uSpan.x + 0.7) * 0.35) - 0.13) - 0.05, abs(p.z - uSpan.x + 0.72) - 0.34)) * (1.0 - side));
			float seven = min(max(abs(v - 0.085) - 0.024, abs(u) - 0.07), max(abs(u - 0.02 - (v + 0.01) * 0.32) - 0.026, abs(v + 0.005) - 0.112));
			k = mix(k, spray(-seven), side * spray(r - 0.2));
		}
		else if (uArt < 3.5) k = spray(v + 0.03 + 0.05 * sin((t - 0.2) * 5.0));
		else if (uArt < 4.5) { float c = texture2D(uWear, vO.zy * 0.31 + 0.2 + vO.x * 0.2).r; k = smoothstep(0.49, 0.5, c); }
		else if (uArt < 5.5) { vec2 g = side > 0.5 ? p.zy : p.zx; g = mat2(0.707, 0.707, -0.707, 0.707) * g / 0.052; float d = length(fract(g) - 0.5), w = fwidth(g.x) + 0.02; k = 1.0 - smoothstep(-w, w, d - 0.78 * smoothstep(0.38, 0.95, t)); }
		else if (uArt < 6.5) { vec2 g = floor(vec2(p.z, v + 0.09) / 0.09); k = side * spray(abs(v) - 0.09) * mod(g.x + g.y, 2.0); }
		else k = side * max(spray(abs(v) - 0.14), spray(abs(v + 0.2) - 0.018));		// Patrol car
		diffuseColor.rgb = mix(diffuseColor.rgb, uInk, k);
	}`;
export function coat(color)
{
	const m = new T.MeshPhysicalMaterial({ color, vertexColors: true, roughness: 0.4, metalness: 0.3, clearcoat: 1, clearcoatRoughness: 0.03 }), art = m.userData.art = { uArt: { value: 0 }, uInk: { value: new T.Color(0x101214) }, uSpan: { value: new T.Vector2(2, -2) }, uDoor: { value: new T.Vector2() } };
	m.onBeforeCompile = s => { Object.assign(s.uniforms, art); s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nuniform float uArt; uniform vec3 uInk; uniform vec2 uSpan, uDoor; float spray(float d) { return clamp(0.5 - d / max(fwidth(d), 0.0008), 0.0, 1.0); }').replace('#include <color_fragment>', `#include <color_fragment>${ART}`); };
	return pbr(m, 'coat', { wear: true, drops: true, strength: 0.9 });
}
