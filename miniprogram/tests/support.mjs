// 在 Node 里跑小程序的代码：顶上 wx 的存储接口，计时器压缩到很短（电脑等 0.9 秒才选，测试里不用真等）
import { createRequire } from 'node:module';
export const require = createRequire(import.meta.url);
export const storage = new Map();
export const toasts = [];
globalThis.wx = { getStorageSync: k => storage.has(k) ? storage.get(k) : '', setStorageSync: (k, v) => storage.set(k, v), removeStorageSync: k => storage.delete(k) };
export function seeded(seed) { let a = seed >>> 0; return () => { a |= 0; a = a + 0x6D2B79F5 | 0; let t = Math.imul(a ^ a >>> 15, 1 | a); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; }; }
const st = globalThis.setTimeout;
export const fast = () => { globalThis.setTimeout = (f, ms, ...a) => st(f, 0, ...a); };
export const slow = () => { globalThis.setTimeout = st; };
export const wait = async (f, ms = 60000) => { const t = Date.now(); while (!f()) { if (Date.now() - t > ms) throw new Error('等超时了'); await new Promise(r => st(r, 5)); } };
export const FORM = { names: ['', '', '', ''], ai: [true, true, true, true], rs: [], mode: 'std', dlc: [], winWA: false, winRounds: true, rounds: 8, winTimed: false, minutes: 90, learn: false, rolePick: false, cardMul: '1' };
