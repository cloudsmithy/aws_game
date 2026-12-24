// 把引擎的状态 S 整理成界面直接能画的数据。只算不画，不改状态。
const { plain } = require('./html.js');
const W = 11, H = 15;   // 竖屏棋盘：11 列 × 15 行（网页版横着放是 15 × 11）
const icon = k => k ? `/assets/icons/${k}.svg` : '';
// 起点在左下角，顺时针：左边往上 → 上边往右 → 右边往下 → 下边往左
function pos(i) {
  if (i < H) return [0, H - 1 - i];
  if (i < H + W - 1) return [i - H + 1, 0];
  if (i < 2 * H + W - 2) return [W - 1, i - (H + W - 2)];
  return [W - 1 - (i - (2 * H + W - 3)), H - 1];
}
const usd = v => { v = Math.round(v || 0); return (v < 0 ? '−$' : '$') + Math.abs(v); };
const layout = E => E.SQ.map((s, i) => { const [x, y] = pos(i); return { i, l: x * 100 / W, t: y * 100 / H, icon: icon(s.icon), gc: s.t === 'prop' ? E.GROUPS[s.g].color : s.t === 'util' ? '#545b64' : '', sp: s.t !== 'prop' && s.t !== 'util', n: s.n }; });

function board(E) {
  const S = E.S;
  return { cells: E.SQ.map((s, i) => {
    const pr = S.props[i], o = pr && pr.owner != null ? S.players[pr.owner] : null, hid = E.isHidden(i);
    return {
      oc: o ? o.color : '', lv: pr ? pr.level : 0, hid,
      mark: !pr ? '' : pr.ddos != null ? '断' : pr.offline ? '停' : pr.impaired ? '故' : pr.spot ? 'S' : '',
      toks: S.players.filter(q => q.alive && q.pos === i).map(q => ({ c: q.color, n: q.id + 1 })), cur: S.players[S.cur].pos === i && !S.over,
    };
  }) };
}
const players = E => { const S = E.S; return S.players.map(q => ({ id: q.id, n: plain(q.name), c: q.color, cash: usd(q.cash), net: usd(E.netWorth(q)), cur: q.id === S.cur && !S.over, dead: !q.alive, tag: !q.alive ? '出局' : q.jail !== null ? '维护' : q.skip ? '停一轮' : q.debt.length ? '欠款' : E.isAI(q.id) ? '电脑' : '' })); };

const MODE_N = { party: '娱乐模式', study: '学习模式', hell: '地狱模式' }, DIFF_N = { basic: '入门局', std: '标准局', full: '完整局' };
const left = S => { const s = Math.max(0, Math.round((S.endAt - Date.now()) / 1000)); return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`; };
// 棋盘中间：第几轮、轮到谁、骰子、停在哪、最近的日志；main 是底栏的主按钮
function center(g) {
  const { E } = g, S = E.S, p = E.cur(), ai = E.isAI(S.cur), idle = S.phase === 'roll' || S.phase === 'post';
  let main;
  if (S.over) main = [{ act: 'result', label: '看排名', pri: true }];
  else if (ai) main = [{ act: '', label: E.AI_PAUSE ? `${plain(p.name)} 已暂停` : `${plain(p.name)} 在玩…`, disabled: true, pri: true }, { act: 'pause', label: E.AI_PAUSE ? '继续' : '暂停' }];
  else if (S.phase === 'roll' && E.rfJailed(p)) main = [{ act: 'jail:stay', label: '停这一轮', pri: true }];
  else if (S.phase === 'roll' && p.jail !== null) {
    const poor = p.cash < E.BAL.jailFee;
    main = [{ act: 'jail:pay', label: `付 $${E.BAL.jailFee} 出来`, pri: !poor, disabled: poor }, { act: 'jail:stay', label: '停这一轮', pri: poor }];
    if (E.availCard(p, 'ES')) main.unshift({ act: 'jail:es', label: '用支持卡' });
  } else if (S.phase === 'roll') main = [{ act: 'roll', label: S.again ? '对子，再掷一次' : '掷骰子', pri: true }];
  else if (S.phase === 'post') main = [{ act: 'end', label: '轮到下一位', pri: true }];
  else main = [{ act: '', label: '结算中…', disabled: true, pri: true }];
  const status = S.over ? '这一局结束了' : p.jail !== null ? '在维护窗口里' : S.phase === 'busy' ? '结算中' : S.phase === 'post' ? '结算完了' : S.again ? '掷出对子，再掷一次' : ai ? '准备掷骰子' : '轮到你掷骰子';
  const s = E.SQ[p.pos], pr = S.props[p.pos], o = pr && pr.owner != null ? S.players[pr.owner] : null;
  let here = '';
  if (E.isHidden(p.pos)) here = '盲盒格';
  else if (o) { const r = E.shownRent(p.pos); here = `${plain(o.name)} 的，过路费 ${plain(r.txt)}`; } else if (pr) here = `没人买，$${s.p}`; else here = plain(s.d);
  const lh = !ai && S.phase === 'post' ? E.landHere(p) : null, quick = [];
  if (lh != null) {
    const u = E.upgradeInfo(p, lh, true), c = E.capInfo(p, lh);
    if (u.ok) quick.push({ act: 'upHere', label: `升到第 ${u.next} 级 $${u.total}`, disabled: p.cash < u.total });
    if (c.ok) quick.push({ act: 'capHere', label: `加 1 个${E.capU(s.k)} $${c.cost}`, disabled: p.cash < c.cost });
  }
  return {
    round: `第 ${S.round}${S.cfg.roundLimit ? ' / ' + S.cfg.roundLimit : ''} 轮`, mode: MODE_N[S.cfg.mode] || DIFF_N[S.cfg.diff], left: S.endAt && !S.over ? left(S) : '',
    who: { n: plain(p.name), c: p.color, no: p.id + 1 }, status, dice: S.lastDice, here: { i: p.pos, n: E.isHidden(p.pos) ? '盲盒' : s.n, icon: icon(s.icon), t: here }, quick, pot: usd(S.pot),
    log: S.log.slice(0, 6).map((l, k) => ({ k: (S.logSeq || 0) - k, t: plain(l) })), main, idle: idle && !ai && !S.over, busy: S.phase === 'busy',
  };
}
// 「操作」面板里的按钮：和网页版右栏「这回合还能做什么」+ 中间那排按钮同一套条件（ui/27d-side.js、ui/27c-center.js）
// why：现在不能点的原因；desc：点了会怎样
function actions(g) {
  const { E } = g, S = E.S, p = E.cur(), out = [], idle = S.phase === 'roll' || S.phase === 'post';
  if (S.over || E.isAI(S.cur)) return out;
  const poor = c => p.cash < c ? `现金不够 $${c}` : '', add = (id, label, desc, why = '', cls = '') => out.push({ id, label, desc, why: idle ? why : '结算中，等一下', cls });
  const foes = E.chFoes(p), n = foes.length;
  add('manage', '资产管理', '升级、加容量、下线、卖回');
  add('trade', '交易', '和别的玩家换服务、换现金');
  const r = E.roleOf(p);
  if (r.sk) add('useRoleSkill', `专属技能「${r.sk.n}」`, plain(r.sk.d), p.skillUsed ? '这局已经用过了' : E.BAL.noSkill ? '这个模式没有专属技能' : plain(E.skillWhy(p)));
  if (E.F.actions()) add('activeAction', '主动行动', '演练、查看后面的 Health 卡、重构、迁移，每回合一件', E.actionWhy(p));
  if (E.F.debt() && p.techDebt > 0) add('refactorDebt', `清技术债 $${E.refactorCost(p)}`, `现在有 ${p.techDebt} 个，清掉 1 个；清完进维护窗口停一轮`, poor(E.refactorCost(p)));
  if ((E.F.full() || E.dlcOn('finops')) && p.role !== 'indie') add('edpDialog', 'Savings Plans / 预留实例', '承诺用量，换运行费折扣', plain(E.edpWhy(p)));
  if (E.dlcOn('speed')) add('speedMenu', `部署点数 ${p.speed}/${E.SPEED_MAX}`, '花点数发动技能，6 点、12 点是 DDoS');
  if (p.reseller) add('setRsRate', `转售价 ${Math.round(E.rsRate(p) * 100)}%`, '客户从你手里买服务的价格');
  if (p.jail === null && !S.reiBought && E.reiLeft()) add('buyReinvent', `抽 re:Invent 卡 $${E.reiBuyCost(p)}`, '每回合一次', poor(E.reiBuyCost(p)));
  if (E.handOk(p)) add('reiHand', `手牌（${E.handOf(p).length} 张）`, '打出、卖掉，或者弃牌往前走 1–3 格');
  if (E.wildFree(p).length && E.wildTargets(p).length) add('wildDialog', '用万能服务', '补上架构里缺的一块');
  if (E.incSendOk(p)) {
    const c = E.incSendCost(p);
    add('incOne', `让对手抽 Health 卡 $${c}`, n > 1 ? '指定一位；每圈一次' : '每圈一次', poor(c));
    if (n > 1) { add('incRand', `随机一人抽 Health 卡 $${c}`, '和上面共用每圈一次', poor(c)); add('incAll', `每位对手都抽一张 $${c * 2}`, '和上面共用每圈一次', poor(c * 2)); }
  }
  if (E.buryOk(p)) add('buryIncident', `埋 Health 卡 $${E.incSendCost(p)}`, '埋在这回合走过的服务格上，谁停上去谁翻开', poor(E.incSendCost(p)));
  if (p.chTurn !== E.turnKey() && n) {
    if (!p.chUsed) add('quizChallenge', `出题考一位对手 $${E.CH_COST}`, `答对他拿走 $${E.CH_COST}，答错赔你 $${E.CH_WIN}；每局一次`, E.canChallenge(p) ? '' : poor(E.CH_COST) || '现在不能出题');
    if (n > 1) { const w = E.chaWait(p); add('quizAll', `考全场 $${E.CHA_COST * n}`, `每人答对拿走 $${E.CHA_COST}，答错赔你 $${E.CHA_WIN}；每 3 圈一次`, w ? `还要再经过 ${w} 次 Startup 扶持` : poor(E.CHA_COST * n)); }
  }
  add('declareBankrupt', '宣告破产', '认输出局，资产交回亚马逊云科技', '', 'danger');
  return out;
}

// 一格的详情（点格子、买地窗共用）
function square(E, i, buying) {
  const S = E.S, s = E.SQ[i], pr = S && S.props[i];
  if (S && E.isHidden(i)) return { i, n: '盲盒格', icon: icon(s.icon), text: '娱乐模式只留常用服务，这一格变成盲盒：停在上面随机抽一张卡，金额翻倍。' };
  if (s.t !== 'prop' && s.t !== 'util') return { i, n: s.n, icon: icon(s.icon), text: plain(s.d) };
  const o = pr && pr.owner != null ? S.players[pr.owner] : null, it = E.SVC_INTRO[s.k], ha = E.haTag(i), g = E.GROUPS[s.g];
  const lv = l => { const u = l ? s.upg[l - 1] : null; return { l, n: l ? u[0] : E.lvName(i, 0), d: u ? u[3] || '' : '', eff: l ? plain(E.effLabel(i, l)) : '', cost: l ? `$${E.upCost(i, l)}` : '', rent: S ? E.rentTxt(i, l) : '', run: S ? `$${E.runIfMine(i, () => E.runAt(i, l))}` : '', cur: !!pr && !!o && pr.level === l }; };
  const v = { i, n: s.n, icon: icon(s.icon), gc: g.color, sub: `${s.t === 'util' ? '按用量收费' : E.grpN(s.g)} · ${E.TYPE_N[s.type]} · ${E.BILL_N[s.bill]}`, price: `$${s.p}`, is: it ? it[0] : '', use: it ? it[1] : '', ha: ha ? { t: ha.t, d: ha.d } : null, levels: s.upg ? [0, 1, 2, 3].map(lv) : [], buying: !!buying, state: [], arch: [] };
  if (!S) return v;
  v.owner = o ? { n: plain(o.name), c: o.color, id: o.id, me: o.id === S.cur } : null;
  if (o) {
    const r = E.shownRent(i); v.rent = plain(r.txt) + (r.jr ? `（${r.jr.cs.map(c => `「${c.n}」`).join('')}联合收费）` : '');
    if (pr.ddos != null) v.state.push('下线中：不收过路费，运行费照交，也不算持有'); else if (pr.offline) v.state.push(`已下线：不收过路费，满 ${E.OFFLINE_MIN} 轮自动恢复；别人落上来付原价 $${s.p} 就能买走`);
    if (pr.impaired) v.state.push('Impaired：暂停收过路费一整轮');
    if (pr.spot) v.state.push('Spot：别人出价够高可以抢走'); if (pr.cap) v.state.push(`${pr.cap} 个${E.capU(s.k)}`);
    v.can = o.id !== S.cur && !E.isAI(S.cur) && !S.over && !pr.level && !pr.cap && S.players[S.cur].alive;
  }
  v.run = `$${E.runIfMine(i)}`;
  const me = o || E.viewerP() || E.cur();
  v.arch = E.COMBOS.filter(c => E.comboOpen(c) && E.cAll(c).includes(i)).map(c => ({ n: c.n, have: c.ix.length - E.comboMiss(me, c).length, all: c.ix.length, done: E.hasCombo(me, c.id), miss: E.comboMiss(me, c).map(x => E.slotOpen(x).map(k => E.SQ[k].n).join(' 或 ')).join('、') })).sort((a, b) => b.have / b.all - a.have / a.all);
  return v;
}
function card(E, kind, id) {
  const c = (kind === 'inc' ? E.INC : E.REI)[id]; if (!c) return null;
  const S = E.S, m = (S && S.cardMul) || 1;
  // 卡上的金额按这次的倍率算好（门槛类的「不超过 $300」不乘），和网页版 cardMulTxt 一样
  const mul = t => !t || Math.abs(m - 1) < .001 ? plain(t) : plain(t).replace(/\$(\d+)/g, (x, n, k, str) => /(不超过|低于|超过|原价|价格|以内|以上|最多|最少|高于|满)\s*$/.test(str.slice(Math.max(0, k - 6), k)) ? x : `$${Math.round(+n * m)}`);
  return { kind, id, icon: icon(c.art), n: plain(c.n), head: kind === 'inc' ? `Health 事件 · ${E.CATS[c.c]}` : `re:Invent${c.keep ? ' · 保留卡' : ''}`, eff: mul(String(c.e).replace(/^保留：/, '')), im: kind === 'inc' ? mul(c.im) : '', tip: plain(c.tip), mul: Math.abs(m - 1) >= .001 ? `卡牌倍率 ×${Math.round(m * 100) / 100}，上面的金额已经算好` : '' };
}
function player(E, id) {
  const S = E.S, p = S.players[id], r = E.roleOf(p), v = E.valBreak(p), own = E.ownedBy(p), open = E.COMBOS.filter(E.comboOpen), ps = E.pillars(p);
  const keep = p.cards.filter(c => !c.used).map(c => E.CARDN[c.id]).concat(p.coe.filter(t => !t.used).map(t => `复盘（${E.CATS[t.cat]}）`), p.drill.filter(t => !t.used).map(t => `演练（${E.CATS[t.cat]}）`));
  return {
    id, n: plain(p.name), c: p.color, no: id + 1, dead: !p.alive, role: { n: r.n, ab: plain(r.ab), wk: plain(r.wk), sk: r.sk ? `「${r.sk.n}」${plain(r.sk.d)}${p.skillUsed ? '（已用）' : ''}` : '', hell: S.cfg.mode === 'hell' ? r.hell || '' : '' },
    nums: [['现金', usd(p.cash)], ['总资产', usd(v.net)], ['估值', usd(v.val)], ['每圈运行费', usd(E.opCost(p))]].concat(p.debt.length ? [['欠款', usd(E.debtOf(p))]] : [], p.techDebt ? [['技术债', p.techDebt + ' 个']] : [], E.dlcOn('speed') ? [['部署点数', p.speed + '/' + E.SPEED_MAX]] : []),
    svcs: own.map(i => ({ i, n: E.SQ[i].n, icon: icon(E.SQ[i].icon), gc: E.GROUPS[E.SQ[i].g].color, lv: S.props[i].level, t: S.props[i].level ? E.lvName(i, S.props[i].level) : '未升级' })),
    arch: open.filter(c => E.hasCombo(p, c.id)).map(c => ({ n: c.n, done: true, miss: '' })).concat(open.filter(c => !E.hasCombo(p, c.id) && E.comboMiss(p, c).length === 1).map(c => ({ n: c.n, done: false, miss: E.slotOpen(E.comboMiss(p, c)[0]).map(i => E.SQ[i].n).join(' 或 ') }))),
    pillars: E.PILLARS.map((n, k) => ({ n, ok: !!ps[k], s: `${E.pillarScore(p)[k]}/${E.pillarNeed()}` })), wa: E.winWA(), keep,
  };
}
function result(E, w, why) {
  return { title: w ? `${plain(w.name)} 赢了` : '没有赢家', why: plain(why || ''), rows: E.finalRank(w).map((p, k) => {
    const v = E.valBreak(p);
    return { k: k + 1, n: plain(p.name), c: p.color, no: p.id + 1, role: E.roleOf(p).n, dead: !p.alive, val: usd(v.val), parts: [['现金', v.cash], ['服务', v.svc], ['升级 ×2', v.inv * 2], ['架构', v.arch], ['复盘', v.coe], ['技术债', -v.debt]].filter(x => x[1]).map(([n, x]) => `${n} ${usd(x)}`).join('　') };
  }) };
}
const logs = E => E.S.log.slice(0, 120).map((l, k) => ({ k, t: plain(l), m: E.logTime(l) }));
module.exports = { W, H, icon, layout, board, players, center, actions, square, card, player, result, logs, usd };
