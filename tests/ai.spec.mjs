import { test, expect } from '@playwright/test';

// 电脑玩家：弹窗怎么选（aiDecide）、掷骰子前的事（aiPreRoll，游戏和模拟共用）
test.describe.configure({ timeout: 60_000 });

async function start(page) {
  await page.addInitScript(() => { let s = 20261123; Math.random = () => (s = (s * 16807) % 2147483647) / 2147483647; });
  await page.goto('/');
  await page.evaluate(() => {
    newGame({ names: ['A', 'B', 'C'], diff: 'full', wa: true, timed: false, minutes: 90, learn: false, dlc: [] });
    enterGame();
    OWNABLE.forEach(i => { S.props[i] = { owner: null, level: 0, cap: 0, spot: false, spotPaid: 0, impaired: false, offline: 0, offCash: 0 }; });
    S.players.forEach(q => { q.role = 'saas'; q.cash = 3000; q.cards = []; q.coe = []; q.drill = []; q.pos = 5; q.techDebt = 0; q.skip = 0; q.jail = null; });
    S.cur = 0; S.phase = 'roll';
  });
}
// 只看数据调 aiDecide：返回选中按钮的 value
const decide = (page, title, buttons, cash) => page.evaluate(([title, buttons, cash]) => { S.players[0].cash = cash; return aiDecide({ title, text: title, quiz: false, inputs: {} }, [], buttons, 0).v; }, [title, buttons, cash]);

test('别人下线的服务：付完还剩安全线才拉起来，不然不管它', async ({ page }) => {
  await start(page);
  const b = [{ label: '付 $300 拉起来归我', value: 'take', cls: 'pri' }, { label: '不管它', value: 'no' }];
  expect(await decide(page, 'EC2 已经被 B 下线了', b, 1000)).toBe('take');
  expect(await decide(page, 'EC2 已经被 B 下线了', b, 500)).toBe('no');
  expect(await decide(page, 'EC2 已经被 B 下线了', [{ ...b[0], disabled: true }, b[1]], 200)).toBe('no');
});

test('借用 Session Manager：付完还剩安全线才借', async ({ page }) => {
  await start(page);
  const b = [{ label: '付 $50 借用', value: true, cls: 'pri' }, { label: '不借', value: false }];
  expect(await decide(page, '借用 Session Manager？', b, 1000)).toBe(true);
  expect(await decide(page, '借用 Session Manager？', b, 280)).toBe(false);
});

test('User Group 活动：二选一按奖池挑；抽了 3 张 re:Invent 卡的三选一不按奖池', async ({ page }) => {
  await start(page);
  const two = [{ label: '抽奖 $100～$400', value: 'pot', cls: 'pri' }, { label: '抽三张 re:Invent 卡选一张', value: 'rei' }];
  await page.evaluate(() => { S.pot = 400; });
  expect(await decide(page, 'A 参加 User Group 活动', two, 1000)).toBe('pot');
  await page.evaluate(() => { S.pot = 50; });
  expect(await decide(page, 'A 参加 User Group 活动', two, 1000)).toBe('rei');
  // 三选一：随机挑，不是固定的第一张 / 最后一张
  const three = [3, 7, 9].map(x => ({ label: `#${x}「卡」：效果`, value: x }));
  const seen = new Set();
  for (const pot of [0, 50, 400, 400, 0, 50, 400, 0, 50, 400, 0, 50]) { await page.evaluate(p => { S.pot = p; }, pot); seen.add(await decide(page, 'A 在 User Group 活动抽了 3 张 re:Invent 卡，选一张', three, 1000)); }
  expect(seen.size).toBeGreaterThan(1);
});

test('要抵消 Health 卡：先用免费的卡和标记，再用 4 点、7 点部署点数', async ({ page }) => {
  await start(page);
  const no = { label: '不抵消，接受惩罚', value: 'no' };
  expect(await decide(page, '要抵消「X」吗？', [{ label: '花 4 点部署点数：故障转移扛住', value: 'sp4' }, { label: '花 7 点部署点数：蓝绿部署抵消', value: 'sp7' }, no], 1000)).toBe('sp4');
  expect(await decide(page, '要抵消「X」吗？', [{ label: '花 7 点部署点数：蓝绿部署抵消', value: 'sp7' }, no], 1000)).toBe('sp7');
  expect(await decide(page, '要抵消「X」吗？', [{ label: '用 Cost Explorer 抵消', value: 'ce' }, { label: '花 7 点部署点数：蓝绿部署抵消', value: 'sp7' }, no], 1000)).toBe('ce');
  expect(await decide(page, '要抵消「X」吗？', [{ label: '请 B 托管', value: 'h1' }, no], 1000)).toBe('no');
});

test('电脑的回合：没有技能可发动也会先绑万能服务再掷骰子', async ({ page }) => {
  await start(page);
  const r = await page.evaluate(() => {
    const p = S.players[0]; p.skillUsed = true;
    const c = COMBOS.find(c => comboOpen(c) && wildFits(IX.cloudwatch, c) && c.ix.length >= 2);
    c.ix.slice(1).forEach(n => { S.props[Array.isArray(n) ? n[0] : n].owner = 0; });
    S.props[IX.cloudwatch].owner = 0;
    S.cfg.ai = [true, false, false]; S.turnStartAt = 0; render(); aiKick();
    return { c: c.id, skill: canSkill(p) };
  });
  expect(r.skill).toBe(false);
  await expect.poll(() => page.evaluate(() => S.props[IX.cloudwatch].wild && S.props[IX.cloudwatch].wild.c), { timeout: 10_000 }).toBe(r.c);
});

test('电脑掷骰子前就破产：换到下一位，不卡住', async ({ page }) => {
  await start(page);
  await page.evaluate(() => {
    const p = S.players[0]; p.cash = 0; pay(p, 'bank', 99999);
    S.cfg.ai = [true, false, false]; S.turnStartAt = 0; render(); aiKick();
  });
  await expect.poll(() => page.evaluate(() => ({ cur: S.cur, alive: S.players[0].alive, phase: S.phase })), { timeout: 15_000 }).toEqual({ cur: 1, alive: false, phase: 'roll' });
});

// 0 号差一块就凑成架构，那一块在 1 号手里
const oneShort = (page, ai) => page.evaluate(ai => {
  S.cfg.ai = ai; S.phase = 'post';
  const c = COMBOS.find(c => comboOpen(c) && c.ix.length >= 3 && c.ix.every(n => !Array.isArray(n)));
  const [want, ...mine] = c.ix; mine.forEach(i => { S.props[i].owner = 0; }); S.props[want].owner = 1;
  S.players.forEach(q => { q.chUsed = true; }); S.reiBought = true; S.players[0].cash = 6000;
  return { id: c.id, want };
}, ai);

test('电脑差一块凑架构：出现金向别的电脑买下来', async ({ page }) => {
  await start(page);
  const { id, want } = await oneShort(page, [true, true, false]);
  const r = await page.evaluate(async ({ id, want }) => { const c0 = S.players[1].cash; await aiActive(S.players[0]); return { owner: S.props[want].owner, combo: hasCombo(S.players[0], id), paid: S.players[1].cash - c0, phase: S.phase }; }, { id, want });
  expect(r).toMatchObject({ owner: 0, combo: true, phase: 'post' });
  expect(r.paid).toBeGreaterThan(0);
});

test('电脑向真人提交易：真人拒绝就不成交，2 轮内不再问同一个人', async ({ page }) => {
  await start(page);
  const { want } = await oneShort(page, [true, false, false]);
  await page.evaluate(() => { window.__d = false; aiActive(S.players[0]).then(() => { window.__d = true; }); });
  await expect(page.locator('#modal:not([hidden])')).toContainText('同意这笔交易吗');
  await page.locator('#modal .btns button', { hasText: '拒绝' }).click();
  await expect.poll(() => page.evaluate(() => window.__d)).toBe(true);
  expect(await page.evaluate(i => S.props[i].owner, want)).toBe(1);
  expect(await page.evaluate(() => aiOffer(S.players[0], 0))).toBe(false);
  await expect(page.locator('#modal:not([hidden])')).toHaveCount(0);
});

test('电脑埋 Health 卡：钱够才埋，埋在对手前面、自己刚走过的格子', async ({ page }) => {
  await start(page);
  const r = await page.evaluate(async () => {
    const p = S.players[0], k = OWNABLE.find(i => i > 8); S.cfg.ai = [true, false, false]; S.phase = 'busy';
    p.pathTurn = turnKey(); p.path = [k]; S.players[1].pos = S.players[2].pos = k - 7;
    p.cash = 300; await aiBury(p, 250); const poor = (S.traps || []).length;
    p.cash = 5000; await aiBury(p, 250); await aiBury(p, 250);
    return { poor, traps: S.traps.map(t => [t.by, t.sq]), k, paid: 5000 - p.cash };
  });
  expect(r.poor).toBe(0);
  expect(r.traps).toEqual([[0, r.k]]);
  expect(r.paid).toBeGreaterThan(0);
});

// ---- 要开口的卡：有一边是电脑就改成出题 ----
const card = (page, kind, name, who, ai) => page.evaluate(([kind, name, who, ai]) => {
  S.cfg.ai = ai; S.cur = who; S.phase = 'busy'; S.players.forEach(q => { q.cash = 3000; q.coe = []; });
  const p = S.players[who], id = (kind === 'inc' ? INC : REI).findIndex(c => c && c.n === name); window.__d = false;
  (kind === 'inc' ? incident(p, id) : drawReinvent(p, id, true)).then(() => { window.__d = true; });
}, [kind, name, who, ai]);
const modalText = page => page.evaluate(() => { const m = document.querySelector('#modal'); return m.hidden ? '' : m.innerText; });
// 一路点到结算完，返回出现过的弹窗文字；碰到要选的窗按 choose 里的字点，没有就点第一个
async function through(page, choose = []) {
  const seen = [];
  for (let k = 0; k < 120 && !await page.evaluate(() => window.__d); k++) {
    const t = await modalText(page); if (t && seen.at(-1) !== t) seen.push(t);
    await page.evaluate(ch => {
      const m = document.querySelector('#modal'); if (m.hidden || isAI(+(m.querySelector('.box')?.dataset.who || S.cur))) return;
      const b = [...m.querySelectorAll('.btns button:not(:disabled)')]; (b.find(x => ch.some(c => x.innerText.includes(c))) || b[0])?.click();
    }, choose);
    await page.waitForTimeout(150);
  }
  expect(await page.evaluate(() => window.__d)).toBe(true);
  return seen.join('\n----\n');
}

for (const [kind, name] of [['inc', '安全审计没过'], ['inc', '凌晨 3 点被告警叫醒'], ['rei', 'Keynote 现场演示成功'], ['rei', 'Office Hours'], ['rei', '白板画架构'], ['rei', '技术分享会']])
  for (const who of [0, 1])
    test(`只有一个真人：${who ? '电脑' : '真人'}抽到「${name}」不用对着电脑讲`, async ({ page }) => {
      await start(page);
      await card(page, kind, name, who, [false, true, true]);
      const seen = await through(page);
      expect(seen).not.toMatch(/你是审计员|讲出来了吗|讲出来了大家点头|画完了|听 .+ 怎么答/);
      if (name === 'Keynote 现场演示成功' && who) expect(seen).toMatch(/我们还没买服务|我们的系统跑在/);
      else expect(seen).toMatch(/答对|答一道题/);
    });

test('踩坑大会：电脑讲的坑写在窗里；背锅没有真人投票就掷骰子', async ({ page }) => {
  await start(page);
  await card(page, 'rei', '踩坑大会', 0, [false, true, true]);
  const seen = await through(page);
  expect(seen).toContain('你的坑不用讲');
  expect(seen.match(/（电脑）：/g).length).toBeGreaterThanOrEqual(2);
  await card(page, 'inc', '这次事故谁背锅', 0, [false, true, true]);
  expect(await through(page)).toContain('直接掷骰子');
});

test('都是真人时照旧开口讲、投票', async ({ page }) => {
  await start(page);
  await card(page, 'inc', '安全审计没过', 0, [false, false, false]);
  expect(await through(page)).toContain('你是审计员');
});
