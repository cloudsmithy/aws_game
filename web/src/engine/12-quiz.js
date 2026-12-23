import { askQuestion, pickQuestion } from '../rules/06-qbank.js';
import { S } from './07-state.js';
import { ST } from './26b-retro.js';
import { MP } from '../net/40-host-sync.js';
// ================= 答题 =================
// inline：返回 { ok, html }，结果由调用方放进下一个窗（见 askQuestion）
export async function quiz(g, why, { inline = false } = {}) {
  const x = pickQuestion(g);
  const r = await askQuestion(x.q, x.id, why, { again: x.again, inline });
  if (r === 'skip') return inline ? { ok: false, html: '' } : false;
  const ok = inline ? r.ok : r;
  { const qp = S.players[MP.actor ?? S.cur]; if (qp) { ST(qp).quizN++; if (ok) ST(qp).quizOk++; } }
  return inline ? r : ok;
}

// 指定座位答一道题（不能跳过），对错由游戏判。电脑也答：题目、它选的答案、对错都在窗里看得到
export async function askSeat(t, g, why) {
  const a0 = MP.actor; MP.actor = t.id;
  try { const x = pickQuestion(g), ok = await askQuestion(x.q, x.id, why, { again: x.again, skip: false }), st = ST(t); st.quizN++; if (ok) st.quizOk++; return ok; } finally { MP.actor = a0; }
}
