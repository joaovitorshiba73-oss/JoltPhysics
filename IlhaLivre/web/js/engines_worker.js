// Builds the sounds off the main thread, so that the game never stutters because of them.
import { engineLoop, shotOf, loopOf } from './engines.js';
onmessage = ({ data: [id, kind, a, b, c] }) => { const s = kind === 'engine' ? engineLoop(a, b, c) : kind === 'shot' ? shotOf(a, b) : loopOf(a); postMessage([id, s], [s.buffer]); };
postMessage([0, null]);
