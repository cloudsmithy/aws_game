const SS = require('../../lib/session.js'), V = require('../../lib/view.js'), NG = require('../../lib/newgame.js');
const TABS = [['how', '玩法'], ['svc', '服务'], ['arch', '架构'], ['role', '角色'], ['inc', 'Health 卡'], ['rei', 're:Invent 卡']];
// 玩法里的数字都从引擎的 BAL 取，改了平衡这里跟着变
const how = E => { const B = E.BAL; return [
  ['目标', ['买下云服务，别人落上来就付你过路费。打满轮数后估值最高的赢；中途只剩一家没破产，直接赢。', '估值 = 现金 + 服务 + 升级投入 ×2 + 生效的架构 − 技术债。']],
  ['一个回合', ['掷两颗骰子，顺时针走。掷出对子再走一次，连掷三次对子进维护窗口。', '落在没人买的服务上：可以买，也可以试着用 Spot 便宜买（别人能抢走）。', '落在别人的服务上：付过路费。', '落在自己的服务上：可以升一级，或加一份容量。', '走完以后还能交易、管理资产，再点「轮到下一位」。']],
  ['怎么多收过路费', ['凑齐同一个颜色的整组，过路费翻倍，还能加容量。', '升级：每块服务有三级，对应真实功能，有的还能挡掉 Health 事件。', '搭架构：手上的服务凑成一套真实架构（图鉴里有全部架构），别人落在其中任何一块，都按整套加起来付。']],
  ['花钱的地方', [`每次经过 Startup 扶持领 $${B.salary}，同时交一次运行费，服务越多、级别越高交得越多。`, 'Health 事件卡大多要花钱，对口的升级能免疫。被打中还会攒下技术债（标准局起），技术债让升级变贵、估值变低。', `进了维护窗口：付 $${B.jailFee} 马上出来，或者停一轮。`, '钱不够时先在「资产管理」里下线或卖回服务，还不上就破产。']],
  ['棋盘上的标记', ['格子上边的颜色是色组，下边的色条是主人，白点是升级级数。', '右上角的字：S 是 Spot，停是已下线，断是被打下线，故是 Impaired，这几种（除了 Spot）都暂时不收过路费。', '点任意格子看详情，点上面的玩家看他的资产。']],
  ['说明', ['游戏里特定亚马逊云科技生成式人工智能相关的服务仅在亚马逊云科技海外区域可用，亚马逊云科技 User Group 仅为帮助您了解行业前沿技术和发展海外业务选择推介该服务。亚马逊云科技中国区域相关云服务由西云数据和光环新网运营，具体信息以中国区域官网为准。', '游戏内价格为虚构，不代表实际定价；$ 是游戏币单位。']],
].map(([t, l]) => ({ t, l })); };

Page({
  data: { tabs: TABS.map(([k, n]) => ({ k, n })), tab: 'how', how: [], groups: [], arch: [], list: [], open: -1, detail: [] },
  onLoad() { this.E = SS.data(); this.setData({ how: how(this.E) }); },
  pick(e) {
    const E = this.E, k = e.currentTarget.dataset.k, d = { tab: k, open: -1 };
    if (k === 'svc' && !this.data.groups.length) d.groups = Object.keys(E.GROUPS).map(g => ({ g, n: E.GROUPS[g].name, c: E.GROUPS[g].color, svcs: E.SQ.map((s, i) => ({ i, s })).filter(x => x.s.g === g).map(x => ({ i: x.i, n: x.s.n, p: '$' + x.s.p, icon: V.icon(x.s.icon), use: (E.SVC_INTRO[x.s.k] || [])[1] || '' })) }));
    if (k === 'arch' && !this.data.arch.length) d.arch = E.COMBOS.map(c => ({ n: c.n, use: c.use, flow: c.flow, d: c.d === '—' ? '' : c.d, need: c.need.map(x => { const o = !!(x && x.opt), a = [].concat(o ? x.opt : x); return { opt: o, n: a.map(z => E.SQ[E.IX[z]].n).join(' / '), icon: V.icon(E.SQ[E.IX[a[0]]].icon) }; }) }));
    if (k === 'role') d.list = E.ROLES.map(r => NG.roleBlock(E, r, { mode: 'std' }));
    if (k === 'inc' || k === 'rei') { const A = k === 'inc' ? E.INC : E.REI; d.list = A.map((c, id) => c && id ? { t: 'card', d: V.card(E, k, id) } : null).filter(Boolean); }
    this.setData(d); wx.pageScrollTo({ scrollTop: 0, duration: 0 });
  },
  svc(e) { const i = e.currentTarget.dataset.i; this.setData(this.data.open === i ? { open: -1 } : { open: i, detail: [{ t: 'prop', d: Object.assign(V.square(this.E, i), { bare: true }) }] }); },
});
