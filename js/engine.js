/*
 * NBA 3K · 游戏核心
 * 真实球员数据、球风匹配、抽卡概率、存档与音效
 */
(function () {
  "use strict";

  var RARITIES = ["N", "R", "SR", "SSR"];
  var RARITY_LABEL = { N: "轮换", R: "主力", SR: "全明星", SSR: "传说" };
  var RATES = { N: 0.65, R: 0.25, SR: 0.09, SSR: 0.01 };
  var COST = { single: 100, ten: 900 };
  var REFUND = { N: 10, R: 25, SR: 100, SSR: 600 };
  var PITY = 80;
  var TRAIN_REWARD = 300;
  var TRAIN_CD = 20000;
  var SAVE_KEY = "nba1k_save_v1";

  var STYLE_LIST = ["三分", "中投", "突破", "组织", "防守", "篮板", "扣篮", "关键球", "速度", "力量", "盖帽", "全能"];

  var SYNONYMS = {
    "三分": ["三分", "远投", "外线", "投射", "射手", "三分雨", "空间"],
    "中投": ["中投", "中距离", "干拔", "跳投"],
    "突破": ["突破", "过人", "持球", "攻坚", "单打"],
    "组织": ["组织", "传球", "控场", "策应", "助攻", "控球"],
    "防守": ["防守", "抢断", "大闸", "铁闸", "盯人", "3D", "护框"],
    "篮板": ["篮板", "板", "拼抢"],
    "扣篮": ["扣篮", "暴扣", "空接", "弹跳", "扣将"],
    "关键球": ["关键球", "关键", "大心脏", "绝杀", "冷血"],
    "速度": ["速度", "快攻", "快", "跑轰"],
    "力量": ["力量", "对抗", "推土机", "硬"],
    "盖帽": ["盖帽", "火锅", "护框"],
    "全能": ["全能", "万金油", "三双"]
  };

  var POS_CN = { PG: "控球后卫", SG: "得分后卫", SF: "小前锋", PF: "大前锋", C: "中锋" };

  /* ---------------- 基础工具 ---------------- */

  function hash32(str) {
    var h = 2166136261 >>> 0;
    for (var i = 0; i < str.length; i++) {
      h ^= str.charCodeAt(i);
      h = Math.imul(h, 16777619);
    }
    return h >>> 0;
  }

  function clamp(n, min, max) {
    return Math.max(min, Math.min(max, n));
  }

  function buildAll() {
    var raw = window.PIXEL_PLAYERS || [];
    var seen = new Set();
    var out = [];
    raw.forEach(function (p) {
      if (!p || !p.name) return;
      var rarity = p.rarity;
      if (RARITIES.indexOf(rarity) === -1) return;
      if (seen.has(p.name)) return;
      seen.add(p.name);
      out.push({
        name: String(p.name),
        team: String(p.team || ""),
        teamAbbr: String(p.teamAbbr || ""),
        number: String(p.number == null ? "" : p.number),
        pos: p.pos || "SG",
        ovr: clamp(parseInt(p.ovr, 10) || 70, 1, 99),
        rarity: rarity,
        tags: Array.isArray(p.tags) ? p.tags.slice(0, 4) : [],
        color: p.color || "#1d1d1d",
        alt: p.alt || "#ffffff",
        img: p.img || "",
        seed: hash32(p.name)
      });
    });
    return out;
  }

  var ALL_PLAYERS = buildAll();
  var PLAYER_MAP = new Map();
  var POOLS = { N: [], R: [], SR: [], SSR: [] };
  ALL_PLAYERS.forEach(function (p) {
    PLAYER_MAP.set(p.name, p);
    if (POOLS[p.rarity]) POOLS[p.rarity].push(p);
  });

  /* ---------------- 球风匹配 ---------------- */

  function normalizeKeyword(raw) {
    var kw = String(raw == null ? "" : raw).trim().replace(/\s+/g, "");
    if (!kw) return "";
    if (STYLE_LIST.indexOf(kw) !== -1) return kw;
    for (var canon in SYNONYMS) {
      if (!Object.prototype.hasOwnProperty.call(SYNONYMS, canon)) continue;
      var list = SYNONYMS[canon];
      for (var i = 0; i < list.length; i++) {
        var s = list[i];
        if (kw === s) return canon;
        if (kw.length >= 2 && (kw.indexOf(s) !== -1 || s.indexOf(kw) !== -1)) return canon;
      }
    }
    return kw;
  }

  function aliasesFor(style) {
    var kw = String(style == null ? "" : style).trim().replace(/\s+/g, "");
    var set = new Set();
    if (!kw) return [];
    set.add(kw);
    var canon = normalizeKeyword(kw);
    if (canon) {
      set.add(canon);
      var list = SYNONYMS[canon] || [];
      list.forEach(function (s) { set.add(s); });
    }
    return Array.from(set).filter(Boolean);
  }

  function matchedTags(player, styles) {
    var hit = new Set();
    if (!player || !styles || !styles.length) return hit;
    for (var i = 0; i < styles.length; i++) {
      var aliases = aliasesFor(styles[i]);
      if (!aliases.length) continue;
      for (var j = 0; j < player.tags.length; j++) {
        var tag = player.tags[j];
        for (var k = 0; k < aliases.length; k++) {
          var a = aliases[k];
          if (tag === a || tag.indexOf(a) !== -1 || (a.length >= 2 && a.indexOf(tag) !== -1)) {
            hit.add(tag);
            break;
          }
        }
      }
    }
    return hit;
  }

  function matchesPlayer(player, styles) {
    return matchedTags(player, styles).size > 0;
  }

  function matchCount(player, styles) {
    return matchedTags(player, styles).size;
  }

  function styleBoost(player, styles) {
    var n = Math.min(3, matchCount(player, styles));
    if (n <= 0) return 1;
    if (n === 1) return 3;
    if (n === 2) return 9;
    return 12;
  }

  /* ---------------- 抽卡 ---------------- */

  function rollRarity() {
    var r = Math.random();
    if (r < RATES.N) return "N";
    if (r < RATES.N + RATES.R) return "R";
    if (r < RATES.N + RATES.R + RATES.SR) return "SR";
    return "SSR";
  }

  function pickPlayer(rarity, styles, forceMatch) {
    var pool = POOLS[rarity] || [];
    if (!pool.length) return null;
    var list = pool;
    if (forceMatch) {
      var filtered = pool.filter(function (p) { return matchesPlayer(p, styles); });
      if (filtered.length) list = filtered;
    }
    var weights = [];
    var total = 0;
    for (var i = 0; i < list.length; i++) {
      var w = matchesPlayer(list[i], styles) ? styleBoost(list[i], styles) : 1;
      weights.push(w);
      total += w;
    }
    var r = Math.random() * total;
    for (var j = 0; j < list.length; j++) {
      r -= weights[j];
      if (r <= 0) return list[j];
    }
    return list[list.length - 1];
  }

  function drawResults(opts) {
    var count = opts.count === 10 ? 10 : 1;
    var styles = Array.isArray(opts.styles) ? opts.styles.slice(0, 3) : [];
    var localPity = Number(opts.pity) || 0;
    var results = [];

    for (var i = 0; i < count; i++) {
      var rarity = localPity >= PITY - 1 ? "SSR" : rollRarity();
      var player = pickPlayer(rarity, styles, false);
      if (!player) continue;
      results.push({
        player: player,
        rarity: rarity,
        matched: matchesPlayer(player, styles)
      });
      localPity = rarity === "SSR" ? 0 : localPity + 1;
    }

    if (count === 10 && !results.some(function (r) { return r.rarity === "SR" || r.rarity === "SSR"; })) {
      var last = results.length - 1;
      var sr = pickPlayer("SR", styles, false);
      if (sr) {
        results[last] = {
          player: sr,
          rarity: "SR",
          matched: matchesPlayer(sr, styles),
          upgraded: true
        };
      }
    }

    if (styles.length && !results.some(function (r) { return r.matched; })) {
      for (var ri = 0; ri < RARITIES.length; ri++) {
        var rar = RARITIES[ri];
        var idx = -1;
        for (var k = 0; k < results.length; k++) {
          if (results[k].rarity === rar) { idx = k; break; }
        }
        if (idx === -1) continue;
        var hasMatch = POOLS[rar].some(function (p) { return matchesPlayer(p, styles); });
        if (!hasMatch) continue;
        var p = pickPlayer(rar, styles, true);
        if (p && matchesPlayer(p, styles)) {
          results[idx] = {
            player: p,
            rarity: rar,
            matched: true,
            styleGuarantee: true,
            upgraded: results[idx].upgraded
          };
          break;
        }
      }
    }

    return { results: results, pity: localPity };
  }

  function settleResults(results, owned) {
    var coins = 0;
    var newCount = 0;
    var dupCount = 0;
    var settled = results.map(function (r) {
      var name = r.player.name;
      var prev = owned[name] || 0;
      var isNew = prev === 0;
      var refund = isNew ? 0 : REFUND[r.rarity];
      if (isNew) owned[name] = 1;
      else owned[name] = prev + 1;
      coins += refund;
      if (isNew) newCount++;
      else dupCount++;
      return {
        player: r.player,
        rarity: r.rarity,
        matched: !!r.matched,
        upgraded: !!r.upgraded,
        styleGuarantee: !!r.styleGuarantee,
        isNew: isNew,
        refund: refund,
        prevOwned: prev
      };
    });
    return { settled: settled, coins: coins, newCount: newCount, dupCount: dupCount };
  }

  /* ---------------- 能力值与文案 ---------------- */

  function getStats(p) {
    var tags = new Set(p.tags);
    var has = function (t) { return tags.has(t); };
    var base = p.ovr - 5;
    var jitter = function (key) { return (hash32(p.name + "|" + key) % 5) - 2; };

    var scoring = 4
      + (has("三分") ? 3 : 0) + (has("中投") ? 3 : 0) + (has("突破") ? 3 : 0)
      + (has("扣篮") ? 2 : 0) + (has("关键球") ? 1 : 0);
    var playmaking = (has("组织") ? 7 : 0) + (has("全能") ? 3 : 0) - 1;
    var defense = (has("防守") ? 7 : 0) + (has("盖帽") ? 3 : 0) + (has("全能") ? 2 : 0) - 1;
    var rebounding = (has("篮板") ? 7 : 0) + (has("力量") ? 2 : 0) - 1;
    var athleticism = (has("速度") ? 6 : 0) + (has("扣篮") ? 4 : 0) + (has("突破") ? 2 : 0) - 1;

    return [
      { key: "得分", value: clamp(base + scoring + jitter("得分"), 40, 99) },
      { key: "组织", value: clamp(base + playmaking + jitter("组织"), 40, 99) },
      { key: "防守", value: clamp(base + defense + jitter("防守"), 40, 99) },
      { key: "篮板", value: clamp(base + rebounding + jitter("篮板"), 40, 99) },
      { key: "运动", value: clamp(base + athleticism + jitter("运动"), 40, 99) }
    ];
  }

  function getFlavor(p) {
    var t1 = p.tags[0] || "基本功";
    var t2 = p.tags[1] || "比赛阅读";
    var pos = POS_CN[p.pos] || "球员";
    var team = p.team || "自由球员";
    var num = p.number ? "#" + p.number : "";
    var pool = {
      SSR: [
        team + " 的传说级" + pos + "。" + t1 + "与" + t2 + "是他的代名词，只要他踏上球场，比赛就会自动进入他的节奏。",
        "不需要解释的传奇。" + team + " " + num + "，把" + t1 + "打成了艺术，又把" + t2 + "变成了习惯。",
        "属于" + pos + "的终极答案之一。" + team + " 的球迷会说：看过他打球，是一种幸运。"
      ],
      SR: [
        team + " 的全明星级" + pos + "，靠" + t1 + "和" + t2 + "吃饭。关键回合把球交给他，通常不会错。",
        "稳定的明星战力。" + t1 + "是他的招牌，" + t2 + "让他在任何体系里都能找到位置。",
        "不是最张扬的那一个，但一定是对手最不想放空的那一个。" + t1 + "与" + t2 + "兼备。"
      ],
      R: [
        team + " 的可靠轮换，" + t1 + "是他的看家本领。教练喜欢他在" + t2 + "端的稳定输出。",
        "不一定首发，但一定有人记得他的关键回合。" + t1 + "和" + t2 + "让他在联盟站稳脚跟。",
        "从板凳席上站起来就能干活。" + t1 + "、"+ t2 + "，这是他吃饭的本钱。"
      ],
      N: [
        team + " 阵容里的年轻拼图，靠" + t1 + "争取每一个上场回合。",
        "数据不华丽，但" + t2 + "的态度从不打折。属于他的机会还在路上。",
        "他可能不是今晚的主角，但" + t1 + "让他始终留在轮换名单里。"
      ]
    };
    var arr = pool[p.rarity] || pool.N;
    return arr[hash32(p.name + "|flavor") % arr.length];
  }

  /* ---------------- 存档 ---------------- */

  function defaultState() {
    return {
      version: 2,
      coins: 1000,
      owned: {},
      pity: 0,
      totalPulls: 0,
      sound: true,
      recent: [],
      lastTrainAt: 0,
      styles: ["三分"]
    };
  }

  function loadState() {
    var d = defaultState();
    try {
      var raw = localStorage.getItem(SAVE_KEY);
      if (!raw) return d;
      var s = JSON.parse(raw);
      if (!s || typeof s !== "object") return d;
      var out = Object.assign(d, s);
      out.coins = Number.isFinite(Number(out.coins)) ? Math.max(0, Math.floor(Number(out.coins))) : d.coins;
      out.pity = Number.isFinite(Number(out.pity)) ? clamp(Math.floor(Number(out.pity)), 0, PITY) : 0;
      out.totalPulls = Number.isFinite(Number(out.totalPulls)) ? Math.max(0, Math.floor(Number(out.totalPulls))) : 0;
      out.owned = (out.owned && typeof out.owned === "object") ? out.owned : {};
      out.recent = Array.isArray(out.recent) ? out.recent.slice(0, 12) : [];
      out.styles = Array.isArray(out.styles) ? out.styles.slice(0, 3) : ["三分"];
      out.sound = out.sound !== false;
      out.lastTrainAt = Number.isFinite(Number(out.lastTrainAt)) ? Number(out.lastTrainAt) : 0;
      return out;
    } catch (e) {
      return d;
    }
  }

  function saveState(state) {
    try {
      localStorage.setItem(SAVE_KEY, JSON.stringify(state));
    } catch (e) {
      /* 忽略隐私模式下的存储异常 */
    }
  }

  function resetState() {
    try { localStorage.removeItem(SAVE_KEY); } catch (e) { /* ignore */ }
    return defaultState();
  }

  /* ---------------- 音效 ---------------- */

  var audioCtx = null;
  var soundEnabled = true;

  function ensureAudio() {
    if (!audioCtx) {
      var AC = window.AudioContext || window.webkitAudioContext;
      if (!AC) return null;
      try { audioCtx = new AC(); } catch (e) { return null; }
    }
    if (audioCtx.state === "suspended") {
      try { audioCtx.resume(); } catch (e) { /* ignore */ }
    }
    return audioCtx;
  }

  function tone(freq, dur, type, vol, delay) {
    if (!soundEnabled) return;
    var ctx = ensureAudio();
    if (!ctx) return;
    try {
      var t0 = ctx.currentTime + (delay || 0);
      var osc = ctx.createOscillator();
      var gain = ctx.createGain();
      osc.type = type || "square";
      osc.frequency.setValueAtTime(freq, t0);
      gain.gain.setValueAtTime(0.0001, t0);
      gain.gain.linearRampToValueAtTime(vol == null ? 0.03 : vol, t0 + 0.01);
      gain.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start(t0);
      osc.stop(t0 + dur + 0.03);
    } catch (e) { /* ignore */ }
  }

  function noise(dur, vol, delay) {
    if (!soundEnabled) return;
    var ctx = ensureAudio();
    if (!ctx) return;
    try {
      var t0 = ctx.currentTime + (delay || 0);
      var len = Math.floor(ctx.sampleRate * dur);
      var buf = ctx.createBuffer(1, len, ctx.sampleRate);
      var data = buf.getChannelData(0);
      for (var i = 0; i < len; i++) {
        data[i] = (Math.random() * 2 - 1) * (1 - i / len);
      }
      var src = ctx.createBufferSource();
      src.buffer = buf;
      var gain = ctx.createGain();
      gain.gain.value = vol == null ? 0.05 : vol;
      var filter = ctx.createBiquadFilter();
      filter.type = "bandpass";
      filter.frequency.value = 1800;
      src.connect(filter);
      filter.connect(gain);
      gain.connect(ctx.destination);
      src.start(t0);
    } catch (e) { /* ignore */ }
  }

  var sfx = {
    setEnabled: function (v) { soundEnabled = !!v; },
    click: function () { tone(240, 0.04, "square", 0.018); },
    back: function () { tone(160, 0.06, "triangle", 0.02); },
    tear: function () {
      noise(0.35, 0.05, 0);
      tone(120, 0.18, "sawtooth", 0.02, 0.05);
    },
    reveal: function (rarity) {
      if (rarity === "SSR") {
        [523, 659, 784, 1047].forEach(function (f, i) { tone(f, 0.16, "square", 0.03, i * 0.07); });
      } else if (rarity === "SR") {
        tone(440, 0.1, "square", 0.025);
        tone(660, 0.12, "square", 0.025, 0.08);
      } else if (rarity === "R") {
        tone(330, 0.07, "square", 0.022);
      } else {
        tone(220, 0.05, "square", 0.016);
      }
    },
    ssr: function () {
      [523, 659, 784, 1047, 1319].forEach(function (f, i) { tone(f, 0.22, "square", 0.032, i * 0.06); });
      tone(196, 0.45, "triangle", 0.03, 0);
    },
    coin: function () {
      tone(880, 0.05, "square", 0.02);
      tone(1320, 0.08, "square", 0.018, 0.05);
    }
  };

  /* ---------------- 导出 ---------------- */

  window.PIXEL = {
    RARITIES: RARITIES,
    RARITY_LABEL: RARITY_LABEL,
    RATES: RATES,
    COST: COST,
    REFUND: REFUND,
    PITY: PITY,
    TRAIN_REWARD: TRAIN_REWARD,
    TRAIN_CD: TRAIN_CD,
    STYLE_LIST: STYLE_LIST,
    SYNONYMS: SYNONYMS,
    POS_CN: POS_CN,
    players: ALL_PLAYERS,
    pools: POOLS,
    playerMap: PLAYER_MAP,
    normalizeKeyword: normalizeKeyword,
    matchedTags: matchedTags,
    matchesPlayer: matchesPlayer,
    matchCount: matchCount,
    styleBoost: styleBoost,
    pickPlayer: pickPlayer,
    drawResults: drawResults,
    settleResults: settleResults,
    getStats: getStats,
    getFlavor: getFlavor,
    loadState: loadState,
    saveState: saveState,
    resetState: resetState,
    defaultState: defaultState,
    sfx: sfx,
    hash32: hash32
  };
})();
