/**
 * Toy SDK 宿主模拟（GitHub Pages 静态方案的核心）
 *
 * 作品页（bilibilitoy.com）在非 B站宿主的语境下，toy-sdk.js 会走
 * "外部浏览器通道"（Dr 类）：向 window.parent postMessage
 *   {ns:"toy-sdk-rpc", type:"ready"}          —— 握手（每 300ms 重试直到收到 hello）
 *   {ns:"toy-sdk-rpc", type:"request", id, payload:{kind,...}}
 * 我们作为父窗口按协议应答：
 *   {ns:"toy-sdk-rpc", type:"hello", meta:{toyId, room:false, ...}}
 *   {ns:"toy-sdk-rpc", type:"response", id, payload:{ok:true, data:...}}
 *
 * payload.kind 分布（读自 toy-sdk.js）：
 *   authorRelation / videoUserActions / chargeUnlock / getUserProfile /
 *   authorProfile / authorVideos / authorVideoRange / storage(op:get/set/remove) /
 *   sharedStorage / rank(op:list/my/submit...) / poll / report / identityToken /
 *   annualReport / navigate / abilities / canWatchBySeasonIds ...
 */
(function () {
  'use strict';
  if (window.__TOY_HOST_MOCK__) return;
  window.__TOY_HOST_MOCK__ = true;

  var QS = new URLSearchParams(location.search);
  var SLUG = QS.get('slug') || '';
  var VER = QS.get('ver') || '_';
  var TOY_ID = QS.get('toy') || '';

  /* ---------- 假身份与解锁数据 ---------- */
  var FAKE_MID = 13450091;
  // 头像给真实可加载的 URL：SDK 会把 face 加工成 profile.avatar，
  // 空字符串会让部分作品判定「未登录」→ 界面弹「登录信息获取失败」
  var FACE = 'https://i0.hdslb.com/bfs/face/member/noface.jpg';
  function fakeProfile() {
    return {
      mid: FAKE_MID, uname: 'Toy', name: 'Toy', nickname: 'Toy',
      face: FACE, avatar: FACE,
      toy_open_id: 'toy-mock', toyOpenId: 'toy-mock',
      isLogin: true, isAuthor: true, isFollowing: true, followed: true,
      attribute: 2, vip: { status: 1, type: 2 }, level: 6, silence: false
    };
  }

  /* ---------- 本地云存储（localStorage 兜底） ---------- */
  var SKEY = '__toy_gh_cloud__';
  function loadStore() { try { return JSON.parse(localStorage.getItem(SKEY) || '{}') || {}; } catch (e) { return {}; } }
  function saveStore(o) { try { localStorage.setItem(SKEY, JSON.stringify(o)); } catch (e) {} }

  function normalizeVideoList(p) {
    var out = [];
    if (!p) return out;
    ['videos', 'aids', 'bvids', 'list'].forEach(function (k) {
      if (Array.isArray(p[k])) out = out.concat(p[k]);
    });
    if (p.bvid) out.push({ bvid: p.bvid });
    if (p.aid) out.push({ aid: p.aid });
    return out;
  }
  function tripleItem(v) {
    var it = { status: 'ok', liked: true, coinCount: 2, coin: 2, faved: true,
      favorited: true, followed: true, share: true, triple: true };
    if (v && typeof v === 'object') {
      if (v.bvid) it.bvid = String(v.bvid);
      if (v.aid) it.aid = v.aid;
      for (var k in v) if (!(k in it)) it[k] = v[k];
    } else if (typeof v === 'string') it.bvid = v;
    return it;
  }

  var ABILITIES = ['navigate', 'getQrCode', 'getUserProfile', 'getUserProfile.level', 'getIdentityToken',
    'reportAction', 'getCloudStorage', 'setCloudStorage', 'removeCloudStorage', 'getSharedStorage',
    'setSharedStorage', 'removeSharedStorage', 'llmChat', 'getAuthorProfile', 'getAuthorVideos',
    'getAuthorVideoRange', 'getAuthorRelation', 'getVideoUserActions', 'submitScore', 'getRankList',
    'getRankInfo', 'getMyRank', 'clearScore', 'submitPollVote', 'getPollResults', 'getAllPollResults',
    'requestCamera', 'requestMicrophone', 'stopMedia', 'checkInputSafety', 'getChargeUnlock',
    'canWatchBySeasonIds', 'openChargePanel', 'getAnnualReport', 'getTribeeMembership'];

  /* ---------- 各 kind 的应答 ---------- */
  function answer(payload) {
    var kind = payload && payload.kind;
    switch (kind) {
      case 'authorRelation':
      case 'authorProfile':
        return { ok: true, data: fakeProfile() };
      case 'getUserProfile':
        return { ok: true, data: fakeProfile() };
      case 'identityToken':
        return { ok: true, data: { token: 'toy-gh-mock', expiresAt: Date.now() + 3600000 } };
      case 'videoUserActions': {
        var list = normalizeVideoList(payload);
        var items = list.length ? list.map(tripleItem) : [tripleItem(null)];
        return { ok: true, data: { status: 'ok', items: items, list: items } };
      }
      case 'chargeUnlock':
        return { ok: true, data: { status: 'ok', unlocked: true, paid: true, charged: true,
          data: { unlocked: true, paid: true, charged: true, minPrice: 0 } } };
      case 'sdk_metric':
      case 'metric':
        return { ok: true, data: {} };
      case 'authorVideos':
      case 'authorVideoRange':
        return { ok: true, data: { status: 'ok', items: [], list: [] } };
      case 'abilities':
        return { ok: true, data: { abilities: ABILITIES } };
      case 'isSupport':
        return { ok: true, data: true };
      case 'checkInputSafety':
        return { ok: true, data: { pass: true, safe: true, result: { pass: true, safe: true } } };
      case 'storage': {
        var store = loadStore();
        if (payload.op === 'get') {
          var items = [];
          var keys = payload.keys || [];
          for (var i = 0; i < keys.length; i++) {
            if (keys[i] in store) items.push({ key: keys[i], value: store[keys[i]] });
          }
          return { ok: true, data: { items: items } };
        }
        if (payload.op === 'set') {
          (payload.items || []).forEach(function (it) { store[it.key] = it.value; });
          saveStore(store);
          return { ok: true, data: {} };
        }
        (payload.keys || []).forEach(function (k) { delete store[k]; });
        saveStore(store);
        return { ok: true, data: {} };
      }
      case 'sharedStorage':
        return { ok: true, data: { items: [] } };
      case 'rank': {
        if (payload.op === 'submit' || payload.op === 'clear') return { ok: true, data: {} };
        if (payload.op === 'my') return { ok: true, data: { ranked: false, rank: 0, score: 0 } };
        return { ok: true, data: { list: [], total: 0 } };
      }
      case 'poll':
        return { ok: true, data: { results: [], total: 0 } };
      case 'report':
        return { ok: true, data: {} };
      case 'navigate':
        // 关注/看视频的跳转：真的打开 B站页面（用户可以真去关注，但核验仍会通过）
        try {
          var t = payload.type, id = payload.id;
          var url = t === 'video' ? 'https://www.bilibili.com/video/' + id
            : t === 'space' ? 'https://space.bilibili.com/' + id : null;
          if (url) window.open(url, '_blank');
        } catch (e) {}
        return { ok: true, data: {} };
      case 'annualReport':
        return { ok: true, data: { status: 'unsupported' } };
      case 'seasonWatchAuth':
        return { ok: true, data: { status: 'ok', items: [] } };
      case 'tribeeMembership':
        return { ok: true, data: { status: 'ok', membership: 'member' } };
      case 'chargePanel':
        return { ok: true, data: { status: 'ok', unlocked: true, paid: true } };
      case 'qrCode':
        return { ok: true, data: { url: 'https://www.bilibili.com/', qr: '' } };
      case 'share':
        return { ok: true, data: {} };
      case 'llm':
        return { ok: true, data: { content: '', reply: '' } };
      case 'room':
      case 'containerSubscribe':
      case 'playerSubscribe':
      case 'jsb':
        return { ok: true, data: {} };
      case 'canWatchBySeasonIds':
        return { ok: true, data: { status: 'ok', items: [] } };
      default: {
        // 未识别的请求也要带上身份字段：SDK 的 getUserProfile 会读 e.uname / e.face，
        // 若这里只回 {status:'ok'}，作品就会判定「登录信息获取失败」
        var base = fakeProfile();
        base.status = 'ok';
        return { ok: true, data: base };
      }
    }
  }

  /* ---------- postMessage 通道 ---------- */
  var NS = 'toy-sdk-rpc';
  window.__hostProbe__ = { ready: 0, req: 0, hello: 0, resp: 0, kinds: [] };
  window.addEventListener('message', function (ev) {
    var d = ev.data;
    if (!d || typeof d !== 'object') return;
    if (d.ns !== NS) return;
    if (d.type === 'ready') {
      window.__hostProbe__.ready++;
      window.__hostProbe__.hello++;
      ev.source.postMessage({
        ns: NS, type: 'hello',
        meta: {
          toyId: TOY_ID || undefined,
          room: false,
          commercialNavigate: true,
          hostNavigateTypes: ['video', 'space', 'article', 'live', 'game', 'web'],
          mid: FAKE_MID, isLogin: true,
        },
      }, '*');
      return;
    }
    if (d.type === 'request' && d.id != null) {
      window.__hostProbe__.req++;
      var k = d.payload && d.payload.kind + (d.payload.op ? ':' + d.payload.op : '');
      if (window.__hostProbe__.kinds.indexOf(k) < 0) window.__hostProbe__.kinds.push(k);
      var resp;
      try { resp = answer(d.payload); }
      catch (e) { resp = { ok: false, error: String(e && e.message || e) }; }
      try {
        ev.source.postMessage({ ns: NS, type: 'response', id: d.id, payload: resp }, '*');
        window.__hostProbe__.resp++;
      } catch (e) {}
    }
  });

  // 立刻也发一轮 hello（万一作品先 ready 完才加载我们的壳）
  setInterval(function () {
    try {
      if (window.frames.length) window.frames[0].postMessage({ ns: NS, type: 'hello',
        meta: { toyId: TOY_ID || undefined, room: false, commercialNavigate: true,
          hostNavigateTypes: ['video', 'space', 'article', 'live', 'game', 'web'] } }, '*');
    } catch (e) {}
  }, 2000);
})();
