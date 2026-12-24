import { test, expect } from '@playwright/test';

test.use({ hasTouch: true, isMobile: true });
for (const [width, height, lang] of [[390, 844, 'zh'], [390, 664, 'ja'], [320, 568, 'en'], [430, 932, 'zh']]) {
  test(`竖屏手机一屏能玩 ${width}×${height} ${lang}`, async ({ page }) => {
    await page.setViewportSize({ width, height });
    await page.addInitScript(l => localStorage.setItem('aws-monopoly-lang', l), lang);
    const errors = []; page.on('pageerror', e => errors.push(e.message));
    await page.goto('/?demo=board');
    await expect(page.locator('#mbar .mmore')).toBeVisible();
    const r = await page.evaluate(() => {
      const box = i => document.querySelector('#sq' + i).getBoundingClientRect(), all = [...Array(48).keys()].map(box), m = document.querySelector('#center>.cmain');
      return {
        inView: all.every(b => b.left >= -1 && b.right <= innerWidth + 1 && b.top >= 0 && b.bottom <= document.querySelector('#mbar').getBoundingClientRect().top + 4),
        // 顺时针：起点左下，先往上，再往右、往下、往左；相邻两格挨着
        dir: [box(1).top < box(0).top, box(15).left > box(14).left, box(25).top > box(24).top, box(39).left < box(38).left],
        near: all.every((b, i) => { const n = all[(i + 1) % 48]; return Math.abs(b.x + b.width / 2 - n.x - n.width / 2) + Math.abs(b.y + b.height / 2 - n.y - n.height / 2) < 1.2 * Math.max(b.width, b.height, n.width, n.height); }),
        overX: document.documentElement.scrollWidth - innerWidth, midClipX: m.scrollWidth - m.clientWidth
      };
    });
    expect(r).toEqual({ inView: true, dir: [true, true, true, true], near: true, overX: 0, midClipX: 0 });
    expect(errors).toEqual([]);
  });
}

test('「更多」面板：操作、待办、帮助都在里面，点了操作就收起', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto('/?demo=board');
  const more = page.locator('#mbar .mmore'), sheet = page.locator('#center .msheet');
  await expect(sheet).toBeHidden();
  await more.click();
  await expect(sheet).toBeVisible(); await expect(more).toHaveAttribute('aria-expanded', 'true');
  // 帮助和设置平时收成一行
  await expect(sheet.getByRole('button', { name: '玩法', exact: true })).toBeHidden();
  await sheet.locator('.mhelp > summary').click();
  for (const t of ['资产管理', '交易', '玩法', '图鉴']) await expect(sheet.getByRole('button', { name: t, exact: true }).first()).toBeVisible();
  await sheet.locator('[data-act=toggleSfx]').click(); await expect(sheet).toBeVisible();
  await sheet.locator('[data-act=langMenu]').click(); await expect(page.locator('#langmenu button').last()).toBeInViewport({ ratio: 1 }); await expect(sheet).toBeVisible();
  await page.keyboard.press('Escape'); await expect(page.locator('#langmenu')).toHaveCount(0);
  await page.keyboard.press('Escape'); await expect(sheet).toBeHidden();
  await more.click(); await page.mouse.click(195, 30); await expect(sheet).toBeHidden();
  await more.click(); await sheet.getByRole('button', { name: '资产管理', exact: true }).first().click();
  await expect(sheet).toBeHidden(); await expect(page.locator('#modal')).toBeVisible();
  // 弹窗贴底、占满宽
  expect(await page.locator('#modal .box').evaluate(e => { const b = e.getBoundingClientRect(); return [b.left, b.right, Math.round(b.bottom)]; })).toEqual([0, 390, 844]);
});

test('转成横屏换回横的棋盘，再转回来', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto('/?demo=board');
  await expect(page.locator('#mbar .mmore')).toBeVisible();
  await page.setViewportSize({ width: 844, height: 390 });
  await expect(page.locator('.mmore')).toHaveCount(0); await expect(page.locator('#center .cleft')).toHaveCount(1);
  await page.setViewportSize({ width: 390, height: 844 });
  await expect(page.locator('#mbar .mmore')).toBeVisible();
});

test('手机开局页：第一屏就有表单和「开始游戏」，关于和免责声明在最后', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto('/');
  await expect(page.locator('#startBtn')).toBeInViewport(); await expect(page.locator('#nm0')).toBeInViewport();
  expect(await page.evaluate(() => document.querySelector('.hero .credit').getBoundingClientRect().top >= document.querySelector('.setup-box').getBoundingClientRect().bottom)).toBe(true);
});

test('浏览器地址栏占掉一截的手机（390×664）：格子上照样写价格，字不出格', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 664 });
  await page.goto('/?demo=board');
  const r = await page.evaluate(() => [...document.querySelectorAll('#board .sq:not(.corner)')].map(q => { const t = [...q.querySelectorAll('.txt > :is(.pr,.rent)')].find(e => e.offsetParent), b = q.getBoundingClientRect(), a = t && t.getBoundingClientRect(); return t ? a.bottom <= b.bottom + 1 && a.top >= b.top : null; }).filter(x => x !== null));
  expect(r.length).toBeGreaterThan(20); expect(r.every(Boolean)).toBe(true);
});

test('点回合条上的玩家：他的信息从底部升起，不离开棋盘', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto('/?demo=board');
  const side = page.locator('#side'), tb = page.locator('#center .turnbar .tb');
  await tb.nth(1).click();
  await expect(side).toHaveClass(/popen/); await expect(side.locator('.pl:visible')).toHaveCount(1); await expect(side.locator('.pl:visible .pnm')).toHaveText('虫虫');
  expect(await page.evaluate(() => scrollY)).toBe(0);
  await page.evaluate(() => render()); await expect(side.locator('.pl:visible')).toHaveCount(1);   // 别人走棋重画时还在
  await tb.nth(2).click(); await expect(side.locator('.pl:visible .pnm')).toHaveText('Damo');
  await page.mouse.click(195, 150); await expect(side).not.toHaveClass(/popen/); await expect(page.locator('#sqpop')).toHaveCount(0);   // 点外面只收起
  await tb.nth(1).click(); await side.getByRole('button', { name: '关闭', exact: true }).click(); await expect(side).not.toHaveClass(/popen/);
  await tb.nth(1).click(); await page.keyboard.press('Escape'); await expect(side).not.toHaveClass(/popen/);
  await tb.nth(1).click(); await side.locator('.pl:visible .ledbtn').click(); await expect(page.locator('#vmodal')).toBeVisible(); await expect(side).not.toHaveClass(/popen/);
});
