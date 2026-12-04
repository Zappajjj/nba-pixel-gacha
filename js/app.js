/*
 * NBA 3K · 界面交互
 */
(function () {
  "use strict";

  var P = window.PIXEL;
  if (!P) return;

  var $ = function (sel, root) { return (root || document).querySelector(sel); };
  var $$ = function (sel, root) { return Array.prototype.slice.call((root || document).querySelectorAll(sel)); };

  var RARITY_COLOR = { N: "#8a919b", R: "#2f6fb0", SR: "#6b45b8", SSR: "#b08531" };
  var RARITY_ORDER = { SSR: 0, SR: 1, R: 2, N: 3 };
  var PAGE_SIZE = 48;

  var state = P.loadState();
  var currentStyles = state.styles.slice(0, 3);
  var currentView = "gacha";
  var rarityFilter = "ALL";
  var sortMode = "rarity";
  var searchTerm = "";
  var ownedOnly = false;
  var collectionPage = 1;
  var pullSession = null;
  var lastPullCount = 1;
  var pendingCount = 1;
  var busy = false;
  var toastTimer = null;
  var playerMap = P.playerMap;

  var el = {};

  function cacheDom() {
    el.body = document.body;
    el.coinCount = $("#coinCount");
    el.soundBtn = $("#soundBtn");
    el.resetBtn = $("#resetBtn");
    el.trainBtn = $("#trainBtn");
    el.trainReward = $("#trainReward");
    el.quizOverlay = $("#quizOverlay");
    el.quizCloseBtn = $("#quizCloseBtn");
    el.quizProgress = $("#quizProgress");
    el.quizStreak = $("#quizStreak");
    el.quizQuestion = $("#quizQuestion");
    el.quizClues = $("#quizClues");
    el.quizOptions = $("#quizOptions");
    el.quizFeedback = $("#quizFeedback");
    el.quizNextBtn = $("#quizNextBtn");
    el.tabs = $$(".tab");
    el.views = {
      gacha: $("#view-gacha"),
      collection: $("#view-collection"),
      rates: $("#view-rates")
    };
    el.heroPlayerCount = $("#heroPlayerCount");
    el.heroEyebrow = $("#heroEyebrow");
    el.heroOwnedCount = $("#heroOwnedCount");
    el.heroSsrCount = $("#heroSsrCount");
    el.pityText = $("#pityText");
    el.pityBar = $("#pityBar");
    el.styleChips = $("#styleChips");
    el.styleInput = $("#styleInput");
    el.addStyleBtn = $("#addStyleBtn");
    el.activeStyles = $("#activeStyles");
    el.clearStylesBtn = $("#clearStylesBtn");
    el.styleCoverage = $("#styleCoverage");
    el.pull1Btn = $("#pull1Btn");
    el.pull10Btn = $("#pull10Btn");
    el.totalPullsText = $("#totalPullsText");
    el.recentList = $("#recentList");
    el.recentEmpty = $("#recentEmpty");
    el.colProgressText = $("#colProgressText");
    el.colProgressBar = $("#colProgressBar");
    el.colRarityStats = $("#colRarityStats");
    el.searchInput = $("#searchInput");
    el.sortSelect = $("#sortSelect");
    el.ownedOnly = $("#ownedOnly");
    el.rarityFilter = $("#rarityFilter");
    el.collectionGrid = $("#collectionGrid");
    el.pager = $("#pager");
    el.pack = $("#pack");
    el.packTear = $("#packTear");
    el.pullOverlay = $("#pullOverlay");
    el.pullEyebrow = $("#pullEyebrow");
    el.pullTitle = $("#pullTitle");
    el.pullSubtitle = $("#pullSubtitle");
    el.pullGrid = $("#pullGrid");
    el.pullSummary = $("#pullSummary");
    el.skipBtn = $("#skipBtn");
    el.pullCloseBtn = $("#pullCloseBtn");
    el.pullBackBtn = $("#pullBackBtn");
    el.pullAgainBtn = $("#pullAgainBtn");
    el.detailOverlay = $("#detailOverlay");
    el.detailContent = $("#detailContent");
    el.toast = $("#toast");
    el.poolSSR = $("#poolSSR");
    el.poolSR = $("#poolSR");
    el.poolR = $("#poolR");
    el.poolN = $("#poolN");
  }

  /* ---------------- 工具 ---------------- */

  function esc(s) {
    return String(s == null ? "" : s).replace(/[&<>"']/g, function (c) {
      return { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c];
    });
  }

  function colorFor(rarity) {
    return RARITY_COLOR[rarity] || RARITY_COLOR.N;
  }

  function fmt(n) {
    return String(n).replace(/\B(?=(\d{3})+(?!\d))/g, ",");
  }

  function toast(msg, type) {
    if (!el.toast) return;
    el.toast.textContent = msg;
    el.toast.className = "toast show" + (type ? " " + type : "");
    clearTimeout(toastTimer);
    toastTimer = setTimeout(function () {
      el.toast.className = "toast" + (type ? " " + type : "");
    }, 2400);
  }

  function addRecent(name) {
    state.recent.unshift(name);
    state.recent = state.recent.slice(0, 12);
  }

  /* ---------------- 卡片 ---------------- */

  function makeCardHTML(p, opts) {
    opts = opts || {};
    var owned = opts.owned !== false;
    var classes = "card rarity-" + p.rarity.toLowerCase();
    if (opts.extraClass) classes += " " + opts.extraClass;
    if (!owned) classes += " is-locked";
    var tags = p.tags.slice(0, 3);
    var style = "--rc:" + colorFor(p.rarity) + ";--tc:" + p.color + ";--ta:" + p.alt;
    var imgStyle = owned ? "" : ' style="opacity:.82;filter:grayscale(.15)"';
    var html = '<article class="' + classes + '" data-name="' + esc(p.name) + '" style="' + style + '">';
    html += '<div class="card-top">';
    html += '<span class="pos-badge">' + esc(p.pos) + '</span>';
    html += '<span class="rarity-badge">' + p.rarity + "</span>";
    html += "</div>";
    html += '<div class="card-art">';
    html += '<span class="jersey-num">' + esc(p.number || "") + "</span>";
    html += '<img class="card-portrait" src="' + esc(p.img) + '" alt="' + esc(p.name) + '" loading="lazy" decoding="async"' + imgStyle + ">";
    html += "</div>";
    html += '<div class="card-info">';
    html += '<h3 class="card-name">' + esc(p.name) + "</h3>";
    html += '<p class="card-team">' + esc(p.team) + (p.number ? " · #" + esc(p.number) : "") + "</p>";
    html += '<div class="card-tags">' + tags.map(function (t) { return "<i>" + esc(t) + "</i>"; }).join("") + "</div>";
    html += "</div>";
    html += '<span class="card-ovr"><b>' + p.ovr + "</b><span>OVR</span></span>";
    if (!owned) {
      html += '<span class="card-owned">未拥有</span>';
    } else if (opts.isNew) {
      html += '<span class="card-owned new">NEW</span>';
    } else if (opts.ownedCount > 1) {
      html += '<span class="card-owned">×' + opts.ownedCount + "</span>";
    }
    if (opts.matched) html += '<span class="card-match">契合</span>';
    html += "</article>";
    return html;
  }

  /* ---------------- 球风 ---------------- */

  function stylesEqual(a, b) {
    return P.normalizeKeyword(a) === P.normalizeKeyword(b);
  }

  function addStyle(raw) {
    var value = String(raw == null ? "" : raw).trim().replace(/\s+/g, "").slice(0, 10);
    if (!value) return;
    if (currentStyles.length >= 3) {
      toast("最多选择 3 个球风关键词", "error");
      return;
    }
    if (currentStyles.some(function (s) { return stylesEqual(s, value); })) {
      toast("这个球风已经选过了");
      return;
    }
    currentStyles.push(value);
    var coverage = P.players.filter(function (p) { return P.matchesPlayer(p, [value]); }).length;
    if (!coverage) {
      toast("已添加「" + value + "」，但卡池里暂时没有对应标签", "error");
    } else {
      var canon = P.normalizeKeyword(value);
      if (canon !== value) toast("已识别为「" + canon + "」球风");
      else toast("已添加球风：" + value);
    }
    renderStyles();
    saveStyles();
  }

  function removeStyle(index) {
    currentStyles.splice(index, 1);
    renderStyles();
    saveStyles();
  }

  function saveStyles() {
    state.styles = currentStyles.slice();
    P.saveState(state);
  }

  function renderStyles() {
    el.styleChips.innerHTML = P.STYLE_LIST.map(function (style) {
      var active = currentStyles.some(function (s) { return P.normalizeKeyword(s) === style; });
      return '<button type="button" class="chip' + (active ? " active" : "") + '" data-style="' + esc(style) + '">' + esc(style) + "</button>";
    }).join("");

    var coverage = currentStyles.length
      ? P.players.filter(function (p) { return P.matchesPlayer(p, currentStyles); }).length
      : 0;
    if (el.styleCoverage) el.styleCoverage.textContent = currentStyles.length ? "全池契合 " + coverage + " 位" : "未选择球风";

    if (!currentStyles.length) {
      el.activeStyles.innerHTML = '<span class="no-style">未选择 · 按基础概率抽取</span>';
      return;
    }
    el.activeStyles.innerHTML = currentStyles.map(function (s, i) {
      return '<span class="style-tag">' + esc(s) + '<button type="button" data-remove="' + i + '" aria-label="移除' + esc(s) + '">×</button></span>';
    }).join("");
  }

  /* ---------------- 数据面板 ---------------- */

  function updateCollectionStats() {
    var ownedNames = Object.keys(state.owned).filter(function (name) { return playerMap.has(name) && state.owned[name] > 0; });
    var total = P.players.length;
    var count = ownedNames.length;
    var percent = total ? (count / total) * 100 : 0;

    if (el.colProgressText) el.colProgressText.textContent = "已收集 " + count + " / " + total;
    if (el.colProgressBar) el.colProgressBar.style.width = percent.toFixed(2) + "%";
    if (el.heroOwnedCount) el.heroOwnedCount.textContent = count;
    if (el.heroPlayerCount) el.heroPlayerCount.textContent = total;

    var ssrOwned = 0;
    var rarityHtml = ["SSR", "SR", "R", "N"].map(function (rar) {
      var n = ownedNames.filter(function (name) {
        var p = playerMap.get(name);
        return p && p.rarity === rar;
      }).length;
      if (rar === "SSR") ssrOwned = n;
      return '<span style="--rc:' + colorFor(rar) + '"><b>' + rar + '</b> ' + n + " / " + P.pools[rar].length + "</span>";
    }).join("");
    if (el.colRarityStats) el.colRarityStats.innerHTML = rarityHtml;
    if (el.heroSsrCount) el.heroSsrCount.textContent = ssrOwned;
  }

  function updateHeader() {
    if (el.coinCount) el.coinCount.textContent = fmt(state.coins);
    if (el.pityText) el.pityText.textContent = state.pity + " / " + P.PITY;
    if (el.pityBar) el.pityBar.style.width = ((state.pity / P.PITY) * 100).toFixed(2) + "%";
    if (el.totalPullsText) el.totalPullsText.textContent = "累计 " + state.totalPulls + " 抽";
    if (el.soundBtn) el.soundBtn.textContent = state.sound ? "音效 开" : "音效 关";
    updateCollectionStats();
  }

  /* ---------------- 最近选秀 ---------------- */

  function renderRecent() {
    var names = (state.recent || []).filter(function (n) { return playerMap.has(n); }).slice(0, 12);
    if (!names.length) {
      el.recentList.innerHTML = "";
      if (el.recentEmpty) el.recentEmpty.style.display = "";
      return;
    }
    if (el.recentEmpty) el.recentEmpty.style.display = "none";
    el.recentList.innerHTML = names.map(function (name) {
      var p = playerMap.get(name);
      return '<button type="button" class="mini-card" data-name="' + esc(p.name) + '" style="--tc:' + p.color + ';--rc:' + colorFor(p.rarity) + '">' +
        '<em>' + p.rarity + '</em>' +
        '<span class="mini-img"><img src="' + esc(p.img) + '" alt="" loading="lazy" decoding="async"></span>' +
        '<b>' + esc(p.name) + '</b>' +
        '<span>' + esc(p.teamAbbr) + (p.number ? " · #" + esc(p.number) : "") + '</span>' +
        '</button>';
    }).join("");
  }

  /* ---------------- 图鉴 ---------------- */

  function filteredPlayers() {
    var list = P.players.slice();
    if (rarityFilter !== "ALL") {
      list = list.filter(function (p) { return p.rarity === rarityFilter; });
    }
    if (ownedOnly) {
      list = list.filter(function (p) { return (state.owned[p.name] || 0) > 0; });
    }
    var q = searchTerm.trim().toLowerCase();
    if (q) {
      list = list.filter(function (p) {
        return p.name.toLowerCase().indexOf(q) !== -1 ||
          p.team.toLowerCase().indexOf(q) !== -1 ||
          p.teamAbbr.toLowerCase().indexOf(q) !== -1;
      });
    }
    if (sortMode === "ovr") {
      list.sort(function (a, b) { return b.ovr - a.ovr || a.name.localeCompare(b.name); });
    } else if (sortMode === "name") {
      list.sort(function (a, b) { return a.name.localeCompare(b.name); });
    } else if (sortMode === "team") {
      list.sort(function (a, b) { return a.team.localeCompare(b.team) || b.ovr - a.ovr; });
    } else {
      list.sort(function (a, b) { return RARITY_ORDER[a.rarity] - RARITY_ORDER[b.rarity] || b.ovr - a.ovr; });
    }
    return list;
  }

  function renderRarityFilter() {
    var counts = { ALL: P.players.length };
    P.RARITIES.forEach(function (r) { counts[r] = P.pools[r].length; });
    var items = ["ALL"].concat(P.RARITIES.slice().reverse());
    el.rarityFilter.innerHTML = items.map(function (r) {
      var label = r === "ALL" ? "全部" : r;
      return '<button type="button" class="chip' + (rarityFilter === r ? " active" : "") + '" data-filter="' + r + '">' + label + '<small>' + counts[r] + "</small></button>";
    }).join("");
  }

  function renderCollection() {
    var list = filteredPlayers();
    var pages = Math.max(1, Math.ceil(list.length / PAGE_SIZE));
    collectionPage = Math.min(collectionPage, pages);
    var start = (collectionPage - 1) * PAGE_SIZE;
    var slice = list.slice(start, start + PAGE_SIZE);

    el.collectionGrid.innerHTML = slice.map(function (p) {
      var count = state.owned[p.name] || 0;
      return makeCardHTML(p, { owned: count > 0, ownedCount: count });
    }).join("");

    renderPager(pages);
  }

  function renderPager(pages) {
    if (pages <= 1) { el.pager.innerHTML = ""; return; }
    var html = "";
    html += '<button type="button" data-page="' + (collectionPage - 1) + '"' + (collectionPage === 1 ? " disabled" : "") + ">上一页</button>";
    var nums = [];
    for (var i = 1; i <= pages; i++) {
      if (i === 1 || i === pages || Math.abs(i - collectionPage) <= 2) nums.push(i);
      else if (nums[nums.length - 1] !== "...") nums.push("...");
    }
    nums.forEach(function (n) {
      if (n === "...") {
        html += "<span class=\"muted\" style=\"padding:0 4px\">…</span>";
      } else {
        html += '<button type="button" data-page="' + n + '"' + (n === collectionPage ? ' class="active"' : "") + ">" + n + "</button>";
      }
    });
    html += '<button type="button" data-page="' + (collectionPage + 1) + '"' + (collectionPage === pages ? " disabled" : "") + ">下一页</button>";
    el.pager.innerHTML = html;
  }

  /* ---------------- 抽卡 ---------------- */

  function beginPull(count) {
    if (busy) return;
    var cost = count === 10 ? P.COST.ten : P.COST.single;
    if (state.coins < cost) {
      toast("球票不足，点右上角训练营领取", "error");
      return;
    }
    pendingCount = count;
    lastPullCount = count;
    runTear(count);
  }

  function setTearVal(v) {
    if (el.pack) el.pack.style.setProperty("--tear", v.toFixed(3));
  }

  function runTear(count) {
    busy = true;
    pendingCount = count;
    el.pack.classList.add("tearing");
    P.sfx.tear();
    setTimeout(function () {
      executePull(count);
      setTimeout(function () {
        el.pack.classList.remove("tearing");
        setTearVal(0);
      }, 320);
    }, 700);
  }

  function executePull(count) {
    var cost = count === 10 ? P.COST.ten : P.COST.single;
    if (state.coins < cost) {
      busy = false;
      toast("球票不足", "error");
      return;
    }
    state.coins -= cost;

    var draw = P.drawResults({ count: count, styles: currentStyles, pity: state.pity });
    if (!draw.results.length) {
      state.coins += cost;
      busy = false;
      toast("卡池数据异常，请刷新页面", "error");
      return;
    }
    var settlement = P.settleResults(draw.results, state.owned);
    state.pity = draw.pity;
    state.totalPulls += count;
    state.coins += settlement.coins;
    settlement.settled.forEach(function (s) { addRecent(s.player.name); });

    P.saveState(state);
    updateHeader();
    renderRecent();
    renderCollection();

    showPullOverlay(settlement, count);
  }

  function showPullOverlay(settlement, count) {
    pullSession = { settlement: settlement, count: count, revealed: 0 };
    el.pullGrid.className = "pull-grid" + (count === 1 ? " single" : "");
    el.pullEyebrow.textContent = count === 1 ? "PACK OPENED" : "TEN PACK OPENED";
    el.pullTitle.textContent = count === 1 ? "单抽结果" : "十连结果";
    el.pullSubtitle.textContent = "点击卡片翻开";
    el.pullSummary.innerHTML = "获得 <b>" + settlement.settled.length + "</b> 位球星 · 新卡 <b>" + settlement.newCount +
      "</b> 张 · 重复返还 <b>" + settlement.coins + "</b> 球票";

    el.pullGrid.innerHTML = settlement.settled.map(function (s, i) {
      var p = s.player;
      return '<div class="reveal-card" data-index="' + i + '" data-rarity="' + p.rarity + '" style="animation-delay:' + (i * 55) + 'ms">' +
        '<div class="flip-inner">' +
        '<div class="flip-face flip-back"><div class="mono">NBA1K<small>PIXEL LEGENDS</small></div></div>' +
        '<div class="flip-face flip-front">' + makeCardHTML(p, { owned: true, isNew: s.isNew, matched: s.matched }) + "</div>" +
        "</div></div>";
    }).join("");

    el.pullOverlay.classList.add("show");
    el.pullOverlay.setAttribute("aria-hidden", "false");
  }

  function revealCard(card, silent) {
    if (!card || card.classList.contains("flipped")) return;
    card.classList.add("flipped");
    var rarity = card.getAttribute("data-rarity");
    if (pullSession) pullSession.revealed++;
    if (!silent) {
      P.sfx.reveal(rarity);
      if (rarity === "SSR") P.sfx.ssr();
    }
  }

  function revealAll() {
    var cards = $$(".reveal-card:not(.flipped)", el.pullGrid);
    cards.forEach(function (card, i) {
      setTimeout(function () { revealCard(card, i > 0); }, i * 70);
    });
  }

  function closePullOverlay() {
    el.pullOverlay.classList.remove("show");
    el.pullOverlay.setAttribute("aria-hidden", "true");
    pullSession = null;
    busy = false;
  }

  /* ---------------- 详情 ---------------- */

  function openDetail(name) {
    var p = playerMap.get(name);
    if (!p) return;
    var count = state.owned[name] || 0;
    var stats = P.getStats(p);
    var cardHtml = makeCardHTML(p, { owned: true, ownedCount: count });

    el.detailContent.innerHTML =
      '<button class="icon-btn detail-close" id="detailCloseBtn" aria-label="关闭">×</button>' +
      '<div class="detail-card-wrap">' + cardHtml + "</div>" +
      '<div class="detail-body">' +
        '<p class="detail-eyebrow">' + P.RARITY_LABEL[p.rarity] + " · " + p.rarity + "</p>" +
        '<h2 class="detail-name">' + esc(p.name) + "</h2>" +
        '<p class="detail-team">' + esc(p.team) + " · " + esc(P.POS_CN[p.pos] || p.pos) + " · #" + esc(p.number || "—") + "</p>" +
        '<div class="detail-facts">' +
          "<div><b>" + p.ovr + "</b><span>能力值</span></div>" +
          "<div><b>#" + esc(p.number || "—") + "</b><span>球衣号码</span></div>" +
          "<div><b>" + esc(p.pos) + "</b><span>位置</span></div>" +
          "<div><b>" + count + "</b><span>拥有</span></div>" +
        "</div>" +
        '<div class="detail-stats">' + stats.map(function (s) {
          return '<div class="stat-line"><span>' + s.key + '</span><div class="stat-track"><i style="width:' + s.value + '%"></i></div><b>' + s.value + "</b></div>";
        }).join("") + "</div>" +
        '<p class="detail-flavor">' + esc(P.getFlavor(p)) + "</p>" +
        '<div class="detail-tags">' + p.tags.map(function (t) { return "<i>" + esc(t) + "</i>"; }).join("") + "</div>" +
      "</div>";

    el.detailOverlay.classList.add("show");
    el.detailOverlay.setAttribute("aria-hidden", "false");

    var closeBtn = $("#detailCloseBtn");
    if (closeBtn) closeBtn.addEventListener("click", closeDetail);
  }

  function closeDetail() {
    el.detailOverlay.classList.remove("show");
    el.detailOverlay.setAttribute("aria-hidden", "true");
  }

  /* ---------------- 猜猜我是谁 ---------------- */

  var QUIZ_REWARD = 1000;
  var quizRound = null;
  var quizAnsweredTotal = 0;
  var lastQuizName = null;

  function quizPool() {
    return window.NBA_GUESS || null;
  }

  function openQuiz() {
    var pool = quizPool();
    if (!pool || !pool.poolSize) {
      toast("题库加载失败，请刷新页面", "error");
      return;
    }
    quizAnsweredTotal = 0;
    lastQuizName = null;
    el.quizOverlay.classList.add("show");
    el.quizOverlay.setAttribute("aria-hidden", "false");
    nextQuiz();
  }

  function closeQuiz() {
    el.quizOverlay.classList.remove("show");
    el.quizOverlay.setAttribute("aria-hidden", "true");
  }

  function nextQuiz() {
    var pool = quizPool();
    if (!pool) return;
    var q = pool.next(lastQuizName);
    if (!q) return;
    lastQuizName = q.name;
    quizRound = { q: q, answered: false };
    el.quizQuestion.textContent = "根据下面 5 条线索，猜出这位球星是谁";
    el.quizFeedback.className = "quiz-feedback";
    el.quizFeedback.textContent = "";
    el.quizProgress.textContent = "题库 " + pool.poolSize + " 题 · " + pool.curatedCount + " 位传奇";
    el.quizStreak.textContent = "本轮已答对 " + quizAnsweredTotal + " 题";
    el.quizClues.innerHTML = q.clues.map(function (c, i) {
      return '<li class="quiz-clue"><span class="clue-no">' + (i + 1) + '</span><span class="clue-body"><b>' + esc(c.label) + '</b><span>' + esc(c.text) + '</span></span></li>';
    }).join("");
    el.quizOptions.innerHTML = q.options.map(function (opt, i) {
      return '<button type="button" class="quiz-option" data-i="' + i + '"><span class="idx">' + "ABCD"[i] + "</span><span>" + esc(opt) + "</span></button>";
    }).join("");
    Array.prototype.forEach.call(el.quizOptions.children, function (btn, i) {
      btn.addEventListener("click", function () { answerQuiz(i); });
    });
  }

  function answerQuiz(index) {
    if (!quizRound || quizRound.answered) return;
    quizRound.answered = true;
    var q = quizRound.q;
    var buttons = el.quizOptions.querySelectorAll(".quiz-option");
    Array.prototype.forEach.call(buttons, function (btn, i) {
      btn.disabled = true;
      if (i === q.answer) btn.classList.add("correct");
      else if (i === index) btn.classList.add("wrong");
    });
    if (index === q.answer) {
      state.coins += QUIZ_REWARD;
      quizAnsweredTotal++;
      P.saveState(state);
      updateHeader();
      P.sfx.coin();
      P.sfx.ssr();
      el.quizFeedback.className = "quiz-feedback ok";
      el.quizFeedback.textContent = "猜对了！他就是「" + q.options[q.answer] + "」，+" + QUIZ_REWARD + " 积分！";
      el.quizStreak.textContent = "本轮已答对 " + quizAnsweredTotal + " 题";
    } else {
      P.sfx.back();
      el.quizFeedback.className = "quiz-feedback bad";
      el.quizFeedback.textContent = "猜错了，正确答案是「" + q.options[q.answer] + "」";
    }
  }

  /* ---------------- 视图 ---------------- */

  function switchView(view) {
    if (!el.views[view]) return;
    currentView = view;
    el.tabs.forEach(function (tab) {
      tab.classList.toggle("active", tab.getAttribute("data-view") === view);
    });
    Object.keys(el.views).forEach(function (key) {
      el.views[key].classList.toggle("active", key === view);
    });
    if (view === "collection") renderCollection();
    window.scrollTo({ top: 0, behavior: "smooth" });
  }

  /* ---------------- 重置 ---------------- */

  function resetGame() {
    if (!window.confirm("确定要重置进度吗？已收集的球星和球票都会清空。")) return;
    P.resetState();
    state = P.loadState();
    currentStyles = state.styles.slice(0, 3);
    rarityFilter = "ALL";
    searchTerm = "";
    ownedOnly = false;
    sortMode = "rarity";
    collectionPage = 1;
    if (el.searchInput) el.searchInput.value = "";
    if (el.sortSelect) el.sortSelect.value = "rarity";
    if (el.ownedOnly) el.ownedOnly.checked = false;
    renderStyles();
    renderRarityFilter();
    updateHeader();
    renderRecent();
    renderCollection();
    if (window.__NBA1K) window.__NBA1K.state = state;
    toast("进度已重置");
  }

  /* ---------------- 事件绑定 ---------------- */

  function bindEvents() {
    el.tabs.forEach(function (tab) {
      tab.addEventListener("click", function () {
        P.sfx.click();
        switchView(tab.getAttribute("data-view"));
      });
    });

    if (el.soundBtn) {
      el.soundBtn.addEventListener("click", function () {
        state.sound = !state.sound;
        P.sfx.setEnabled(state.sound);
        P.saveState(state);
        updateHeader();
        if (state.sound) P.sfx.click();
      });
    }

    if (el.resetBtn) el.resetBtn.addEventListener("click", resetGame);
    if (el.trainBtn) el.trainBtn.addEventListener("click", function () { P.sfx.click(); openQuiz(); });

    el.styleChips.addEventListener("click", function (e) {
      var chip = e.target.closest(".chip");
      if (!chip) return;
      var style = chip.getAttribute("data-style");
      var idx = currentStyles.findIndex(function (s) { return P.normalizeKeyword(s) === style; });
      if (idx !== -1) {
        removeStyle(idx);
      } else {
        addStyle(style);
      }
      P.sfx.click();
    });

    el.addStyleBtn.addEventListener("click", function () {
      addStyle(el.styleInput.value);
      el.styleInput.value = "";
    });

    el.styleInput.addEventListener("keydown", function (e) {
      if (e.key === "Enter") {
        e.preventDefault();
        addStyle(el.styleInput.value);
        el.styleInput.value = "";
      }
    });

    el.clearStylesBtn.addEventListener("click", function () {
      currentStyles = [];
      renderStyles();
      saveStyles();
    });

    el.activeStyles.addEventListener("click", function (e) {
      var btn = e.target.closest("button[data-remove]");
      if (!btn) return;
      removeStyle(Number(btn.getAttribute("data-remove")));
    });

    el.pull1Btn.addEventListener("click", function () { P.sfx.click(); beginPull(1); });
    el.pull10Btn.addEventListener("click", function () { P.sfx.click(); beginPull(10); });

    el.searchInput.addEventListener("input", function () {
      searchTerm = el.searchInput.value;
      collectionPage = 1;
      renderCollection();
    });

    el.sortSelect.addEventListener("change", function () {
      sortMode = el.sortSelect.value;
      collectionPage = 1;
      renderCollection();
    });

    el.ownedOnly.addEventListener("change", function () {
      ownedOnly = el.ownedOnly.checked;
      collectionPage = 1;
      renderCollection();
    });

    el.rarityFilter.addEventListener("click", function (e) {
      var chip = e.target.closest(".chip");
      if (!chip) return;
      rarityFilter = chip.getAttribute("data-filter");
      collectionPage = 1;
      renderRarityFilter();
      renderCollection();
      P.sfx.click();
    });

    el.collectionGrid.addEventListener("click", function (e) {
      var card = e.target.closest(".card");
      if (!card) return;
      openDetail(card.getAttribute("data-name"));
    });

    el.recentList.addEventListener("click", function (e) {
      var card = e.target.closest(".mini-card");
      if (!card) return;
      openDetail(card.getAttribute("data-name"));
    });

    el.pager.addEventListener("click", function (e) {
      var btn = e.target.closest("button[data-page]");
      if (!btn || btn.disabled) return;
      var page = Number(btn.getAttribute("data-page"));
      if (!page || page === collectionPage) return;
      collectionPage = page;
      renderCollection();
      window.scrollTo({ top: 0, behavior: "smooth" });
    });

    el.pullGrid.addEventListener("click", function (e) {
      var card = e.target.closest(".reveal-card");
      if (card) revealCard(card, false);
    });

    el.skipBtn.addEventListener("click", revealAll);
    el.pullCloseBtn.addEventListener("click", closePullOverlay);
    el.pullBackBtn.addEventListener("click", closePullOverlay);
    el.pullAgainBtn.addEventListener("click", function () {
      var count = lastPullCount;
      closePullOverlay();
      setTimeout(function () { beginPull(count); }, 260);
    });

    el.pullOverlay.addEventListener("click", function (e) {
      if (e.target === el.pullOverlay) closePullOverlay();
    });

    el.detailOverlay.addEventListener("click", function (e) {
      if (e.target === el.detailOverlay) closeDetail();
    });

    if (el.quizCloseBtn) el.quizCloseBtn.addEventListener("click", closeQuiz);
    if (el.quizNextBtn) el.quizNextBtn.addEventListener("click", function () { P.sfx.click(); nextQuiz(); });
    if (el.quizOverlay) el.quizOverlay.addEventListener("click", function (e) {
      if (e.target === el.quizOverlay) closeQuiz();
    });

    document.addEventListener("keydown", function (e) {
      if (e.key !== "Escape") return;
      if (el.quizOverlay && el.quizOverlay.classList.contains("show")) closeQuiz();
      else if (el.detailOverlay.classList.contains("show")) closeDetail();
      else if (el.pullOverlay.classList.contains("show")) closePullOverlay();
    });

    bindPack();
  }

  function bindPack() {
    var drag = { active: false, startY: 0, progress: 0, moved: false };
    var tear = el.packTear;

    el.pack.addEventListener("pointerdown", function (e) {
      if (busy) return;
      drag.active = true;
      drag.startY = e.clientY;
      drag.progress = 0;
      drag.moved = false;
      try { el.pack.setPointerCapture(e.pointerId); } catch (err) { /* ignore */ }
      e.preventDefault();
    });

    el.pack.addEventListener("pointermove", function (e) {
      if (!drag.active) return;
      var dy = drag.startY - e.clientY;
      if (Math.abs(dy) > 4) drag.moved = true;
      var v = Math.max(0, Math.min(1, dy / 130));
      drag.progress = v;
      setTearVal(v);
    });

    function finishDrag() {
      if (!drag.active) return;
      drag.active = false;
      if (drag.progress > 0.3) {
        beginPull(1);
      } else {
        setTearVal(0);
        if (!drag.moved) beginPull(1);
      }
    }

    el.pack.addEventListener("pointerup", finishDrag);
    el.pack.addEventListener("pointercancel", function () {
      drag.active = false;
      setTearVal(0);
    });

    if (tear) {
      tear.addEventListener("pointerdown", function (e) { e.stopPropagation(); });
    }

    el.pack.addEventListener("keydown", function (e) {
      if (e.key === "Enter" || e.key === " ") {
        e.preventDefault();
        beginPull(1);
      }
    });
  }

  /* ---------------- 初始化 ---------------- */

  function init() {
    cacheDom();
    P.sfx.setEnabled(state.sound);
    if (el.heroEyebrow) el.heroEyebrow.textContent = "NBA · 2026-27 · " + P.players.length + " 位球星";
    renderStyles();
    renderRarityFilter();
    updateHeader();
    renderRecent();
    renderCollection();

    if (el.poolSSR) el.poolSSR.textContent = P.pools.SSR.length + " 人";
    if (el.poolSR) el.poolSR.textContent = P.pools.SR.length + " 人";
    if (el.poolR) el.poolR.textContent = P.pools.R.length + " 人";
    if (el.poolN) el.poolN.textContent = P.pools.N.length + " 人";

    bindEvents();

    if (el.trainReward) el.trainReward.textContent = "猜球星 +" + QUIZ_REWARD;

    window.__NBA1K = {
      state: state,
      players: P.players,
      pools: P.pools,
      beginPull: beginPull,
      openDetail: openDetail,
      renderCollection: renderCollection,
      switchView: switchView,
      openQuiz: openQuiz,
      answerQuiz: answerQuiz,
      nextQuiz: nextQuiz
    };
  }

  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", init);
  } else {
    init();
  }
})();
