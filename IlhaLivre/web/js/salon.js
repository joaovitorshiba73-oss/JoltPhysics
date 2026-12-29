// The garage: every car on a dark mirror, in front of a sun in its own colour. Swipe from one to the next.
import * as T from 'three';
import { SPECS } from './specs.js';
import { lampMats } from './cars.js';
import { carGround } from './models.js';
import * as Studio from './studio.js';

const $ = id => document.getElementById(id), clamp = (v, a, b) => Math.max(a, Math.min(b, v)), hex = c => `#${c.toString(16).padStart(6, '0')}`;
export let open = false;
let o, scene, stage, camera, cube, sun, floor, list = [], at = 0, goal = 0, was = -1, grow = 0, drag = null, taken = new Set(), blobs, thumbs = {}, next = 0, clock = 0; const names = new Map(), tone = new T.Color(), want = new T.Color(), low = new T.Color();

function build(renderer)
{
	scene = new T.Scene(); scene.background = new T.Color(0x090b0f); stage = new T.Group(); scene.add(stage); camera = new T.PerspectiveCamera(27, 2, 0.1, 80);
	const uv = 'varying vec2 vUv; void main() { vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }';
	sun = new T.Mesh(new T.PlaneGeometry(1, 1), new T.ShaderMaterial({ transparent: true, depthWrite: false, uniforms: { a: { value: tone }, b: { value: low } }, vertexShader: uv, fragmentShader: 'varying vec2 vUv; uniform vec3 a, b; void main() { vec2 p = vUv * 2.0 - 1.0; float r = length(p) * 1.9, e = fwidth(r), disc = 1.0 - smoothstep(1.0 - e, 1.0 + e, r), glow = 0.34 * exp(-max(0.0, r - 1.0) * 4.2) * smoothstep(1.9, 1.3, r); vec3 c = mix(b, a, smoothstep(-0.42, 0.42, p.y)); gl_FragColor = vec4(c, max(disc, glow)); \n#include <colorspace_fragment>\n }' })); sun.position.set(0, 1.75, -9); sun.renderOrder = -2; stage.add(sun);
	floor = new T.Mesh(new T.PlaneGeometry(60, 40).rotateX(-Math.PI / 2), new T.ShaderMaterial({ transparent: true, uniforms: { a: { value: tone } }, vertexShader: 'varying vec3 vP; void main() { vP = position; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }', fragmentShader: 'varying vec3 vP; uniform vec3 a; void main() { float d = length(vP.xz * vec2(0.45, 1.0)); vec3 c = vec3(0.006, 0.008, 0.012) + a * 0.05 * exp(-d * 0.35); gl_FragColor = vec4(c, mix(0.7, 0.93, smoothstep(0.5, 7.0, vP.z + 3.0))); \n#include <colorspace_fragment>\n }' })); floor.renderOrder = -1; scene.add(floor);
	const key = new T.SpotLight(0xfff4e6, 420, 30, 0.5, 0.8, 2); key.position.set(3, 8, 6); const rim = new T.SpotLight(0xffffff, 300, 30, 0.7, 0.9, 2); rim.position.set(-5, 5, -5); rim.color = tone; const fill = new T.DirectionalLight(0xbfd6ff, 0.5); fill.position.set(-4, 3, 8); scene.add(key, key.target, rim, rim.target, fill);
	const box = new T.Scene(); box.background = new T.Color(0x0b0d11); const panel = (w, h, x, y, z, r, g, b) => { const m = new T.Mesh(new T.PlaneGeometry(w, h), new T.MeshBasicMaterial({ color: new T.Color(r, g, b), side: T.DoubleSide })); m.position.set(x, y, z); m.lookAt(0, 0.5, 0); box.add(m); };
	panel(10, 2.4, 0, 8, 1, 4.6, 4.7, 5); panel(1.2, 8, -8, 4, 5, 3, 3, 3.2); panel(1.2, 8, 8, 4, 5, 2.2, 2.2, 2.4); panel(12, 5, 0, 2, -11, 1.8, 1.1, 0.8); panel(12, 0.7, 0, 1.6, 11, 1.3, 1.3, 1.4);
	const pm = new T.PMREMGenerator(renderer); scene.environment = pm.fromScene(box, 0, 0.1, 100).texture; pm.dispose(); scene.environmentIntensity = 0.85; cube = new T.WebGLCubeRenderTarget(256, { type: T.HalfFloatType, generateMipmaps: true, minFilter: T.LinearMipmapLinearFilter }); new T.CubeCamera(0.1, 100, cube).update(renderer, box);
	const c = document.createElement('canvas'); c.width = c.height = 128; const g = c.getContext('2d'), q = g.createRadialGradient(64, 64, 8, 64, 64, 64); q.addColorStop(0, '#000e'); q.addColorStop(0.6, '#000a'); q.addColorStop(1, '#0000'); g.fillStyle = q; g.fillRect(0, 0, 128, 128); const m = new T.MeshBasicMaterial({ map: new T.CanvasTexture(c), transparent: true, depthWrite: false });
	blobs = [0, 1, 2, 3].map(() => { const b = new T.Mesh(new T.PlaneGeometry(1, 1).rotateX(-Math.PI / 2), m); b.position.y = 0.004; scene.add(b); return b; });
}
// The name of a car in letters as wide as the car itself
function nameOf(type)
{
	if (names.has(type)) return names.get(type); const c = document.createElement('canvas'), g = c.getContext('2d'), t = SPECS[type].name.toUpperCase(), font = '800 230px "Barlow Condensed","Roboto Condensed",sans-serif'; g.font = font; c.width = Math.ceil(g.measureText(t).width) + 24; c.height = 210; g.font = font; g.fillStyle = '#fff'; g.textBaseline = 'alphabetic'; g.fillText(t, 12, 186);
	const map = new T.CanvasTexture(c); map.colorSpace = T.SRGBColorSpace; map.anisotropy = 4; const m = new T.Mesh(new T.PlaneGeometry(c.width / c.height, 1), new T.MeshBasicMaterial({ map, transparent: true, depthWrite: false, toneMapped: false })); m.wide = c.width / c.height; m.position.z = -5; m.visible = false; stage.add(m); names.set(type, m); return m;
}

// deps: list(), current() type, colorOf(type), bring(type), done(), play(name)
export function init(deps)
{
	o = deps; const pad = $('garage');
	pad.addEventListener('pointerdown', e => { if (e.target.closest('button,#thumbs')) return; drag = { id: e.pointerId, x: e.clientX, from: goal, v: 0, t: performance.now(), far: 0 }; try { pad.setPointerCapture(e.pointerId); } catch { /* the pointer is already gone */ } });
	pad.addEventListener('pointermove', e => { if (drag?.id !== e.pointerId) return; const dx = (e.clientX - drag.x) / innerWidth * 1.9, now = performance.now(); drag.v = (drag.from - dx - goal) / Math.max(4, now - drag.t); drag.t = now; goal = drag.from - dx; drag.far = Math.max(drag.far, Math.abs(e.clientX - drag.x)); });
	const up = e => { if (drag?.id !== e.pointerId) return; const d = drag; drag = null; if (d.far < 8) { const side = e.clientX / innerWidth; if (side < 0.24) step(-1); else if (side > 0.76) step(1); return; } let n = Math.round(goal + clamp(d.v * 140, -0.6, 0.6)); if (n === d.from && d.far > 40) n += Math.sign(goal - d.from); goal = n; }; pad.addEventListener('pointerup', up); pad.addEventListener('pointercancel', up);
	pad.addEventListener('wheel', e => { if (Math.abs(e.deltaY) + Math.abs(e.deltaX) > 20 && Math.abs(at - goal) < 0.3) step(Math.sign(e.deltaY + e.deltaX)); }, { passive: true }); addEventListener('keydown', e => { if (!open) return; if (e.code === 'ArrowRight' || e.code === 'KeyD') step(1); if (e.code === 'ArrowLeft' || e.code === 'KeyA') step(-1); if (e.code === 'Enter' && e.target === document.body) $('driveIt').click(); });
	$('carPrev').onclick = () => step(-1); $('carNext').onclick = () => step(1); $('driveIt').onclick = () => { const v = list[index()]; close(); o.done(); if (o.current() !== v.type) o.bring(v.type); }; $('tuneIt').onclick = () => { const v = list[index()], r = o.renderer(); close(); Studio.enter(r, v); }; $('sheetIt').onclick = () => { const v = list[index()], r = o.renderer(), all = list; close(); Studio.openSheet(r, all, v, 'garage'); }; $('closeCars').onclick = goBack;
}
const mod = (a, n) => ((a % n) + n) % n, index = () => mod(Math.round(goal), list.length);
function step(k) { goal = Math.round(goal) + k; o.play('tick'); }
export function goBack() { close(); o.done(); }
export function enter(renderer, cars, type)
{
	if (!scene) build(renderer); list = cars; at = goal = Math.max(0, cars.findIndex(v => v.type === type)); was = -1; grow = 0; next = 0; Studio.keep(renderer); Studio.light(cube); open = true; tone.set(o.colorOf(list[index()].type)); $('garage').hidden = false; strip();
}
function close() { for (const v of taken) Studio.drop(v); taken.clear(); Studio.restore(o.renderer()); open = false; $('garage').hidden = true; }
function strip()
{
	const box = $('thumbs'); box.textContent = ''; list.forEach((v, i) => { const b = document.createElement('button'), p = document.createElement(thumbs[v.type] ? 'img' : 'i'); b.ariaLabel = SPECS[v.type].name; b.style.setProperty('--c', hex(o.colorOf(v.type))); if (thumbs[v.type]) { p.src = thumbs[v.type]; p.alt = ''; } b.append(p); b.onclick = () => { const n = list.length; let d = i - mod(goal, n); if (d > n / 2) d -= n; if (d < -n / 2) d += n; goal = Math.round(goal + d); o.play('tick'); }; box.append(b); });
}
function write()
{
	const v = list[was], s = SPECS[v.type], mine = o.current() === v.type; $('carName').textContent = s.name; $('carAbout').textContent = s.about; $('carCount').textContent = `${was + 1} / ${list.length}`; $('driveIt').textContent = mine ? 'Continuar com este' : 'Dirigir este'; $('tuneIt').hidden = v.type === 'moto';
	const f = Studio.factsOf(v.type), b = $('carFacts'); b.textContent = ''; for (const [k, t] of f) { const d = document.createElement('div'), n = document.createElement('b'), l = document.createElement('span'); n.textContent = t; l.textContent = k; d.append(n, l); b.append(d); }
	const m = $('carMeters'); if (!m.children.length) for (const [k] of Studio.scoresOf(v.type)) { const d = document.createElement('div'), l = document.createElement('span'), t = document.createElement('i'), e = document.createElement('b'); l.textContent = k; t.append(e); d.append(l, t); m.append(d); } Studio.scoresOf(v.type).forEach(([, k], i) => { m.children[i].querySelector('b').style.transform = `scaleX(${k})`; });
	[...$('thumbs').children].forEach((b, i) => { b.classList.toggle('on', i === was); if (i === was) b.parentNode.scrollTo({ left: b.offsetLeft - b.parentNode.clientWidth / 2 + b.offsetWidth / 2, behavior: 'smooth' }); }); $('garage').style.setProperty('--c', hex(shine(o.colorOf(v.type)).getHex()));
}
// A colour that still shows on black
function shine(c) { const h = {}, q = want.set(c); q.getHSL(h, T.SRGBColorSpace); return q.setHSL(h.s < 0.12 ? 0.045 : h.h, h.s < 0.12 ? 0.95 : Math.max(0.62, h.s), clamp(h.l, 0.5, 0.62), T.SRGBColorSpace); }
function place(v, d, turn)
{
	const m = v.mesh, k = Math.abs(d); if (!taken.has(v)) { Studio.lift(v); taken.add(v); stage.add(m); } m.visible = true; m.position.set(d * 5.4, -carGround(v.type), -(k ** 1.3) * 3.2); m.rotation.set(0, -0.72 + d * 0.55 + turn, 0); m.detail?.(k < 0.5 ? 3 : 40); m.sync?.();
}
export function frame(dt, renderer)
{
	clock += dt; at += (goal - at) * (1 - Math.exp(-dt * (drag ? 22 : 8))); grow = Math.min(1, grow + dt * 1.7); if (index() !== was) { was = index(); write(); } const el = renderer.domElement, w = el.clientWidth || innerWidth, h = el.clientHeight || innerHeight, n = list.length, base = Math.round(at), calm = 1 - Math.min(1, Math.abs(at - goal) * 3);
	for (const l of lampMats) l.emissiveIntensity = 1.1; const near = [], hold = new Set(); for (let i = -2; i <= 2; ++i) { const d = base + i - at; if (Math.abs(d) > 1.55) continue; const v = list[mod(base + i, n)]; if (hold.has(v)) continue; hold.add(v); near.push([v, d]); } for (const v of [...taken]) if (!hold.has(v)) { Studio.drop(v); taken.delete(v); }
	blobs.forEach(b => { b.visible = false; }); near.forEach(([v, d], i) => { place(v, d, Math.sin(clock * 0.35) * 0.28 * calm * (Math.abs(d) < 0.5 ? 1 : 0)); const b = blobs[i], s = SPECS[v.type].box; if (!b) return; b.visible = true; b.position.x = v.mesh.position.x; b.position.z = v.mesh.position.z; b.rotation.y = v.mesh.rotation.y; b.scale.set((v.type === 'moto' ? 0.9 : s.w) * 1.5, 1, s.l * 1.28); });
	const aspect = w / h; for (const m of names.values()) m.visible = false; for (const [v, d] of near) { const m = nameOf(v.type), size = Math.min(2.15, 7.6 * Math.min(1, aspect / 1.9) / m.wide); m.visible = true; m.scale.setScalar(size); m.position.set(d * 13, 2.74 + size * 0.06, -5); m.material.opacity = clamp(1 - Math.abs(d) * 1.4, 0, 1); }
	tone.lerp(shine(o.colorOf(list[was].type)), 1 - Math.exp(-dt * 5)); low.copy(tone).multiplyScalar(0.55).offsetHSL(-0.045, 0.05, 0); const pop = 1 - (1 - grow) ** 3; sun.scale.setScalar(12.6 * (0.86 + 0.14 * pop) * (1 + 0.05 * Math.min(1, Math.abs(at - goal))));
	camera.aspect = aspect; const back = 10.6 * Math.max(1, 1.75 / aspect); camera.position.set(0, 1.45, back); camera.lookAt(0, 1.12, 0); camera.setViewOffset(w, h, 0, h * 0.075, w, h); camera.updateProjectionMatrix();
	// The mirror: the same stage upside down first, then the floor over it as dark glass
	renderer.setRenderTarget(null); const auto = renderer.autoClear; renderer.autoClear = false; renderer.clear(); floor.visible = false; const seen = [...names.values()].filter(m => m.visible); seen.forEach(m => { m.visible = false; }); blobs.forEach(b => { b.on = b.visible; b.visible = false; }); stage.scale.y = -1; renderer.render(scene, camera); renderer.clearDepth(); stage.scale.y = 1; floor.visible = true; seen.forEach(m => { m.visible = true; }); blobs.forEach(b => { b.visible = b.on; }); const bg = scene.background; scene.background = null; renderer.render(scene, camera); scene.background = bg; renderer.autoClear = auto;
	if (clock > 0.4 && next < n && !drag && calm > 0.95) photo(renderer, list[next++]);
}
// Pictures for the strip, one in each frame
let shot, film;
function photo(renderer, v)
{
	if (thumbs[v.type] && thumbs[v.type].paint === o.colorOf(v.type)) return; shot ??= new T.WebGLRenderTarget(192, 96, { samples: 4 }); film ??= new T.PerspectiveCamera(16, 2, 0.1, 40); const mine = taken.has(v), m = v.mesh, p = m.position.clone(), q = m.quaternion.clone(); if (!mine) { Studio.lift(v); stage.add(m); } const hide = [...stage.children].filter(c => c !== m && c.visible); hide.forEach(c => { c.visible = false; }); floor.visible = false; blobs.forEach(b => { b.visible = false; });
	m.position.set(0, -carGround(v.type), 0); m.rotation.set(0, -1.05, 0); m.visible = true; m.detail?.(20); m.sync?.(); film.position.set(0, 1.6, v.type === 'moto' ? 8 : 12.6); film.lookAt(0, 0.62, 0); const bg = scene.background, color = renderer.getClearColor(new T.Color()), alpha = renderer.getClearAlpha(); scene.background = null; renderer.setClearColor(0, 0); renderer.setRenderTarget(shot); renderer.clear(); renderer.render(scene, film); const px = new Uint8Array(192 * 96 * 4); renderer.readRenderTargetPixels(shot, 0, 0, 192, 96, px); renderer.setRenderTarget(null); renderer.setClearColor(color, alpha); scene.background = bg;
	const c = document.createElement('canvas'); c.width = 192; c.height = 96; const g = c.getContext('2d'), im = g.createImageData(192, 96); for (let y = 0; y < 96; ++y) for (let x = 0; x < 192; ++x) { const i = ((95 - y) * 192 + x) * 4, j = (y * 192 + x) * 4; for (let k = 0; k < 3; ++k) im.data[j + k] = 255 * Math.min(1, px[i + k] / 255 * 1.35) ** 0.4545; im.data[j + 3] = px[i + 3]; } g.putImageData(im, 0, 0); thumbs[v.type] = Object.assign(new String(c.toDataURL()), { paint: o.colorOf(v.type) });
	hide.forEach(x => { x.visible = true; }); floor.visible = true; if (mine) { m.position.copy(p); m.quaternion.copy(q); } else Studio.drop(v); const b = $('thumbs').children[list.indexOf(v)], e = document.createElement('img'); e.src = thumbs[v.type]; e.alt = ''; b.replaceChildren(e);
}
