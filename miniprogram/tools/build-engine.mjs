// 从网页版源码 web/src 生成小程序用的引擎和图标：
//   app/lib/engine.js      规则引擎（core + rules + engine 三层），包成 createEngine(host) 工厂函数
//   app/assets/icons/*.svg 服务图标
// 只读 web/src，不改它。生成的文件一起提交：小程序目录单独拿走、用微信开发者工具打开就能跑，不依赖 web/。
// node tools/build-engine.mjs          生成
// node tools/build-engine.mjs --check  只检查生成的文件是不是最新（网页版规则改了却没重新生成就报错）
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { build } from 'esbuild';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..'), WEB = path.resolve(ROOT, '../web/src'), APP = path.join(ROOT, 'app');
const src = f => path.join(ROOT, 'engine-src', f), check = process.argv.includes('--check');
const STUBS = [[/data\/icons\.js$/, 'stub-icons.js'], [/data\/i18n-table\.js$/, 'stub-i18n.js'], [/net\/4[01]-[\w-]+\.js$/, 'stub-net.js']];

// 「这个服务是什么、常用来做什么」写在界面文件里（ui/27e-square-gallery.js），只把那张表切出来
function svcIntro() {
  const t = fs.readFileSync(path.join(WEB, 'ui/27e-square-gallery.js'), 'utf8'), a = t.indexOf('export let SVC_INTRO = __rv(() => ({'), b = t.indexOf('}), v => { SVC_INTRO = v; }', a);
  if (a < 0 || b < 0) throw new Error('ui/27e-square-gallery.js 里找不到 SVC_INTRO，写法变了，要改 tools/build-engine.mjs');
  return `import { _t } from '${path.join(WEB, 'core/01-i18n-runtime.js')}';\nexport const SVC_INTRO = {${t.slice(a + 'export let SVC_INTRO = __rv(() => ({'.length, b)}};`;
}
const plugin = {
  name: 'miniprogram', setup(b) {
    b.onResolve({ filter: /.*/ }, a => { const s = STUBS.find(([re]) => re.test(a.path)); return s ? { path: src(s[1]) } : undefined; });
    b.onResolve({ filter: /^svc-intro$/ }, () => ({ path: 'svc-intro', namespace: 'gen' }));
    b.onLoad({ filter: /.*/, namespace: 'gen' }, () => ({ contents: svcIntro(), resolveDir: WEB }));
    // 引擎不许碰界面层：以后网页版哪天多了一条 import，这里直接报错，不悄悄把整个界面打进来
    b.onLoad({ filter: /web\/src\/(ui|net|dev|data)\// }, a => ({ errors: [{ text: `引擎引用了界面 / 联机 / 数据文件 ${path.relative(WEB, a.path)}，要在 engine-src/ 里给它一个替身` }] }));
  },
};
const r = await build({ entryPoints: [src('entry.js')], bundle: true, write: false, format: 'cjs', target: 'es2018', charset: 'utf8', minify: true, legalComments: 'none', inject: [src('shims.js')], plugins: [plugin], logLevel: 'error' });
const out = new Map([['lib/engine.js', `/* 自动生成，不要手改：node tools/build-engine.mjs（来源 web/src 的 core、rules、engine） */\nmodule.exports = function createEngine(__host) {\nvar module = { exports: {} };\n${r.outputFiles[0].text}\nreturn module.exports;\n};\n`]]);
const { AWSI } = await import(path.join(WEB, 'data/icons.js'));
for (const [k, u] of Object.entries(AWSI)) out.set(`assets/icons/${k}.svg`, decodeURIComponent(u.slice(u.indexOf(',') + 1)) + '\n');

let bad = 0;
const dir = path.join(APP, 'assets/icons'), have = fs.existsSync(dir) ? fs.readdirSync(dir).filter(f => f.endsWith('.svg') && !out.has('assets/icons/' + f)) : [];
for (const f of have) { if (check) { bad++; console.error('多余：assets/icons/' + f); } else fs.unlinkSync(path.join(dir, f)); }
for (const [f, t] of out) {
  const p = path.join(APP, f), old = fs.existsSync(p) ? fs.readFileSync(p, 'utf8') : null;
  if (old === t) continue;
  if (check) { bad++; console.error('不是最新：app/' + f); continue; }
  fs.mkdirSync(path.dirname(p), { recursive: true }); fs.writeFileSync(p, t);
}
if (bad) { console.error('网页版规则或图标改过，重新生成：npm run build'); process.exit(1); }
console.log(`${check ? '已是最新' : '生成完成'}：engine.js ${Math.round(Buffer.byteLength(out.get('lib/engine.js')) / 1024)} KB，图标 ${out.size - 1} 个`);
