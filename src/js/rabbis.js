/* ===========================================================================
 *  rabbis.js — טאב "ראשונים ואחרונים" (~61 אלף רבנים)
 *  נטען עצלנית: האינדקס (rb-index.js) בלחיצה הראשונה על הטאב; קבצי הרשומות
 *  המלאות (rb-N.js) רק בפתיחת כרטיס רב או בחיפוש בטקסט הביוגרפיה.
 *  ציר הדורות (rb-timeline.js) מסנן את הרשימה בזמן אמת; אפשר להסתיר אותו (נשמר ב-localStorage).
 *  נקודת הכניסה: window.initRabbis (נקראת מ-setTab ב-app.js).
 * ========================================================================= */
(function () {
  'use strict';

  var BASE = 'data/rabbis/';
  var CH = 40;                    // שורות בכל מקטע (chunk) ברשימה הווירטואלית
  var OVERSCAN = 800;             // פיקסלים מעל ומתחת לחלון התצוגה שמרונדרים מראש
  var EST_ROW = 46;               // הערכת גובה שורה עד למדידה
  var TITLES = ['ר', 'רבי', 'הרב', 'רבנו', 'מהרר', 'מוהרר', 'הקדוש', 'הגאון', 'הצדיק'];   // תארים שמתעלמים מהם בחיפוש (רבינו מקופל ל-רבנו)
  var TANA_LINK = {   // שם רשומה -> שם ערך בלשונית תנאים ואמוראים (רק זהויות חד-משמעיות; שם פרטי בלבד לא נכלל)
    'חוני המעגל': 'חוני המעגל', 'התנא יונתן בן עוזיאל': 'יונתן בן עוזיאל', 'רבי אלעזר בן ערך': 'רבי אלעזר בן ערך',
    'רבי חנינא סגן הכהנים': 'רבי חנינא סגן הכהנים', 'רבי יהודה בר אלעאי': 'רבי יהודה בר אלעאי',
    'רבי יהודה הנשיא': 'רבי יהודה הנשיא', 'רבי יוחנן הסנדלר': "ר' יוחנן הסנדלר", "ר' אלעזר הקליר": "ר' אלעזר הקליר", 'אלעזר הקליר': "ר' אלעזר הקליר"
  };
  var ALIASES = { 'מרן': ['יוסף קארו', 'קארו יוסף', 'בית יוסף'] };   // מילת חיפוש -> שמות חלופיים (מתאימים לשם/כינוי בלבד; מנורמל ב-nrmS למטה)
  var MON = ['תשרי', 'חשון', 'כסלו', 'טבת', 'שבט', 'אדר', 'ניסן', 'אייר', 'סיון', 'תמוז', 'אב', 'אלול', 'אדר א', 'אדר ב'];  // כמו RB_MONTHS (זמין לפני טעינת האינדקס)
  var EN_MONTHS = {               // שמות חודשים (Intl באנגלית) -> אינדקס ב-RB_MONTHS
    'Tishri': 0, 'Tishrei': 0, 'Heshvan': 1, 'Cheshvan': 1, 'Marcheshvan': 1, 'Kislev': 2,
    'Tevet': 3, 'Teves': 3, 'Shevat': 4, 'Adar': 5, 'Adar I': 12, 'Adar II': 13,
    'Nisan': 6, 'Iyar': 7, 'Sivan': 8, 'Tamuz': 9, 'Tammuz': 9, 'Av': 10, 'Elul': 11
  };
  var LS_KEY = 'bio-rb-tl-collapsed';
  /* תקופות: lo <= שנה < hi (השנה = לידה, ואם חסרה: פטירה פחות 60). הצבע נגזר ב-CSS: --era-* (style.css) */
  var PERS = [
    { id: 'all', t: 'הכל' },
    { id: 'g', t: 'גאונים', s: 'גאונים', rng: 'עד 1040', lo: 1, hi: 1040, e: 1, css: '--era-g' },
    { id: 'r', t: 'ראשונים', s: 'ראשונים', rng: '1040–1490', lo: 1040, hi: 1490, e: 2, css: '--era-r' },
    { id: 'a', t: 'אחרונים א׳', s: 'אחרונים א׳', rng: '1490–1750', lo: 1490, hi: 1750, e: 3, css: '--era-a' },
    { id: 'b', t: 'אחרונים ב׳', s: 'אחרונים ב׳', rng: '1750–1880', lo: 1750, hi: 1880, e: 4, css: '--era-b' },
    { id: 'c', t: 'דור קרוב', s: 'קרוב', rng: '1880–1950', lo: 1880, hi: 1950, e: 5, css: '--era-c' },
    { id: 'd', t: 'בני זמננו', s: 'זמננו', rng: 'אחרי 1950', lo: 1950, hi: 99999, e: 6, css: '--era-d' },
    { id: 'none', t: 'ללא שנה' }
  ];
  var ERAS = PERS.filter(function (p) { return p.lo != null; });
  /* ציוני דרך: שם הרשומה בדיוק כפי שהוא באינדקס, תווית קצרה, עדיפות (1 = חשוב ביותר) */
  var LANDMARKS = [
    ['יצחקי, שלמה', 'רש״י', 1], ['משה - רמב"ם', 'הרמב״ם', 1], ['קארו, יוסף - בית יוסף', 'הבית יוסף', 1],
    ['ישראל בעל שם טוב', 'הבעש״ט', 1], ['אליהו מוילנא - הגר"א', 'הגר״א', 1], ['סופר, משה - החת"ס', 'החתם סופר', 1],
    ['משה - רמב"ן', 'הרמב״ן', 2], ['לוריא, יצחק - האר"י', 'האר״י', 2], ['איסרלש, משה - הרמ"א', 'הרמ״א', 2],
    ['ישראל מאיר הכהן מראדין', 'החפץ חיים', 2], ['קוק, אברהם יצחק הכהן-ראי"ה', 'הראי״ה', 2],
    ['ר\' סעדיה גאון', 'רס״ג', 3], ['אלפסי, יצחק - הרי"ף', 'הרי״ף', 3], ['יהודה ליוואי - מהר"ל מפרג', 'המהר״ל', 3],
    ['אזולאי, חיים יוסף דוד', 'החיד״א', 3], ['קרליץ, אברהם ישעיה - חזון איש', 'החזון איש', 3], ['ר\' משה פיינשטיין', 'הרב פיינשטיין', 3],
    ['אדרת ן, שלמה - הרשב"א', 'הרשב״א', 4], ['ר\' אשר בן יחיאל (הרא"ש)', 'הרא״ש', 4], ['יעקב מטרויש - רבנו תם', 'ר״ת', 4],
    ['ר\' עובדיה יוסף ב"ר יעקב', 'הרב עובדיה', 4]
  ];
  var LM_SET = {};
  LANDMARKS.forEach(function (m) { LM_SET[m[0]] = 1; });
  var F0 = 750, F1 = 2030;        // תחום ציר הדורות המלא (שנים)

  var inited = false, ready = false;
  var tabOn = false, wasSusp = true;        // suspend/resume: לשונית מוסתרת או מסמך מוסתר
  var R = [];               // רשומות מעובדות: {a:שורת-אינדקס, nn1, na1, ex, exs, k0, k1, sk, nb, key, e}
  var curQ = null;          // השאילתה המנותחת האחרונה (לחיווי "נמצא לפי")
  var idToX = new Map();    // id -> אינדקס ב-R
  var nameToX = new Map();  // שם רשומה -> אינדקס ב-R (רק לציוני הדרך הקטנים; לא לכל המאגר)
  
  var bioN = [];            // טקסט ביוגרפיה מנורמל (לפי אינדקס ב-R), נבנה כשקובץ נטען
  var shardCache = {}, shardP = {};
  var nFiles = 0;
  function eraNum(k) { for (var i = 0; i < ERAS.length; i++) if (k >= ERAS[i].lo && k < ERAS[i].hi) return ERAS[i].e; return 0; }
  var S = { mode: 'list', sort: 'name', per: 'all', lo: 0, hi: 0, q: '', bio: false, yd: 1, ym: 0, cur: -1, label: '' };
  var res = [], base = [], baseT = [], baseKey = '';
  var hist = new Int32Array(2101), histAll = new Int32Array(2101), noYear = 0;   // בסיס נתוני הציר: ספירה לכל שנה (לא DOM לכל רשומה)
  var curBooks = [];
  var openTok = 0;
  var el = {};
  var view, searchT, tl = null, tlOff = false, tlMoveT = 0, exCache = { k: '', v: [] };
  var virt = false, lastRun = 0, runT = 0, resKey = '', dataVer = 0, exTop = null;
  var stats = { computes: 0, scans: 0, sorts: 0 };     // מונים לבדיקות (window.__RB_TEST__)

  /* ----- עזרים ----- */
  function h(s) {
    return String(s == null ? '' : s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
  }
  function bd(t) { return h(t).replace(/(\d+–\d+)/g, '<bdi dir="ltr">$1</bdi>'); }
  function ic(n, s) { return (typeof icon === 'function') ? icon(n, s) : ''; }

  /* נרמול לחיפוש: בלי ניקוד, גרשיים נמחקים, מקפים/פסיקים/נקודות -> רווח */
  function nrm(s) {
    return String(s || '')
      .replace(/[֑-ׇ]/g, '')
      .replace(/[\-־–—_\/\\,;:.()\[\]{}]/g, ' ')
      .replace(/["'׳״`’‘“”!?*]/g, '')
      .replace(/\s+/g, ' ').trim();
  }
  /* נרמול לחיפוש (שאילתה ומפתח): בנוסף ל-nrm — תווי כיווניות, ו"ו/יו"ד כפולות, רבינו=רבנו */
  var FIN = { 'ך': 'כ', 'ם': 'מ', 'ן': 'נ', 'ף': 'פ', 'ץ': 'צ' };   // אותיות סופיות מאוחדות רק בשלד הכתיב (ריף≠ריפ בהתאמה מדויקת)
  function nrmS(s) {
    s = String(s || '')
      .replace(/[\u0591-\u05c7\u200b-\u200f\u202a-\u202e\u2066-\u2069\ufeff"'׳״`’‘“”!?*]/g, '')   // ניקוד, כיווניות, גרשיים
      .replace(/[\-־–—_\/\\,;:.()\[\]{}\s]+/g, ' ').trim();
    if (s.indexOf('וו') >= 0) s = s.replace(/ו{2,}/g, 'ו');
    if (s.indexOf('יי') >= 0) s = s.replace(/י{2,}/g, 'י');
    if (s.indexOf('רבינו') >= 0) s = s.replace(/(^| )רבינו(?= |$)/g, '$1רבנו');
    return s;
  }
  /* ה' הידיעה: מסירים "ה" מובילה בכל מילה רק כשנשארות לפחות 3 אותיות (הלל נשאר) */
  function stripH(s) {
    if (s.charCodeAt(0) !== 1492 && s.indexOf(' ה') < 0) return s;
    return s.replace(/(^| )ה(?=[^ ]{3}|ר[^ ]( |$))/g, '$1');
  }   // וגם הר"ן/הר"ש (ה + ר + אות)
  function skel(s) {      // שלד כתיב: בלי ו/י/א ועם אותיות סופיות מאוחדות (מפראג = מפרג)
    s = s.replace(/[ויא]/g, '');
    return /[ךםןףץ]/.test(s) ? s.replace(/[ךםןףץ]/g, function (c) { return FIN[c]; }) : s;
  }
  (function () {
    var o = {};
    Object.keys(ALIASES).forEach(function (k) { o[nrmS(k)] = ALIASES[k].map(nrmS); });
    ALIASES = o;
  })();
  /* חלקי שם/כינוי נפרדים ("קארו, יוסף - בית יוסף", "...,הרמב"ם,רמב"ם", "(הרא"ש)") להתאמה מדויקת; null כשיש חלק אחד */
  var SEP1 = /\s[-–—]+\s|[()]/, SEP2 = /,|\s[-–—]+\s|[()]/;
  function pieces(a1, a2, n1, n2) {
    a1 = String(a1 || ''); a2 = String(a2 || '');
    if (!SEP1.test(a1) && !SEP2.test(a2)) return null;
    var p = String(a1 || '').split(/\s+[-–—]+\s+|[()]/).concat(String(a2 || '').split(/,|\s+[-–—]+\s+|[()]/)), o = [], i, v;
    for (i = 0; i < p.length; i++) { v = stripH(nrmS(p[i])); if (v && v !== n1 && v !== n2 && o.indexOf(v) < 0) o.push(v); }
    return o.length ? o : null;
  }

  /* גימטריה: 15 -> ט"ו, 16 -> ט"ז, אות בודדת -> עם גרש */
  var GL = [[400, 'ת'], [300, 'ש'], [200, 'ר'], [100, 'ק'], [90, 'צ'], [80, 'פ'], [70, 'ע'], [60, 'ס'], [50, 'נ'],
    [40, 'מ'], [30, 'ל'], [20, 'כ'], [10, 'י'], [9, 'ט'], [8, 'ח'], [7, 'ז'], [6, 'ו'], [5, 'ה'], [4, 'ד'], [3, 'ג'], [2, 'ב'], [1, 'א']];
  function gm(n) {
    var s = '';
    n = Math.floor(n);
    if (n <= 0) return '';
    for (var i = 0; i < GL.length; i++) {
      while (n >= GL[i][0]) {
        if (n === 15) { s += 'טו'; n = 0; break; }
        if (n === 16) { s += 'טז'; n = 0; break; }
        s += GL[i][1]; n -= GL[i][0];
      }
    }
    return s.length === 1 ? s + '׳' : s.slice(0, -1) + '״' + s.slice(-1);
  }

  function loadScript(src) {
    return new Promise(function (ok, bad) {
      var s = document.createElement('script');
      s.src = src;
      s.onload = function () { s.remove(); ok(); };
      s.onerror = function () { s.remove(); bad(new Error('load ' + src)); };
      document.head.appendChild(s);
    });
  }

  /* ----- טעינת קבצי רשומות מלאות ----- */
  /* שתי מערכות עם בעלות נפרדת:
   *  1) מטמון פרטים (כרטיסים): עד DETAIL_MAX קבצים, פינוי LRU; הקובץ של הכרטיס הפתוח מוגן. פתיחת כרטיס לא מכינה טקסט חיפוש.
   *  2) חיפוש בטקסט הביוגרפיה (S.bio): מחזיק את כל הקבצים + bioN רק כל עוד האפשרות מסומנת (טעינה מתחילה רק עם שאילתה לא ריקה); כיבוי משחרר הכול.
   *  ההפניה ב-window.RB_SHARDS נמחקת מיד אחרי הטעינה (מקור אחד בלבד להפניה), ותגית ה-script מוסרת. */
  var DETAIL_MAX = 3;
  var shardUse = [];        // סדר שימוש (האחרון = החדש ביותר)
  var bioDone = {}, bioVer = 0;   // אילו קבצים אונדקסו לחיפוש בביוגרפיה; bioVer עולה בכל שינוי (חלק ממפתח הבסיס)
  function indexBio(n, arr) {
    for (var i = 0; i < arr.length; i++) {
      var r = arr[i], x = idToX.get(r.i);
      if (x == null) continue;
      bioN[x] = nrmS((r.b || '') + ' ' + (r.bp || '') + ' ' + (r.dp || ''));
    }
    bioDone[n] = true; bioVer++;
  }
  function bioCount() { return Object.keys(bioDone).length; }
  function touchShard(n) {
    var i = shardUse.indexOf(n);
    if (i >= 0) shardUse.splice(i, 1);
    shardUse.push(n);
  }
  function trimShards(protect) {
    if (S.bio) return;                       // חיפוש בביוגרפיה הוא הבעלים של הנתונים בזמן שהוא פעיל
    var keep = S.cur >= 0 && R[S.cur] ? R[S.cur].a[10] : -1;
    while (shardUse.length > DETAIL_MAX) {
      var k = -1;
      for (var i = 0; i < shardUse.length; i++) if (shardUse[i] !== protect && shardUse[i] !== keep) { k = i; break; }
      if (k < 0) break;
      delete shardCache[shardUse[k]];
      shardUse.splice(k, 1);
    }
  }
  function releaseBio() {                   // כיבוי חיפוש בביוגרפיה: משחרר טקסט מנורמל ועודף קבצים
    bioN = []; bioDone = {}; bioVer++;
    trimShards(-1);
  }
  function loadShard(n) {
    if (shardCache[n]) {
      touchShard(n);
      if (S.bio && !bioDone[n]) indexBio(n, shardCache[n]);
      return Promise.resolve(shardCache[n]);
    }
    if (shardP[n]) return shardP[n];
    shardP[n] = loadScript(BASE + 'rb-' + (window.RB_VER || '') + '-' + n + '.js').then(function () {
      var a = (window.RB_SHARDS || {})[n];
      if (!a) throw new Error('shard ' + n);
      delete window.RB_SHARDS[n];
      shardCache[n] = a;
      touchShard(n);
      if (S.bio) indexBio(n, a);            // אינדוקס תוכן רק כשחיפוש בביוגרפיה פעיל
      trimShards(n);
      delete shardP[n];
      return a;
    }).catch(function (e) { delete shardP[n]; throw e; });
    return shardP[n];
  }
  function findRec(arr, id) {      // חיפוש בינארי (ממוין לפי i); נפילה לליניארי
    var lo = 0, hi = arr.length - 1;
    while (lo <= hi) {
      var m = (lo + hi) >> 1, v = arr[m].i;
      if (v === id) return arr[m];
      if (v < id) lo = m + 1; else hi = m - 1;
    }
    for (var i = 0; i < arr.length; i++) if (arr[i].i === id) return arr[i];
    return null;
  }

  function ltr(t) { return '<bdi dir="ltr">' + h(t) + '</bdi>'; }

  /* ----- עיבוד האינדקס (בחתיכות כדי לא לתקוע את הממשק) ----- */
  function prepare() {
    var A = window.RB_INDEX || [];
    return new Promise(function (done) {
      var i = 0;
      (function chunk() {
        var t0 = Date.now();
        for (; i < A.length; i++) {
          if ((i & 127) === 127 && Date.now() - t0 > 12) break;     // תקציב זמן למשימה (~12ms) במקום גודל מנה קבוע
          var a = A[i], b = a[3], d = a[4];
          var key = b > 0 ? b : (d > 0 ? Math.max(1, d - 60) : 0);
          var nn = nrmS(a[1]), na = nrmS(a[2]), al = a[11] ? nrmS(a[11]) : '';   // a[11] = שמות חלופיים (אופציונלי)
          var k0 = nn + ' ' + na + (al ? ' ' + al : ''), k1 = ' ' + stripH(k0) + ' ';
          var nn1 = stripH(nn), na1 = stripH(na), ex = pieces(a[1], a[2], nn1, na1);
          if (/[-–]\s*(?:אחי|אחיו|זקנו|גיס|חתן|נכד|אבי|אביו|תלמיד|רבו|בנו|בן)(?:\s|$)/.test(a[1])) { na1 = ''; ex = null; }   // "אברהם מראגולה-אחי": הכינוי "הגר"א" הוא של קרוב, לא התאמה מדויקת
          R.push({ a: a, nn1: nn1, na1: na1, ex: ex, exs: ex ? ex.map(skel) : null, sn: skel(nn1), sa: skel(na1),
            k0: k0, k1: k1, sk: skel(k1), nb: nrmS(a[7]), key: key, e: eraNum(key) });
          idToX.set(a[0], i);
          if (LM_SET[a[1]] === 1 && !nameToX.has(a[1])) nameToX.set(a[1], i);
          if (key > 0 && key <= 2100) histAll[key]++; else if (!key) noYear++;
          if (a[10] + 1 > nFiles) nFiles = a[10] + 1;
        }
        if (i < A.length) {
          setStatus('מעבד נתונים… ' + Math.round(i * 100 / A.length) + '%', false, 'load');
          setTimeout(chunk, 0);
        } else done();
      })();
    });
  }

  /* kind: load (ספינר + שלד) · empty (אין תוצאות) · err (שגיאה) */
  function setStatus(msg, html, kind) {
    if (!el.status) return;
    el.status.hidden = !msg;
    el.status.className = 'empty rb-status' + (kind ? ' k-' + kind : '');
    var pre = '';
    if (kind === 'load') pre = '<span class="rb-spin"></span>';
    else if (kind === 'empty') pre = '<span class="rb-sic">' + ic('search', 32) + '</span>';
    else if (kind === 'err') pre = '<span class="rb-sic err">' + ic('error', 32) + '</span>';
    var post = '';
    if (kind === 'load') { post = '<div class="rb-skels" aria-hidden="true">'; for (var i = 0; i < 7; i++) post += '<i style="width:' + (55 + (i * 37) % 40) + '%"></i>'; post += '</div>'; }
    if (!msg) { el.status.innerHTML = ''; return; }
    if (html) el.status.innerHTML = pre + '<div class="rb-smsg">' + msg + '</div>' + post;
    else { el.status.innerHTML = pre + '<div class="rb-smsg"></div>' + post; el.status.querySelector('.rb-smsg').textContent = msg; }
  }

  /* ----- חיפוש ----- */
  /* תת-שאילתה: t1 = טוקנים בלי תארים ובלי ה' הידיעה; ph = ביטויים (מילים שלמות); sk = שלד כתיב */
  function subQ(n, main) {
    var t = n.split(' ').filter(Boolean);
    var f = t.filter(function (w) { return TITLES.indexOf(w) < 0; });
    if (!f.length) f = t;
    var s1 = stripH(f.join(' ')), full1 = stripH(t.join(' '));
    var t1 = s1.split(' '), ph = [], sk = null, i, w, k, big = false, ks = skel(s1);
    if (t1.length > 1) ph.push(' ' + s1 + ' ');
    if (t.length > 1 && full1 !== s1) ph.push(' ' + full1 + ' ');
    if (main) {
      sk = [];
      for (i = 0; i < t1.length; i++) {
        w = t1[i]; k = skel(w);
        if (k.length < 2 || /[^א-ת0-9]/.test(k)) { sk = null; break; }
        if (k.length > 2) big = true;
        var ka = '';      // כינוי-מקום: וולוזינר -> וולוזין
        if (w.length >= 6 && w.charAt(w.length - 1) === 'ר') { ka = skel(w.slice(0, -1)); if (ka.length < 2) ka = ''; }
        sk.push(new RegExp('(?:^| )[מבלשכ]?(?:' + k + (ka ? '|' + ka : '') + ')(?: |$)'));   // מילה שלמה בשלד, עם אות שימוש אחת (מוולוזין)
      }
      if (!big) sk = null;
    }
    var w2 = [], skp = [];
    for (i = 0; i < t1.length; i++) w2.push(' ' + t1[i] + ' ');
    if (sk) for (i = 0; i < t1.length; i++) {
      k = skel(t1[i]);
      if (t1[i].length >= 6 && t1[i].charAt(t1[i].length - 1) === 'ר') k = skel(t1[i].slice(0, -1));
      skp.push(k);
    }
    return { t0: f, t1: t1, w: w2, s1: s1, full1: full1, pre: full1 + ' ', main: main, ph: ph, sk: sk, skp: skp, ks: ks.length >= 6 ? ks : null };
  }
  function parseQ(q) {
    var n = nrmS(q);
    if (!n) return { t: [], full: '', strip: '', subs: [] };
    var m = subQ(n, true), subs = [m], al = ALIASES[m.s1];
    if (al) for (var i = 0; i < al.length; i++) subs.push(subQ(al[i], false));
    return { t: m.t1, full: m.full1, strip: m.s1, subs: subs };
  }
  function hasAll(s, toks) {
    for (var i = 0; i < toks.length; i++) if (s.indexOf(toks[i]) < 0) return false;
    return true;
  }
  function hasWords(k1, toks) {       // k1 ממורפד ברווחים בקצוות: התאמת מילה שלמה
    for (var i = 0; i < toks.length; i++) if (k1.indexOf(toks[i]) < 0) return false;
    return true;
  }
  function hasSk(sk, q) {
    var i;
    for (i = 0; i < q.sk.length; i++) if (sk.indexOf(q.skp[i]) < 0) return false;      // סינון מהיר לפני ביטוי רגולרי
    for (i = 0; i < q.sk.length; i++) if (!q.sk[i].test(sk)) return false;
    return true;
  }
  /* דרגה בשם/כינוי/שם חלופי: 3 ביטוי שלם · 4 מילים שלמות · 5 תת-מחרוזת · 6 כתיב (שלד, מילה שלמה) · -1 אין */
  function tierName(q, k0, k1, sk) {
    for (var i = 0; i < q.ph.length; i++) if (k1.indexOf(q.ph[i]) >= 0) return 3;
    if (hasWords(k1, q.w)) return 4;
    if (!q.main) return -1;      // שמות חלופיים מוגדרים (מרן): ביטוי/מילים שלמות בלבד
    if (hasAll(k0, q.t0)) return 5;      // תת-מחרוזת: בלי הסרת ה' (הצורה המקורית), כדי לא להרחיב יתר על המידה
    if (q.sk && hasSk(sk, q)) return 6;
    return -1;
  }
  /* התאמה מדויקת לשם/כינוי/אחד מחלקיהם: 0 · באותיות שלד בלבד: 1 · חלק שמתחיל בשאילתה: 2 · אחרת -1 */
  function tierExact(r, q) {
    var s1 = q.s1, f1 = q.full1, i, e = r.ex;
    if (s1 === r.nn1 || s1 === r.na1 || f1 === r.nn1 || f1 === r.na1) return 0;
    if (e) for (i = 0; i < e.length; i++) if (e[i] === s1 || e[i] === f1) return 0;
    if (q.ks) {
      if (q.ks === r.sn || q.ks === r.sa) return 1;
      if (e) for (i = 0; i < e.length; i++) if (r.exs[i] === q.ks) return 1;
    }
    var pre = q.pre;      // שם/כינוי/חלק שמתחיל בשאילתה: "מהר"ל מפרג" לחיפוש "המהר"ל"
    if (r.nn1.startsWith(pre) || r.na1.startsWith(pre)) return 2;
    if (e) for (i = 0; i < e.length; i++) if (e[i].startsWith(pre)) return 2;
    return -1;
  }
  /* דרגת התאמה: 0 מדויק · 1 מדויק בכתיב · 2 תחילת חלק · 3 ביטוי · 4 מילים שלמות · 5 תת-מחרוזת בשם/כינוי · 6 כתיב · 7 ספרים · 8 ביוגרפיה · -1 אין */
  function tierOf(r, x, Q) {
    var best = -1, i, q, t;
    for (i = 0; i < Q.subs.length; i++) {
      q = Q.subs[i];
      if (!q.main && r.k0.indexOf(q.t1[0]) < 0) continue;     // שם חלופי מוגדר: סינון מהיר
      t = tierExact(r, q);
      if (t === 0) return 0;
      if (t < 0) t = tierName(q, r.k0, r.k1, r.sk);
      if (t >= 0 && (best < 0 || t < best)) best = t;
    }
    if (best >= 0) return best;
    q = Q.subs[0];
    /* טוקן בלי רווחים, לכן אינו יכול לחצות גבול שדות: בדיקה לכל טוקן מול כל שדה בלי חיבור מחרוזות */
    var t0 = q.t0, bn = S.bio ? bioN[x] : '', ok7 = true, ok8 = !!bn, w;
    for (i = 0; i < t0.length; i++) {
      w = t0[i];
      if (r.k0.indexOf(w) >= 0 || r.nb.indexOf(w) >= 0) continue;
      ok7 = false;
      if (!bn || bn.indexOf(w) < 0) { ok8 = false; break; }
    }
    if (ok7) return 7;
    if (ok8) return 8;
    return -1;
  }
  /* חיווי "נמצא לפי": כשהרשומה נמצאה רק דרך שם חלופי (עמודה 11) מחזיר אותו, אחרת '' */
  function altHit(x) {
    var a = R[x].a, Q = curQ;
    if (!a[11] || !Q || !Q.t.length || S.mode === 'ys') return '';
    var p0 = nrmS(a[1] + ' ' + a[2]), p1 = ' ' + stripH(p0) + ' ', i, j, n, n1;
    for (i = 0; i < Q.subs.length; i++) if (tierName(Q.subs[i], p0, p1, skel(p1)) > 0) return '';
    var alts = String(a[11]).split(/\s*;\s*/).filter(Boolean), part = '';
    for (j = 0; j < alts.length; j++) {
      n = nrmS(alts[j]); n1 = ' ' + stripH(n) + ' ';
      for (i = 0; i < Q.subs.length; i++) if (tierName(Q.subs[i], n, n1, skel(n1)) > 0) return alts[j];
      if (!part) for (i = 0; i < Q.t.length; i++) if (n.indexOf(Q.t[i]) >= 0) { part = alts[j]; break; }
    }
    return part;
  }

  /* ----- יארצייט: תאריך עברי ----- */
  function hebToday() {
    try {
      var parts = new Intl.DateTimeFormat('en-u-ca-hebrew', { day: 'numeric', month: 'long', year: 'numeric' }).formatToParts(new Date());
      var d = 0, m = null, y = 0;
      parts.forEach(function (p) {
        if (p.type === 'day') d = parseInt(p.value, 10);
        else if (p.type === 'month') m = p.value;
        else if (p.type === 'year' || p.type === 'relatedYear') y = parseInt(p.value, 10) || y;
      });
      if (d > 0 && m != null && EN_MONTHS[m] != null) return { d: d, m: EN_MONTHS[m], y: y };
    } catch (e) { /* נופלים לברירת מחדל */ }
    return null;
  }
  /* אילו אינדקסי חודש ברשומות מתאימים לחודש הנבחר (אדר פשוט ~ אדר א/ב; אדר ב ~ גם "אדר") */
  function monthSet(m) {
    if (m === 5) return [5, 12, 13];
    if (m === 13) return [13, 5];
    return [m];
  }
  var todayH = null;
  function setToday() {
    todayH = hebToday();
    var t = todayH || { d: 1, m: 0, y: 0 };
    S.yd = t.d; S.ym = t.m;
    el.yd.value = S.yd; el.ym.value = S.ym;
  }

  /* ----- חישוב התוצאות ----- */
  function inPer(r) {
    if (S.per === 'all') return true;
    if (S.per === 'none') return r.key === 0;
    return r.key > 0 && r.key >= S.lo && r.key < S.hi;
  }
  function birthK(r) { return r.a[3] > 0 ? r.a[3] : (r.key > 0 ? r.key : 1e9); }
  function deathK(r) { var d = r.a[4]; return d > 0 ? d : (r.a[3] > 0 ? r.a[3] + 60 : 1e9); }

  function prom(r) { var a = r.a; return (a[11] ? 3 : 0) + (a[3] && a[4] ? 1 : 0) + (a[7] ? 1 : 0); }

  function compute() {
    if (S.mode === 'ys') { computeYs(); return; }
    if (!ready) return;
    lastRun = Date.now();
    /* אותו מצב (חיפוש/מצב/מיון/תקופה/טווח/תאריך/גרסת נתוני ביוגרפיה) — אין סריקה, מיון או רינדור חוזרים */
    var rk = S.q + '|' + S.mode + '|' + S.sort + '|' + S.per + '|' + S.lo + '|' + S.hi + '|' + S.label + '|' + S.yd + '|' + S.ym + '|' + (S.bio && S.q ? bioVer : 0) + '|' + dataVer;
    if (rk === resKey) return;
    resKey = rk; stats.computes++;
    var Q = parseQ(S.q), n = Q.t.length, yz = S.mode === 'yz', x, r, t;
    curQ = Q;
    var bk = S.q + '|' + S.mode + '|' + S.yd + '|' + S.ym + '|' + (S.bio && S.q ? bioVer : 0);
    if (bk !== baseKey) {          // בסיס (לפי חיפוש/מצב) + ההיסטוגרמה של הציר — מחושבים מחדש רק כשהשתנו
      baseKey = bk; exTop = null; stats.scans++;
      var ms = yz ? monthSet(S.ym) : null;
      base = []; baseT = [];
      hist = new Int32Array(2101);
      for (x = 0; x < R.length; x++) {
        r = R[x];
        if (yz && !(r.a[5] === S.yd && ms.indexOf(r.a[6]) >= 0)) continue;
        t = 0;
        if (n) { t = tierOf(r, x, Q); if (t < 0) continue; }
        base.push(x); baseT.push(t);
        if (r.key > 0 && r.key <= 2100) hist[r.key]++;
      }
      if (tl && !yz) tl.setData(n ? hist : histAll, histAll);
    }
    var pos = [];
    for (var p = 0; p < base.length; p++) if (yz || inPer(R[base[p]])) pos.push(p);
    var cmp;
    if (yz) {
      cmp = function (p, q) {
        var A = R[base[p]], B = R[base[q]];
        var ba = A.a[7] ? 0 : 1, bb = B.a[7] ? 0 : 1;
        return (baseT[p] - baseT[q]) || (ba - bb) || (deathK(A) - deathK(B)) || (p - q);
      };
    } else if (S.sort === 'birth') {
      cmp = function (p, q) { return (baseT[p] - baseT[q]) || (birthK(R[base[p]]) - birthK(R[base[q]])); };
    } else if (S.sort === 'death') {
      cmp = function (p, q) { return (baseT[p] - baseT[q]) || (deathK(R[base[p]]) - deathK(R[base[q]])); };
    } else {
      /* דרגה (כתיב-שלד זהה = מדויק) ואז בולטות: שם חלופי/שנים/ספרים — כדי שהדמות עצמה תקדים את קרוביה ("אחי הגר"א"); אחר כך סדר האינדקס */
      cmp = n ? function (p, q) {
        var ta = baseT[p] === 1 ? 0 : baseT[p], tb = baseT[q] === 1 ? 0 : baseT[q];
        return (ta - tb) || (prom(R[base[q]]) - prom(R[base[p]])) || (p - q);
      } : function (p, q) { return (baseT[p] - baseT[q]); };
    }
    /* שאילתה ריקה במיון שם, מחוץ ליארצייט: סדר הבסיס (סדר האינדקס) כבר נכון וכל הדרגות 0 — מדלגים על המיון */
    if (yz || n || S.sort !== 'name') { pos.sort(cmp); stats.sorts++; }
    res = pos.map(function (p) { return base[p]; });
    renderList();
    renderMeta();
  }
  /* בזמן גרירת מברשת: חישוב מוגבל בקצב כדי שהגרירה תישאר חלקה */
  function computeSoon() {
    if (isSusp()) return;
    var wait = 70 - (Date.now() - lastRun);
    if (wait <= 0) { clearTimeout(runT); runT = 0; compute(); return; }
    if (!runT) runT = setTimeout(function () { runT = 0; compute(); }, wait);
  }

  /* דוגמאות מוכרות לטווח שנים (ל-tooltip של הציר): מעדיפים רשומות עם כינוי וספרים.
     סיכום קטן לכל שנה (3 המועמדים הטובים ביותר) נבנה בסריקה אחת בעת שינוי בסיס התוצאות; ה-tooltip ממזג שנים בלבד.
     סדר: ציון יורד, ואז אינדקס עולה — זהה לאלגוריתם המקורי (סריקה בסדר הבסיס, שוויון: הקודם מנצח). */
  function scoreEx(r) { return (r.a[2] ? 2 : 0) + (r.a[7] ? 1 : 0) + (r.a[3] && r.a[4] ? .5 : 0); }
  function buildExTop() {
    var m = new Map(), p, r, sc, l;
    for (p = 0; p < base.length; p++) {
      r = R[base[p]];
      if (r.key < 1 || r.key > 2100) continue;
      sc = scoreEx(r);
      if (sc < 2) continue;
      l = m.get(r.key);
      if (!l) { l = []; m.set(r.key, l); }
      if (l.length < 3 || sc > l[l.length - 1][0]) {
        l.push([sc, base[p]]);
        l.sort(function (a, b) { return b[0] - a[0] || a[1] - b[1]; });
        if (l.length > 3) l.pop();
      }
    }
    return m;
  }
  function examples(lo, hi) {
    var k = lo + '|' + hi + '|' + baseKey;
    if (exCache.k === k) return exCache.v;
    if (!exTop) exTop = buildExTop();
    var cand = [];
    for (var y = Math.max(lo, 1); y < hi && y <= 2100; y++) {
      var l = exTop.get(y);
      if (l) for (var j = 0; j < l.length; j++) cand.push(l[j]);
    }
    cand.sort(function (a, b) { return b[0] - a[0] || a[1] - b[1]; });
    var v = cand.slice(0, 3).map(function (t) { var a = R[t[1]].a; return a[2] ? a[2].split(',')[0] : a[1]; });
    exCache = { k: k, v: v };
    return v;
  }

  /* ----- רינדור הרשימה ----- */
  function yrs(a) {
    var b = a[3], d = a[4];
    if (!b && !d) return '';                 // אין שנים ידועות — לא מציגים כלום (במקום "?")
    if (b && d) return b + '–' + d;
    return b ? 'נולד ' + b : 'נפטר ' + d;
  }
  function rowHtml(x, first, i) {
    var a = R[x].a, ah = altHit(x);
    return '<div class="row rb-row' + (x === S.cur ? ' active' : '') + '" data-x="' + x + '"' + (i != null ? ' data-i="' + i + '"' : '') + ' role="button" tabindex="' + (first ? 0 : -1) + '">' +
      '<span class="nm">' + h(a[1]) + (a[2] ? ' <small class="rb-k">' + h(a[2]) + '</small>' : '') +
      (ah ? '<small class="rb-k rb-alt" style="display:block;font-size:.72em">נמצא לפי: ' + h(ah) + '</small>' : '') + '</span>' +
      (yrs(a) ? '<span class="rb-yrs">' + h(yrs(a)) + '</span>' : '') + (R[x].e ? '<i class="rb-edot e' + R[x].e + '"></i>' : '') + '</div>';
  }
  /* ----- רשימה וירטואלית (חלון) -----
     הרשימה הלוגית (res) מחולקת למקטעים של CH שורות. רק המקטעים שחופפים לחלון התצוגה ± OVERSCAN מרונדרים;
     מרווחים (spacer) מעל ומתחת מייצגים את הגובה הלוגי המלא, כך שפס הגלילה יציב וקפיצה רחוקה אינה יוצרת את השורות שבדרך.
     גובה מקטע נמדד אחרי רינדור (תומך בשורות בגובה משתנה: כינוי, "נמצא לפי", גופן, רוחב) ועד אז מוערך לפי ממוצע.
     עוגן הגלילה (המקטע שבראש התצוגה) נשמר בעת תיקון הערכות, למניעת קפיצות. */
  var hs = [], mSum = 0, mRows = 0;           // גובה נמדד לכל מקטע + סכומים לממוצע
  var rA = 0, rB = -1, winRaf = 0, focusI = 0, vw = 0, winStats = { renders: 0, maxRows: 0 };
  function nChunks() { return Math.ceil(res.length / CH); }
  function chRows(c) { return Math.min(CH, res.length - c * CH); }
  function chH(c) { return hs[c] != null ? hs[c] : chRows(c) * (mRows ? mSum / mRows : EST_ROW); }
  /* תכנון חלון: פונקציה טהורה. heightOf(c) = גובה מקטע. מחזירה טווח מקטעים [a,b], היסט המקטע הראשון, גובה כולל,
     והמקטע שבראש התצוגה (ca) עם היסטו. */
  function planWindow(n, heightOf, top, view, over) {
    var off = 0, a = -1, b = -1, offA = 0, ca = 0, offCa = 0, c, h, lo = top - over, hi = top + view + over, offB1 = 0, caSet = false;
    for (c = 0; c < n; c++) {
      h = heightOf(c);
      if (!caSet && off + h > top) { ca = c; offCa = off; caSet = true; }
      if (a < 0 && off + h > lo) { a = c; offA = off; }
      if (off < hi) { b = c; offB1 = off + h; }
      off += h;
    }
    if (a < 0 && n) { a = n - 1; offA = off - heightOf(n - 1); }          // גלילה מעבר לסוף: המקטע האחרון
    if (!caSet && n) { ca = n - 1; offCa = off - heightOf(n - 1); }
    if (b < a) { b = a; offB1 = offA + (n ? heightOf(a) : 0); }
    return { a: a, b: b, offA: offA, total: off, tail: Math.max(0, off - offB1), ca: ca, offCa: offCa };
  }
  function chunkHtml(c) {
    var s = '<div class="rb-ck" data-c="' + c + '">', e = Math.min(res.length, (c + 1) * CH);
    for (var i = c * CH; i < e; i++) s += rowHtml(res[i], i === focusI, i);
    return s + '</div>';
  }
  function winRender(force) {
    winRaf = 0;
    if (!virt || !res.length || !el.scroll) return;
    var top = el.scroll.scrollTop, view = el.scroll.clientHeight || 600;
    var pl = planWindow(nChunks(), chH, top, view, OVERSCAN);
    if (!force && pl.a === rA && pl.b === rB) return;
    var ae = document.activeElement, fx = (ae && ae.classList && ae.classList.contains('rb-row') && el.list.contains(ae)) ? ae.getAttribute('data-i') : null;
    var s = '<div class="rb-sp" style="height:' + pl.offA + 'px"></div>';
    for (var c = pl.a; c <= pl.b; c++) s += chunkHtml(c);
    s += '<div class="rb-sp" style="height:' + pl.tail + 'px"></div>';
    el.list.innerHTML = s;
    rA = pl.a; rB = pl.b; winStats.renders++;
    winStats.maxRows = Math.max(winStats.maxRows, el.list.querySelectorAll('.rb-row').length);
    /* מדידה ותיקון הערכות; העוגן נשמר */
    if (!el.list.querySelector('.rb-row[tabindex="0"]')) { var f1 = el.list.querySelector('.rb-row'); if (f1) f1.tabIndex = 0; }     // תמיד שורה אחת נגישה ב-Tab
    var delta = top - pl.offCa, cks = el.list.children;
    if (!el.scroll.clientHeight) return;                // אין פריסה (מוסתר): לא מודדים כדי לא לשמור גבהים אפסיים
    for (var k = 1; k < cks.length - 1; k++) {
      var cc = +cks[k].getAttribute('data-c'), hh = cks[k].offsetHeight;
      if (hs[cc] == null) { mRows += chRows(cc); mSum += hh; } else mSum += hh - hs[cc];
      hs[cc] = hh;
    }
    var p2 = planWindow(nChunks(), chH, top, view, OVERSCAN);
    cks[0].style.height = planOff(pl.a) + 'px';
    cks[cks.length - 1].style.height = Math.max(0, p2.total - planOff(pl.b + 1)) + 'px';
    var want = planOff(pl.ca) + delta;
    if (Math.abs(want - top) > 1) el.scroll.scrollTop = want;
    if (fx != null) {
      var fe = el.list.querySelector('.rb-row[data-i="' + fx + '"]');
      if (fe) fe.focus({ preventScroll: true });
    }
  }
  function planOff(c) { var o = 0; for (var i = 0; i < c; i++) o += chH(i); return o; }
  function winSchedule() { if (virt && !winRaf) winRaf = requestAnimationFrame(function () { winRender(false); }); }
  /* גלילה לשורה לוגית i (גם אם אינה מרונדרת): קפיצה ישירה, ללא יצירת השורות שבדרך */
  function revealIdx(i) {
    var c = Math.floor(i / CH);
    if (c < rA || c > rB) { el.scroll.scrollTop = planOff(c); winRender(true); }
  }
  function focusIdx(i) {
    i = Math.max(0, Math.min(res.length - 1, i));
    focusI = i;
    revealIdx(i);
    var prev = el.list.querySelector('.rb-row[tabindex="0"]'); if (prev) prev.tabIndex = -1;
    var n = el.list.querySelector('.rb-row[data-i="' + i + '"]');
    if (n) { n.tabIndex = 0; n.focus(); }
  }
  function winReset() { hs = []; rA = 0; rB = -1; focusI = 0; }
  function renderList() {
    el.list.innerHTML = '';
    virt = true; winReset();
    el.scroll.scrollTop = 0;
    if (!res.length) {
      var tip = (S.q && !S.bio) ? '<div class="rb-tip">אפשר לסמן “חפש גם בטקסט הביוגרפיה”.</div>' : '';
      var act = (S.q || S.per !== 'all') ? '<button type="button" class="navbtn rb-reset">' + ic('reset', 16) + '<span>נקה סינונים</span></button>' : '';
      setStatus('<div>לא נמצאו תוצאות</div>' + tip + act, true, 'empty');
    } else {
      setStatus('');
      winRender(true);
    }
  }
  function perEra() { return PERS.filter(function (p) { return p.id === S.per && p.lo != null; })[0]; }
  /* תוכן חיווי הטווח (צ'יפ עם כפתור ניקוי): בכותרת הציר כשהוא פתוח, ובשורה נפרדת כשהוא מוסתר */
  function rangeHtml(n) {
    var lab = S.label ? bd(S.label) : '<bdi dir="ltr">' + S.lo + '–' + (S.hi - 1) + '</bdi>';
    return '<span class="rb-note-l">' + lab + '</span><span class="rb-note-c">' + n.toLocaleString('he') + ' רבנים</span>' +
      '<button type="button" class="rb-note-x" aria-label="נקה סינון" title="נקה סינון">' + ic('dismiss', 14) + '</button>';
  }
  function renderMeta() {
    if (S.mode === 'ys') return;
    var n = res.length, custom = S.per === 'custom', yz = S.mode === 'yz';
    el.count.textContent = n.toLocaleString('he') + ' רבנים';
    // חיווי הטווח: בכותרת הציר (פתוח) או בשורת note (מוסתר) — תמיד נראה כשיש סינון פעיל
    el.read.hidden = !(custom && !tlOff && !yz);
    el.note.hidden = !(custom && tlOff && !yz);
    if (custom) { if (!el.read.hidden) el.read.innerHTML = rangeHtml(n); if (!el.note.hidden) el.note.innerHTML = rangeHtml(n); }
    el.tlTitleHint.hidden = !el.read.hidden;
    // כותרת הרשימה
    var lab;
    if (yz) lab = 'יארצייט';
    else if (S.per === 'all') lab = 'כל התקופות';
    else if (S.per === 'none') lab = 'ללא שנה';
    else if (custom) lab = S.label || (S.lo + '–' + (S.hi - 1));
    else { var pp = PERS.filter(function (x) { return x.id === S.per; })[0]; lab = pp ? pp.t + ' · ' + pp.rng : ''; }
    el.lh.innerHTML = '<span class="lh-t">' + bd(lab) + '</span><span class="lh-n">' + n.toLocaleString('he') + '</span>';
    // צ'יפים (שורת התקופות כשהציר מוסתר + צ'יפ "ללא שנה" בכותרת הציר)
    view.querySelectorAll('.rb-chip').forEach(function (c) {
      var on = c.dataset.p === S.per;
      c.classList.toggle('on', on); c.setAttribute('aria-pressed', on ? 'true' : 'false');
    });
    if (tl && !yz) {
      var pe = perEra();
      if (custom) tl.setSel(S.lo, S.hi);
      else if (pe) tl.setSel(pe.lo, pe.hi);
      else tl.clearSel();
    }
    if (yz) {
      var isT = !!todayH && todayH.d === S.yd && todayH.m === S.ym;
      el.yzh.textContent = (isT ? 'יארצייט היום' : 'יארצייט') + ' — ' + gm(S.yd) + ' ' + MON[S.ym] +
        (isT && todayH.y ? ' ' + gm(todayH.y % 1000) : '');
      el.yzb.hidden = isT;
    }
  }

  /* הצגה/הסתרה של אזור הציר (עם שמירה ב-localStorage) */
  function syncChrome(animate) {
    var yz = S.mode === 'yz' || S.mode === 'ys';     // במצבים אלה הציר/צ'יפים/מיון אינם רלוונטיים
    el.tlBox.classList.toggle('off', tlOff || yz);
    el.tlBox.hidden = false;
    if (animate) {
      el.tlBox.classList.add('moving'); clearTimeout(tlMoveT);
      tlMoveT = setTimeout(function () { el.tlBox.classList.remove('moving'); }, 320);
    }
    if (tlOff || yz) el.tlBox.setAttribute('inert', ''); else el.tlBox.removeAttribute('inert');
    el.tlBox.setAttribute('aria-hidden', (tlOff || yz) ? 'true' : 'false');
    el.tlBtn.setAttribute('aria-expanded', tlOff ? 'false' : 'true');
    el.tlBtn.classList.toggle('is-off', tlOff);
    el.tlBtn.disabled = yz;
    el.tlBtn.querySelector('.tt').textContent = tlOff ? 'הצג ציר' : 'הסתר ציר';
    el.tlBtn.title = tlOff ? 'הצג את ציר הדורות' : 'הסתר את ציר הדורות';
    el.chips.hidden = yz || !tlOff;      // כשהציר פתוח, פס התקופות שבציר משמש כסינון תקופה
    if (ready) renderMeta();
    if (!tlOff && !yz && tl) tl.refresh();
  }
  function setTlOff(v, animate) {
    tlOff = !!v;
    try { localStorage.setItem(LS_KEY, tlOff ? '1' : '0'); } catch (e) { /* ללא שמירה */ }
    syncChrome(animate);
  }

  /* ----- כרטיס רב ----- */
  function openCard(x) {
    var tok = ++openTok;
    S.cur = x;
    el.body.querySelectorAll('.rb-row.active').forEach(function (r) { r.classList.remove('active'); });
    var row = el.list.querySelector('.rb-row[data-x="' + x + '"]');
    if (row) row.classList.add('active');
    view.classList.add('show-detail');
    el.dp.scrollTop = 0;
    var a = R[x].a;
    if (tl) tl.setCurrent(R[x].key);        // סימון הרב הפתוח על הציר
    el.dc.innerHTML = '<div class="rb-msg">טוען…</div>';
    loadShard(a[10]).then(function (arr) {
      if (tok !== openTok) return;
      showCard(x, findRec(arr, a[0]));
    }).catch(function () {
      if (tok !== openTok) return;
      el.dc.innerHTML = '<div class="rb-msg">שגיאה בטעינת הנתונים. <button type="button" class="navbtn rb-retry" data-x="' + x + '">נסה שוב</button></div>';
    });
  }
  /* פס חיים: מיקום הרב על ציר התקופות (מקשר בין הכרטיס לציר הדורות) */
  function pctR(y) { return Math.max(0, Math.min(100, (y - F0) / (F1 - F0) * 100)); }   // מרחק מהימין (הקדום מימין)
  function winStyle(lo, hi) {
    var r = pctR(lo), l = pctR(hi);
    return 'right:' + r + '%;width:' + Math.max(0, l - r) + '%';
  }
  function lifeStrip(r) {
    var a = r.a;
    if (r.key <= 0) return '';
    var b0 = a[3] > 0 ? a[3] : r.key, d0 = a[4] > 0 ? a[4] : b0 + 1;
    var segs = ERAS.map(function (e) {
      var lo = Math.max(e.lo, F0), hi = Math.min(e.hi, F1);
      return hi > lo ? '<i class="e' + e.e + '" style="' + winStyle(lo, hi) + '"></i>' : '';
    }).join('');
    var lo = Math.max(b0, F0), hi = Math.max(Math.min(d0, F1), lo + 3);
    return '<div class="rb-life" aria-hidden="true"><div class="bar">' + segs + '<b style="' + winStyle(lo, hi) + '"></b></div>' +
      '<div class="ends"><span>' + F0 + '</span><span>' + F1 + '</span></div></div>';
  }
  function fact(label, val) { return val ? '<div class="rb-f"><b>' + label + '</b><span>' + val + '</span></div>' : ''; }
  function lifeVal(txt, yr, place) {
    var v = txt ? h(txt) : '';
    if (yr) v += v ? ' (' + yr + ')' : String(yr);
    if (place) v += (v ? ' · ' : '') + h(place);
    return v;
  }
  function showCard(x, rec) {
    rec = rec || {};
    var r = R[x], a = r.a;
    if (rec.n && rec.n !== a[1]) rec = {};          // הגנה: כרטיס שאינו תואם לשורה שנבחרה — לא מציגים עליו פרטים של רב אחר
    var name = rec.n || a[1];
    var yzv = (a[5] > 0 && a[6] >= 0) ? '<a class="rb-yzl" data-d="' + a[5] + '" data-m="' + a[6] + '">' + gm(a[5]) + ' ' + h(MON[a[6]]) + '</a>' : '';
    var bk = rec.bk;
    if (!bk || !bk.length) bk = a[7] ? a[7].split('; ').map(function (t) { return [t, '']; }) : [];
    curBooks = bk;
    var books = '';
    if (bk.length) {
      books = '<h3 class="rb-h">ספרים (' + bk.length + ')</h3><div class="rb-books">' + bk.map(function (b, i) {
        return '<button type="button" class="rb-book" data-k="' + i + '">' + ic('book', 16) + '<span>' + h(b[0]) + (b[1] ? ' <small>' + h(b[1]) + '</small>' : '') + '</span></button>';
      }).join('') + '</div>';
    }
    var role = rec.r || a[9] || '';
    el.dc.innerHTML =
      '<div class="detail-head"><span class="detail-ic">' + ic('person', 26) + '</span>' +
      '<div class="detail-head-t"><h2 class="detail-name">' + h(name) + '</h2>' +
      (role ? '<div class="detail-sub">' + h(role) + '</div>' : '') + '</div></div>' +
      lifeStrip(r) +
      '<div class="rb-facts">' +
      fact('כינוי', h(rec.k || a[2])) + fact('אב', h(rec.f)) +
      fact('נולד', lifeVal(rec.bt, a[3], rec.bp)) +
      fact('נפטר', lifeVal(rec.dt, a[4], rec.dp)) +
      fact('יארצייט', yzv) + '</div>' +
      '<div class="rb-acts">' +
      (r.key > 0 ? '<button type="button" class="navbtn rb-gen">' + ic('calendar', 16) + '<span>בני דורו</span></button>' : '') +
      (TANA_LINK[a[1]] ? '<button type="button" class="navbtn rb-tana" data-n="' + h(TANA_LINK[a[1]]) + '">' + ic('person', 16) + '<span>ערך בתנאים ואמוראים</span></button>' : '') + '</div>' +
      (rec.b ? '<div class="body rb-bio-t">' + h(rec.b) + '</div>' : '') +
      (rec.s ? '<div class="rb-src"><b>מקורות:</b> ' + rec.s.split('; ').map(function (t, i) {
        return '<span class="rb-srcitem" data-i="' + i + '">' + h(t) + '</span>';
      }).join(' · ') + '</div>' : '') +
      books;
    if (rec.s) markSources(rec.s.split('; '));
  }

  /* מקור (ספר עיון) שיש לו מועמדים בספריית אוצריא הופך ללחיץ; השאר נשארים טקסט. הבדיקה אסינכרונית ולא חוסמת.
     הלחיצה לא פותחת "בעיוורון": היא עוברת באותו מסלול של ספרי הרב (openBookByTitle) ועלולה להציג חלונית בחירה. */
  var srcTok = 0;
  function srcTitle(t) {
    return cleanTitle(String(t).replace(/\s+\d[\d\s,\-–]*$/, '').replace(/\s+ח["״']?[א-ת]{1,2}(\s.*)?$/, ''));
  }
  /* תור משותף לקריאות אוטומטיות (העשרת מקורות): עד AUTO_PAR במקביל; משימות של כרטיס שכבר הוחלף נזרקות לפני שיגור.
     פעולת משתמש (פתיחת ספר) עוקפת את התור ולכן אינה ממתינה מאחורי העשרה. בקשות זהות מתאחדות דרך candCache. */
  var AUTO_PAR = 3, autoQ = [], autoRun = 0;
  function autoPump() {
    while (autoRun < AUTO_PAR && autoQ.length) {
      var job = autoQ.shift();
      if (job.tok !== srcTok) continue;            // כרטיס ישן — לא שולחים
      autoRun++;
      job.fn().then(job.done, function () {}).then(function () { autoRun--; autoPump(); });
    }
  }
  function autoEnqueue(tok, fn, done) { autoQ.push({ tok: tok, fn: fn, done: done }); autoPump(); }
  function markSources(list) {
    var tok = ++srcTok, O = window.Otzaria;
    autoQ = autoQ.filter(function (j) { return j.tok === tok; });
    if (!O || !O.call) return;
    list.slice(0, 12).forEach(function (t, i) {
      var st = srcTitle(t);
      autoEnqueue(tok, function () { return searchCands(st); }, function (c) {
        if (tok !== srcTok || !c.length) return;
        var n = el.dc.querySelector('.rb-srcitem[data-i="' + i + '"]');
        if (n) { n.classList.add('ok'); n.title = 'חפש באוצריא'; n.dataset.t = st; }
      });
    });
  }

  /* ----- פתיחת ספר באוצריא לפי כותר ----- */
  function nrmT(s) { return nrm(s).replace(/\s/g, ''); }
  function cleanTitle(t) {
    t = String(t || '');
    t = t.split(/\s+[-–—]+\s+|\s*[(\[{]|\s+["״“]/)[0];
    return t.replace(/[\s,.;:\-–—]+$/, '').trim();
  }
  var MAXC = 8;
  /* זהות ספר לקריאות API: עדיפות ל-bookUid (חד-משמעי), אחר כך id, ולבסוף bookId (שם) */
  function bookIdent(b) {
    if (b.bookUid) return { bookUid: b.bookUid };
    if (b.id != null) return { id: b.id };
    return { bookId: b.bookId };
  }
  function bookKey(b) { return b.bookUid || (b.id != null ? 'id:' + b.id : 'b:' + b.bookId); }
  var CAND_MAX = 150;
  var candCache = new Map();       // כותר -> promise של מועמדים (מוגבל, פינוי הישן ביותר; כישלון זמני אינו נשמר)
  function candPut(q, p, bad) {
    candCache.set(q, p);
    if (candCache.size > CAND_MAX) candCache.delete(candCache.keys().next().value);
  }
  /* אוסף עד MAXC מועמדים ייחודיים לפי כמה נוסחי כותר (בלי נתיב קטגוריה), ממוינים לפי איכות ההתאמה */
  function searchCands(title) {
    var O = window.Otzaria, q = cleanTitle(title);
    if (!O || !O.call || !q) return Promise.resolve([]);
    if (candCache.has(q)) { var hit = candCache.get(q); candCache.delete(q); candCache.set(q, hit); return hit; }
    var forms = [q], q2 = q.replace(/["'׳״]/g, '');
    if (q2 && q2 !== q) forms.push(q2);
    var failed = false;
    var pr = (async function () {
      var seen = {}, out = [], nq = nrmT(q);
      for (var c = 0; c < forms.length; c++) {
        var books = [];
        try {
          var r = await O.call('library.findBooks', { query: forms[c], limit: 12 });
          books = (r && r.success && Array.isArray(r.data)) ? r.data : [];
          if (!(r && r.success)) failed = true;
        } catch (e) { failed = true; }
        books.forEach(function (b) {
          if (!b || b.title == null) return;
          var k = bookKey(b);
          if (seen[k]) return;
          var nt = nrmT(b.title), s = 0;
          if (nt === nq) s = 100;
          else if (nt.indexOf(nq) === 0) s = 60;
          else if (nt.indexOf(nq) >= 0) s = 40;
          else if (nt.length >= 4 && nq.indexOf(nt) >= 0) s = 30;
          if (!s) return;
          seen[k] = 1;
          out.push({ b: b, s: s, exact: s === 100, title: String(b.title), categoryPath: b.categoryPath || '' });
        });
      }
      out.sort(function (a, b) { return b.s - a.s; });
      return out.slice(0, MAXC);
    })();
    candPut(q, pr);
    pr.then(function () { if (failed && candCache.get(q) === pr) candCache.delete(q); });   // שגיאה זמנית: ניתנת לניסיון חוזר
    return pr;
  }
  /* משלים נתיב קטגוריה לכל מועמד (getBookMetadata, במקביל מוגבל) */
  async function addPaths(cands) {
    var O = window.Otzaria, i = 0;
    async function worker() {
      while (i < cands.length) {
        var c = cands[i++];
        if (c.categoryPath) continue;
        try {
          var r = await O.call('library.getBookMetadata', bookIdent(c.b));
          if (r && r.success && r.data) c.categoryPath = r.data.categoryPath || '';
        } catch (e) { /* בלי נתיב */ }
      }
    }
    await Promise.all([worker(), worker(), worker()]);
    return cands;
  }
  function pathText(p) { return String(p || '').replace(/^[\/\\]+/, '').split(/[\/\\]+/).filter(Boolean).join(' › '); }
  function doOpen(c) {
    var O = window.Otzaria, p = bookIdent(c.b);
    p.index = 0;
    return O.call('reader.openBook', p).catch(function () { /* שקט */ });
  }

  /* ----- חלונית: בחירת הספר הנכון / לא נמצא ----- */
  var dlg = null;
  function closeDlg() {
    if (!dlg) return;
    var d = dlg; dlg = null;
    document.removeEventListener('keydown', d.key, true);
    d.ov.remove();
    if (d.prev && d.prev.focus && document.contains(d.prev)) { try { d.prev.focus(); } catch (e) { /* ללא */ } }
  }
  function showDlg(titleTxt, bodyHtml, onWire) {
    closeDlg();
    var ov = document.createElement('div');
    ov.className = 'rb-dlg-ov';
    ov.innerHTML = '<div class="rb-dlg" role="dialog" aria-modal="true" aria-labelledby="rbDlgT" tabindex="-1">' +
      '<div class="rb-dlg-h"><div class="rb-dlg-t" id="rbDlgT"></div>' +
      '<button type="button" class="rb-dlg-x" aria-label="סגור" title="סגור">' + ic('dismiss', 18) + '</button></div>' +
      bodyHtml + '</div>';
    ov.querySelector('.rb-dlg-t').textContent = titleTxt;
    if (window.I18n && I18n.t) ov.querySelector('.rb-dlg-t').textContent = I18n.t(titleTxt);
    var box = ov.querySelector('.rb-dlg');
    var d = { ov: ov, prev: document.activeElement };
    d.key = function (e) {
      if (e.key === 'Escape') { e.preventDefault(); e.stopPropagation(); closeDlg(); return; }
      if (e.key === 'Tab') {                         // לכידת פוקוס בתוך החלונית
        var f = [].slice.call(box.querySelectorAll('button:not([disabled])'));
        if (!f.length) return;
        var i = f.indexOf(document.activeElement);
        if (e.shiftKey && i <= 0) { e.preventDefault(); f[f.length - 1].focus(); }
        else if (!e.shiftKey && (i === f.length - 1 || i < 0)) { e.preventDefault(); f[0].focus(); }
      }
    };
    document.addEventListener('keydown', d.key, true);
    ov.addEventListener('mousedown', function (e) { if (e.target === ov) closeDlg(); });
    ov.querySelector('.rb-dlg-x').addEventListener('click', closeDlg);
    document.body.appendChild(ov);
    dlg = d;
    if (onWire) onWire(ov, box);
    var first = box.querySelector('.rb-dlg-c') || box.querySelector('.rb-dlg-x');
    if (first) first.focus();
  }
  function showNotFound(title) {
    showDlg('לא נמצא בספריית אוצריא',
      '<div class="rb-dlg-body"><div class="rb-dlg-q" data-i18n-skip></div></div>' +
      '<div class="rb-dlg-f"><button type="button" class="navbtn rb-dlg-cancel">סגור</button></div>',
      function (ov) {
        ov.querySelector('.rb-dlg-q').textContent = title;
        ov.querySelector('.rb-dlg-cancel').addEventListener('click', closeDlg);
      });
  }
  /* ----- מחברים: data/lib-authors.js (כותר מנורמל -> מחברים), נטען עצלנית; כשל = ממשיכים בלי נתוני מחבר ----- */
  function libKey(t) { return String(t || '').replace(/[^א-ת]/g, ''); }
  var authP = null;
  function loadAuthors() {
    if (window.LIB_AUTHORS) return Promise.resolve(window.LIB_AUTHORS);
    if (!authP) authP = loadScript('data/lib-authors.js').then(function () { authP = null; return window.LIB_AUTHORS || {}; }).catch(function () { authP = null; return {}; });   // מטמון רק בזמן טעינה; אחריה הנתונים ב-window
    return authP;
  }
  var NT = { 'ר': 1, 'רבי': 1, 'הרב': 1, 'רבינו': 1, 'רבנו': 1, 'מהר': 1, 'מוהר': 1, 'הגאון': 1, 'הצדיק': 1 };
  function tokSplit(s) {            // טוקני שם: בלי תארים, בלי "בן/בר + שם אב", וילנא=וילנה
    var t = nrm(s).split(' ').filter(Boolean), out = [];
    for (var i = 0; i < t.length; i++) {
      var w = t[i];
      if (w === 'בן' || w === 'בר') { i++; continue; }
      if (NT[w]) continue;
      out.push(w === 'וילנא' ? 'וילנה' : w);
    }
    return out;
  }
  function brackets(s) {
    var out = [], re = /[\[(]([^\])]+)[\])]/g, m;
    while ((m = re.exec(String(s || '')))) out.push(m[1]);
    return out;
  }
  function stripBr(s) { return String(s || '').replace(/[\[(][^\])]*[\])]/g, ' '); }
  function aliasKey(s) { return nrm(s).replace(/\s/g, ''); }
  /* האם אחד המחברים תואם לרב {name, k}: לפחות שני טוקנים משותפים (או טוקן יחיד כשהשם כולו טוקן אחד), או כינוי זהה */
  function rabbiProfile(r) {
    var parts = String(r.name || '').split(/\s+[-–—]\s+/), al = {}, toks = {};
    brackets(r.name).forEach(function (b) { al[aliasKey(b)] = 1; });
    String(r.k || '').split(',').forEach(function (k) { if (k.trim()) al[aliasKey(k)] = 1; });
    if (parts.length > 1) al[aliasKey(parts[parts.length - 1])] = 1;
    tokSplit(stripBr(r.name)).forEach(function (w) { toks[w] = 1; });
    delete al[''];
    return { al: al, toks: toks, n: Object.keys(toks).length };
  }
  function authorMatches(authors, r) {
    var P = rabbiProfile(r);
    return authors.some(function (a) {
      var forms = [{ t: tokSplit(stripBr(a)), whole: aliasKey(stripBr(a)) }];
      brackets(a).forEach(function (b) { forms.push({ t: tokSplit(b), whole: aliasKey(b) }); });
      return forms.some(function (f) {
        if (!f.t.length) return false;
        if (f.whole && P.al[f.whole]) return true;
        var common = f.t.filter(function (w) { return P.toks[w]; }).length;
        return common >= 2 || (common >= 1 && (f.t.length === 1 || P.n === 1));
      });
    });
  }
  function rabbiCtx() {
    if (!ready || S.cur < 0 || !R[S.cur]) return null;
    return { name: R[S.cur].a[1], k: R[S.cur].a[2] };
  }
  function authText(a) { return a.slice(0, 2).join(', '); }

  function showChooser(title, cands) {
    var anyMatch = cands.some(function (c) { return c.match === true; });
    var bad = cands.filter(function (c) { return c.match === false; })[0];
    var rows = cands.map(function (c, i) {
      var au = '';
      if (c.match === true) au = '<small class="rb-dlg-au ok"><span class="rb-dlg-badge">תואם את הרב</span> <bdi data-i18n-skip></bdi></small>';
      else if (c.match === false) au = '<small class="rb-dlg-au"><span>המחבר לפי הספרייה:</span> <bdi data-i18n-skip></bdi></small>';
      else if (c.authors.length) au = '<small class="rb-dlg-au"><bdi data-i18n-skip></bdi></small>';
      return '<li><button type="button" class="rb-dlg-c' + (c.match === true ? ' is-match' : '') + '" data-i="' + i + '">' +
        '<span class="rb-dlg-ic">' + ic('book', 18) + '</span>' +
        '<span class="rb-dlg-ct"><span class="rb-dlg-bt" data-i18n-skip></span>' +
        (pathText(c.categoryPath) ? '<small class="rb-dlg-bp" data-i18n-skip></small>' : '') + au + '</span></button></li>';
    }).join('');
    var warn = (!anyMatch && bad)
      ? '<div class="rb-dlg-warn"><span>בספרייה יש ספר בשם זה של</span> <bdi data-i18n-skip></bdi> <span>— ייתכן שאינו הספר שחיפשת</span></div>' : '';
    showDlg('בחרו את הספר הנכון',
      '<div class="rb-dlg-body"><div class="rb-dlg-q" data-i18n-skip></div>' + warn +
      '<div class="rb-dlg-note">התאמה לפי שם הספר בלבד — ייתכן שמדובר בספר אחר</div>' +
      '<ul class="rb-dlg-list">' + rows + '</ul></div>' +
      '<div class="rb-dlg-f"><button type="button" class="navbtn rb-dlg-cancel">ביטול</button></div>',
      function (ov) {
        ov.querySelector('.rb-dlg-q').textContent = title;
        var wb = ov.querySelector('.rb-dlg-warn bdi');
        if (wb && bad) wb.textContent = authText(bad.authors);
        ov.querySelectorAll('.rb-dlg-c').forEach(function (btn, i) {
          btn.querySelector('.rb-dlg-bt').textContent = cands[i].title;
          var bp = btn.querySelector('.rb-dlg-bp');
          if (bp) bp.textContent = pathText(cands[i].categoryPath);
          var ab = btn.querySelector('.rb-dlg-au bdi');
          if (ab) ab.textContent = authText(cands[i].authors);
          btn.addEventListener('click', function () { var c = cands[i]; closeDlg(); doOpen(c); });
        });
        ov.querySelector('.rb-dlg-cancel').addEventListener('click', closeDlg);
      });
  }

  /* פתיחת ספר לפי כותר. ישיר רק כשיש מועמד יחיד בכותר זהה שאין לגביו סתירת מחבר (תואם לרב, או שאין מידע מחבר);
     כמה מועמדים: ישיר רק אם בדיוק אחד תואם גם בכותר וגם במחבר. אחרת חלונית (מסודרת: מחבר תואם, לא ידוע, מחבר שונה); אין — הודעה */
  async function openBookByTitle(title, ctx) {
    var O = window.Otzaria;
    if (!O || !O.call) return;
    ctx = ctx || rabbiCtx();
    var found = await searchCands(title);
    if (!found.length) { showNotFound(cleanTitle(title) || String(title)); return; }
    var A = await loadAuthors();
    var cands = found.map(function (c) {
      var n = {};
      for (var k in c) n[k] = c[k];
      var au = A[libKey(c.title)];
      n.authors = Array.isArray(au) ? au.filter(Boolean) : (au ? [String(au)] : []);
      n.match = (n.authors.length && ctx) ? authorMatches(n.authors, ctx) : null;
      n.rank = n.match === true ? 0 : (n.match === false ? 2 : 1);
      return n;
    });
    cands.sort(function (a, b) { return (a.rank - b.rank) || (b.s - a.s); });
    if (cands.length === 1 && cands[0].exact && cands[0].match !== false) { await doOpen(cands[0]); return; }
    var good = cands.filter(function (c) { return c.exact && c.match === true; });
    if (cands.length > 1 && good.length === 1) { await doOpen(good[0]); return; }
    await addPaths(cands);
    showChooser(cleanTitle(title) || String(title), cands);
  }
  window.rbOpenBookByTitle = openBookByTitle;

  /* ----- מצב "ישיבות": רשימת ישיבות (data/yeshivot.js, נטען עצלנית) + כרטיס ישיבה ----- */
  var YS = [], YSN = [], ysCur = -1, ysState = '', ysRes = [];
  var GV = { 'א': 1, 'ב': 2, 'ג': 3, 'ד': 4, 'ה': 5, 'ו': 6, 'ז': 7, 'ח': 8, 'ט': 9, 'י': 10, 'כ': 20, 'ך': 20, 'ל': 30, 'מ': 40, 'ם': 40,
    'נ': 50, 'ן': 50, 'ס': 60, 'ע': 70, 'פ': 80, 'ף': 80, 'צ': 90, 'ץ': 90, 'ק': 100, 'ר': 200, 'ש': 300, 'ת': 400 };
  function gv(s) { var n = 0; for (var i = 0; i < s.length; i++) { var v = GV[s.charAt(i)]; if (!v) return -1; n += v; } return n; }
  /* תאריך עברי גימטרי ("תקס״ג", "ג׳תתקפ״ה") -> שנה לועזית משוערת (עברית פחות 3760); null אם לא ניתן לפענוח */
  function hebToGreg(t) {
    var s = String(t || '').trim().replace(/\s+/g, '');
    var m = /^([א-ט])[׳']([א-ת"״׳']+)$/.exec(s), th = 0, rest = s;
    if (m) { th = GV[m[1]]; rest = m[2]; }
    rest = rest.replace(/["״׳']/g, '');
    if (!rest || rest.length > 6) return null;
    var v = gv(rest);
    if (v <= 0 || v >= 1000) return null;
    var heb = th ? th * 1000 + v : 5000 + v;
    var g = heb - 3760;
    return (g > -1500 && g < 2200) ? g : null;
  }
  function ysFounded(f) {
    if (!f) return '';
    var s = String(f), g = hebToGreg(s);
    return g == null ? s : s + ' (' + (g < 0 ? (-g) + ' לפנה״ס' : g) + ')';
  }
  function ysItems(v) {
    if (v == null || v === '') return [];
    var a = Array.isArray(v) ? v : String(v).split(/\s*[;\n]\s*/);
    return a.map(function (x) { return String(x == null ? '' : x).trim(); }).filter(Boolean);
  }
  function ysText(v) { return Array.isArray(v) ? v.join(' · ') : String(v == null ? '' : v); }
  function ensureYs() {
    if (window.YESHIVOT && window.YESHIVOT.length) { ysReady(); return; }
    if (ysState === 'load') return;
    ysState = 'load';
    setStatus('טוען את רשימת הישיבות…', false, 'load');
    loadScript('data/yeshivot.js').then(function () {
      if (!window.YESHIVOT || !window.YESHIVOT.length) throw new Error('empty');
      ysReady();
    }).catch(function () {
      ysState = '';
      if (S.mode !== 'ys') return;
      el.list.innerHTML = '';
      setStatus('<div>שגיאה בטעינת נתוני הישיבות.</div><button type="button" class="navbtn" id="rbYsReload">נסה שוב</button>', true, 'err');
      el.count.textContent = '';
    });
  }
  function ysReady() {
    ysState = 'ok';
    YS = window.YESHIVOT || [];
    YSN = YS.map(function (y) {
      return nrmS([y.name, y.city, y.founder, ysText(y.roshei), ysText(y.students), ysText(y.details)].join(' '));
    });
    if (S.mode === 'ys') compute();
  }
  function ysRow(i, first) {
    var y = YS[i], f = y.founded ? ysFounded(y.founded) : '';
    return '<div class="row rb-row rb-yrow' + (i === ysCur ? ' active' : '') + '" data-y="' + i + '" role="button" tabindex="' + (first ? 0 : -1) + '">' +
      '<span class="nm">' + h(y.name) + (y.city ? ' <small class="rb-k">' + h(y.city) + '</small>' : '') + '</span>' +
      (f ? '<span class="rb-ysf">' + h(f) + '</span>' : '') + '</div>';
  }
  function computeYs() {
    if (ysState !== 'ok') { if (ysState !== 'load') ensureYs(); return; }
    resKey = '';             // הרשימה הוחלפה בשורות ישיבות — חזרה לרבנים חייבת לרנדר מחדש
    var Q = parseQ(S.q);
    ysRes = [];
    for (var i = 0; i < YS.length; i++) if (!Q.t.length || hasAll(YSN[i], Q.t)) ysRes.push(i);
    el.list.innerHTML = '';
    el.scroll.scrollTop = 0;
    virt = false;                                    // רשימת הישיבות קצרה (כ-26 שורות): מרונדרת בבת אחת, בלי חלון
    var n = ysRes.length;
    el.count.textContent = n.toLocaleString('he') + ' ישיבות';
    el.read.hidden = true; el.note.hidden = true; el.tlTitleHint.hidden = true;
    el.lh.innerHTML = '<span class="lh-t">ישיבות</span><span class="lh-n">' + n.toLocaleString('he') + '</span>';
    if (!n) {
      var act = S.q ? '<button type="button" class="navbtn rb-reset">' + ic('reset', 16) + '<span>נקה סינונים</span></button>' : '';
      setStatus('<div>לא נמצאו תוצאות</div>' + act, true, 'empty');
      return;
    }
    setStatus('');
    el.list.innerHTML = ysRes.map(function (i, k) { return ysRow(i, k === 0); }).join('');
  }
  function openYs(i) {
    if (!YS[i]) return;
    ysCur = i;
    el.body.querySelectorAll('.rb-row.active').forEach(function (r) { r.classList.remove('active'); });
    var row = el.list.querySelector('.rb-yrow[data-y="' + i + '"]');
    if (row) row.classList.add('active');
    view.classList.add('show-detail');
    el.dp.scrollTop = 0;
    var y = YS[i];
    var sub = [y.city ? h(y.city) : '', y.founded ? 'נוסדה ' + h(ysFounded(y.founded)) : ''].filter(Boolean).join(' · ');
    var facts = fact('עיר', h(y.city)) + fact('נוסדה', h(ysFounded(y.founded))) + fact('מייסד', h(ysText(y.founder)));
    function list(title, v) {
      var it = ysItems(v);
      if (!it.length) return '';
      return '<h3 class="rb-h">' + title + '</h3><ul class="rb-ul">' + it.map(function (x) { return '<li>' + h(x) + '</li>'; }).join('') + '</ul>';
    }
    var det = ysText(y.details).trim();
    el.dc.innerHTML =
      '<div class="detail-head"><span class="detail-ic">' + ic('book', 26) + '</span>' +
      '<div class="detail-head-t"><h2 class="detail-name">' + h(y.name) + '</h2>' +
      (sub ? '<div class="detail-sub">' + sub + '</div>' : '') + '</div></div>' +
      (facts ? '<div class="rb-facts">' + facts + '</div>' : '') +
      list('ראשי ישיבה', y.roshei) + list('תלמידים בולטים', y.students) +
      (det ? '<h3 class="rb-h">פרטים</h3><div class="body rb-bio-t">' + h(det) + '</div>' : '');
  }

  /* ----- חיפוש בטקסט הביוגרפיה: טעינה הדרגתית של כל הקבצים ----- */
  var bioRun = false, bioGen = 0, bioCompT = 0;
  function bioActive() { return S.bio && !!S.q && !isSusp(); }       // אין טעינת מאגר מלא בשאילתה ריקה
  function updProg() {
    if (!S.bio) { el.prog.textContent = ''; return; }
    var n = bioCount();
    if (n >= nFiles && nFiles) el.prog.textContent = 'כל הביוגרפיות נטענו';
    else if (!S.q) el.prog.textContent = '';
    else el.prog.textContent = 'טוען ביוגרפיות… ' + n + '/' + nFiles + ' (תוצאות חלקיות עד לסיום)';
  }
  /* עדכוני תוצאות בזמן טעינה מרוכזים: לכל היותר אחד ב-400ms */
  function bioCompute() {
    if (bioCompT) return;
    bioCompT = setTimeout(function () { bioCompT = 0; if (bioActive()) compute(); }, 400);
  }
  function loadBios() {
    if (bioRun || !ready || !bioActive()) return;
    bioRun = true;
    var gen = ++bioGen, next = 0, fail = 0;
    function stale() { return gen !== bioGen || !bioActive(); }       // כיבוי/שאילתה ריקה/הרצה חדשה: לא משגרים עבודות נוספות
    function worker() {
      while (next < nFiles && bioDone[next]) next++;
      if (next >= nFiles || stale()) return Promise.resolve();
      var f = next++;
      return loadShard(f).catch(function () { fail++; }).then(function () {
        if (gen !== bioGen) return;
        updProg();
        bioCompute();
        return worker();
      });
    }
    Promise.all([worker(), worker()]).then(function () {
      bioRun = false;
      updProg();
      if (fail) el.prog.textContent += ' (' + fail + ' נכשלו)';
      if (bioActive()) {
        clearTimeout(bioCompT); bioCompT = 0;
        compute();
        if (!fail && bioCount() < nFiles) loadBios();       // שאילתה חזרה באמצע: ממשיכים מהנקודה שנעצרה
      }
    });
  }

  /* ----- שליטה בתצוגה ----- */
  function setMode(m) {
    if (m === 'tl') m = 'list';               // תאימות: הציר תמיד חלק מתצוגת הרשימה
    S.mode = m;
    el.modes.querySelectorAll('.rb-mode').forEach(function (b) {
      var on = b.dataset.m === m; b.classList.toggle('on', on); b.setAttribute('aria-selected', on ? 'true' : 'false');
    });
    var wasYs = view.classList.contains('rb-m-ys');
    view.classList.remove('rb-m-list', 'rb-m-yz', 'rb-m-ys');
    view.classList.add('rb-m-' + m);
    el.yz.hidden = m !== 'yz';
    el.sortw.hidden = m === 'yz' || m === 'ys';
    if ((m === 'ys') !== wasYs) {                    // מעבר לתוך/מתוך ישיבות: כרטיס ופלייסהולדר נקיים, ושינוי הצעת החיפוש
      openTok++; S.cur = -1; curBooks = []; ysCur = -1;
      view.classList.remove('show-detail');
      el.dc.innerHTML = '<div class="placeholder"><span class="big">' + ic('people', 44) + '</span><div>' +
        (m === 'ys' ? 'בחר ישיבה מהרשימה' : 'בחר רב מהרשימה') + '</div></div>';
      var ph = m === 'ys' ? 'חיפוש ישיבה, עיר או ראש ישיבה…' : 'חיפוש רב, כינוי או ספר…';
      el.q.placeholder = (window.I18n && I18n.t) ? I18n.t(ph) : ph;
    }
    if (m === 'yz') setToday();
    if (m === 'ys') ensureYs();
    syncChrome(false);
    compute();
  }
  function setPer(id) {
    var p = PERS.filter(function (x) { return x.id === id; })[0];
    S.per = id; S.label = '';
    if (p && p.lo != null) { S.lo = p.lo; S.hi = p.hi; }
    compute();
  }
  function setRange(lo, hi, label) {
    S.per = 'custom'; S.lo = lo; S.hi = hi; S.label = label;
    compute();
  }
  function onBrush(lo, hi, preview) {
    S.per = 'custom'; S.lo = lo; S.hi = hi; S.label = '';
    if (preview) computeSoon(); else { clearTimeout(runT); runT = 0; compute(); }
  }
  function buildLandmarks() {
    var out = [];
    LANDMARKS.forEach(function (m) {
      var x = nameToX.get(m[0]);
      if (x == null || !(R[x].key > 0)) return;
      out.push({ x: x, y: R[x].key, d: R[x].a[4] || 0, s: m[1], full: R[x].a[2] ? R[x].a[2].split(',')[0] + ' — ' + R[x].a[1] : R[x].a[1], pr: m[2] });
    });
    out.sort(function (a, b) { return a.pr - b.pr || a.y - b.y; });
    out.forEach(function (m, i) { m.i = i; });
    return out;
  }

  function build() {
    try { tlOff = localStorage.getItem(LS_KEY) === '1'; } catch (e) { tlOff = false; }
    view.innerHTML =
      '<div class="rb-tools">' +
        '<div class="rb-seg" id="rbModes" role="tablist">' +
          '<button type="button" class="rb-mode on" role="tab" aria-selected="true" data-m="list"><span class="ck">' + ic('check', 16) + '</span><span class="mi">' + ic('list', 18) + '</span><span>רשימה</span></button>' +
          '<button type="button" class="rb-mode" role="tab" aria-selected="false" data-m="yz"><span class="ck">' + ic('check', 16) + '</span><span class="mi">' + ic('calendar', 18) + '</span><span>יארצייט היום</span></button>' +
          '<button type="button" class="rb-mode" role="tab" aria-selected="false" data-m="ys"><span class="ck">' + ic('check', 16) + '</span><span class="mi">' + ic('book', 18) + '</span><span>ישיבות</span></button>' +
        '</div>' +
        '<button type="button" class="rb-tlbtn" id="rbTlBtn" aria-controls="rbTlBox" aria-expanded="true"><span class="ti">' + ic('chart', 18) + '</span><span class="tt">הסתר ציר</span><span class="tc">' + ic('chevron_up', 16) + '</span></button>' +
      '<div class="rb-chips" id="rbChips" role="group" aria-label="סינון לפי תקופה" hidden>' + PERS.map(function (p) {
        return '<button type="button" class="rb-chip' + (p.id === 'all' ? ' on' : '') + '" data-p="' + p.id + '" aria-pressed="' + (p.id === 'all') + '">' +
          (p.e ? '<i class="rb-edot e' + p.e + '"></i>' : '') + '<span>' + h(p.t) + '</span>' + (p.rng ? '<small>' + ltr(p.rng) + '</small>' : '') + '</button>';
      }).join('') + '</div>' +
        '<span class="rb-grow"></span>' +
        '<label class="rb-sortw" id="rbSortW"><span class="si">' + ic('sort', 18) + '</span><span>מיון</span> <select id="rbSort">' +
          '<option value="name">לפי שם</option><option value="birth">לפי שנת לידה</option><option value="death">לפי שנת פטירה</option>' +
        '</select></label>' +
        '<label class="rb-bio"><input type="checkbox" id="rbBio"> <span class="sw"></span><span>חפש גם בטקסט הביוגרפיה</span></label>' +
        '<span class="rb-prog" id="rbProg" aria-live="polite"></span>' +
      '</div>' +
      '<div class="rb-tlbox' + (tlOff ? ' off' : '') + '" id="rbTlBox"><div class="rb-tlin"><div class="rb-tl" id="rbTl"></div></div></div>' +
      '<div class="rb-yz" id="rbYz" hidden>' +
        '<div class="rb-yz-h" id="rbYzH"></div>' +
        '<div class="rb-yz-c"><label><span>יום</span> <select id="rbYd"></select></label>' +
        '<label><span>חודש</span> <select id="rbYm"></select></label>' +
        '<button type="button" class="navbtn" id="rbYzB">היום</button></div>' +
      '</div>' +
      '<div class="rb-note" id="rbNote" hidden></div>' +
      '<div class="rb-body" id="rbBody">' +
        '<section class="rb-lp"><div class="rb-lh" id="rbLh"></div><div class="rb-scroll" id="rbScroll"><div class="empty rb-status" id="rbStatus"></div><div id="rbList" role="list"></div></div></section>' +
        '<section class="rb-dp" id="rbDp">' +
          '<div class="detail-nav rb-nav"><button type="button" class="navbtn navlist" id="rbBack"></button></div>' +
          '<div class="dcontent" id="rbDc"><div class="placeholder"><span class="big">' + ic('people', 44) + '</span><div>בחר רב מהרשימה</div></div></div>' +
        '</section>' +
      '</div>';
    el.modes = document.getElementById('rbModes');
    el.tlBtn = document.getElementById('rbTlBtn');
    el.tlBox = document.getElementById('rbTlBox');
    el.tlHost = document.getElementById('rbTl');
    el.lh = document.getElementById('rbLh');
    el.sortw = document.getElementById('rbSortW');
    el.sort = document.getElementById('rbSort');
    el.bio = document.getElementById('rbBio');
    el.prog = document.getElementById('rbProg');
    el.chips = document.getElementById('rbChips');
    el.yz = document.getElementById('rbYz');
    el.yzh = document.getElementById('rbYzH');
    el.yzb = document.getElementById('rbYzB');
    el.yd = document.getElementById('rbYd');
    el.ym = document.getElementById('rbYm');
    el.note = document.getElementById('rbNote');
    el.body = document.getElementById('rbBody');
    el.scroll = document.getElementById('rbScroll');
    el.status = document.getElementById('rbStatus');
    el.list = document.getElementById('rbList');
    el.dp = document.getElementById('rbDp');
    el.dc = document.getElementById('rbDc');
    el.count = document.getElementById('rbCount');
    el.q = document.getElementById('rbQ');
    el.clear = document.getElementById('rbClear');
    document.getElementById('rbBack').innerHTML = ic('arrow_right', 16) + '<span>לרשימה</span>';
    view.classList.add('rb-m-list');

    /* ציר הדורות (rb-timeline.js) */
    tl = window.RbTimeline.create(el.tlHost, {
      eras: ERAS, gm: gm, icon: ic,
      getPer: function () { return S.per; },
      onSelect: onBrush,
      onClear: function () { setPer('all'); },
      onEra: function (id) { setPer(S.per === id ? 'all' : id); },
      onLandmark: function (x) { openCard(x); },
      examples: examples
    });
    /* בכותרת הציר: חיווי הטווח הנבחר + צ'יפ "ללא שנה" (לא ניתן לבחירה בציר עצמו) */
    tl.slot.innerHTML = '<span class="rb-read" id="rbRead" hidden></span>' +
      '<button type="button" class="rb-chip rb-chip-s" data-p="none" aria-pressed="false"><span>ללא שנה</span></button>';
    el.read = document.getElementById('rbRead');
    el.tlTitleHint = el.tlHost.querySelector('.rb-tlc-title small');

    var o = '';
    for (var d = 1; d <= 30; d++) o += '<option value="' + d + '">' + gm(d) + '</option>';
    el.yd.innerHTML = o;
    o = '';
    MON.forEach(function (m, i) { o += '<option value="' + i + '">' + h(m) + '</option>'; });
    el.ym.innerHTML = o;
    el.yd.value = 1; el.ym.value = 0;
    wire();
    syncChrome(false);
  }

  function wire() {
    view.addEventListener('click', function (e) {
      var t = e.target;
      var c;
      if ((c = t.closest('.rb-yrow'))) { openYs(+c.dataset.y); return; }
      if (t.closest('#rbYsReload')) { ysState = ''; ensureYs(); return; }
      if ((c = t.closest('.rb-row'))) { openCard(+c.dataset.x); return; }
      if ((c = t.closest('.rb-srcitem.ok'))) { openBookByTitle(c.dataset.t); return; }
      if ((c = t.closest('.rb-book'))) { var b = curBooks[+c.dataset.k]; if (b) openBookByTitle(b[0]); return; }
      if (t.closest('#rbTlBtn')) { setTlOff(!tlOff, true); return; }
      if ((c = t.closest('.rb-mode'))) { setMode(c.dataset.m); return; }
      if ((c = t.closest('.rb-chip'))) { setPer(S.per === c.dataset.p && c.dataset.p !== 'all' ? 'all' : c.dataset.p); return; }
      if (t.closest('.rb-note-x')) { setPer('all'); return; }
      if (t.closest('.rb-reset')) { el.q.value = ''; S.q = ''; el.clear.hidden = true; setPer('all'); return; }
      if (t.closest('#rbBack')) { view.classList.remove('show-detail'); return; }
      if ((c = t.closest('.rb-retry'))) { openCard(+c.dataset.x); return; }
      if (t.closest('#rbYzB')) { setToday(); compute(); return; }
      if ((c = t.closest('.rb-yzl'))) {
        var yd = +c.dataset.d, ym = +c.dataset.m;
        setMode('yz');              // מאפס לתאריך של היום
        S.yd = yd; S.ym = ym;
        el.yd.value = yd; el.ym.value = ym;
        compute();
        view.classList.remove('show-detail');
        return;
      }
      if ((c = t.closest('.rb-tana'))) { if (window.openBioByName) window.openBioByName(c.dataset.n); return; }
      if (t.closest('.rb-gen')) {
        var r = R[S.cur];
        if (!r || r.key <= 0) return;
        S.sort = 'birth'; el.sort.value = 'birth';
        el.q.value = ''; S.q = ''; el.clear.hidden = true;
        setMode('list');
        setRange(r.key - 15, r.key + 16, 'בני דורו של ' + r.a[1] + ': ' + (r.key - 15) + '–' + (r.key + 15));
        if (tl) tl.zoomTo(r.key - 120, r.key + 120);     // "בני דורו" מגדיל את הציר סביב הרב
        view.classList.remove('show-detail');
      }
    });
    /* מקלדת: חיצים בין שורות; Enter/רווח פותח כרטיס או קישור יארצייט */
    view.addEventListener('keydown', function (e) {
      var t = e.target, row = t.closest && t.closest('.rb-row');
      if (row) {
        if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); if (row.classList.contains('rb-yrow')) openYs(+row.dataset.y); else openCard(+row.dataset.x); return; }
        if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
          e.preventDefault();
          if (virt && row.hasAttribute('data-i')) focusIdx(+row.getAttribute('data-i') + (e.key === 'ArrowDown' ? 1 : -1));     // ניווט לפי אינדקס לוגי (גם מחוץ לחלון)
          else {
            var n = e.key === 'ArrowDown' ? row.nextElementSibling : row.previousElementSibling;
            if (n && n.classList.contains('rb-row')) { row.tabIndex = -1; n.tabIndex = 0; n.focus(); }
          }
        }
        return;
      }
      if ((e.key === 'Enter' || e.key === ' ') && t.classList && t.classList.contains('rb-yzl')) { e.preventDefault(); t.click(); }
    });
    el.sort.addEventListener('change', function () { S.sort = el.sort.value; compute(); });
    el.bio.addEventListener('change', function () {
      S.bio = el.bio.checked;
      bioGen++;                                       // מבטל עבודה ישנה
      if (!S.bio) { clearTimeout(bioCompT); bioCompT = 0; releaseBio(); }
      else {                                          // קבצים שכבר במטמון הפרטים מאונדקסים עכשיו
        Object.keys(shardCache).forEach(function (k) { if (!bioDone[k]) indexBio(+k, shardCache[k]); });
      }
      updProg();
      if (S.q) compute();
      loadBios();
    });
    el.yd.addEventListener('change', function () { S.yd = +el.yd.value; compute(); });
    el.ym.addEventListener('change', function () { S.ym = +el.ym.value; compute(); });
    el.scroll.addEventListener('scroll', winSchedule, { passive: true });
    /* שינוי רוחב/גופן משנה את גובה השורות: מנקים מדידות ומרנדרים את החלון מחדש */
    if (window.ResizeObserver) {
      new ResizeObserver(function () {
        var w = el.scroll.clientWidth;
        if (!w) { vw = 0; return; }                    // מוסתר (אין פריסה) — לא מודדים
        if (virt && w !== vw) { hs = []; rA = 0; rB = -1; winSchedule(); }
        vw = w;
      }).observe(el.scroll);
    }
    el.q.addEventListener('input', function () {
      el.clear.hidden = !el.q.value;
      clearTimeout(searchT);
      searchT = setTimeout(function () { S.q = el.q.value; compute(); updProg(); loadBios(); }, 140);
    });
    el.clear.addEventListener('click', function () {
      el.q.value = ''; el.clear.hidden = true; S.q = ''; compute(); el.q.focus();
    });
  }

  /* ----- אתחול: טעינת האינדקס בלחיצה הראשונה ----- */
  function loadIndex() {
    setStatus('טוען את מאגר הרבנים… (כ-5MB, רק בפעם הראשונה)', false, 'load');
    var p = window.RB_INDEX ? Promise.resolve() : loadScript(BASE + 'rb-index.js');
    p.then(prepare).then(function () {
      ready = true;
      setStatus('');
      if (tl) tl.setLandmarks(buildLandmarks());
      if (S.mode === 'yz') setToday();
      S.q = el.q.value;
      baseKey = ''; resKey = ''; dataVer++;
      if (S.mode !== 'yz' && tl) tl.setData(histAll, histAll);
      compute();
      var none = el.tlHost.querySelector('.rb-chip[data-p="none"] span');
      if (none) none.textContent = 'ללא שנה · ' + noYear.toLocaleString('he');
      var none2 = el.chips.querySelector('[data-p="none"] span');
      if (none2) none2.textContent = 'ללא שנה';
    }).catch(function () {
      R = []; idToX = new Map(); nameToX = new Map(); nFiles = 0;
      setStatus('<div>שגיאה בטעינת נתוני הרבנים.</div><button type="button" class="navbtn" id="rbReload">נסה שוב</button>', true, 'err');
      var b = document.getElementById('rbReload');
      if (b) b.onclick = loadIndex;
    });
  }

  /* ----- suspend / resume (נפרד מפירוק: המצב, המסננים, הבחירה והגלילה נשמרים) ----- */
  function isSusp() { return !tabOn || (typeof document !== 'undefined' && document.hidden); }
  function syncSusp() {
    var s = isSusp();
    if (s === wasSusp) return;
    wasSusp = s;
    if (!inited) return;
    if (s) {
      clearTimeout(searchT); searchT = 0; clearTimeout(runT); runT = 0; clearTimeout(bioCompT); bioCompT = 0;
      autoQ = [];                       // בקשות העשרה שטרם נשלחו
      if (tl) tl.suspend();
    } else {
      if (tl) tl.resume();
      if (el.q && ready && S.q !== el.q.value && S.mode !== 'ys') { S.q = el.q.value; }
      if (ready) { compute(); updProg(); loadBios(); }     // רענון אחד
    }
  }
  window.addEventListener('bio:tab', function (e) { tabOn = !!(e.detail && e.detail.tab === 'rb'); syncSusp(); });
  document.addEventListener('visibilitychange', syncSusp);

  window.rbCurrentName = function () {
    if (S.mode === 'ys') return (ysCur >= 0 && YS[ysCur]) ? String(YS[ysCur].name || '') : '';
    return (ready && S.cur >= 0 && R[S.cur]) ? R[S.cur].a[1] : '';
  };

  /* חשיפה לבדיקות אוטומטיות (tests/): פעילה רק כש-window.__RB_TEST__ הוגדר מראש; אין השפעה בייצור */
  if (window.__RB_TEST__) {
    window.__RB_TEST__.api = {
      S: S, prepare: prepare, parseQ: parseQ, tierOf: tierOf, examples: examples, loadShard: loadShard,
      planWindow: planWindow, CH: CH, R: function () { return R; }, bioN: function () { return bioN; }, shardKeys: function () { return Object.keys(shardCache).map(Number); },
      bioDone: function () { return bioCount(); }, releaseBio: releaseBio, stats: stats, DETAIL_MAX: DETAIL_MAX,
      setBase: function (b) { base = b; baseT = b.map(function () { return 0; }); exTop = null; baseKey = 't' + Math.random(); exCache = { k: '', v: [] }; },
      nameToX: nameToX, candCache: candCache, CAND_MAX: CAND_MAX, nrmS: nrmS
    };
  }

  window.initRabbis = function () {
    if (inited) return;
    inited = true;
    tabOn = true; wasSusp = false;
    view = document.getElementById('rbView');
    if (!view) return;
    build();
    var si = document.getElementById('rbSIcon');
    if (si) si.innerHTML = ic('search', 18);
    el.clear.innerHTML = ic('dismiss', 16);
    loadIndex();
  };
})();
