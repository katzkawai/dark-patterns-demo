/* =========================================================
   ab.js — ダークパターン A/B 実験ハーネス（中核ロジック）
   研究・教育用サンプル。データはこの端末の localStorage にのみ保存。
   割付 / ロギング / 統計（2比率z検定・Welch t）/ 擬似生成 / シナリオ定義
   ========================================================= */
(function (global) {
  "use strict";

  var EVENTS_KEY = "dp_ab_events";
  var PID_KEY = "dp_ab_pid";

  /* ---------- 参加者ID ---------- */
  function uid() {
    // 簡易な擬似ランダムID（ブラウザJSなので Math.random 使用可）
    return "p-" + Math.random().toString(36).slice(2, 10) + Date.now().toString(36).slice(-4);
  }
  function participantId() {
    var id = localStorage.getItem(PID_KEY);
    if (!id) { id = uid(); localStorage.setItem(PID_KEY, id); }
    return id;
  }
  function newParticipant() {
    var id = uid();
    localStorage.setItem(PID_KEY, id);
    return id;
  }

  /* ---------- 決定的ハッシュ（割付用） ---------- */
  function hash32(str) {
    var h = 2166136261 >>> 0; // FNV-1a
    for (var i = 0; i < str.length; i++) {
      h ^= str.charCodeAt(i);
      h = Math.imul(h, 16777619) >>> 0;
    }
    return h >>> 0;
  }

  /* ---------- 割付（50/50・sticky） ----------
     参加者ID×シナリオで決定的に決まるので、再訪しても同じ群になる。 */
  function assignVariant(scenarioId) {
    var pid = participantId();
    var bucket = hash32(pid + "::" + scenarioId) % 2;
    return bucket === 0 ? "control" : "treatment";
  }

  /* ---------- ロギング ---------- */
  function loadEvents() {
    try { return JSON.parse(localStorage.getItem(EVENTS_KEY) || "[]"); }
    catch (e) { return []; }
  }
  function saveEvents(arr) {
    localStorage.setItem(EVENTS_KEY, JSON.stringify(arr));
  }
  function logOutcome(ev) {
    var events = loadEvents();
    events.push({
      participantId: ev.participantId || participantId(),
      scenario: ev.scenario,
      variant: ev.variant,
      choice: ev.choice != null ? ev.choice : "",
      outcomeBinary: ev.outcomeBinary ? 1 : 0, // 1=不用意な選択が発生
      amount: (ev.amount != null) ? ev.amount : null, // 連続指標（カート金額等）
      timeMs: (ev.timeMs != null) ? ev.timeMs : null,
      synthetic: !!ev.synthetic,
      ts: ev.ts || new Date().toISOString()
    });
    saveEvents(events);
  }
  function clearAll() {
    localStorage.removeItem(EVENTS_KEY);
  }
  // 現在の参加者の回答を撤回（デブリーフからのオプトアウト）
  function withdrawCurrent() {
    var pid = participantId();
    saveEvents(loadEvents().filter(function (e) { return e.participantId !== pid; }));
  }

  /* ---------- 統計：正規分布 ---------- */
  // 誤差関数 erf の数値近似（Abramowitz & Stegun 7.1.26）
  function erf(x) {
    var sign = x < 0 ? -1 : 1;
    x = Math.abs(x);
    var a1 = 0.254829592, a2 = -0.284496736, a3 = 1.421413741,
        a4 = -1.453152027, a5 = 1.061405429, p = 0.3275911;
    var t = 1 / (1 + p * x);
    var y = 1 - (((((a5 * t + a4) * t) + a3) * t + a2) * t + a1) * t * Math.exp(-x * x);
    return sign * y;
  }
  function normalCdf(z) { return 0.5 * (1 + erf(z / Math.SQRT2)); }
  function twoSidedP(z) { return 2 * (1 - normalCdf(Math.abs(z))); }

  /* ---------- 統計：2比率z検定 ----------
     群1=control (x1/n1), 群2=treatment (x2/n2)
     diff = p2 - p1 （介入による増分）, 95%CI は非プール標準誤差 */
  function twoPropZTest(x1, n1, x2, n2) {
    if (!n1 || !n2) return null;
    var p1 = x1 / n1, p2 = x2 / n2;
    var pPool = (x1 + x2) / (n1 + n2);
    var sePool = Math.sqrt(pPool * (1 - pPool) * (1 / n1 + 1 / n2));
    var z = sePool === 0 ? 0 : (p2 - p1) / sePool;
    var pValue = twoSidedP(z);
    var seDiff = Math.sqrt(p1 * (1 - p1) / n1 + p2 * (1 - p2) / n2);
    var diff = p2 - p1;
    var ci95 = [diff - 1.96 * seDiff, diff + 1.96 * seDiff];
    var relRisk = p1 === 0 ? null : p2 / p1;
    return {
      p1: p1, p2: p2, n1: n1, n2: n2, x1: x1, x2: x2,
      diff: diff, lift: diff, relRisk: relRisk,
      z: z, pValue: pValue, ci95: ci95, significant: pValue < 0.05
    };
  }

  /* ---------- 統計：Welch の t 検定（連続指標、両側） ---------- */
  function mean(a) { return a.reduce(function (s, v) { return s + v; }, 0) / a.length; }
  function variance(a, m) {
    if (a.length < 2) return 0;
    return a.reduce(function (s, v) { return s + (v - m) * (v - m); }, 0) / (a.length - 1);
  }
  function welchT(aArr, bArr) {
    if (aArr.length < 2 || bArr.length < 2) return null;
    var ma = mean(aArr), mb = mean(bArr);
    var va = variance(aArr, ma), vb = variance(bArr, mb);
    var na = aArr.length, nb = bArr.length;
    var se = Math.sqrt(va / na + vb / nb);
    var t = se === 0 ? 0 : (mb - ma) / se;
    // 大標本では t≈z として正規近似でp値を出す（サンプル実装）
    var pValue = twoSidedP(t);
    return {
      meanA: ma, meanB: mb, diff: mb - ma, t: t, pValue: pValue,
      nA: na, nB: nb, significant: pValue < 0.05
    };
  }

  /* ---------- 集計（シナリオ×群） ---------- */
  function summarize(scenarioId) {
    var rows = loadEvents().filter(function (e) { return e.scenario === scenarioId; });
    function arm(v) { return rows.filter(function (e) { return e.variant === v; }); }
    var c = arm("control"), t = arm("treatment");
    function sum(a) { return a.reduce(function (s, e) { return s + e.outcomeBinary; }, 0); }
    var test = twoPropZTest(sum(c), c.length, sum(t), t.length);
    // 連続指標（amount が記録されている場合のみ）
    var ca = c.filter(function (e) { return e.amount != null; }).map(function (e) { return e.amount; });
    var ta = t.filter(function (e) { return e.amount != null; }).map(function (e) { return e.amount; });
    var amountTest = (ca.length && ta.length) ? welchT(ca, ta) : null;
    return {
      scenarioId: scenarioId,
      nControl: c.length, nTreatment: t.length,
      xControl: sum(c), xTreatment: sum(t),
      test: test, amountTest: amountTest
    };
  }

  /* ---------- シナリオ定義 ----------
     primary outcome (outcomeBinary=1) = 業者に有利だが本人が意図しなかった可能性の高い選択。
     擬似生成用の母比率（rate）と金額（addonAmount等）も保持。 */
  var SCENARIOS = {
    optin: {
      id: "optin",
      title: "会員登録時の同意",
      outcomeLabel: "第三者へのデータ提供に同意したまま登録した割合",
      ref: "examples/04-preselected-optins.html",
      pattern: "事前選択（デフォルトON）",
      // 擬似生成の母比率（文献的な効果量を模した例）
      sim: { control: 0.12, treatment: 0.48 }
    },
    addon: {
      id: "addon",
      title: "カートのオプション",
      outcomeLabel: "延長保証（不要かもしれない有料オプション）を購入した割合",
      ref: "examples/13-sneak-into-basket.html",
      pattern: "こっそりカートへ（プリチェック）",
      base: 6980, addon: 1980,
      sim: { control: 0.14, treatment: 0.62 }
    },
    cookie: {
      id: "cookie",
      title: "Cookie同意バナー",
      outcomeLabel: "「すべて受け入れる」を選んだ割合",
      ref: "examples/05-false-hierarchy.html",
      pattern: "偽の階層構造",
      sim: { control: 0.33, treatment: 0.79 }
    }
  };

  /* ---------- 擬似回答生成 ----------
     各シナリオで control/treatment に nPerArm 人ずつ、母比率からBernoulli抽出。
     synthetic:true で記録。amount は addon シナリオのみ計上。 */
  function simulate(nPerArm, overrides) {
    nPerArm = nPerArm || 200;
    Object.keys(SCENARIOS).forEach(function (sid) {
      var sc = SCENARIOS[sid];
      var rates = (overrides && overrides[sid]) || sc.sim;
      ["control", "treatment"].forEach(function (variant) {
        var rate = rates[variant];
        for (var i = 0; i < nPerArm; i++) {
          var hit = Math.random() < rate;
          var amount = null;
          if (sid === "addon") amount = sc.base + (hit ? sc.addon : 0);
          logOutcome({
            participantId: "sim-" + sid + "-" + variant + "-" + i,
            scenario: sid, variant: variant,
            choice: hit ? "yes" : "no",
            outcomeBinary: hit, amount: amount,
            timeMs: Math.round(2000 + Math.random() * 8000),
            synthetic: true
          });
        }
      });
    });
  }

  /* ---------- フォーマット補助 ---------- */
  function pct(x) { return (x * 100).toFixed(1) + "%"; }
  function fmtP(p) { return p < 0.001 ? "< 0.001" : p.toFixed(3); }

  /* ---------- 公開API ---------- */
  global.AB = {
    EVENTS_KEY: EVENTS_KEY,
    participantId: participantId,
    newParticipant: newParticipant,
    assignVariant: assignVariant,
    logOutcome: logOutcome,
    loadEvents: loadEvents,
    clearAll: clearAll,
    withdrawCurrent: withdrawCurrent,
    twoPropZTest: twoPropZTest,
    welchT: welchT,
    normalCdf: normalCdf,
    summarize: summarize,
    simulate: simulate,
    SCENARIOS: SCENARIOS,
    pct: pct, fmtP: fmtP
  };

  // Node から require された場合（統計検算用）
  if (typeof module !== "undefined" && module.exports) {
    module.exports = global.AB;
  }
})(typeof window !== "undefined" ? window : globalThis);
