// 开一局、读档、三选一挑角色。规则和网页版 web/src/ui/28-setup-save.js 的 newGame / rolesRecalc / resumeGame 一样
// （那几个函数写在界面文件里，进不了引擎包，这里重写一份；tests/newgame.test.mjs 用同一个随机种子逐项比对，两边不一样就报错）
const { plain } = require('./html.js');
const MODES = [
  { k: 'party', n: '娱乐模式', d: '只留 20 个常用服务，其余变成盲盒格。经过起点、掷出对子都送卡，没有技术债和下线。', rounds: 10, mul: '1.5' },
  { k: 'basic', n: '入门局', d: '基础规则：买服务、升级、运行费、维护窗口、Spot 购买。第一次玩选这个。', rounds: 15, mul: '1' },
  { k: 'std', n: '标准局', d: '再加技术债、升级附加费、季度财报；前 2 轮有新账户保护期，每笔过路费最多 $50。', rounds: 15, mul: '1' },
  { k: 'full', n: '完整局', d: '再加主动行动、完整交易、Savings Plans / 预留实例。', rounds: 15, mul: '1' },
  { k: 'study', n: '学习模式', d: '标准局规则 + 边玩边答题、错题本，不限轮数。没选题库时用云从业者题库。', rounds: 0, mul: '1' },
  { k: 'hell', n: '地狱模式', d: '完整局规则，玩法扩展和题库全开，卡牌 ×2，过路费每 5 轮再涨，每个角色多一条限制。', rounds: 15, mul: '2' },
];

// form：开局页的选择 { names[], ai[], rs[], mode, dlc[], winWA, winRounds, rounds, winTimed, minutes, learn, rolePick, cardMul }
function makeCfg(E, form) {
  const n = form.names.length, mode0 = form.mode, mode = ['party', 'study', 'hell'].includes(mode0) ? mode0 : 'normal';
  const names = form.names.map((x, k) => String(x || '').replace(/\s+/g, ' ').trim().slice(0, 12) || (form.ai[k] ? `电脑 ${k + 1}` : `玩家 ${k + 1}`));
  names.forEach((x, k) => { let m = 2; while (names.slice(0, k).includes(names[k])) names[k] = `${x} ${m++}`; });
  const dlc = form.dlc.slice(), isQ = k => E.DLC[k] && E.DLC[k].quiz;
  let learn = !!form.learn || dlc.some(isQ);
  if (mode === 'study') { learn = true; if (!dlc.some(isQ)) dlc.push('qclf'); }
  const rs = dlc.includes('reseller') ? Array.from({ length: n }, (_, k) => !!(form.rs || [])[k]) : [];
  const clamp = (v, lo, hi, d) => Math.min(hi, Math.max(lo, Math.round(+v) || d));
  const cfg = { names, mode, cardMul: form.cardMul || '1', ai: Array.from({ length: n }, (_, k) => !!form.ai[k]), dlc, diff: mode === 'party' ? 'basic' : mode === 'study' ? 'std' : mode0, wa: !!form.winWA, timed: !!form.winTimed, roundLimit: mode === 'study' ? 0 : form.winRounds ? clamp(form.rounds, 5, E.MAX_ROUNDS, 15) : E.MAX_ROUNDS, minutes: clamp(form.minutes, 5, 600, 90), learn, rs, rolePick: !!form.rolePick, anim: '' };
  if (mode === 'hell') E.hellCfg(cfg);
  return cfg;
}
// 开局前查一遍，返回要提示的话；没问题返回 ''
function checkForm(E, form) {
  const n = form.names.length, max = Math.floor(n / 2), rs = form.dlc.includes('reseller') ? (form.rs || []).slice(0, n).filter(Boolean).length : 0;
  if (rs > max) return `${n} 人局最多 ${max} 个代理商`;
  if (form.dlc.includes('reseller') && !rs && form.mode !== 'hell') return '开了代理商模式，要先选哪个座位当代理商';
  return '';
}
function resellerCash(E, S, cfg) {
  if (!E.BAL.rsCashSum || cfg.mode === 'party') return;
  const cs = S.players.filter(q => !q.reseller), tot = cs.reduce((a, q) => a + q.startCash, 0);
  S.players.filter(q => q.reseller).forEach(q => { q.cash = q.startCash = E.rsShort(cfg) ? q.startCash + (E.BAL.rsLimitPer || 0) * cs.length : tot; });
}
function newGame(E, cfg) {
  const { INC, REI, ROLES, shuffle, IX } = E, has = k => (cfg.dlc || []).includes(k);
  if (has('reseller') && !(cfg.rs || []).some(Boolean)) cfg.dlc = cfg.dlc.filter(k => k !== 'reseller');
  const rsOn = has('reseller'), isRs = k => rsOn && !!(cfg.rs || [])[k];
  const cust = shuffle(ROLES.filter(r => !r.rs)), rss = shuffle(ROLES.filter(r => r.rs));
  const deal = (pool, rs) => pool.shift() || (pool.push(...shuffle(ROLES.filter(r => !r.rs === !rs))), pool.shift());
  const deck = A => shuffle(Array.from({ length: A.length - 1 }, (_, k) => k + 1).filter(k => !A[k].dlc || has(A[k].dlc)));
  E.__set_S({
    cfg, layoutVer: 2, tk: 100, players: [], props: {}, pot: 0, cur: 0, round: 1, phase: 'roll', doubles: 0, again: false,
    lastDice: [0, 0], lastSq: null, quarterCount: 0, actionUsed: false, log: [], over: false, winner: null, qSeen: {},
    inc: deck(INC), incDisc: [], traps: [], rei: deck(REI), reiDisc: [],
    endAt: cfg.timed ? Date.now() + cfg.minutes * 60000 : null,
  });
  const S = E.S;
  E.__set_AI_PAUSE(false); E.applyBal(); E.OWNABLE.forEach(E.resetProp);
  cfg.names.forEach((name, k) => {
    const r = isRs(k) ? deal(rss, true) : deal(cust, false);
    S.players.push(E.makePlayer(k, name, r, E.roleCash(r, cfg), isRs(k)));
    const r53 = S.props[IX.route53];
    if (r.id === 'unicorn' && cfg.mode !== 'hell' && r53.owner == null) { r53.owner = k; r53.paid = 0; }
  });
  resellerCash(E, S, cfg);
  S.players.forEach((q, k) => { q.seatBonus = (E.BAL.seatBonus || 0) * k; q.cash += q.seatBonus; });
  if (E.dlcOn('speed')) E.speedTurnStart(S.players[0]);
  E.log(`🎬 游戏开始：${S.players.map(p => `${E.nm(p)}（${E.roleOf(p).n}）`).join('、')}`);
  if (S.players.some(q => q.seatBonus)) E.log(`后走补贴：${S.players.filter(q => q.seatBonus).map(q => `${E.nm(q)} +$${q.seatBonus}`).join('、')}（1 号位先走，后面的人开局多领一点）`);
  E.rollRoundMul();
  S.t0 = Date.now(); S.valHist = []; E.valSnap();
  S.players.forEach(q => Object.assign(E.ST(q), { gain: E.GAIN0(), dice: { n: 0, pips: 0, dbl: 0 }, low: { cash: q.cash, r: 1 } }));
}
function rolesRecalc(E) {
  const S = E.S, cfg = S.cfg, r53 = S.props[E.IX.route53];
  S.players.forEach(q => { q.cash = q.startCash = E.roleCash(E.roleOf(q), cfg); });
  if (r53.owner != null && !r53.level) { r53.owner = null; delete r53.paid; }
  const u = S.players.find(q => q.role === 'unicorn'); if (u && cfg.mode !== 'hell') { r53.owner = u.id; r53.paid = 0; }
  resellerCash(E, S, cfg);
  S.players.forEach(q => { q.cash += q.seatBonus || 0; Object.assign(E.ST(q), { low: { cash: q.cash, r: 1 } }); });
  S.valHist = []; E.valSnap();
}
const roleBlock = (E, r, cfg, p) => ({ t: 'role', id: r.id, who: p ? { n: plain(p.name), c: p.color } : null, n: r.n, cash: p ? p.cash : E.roleCash(r, cfg), bonus: p ? p.seatBonus || 0 : 0, rs: !!r.rs, ab: plain(r.ab), wk: plain(r.wk), sk: r.sk ? `「${r.sk.n}」${plain(r.sk.d)}` : '', hell: cfg.mode === 'hell' ? r.hell || '' : '' });
// 三选一挑角色：按座位顺序，每人从没被挑走的里看 3 张；电脑随机挑
async function roleDraft(E, ask) {
  const S = E.S, used = new Set(), pools = [false, true].map(rs => E.shuffle(E.ROLES.filter(r => !!r.rs === rs)));
  for (const p of S.players) {
    const pool = pools[p.reseller ? 1 : 0]; let opts = pool.filter(r => !used.has(r.id)).slice(0, 3);
    if (!opts.length) opts = E.shuffle(pool.slice()).slice(0, 3);
    let pick = opts[0];
    if (opts.length > 1 && !E.isAI(p.id)) {
      const v = await ask({ who: p.id, noAI: true, title: `${p.name} 挑一个角色`, blocks: opts.map(r => roleBlock(E, r, S.cfg)), buttons: opts.map((r, k) => ({ label: `选「${r.n}」`, value: k, cls: k ? '' : 'pri' })) });
      pick = opts[v] || opts[0];
    } else if (opts.length > 1) pick = opts[E.rnd(opts.length)];
    used.add(pick.id); p.role = pick.id;
  }
  rolesRecalc(E);
  E.log(`🎴 三选一挑好了角色：${S.players.map(q => `${E.nm(q)}（${E.roleOf(q).n}）`).join('、')}`);
}
// 读档。返回 false：没有存档或读不出来
function restore(E, json) {
  let s = null; try { s = JSON.parse(json); } catch (e) { return false; }
  if (!s || s.layoutVer !== 2 || s.over || !s.cfg || typeof s.props !== 'object' || !Array.isArray(s.players) || !s.players.length) return false;
  E.__set_S(s); E.applyBal();
  if (s.t0 && s.tSave) s.tOff = (s.tOff || 0) + Math.max(0, Date.now() - s.tSave);
  delete s.edp; s.moving = null; s.turnStartAt = Date.now(); delete s.cardMul; s.histSq = null;
  if (s.phase !== 'roll' && s.phase !== 'post') { s.phase = 'post'; s.diceQ = null; }
  if (s.endAt && s.leftMs != null) s.endAt = Date.now() + s.leftMs;   // 限时局：离开时停表，回来接着计
  delete s.leftMs;
  return true;
}
module.exports = { MODES, makeCfg, checkForm, newGame, rolesRecalc, roleDraft, roleBlock, restore };
