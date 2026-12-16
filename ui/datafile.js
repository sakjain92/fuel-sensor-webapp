// "Download sensor data" on Home, just above the Maintenance button (DATAFILE.md): collects what the sensor gives without a login, packs it
// into one encrypted file (armored text, name .txt) and hands it to the operator, who sends it on WhatsApp. For the site operator, so it
// shows in the operator view as well as with ?verbose=1.
// The data side is datacollect.js (the items and the zip) and datafile.js (the encryption and the armour); the field log download is fieldlog.js.
//
// Why two taps: navigator.share() only works straight from a tap (Chrome's transient user activation lasts about 5 seconds), and reading
// the sensor takes minutes, so the tap that started the reading is long used up. When the file is ready the card shows "Share now"; that
// second tap opens the share sheet, where the operator picks WhatsApp. A browser that cannot share files gets the file in Downloads at once.
// That last step (ready, Share now, Save to Downloads instead, the end messages) is ui/handoff.js, shared with Download fuel fill report (ui/fillfile.js).
import { STR, t, fmtNum, hasCap } from '../core.js';
import { CONFIG } from '../config.js';
import { collectSensorData, makeDataFile, SHARE_MAX_BYTES } from '../datacollect.js';
import { fileHandoff, fileOf } from './handoff.js';
import { BUILD } from '../build.js';
import { $, msg, busy, setBar } from './dom.js';

export function initDataFile(ctx) {
  const { client, flog, fill: flow } = ctx;
  let saving = false, ctl = null, wakeLock = null;
  // The MAC of the sensor whose ready file or end message the block shows. A link that is lost and comes back to the same sensor keeps both (minutes of
  // reading must not vanish); connecting to another sensor clears them.
  let contentMac = '';
  const macNow = () => String((client.hello && client.hello.mac) || '').toUpperCase();
  const shareMax = () => (Number(CONFIG.shareMaxBytes) > 0 ? Number(CONFIG.shareMaxBytes) : SHARE_MAX_BYTES);      // (CONFIG.shareMaxBytes: only a test sets it)
  // The file that waits for Share now (handoff.ready): the File holds the only copy of the bytes.
  const ho = fileHandoff('df', { shareMax, onChange: () => sync() });

  async function keepAwake(on) {
    try {
      if (on && !wakeLock && navigator.wakeLock) { wakeLock = await navigator.wakeLock.request('screen'); wakeLock.addEventListener('release', () => { wakeLock = null; }); }
      else if (!on && wakeLock) { const l = wakeLock; wakeLock = null; await l.release(); }
    } catch (e) { wakeLock = null; }
  }

  // The block is shown while a save runs, while a file waits for Share now and while it has a message to show (also when the Bluetooth link is down: a
  // save can end while it is, and its progress, its end message and the ready file must not vanish), and otherwise while the fill report card is idle
  // (a fill that is being measured gets the Bluetooth link to itself), the link is up and the sensor has a field log (hello.caps `flog`: firmware 4.0.1
  // and later; a sensor without fill reports has it too). The Download button needs the link: it is hidden while the link is down.
  function sync() {
    const linked = !ctx.app.lost && !!client.connected;
    const canStart = linked && hasCap(client.hello, 'flog') && flow.view.stage === 'idle';
    const ready = ho.ready;
    $('dfBox').hidden = !(saving || ready || !$('dfMsg').hidden || canStart);
    $('dfReady').hidden = !ready;
    $('bDfSave').hidden = !!ready || !(canStart || saving);
    $('dfHint').hidden = $('bDfSave').hidden;
  }

  function progress(p) {
    if (!saving || (ctl && ctl.cancelled)) return;
    if (p.step === 'field_log' && (p.phase === 'read' || p.phase === 'end')) {
      setBar($('dfBar'), p.pct || 0);
      $('dfStep').textContent = t('dfFieldLog', { cells: fmtNum(p.cells || 0, 0), p: Math.round(p.pct || 0) });
    } else {
      setBar($('dfBar'), (p.index / p.total) * 100);
      $('dfStep').textContent = t('dfStep', { what: STR['dfWhat_' + p.step.replace(/_/g, '')] || p.step, n: p.index + 1, m: p.total });
    }
  }

  const items = (key, n, extra = {}) => (n === 1 ? t(key + 'Error', extra) : n ? t(key + 'Errors', { n, ...extra }) : t(key, extra));

  async function save() {
    if (saving) return;
    msg('dfMsg', '', '');
    if (!client.connected) { msg('dfMsg', STR.dfNoLink, 'warn'); return; }
    saving = true;
    contentMac = macNow();                 // (the sensor this save reads: its file and its messages belong to it)
    ctx.dataSaving = true;                 // (the Fill report card keeps Start off while this is set: ui/fill.js)
    $('bFrStart').disabled = true;
    ctl = { cancelled: false, abortDownload: null };
    $('dfProg').hidden = false;
    $('bDfCancel').disabled = false;
    setBar($('dfBar'), 0);
    $('dfStep').textContent = '';
    busy($('bDfSave'), true);
    sync();
    keepAwake(true);
    try {
      try { if (navigator.storage && navigator.storage.persist) navigator.storage.persist(); } catch (e) { /* best effort: keeps the browser from clearing the log */ }
      const tzMin = -new Date().getTimezoneOffset();
      const result = await collectSensorData({
        client, flog, name: ctx.sensor ? ctx.sensor.name : '', app: { build: BUILD }, clock: ctx.clock, tzOffsetMin: () => -tzMin, ctl, onProgress: progress,
        fillLog: ctx.maint.active ? () => ctx.maint.readFillLog() : null,         // (the sensor gives the history only after a login)
      });
      if (result.cancelled) { msg('dfMsg', STR.dfCancelled, 'warn'); return; }
      setBar($('dfBar'), 100);
      $('dfStep').textContent = STR.dfPacking;
      $('bDfCancel').disabled = true;
      const made = await makeDataFile(result, { mac: result.manifest.mac, nowMs: Date.parse(result.manifest.saved_iso), tzMin });
      // one File, made once; the armored bytes are let go after this
      const blob = fileOf(made.bytes, made.name, made.mime);
      const n = result.manifest.errors.length, name = made.name;
      ho.offer({
        name, mac: contentMac, file: blob, size: blob.size, kind: n ? 'warn' : 'ok',
        readyText: items('dfReady', n, { name }), doneText: items('dfDone', n, { name }), tooBigText: items('dfTooBig', n, { name, mb: Math.ceil(blob.size / 1e6) }),
      });
    } catch (e) {
      msg('dfMsg', t('dfFail', { e: (e && e.message) || 'error' }), 'bad');
    } finally {
      saving = false;
      ctx.dataSaving = false;
      ctl = null;
      $('dfProg').hidden = true;
      busy($('bDfSave'), false);
      keepAwake(false);
      $('bFrStart').disabled = flow.view.busy;
      sync();
    }
  }

  $('bDfSave').addEventListener('click', save);
  // Cancel waits for the request that is on its way (a few seconds at the most); only a download that THIS save started is stopped
  $('bDfCancel').addEventListener('click', () => {
    if (!ctl) return;
    ctl.cancelled = true;
    if (ctl.abortDownload) ctl.abortDownload();
    $('bDfCancel').disabled = true;
    $('dfStep').textContent = STR.dfCancelling;
  });

  $('bDfAgain').addEventListener('click', () => { ho.clear(); msg('dfMsg', '', ''); contentMac = ''; sync(); });

  // The file and the message belong to the sensor they were read from, not to the link: a lost link keeps them (sync shows the block while there is something
  // to show), and a connection to the same sensor keeps them too. Another sensor starts clean.
  ctx.bus.on('lost', sync);
  ctx.bus.on('connected', () => {
    const now = macNow();
    if (!saving && contentMac && now && now !== contentMac) { ho.clear(); msg('dfMsg', '', ''); contentMac = ''; }
    sync();
  });
  flow.on('change', sync);
  sync();
  return { sync, get saving() { return saving; }, get ready() { return !!ho.ready; } };
}
