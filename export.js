// From signed reports to a file the operator can pass on: CSV -> encrypted container -> armored text in a .csv file (MIME text/csv,
// which Chrome's share sheet accepts, unlike a binary file) -> share sheet or download.
import { CONFIG } from './config.js';
import { buildCsv } from './csv.js';
import { encryptReport, parsePublicKeyB64, reportFileName, armor } from './reportfile.js';
import { utf8 } from './util.js';
import { writeZipBlob } from './zip.js';

export const REPORT_MIME = 'text/csv';

// reports: newest first. Returns {name, bytes (the UTF-8 of the armored text), text, mime, csv, container, isTestKey}.
export async function makeReportFile(reports, { mac = '', siteId = '', config = CONFIG, nowMs = Date.now(), tzOffsetMin = new Date().getTimezoneOffset(), crypto } = {}) {
  const csv = buildCsv(reports);
  const container = await encryptReport(csv, parsePublicKeyB64(config.itPublicKeyB64), crypto ? { crypto } : undefined);
  const text = armor(container);
  const name = reportFileName({ reports, siteId, mac, nowUnix: Math.floor(nowMs / 1000), nowTzMin: -tzOffsetMin });
  return { name, bytes: utf8(text), text, mime: REPORT_MIME, csv, container, isTestKey: !!config.itKeyIsTest };
}

// The name of a file the operator downloads from Home: MRM-<kind>-<MAC>-<YYYYMMDD-HHMM>.txt, the phone's local time (tzMin: minutes EAST of UTC).
// kind: DATA (Download sensor data, DATAFILE.md) or FILL (Download fuel fill report).
export const FILE_MIME = 'text/plain';             // what both files are shared and saved as (armored text: Chrome's share sheet takes it)
const p2 = (n) => String(n).padStart(2, '0');
export function mrmFileName(kind, mac, nowMs, tzMin) {
  const d = new Date(nowMs + tzMin * 60000);
  return 'MRM-' + kind + '-' + String(mac || 'sensor').toUpperCase() + '-' + d.getUTCFullYear() + p2(d.getUTCMonth() + 1) + p2(d.getUTCDate()) + '-' + p2(d.getUTCHours()) + p2(d.getUTCMinutes()) + '.txt';
}

// "Download fuel fill report": ONE signed report in the report file of ENCRYPTED_FILE.md, byte for byte what makeReportFile makes (the CSV of
// PROTOCOL.md 6.3, the MRMR container, the MRM FUEL REPORT armour), only named MRM-FILL-<MAC>-<YYYYMMDD-HHMM>.txt and typed text/plain.
// Returns {name, bytes, text, mime, csv, isTestKey}.
export async function makeFillFile(report, { mac = '', siteId = '', config = CONFIG, nowMs = Date.now(), tzMin = -new Date().getTimezoneOffset(), crypto } = {}) {
  const f = await makeReportFile([report], { mac, siteId, config, nowMs, tzOffsetMin: -tzMin, crypto });
  return { name: mrmFileName('FILL', mac, nowMs, tzMin), bytes: f.bytes, text: f.text, mime: FILE_MIME, csv: f.csv, isTestKey: f.isTestKey };
}

// A normal download through a temporary link.
export function downloadBlob(blob, name) {
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = name;
  a.rel = 'noopener';
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  setTimeout(() => URL.revokeObjectURL(url), 60000);
}

// Share sheet when the browser can share this file (call it straight from the tap), else a normal download.
// Resolves 'shared' | 'cancelled' | 'downloaded'. env.navigator and env.download are replaceable for tests.
export async function deliverFile(file, env = {}) {
  const nav = env.navigator === undefined ? globalThis.navigator : env.navigator;
  const blob = new Blob([file.bytes], { type: file.mime });
  if (nav && typeof nav.canShare === 'function' && typeof nav.share === 'function' && typeof File === 'function') {
    const f = new File([blob], file.name, { type: file.mime });
    let can = false;
    try { can = !!nav.canShare({ files: [f] }); } catch (e) { can = false; }
    if (can) {
      try { await nav.share({ files: [f], title: file.name }); return 'shared'; } catch (e) {
        if (e && e.name === 'AbortError') return 'cancelled';      // the operator closed the share sheet
        // anything else (not allowed, not supported for this file type): fall back to a download
      }
    }
  }
  (env.download || downloadBlob)(blob, file.name);
  return 'downloaded';
}

// Recording files (plain text, text/plain: Chrome's share sheet takes no other kind of file). `files` = [{name, text}]. One tap shares
// them all through the phone's share sheet when it can; else they are saved to the Downloads folder: one file as it is, several as ONE
// zip (Chrome holds back every download after the first until the person allows "multiple files", and the page is not told: parts went
// missing). Resolves 'shared' | 'cancelled' | 'downloaded'.
export const REC_MIME = 'text/plain';
// MRM-REC-<MAC>-<date>-<time>-p01of06.txt ... -> MRM-REC-<MAC>-<date>-<time>.zip; files of several recordings -> MRM-REC-ALL-<n>-files.zip
export function recZipName(files) {
  const base = new Set(files.map((f) => f.name.replace(/(-p\d+of\d+)?\.txt$/, '')));
  return (base.size === 1 ? [...base][0] : 'MRM-REC-ALL-' + files.length + '-files') + '.zip';
}
export async function deliverTextFiles(files, env = {}) {
  const nav = env.navigator === undefined ? globalThis.navigator : env.navigator;
  const make = (f) => (typeof File === 'function' ? new File([f.text], f.name, { type: REC_MIME }) : new Blob([f.text], { type: REC_MIME }));
  if (!env.downloadOnly && nav && typeof nav.canShare === 'function' && typeof nav.share === 'function' && typeof File === 'function') {     // (downloadOnly: the Download button never opens the share sheet)
    const made = files.map(make);
    let can = false;
    try { can = !!nav.canShare({ files: made }); } catch (e) { can = false; }
    if (can) {
      try { await nav.share({ files: made, title: files[0] ? files[0].name : '' }); return 'shared'; } catch (e) {
        if (e && e.name === 'AbortError') return 'cancelled';
        // not allowed (too big for the target, no user gesture left): save instead
      }
    }
  }
  if (files.length === 1) (env.download || downloadBlob)(make(files[0]), files[0].name);
  else (env.download || downloadBlob)(await writeZipBlob(files.map((f) => ({ name: f.name, data: f.text }))), recZipName(files));
  return 'downloaded';
}
