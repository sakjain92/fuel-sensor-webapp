// The installation screen (firmware 5.0.1 and later, ../install.js): one step at a time, as the sensor names it. English and Hindi.
import { INSTALL_TEXTS } from '../install_texts.js';
import { twoDips, tankProblem, LATE_S } from '../install.js';
import { hasCap, fmtNum } from '../core.js';
import { $, setBar } from './dom.js';

const DIPS = ['own', 'own2', 'own3', 'usual', 'usual_full', 'usual2', 'usual3'];
const STILL = ['still1', 'still2', 'still3'];
const dimOk = (v) => Number.isFinite(v) && v >= 10 && v <= 10000;

export function initInstall(ctx) {
  const { app, inst, maint } = ctx;
  let lang = ctx.storage.get('lang83') === 'hi' ? 'hi' : 'en';
  let ticks = 0, shown = '', wake = null, sending = false, askStop = false;
  const T = (k, v = {}) => String(INSTALL_TEXTS[lang][k] === undefined ? k : INSTALL_TEXTS[lang][k]).replace(/\{(\w+)\}/g, (m, n) => (v[n] === undefined ? m : v[n]));

  // ---- small builders: text only ever goes in through textContent
  const box = () => $('inBody');
  const made = (id) => document.getElementById(id);                    // (an element of the step now shown; not in index.html)
  function add(tag, text, cls, id) {
    const el = document.createElement(tag);
    if (text) el.textContent = text;
    if (cls) el.className = cls;
    if (id) el.id = id;
    box().appendChild(el);
    return el;
  }
  function button(id, text, action, cls = 'btn pri big') {
    const b = add('button', text, cls, id);
    b.type = 'button';
    b.addEventListener('click', async () => {
      if (sending) return;
      sending = true;
      for (const x of box().querySelectorAll('button')) x.disabled = true;
      const r = await action();
      sending = false;
      if (!box().isConnected) return;
      for (const x of box().querySelectorAll('button')) x.disabled = false;
      render();
      if (r && r.ok === false) error(errorText(r));                       // (after the redraw, or it is lost)
    });
    return b;
  }
  function field(id, label) {
    const l = add('label', label, 'big2');
    l.htmlFor = id;
    const i = add('input', '', '', id);
    i.inputMode = 'decimal';
    i.autocomplete = 'off';
    i.setAttribute('enterkeyhint', 'done');
    return i;
  }
  function error(text) { const e = made('inErr'); if (e) { e.textContent = text || ''; e.hidden = !text; } }
  // the sensor's refusal in the operator's language
  const errorText = (r) => (r.code === 'no_session' || r.code === 'grant' ? T('login') : INSTALL_TEXTS[lang]['x_' + r.code] || (r.code || r.bad ? r.text : T('x_link')));
  const errLine = () => { add('p', '', 'msg bad', 'inErr').hidden = true; };

  const depth = () => { const tk = tankNow(); return tk && tk.custom ? tk.h_mm : 0; };     // 0: not known

  // Under "Continue": a value that may have been typed in cm is asked back once, and sent when the operator says that it is right.
  function askBack() {
    let mm = null;
    const q = add('p', '', 'msg warn', 'inAsk');
    const yes = button('bInAskYes', '', () => inst.mm(mm));
    const no = button('bInAskNo', T('cmNo'), async () => { show(false); made('inA').focus(); }, 'btn');
    function show(on) { for (const el of [q, yes, no]) el.hidden = !on; made('bInNext').hidden = on; }
    show(false);
    for (const i of box().querySelectorAll('input')) i.addEventListener('input', () => show(false));
    return (v) => {
      mm = v;
      q.textContent = T('cmQ', { mm: v, cm: Math.round(v * 10) / 100 });
      yes.textContent = T('cmYes', { mm: v });
      error('');
      show(true);
      return { ok: true };
    };
  }

  function dips(notMeasured) {                                         // two readings of the dipstick
    add('p', T('dipHint'), 'hint');
    const a = field('inA', T('dip1')), b = field('inB', T('dip2'));
    errLine();
    let ask;
    button('bInNext', T('next'), async () => {
      const r = twoDips(a.value, b.value, depth());
      if (!r.ok) return { ok: false, bad: true, text: T('e_' + r.err) };
      return r.ask ? ask(r.mm) : inst.mm(r.mm);
    });
    ask = askBack();
    if (notMeasured) button('bInSkip', notMeasured, () => inst.mm(null), 'btn');
  }

  const tankNow = () => (app.status && app.status.tank) || (maint.state && maint.state.tank);
  let expired = false;                                                 // the sensor said that the approval is over
  const allowed = () => maint.active && !!maint.grant.calibration && !expired;
  function start() {                                                   // before `begin`
    const tk = tankNow(), bad = tankProblem(tk);
    add('h2', T('readyT'));
    if (inst.gone) add('p', T(app.status && app.status.calibrated ? 'goneCal' : 'gone'), 'msg warn', 'inGone');
    const beginNow = async () => { const r = await inst.begin(); if (r.code === 'no_session' || r.code === 'grant') expired = true; return r; };
    const needLogin = () => {
      if (allowed()) return false;
      add('p', T('login'), 'msg warn', 'inLogin');
      button('bInLogin', T('loginBtn'), async () => { ctx.nav.go('maint'); });
      return true;
    };
    if (inst.state && inst.state.phase === 'running') {                // the sensor takes a new start 10 s after the other phone was heard last
      add('p', T('otherPhone'), 'msg warn', 'inOther');
      if (needLogin()) return;
      errLine();
      button('bInBegin', T('again'), beginNow);
      return;
    }
    const ul = add('ul', '', 'rstl');
    for (const s of INSTALL_TEXTS[lang].ready) { const li = document.createElement('li'); li.textContent = s; ul.appendChild(li); }
    add('p', T('offWarn'), 'msg warn');
    if (bad) { add('p', T(bad === 'size' ? 'tankSize' : 'tankLarge'), 'msg bad', 'inTankBad'); return; }
    add('p', T('tank', { l: fmtNum(tk.l_mm, 0), w: fmtNum(tk.w_mm, 0), h: fmtNum(tk.h_mm, 0) }), 'big2', 'inTank');
    const l = add('label', '', 'chk'), c = document.createElement('input');
    c.type = 'checkbox';
    c.id = 'inTankOk';
    l.appendChild(c);
    l.appendChild(document.createTextNode(' ' + T('tankOk')));
    add('p', T('dataFirst'), 'hint');
    if (needLogin()) return;
    errLine();
    const b = button('bInBegin', T('begin'), beginNow);
    b.disabled = true;
    c.addEventListener('change', () => { b.disabled = !c.checked; });
  }

  function step(s) {
    const v = { can: s.can_l, litres: s.litres };
    if (s.step === 'water') {
      add('h2', T('water')); add('p', T('waterP'));
      const i = field('inA', T('waterMm'));
      errLine();
      let ask;
      button('bInNext', T('next'), async () => {
        const r = twoDips(i.value, i.value, depth());
        if (!r.ok) return { ok: false, bad: true, text: T(r.err === 'empty' ? 'e_num' : 'e_' + r.err) };
        return r.ask && r.mm > 0 ? ask(r.mm) : inst.mm(r.mm);           // (0 = no water, as the text says: not asked back)
      });
      ask = askBack();
      button('bInSkip', T('waterNo'), () => inst.mm(null), 'btn');
    } else if (DIPS.includes(s.step)) {
      const k = s.step === 'own3' ? 'own2' : s.step;
      if (s.step === 'usual' && s.attempt > 1) add('p', T('outAgain'), 'msg warn');
      add('h2', T(k)); add('p', T(k + 'P'));
      dips(s.step === 'own' ? T('ownNo') : '');
    } else if (s.step === 'pour') {
      add('h2', T('pour')); add('p', T('pourP', v), 'big2');
      errLine();
      button('bInYes', T('pourYes'), () => inst.yes(true));
      button('bInNo', T('pourNo'), () => inst.yes(false), 'btn');
    } else if (STILL.includes(s.step) || s.step === 'calc') {
      const c = s.step === 'calc';
      add('h2', T(c ? 'calc' : 'still')); add('p', T(c ? 'calcP' : 'stillP'), 'big2');
      if (c) add('div', '', 'spin');
      else { const p = add('div', '', 'bar tk'); const i = document.createElement('i'); i.id = 'inBar'; p.appendChild(i); }
    } else if (s.step === 'out' || s.step === 'back') {
      add('h2', T(s.step, v)); add('p', T(s.step + 'P', v), 'big2');
      if (s.step === 'out') { add('p', '', 'big2', 'inTime'); add('p', T('outLate'), 'msg warn', 'inLate').hidden = true; }
      errLine();
      button('bInNext', T(s.step + 'Btn', v), () => inst.next());
    } else if (s.step === 'area') {
      add('h2', T('area')); add('p', T('areaP'));
      const l = field('inA', T('len')), w = field('inB', T('wid'));
      errLine();
      button('bInNext', T('next'), async () => {
        const a = Number(l.value.trim().replace(',', '.')), b = Number(w.value.trim().replace(',', '.'));
        return dimOk(a) && dimOk(b) ? inst.size(a, b) : { ok: false, bad: true, text: T('e_size') };
      });
    } else add('p', s.step || '');
  }

  function end(s) {
    if (s.phase === 'done') {
      add('h2', T('done'));
      add('p', T('doneP', { mm: fmtNum(s.level_mm, 0) }), 'msg ok', 'inDone');
      if (!s.finished) add('p', T('doneLow'), 'msg warn', 'inLow');
      const list = [];
      for (const b of [1, 2, 4, 8]) if (s.notes & b) list.push(T('n' + b));
      for (const b of [1, 2, 4]) if (s.info & b) list.push(T('i' + b));
      if (!s.back_checked && s.finished) list.push(T('noBack'));
      if (list.length) { const ul = add('ul', '', 'rstl', 'inNotes'); for (const x of list) { const li = document.createElement('li'); li.textContent = x; ul.appendChild(li); } }
    } else {
      const known = INSTALL_TEXTS[lang]['c' + s.code] !== undefined;
      add('h2', T('stopped'));
      add('p', known ? T('c' + s.code) : s.msg || '', 'msg bad', 'inWhy');
      add('p', T('code', { c: s.code }), 'hint', 'inCode');
      if (app.status && app.status.calibrated === false) add('p', T('offWarn'), 'msg warn');
      button('bInAgain', T('again'), async () => { inst.dismiss(); if (!maint.active) ctx.nav.go('maint'); return { ok: true }; });
    }
    button('bInClose', T('close'), async () => { inst.dismiss(); ctx.nav.go(maint.active ? 'maint' : ''); return { ok: true }; }, s.phase === 'done' ? 'btn pri big' : 'btn');
  }

  function render() {
    if (app.page !== 'pInst') return;
    const s = inst.visit ? inst.state : null;
    if (inst.visit && !s) return;                                       // (the first answer after a reconnection is on its way)
    const phase = s ? s.phase : 'start';
    $('inTitle').textContent = T('title');
    $('bInLang').textContent = T('other');
    $('inLost').hidden = !app.lost;
    $('inLost').textContent = T('lost');
    const key = [lang, phase, s && phase === 'running' ? s.step + s.attempt : phase === 'start' ? [inst.gone, inst.state && inst.state.phase, JSON.stringify(tankNow()), allowed(), !!(app.status && app.status.calibrated)] : ''].join('|');
    if (key !== shown && !sending) {                                    // (typed text stays while the step stays)
      shown = key;
      askStop = false;
      box().textContent = '';
      if (phase === 'start') start(); else if (phase === 'running') step(s); else end(s);
      window.scrollTo(0, 0);
      if (phase === 'running') beep();
    }
    if (phase === 'running') {
      if (made('inBar')) setBar(made('inBar'), 100 * s.looks / 20);
      if (made('inTime')) {
        made('inTime').textContent = T('timeLeft', { m: Math.floor(s.left_s / 60) + ':' + String(Math.floor(s.left_s % 60)).padStart(2, '0') });
        made('inLate').hidden = s.left_s > LATE_S;
      }
    }
    $('inStop').hidden = phase !== 'running' || s.step === 'calc';
    $('bInStop').textContent = T('stop');
    $('bInStop').hidden = askStop;
    $('inStopQ').hidden = !askStop;
    $('inStopT').textContent = T('stopQ');
    $('bInStopY').textContent = T('yes');
    $('bInStopN').textContent = T('no');
    awake(phase === 'running');
  }

  // The operator looks at the tank, not at the phone: a new step buzzes.
  function beep() { try { if (navigator.vibrate && (!navigator.userActivation || navigator.userActivation.hasBeenActive)) navigator.vibrate(200); } catch (e) { /* not every phone */ } }
  async function awake(on) {
    if (!on) { try { if (wake) wake.release(); } catch (e) { /* ignore */ } wake = null; return; }
    if (wake || document.hidden) return;
    wake = {};
    try { if (navigator.wakeLock) { wake = await navigator.wakeLock.request('screen'); wake.addEventListener('release', () => { wake = null; }); } } catch (e) { wake = null; }
  }

  inst.on('change', render);
  ctx.bus.on('lost', render);
  ctx.bus.on('connected', render);
  ctx.bus.on('maint', () => { expired = false; render(); });
  $('bInLang').addEventListener('click', () => { lang = lang === 'en' ? 'hi' : 'en'; ctx.storage.set('lang83', lang); render(); });
  $('bInstBack').addEventListener('click', () => { if (!inst.running) inst.dismiss(); ctx.nav.go(maint.active ? 'maint' : ''); });     // (a running installation goes on; Home says so)
  $('bInStop').addEventListener('click', () => { askStop = true; render(); });
  $('bInStopN').addEventListener('click', () => { askStop = false; render(); });
  $('bInStopY').addEventListener('click', async () => { askStop = false; const r = await inst.cancel(); render(); if (!r.ok) error(errorText(r)); });

  return {
    enter() { render(); },                                              // (typed text stays over a lost link)
    leave() { awake(false); },
    tick() {
      if (!sending && !inst.visit && inst.state && inst.state.phase === 'running' && ++ticks % 5 === 0) inst.poll();      // another phone's: until it is over
      render();
    },
    // may this page be shown? a visit of this phone runs or has just ended, or Maintenance is open with the calibration approval
    get open() { return !!inst.visit || inst.gone || (maint.active && !!maint.grant.calibration && hasCap(ctx.client.hello, 'install83')); },
  };
}
