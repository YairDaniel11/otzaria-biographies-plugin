/* בדיקות מבניות/דטרמיניסטיות ללא דפדפן: node tests/run.js
   מכסות: זהות דרגות 7-8 מול המימוש הישן, דוגמאות ה-tooltip מול האלגוריתם המקורי, אפס אינדוקס ביוגרפיה
   בפתיחת כרטיס, גבולות מטמון הפרטים ומטמון המועמדים, אי-כפילות מאזיני i18n, תקינות מניפסט ו-index.html. */
'use strict';
const fs = require('fs'), path = require('path'), vm = require('vm'), assert = require('assert');
const root = path.join(__dirname, '..'), src = p => fs.readFileSync(path.join(root, 'src', p), 'utf8');
let fails = 0;
function test(name, fn) { try { fn(); console.log('ok   ' + name); } catch (e) { fails++; console.log('FAIL ' + name + '\n  ' + (e && e.stack || e)); } }
async function atest(name, fn) { try { await fn(); console.log('ok   ' + name); } catch (e) { fails++; console.log('FAIL ' + name + '\n  ' + (e && e.stack || e)); } }

/* ---- סביבת rabbis.js ---- */
const win = { __RB_TEST__: {}, addEventListener() {}, RB_SHARDS: undefined };
const doc = {
  hidden: false, addEventListener() {},
  createElement() { return { remove() {}, set src(v) { this._s = v; }, get src() { return this._s; } }; },
  head: { appendChild(s) {
    const m = /-(\d+)\.js$/.exec(s.src);
    win.RB_SHARDS = win.RB_SHARDS || {};
    win.RB_SHARDS[+m[1]] = [{ i: +m[1] * 1000 + 1, n: 'x', b: 'ביוגרפיה ' + m[1] }];
    win.__loads = (win.__loads || 0) + 1;
    Promise.resolve().then(() => s.onload());
  } }
};
win.window = win; win.document = doc;
const ctx = vm.createContext(Object.assign(win, { console, setTimeout, clearTimeout, Map, Set, Int32Array, Promise, Date, localStorage: undefined }));
vm.runInContext(fs.readFileSync(path.join(root, 'src/data/rabbis/rb-index.js'), 'utf8'), ctx);
vm.runInContext(src('js/rabbis.js'), ctx);
const api = win.__RB_TEST__.api;

(async () => {
  await api.prepare();
  const R = api.R();
  test('אינדקס נטען ומעובד', () => assert(R.length > 50000));
  test('ציוני דרך: nameToX מכיל רק את שמות ציוני הדרך', () => assert(api.nameToX.size > 0 && api.nameToX.size <= 21));

  /* דרגות 7/8: מימוש ישן (חיבור מחרוזות) מול החדש */
  const oldTier = (r, x, Q, bio) => {
    const q = Q.subs[0], s2 = r.k0 + ' ' + r.nb, has = (s, t) => t.every(w => s.indexOf(w) >= 0);
    if (has(s2, q.t0)) return 7;
    if (bio && bio[x] && has(s2 + ' ' + bio[x], q.t0)) return 8;
    return -1;
  };
  test('דרגות 7/8 זהות למימוש הישן (כולל מילים בכמה שדות)', () => {
    const queries = ['משנה למלך', 'תשובות חתם', 'שו"ת רמב"ם', 'מגן אברהם', 'בעל תוספות', 'חיד"א ספר', 'zzzz', 'רבי יוסף ספר'];
    api.S.bio = true;
    const bio = api.bioN();
    for (let x = 0; x < R.length; x += 7) bio[x] = x % 3 ? 'שם עיר ירושלים ספר' : '';
    for (const q of queries) {
      const Q = api.parseQ(q);
      for (let x = 0; x < R.length; x++) {
        const t = api.tierOf(R[x], x, Q);
        if (t >= 7 || t === -1) {
          // רק כשאין התאמה בדרגות 0-6 המימוש הישן קובע 7/8
          const o = oldTier(R[x], x, Q, bio);
          if (t === -1 || t === 7 || t === 8) assert.strictEqual(t, o, q + ' @' + x);
        }
      }
    }
    api.S.bio = false;
  });

  /* דוגמאות tooltip מול האלגוריתם המקורי */
  test('examples() זהה לסריקה המקורית', () => {
    const baseL = []; for (let x = 0; x < R.length; x += 2) baseL.push(x);
    api.setBase(baseL);
    const orig = (lo, hi) => {
      const top = [];
      for (const x of baseL) {
        const r = R[x]; if (r.key < lo || r.key >= hi) continue;
        const sc = (r.a[2] ? 2 : 0) + (r.a[7] ? 1 : 0) + (r.a[3] && r.a[4] ? .5 : 0);
        if (sc < 2) continue;
        if (top.length < 3 || sc > top[top.length - 1][0]) { top.push([sc, x]); top.sort((a, b) => b[0] - a[0] || a[1] - b[1]); if (top.length > 3) top.pop(); }
      }
      return top.map(t => { const a = R[t[1]].a; return a[2] ? a[2].split(',')[0] : a[1]; });
    };
    for (const [lo, hi] of [[1000, 1025], [1500, 1510], [1700, 1750], [1850, 1900], [900, 1000], [1940, 1945]]) {
      assert.strictEqual(JSON.stringify(api.examples(lo, hi)), JSON.stringify(orig(lo, hi)), lo + '-' + hi);
    }
  });

  /* מטמון פרטים: אפס אינדוקס ביוגרפיה, גבול, והפניות RB_SHARDS נמחקות */
  await atest('פתיחת כרטיסים: אפס אינדוקס, מטמון מוגבל, RB_SHARDS מתפנה', async () => {
    api.releaseBio(); api.S.bio = false; api.S.cur = -1;
    for (let n = 0; n < 8; n++) await api.loadShard(n);
    assert.strictEqual(api.bioDone(), 0, 'indexBio נקרא');
    assert.strictEqual(api.bioN().length, 0);
    assert(api.shardKeys().length <= api.DETAIL_MAX, 'חריגה מהמטמון');
    assert.strictEqual(Object.keys(win.RB_SHARDS).length, 0, 'RB_SHARDS לא רוקן');
    const before = win.__loads; await api.loadShard(7); assert.strictEqual(win.__loads, before, 'האחרון אמור להיות במטמון');
    await api.loadShard(0); assert(win.__loads === before + 1, 'כרטיס שפונה נטען מחדש');
  });
  await atest('איחוד טעינות במקביל', async () => {
    const before = win.__loads; await Promise.all([api.loadShard(15), api.loadShard(15), api.loadShard(15)]);
    assert.strictEqual(win.__loads, before + 1);
  });
  await atest('חיפוש בביוגרפיה: אינדוקס רק כשפעיל, שחרור בכיבוי', async () => {
    api.S.bio = true; await api.loadShard(15);
    api.releaseBio(); api.S.bio = false;
    assert.strictEqual(api.bioN().length, 0); assert.strictEqual(api.bioDone(), 0);
    assert(api.shardKeys().length <= api.DETAIL_MAX);
  });

  /* i18n: מאזין יחיד */
  test('i18n: boot אחרי fallback אינו מוסיף settings.changed כפול', () => {
    const regs = {}; let bootCb;
    const w = { Otzaria: { on(ev, cb) { regs[ev] = (regs[ev] || 0) + 1; if (ev === 'plugin.boot') bootCb = cb; }, call: () => Promise.resolve({}) } };
    w.window = w; w.document = { readyState: 'complete', documentElement: {}, body: null, addEventListener() {} };
    vm.runInNewContext(src('i18n/en.js') + ';' + src('i18n/i18n.js'), Object.assign(w, { setTimeout, clearTimeout, setInterval, clearInterval, console }));
    bootCb({ app: { language: 'he' } }); bootCb({ app: { language: 'he' } });
    assert.strictEqual(regs['plugin.boot'], 1); assert.strictEqual(regs['settings.changed'], 1);
  });

  /* מניפסט ואריזה */
  test('מניפסט תקין וקבצי index.html קיימים', () => {
    const m = JSON.parse(src('manifest.json'));
    assert(/^\d+\.\d+\.\d+$/.test(m.version) && m.id);
    const html = src('index.html'), re = /<script src="([^"]+)"/g; let x;
    while ((x = re.exec(html))) assert(fs.existsSync(path.join(root, 'src', x[1])), 'חסר ' + x[1]);
  });
  test('קבצי הנתונים: גרסה אחת ו-22 קבצי רשומות לפחות', () => {
    const files = fs.readdirSync(path.join(root, 'src/data/rabbis')).filter(f => /^rb-[0-9a-f]+-\d+\.js$/.test(f));
    assert(files.length >= 22);
    assert(files.every(f => f.includes('-' + win.RB_VER + '-')));
  });
  test('כל כרטיס מופיע פעם אחת באינדקס ובקובץ האות הנכון, ללא רשומות שהוסרו', () => {
    const rules = new Map();
    for (const rule of require('../tools/excluded-biographies.json')) {
      assert(rule.n && rule.n.trim());
      if (!rules.has(rule.n)) rules.set(rule.n, []);
      rules.get(rule.n).push(rule);
    }
    const pending = new Map(win.RB_INDEX.map(row => [row[0], row]));
    assert.strictEqual(pending.size, win.RB_INDEX.length, 'מזהה כפול באינדקס');
    const names = new Set(win.RB_INDEX.map(row => row[1]));
    assert.strictEqual(win.RB_INDEX.filter(row => row[1] === 'רוסו, ברוכיה משלוניקי').length, 2,
      'יש לשמור על שני בעלי השם הזהה לכרטיס שהוסר');
    for (const name of ['גייגר, אברהם מפפד"מ', 'גייגר, אברהם מפפד"מ - ב', 'מנדלסון, משה מהמבורג']) {
      assert(names.has(name), 'נמחק בעל שם דומה: ' + name);
    }
    for (let n = 0; n < win.RB_LETTERS.length; n++) {
      const data = {};
      vm.runInNewContext(src('data/rabbis/rb-' + win.RB_VER + '-' + n + '.js'), { window: data });
      for (const rec of data.RB_SHARDS[n]) {
        const row = pending.get(rec.i);
        assert(row && row[10] === n, 'כרטיס כפול, חסר באינדקס או באות שגויה: ' + rec.i);
        pending.delete(rec.i);
        for (const rule of rules.get(rec.n) || []) {
          assert(!Object.keys(rule).every(k => rec[k] === rule[k]), 'כרטיס שהוסר חזר: ' + rec.n);
        }
      }
    }
    assert.strictEqual(pending.size, 0, 'נותרו הפניות לכרטיסים חסרים');
  });

  const x = require('child_process').spawnSync(process.execPath, [path.join(__dirname, 'extra.test.js')], { stdio: 'inherit' });
  if (x.status) fails++;
  console.log(fails ? fails + ' failed' : 'all passed');
  process.exit(fails ? 1 : 0);
})();
