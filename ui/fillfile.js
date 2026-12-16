// "Download fuel fill report": the newest signed fill report of the connected sensor (fill flow lastReport) in one encrypted file for customer IT
// (export.js makeFillFile: the report file of ENCRYPTED_FILE.md, named MRM-FILL-<MAC>-<YYYYMMDD-HHMM>.txt, text/plain). One tap makes the file,
// then the same ready state, Share now and Save to Downloads instead as Download sensor data (ui/handoff.js).
//
// Where: in the operator view right under the fill card's "Fill report #N is signed." (inside the fill card); for technicians (?verbose=1 or
// Maintenance unlocked) inside the Last fill report card, under Copy and Send on WhatsApp. One block (ffBox), moved between the two.
// When: while the sensor holds a signed report and no fill is open. A new fill, another report or another sensor clears the ready file and the
// message: a file is only ever offered for the sensor and the report it was made from.
import { STR, t } from '../core.js';
import { CONFIG } from '../config.js';
import { makeFillFile } from '../export.js';
import { SHARE_MAX_BYTES } from '../datacollect.js';
import { $, msg, busy } from './dom.js';
import { fileHandoff, fileOf } from './handoff.js';

export function initFillFile(ctx) {
  const { client, fill: flow } = ctx;
  let making = false;
  // The sensor (MAC) and the report (signed code) the ready file or the end message belong to; '' while there is none.
  let contentMac = '', contentCode = '';
  const macNow = () => String((client.hello && client.hello.mac) || (ctx.app.status && ctx.app.status.mac) || '').toUpperCase();
  const tech = () => !!ctx.verbose || !!(ctx.maint && ctx.maint.active);
  const shareMax = () => (Number(CONFIG.shareMaxBytes) > 0 ? Number(CONFIG.shareMaxBytes) : SHARE_MAX_BYTES);
  const ho = fileHandoff('ff', { shareMax, onChange: () => sync() });
  // the report the block is for: the newest signed one, while no fill is open
  const current = () => { const v = flow.view; return v.stage === 'idle' ? v.lastReport : null; };

  // reports confirmed in this session (on this page): their button says "Download fuel fill report"; any other (older) report says "Download last fuel fill report"
  const madeHere = new Set();
  flow.on('report', (r) => { if (r && r.code) madeHere.add(r.code); sync(); });

  function forget() { ho.clear(); msg('ffMsg', '', ''); contentMac = ''; contentCode = ''; }

  function sync() {
    const r = current();
    if (!making && contentCode) {
      const mac = macNow();
      if (!r || r.code !== contentCode || (mac && contentMac && mac !== contentMac)) forget();
    }
    const box = $('ffBox'), host = tech() ? $('cLast') : $('cFill');
    if (box.parentNode !== host) host.appendChild(box);
    box.hidden = !r;
    if (r) {
      const fresh = madeHere.has(r.code), b = $('bFfSave');
      const label = fresh ? STR.ffSave : STR.ffSaveLast;
      if (b.getAttribute('data-l') === null) b.textContent = label;   // (while busy, dom.busy restores its own saved text)
      $('ffHint').textContent = fresh ? '' : t('ffHintLast', { n: r.serial });     // a report made here needs no hint; an older one names its number
    }
    $('ffReady').hidden = !ho.ready;
    $('bFfSave').hidden = !!ho.ready;
    $('ffHint').hidden = !!ho.ready || !$('ffHint').textContent;
  }

  async function save() {
    const r = current();
    if (making || !r) return;
    forget();
    making = true;
    contentMac = macNow();
    contentCode = r.code;
    busy($('bFfSave'), true);
    try {
      const tzMin = -new Date().getTimezoneOffset();
      const site = (ctx.app.status && ctx.app.status.site_id) || '';
      const made = await makeFillFile(r, { mac: contentMac, siteId: site, nowMs: ctx.clock.now(), tzMin });
      // the report or the sensor changed while the file was being made (a poll can land in those milliseconds): drop the file, offer nothing
      const now = current(), mac = macNow();
      if (!now || now.code !== contentCode || (mac && contentMac && mac !== contentMac)) { contentMac = ''; contentCode = ''; return; }
      const file = fileOf(made.bytes, made.name, made.mime), name = made.name;
      ho.offer({
        name, mac: contentMac, code: r.code, file, size: file.size, kind: 'ok',
        readyText: t('dfReady', { name }), doneText: t('dfDone', { name }), tooBigText: t('dfTooBig', { name, mb: Math.ceil(file.size / 1e6) }),
      });
    } catch (e) {
      msg('ffMsg', t('dfFail', { e: (e && e.message) || 'error' }), 'bad');
    } finally {
      making = false;
      busy($('bFfSave'), false);
      sync();
    }
  }

  $('bFfSave').addEventListener('click', save);
  flow.on('change', sync);
  ctx.bus.on('connected', sync);
  ctx.bus.on('maint', sync);
  sync();
  return { sync, get ready() { return !!ho.ready; } };
}
