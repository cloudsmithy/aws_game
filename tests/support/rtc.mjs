import { expect } from '@playwright/test';

// 只替换公网信令及 PeerJS 传输适配；实际 WebRTC DataChannel、入房、鉴权、状态与 UI 处理器均来自发布页。
export async function connectRTC(host, client, hello) {
  const { offer, index } = await host.evaluate(async () => {
    window.rtcLinks ||= [];
    const pc = new RTCPeerConnection({ iceServers: [] }), channel = pc.createDataChannel('game', { ordered: true });
    const conn = { open: false, send: m => channel.send(typeof m === 'string' ? m : JSON.stringify(m)), close: () => channel.close() };
    channel.onopen = () => { conn.open = true; };
    channel.onmessage = e => MP.onHostMsg(conn, JSON.parse(e.data));
    channel.onclose = () => { conn.open = false; MP.onHostClose(conn); };
    const index = rtcLinks.push({ pc, channel, conn }) - 1;
    const gathered = new Promise(r => { pc.onicecandidate = e => { if (!e.candidate) r(); }; });
    await pc.setLocalDescription(await pc.createOffer()); await gathered;
    return { offer: pc.localDescription.toJSON(), index };
  });
  const answer = await client.evaluate(async offer => {
    window.received ||= []; window.sent ||= []; window.rtcPeers ||= [];
    const pc = new RTCPeerConnection({ iceServers: [] }); rtcPeers.push(pc);
    pc.ondatachannel = e => {
      const channel = window.rtcChannel = e.channel;
      const conn = { open: channel.readyState === 'open', send: m => { sent.push(m); channel.send(typeof m === 'string' ? m : JSON.stringify(m)); }, close: () => channel.close() };
      MP.hostConn = conn;
      channel.onopen = () => { conn.open = true; };
      channel.onmessage = e => { if (MP.hostConn !== conn) return; const m = JSON.parse(e.data); received.push(m); MP.onClientMsg(m); };
      channel.onclose = () => { if (MP.hostConn !== conn) return; conn.open = false; MP.gone = true; MPFX.cancel(); if (S && S.players) render(); };
    };
    await pc.setRemoteDescription(offer);
    const gathered = new Promise(r => { pc.onicecandidate = e => { if (!e.candidate) r(); }; });
    await pc.setLocalDescription(await pc.createAnswer()); await gathered; return pc.localDescription.toJSON();
  }, offer);
  await host.evaluate(({ index, answer }) => rtcLinks[index].pc.setRemoteDescription(answer), { index, answer });
  // DCEP 握手两端并非同时 open；CI 已出现房主 open 后客户端仍 connecting 超过默认 5 秒。
  // 仅为真实握手留出 15 秒，不重试建连；超时报告双端 ICE/连接/通道状态。
  await expect.poll(async () => {
    const [hostState, clientState] = await Promise.all([
      host.evaluate(i => { const { pc, channel, conn } = rtcLinks[i]; return { ice: pc.iceConnectionState, connection: pc.connectionState, channel: channel.readyState, open: conn.open }; }, index),
      client.evaluate(() => { const pc = rtcPeers.at(-1); return { ice: pc.iceConnectionState, connection: pc.connectionState, channel: window.rtcChannel?.readyState ?? 'absent', open: !!MP.hostConn?.open }; })
    ]);
    return { host: hostState, client: clientState };
  }, { timeout: 15_000, message: '等待真实 WebRTC 双端通道完成握手' }).toMatchObject({
    host: { connection: 'connected', channel: 'open', open: true },
    client: { connection: 'connected', channel: 'open', open: true }
  });
  await client.evaluate(hello => { MP.myName = hello.name; MP.room = 'ABCDEF'; MP.watching = hello.mode === 'spectator'; MP.send(MP.hostConn, hello); }, hello);
  return index;
}

// re:Invent 牌堆、弃牌堆和 Health 牌堆里是哪几张房主不发（远端收到同样张数的 0，见 net/40c-sync.js 的 stateFor）：两边都只比张数
export const state = page => page.evaluate(() => S && JSON.parse(JSON.stringify({ ...S, diceQ: undefined, rei: S.rei && S.rei.map(() => 0), reiDisc: S.reiDisc && S.reiDisc.map(() => 0), inc: S.inc && S.inc.map(() => 0) })));
// 远端还没收到第一份状态时 S 是 null：返回 null 让 poll 接着等，不报错
export async function sameState(host, clients) {
  const expected = await state(host);
  for (const client of clients) await expect.poll(() => state(client)).toEqual(expected);
}

export async function world(browser, run, base = `http://127.0.0.1:${process.env.AWS_GAME_TEST_PORT || 8878}/`) {
  const contexts = [], errors = [];
  async function page(demo = false, viewport = { width: 1440, height: 900 }) {
    const context = await browser.newContext({ reducedMotion: 'no-preference', viewport }); contexts.push(context);
    const p = await context.newPage(); p.on('pageerror', e => errors.push(e.message));
    await p.goto(base + (demo ? '?demo=board' : ''));
    if (!demo) await p.evaluate(() => mpUI('join'));
    return p;
  }
  try { await run(page); expect(errors).toEqual([]); }
  finally { await Promise.all(contexts.map(c => c.close())); }
}

export async function hostGame(page) {
  const host = await page(true);
  await host.evaluate(() => {
    MP.role = 'host'; MP.room = 'ABCDEF'; MP.auth = 'player-secret'; mpUI('host');
    S.cur = 0; S.phase = 'roll'; S.cfg.ai = S.players.map(() => false); S.mpSeats = [1]; S.turnStartAt = 0;
    MP.seats[1] = { name: unesc(S.players[1].name), online: false, conn: null, key: 'seat-key' };
    MP.setWatching(true); render(); MP.pushState(true);
  });
  return host;
}
export async function observerHello(host, name = '受邀解说') {
  return { t: 'hello', mode: 'spectator', invite: await host.evaluate(() => MP.watchToken), name, delta: 1, walk: 1 };
}
