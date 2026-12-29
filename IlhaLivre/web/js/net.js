// Playing together: up to four players in a room, connected directly to one another over WebRTC. The one who opens the room is the hub that
// passes messages on. A free public PeerJS server only introduces them; the game itself does not go through a server of its own.
const LETTERS = 'ABCDEFGHJKLMNPQRSTUVWXYZ', PREFIX = 'ilha-livre-v1-', MOST = 4;
let Peer, peer, hub = null, code = '', name = '', id = 0; const links = new Map();		// Hub: connection per player number
export const players = new Map();		// Number: { name, last }, without oneself
const on = { state() {}, event() {}, change() {}, left() {}, lost() {} };
export const listen = o => Object.assign(on, o);
export const status = () => ({ online: !!code, host: !!code && !hub, code, id, count: code ? players.size + 1 : 0 });
const tidy = s => String(s ?? '').replace(/[^\p{L}\p{N} _.-]/gu, '').trim().slice(0, 14) || 'Jogador';
const REASONS = { 'peer-unavailable': 'Não existe sala aberta com esse código.', network: 'Sem contato com o servidor que apresenta os jogadores. Confira a internet.', 'server-error': 'O servidor que apresenta os jogadores não respondeu. Tente daqui a pouco.', 'socket-error': 'Sem contato com o servidor que apresenta os jogadores. Confira a internet.', 'socket-closed': 'A conexão com o servidor caiu.', 'browser-incompatible': 'Este navegador não permite jogar online.', webrtc: 'Os dois aparelhos não conseguiram se conectar direto. Tente no mesmo Wi-Fi.' };

async function start(asId)
{
	if (!Peer) { if (!window.RTCPeerConnection) throw { type: 'browser-incompatible' }; await import('../vendor/peerjs.js'); Peer = window.Peer; }
	const p = new Peer(asId, { debug: 0, ...window.ilhaPeer }); return new Promise((ok, bad) => { const t = setTimeout(() => { p.destroy(); bad({ type: 'network' }); }, 12000); p.on('open', () => { clearTimeout(t); ok(p); }); p.on('error', e => { clearTimeout(t); bad(e); }); });
}
const explain = e => new Error(REASONS[e?.type] ?? 'Não deu para conectar. Tente de novo.');
const wait = (ms, type) => new Promise((_, bad) => setTimeout(() => bad({ type }), ms));

export async function open(who)
{
	leave(); name = tidy(who); let last;
	for (let t = 0; t < 4; ++t)
	{
		const c = Array.from({ length: 4 }, () => LETTERS[Math.floor(Math.random() * LETTERS.length)]).join(''); try { peer = await start(PREFIX + c); } catch (e) { last = e; if (e?.type === 'unavailable-id') continue; break; }
		code = c; id = 0; hub = null; peer.on('connection', greet); keep(); on.change(); return c;
	}
	throw explain(last);
}
// The hub meets a newcomer
function greet(c)
{
	c.on('data', d => { if (c.no === undefined) { if (d?.t !== 'hi') return; let n = 1; while (links.has(n)) ++n; if (n >= MOST) { c.send({ t: 'full' }); setTimeout(() => c.close(), 500); return; } c.no = n; links.set(n, c); const p = { name: tidy(d.n), last: performance.now() }; players.set(n, p); c.send({ t: 'in', id: n, all: [[0, name], ...[...players].filter(q => q[0] !== n).map(q => [q[0], q[1].name])] }); pass({ t: 'join', i: n, n: p.name }, n); on.change(p.name, true); return; } take({ ...d, i: c.no }); if (d.t === 's' || d.t === 'e') pass({ ...d, i: c.no }, c.no); });
	const gone = () => { if (c.no === undefined || links.get(c.no) !== c) return; links.delete(c.no); pass({ t: 'bye', i: c.no }); drop(c.no); }; c.on('close', gone); c.on('error', gone);
}
function pass(d, but) { for (const [n, c] of links) if (n !== but && c.open) c.send(d); }

export async function join(c, who)
{
	leave(); name = tidy(who); c = String(c).toUpperCase().replace(/[^A-Z]/g, ''); if (c.length !== 4) throw new Error('O código tem quatro letras.');
	try
	{
		peer = await start(PREFIX + 'p' + Array.from(crypto.getRandomValues(new Uint8Array(9)), v => v.toString(36)).join('')); const link = peer.connect(PREFIX + c, { reliable: false, serialization: 'json' });
		await Promise.race([wait(20000, 'webrtc'), new Promise((ok, bad) => { peer.on('error', bad); link.on('open', () => link.send({ t: 'hi', n: name })); link.on('close', () => bad({ type: 'webrtc' })); link.on('data', d => { if (d?.t === 'full') bad({ type: 'full' }); if (d?.t === 'in' && hub !== link) { hub = link; code = c; id = d.id | 0; for (const [n, w] of d.all ?? []) players.set(n | 0, { name: tidy(w), last: performance.now() }); ok(); } else if (hub === link) take(d); }); })]);
		link.on('close', () => { if (hub === link) { leave(); on.lost(); } }); keep(); on.change();
	}
	catch (e) { const full = e?.type === 'full'; leave(); throw full ? new Error('A sala já está cheia: cabem quatro.') : explain(e); }
}
function take(d)
{
	const n = d?.i | 0; if (!d || n === id) return; if (d.t === 'join') { const w = tidy(d.n); players.set(n, { name: w, last: performance.now() }); on.change(w, true); return; } if (d.t === 'bye') { drop(n); return; }
	const p = players.get(n); if (!p) return; p.last = performance.now(); if (d.t === 's') on.state(n, d.s); else if (d.t === 'e') on.event(n, d.k, d.v, p.name);
}
function drop(n) { const p = players.get(n); if (!p) return; players.delete(n); on.left(n); on.change(p.name, false); }
let timer; function keep()
{
	clearInterval(timer); timer = setInterval(() => { if (!hub) { peer?.disconnected && !peer.destroyed && peer.reconnect(); pass({ t: 'k', i: 0 }); } else if (hub.open) hub.send({ t: 'k' }); const now = performance.now(); if (!hub) { for (const [n, p] of players) if (now - p.last > 25000) { const c = links.get(n); links.delete(n); c?.close(); pass({ t: 'bye', i: n }); drop(n); } } else if (now - (players.get(0)?.last ?? now) > 25000) { leave(); on.lost(); } }, 3000);
}
export function send(t, body) { if (!code || !players.size) return; const d = { t, ...body }; if (hub) { if (hub.open) hub.send(d); } else pass({ ...d, i: 0 }); }
export function leave() { clearInterval(timer); const p = peer, h = hub; peer = hub = null; code = ''; links.clear(); for (const n of [...players.keys()]) { players.delete(n); on.left(n); } h?.close(); p?.destroy(); on.change(); }
