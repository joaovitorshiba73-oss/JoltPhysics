// The workshop: the car stands alone in a dark hall, parts are tried on by touching a card and paid for afterwards.
import * as T from 'three';
import { SPECS } from './specs.js';
import { mirror } from './materials.js';
import { RIMS } from './bodykit.js';
import { shapeOf, lampMats } from './cars.js';
import { carGround, headMat, tailMat } from './models.js';

const $ = id => document.getElementById(id), cash = v => `R$ ${Math.round(v).toLocaleString('pt-BR')}`, hex = c => `#${c.toString(16).padStart(6, '0')}`;
export const COLORS = [['Branco', 0xf4f4f4], ['Laranja', 0xf28c28], ['Amarelo', 0xffd23f], ['Vermelho', 0xc8371e], ['Vinho', 0x5a1220], ['Rosa', 0xe85a9b], ['Roxo', 0x5b2f91], ['Azul', 0x2b59c3], ['Azul claro', 0x79c2d0], ['Verde', 0x1f8a5b], ['Oliva', 0x4d5a35], ['Areia', 0xb99b6b], ['Prata', 0xa9b0b5], ['Grafite', 0x43484d], ['Preto', 0x15171a]];
const LAMPS = [['De fábrica', 0], ['Verde', 0x35ff5a], ['Azul gelo', 0x7fc8ff], ['Amarela', 0xffd21f], ['Vermelha', 0xff3a2a], ['Roxa', 0xb45cff]];
// Outlines for the cards, 64 by 40
const CAR = 'M4 28h5a6 6 0 0 1 12 0h22a6 6 0 0 1 12 0h5v-7l-9-3-11-8H23l-9 8-10 3Z', ICON = {
	kit: `<path d="${CAR}"/><path d="M2 31h6M22 31h20M56 31h6M52 12V6m-6 0h15"/>`, fender: '<path d="M4 32a18 18 0 0 1 36 0M10 32a12 12 0 0 1 24 0M40 32h18M8 18l4 3M22 9v5M36 18l-4 3"/>', front: '<path d="M8 10h48l4 14-6 8H10l-6-8ZM2 36h60M16 24h32M12 16h6M46 16h6"/>', side: `<path d="${CAR}" opacity=".45"/><path d="M20 34h24l3-4H18Z"/>`,
	rear: '<path d="M8 8h48l4 12-4 8H8l-4-8ZM14 28l-4 8M24 28l-2 8M32 28v8M40 28l2 8M50 28l4 8"/>', wing: '<path d="M8 12c16-5 32-5 48 0l-2 5c-14-4-30-4-44 0ZM8 6v15M56 6v15M22 15l3 17M42 15l-3 17M14 34h36"/>', wheel: '<circle cx="32" cy="20" r="17"/><circle cx="32" cy="20" r="12"/><path d="M32 17V8M35 19l8-3M34 23l5 7M30 23l-5 7M29 19l-8-3"/>', rim: '<circle cx="32" cy="20" r="17"/><circle cx="32" cy="20" r="11" stroke-width="5"/>',
	low: `<path d="${CAR}"/><path d="M32 1v7m-4-4 4 4 4-4"/>`, lamp: '<path d="M34 8c-14 0-20 5-20 12s6 12 20 12c5-7 5-17 0-24ZM42 12h14M43 20h15M42 28h14"/>', art: `<path d="${CAR}"/><path d="M26 28l8-18M33 28l8-18"/>`, ink: '<path d="M32 4c8 10 12 15 12 21a12 12 0 0 1-24 0c0-6 4-11 12-21ZM26 26a6 6 0 0 0 6 6"/>', paint: '<path d="M10 6h36v10H10ZM46 11h8v9H32v5M29 25h6v11h-6Z"/>', motor: '<path d="M16 14h26l6 6h8v12h-8l-4 4H22l-6-6H8V20h8ZM22 14V7h14v7"/>', nitro: '<path d="M22 14c0-4 4-6 10-6s10 2 10 6v20H22ZM28 8V3h8v5M22 20h20M22 28h20"/>',
};
const KITS = [
	{ name: 'De fábrica', price: 0, set: { fender: 0, front: 0, side: 0, rear: 0, wing: 0 } }, { name: 'Rua', price: 900, set: { fender: 1, front: 1, side: 1, rear: 1, wing: 1 } }, { name: 'Pista', price: 1800, set: { fender: 1, front: 2, side: 2, rear: 2, wing: 3 } },
	{ name: 'Largo', price: 3200, set: { fender: 2, front: 2, side: 2, rear: 2, wing: 3, wheel: 1, rim: 0, low: 2 } }, { name: 'Barro', price: 1500, set: { fender: 3, front: 1, side: 1, rear: 1, wing: 1, wheel: 4, rim: 0, low: 3 } },
];
// key, title, icon, [name, price] per level. Bought once per car, then free to swap
const GROUPS = [
	{ id: 'kit', title: 'Kits completos', items: KITS.map(k => [k.name, k.price]) }, { id: 'fender', title: 'Para-lamas', items: [['De fábrica', 0], ['Discretos', 250], ['Largos com rebites', 900], ['Pretos de rali', 500]] }, { id: 'front', title: 'Frente', items: [['De fábrica', 0], ['Spoiler', 200], ['Lâmina de pista', 550]] }, { id: 'side', title: 'Saias laterais', items: [['De fábrica', 0], ['Saia preta', 150], ['Saia com lâmina', 400]] },
	{ id: 'rear', title: 'Traseira', items: [['De fábrica', 0], ['Difusor', 200], ['Difusor de pista', 500]] }, { id: 'wing', title: 'Aerofólio', items: [['De fábrica', 0], ['Rabo de pato', 250], ['Asa baixa', 450], ['Asa de pista', 900]] }, { id: 'wheel', title: 'Rodas', items: [['De fábrica', 0], ['Cinco raios', 400], ['Malha', 450], ['Ventilador', 500], ['Seis raios', 400]] }, { id: 'rim', title: 'Cor das rodas', items: RIMS.map(r => [r[0], 60, r[1]]) },
	{ id: 'low', title: 'Altura', items: [['De fábrica', 0], ['Baixo', 150], ['Colado no chão', 300], ['Alto', 200]] }, { id: 'lamp', title: 'Faróis', items: LAMPS.map(l => [l[0], l[1] ? 120 : 0, l[1] || 0xfff6d8]) }, { id: 'art', title: 'Adesivos', items: [['Sem adesivo', 0], ['Faixas', 150], ['Zebra 7', 300], ['Duas cores', 200], ['Camuflado', 300], ['Pontilhado', 300], ['Xadrez', 200]] }, { id: 'ink', title: 'Cor do adesivo', items: COLORS.map(c => [c[0], 40, c[1]]) },
	{ id: 'paint', title: 'Pintura', items: COLORS.map(c => [c[0], 100, c[1]]) }, { id: 'motor', title: 'Motor', items: [['De fábrica', 0], ['Nível 1', 500], ['Nível 2', 1200], ['Nível 3', 2500]] }, { id: 'nitro', title: 'Nitro', items: [['Sem nitro', 0], ['Nível 1', 600], ['Nível 2', 1500]] },
];
const NEVER = { minuano: ['wing'], cascalho: ['wing'], picape: ['wing'], jipe: ['wing', 'rear'], perua: ['wing'] };		// Cars that carry something there already
// Shown on the data sheet: year, engine and what is special
const SHEET = {
	jipe: ['1994', '4 cil. diesel', ['Tração nas quatro rodas', 'Snorkel para água funda', 'Bagageiro com faróis de trilha']], besouro: ['1968', 'Boxer 4', ['Refrigerado a ar', 'Motor atrás, porta-malas na frente', 'O mais leve dos clássicos']], picape: ['2008', '4 cil. turbodiesel', ['Caçamba carregada', 'Torque para subir a serra', 'Santantônio cromado']],
	raio: ['2024', 'V10', ['Gira a 14.500 rotações', 'Asas que grudam no chão', 'Só um lugar, só asfalto']], vento: ['2016', 'V12', ['Motor central', 'Feito para a pista do aeródromo', 'Difusor traseiro de corrida']], trovao: ['1970', 'V8', ['Ronco grave de verdade', 'Faixas pretas de fábrica', 'Traseira solta na saída de curva']],
	farol: ['2011', '4 cilindros', ['Silencioso e econômico', 'O mais comum nas ruas de Porto Sol', 'Bom para começar a preparar']], pulga: ['2005', '3 cilindros', ['Cabe em todo canto', 'Tração na frente', 'O mais barato de manter']], serrano: ['2019', 'V6', ['Espaço para a família', 'Enfrenta chuva e terra', 'Barras no teto']],
	cascalho: ['2002', '4 cil. turbo', ['Estala no escapamento', 'Quatro faróis de milha', 'Gaiola de proteção']], perua: ['1972', 'Boxer 4', ['Refrigerada a ar', 'Prancha no teto', 'Pintura em duas cores']], faisca: ['2025', 'Elétrico', ['Arranca sem barulho', 'Teto de vidro', 'Sem escapamento']],
	marimbondo: ['1995', 'Boxer 6 turbo', ['Motor atrás do eixo', 'Já vem com o kit Largo', 'Número 7 na porta']], minuano: ['2009', 'V12', ['Chassi de carbono', 'O mais rápido da ilha', 'Escape quádruplo no centro', 'Nome do vento frio do sul']], moto: ['2014', '2 cilindros', ['A mais ágil da ilha', 'Passa entre os carros', 'Cuidado na areia']],
};
export const SHOWN = { marimbondo: { color: 0xf4f4f4, on: { fender: 2, front: 2, side: 2, rear: 2, wing: 3, wheel: 1, rim: 0, low: 2, lamp: 0x35ff5a, art: 2, ink: 0x15171a } } };		// Cars that come tuned

export const fitOf = (save, type) => save.parts[type]?.on ?? SHOWN[type]?.on ?? {};
// What the parts do on the road: wings press the car down, wide tyres hold better, a low car leans less
export function specOf(type, on) { const s = SPECS[type]; return { ...s, down: s.down + [0, 0.15, 0.3, 0.7][on.wing ?? 0] + [0, 0.1, 0.3][on.front ?? 0] + [0, 0.05, 0.2][on.rear ?? 0], grip: s.grip * (1 + [0, 0.01, 0.035, 0.025][on.fender ?? 0] + (on.wheel ? 0.01 : 0)) }; }

export let open = false; let o, scene, camera, env, cubeRT, before, v, group, pick, turn = 0, tilt = 0.12, dist = 6, wantTurn, idle = 0, hidden = false, aim = 0, buildAt = 0, sheet = false, hangar, board, sheetEnv, sheetCube, list = [], from = null;

function floorTextures()
{
	const n = 1024, make = fn => { const c = document.createElement('canvas'); c.width = c.height = n; fn(c.getContext('2d')); const t = new T.CanvasTexture(c); t.wrapS = t.wrapT = T.RepeatWrapping; t.repeat.set(4, 4); t.anisotropy = 8; return t; }; let s = 7; const R = () => (s = s * 16807 % 2147483647) / 2147483647;
	const paint = (g, base, spread, crack) =>
	{
		g.fillStyle = `rgb(${base},${base},${base + 2})`; g.fillRect(0, 0, n, n); s = 7;
		for (let i = 0; i < 420; ++i) { const x = R() * n, y = R() * n, r = 20 + R() * 130, k = R() > 0.5 ? 255 : 0, a = R() * spread; for (const dx of [-n, 0, n]) for (const dy of [-n, 0, n]) { if (x + dx + r < 0 || x + dx - r > n || y + dy + r < 0 || y + dy - r > n) continue; const q = g.createRadialGradient(x + dx, y + dy, 0, x + dx, y + dy, r); q.addColorStop(0, `rgba(${k},${k},${k},${a})`); q.addColorStop(1, `rgba(${k},${k},${k},0)`); g.fillStyle = q; g.fillRect(x + dx - r, y + dy - r, 2 * r, 2 * r); } }
		for (let i = 0; i < 9000; ++i) { const k = R() > 0.6 ? 255 : 0; g.fillStyle = `rgba(${k},${k},${k},${R() * spread * 1.6})`; g.fillRect(R() * n, R() * n, 1 + R() * 2, 1 + R() * 2); }
		g.lineCap = 'round'; for (let i = 0; i < 16; ++i) { let x = R() * n, y = R() * n, a = R() * 6.3; g.strokeStyle = `rgba(${crack},${crack},${crack},${0.2 + R() * 0.4})`; g.lineWidth = 0.6 + R() * 1.4; g.beginPath(); g.moveTo(x, y); for (let k = 0; k < 40; ++k) { a += (R() - 0.5) * 0.9; x += Math.cos(a) * 9; y += Math.sin(a) * 9; g.lineTo(x, y); } g.stroke(); }
		g.strokeStyle = `rgba(${crack},${crack},${crack},.7)`; g.lineWidth = 3; g.strokeRect(0, 0, n, n);
	};
	const map = make(g => paint(g, 118, 0.07, 10)); map.colorSpace = T.SRGBColorSpace; return { map, roughnessMap: make(g => paint(g, 150, 0.12, 250)), bumpMap: make(g => paint(g, 128, 0.05, 0)) };
}
function build(renderer)
{
	scene = new T.Scene(); scene.background = new T.Color(0x0b0c0e); scene.fog = new T.Fog(0x0b0c0e, 11, 27); camera = new T.PerspectiveCamera(30, 2, 0.1, 60);
	const floor = new T.Mesh(new T.PlaneGeometry(60, 60).rotateX(-Math.PI / 2), new T.MeshStandardMaterial({ ...floorTextures(), color: 0x8a8d92, roughness: 0.9, bumpScale: 1.5 })); floor.receiveShadow = true;
	const c = document.createElement('canvas'); c.width = c.height = 32; const g = c.getContext('2d'); g.fillStyle = '#26282c'; g.fillRect(0, 0, 32, 32); g.fillStyle = '#0c0d0f'; for (const [x, y] of [[8, 8], [24, 24]]) { g.beginPath(); g.arc(x, y, 5, 0, 7); g.fill(); } const mesh = new T.CanvasTexture(c); mesh.wrapS = mesh.wrapT = T.RepeatWrapping; mesh.repeat.set(330, 60); mesh.colorSpace = T.SRGBColorSpace; mesh.anisotropy = 8;
	const glow = document.createElement('canvas'); glow.width = 4; glow.height = 128; const q = glow.getContext('2d'), f = q.createLinearGradient(0, 0, 0, 128); for (const [t, k] of [[0, 8], [0.35, 70], [0.72, 200], [0.93, 150], [1, 60]]) f.addColorStop(t, `rgb(${k},${k},${k})`); q.fillStyle = f; q.fillRect(0, 0, 4, 128); const fade = new T.CanvasTexture(glow);
	const wall = new T.Mesh(new T.CylinderGeometry(15, 15, 8, 48, 1, true), new T.MeshBasicMaterial({ map: mesh, alphaMap: fade, transparent: true, side: T.BackSide, fog: false, color: new T.Color(3.4, 3.5, 3.7) })); wall.position.y = 4;
	const key = new T.SpotLight(0xf4f7ff, 520, 30, 0.62, 0.7, 2); key.position.set(3.5, 7.5, 4.5); key.castShadow = true; key.shadow.mapSize.set(1024, 1024); key.shadow.bias = -0.0004; key.shadow.normalBias = 0.02; key.shadow.camera.near = 3; key.shadow.camera.far = 14; key.shadow.radius = 5;
	const back = new T.SpotLight(0xcfe0ff, 260, 30, 0.8, 0.9, 2); back.position.set(-5, 5.5, -6); const wash = new T.SpotLight(0xdfe6f2, 160, 40, 0.95, 1, 2); wash.position.set(0, 7, 0); wash.target.position.set(0, 3, -15); scene.add(floor, wall, key, key.target, back, back.target, wash, wash.target);
	// Soft boxes that the lacquer mirrors
	const box = new T.Scene(); box.background = new T.Color(0x0a0b0d); const panel = (w, h, x, y, z, k) => { const m = new T.Mesh(new T.PlaneGeometry(w, h), new T.MeshBasicMaterial({ color: new T.Color(k, k, k * 1.04), side: T.DoubleSide })); m.position.set(x, y, z); m.lookAt(0, 0.5, 0); box.add(m); };
	panel(3, 9, 2.2, 7, 0, 5); panel(1.2, 9, -3.4, 6, 0, 3.4); panel(9, 1, 0, 2.6, 9, 1.8); panel(9, 1.2, 0, 3, -9, 2); panel(1, 5, 9, 2.2, 3, 1.5); panel(1, 5, -9, 2.2, -3, 1.5); const ground = new T.Mesh(new T.PlaneGeometry(40, 40).rotateX(-Math.PI / 2), new T.MeshBasicMaterial({ color: 0x1b1c1f })); ground.position.y = -0.6; box.add(ground);
	const pm = new T.PMREMGenerator(renderer); env = pm.fromScene(box, 0, 0.1, 100).texture; pm.dispose(); scene.environment = env; scene.environmentIntensity = 0.75;
	cubeRT = new T.WebGLCubeRenderTarget(256, { type: T.HalfFloatType, generateMipmaps: true, minFilter: T.LinearMipmapLinearFilter }); new T.CubeCamera(0.1, 100, cubeRT).update(renderer, box);
}

// The bright hangar of the data sheets. The writing hangs behind the car.
function buildHangar(renderer)
{
	hangar = new T.Scene(); hangar.background = new T.Color(0xc9cbcc); hangar.fog = new T.Fog(0xd4d6d7, 14, 60); const add = (g, m, x = 0, y = 0, z = 0) => { const o = new T.Mesh(g, m); o.position.set(x, y, z); hangar.add(o); return o; }, steel = new T.MeshStandardMaterial({ color: 0x6f7376, roughness: 0.6, metalness: 0.4 });
	const tex = floorTextures(); tex.map.repeat.set(7, 7); tex.roughnessMap.repeat.set(7, 7); tex.bumpMap.repeat.set(7, 7); const floor = add(new T.PlaneGeometry(70, 70).rotateX(-Math.PI / 2), new T.MeshStandardMaterial({ ...tex, color: 0xffffff, roughness: 0.75, bumpScale: 0.8 })); floor.receiveShadow = true;
	const c = document.createElement('canvas'); c.width = 64; c.height = 8; const g = c.getContext('2d'), f = g.createLinearGradient(0, 0, 64, 0); for (const [t, k] of [[0, 214], [0.42, 226], [0.5, 172], [0.58, 238], [1, 214]]) f.addColorStop(t, `rgb(${k},${k + 1},${k + 2})`); g.fillStyle = f; g.fillRect(0, 0, 64, 8); const rib = new T.CanvasTexture(c); rib.wrapS = rib.wrapT = T.RepeatWrapping; rib.repeat.set(90, 1); rib.colorSpace = T.SRGBColorSpace; rib.anisotropy = 8;
	const panel = new T.MeshStandardMaterial({ map: rib, roughness: 0.75, color: 0x85888a }), roof = new T.MeshStandardMaterial({ map: rib, roughness: 0.8, color: 0xb9bcbe, side: T.DoubleSide }), light = new T.MeshBasicMaterial({ color: new T.Color(2.2, 2.25, 2.3) });
	add(new T.PlaneGeometry(50, 9).rotateY(-Math.PI / 2), panel, 11, 4.5); for (const s of [-1, 1]) add(new T.PlaneGeometry(40, 9).rotateY(s > 0 ? Math.PI : 0), panel, -5, 4.5, s * 23);
	const top = add(new T.PlaneGeometry(50, 24).rotateX(Math.PI / 2).rotateY(Math.PI / 2), roof, 1, 7.6); top.rotation.z = 0.12; for (let i = -5; i <= 5; ++i) { const z = i * 4.2, bar = (x0, y0, x1, y1, w) => { const l = Math.hypot(x1 - x0, y1 - y0), m = add(new T.BoxGeometry(l, w, w * 0.6), steel, (x0 + x1) / 2, (y0 + y1) / 2, z); m.rotation.z = Math.atan2(y1 - y0, x1 - x0); }; bar(11, 8.4, -9, 6, 0.22); bar(11, 7.3, -9, 5.2, 0.14); for (let k = 0; k < 9; ++k) bar(11 - k * 2.2, 7.3 - k * 0.23, 11 - (k + 0.5) * 2.2, 8.3 - (k + 0.5) * 0.265, 0.09); bar(10.9, 0, 10.9, 8, 0.26); }
	for (const z of [-15, -5, 5, 15]) add(new T.BoxGeometry(5, 0.05, 1), light, 3, 7.1, z); add(new T.BoxGeometry(0.05, 2.1, 1), new T.MeshStandardMaterial({ color: 0x3c4a55, roughness: 0.5 }), 10.96, 1.05, -8.3);
	hangar.add(new T.HemisphereLight(0xffffff, 0xb8babc, 1.1)); const key = new T.DirectionalLight(0xffffff, 1.7); key.position.set(-3, 9, 1.5); key.castShadow = true; key.shadow.mapSize.set(1024, 1024); Object.assign(key.shadow.camera, { left: -4, right: 4, top: 4, bottom: -4, near: 2, far: 14 }); key.shadow.normalBias = 0.02; key.shadow.radius = 6; key.shadow.intensity = 0.85; hangar.add(key);
	const paper = document.createElement('canvas'); paper.width = 2048; paper.height = 820; const t = new T.CanvasTexture(paper); t.colorSpace = T.SRGBColorSpace; t.anisotropy = 8; board = add(new T.PlaneGeometry(7.2, 7.2 * 820 / 2048).rotateY(-Math.PI / 2), new T.MeshBasicMaterial({ map: t, transparent: true, depthWrite: false, fog: false, toneMapped: false }), 1.55, 1.52, 0); board.renderOrder = 1; board.userData.paper = paper;
	const box = new T.Scene(); box.background = new T.Color(0x8b8d8f); for (const [w, h, x, y, z, k] of [[14, 3, 0, 8, 0, 4], [14, 1, -8, 5, 0, 2.6], [14, 1.4, 9, 4.5, 0, 2.2]]) { const m = new T.Mesh(new T.PlaneGeometry(w, h), new T.MeshBasicMaterial({ color: new T.Color(k, k, k), side: T.DoubleSide })); m.position.set(x, y, z); m.lookAt(0, 0.5, 0); box.add(m); } for (const z of [-7, -3.5, 0, 3.5, 7]) { const m = new T.Mesh(new T.BoxGeometry(18, 0.3, 0.3), new T.MeshBasicMaterial({ color: 0x2b2d2f })); m.position.set(0, 5.6, z); box.add(m); } const ground = new T.Mesh(new T.PlaneGeometry(60, 60).rotateX(-Math.PI / 2), new T.MeshBasicMaterial({ color: 0x77797b })); ground.position.y = -0.6; box.add(ground);
	const pm = new T.PMREMGenerator(renderer); sheetEnv = pm.fromScene(box, 0, 0.1, 100).texture; pm.dispose(); hangar.environment = sheetEnv; hangar.environmentIntensity = 0.7; sheetCube = new T.WebGLCubeRenderTarget(256, { type: T.HalfFloatType, generateMipmaps: true, minFilter: T.LinearMipmapLinearFilter }); new T.CubeCamera(0.1, 100, sheetCube).update(renderer, box);
}
const drive = s => s.moto ? 'Traseira' : s.rear >= 0.6 ? 'Traseira' : s.rear <= 0.35 ? 'Dianteira' : 'Integral', kmh = s => Math.round(s.top * 3.6 / 5) * 5;
function write()
{
	const c = board.userData.paper, g = c.getContext('2d'), s = SPECS[v.type], [year, engine, facts] = SHEET[v.type], font = (w, n) => { g.font = `${w} ${n}px "Barlow Condensed","Roboto Condensed",sans-serif`; }; g.clearRect(0, 0, c.width, c.height); g.fillStyle = '#fff'; g.shadowColor = '#000c'; g.shadowBlur = 18; g.textBaseline = 'alphabetic';
	font(800, 168); g.fillText(s.name.toUpperCase(), 60, 172, 1900); g.fillRect(60, 214, 1180, 5); let x = 60; for (const [k, val] of [['ANO', year], ['VELOCIDADE', `${kmh(s)} km/h`], ['MOTOR', engine], ['TRAÇÃO', drive(s)], ['PESO', `${s.mass.toLocaleString('pt-BR')} kg`]]) { font(700, 40); const a = g.measureText(k).width; g.fillText(k, x, 266); font(700, 66); g.fillText(val, x, 338); x += Math.max(a, g.measureText(val).width) + 44; }
	x = Math.max(1290, x + 10); font(700, 48); facts.forEach((t, i) => { g.beginPath(); g.arc(x, 256 + i * 60 - 15, 7, 0, 7); g.fill(); g.fillText(t, x + 24, 256 + i * 60, 2020 - x); }); board.material.map.needsUpdate = true;
}
// Scores of a car as it is now, 0..1, and what its papers say
export function scoresOf(type) { const s = specOf(type, fitOf(o.save, type)), pull = [1, 1.18, 1.38, 1.62][o.save.motor]; return [['Velocidade', s.top / 68], ['Aceleração', s.torque * pull / s.mass / 1.35], ['Frenagem', (s.grip - 0.6) / 0.8], ['Curvas', (s.grip - 0.75 + s.down * 0.09) / 0.85]].map(([k, x]) => [k, Math.min(1, Math.max(0.08, x))]); }
export const factsOf = type => { const s = SPECS[type]; return [['Máxima', `${kmh(s)} km/h`], ['Motor', SHEET[type][1]], ['Tração', drive(s)], ['Ano', SHEET[type][0]]]; };
function bars()
{
	const n = x => Math.round(x * 100), b = $('bars'); b.textContent = '';
	for (const [name, k] of scoresOf(v.type)) { const r = document.createElement('div'), i = document.createElement('i'), t = document.createElement('span'); i.innerHTML = `<b style="width:${n(k)}%"></b>`; i.setAttribute('role', 'img'); i.ariaLabel = `${n(k)} de 100`; t.textContent = name; r.append(i, t); b.append(r); }
}
// The data sheet of one car out of a list. from: where the back button leads
export function openSheet(renderer, cars, car, origin)
{
	if (!hangar) { build(renderer); buildHangar(renderer); } list = cars; from = origin; sheet = true; if (!open) { keep(renderer); open = true; } show(car);
}
function show(car)
{
	if (v?.held) give(); take(car); const s = $('studio'); s.hidden = false; s.classList.remove('bare'); hidden = false; s.classList.add('sheet-on'); hangar.add(v.mesh); light(sheetCube); write(); bars(); $('model').textContent = SPECS[v.type].name; $('crumb').textContent = `Ficha do carro, ${list.indexOf(v) + 1} de ${list.length}`; $('wall').textContent = cash(o.save.money);
	const mine = o.driving() === v; $('bring').hidden = mine || from === 'shop'; $('tuneThis').hidden = !mine || from === 'shop'; $('prev').hidden = $('next').hidden = list.length < 2; $('repaired').hidden = true; dress(); turn = -Math.PI / 2 - 0.5; tilt = 0.06; dist = 6.4; wantTurn = [-Math.PI / 2, 0.035, 6.1]; idle = 0; aim = -0.2;
}
function step(k) { o.sound('tick'); show(list[(list.indexOf(v) + k + list.length) % list.length]); }

// deps: save, renderer, buy(price), changed(type), tune(v), sound, done
export function init(deps) { o = deps; bind(); }
const onOf = () => ((o.save.parts[v.type] ??= { on: { ...(SHOWN[v.type]?.on ?? {}) }, own: [] }).on), own = () => (onOf(), o.save.parts[v.type].own);
const owned = (id, i) => { const p = GROUPS.find(g => g.id === id).items[i][1]; return id === 'motor' || id === 'nitro' ? o.save[id] >= i : !p || current(id) === i || own().includes(`${id}${i}`) || i === (SHOWN[v.type]?.on[id] ?? -1); };
const allowed = g => { const s = shapeOf(v.type); return g.id === 'paint' || g.id === 'motor' || g.id === 'nitro' || (s && !NEVER[v.type]?.includes(g.id) && (g.id !== 'rim' || onOf().wheel) && (g.id !== 'ink' || onOf().art)); };
function current(id)
{
	const on = onOf(), s = o.save; if (id === 'motor' || id === 'nitro') return s[id]; if (id === 'paint') return COLORS.findIndex(c => c[1] === (s.colors[v.type] ?? SHOWN[v.type]?.color ?? SPECS[v.type].color)); if (id === 'lamp') return Math.max(0, LAMPS.findIndex(l => l[1] === (on.lamp ?? 0))); if (id === 'ink') return COLORS.findIndex(c => c[1] === (on.ink ?? 0x15171a));
	if (id === 'kit') return KITS.findIndex(k => ['fender', 'front', 'side', 'rear', 'wing'].every(p => NEVER[v.type]?.includes(p) || (on[p] ?? 0) === k.set[p])); return on[id] ?? 0;
}
// The parts as they would be with a card chosen
function tried(id, i)
{
	const on = { ...onOf() }; if (id === 'kit') { Object.assign(on, KITS[i].set); for (const p of NEVER[v.type] ?? []) on[p] = 0; } else if (id === 'lamp') on.lamp = LAMPS[i][1]; else if (id === 'ink') on.ink = COLORS[i][1]; else if (!['paint', 'motor', 'nitro'].includes(id)) on[id] = i; return on;
}
function dress(id = null, i = 0) { v.mesh.fit?.(id ? tried(id, i) : onOf()); v.mesh.paint.color.set(id === 'paint' ? COLORS[i][1] : o.save.colors[v.type] ?? SHOWN[v.type]?.color ?? SPECS[v.type].color); }

const VIEW = { kit: [0.62, 0.13, 6.4], fender: [1.0, 0.16, 5.2], front: [0.35, 0.05, 4.9], side: [1.3, 0.05, 5.4], rear: [2.75, 0.05, 4.9], wing: [2.4, 0.26, 5.6], wheel: [1.15, 0.05, 4.6], rim: [1.15, 0.05, 4.6], low: [1.45, 0.05, 5.8], lamp: [0.3, 0.08, 4.7], art: [1.0, 0.2, 6], ink: [1.0, 0.2, 6], paint: [0.7, 0.16, 6.2], motor: [0.62, 0.13, 6.4], nitro: [2.6, 0.12, 5.6] };
function look(id) { const [a, b, d] = VIEW[id] ?? VIEW.kit; const c = a - (a > 1.6 ? 0 : 0), near = Math.round((turn - c) / (2 * Math.PI)) * 2 * Math.PI + c; wantTurn = [near, b, d]; idle = 0; }

function draw(keep = false)
{
	const strip = $('cards'), at = strip.scrollLeft; strip.textContent = ''; $('wall').textContent = cash(o.save.money); $('crumb').textContent = group ? `Oficina / ${group.title}` : 'Oficina'; $('model').textContent = group ? group.items[pick]?.[0] ?? group.title : SPECS[v.type].name;
	const card = (icon, name, note, cls, fn, color) => { const b = document.createElement('button'), n = document.createElement('b'), s = document.createElement('span'), i = document.createElement('i'); if (color !== undefined) { i.className = 'dot'; i.style.background = hex(color); } else i.innerHTML = `<svg viewBox="0 0 64 40">${ICON[icon]}</svg>`; n.textContent = name; s.textContent = note; b.append(i, n, s); b.className = cls; b.onclick = fn; strip.append(b); return b; };
	const list = GROUPS.filter(allowed); if (!group) for (const g of list) { const c = g.items[current(g.id)]; card(g.id, g.title, c ? c[0] : 'Misturado', '', () => { group = g; pick = Math.max(0, current(g.id)); look(g.id); o.sound('tick'); draw(); }); }
	else group.items.forEach(([name, price, color], i) => { const now = current(group.id) === i, mine = owned(group.id, i); card(group.id, name, now ? 'Equipado' : mine ? 'Seu' : cash(price), `${i === pick ? 'on' : ''} ${now ? 'now' : ''}`, () => { pick = i; dress(group.id, i); o.sound('tick'); draw(true); }, color); });
	const b = $('fitIt'); if (group) { const [, price] = group.items[pick], now = current(group.id) === pick, mine = owned(group.id, pick), step = (group.id === 'motor' || group.id === 'nitro') && !mine && pick > o.save[group.id] + 1; b.hidden = now || (mine && (group.id === 'motor' || group.id === 'nitro')); b.disabled = !mine && (o.save.money < price || step); b.textContent = mine ? 'Equipar' : step ? 'Compre o nível anterior' : o.save.money < price ? `Faltam ${cash(price - o.save.money)}` : `Comprar por ${cash(price)}`; } else b.hidden = true;
	$('data').hidden = !!group; $('back').textContent = group ? 'Voltar' : 'Voltar para a rua'; strip.scrollLeft = keep ? at : 0; const sel = strip.querySelector('.on'); if (sel) { const l = sel.offsetLeft, w = strip.clientWidth; if (l < strip.scrollLeft || l + sel.offsetWidth > strip.scrollLeft + w) strip.scrollLeft = l - w / 2 + sel.offsetWidth / 2; } progress();
}
function progress() { const s = $('cards'), n = s.children.length, k = s.scrollWidth > s.clientWidth + 2 ? s.clientWidth / s.scrollWidth : 1, i = group ? pick + 1 : Math.min(n, 1 + Math.round(s.scrollLeft / Math.max(1, s.scrollWidth) * n)); const bar = $('progress').firstElementChild; bar.style.width = `${k * 100}%`; bar.style.marginLeft = `${s.scrollLeft / Math.max(1, s.scrollWidth) * 100}%`; $('of').textContent = `${i} de ${n}`; }
function fit()
{
	const id = group.id, i = pick, price = owned(id, i) ? 0 : group.items[i][1]; if (o.save.money < price) return; const on = tried(id, i), before = o.save.money; o.save.money -= price;
	if (id === 'motor' || id === 'nitro') o.save[id] = i; else if (id === 'paint') o.save.colors[v.type] = COLORS[i][1]; if (price && !['motor', 'nitro'].includes(id)) own().push(`${id}${i}`);
	if (id === 'kit') for (const k in KITS[i].set) if (KITS[i].set[k] && price && !own().includes(k + KITS[i].set[k])) own().push(k + KITS[i].set[k]);
	o.save.parts[v.type].on = on; dress(); o.changed(v, id, before - o.save.money); o.sound('fit'); draw(true);
}
function back() { if (sheet) { if (from === 'shop') { enter(o.renderer(), v); o.sound('tick'); } else { close(); o.garage(); } return; } if (group) { dress(); const id = group.id; group = null; o.sound('tick'); draw(); const i = GROUPS.filter(allowed).findIndex(g => g.id === id), c = $('cards').children[i]; if (c) $('cards').scrollLeft = c.offsetLeft - 40; look('kit'); progress(); } else close(); }
export const goBack = back;

// The state of the outside world that has to come back
export function keep(renderer) { before = { A: mirror.uEnvA.value, B: mirror.uEnvB.value, rain: mirror.uRain.value, auto: renderer.shadowMap.autoUpdate, exposure: renderer.toneMappingExposure }; mirror.uRain.value = 0; renderer.shadowMap.autoUpdate = true; renderer.toneMappingExposure = 1; }
export function restore(r) { mirror.uEnvA.value = before.A; mirror.uEnvB.value = before.B; mirror.uRain.value = before.rain; r.shadowMap.autoUpdate = before.auto; r.toneMappingExposure = before.exposure; }
export function light(cube) { mirror.uEnvA.value = mirror.uEnvB.value = cube.texture; headMat.emissiveIntensity = 0.5; tailMat.emissiveIntensity = 0.35; }
// Takes a car out of the world for a while
export function lift(v)
{
	const m = v.mesh; v.held = { parent: m.parent, p: m.position.clone(), q: m.quaternion.clone(), driver: m.driver.visible, stand: m.stand?.visible };
	m.driver.visible = false; m.position.set(0, -carGround(v.type), 0); m.quaternion.identity(); m.visible = true; m.wheels.forEach((w, i) => { w.rotation.set(0.3 * i, i < m.wheels.length / 2 && m.wheels.length > 2 ? 0.32 : 0, 0); w.position.y = carGround(v.type) + SPECS[v.type].radius + (m.drop ?? 0); }); m.sync?.(); if (m.stand) m.stand.visible = true;
}
function take(car) { v = car; lift(v); }
function give() { dress(); drop(v); }
export function drop(v) { const m = v.mesh, h = v.held; h.parent.add(m); m.position.copy(h.p); m.quaternion.copy(h.q); m.driver.visible = h.driver; if (m.stand) m.stand.visible = h.stand; v.held = null; }
export function enter(renderer, car)
{
	if (!scene) build(renderer); if (!open) { keep(renderer); open = true; } if (v?.held) give(); sheet = false; group = null; hidden = false; $('studio').classList.remove('bare', 'sheet-on'); take(car); scene.add(v.mesh); light(cubeRT); onOf(); dress(); turn = 0.62; tilt = 0.13; dist = 7.4; look('kit'); $('studio').hidden = false; $('repaired').hidden = !o.repaired; draw(); clearTimeout(buildAt); if (o.repaired) buildAt = setTimeout(() => { $('repaired').hidden = true; }, 4000);
}
function close()
{
	const r = o.renderer(); give(); open = sheet = false; $('studio').hidden = true; restore(r); o.done(v);
}
export function frame(dt, renderer)
{
	idle += dt; if (wantTurn) { const k = 1 - Math.exp(-dt * 5); turn += (wantTurn[0] - turn) * k; tilt += (wantTurn[1] - tilt) * k; dist += (wantTurn[2] - dist) * k; } else if (idle > 7 && !sheet) turn += dt * 0.12; if (sheet) { turn = Math.min(-0.75, Math.max(-2.4, turn)); tilt = Math.min(0.5, tilt); }
	lampMats.forEach(m => m.emissiveIntensity = 0.75); v.mesh.detail?.(3); v.mesh.sync?.(); const el = renderer.domElement, w = el.clientWidth || innerWidth, h = el.clientHeight || innerHeight; camera.aspect = w / h; const short = camera.aspect < 1.6 ? 1.6 / camera.aspect : 1, small = v.type === 'moto' ? 0.62 : SPECS[v.type].box.l > 4.7 ? 1.12 : 1, d = dist * short * small * (sheet ? 1.16 * (v.type === 'perua' || v.type === 'jipe' ? 1.16 : 1) : hidden ? 1.1 : 1.42); aim += ((hidden ? 0 : sheet ? -0.2 : 0.36) - aim) * (1 - Math.exp(-dt * 6));
	const eye = sheet ? 0.95 : 0.55; if (sheet)
	{
		const half = Math.tan(Math.PI / 12) * (d + 1.55), s = Math.min((d + 1.55) / 7.75, half * camera.aspect * 2 / 7.6); board.scale.setScalar(s); board.position.set(1.55, eye + half * 1.136 - 0.03 * half - 1.36 * s, -half * camera.aspect * 1.1 + 3.62 * s);
	}
	camera.position.set(Math.sin(turn) * Math.cos(tilt) * d, eye + Math.sin(tilt) * d, Math.cos(turn) * Math.cos(tilt) * d); camera.lookAt(0, eye, 0); camera.setViewOffset(w, h, sheet ? -w * 0.05 : 0, h * aim * 0.34, w, h); camera.updateProjectionMatrix(); renderer.setRenderTarget(null); renderer.render(sheet ? hangar : scene, camera);
}
function bind()
{
	const pad = $('studio'), points = new Map(); $('cards').addEventListener('scroll', progress, { passive: true }); $('fitIt').onclick = fit; $('prev').onclick = () => step(-1); $('next').onclick = () => step(1); $('bring').onclick = () => { const t = v.type; close(); o.bring(t); }; $('tuneThis').onclick = () => { o.sound('tick'); enter(o.renderer(), v); }; $('data').onclick = () => { o.sound('tick'); openSheet(o.renderer(), [v], v, 'shop'); }; $('back').onclick = back; $('hide').onclick = () => { hidden = true; pad.classList.add('bare'); };
	pad.addEventListener('pointerdown', e => { if (e.target !== pad) return; points.set(e.pointerId, [e.clientX, e.clientY, e.clientX]); try { pad.setPointerCapture(e.pointerId); } catch { /* the pointer is already gone */ } });
	pad.addEventListener('pointermove', e => { const p = points.get(e.pointerId); if (!p) return; const gap = () => { const [a, b] = [...points.values()]; return Math.hypot(a[0] - b[0], a[1] - b[1]); }, two = points.size === 2, g0 = two ? gap() : 0, dx = e.clientX - p[0], dy = e.clientY - p[1]; p[0] = e.clientX; p[1] = e.clientY; if (Math.abs(dx) + Math.abs(dy) > 0) { wantTurn = null; idle = 0; } if (two) dist = Math.min(8.5, Math.max(3.4, dist * g0 / Math.max(20, gap()))); else { turn -= dx * 0.008; tilt = Math.min(1.2, Math.max(0.02, tilt + dy * 0.005)); } });
	const up = e => { const p = points.get(e.pointerId); points.delete(e.pointerId); if (p && hidden && Math.abs(p[2] - e.clientX) < 6 && e.type === 'pointerup') { hidden = false; pad.classList.remove('bare'); } }; pad.addEventListener('pointerup', up); pad.addEventListener('pointercancel', up); pad.addEventListener('wheel', e => { dist = Math.min(8.5, Math.max(3.4, dist * (1 + e.deltaY * 0.001))); wantTurn = null; idle = 0; }, { passive: true });
}
