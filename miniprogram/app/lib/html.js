// 引擎拼的弹窗正文是网页 HTML。小程序不能直接用，这里转成一组「块」：
//   { t: 'rich', nodes }            普通文字、表格、列表，交给 <rich-text>
//   { t: 'acts', nodes, btns }      带按钮的一行（资产管理里的一块服务、部署点数的技能），按钮是原生的
//   { t: 'card' | 'prop', … }       卡面、服务详情：引擎调 UI.cardHtml / UI.propInfoHtml 时放的占位标签，由组件自己画
const ENT = { amp: '&', lt: '<', gt: '>', quot: '"', apos: "'", nbsp: ' ' };
const decode = s => s.replace(/&(#x?[0-9a-f]+|\w+);/gi, (m, k) => k[0] === '#' ? String.fromCodePoint(/^#x/i.test(k) ? parseInt(k.slice(2), 16) : +k.slice(1)) : ENT[k] || m);
const VOID = new Set(['br', 'img', 'input', 'hr', 'path', 'mpcard', 'mpprop']);
const DROP = new Set(['svg', 'img', 'script', 'style', 'time', 'input']);
const BLOCK = new Set(['p', 'div', 'ul', 'ol', 'table', 'h4', 'h3', 'details']);

function parse(html) {
  const root = { tag: '', attrs: {}, kids: [] }, stack = [root], re = /<!--[\s\S]*?-->|<(\/?)([a-z][\w-]*)((?:\s+[\w:@-]+(?:\s*=\s*(?:"[^"]*"|'[^']*'|[^\s>]+))?)*)\s*(\/?)>|([^<]+|<)/gi;
  let m;
  while ((m = re.exec(String(html == null ? '' : html)))) {
    const top = stack[stack.length - 1];
    if (m[5] != null) { top.kids.push({ text: decode(m[5]) }); continue; }
    if (!m[2]) continue;
    const tag = m[2].toLowerCase();
    if (m[1]) { for (let k = stack.length - 1; k > 0; k--) if (stack[k].tag === tag) { stack.length = k; break; } continue; }
    const attrs = {}; let a; const ar = /([\w:@-]+)(?:\s*=\s*(?:"([^"]*)"|'([^']*)'|([^\s>]+)))?/g;
    while ((a = ar.exec(m[3]))) attrs[a[1].toLowerCase()] = decode(a[2] != null ? a[2] : a[3] != null ? a[3] : a[4] != null ? a[4] : '');
    // 省掉的结束标签：<tr>、<td>、<li>、<p> 遇到同级的就收
    if (/^(tr|td|th|li|p)$/.test(tag)) for (let k = stack.length - 1; k > 0 && !/^(table|ul|ol|div)$/.test(stack[k].tag); k--) if (stack[k].tag === tag || (tag === 'tr' && /^t[dh]$/.test(stack[k].tag)) || (/^t[dh]$/.test(tag) && /^t[dh]$/.test(stack[k].tag))) { stack.length = k; break; }
    const n = { tag, attrs, kids: [] }; stack[stack.length - 1].kids.push(n);
    if (!VOID.has(tag) && !m[4]) stack.push(n);
  }
  return root;
}
const textOf = n => n.text != null ? n.text : DROP.has(n.tag) ? '' : n.tag === 'br' ? '\n' : n.kids.map(textOf).join('');
const has = (n, f) => f(n) || (n.kids || []).some(k => has(k, f));
const isBtn = n => n.tag === 'button', isMark = n => n.tag === 'mpcard' || n.tag === 'mpprop';

// rich-text 只认一部分标签：认得的留着，别的换成 span / div；样式用类名，写在 components/blocks/blocks.wxss
const KEEP = { b: 'strong', strong: 'strong', i: 'span', em: 'em', small: 'small', br: 'br', p: 'p', ul: 'ul', ol: 'ol', li: 'li', table: 'table', tbody: 'tbody', thead: 'thead', tr: 'tr', td: 'td', th: 'th', h3: 'h3', h4: 'h4', div: 'div', span: 'span', sup: 'sup', sub: 'sub' };
function rich(n) {
  if (n.text != null) return n.text ? [{ type: 'text', text: n.text }] : [];
  if (DROP.has(n.tag)) return [];
  if (n.tag === 'br') return [{ name: 'br' }];
  const kids = [].concat(...n.kids.map(rich)), name = KEEP[n.tag] || (n.tag === 'a' ? 'span' : BLOCK.has(n.tag) ? 'div' : 'span');
  if (n.tag !== 'td' && n.tag !== 'th' && !kids.length) return [];
  const c = (n.attrs.class || '').split(/\s+/), cls = ['r-' + n.tag];
  for (const k of ['muted', 'q', 'warn', 'hi', 'ok', 'bad', 'qbox', 'num']) if (c.includes(k)) cls.push('r-' + k);
  if (/text-align:\s*right/.test(n.attrs.style || '')) cls.push('r-num');
  const attrs = { class: cls.join(' ') };
  const col = (n.attrs.style || '').match(/(?:^|;)\s*color:\s*(#[0-9a-f]{6})/i); if (col) attrs.style = `color:${col[1]}`;
  for (const k of ['colspan', 'rowspan']) if (n.attrs[k]) attrs[k] = n.attrs[k];
  return [{ name, attrs, children: kids }];
}
// 按钮：里面有 <b> 的（部署点数的技能）标题是 <b>，其余当说明；灰着的、主按钮把悬停提示（title）写成说明，触屏没有悬停
function button(n) {
  const b = n.kids.find(k => k.tag === 'b'), dis = 'disabled' in n.attrs, c = n.attrs.class || '';
  const desc = b ? n.kids.filter(k => k !== b).map(textOf).filter(Boolean).slice(1).join('　') : dis || /\bpri\b/.test(c) ? n.attrs.title || '' : '';
  return { v: n.attrs['data-v'] || '', label: (b ? `${textOf(n.kids[0])}　${textOf(b)}` : textOf(n)).trim(), desc: desc.trim(), disabled: dis || !n.attrs['data-v'], cls: /\bpri\b/.test(c) ? 'pri' : /danger/.test(c) ? 'danger' : '' };
}
const buttonsIn = n => isBtn(n) ? [button(n)] : [].concat(...(n.kids || []).map(buttonsIn));
const without = (n, f) => n.text != null ? n : { tag: n.tag, attrs: n.attrs, kids: n.kids.filter(k => !f(k)).map(k => without(k, f)) };

function blocks(html) {
  const out = []; let buf = [];
  const flush = () => { const nodes = [].concat(...buf.map(rich)); buf = []; if (nodes.some(x => x.name || (x.text || '').trim())) out.push({ t: 'rich', nodes }); };
  const walk = n => {
    if (isMark(n)) { flush(); out.push(n.tag === 'mpcard' ? { t: 'card', kind: n.attrs.kind, id: +n.attrs.id } : { t: 'prop', i: +n.attrs.i, buying: n.attrs.buying === '1' }); return; }
    if (n.text != null || !has(n, k => isBtn(k) || isMark(k))) { buf.push(n); return; }
    if (isBtn(n)) { flush(); const l = out[out.length - 1]; if (l && l.t === 'acts' && !l.nodes.length) l.btns.push(button(n)); else out.push({ t: 'acts', nodes: [], btns: [button(n)] }); return; }
    if (n.tag === 'table') {   // 带按钮的表（资产管理）：表头不要，一行一张小卡，第一格当标题，其余格子连成一行说明
      flush();
      const rows = []; const find = x => (x.kids || []).forEach(k => k.tag === 'tr' ? rows.push(k) : find(k)); find(n);
      for (const r of rows) {
        const td = r.kids.filter(k => k.tag === 'td'); if (!td.length) continue;
        const extra = td.slice(1).map(c => textOf(without(c, isBtn)).trim()).filter(Boolean);
        out.push({ t: 'acts', title: textOf(td[0]).trim(), nodes: extra.length ? [{ name: 'div', attrs: { class: 'r-div r-muted' }, children: [{ type: 'text', text: extra.join(' · ') }] }] : [], btns: buttonsIn(r) });
      }
      return;
    }
    if (n.tag === 'p') { flush(); out.push({ t: 'acts', nodes: rich(without(n, isBtn)), btns: buttonsIn(n) }); return; }
    n.kids.forEach(walk);
  };
  parse(html).kids.forEach(walk); flush();
  return out;
}
const strip = html => textOf(parse(html)).replace(/[ \t]+/g, ' ').trim();
// 标签前面的表情符号（引擎日志、标题里带的）界面上不要，和网页版的 clean 一样
const plain = html => strip(html).replace(/^(?:[\u2190-\u2BFF\u{1F000}-\u{1FAFF}\uFE0F\u200D\s])+/u, '');
module.exports = { blocks, strip, plain };
