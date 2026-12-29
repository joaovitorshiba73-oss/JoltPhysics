// Falling rain: thin streaks in a box that travels with the camera. The shader moves every streak and wraps it around inside the box,
// so drops stay put in the world while the camera drives through them.
import * as T from 'three';
import { uniforms } from './scene.js';

export const COUNT = 9000; const BOX = [26, 15, 26];
const u = { uSpeed: { value: new T.Vector3() }, uDrift: { value: new T.Vector3() }, uPixel: { value: 0.002 }, uSun: uniforms.uSun, uSunColor: uniforms.uSunColor, uHorizon: uniforms.uHorizon, uTop: uniforms.uTop };
const wind = new T.Vector3(0.9, -9.5, 0.5), target = new T.Vector3(), speed = new T.Vector3(); let geo; export let mesh;

export function init(scene)
{
	const seed = new Float32Array(COUNT * 4); let s = 77; const R = () => (s = (s * 16807) % 2147483647) / 2147483647; for (let i = 0; i < seed.length; ++i) seed[i] = R();
	geo = new T.InstancedBufferGeometry(); geo.setAttribute('position', new T.Float32BufferAttribute([-1, 0, 0, 1, 0, 0, 1, 1, 0, -1, 1, 0], 3)); geo.setIndex([0, 1, 2, 0, 2, 3]); geo.setAttribute('aSeed', new T.InstancedBufferAttribute(seed, 4));
	mesh = new T.Mesh(geo, new T.ShaderMaterial({ uniforms: u, transparent: true, depthWrite: false, side: T.DoubleSide,
		vertexShader: `attribute vec4 aSeed; uniform vec3 uDrift, uSpeed; uniform float uPixel; varying float vA, vT; varying vec3 vW; const vec3 B = vec3(${BOX.map(v => v.toFixed(1)).join()});
			void main() {
				vec3 p = mod(aSeed.xyz * B + uDrift - cameraPosition, B) - B * 0.5 + cameraPosition;
				vec4 c = viewMatrix * vec4(p, 1.0); vec3 dir = mat3(viewMatrix) * uSpeed; float dist = max(-c.z, 0.05), len = 0.026 + 0.012 * aSeed.w;		// Drawn along its motion as seen from the vehicle, like in a photo
				vec4 e = c + vec4(dir * len, 0.0); vec2 d = e.xy / max(-e.z, 0.05) - c.xy / dist; d = length(d) > 1e-5 ? normalize(d) : vec2(0.0, 1.0); float w = max(0.0016, dist * uPixel * 0.55);
				vec4 q = mix(c, e, position.y); q.xy += vec2(-d.y, d.x) * position.x * w; vT = position.y; vW = p;
				vA = min(1.0, 0.0016 / w * 2.4) * smoothstep(0.7, 2.2, dist) * smoothstep(13.0, 8.0, dist) * (0.5 + 0.5 * aSeed.w); gl_Position = -c.z < 0.35 || -e.z < 0.35 ? vec4(2.0, 2.0, 2.0, 1.0) : projectionMatrix * q;
			}`,
		fragmentShader: `varying float vA, vT; varying vec3 vW; uniform vec3 uSun, uSunColor, uHorizon, uTop;
			void main() {
				float s = max(dot(normalize(vW - cameraPosition), uSun), 0.0); vec3 c = mix(uHorizon, uTop, 0.5) * 0.9 + uSunColor * (0.12 + 1.3 * pow(s, 8.0)) + 0.02;
				gl_FragColor = vec4(c, vA * 0.5 * smoothstep(0.0, 0.3, vT) * smoothstep(1.0, 0.7, vT));
				#include <tonemapping_fragment>
				#include <colorspace_fragment>
			}` }));
	mesh.frustumCulled = false; mesh.renderOrder = 6; scene.add(mesh);
}
// velocity: of whatever the camera follows
export function update(dt, camera, height, velocity, share)
{
	mesh.visible = share > 0; if (!mesh.visible) return; geo.instanceCount = Math.round(COUNT * share);
	const d = u.uDrift.value.addScaledVector(wind, dt); d.y %= BOX[1]; d.x %= BOX[0]; d.z %= BOX[2]; target.set(...velocity); speed.lerp(target, 1 - Math.exp(-dt * 8)); u.uSpeed.value.copy(wind).sub(speed); u.uPixel.value = 2 * Math.tan(camera.fov * Math.PI / 360) / camera.zoom / height;
}
