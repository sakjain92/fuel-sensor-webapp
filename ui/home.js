// The dashboard: level, litres, percentage, status, totals, Bluetooth line, device details, Raw ADC Value table.
import {
  STR, t, fin, fmtLitres, fmtMm, fmtPct, fmtLpmm, fmtNum, fmtDuration, fmtAgo, levelOf, litresOf, capacityOf, fillPctOf, clampPct, rawAdcOf,
  rawAdcFromLitres, RAW_ADC_MAX, statusView, fuelView, tiltView, healthFlags, buildText, tankText, lpmmOf, siteLocText, linkSummary, hasCap,
  hasLevel, warnView,
} from '../core.js';
import { $, rows } from './dom.js';

// Device details rows shown only to technicians (?verbose=1 or Maintenance unlocked)
// (the operator view shows no fuel level in mm and no tank size: d_tank and d_lpmm are technician rows)
const TECH_ROWS = new Set(['d_temp', 'd_tilt', 'd_uptime', 'd_pwr', 'd_tank', 'd_lpmm', 'd_health']);

export function initHome(ctx) {
  const { app, client } = ctx;
  let rawTableCap = null;

  // Litres -> Raw ADC Value (0-4095, linear): every 5 L up to the capacity, plus a last row at the exact capacity.
  // Rebuilt only when the capacity changes.
  function renderRawTable(capacity) {
    const card = $('cRawTable');
    if (!(capacity > 0)) { card.hidden = true; return; }
    card.hidden = false;
    if (capacity === rawTableCap) return;
    rawTableCap = capacity;
    $('rawTableHint').textContent = t('rawTableHint', { m: String(RAW_ADC_MAX), c: fmtLitres(capacity) });
    const body = $('rawTableBody');
    body.textContent = '';
    const add = (l, r) => {
      const tr = document.createElement('tr'), a = document.createElement('td'), b = document.createElement('td');
      a.textContent = l; b.textContent = r;
      tr.appendChild(a); tr.appendChild(b); body.appendChild(tr);
    };
    const lastWhole = Math.floor(capacity / 5) * 5;
    for (let litres = 0; litres <= lastWhole; litres += 5) add(fmtLitres(litres), fmtNum(rawAdcFromLitres(litres, capacity), 0));
    if (lastWhole < capacity) add(fmtLitres(capacity), String(RAW_ADC_MAX));
  }

  // Technicians (?verbose=1 in the address, or Maintenance unlocked) see everything as before. The operator view has no status line or note,
  // no "Updated ... ago", no recalibration box, no tilt, no filled / drained totals, a short Bluetooth line and fewer Device details rows. The technician
  // buttons show to technicians too (their pages are open then). Logging in or out re-renders Home (bus 'maint').
  const tech = () => !!ctx.verbose || !!ctx.maint.active;

  function renderBt() {
    $('btLine').textContent = STR.bt_label + ': ' + (app.lost ? STR.bt_off : linkSummary(app.link, { short: !tech() }));
  }

  // "Recalibration recommended" (fw 4.0.1 and later: status.warn): why, and that the level keeps working. Nothing on an older firmware (no `warn`).
  let warnKey = '';
  function renderWarn(st) {
    const w = tech() ? warnView(st) : null;
    $('warnBox').hidden = !w;
    const key = w ? w.title + '|' + w.reasons.join('|') : '';
    if (key === warnKey) return;
    warnKey = key;
    $('warnT').textContent = w ? w.title : '';
    const ul = $('warnL');
    ul.textContent = '';
    if (w) for (const r of w.reasons) { const li = document.createElement('li'); li.textContent = r; ul.appendChild(li); }
    $('warnH').textContent = w ? w.hint + ' ' + w.who : '';
  }

  function render() {
    const st = app.status;
    $('conn0').hidden = !!st;
    $('rd').hidden = !st;
    $('bMaint').textContent = ctx.maint.active ? STR.maintOpen : STR.maint;
    $('bRegs').hidden = !tech();
    $('bLogs').hidden = !(tech() && ctx.variant === 'debug');
    $('bFlog').hidden = !(tech() && hasCap(client.hello, 'flog'));
    $('bViz').hidden = !(tech() && ctx.variant === 'debug' && hasCap(client.hello, 'raw'));
    renderBt();
    if (!st) return;
    $('rd').className = app.lost ? 'stale' : '';
    const v = statusView(st.status, st.source), p = fillPctOf(st);
    const some = hasLevel(st);                                    // source "none": there is NO level, and the 0 it carries is never shown as one
    $('stat').className = 'stat s-' + v.cls;
    $('stat').hidden = !tech();
    $('statT').textContent = v.text;
    $('note').textContent = v.note;
    $('note').hidden = !v.note || !tech();
    $('upd').hidden = !tech();
    // fw 5.0.1 and later, for everybody (English and Hindi): no level (the output is open, the generator does not run) | time to fill
    const newer = hasCap(client.hello, 'install83');
    const call = !newer ? '' : !some ? (st.install === 'running' ? STR.instRuns : STR.noLevel) : st.fill_now ? STR.fillNow : '';
    $('lvCall').textContent = call;
    $('lvCall').className = 'msg ' + (some ? 'warn' : 'bad');
    $('lvCall').hidden = !call;
    $('bInstGo').hidden = !(newer && ctx.inst.running);
    $('lit').textContent = some ? fmtLitres(litresOf(st)) : STR.noValue;
    $('mm').textContent = some ? fmtMm(levelOf(st)) : STR.noValue;
    $('mmRow').hidden = !tech();                                // the operator view shows litres, never the level in mm
    $('barI').style.width = (some ? clampPct(p) : 0) + '%';
    if (some) $('bar').setAttribute('aria-valuenow', String(Math.round(p))); else $('bar').removeAttribute('aria-valuenow');
    $('pct').textContent = some ? fmtPct(p) + ' %' : STR.noValue;
    $('cap').textContent = some ? t('ofCap', { c: fmtLitres(capacityOf(st)) }) : '';
    $('rawLit').textContent = some ? t('rawAdc', { v: fmtNum(rawAdcOf(st), 0), m: String(RAW_ADC_MAX) }) : STR.rawAdcNone;
    renderRawTable(capacityOf(st));
    renderWarn(st);
    const tv = tech() ? tiltView(st) : null;
    $('tilt').hidden = !tv;
    if (tv) {
      $('tiltV').textContent = tv.main;
      $('tiltS').textContent = tv.sides;
      $('tiltS').hidden = !tv.sides;
    }
    const fv = tech() ? fuelView(st) : null;
    $('tot').hidden = !fv;
    if (fv) {
      $('totF').textContent = fv.filled + ' L';
      $('totD').textContent = fv.drained + ' L';
      $('totF').className = fv.filled.length > 6 ? 'lg' : '';     // 7+ characters: the smaller size (a 360 px phone)
      $('totD').className = fv.drained.length > 6 ? 'lg' : '';
      $('totFn').textContent = fv.fills;
      $('totDn').textContent = fv.drains;
      $('totNow').textContent = fv.now;
      $('totNow').hidden = !fv.now;
      $('totBelow').textContent = fv.below;                        // fw 4.0.11; '' on older firmware
      $('totBelow').hidden = !fv.below;
    }
    const tk = st.tank || {}, flags = healthFlags(st.health, st.radar), vb = tech();
    rows($('dl'), [
      ['d_mac', st.mac],
      ['d_fw', st.fw],
      ['d_build', buildText(st.variant)],
      ['d_site', st.site_id || STR.notSet],
      ['d_siteLoc', siteLocText(st)],
      ['d_temp', fin(st.temp_c) ? t('degC', { v: Math.round(st.temp_c) }) : ''],
      ['d_tilt', tv ? tv.row : ''],
      ['d_uptime', fin(st.uptime_s) ? fmtDuration(st.uptime_s) : ''],
      ['d_pwr', fin(st.power_interruptions) ? fmtNum(st.power_interruptions, 0) : ''],
      ['d_tank', st.tank ? tankText(tk) : ''],
      ['d_lpmm', fmtLpmm(lpmmOf(st))],
      ['d_health', flags.length ? flags.join('; ') : STR.hf_ok],
    ].filter(([k]) => vb || !TECH_ROWS.has(k)));
    tick();
  }

  // once a second: "Updated 5 s ago"
  function tick() {
    if (!app.status) return;
    const ago = (fin(app.status.age_s) && app.status.age_s > 0 ? app.status.age_s : 0) + (ctx.clock.now() - app.statusAt) / 1000;
    $('upd').textContent = app.lost ? t('lastUpd', { t: fmtDuration(ago) }) : fmtAgo(ago);
  }

  ctx.bus.on('status', render);
  ctx.bus.on('connected', render);
  ctx.bus.on('lost', render);
  ctx.bus.on('maint', render);
  client.on('link', renderBt);
  $('bMaint').addEventListener('click', () => ctx.nav.go('maint'));
  $('bRegs').addEventListener('click', () => ctx.nav.go('regs'));
  $('bLogs').addEventListener('click', () => ctx.nav.go('logs'));
  $('bFlog').addEventListener('click', () => ctx.nav.go('flog'));
  $('bViz').addEventListener('click', () => ctx.nav.go('viz'));
  let discArmed = null;                                    // a recording of hours is not ended by a tap on Disconnect: it asks once more
  $('bDisc').addEventListener('click', () => {
    if (ctx.recorder && ctx.recorder.active && discArmed === null) {
      const b = $('bDisc');
      b.textContent = STR.recDiscAgain;
      discArmed = setTimeout(() => { discArmed = null; b.textContent = STR.bt_disconnect; }, 6000);
      return;
    }
    if (discArmed !== null) { clearTimeout(discArmed); discArmed = null; $('bDisc').textContent = STR.bt_disconnect; }
    ctx.disconnect();
  });

  return { enter: render, leave() {}, tick };
}
