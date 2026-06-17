/* =========================================================
   reveal.js — 「種明かし」トグル機構
   各ページは <script> で window.DP_INFO を定義してから本JSを読む。
   DP_INFO = {
     type:        "緊急性 (Urgency)",          // NDDA類型
     title:       "偽のカウントダウンタイマー",  // この例の見出し
     techniques:  ["カウントダウンタイマー"],    // 使われている手法（任意）
     why:         "なぜ問題か…",
     alternative: "健全な代替案…"
   }
   解説対象の要素には data-dp="手法名" data-dp-note="補足" を付ける。
   ========================================================= */
(function () {
  "use strict";

  var info = window.DP_INFO || {};

  // --- 戻るリンク ---
  var back = document.createElement("a");
  back.className = "dp-back";
  back.href = "../index.html";
  back.textContent = "← 一覧へ戻る";
  document.body.appendChild(back);

  // --- トグルボタン ---
  var btn = document.createElement("button");
  btn.className = "dp-toggle";
  btn.type = "button";
  btn.textContent = "🔍 種明かし";
  document.body.appendChild(btn);

  // --- 解説パネル ---
  var panel = document.createElement("div");
  panel.className = "dp-panel";

  var techList = (info.techniques && info.techniques.length)
    ? info.techniques.join(" / ")
    : "—";

  panel.innerHTML =
    '<div class="dp-panel__inner">' +
      '<button class="dp-panel__close" type="button">閉じる ✕</button>' +
      '<span class="dp-type">' + esc(info.type || "ダークパターン") + "</span>" +
      "<h2>" + esc(info.title || document.title) + "</h2>" +
      "<dl>" +
        "<dt>使われている手法</dt><dd>" + esc(techList) + "</dd>" +
        "<dt>なぜ問題か</dt><dd>" + esc(info.why || "") + "</dd>" +
      '</dl>' +
      '<dl class="dp-ok">' +
        "<dt>健全な代替案</dt><dd>" + esc(info.alternative || "") + "</dd>" +
      "</dl>" +
      '<p class="tiny" style="margin-top:14px;color:#718096;">' +
        "※ これは研究・教育目的でダークパターンを再現した架空のデモです。実在のサービスではありません。" +
      "</p>" +
    "</div>";
  document.body.appendChild(panel);

  // --- 注釈バブル（data-dp-note を持つ要素にホバー用 title を付与）---
  var marked = document.querySelectorAll("[data-dp-note]");
  for (var i = 0; i < marked.length; i++) {
    marked[i].setAttribute("title", marked[i].getAttribute("data-dp-note"));
  }

  function toggle(on) {
    document.body.classList.toggle("dp-reveal", on);
    btn.classList.toggle("is-on", on);
    btn.textContent = on ? "✓ 種明かし中" : "🔍 種明かし";
  }

  btn.addEventListener("click", function () {
    toggle(!document.body.classList.contains("dp-reveal"));
  });
  panel.querySelector(".dp-panel__close").addEventListener("click", function () {
    toggle(false);
  });

  function esc(s) {
    return String(s == null ? "" : s)
      .replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");
  }
})();
