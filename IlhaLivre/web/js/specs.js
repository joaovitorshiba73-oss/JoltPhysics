// Vehicle data shared by physics and rendering. Lengths in meters, +z is forward.
export const SPECS = {
	jipe: { name: 'Jipe Trilheiro', mass: 1400, torque: 620, top: 34, rear: 0.5, box: { w: 1.8, h: 0.62, l: 3.7 }, axle: [1.25, -1.2], track: 1.66, wheelY: -0.12, radius: 0.42, travel: 0.42, spring: 1.55, cabin: [-0.55, 2.2, 0.7], grip: 1.02, drag: 0.75, down: 0.5, color: 0xf28c28 },
	besouro: { name: 'Besouro 68', mass: 950, torque: 380, top: 31, rear: 0.7, box: { w: 1.65, h: 0.6, l: 3.8 }, axle: [1.2, -1.15], track: 1.45, wheelY: -0.12, radius: 0.34, travel: 0.32, spring: 1.75, cabin: [-0.3, 2, 0.62], grip: 0.95, drag: 0.55, down: 0.3, color: 0x79c2d0 },
	picape: { name: 'Picape Safra', mass: 1800, torque: 760, top: 36, rear: 0.6, box: { w: 1.95, h: 0.68, l: 4.9 }, axle: [1.55, -1.5], track: 1.75, wheelY: -0.14, radius: 0.42, travel: 0.38, spring: 1.65, cabin: [0.1, 1.6, 0.66], grip: 0.98, drag: 0.8, down: 0.5, color: 0xb23a48 },
	raio: { name: 'Raio GT', mass: 1250, torque: 900, top: 52, rear: 0.65, box: { w: 1.9, h: 0.5, l: 4.3 }, axle: [1.35, -1.3], track: 1.7, wheelY: -0.05, radius: 0.35, travel: 0.26, spring: 2.3, cabin: [-0.3, 1.7, 0.42], grip: 1.16, drag: 0.42, down: 1.6, color: 0xffd23f },
};
