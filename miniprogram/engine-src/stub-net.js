// 联机（net/40-host-sync.js、net/41-replay.js）的替身：小程序版只有同一台手机上轮流玩和电脑玩家
export const MP = { actor: null, role: null, seats: {}, mySeat: null, hostConn: null, walkSeq: 0, isRemote: () => false, hostPlays: () => false, send() { }, wbMark() { return null; } };
export const sfxAll = () => { }, fxAll = () => { }, fxCast = () => { }, fxPot = () => { };
