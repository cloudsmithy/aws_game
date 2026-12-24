const SS = require('../../lib/session.js'), NG = require('../../lib/newgame.js'), { icon } = require('../../lib/view.js');
const FKEY = 'aws-tycoon-mp-form', COLORS = ['#e5484d', '#2f7cf6', '#1f9d55', '#9b5cf6'];
const DEF = { n: 3, names: ['', '', '', ''], ai: [false, true, true, true], rs: [false, false, false, false], mode: 'std', dlc: [], winWA: false, winRounds: true, rounds: 15, winTimed: false, minutes: 90, learn: false, rolePick: false, cardMul: '1' };
const MULS = [['1', '1 倍'], ['1.5', '1.5 倍'], ['2', '2 倍'], ['rand', '每轮随机']];

Page({
  data: { f: DEF, modes: NG.MODES, colors: COLORS, muls: MULS.map(x => x[1]), mulIdx: 0, dlcs: [], quizzes: [], rsOn: false, dlcOpen: false, saved: null, ver: '', err: '' },
  onLoad() {
    const E = SS.data(), v = E.GAME_VERSION;
    let f = null; try { f = JSON.parse(SS.store.get(FKEY)); } catch (e) { /* 第一次打开没有 */ }
    f = Object.assign({}, DEF, f && Array.isArray(f.names) && Array.isArray(f.ai) && Array.isArray(f.dlc) ? f : null); f.dlc = f.dlc.filter(k => E.DLC[k]);
    this.setData({ f, mulIdx: Math.max(0, MULS.findIndex(x => x[0] === f.cardMul)), dlcOpen: f.dlc.length > 0, ver: `${v.major}.${v.round}` });
    this.dlc();
  },
  onShow() { this.setData({ saved: SS.saved() }); },
  onShareAppMessage() { return { title: '云上大亨：用云服务盖楼收过路费', path: '/pages/home/home' }; },
  dlc() {
    const D = SS.data().DLC, all = Object.keys(D).map(k => ({ k, n: D[k].n.replace(/^题库：/, ''), d: D[k].d, icon: icon(D[k].icon), quiz: !!D[k].quiz, on: this.data.f.dlc.includes(k) }));
    this.setData({ dlcs: all.filter(x => !x.quiz), quizzes: all.filter(x => x.quiz), rsOn: this.data.f.dlc.includes('reseller') });
  },
  set(o) { const d = { err: '' }; for (const k in o) d['f.' + k] = o[k]; this.setData(d); },
  num(e) { this.set({ n: e.currentTarget.dataset.n }); },
  name(e) { this.set({ [`names[${e.currentTarget.dataset.i}]`]: e.detail.value }); },
  ai(e) { this.set({ [`ai[${e.currentTarget.dataset.i}]`]: e.detail.value }); },
  rs(e) { const i = e.currentTarget.dataset.i; this.set({ [`rs[${i}]`]: !this.data.f.rs[i] }); },
  mode(e) {   // 娱乐模式默认 10 轮、卡牌 1.5 倍，换成别的模式再改回来（和网页版开局页一样）
    const m = NG.MODES.find(x => x.k === e.currentTarget.dataset.k), old = NG.MODES.find(x => x.k === this.data.f.mode), o = { mode: m.k };
    if (this.data.f.rounds === (old.rounds || 15)) o.rounds = m.rounds || 15;
    if (this.data.f.cardMul === old.mul) { o.cardMul = m.mul; this.setData({ mulIdx: MULS.findIndex(x => x[0] === m.mul) }); }
    this.set(o);
  },
  flip(e) { const k = e.currentTarget.dataset.k; this.set({ [k]: !this.data.f[k] }); },
  val(e) { this.set({ [e.currentTarget.dataset.k]: e.detail.value }); },
  mul(e) { this.setData({ mulIdx: +e.detail.value }); this.set({ cardMul: MULS[e.detail.value][0] }); },
  openDlc() { this.setData({ dlcOpen: !this.data.dlcOpen }); },
  pickDlc(e) { const k = e.currentTarget.dataset.k, d = this.data.f.dlc, on = d.includes(k); this.set({ dlc: on ? d.filter(x => x !== k) : d.concat(k) }); this.dlc(); },
  guide() { wx.navigateTo({ url: '/pages/guide/guide' }); },
  form() { const f = this.data.f; return Object.assign({}, f, { names: f.names.slice(0, f.n), ai: f.ai.slice(0, f.n), rs: f.rs.slice(0, f.n) }); },
  start() {
    const f = this.form(), err = NG.checkForm(SS.data(), f);
    if (err) { this.setData({ err }); return void wx.showToast({ title: err, icon: 'none' }); }
    const go = () => { try { SS.store.set(FKEY, JSON.stringify(this.data.f)); } catch (e) { /* 存不下选择不影响开局 */ } SS.open().start(f); wx.navigateTo({ url: '/pages/game/game' }); };
    const s = SS.saved(); if (!s) return go();
    wx.showModal({ title: '上一局还没打完', content: `存档在第 ${s.round} 轮。开新局会把它丢掉。`, confirmText: '开新局', cancelText: '先不开', success: r => { if (r.confirm) go(); } });
  },
  resume() {
    if (SS.open().resume()) return void wx.navigateTo({ url: '/pages/game/game' });
    SS.close(); SS.store.del(SS.SAVE); this.setData({ saved: null }); wx.showToast({ title: '存档读不出来，已经清掉了', icon: 'none' });
  },
});
