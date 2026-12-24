// 一局游戏：建一个引擎实例，给它接上小程序的存储、计时器和界面接口（网页版 ui/49-ui-bind.js 的对应物）。
// 每开一局都是新的引擎实例：退出时 dispose() 停掉它的全部计时器，没走完的流程就地冻结，不会改到下一局。
const createEngine = require('./engine.js');
const { blocks, strip, plain } = require('./html.js');
const NG = require('./newgame.js');

const store = {
  get(k) { try { const v = wx.getStorageSync(k); return v === '' || v == null ? null : String(v); } catch (e) { return null; } },
  set(k, v) { wx.setStorageSync(k, v); },
  del(k) { try { wx.removeStorageSync(k); } catch (e) { /* 删不掉就算了，下次覆盖 */ } },
};
const SAVE = 'aws-tycoon-save-v2';   // 和引擎里的 KEY 一样（tests 会查）

class Session {
  constructor() {
    this.dead = false; this.timers = new Set(); this.modal = null; this.deal = null; this.viewing = false;
    this.on = { change: null, modal: null, dice: null, banner: null, toast: null, over: null };   // 对局页挂上来的回调
    const wrap = (set, once) => (f, ms) => { if (this.dead) return 0; const h = set(() => { if (once) this.timers.delete(h); if (!this.dead) f(); }, ms || 0); this.timers.add(h); return h; };
    this.setTimeout = wrap((f, ms) => setTimeout(f, ms), true);
    const clear = h => { this.timers.delete(h); clearTimeout(h); };
    this.E = createEngine({
      getItem: store.get, setItem: (k, v) => { if (!this.dead) store.set(k, v); }, removeItem: k => { if (!this.dead) store.del(k); },
      setTimeout: this.setTimeout, clearTimeout: clear, setInterval: wrap((f, ms) => setInterval(f, ms)), clearInterval: h => { this.timers.delete(h); clearInterval(h); },
    });
    this.bind();
  }
  emit(k, ...a) { if (!this.dead && this.on[k]) this.on[k](...a); }
  dispose() {
    if (this.dead) return;
    const S = this.E.S;
    if (S && !S.over && S.endAt) {   // 限时局：把剩的时间写进存档，离开期间不计时
      try { const s = JSON.parse(store.get(SAVE)); if (s) { s.leftMs = Math.max(0, S.endAt - Date.now()); store.set(SAVE, JSON.stringify(s)); } } catch (e) { /* 没有存档 */ }
    }
    this.dead = true; for (const h of this.timers) { clearTimeout(h); clearInterval(h); } this.timers.clear(); this.on = {}; this.modal = null;
  }

  // ---------- 弹窗 ----------
  // spec 和网页版 ui/10-modal.js 的 modal 一样。没做的：联机的遮挡、键盘操作
  open(spec) {
    if (this.deal && !spec.local && !spec.deal) return this.dealNow().then(() => this.open(spec));
    const E = this.E, S = E.S, { title = '', html = '', inputs = [], buttons = [{ label: '确定', value: true, cls: 'pri' }], cls = '' } = spec;
    return new Promise(res => {
      const old = this.modal; if (old) { if (old.local && old.cancelable) old.cancel(); else old.done = true; }
      const who = spec.who != null ? spec.who : S && S.players ? this.actor() : null, ai = !spec.noAI && !spec.local && who != null && E.isAI(who);
      const bl = spec.blocks || blocks(html), at = Date.now();
      const m = {
        id: this.mid = (this.mid || 0) + 1, title: plain(title), blocks: bl, quiz: /\bquiz\b/.test(cls), ai, who, local: !!spec.local, cancelable: !!spec.cancelable, min: !!(spec.aiMin && ai), done: false,
        cols: /\btrd\b/.test(cls),
        inputs: inputs.map(x => ({ id: x.id || '', type: x.type || 'number', label: plain(x.label), sub: '', min: x.min == null ? 0 : x.min, max: x.max == null ? null : x.max, step: x.step || 1, value: x.type === 'checkbox' ? !!x.value : x.value == null ? (x.type === 'text' || x.type === 'textarea' ? '' : x.type === 'select' ? ((x.options || [])[0] || {}).value : 0) : x.value, disabled: !!x.disabled, options: (x.options || []).map(o => ({ label: plain(o.label), value: o.value })) })),
        buttons: buttons.map(b => ({ label: plain(b.label), desc: plain(b.desc || ''), disabled: !!b.disabled, cls: b.cls || '' })),
      };
      const finish = (v, vals) => {
        if (m.done) return; m.done = true; if (this.modal === m) this.modal = null;
        const inp = {}; m.inputs.forEach(x => { if (!x.id) return; let z = vals && x.id in vals && !x.disabled ? vals[x.id] : x.value; if (x.type === 'number') { z = Math.round(+z) || 0; z = Math.max(x.min, x.max == null ? z : Math.min(x.max, z)); } inp[x.id] = z; });
        this.emit('modal', this.modal); res({ v, inp });
      };
      m.cancel = () => finish(buttons[buttons.length - 1].value);
      // 界面点了第 k 个按钮，或正文里带 data-v 的按钮
      m.answer = (a, vals) => {
        if (m.done || m.ai || (spec.hold && Date.now() - at < spec.hold)) return false;
        if (a.v != null) { finish(a.v, vals); return true; }
        const b = buttons[a.k]; if (!b || b.disabled) return false; finish(b.value, vals); return true;
      };
      this.modal = m; this.emit('modal', m);
      if (ai) this.setTimeout(() => E.aiWhenRunning(() => {
        if (m.done || this.modal !== m) return;
        const view = { title: strip(title), text: strip(title) + ' ' + strip(html), quiz: m.quiz, inputs: {} };
        for (const x of inputs) if (x.id) view.inputs[x.id] = { type: x.type, min: String(x.min == null ? '' : x.min), max: String(x.max == null ? '' : x.max), nOpt: (x.options || []).length };
        const { v, set } = E.aiDecide(view, inputs, buttons, who), vals = {};
        for (const k in set) { const z = set[k], x = inputs.find(i => i.id === k); vals[k] = z && typeof z === 'object' ? ((x && x.options || [])[z.selectedIndex] || {}).value : z; }
        finish(v, vals);
      }), bl.some(b => b.t === 'card') ? 1800 : 900);
    });
  }
  actor() { const S = this.E.S, a = this.E.MP.actor; return a != null ? a : S.cur; }
  ask(spec) { return this.open(spec).then(r => r.v); }
  async dealNow() { const d = this.deal; if (!d) return; this.deal = null; await this.showCard('inc', d.id, this.E.P(d.who)); }
  showCard(kind, id, p) {
    this.E.S.lastCard = { kind, id, who: p.id }; this.render();
    return this.ask({ title: `${p.name} 抽到一张${kind === 'inc' ? ' Health 事件卡' : ' re:Invent 卡'}`, html: this.cardHtml(kind, id), buttons: [{ label: '执行', value: true, cls: 'pri' }] });
  }
  cardHtml(kind, id) { return `<mpcard kind="${kind}" id="${id}">`; }

  // 重画合并到下一拍：引擎一次结算会连着调好几次 render
  render() { if (this.rq || this.dead) return; this.rq = this.setTimeout(() => { this.rq = 0; this.emit('change'); this.E.aiKick(); }, 16); }

  save() {
    const S = this.E.S; if (this.dead || !S || S.over) return;
    try {
      S.tSave = Date.now();
      // 单个 key 上限 1 MB：日志只留最近 200 条，每一格的历史不存（小程序版不显示）
      store.set(SAVE, JSON.stringify(Object.assign({}, S, { log: S.log.slice(0, 200), hist: undefined, histAt: undefined })));
    } catch (e) { if (!this.warned) { this.warned = true; this.emit('toast', '存储写不进去，这局没法自动保存'); } }
  }

  bind() {
    const self = this, { E } = this, UI = E.UI, none = () => { }, later = async () => { };
    Object.assign(UI, {
      modal: s => this.open(s), ask: s => this.ask(s), info: (title, html, local = false) => this.ask({ local, title, html, buttons: [{ label: '知道了', value: true, cls: 'pri' }] }),
      showCard: (k, id, p) => this.showCard(k, id, p),
      peekCard: (id, p, spec) => { E.S.lastCard = { kind: 'rei', id: null, who: p.id }; this.render(); return this.ask(Object.assign({}, spec, { who: p.id, html: this.cardHtml('rei', id) + (spec.html || '') })); },
      dealNow: () => this.dealNow(), dealHtml: (k, front) => front, cardHtml: (k, id) => this.cardHtml(k, id),
      pcardHtml: (kind, head, art, title, eff, im, tip) => `<p><b>${title}</b></p><p>${eff}</p>${im ? `<p>免疫条件：${im}</p>` : ''}${tip ? `<p class="muted">知识点：${tip}</p>` : ''}`,
      propInfoHtml: (i, buying) => `<mpprop i="${i}" buying="${buying ? 1 : 0}">`,
      render: () => this.render(), hopRender: () => this.render(), save: () => this.save(),
      rentFx: x => this.emit('banner', plain(x.html)), toast: t => { if (t) this.emit('toast', plain(t)); },
      reportErr: e => { console.error(e); this.emit('toast', `出错了：${e && e.message || e}`); },
      sfx: none, dealSfx: none, vimErr: none, aipBtnUpd: () => this.emit('modal', this.modal),
      modalHidden: () => !this.modal, modalMin: () => !!(this.modal && this.modal.min), viewOpen: () => this.viewing, tourOpen: () => false, inGame: () => true, animK: () => 1,
      modalBlocks: () => { const m = this.modal; if (!m) return false; if (m.cancelable) { m.cancel(); return false; } if (m.min) this.emit('toast', '先处理收起来的窗口'); return true; },
      overScreens: (w, why) => { store.del(SAVE); this.emit('over', w, why); },
      timedOver: (why = '时间到') => { const a = E.S.players.filter(q => q.alive).sort((x, y) => E.valuation(y) - E.valuation(x)); E.gameOver(a[0], `${why}，按估值算分（$${E.valuation(a[0])}）`); },
      // 骰子转 0.7 秒；棋子不做飞行动画（返回 false 时引擎一格一格走，每格重画一次）
      FX: { ok: () => false, dice: d => new Promise(r => { this.emit('dice', d); this.setTimeout(r, 700); }), pawnStart: () => false, pawnHop: later, pawnEnd: later, flyStart: () => false, flyGo: later, flyEnd: later, ug: later, dealIn: none },
      SQFX: {}, MOVE_TO: null, __set_MOVE_TO: none, __set_MODAL_CUR: none, __set_CARD_DEAL: v => { this.deal = v; },
    });
    Object.defineProperty(UI, 'CARD_DEAL', { get: () => self.deal });
    Object.defineProperty(UI, 'MODAL_CUR', { get: () => self.modal });
    Object.defineProperty(UI, 'VIEW_CUR', { get: () => null });
  }

  // ---------- 开局 / 继续 ----------
  start(form) { const { E } = this; NG.newGame(E, NG.makeCfg(E, form)); this.fresh = true; this.save(); }
  resume() { return NG.restore(this.E, store.get(SAVE)); }
  // 对局页准备好以后调：新开的局先挑角色、看角色卡
  async begin() {
    const { E } = this, S = E.S; this.render();
    if (!this.fresh) return; this.fresh = false;
    if (S.cfg.rolePick) { await NG.roleDraft(E, s => this.ask(s)); this.save(); this.render(); }
    const hw = Math.max(0, S.players.findIndex(p => !E.isAI(p.id)));
    await this.ask({ who: hw, noAI: true, title: '角色分配', blocks: S.players.map(p => NG.roleBlock(E, E.roleOf(p), S.cfg, p)), buttons: [{ label: '开始', value: true, cls: 'pri' }] });
    this.render();
  }

  // ---------- 操作 ----------
  act(a) {
    const { E } = this, S = E.S; if (!S || this.dead) return;
    if (a === 'pause') return void E.toggleAiPause();
    if (E.isAI(S.cur)) return;
    if (a === 'roll') return void E.doRoll();
    if (a === 'end') return void E.endTurn();
    if (/^jail:/.test(a)) return void E.jailAct(a.slice(5));
    if (a === 'manage') return void E.uiAction(() => E.manage(E.cur()));
    const f = { trade: () => E.trade(), edpDialog: () => E.edpDialog(), activeAction: () => E.activeAction(), declareBankrupt: () => E.declareBankrupt(), buyReinvent: () => E.buyReinvent(), reiHand: () => E.reiHand(), refactorDebt: () => E.refactorDebt(), useRoleSkill: () => E.useRoleSkill(), wildDialog: () => E.wildDialog(), quizChallenge: () => E.quizChallenge(), quizAll: () => E.quizAll(), incOne: () => E.incOne(), incRand: () => E.incRand(), incAll: () => E.incAll(), buryIncident: () => E.buryIncident(), upHere: () => E.upHere(), capHere: () => E.capHere(), speedMenu: () => E.speedMenu(), setRsRate: () => E.setRsRate() }[a];
    if (f) E.uiAction(f); else console.error('unknown action', a);
  }
  tradeFor(to, i) { this.E.uiAction(() => this.E.trade({ to, want: i })); }
  async endNow() {
    const { E } = this, S = E.S; if (!S || S.over || !(S.phase === 'roll' || S.phase === 'post') || this.modal) return this.emit('toast', '结算中，等一下再点');
    const ok = await this.ask({ local: true, cancelable: true, title: '现在结算？', html: '<p>按每家的估值（现金 + 服务、升级、架构的价值 − 技术债）排名，估值最高的赢。结算后这一局就结束了。</p>', buttons: [{ label: '现在结算', value: true, cls: 'pri' }, { label: '再打会儿', value: false }] });
    if (ok && !S.over) { E.log('🏁 大家决定现在结算'); E.UI.timedOver('大家决定现在结算'); }
  }
}
// 当前这一局，页面之间共用
let cur = null, lib = null;
module.exports = {
  Session, SAVE,
  current: () => cur,
  open() { if (cur) cur.dispose(); cur = new Session(); return cur; },
  close() { if (cur) cur.dispose(); cur = null; },
  data() { if (!lib) lib = new Session(); return lib.E; },   // 开局页、图鉴只查数据用的实例
  saved() {
    try { const s = JSON.parse(store.get(SAVE)); if (s && s.layoutVer === 2 && !s.over && s.players && s.players.length) return { round: s.round, names: s.players.map(p => plain(p.name)) }; } catch (e) { /* 没有存档 */ }
    return null;
  },
  store,
};
