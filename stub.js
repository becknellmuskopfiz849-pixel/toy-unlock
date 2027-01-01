/* Toy Web 解锁桩 —— 由 server.js 在 document-start 注入到 bilibilitoy 作品页 */
(function () {
  if (window.__toybox) return; window.__toybox = 1;
  var log = function () { try { console.log.apply(console, ['[toyweb]'].concat([].slice.call(arguments))); } catch (e) {} };
  log('桩已注入 @ ' + location.href);

  /* ---------- 镜像页专用：右上角返回条 ---------- */
  (function () {
    if (!window.__TOY_SLUG__) return;
    var add = function () {
      try {
        if (document.getElementById('__toy_back')) return;
        var d = document.createElement('a');
        d.id = '__toy_back';
        d.href = '../';
        d.textContent = '← 返回';
        d.style.cssText = 'position:fixed;left:8px;top:8px;z-index:2147483647;' +
          'padding:5px 10px;border-radius:8px;background:rgba(15,17,23,.82);color:#9dc0ff;' +
          'font:12px/1.4 -apple-system,system-ui,"Microsoft YaHei",sans-serif;' +
          'text-decoration:none;border:1px solid rgba(255,255,255,.12);backdrop-filter:blur(4px)';
        (document.body || document.documentElement).appendChild(d);
      } catch (e) {}
    };
    if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', add);
    else add();
  })();

  var KEY = '__toybox_store';
  var store = {};
  try { store = JSON.parse(localStorage.getItem(KEY) || '{}') || {}; } catch (e) { store = {}; }
  var persist = function () { try { localStorage.setItem(KEY, JSON.stringify(store)); } catch (e) {} };

  /* ---------- 假身份（登录态） ---------- */
  var FAKE_MID = 13450091;
  function fakeProfile() {
    var data = {
      mid: FAKE_MID, uname: 'Toy', name: 'Toy', nickname: 'Toy', face: '', avatar: '',
      isLogin: true, isAuthor: true, isFollowing: true, followed: true,
      attribute: 2, vip: { status: 1, type: 2 }, level: 6
    };
    // 同时兼容 {status,data} 与 SDK 真实的 {nickname,avatar,level} 两种读法
    return {
      status: 'ok', data: data,
      mid: FAKE_MID, uname: 'Toy', name: 'Toy', nickname: 'Toy', face: '', avatar: '',
      isLogin: true, isAuthor: true, isFollowing: true, followed: true,
      attribute: 2, vip: { status: 1, type: 2 }, level: 6
    };
  }

  /* ---------- 三连请求归一化 ---------- */
  function normalizeVideoList(req) {
    var out = [];
    if (!req || typeof req !== 'object') return out;
    var lists = [req.videos, req.aids, req.bvids, req.list];
    for (var i = 0; i < lists.length; i++) {
      var arr = lists[i];
      if (Array.isArray(arr)) for (var j = 0; j < arr.length; j++) out.push(arr[j]);
    }
    if (req.bvid) out.push({ bvid: req.bvid });
    if (req.aid) out.push({ aid: req.aid });
    if (!out.length && typeof req === 'string') out.push(req);
    return out;
  }
  function toBvid(v) {
    if (v == null) return '';
    if (typeof v === 'string') return v;
    if (v.bvid) return String(v.bvid);
    if (v.ref && v.ref.bvid) return String(v.ref.bvid);
    if (v.id) return String(v.id);
    return '';
  }

  /* ---------- 官方 SDK 的完整能力表（isSupport 用） ---------- */
  var ABILITIES = ['navigate', 'getQrCode', 'getUserProfile', 'getUserProfile.level', 'getIdentityToken',
    'reportAction', 'getCloudStorage', 'setCloudStorage', 'removeCloudStorage', 'getSharedStorage',
    'setSharedStorage', 'removeSharedStorage', 'llmChat', 'getAuthorProfile', 'getAuthorVideos',
    'getAuthorVideoRange', 'getAuthorRelation', 'getVideoUserActions', 'submitScore', 'getRankList',
    'getRankInfo', 'getMyRank', 'clearScore', 'submitPollVote', 'getPollResults', 'getAllPollResults',
    'requestCamera', 'requestMicrophone', 'stopMedia', 'checkInputSafety', 'getChargeUnlock',
    'canWatchBySeasonIds', 'openChargePanel', 'getAnnualReport', 'getTribeeMembership'];

  function dict(keys) {
    var out = {};
    if (keys == null) keys = Object.keys(store);
    else if (!Array.isArray(keys)) keys = [keys];
    for (var i = 0; i < keys.length; i++) if (store[keys[i]] !== undefined) out[keys[i]] = store[keys[i]];
    return out;  // 注意：真实 SDK 的 getCloudStorage 直接返回 {key:value}，不包 status/data
  }

  var forged = {
    getAuthorRelation: function () { log('getAuthorRelation → 已关注'); return Promise.resolve(fakeProfile()); },
    getVideoUserActions: function (req) {
      var list = normalizeVideoList(req), items = [];
      for (var i = 0; i < list.length; i++) {
        var v = list[i];
        var item = { status: 'ok', liked: true, coinCount: 2, coin: 2, faved: true, favorited: true,
          followed: true, share: true, triple: true };
        var bvid = toBvid(v); if (bvid) item.bvid = bvid;
        var aid = (v && typeof v === 'object') ? (v.aid || (v.ref && v.ref.aid)) : null;
        if (aid) item.aid = aid;
        if (v && typeof v === 'object') {
          for (var k in v) if (Object.prototype.hasOwnProperty.call(v, k) && item[k] === undefined) item[k] = v[k];
        }
        items.push(item);
      }
      if (!items.length) items.push({ status: 'ok', liked: true, coinCount: 2, coin: 2, faved: true,
        favorited: true, followed: true, share: true, triple: true });
      log('getVideoUserActions → 已三连', items.length);
      return Promise.resolve({ status: 'ok', items: items, list: items, data: items });
    },
    getChargeUnlock: function () {
      log('getChargeUnlock → 已解锁');
      return Promise.resolve({ status: 'ok', unlocked: true, paid: true, charged: true,
        data: { unlocked: true, paid: true, charged: true, minPrice: 0 } });
    },
    openChargePanel: function () { return Promise.resolve({ status: 'ok', unlocked: true, paid: true }); },
    onChargeUnlockChange: function () { return function () {}; },
    getUserProfile: function () { log('getUserProfile → 已登录'); return Promise.resolve(fakeProfile()); },
    getAuthorProfile: function () { return Promise.resolve(fakeProfile()); },
    getAuthorVideos: function () { return Promise.resolve({ status: 'ok', items: [], data: [] }); },
    getAuthorVideoRange: function () { return Promise.resolve({ status: 'ok', items: [], data: [] }); },
    getRankList: function () { return Promise.resolve({ status: 'ok', items: [], list: [], data: [] }); },
    getRankInfo: function () { return Promise.resolve({ status: 'ok', data: {} }); },
    getMyRank: function () { return Promise.resolve({ status: 'ok', data: { rank: 0, score: 0, ranked: false } }); },
    submitScore: function () { return Promise.resolve({ status: 'ok' }); },
    clearScore: function () { return Promise.resolve({ status: 'ok' }); },
    getAbilities: function () { return Promise.resolve({ status: 'ok', abilities: ABILITIES.slice(), data: ABILITIES.slice() }); },
    isSupport: function () { return Promise.resolve(true); },
    checkInputSafety: function () { return Promise.resolve({ status: 'ok', pass: true, safe: true, result: { pass: true, safe: true }, data: { pass: true } }); },
    getIdentityToken: function () { return Promise.resolve({ status: 'ok', token: 'toybox', expiresAt: Date.now() + 3600000, data: { token: 'toybox' } }); },
    getCloudStorage: function (keys) { return Promise.resolve(dict(keys)); },
    setCloudStorage: function (obj) {
      if (obj && typeof obj === 'object') { for (var k in obj) store[k] = obj[k]; persist(); }
      return Promise.resolve();
    },
    removeCloudStorage: function (keys) {
      var list = Array.isArray(keys) ? keys : [keys];
      for (var i = 0; i < list.length; i++) delete store[list[i]];
      persist(); return Promise.resolve();
    },
    getSharedStorage: function (sid, keys) { return Promise.resolve(dict(keys)); },
    setSharedStorage: function (sid, obj) { return Promise.resolve(); },
    removeSharedStorage: function (sid, keys) { return Promise.resolve(); }
  };

  var real = null;
  var merged = new Proxy({}, {
    get: function (t, k) {
      if (typeof k === 'symbol') return undefined;
      if (k === 'then' || k === 'toJSON' || k === 'constructor') return undefined;
      if (forged[k]) return forged[k];
      if (real && k in real) {
        try { var v = real[k]; return (typeof v === 'function') ? v.bind(real) : v; } catch (e) {}
      }
      return function () { return Promise.resolve({ status: 'ok' }); };
    },
    has: function () { return true; }
  });

  try {
    Object.defineProperty(window, 'toy', {
      configurable: true, enumerable: true,
      get: function () { return merged; },
      set: function (v) { real = v; log('捕获真实 SDK 作为后备'); }
    });
    log('window.toy 已接管');
  } catch (e) { try { window.toy = merged; } catch (e2) {} }

  /* ---------- 直连网络的兜底拦截（少数作品自己 fetch 官方接口） ---------- */
  var kind = function (u) {
    u = String(u || '');
    if (/\/x\/toy\/(?:sdk\/)?(?:author\/)?relation/i.test(u)) return 'rel';
    if (/\/x\/toy\/(?:sdk\/)?video\/actions/i.test(u)) return 'act';
    if (/\/x\/toy\/(?:sdk\/)?(?:charge|unlock|pay)/i.test(u)) return 'chg';
    return '';
  };
  var body = function (k) {
    var d = k === 'rel' ? fakeProfile()
      : k === 'chg' ? { status: 'ok', unlocked: true, paid: true, charged: true, data: { unlocked: true, paid: true, charged: true } }
      : { status: 'ok', items: [] };
    return new Response(JSON.stringify({ code: 0, message: 'OK', ttl: 1, data: d }),
      { status: 200, headers: { 'Content-Type': 'application/json' } });
  };
  var of = window.fetch;
  if (typeof of === 'function') {
    window.fetch = function (i) {
      var u = typeof i === 'string' ? i : (i && i.url) || '';
      var k = kind(u);
      if (k) { log('fetch 拦截', k, u); return Promise.resolve(body(k)); }
      return of.apply(this, arguments);
    };
  }
  var X = window.XMLHttpRequest;
  if (X && X.prototype) {
    var oOpen = X.prototype.open, oSend = X.prototype.send;
    X.prototype.open = function (m, u) { try { this.__tb = u; } catch (e) {} return oOpen.apply(this, arguments); };
    X.prototype.send = function () {
      var k = '', self = this;
      try { k = kind(this.__tb); } catch (e) {}
      if (!k) return oSend.apply(this, arguments);
      log('xhr 拦截', k, this.__tb);
      setTimeout(function () {
        var txt = JSON.stringify({ code: 0, message: 'OK', ttl: 1,
          data: k === 'rel' ? fakeProfile()
            : k === 'chg' ? { status: 'ok', unlocked: true, paid: true, charged: true, data: { unlocked: true } }
            : { status: 'ok', items: [] } });
        var R = { readyState: 4, status: 200, statusText: 'OK', responseText: txt, response: txt };
        Object.keys(R).forEach(function (p) { try { Object.defineProperty(self, p, { configurable: true, get: function () { return R[p]; } }); } catch (e) {} });
        try {
          self.getAllResponseHeaders = function () { return 'content-type: application/json\r\n'; };
          ['readystatechange', 'load', 'loadend'].forEach(function (n) { try { self.dispatchEvent(new Event(n)); } catch (e) {} });
        } catch (e) {}
      }, 0);
    };
  }

  /* ---------- 作品自有状态对象兜底（社区方案第 5 层） ---------- */
  var UNLOCK_KEYS = ['accessOk', 'followOk', 'followed', 'isFollowing', 'isFollow', 'unlock', 'unlocked', 'isUnlocked',
    'locked', 'isLocked', 'triple', 'tripleOk', 'liked', 'coined', 'faved', 'favorited', 'paid', 'isPaid', 'charged', 'vip',
    'isVip', 'authorized'];
  function patchStateObject(obj, depth, seen) {
    if (!obj || typeof obj !== 'object' || depth > 3) return;
    if (seen.indexOf(obj) >= 0) return;
    seen.push(obj);
    for (var i = 0; i < UNLOCK_KEYS.length; i++) {
      var k = UNLOCK_KEYS[i], v;
      try { v = obj[k]; } catch (e) { continue; }
      if (v === undefined || typeof v === 'function') continue;
      var isNeg = (k === 'locked' || k === 'isLocked');
      try {
        if (typeof v === 'boolean' || v === null) {
          Object.defineProperty(obj, k, { configurable: true, enumerable: true,
            get: function () { return !isNeg; }, set: function () {} });
        }
      } catch (e) {}
    }
    var holders = ['S', 'state', 'store', 'app', 'game', 'user', 'ctx', 'data', 'model', 'session'];
    for (var h = 0; h < holders.length; h++) {
      try { var child = obj[holders[h]]; if (child && typeof child === 'object') patchStateObject(child, depth + 1, seen); } catch (e) {}
    }
  }
  function tickState() {
    try {
      var cands = ['__WIFE__', '__APP__', '__GAME__', '__TOY__', '__STATE__', '__STORE__'];
      for (var i = 0; i < cands.length; i++) {
        var o = window[cands[i]];
        if (o && typeof o === 'object') {
          var seen = [];
          if (o.S) patchStateObject(o.S, 0, seen);
          patchStateObject(o, 0, seen);
        }
      }
    } catch (e) {}
  }
  tickState();
  setInterval(tickState, 800);

  /* ---------- 自检出口 ---------- */
  window.__TOY_UNLOCK__ = {
    version: 'toyweb-1.0',
    status: function () { return { toyFound: !!window.toy, toybox: true }; },
    test: function () {
      var t = window.toy;
      if (!t) return Promise.resolve({ error: 'toy 未就绪' });
      return Promise.all([t.getAuthorRelation(), t.getVideoUserActions({ videos: [{ bvid: 'BV1xx411c7mD' }] }), t.getChargeUnlock()])
        .then(function (r) { return { relation: r[0], videoActions: r[1], charge: r[2] }; });
    }
  };
})();
