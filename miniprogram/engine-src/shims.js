// 小程序里没有的浏览器全局量，打包时由 esbuild 的 inject 换成这里的替身。
// __host 由外面那层工厂函数传进来（app/lib/session.js）：存储、计时器都从它走，
// 这样退出一局时把计时器全停掉，上一局没走完的流程就不会跑到新的一局里来。
const none = () => { };
const el = { lang: '', dataset: {}, style: {}, hidden: true, classList: { add: none, remove: none, toggle: none, contains: () => false }, addEventListener: none, setAttribute: none, getAttribute: () => null, hasAttribute: () => false };
export const document = {
  documentElement: el, body: el, activeElement: null, hidden: false,
  addEventListener: none, removeEventListener: none,
  querySelector: () => null, querySelectorAll: () => [], getElementById: () => null,
  createElement: () => ({ ...el }), createTreeWalker: () => ({ nextNode: () => null }),
};
export const localStorage = {
  getItem: k => __host.getItem(k), setItem: (k, v) => __host.setItem(k, String(v)), removeItem: k => __host.removeItem(k),
};
export const sessionStorage = { getItem: () => null, setItem: none, removeItem: none };
export const location = { search: '', pathname: '/', hash: '', href: '' };
export class URLSearchParams { get() { return null; } set() { } has() { return false; } toString() { return ''; } }
export const matchMedia = () => ({ matches: false, addEventListener: none, removeEventListener: none });
export const NodeFilter = { SHOW_TEXT: 4 };
export class Element { }
export const Worker = undefined;   // core/02-util.js 的 CLK 建不起 Worker 就用 setTimeout
export const setTimeout = (f, ms) => __host.setTimeout(f, ms);
export const clearTimeout = h => __host.clearTimeout(h);
export const setInterval = (f, ms) => __host.setInterval(f, ms);
export const clearInterval = h => __host.clearInterval(h);
// 安卓微信的 JS 引擎可能没有 Intl：日志时间只要「时:分」
export const Intl = { DateTimeFormat: class { format(t) { const d = new Date(t), p = n => String(n).padStart(2, '0'); return `${p(d.getHours())}:${p(d.getMinutes())}`; } } };
