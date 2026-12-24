// 用打包好的引擎 + 小程序自己的 session.js 把整局打完：六种模式各一局（全是电脑），再测真人操作、存档继续、退出后不串局
import test from 'node:test';
import assert from 'node:assert/strict';
import { FORM, fast, require, seeded, storage, toasts, wait } from './support.mjs';
fast();
const { open, close, saved, SAVE } = require('../app/lib/session.js'), view = require('../app/lib/view.js');
const errs = []; console.error = (...a) => errs.push(a.map(x => x && x.stack || x).join(' '));

async function play(form, human) {
  const g = open(); let over = null; g.on.over = (w, why) => { over = { w, why }; }; g.on.toast = t => toasts.push(t);
  g.on.modal = m => { if (m && !m.ai) setImmediate(() => human(g, m)); };
  // 每次重画都把界面要的数据算一遍：算错、漏字段在这里就会抛出来
  g.on.change = () => { const b = view.board(g.E); assert.equal(b.cells.length, 48); view.center(g); view.actions(g); g.E.S.players.forEach(p => view.player(g.E, p.id)); if (human.turn) human.turn(g); };
  g.start(form); g.begin(); await wait(() => over, 120000);
  return { g, over };
}
const start = (g, m) => { if (m.title === '角色分配') m.answer({ k: 0 }); };
for (const mode of ['party', 'basic', 'std', 'full', 'study', 'hell']) test(`全电脑整局：${mode}`, async () => {
  Math.random = seeded(7); errs.length = 0;
  const { g, over } = await play({ ...FORM, mode, rounds: 6, winTimed: mode === 'study', minutes: 5, dlc: mode === 'full' ? ['genai', 'sec', 'finops', 'global', 'speed', 'reseller'] : [], rs: [true] }, Object.assign(start, { turn: g => { if (mode === 'study' && g.E.S.round >= 6) g.E.S.endAt = 1; } }));
  assert.ok(over.w, '要有赢家'); assert.ok(g.E.S.round >= 5 || g.E.S.players.filter(p => p.alive).length === 1, `轮数 ${g.E.S.round}`);
  assert.deepEqual(errs, []); assert.equal(saved(), null, '打完要删存档');
  assert.equal(view.result(g.E, over.w, over.why).rows.length, 4); start.turn = null;
});
test('真人操作：乱点弹窗和操作，整局不报错', async () => {
  Math.random = seeded(11); errs.length = 0; const used = new Set(), titles = new Set(), r = seeded(5);
  const human = (g, m) => {
    if (m.done) return; titles.add(m.title.replace(/[\d$]+/g, '#').slice(0, 14));
    const vs = m.blocks.flatMap(b => b.btns || []).filter(b => !b.disabled), bs = m.buttons.map((b, k) => ({ b, k })).filter(x => !x.b.disabled), vals = {};
    m.inputs.forEach(x => { if (!x.id || x.disabled) return; vals[x.id] = x.type === 'checkbox' ? r() < .5 : x.type === 'number' ? Math.floor(r() * ((x.max || 100) + 1)) : x.type === 'select' ? x.options[Math.floor(r() * x.options.length)].value : '安全组没有收紧，端口全开'; });
    m.at = m.at || 0;
    if (vs.length && r() < .6) m.answer({ v: vs[Math.floor(r() * vs.length)].v }, vals); else m.answer({ k: bs[Math.floor(r() * bs.length)].k }, vals);
    if (!m.done) setImmediate(() => human(g, m));
  };
  human.turn = g => setImmediate(() => {
    const S = g.E.S; if (S.over || g.modal || g.E.isAI(S.cur) || !['roll', 'post'].includes(S.phase)) return;
    const c = view.center(g), acts = view.actions(g).filter(a => !a.why && a.id !== 'declareBankrupt');
    if (r() < .5 && acts.length) { const a = acts[Math.floor(r() * acts.length)]; used.add(a.id); g.act(a.id); } else { const b = c.main.filter(x => !x.disabled); S.turnStartAt = 0; g.act(b[Math.floor(r() * b.length)].act); }
  });
  for (const mode of ['full', 'party', 'hell']) await play({ ...FORM, names: ['小明', '小红', ''], ai: [false, false, true], mode, rounds: 8, dlc: ['speed', 'finops', 'sec'], rolePick: true, learn: true }, human);
  assert.deepEqual(errs, []); assert.ok(used.size >= 10, `试过的操作：${[...used]}`); assert.ok(titles.size > 20);
  console.log('操作', [...used].join(' ')); console.log('弹窗', titles.size);
});
test('存档、继续、退出不串局', async () => {
  Math.random = seeded(3); errs.length = 0;
  const g = open(); g.on.modal = m => m && !m.ai && setImmediate(() => m.answer({ k: 0 }));
  g.start({ ...FORM, rounds: 30, winTimed: true, minutes: 60 }); g.begin(); await wait(() => g.E.S.round >= 3);
  const S = g.E.S; g.E.S.endAt = Date.now() + 1000000; close();
  const r0 = S.round, log0 = S.log.length, s = JSON.parse(storage.get(SAVE)); assert.ok(Math.abs(s.leftMs - 1000000) < 2000, '限时局要停表');
  await new Promise(r => setImmediate(() => setImmediate(r))); assert.equal(S.log.length, log0, '退出后上一局不能再动');
  assert.equal(saved().names.length, 4);
  const h = open(); assert.ok(h.resume()); assert.ok(h.E.S.round <= r0); assert.ok(['roll', 'post'].includes(h.E.S.phase)); assert.notEqual(h.E, g.E);
  let over = false; h.on.over = () => { over = true; }; h.on.modal = m => m && !m.ai && setImmediate(() => m.answer({ k: 0 })); h.begin(); await wait(() => over || h.E.S.round >= r0 + 2); close(); assert.deepEqual(errs, []);
  storage.set(SAVE, '{坏的'); assert.equal(saved(), null); assert.equal(open().resume(), false); close();
});
