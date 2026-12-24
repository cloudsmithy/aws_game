// 没装微信开发者工具时的预览：WXML 用微信官方的编译器 wcc 编译（npm 包 miniprogram-compiler），
// 再用一个很小的运行时在普通浏览器里画出来。只用来看排版、跑界面测试，不能代替真机：
// 原生组件的样子、性能、授权这些要在微信开发者工具里看。
// node tools/preview.mjs [输出文件]   生成一个能双击打开的 html
import fs from 'node:fs';
import path from 'node:path';
import { createRequire } from 'node:module';
import { fileURLToPath } from 'node:url';
const require = createRequire(import.meta.url), APP = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../app');
const walk = d => fs.readdirSync(d, { withFileTypes: true }).flatMap(e => e.isDirectory() ? walk(path.join(d, e.name)) : [path.join(d, e.name)]);
const read = f => fs.readFileSync(path.join(APP, f), 'utf8');

export function preview() {
  const files = walk(APP).map(f => path.relative(APP, f)), js = files.filter(f => f.endsWith('.js'));
  const gwx = require('miniprogram-compiler').wxmlToJs(APP), json = f => JSON.parse(read(f)), app = json('app.json');
  const css = f => read(f).replace(/(-?[\d.]+)rpx/g, (m, n) => `calc(${n} * var(--rpx))`).replace(/(^|[\s,}])page(?=\s*\{)/g, '$1.wx-page').replace(/(^|\n)image(?=\s*\{)/g, '$1.wx-page img').replace(', image,', ', img,');
  const icons = Object.fromEntries(files.filter(f => f.endsWith('.svg')).map(f => ['/' + f, 'data:image/svg+xml,' + encodeURIComponent(read(f))]));
  const conf = Object.fromEntries(files.filter(f => f.endsWith('.json') && f.includes('/')).map(f => [f.slice(0, -5), json(f)]));
  // 每个页面、组件自己的样式：小程序里互相隔离，这里用 @scope 圈住
  const scoped = files.filter(f => f.endsWith('.wxss') && f !== 'app.wxss').map(f => `@scope (.s-${path.basename(f, '.wxss')}) to (.wx-comp > *) {\n${css(f)}\n}`).join('\n');
  return `<!doctype html><html><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>小程序预览</title><style>
:root{--rpx:calc(100vw / 750)} html,body{margin:0;height:100%} body{display:flex;flex-direction:column} .nav{flex:none;height:44px;display:flex;align-items:center;justify-content:center;background:#232f3e;color:#fff;font:600 16px -apple-system,sans-serif;position:relative}.nav button{position:absolute;left:8px;background:none;border:0;color:#fff;font-size:20px}
.wx-page{flex:1;position:relative;overflow:auto;min-height:0} .wx-page>.root{min-height:100%} text{white-space:pre-line} view,scroll-view,picker,rich-text,.wx-comp{display:block} .wx-page img{display:inline-block} input,textarea{font:inherit;margin:0;outline:0} textarea{resize:none;display:block} .toast{position:fixed;left:50%;top:45%;z-index:99;transform:translate(-50%,-50%);padding:12px 18px;border-radius:8px;background:rgba(0,0,0,.8);color:#fff;font:14px/1.5 sans-serif;max-width:70vw}
#asheet{position:fixed;inset:auto 0 0;z-index:98;background:#fff;color:#111;font:16px sans-serif}#asheet div{padding:15px;text-align:center;border-top:1px solid #ddd}
${css('app.wxss').replace(/100vh/g, '100%')}
${scoped.replace(/100vh/g, '100cqh').replace(/env\(safe-area-inset-bottom\)/g, '0px')}
.wx-page{container-type:size}
</style></head><body><div class="nav"><button aria-label="返回">‹</button><span></span></div><div class="wx-page"></div><script>
const MODS={${js.map(f => `${JSON.stringify(f)}:function(module,exports,require){${read(f)}\n}`).join(',\n').replace(/<\/script/g, '<\\/script')}};
const ICONS=${JSON.stringify(icons)},CONF=${JSON.stringify(conf)},APPJSON=${JSON.stringify(app)};
const WXML=(function(){${gwx.replace(/<\/script/g, '<\\/script')}})();
(${runtime})();
</script></body></html>`;
}
/* c8 ignore start */
function runtime() {
  const cache = {}, norm = p => { const o = []; p.split('/').forEach(x => x === '..' ? o.pop() : x && x !== '.' && o.push(x)); return o.join('/'); };
  const req = from => p => { const k = norm(from.split('/').slice(0, -1).join('/') + '/' + p); if (cache[k]) return cache[k].exports; if (!MODS[k]) throw new Error('没有模块 ' + k); const m = cache[k] = { exports: {} }; MODS[k](m, m.exports, req(k)); return m.exports; };
  let reg = null; window.App = () => { }; window.Page = d => { reg = d; }; window.Component = d => { reg = d; };
  const page = document.querySelector('.wx-page'), nav = document.querySelector('.nav'), stack = [], comps = {};
  const setPath = (o, k, v) => { const ps = k.replace(/\[(\d+)\]/g, '.$1').split('.'); let x = o; ps.slice(0, -1).forEach((p, i) => { if (x[p] == null || typeof x[p] !== 'object') x[p] = /^\d+$/.test(ps[i + 1]) ? [] : {}; x = x[p]; }); x[ps[ps.length - 1]] = v; };
  const copy = v => v === undefined ? v : JSON.parse(JSON.stringify(v));   // setData 要过一次序列化，和真机一样传不了函数、循环引用
  window.SETDATA = { n: 0, bytes: 0, max: 0 };
  const inst = (def, base, path) => { const o = Object.create(null); Object.assign(o, def, def.methods || {}); o.path = path; o.data = Object.assign({}, copy(def.data || {}), base); o.setData = d => { for (const k in d) if (d[k] === undefined) console.error('setData 传了 undefined：' + path + ' ' + k); const s = JSON.stringify(d).length; SETDATA.n++; SETDATA.bytes += s; SETDATA.max = Math.max(SETDATA.max, s); for (const k in d) setPath(o.data, k, copy(d[k])); if (o.el) draw(o); }; return o; };
  const TAG = { 'wx-view': 'view', 'wx-text': 'text', 'wx-image': 'img', 'wx-input': 'input', 'wx-textarea': 'textarea', 'wx-scroll-view': 'scroll-view', 'wx-rich-text': 'rich-text', 'wx-picker': 'picker', 'wx-switch': 'input' };
  const camel = s => s.replace(/-([a-z])/g, (m, c) => c.toUpperCase());
  const fire = (own, el, type, detail) => { const a = el._a || {}, h = a['bind' + type] || a['bind:' + type] || a['catch' + type]; if (!h) return false; const ds = {}; for (const k in a) if (k.startsWith('data-')) ds[camel(k.slice(5))] = a[k]; if (!own[h]) console.error('没有处理函数 ' + h); else own[h]({ type, detail: detail || {}, currentTarget: { dataset: ds } }); return !!a['catch' + type]; };
  const nodes = (list, el) => { el.replaceChildren(...[].concat(list || []).map(function f(n) { if (n.type === 'text') return document.createTextNode(n.text); const e = document.createElement(n.name); for (const k in n.attrs || {}) e.setAttribute(k, n.attrs[k]); e.append(...(n.children || []).map(f)); return e; })); };
  function make(own, v) {
    const el = document.createElement(TAG[v.tag] || 'div');
    if (v.tag === 'wx-switch') { el.type = 'checkbox'; el.style.cssText = 'width:44px;height:24px'; el.onchange = () => fire(own, el, 'change', { value: el.checked }); }
    if (v.tag === 'wx-input' || v.tag === 'wx-textarea') el.oninput = () => fire(own, el, 'input', { value: el.value });
    if (v.tag === 'wx-picker') { const s = document.createElement('select'); s.style.cssText = 'position:absolute;inset:0;opacity:0;width:100%;height:100%'; el.style.position = 'relative'; s.onchange = () => fire(own, el, 'change', { value: s.value }); el._sel = s; }
    el.addEventListener('click', e => { if (!e._stop && fire(own, el, 'tap')) e._stop = true; });
    return el;
  }
  function attrs(own, el, v) {
    const a = v.attr || {}; el._a = a;
    const comp = !TAG[v.tag]; if (comp) return;
    if (el.className !== (a.class || '').trim()) el.className = (a.class || '').trim();
    if ((el._st || '') !== (a.style || '')) { el._st = a.style || ''; el.style.cssText = el._st.replace(/([\d.]+)rpx/g, 'calc($1 * var(--rpx))'); }
    for (const k in a) if (/^(id$|aria[A-Z])/.test(k)) el.setAttribute(k === 'ariaRole' ? 'role' : k.replace(/[A-Z]/g, c => '-' + c.toLowerCase()), a[k]);
    if (v.tag === 'wx-image') { const s = ICONS[a.src]; if (!s) console.error('没有图片 ' + a.src); if (el.src !== s) el.src = s || ''; }
    if (v.tag === 'wx-rich-text') { const s = JSON.stringify(a.nodes); if (el._n !== s) { el._n = s; nodes(a.nodes, el); } }
    if (/input|textarea/.test(v.tag)) { if (el.value !== String(a.value == null ? '' : a.value)) el.value = a.value == null ? '' : a.value; el.placeholder = a.placeholder || ''; el.disabled = !!a.disabled; if (a.maxlength) el.maxLength = a.maxlength; if (a.type === 'number') el.inputMode = 'numeric'; }
    if (v.tag === 'wx-switch') el.checked = !!a.checked;
    if (v.tag === 'wx-scroll-view') { el.style.overflowY = a.scrollY !== undefined ? 'auto' : 'hidden'; el.style.overflowX = a.scrollX !== undefined ? 'auto' : 'hidden'; }
    if (v.tag === 'wx-picker') { el._sel.disabled = !!a.disabled; const s = JSON.stringify(a.range); if (el._r !== s) { el._r = s; el._sel.innerHTML = a.range.map((x, i) => '<option value="' + i + '">' + x + '</option>').join(''); } el._sel.value = a.value; }
  }
  function patch(own, box, list) {
    const old = [...box.childNodes].filter(n => n !== box._sel); let i = 0;
    const flat = []; (function f(l) { for (const v of l || []) if (v == null) continue; else if (typeof v === 'object' && (v.tag === 'virtual' || v.tag === 'wx-block')) f(v.children); else flat.push(v); })(list);
    for (const v of flat) {
      let d = old[i++];
      if (typeof v !== 'object') { if (!d || d.nodeType !== 3) { const t = document.createTextNode(v); if (d) d.replaceWith(t); else box.append(t); } else if (d.data !== String(v)) d.data = v; continue; }
      if (!d || d._t !== v.tag) { const e = make(own, v); e._t = v.tag; if (d) d.replaceWith(e); else box.append(e); d = e; if (e._sel) e.append(e._sel); }
      attrs(own, d, v);
      if (!TAG[v.tag]) component(own, d, v); else if (!/image|input|textarea|rich-text|switch/.test(v.tag)) patch(own, d, v.children);
    }
    old.slice(i).forEach(n => n.remove());
  }
  function component(own, el, v) {
    const name = v.tag.replace(/^wx-/, ''), p = ((CONF[own.path] || {}).usingComponents || {})[name]; if (!p) { if (!el._bad) { el._bad = 1; console.error('没登记的组件 ' + v.tag); } return; }
    const path = p.slice(1), def = comps[path] || (reg = null, MODS[path + '.js']({ exports: {} }, {}, req(path + '.js')), comps[path] = reg), props = {};
    for (const k in def.properties) props[k] = v.attr && v.attr[k] !== undefined ? v.attr[k] : def.properties[k].value;
    if (!el._c) { el.className = 'wx-comp'; const r = document.createElement('div'); r.className = 's-' + path.split('/').pop(); el.append(r); const c = el._c = inst(def, {}, path); c.root = r; c.triggerEvent = (t, d) => fire(own, el, t, d); }
    const s = JSON.stringify(props); if (el._p === s) return; el._p = s; Object.assign(el._c.data, copy(props)); el._c.el = el._c.root; draw(el._c);
  }
  function draw(o) { patch(o, o.el, WXML(o.path + '.wxml')(o.data).children); }
  function open(url) { const path = url.split('?')[0].replace(/^\//, ''); reg = null; delete cache[path + '.js']; req('app.js')('./' + path + '.js'); const o = inst(reg, {}, path); o.route = path; stack.push(o); show(o, true); }
  function show(o, first) { if (stack.at(-1) !== o) return; const r = document.createElement('div'); r.className = 'root s-' + o.path.split('/').pop(); page.replaceChildren(r); page.scrollTop = 0; o.el = null; nav.children[1].textContent = (CONF[o.path] || {}).navigationBarTitleText || APPJSON.window.navigationBarTitleText; nav.children[0].hidden = stack.length < 2; page.style.overflow = (CONF[o.path] || {}).disableScroll ? 'hidden' : ''; if (first && o.onLoad) o.onLoad({}); if (stack.at(-1) !== o) return; o.el = r; if (o.onShow) o.onShow(); draw(o); }
  const back = () => { const o = stack.pop(); if (o.onUnload) o.onUnload(); o.el = null; show(stack.at(-1)); };
  nav.children[0].onclick = back;
  window.STORE = {}; window.TOASTS = [];
  window.wx = {
    getStorageSync: k => k in STORE ? STORE[k] : '', setStorageSync: (k, v) => { if (String(v).length > 1048576) throw new Error('超过 1 MB'); STORE[k] = v; }, removeStorageSync: k => { delete STORE[k]; },
    getWindowInfo: () => ({ windowWidth: innerWidth, windowHeight: page.clientHeight, screenHeight: innerHeight, safeArea: { bottom: innerHeight } }),
    navigateTo: ({ url }) => open(url), navigateBack: back, reLaunch: ({ url }) => { stack.splice(0).reverse().forEach(o => { if (o.onUnload) o.onUnload(); o.el = null; }); open(url); },
    showToast: ({ title }) => { TOASTS.push(title); document.querySelectorAll('.toast').forEach(x => x.remove()); const t = document.createElement('div'); t.className = 'toast'; t.textContent = title; document.body.append(t); setTimeout(() => t.remove(), 1800); },
    showModal: o => o.success({ confirm: confirm(o.title + '\n' + o.content) }),
    showActionSheet: o => { const b = document.createElement('div'); b.id = 'asheet'; o.itemList.forEach((x, i) => { const d = document.createElement('div'); d.textContent = x; d.onclick = () => { b.remove(); o.success({ tapIndex: i }); }; b.append(d); }); document.body.append(b); },
    pageScrollTo: ({ scrollTop }) => { page.scrollTop = scrollTop; }, vibrateShort() { }, setKeepScreenOn() { },
  };
  window.PAGES = stack; req('x')('./app.js'); open(APPJSON.pages[0]);
}
/* c8 ignore stop */
if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const out = path.resolve(process.argv[2] || path.join(APP, '../preview.html')); fs.writeFileSync(out, preview()); console.log('预览：' + out);
}
