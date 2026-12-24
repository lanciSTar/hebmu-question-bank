/* 题库打印：在答题卡里提供两种打印版式
 *   - inline      答案随题：每题题干、选项后紧跟答案
 *   - chapter-end 答案在章末：按章节分组，每章先列题目，再在本章最后集中列答案
 * 打印源数据由启动器在打开题库前保存到 window.__JY_PRINT_BANK__（修复后的题库数据）。
 * 不修改题库 app.js / app.css；本文件只增强答题卡 UI 并生成打印预览层。
 */
(function () {
  "use strict";
  var ROOT_ID = "jyPrintRoot";
  var BAR_ID = "jyPrintBar";

  function esc(s) {
    return String(s == null ? "" : s)
      .replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;")
      .replace(/"/g, "&quot;").replace(/'/g, "&#39;");
  }
  function normLetter(ch) {
    var c = String(ch == null ? "" : ch).toUpperCase();
    var code = c.charCodeAt(0);
    if (code >= 0xFF21 && code <= 0xFF25) return String.fromCharCode(65 + code - 0xFF21);
    return c;
  }
  function optionRef(q, token) {
    var opts = (q && Array.isArray(q.o)) ? q.o : [];
    var t = String(token == null ? "" : token).trim();
    var di = -1;
    if (/^\d+$/.test(t)) di = parseInt(t, 10) - 1;
    else if (/^[A-Za-z]$/.test(t)) di = t.toUpperCase().charCodeAt(0) - 65;
    if (di < 0 || di >= opts.length) return "（选项 " + t + "）";
    var p = parseOption(opts[di], di);
    return p.key + ". " + p.text;
  }
  function decodeEntities(s) {
    return String(s)
      .replace(/&nbsp;/gi, " ").replace(/&lt;/gi, "<").replace(/&gt;/gi, ">")
      .replace(/&quot;/gi, '"').replace(/&#39;/g, "'").replace(/&amp;/gi, "&");
  }
  function cleanText(raw, q) {
    var s = String(raw == null ? "" : raw).replace(/\r\n/g, "\n").replace(/\r/g, "\n");
    s = s.replace(/<br\s*\/?>/gi, "\n").replace(/<\/p>\s*<p[^>]*>/gi, "\n");
    s = s.replace(/<(?:p|div|span|font|strong|b|i|u|sub|sup|img|table|tbody|thead|tr|td|th|ul|ol|li)\b[^>]*>/gi, "");
    s = s.replace(/<\/(?:p|div|span|font|strong|b|i|u|sub|sup|table|tbody|thead|tr|td|th|ul|ol|li)>/gi, "");
    s = decodeEntities(s);
    s = s.replace(/\{\{OPT:([^}]+)\}\}/g, function (m, token) { return optionRef(q, token); });
    s = s.replace(/\{\{ANS\}\}/g, "＿＿＿＿");
    return s.replace(/[ \t]+\n/g, "\n").replace(/\n{3,}/g, "\n\n").trim();
  }
  function parseOption(o, i) {
    var s = String(o == null ? "" : o);
    var m = s.match(/^\s*([A-Za-zＡ-Ｅ])[\.．、:：]\s*([\s\S]*)$/);
    if (m) return { key: normLetter(m[1]), text: cleanText(m[2], null) };
    return { key: String.fromCharCode(65 + i), text: cleanText(s, null) };
  }
  function answerText(q) {
    var raw = String(q && q.a != null ? q.a : "").trim();
    if (!raw) return "（无参考答案）";
    var opts = (q && Array.isArray(q.o)) ? q.o : [];
    var compact = raw.replace(/[\s，,、;；]+/g, "");
    if (opts.length && /^[A-Za-z]+$/.test(compact)) {
      var up = compact.toUpperCase();
      var parts = [], ok = true;
      for (var i = 0; i < up.length; i++) {
        var key = up.charAt(i), found = null;
        for (var j = 0; j < opts.length; j++) {
          var p = parseOption(opts[j], j);
          if (p.key === key) { found = p; break; }
        }
        if (!found) { ok = false; break; }
        parts.push(key + ". " + found.text);
      }
      if (ok) return parts.join("；");
    }
    return cleanText(raw, q);
  }
  function groupChapters(bank) {
    var qs = Array.isArray(bank && bank.questions) ? bank.questions : [];
    var order = [], map = {};
    (bank && Array.isArray(bank.chapters) ? bank.chapters : []).forEach(function (ch) {
      var name = (ch && ch.name) || "未分类";
      if (!map[name]) { map[name] = []; order.push(name); }
    });
    qs.forEach(function (q) {
      var name = (q && q.ch) || "未分类";
      if (!map[name]) { map[name] = []; order.push(name); }
      map[name].push(q);
    });
    return order.filter(function (n) { return map[n].length > 0; }).map(function (n) {
      return { name: n, questions: map[n] };
    });
  }
  function buildSheetHtml(bank, mode) {
    var chapters = groupChapters(bank);
    var total = Array.isArray(bank.questions) ? bank.questions.length : 0;
    var modeLabel = mode === "chapter-end" ? "答案在每章末" : "答案随题";
    var html = '<header class="jy-p-head"><h1>' + esc(String(bank.name || "题库")) + "</h1>" +
      '<div class="jy-p-meta">共 ' + total + " 题 · " + chapters.length + " 章 · " + modeLabel + "</div></header>";
    chapters.forEach(function (ch, ci) {
      html += '<section class="jy-p-chapter" data-jy-chapter="' + esc(ch.name) + '">';
      html += '<h2 class="jy-p-chapter-title">第 ' + (ci + 1) + " 章　" + esc(ch.name) + "</h2>";
      html += ch.questions.map(function (q, qi) {
        var stem = cleanText(q.q, q);
        var h = '<div class="jy-p-q" data-jy-q="' + (qi + 1) + '">';
        // 题号与题干同一行：题号、题型小标签、题干都放在 .jy-p-qhead 里（flex 基线对齐）
        h += '<div class="jy-p-qhead">';
        h += '<span class="jy-p-no">' + (qi + 1) + '.</span>';
        h += '<span class="jy-p-type">[' + esc(String(q.t || "")) + "]</span>";
        h += '<span class="jy-p-stem">' + esc(stem).replace(/\n/g, "<br>") + "</span>";
        h += "</div>";
        if (q.o && q.o.length) {
          h += '<ul class="jy-p-opts">';
          q.o.forEach(function (o, oi) { var p = parseOption(o, oi); h += "<li>" + esc(p.key + ". " + p.text) + "</li>"; });
          h += "</ul>";
        }
        if (mode === "inline") {
          h += '<div class="jy-p-answer" data-jy-inline-answer="1"><span class="jy-p-ans-tag">答案：</span>' + esc(answerText(q)).replace(/\n/g, "<br>") + "</div>";
        }
        h += "</div>";
        return h;
      }).join("");
      if (mode === "chapter-end") {
        html += '<div class="jy-p-answers" data-jy-chapter-answers="1"><h3 class="jy-p-answers-title">' + esc(ch.name) + " · 本章答案</h3>";
        html += ch.questions.map(function (q, qi) {
          return '<div class="jy-p-ans-row"><span class="jy-p-ans-no">' + (qi + 1) + '.</span><span class="jy-p-ans-val">' + esc(answerText(q)).replace(/\n/g, "<br>") + "</span></div>";
        }).join("");
        html += "</div>";
      }
      html += "</section>";
    });
    return html;
  }
  function closePrint() {
    var r = document.getElementById(ROOT_ID);
    if (r) r.parentNode.removeChild(r);
    document.documentElement.classList.remove("jy-print-open");
  }
  function openPrint(mode) {
    mode = mode === "chapter-end" ? "chapter-end" : "inline";
    var bank = window.__JY_PRINT_BANK__;
    if (!bank || !Array.isArray(bank.questions) || !bank.questions.length) {
      window.alert("题库还在加载中，请稍候再试。");
      return;
    }
    closePrint();
    var root = document.createElement("div");
    root.id = ROOT_ID;
    root.className = "jy-print-root";
    root.innerHTML =
      '<div class="jy-print-toolbar">' +
        '<div class="jy-print-title">打印预览 · ' + (mode === "chapter-end" ? "答案在每章末" : "答案随题") + "</div>" +
        '<div class="jy-print-tools">' +
          '<button type="button" class="sheet-pg jy-print-mode" data-jy-print-mode="inline">答案随题</button>' +
          '<button type="button" class="sheet-pg jy-print-mode" data-jy-print-mode="chapter-end">答案在章末</button>' +
          '<button type="button" class="sheet-pg jy-print-go" data-jy-print-do="1">打印 / 另存为 PDF</button>' +
          '<button type="button" class="sheet-pg jy-print-close" data-jy-print-close="1">返回题库</button>' +
        "</div>" +
        '<div class="jy-print-note">A4 纵向；打印时每章另起一页，题目尽量不跨页。若浏览器未按预期排版，可在打印设置中关闭“页眉和页脚”。</div>' +
      "</div>" +
      '<article class="jy-print-sheet" id="jyPrintSheet"></article>';
    root.querySelector("#jyPrintSheet").innerHTML = buildSheetHtml(bank, mode);
    root.querySelectorAll("[data-jy-print-mode]").forEach(function (btn) {
      if (btn.getAttribute("data-jy-print-mode") === mode) btn.classList.add("is-on");
      btn.addEventListener("click", function () { openPrint(btn.getAttribute("data-jy-print-mode")); });
    });
    root.querySelector("[data-jy-print-do]").addEventListener("click", function () { window.print(); });
    root.querySelector("[data-jy-print-close]").addEventListener("click", closePrint);
    document.body.appendChild(root);
    document.documentElement.classList.add("jy-print-open");
    root.scrollTop = 0;
  }
  function ensureBar() {
    if (document.getElementById(BAR_ID)) return;
    var sheet = document.getElementById("sheet");
    var top = sheet && sheet.querySelector(".sheet-top");
    var panel = top && top.parentNode;
    if (!panel) return;
    var bar = document.createElement("div");
    bar.id = BAR_ID;
    bar.className = "jy-print-bar";
    bar.innerHTML =
      '<span class="jy-print-label">打印当前题库</span>' +
      '<button type="button" class="sheet-pg jy-print-btn" data-jy-print="inline" title="每题：题干、选项，紧接着答案">答案随题</button>' +
      '<button type="button" class="sheet-pg jy-print-btn" data-jy-print="chapter-end" title="每章先列题目，章末统一列本章答案">答案在章末</button>' +
      '<span class="jy-print-hint">按章节分组，只打印题干、选项、答案</span>';
    panel.insertBefore(bar, top.nextSibling);
    bar.querySelectorAll("button[data-jy-print]").forEach(function (btn) {
      btn.addEventListener("click", function (e) {
        e.preventDefault(); e.stopPropagation();
        openPrint(btn.getAttribute("data-jy-print"));
      });
    });
  }
  function init() {
    ensureBar();
    // 启动器在题库加载后派发 jy-bank-ready；此时如果答题卡已打开，打印栏也已存在。
    window.addEventListener("jy-bank-ready", function () { ensureBar(); });
  }
  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", init);
  else init();

  // 打印预览打开时，阻止后台刷题页面的快捷键（空格/回车/左右键/Esc 等）干扰
  window.addEventListener("keydown", function (e) {
    var r = document.getElementById(ROOT_ID);
    if (!r) return;
    var key = e.key;
    if (key === "Escape" || key === "Esc") { e.preventDefault(); e.stopPropagation(); closePrint(); return; }
    if (key === "ArrowRight" || key === "ArrowLeft") { e.preventDefault(); e.stopPropagation(); return; }
    if (key === "Enter" || key === " ") {
      var ae = document.activeElement;
      e.preventDefault(); e.stopPropagation();
      if (ae && r.contains(ae) && ae.tagName === "BUTTON") ae.click();
      return;
    }
    if (key === "Tab") return;
    e.stopPropagation();
  }, true);

  // 仅给自动化验收/控制台使用的轻量入口
  window.__JY_PRINT__ = { open: openPrint, close: closePrint };
})();
