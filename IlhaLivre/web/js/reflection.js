// Planar reflection of the road: the scene is drawn once more by a camera mirrored below the ground.
// Puddles read the image as it is, damp asphalt reads a blurred copy (see the ground shader in scene.js).
import * as T from 'three';
import { groundAt, heightAt, roadTex, ROAD_TEX, HALF } from './world.js';
import { scene, uniforms, mirrorHidden, skyFor } from './scene.js';
import { blit } from './post.js';

const cam = new T.PerspectiveCamera(), plane = new T.Vector4(0, 1, 0, 0), wanted = new T.Vector4(), up = new T.Vector3(), view = new T.Plane(), clip = new T.Vector4(), q = new T.Vector4(), look = new T.Vector3(), blank = new T.DataTexture(new Uint8Array(4), 1, 1);
let sharp, soft, spare, tick = 0, fresh = true, size = '';
blank.needsUpdate = true; uniforms.uPlanar.value = uniforms.uPlanarSoft.value = blank;
export const settings = { scale: 0, every: 1, reach: 260 };

const softMat = blit({ tMap: { value: null }, uDir: { value: new T.Vector2() } }, `varying vec2 vUv; uniform sampler2D tMap; uniform vec2 uDir;
	void main() { vec3 c = min(texture2D(tMap, vUv).rgb, vec3(6.0)) * 0.227; for (int i = 0; i < 2; ++i) { float o = i == 0 ? 1.385 : 3.231, w = i == 0 ? 0.316 : 0.0703; c += (min(texture2D(tMap, vUv + uDir * o).rgb, vec3(6.0)) + min(texture2D(tMap, vUv - uDir * o).rgb, vec3(6.0))) * w; } gl_FragColor = vec4(c, 1.0); }`);

function resize(w, h)
{
	const k = `${w}x${h}`; if (k === size) return; size = k; dispose(); size = k;
	const make = (a, b, depth) => new T.WebGLRenderTarget(Math.max(1, a | 0), Math.max(1, b | 0), { type: T.HalfFloatType, depthBuffer: depth });
	sharp = make(w, h, true); soft = make(w / 3, h / 3, false); spare = make(w / 3, h / 3, false);
}
export function dispose() { for (const t of [sharp, soft, spare]) t?.dispose(); sharp = soft = spare = null; size = ''; uniforms.uPlanarOn.value = 0; uniforms.uPlanar.value = uniforms.uPlanarSoft.value = blank; }

const roadNear = (x, z) => { const i = Math.round(x + HALF), j = Math.round(z + HALF); if (i < 0 || j < 0 || i >= ROAD_TEX || j >= ROAD_TEX) return false; const o = (j * ROAD_TEX + i) * 4; return roadTex[o + 1] < 200 || roadTex[o + 3] > 210; };

// The road rises and falls, so the mirror is the tangent plane of the ground around the focus
function fitPlane(focus)
{
	const s = 5, x = focus.x, z = focus.z, a = heightAt(x + s, z) - heightAt(x - s, z), b = heightAt(x, z + s) - heightAt(x, z - s), h = (heightAt(x + s, z) + heightAt(x - s, z) + heightAt(x, z + s) + heightAt(x, z - s)) / 4;
	up.set(-a / (2 * s), 1, -b / (2 * s)).normalize(); if (up.y > 0.9995) up.set(0, 1, 0);
	wanted.set(up.x, up.y, up.z, -(up.x * x + up.y * h + up.z * z));
	if (fresh || Math.abs(plane.dot(q.set(x, h, z, 1))) > 3) plane.copy(wanted); else plane.lerp(wanted, 0.25);
	const l = Math.hypot(plane.x, plane.y, plane.z); plane.multiplyScalar(1 / l); fresh = false;
}

export function update(renderer, camera, focus, sky)
{
	const u = uniforms, on = settings.scale > 0 && [0, 14, 30, 48].some(d => { camera.getWorldDirection(look); return roadNear(focus.x + look.x * d, focus.z + look.z * d); }) && focus.y - groundAt(focus.x, focus.z) < 12;
	if (!on) { u.uPlanarOn.value = 0; fresh = true; return; }
	if (!fresh && tick++ % settings.every) return;
	fitPlane(focus); const n = up.set(plane.x, plane.y, plane.z), above = camera.position.dot(n) + plane.w; if (above < 0.05) { u.uPlanarOn.value = 0; return; }
	const s = renderer.getDrawingBufferSize(new T.Vector2()); resize(Math.round(s.x * settings.scale), Math.round(s.y * settings.scale));
	// Mirror position, target and up vector
	cam.position.copy(camera.position).addScaledVector(n, -2 * above); camera.getWorldDirection(look); look.addScaledVector(n, -2 * look.dot(n)); cam.up.set(0, 1, 0).applyQuaternion(camera.quaternion); cam.up.addScaledVector(n, -2 * cam.up.dot(n)).negate(); cam.lookAt(look.add(cam.position));
	cam.fov = camera.fov; cam.aspect = camera.aspect; cam.near = camera.near; cam.far = settings.reach; cam.updateProjectionMatrix(); cam.updateMatrixWorld();
	const P = cam.projectionMatrix, e = P.elements;
	u.uPlanarM.value.set(0.5, 0, 0, 0.5, 0, 0.5, 0, 0.5, 0, 0, 0.5, 0.5, 0, 0, 0, 1).multiply(P).multiply(cam.matrixWorldInverse);
	// Tilts the near plane onto the ground, so that nothing below it shows (Lengyel, oblique view frustum)
	view.normal.copy(n); view.constant = plane.w - 0.02; view.applyMatrix4(cam.matrixWorldInverse); clip.set(view.normal.x, view.normal.y, view.normal.z, view.constant);
	q.set((Math.sign(clip.x) + e[8]) / e[0], (Math.sign(clip.y) + e[9]) / e[5], -1, (1 + e[10]) / e[14]); clip.multiplyScalar(2 / clip.dot(q)); e[2] = clip.x; e[6] = clip.y; e[10] = clip.z + 1 - 0.003; e[14] = clip.w; cam.projectionMatrixInverse.copy(P).invert();

	const hidden = mirrorHidden(), seen = hidden.map(o => o.visible), auto = renderer.shadowMap.autoUpdate, was = renderer.getRenderTarget(); hidden.forEach(o => o.visible = false);
	u.uPlanarOn.value = 0; u.uPlanar.value = u.uPlanarSoft.value = blank; renderer.shadowMap.autoUpdate = false; const back = skyFor(cam.position, settings.reach / 1900 * 0.9);
	renderer.setRenderTarget(sharp); renderer.clear(); renderer.render(scene, cam); back(); hidden.forEach((o, i) => o.visible = seen[i]);
	// Wet asphalt smears reflections mostly up and down
	const m = softMat.material.uniforms, blur = (a, b, x, y) => { m.tMap.value = a.texture; m.uDir.value.set(x / b.width, y / b.height); softMat.run(renderer, b); };
	blur(sharp, spare, 0, 1.5); blur(spare, soft, 1.4, 0); blur(soft, spare, 0, 3.5); blur(spare, soft, 2, 1.5);
	renderer.setRenderTarget(was); renderer.shadowMap.autoUpdate = auto; u.uPlanar.value = sharp.texture; u.uPlanarSoft.value = soft.texture; u.uPlane.value.copy(plane); u.uPlanarOn.value = 1;
}
export const debug = () => ({ on: uniforms.uPlanarOn.value, size, plane: plane.toArray() });
