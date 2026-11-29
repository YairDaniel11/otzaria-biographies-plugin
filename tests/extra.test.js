/* בדיקות נוספות: חלון הרשימה הווירטואלית, איחוד שורשי i18n, טעינה לפי צורך, שכבות ציר הזמן. מורץ מתוך tests/run.js */
'use strict';
const fs = require('fs'), path = require('path'), vm = require('vm'), assert = require('assert');
const root = path.join(__dirname, '..'), src = p => fs.readFileSync(path.join(root, 'src', p), 'utf8');
let fails = 0;
function test(name, fn) { try { fn(); console.log('ok   ' + name); } catch (e) { fails++; console.log('FAIL ' + name + '\n  ' + (e && e.stack || e)); } }
async function atest(name, fn) { try { await fn(); console.log('ok   ' + name); } catch (e) { fails++; console.log('FAIL ' + name + '\n  ' + (e && e.stack || e)); } }

/* ---- planWindow (טהורה): טוענים את rabbis.js עם סביבת בדיקה ---- */
const win = { __RB_TEST__: {}, addEventListener() {} };
win.window = win; win.document = { hidden: false, addEventListener() {} };
const ctx = vm.createContext(Object.assign(win, { console, setTimeout, clearTimeout, Map, Set, Int32Array, Promise, Date, localStorage: undefined }));
vm.runInContext(fs.readFileSync(path.join(root, 'src/data/rabbis/rb-index.js'), 'utf8'), ctx);
vm.runInContext(src('js/rabbis.js'), ctx);
const api = win.__RB_TEST__.api, CH = api.CH;

test('חלון: מספר המקטעים תלוי בגובה החלון ולא בגודל הרשימה', () => {
  const H = 46 * CH, view = 600, over = 800;
  let max = 0;
  for (const n of [100, 1400, 1366]) {
    for (const top of [0, 1000 * 46, 10000 * 46, Math.max(0, n * H - view)]) {
      const p = api.planWindow(n, () => H, top, view, over);
      max = Math.max(max, p.b - p.a + 1);
      assert(p.a >= 0 && p.b < n && p.a <= p.b, 'טווח');
      assert(Math.abs(p.offA + (p.b - p.a + 1) * H + p.tail - p.total) < 1e-6, 'הגובה הכולל יציב');
    }
  }
  assert(max <= Math.ceil((view + 2 * over) / H) + 2, 'חלון גדול מדי: ' + max);
});
test('חלון: קפיצה לסוף ול-0 נותנת טווח קטן ועוגן נכון', () => {
  const n = 1366, H = 1840, last = (n - 1) * H;
  let p = api.planWindow(n, () => H, last, 600, 800);
  assert.strictEqual(p.ca, n - 1); assert(p.b === n - 1 && p.b - p.a <= 2);
  p = api.planWindow(n, () => H, 0, 600, 800);
  assert.strictEqual(p.a, 0); assert.strictEqual(p.ca, 0); assert.strictEqual(p.offA, 0);
});
test('חלון: גבהים משתנים לפי מקטע', () => {
  const hs = [1000, 3000, 500, 500, 4000];
  const p = api.planWindow(5, c => hs[c], 1200, 300, 100);
  assert.strictEqual(p.ca, 1); assert.strictEqual(p.offCa, 1000); assert.strictEqual(p.total, 9000);
  assert.strictEqual(p.a, 1); assert.strictEqual(p.b, 1);
});

/* ---- i18n: איחוד שורשים ---- */
test('i18n: mergeRoots מאחד כפילויות ושורשים שאביהם ברשימה', () => {
  const w = { Otzaria: { on() {}, call: () => Promise.resolve({}) } };
  w.window = w; w.document = { readyState: 'complete', documentElement: {}, body: null, addEventListener() {} };
  vm.runInNewContext(src('i18n/en.js') + ';' + src('i18n/i18n.js'), Object.assign(w, { setTimeout, clearTimeout, setInterval, clearInterval, console }));
  const A = { parentNode: null }, B = { parentNode: A }, C = { parentNode: B }, D = { parentNode: null };
  const out = w.I18n._mergeRoots([C, B, D, D, A]);
  assert.strictEqual(out.length, 2); assert(out.includes(A) && out.includes(D));
  assert.strictEqual(w.I18n._mergeRoots([C, D]).length, 2);       // שתי קבוצות נפרדות — שתיהן נשמרות
});

/* ---- טעינה לפי צורך ---- */
test('לשוניות: סקריפטי הנתונים והקוד אינם נטענים סטטית אלא לפי צורך, והקבצים קיימים', () => {
  const html = src('index.html'), app = src('js/app.js');
  const m = /const LAZY_TABS = \{([\s\S]*?)\n  \};/.exec(app);
  assert(m, 'LAZY_TABS חסר');
  const files = m[1].match(/'[^']+\.js'/g).map(x => x.slice(1, -1));
  assert(files.length >= 5);
  for (const f of files) { assert(fs.existsSync(path.join(root, 'src', f)), 'חסר ' + f); assert(!html.includes('src="' + f + '"'), f + ' נטען סטטית'); }
  assert(files.indexOf('js/rb-timeline.js') < files.indexOf('js/rabbis.js'), 'סדר תלויות');
});
(async () => {
  await atest('loadScriptOnce: promise אחד למשאב, ניסיון חוזר אחרי כישלון, whenBridge חד-פעמי', async () => {
    let created = 0, mode = 'fail';
    const w = { setInterval, clearInterval, setTimeout, console, Promise,
      document: { createElement() { created++; return { remove() {} }; },
        head: { appendChild(s) { Promise.resolve().then(() => mode === 'fail' ? s.onerror() : s.onload()); } } } };
    w.window = w;
    const body = src('js/common.js'), i = body.indexOf('const _lazyP');
    vm.runInContext(body.slice(i) + ';this.f={loadScriptOnce,loadScriptsInOrder,whenBridge}', vm.createContext(w));
    const f = w.f;
    let failed = false;
    await f.loadScriptOnce('a.js').then(() => {}, () => { failed = true; });
    assert(failed, 'כישלון אמור להידחות');
    mode = 'ok';
    await Promise.all([f.loadScriptOnce('a.js'), f.loadScriptOnce('a.js')]);
    assert.strictEqual(created, 2, 'ניסיון כושל אחד + טעינה אחת');
    await f.loadScriptOnce('a.js'); assert.strictEqual(created, 2, 'מטמון');
    let calls = 0; w.Otzaria = { on() {} }; f.whenBridge(() => calls++); f.whenBridge(() => calls++);
    assert.strictEqual(calls, 2);
  });

  /* ---- שכבות ציר הזמן ---- */
  test('ציר: שינוי בחירה/הרב הפתוח מעדכן שכבה דינמית בלבד; שינוי נתונים בונה קבועה', () => {
    function mkEl(name) {
      return { name, _h: '', style: {}, dataset: {}, children: [], hidden: false, clientWidth: 800, disabled: false,
        classList: { toggle() {}, add() {}, remove() {}, contains() { return false; } },
        setAttribute() {}, getAttribute() { return null; }, addEventListener() {}, removeEventListener() {}, appendChild() {}, focus() {},
        querySelectorAll() { return []; }, querySelector(sel) { return mkEl(sel); },
        set innerHTML(v) { this._h = v; }, get innerHTML() { return this._h; } };
    }
    const svg = mkEl('svg'), groups = { '.rb-d1': mkEl('d1'), '.rb-d2': mkEl('d2') };
    svg.querySelector = sel => (/^\.rb-d[12]$/.test(sel) && svg._h.includes('class="' + sel.slice(1) + '"')) ? groups[sel] : null;
    const host = mkEl('host');
    host.querySelector = sel => sel === 'svg' ? svg : mkEl(sel);
    host.querySelectorAll = () => ['zin', 'zout', 'focus', 'reset'].map(a => { const e = mkEl(a); e.dataset.a = a; return e; });
    const w = { document: { createElementNS() { return mkEl('ln'); } }, getComputedStyle() { return { fontSize: '20px' }; },
      requestAnimationFrame() { return 1; }, cancelAnimationFrame() {}, setTimeout() { return 1; }, clearTimeout() {},
      performance: { now: () => 0 }, console, Int32Array, Float32Array, Math, Number, String, parseFloat,
      matchMedia: () => ({ matches: true }), addEventListener() {}, removeEventListener() {} };
    w.window = w;
    vm.runInContext(src('js/rb-timeline.js'), vm.createContext(w));
    const T = Object.keys(w).map(k => w[k]).find(v => v && typeof v.create === 'function');
    assert(T, 'API של הציר לא נמצא');
    const tl = T.create(host, { eras: [{ id: 'a', lo: 750, hi: 1200, css: '--x', t: 'א', s: 'א' }], getPer: () => null, noAnim: true });
    const h = new Int32Array(2101).fill(1);
    tl.setData(h, h); tl.draw();
    const s0 = tl.stats.statics; assert(s0 >= 1, 'שכבה קבועה נבנתה');
    tl.setSel(1000, 1100); tl.draw(); tl.setCurrent(1050); tl.draw();
    assert.strictEqual(tl.stats.statics, s0, 'בחירה/הרב הפתוח לא אמורים לבנות מחדש את השכבה הקבועה');
    assert(tl.stats.dyns >= 2);
    const curves = tl.stats.curves; tl.setSel(1100, 1200); tl.draw();
    assert.strictEqual(tl.stats.curves, curves, 'אין חישוב עקומה מחדש');
    tl.setData(h.slice(), h); tl.draw();
    assert(tl.stats.statics > s0, 'שינוי נתונים בונה שכבה קבועה');
  });

  console.log(fails ? fails + ' failed' : 'extra passed');
  process.exit(fails ? 1 : 0);
})();
