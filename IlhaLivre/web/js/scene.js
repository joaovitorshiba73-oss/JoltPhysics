// Renderer side of the world: terrain, sea, sky, town, landmarks and day/night cycle.
import * as T from 'three';
import * as W from './world.js';
import * as M from './models.js';

const { N, CELL, HALF, heights, clamp, lerp, smooth, heightAt } = W;
export const scene = new T.Scene();
export const uniforms = { uTime: { value: 0 }, uNoise: { value: null }, uRoad: { value: null }, uHeight: { value: null }, uSun: { value: new T.Vector3(0, 1, 0) }, uSunColor: { value: new T.Color() }, uTop: { value: new T.Color() }, uHorizon: { value: new T.Color() }, uNight: { value: 0 } };
export const sun = new T.DirectionalLight(0xffffff, 3), hemi = new T.HemisphereLight(0xbfe3ff, 0x8a7a55, 1.2);
const chunks = [], treeCells = [], spinning = [];
let sky, water, beam, facadeMats = [], glow, pools, grass;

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
	uniforms.uNoise.value = dataTexture(d, s, T.RGBAFormat, T.UnsignedByteType, true, true);
	uniforms.uRoad.value = dataTexture(W.roadTex, W.ROAD_TEX, T.RGBAFormat, T.UnsignedByteType, true, false);
	const h = new Uint8Array(N * N); for (let i = 0; i < h.length; ++i) h[i] = clamp((heights[i] + 16) / 24, 0, 1) * 255;
	const ht = dataTexture(h, N, T.RedFormat, T.UnsignedByteType, false, false); ht.unpackAlignment = 1; uniforms.uHeight.value = ht;
}

function terrain()
{
	const mat = new T.MeshLambertMaterial();
	mat.onBeforeCompile = s =>
	{
		Object.assign(s.uniforms, uniforms);
		s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vW; varying vec3 vN;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvW = position; vN = normal;');
		s.fragmentShader = s.fragmentShader.replace('#include <common>', `#include <common>
			varying vec3 vW; varying vec3 vN; uniform sampler2D uNoise, uRoad;
			vec3 C(float r, float g, float b) { return pow(vec3(r, g, b) / 255.0, vec3(2.2)); }`)
			.replace('#include <color_fragment>', `
			vec3 n1 = texture2D(uNoise, vW.xz / 7.0).rgb, n2 = texture2D(uNoise, vW.zx / 83.0).rgb;
			float up = normalize(vN).y, det = n1.r * 0.6 + n2.g * 0.4;
			vec3 grassC = mix(C(96., 146., 62.), C(139., 172., 78.), smoothstep(0.3, 0.7, n2.r));
			grassC = mix(grassC, C(178., 174., 98.), smoothstep(0.55, 0.85, n2.b) * 0.6);
			grassC = mix(grassC, C(82., 126., 74.), smoothstep(55.0, 95.0, vW.y)) * (0.78 + 0.44 * n1.r);
			vec3 sandC = C(240., 217., 165.) * (0.9 + 0.2 * n1.g);
			sandC = mix(sandC, C(184., 152., 104.), 1.0 - smoothstep(-0.4, 0.75, vW.y + n2.r * 0.4));
			vec3 rockC = mix(C(128., 108., 92.), C(170., 150., 130.), n1.b) * (0.8 + 0.35 * n2.g);
			vec3 col = mix(sandC, grassC, smoothstep(3.0, 4.6, vW.y + (det - 0.5) * 3.0));
			col = mix(col, rockC, 1.0 - smoothstep(0.7, 0.82, up + (det - 0.5) * 0.16));
			vec4 rd = texture2D(uRoad, (vW.xz + ${HALF.toFixed(1)} + 0.5) / ${(2 * HALF).toFixed(1)});
			float sd = (rd.r * 255.0 - 128.0) / 11.5, d = rd.g * 255.0 / 23.0, aa = max(fwidth(vW.x) + fwidth(vW.z), 0.04) * 0.7;
			vec2 tile = abs(fract(vW.xz / 1.5) - 0.5);
			vec3 paveC = C(205., 196., 180.) * (0.88 + 0.16 * n1.r) * (1.0 - 0.16 * smoothstep(0.46, 0.49, max(tile.x, tile.y)) * (1.0 - smoothstep(0.1, 0.4, aa)));
			col = mix(col, paveC, smoothstep(0.35, 0.45, rd.a) * (1.0 - smoothstep(0.62, 0.72, rd.a)));
			vec3 asph = C(84., 86., 90.) * (0.85 + 0.28 * n1.b);
			float run = smoothstep(0.85, 0.95, rd.a);
			col = mix(col, asph * 1.1, run);
			float rx = abs(vW.x + 590.0), rl = 1.0 - smoothstep(0.25 - aa, 0.25 + aa, rx); rl *= step(0.5, fract(vW.z / 24.0));
			col = mix(col, vec3(0.8), run * max(rl, 1.0 - smoothstep(0.2, 0.2 + aa, abs(rx - 14.5))));
			col = mix(col, C(168., 140., 104.) * (0.8 + 0.4 * n1.g), (1.0 - smoothstep(5.2, 6.6, d + n1.r)) * step(rd.a, 0.4));
			float road = 1.0 - smoothstep(5.0 - aa, 5.0 + aa, d);
			float edge = 1.0 - smoothstep(0.09, 0.09 + aa, abs(d - 4.55));
			float mid = (1.0 - smoothstep(0.1, 0.1 + aa, abs(sd))) * step(d, 2.0) * smoothstep(0.42, 0.5, rd.b);
			vec3 roadC = mix(asph, vec3(0.78), edge * 0.85); roadC = mix(roadC, C(244., 190., 48.), mid);
			col = mix(col, roadC, road);
			diffuseColor.rgb = col;`);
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
	vec3 skyColor(vec3 d) { float h = max(d.y, 0.0); vec3 c = mix(uHorizon, uTop, 1.0 - pow(1.0 - h, 3.2)); float s = max(dot(d, uSun), 0.0); return c + uSunColor * (pow(s, 6.0) * 0.1 + pow(s, 90.0) * 0.3); }`;

function skyAndSea()
{
	sky = new T.Mesh(new T.SphereGeometry(1900, 24, 16), new T.ShaderMaterial({
		uniforms, side: T.BackSide, depthWrite: false, fog: false,
		vertexShader: 'varying vec3 vD; void main() { vD = position; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
		fragmentShader: `varying vec3 vD; ${skyChunk}
			void main() {
				vec3 d = normalize(vD), c = skyColor(d);
				c += uSunColor * smoothstep(0.9994, 0.9997, dot(d, uSun)) * 6.0;
				float moon = smoothstep(0.9993, 0.9996, dot(d, normalize(vec3(-uSun.x, max(-uSun.y, 0.25), -uSun.z)))); c += vec3(0.9, 0.95, 1.0) * moon * uNight;
				if (d.y > 0.02) {
					vec2 p = d.xz / (d.y + 0.12);
					float n = texture2D(uNoise, p * 0.09 + uTime * 0.0006).r * 0.65 + texture2D(uNoise, p * 0.31 - uTime * 0.0009).g * 0.35;
					float a = smoothstep(0.53, 0.75, n) * smoothstep(0.02, 0.2, d.y);
					c = mix(c, mix(uHorizon * 1.05 + uSunColor * 0.12, uTop * 0.7, uNight), a * 0.8);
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
}

function canvas(w, h, fn) { const c = document.createElement('canvas'); c.width = w; c.height = h; fn(c.getContext('2d'), w, h); const t = new T.CanvasTexture(c); t.colorSpace = T.SRGBColorSpace; t.wrapS = t.wrapT = T.RepeatWrapping; t.anisotropy = 4; return t; }

function town()
{
	const R = W.rng(31), upper = new M.Builder(), lower = new M.Builder(), props = new M.Builder(), v = (x, y, z) => new T.Vector3(x, y, z);
	const lit = Array.from({ length: 16 }, () => R() < 0.5);
	const windows = night => canvas(512, 512, (g) =>
	{
		g.fillStyle = night ? '#000' : '#fff'; g.fillRect(0, 0, 512, 512);
		for (let i = 0; i < 16; ++i)
		{
			const x = (i % 4) * 128, y = (i >> 2) * 128;
			if (night) { if (lit[i]) { g.fillStyle = i % 3 ? '#ffcf7a' : '#ffe9bd'; g.fillRect(x + 38, y + 28, 52, 64); } continue; }
			g.fillStyle = '#d9d4c8'; g.fillRect(x + 30, y + 20, 68, 80); g.fillStyle = '#fff'; g.fillRect(x + 34, y + 24, 60, 72);
			const l = g.createLinearGradient(x, y + 28, x + 40, y + 92); l.addColorStop(0, '#6f93a3'); l.addColorStop(1, '#2d4552'); g.fillStyle = l; g.fillRect(x + 38, y + 28, 52, 64);
			g.fillStyle = '#fff'; g.fillRect(x + 62, y + 28, 4, 64); g.fillRect(x + 38, y + 56, 52, 3); g.fillStyle = '#b8b1a2'; g.fillRect(x + 28, y + 98, 72, 6);
			g.fillStyle = 'rgba(0,0,0,.07)'; g.fillRect(x, y + 122, 128, 6);
		}
	});
	const shops = night => canvas(512, 128, g =>
	{
		g.fillStyle = night ? '#000' : '#fff'; g.fillRect(0, 0, 512, 128);
		const K = ['#d8432f', '#1f8a84', '#e9a820', '#2b59c3'];
		for (let i = 0; i < 4; ++i)
		{
			const x = i * 128;
			if (night) { g.fillStyle = '#ffdc96'; if (i !== 1) g.fillRect(x + 14, 46, 64, 58); continue; }
			g.fillStyle = '#33505c'; g.fillRect(x + 14, 46, 64, 58); g.fillStyle = 'rgba(255,255,255,.35)'; g.beginPath(); g.moveTo(x + 20, 104); g.lineTo(x + 50, 46); g.lineTo(x + 62, 46); g.lineTo(x + 32, 104); g.fill();
			g.fillStyle = '#6b4327'; g.fillRect(x + 88, 44, 30, 84); g.fillStyle = '#8a5a38'; g.fillRect(x + 92, 50, 22, 32); g.fillRect(x + 92, 88, 22, 32);
			for (let s = 0; s < 8; ++s) { g.fillStyle = s % 2 ? '#fff' : K[i]; g.fillRect(x + 8 + s * 9.5, 26, 9.5, 20); }
			g.fillStyle = 'rgba(0,0,0,.25)'; g.fillRect(x, 122, 128, 6);
		}
	});
	const TILE = 0xb5532f;
	for (const b of W.buildings)
	{
		const c = Math.cos(b.r), s = Math.sin(b.r), P = (x, y, z) => v(b.x + x * c + z * s, b.y + y, b.z - x * s + z * c), hw = b.w / 2, hd = b.d / 2, sides = [[-hw, hd, hw, hd, b.w], [hw, hd, hw, -hd, b.d], [hw, -hd, -hw, -hd, b.w], [-hw, -hd, -hw, hd, b.d]];
		const split = b.shop ? 3.2 : 0, off = Math.floor(R() * 4) / 4;
		sides.forEach(([x0, z0, x1, z1, len], i) =>
		{
			const u = Math.max(1, Math.round(len / 3.4)) / 4;
			if (split) lower.quad(P(x0, 0, z0), P(x1, 0, z1), P(x1, Math.min(split, b.h), z1), P(x0, Math.min(split, b.h), z0), b.color, [off, 0, off + u, 1]);
			if (b.h > split + 0.1) upper.quad(P(x0, split, z0), P(x1, split, z1), P(x1, b.h, z1), P(x0, b.h, z0), b.color, [off, 0, off + u, Math.max(1, Math.round((b.h - split) / 3.2)) / 4]);
		});
		if (b.roof === 'hip')
		{
			const o = 0.6, rh = Math.min(b.w, b.d) * 0.3, A = [P(-hw - o, b.h, hd + o), P(hw + o, b.h, hd + o), P(hw + o, b.h, -hd - o), P(-hw - o, b.h, -hd - o)], k = b.d > b.w ? [P(0, b.h + rh, hd - hw), P(0, b.h + rh, hw - hd)] : [P(hd - hw, b.h + rh, 0), P(hw - hd, b.h + rh, 0)];
			if (b.d > b.w) props.quad(A[0], A[1], k[0], k[0], TILE).quad(A[1], A[2], k[1], k[0], TILE).quad(A[2], A[3], k[1], k[1], TILE).quad(A[3], A[0], k[0], k[1], TILE);
			else props.quad(A[0], A[1], k[1], k[0], TILE).quad(A[1], A[2], k[1], k[1], TILE).quad(A[2], A[3], k[0], k[1], TILE).quad(A[3], A[0], k[0], k[0], TILE);
			props.quad(A[3], A[2], A[1], A[0], 0xe8dcc8);
		}
		else
		{
			const box = (w, h, d, x, y, z, col) => { const p = P(x, y, z); props.box(w, h, d, p.x, p.y, p.z, col, b.r); };
			box(b.w + 0.3, 0.3, b.d + 0.3, 0, b.h + 0.1, 0, 0xcfc6b6); for (const k of [-1, 1]) { box(b.w + 0.3, 0.7, 0.25, 0, b.h + 0.5, k * hd, 0xe9e2d4); box(0.25, 0.7, b.d + 0.3, k * hw, b.h + 0.5, 0, 0xe9e2d4); }
			if (b.h > 9) box(2.6, 2.2, 2.6, hw * 0.4, b.h + 1.2, 0, 0xd8d0c0); else box(1.6, 1.1, 1.6, -hw * 0.4, b.h + 0.8, 0, 0x3c78b4);
			if (b.h > 9 && b.face) for (let f = 1; f * 3.2 < b.h - 2; ++f) box(b.w - 1.5, 0.9, 1.1, 0, f * 3.2 + 0.5, b.face * (hd + 0.5), 0xf7f4ec);
		}
		if (b.sign)
		{
			const t = canvas(512, 96, (g, w, h) => { g.fillStyle = b.sign === 'OFICINA' ? '#c8371e' : '#14506b'; g.fillRect(0, 0, w, h); g.fillStyle = '#fff'; g.font = '800 74px "Barlow Condensed", sans-serif-condensed, sans-serif'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText(b.sign, w / 2, h / 2 + 4); });
			const m = new T.Mesh(new T.PlaneGeometry(9, 1.7), new T.MeshLambertMaterial({ map: t, emissive: 0xffffff, emissiveMap: t, emissiveIntensity: 0.25 }));
			m.position.set(b.x, b.y + b.h + 1.1, b.z + b.face * (hd + 0.2)); if (b.face < 0) m.rotation.y = Math.PI; scene.add(m);
			props.box(9.3, 2, 0.2, b.x, b.y + b.h + 1.1, b.z + b.face * (hd + 0.05), 0x2c2f31);
		}
		if (b.church)
		{
			for (const k of [-1, 1]) { props.box(3.2, 14, 3.2, b.x + k * 5.6, b.y + 7, b.z + hd - 0.6, 0xfffaf0).add(new T.ConeGeometry(2.4, 3.4, 4), 0x2f7f86, M.at(b.x + k * 5.6, b.y + 15.7, b.z + hd - 0.6, 0, Math.PI / 4)); props.box(1.1, 1.9, 0.2, b.x + k * 5.6, b.y + 11.6, b.z + hd + 1, 0x33424a).box(3.5, 0.4, 3.5, b.x + k * 5.6, b.y + 9.6, b.z + hd - 0.6, 0xe0a63a); }
			props.box(2.4, 4, 0.3, b.x, b.y + 2, b.z + hd + 0.1, 0x7a4527).cyl(1.1, 1.1, 0.3, b.x, b.y + 6.6, b.z + hd + 0.1, 0x3a7ca5, 18, Math.PI / 2).box(0.25, 2, 0.25, b.x, b.y + 12, b.z + hd, 0xe0a63a).box(1.1, 0.25, 0.25, b.x, b.y + 12.3, b.z + hd, 0xe0a63a);
		}
	}
	const wall = (map, night) => { const m = new T.MeshLambertMaterial({ map, vertexColors: true, emissive: 0xffffff, emissiveMap: night, emissiveIntensity: 0 }); facadeMats.push(m); return m; };
	scene.add(M.mesh(upper.build(), wall(windows(false), windows(true)), true, true), M.mesh(lower.build(), wall(shops(false), shops(true)), true, true));

	// Square: fountain and benches
	const sq = { x: W.TOWN.x - 35, z: W.TOWN.z - 32.5 + 15 }, y = W.TOWN.h;
	props.cyl(3, 3.2, 0.7, sq.x, y + 0.35, sq.z, 0xd8cfbf, 20).cyl(2.6, 2.6, 0.1, sq.x, y + 0.72, sq.z, 0x46b5c4, 20).cyl(0.3, 0.5, 2, sq.x, y + 1.2, sq.z, 0xd8cfbf, 10).cyl(1.1, 0.4, 0.4, sq.x, y + 2.2, sq.z, 0xd8cfbf, 14);
	for (const [a, b] of [[-7, 0], [7, 0]]) props.box(0.6, 0.12, 2.4, sq.x + a, y + 0.5, sq.z + b, 0x8a5a36).box(0.5, 0.45, 0.2, sq.x + a, y + 0.22, sq.z + b - 0.8, 0x5c646a).box(0.5, 0.45, 0.2, sq.x + a, y + 0.22, sq.z + b + 0.8, 0x5c646a);
	// Beach umbrellas and kiosks
	const K = [0xff5a3c, 0xffd23f, 0x20a39e, 0xffffff, 0xe85a9b];
	for (let i = 0; i < 22; ++i)
	{
		const x = -70 + i * 12 + R() * 5, z = 654 + R() * 7, h = heightAt(x, z);
		if (Math.abs(x - 128) < 14) continue;
		props.cyl(0.04, 0.04, 2.3, x, h + 1.1, z, 0xf2f2f2, 6).add(new T.ConeGeometry(1.5, 0.6, 10), K[i % 5], M.at(x, h + 2.4, z));
		props.box(0.7, 0.08, 1.7, x + 1.4, h + 0.35, z, K[(i + 2) % 5]).box(0.7, 0.08, 0.8, x + 1.4, h + 0.55, z - 1.1, K[(i + 2) % 5], 0, -0.7);
	}
	for (const x of [-20, 95, 170]) { const h = heightAt(x, 646); props.box(5, 2.6, 4, x, h + 1.3, 646, 0xf4e3c1).box(5.1, 1, 0.3, x, h + 1.4, 648, 0x2d6f74).add(new T.ConeGeometry(4.6, 1.8, 4), 0xb98d4f, M.at(x, h + 3.4, 646, 0, Math.PI / 4)); }
	// Pier
	for (let i = 0; i < 14; ++i) { const z = 668 + i * 5; props.box(5, 0.25, 5, 225, 2.6, z, i % 2 ? 0x9b6f47 : 0xa77a50); for (const k of [-2.2, 2.2]) props.cyl(0.16, 0.16, 9, 225 + k, -1.6, z, 0x5e4630, 6).box(0.1, 0.9, 0.1, 225 + k, 3.1, z, 0x6e5238).box(0.08, 0.08, 5, 225 + k, 3.55, z, 0x6e5238); }

	// Lamps
	const post = new M.Builder().cyl(0.06, 0.1, 5.4, 0, 2.7, 0, 0x39444a, 8).box(0.08, 0.08, 1, 0, 5.4, 0.4, 0x39444a).build(), bulb = new M.Builder().box(0.3, 0.12, 0.6, 0, 5.34, 0.8).build();
	const posts = new T.InstancedMesh(post, M.propMat, W.lamps.length), bulbs = new T.InstancedMesh(bulb, M.lampMat, W.lamps.length), gp = [];
	W.lamps.forEach(([x, z], i) => { const m = M.at(x, W.TOWN.h, z, 0, i % 2 ? Math.PI / 4 : Math.PI * 1.25, 0); posts.setMatrixAt(i, m); bulbs.setMatrixAt(i, m); const p = new T.Vector3(0, 5.2, 0.8).applyMatrix4(m); gp.push(p.x, p.y, p.z); });
	posts.castShadow = true; scene.add(posts, bulbs);
	const gg = new T.BufferGeometry(); gg.setAttribute('position', new T.Float32BufferAttribute(gp, 3));
	const spot = canvas(64, 64, g => { const r = g.createRadialGradient(32, 32, 0, 32, 32, 32); r.addColorStop(0, 'rgba(255,225,160,1)'); r.addColorStop(0.25, 'rgba(255,200,110,.4)'); r.addColorStop(1, 'rgba(255,180,80,0)'); g.fillStyle = r; g.fillRect(0, 0, 64, 64); });
	glow = new T.Points(gg, new T.PointsMaterial({ map: spot, size: 7, transparent: true, blending: T.AdditiveBlending, depthWrite: false, fog: false })); scene.add(glow);
	pools = new T.InstancedMesh(new T.PlaneGeometry(17, 17).rotateX(-Math.PI / 2), new T.MeshBasicMaterial({ map: spot, transparent: true, blending: T.AdditiveBlending, depthWrite: false }), W.lamps.length);
	W.lamps.forEach((l, i) => pools.setMatrixAt(i, M.at(gp[i * 3], W.TOWN.h + 0.06, gp[i * 3 + 2]))); pools.renderOrder = 1; scene.add(pools);

	landmarks(props);
	for (const r of W.ramps)
	{
		const g = new M.Builder().box(r.w, 0.35, r.l, 0, 0, 0, 0xf2f2f2); for (let i = 0; i < 4; ++i) g.box(r.w * 0.98, 0.02, r.l / 9, 0, 0.18, -r.l / 2 + (i + 0.5) * r.l / 4, 0xff5a3c); for (const k of [-1, 1]) g.box(0.3, 2.6, 0.3, k * (r.w / 2 - 0.3), -1.4, r.l / 2 - 0.4, 0x4a5257);
		const m = M.mesh(g.build(), M.propMat, true, true); m.position.set(...r.pos); m.quaternion.set(...r.quat); scene.add(m);
	}
	scene.add(M.mesh(props.build(), M.propMat, true, true));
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
	const wind = m => { m.onBeforeCompile = s => { s.uniforms.uTime = uniforms.uTime; s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nuniform float uTime;').replace('#include <begin_vertex>', '#include <begin_vertex>\n#ifdef USE_INSTANCING\nfloat ph = instanceMatrix[3].x * 0.13 + instanceMatrix[3].z * 0.09; float bend = position.y * position.y * 0.0016; transformed.x += sin(uTime * 1.3 + ph + position.x * 0.4) * bend; transformed.z += cos(uTime * 1.1 + ph + position.z * 0.4) * bend;\n#endif'); }; return m; };
	const geos = M.treeGeometries(), mat = wind(new T.MeshLambertMaterial({ vertexColors: true, side: T.DoubleSide })), cells = new Map(), size = 170, c = new T.Color(), R = W.rng(8);
	for (const t of W.trees) { const k = `${Math.floor(t.x / size)},${Math.floor(t.z / size)},${t.type}`; if (!cells.has(k)) cells.set(k, []); cells.get(k).push(t); }
	for (const list of cells.values())
	{
		const m = new T.InstancedMesh(geos[list[0].type], mat, list.length); let cx = 0, cz = 0;
		list.forEach((t, i) => { m.setMatrixAt(i, M.at(t.x, t.y, t.z, 0, t.r, 0).scale(new T.Vector3(t.s, t.s, t.s))); const k = 0.82 + R() * 0.3; m.setColorAt(i, c.setRGB(k * (0.95 + R() * 0.2), k, k * 0.92)); cx += t.x / list.length; cz += t.z / list.length; });
		m.castShadow = true; m.computeBoundingSphere(); scene.add(m); treeCells.push({ m, x: cx, z: cz });
	}
	const b = new M.Builder(), v = (x, y, z) => new T.Vector3(x, y, z);
	for (let i = 0; i < 5; ++i) { const a = i * 1.3, r = 0.08 + i * 0.05, x = Math.cos(a) * r, z = Math.sin(a) * r, w = 0.05, t = v(x * 2.6, 0.26 + (i % 3) * 0.09, z * 2.6), l = v(x - w * Math.sin(a), -0.05, z + w * Math.cos(a)), r2 = v(x + w * Math.sin(a), -0.05, z - w * Math.cos(a)), k = i % 2 ? 0x9cc25a : 0x86b04e; b.quad(l, r2, t, t, k).quad(r2, l, t, t, k); }
	const gg = b.build(), n = gg.attributes.normal; for (let i = 0; i < n.count; ++i) n.setXYZ(i, 0, 1, 0);
	grass = new T.InstancedMesh(gg, wind(new T.MeshLambertMaterial({ vertexColors: true })), 2600); grass.frustumCulled = false; grass.receiveShadow = true; scene.add(grass);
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
		const h = heightAt(px, pz); if (h < 5) continue;
		const o = (Math.round(pz + HALF) * W.ROAD_TEX + Math.round(px + HALF)) * 4; if (W.roadTex[o + 1] < 175 || W.roadTex[o + 3] > 90 || W.normalAt(px, pz)[1] < 0.84) continue;
		const g = (0.8 + r * 0.9) * smooth(R0, R0 * 0.6, d); q.setFromEuler(e.set(0, r2 * 6.28, 0)); grass.setMatrixAt(k++, m.compose(p.set(px, h, pz), q, sc.set(g, g * 0.8, g)));
	}
	grass.count = k; grass.instanceMatrix.needsUpdate = true;
}

const C = h => new T.Color(h);
const PAL = [	// sun elevation, zenith, horizon, sun colour, sun power, ambient power
	[-0.25, C(0x07142b), C(0x1b3350), C(0x9db8ff), 1.3, 2.2], [-0.06, C(0x1f3560), C(0xb5665a), C(0xff9a62), 0.9, 2.0],
	[0.1, C(0x3f7fb8), C(0xffc08a), C(0xffb070), 2.4, 1.9], [0.35, C(0x2f86d0), C(0xbfe2f0), C(0xfff0d2), 3.0, 2.2], [1, C(0x1f78cf), C(0xbde6f5), C(0xfff6e4), 3.2, 2.3]];
export const env = { hour: 9, night: 0 };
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
	lightDir.copy(y > -0.03 ? d : moonDir.set(-d.x, Math.max(0.35, -d.y), -d.z)); lightDir.y = Math.max(lightDir.y, 0.16); lightDir.normalize();
	hemi.intensity = lerp(A[5], B[5], t); hemi.color.copy(u.uTop.value).lerp(u.uHorizon.value, 0.5).lerp(C(0xffffff), 0.35); hemi.groundColor.copy(u.uHorizon.value).multiply(C(0xcdbfa0));
	scene.fog.color.copy(u.uHorizon.value);
	facadeMats.forEach(m => m.emissiveIntensity = env.night * 1.1); M.lampMat.emissiveIntensity = env.night * 2; glow.material.opacity = env.night; glow.visible = pools.visible = env.night > 0.02; pools.material.opacity = env.night * 0.55;
	M.headMat.emissiveIntensity = 0.15 + env.night * 2.4; M.tailMat.emissiveIntensity = 0.15 + env.night;
	beam.children.forEach(m => m.material.opacity = env.night * 0.13); beam.visible = env.night > 0.02;
}

export const quality = { trees: 480, grass: true, lod: 1, shadow: 1024 };
let tick = 0;
export function update(dt, focus, camera)
{
	uniforms.uTime.value += dt;
	sky.position.copy(camera.position); water.position.set(Math.round(camera.position.x / 100) * 100, 0, Math.round(camera.position.z / 100) * 100);
	spinning.forEach(m => m.rotation.z += dt * 0.9); beam.rotation.y += dt * 0.6;
	const R = 58, texel = 2 * R / sun.shadow.mapSize.x;		// Follow the player in whole shadow texels to avoid shimmering
	lookM.lookAt(lightDir, zero, upV); inv.copy(lookM).invert(); snap.copy(focus).applyMatrix4(inv); snap.x = Math.round(snap.x / texel) * texel; snap.y = Math.round(snap.y / texel) * texel; snap.applyMatrix4(lookM);
	sun.target.position.copy(snap); sun.position.copy(snap).addScaledVector(lightDir, 160); sun.target.updateMatrixWorld();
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
	sun.castShadow = true; const s = sun.shadow; s.mapSize.set(quality.shadow, quality.shadow); Object.assign(s.camera, { left: -58, right: 58, top: 58, bottom: -58, near: 1, far: 330 }); s.bias = -0.0006; s.normalBias = 0.06;
	scene.add(sun, sun.target, hemi);
	textures(); terrain(); skyAndSea(); town(); vegetation(); setTime(9);
}
