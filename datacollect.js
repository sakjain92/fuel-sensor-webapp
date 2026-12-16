// Collects everything the sensor gives without a login, plus the field log that this phone holds for it, into the entries of the zip of
// the sensor data file (DATAFILE.md), and makes the file. No DOM. (The recordings of the Recording page are not part of it: operators make none.)
//
//   collectSensorData(...)   -> {cancelled, entries: [{name, data}], manifest}; never throws for a sensor or link problem: an item that
//                               fails (or times out) is left out and listed in manifest.errors
//   makeDataFile(result, ..) -> {name, bytes, mime, zipBytes, isTestKey}: the zip, encrypted to IT's key, as armored text
import { CONFIG } from './config.js';
import { parsePublicKeyB64 } from './reportfile.js';
import { writeZip } from './zip.js';
import { encryptDataFile, armorDataFileBytes, DATA_MIME } from './datafile.js';
import { utf8, realClock } from './util.js';
import { loadFillLog } from './fill.js';
import { DisconnectedError } from './ble.js';
import { mrmFileName } from './export.js';

export const APP_VERSION = '2.2.0';                     // = package.json (a test keeps the two equal)
export const MANIFEST_FORMAT = 'mrm-sensor-data';
export const MANIFEST_VERSION = 1;
// What navigator.share() takes: Chromium refuses a shared file that is too big with NotAllowedError although canShare() says yes (its limit is
// believed to be 50 MiB, kMaxSharedFileBytes). A finished file over this size is not offered for sharing, it is saved to Downloads at once.
export const SHARE_MAX_BYTES = 45e6;
const LOG_PAGES = 200;                                  // the most pages of `logs` that are read
const ASKS = 2;                                         // one more try when the sensor does not answer (a lost notification)

// MRM-DATA-<MAC>-<YYYYMMDD-HHMM>.txt, the phone's local time (tzMin: minutes EAST of UTC).
export function dataFileName(mac, nowMs, tzMin) { return mrmFileName('DATA', mac, nowMs, tzMin); }

// The error of one item as the manifest lists it: {item, code, message}. code: the sensor's own (no_session, unknown_cmd ...), timeout,
// link_lost, or error.
export function itemError(item, e) {
  const name = e && e.name;
  const code = name === 'ProtocolError' && e.code ? e.code : name === 'TimeoutError' ? 'timeout' : name === 'DisconnectedError' ? 'link_lost' : e && e.code && typeof e.code === 'string' ? e.code : 'error';
  return { item, code, message: String((e && (e.msg || e.message)) || e || 'error').slice(0, 200) };
}

class Cancelled extends Error { constructor() { super('cancelled'); this.name = 'Cancelled'; } }

// Cells in the stored pages of a log, each cell once (the pages may overlap): what the saved field log file holds.
export function countCells(pages) {
  let end = -1, n = 0;
  for (const p of [...pages].sort((a, b) => a.pos - b.pos)) {
    if (p.pos + p.n <= end) continue;
    n += p.pos < end ? p.pos + p.n - end : p.n;
    end = p.pos + p.n;
  }
  return n;
}

const strip = (r) => { const { id, ok, ...rest } = r || {}; return rest; };
const json = (o) => utf8(JSON.stringify(o, null, 2) + '\n');

// ctl: {cancelled: false}; the page sets cancelled and calls ctl.abortDownload() (set here, only while THIS save's own field log download runs)
// when the operator taps Cancel: a download that the Field log page started is never stopped from here.
// fillLog: async () => the history of the fill reports or null. Firmware before 4.0.6 gives it only after a login (PROTOCOL.md 4.4, 5), so the
// page passes it only while Maintenance is unlocked (maint.readFillLog). Firmware 4.0.6 and later answers without a login and says so with
// hello.caps `fill_log_open`: then the collector reads it itself. Otherwise (an older firmware, no login) the item is not asked for and not
// listed: the file simply has no fill reports, and nothing else changes (no error, no extra step).
export async function collectSensorData({
  client, flog, fillLog = null, name = '', app = {}, clock = realClock, tzOffsetMin = () => new Date().getTimezoneOffset(),
  onProgress = null, ctl = { cancelled: false },
}) {
  const startedMs = clock.now();
  const entries = [], errors = [];
  const hello = client.hello || {};
  const mac = String(hello.mac || '').toUpperCase();
  const debug = hello.variant === 'debug';
  const caps = Array.isArray(hello.caps) ? hello.caps : [];
  // the history of the fill reports: the page's reader (Maintenance unlocked), or the sensor's open one (hello.caps `fill_log_open`, firmware 4.0.6), or none
  const ownFillLog = caps.includes('fill_log_open') ? async () => ({ ok: true, log: await loadFillLog({ request: (cmd, fields) => ask(cmd, fields) }) }) : null;
  const fillLogReader = ownFillLog || fillLog;                  // the own reader first: it obeys Cancel and the same-sensor check
  const steps = ['hello', 'status', 'regs', 'clock', 'link', 'fill_state'];
  if (fillLogReader) steps.push('fill_log');
  steps.push('field_log');
  if (debug) steps.push('device_log');
  const progress = (step, extra = {}) => { if (onProgress) try { onProgress({ step, index: Math.max(0, steps.indexOf(step)), total: steps.length, ...extra }); } catch (e) { /* the page is gone */ } };
  const check = () => { if (ctl.cancelled) throw new Cancelled(); };
  const add = (n, data) => entries.push({ name: n, data: data instanceof Uint8Array ? data : json(data) });
  const fail = (item, e) => { if (e instanceof Cancelled) throw e; errors.push(itemError(item, e)); };
  // every answer must come from the sensor the save started with: after a drop and a quick connection to another sensor, its replies would
  // otherwise land in this sensor's file under this sensor's MAC
  const sameSensor = () => {
    const now = client.hello && typeof client.hello.mac === 'string' ? client.hello.mac.toUpperCase() : '';
    if (mac && now !== String(mac).toUpperCase()) throw new DisconnectedError('another sensor is connected now');
  };
  async function ask(cmd, fields = {}) {
    for (let k = 1; ; k++) {
      check();
      sameSensor();
      try { return await client.request(cmd, fields); } catch (e) { if (!(e && e.name === 'TimeoutError') || k >= ASKS) throw e; }
    }
  }
  // one item of the zip: step name, entry name, and what makes its content (an async function)
  async function item(step, entry, make) {
    check();
    progress(step);
    try { add(entry, await make()); } catch (e) { fail(step, e); }
  }
  const manifest = {
    format: MANIFEST_FORMAT, version: MANIFEST_VERSION, mac, name: name || (mac ? 'PROCOM-SENSOR-' + mac : ''),
    saved_iso: new Date(startedMs).toISOString(), tz_min: -tzOffsetMin(), app_version: APP_VERSION, app_build: app.build || '',
    fw: hello.fw || '', variant: hello.variant || '', entries: [], errors,
  };
  let cancelled = false;
  try {
    await item('hello', 'hello.json', async () => {
      try { return strip(await ask('hello')); } catch (e) {                            // (the greeting at connect time is the same data)
        if (e instanceof Cancelled || !client.hello) throw e;
        sameSensor();
        const { ev, ...rest } = client.hello;
        return rest;
      }
    });
    await item('status', 'status.json', async () => strip(await ask('status')));
    await item('regs', 'regs.json', async () => strip(await ask('regs')));
    await item('clock', 'clock.json', async () => {
      const t0 = clock.now();
      const r = await ask('clock');
      return { ...strip(r), phone_ms: Math.round((t0 + clock.now()) / 2) };
    });
    await item('link', 'link.json', async () => strip(await ask('link')));
    await item('fill_state', 'fill_state.json', async () => strip(await ask('fill_state')));
    if (fillLogReader) {
      await item('fill_log', 'fill_log.json', async () => {
        const r = await fillLogReader();
        if (!r || !r.ok) throw r && r.error ? r.error : new Error((r && r.text) || 'not read');
        return { count: r.log.count, reports: r.log.reports };
      });
    }

    // the field log: downloaded into the phone's store (what is new, after the first time), then the saved file of the whole log.
    // When the Field log page is already downloading, that download is left alone: the file then holds what is stored so far (reason 'busy').
    check();
    progress('field_log');
    if (!caps.includes('flog')) errors.push({ item: 'field_log', code: 'not_supported', message: 'this sensor has no field log' });
    else {
      const t0 = clock.now();
      try {
        let res = null;
        if (flog.busy) errors.push({ item: 'field_log', code: 'busy', message: 'a field log download was already running on this phone; the file holds what had been stored so far' });
        else {
          ctl.abortDownload = () => flog.abort();
          try {
            res = await flog.download({ onProgress: (p) => progress('field_log', { ...p, pct: p.phase === 'read' || p.phase === 'end' ? Math.max(0, Math.min(100, ((((p.to || 0) - (p.from || 0)) / Math.max(1, (p.head || 0) - (p.from || 0))) * 100))) : 0 }) });
          } finally { ctl.abortDownload = null; }
          if (res.reason === 'cancelled' && ctl.cancelled) throw new Cancelled();
        }
        const load = await flog.load('', mac);                     // (the MAC this save started with: the link may be gone, hello with it, or be another sensor's)
        const file = flog.fileOf(load);
        if (file) add('field_log.jsonl', file.bytes);
        if (res && res.empty) errors.push({ item: 'field_log', code: 'empty', message: 'the sensor has no field log mounted' + (res.why ? ' (' + res.why + ')' : '') });
        else if (res && !res.ok) errors.push({ item: 'field_log', code: res.reason || 'error', message: res.error || ('the download stopped (' + (res.reason || 'error') + ')') });
        if (file) {
          manifest.field_log = { complete: !!res && !!res.complete, cells: countCells(load.pages), seconds: Math.round((clock.now() - t0) / 1000) };
          if (!res) manifest.field_log.reason = 'busy';
          else if (!res.complete) manifest.field_log.reason = res.reason || 'error';
        }
      } catch (e) { fail('field_log', e); }
    }
    check();

    if (debug) await item('device_log', 'device_log.json', async () => {
      const lines = [];
      let first = 0, lost = 0, uptime = 0, next = 0, dbg = true;
      for (let page = 0; page < LOG_PAGES; page++) {
        const r = await ask('logs', { since: next, debug: true });
        if (page === 0) { first = r.first; lost = r.lost || 0; }
        uptime = r.uptime_ms; dbg = r.debug !== false;
        for (const l of r.lines || []) lines.push(l);
        if (!r.lines || !r.lines.length || !(r.next > next)) break;
        next = r.next;
      }
      return { first, lost, uptime_ms: uptime, debug: dbg, lines, next };
    });

  } catch (e) {
    if (!(e instanceof Cancelled)) throw e;
    cancelled = true;
  }
  if (cancelled) return { cancelled: true, entries: [], manifest };
  manifest.entries = entries.map((e) => e.name);
  return { cancelled: false, entries: [{ name: 'manifest.json', data: json(manifest) }, ...entries], manifest };
}

// The zip of the collected entries, encrypted to IT's key and written as armored text (DATAFILE.md §1). mac, nowMs, tzMin: for the file name.
// Returns {name (.txt), bytes (the armored text as ASCII bytes: what is shared or saved), mime (text/plain), zipBytes, isTestKey}. The bytes are built
// straight from the container, with no string in between, and the zip and the container are let go as soon as they are not needed: the peak is about
// three times the size of the zip.
export async function makeDataFile(result, { mac = '', nowMs = Date.now(), tzMin = -new Date().getTimezoneOffset(), config = CONFIG, crypto } = {}) {
  let zip = await writeZip(result.entries, { time: nowMs });
  const zipBytes = zip.length;
  let container = await encryptDataFile(zip, parsePublicKeyB64(config.itPublicKeyB64), crypto ? { crypto } : undefined);
  zip = null;
  const bytes = armorDataFileBytes(container);
  container = null;
  return { name: dataFileName(mac, nowMs, tzMin), bytes, mime: DATA_MIME, zipBytes, isTestKey: !!config.itKeyIsTest };
}
