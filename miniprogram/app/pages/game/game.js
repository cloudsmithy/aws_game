const SS = require('../../lib/session.js'), V = require('../../lib/view.js');
const DOT = [[], [4], [0, 8], [0, 4, 8], [0, 2, 6, 8], [0, 2, 4, 6, 8], [0, 2, 3, 5, 6, 8]].map(a => Array.from({ length: 9 }, (_, k) => a.includes(k)));
const face = n => DOT[n] || DOT[0];
const same = (a, b) => JSON.stringify(a) === JSON.stringify(b);

Page({
  data: { size: { w: 0, h: 0 }, layout: [], cells: [], players: [], c: null, dice: [face(0), face(0)], rolling: false, banner: '', modal: null, vals: {}, sheet: null, result: null },

  onLoad() {
    const g = this.g = SS.current();
    if (!g || !g.E.S) return void wx.reLaunch({ url: '/pages/home/home' });
    const w = wx.getWindowInfo(), safe = w.safeArea ? Math.max(0, w.screenHeight - w.safeArea.bottom) : 0;
    // 棋盘占满宽度；屏幕矮就按剩下的高度缩小，屏幕长就把格子拉高（最多 1.35 倍），玩家条、主按钮都留在一屏里
    const rpx = w.windowWidth / 750, room = w.windowHeight - 112 * rpx - 128 * rpx - safe - 8, bw = Math.floor(Math.min(w.windowWidth - 8, room * V.W / V.H));
    this.setData({ layout: V.layout(g.E), size: { w: bw, h: Math.floor(Math.min(room, bw * V.H / V.W * 1.35)) } });
    Object.assign(g.on, {
      change: () => this.draw(), modal: m => this.drawModal(m), dice: d => this.roll(d),
      banner: t => { this.setData({ banner: t }); clearTimeout(this.bt); this.bt = setTimeout(() => this.setData({ banner: '' }), 2600); },
      toast: t => wx.showToast({ title: t, icon: 'none', duration: 2500 }),
      over: (w0, why) => { this.draw(); this.setData({ sheet: null, result: V.result(g.E, w0, why) }); g.viewing = false; },
    });
    this.draw();
    if (g.E.S.endAt) this.tick = setInterval(() => { if (!g.dead && this.data.c) { const left = V.center(g).left; if (left !== this.data.c.left) this.setData({ 'c.left': left }); } }, 1000);
    if (wx.setKeepScreenOn) wx.setKeepScreenOn({ keepScreenOn: true });
    g.begin().catch(e => { console.error(e); wx.showToast({ title: '开局出错了，请重新开一局', icon: 'none' }); });
  },
  // 返回开局页：最近一次存档还在，开局页可以接着打
  onUnload() { clearInterval(this.tick); clearInterval(this.rt); clearTimeout(this.bt); if (wx.setKeepScreenOn) wx.setKeepScreenOn({ keepScreenOn: false }); if (this.g && SS.current() === this.g) SS.close(); },
  onShareAppMessage() { return { title: '云上大亨：用云服务盖楼收过路费', path: '/pages/home/home' }; },

  // 只把变了的格子传给界面：整盘 48 格每走一步都全量 setData 会卡
  draw() {
    const g = this.g; if (!g || g.dead || !g.E.S) return;
    const d = {}, cells = V.board(g.E).cells, old = this.data.cells;
    if (old.length !== cells.length) d.cells = cells; else cells.forEach((c, i) => { if (!same(c, old[i])) d[`cells[${i}]`] = c; });
    const ps = V.players(g.E); if (!same(ps, this.data.players)) d.players = ps;
    const c = V.center(g); if (!same(c, this.data.c)) d.c = c;
    if (!this.data.rolling) { const f = c.dice.map(face); if (!same(f, this.data.dice)) d.dice = f; }
    if (this.data.sheet && this.data.sheet.type === 'actions') d.sheet = this.sheetOf('actions');
    if (Object.keys(d).length) this.setData(d);
  },
  roll(d) {
    clearInterval(this.rt); let n = 0; const r = () => face(1 + Math.floor(Math.random() * 6));
    if (wx.vibrateShort) wx.vibrateShort({ type: 'light', fail() { } });
    this.setData({ rolling: true, dice: [r(), r()] });
    this.rt = setInterval(() => { if (++n < 6) return void this.setData({ dice: [r(), r()] }); clearInterval(this.rt); this.setData({ rolling: false, dice: d.map(face) }); }, 90);
  },

  // ---------- 弹窗 ----------
  drawModal(m) {
    const g = this.g; if (!m) return void this.setData({ modal: null, vals: {} });
    const { E } = g, first = this.mid !== m.id; this.mid = m.id;
    const blocks = m.blocks.map(b => b.t === 'card' ? Object.assign({ d: V.card(E, b.kind, b.id) }, b) : b.t === 'prop' ? { t: 'prop', d: V.square(E, b.i, b.buying) } : b);
    const vals = {}; if (first) m.inputs.forEach(x => { if (x.id) vals[x.id] = x.value; });
    const inputs = m.inputs.map(x => x.type === 'select' ? Object.assign({ names: x.options.map(o => o.label), idx: Math.max(0, x.options.findIndex(o => o.value === x.value)) }, x) : x);
    const row = m.buttons.length === 2 && m.buttons.every(b => !b.desc && b.label.length <= 9);
    this.setData(Object.assign({ modal: { id: m.id, title: m.title, blocks, inputs, buttons: m.buttons, row, quiz: m.quiz, ai: m.ai, min: m.min, note: m.ai ? `${this.nameOf(m.who)} ${E.AI_PAUSE ? '已暂停' : '在选…'}` : '', paused: E.AI_PAUSE } }, first ? { vals, mtop: 0 } : {}));
  },
  nameOf(id) { const p = this.g.E.S.players[id]; return p ? V.players(this.g.E)[id].n : ''; },
  mPick(e) { const m = this.g.modal, b = e.currentTarget.dataset; if (m && m.id === this.data.modal.id && !b.off) m.answer({ k: b.k }, this.data.vals); },
  mData(e) { const m = this.g.modal; if (m) m.answer({ v: e.detail.v }, this.data.vals); },
  mToggle() { const m = this.g.modal; if (!m) return; m.min = !m.min; this.setData({ 'modal.min': m.min }); },
  mCheck(e) { const { id, off } = e.currentTarget.dataset; if (!off && !this.data.modal.ai) this.setData({ [`vals.${id}`]: !this.data.vals[id] }); },
  mInput(e) { this.setData({ [`vals.${e.currentTarget.dataset.id}`]: e.detail.value }); },
  mStep(e) {   // 数字框两边的 − / ＋，不用弹键盘
    const { id, d } = e.currentTarget.dataset, x = this.data.modal.inputs.find(i => i.id === id); if (this.data.modal.ai || x.disabled) return;
    const v = Math.max(x.min, Math.min(x.max == null ? Infinity : x.max, (parseInt(this.data.vals[id], 10) || 0) + d * x.step)); this.setData({ [`vals.${id}`]: v });
  },
  mSelect(e) { const { id } = e.currentTarget.dataset, x = this.data.modal.inputs.find(i => i.id === id); this.setData({ [`vals.${id}`]: x.options[e.detail.value].value }); },

  // ---------- 面板：格子、玩家、操作、日志 ----------
  sheetOf(type, id) {
    const g = this.g, { E } = g;
    if (type === 'square') { const d = V.square(E, id); return { type, title: d.owner ? `${d.owner.n} 的服务` : '格子', list: [{ t: 'prop', d }], trade: d.can && !g.modal ? { to: d.owner.id, i: id, n: d.owner.n } : null }; }
    if (type === 'player') return { type, title: '玩家', p: V.player(E, id) };
    if (type === 'log') return { type, title: '对局日志', logs: V.logs(E) };
    return { type, title: '这回合还能做什么', acts: V.actions(g) };
  },
  show(type, id) { if (this.g.dead) return; this.g.viewing = true; this.setData({ sheet: this.sheetOf(type, id), stop: 0 }); },
  close() { this.g.viewing = false; this.setData({ sheet: null }); this.g.E.aiKick(); },
  noop() { },
  tapCell(e) { this.show('square', e.currentTarget.dataset.i); },
  tapPlayer(e) { this.show('player', e.currentTarget.dataset.i); },
  tapLog() { this.show('log'); },
  tapActs() { if (this.data.c.idle) this.show('actions'); },
  tapAct(e) {
    const { a, why } = e.currentTarget.dataset; if (why) return void wx.showToast({ title: why, icon: 'none' });
    this.close(); this.g.act(a);
  },
  tapTrade() { const t = this.data.sheet.trade; this.close(); this.g.tradeFor(t.to, t.i); },
  tapMain(e) {
    const { a, off } = e.currentTarget.dataset; if (off || !a) return;
    if (a === 'result') return void this.setData({ result: V.result(this.g.E, this.g.E.S.winner == null ? null : this.g.E.S.players[this.g.E.S.winner], this.g.E.S.overWhy) });
    this.g.act(a);
  },
  tapMenu() {
    const S = this.g.E.S, items = ['玩法和图鉴', '对局日志'].concat(S.over ? [] : ['现在结算'], ['返回首页']);
    wx.showActionSheet({ itemList: items, success: r => {
      const t = items[r.tapIndex];
      if (t === '玩法和图鉴') wx.navigateTo({ url: '/pages/guide/guide' }); else if (t === '对局日志') this.show('log'); else if (t === '现在结算') this.g.endNow(); else this.home();
    }, fail() { } });
  },
  hideResult() { this.setData({ result: null }); },
  home() { wx.reLaunch({ url: '/pages/home/home' }); },
});
