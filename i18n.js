/* ==========================================================================
I18N.JS — армянский / русский интерфейс ArmLexPrep.

Исходные тексты сайта написаны по-русски. Когда выбран армянский (по
умолчанию), этот скрипт переводит страницу на лету: обходит текстовые узлы и
атрибуты (placeholder, title, aria-label, alt…), а MutationObserver
переводит всё, что скрипты страниц дорисовывают позже (карточки, модалки,
уведомления). Словарь — в i18n-hy.js (window.ALP_I18N_HY).

Как устроен словарь:
  "Русская строка": "Հայերեն տող"          — точное совпадение (пробелы
                                              схлопываются, края обрезаются);
  "Уровень {n}": "Մակարդակ {n}"             — любые числа в строке: сначала
                                              ищется строка, где числа
                                              заменены на {n};
  "Привет, {s}!": "Բարև, {s}։"              — {s} — произвольный кусок текста
                                              (сам по себе тоже переводится).

Чего нет в словаре — остаётся по-русски; список таких строк на текущей
странице: в консоли браузера ALP_I18N_MISSING().

Подключение: в <head> каждой страницы, сразу после скрипта темы:
  <script src="/i18n-hy.js?v=…"></script>
  <script src="/i18n.js?v=…"></script>
Административные страницы (admin, moderator) остаются на русском.
========================================================================== */
(function () {
  'use strict';

  var STORAGE_KEY = 'alp-lang';
  var LANGS = { hy: 'Հայ', ru: 'Рус' };
  var CYR = /[А-Яа-яЁё]/;
  var NUM = /\d+(?:[  .,]\d+)*/g;

  function readLang() {
    try {
      var saved = localStorage.getItem(STORAGE_KEY);
      if (saved && LANGS[saved]) return saved;
    } catch (e) { /* приватный режим */ }
    return 'hy';
  }

  var lang = readLang();
  var root = document.documentElement;
  var staffPage = /^\/(admin|moderator)(\.html)?$/.test(location.pathname);
  var active = lang === 'hy' && !staffPage;
  root.setAttribute('lang', active ? 'hy' : 'ru');
  root.setAttribute('data-lang', lang);

  var dict = window.ALP_I18N_HY || {};
  var exact = Object.create(null);
  var numeric = Object.create(null);
  var patterns = [];

  function norm(s) { return s.replace(/\s+/g, ' ').trim(); }

  Object.keys(dict).forEach(function (key) {
    var k = norm(key);
    var v = dict[key];
    if (k.indexOf('{s}') !== -1) {
      var src = k.split('{s}').map(function (part) {
        return part.split('{n}').map(function (p) {
          return p.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
        }).join('(\\d+(?:[ \\u00a0.,]\\d+)*)');
      }).join('(.+?)');
      var order = [];
      k.replace(/\{([sn])\}/g, function (_, t) { order.push(t); });
      patterns.push({ re: new RegExp('^' + src + '$'), order: order, out: v });
    } else if (k.indexOf('{n}') !== -1) {
      numeric[k] = v;
    } else {
      exact[k] = v;
    }
  });

  var missing = Object.create(null);

  function translateCore(key) {
    if (exact[key] !== undefined) return exact[key];
    if (/\d/.test(key)) {
      var nums = key.match(NUM);
      var nk = key.replace(NUM, '{n}');
      if (numeric[nk] !== undefined) {
        var i = 0;
        return numeric[nk].replace(/\{n\}/g, function () { return nums[i++] || ''; });
      }
    }
    for (var p = 0; p < patterns.length; p++) {
      var m = patterns[p].re.exec(key);
      if (!m) continue;
      var pat = patterns[p];
      var vals = { s: [], n: [] };
      for (var g = 1; g < m.length; g++) {
        var t = pat.order[g - 1];
        vals[t].push(t === 's' ? (translateCore(norm(m[g])) || m[g]) : m[g]);
      }
      var si = 0, ni = 0;
      return pat.out.replace(/\{([sn])\}/g, function (_, t) {
        return t === 's' ? vals.s[si++] : vals.n[ni++];
      });
    }
    return null;
  }

  // Перевод строки целиком, сохраняя пробелы по краям. null — переводить нечего.
  function tr(text) {
    if (!text || !CYR.test(text)) return null;
    var key = norm(text);
    var out = translateCore(key);
    if (out === null) {
      // многострочные сообщения (alert/confirm) — по абзацам
      if (/\n/.test(text)) {
        var parts = text.split(/\n/);
        var changed = false;
        var res = parts.map(function (line) {
          var r = line.trim() ? translateCore(norm(line)) : null;
          if (r !== null) { changed = true; return r; }
          if (CYR.test(line)) missing[norm(line)] = true;
          return line;
        });
        return changed ? res.join('\n') : null;
      }
      missing[key] = true;
      return null;
    }
    var lead = text.match(/^\s*/)[0];
    var trail = text.match(/\s*$/)[0];
    return lead + out + trail;
  }

  window.alpLang = lang;
  window.alpT = function (s) { return active ? (tr(s) || s) : s; };
  window.ALP_I18N_MISSING = function () {
    var list = Object.keys(missing);
    console.log(list.length + ' строк без перевода:\n' + list.join('\n'));
    return list;
  };

  /* ---------------- переключатель языка в шапке ---------------- */
  function setLang(next) {
    try { localStorage.setItem(STORAGE_KEY, next); } catch (e) { /* ignore */ }
    location.reload();
  }
  window.alpSetLang = setLang;

  function mountSwitch() {
    if (document.querySelector('.lang-switch')) return;
    var host = document.querySelector('.header__actions');
    if (!host) return;
    var box = document.createElement('div');
    box.className = 'lang-switch';
    box.setAttribute('role', 'group');
    box.setAttribute('aria-label', 'Լեզու / Язык');
    box.setAttribute('data-no-i18n', '');
    Object.keys(LANGS).forEach(function (code) {
      var b = document.createElement('button');
      b.type = 'button';
      b.className = 'lang-switch__btn' + (code === lang ? ' is-active' : '');
      b.textContent = LANGS[code];
      b.setAttribute('lang', code);
      b.setAttribute('aria-pressed', code === lang ? 'true' : 'false');
      b.addEventListener('click', function () { if (code !== lang) setLang(code); });
      box.appendChild(b);
    });
    host.insertBefore(box, host.firstChild);
  }

  if (!active) {
    if (!staffPage) {
      if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', mountSwitch);
      else mountSwitch();
    }
    return;
  }

  /* ---------------- даты и числа: ru-RU -> hy-AM ---------------- */
  function swapLocale(loc) {
    if (loc === undefined || loc === null) return 'hy-AM';
    if (typeof loc === 'string' && /^ru(\b|-)/i.test(loc)) return 'hy-AM';
    if (Array.isArray(loc)) return loc.map(swapLocale);
    return loc;
  }
  ['toLocaleDateString', 'toLocaleTimeString', 'toLocaleString'].forEach(function (fn) {
    var orig = Date.prototype[fn];
    Date.prototype[fn] = function (loc, opts) { return orig.call(this, swapLocale(loc), opts); };
  });
  var OrigDTF = Intl.DateTimeFormat;
  var PatchedDTF = function (loc, opts) { return new OrigDTF(swapLocale(loc), opts); };
  PatchedDTF.prototype = OrigDTF.prototype;
  PatchedDTF.supportedLocalesOf = OrigDTF.supportedLocalesOf;
  Intl.DateTimeFormat = PatchedDTF;

  /* ---------------- системные окна ---------------- */
  ['alert', 'confirm', 'prompt'].forEach(function (fn) {
    var orig = window[fn];
    if (typeof orig !== 'function') return;
    window[fn] = function (msg) {
      var args = Array.prototype.slice.call(arguments);
      if (typeof msg === 'string') args[0] = tr(msg) || msg;
      return orig.apply(window, args);
    };
  });

  /* ---------------- обход DOM ---------------- */
  var SKIP_TAGS = { SCRIPT: 1, STYLE: 1, NOSCRIPT: 1, TEXTAREA: 1, CODE: 1, PRE: 1 };
  var ATTRS = ['placeholder', 'title', 'aria-label', 'alt', 'data-tooltip', 'data-label'];

  function skipEl(el) {
    for (var n = el; n && n.nodeType === 1; n = n.parentNode) {
      if (SKIP_TAGS[n.tagName] || n.isContentEditable || n.hasAttribute('data-no-i18n')) return true;
    }
    return false;
  }

  function translateText(node) {
    var v = node.nodeValue;
    if (!v || !CYR.test(v)) return;
    if (node.parentNode && skipEl(node.parentNode)) return;
    var t = tr(v);
    if (t !== null && t !== v) node.nodeValue = t;
  }

  function translateAttrs(el) {
    for (var i = 0; i < ATTRS.length; i++) {
      var a = el.getAttribute(ATTRS[i]);
      if (a && CYR.test(a)) {
        var t = tr(a);
        if (t !== null && t !== a) el.setAttribute(ATTRS[i], t);
      }
    }
    if (el.tagName === 'INPUT' && /^(button|submit|reset)$/i.test(el.type) && CYR.test(el.value)) {
      var tv = tr(el.value);
      if (tv !== null) el.value = tv;
    }
  }

  function translateTree(rootNode) {
    if (!rootNode) return;
    if (rootNode.nodeType === 3) { translateText(rootNode); return; }
    if (rootNode.nodeType !== 1 && rootNode.nodeType !== 9 && rootNode.nodeType !== 11) return;
    if (rootNode.nodeType === 1) {
      if (rootNode.tagName === 'TEXTAREA' && rootNode.parentNode && !skipEl(rootNode.parentNode)) { translateAttrs(rootNode); return; }
      if (skipEl(rootNode)) return;
      translateAttrs(rootNode);
    }
    var walker = document.createTreeWalker(rootNode, NodeFilter.SHOW_ELEMENT | NodeFilter.SHOW_TEXT, {
      acceptNode: function (n) {
        if (n.nodeType === 1) {
          if (n.tagName === 'TEXTAREA' && !n.hasAttribute('data-no-i18n')) { translateAttrs(n); return NodeFilter.FILTER_REJECT; }
          if (SKIP_TAGS[n.tagName] || n.hasAttribute('data-no-i18n') || n.isContentEditable) return NodeFilter.FILTER_REJECT;
          return NodeFilter.FILTER_ACCEPT;
        }
        return CYR.test(n.nodeValue) ? NodeFilter.FILTER_ACCEPT : NodeFilter.FILTER_SKIP;
      }
    });
    var n;
    while ((n = walker.nextNode())) {
      if (n.nodeType === 3) {
        var t = tr(n.nodeValue);
        if (t !== null && t !== n.nodeValue) n.nodeValue = t;
      } else {
        translateAttrs(n);
      }
    }
  }

  function translateTitle() {
    var t = tr(document.title);
    if (t !== null && t !== document.title) document.title = t;
    var metas = document.querySelectorAll('meta[name="description"], meta[property="og:title"], meta[property="og:description"], meta[name="twitter:title"], meta[name="twitter:description"]');
    for (var i = 0; i < metas.length; i++) {
      var c = metas[i].getAttribute('content');
      var tc = c && tr(c);
      if (tc) metas[i].setAttribute('content', tc);
    }
  }

  // Пока первый проход не закончен, страница прозрачна — без мелькания русского.
  var style = document.createElement('style');
  style.textContent = 'html.alp-i18n-pending body{opacity:0!important}';
  document.head.appendChild(style);
  root.classList.add('alp-i18n-pending');
  var reveal = function () { root.classList.remove('alp-i18n-pending'); };
  setTimeout(reveal, 1500);

  var observer = new MutationObserver(function (records) {
    for (var i = 0; i < records.length; i++) {
      var r = records[i];
      if (r.type === 'characterData') {
        translateText(r.target);
      } else if (r.type === 'attributes') {
        var t = r.target;
        if (t.nodeType === 1 && (t.tagName === 'TEXTAREA' ? !skipEl(t.parentNode) : !skipEl(t))) translateAttrs(t);
      } else {
        for (var j = 0; j < r.addedNodes.length; j++) translateTree(r.addedNodes[j]);
      }
    }
  });

  // Наблюдаем за документом с самого начала разбора страницы: узлы
  // переводятся сразу по мере появления, ещё до того, как скрипты в конце
  // body успеют их прочитать (например, разбить заголовок на слова).
  observer.observe(root, {
    childList: true, subtree: true, characterData: true,
    attributes: true, attributeFilter: ATTRS.concat(['value'])
  });

  function start() {
    translateTitle();
    translateTree(document.body);
    mountSwitch();
    new MutationObserver(translateTitle).observe(document.querySelector('title') || document.head, { childList: true, characterData: true, subtree: true });
    requestAnimationFrame(reveal);
  }

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', start);
  else start();
})();
