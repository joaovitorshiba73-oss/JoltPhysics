// Touch, keyboard, mouse and gamepad merged into one state object.
export const input = { x: 0, y: 0, lookX: 0, lookY: 0, gas: 0, brake: 0, hand: 0, nitro: 0, horn: 0, jump: 0, run: 0, pressed: new Set() };
const keys = new Set(), touch = { x: 0, y: 0, gas: 0, brake: 0, hand: 0, nitro: 0, horn: 0, jump: 0 };
const $ = id => document.getElementById(id);
export const settings = { sens: 1 };
let padPrev = [];

export function initInput(surface)
{
	const stick = $('stick'), knob = $('knob'), drags = new Map(), R = 58;
	const isTouch = e => e.pointerType !== 'mouse';
	surface.addEventListener('pointerdown', e =>
	{
		surface.setPointerCapture(e.pointerId);
		const left = isTouch(e) && e.clientX < innerWidth * 0.42 && ![...drags.values()].some(d => d.stick);
		drags.set(e.pointerId, { stick: left, x: e.clientX, y: e.clientY });
		if (left) { stick.style.left = `${e.clientX}px`; stick.style.top = `${e.clientY}px`; stick.classList.add('on'); }
	});
	surface.addEventListener('pointermove', e =>
	{
		const d = drags.get(e.pointerId); if (!d) return;
		let dx = e.clientX - d.x, dy = e.clientY - d.y;
		if (d.stick)
		{
			const l = Math.hypot(dx, dy), k = l > R ? R / l : 1; dx *= k; dy *= k;
			knob.style.transform = `translate(${dx}px,${dy}px)`;
			const m = Math.min(1, l / R), n = m < 0.12 ? 0 : 1; touch.x = dx / R * n; touch.y = -dy / R * n;
		}
		else { input.lookX += dx * 0.0052 * settings.sens; input.lookY += dy * 0.004 * settings.sens; d.x = e.clientX; d.y = e.clientY; }
	});
	const end = e => { const d = drags.get(e.pointerId); if (d?.stick) { touch.x = touch.y = 0; knob.style.transform = ''; stick.style.left = stick.style.top = ''; stick.classList.remove('on'); } drags.delete(e.pointerId); };
	for (const t of ['pointerup', 'pointercancel', 'lostpointercapture']) surface.addEventListener(t, end);
	for (const b of document.querySelectorAll('[data-hold]'))
	{
		const k = b.dataset.hold, off = () => { touch[k] = 0; b.classList.remove('on'); };
		b.addEventListener('pointerdown', e => { b.setPointerCapture(e.pointerId); touch[k] = 1; if (k === 'jump') input.pressed.add('jump'); b.classList.add('on'); e.preventDefault(); });
		for (const t of ['pointerup', 'pointercancel', 'lostpointercapture']) b.addEventListener(t, off);
	}
	for (const b of document.querySelectorAll('[data-press]')) b.addEventListener('click', () => input.pressed.add(b.dataset.press));
	const MAP = { KeyE: 'action', KeyF: 'car', KeyM: 'map', Escape: 'pause', KeyC: 'call', Space: 'jump' };
	addEventListener('keydown', e => { if (e.target.closest?.('button') && (e.code === 'Space' || e.code === 'Enter')) return; if (!e.repeat && MAP[e.code]) input.pressed.add(MAP[e.code]); keys.add(e.code); if (/Arrow|Space/.test(e.code)) e.preventDefault(); });
	addEventListener('keyup', e => keys.delete(e.code)); addEventListener('blur', () => { keys.clear(); for (const k in touch) touch[k] = 0; });
	document.addEventListener('contextmenu', e => e.preventDefault());
}

export function poll(dt)
{
	const k = (...c) => c.some(x => keys.has(x)) ? 1 : 0;
	let x = touch.x + k('KeyD', 'ArrowRight') - k('KeyA', 'ArrowLeft'), y = touch.y + k('KeyW', 'ArrowUp') - k('KeyS', 'ArrowDown');
	let gas = touch.gas || k('KeyW', 'ArrowUp'), brake = touch.brake || k('KeyS', 'ArrowDown'), hand = touch.hand || k('Space'), nitro = touch.nitro || k('ShiftLeft'), horn = touch.horn || k('KeyH'), run = k('ShiftLeft');
	const g = [...(navigator.getGamepads?.() ?? [])].find(Boolean);
	if (g)
	{
		const d = v => Math.abs(v) < 0.14 ? 0 : v, b = i => g.buttons[i]?.value ?? 0;
		x += d(g.axes[0] ?? 0); y -= d(g.axes[1] ?? 0); input.lookX += d(g.axes[2] ?? 0) * dt * 3 * settings.sens; input.lookY += d(g.axes[3] ?? 0) * dt * 2 * settings.sens;
		gas = Math.max(gas, b(7)); brake = Math.max(brake, b(6)); hand = Math.max(hand, b(1)); nitro = Math.max(nitro, b(5)); horn = Math.max(horn, b(10)); run = Math.max(run, b(5));
		const M = { 0: 'jump', 2: 'action', 3: 'car', 8: 'map', 9: 'pause', 12: 'call' };
		for (const i in M) { if (b(i) > 0.5 && !padPrev[i]) input.pressed.add(M[i]); padPrev[i] = b(i) > 0.5; }
	}
	const l = Math.hypot(x, y); if (l > 1) { x /= l; y /= l; }
	Object.assign(input, { x, y, gas, brake, hand, nitro, horn, run });
}
