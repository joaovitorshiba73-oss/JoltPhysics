// The bank robbery: alarm, charge on the vault door, money bags, getaway, hideout. Friends in the same room see and hear the same bank.
import * as W from './world.js';
import * as Bank from './bank.js';
import * as Police from './police.js';
import * as Arms from './arms.js';
import * as A from './audio.js';

const BAG = 1000, CLOSED = 180, WAIT = 25;		// Money per bag, seconds until the bank opens again, seconds until the police are on their way
const HIDEOUTS = [['o hangar do aeródromo', W.AIRFIELD.x - 14, W.AIRFIELD.z - 60], ['a casa do faroleiro', W.LIGHTHOUSE.x - 11, W.LIGHTHOUSE.z + 20], ['a Praia do Norte', -52, -606]];
let G, closed = 0, called = 0, fuse = 0, pack, beep = 0;
export const state = { get closed() { return closed; }, get fuse() { return fuse; } };
export const spot = { r: 3.4, icon: 'vault', name: 'Banco da Ilha', color: 0xffb52e, foot: true, get label() { return closed > 0 ? `O banco reabre em ${Math.ceil(closed)} s` : 'Assaltar o banco'; }, need: 'Desça do carro e entre no banco', run: begin };

export function init(deps) { G = deps; spot.x = Bank.at.x; spot.z = Bank.at.z - 4.4; pack = Bank.sack(); pack.position.set(0, 0.62, -0.27); pack.rotation.set(-0.2, Math.PI, 0); pack.visible = false; G.hero.rig.body.add(pack); }
const running = () => G.state.mission?.type === 'heist' ? G.state.mission : null;

function begin()
{
	if (closed > 0) { G.toast('Banco fechado', `Volte em ${Math.ceil(closed)} segundos.`, 2200); return; } if (!Arms.armed()) { G.toast('Pegue uma arma primeiro', 'Segure o botão das armas, no alto à direita.', 3000); return; }
	G.state.mission = { type: 'heist', stage: 'door', loot: 0, n: 0 }; ring(); G.net('alarm'); G.toast('Isto é um assalto!', 'Coloque a carga na porta do cofre.', 3200); G.scare(60);
}
function ring() { closed = CLOSED; called = WAIT; Bank.alarm(true); }
function plant() { fuse = 5; beep = 0; running().stage = 'fuse'; A.play('magIn', 0.8); G.net('fuse'); G.toast('Carga colocada', 'Afaste-se da porta!', 2200); }
function boom() { fuse = 0; const p = G.pos(), d = Math.hypot(p[0] - Bank.door.x, p[2] - Bank.door.z); Bank.blast(); G.shake(Math.min(0.9, 9 / (d + 4))); G.buzz(200); if (called > 8) called = 8; const m = running(); if (m && (m.stage === 'fuse' || m.stage === 'door')) m.stage = 'loot'; }
// What the action button does while the robbery is on
export function near(p)
{
	const m = running(); if (!m || m.stage !== 'door' || G.state.car || Math.hypot(p[0] - Bank.door.x, p[2] - Bank.door.z) > 2.6) return null; return { label: 'Colocar a carga', run: plant };
}
export function abort() { pack.visible = false; Police.calm(); }
export function lose() { pack.visible = false; if (running()) { G.state.mission = null; G.goal(null); } }

// Events of the others
export function remote(what, name, i)
{
	const p = G.pos(), close = Math.hypot(p[0] - Bank.at.x, p[2] - Bank.at.z) < 45;
	if (what === 'alarm' && closed <= 0) { ring(); G.toast(`${name} está assaltando o banco`, close ? '' : 'O banco fica no centro de Porto Sol.', 3500); if (close && !G.state.mission && !G.state.car) G.state.mission = { type: 'heist', stage: 'door', loot: 0, n: 0 }; }
	if (what === 'fuse' && !Bank.door.open) { fuse = 5; beep = 0; const m = running(); if (m) m.stage = 'fuse'; } if (what === 'bag') Bank.take(i);
}

export function update(dt)
{
	const p = G.pos(), m = running();
	if (closed > 0) { closed -= dt; if (closed < 0 && (Bank.inside(p[0], p[2]) || m && m.stage !== 'drop')) closed = 3; if (closed <= 0) { closed = 0; Bank.reset(); } else if (closed < CLOSED - 75) Bank.alarm(false); }
	if (fuse > 0) { fuse -= dt; if ((beep -= dt) <= 0) { beep = fuse > 2 ? 0.5 : 0.16; A.play('chime', 0.5, { p: [Bank.door.x, Bank.at.y + 1.3, Bank.door.z], rate: 2.4 }); } G.count(fuse > 0 && m ? String(Math.ceil(fuse)) : ''); if (fuse <= 0) { G.count(''); boom(); } }
	if (called > 0) { called -= dt; if (called <= 0 && m) { Police.raise(3, p); G.toast('A polícia está vindo', '', 2200); } }
	// Bags are picked up by walking into them, also by a friend who only comes in now
	if (Bank.door.open && !G.state.car && Bank.inside(p[0], p[2]) === 2) Bank.bags.forEach((b, i) => { if (b.taken || Math.hypot(b.x - p[0], b.z - p[2]) > 1.35) return; let k = running(); if (!k) { if (G.state.mission) return; k = G.state.mission = { type: 'heist', stage: 'loot', loot: 0, n: 0 }; } Bank.take(i); k.loot += BAG; ++k.n; G.net('bag', i); pack.visible = true; pack.scale.setScalar(0.8 + 0.1 * k.n); A.sfx.pick(); G.buzz(25); });
	if (!m) return null; const [x, , z] = p;
	if (m.stage === 'door') { G.goal('Arrombe o cofre', called > 0 ? `Polícia em ${Math.ceil(called)} s` : 'A porta fica no fundo do banco'); if (Math.hypot(x - Bank.at.x, z - Bank.at.z) > 60 && !Police.chasing()) { G.end(false, 'Você desistiu do assalto', ''); return null; } return [Bank.door.x, Bank.door.z - 1.2]; }
	if (m.stage === 'fuse') { G.goal('Afaste-se do cofre', `Explode em ${Math.max(0, Math.ceil(fuse))} s`); return null; }
	if (m.stage === 'loot')
	{
		const left = Bank.bags.filter(b => !b.taken).length; G.goal(`Pegue o dinheiro  ${G.cash(m.loot)}`, left ? `${left} ${left > 1 ? 'sacos' : 'saco'} no cofre${called > 0 ? `, polícia em ${Math.ceil(called)} s` : ''}` : 'Cofre vazio, saia do banco'); if (!Bank.inside(x, z)) { if (!m.loot) { G.end(false, 'Saiu de mãos vazias', ''); return null; } if (called > 0) { called = 0; Police.raise(3, p); } m.stage = 'run'; G.toast('Fuja da polícia!', 'Suma da vista deles até as estrelas apagarem.', 3600); }
		return left ? null : [Bank.at.x, Bank.at.z - 13];
	}
	if (m.stage === 'run') { G.goal(`Fuja da polícia  ${G.cash(m.loot)}`, Police.wanted.seen ? 'Eles estão vendo você' : Police.wanted.met ? 'Fique escondido' : 'Eles estão chegando'); if (Police.chasing()) return null; m.stage = 'drop'; m.to = HIDEOUTS[Math.floor(Math.random() * 3)]; G.toast('Você escapou', `Leve o dinheiro para ${m.to[0]}.`, 3800); A.sfx.check(); }
	if (m.stage === 'drop')
	{
		const [name, tx, tz] = m.to, d = Math.hypot(tx - x, tz - z); G.goal(`Leve o dinheiro para ${name}`, Police.chasing() ? 'Despiste a polícia antes' : `Faltam ${Math.round(d)} m, ${G.cash(m.loot)}`);
		if (d < 6 && !Police.chasing()) { pack.visible = false; G.save.heists = (G.save.heists ?? 0) + 1; G.earn(m.loot); G.end(true, `Assalto completo: ${G.cash(m.loot)}`, m.n === 6 ? 'Você levou o cofre inteiro.' : `${m.n} de 6 sacos.`); return null; } return [tx, tz];
	}
	return null;
}
