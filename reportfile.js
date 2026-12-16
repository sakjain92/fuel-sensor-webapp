// The encrypted report file. The format is defined in ENCRYPTED_FILE.md; keep the two in step.
//
// The container (binary, unchanged since the first version):
//   "MRMR" | 0x01 | key id (4) | ephemeral public key (65) | IV (12) | AES-256-GCM(CSV in UTF-8) + 16-byte tag
//   key  = HKDF-SHA256(ECDH(ephemeral private, IT public), salt = empty, info = "MRM-FUEL-REPORT-1")
//   AAD  = everything before the IV (magic .. ephemeral key)
// The file the operator shares is that container as armored text, so that a phone's share sheet takes it as a text/CSV file:
//   -----BEGIN MRM FUEL REPORT-----
//   <Base64 of the container, 64 characters per line>
//   -----END MRM FUEL REPORT-----
//
// WebCrypto only: no library, no network.
import { utf8, concatBytes, base64Encode, base64Decode, toHex } from './util.js';

export const MAGIC = 'MRMR';
export const VERSION = 1;
export const HKDF_INFO = 'MRM-FUEL-REPORT-1';
export const HEADER_LEN = 4 + 1 + 4 + 65;       // magic, version, key id, ephemeral public key
export const IV_LEN = 12;
export const TAG_LEN = 16;

const ECDH = { name: 'ECDH', namedCurve: 'P-256' };

export class ReportFileError extends Error {
  constructor(code, msg) { super(msg || code); this.name = 'ReportFileError'; this.code = code; }
}

// config.js holds the key as Base64 of the raw 65-byte uncompressed point (0x04 | X | Y).
export function parsePublicKeyB64(b64) {
  let raw;
  try { raw = base64Decode(String(b64 || '').trim()); } catch (e) { throw new ReportFileError('bad_key', 'IT public key is not Base64'); }
  if (raw.length !== 65 || raw[0] !== 4) throw new ReportFileError('bad_key', 'IT public key must be a 65-byte uncompressed P-256 point');
  return raw;
}

export async function keyIdOf(rawPublic, crypto = globalThis.crypto) {
  return new Uint8Array(await crypto.subtle.digest('SHA-256', rawPublic)).slice(0, 4);
}

// The container is shared with the sensor data file (datafile.js, magic "MRMD", its own HKDF label): sealContainer / openContainer take the
// magic and the label, so one kind of file can never be opened as the other (the label is part of the key, the magic is in the AAD).
// plain (bytes) -> container bytes. itPublicRaw: Uint8Array(65).
export async function sealContainer(plain, itPublicRaw, { magic, info, crypto = globalThis.crypto }) {
  const subtle = crypto.subtle;
  let itKey;
  try { itKey = await subtle.importKey('raw', itPublicRaw, ECDH, false, []); } catch (e) { throw new ReportFileError('bad_key', 'IT public key is not a valid P-256 point'); }
  const eph = await subtle.generateKey(ECDH, true, ['deriveBits']);
  const ephPublic = new Uint8Array(await subtle.exportKey('raw', eph.publicKey));
  const secret = await subtle.deriveBits({ name: 'ECDH', public: itKey }, eph.privateKey, 256);
  const hkdfKey = await subtle.importKey('raw', secret, 'HKDF', false, ['deriveBits']);
  const keyBits = await subtle.deriveBits({ name: 'HKDF', hash: 'SHA-256', salt: new Uint8Array(0), info: utf8(info) }, hkdfKey, 256);
  const aes = await subtle.importKey('raw', keyBits, { name: 'AES-GCM' }, false, ['encrypt']);
  const iv = crypto.getRandomValues(new Uint8Array(IV_LEN));
  const header = concatBytes(utf8(magic), Uint8Array.of(VERSION), await keyIdOf(itPublicRaw, crypto), ephPublic);
  const ct = new Uint8Array(await subtle.encrypt({ name: 'AES-GCM', iv, additionalData: header, tagLength: 128 }, aes, plain));
  return concatBytes(header, iv, ct);
}

// csvText -> file bytes. itPublicRaw: Uint8Array(65).
export async function encryptReport(csvText, itPublicRaw, { crypto = globalThis.crypto } = {}) {
  return sealContainer(utf8(csvText), itPublicRaw, { magic: MAGIC, info: HKDF_INFO, crypto });
}

// The key id (8 hex digits) of the private key's own public half, or null when the key cannot be exported (a non-extractable key).
async function privateKeyId(privateKey, crypto) {
  try {
    const jwk = await crypto.subtle.exportKey('jwk', privateKey);
    const d = (s) => base64Decode(String(s).replace(/-/g, '+').replace(/_/g, '/'));
    const raw = concatBytes(Uint8Array.of(4), d(jwk.x), d(jwk.y));
    return toHex(await keyIdOf(raw, crypto));
  } catch (e) { return null; }
}

// container bytes -> plain bytes. privateKey: a CryptoKey (ECDH, P-256, usage deriveBits). Throws ReportFileError with code
//   magic (not this kind of file) | version | damaged (too short, or the ephemeral key is not a P-256 point) | wrong_key (the file is for
//   another key, or it was changed: AES-GCM cannot tell the two apart unless the key can be exported and shows another key id).
export async function openContainer(bytes, privateKey, { magic, info, crypto = globalThis.crypto }) {
  if (!(bytes instanceof Uint8Array) || bytes.length < 4 || String.fromCharCode(bytes[0], bytes[1], bytes[2], bytes[3]) !== magic) throw new ReportFileError('magic', 'not a file of this kind');
  if (bytes.length < 5 || bytes[4] !== VERSION) throw new ReportFileError('version', 'a version of the file format that this reader does not know');
  if (bytes.length < HEADER_LEN + IV_LEN + TAG_LEN) throw new ReportFileError('damaged', 'the file is too short');
  const subtle = crypto.subtle;
  const header = bytes.subarray(0, HEADER_LEN), iv = bytes.subarray(HEADER_LEN, HEADER_LEN + IV_LEN), body = bytes.subarray(HEADER_LEN + IV_LEN);
  const mine = await privateKeyId(privateKey, crypto), wanted = toHex(bytes.subarray(5, 9));
  if (mine !== null && mine !== wanted) throw new ReportFileError('wrong_key', 'the file was made for another key (' + wanted + ', this key is ' + mine + ')');
  let eph;
  try { eph = await subtle.importKey('raw', bytes.subarray(9, 9 + 65), ECDH, false, []); } catch (e) { throw new ReportFileError('damaged', 'the file is damaged (its key is not a P-256 point)'); }
  let secret;
  try { secret = await subtle.deriveBits({ name: 'ECDH', public: eph }, privateKey, 256); } catch (e) { throw new ReportFileError('wrong_key', 'this key cannot open the file'); }
  const hkdfKey = await subtle.importKey('raw', secret, 'HKDF', false, ['deriveBits']);
  const keyBits = await subtle.deriveBits({ name: 'HKDF', hash: 'SHA-256', salt: new Uint8Array(0), info: utf8(info) }, hkdfKey, 256);
  const aes = await subtle.importKey('raw', keyBits, { name: 'AES-GCM' }, false, ['decrypt']);
  try { return new Uint8Array(await subtle.decrypt({ name: 'AES-GCM', iv, additionalData: header, tagLength: 128 }, aes, body)); } catch (e) {
    throw new ReportFileError(mine === wanted ? 'damaged' : 'wrong_key', mine === wanted ? 'the file is damaged (it was changed after it was made)' : 'the file is for another key, or it is damaged');
  }
}

// ---- armored text
// One armour for every encrypted file of the app, with a label of its own: the report file ("MRM FUEL REPORT") and the sensor data file
// ("MRM SENSOR DATA", datafile.js). armorAs / dearmorAs take the label; armor / dearmor are the report file's.
export const ARMOR_LABEL = 'MRM FUEL REPORT';
export const ARMOR_BEGIN = '-----BEGIN ' + ARMOR_LABEL + '-----';
export const ARMOR_END = '-----END ' + ARMOR_LABEL + '-----';
export const ARMOR_LINE = 64;

export class ArmorError extends Error {
  // code: no_begin | label | no_end | empty | base64
  constructor(code, msg) { super(msg || code); this.name = 'ArmorError'; this.code = code; }
}

// container bytes -> the text of the shared file: BEGIN line, Base64 in lines of 64, END line, "\n" line ends, one at the very end.
export function armorAs(label, container) {
  const b64 = base64Encode(container);
  const lines = [];
  for (let i = 0; i < b64.length; i += ARMOR_LINE) lines.push(b64.slice(i, i + ARMOR_LINE));
  return '-----BEGIN ' + label + '-----\n' + lines.join('\n') + (lines.length ? '\n' : '') + '-----END ' + label + '-----\n';
}
export const armor = (container) => armorAs(ARMOR_LABEL, container);

// The same text as armorAs, as ASCII bytes, built in one buffer without the Base64 string or the lines in between (a big file: see datacollect.js makeDataFile).
const B64_CODES = Uint8Array.from('ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+/', (ch) => ch.charCodeAt(0));
export function armorBytesAs(label, container) {
  const head = utf8('-----BEGIN ' + label + '-----\n'), tail = utf8('-----END ' + label + '-----\n');
  const n = container.length, chars = Math.ceil(n / 3) * 4;
  const out = new Uint8Array(head.length + chars + Math.ceil(chars / ARMOR_LINE) + tail.length);
  out.set(head);
  let o = head.length, col = 0;
  const put = (code) => { out[o++] = code; if (++col === ARMOR_LINE) { out[o++] = 10; col = 0; } };
  for (let i = 0; i < n; i += 3) {
    const b0 = container[i], b1 = i + 1 < n ? container[i + 1] : 0, b2 = i + 2 < n ? container[i + 2] : 0;
    put(B64_CODES[b0 >> 2]);
    put(B64_CODES[((b0 & 3) << 4) | (b1 >> 4)]);
    put(i + 1 < n ? B64_CODES[((b1 & 15) << 2) | (b2 >> 6)] : 61);       // 61 = "="
    put(i + 2 < n ? B64_CODES[b2 & 63] : 61);
  }
  if (col) out[o++] = 10;
  out.set(tail, o);
  return out;
}

// White space of every kind, and the invisible characters chat apps and word processors leave in text.
const INVISIBLE = /[\s\u00ad\u200b-\u200f\u2060\ufeff\u061c\u180e\u202a-\u202e\u2066-\u2069]+/g;
// Three or more dashes of any kind (word processors and chat apps turn "-" into other dashes). A run of dashes is tried once, from its start,
// and only one part of the pattern may take spaces, so that hostile text cannot make the search slow.
const DASH = '[-\\u2010-\\u2015\\u2212\\uff0d]';
const MARKER = (word) => new RegExp('(?<!' + DASH + ')' + DASH + '{3,}[ \\t\\u00a0\\u200b-\\u200f\\ufeff]*' + word + '[ \\t\\u00a0]([^\\n]*?)' + DASH + '{3,}', 'gi');
const labelOf = (m) => m[1].replace(INVISIBLE, ' ').trim().toUpperCase();

// Text (the file's content, or text pasted from a chat) -> the container bytes. Tolerates CRLF, a missing final newline, blank
// lines, other line widths, spaces and invisible characters inside the Base64, other kinds of dash in the marker lines, and any text
// before the BEGIN line or after the END line (a chat message around it). Refuses a BEGIN or END line with another label, a missing
// END, and anything that is not Base64.
export function dearmorAs(label, text) {
  const begin_ = '-----BEGIN ' + label + '-----', end_ = '-----END ' + label + '-----';
  const t = String(text == null ? '' : text).replace(/\r\n?/g, '\n');
  const begins = [...t.matchAll(MARKER('BEGIN'))];
  if (!begins.length) throw new ArmorError('no_begin', 'no "' + begin_ + '" line');
  const begin = begins.find((m) => labelOf(m) === label);
  if (!begin) throw new ArmorError('label', 'the BEGIN line says "' + begins[0][1].trim() + '", not "' + label + '"');
  const after = t.slice(begin.index + begin[0].length);
  const end = MARKER('END').exec(after);
  if (!end) throw new ArmorError('no_end', 'no "' + end_ + '" line');
  if (labelOf(end) !== label) throw new ArmorError('label', 'the END line says "' + end[1].trim() + '", not "' + label + '"');
  const body = after.slice(0, end.index).replace(INVISIBLE, '');
  if (!body) throw new ArmorError('empty', 'nothing between the BEGIN and END lines');
  if (!/^[A-Za-z0-9+/]+={0,2}$/.test(body) || body.length % 4 === 1 || (body.includes('=') && body.length % 4 !== 0)) throw new ArmorError('base64', 'the text between the lines is not Base64');
  return base64Decode(body);
}
export const dearmor = (text) => dearmorAs(ARMOR_LABEL, text);

// ---- file name: fuel-report_<site id or MAC>_<serial>_<yyyymmdd-hhmm>.csv  (text/csv, so share sheets accept it)
export function safeNamePart(s) {
  return String(s == null ? '' : s).replace(/[^A-Za-z0-9._-]+/g, '_').replace(/^_+|_+$/g, '').slice(0, 32);
}
// whenUnix: the report's time (seconds); tzMin: minutes east of UTC at that time. Falls back to now when the time is unknown.
export function stamp(whenUnix, tzMin) {
  const d = new Date((whenUnix + tzMin * 60) * 1000);
  const p = (n, w = 2) => String(n).padStart(w, '0');
  return p(d.getUTCFullYear(), 4) + p(d.getUTCMonth() + 1) + p(d.getUTCDate()) + '-' + p(d.getUTCHours()) + p(d.getUTCMinutes());
}
// reports: newest first. One report: its serial; several: "<oldest>-<newest>".
export function reportFileName({ reports, siteId, mac, nowUnix, nowTzMin }) {
  const newest = reports[0] || {};
  const oldest = reports[reports.length - 1] || {};
  const id = safeNamePart(siteId || newest.site_id) || safeNamePart(mac) || 'sensor';
  const serial = reports.length > 1 ? oldest.serial + '-' + newest.serial : String(newest.serial);
  const t = newest.phone_end > 0 ? newest.phone_end : newest.phone_start > 0 ? newest.phone_start : nowUnix;
  const tz = Number.isFinite(newest.tz_min) && (newest.phone_end > 0 || newest.phone_start > 0) ? newest.tz_min : nowTzMin || 0;
  return 'fuel-report_' + id + '_' + serial + '_' + stamp(t, tz) + '.csv';
}
