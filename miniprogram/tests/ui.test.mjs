// 界面测试：预览页（tools/preview.mjs，WXML 用微信官方 wcc 编译）里真的去点按钮，打完整局。
// 查：没有报错、没有横向溢出、按钮够大、弹窗按钮都在屏幕里。浏览器用 ../tests 里装的 Playwright
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { createRequire } from 'node:module';
import { preview } from '../tools/preview.mjs';
const { chromium } = createRequire(new URL('../../tests/package.json', import.meta.url))('@playwright/test');
const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'mp-ui-')), html = path.join(dir, 'p.html'), SHOTS = process.env.MP_SHOTS;
fs.writeFileSync(html, preview());
const browser = await chromium.launch(); test.after(async () => { await browser.close(); fs.rmSync(dir, { recursive: true }); });

async function openPage(w, h, scheme = 'light', speed = 12) {
  const p = await browser.newPage({ viewport: { width: w, height: h }, colorScheme: scheme }); p.errs = []; p.setDefaultTimeout(5000);
  p.on('console', m => m.type() === 'error' && p.errs.push(m.text())); p.on('pageerror', e => p.errs.push(e.stack));
  await p.addInitScript(k => {   // 时间快进 + 固定随机数
    const st = setTimeout, si = setInterval; window.setTimeout = (f, ms) => st(f, (ms || 0) / k); window.setInterval = (f, ms) => si(f, Math.max(4, ms / k));
    let a = 9; Math.random = () => { a |= 0; a = a + 0x6D2B79F5 | 0; let t = Math.imul(a ^ a >>> 15, 1 | a); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; };
  }, speed);
  await p.goto('file://' + html); return p;
}
// 在页面里自动打：每一步像人一样点看得见的按钮，顺便量排版
const bot = () => new Promise((res, rej) => {
  const vis = e => e && e.getClientRects().length, all = s => [...document.querySelectorAll(s)].filter(vis), pick = a => a[Math.floor(Math.random() * a.length)], bad = new Set(), seen = {}, tap = {}, t0 = Date.now();
  const measure = k => {
    document.getAnimations().forEach(a => { try { a.finish(); } catch (e) { /* 骰子那种一直转的停不了 */ } });   // 面板滑上来的动画放完再量
    for (const e of all('.players, .bar, .sheet, .res, .sh-p, .mbs, .mid')) if (e.scrollWidth > e.clientWidth + 1 && !(e.matches('.mid') && document.querySelector('.dice.roll'))) bad.add   /* 骰子晃动时转出去几像素不算 */(`横向溢出 ${e.className} ${e.clientWidth}<${e.scrollWidth} @ ${k}`);
    for (const e of all('.btn, .act, .sh-x, .menu, .nb-b')) { const r = e.getBoundingClientRect(); if (r.height < innerWidth * .1 || r.width < innerWidth * .1) bad.add(`按钮太小 ${e.textContent.trim().slice(0, 10)} ${Math.round(r.width)}×${Math.round(r.height)} @ ${k}`); }
    for (const e of all('.sheet')) { const r = e.getBoundingClientRect(); if (r.bottom > innerHeight + 1 || r.top < 0) bad.add(`面板出界 @ ${k}`); }
    const b = all('.board')[0], a = all('.game > .bar')[0]; if (b && a && b.getBoundingClientRect().bottom > a.getBoundingClientRect().top + 1) bad.add('棋盘压到底栏');
  };
  window.stopAt = null; const step = async () => {
    try {
      if (Date.now() - t0 > 55000) throw new Error('55 秒没打完：' + document.querySelector('.wx-page').innerText.slice(-200));
      const g = PAGES.at(-1).g;
      if (all('.res').length) { measure('排名'); return res({ bad: [...bad], seen, tap, round: g.E.S.round }); }
      const m = PAGES.at(-1).data.modal;
      if (m && !m.min) {
        const k = m.title.replace(/[$\d]+/g, '#').replace(/^(玩家|电脑) #/, 'X').slice(0, 12); if (!seen[k]) { seen[k] = 1; measure(k); if (window.shot) await window.shot(k); }
        if (!m.ai) {
          for (const c of all('.sheet.top .ck:not(.off)')) if (Math.random() < .4) c.click();
          for (const c of all('.sheet.top .nb-b')) if (Math.random() < .4) c.click();
          for (const i of all('.sheet.top textarea')) { i.value = '变更没有经过评审'; i.oninput(); }
          const bs = all('.sheet.top .act:not(.off), .sheet.top .mb:not(.off)'); const pri = all('.sheet.top .mb.pri:not(.off)'); (Math.random() < .5 && pri.length ? pri[0] : pick(bs)).click();
        }
      } else if (PAGES.at(-1).data.sheet) {
        const s = PAGES.at(-1).data.sheet; if (!seen[s.type]) { seen[s.type] = 1; measure(s.type); if (window.shot) await window.shot('面板-' + s.type); }
        const ac = all('.ac:not(.off):not(.danger)'); if (s.type === 'actions' && ac.length) { const a = pick(ac); tap[a.dataset.x || a.innerText.split('\n')[0].replace(/[\d$]+/g, '')] = 1; a.click(); } else document.querySelector('.sheet .sh-x').click();
      } else if (PAGES.at(-1).data.c && PAGES.at(-1).data.c.idle) {
        const r = Math.random(); g.E.S.turnStartAt = 0; if (!seen.board && g.E.S.round > 3) { seen.board = 1; measure('棋盘'); if (window.shot) await window.shot('棋盘'); }
        if (r < .08) pick(all('.sq')).click(); else if (r < .14) pick(all('.pl')).click(); else if (r < .18) all('.log')[0].click(); else if (r < .5) all('.bar .btn')[0].click(); else { const q = all('.quick .btn:not(.off)'); (q.length && Math.random() < .7 ? q[0] : pick(all('.game > .bar .grow:not(.off)'))).click(); }
      }
      setTimeout(step, 60);
    } catch (e) { rej(e); }
  }; step();
});
const G = [['full', 390, 844, 'light'], ['party', 320, 568, 'light'], ['hell', 430, 932, 'dark']];
test('界面整局', { concurrency: true }, async t => {
  await Promise.all(G.map(([mode, w, h, c]) => t.test(`${mode} ${w}×${h} ${c}`, async () => {
    const p = await openPage(w, h, c); let n = 0;
    if (SHOTS) await p.exposeFunction('shot', k => p.screenshot({ path: `${SHOTS}/${mode}-${++n}-${k.replace(/[^\p{L}\d]/gu, '')}.png`, animations: 'disabled' }));
    const names = { full: '完整局', party: '娱乐模式', hell: '地狱模式' };
    await p.locator('.row', { hasText: names[mode] }).first().click(); await p.locator('.row', { hasText: '自己挑角色' }).click();
    await p.locator('input.nu').first().fill('8');
    if (mode === 'full') { await p.getByText('展开').click(); for (const x of ['高速部署', 'FinOps']) await p.locator('.row', { hasText: x }).click(); }
    assert.ok(await p.locator('.wx-page').evaluate(e => e.scrollWidth <= e.clientWidth), '开局页横向溢出');
    await p.getByText('开始游戏').click(); await p.locator('.game').waitFor();
    const r = await p.evaluate(bot); if (SHOTS) await p.screenshot({ path: `${SHOTS}/${mode}-99-排名.png` });
    const sd = await p.evaluate(() => SETDATA); console.log(mode, '轮', r.round, '弹窗', Object.keys(r.seen).length, '操作', Object.keys(r.tap).join('、'), 'setData', JSON.stringify(sd));
    assert.deepEqual(p.errs, []); assert.deepEqual(r.bad, []); assert.ok(sd.max < 100000, 'setData 单次太大'); await p.close();
  })));
});
test('图鉴、存档继续、开新局提醒', async () => {
  const p = await openPage(375, 667);
  await p.getByText('玩法和图鉴').click();
  for (const k of ['服务', '架构', '角色', 'Health 卡', 're:Invent 卡', '玩法']) { await p.locator('.tab', { hasText: k }).click(); assert.ok(await p.locator('.page .card').count() > 0); assert.ok(await p.locator('.wx-page').evaluate(e => e.scrollWidth <= e.clientWidth), k + ' 横向溢出'); }
  await p.locator('.nav button').click(); await p.getByText('开始游戏').click(); await p.getByText('开始', { exact: true }).click(); await p.getByText('掷骰子', { exact: true }).waitFor();
  await p.locator('.sq').nth(1).click(); await p.locator('.sheet', { hasText: '对象存储' }).waitFor(); await p.locator('.sh-x').click();
  await p.getByText('菜单').click(); await p.getByText('返回首页').click(); await p.getByText('上一局：第 1 轮').waitFor();
  p.once('dialog', d => d.dismiss()); await p.getByText('开始游戏').click(); await p.getByText('上一局：第 1 轮').waitFor();
  await p.getByText('继续', { exact: true }).click(); await p.getByText('掷骰子', { exact: true }).waitFor();
  await p.getByText('菜单').click(); await p.getByText('现在结算').click(); await p.locator('.mb', { hasText: '现在结算' }).click(); await p.locator('.res').waitFor();
  await p.getByText('再来一局').click(); await p.getByText('新一局').count(); assert.equal(await p.getByText('上一局').count(), 0); assert.deepEqual(p.errs, []); await p.close();
});
