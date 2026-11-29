/* ═══════════════════════════════════════════════════════════════
   i18n — תשתית תרגום משותפת לתוספי אוצריא
   ───────────────────────────────────────────────────────────────
   עברית היא שפת הבסיס: המפתחות הם מחרוזות המקור בעברית, וכל
   מחרוזת שאין לה תרגום נשארת כמות שהיא. לכן מילון חלקי בטוח —
   הוא לעולם לא "משבש", רק מתרגם את מה שהוגדר.

   שני מצבי עבודה, שאפשר לשלב:

   1. אוטומטי (ברירת מחדל) — סורק את צמתי הטקסט של הדף ומחליף כל
      מחרוזת שקיימת במילון. MutationObserver מטפל גם בתוכן שנוצר
      דינמית (כולל מסגרות כמו Vue/React שמרנדרות אחרי הטעינה).
      מכיוון שרק מחרוזות שבמילון מוחלפות, תוכן ונתונים — שמות
      חכמים, מסכתות, טקסט תורני — אינם נוגעים בהם.

   2. מפורש — data-i18n על אלמנט, או I18n.t() בקוד. מדויק יותר,
      ומתאים למחרוזות שמורכבות בזמן ריצה.

   שימוש:
     <script src="i18n/i18n.js"></script>
     <script src="i18n/en.js"></script>
     ...
     Otzaria.on('plugin.boot', p => I18n.init(p));

   אלמנטים שלא לתרגם:  <div data-i18n-skip> ... </div>
   ═══════════════════════════════════════════════════════════════ */
(function (global) {
  'use strict';

  var dict = null;      // המילון הפעיל; null = עברית (ברירת המחדל)
  var lang = 'he';
  var dir  = 'rtl';
  var observer = null;
  var auto = true;

  /* תגיות שאין לגעת בתוכן שלהן */
  var SKIP_TAGS = { SCRIPT: 1, STYLE: 1, TEXTAREA: 1, CODE: 1, PRE: 1 };

  function t(s) {
    if (s == null || !dict) return s;
    var k = String(s).trim();
    if (!k) return s;
    var v = dict[k];
    if (v == null) return s;
    var str = String(s);
    return str.match(/^\s*/)[0] + v + str.match(/\s*$/)[0];
  }

  /* דילוג: התג עצמו או אחד מאבותיו (SKIP_TAGS / data-i18n-skip). מקבל צומת טקסט או אלמנט. */
  function skipNode(node) {
    var el = node.nodeType === 1 ? node : node.parentElement;
    for (; el; el = el.parentElement) {
      if (SKIP_TAGS[el.tagName]) return true;
      if (el.hasAttribute && el.hasAttribute('data-i18n-skip')) return true;
    }
    return false;
  }

  /* מספר מוביל שנוצר בזמן ריצה: הקוד מרכיב `n + ' ערכים'`, ולכן
     המחרוזת שבדף היא "0 ערכים" ואינה מפתח במילון. המספר נשמר
     כמות שהוא ורק שאר הכיתוב מתורגם. */
  var NUM_PREFIX = /^([0-9][0-9.,  ]*?)\s+(\S.*)$/;

  function lookup(key) {
    if (!dict || !key) return null;
    if (Object.prototype.hasOwnProperty.call(dict, key)) return dict[key];
    var m = NUM_PREFIX.exec(key);
    if (m && Object.prototype.hasOwnProperty.call(dict, m[2])) {
      return m[1] + ' ' + dict[m[2]];
    }
    return null;
  }

  /* מקורות בעברית: צומת/אטריביוט שתורגם נרשם עם המקור והתוצאה, כדי שמעבר שפה (גם חזרה לעברית) ישחזר את המקור.
     אם האפליקציה שינתה את הערך מאז — הוא כבר אינו שווה ל-out, ונחשב מקור חדש. */
  var srcT = new WeakMap(), srcA = new WeakMap(), touched = false, gen = 0;

  function walkTexts(root, fn) {
    if (root.nodeType === 3) { fn(root); return; }
    if (root.nodeType !== 1 || skipNode(root)) return;       // data-i18n-skip מדלג על תת-עץ שלם, לפני הסריקה
    var walker = document.createTreeWalker(root, 1 | 4, {
      acceptNode: function (n) {
        if (n.nodeType === 1) return (SKIP_TAGS[n.tagName] || (n.hasAttribute && n.hasAttribute('data-i18n-skip'))) ? 2 : 3;   // REJECT / SKIP (יורדים לילדים)
        return 1;
      }
    }, false);
    var n, list = [];
    while ((n = walker.nextNode())) list.push(n);
    list.forEach(fn);
  }
  function xText(n) {
    var raw = n.nodeValue;
    if (!raw || !raw.trim()) return;
    var rec = srcT.get(n), src = (rec && rec.out === raw) ? rec.src : raw;
    var tr = lookup(src.trim());
    if (typeof tr !== 'string') return;
    var out = src.match(/^\s*/)[0] + tr + src.match(/\s*$/)[0];
    if (out !== raw) n.nodeValue = out;
    srcT.set(n, { src: src, out: out });
    touched = true;
  }
  function translateTextNodes(root) {
    if (!dict || !root) return;
    walkTexts(root, xText);
  }

  /* ── מצב אוטומטי: אטריביוטים גלויים ── */
  var ATTRS = ['placeholder', 'title', 'aria-label', 'alt'];
  function attrOne(el) {
    if (!dict || skipNode(el)) return;
    var rec = srcA.get(el);
    ATTRS.forEach(function (a) {
      if (!el.hasAttribute(a)) return;
      var v = el.getAttribute(a), r = rec && rec[a], src = (r && r.out === v) ? r.src : v;
      var tr = src && lookup(src.trim());
      if (typeof tr !== 'string') return;
      if (tr !== v) el.setAttribute(a, tr);
      if (!rec) { rec = {}; srcA.set(el, rec); }
      rec[a] = { src: src, out: tr };
      touched = true;
    });
    // value של כפתורים ושדות submit (לא של קלט טקסט רגיל)
    if (el.tagName === 'INPUT' && (el.type === 'button' || el.type === 'submit') && el.value) {
      var tv = lookup(el.value.trim());
      if (typeof tv === 'string') el.value = tv;
    }
  }
  function translateAttrs(root) {
    if (!dict || !root || root.nodeType !== 1 || skipNode(root)) return;
    attrOne(root);
    root.querySelectorAll('[placeholder],[title],[aria-label],[alt],input[type=button],input[type=submit]').forEach(attrOne);
  }

  /* ── מצב מפורש: data-i18n ── */
  var MARKED = [['placeholder', 'data-i18n-placeholder'], ['title', 'data-i18n-title'],
                ['aria-label', 'data-i18n-aria-label'], ['value', 'data-i18n-value']];
  function markedOne(el) {
    if (el.hasAttribute('data-i18n')) {
      if (!el.dataset.i18nSrc) el.dataset.i18nSrc = el.textContent;
      el.textContent = t(el.dataset.i18nSrc);
    }
    MARKED.forEach(function (pair) {
      if (el.hasAttribute(pair[1])) el.setAttribute(pair[0], t(el.getAttribute(pair[1])));
    });
  }
  var MARKED_SEL = '[data-i18n],[data-i18n-placeholder],[data-i18n-title],[data-i18n-aria-label],[data-i18n-value]';
  function applyMarked(root) {
    if (!dict || !root || root.nodeType !== 1) return;
    markedOne(root);
    root.querySelectorAll(MARKED_SEL).forEach(markedOne);
  }

  /* החזרת כל המקורות לעברית (לפני החלפת שפה): טקסט, אטריביוטים ו-data-i18n */
  function restoreAll() {
    if (!touched || !document.body) return;
    walkTexts(document.body, function (n) {
      var rec = srcT.get(n);
      if (rec && rec.out === n.nodeValue) n.nodeValue = rec.src;
      srcT.delete(n);
    });
    document.body.querySelectorAll('[placeholder],[title],[aria-label],[alt]').forEach(function (el) {
      var rec = srcA.get(el);
      if (!rec) return;
      ATTRS.forEach(function (a) { var r = rec[a]; if (r && el.getAttribute(a) === r.out) el.setAttribute(a, r.src); });
      srcA.delete(el);
    });
    document.body.querySelectorAll('[data-i18n]').forEach(function (el) { if (el.dataset.i18nSrc != null) el.textContent = el.dataset.i18nSrc; });
    document.body.querySelectorAll(MARKED_SEL).forEach(function (el) {
      MARKED.forEach(function (pair) { if (el.hasAttribute(pair[1])) el.setAttribute(pair[0], el.getAttribute(pair[1])); });
    });
    touched = false;
  }

  function apply(root) {
    if (!dict) return;
    root = root || document.body || document;
    if (root === document) root = document.documentElement;
    applyMarked(root);
    if (auto) { translateTextNodes(root); translateAttrs(root); }
  }

  /* איחוד שורשים מלוכלכים: מסיר כפילויות ושורשים שאב שלהם כבר ברשימה (ללא איבוד עדכונים) */
  function mergeRoots(list) {
    var set = new Set(list), out = [];
    set.forEach(function (n) {
      for (var p = n.parentNode; p; p = p.parentNode) if (set.has(p)) return;
      out.push(n);
    });
    return out;
  }

  /* עוקב אחרי תוכן שנוצר דינמית. שינויים מצטברים ב-dirty עד הפריים הבא (שתי קבוצות באותו פריים לא הולכות לאיבוד) */
  function startObserver() {
    if (observer || !dict || !auto || !global.MutationObserver) return;
    var dirty = [], dirtyA = [], sched = false, myGen = gen;
    function connect() {
      observer.observe(document.body, {
        childList: true, subtree: true, characterData: true,
        attributes: true, attributeFilter: ATTRS
      });
    }
    function flush() {
      sched = false;
      if (myGen !== gen || !observer) { dirty = []; dirtyA = []; return; }     // החלפת שפה: callback ישן מבוטל
      var roots = mergeRoots(dirty), attrs = dirtyA;
      dirty = []; dirtyA = [];
      observer.disconnect();
      try {
        roots.forEach(function (n) {
          if (!n.isConnected) return;
          if (n.nodeType === 1) { applyMarked(n); translateTextNodes(n); translateAttrs(n); }
          else walkTexts(n, xText);
        });
        attrs.forEach(function (el) { if (el.isConnected) attrOne(el); });
      } finally { connect(); }
    }
    observer = new MutationObserver(function (muts) {
      muts.forEach(function (m) {
        if (m.type === 'childList') {
          m.addedNodes.forEach(function (n) { if (n.nodeType === 1 || n.nodeType === 3) dirty.push(n); });
        } else if (m.type === 'characterData') dirty.push(m.target);                 // צומת הטקסט שהשתנה
        else if (m.type === 'attributes' && m.target) dirtyA.push(m.target);         // האלמנט שהשתנה בעצמו (title/placeholder...)
      });
      if (!sched && (dirty.length || dirtyA.length)) { sched = true; requestAnimationFrame(flush); }
    });
    connect();
  }

  function setLanguage(language, textDirection) {
    gen++;                                      // מבטל callbackים ישנים של ה-observer
    if (observer) { observer.disconnect(); observer = null; }
    restoreAll();                               // שחזור מקורות בעברית לפני החלפת שפה (גם חזרה לעברית)
    lang = language || 'he';
    var table = global.TRANSLATIONS || {};
    dict = (lang !== 'he' && table[lang]) ? table[lang] : null;

    // הכיוון נקבע בזמן ריצה בלבד — ה-HTML הסטטי נשאר dir="rtl"
    // כדרישת ולידציית העיצוב של אוצריא
    dir = textDirection || (dict ? 'ltr' : 'rtl');
    document.documentElement.dir = dir;
    document.documentElement.lang = lang;
    if (document.body) document.body.classList.toggle('ltr', dir === 'ltr');

    if (!dict) return;
    if (document.body) { apply(); startObserver(); }
    else document.addEventListener('DOMContentLoaded', function () { apply(); startObserver(); });
  }

  var settingsBound = false;
  function init(payload, opts) {
    if (opts && opts.auto === false) auto = false;
    var app = (payload && payload.app) || {};
    // language קיים מ-0.9.97; בגרסאות ישנות נגזר מ-locale, ואם אין — עברית
    var language = app.language ||
      (app.locale ? String(app.locale).split('-')[0] : 'he');
    setLanguage(language, app.textDirection);

    // עדכון חי בשינוי שפה (דורש events.subscribe:settings.changed). נרשם פעם אחת בלבד:
    // boot שמגיע אחרי fallback מוצלח (או להפך) קורא ל-init שוב ואסור שיוסיף מאזין כפול.
    if (!settingsBound && global.Otzaria && typeof global.Otzaria.on === 'function') {
      settingsBound = true;
      global.Otzaria.on('settings.changed', function (data) {
        if (!data || data.key !== 'key-settings-language') return;
        global.Otzaria.call('app.getLocale').then(function (res) {
          if (res && res.success && res.data) {
            setLanguage(res.data.language, res.data.textDirection);
          }
        });
      });
    }
  }

  /* אתחול עצמי — אינו מניח ש-Otzaria כבר נטען.

     המנוע נטען לפני otzaria_plugin.js, ולכן בדיקה חד-פעמית של
     window.Otzaria תיכשל תמיד והתרגום לא יופעל. כאן ממתינים
     שהגשר יופיע, ואם ה-boot כבר חלף — נשלפת השפה ישירות. */
  function autoInit(maxWaitMs) {
    var waited = 0, step = 50;
    var booted = false, attached = false;

    function attach() {
      if (attached) return true;
      if (!global.Otzaria || typeof global.Otzaria.on !== 'function') return false;
      attached = true;
      global.Otzaria.on('plugin.boot', function (p) { booted = true; init(p); });

      // רשת ביטחון: אם ה-boot כבר נורה לפני שהספקנו להירשם,
      // שואלים את אוצריא ישירות מה השפה.
      setTimeout(function () {
        if (booted || !global.Otzaria.call) return;
        try {
          global.Otzaria.call('app.getLocale').then(function (res) {
            if (booted) return;
            if (res && res.success && res.data) {
              init({ app: res.data });
            }
          }).catch(function () {});
        } catch (e) {}
      }, 800);
      return true;
    }

    if (attach()) return;
    var timer = setInterval(function () {
      waited += step;
      if (attach() || waited >= (maxWaitMs || 8000)) clearInterval(timer);
    }, step);
  }

  global.I18n = {
    init: init,
    autoInit: autoInit,
    setLanguage: setLanguage,
    apply: apply,
    t: t,
    _mergeRoots: mergeRoots,
    get lang() { return lang; },
    get dir()  { return dir; },
    get isTranslated() { return !!dict; }
  };

  autoInit();
})(window);
