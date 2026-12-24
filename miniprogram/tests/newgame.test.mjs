// 小程序自己写的 newGame 和网页版 ui/28-setup-save.js 的 newGame：同一个随机种子、同一份设置，开出来的局要一模一样
import test from 'node:test';
import assert from 'node:assert/strict';
import { require, seeded, FORM } from './support.mjs';
const NG = require('../app/lib/newgame.js'), { Session } = require('../app/lib/session.js');
const any = new Proxy(function () { }, { get: (t, k) => k === Symbol.toPrimitive ? () => '' : k === 'then' || k === Symbol.iterator ? undefined : k === 'length' ? 0 : k === 'createTreeWalker' ? () => ({ nextNode: () => null }) : /^(querySelectorAll|getElementsByTagName)$/.test(String(k)) ? () => [] : any, apply: () => any, construct: () => any, set: () => true, has: () => false });
const set = o => { for (const [k, v] of Object.entries(o)) Object.defineProperty(globalThis, k, { value: v, configurable: true, writable: true }); };
set({ window: globalThis, document: any, navigator: { userAgent: 'node', clipboard: any }, location: { search: '?sim=0&bot=1', pathname: '/', hash: '', href: 'http://x/' }, localStorage: { getItem: () => null, setItem() { }, removeItem() { } }, sessionStorage: { getItem: () => null, setItem() { } }, matchMedia: () => ({ matches: false, addEventListener() { } }), addEventListener() { }, removeEventListener() { }, requestAnimationFrame() { }, getComputedStyle: () => any, innerWidth: 1280, innerHeight: 860, Image: any, AudioContext: any, IntersectionObserver: any, ResizeObserver: any, Worker: any, Peer: any, THREE: any, GameTheme: any, Element: class { }, Node: class { }, NodeFilter: any, CSS: { escape: s => s } });
const { setInterval: si } = globalThis; globalThis.setInterval = (...a) => { const h = si(...a); h.unref(); return h; };
// 扩展包的卡牌、题库在各自的文件加载时登记进牌堆，网页版由 main.js 按顺序加载
for (const f of ['05-dlc', '05c-inc26', '05d-rei26', '06-qbank', '06b-register']) await import(`../../web/src/rules/${f}.js`);
const web = await import('../../web/src/ui/28-setup-save.js'), st = await import('../../web/src/engine/07-state.js');
const clean = S => { const c = JSON.parse(JSON.stringify(S)); delete c.cast; delete c.t0; c.log = c.log.map(l => l.replace(/<time[^>]*><\/time>/, '')); c.valHist.forEach(v => delete v.t); delete c.hist; delete c.histAt; return c; };
for (const mode of NG.MODES.map(m => m.k)) for (const dlc of [[], ['reseller', 'speed', 'genai', 'inc26']]) test(`开局一致：${mode} ${dlc}`, () => {
  for (const seed of [1, 2, 3]) {
    const g = new Session(), cfg = NG.makeCfg(g.E, { ...FORM, mode, dlc, rs: [false, true], names: ['<b>甲</b>', '乙', '', ''], cardMul: 'rand' });
    const now = Date.now; Date.now = () => 1.8e12; let a, b;
    try { Math.random = seeded(seed); web.newGame(JSON.parse(JSON.stringify(cfg))); a = clean(st.S); Math.random = seeded(seed); NG.newGame(g.E, JSON.parse(JSON.stringify(cfg))); b = clean(g.E.S); } finally { Date.now = now; }
    assert.deepEqual(b, a); g.dispose();
  }
});
